import * as THREE from 'three';
import {
  GAME_CONFIG,
  MEDICINE_TYPES,
  MEDICINE_TYPE_IDS,
} from '../config.js';
import { sharedRoadPath } from '../world/RoadPath.js';
import { pickUnblockedLane } from './PickupUtils.js';

export class MedicineManager {
  constructor(scene, modelCache, options = {}) {
    this.scene = scene;
    this.modelCache = modelCache;
    this.random = options.random ?? Math.random;
    this.roadPath = options.roadPath ?? sharedRoadPath;
    this.isSpotBlocked = options.isSpotBlocked ?? null;
    this.pickups = [];
    this.nextSpawnZ = GAME_CONFIG.medicine.firstSpawnZ;
    this.elapsed = 0;
    this.tempPos = new THREE.Vector3();

    this.#ensureUpcomingSpawns(0);
  }

  #ensureUpcomingSpawns(playerRoadZ) {
    const cfg = GAME_CONFIG.medicine;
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
    const typeIndex = Math.floor(this.random() * MEDICINE_TYPE_IDS.length);
    const laneIndex = pickUnblockedLane(
      GAME_CONFIG.lanes.length,
      Math.floor(this.random() * GAME_CONFIG.lanes.length),
      this.isSpotBlocked,
      roadZ,
      GAME_CONFIG.medicine.minObstacleGapZ
    );

    const typeId = MEDICINE_TYPE_IDS[typeIndex];
    const spec = MEDICINE_TYPES[typeId];
    const laneOffset = GAME_CONFIG.lanes[laneIndex];

    const s = this.roadPath.sampleAt(roadZ);
    const worldX = s.centerX + laneOffset * s.rightX;
    const worldY = s.elevationY;
    const worldZ = s.centerZ + laneOffset * s.rightZ;

    const { root, model } = this.modelCache.createMesh(typeId);
    root.position.set(worldX, worldY, worldZ);
    root.rotation.order = 'YXZ';
    root.rotation.set(s.pitch, s.yaw, 0);
    model.position.y = 0.65;
    this.scene.add(root);

    this.pickups.push({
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
    onCollect,
    playerRoadZ = playerPos.z,
    playerLaneOffset = playerPos.x
  ) {
    const cfg = GAME_CONFIG.medicine;
    this.elapsed += dt;

    this.#ensureUpcomingSpawns(playerRoadZ);

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pickup = this.pickups[i];

      pickup.model.rotation.y += cfg.rotateSpeed * dt;
      pickup.model.position.y =
        0.65 + Math.sin(this.elapsed * 3.4 + pickup.phase) * 0.12;

      if (pickup.roadZ > cameraZ + 12) {
        this.scene.remove(pickup.root);
        this.pickups.splice(i, 1);
        continue;
      }

      const dLane = Math.abs(pickup.laneOffset - playerLaneOffset);
      const dZ = Math.abs(pickup.roadZ - playerRoadZ);
      if (
        dLane <= cfg.pickupRadiusX &&
        dZ <= cfg.pickupRadiusZ &&
        playerJumpY <= cfg.pickupMaxJumpY
      ) {
        this.tempPos.set(pickup.x, pickup.y + 0.72, pickup.z);
        this.scene.remove(pickup.root);
        this.pickups.splice(i, 1);
        onCollect?.(pickup.spec, this.tempPos);
      }
    }
  }

  reset() {
    this.dispose();
    this.nextSpawnZ = GAME_CONFIG.medicine.firstSpawnZ;
    this.elapsed = 0;
    this.#ensureUpcomingSpawns(0);
  }

  dispose() {
    for (const pickup of this.pickups) {
      this.scene.remove(pickup.root);
    }
    this.pickups = [];
  }
}
