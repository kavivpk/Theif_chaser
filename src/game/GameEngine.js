import * as THREE from 'three';
import { GAME_CONFIG } from './config.js';
import { LightingSystem } from './systems/LightingSystem.js';
import { CameraController } from './systems/CameraController.js';
import { InputController } from './systems/InputController.js';
import { InventorySystem } from './systems/InventorySystem.js';
import { CollectibleManager } from './systems/CollectibleManager.js';
import { MedicineManager } from './systems/MedicineManager.js';
import { RewardManager } from './systems/RewardManager.js';
import { ObstacleManager } from './systems/ObstacleManager.js';
import { LootRelayManager } from './systems/LootRelayManager.js';
import { ProjectileManager } from './systems/ProjectileManager.js';
import { EffectsManager } from './systems/EffectsManager.js';
import { DualHealthSystem } from './systems/HealthSystem.js';
import { ThiefProgression } from './systems/ThiefProgression.js';
import { SettingsManager } from './systems/SettingsManager.js';
import { AudioSystem } from './systems/AudioSystem.js';
import { PokiBridge } from './systems/PokiBridge.js';
import { buildRadarSnapshot } from './systems/RadarSnapshot.js';
import { CollectibleModelCache } from './world/CollectibleModels.js';
import { MedicineModelCache } from './world/MedicineModels.js';
import { RewardModelCache } from './world/RewardModels.js';
import { RoadManager } from './world/RoadManager.js';
import { sharedRoadPath } from './world/RoadPath.js';
import { Player } from './entities/Player.js';
import { Thief } from './entities/Thief.js';
import { TOTAL_CAMPAIGN_THIEVES } from './entities/ThiefCatalog.js';

export class GameEngine {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.disposed = false;
    this.mode = 'menu'; // 'menu' | 'playing' | 'paused' | 'victory' | 'gameover'
    this.rafId = null;
    this.lastTime = 0;
    this.lastReportedMeters = -1;
    this.lastReportedPlayerHp = -1;
    this.lastReportedThiefHp = -1;
    this.score = 0;
    this.runCoins = 0;
    this.runDiamonds = 0;
    this.thievesCaught = 0;
    this.revivesUsed = 0;
    this.reviveInvulnTimer = 0;
    this.thiefRespawnTimer = 0;
    this.pendingCampaignComplete = false;
    this.gameOverReason = 'stamina';
    this.crashedObstacleName = '';
    this.radarEmitTimer = 0;
    this.throwOrigin = new THREE.Vector3();

    this.settingsManager = new SettingsManager();
    const initialSettings = this.settingsManager.getSettings();
    this.audio = new AudioSystem(initialSettings);
    this.poki = new PokiBridge();

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.roadPath = sharedRoadPath;
    this.cameraController = new CameraController(width / height);
    this.lighting = new LightingSystem(this.scene);
    this.roadManager = new RoadManager(this.scene, this.roadPath);

    this.player = new Player(this.scene, {
      onFootstep: () => {
        if (this.mode === 'playing') this.audio.playFootstep();
      },
      onLand: (pos) => {
        if (this.mode === 'playing') this.effectsManager.spawnDustPuff(pos);
      },
      onSlideStart: (pos) => {
        if (this.mode === 'playing') this.effectsManager.spawnDustPuff(pos);
      },
    });

    this.progression = new ThiefProgression();
    this.thief = new Thief(this.scene, this.progression.currentProfile);
    this.lootRelay = new LootRelayManager(this.scene);

    this.modelCache = new CollectibleModelCache();
    this.medicineModelCache = new MedicineModelCache();
    this.rewardModelCache = new RewardModelCache();
    this.inventory = new InventorySystem();

    this.health = new DualHealthSystem({
      onPlayerHealthChange: (hp) => this.#emitPlayerHealth(hp),
      onThiefHealthChange: (hp) => this.#emitThiefHealth(hp),
      onThiefCaught: () => this.#handleThiefCaught(),
      onPlayerGameOver: () => this.#handleGameOver(),
    });
    this.health.resetThiefForNextChase(this.progression.currentProfile.maxHealth);

