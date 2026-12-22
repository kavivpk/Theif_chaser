import * as THREE from 'three';

export class EffectsManager {
  constructor(scene) {
    this.scene = scene;
    this.bursts = [];
    this.materialCache = new Map();

    this.particleGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    this.ringGeo = new THREE.RingGeometry(0.25, 0.42, 18);
  }

  #getMaterial(color, isRing = false) {
    const key = `${isRing ? 'r' : 'p'}:${color}`;
    let mat = this.materialCache.get(key);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color,
        side: isRing ? THREE.DoubleSide : THREE.FrontSide,
        transparent: true,
        opacity: isRing ? 0.9 : 1,
        depthWrite: !isRing,
      });
      this.materialCache.set(key, mat);
    }
    return mat;
  }

  spawnPickupBurst(position, color = '#ffd43b') {
    this.#spawnParticles(position, color, 8, 5.2, 0.38);
  }

  spawnHealBurst(position, color = '#34d399') {
    this.#spawnParticles(position, color, 10, 4.4, 0.55, -2.5);
    this.#spawnShockRing(position, '#6ee7b7', 0.45);
  }

  spawnHitBurst(position, color = '#ff922b') {
    this.#spawnParticles(position, color, 11, 7.2, 0.44);
    this.#spawnShockRing(position, '#fde047', 0.36);
  }

  spawnDustPuff(position) {
    this.#spawnParticles(position, '#e2e8f0', 4, 2.8, 0.28);
  }

  spawnCaughtBurst(position) {
    this.#spawnParticles(position, '#ffd43b', 14, 7.8, 0.56);
    this.#spawnShockRing(position, '#34d399', 0.45);
  }

  #spawnParticles(origin, color, count, speed, duration, gravity = 14.0) {
    const group = new THREE.Group();
    group.position.copy(origin);
    const material = this.#getMaterial(color, false);

    const particles = [];
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, material);
      const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.25;
      const up = 2.0 + (i % 3) * 1.25;
      const radial = speed * (0.55 + (i % 3) * 0.22);

      group.add(mesh);
      particles.push({
        mesh,
        vx: Math.cos(angle) * radial,
        vy: up,
        vz: Math.sin(angle) * radial,
      });
    }

    this.scene.add(group);
    this.bursts.push({
      type: 'particles',
      group,
      particles,
      age: 0,
      duration,
      gravity,
    });
  }

  #spawnShockRing(origin, color, duration) {
    const material = this.#getMaterial(color, true);
    const mesh = new THREE.Mesh(this.ringGeo, material);
    mesh.position.copy(origin);
    this.scene.add(mesh);

    this.bursts.push({
      type: 'ring',
      mesh,
      age: 0,
      duration,
    });
  }

  update(dt) {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i];
      burst.age += dt;
      const t = Math.min(burst.age / burst.duration, 1);

      if (burst.type === 'particles') {
        const scale = Math.max(0.01, 1 - t * 0.85);
        for (let j = 0; j < burst.particles.length; j++) {
          const p = burst.particles[j];
          p.vy -= (burst.gravity ?? 14.0) * dt;
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.position.z += p.vz * dt;
          p.mesh.rotation.x += 8 * dt;
          p.mesh.rotation.y += 8 * dt;
          p.mesh.scale.setScalar(scale);
        }

        if (t >= 1) {
          this.scene.remove(burst.group);
          this.bursts.splice(i, 1);
        }
      } else if (burst.type === 'ring') {
        const scale = 1 + t * 2.8 * (1 - t * 0.15);
        burst.mesh.scale.setScalar(scale);

        if (t >= 1) {
          this.scene.remove(burst.mesh);
          this.bursts.splice(i, 1);
        }
      }
    }
  }

  reset() {
    for (const burst of this.bursts) {
      if (burst.group) this.scene.remove(burst.group);
      if (burst.mesh) this.scene.remove(burst.mesh);
    }
    this.bursts = [];
  }

  dispose() {
    this.reset();
    for (const mat of this.materialCache.values()) {
      mat.dispose();
    }
    this.materialCache.clear();
    this.particleGeo.dispose();
    this.ringGeo.dispose();
  }
}
