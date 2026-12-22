import * as THREE from 'three';
import {
  GAME_CONFIG,
  THROWABLE_OBJECTS,
  THROWABLE_OBJECT_IDS,
} from '../config.js';
import { sharedRoadPath } from '../world/RoadPath.js';
import { pickUnblockedLane } from './PickupUtils.js';

export class CollectibleManager {
  constructor(scene, modelCache, options = {}) {
    this.scene = scene;
    this.modelCache = modelCache;
    this.random = options.random ?? Math.random;
    this.roadPath = options.roadPath ?? sharedRoadPath;
    this.isSpotBlocked = options.isSpotBlocked ?? null;
    this.items = [];
    this.nextSpawnZ = GAME_CONFIG.collectibles.firstSpawnZ;
    this.lastTypeIndex = -1;
    this.elapsed = 0;
    this.tempPos = new THREE.Vector3();

    this.#ensureUpcomingSpawns(0);
  }

  #ensureUpcomingSpawns(playerRoadZ) {
    const cfg = GAME_CONFIG.collectibles;
    const horizonZ = playerRoadZ - cfg.lookAheadDistance;

    while (this.nextSpawnZ > horizonZ) {
      this.#spawnOne(this.nextSpawnZ);
      const spacing =
        cfg.spawnSpacingMin +
        this.random() * (cfg.spawnSpacingMax - cfg.spawnSpacingMin);
      this.nextSpawnZ -= spacing;
    }
  }

  #spawnOne(roadZ) {
    const typeCount = THROWABLE_OBJECT_IDS.length;
    let typeIndex = Math.floor(this.random() * typeCount);
    if (typeIndex === this.lastTypeIndex && typeCount > 1) {
      typeIndex = (typeIndex + 1) % typeCount;
    }
    this.lastTypeIndex = typeIndex;

    const laneIndex = pickUnblockedLane(
      GAME_CONFIG.lanes.length,
      Math.floor(this.random() * GAME_CONFIG.lanes.length),
      this.isSpotBlocked,
      roadZ,
      GAME_CONFIG.collectibles.minObstacleGapZ
    );

    const typeId = THROWABLE_OBJECT_IDS[typeIndex];
    const spec = THROWABLE_OBJECTS[typeId];
    const laneOffset = GAME_CONFIG.lanes[laneIndex];

    const s = this.roadPath.sampleAt(roadZ);
    const worldX = s.centerX + laneOffset * s.rightX;
    const worldY = s.elevationY;
    const worldZ = s.centerZ + laneOffset * s.rightZ;

    const { root, model } = this.modelCache.createMesh(typeId, {
      includeGroundRing: true,
    });
    root.position.set(worldX, worldY, worldZ);
    root.rotation.order = 'YXZ';
    root.rotation.set(s.pitch, s.yaw, 0);
    model.position.y = 0.62;
    this.scene.add(root);

    this.items.push({
      spec,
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
    inventory,
    onCollect,
    playerRoadZ = playerPos.z,
    playerLaneOffset = playerPos.x
  ) {
    const cfg = GAME_CONFIG.collectibles;
    this.elapsed += dt;

    this.#ensureUpcomingSpawns(playerRoadZ);

    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];

      item.model.rotation.y += cfg.rotateSpeed * dt;
      item.model.position.y = 0.62 + Math.sin(this.elapsed * 3.6 + item.phase) * 0.1;

      if (item.roadZ > cameraZ + 12) {
        this.scene.remove(item.root);
        this.items.splice(i, 1);
        continue;
      }

      const dLane = Math.abs(item.laneOffset - playerLaneOffset);
      const dZ = Math.abs(item.roadZ - playerRoadZ);
      if (
        dLane <= cfg.pickupRadiusX &&
        dZ <= cfg.pickupRadiusZ &&
        playerJumpY <= cfg.pickupMaxJumpY
      ) {
        if (inventory.collect(item.spec)) {
          this.tempPos.set(item.x, item.y + 0.7, item.z);
          this.scene.remove(item.root);
          this.items.splice(i, 1);
          onCollect?.(item.spec, this.tempPos);
        }
      }
    }
  }

  reset() {
    this.dispose();
    this.nextSpawnZ = GAME_CONFIG.collectibles.firstSpawnZ;
    this.lastTypeIndex = -1;
    this.elapsed = 0;
    this.#ensureUpcomingSpawns(0);
  }

  dispose() {
    for (const item of this.items) {
      this.scene.remove(item.root);
    }
    this.items = [];
  }
}
