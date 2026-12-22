import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';
import { sharedRoadPath } from '../world/RoadPath.js';
import { pickUnblockedLane } from './PickupUtils.js';

/**
 * Manages frequent gold Coin trails and ultra-rare sparkling Diamonds
 * along the single continuous turning road.
 */
export class RewardManager {
  constructor(scene, modelCache, options = {}) {
    this.scene = scene;
    this.modelCache = modelCache;
    this.random = options.random ?? Math.random;
    this.roadPath = options.roadPath ?? sharedRoadPath;
    this.isSpotBlocked = options.isSpotBlocked ?? null;
    this.coins = [];
    this.diamonds = [];
    this.elapsed = 0;
    this.tempPos = new THREE.Vector3();
    this.lastCoinLaneIndex = -1;

    this.nextCoinTrailZ = GAME_CONFIG.rewards.coins.firstSpawnZ;
    this.nextDiamondTargetDistance = null;
    this.diamondSpawnedThisTier = false;
    this.nextUltraLongCheckDistance = GAME_CONFIG.rewards.diamonds.ultraLongBaseDistance;

    this.#scheduleDiamondForRun();
    this.#ensureUpcomingSpawns(0);
  }

  /**
   * Roughly ~1 in 5 runs schedules a diamond:
   * - Never spawns quickly at the start (>= 520m)
   * - Roughly half of diamond runs schedule at mid-distance (520m..980m)
   * - Roughly half reserve the diamond for long-play endurance (1500m..2500m)
   * - Remaining runs only have a rare chance on ultra-long survival (2700m+)
   */
  #scheduleDiamondForRun() {
    const cfg = GAME_CONFIG.rewards.diamonds;
    const roll = this.random();
    this.diamondSpawnedThisTier = false;
    this.nextUltraLongCheckDistance = cfg.ultraLongBaseDistance;