    this.obstacleManager = new ObstacleManager(this.scene, {
      roadPath: this.roadPath,
    });
    const isSpotBlocked = (roadZ, laneIdx, minGapZ) =>
      this.obstacleManager.hasObstacleNear(roadZ, laneIdx, minGapZ);
    this.collectibleManager = new CollectibleManager(this.scene, this.modelCache, {
      roadPath: this.roadPath,
      isSpotBlocked,
    });
    this.medicineManager = new MedicineManager(this.scene, this.medicineModelCache, {
      roadPath: this.roadPath,
      isSpotBlocked,
    });
    this.rewardManager = new RewardManager(this.scene, this.rewardModelCache, {
      roadPath: this.roadPath,
      isSpotBlocked,
    });
    this.projectileManager = new ProjectileManager(this.scene, this.modelCache);
    this.effectsManager = new EffectsManager(this.scene);

    this.input = new InputController(
      container,
      {
        onLaneDelta: (delta) => {
          if (this.mode === 'playing') this.player.shiftLane(delta);
        },
        onJump: () => {
          if (this.mode === 'playing') this.player.jump();
        },
        onSlide: () => {
          if (this.mode === 'playing') this.player.slide();
        },
        onThrow: () => {
          if (this.mode === 'playing') this.throwHeldObject();
        },
        onPauseToggle: () => {
          if (this.mode === 'playing' || this.mode === 'paused') {
            this.togglePause();
          }
        },
      },
      { sensitivity: initialSettings.controlSensitivity }
    );

    this.handleResize = this.#onResize.bind(this);
    this.handleVisibilityChange = this.#onVisibilityChange.bind(this);
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => this.#onResize())
        : null;
    this.resizeObserver?.observe(container);

    // Apply saved graphics quality, sensitivity, and showcase initial state
    this.applySettings(initialSettings);
    this.cameraController.snapToMenuShowcase();
    this.player.updateMenuShowcase(0);
    this.thief.updateMenuShowcase(0);

    this.#emitPlayerHealth(this.health.player.current);
    this.#emitThiefHealth(this.health.thief.current);
    this.#emitThiefInfo();
    this.callbacks.onBestScoreChange?.(this.settingsManager.getBestScore());
    this.callbacks.onWalletChange?.(this.settingsManager.getWallet());
    this.callbacks.onSettingsChange?.(this.settingsManager.getSettings());
    this.callbacks.onModeChange?.(this.mode);

