import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';
import { buildCartoonRunnerRig } from './CharacterFactory.js';
import { sharedRoadPath } from '../world/RoadPath.js';

export class Player {
  constructor(scene, callbacks = {}) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.laneIndex = GAME_CONFIG.defaultLaneIndex;
    this.targetX = GAME_CONFIG.lanes[this.laneIndex];
    this.laneOffset = this.targetX;
    this.roadZ = 0;
    this.prevRoadZ = 0;
    this.runTime = 0;
    this.distance = 0;
    this.sensitivity = 1.0;
    this.landingSquash = 0;
    this.prevStepSin = 0;

    // Vertical jump state
    this.jumpY = 0;
    this.velocityY = 0;
    this.isGrounded = true;

    // Slide state
    this.isSliding = false;
    this.slideTimer = 0;
    this.pendingSlide = false;

    // Continuous animation blend weights (0..1)
    this.jumpBlend = 0;
    this.slideBlend = 0;
    this.throwTimer = 0;
    this.throwDuration = 0.34;
    this.throwBlend = 0;
    this.hitFlashTimer = 0;
    this.hitFlashDuration = 0.45;
    this.reviveShieldTimer = 0;
    this.heldMesh = null;
    this.holdBlend = 0;
    this.pickupAnimTimer = 0;
    this.pickupAnimDuration = 0.28;

    this.rig = buildCartoonRunnerRig({
      skin: 0xffcfa4,
      torso: 0x2563eb,       // Heroic cobalt blue jacket
      torsoAccent: 0xffd43b, // Bright gold belt/trim
      pants: 0x1e293b,       // Dark navy tactical joggers
      shoes: 0xef4444,       // Vibrant red sneakers
      hat: 0x1d4ed8,         // Blue runner cap
      hatAccent: 0xffd43b,   // Gold cap badge
    });

