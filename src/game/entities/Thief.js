import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';
import { buildCartoonRunnerRig } from './CharacterFactory.js';
import { THIEF_ROSTER } from './ThiefCatalog.js';
import { sharedRoadPath } from '../world/RoadPath.js';

export class Thief {
  constructor(scene, initialProfile = THIEF_ROSTER[0]) {
    this.scene = scene;
    this.runTime = 0.8;
    this.hitTimer = 0;
    this.hitDuration = 0.44;
    this.lastHitDamage = 0;

    this.healthRatio = 1;
    this.displayHealthRatio = 1;
    this.isCaught = false;
    this.caughtTimer = 0;
    this.roadZ = 0;
    this.swayOffset = 0;
    this.random = Math.random;
    this.rig = null;
    this.lootSack = null;
    this.lootTie = null;
    this.healthBarGroup = null;
    this.healthBarFill = null;
    this.healthBarFillMat = null;

    this.setProfile(initialProfile, 0);
  }

  setProfile(profile, playerRoadZ = 0, roadPath = sharedRoadPath) {
    this.profile = profile;
    this.isCaught = false;
    this.caughtTimer = 0;
    this.hitTimer = 0;
    this.healthRatio = 1;
    this.displayHealthRatio = 1;

    if (this.rig) {
      this.scene.remove(this.rig.root);
      this.rig.dispose();
      this.rig = null;
    }

    this.rig = buildCartoonRunnerRig(profile.palette);
    this.#addProfileDetails(profile);
    this.#addWorldHealthBar();

    this.roadZ = playerRoadZ - this.#getLeadDistance();
    this.swayOffset = 0;

    const s = roadPath.sampleAt(this.roadZ);
    this.rig.root.position.set(s.centerX, s.elevationY, s.centerZ);
    this.rig.root.rotation.set(s.pitch * 0.6, s.yaw, 0, 'YXZ');
    this.scene.add(this.rig.root);
  }

