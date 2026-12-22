import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';

export class CameraController {
  constructor(aspect) {
    const cfg = GAME_CONFIG.camera;
    this.aspect = Math.max(0.2, aspect || 16 / 9);
    this.camera = new THREE.PerspectiveCamera(cfg.fov, this.aspect, cfg.near, cfg.far);
    this.currentLookAt = new THREE.Vector3(0, cfg.lookAtY, cfg.lookAtZOffset);
    this.targetPos = new THREE.Vector3();
    this.targetLookAt = new THREE.Vector3();
    this.menuTime = 0;
    this.introBlend = 0;
    this.smoothYaw = 0;
    this.smoothLaneOffset = 0;

    this.#syncFovForAspect();
    this.snapToPlayer(0, 0);
  }

  getResponsiveConfig() {
    const cfg = GAME_CONFIG.camera;
    const portraitMix =
      this.aspect < 1 ? THREE.MathUtils.clamp((1 - this.aspect) / 0.52, 0, 1) : 0;

    return {
      portraitMix,
      fov: THREE.MathUtils.lerp(cfg.fov, 68, portraitMix),
      offsetXFactor: THREE.MathUtils.lerp(cfg.offsetXFactor, 0.72, portraitMix),
      offsetY: THREE.MathUtils.lerp(cfg.offsetY, 5.25, portraitMix),
      offsetZ: THREE.MathUtils.lerp(cfg.offsetZ, 9.6, portraitMix),
      lookAtXFactor: THREE.MathUtils.lerp(cfg.lookAtXFactor, 0.58, portraitMix),
      lookAtY: THREE.MathUtils.lerp(cfg.lookAtY, 1.0, portraitMix),
      lookAtZOffset: THREE.MathUtils.lerp(cfg.lookAtZOffset, -11.5, portraitMix),
      followSmoothness: cfg.followSmoothness,
    };
  }

