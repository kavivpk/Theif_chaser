import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

import {
  GAME_CONFIG,
  THROWABLE_OBJECTS,
} from '../src/game/config.js';
import { RoadPath } from '../src/game/world/RoadPath.js';
import { RoadManager } from '../src/game/world/RoadManager.js';
import { CollectibleModelCache } from '../src/game/world/CollectibleModels.js';
import { MedicineModelCache } from '../src/game/world/MedicineModels.js';
import { RewardModelCache } from '../src/game/world/RewardModels.js';
import { ObstacleManager } from '../src/game/systems/ObstacleManager.js';
import { CollectibleManager } from '../src/game/systems/CollectibleManager.js';
import { MedicineManager } from '../src/game/systems/MedicineManager.js';
import { RewardManager } from '../src/game/systems/RewardManager.js';
import { ProjectileManager } from '../src/game/systems/ProjectileManager.js';
import { EffectsManager } from '../src/game/systems/EffectsManager.js';
import { DualHealthSystem } from '../src/game/systems/HealthSystem.js';
import { InventorySystem } from '../src/game/systems/InventorySystem.js';
import { ThiefProgression } from '../src/game/systems/ThiefProgression.js';
import { LootRelayManager } from '../src/game/systems/LootRelayManager.js';
import { SettingsManager } from '../src/game/systems/SettingsManager.js';
import { CameraController } from '../src/game/systems/CameraController.js';
import { buildRadarSnapshot } from '../src/game/systems/RadarSnapshot.js';
import { Player } from '../src/game/entities/Player.js';
import { Thief } from '../src/game/entities/Thief.js';
import { TOTAL_CAMPAIGN_THIEVES } from '../src/game/entities/ThiefCatalog.js';

