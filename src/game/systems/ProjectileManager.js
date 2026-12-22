import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';

function segmentPointDistanceSq(ax, ay, az, bx, by, bz, px, py, pz) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;

  const abLenSq = abx * abx + aby * aby + abz * abz;
  if (abLenSq <= 1e-8) {
    return apx * apx + apy * apy + apz * apz;
  }

  const t = THREE.MathUtils.clamp(
    (apx * abx + apy * aby + apz * abz) / abLenSq,
    0,
    1
  );
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;

  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  return dx * dx + dy * dy + dz * dz;
}

export class ProjectileManager {
  constructor(scene, modelCache) {
    this.scene = scene;
    this.modelCache = modelCache;
    this.projectiles = [];
    this.prevThiefPos = new THREE.Vector3();
    this.hasPrevThief = false;
  }

  spawn(spec, originPos, thiefPos, options = {}) {
    const { root, model } = this.modelCache.createMesh(spec.id, {
      includeGroundRing: false,
    });

    root.position.copy(originPos);
    this.scene.add(root);

    const dz = Math.max(2, (options.playerRoadZ ?? originPos.z) - (options.thiefRoadZ ?? thiefPos.z));
    const closingSpeed = Math.max(
      12,
      GAME_CONFIG.projectiles.forwardSpeed - GAME_CONFIG.baseRunSpeed
    );
    const estFlightTime = dz / closingSpeed;

    this.projectiles.push({
      spec,
      root,
      model,
      roadPath: options.roadPath ?? null,
      roadZ: options.playerRoadZ ?? originPos.z,
      laneOffset: options.playerLaneOffset ?? originPos.x,
      age: 0,
      estFlightTime,
      startHeightOffset: options.roadPath
        ? originPos.y -
          options.roadPath.sampleAt(options.playerRoadZ ?? originPos.z).elevationY
        : originPos.y,
      targetHeightOffset: 1.05,
    });
  }

  update(dt, playerPos, thiefPos, onHit, roadCtx = null) {
    const cfg = GAME_CONFIG.projectiles;

    if (!this.hasPrevThief) {
      this.prevThiefPos.copy(thiefPos);
      this.hasPrevThief = true;
    }

    const thiefDeltaX = thiefPos.x - this.prevThiefPos.x;
    const thiefDeltaY = thiefPos.y - this.prevThiefPos.y;
    const thiefDeltaZ = thiefPos.z - this.prevThiefPos.z;

    const pRoadZ = roadCtx?.playerRoadZ ?? playerPos.z;
    const tLaneOffset = roadCtx?.thiefLaneOffset ?? thiefPos.x;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      const prevX = proj.root.position.x;
      const prevY = proj.root.position.y;
      const prevZ = proj.root.position.z;

      proj.age += dt;
      const progress = Math.min(proj.age / Math.max(proj.estFlightTime, 0.12), 1.15);
      const baseHeight = THREE.MathUtils.lerp(
        proj.startHeightOffset,
        proj.targetHeightOffset,
        Math.min(progress, 1)
      );
      const arcLift = Math.sin(Math.min(progress, 1) * Math.PI) * 0.65;

      let nextX;
      let nextY;
      let nextZ;

      if (proj.roadPath) {
        proj.roadZ -= cfg.forwardSpeed * dt;
        const laneLerp = 1 - Math.exp(-cfg.homingStrength * dt);
        proj.laneOffset = THREE.MathUtils.lerp(proj.laneOffset, tLaneOffset, laneLerp);

        const s = proj.roadPath.sampleAt(proj.roadZ);
        nextX = s.centerX + proj.laneOffset * s.rightX;
        nextY = s.elevationY + baseHeight + arcLift;
        nextZ = s.centerZ + proj.laneOffset * s.rightZ;
      } else {
        nextZ = prevZ - cfg.forwardSpeed * dt;
        const xLerp = 1 - Math.exp(-cfg.homingStrength * dt);
        nextX = THREE.MathUtils.lerp(prevX, thiefPos.x, xLerp);
        nextY = baseHeight + arcLift;
        proj.roadZ = nextZ;
      }

      proj.root.position.set(nextX, nextY, nextZ);

      proj.model.rotation.x -= 14 * dt;
      proj.model.rotation.z += 9 * dt;

      const relEndX = nextX - thiefDeltaX;
      const relEndY = nextY - thiefDeltaY;
      const relEndZ = nextZ - thiefDeltaZ;
      const hitRadius = cfg.thiefHitRadius + proj.spec.radius;

      const distSq = segmentPointDistanceSq(
        prevX,
        prevY,
        prevZ,
        relEndX,
        relEndY,
        relEndZ,
        this.prevThiefPos.x,
        this.prevThiefPos.y + 1.05,
        this.prevThiefPos.z
      );

      if (distSq <= hitRadius * hitRadius) {
        const hitPos = new THREE.Vector3(thiefPos.x, thiefPos.y + 1.0, thiefPos.z);
        this.scene.remove(proj.root);
        this.projectiles.splice(i, 1);
        onHit?.(proj.spec, hitPos);
        continue;
      }

      if (pRoadZ - proj.roadZ > cfg.maxRelativeTravelZ) {
        this.scene.remove(proj.root);
        this.projectiles.splice(i, 1);
      }
    }

    this.prevThiefPos.copy(thiefPos);
  }

  reset() {
    this.dispose();
  }

  dispose() {
    for (const proj of this.projectiles) {
      this.scene.remove(proj.root);
    }
    this.projectiles = [];
    this.hasPrevThief = false;
  }
}