    // Pre-compile shaders & warm first frame
    this.renderer.compile(this.scene, this.cameraController.camera);
    this.renderer.render(this.scene, this.cameraController.camera);
    this.poki.init().then(() => {
      if (!this.disposed) this.poki.gameLoadingFinished();
    });
  }

  get isGameOver() {
    return this.mode === 'gameover';
  }

  isPaused() {
    return this.mode !== 'playing';
  }

  startGame() {
    if (this.disposed || this.mode === 'playing') return false;
    this.audio.unlock();
    this.audio.playButton();
    this.#resetRunState();
    this.mode = 'playing';
    this.cameraController.startIntroTransition();
    this.audio.startMusic();
    this.poki.gameplayStart();
    this.callbacks.onModeChange?.(this.mode);
    return true;
  }

  pauseGame() {
    if (this.disposed || this.mode !== 'playing') return false;
    this.mode = 'paused';
    this.audio.pauseMusic();
    this.poki.gameplayStop();
    this.callbacks.onModeChange?.(this.mode);
    return true;
  }

  resumeGame() {
    if (this.disposed || this.mode !== 'paused') return false;
    this.lastTime = performance.now();
    this.mode = 'playing';
    this.audio.resumeMusic();
    this.poki.gameplayStart();
    this.callbacks.onModeChange?.(this.mode);
    return true;
  }

  togglePause() {
    if (this.mode === 'playing') {
      return this.pauseGame();
    }
    if (this.mode === 'paused') {
      return this.resumeGame();
    }
    return false;
  }

  returnToMenu() {
    if (this.disposed) return;
    this.audio.stopMusic();
    this.poki.gameplayStop();
    this.#resetRunState();
    this.mode = 'menu';
    this.cameraController.snapToMenuShowcase();
    this.player.updateMenuShowcase(0);
    this.thief.updateMenuShowcase(0);
    this.callbacks.onModeChange?.(this.mode);
    this.renderer.render(this.scene, this.cameraController.camera);
  }

  restart() {
    if (this.disposed) return;
    this.audio.unlock();
    this.#resetRunState();
    this.mode = 'playing';
    this.cameraController.snapToPlayer(0, 0);
    this.audio.startMusic();
    this.poki.gameplayStart();
    this.callbacks.onModeChange?.(this.mode);
    this.callbacks.onRestart?.();
    this.renderer.render(this.scene, this.cameraController.camera);
  }

  #resetRunState() {
    this.score = 0;
    this.runCoins = 0;
    this.runDiamonds = 0;
    this.thievesCaught = 0;
    this.revivesUsed = 0;
    this.reviveInvulnTimer = 0;
    this.thiefRespawnTimer = 0;
    this.pendingCampaignComplete = false;
    this.gameOverReason = 'stamina';
    this.crashedObstacleName = '';
    this.lastReportedMeters = -1;
    this.lastReportedPlayerHp = -1;
    this.lastReportedThiefHp = -1;

    const firstProfile = this.progression.reset();
    this.player.reset();
    this.thief.reset(firstProfile);
    this.lootRelay.clear();
    this.roadManager.reset();
    this.collectibleManager.reset();
    this.medicineManager.reset();
    this.rewardManager.reset();
    this.obstacleManager.reset();
    this.projectileManager.reset();
    this.effectsManager.reset();

    this.inventory.consume();
    this.health.resetAll();
    this.health.resetThiefForNextChase(firstProfile.maxHealth);

    this.cameraController.snapToPlayer(0, 0);
    this.lighting.update(0);
    this.callbacks.onDistanceChange?.(0);
    this.callbacks.onCoinsChange?.(0);
    this.callbacks.onDiamondsChange?.(0);
    this.callbacks.onHeldItemChange?.(null);
    this.#emitThiefInfo();
    this.lastTime = performance.now();
  }

  continueEndlessMode() {
    if (this.disposed || this.mode !== 'victory') return;

    this.pendingCampaignComplete = false;
    this.thiefRespawnTimer = 0;
    this.lootRelay.clear();
    this.mode = 'playing';

    const nextProfile = this.progression.enableEndlessMode();
    this.thief.prepareNextThief(this.player.roadZ, nextProfile, this.roadPath);
    this.lastReportedThiefHp = -1;
    this.health.resetThiefForNextChase(nextProfile.maxHealth);
    this.#emitThiefInfo();
    this.callbacks.onModeChange?.(this.mode);

    this.audio.resumeMusic();
    this.poki.gameplayStart();
    this.lastTime = performance.now();
  }

  reviveWithDiamond() {
    if (this.disposed || this.mode !== 'gameover') return false;
    const spend = this.settingsManager.spendDiamonds(1);
    if (!spend.success) return false;

    this.revivesUsed += 1;
    this.reviveInvulnTimer = 2.6;
    this.gameOverReason = 'stamina';
    this.crashedObstacleName = '';

    this.health.revivePlayer();
    this.player.prepareForRevive(2.6);
    this.obstacleManager.clearObstaclesNear(this.player.roadZ, 28, 12);
    this.effectsManager.spawnHealBurst(this.player.position, '#38bdf8');

    this.mode = 'playing';
    this.audio.unlock();
    this.audio.playDiamond();
    this.audio.startMusic();
    this.poki.gameplayStart();
    this.lastTime = performance.now();

    this.callbacks.onWalletChange?.(spend.wallet);
    this.callbacks.onModeChange?.(this.mode);
    this.callbacks.onRevive?.(spend.wallet);
    return true;
  }

  applySettings(partial) {
    const saved = this.settingsManager.saveSettings(partial);
    this.audio.applySettings(saved);
    this.input.setSensitivity(saved.controlSensitivity);
    this.player.setSensitivity(saved.controlSensitivity);
    this.lighting.applyQuality(saved.graphicsQuality);

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
    const highCap = isMobile ? Math.min(dpr, 1.5) : Math.min(dpr, GAME_CONFIG.maxPixelRatio);
    const medCap = isMobile ? Math.min(dpr, 1.25) : Math.min(dpr, 1.5);
    const pixelCap =
      saved.graphicsQuality === 'low'
        ? 1
        : saved.graphicsQuality === 'medium'
          ? medCap
          : highCap;
    this.renderer.setPixelRatio(pixelCap);
    this.renderer.shadowMap.enabled = saved.graphicsQuality !== 'low';
    this.renderer.shadowMap.needsUpdate = saved.graphicsQuality !== 'low';

    this.callbacks.onSettingsChange?.(saved);
    return saved;
  }

  toggleMute() {
    const nextMuted = !this.settingsManager.getSettings().muted;
    return this.applySettings({ muted: nextMuted });
  }

  resetBestScore() {
    const val = this.settingsManager.resetBestScore();
    this.callbacks.onBestScoreChange?.(val);
    return val;
  }

  playButtonSound() {
    this.audio.playButton();
  }

  throwHeldObject() {
    if (this.disposed || this.mode !== 'playing' || this.thief.isCaught) return false;
    const item = this.inventory.consume();
    if (!item) return false;

    this.player.getHandWorldPosition(this.throwOrigin);
    this.player.clearHeldObject();
    this.player.triggerThrow();
    this.audio.playThrow();
    this.callbacks.onHeldItemChange?.(null);

    this.projectileManager.spawn(item, this.throwOrigin, this.thief.position, {
      roadPath: this.roadPath,
      playerRoadZ: this.player.roadZ,
      thiefRoadZ: this.thief.roadZ,
      playerLaneOffset: this.player.laneOffset,
    });
    return true;
  }

  start() {
    if (this.disposed || this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0), GAME_CONFIG.maxDeltaSeconds);

      if (this.mode === 'menu') {
        this.#updateMenu(dt);
      } else if (this.mode === 'playing') {
        this.#update(dt);
      }
      this.renderer.render(this.scene, this.cameraController.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  #updateMenu(dt) {
    this.player.updateMenuShowcase(dt);
    this.thief.updateMenuShowcase(dt);
    this.cameraController.updateMenuShowcase(dt);
    this.lighting.update(0);
  }

  #getChasePaceMultiplier() {
    const thiefMult = this.progression.currentProfile.speedMultiplier;
    return 1 + (thiefMult - 1) * 0.45;
  }

  #update(dt) {
    if (this.reviveInvulnTimer > 0) {
      this.reviveInvulnTimer = Math.max(0, this.reviveInvulnTimer - dt);
    }
    this.health.update(dt);
    if (this.mode !== 'playing') return;

    const chasePace = this.#getChasePaceMultiplier();
    this.player.update(dt, chasePace, this.roadPath);
    const playerPos = this.player.position;

    this.thief.update(
      dt,
      this.player.roadZ,
      GAME_CONFIG.baseRunSpeed * chasePace,
      this.roadPath
    );
    this.lootRelay.update(
      dt,
      this.player.roadZ,
      GAME_CONFIG.baseRunSpeed * chasePace,
      this.roadPath
    );

    if (this.thiefRespawnTimer > 0) {
      this.thiefRespawnTimer -= dt;
      if (this.thiefRespawnTimer <= 0) {
        this.thiefRespawnTimer = 0;

        if (this.pendingCampaignComplete) {
          this.pendingCampaignComplete = false;
          this.lootRelay.clear();
          this.mode = 'victory';
          this.audio.pauseMusic();
          this.poki.gameplayStop();
          const totalDistance = Math.floor(this.player.distance);
          const totalScore = totalDistance + this.score;
          const { bestScore, isNewBest } =
            this.settingsManager.updateBestScore(totalScore);
          this.callbacks.onBestScoreChange?.(bestScore);
          this.callbacks.onModeChange?.(this.mode);
          this.callbacks.onAllThievesCaught?.({
            distance: totalDistance,
            score: totalScore,
            thievesCaught: this.thievesCaught,
            coins: this.runCoins,
            diamonds: this.runDiamonds,
            bestScore,
            isNewBest,
          });
          return;
        }

        const relayState = this.lootRelay.getActiveReceiverState();
        this.lootRelay.clear();
        const nextProfile = this.progression.advanceToNextWave();
        this.thief.prepareNextThief(
          this.player.roadZ,
          nextProfile,
          this.roadPath,
          relayState?.roadZ ?? null,
          relayState?.swayOffset ?? 0
        );
        this.lastReportedThiefHp = -1;
        this.health.resetThiefForNextChase(nextProfile.maxHealth);
        this.#emitThiefInfo();
      }
    }

    this.cameraController.update(
      playerPos.x,
      playerPos.z,
      dt,
      this.player.verticalOffset,
      this.roadPath,
      this.player.roadZ,
      this.player.laneOffset
    );
    const playerRoadSample = this.roadPath.sampleAt(this.player.roadZ);
    this.lighting.update(
      playerPos,
      playerRoadSample.environment,
      dt,
      playerRoadSample
    );

    // Recycle road segments behind the player's arc-length progress
    this.roadManager.update(this.player.roadZ + GAME_CONFIG.camera.offsetZ);

    this.collectibleManager.update(
      dt,
      playerPos,
      this.player.verticalOffset,
      this.player.roadZ + GAME_CONFIG.camera.offsetZ,
      this.inventory,
      (spec, worldPos) => {
        const { root } = this.modelCache.createMesh(spec.id, {
          includeGroundRing: false,
        });
        this.player.attachHeldObject(root);
        this.effectsManager.spawnPickupBurst(worldPos, spec.color);
        this.audio.playCollect();
        this.callbacks.onHeldItemChange?.({
          id: spec.id,
          name: spec.name,
          color: spec.color,
        });
      },
      this.player.roadZ,
      this.player.laneOffset
    );

    this.medicineManager.update(
      dt,
      playerPos,
      this.player.verticalOffset,
      this.player.roadZ + GAME_CONFIG.camera.offsetZ,
      (spec, worldPos) => {
        this.health.healPlayer(spec.healAmount);
        this.effectsManager.spawnHealBurst(worldPos, spec.color);
        this.audio.playMedicine();
        this.callbacks.onHealToast?.(spec.healAmount, spec.name);
      },
      this.player.roadZ,
      this.player.laneOffset
    );

    this.rewardManager.update(
      dt,
      playerPos,
      this.player.verticalOffset,
      this.player.roadZ + GAME_CONFIG.camera.offsetZ,
      {
        onCoinCollect: (scoreValue, worldPos) => {
          this.runCoins += 1;
          this.score += scoreValue;
          const wallet = this.settingsManager.addCoins(1);
          this.effectsManager.spawnPickupBurst(worldPos, '#fbbf24');
          this.audio.playCoin();
          this.callbacks.onCoinsChange?.(this.runCoins);
          this.callbacks.onWalletChange?.(wallet);
        },
        onDiamondCollect: (scoreValue, worldPos) => {
          this.runDiamonds += 1;
          this.score += scoreValue;
          const wallet = this.settingsManager.addDiamonds(1);
          this.effectsManager.spawnPickupBurst(worldPos, '#38bdf8');
          this.audio.playDiamond();
          this.callbacks.onDiamondsChange?.(this.runDiamonds);
          this.callbacks.onWalletChange?.(wallet);
          this.callbacks.onDiamondToast?.(1);
        },
      },
      this.player.roadZ,
      this.player.laneOffset
    );

    this.obstacleManager.update(
      playerPos,
      this.player.verticalOffset,
      this.player.roadZ + GAME_CONFIG.camera.offsetZ,
      (hitPos, damage, _severity, obstacleName) => {
        if (this.reviveInvulnTimer > 0) {
          this.effectsManager.spawnHitBurst(hitPos, '#38bdf8');
          return;
        }
        this.player.triggerHitStumble();
        this.effectsManager.spawnHitBurst(hitPos, '#ef4444');
        this.audio.playImpact();
        if (GAME_CONFIG.health.instantGameOverOnObstacle) {
          this.gameOverReason = 'crash';
          this.crashedObstacleName = obstacleName || 'Road Obstacle';
          this.health.triggerObstacleCrash();
          return;
        }
        this.health.applyObstacleDamage(damage);
      },
      this.player.roadZ,
      this.player.laneOffset,
      this.player.isSliding,
      this.player.prevRoadZ
    );

    this.projectileManager.update(
      dt,
      playerPos,
      this.thief.position,
      (spec, hitPos) => {
        this.effectsManager.spawnHitBurst(hitPos, spec.color);
        this.audio.playImpact();
        this.thief.triggerHitReaction(spec.damage);
        this.score += spec.damage;
        this.health.damageThief(spec.damage);
        this.thief.setHealthRatio(this.health.thief.ratio);
      },
      {
        playerRoadZ: this.player.roadZ,
        thiefLaneOffset: this.thief.swayOffset,
      }
    );

    this.effectsManager.update(dt);

    // Emit circular radar updates smoothly (~28 Hz)
    this.radarEmitTimer += dt;
    if (this.radarEmitTimer >= 0.035) {
      this.radarEmitTimer = 0;
      const radarTarget =
        this.lootRelay.active && this.lootRelay.receiverThief
          ? this.lootRelay.receiverThief
          : this.thief;
      this.callbacks.onRadarUpdate?.(
        buildRadarSnapshot(this.player, radarTarget, this.roadPath)
      );
    }

    const meters = Math.floor(this.player.distance);
    if (meters !== this.lastReportedMeters) {
      this.lastReportedMeters = meters;
      this.callbacks.onDistanceChange?.(meters);
    }
  }

  #handleThiefCaught() {
    const capture = this.progression.markCaptured();
    if (!capture) return;

    this.thievesCaught += 1;
    this.score += GAME_CONFIG.health.thiefCaughtBonusScore;
    this.thief.triggerCaught();
    this.thief.setLootVisible(false);
    this.effectsManager.spawnCaughtBurst(this.thief.position);
    this.audio.playThiefCaught();
    this.thiefRespawnTimer = GAME_CONFIG.health.thiefRespawnDelay;
    this.pendingCampaignComplete = capture.isCampaignComplete;

    let nextProfile = null;
    if (!capture.isCampaignComplete) {
      nextProfile = this.progression.peekNextProfile();
      this.lootRelay.startRelay({
        fromRoadZ: this.thief.roadZ,
        fromLaneOffset: this.thief.swayOffset,
        sackColor: capture.caughtProfile.palette.sack,
        playerRoadZ: this.player.roadZ,
        nextProfile,
        roadPath: this.roadPath,
        onLootGrabbed: (grabPos, grabbedProfile) => {
          this.effectsManager.spawnPickupBurst(grabPos, '#fbbf24');
          this.audio.playCollect();
          this.callbacks.onThiefHealthChange?.(grabbedProfile.maxHealth);
          this.callbacks.onThiefInfoChange?.({
            number: grabbedProfile.waveNumber,
            total: TOTAL_CAMPAIGN_THIEVES,
            name: grabbedProfile.name,
            maxHealth: grabbedProfile.maxHealth,
            currentHealth: grabbedProfile.maxHealth,
            isEndless: grabbedProfile.isEndless,
            accentHex: `#${grabbedProfile.palette.torso.toString(16).padStart(6, '0')}`,
            hatHex: `#${grabbedProfile.palette.hat.toString(16).padStart(6, '0')}`,
          });
        },
      });
    }

    this.callbacks.onThiefCaught?.(
      this.thievesCaught,
      capture.caughtProfile.name,
      {
        caughtNumber: capture.waveJustCaught,
        caughtName: capture.caughtProfile.name,
        nextNumber: nextProfile?.waveNumber ?? null,
        nextName: nextProfile?.name ?? null,
        total: TOTAL_CAMPAIGN_THIEVES,
      }
    );
  }

  #handleGameOver() {
    if (this.mode === 'gameover') return;
    this.mode = 'gameover';
    this.audio.stopMusic();
    this.audio.playGameOver();
    this.poki.gameplayStop();

    const finalDistance = Math.floor(this.player.distance);
    const finalScore = finalDistance + this.score;
    const { bestScore, isNewBest } =
      this.settingsManager.updateBestScore(finalScore);
    this.callbacks.onBestScoreChange?.(bestScore);
    this.callbacks.onModeChange?.(this.mode);
    const wallet = this.settingsManager.getWallet();
    this.callbacks.onGameOver?.({
      distance: finalDistance,
      score: finalScore,
      thievesCaught: this.thievesCaught,
      coins: this.runCoins,
      diamonds: this.runDiamonds,
      diamondsAvailable: wallet.diamonds,
      revivesUsed: this.revivesUsed,
      bestScore,
      isNewBest,
      reason: this.gameOverReason,
      obstacleName: this.crashedObstacleName,
    });
  }

  #emitPlayerHealth(hp) {
    if (
      this.lastReportedPlayerHp < 0 ||
      Math.abs(hp - this.lastReportedPlayerHp) >= 0.5 ||
      hp <= 0 ||
      hp >= 100
    ) {
      this.lastReportedPlayerHp = hp;
      this.callbacks.onPlayerHealthChange?.(hp);
    }
  }

  #emitThiefHealth(hp) {
    if (
      this.lastReportedThiefHp < 0 ||
      hp !== this.lastReportedThiefHp
    ) {
      this.lastReportedThiefHp = hp;
      this.callbacks.onThiefHealthChange?.(hp);
      this.#emitThiefInfo();
    }
  }

  #emitThiefInfo() {
    const profile = this.progression.currentProfile;
    this.callbacks.onThiefInfoChange?.({
      number: profile.waveNumber,
      total: TOTAL_CAMPAIGN_THIEVES,
      name: profile.name,
      maxHealth: this.health.thief.maxHealth,
      currentHealth: this.health.thief.current,
      isEndless: profile.isEndless,
      accentHex: `#${profile.palette.torso.toString(16).padStart(6, '0')}`,
      hatHex: `#${profile.palette.hat.toString(16).padStart(6, '0')}`,
    });
  }

  #onResize() {
    if (this.disposed || !this.container) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.cameraController.setAspect(width / height);
    const quality = this.settingsManager.getSettings().graphicsQuality;
    const dpr = window.devicePixelRatio || 1;
    const isMobile = width <= 768;
    const highCap = isMobile ? Math.min(dpr, 1.5) : Math.min(dpr, GAME_CONFIG.maxPixelRatio);
    const medCap = isMobile ? Math.min(dpr, 1.25) : Math.min(dpr, 1.5);
    const cap =
      quality === 'low' ? 1 : quality === 'medium' ? medCap : highCap;
    this.renderer.setPixelRatio(cap);
    this.renderer.setSize(width, height);
    this.lighting.applyQuality(quality);
  }

  #onVisibilityChange() {
    if (!document.hidden) {
      this.lastTime = performance.now();
    } else if (this.mode === 'playing') {
      // Auto-pause cleanly when switching browser tabs during active chase
      this.pauseGame();
    }
  }

  dispose() {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    this.poki.gameplayStop();
    this.audio.dispose();
    this.input.dispose();
    this.collectibleManager.dispose();
    this.medicineManager.dispose();
    this.rewardManager.dispose();
    this.obstacleManager.dispose();
    this.projectileManager.dispose();
    this.effectsManager.dispose();
    this.modelCache.dispose();
    this.medicineModelCache.dispose();
    this.rewardModelCache.dispose();
    this.inventory.dispose();
    this.lootRelay.dispose();
    this.player.dispose();
    this.thief.dispose();
    this.roadManager.dispose();
    this.lighting.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