    if (roll < cfg.earlyRunChance) {
      this.nextDiamondTargetDistance =
        cfg.earlyDistanceMin +
        this.random() * (cfg.earlyDistanceMax - cfg.earlyDistanceMin);
    } else if (roll < cfg.earlyRunChance + cfg.longRunChance) {
      this.nextDiamondTargetDistance =
        cfg.longDistanceMin +
        this.random() * (cfg.longDistanceMax - cfg.longDistanceMin);
    } else {
      this.nextDiamondTargetDistance = null;
    }
  }

  #ensureUpcomingSpawns(playerRoadZ) {
    const coinCfg = GAME_CONFIG.rewards.coins;
    const coinHorizonZ = playerRoadZ - coinCfg.lookAheadDistance;

    while (this.nextCoinTrailZ > coinHorizonZ) {
      this.#spawnCoinTrail(this.nextCoinTrailZ);
      const trailGap =
        coinCfg.trailGapMin +
        this.random() * (coinCfg.trailGapMax - coinCfg.trailGapMin);
      this.nextCoinTrailZ -= trailGap;
    }

    const diaCfg = GAME_CONFIG.rewards.diamonds;
    const lookAheadDist = Math.max(0, -(playerRoadZ - diaCfg.lookAheadDistance));

    // Check ultra-long milestone roll for players surviving very deep into a non-diamond run
    if (
      this.nextDiamondTargetDistance === null &&
      lookAheadDist >= this.nextUltraLongCheckDistance
    ) {
      if (this.random() < diaCfg.ultraLongChance) {
        this.nextDiamondTargetDistance =
          this.nextUltraLongCheckDistance + 40 + this.random() * 140;
        this.diamondSpawnedThisTier = false;
      }
      this.nextUltraLongCheckDistance += diaCfg.ultraLongInterval;
    }

    if (
      this.nextDiamondTargetDistance !== null &&
      !this.diamondSpawnedThisTier &&
      lookAheadDist >= this.nextDiamondTargetDistance
    ) {
      this.#spawnDiamond(-this.nextDiamondTargetDistance);
      this.diamondSpawnedThisTier = true;
      // Allow another ultra-long diamond far later if player keeps surviving
      this.nextUltraLongCheckDistance = Math.max(
        this.nextUltraLongCheckDistance,
        this.nextDiamondTargetDistance + diaCfg.ultraLongInterval
      );
      this.nextDiamondTargetDistance = null;
    }
  }

  #spawnCoinTrail(startRoadZ) {
    const cfg = GAME_CONFIG.rewards.coins;
    const countSpan = cfg.trailCountMax - cfg.trailCountMin + 1;
    const count = cfg.trailCountMin + Math.floor(this.random() * countSpan);

    let preferredLane = Math.floor(this.random() * GAME_CONFIG.lanes.length);
    if (preferredLane === this.lastCoinLaneIndex && GAME_CONFIG.lanes.length > 1) {
      preferredLane = (preferredLane + 1) % GAME_CONFIG.lanes.length;
    }
    this.lastCoinLaneIndex = preferredLane;

    for (let i = 0; i < count; i++) {
      const roadZ = startRoadZ - i * cfg.coinStepZ;
      const laneIndex = pickUnblockedLane(
        GAME_CONFIG.lanes.length,
        preferredLane,
        this.isSpotBlocked,
        roadZ,
        cfg.minObstacleGapZ
      );
      const laneOffset = GAME_CONFIG.lanes[laneIndex];
      const s = this.roadPath.sampleAt(roadZ);
      const worldX = s.centerX + laneOffset * s.rightX;
      const worldY = s.elevationY;
      const worldZ = s.centerZ + laneOffset * s.rightZ;

      const { root, model } = this.modelCache.createCoinMesh();
      root.position.set(worldX, worldY, worldZ);
      root.rotation.order = 'YXZ';
      root.rotation.set(s.pitch, s.yaw, 0);
      model.position.y = 0.72;
      this.scene.add(root);

      this.coins.push({
        laneIndex,
        laneOffset,
        roadZ,
        x: worldX,
        y: worldY,
        z: worldZ,
        root,
        model,
        phase: this.random() * Math.PI * 2 + i * 0.45,
      });
    }
  }

  #spawnDiamond(roadZ) {
    const cfg = GAME_CONFIG.rewards.diamonds;
    const laneIndex = pickUnblockedLane(
      GAME_CONFIG.lanes.length,
      Math.floor(this.random() * GAME_CONFIG.lanes.length),
      this.isSpotBlocked,
      roadZ,
      cfg.minObstacleGapZ
    );
    const laneOffset = GAME_CONFIG.lanes[laneIndex];
    const s = this.roadPath.sampleAt(roadZ);
    const worldX = s.centerX + laneOffset * s.rightX;
    const worldY = s.elevationY;
    const worldZ = s.centerZ + laneOffset * s.rightZ;

    const { root, model } = this.modelCache.createDiamondMesh();
    root.position.set(worldX, worldY, worldZ);
    root.rotation.order = 'YXZ';
    root.rotation.set(s.pitch, s.yaw, 0);
    model.position.y = 0.96;
    this.scene.add(root);

    this.diamonds.push({
      laneIndex,
      laneOffset,
      roadZ,
      x: worldX,
      y: worldY,
      z: worldZ,
      root,
      model,
      phase: this.random() * Math.PI * 2,
    });
  }

  update(
    dt,
    playerPos,
    playerJumpY,
    cameraZ,
    { onCoinCollect, onDiamondCollect } = {},
    playerRoadZ = playerPos.z,
    playerLaneOffset = playerPos.x
  ) {
    const coinCfg = GAME_CONFIG.rewards.coins;
    const diaCfg = GAME_CONFIG.rewards.diamonds;
    this.elapsed += dt;

    this.#ensureUpcomingSpawns(playerRoadZ);

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const coin = this.coins[i];
      coin.model.rotation.y += coinCfg.rotateSpeed * dt;
      coin.model.position.y = 0.72 + Math.sin(this.elapsed * 4.4 + coin.phase) * 0.1;

      if (coin.roadZ > cameraZ + 12) {
        this.scene.remove(coin.root);
        this.coins.splice(i, 1);
        continue;
      }

      const dLane = Math.abs(coin.laneOffset - playerLaneOffset);
      const dZ = Math.abs(coin.roadZ - playerRoadZ);
      if (
        dLane <= coinCfg.pickupRadiusX &&
        dZ <= coinCfg.pickupRadiusZ &&
        playerJumpY <= coinCfg.pickupMaxJumpY
      ) {
        this.tempPos.set(coin.x, coin.y + 0.75, coin.z);
        this.scene.remove(coin.root);
        this.coins.splice(i, 1);
        onCoinCollect?.(coinCfg.scoreValue, this.tempPos);
      }
    }

    for (let i = this.diamonds.length - 1; i >= 0; i--) {
      const diamond = this.diamonds[i];
      diamond.model.rotation.y += diaCfg.rotateSpeed * dt;
      diamond.model.position.y = 0.96 + Math.sin(this.elapsed * 3.2 + diamond.phase) * 0.14;

      if (diamond.roadZ > cameraZ + 12) {
        this.scene.remove(diamond.root);
        this.diamonds.splice(i, 1);
        continue;
      }

      const dLane = Math.abs(diamond.laneOffset - playerLaneOffset);
      const dZ = Math.abs(diamond.roadZ - playerRoadZ);
      if (
        dLane <= diaCfg.pickupRadiusX &&
        dZ <= diaCfg.pickupRadiusZ &&
        playerJumpY <= diaCfg.pickupMaxJumpY
      ) {
        this.tempPos.set(diamond.x, diamond.y + 0.95, diamond.z);
        this.scene.remove(diamond.root);
        this.diamonds.splice(i, 1);
        onDiamondCollect?.(diaCfg.scoreValue, this.tempPos);
      }
    }
  }

  reset() {
    this.dispose();
    this.elapsed = 0;
    this.lastCoinLaneIndex = -1;
    this.nextCoinTrailZ = GAME_CONFIG.rewards.coins.firstSpawnZ;
    this.#scheduleDiamondForRun();
    this.#ensureUpcomingSpawns(0);
  }

  dispose() {
    for (const coin of this.coins) this.scene.remove(coin.root);
    for (const diamond of this.diamonds) this.scene.remove(diamond.root);
    this.coins = [];
    this.diamonds = [];
  }
}
