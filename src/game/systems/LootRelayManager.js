import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';
import { Thief } from '../entities/Thief.js';
import { sharedRoadPath } from '../world/RoadPath.js';

/**
 * Handles the visible 3D relay handoff when a thief is caught:
 * 1. Caught thief tosses the stolen loot sack forward along the road.
 * 2. The next thief ahead rushes to catch the tossed loot sack onto his back.
 * 3. Once caught, the next thief sprints away as the active chase target.
 */
export class LootRelayManager {
  constructor(scene) {
    this.scene = scene;
    this.active = false;
    this.elapsed = 0;
    this.tossDuration = 1.05;
    this.totalDuration = GAME_CONFIG.health.thiefRespawnDelay;

    this.fromRoadZ = 0;
    this.fromLaneOffset = 0;
    this.receiverRoadZ = 0;
    this.receiverSway = 0;
    this.lootGrabbed = false;
    this.onLootGrabbed = null;

    this.sackGeo = new THREE.DodecahedronGeometry(0.35, 1);
    this.tieGeo = new THREE.CylinderGeometry(0.07, 0.13, 0.15, 6);
    this.ringGeo = new THREE.TorusGeometry(0.5, 0.04, 6, 18);

    this.sackMat = new THREE.MeshStandardMaterial({ color: 0xd9a05b, roughness: 0.72 });
    this.tieMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.45 });
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
    });

    this.flyingSackGroup = new THREE.Group();
    const sackMesh = new THREE.Mesh(this.sackGeo, this.sackMat);
    sackMesh.scale.set(1.0, 1.2, 0.88);
    sackMesh.castShadow = true;
    const tieMesh = new THREE.Mesh(this.tieGeo, this.tieMat);
    tieMesh.position.y = 0.36;
    const haloMesh = new THREE.Mesh(this.ringGeo, this.ringMat);
    haloMesh.rotation.x = Math.PI / 2;
    this.flyingSackGroup.add(sackMesh, tieMesh, haloMesh);
    this.flyingSackGroup.visible = false;

    this.receiverThief = null;
  }

  startRelay({
    fromRoadZ,
    fromLaneOffset = 0,
    sackColor = 0xd9a05b,
    playerRoadZ = 0,
    nextProfile,
    roadPath = sharedRoadPath,
    onLootGrabbed = null,
  }) {
    this.clear();
    if (!nextProfile) return;

    this.active = true;
    this.elapsed = 0;
    this.totalDuration = GAME_CONFIG.health.thiefRespawnDelay;
    this.tossDuration = Math.min(1.05, this.totalDuration * 0.52);
    this.fromRoadZ = fromRoadZ;
    this.fromLaneOffset = fromLaneOffset;
    this.lootGrabbed = false;
    this.onLootGrabbed = onLootGrabbed;

    this.sackMat.color.setHex(sackColor);

    const lead =
      GAME_CONFIG.thiefLeadDistance +
      Math.max(0, (nextProfile.speedMultiplier ?? 1) - 1) * 3.5;
    this.receiverRoadZ = Math.min(fromRoadZ - 14, playerRoadZ - (lead + 5.5));
    this.receiverSway = fromLaneOffset * -0.4;

    this.receiverThief = new Thief(this.scene, nextProfile);
    this.receiverThief.setLootVisible(false);
    this.receiverThief.roadZ = this.receiverRoadZ;
    this.receiverThief.swayOffset = this.receiverSway;

    const sRec = roadPath.sampleAt(this.receiverRoadZ);
    this.receiverThief.rig.root.position.set(
      sRec.centerX + this.receiverSway * sRec.rightX,
      sRec.elevationY,
      sRec.centerZ + this.receiverSway * sRec.rightZ
    );
    this.receiverThief.rig.root.rotation.set(sRec.pitch * 0.6, sRec.yaw, 0, 'YXZ');

    const sFrom = roadPath.sampleAt(fromRoadZ);
    this.flyingSackGroup.position.set(
      sFrom.centerX + fromLaneOffset * sFrom.rightX,
      sFrom.elevationY + 1.15,
      sFrom.centerZ + fromLaneOffset * sFrom.rightZ
    );
    this.flyingSackGroup.visible = true;
    this.scene.add(this.flyingSackGroup);
  }

  update(dt, playerRoadZ, playerRunSpeed = GAME_CONFIG.baseRunSpeed, roadPath = sharedRoadPath) {
    if (!this.active || !this.receiverThief) return;

    const safeDt = Math.max(dt, 0);
    this.elapsed += safeDt;

    const profile = this.receiverThief.profile;
    const speed = playerRunSpeed * (profile?.speedMultiplier ?? 1);
    const targetLead =
      GAME_CONFIG.thiefLeadDistance +
      Math.max(0, (profile?.speedMultiplier ?? 1) - 1) * 3.5;

    // Receiver sprints ahead smoothly while keeping the flying bag in clear player sight
    const desiredRoadZ = playerRoadZ - (this.lootGrabbed ? targetLead : targetLead + 4.5);
    this.receiverRoadZ = THREE.MathUtils.lerp(
      this.receiverRoadZ - speed * safeDt * 0.35,
      desiredRoadZ,
      1 - Math.exp(-5.5 * safeDt)
    );
    this.receiverSway = THREE.MathUtils.lerp(
      this.receiverSway,
      0,
      1 - Math.exp(-3.5 * safeDt)
    );

    const sRec = roadPath.sampleAt(this.receiverRoadZ);
    const recX = sRec.centerX + this.receiverSway * sRec.rightX;
    const recY = sRec.elevationY;
    const recZ = sRec.centerZ + this.receiverSway * sRec.rightZ;

    this.receiverThief.roadZ = this.receiverRoadZ;
    this.receiverThief.swayOffset = this.receiverSway;
    this.receiverThief.rig.root.position.set(recX, recY, recZ);
    this.receiverThief.rig.root.rotation.set(sRec.pitch * 0.6, sRec.yaw, 0, 'YXZ');

    // Animate receiver running & reaching back to catch the tossed loot sack
    this.receiverThief.runTime += safeDt * (profile?.anim?.strideFreq ?? 13.5);
    const s = Math.sin(this.receiverThief.runTime);
    const c = Math.cos(this.receiverThief.runTime);
    const rig = this.receiverThief.rig;
    rig.bodyPivot.position.y = Math.abs(c) * 0.14;
    rig.torsoGroup.rotation.x = this.lootGrabbed ? -0.18 : -0.05;
    rig.headGroup.rotation.y = this.lootGrabbed ? 0 : 0.85;
    rig.leftLeg.hip.rotation.x = s * 0.92;
    rig.rightLeg.hip.rotation.x = -s * 0.92;
    rig.leftLeg.knee.rotation.x = -Math.max(0, -c * 0.9) - 0.15;
    rig.rightLeg.knee.rotation.x = -Math.max(0, c * 0.9) - 0.15;

    if (!this.lootGrabbed) {
      // Arms raised eagerly waiting to catch the flying sack
      rig.leftArm.shoulder.rotation.x = 2.1;
      rig.rightArm.shoulder.rotation.x = 2.1;
      rig.leftArm.elbow.rotation.x = 0.45;
      rig.rightArm.elbow.rotation.x = 0.45;

      const t = Math.min(1, this.elapsed / Math.max(this.tossDuration, 0.05));
      const arcRoadZ = THREE.MathUtils.lerp(this.fromRoadZ, this.receiverRoadZ, t);
      const arcLane = THREE.MathUtils.lerp(this.fromLaneOffset, this.receiverSway, t);
      const sArc = roadPath.sampleAt(arcRoadZ);
      const arcHeight = Math.sin(t * Math.PI) * 4.2;

      this.flyingSackGroup.position.set(
        sArc.centerX + arcLane * sArc.rightX,
        sArc.elevationY + 1.15 + arcHeight,
        sArc.centerZ + arcLane * sArc.rightZ
      );
      this.flyingSackGroup.rotation.x += safeDt * 7.5;
      this.flyingSackGroup.rotation.y += safeDt * 5.2;

      if (t >= 1) {
        this.lootGrabbed = true;
        this.flyingSackGroup.visible = false;
        this.receiverThief.setLootVisible(true);
        this.onLootGrabbed?.(
          new THREE.Vector3(recX, recY + 1.25, recZ),
          profile
        );
      }
    } else {
      rig.leftArm.shoulder.rotation.x = -s * 0.9;
      rig.rightArm.shoulder.rotation.x = s * 0.9;
      rig.leftArm.elbow.rotation.x = 1.0;
      rig.rightArm.elbow.rotation.x = 1.0;
    }

    if (this.receiverThief.healthBarGroup) {
      this.receiverThief.healthBarGroup.rotation.set(-sRec.pitch * 0.6, 0, 0);
    }
  }

  getActiveReceiverState() {
    if (!this.active || !this.receiverThief) return null;
    return {
      roadZ: this.receiverRoadZ,
      swayOffset: this.receiverSway,
    };
  }

  clear() {
    this.active = false;
    this.elapsed = 0;
    this.lootGrabbed = false;
    this.onLootGrabbed = null;
    this.flyingSackGroup.visible = false;
    this.scene.remove(this.flyingSackGroup);
    if (this.receiverThief) {
      this.receiverThief.dispose();
      this.receiverThief = null;
    }
  }

  dispose() {
    this.clear();
    this.sackGeo.dispose();
    this.tieGeo.dispose();
    this.ringGeo.dispose();
    this.sackMat.dispose();
    this.tieMat.dispose();
    this.ringMat.dispose();
  }
}