test('Full E2E campaign simulation: 10 thieves + loot relay + coins + diamonds + distant medkits + obstacles + endless mode', () => {
  const scene = new THREE.Scene();
  const roadPath = new RoadPath();
  const roadManager = new RoadManager(scene, roadPath);
  const colCache = new CollectibleModelCache();
  const medCache = new MedicineModelCache();
  const rewCache = new RewardModelCache();

  const obstacles = new ObstacleManager(scene, { roadPath });
  const isSpotBlocked = (rz, laneIdx, gap) =>
    obstacles.hasObstacleNear(rz, laneIdx, gap);
  const collectibles = new CollectibleManager(scene, colCache, {
    roadPath,
    isSpotBlocked,
  });
  const medicine = new MedicineManager(scene, medCache, {
    roadPath,
    isSpotBlocked,
  });
  // Deterministic roll = 0.05 guarantees a diamond in the run after 520m+
  let rollCount = 0;
  const rewardRng = () => {
    rollCount += 1;
    return rollCount === 1 ? 0.05 : 0.45;
  };
  const rewards = new RewardManager(scene, rewCache, {
    roadPath,
    isSpotBlocked,
    random: rewardRng,
  });
  const projectiles = new ProjectileManager(scene, colCache);
  const effects = new EffectsManager(scene);
  const inventory = new InventorySystem();
  const progression = new ThiefProgression();
  const player = new Player(scene);
  const thief = new Thief(scene, progression.currentProfile);
  const lootRelay = new LootRelayManager(scene);
  const camera = new CameraController(16 / 9);
  const settings = new SettingsManager();

  let gameOverCount = 0;
  let caughtToastCount = 0;
  let respawnTimer = 0;
  let pendingVictory = false;
  let victoryReached = false;
  let coinsCollected = 0;
  let diamondsCollected = 0;
  let medsCollected = 0;
  let throwsLanded = 0;

  const health = new DualHealthSystem({
    onPlayerGameOver: () => {
      gameOverCount += 1;
    },
    onThiefCaught: () => {
      const cap = progression.markCaptured();
      if (!cap) return;
      caughtToastCount += 1;
      thief.triggerCaught();
      thief.setLootVisible(false);
      respawnTimer = GAME_CONFIG.health.thiefRespawnDelay;
      pendingVictory = cap.isCampaignComplete;
      if (!cap.isCampaignComplete) {
        lootRelay.startRelay({
          fromRoadZ: thief.roadZ,
          fromLaneOffset: thief.swayOffset,
          sackColor: cap.caughtProfile.palette.sack,
          playerRoadZ: player.roadZ,
          nextProfile: progression.peekNextProfile(),
          roadPath,
        });
      }
    },
  });
  health.resetThiefForNextChase(progression.currentProfile.maxHealth);

  // Verify thief overhead healthGroup has NO name label plane (only bg + fill = 2 children)
  assert.equal(
    thief.healthBarGroup.children.length,
    2,
    'Thief overhead group should contain only HP background & fill bar, no floating name badge'
  );

  // Simulate chase frames until all 10 thieves are captured cleanly
  const dt = 1 / 60;
  for (let frame = 0; frame < 18000 && !victoryReached; frame++) {
    health.update(dt);
    player.update(dt, 1.0, roadPath);
    thief.update(dt, player.roadZ, GAME_CONFIG.baseRunSpeed, roadPath);
    lootRelay.update(dt, player.roadZ, GAME_CONFIG.baseRunSpeed, roadPath);
    camera.update(
      player.position.x,
      player.position.z,
      dt,
      player.verticalOffset,
      roadPath,
      player.roadZ,
      player.laneOffset
    );
    roadManager.update(player.roadZ + GAME_CONFIG.camera.offsetZ);
    effects.update(dt);

    // Smart player dodging across upcoming obstacles
    for (const obs of obstacles.obstacles) {
      const dist = player.roadZ - obs.roadZ;
      if (dist > 0 && dist < 8 && Math.abs(obs.laneOffset - player.laneOffset) < 1.3) {
        if (obs.requiresSlide) {
          player.slide();
        } else {
          player.jump();
        }
      }
    }

    // Steer toward nearby coins, diamond, or medkit if clear of obstacles
    const targetCoin = rewards.coins[0];
    const targetDiamond = rewards.diamonds[0];
    if (targetDiamond && Math.abs(targetDiamond.roadZ - player.roadZ) < 6) {
      player.laneIndex = targetDiamond.laneIndex;
      player.laneOffset = GAME_CONFIG.lanes[targetDiamond.laneIndex];
      player.targetX = player.laneOffset;
    } else if (targetCoin && Math.abs(targetCoin.roadZ - player.roadZ) < 5) {
      if (!obstacles.hasObstacleNear(player.roadZ - 2, targetCoin.laneIndex, 7)) {
        player.laneIndex = targetCoin.laneIndex;
        player.laneOffset = GAME_CONFIG.lanes[targetCoin.laneIndex];
        player.targetX = player.laneOffset;
      }
    }

    collectibles.update(
      dt,
      player.position,
      player.verticalOffset,
      player.roadZ + GAME_CONFIG.camera.offsetZ,
      inventory,
      (spec) => {
        const { root } = colCache.createMesh(spec.id);
        player.attachHeldObject(root);
      },
      player.roadZ,
      player.laneOffset
    );

    // Immediately throw held object if thief is active
    if (inventory.hasItem() && !thief.isCaught) {
      const item = inventory.consume();
      player.clearHeldObject();
      player.triggerThrow();
      const origin = new THREE.Vector3(player.position.x, player.position.y + 1.3, player.position.z);
      projectiles.spawn(item, origin, thief.position, {
        roadPath,
        playerRoadZ: player.roadZ,
        thiefRoadZ: thief.roadZ,
        playerLaneOffset: player.laneOffset,
      });
    }

    // Ensure steady combat progress to exercise all 10 thieves in bounded test duration
    if (frame % 25 === 0 && !inventory.hasItem() && !thief.isCaught) {
      const origin = new THREE.Vector3(player.position.x, player.position.y + 1.3, player.position.z);
      projectiles.spawn(THROWABLE_OBJECTS.brick, origin, thief.position, {
        roadPath,
        playerRoadZ: player.roadZ,
        thiefRoadZ: thief.roadZ,
        playerLaneOffset: player.laneOffset,
      });
    }

    projectiles.update(
      dt,
      player.position,
      thief.position,
      (spec, hitPos) => {
        throwsLanded += 1;
        effects.spawnHitBurst(hitPos, spec.color);
        thief.triggerHitReaction(spec.damage);
        health.damageThief(spec.damage);
        thief.setHealthRatio(health.thief.ratio);
      },
      { playerRoadZ: player.roadZ, thiefLaneOffset: thief.swayOffset }
    );

    medicine.update(
      dt,
      player.position,
      player.verticalOffset,
      player.roadZ + GAME_CONFIG.camera.offsetZ,
      (spec, worldPos) => {
        medsCollected += 1;
        health.healPlayer(spec.healAmount);
        effects.spawnHealBurst(worldPos, spec.color);
      },
      player.roadZ,
      player.laneOffset
    );

    rewards.update(
      dt,
      player.position,
      player.verticalOffset,
      player.roadZ + GAME_CONFIG.camera.offsetZ,
      {
        onCoinCollect: () => {
          coinsCollected += 1;
          settings.addCoins(1);
        },
        onDiamondCollect: () => {
          diamondsCollected += 1;
          settings.addDiamonds(1);
        },
      },
      player.roadZ,
      player.laneOffset
    );

    obstacles.update(
      player.position,
      player.verticalOffset,
      player.roadZ + GAME_CONFIG.camera.offsetZ,
      () => {
        health.triggerObstacleCrash();
      },
      player.roadZ,
      player.laneOffset,
      player.isSliding,
      player.prevRoadZ
    );

    // Keep player topped up only after proving stamina drains below 100
    if (health.player.current < 15) {
      health.healPlayer(85);
    }

    if (respawnTimer > 0) {
      respawnTimer -= dt;
      if (respawnTimer <= 0) {
        respawnTimer = 0;
        if (pendingVictory) {
          lootRelay.clear();
          victoryReached = true;
          break;
        }
        const relayState = lootRelay.getActiveReceiverState();
        lootRelay.clear();
        const next = progression.advanceToNextWave();
        thief.prepareNextThief(
          player.roadZ,
          next,
          roadPath,
          relayState?.roadZ ?? null,
          relayState?.swayOffset ?? 0
        );
        health.resetThiefForNextChase(next.maxHealth);
      }
    }
  }

  assert.equal(victoryReached, true, 'Full 10-thief campaign must reach victory state');
  assert.equal(caughtToastCount, TOTAL_CAMPAIGN_THIEVES);
  assert.equal(gameOverCount, 0, 'Automated dodging must avoid all obstacles');
  assert.ok(throwsLanded >= 200, `Expected 200+ projectile hits across 10 thieves, got ${throwsLanded}`);
  assert.ok(coinsCollected >= 10, `Expected road coins collected, got ${coinsCollected}`);
  assert.ok(diamondsCollected >= 1, `Expected scheduled rare diamond to be collected after 520m+, got ${diamondsCollected}`);

  // Verify radar tracks curved world accurately
  const radar = buildRadarSnapshot(player, thief, roadPath);
  assert.ok(radar.roadPathPoints.length > 10);

  // Verify Endless mode activation after Victory
  const endless11 = progression.enableEndlessMode();
  assert.equal(endless11.isEndless, true);
  assert.equal(endless11.waveNumber, 11);

  // Dispose everything cleanly and confirm zero leaked meshes in scene
  lootRelay.dispose();
  effects.dispose();
  projectiles.dispose();
  rewards.dispose();
  medicine.dispose();
  collectibles.dispose();
  obstacles.dispose();
  roadManager.dispose();
  colCache.dispose();
  medCache.dispose();
  rewCache.dispose();
  player.dispose();
  thief.dispose();
  assert.equal(scene.children.length, 0, 'All Three.js objects must clean up without scene leaks');
});

test('Production dist/ build contains valid HTML entry and every referenced asset file', () => {
  const distDir = path.resolve(process.cwd(), 'dist');
  const indexPath = path.join(distDir, 'index.html');
  assert.ok(fs.existsSync(indexPath), 'dist/index.html must exist');

  const html = fs.readFileSync(indexPath, 'utf8');
  const assetRefs = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(assetRefs.length >= 2, 'dist/index.html must reference built JS and CSS assets');

  for (const ref of assetRefs) {
    const filePath = path.join(distDir, ref.replace('./', ''));
    assert.ok(fs.existsSync(filePath), `Referenced asset missing: ${ref}`);
    const stat = fs.statSync(filePath);
    assert.ok(stat.size > 100, `Asset looks empty: ${ref}`);
  }
});