    this.#addHeroDetails();
    this.rig.root.position.set(this.targetX, 0, 0);
    scene.add(this.rig.root);
  }

  #addHeroDetails() {
    const { headGroup, torsoGroup, mat, track } = this.rig;

    // Police-runner collar & gold chest badge
    const collarGeo = track(new THREE.CylinderGeometry(0.15, 0.19, 0.08, 12));
    const collar = new THREE.Mesh(collarGeo, mat.hat);
    collar.position.set(0, 0.31, 0);
    torsoGroup.add(collar);

    const badgeGeo = track(new THREE.OctahedronGeometry(0.065, 0));
    const badge = new THREE.Mesh(badgeGeo, mat.hatAccent);
    badge.scale.set(1, 1.15, 0.45);
    badge.position.set(-0.11, 0.14, -0.19);
    torsoGroup.add(badge);

    // Shoulder epaulets
    const epGeo = track(new THREE.BoxGeometry(0.14, 0.04, 0.09));
    for (const side of [-1, 1]) {
      const ep = new THREE.Mesh(epGeo, mat.hatAccent);
      ep.position.set(side * 0.25, 0.3, 0);
      torsoGroup.add(ep);
    }

    // Police runner cap crown + forward visor (-Z) + emblem
    const capCrownGeo = track(new THREE.SphereGeometry(0.245, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56));
    const capCrown = new THREE.Mesh(capCrownGeo, mat.hat);
    capCrown.position.set(0, 0.26, 0);
    capCrown.castShadow = true;
    headGroup.add(capCrown);

    const visorGeo = track(new THREE.CylinderGeometry(0.22, 0.24, 0.045, 12, 1, false, -Math.PI * 0.35, Math.PI * 0.7));
    const visor = new THREE.Mesh(visorGeo, mat.hatAccent);
    visor.position.set(0, 0.29, -0.14);
    visor.rotation.y = Math.PI;
    visor.castShadow = true;
    headGroup.add(visor);

    const capEmblem = new THREE.Mesh(badgeGeo, mat.hatAccent);
    capEmblem.scale.set(0.85, 0.95, 0.4);
    capEmblem.position.set(0, 0.37, -0.23);
    headGroup.add(capEmblem);

    // Sleek police-runner tactical backpack on +Z
    const packGeo = track(new THREE.BoxGeometry(0.36, 0.44, 0.18));
    const pack = new THREE.Mesh(packGeo, mat.hat);
    pack.position.set(0, 0.02, 0.21);
    pack.castShadow = true;
    torsoGroup.add(pack);

    const stripeGeo = track(new THREE.BoxGeometry(0.38, 0.08, 0.19));
    const stripe = new THREE.Mesh(stripeGeo, mat.hatAccent);
    stripe.position.set(0, 0.11, 0.21);
    torsoGroup.add(stripe);
  }

  shiftLane(delta) {
    const nextIndex = THREE.MathUtils.clamp(
      this.laneIndex + delta,
      0,
      GAME_CONFIG.lanes.length - 1
    );
    if (nextIndex !== this.laneIndex) {
      this.laneIndex = nextIndex;
      this.targetX = GAME_CONFIG.lanes[this.laneIndex];
      return true;
    }
    return false;
  }

  jump() {
    if (!this.isGrounded) {
      return false;
    }

    // Cancel any active slide cleanly when jumping out of a slide
    this.isSliding = false;
    this.slideTimer = 0;
    this.pendingSlide = false;

    this.isGrounded = false;
    this.velocityY = GAME_CONFIG.jumpVelocity;
    return true;
  }

  slide() {
    if (!this.isGrounded) {
      // Fast-fall in mid-air and queue slide immediately upon landing
      this.velocityY = Math.min(this.velocityY, GAME_CONFIG.fastFallVelocity);
      this.pendingSlide = true;
      return true;
    }

    if (this.isSliding) {
      return false;
    }

    this.isSliding = true;
    this.slideTimer = GAME_CONFIG.slideDuration;
    this.callbacks.onSlideStart?.(this.rig.root.position);
    return true;
  }

  setSensitivity(value) {
    const num = Number(value);
    this.sensitivity = Number.isFinite(num) ? Math.min(1.6, Math.max(0.6, num)) : 1.0;
  }

  updateMenuShowcase(dt) {
    const safeDt = Math.max(dt, 0);
    this.runTime += safeDt * 7.2;
    const s = Math.sin(this.runTime);
    const c = Math.cos(this.runTime);

    this.rig.root.position.set(0.35, 0, 0);
    this.rig.root.rotation.y = 0.42;
    this.rig.bodyPivot.position.y = Math.abs(c) * 0.08;
    this.rig.bodyPivot.rotation.set(0, 0, 0);
    this.rig.bodyPivot.scale.set(1, 1, 1);

    this.rig.torsoGroup.rotation.x = -0.06;
    this.rig.torsoGroup.rotation.y = s * 0.08;
    this.rig.headGroup.rotation.y = Math.sin(this.runTime * 0.35) * 0.16;

    this.rig.leftLeg.hip.rotation.x = s * 0.45;
    this.rig.rightLeg.hip.rotation.x = -s * 0.45;
    this.rig.leftLeg.knee.rotation.x = -Math.max(0, -c * 0.55) - 0.12;
    this.rig.rightLeg.knee.rotation.x = -Math.max(0, c * 0.55) - 0.12;

    this.rig.leftArm.shoulder.rotation.x = -s * 0.5;
    this.rig.rightArm.shoulder.rotation.x = s * 0.5;
    this.rig.leftArm.elbow.rotation.x = 0.85;
    this.rig.rightArm.elbow.rotation.x = 0.85;
  }

  triggerThrow() {
    this.throwTimer = this.throwDuration;
  }

  attachHeldObject(meshGroup) {
    this.clearHeldObject();
    if (!meshGroup) return;
    meshGroup.position.set(0.06, -0.04, -0.06);
    meshGroup.scale.setScalar(0.95);
    this.rig.rightArm.handAnchor.add(meshGroup);
    this.heldMesh = meshGroup;
    this.pickupAnimTimer = this.pickupAnimDuration;
  }

  clearHeldObject() {
    if (this.heldMesh) {
      this.rig.rightArm.handAnchor.remove(this.heldMesh);
      this.heldMesh = null;
    }
    this.pickupAnimTimer = 0;
  }

  get hasHeldObject() {
    return this.heldMesh !== null;
  }

  getHandWorldPosition(outVec) {
    this.rig.root.updateMatrixWorld(true);
    return this.rig.rightArm.handAnchor.getWorldPosition(outVec);
  }

  triggerHitStumble() {
    this.hitFlashTimer = this.hitFlashDuration;
  }

  prepareForRevive(shieldDuration = 2.6) {
    this.jumpY = 0;
    this.velocityY = 0;
    this.isGrounded = true;
    this.isSliding = false;
    this.slideTimer = 0;
    this.pendingSlide = false;
    this.hitFlashTimer = 0;
    this.reviveShieldTimer = shieldDuration;
    this.prevRoadZ = this.roadZ;
  }

  reset() {
    this.laneIndex = GAME_CONFIG.defaultLaneIndex;
    this.targetX = GAME_CONFIG.lanes[this.laneIndex];
    this.laneOffset = this.targetX;
    this.roadZ = 0;
    this.prevRoadZ = 0;
    this.runTime = 0;
    this.distance = 0;
    this.jumpY = 0;
    this.velocityY = 0;
    this.isGrounded = true;
    this.isSliding = false;
    this.slideTimer = 0;
    this.pendingSlide = false;
    this.jumpBlend = 0;
    this.slideBlend = 0;
    this.throwTimer = 0;
    this.throwBlend = 0;
    this.hitFlashTimer = 0;
    this.reviveShieldTimer = 0;
    this.holdBlend = 0;
    this.landingSquash = 0;
    this.prevStepSin = 0;
    this.clearHeldObject();
    this.rig.rightArm.shoulder.rotation.z = 0;
    this.rig.root.position.set(this.targetX, 0, 0);
    this.rig.root.rotation.set(0, 0, 0);
    this.rig.bodyPivot.position.set(0, 0, 0);
    this.rig.bodyPivot.rotation.set(0, 0, 0);
    this.rig.bodyPivot.scale.set(1, 1, 1);
    this.rig.headGroup.rotation.set(0, 0, 0);
    this.rig.mat.torso.emissiveIntensity = 0;
  }

  update(dt, speedMultiplier = 1, roadPath = sharedRoadPath) {
    const safeDt = Math.max(dt, 0);
    const speed = GAME_CONFIG.baseRunSpeed * speedMultiplier;
    const step = speed * safeDt;

    // Automatic forward progress along the arc-length road
    this.prevRoadZ = this.roadZ;
    this.roadZ -= step;
    this.distance += step;

    // Smooth lateral lane transition clamped strictly inside the 3 lanes
    const prevLaneOffset = this.laneOffset;
    const laneLerp = 1 - Math.exp(-GAME_CONFIG.laneSwitchSpeed * this.sensitivity * safeDt);
    const minLane = GAME_CONFIG.lanes[0];
    const maxLane = GAME_CONFIG.lanes[GAME_CONFIG.lanes.length - 1];
    const nextLaneOffset = THREE.MathUtils.clamp(
      THREE.MathUtils.lerp(prevLaneOffset, this.targetX, laneLerp),
      minLane,
      maxLane
    );
    this.laneOffset = nextLaneOffset;

    const roadSample = roadPath.sampleAt(this.roadZ);
    this.rig.root.position.set(
      roadSample.centerX + nextLaneOffset * roadSample.rightX,
      roadSample.elevationY,
      roadSample.centerZ + nextLaneOffset * roadSample.rightZ
    );
    this.rig.root.rotation.order = 'YXZ';
    this.rig.root.rotation.set(roadSample.pitch * 0.6, roadSample.yaw, 0);

    const lateralVel = safeDt > 0 ? (nextLaneOffset - prevLaneOffset) / safeDt : 0;
    const bankScale = 1 - this.slideBlend * 0.65;
    const targetBank = THREE.MathUtils.clamp(-lateralVel * 0.026 * bankScale, -0.24, 0.24);
    this.rig.bodyPivot.rotation.z = THREE.MathUtils.lerp(
      this.rig.bodyPivot.rotation.z,
      targetBank,
      1 - Math.exp(-14 * safeDt)
    );

    // Jump vertical physics
    if (!this.isGrounded) {
      this.jumpY += this.velocityY * safeDt;
      this.velocityY -= GAME_CONFIG.gravity * safeDt;

      if (this.jumpY <= 0) {
        this.jumpY = 0;
        this.velocityY = 0;
        this.isGrounded = true;
        this.landingSquash = 1;
        this.callbacks.onLand?.(this.rig.root.position);

        if (this.pendingSlide) {
          this.pendingSlide = false;
          this.isSliding = true;
          this.slideTimer = GAME_CONFIG.slideDuration;
          this.callbacks.onSlideStart?.(this.rig.root.position);
        }
      }
    }

    if (this.landingSquash > 0) {
      this.landingSquash = Math.max(0, this.landingSquash - safeDt * 6.5);
      const squashY = 1 - this.landingSquash * 0.13;
      const stretchXZ = 1 + this.landingSquash * 0.08;
      this.rig.bodyPivot.scale.set(stretchXZ, squashY, stretchXZ);
    } else {
      this.rig.bodyPivot.scale.set(1, 1, 1);
    }

    // Slide countdown timer (guaranteed exit so slide never gets stuck)
    if (this.isSliding) {
      this.slideTimer -= safeDt;
      if (this.slideTimer <= 0) {
        this.slideTimer = 0;
        this.isSliding = false;
      }
    }

    // Keep contact shadow grounded on road and scale gently with jump height
    const shadowScale = Math.max(0.45, 1 - this.jumpY * 0.2);
    this.rig.contactShadow.scale.set(shadowScale, shadowScale, 1);
    this.rig.contactShadow.material.opacity = Math.max(0.08, 0.25 - this.jumpY * 0.06);

    if (this.throwTimer > 0) {
      this.throwTimer = Math.max(0, this.throwTimer - safeDt);
    }

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - safeDt);
      const flash = Math.sin((this.hitFlashTimer / this.hitFlashDuration) * Math.PI * 3);
      this.rig.mat.torso.emissive.setHex(0xef4444);
      this.rig.mat.torso.emissiveIntensity = Math.max(0, flash) * 0.75;
    } else if (this.reviveShieldTimer > 0) {
      this.reviveShieldTimer = Math.max(0, this.reviveShieldTimer - safeDt);
      const pulse = 0.35 + 0.45 * Math.abs(Math.sin(this.reviveShieldTimer * 10));
      this.rig.mat.torso.emissive.setHex(0x38bdf8);
      this.rig.mat.torso.emissiveIntensity = pulse;
    } else {
      this.rig.mat.torso.emissiveIntensity = 0;
    }

    // Smooth blend weights between Running <-> Jumping <-> Sliding
    const jumpTarget = this.isGrounded ? 0 : 1;
    const slideTarget = this.isSliding ? 1 : 0;
    const throwTarget = this.throwTimer > 0 ? 1 : 0;
    const holdTarget = this.heldMesh && this.throwTimer <= 0 ? 1 : 0;
    this.jumpBlend = THREE.MathUtils.lerp(
      this.jumpBlend,
      jumpTarget,
      1 - Math.exp(-18 * safeDt)
    );
    this.slideBlend = THREE.MathUtils.lerp(
      this.slideBlend,
      slideTarget,
      1 - Math.exp(-20 * safeDt)
    );
    this.throwBlend = THREE.MathUtils.lerp(
      this.throwBlend,
      throwTarget,
      1 - Math.exp(-24 * safeDt)
    );
    this.holdBlend = THREE.MathUtils.lerp(
      this.holdBlend,
      holdTarget,
      1 - Math.exp(-16 * safeDt)
    );

    if (this.heldMesh) {
      if (this.pickupAnimTimer > 0) {
        this.pickupAnimTimer = Math.max(0, this.pickupAnimTimer - safeDt);
        const t = 1 - this.pickupAnimTimer / this.pickupAnimDuration;
        const popScale = 0.3 + 0.65 * Math.sin(t * Math.PI * 0.5) + Math.sin(t * Math.PI) * 0.28;
        this.heldMesh.scale.setScalar(popScale);
      } else {
        this.heldMesh.scale.setScalar(0.95);
      }
    }

    // Continuous running cycle
    this.runTime += safeDt * 11.5;
    const s = Math.sin(this.runTime);
    const c = Math.cos(this.runTime);

    // Emit footstep cue cleanly at stride crossover while grounded & not sliding
    if (this.isGrounded && !this.isSliding) {
      if ((this.prevStepSin <= 0 && s > 0) || (this.prevStepSin >= 0 && s < 0)) {
        this.callbacks.onFootstep?.();
      }
    }
    this.prevStepSin = s;

    // 1. Running pose
    const runBodyOffsetY = Math.abs(c) * 0.14;
    const runTorsoX = -0.14; // Forward sprint lean (-Z)
    const runTorsoY = s * 0.08;
    const runHeadX = 0.08;
    const runLeftHipX = s * 0.88;
    const runRightHipX = -s * 0.88;
    const runLeftKneeX = -Math.max(0, -c * 0.95) - 0.15;
    const runRightKneeX = -Math.max(0, c * 0.95) - 0.15;
    const runLeftShoulderX = -s * 0.82;
    const runRightShoulderX = s * 0.82;
    const runLeftElbowX = 0.95 + Math.max(0, -s) * 0.35;
    const runRightElbowX = 0.95 + Math.max(0, s) * 0.35;

    // 2. Jump pose (dynamic rise-to-fall tuck)
    const airRatio = THREE.MathUtils.clamp(
      this.velocityY / GAME_CONFIG.jumpVelocity,
      -1,
      1
    );
    const jumpBodyOffsetY = 0.05;
    const jumpTorsoX = -0.18 + airRatio * 0.08;
    const jumpTorsoY = 0.04;
    const jumpHeadX = 0.1;
    const jumpLeftHipX = 0.72 + airRatio * 0.22;
    const jumpRightHipX = -0.38 + airRatio * 0.15;
    const jumpLeftKneeX = -1.15;
    const jumpRightKneeX = -0.65;
    const jumpLeftShoulderX = 1.1 + airRatio * 0.45;
    const jumpRightShoulderX = 0.95 + airRatio * 0.45;
    const jumpLeftElbowX = 0.85;
    const jumpRightElbowX = 0.85;

    // 3. Slide pose (low baseball/parkour slide facing forward)
    const slideBodyOffsetY = -0.56;
    const slideTorsoX = 0.95; // Lean torso backward (+Z) while legs extend forward (-Z)
    const slideTorsoY = -0.12;
    const slideHeadX = -0.65; // Keep head/eyes looking forward down the road
    const slideLeftHipX = 1.42; // Lead leg extended forward
    const slideRightHipX = 0.95; // Trail leg tucked slightly
    const slideLeftKneeX = -0.12;
    const slideRightKneeX = -1.25;
    const slideLeftShoulderX = -0.65;
    const slideRightShoulderX = 0.45;
    const slideLeftElbowX = 0.55;
    const slideRightElbowX = 0.85;

    // Blend Run -> Jump, then -> Slide
    const jb = this.jumpBlend;
    const sb = this.slideBlend;

    const bodyOffsetY = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(runBodyOffsetY, jumpBodyOffsetY, jb),
      slideBodyOffsetY,
      sb
    );
    this.rig.bodyPivot.position.y = this.jumpY + bodyOffsetY;

    this.rig.torsoGroup.rotation.x = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(runTorsoX, jumpTorsoX, jb),
      slideTorsoX,
      sb
    );
    const baseTorsoY = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(runTorsoY, jumpTorsoY, jb),
      slideTorsoY,
      sb
    );
    const throwProgress = 1 - this.throwTimer / this.throwDuration;
    const throwWhip = Math.sin(throwProgress * Math.PI);
    this.rig.torsoGroup.rotation.y = THREE.MathUtils.lerp(
      baseTorsoY,
      0.26 * throwWhip,
      this.throwBlend
    );
    this.rig.headGroup.rotation.x = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(runHeadX, jumpHeadX, jb),
      slideHeadX,
      sb
    );

    this.rig.leftLeg.hip.rotation.x = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(runLeftHipX, jumpLeftHipX, jb),
      slideLeftHipX,
      sb
    );
    this.rig.rightLeg.hip.rotation.x = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(runRightHipX, jumpRightHipX, jb),
      slideRightHipX,
      sb
    );
    this.rig.leftLeg.knee.rotation.x = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(runLeftKneeX, jumpLeftKneeX, jb),
      slideLeftKneeX,
      sb
    );
    this.rig.rightLeg.knee.rotation.x = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(runRightKneeX, jumpRightKneeX, jb),
      slideRightKneeX,
      sb
    );

    this.rig.leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(runLeftShoulderX, jumpLeftShoulderX, jb),
      slideLeftShoulderX,
      sb
    );
    const baseRightShoulderX = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(runRightShoulderX, jumpRightShoulderX, jb),
      slideRightShoulderX,
      sb
    );
    this.rig.rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(
      baseRightShoulderX,
      2.35 - throwProgress * 1.15,
      this.throwBlend
    );
    // Slightly angle right arm outward while holding an object so it reads clearly from behind
    this.rig.rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(
      0,
      0.28,
      this.holdBlend * (1 - this.throwBlend)
    );
    this.rig.leftArm.elbow.rotation.x = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(runLeftElbowX, jumpLeftElbowX, jb),
      slideLeftElbowX,
      sb
    );
    const baseRightElbowX = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(runRightElbowX, jumpRightElbowX, jb),
      slideRightElbowX,
      sb
    );
    this.rig.rightArm.elbow.rotation.x = THREE.MathUtils.lerp(
      baseRightElbowX,
      0.3,
      this.throwBlend
    );
  }

  get position() {
    return this.rig.root.position;
  }

  get verticalOffset() {
    return this.jumpY;
  }

  dispose() {
    this.clearHeldObject();
    this.scene.remove(this.rig.root);
    this.rig.dispose();
  }
}
