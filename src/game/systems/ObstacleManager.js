import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';
import { sharedRoadPath } from '../world/RoadPath.js';

export class ObstacleManager {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.random = options.random ?? Math.random;
    this.roadPath = options.roadPath ?? sharedRoadPath;
    this.obstacles = [];
    this.nextSpawnZ = GAME_CONFIG.obstacles.firstSpawnZ;
    this.lastLaneIndex = -1;
    this.lastPlayerRoadZ = null;
    this.tempPos = new THREE.Vector3();

    this.geo = {
      // Medium: striped road barrier
      board: new THREE.BoxGeometry(2.1, 0.44, 0.18),
      stripe: new THREE.BoxGeometry(0.42, 0.46, 0.2),
      leg: new THREE.BoxGeometry(0.14, 0.96, 0.28),
      foot: new THREE.BoxGeometry(0.22, 0.08, 0.52),

      // Minor: traffic cone
      coneBody: new THREE.ConeGeometry(0.36, 0.86, 10),
      coneBand: new THREE.CylinderGeometry(0.22, 0.28, 0.18, 10),
      coneBase: new THREE.BoxGeometry(0.76, 0.08, 0.76),

      // Heavy: reinforced roadblock crate
      crateBox: new THREE.BoxGeometry(2.15, 1.05, 0.92),
      crateStripe: new THREE.BoxGeometry(2.2, 0.2, 0.95),

      // Overhead Slide Gate: tall portal posts + suspended sign beam at y ~ 1.45
      gatePost: new THREE.BoxGeometry(0.16, 2.25, 0.2),
      gateBeam: new THREE.BoxGeometry(2.35, 0.58, 0.22),
      gateStripe: new THREE.BoxGeometry(0.42, 0.6, 0.24),
    };