  #getLeadDistance() {
    const bonus = Math.max(0, (this.profile?.speedMultiplier ?? 1) - 1) * 3.5;
    return GAME_CONFIG.thiefLeadDistance + bonus;
  }

  #addProfileDetails(profile) {
    const { headGroup, torsoGroup, leftArm, rightArm, mat, track } = this.rig;

    // --- Torso Outfit Variation (contoured to human torso) ---
    if (profile.style === 'striped') {
      const stripeGeo = track(new THREE.CylinderGeometry(0.285, 0.26, 0.075, 14));
      for (const yOff of [-0.08, 0.07, 0.22]) {
        const stripe = new THREE.Mesh(stripeGeo, mat.dark);
        stripe.scale.set(1.08, 1.0, 0.7);
        stripe.position.y = yOff;
        torsoGroup.add(stripe);
      }
    } else if (profile.style === 'hoodie') {
      const collarGeo = track(new THREE.TorusGeometry(0.18, 0.055, 8, 14));
      const collar = new THREE.Mesh(collarGeo, mat.hat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.31, 0.02);
      torsoGroup.add(collar);

      const stringGeo = track(new THREE.CylinderGeometry(0.015, 0.015, 0.24, 6));
      for (const side of [-1, 1]) {
        const draw = new THREE.Mesh(stringGeo, mat.torsoAccent);
        draw.position.set(side * 0.08, 0.17, -0.18);
        torsoGroup.add(draw);
      }
    } else if (profile.style === 'tracksuit') {
      const chestStripeGeo = track(new THREE.BoxGeometry(0.065, 0.52, 0.34));
      for (const side of [-1, 1]) {
        const line = new THREE.Mesh(chestStripeGeo, mat.torsoAccent);
        line.position.set(side * 0.16, 0.04, 0);
        torsoGroup.add(line);
      }
      const sleeveStripeGeo = track(new THREE.BoxGeometry(0.17, 0.26, 0.04));
      for (const arm of [leftArm, rightArm]) {
        const sLine = new THREE.Mesh(sleeveStripeGeo, mat.torsoAccent);
        sLine.position.set(0, -0.14, 0.065);
        arm.shoulder.add(sLine);
      }
    } else if (profile.style === 'master') {
      const goldTrimGeo = track(new THREE.CylinderGeometry(0.295, 0.275, 0.09, 14));
      const trim = new THREE.Mesh(goldTrimGeo, mat.torsoAccent);
      trim.scale.set(1.08, 1.0, 0.7);
      trim.position.y = 0.2;
      torsoGroup.add(trim);

      const epauletGeo = track(new THREE.BoxGeometry(0.16, 0.05, 0.14));
      for (const side of [-1, 1]) {
        const ep = new THREE.Mesh(epauletGeo, mat.torsoAccent);
        ep.position.set(side * 0.27, 0.3, 0);
        torsoGroup.add(ep);
      }
    } else {
      const lapelGeo = track(new THREE.BoxGeometry(0.08, 0.52, 0.34));
      const zip = new THREE.Mesh(lapelGeo, mat.torsoAccent);
      zip.position.y = 0.04;
      torsoGroup.add(zip);
    }

    // --- Rounded Headwear & Bandit Mask ---
    if (profile.headwear === 'hood') {
      const hoodGeo = track(new THREE.SphereGeometry(0.265, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.65));
      const hood = new THREE.Mesh(hoodGeo, mat.hat);
      hood.position.set(0, 0.22, 0.03);
      hood.rotation.x = 0.35;
      hood.castShadow = true;
      headGroup.add(hood);
    } else if (profile.headwear === 'cap') {
      const capGeo = track(new THREE.SphereGeometry(0.245, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54));
      const cap = new THREE.Mesh(capGeo, mat.hat);
      cap.position.set(0, 0.26, 0);
      cap.castShadow = true;
      headGroup.add(cap);

      const visorGeo = track(new THREE.BoxGeometry(0.32, 0.04, 0.2));
      const visor = new THREE.Mesh(visorGeo, mat.hatAccent);
      visor.position.set(0, 0.28, 0.22); // Sporty backward cap visible to camera
      headGroup.add(visor);
    } else if (profile.headwear === 'crown_hat') {
      const hatGeo = track(new THREE.CylinderGeometry(0.22, 0.245, 0.18, 14));
      const hat = new THREE.Mesh(hatGeo, mat.hat);
      hat.position.set(0, 0.38, 0);
      hat.castShadow = true;
      headGroup.add(hat);

      const brimGeo = track(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 16));
      const brim = new THREE.Mesh(brimGeo, mat.hatAccent);
      brim.position.set(0, 0.3, 0);
      headGroup.add(brim);
    } else {
      const beanieGeo = track(new THREE.SphereGeometry(0.248, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56));
      const beanie = new THREE.Mesh(beanieGeo, mat.hat);
      beanie.position.set(0, 0.26, 0.01);
      beanie.castShadow = true;
      headGroup.add(beanie);

      const cuffGeo = track(new THREE.TorusGeometry(0.22, 0.042, 8, 16));
      const cuff = new THREE.Mesh(cuffGeo, mat.hatAccent);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, 0.28, 0.01);
      headGroup.add(cuff);
    }

    // Domino bandit eye mask facing -Z
    const maskGeo = track(new THREE.BoxGeometry(0.38, 0.1, 0.07));
    const maskMat = profile.style === 'master' ? mat.hatAccent : mat.dark;
    const mask = new THREE.Mesh(maskGeo, maskMat);
    mask.position.set(0, 0.21, -0.2);
    headGroup.add(mask);

    // Loot sack on back (+Z)
    const sackMat = track(
      new THREE.MeshStandardMaterial({ color: profile.palette.sack, roughness: 0.78 })
    );
    const sackGeo = track(new THREE.DodecahedronGeometry(0.32, 1));
    this.lootSack = new THREE.Mesh(sackGeo, sackMat);
    this.lootSack.scale.set(1.0, 1.2, 0.88);
    this.lootSack.position.set(0.06, 0.04, 0.28);
    this.lootSack.castShadow = true;
    torsoGroup.add(this.lootSack);

    const tieGeo = track(new THREE.CylinderGeometry(0.065, 0.12, 0.14, 6));
    this.lootTie = new THREE.Mesh(tieGeo, mat.hatAccent);
    this.lootTie.position.set(0.06, 0.39, 0.27);
    torsoGroup.add(this.lootTie);
  }

  #addWorldHealthBar() {
    const { root, track } = this.rig;
    const barWidth = 1.45;
    const barHeight = 0.2;

    this.healthBarGroup = new THREE.Group();
    this.healthBarGroup.position.set(0, 2.68, 0);
    root.add(this.healthBarGroup);

    const bgGeo = track(new THREE.PlaneGeometry(barWidth + 0.12, barHeight + 0.1));
    const bgMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x0b1220,
        transparent: true,
        opacity: 0.86,
        side: THREE.DoubleSide,
      })
    );
    const bg = new THREE.Mesh(bgGeo, bgMat);
    this.healthBarGroup.add(bg);

    const fillGeo = track(new THREE.PlaneGeometry(barWidth, barHeight));
    fillGeo.translate(barWidth * 0.5, 0, 0);
    this.healthBarFillMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
      })
    );
    this.healthBarFill = new THREE.Mesh(fillGeo, this.healthBarFillMat);
    this.healthBarFill.position.set(-barWidth * 0.5, 0, 0.01);
    this.healthBarGroup.add(this.healthBarFill);
  }

  setLootVisible(visible) {
    const show = Boolean(visible);
    if (this.lootSack) this.lootSack.visible = show;
    if (this.lootTie) this.lootTie.visible = show;
  }

  setHealthRatio(ratio) {
    this.healthRatio = THREE.MathUtils.clamp(ratio, 0, 1);
  }

  triggerHitReaction(damage = 0) {
    this.hitTimer = this.hitDuration;
    this.lastHitDamage = damage;
  }

  triggerCaught() {
    this.isCaught = true;
    this.caughtTimer = GAME_CONFIG.health.thiefRespawnDelay;
    this.hitTimer = 0;
  }

  prepareNextThief(
    playerRoadZ,
    nextProfile = this.profile,
    roadPath = sharedRoadPath,
    overrideRoadZ = null,
    overrideSway = 0
  ) {
    this.setProfile(nextProfile, playerRoadZ, roadPath);
    if (overrideRoadZ !== null && Number.isFinite(overrideRoadZ)) {
      this.roadZ = overrideRoadZ;
      this.swayOffset = overrideSway;
      const s = roadPath.sampleAt(this.roadZ);
      this.rig.root.position.set(
        s.centerX + this.swayOffset * s.rightX,
        s.elevationY,
        s.centerZ + this.swayOffset * s.rightZ
      );
      this.rig.root.rotation.set(s.pitch * 0.6, s.yaw, 0, 'YXZ');
    }
  }

  reset(initialProfile = THIEF_ROSTER[0]) {
    this.runTime = 0.8;
    this.lastHitDamage = 0;
    this.setProfile(initialProfile, 0);
  }

  updateMenuShowcase(dt) {
    if (!this.rig) return;
    this.healthBarGroup.visible = false;
    this.runTime += Math.max(dt, 0) * 9.5;
    const s = Math.sin(this.runTime);
    const c = Math.cos(this.runTime);

    this.roadZ = -9.2;
    this.swayOffset = -0.75;
    this.rig.root.position.set(-0.75, 0, -9.2);
    this.rig.root.rotation.set(0, Math.PI * 0.12, 0);
    this.rig.bodyPivot.position.y = Math.abs(c) * 0.12;

    this.rig.torsoGroup.rotation.x = -0.14;
    this.rig.torsoGroup.rotation.y = s * 0.1;
    this.rig.headGroup.rotation.y = 0.45 + Math.sin(this.runTime * 0.25) * 0.25;

    this.rig.leftLeg.hip.rotation.x = s * 0.65;
    this.rig.rightLeg.hip.rotation.x = -s * 0.65;
    this.rig.leftLeg.knee.rotation.x = -Math.max(0, -c * 0.7) - 0.15;
    this.rig.rightLeg.knee.rotation.x = -Math.max(0, c * 0.7) - 0.15;

    this.rig.leftArm.shoulder.rotation.x = -s * 0.65;
    this.rig.rightArm.shoulder.rotation.x = s * 0.65;
  }

  update(dt, playerRoadZ, playerRunSpeed = GAME_CONFIG.baseRunSpeed, roadPath = sharedRoadPath) {
    if (!this.rig) return;

    this.displayHealthRatio = THREE.MathUtils.lerp(
      this.displayHealthRatio,
      this.healthRatio,
      1 - Math.exp(-14 * dt)
    );
    this.healthBarFill.scale.x = Math.max(0.001, this.displayHealthRatio);
    this.healthBarFill.visible = this.displayHealthRatio > 0.01;

    if (this.isCaught) {
      this.#updateCaughtAnimation(dt, playerRoadZ, roadPath);
      return;
    }

    const anim = this.profile.anim;
    const hitCfg = this.profile.hitReaction;
    const speed = playerRunSpeed * this.profile.speedMultiplier;
    this.roadZ -= speed * dt;

    // Maintain exact arc-length lead ahead of the player around 90° left/right turns
    const desiredRoadZ = playerRoadZ - this.#getLeadDistance();
    this.roadZ = THREE.MathUtils.lerp(
      this.roadZ,
      desiredRoadZ,
      1 - Math.exp(-6.5 * dt)
    );

    // Character-specific running animation & multi-lane weaving strictly inside the road
    this.runTime += dt * anim.strideFreq;
    const s = Math.sin(this.runTime);
    const c = Math.cos(this.runTime);
    const laneMax = GAME_CONFIG.lanes[GAME_CONFIG.lanes.length - 1] * 0.85;
    const weave =
      Math.sin(this.runTime * anim.swaySpeed) * anim.swayAmp * 1.45 +
      Math.sin(this.runTime * anim.swaySpeed * 0.43 + this.profile.number) * 0.45;
    this.swayOffset = THREE.MathUtils.clamp(weave, -laneMax, laneMax);

    const roadSample = roadPath.sampleAt(this.roadZ);
    this.rig.root.position.set(
      roadSample.centerX + this.swayOffset * roadSample.rightX,
      roadSample.elevationY,
      roadSample.centerZ + this.swayOffset * roadSample.rightZ
    );
    this.rig.root.rotation.order = 'YXZ';
    this.rig.root.rotation.set(roadSample.pitch * 0.6, roadSample.yaw, 0);
    // Keep floating overhead health bar upright & facing camera on curves
    this.healthBarGroup.rotation.set(-roadSample.pitch * 0.6, 0, 0);

    this.rig.bodyPivot.position.y = Math.abs(c) * anim.bounceAmp;
    this.rig.torsoGroup.rotation.x = anim.lean;
    this.rig.torsoGroup.rotation.y = s * 0.1;

    const glanceWave = Math.sin(this.runTime * 0.18);
    this.rig.headGroup.rotation.y = glanceWave > 0.72 ? (glanceWave - 0.72) * 2.2 : 0;

    this.rig.leftLeg.hip.rotation.x = s * 0.96;
    this.rig.rightLeg.hip.rotation.x = -s * 0.96;
    this.rig.leftLeg.knee.rotation.x = -Math.max(0, -c * 1.0) - 0.18;
    this.rig.rightLeg.knee.rotation.x = -Math.max(0, c * 1.0) - 0.18;

    this.rig.leftArm.shoulder.rotation.x = -s * anim.armPump;
    this.rig.rightArm.shoulder.rotation.x = s * anim.armPump;
    this.rig.leftArm.elbow.rotation.x = 1.0 + Math.max(0, -s) * 0.35;
    this.rig.rightArm.elbow.rotation.x = 1.0 + Math.max(0, s) * 0.35;

    if (this.lootSack) {
      this.lootSack.rotation.z = s * 0.12;
      this.lootSack.position.y = 0.06 + Math.abs(s) * 0.05;
    }

    if (this.hitTimer > 0) {
      this.hitTimer = Math.max(0, this.hitTimer - dt);
      const hitFactor = Math.sin((this.hitTimer / this.hitDuration) * Math.PI);

      this.rig.torsoGroup.rotation.x += hitFactor * hitCfg.recoilPitch;
      this.rig.torsoGroup.rotation.z = hitFactor * hitCfg.recoilRoll;
      this.rig.headGroup.rotation.x = -hitFactor * 0.34;
      this.rig.leftArm.shoulder.rotation.z = -hitFactor * 0.45;
      this.rig.rightArm.shoulder.rotation.z = hitFactor * 0.45;

      this.rig.mat.torso.emissive.setHex(hitCfg.flashHex);
      this.rig.mat.torso.emissiveIntensity = hitFactor * 0.85;
    } else {
      this.rig.torsoGroup.rotation.z = 0;
      this.rig.headGroup.rotation.x = 0;
      this.rig.leftArm.shoulder.rotation.z = 0;
      this.rig.rightArm.shoulder.rotation.z = 0;
      this.rig.mat.torso.emissiveIntensity = 0;
    }
  }

  #updateCaughtAnimation(dt, playerRoadZ, roadPath) {
    this.caughtTimer = Math.max(0, this.caughtTimer - dt);
    const total = GAME_CONFIG.health.thiefRespawnDelay;
    const progress = 1 - this.caughtTimer / Math.max(total, 0.01);

    const targetRoadZ =
      playerRoadZ -
      THREE.MathUtils.lerp(
        this.#getLeadDistance(),
        7.5,
        Math.min(progress * 1.6, 1)
      );
    this.roadZ = THREE.MathUtils.lerp(
      this.roadZ,
      targetRoadZ,
      1 - Math.exp(-5 * dt)
    );
    const roadSample = roadPath.sampleAt(this.roadZ);
    this.rig.root.position.set(
      roadSample.centerX + this.swayOffset * roadSample.rightX,
      roadSample.elevationY,
      roadSample.centerZ + this.swayOffset * roadSample.rightZ
    );
    this.rig.root.rotation.y = THREE.MathUtils.lerp(
      this.rig.root.rotation.y,
      roadSample.yaw + Math.PI,
      1 - Math.exp(-8 * dt)
    );
    this.healthBarGroup.rotation.y = -(this.rig.root.rotation.y - roadSample.yaw);

    this.rig.bodyPivot.position.y = THREE.MathUtils.lerp(
      this.rig.bodyPivot.position.y,
      -0.25,
      1 - Math.exp(-8 * dt)
    );
    this.rig.torsoGroup.rotation.x = 0.18;
    this.rig.torsoGroup.rotation.z = Math.sin(progress * 24) * 0.08 * (1 - progress);
    this.rig.leftArm.shoulder.rotation.x = 2.5;
    this.rig.rightArm.shoulder.rotation.x = 2.5;
    this.rig.leftArm.shoulder.rotation.z = -0.35;
    this.rig.rightArm.shoulder.rotation.z = 0.35;
    this.rig.leftLeg.hip.rotation.x = 0.65;
    this.rig.rightLeg.hip.rotation.x = 0.65;
    this.rig.leftLeg.knee.rotation.x = -1.4;
    this.rig.rightLeg.knee.rotation.x = -1.4;

    this.rig.mat.torso.emissive.setHex(0xffd43b);
    this.rig.mat.torso.emissiveIntensity = Math.sin(progress * Math.PI * 4) * 0.25 + 0.15;
    this.healthBarGroup.visible = false;
  }

  get position() {
    return this.rig.root.position;
  }

  dispose() {
    if (this.rig) {
      this.scene.remove(this.rig.root);
      this.rig.dispose();
      this.rig = null;
    }
  }
}