  #syncFovForAspect() {
    const profile = this.getResponsiveConfig();
    if (Math.abs(this.camera.fov - profile.fov) > 0.05) {
      this.camera.fov = profile.fov;
      this.camera.updateProjectionMatrix();
    }
    return profile;
  }

  snapToMenuShowcase() {
    this.menuTime = 0;
    this.introBlend = 0;
    this.smoothYaw = 0;
    this.smoothLaneOffset = 0;
    const { portraitMix } = this.#syncFovForAspect();

    if (portraitMix > 0.1) {
      this.camera.position.set(1.65, 2.55, 6.9);
      this.currentLookAt.set(-0.25, 0.25, -4.5);
    } else {
      this.camera.position.set(2.45, 2.15, 4.35);
      this.currentLookAt.set(0.15, 1.32, -3.5);
    }
    this.camera.lookAt(this.currentLookAt);
  }

  startIntroTransition() {
    this.introBlend = 0;
  }

  updateMenuShowcase(dt) {
    this.menuTime += dt;
    const { portraitMix } = this.#syncFovForAspect();
    const swayX = Math.sin(this.menuTime * 0.7) * (portraitMix > 0.1 ? 0.18 : 0.28);
    const swayY = Math.cos(this.menuTime * 0.9) * 0.08;

    if (portraitMix > 0.1) {
      this.camera.position.set(1.65 + swayX, 2.55 + swayY, 6.9);
      this.currentLookAt.set(-0.25, 0.25, -4.5);
    } else {
      this.camera.position.set(2.45 + swayX, 2.15 + swayY, 4.35);
      this.currentLookAt.set(0.15, 1.32, -3.5);
    }
    this.camera.lookAt(this.currentLookAt);
  }

  snapToPlayer(playerX, playerZ) {
    const cfg = this.#syncFovForAspect();
    this.smoothYaw = 0;
    this.smoothLaneOffset = playerX;
    this.camera.position.set(
      playerX * cfg.offsetXFactor,
      cfg.offsetY,
      playerZ + cfg.offsetZ
    );
    this.currentLookAt.set(
      playerX * cfg.lookAtXFactor,
      cfg.lookAtY,
      playerZ + cfg.lookAtZOffset
    );
    this.camera.lookAt(this.currentLookAt);
  }

  update(
    playerX,
    playerZ,
    dt,
    playerJumpY = 0,
    roadPath = null,
    playerRoadZ = playerZ,
    laneOffset = playerX
  ) {
    const cfg = this.#syncFovForAspect();
    const safeDt = Math.max(dt, 0);
    const smoothFactor = 1 - Math.exp(-cfg.followSmoothness * safeDt);
    const jumpFollow = Math.max(0, playerJumpY) * (0.22 + 0.08 * cfg.portraitMix);

    if (this.introBlend > 0) {
      this.introBlend = Math.max(0, this.introBlend - safeDt * 1.8);
    }

    if (roadPath) {
      const atPlayer = roadPath.sampleAt(playerRoadZ);
      const ahead = roadPath.sampleAt(playerRoadZ + cfg.lookAtZOffset);
      const preview = roadPath.sampleAt(playerRoadZ - 9.0);

      // Blend player road yaw with gentle bend preview so 90° turns rotate smoothly
      const desiredYaw = atPlayer.yaw * 0.72 + preview.yaw * 0.28;
      const yawRate = 8.5 + 3.0 * cfg.portraitMix;
      const yawLerp = 1 - Math.exp(-yawRate * safeDt);
      this.smoothYaw = THREE.MathUtils.lerp(this.smoothYaw, desiredYaw, yawLerp);
      const laneRate = cfg.followSmoothness + 3.0 * cfg.portraitMix;
      this.smoothLaneOffset = THREE.MathUtils.lerp(
        this.smoothLaneOffset,
        laneOffset,
        1 - Math.exp(-laneRate * safeDt)
      );

      // Orbit behind player along the smoothed 3D tangent around any 90° left/right turn
      const backX = Math.sin(this.smoothYaw);
      const backZ = Math.cos(this.smoothYaw);
      const rawCamX =
        atPlayer.centerX +
        this.smoothLaneOffset * cfg.offsetXFactor * atPlayer.rightX +
        backX * cfg.offsetZ;
      const rawCamZ =
        atPlayer.centerZ +
        this.smoothLaneOffset * cfg.offsetXFactor * atPlayer.rightZ +
        backZ * cfg.offsetZ;

      // Tangent-invariant corridor clamp (safe on 0°, +90° left, and -90° right turns)
      const camRoadSample = roadPath.sampleAt(playerRoadZ + cfg.offsetZ);
      const dxRoad = rawCamX - camRoadSample.centerX;
      const dzRoad = rawCamZ - camRoadSample.centerZ;
      const alongRoad = dxRoad * camRoadSample.forwardX + dzRoad * camRoadSample.forwardZ;
      const latRoad = dxRoad * camRoadSample.rightX + dzRoad * camRoadSample.rightZ;
      const maxCorridorLat = GAME_CONFIG.roadWidth * 0.5 + 0.5;
      const clampedLat = THREE.MathUtils.clamp(latRoad, -maxCorridorLat, maxCorridorLat);

      const safeCamX =
        camRoadSample.centerX +
        alongRoad * camRoadSample.forwardX +
        clampedLat * camRoadSample.rightX;
      const safeCamZ =
        camRoadSample.centerZ +
        alongRoad * camRoadSample.forwardZ +
        clampedLat * camRoadSample.rightZ;

      const minSafeY = Math.max(atPlayer.elevationY, camRoadSample.elevationY) + 2.35;
      const desiredCamY = Math.max(minSafeY, atPlayer.elevationY + cfg.offsetY + jumpFollow);

      this.targetPos.set(safeCamX, desiredCamY, safeCamZ);
      this.targetLookAt.set(
        ahead.centerX + this.smoothLaneOffset * cfg.lookAtXFactor * ahead.rightX,
        ahead.elevationY + cfg.lookAtY + jumpFollow * 0.5,
        ahead.centerZ + this.smoothLaneOffset * cfg.lookAtXFactor * ahead.rightZ
      );
    } else {
      this.targetPos.set(
        playerX * cfg.offsetXFactor,
        cfg.offsetY + jumpFollow,
        playerZ + cfg.offsetZ
      );
      this.targetLookAt.set(
        playerX * cfg.lookAtXFactor,
        cfg.lookAtY + jumpFollow * 0.5,
        playerZ + cfg.lookAtZOffset
      );
    }

    const posLerp = roadPath ? 1 - Math.exp(-(16 + 3 * cfg.portraitMix) * safeDt) : smoothFactor;
    this.camera.position.x = THREE.MathUtils.lerp(
      this.camera.position.x,
      this.targetPos.x,
      posLerp
    );
    this.camera.position.y = THREE.MathUtils.lerp(
      this.camera.position.y,
      this.targetPos.y,
      smoothFactor
    );
    this.camera.position.z = THREE.MathUtils.lerp(
      this.camera.position.z,
      this.targetPos.z,
      roadPath ? posLerp : 1
    );

    const lookLerp = roadPath ? 1 - Math.exp(-(13 + 3 * cfg.portraitMix) * safeDt) : smoothFactor;
    this.currentLookAt.x = THREE.MathUtils.lerp(
      this.currentLookAt.x,
      this.targetLookAt.x,
      lookLerp
    );
    this.currentLookAt.y = THREE.MathUtils.lerp(
      this.currentLookAt.y,
      this.targetLookAt.y,
      smoothFactor
    );
    this.currentLookAt.z = THREE.MathUtils.lerp(
      this.currentLookAt.z,
      this.targetLookAt.z,
      roadPath ? lookLerp : 1
    );

    this.camera.lookAt(this.currentLookAt);
  }

  setAspect(aspect) {
    this.aspect = Math.max(0.2, aspect || 16 / 9);
    const profile = this.getResponsiveConfig();
    this.camera.aspect = this.aspect;
    this.camera.fov = profile.fov;
    this.camera.updateProjectionMatrix();
  }
}
