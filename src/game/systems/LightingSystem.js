import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';

export class LightingSystem {
  constructor(scene) {
    this.scene = scene;
    this.disposables = [];

    scene.fog = new THREE.Fog(
      GAME_CONFIG.fogColor,
      GAME_CONFIG.fogNear,
      GAME_CONFIG.fogFar
    );
    scene.background = new THREE.Color(GAME_CONFIG.skyHorizonColor);

    this.skyDome = this.#createSkyDome();
    scene.add(this.skyDome);

    this.baseFogColor = new THREE.Color(GAME_CONFIG.fogColor);
    this.forestFogColor = new THREE.Color(0x9be2c4);
    this.hillsFogColor = new THREE.Color(0xbce8ff);
    this.bridgeFogColor = new THREE.Color(0x9edbff);
    this.targetFogColor = new THREE.Color(GAME_CONFIG.fogColor);

    // Soft ambient sky/ground fill
    this.hemiLight = new THREE.HemisphereLight(0xbbe6ff, 0x6b7280, 1.05);
    this.hemiLight.position.set(0, 30, 0);
    scene.add(this.hemiLight);

    // Primary sunlight casting smooth shadows across road, buildings, and characters
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const shadowRes = isMobile ? 1024 : 2048;

    this.sunLight = new THREE.DirectionalLight(0xfff5e0, 1.85);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 28;
    this.sunLight.shadow.camera.bottom = -18;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;

    this.sunTarget = new THREE.Object3D();
    scene.add(this.sunTarget);
    this.sunLight.target = this.sunTarget;
    scene.add(this.sunLight);

    // Subtle cool rim light from opposite side for cartoon silhouette pop
    this.rimLight = new THREE.DirectionalLight(0x88ccff, 0.42);
    this.rimLight.position.set(-14, 12, -16);
    scene.add(this.rimLight);

    this.update(0);
  }

  #createSkyDome() {
    const geometry = new THREE.SphereGeometry(195, 24, 16);
    const positionAttr = geometry.attributes.position;
    const colors = new Float32Array(positionAttr.count * 3);

    const topColor = new THREE.Color(GAME_CONFIG.skyTopColor);
    const horizonColor = new THREE.Color(GAME_CONFIG.skyHorizonColor);
    const tempColor = new THREE.Color();

    for (let i = 0; i < positionAttr.count; i++) {
      const y = positionAttr.getY(i);
      const t = THREE.MathUtils.clamp(y / 140, 0, 1);
      const smoothT = Math.pow(t, 0.72);
      tempColor.copy(horizonColor).lerp(topColor, smoothT);
      colors[i * 3] = tempColor.r;
      colors[i * 3 + 1] = tempColor.g;
      colors[i * 3 + 2] = tempColor.b;
    }

    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });

    this.disposables.push(geometry, material);

    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    return mesh;
  }

  update(playerPosOrZ, environment = 'city', dt = 0.016, roadSample = null) {
    const px = typeof playerPosOrZ === 'object' ? playerPosOrZ.x : 0;
    const py = typeof playerPosOrZ === 'object' ? playerPosOrZ.y : 0;
    const pz = typeof playerPosOrZ === 'object' ? playerPosOrZ.z : playerPosOrZ;

    const fwdX = roadSample?.forwardX ?? 0;
    const fwdZ = roadSample?.forwardZ ?? -1;
    const focusX = px + fwdX * 8;
    const focusZ = pz + fwdZ * 8;
    this.sunTarget.position.set(focusX, py, focusZ);
    this.sunTarget.updateMatrixWorld();

    this.sunLight.position.set(focusX + 16, py + 28, focusZ + 14);
    this.skyDome.position.set(px, py, pz);

    // Smoothly blend atmosphere fog/ambient light across biomes
    if (environment === 'forest') {
      this.targetFogColor.copy(this.forestFogColor);
      this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, 1.18, 2 * dt);
    } else if (environment === 'bridge') {
      this.targetFogColor.copy(this.bridgeFogColor);
      this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, 1.1, 2 * dt);
    } else if (environment === 'hills') {
      this.targetFogColor.copy(this.hillsFogColor);
      this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, 1.12, 2 * dt);
    } else {
      this.targetFogColor.copy(this.baseFogColor);
      this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, 1.05, 2 * dt);
    }
    this.scene.fog.color.lerp(this.targetFogColor, Math.min(1, 2.5 * dt));
    this.scene.background.copy(this.scene.fog.color);
  }

  applyQuality(quality) {
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
    if (quality === 'low') {
      this.sunLight.castShadow = false;
      this.rimLight.visible = false;
      return;
    }

    this.rimLight.visible = true;
    this.sunLight.castShadow = true;
    const targetRes = isMobile
      ? quality === 'high'
        ? 1024
        : 512
      : quality === 'medium'
        ? 1024
        : 2048;

    if (this.sunLight.shadow.mapSize.x !== targetRes) {
      this.sunLight.shadow.mapSize.set(targetRes, targetRes);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  dispose() {
    for (const item of this.disposables) {
      item.dispose();
    }
    this.sunLight.shadow.map?.dispose();
  }
}