    this.mat = {
      orange: new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 }),
      white: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }),
      metal: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }),
      hazardYellow: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.48 }),
      heavyDark: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.62 }),
      gateRed: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }),
    };

    this.#ensureUpcomingSpawns(0);
  }

  #pickFairLaneIndex() {
    const laneCount = GAME_CONFIG.lanes.length;
    let laneIndex = Math.floor(this.random() * laneCount);
    if (laneIndex === this.lastLaneIndex && laneCount > 1) {
      laneIndex = (laneIndex + 1 + Math.floor(this.random() * (laneCount - 1))) % laneCount;
    }
    this.lastLaneIndex = laneIndex;
    return laneIndex;
  }

  #pickSeverity() {
    const severities = GAME_CONFIG.obstacles.severities;
    const roll = this.random();
    if (roll < 0.26) return severities.cone;
    if (roll < 0.62) return severities.barrier;
    if (roll < 0.82) return severities.gate;
    return severities.crate;
  }

  #ensureUpcomingSpawns(playerRoadZ) {
    const cfg = GAME_CONFIG.obstacles;
    const horizonZ = playerRoadZ - cfg.lookAheadDistance;

    while (this.nextSpawnZ > horizonZ) {
      this.#spawnObstacle(this.nextSpawnZ);
      const spacing =
        cfg.spawnSpacingMin +
        this.random() * (cfg.spawnSpacingMax - cfg.spawnSpacingMin);
      this.nextSpawnZ -= spacing;
    }
  }

  #buildObstacleVisual(severityId) {
    const root = new THREE.Group();

    if (severityId === 'cone') {
      const base = new THREE.Mesh(this.geo.coneBase, this.mat.orange);
      base.position.y = 0.04;
      base.castShadow = true;
      root.add(base);

      const body = new THREE.Mesh(this.geo.coneBody, this.mat.orange);
      body.position.y = 0.48;
      body.castShadow = true;
      root.add(body);

      const band = new THREE.Mesh(this.geo.coneBand, this.mat.white);
      band.position.y = 0.52;
      root.add(band);
      return root;
    }

    if (severityId === 'crate') {
      const box = new THREE.Mesh(this.geo.crateBox, this.mat.heavyDark);
      box.position.y = 0.53;
      box.castShadow = true;
      box.receiveShadow = true;
      root.add(box);

      for (const yOff of [0.3, 0.78]) {
        const stripe = new THREE.Mesh(this.geo.crateStripe, this.mat.hazardYellow);
        stripe.position.y = yOff;
        root.add(stripe);
      }
      return root;
    }

    if (severityId === 'gate') {
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(this.geo.gatePost, this.mat.metal);
        post.position.set(side * 1.1, 1.12, 0);
        post.castShadow = true;
        root.add(post);
      }
      const beam = new THREE.Mesh(this.geo.gateBeam, this.mat.gateRed);
      beam.position.y = 1.62;
      beam.castShadow = true;
      root.add(beam);

      for (const xOff of [-0.7, 0, 0.7]) {
        const stripe = new THREE.Mesh(this.geo.gateStripe, this.mat.white);
        stripe.position.set(xOff, 1.62, 0);
        root.add(stripe);
      }
      return root;
    }

    // Default: medium road barrier
    const board = new THREE.Mesh(this.geo.board, this.mat.orange);
    board.position.y = 0.72;
    board.castShadow = true;
    root.add(board);

    for (const xOff of [-0.62, 0, 0.62]) {
      const stripe = new THREE.Mesh(this.geo.stripe, this.mat.white);
      stripe.position.set(xOff, 0.72, 0);
      root.add(stripe);
    }

    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(this.geo.leg, this.mat.metal);
      leg.position.set(side * 0.85, 0.48, 0);
      leg.castShadow = true;
      root.add(leg);

      const foot = new THREE.Mesh(this.geo.foot, this.mat.metal);
      foot.position.set(side * 0.85, 0.04, 0);
      root.add(foot);
    }

    return root;
  }

  #spawnObstacle(roadZ) {
    const laneIndex = this.#pickFairLaneIndex();
    const severity = this.#pickSeverity();
    const laneOffset = GAME_CONFIG.lanes[laneIndex];
    const s = this.roadPath.sampleAt(roadZ);

    const worldX = s.centerX + laneOffset * s.rightX;
    const worldY = s.elevationY;
    const worldZ = s.centerZ + laneOffset * s.rightZ;

    const root = this.#buildObstacleVisual(severity.id);
    root.position.set(worldX, worldY, worldZ);
    root.rotation.order = 'YXZ';
    root.rotation.set(s.pitch, s.yaw, 0);

    this.scene.add(root);
    this.obstacles.push({
      laneIndex,
      laneOffset,
      severity: severity.id,
      name: severity.name,
      damage: severity.damage,
      hitRadiusX: severity.hitRadiusX,
      hitRadiusZ: severity.hitRadiusZ,
      clearJumpHeight: severity.clearJumpHeight,
      requiresSlide: Boolean(severity.requiresSlide),
      roadZ,
      x: worldX,
      y: worldY,
      z: worldZ,
      root,
    });
  }

  hasObstacleNear(
    roadZ,
    laneIndex,
    minGapZ = GAME_CONFIG.obstacles.minObstacleGapZ
  ) {
    const gap = minGapZ ?? GAME_CONFIG.obstacles.minObstacleGapZ ?? 10.0;
    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];
      if (obs.laneIndex === laneIndex && Math.abs(obs.roadZ - roadZ) < gap) {
        return true;
      }
    }
    return false;
  }

  update(
    playerPos,
    playerJumpY,
    cameraZ,
    onHit,
    playerRoadZ = playerPos.z,
    playerLaneOffset = playerPos.x,
    playerIsSliding = false,
    prevPlayerRoadZ = this.lastPlayerRoadZ
  ) {
    this.#ensureUpcomingSpawns(playerRoadZ);
    const sweepStartZ =
      prevPlayerRoadZ !== null && prevPlayerRoadZ !== undefined
        ? Math.max(prevPlayerRoadZ, playerRoadZ)
        : playerRoadZ;
    const sweepEndZ =
      prevPlayerRoadZ !== null && prevPlayerRoadZ !== undefined
        ? Math.min(prevPlayerRoadZ, playerRoadZ)
        : playerRoadZ;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];

      if (obs.roadZ > cameraZ + 12) {
        this.scene.remove(obs.root);
        this.obstacles.splice(i, 1);
        continue;
      }

      const dLane = Math.abs(obs.laneOffset - playerLaneOffset);
      const sweptHitZ =
        sweepStartZ >= obs.roadZ - obs.hitRadiusZ &&
        sweepEndZ <= obs.roadZ + obs.hitRadiusZ;
      const cleared = obs.requiresSlide
        ? playerIsSliding
        : playerJumpY >= obs.clearJumpHeight;

      if (dLane <= obs.hitRadiusX && sweptHitZ && !cleared) {
        this.tempPos.set(obs.x, obs.y + (obs.requiresSlide ? 1.4 : 0.75), obs.z);
        this.scene.remove(obs.root);
        this.obstacles.splice(i, 1);
        onHit?.(this.tempPos, obs.damage, obs.severity, obs.name);
      }
    }

    this.lastPlayerRoadZ = playerRoadZ;
  }

  clearObstaclesNear(playerRoadZ, aheadDist = 28, behindDist = 12) {
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      if (
        obs.roadZ <= playerRoadZ + behindDist &&
        obs.roadZ >= playerRoadZ - aheadDist
      ) {
        this.scene.remove(obs.root);
        this.obstacles.splice(i, 1);
      }
    }
  }

  reset() {
    for (const obs of this.obstacles) {
      this.scene.remove(obs.root);
    }
    this.obstacles = [];
    this.lastPlayerRoadZ = null;
    this.nextSpawnZ = GAME_CONFIG.obstacles.firstSpawnZ;
    this.lastLaneIndex = -1;
    this.#ensureUpcomingSpawns(0);
  }

  dispose() {
    for (const obs of this.obstacles) {
      this.scene.remove(obs.root);
    }
    this.obstacles = [];
    Object.values(this.geo).forEach((g) => g.dispose());
    Object.values(this.mat).forEach((m) => m.dispose());
  }
}
