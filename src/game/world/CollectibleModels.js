import * as THREE from 'three';

/**
 * Shared geometry and material cache for the 4 cartoon collectible / projectile types.
 */
export class CollectibleModelCache {
  constructor() {
    this.geometries = [];
    this.materials = [];

    const trackGeo = (g) => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = (m) => {
      this.materials.push(m);
      return m;
    };

    this.geo = {
      // Hover ground ring
      glowRing: trackGeo(new THREE.RingGeometry(0.36, 0.52, 20)),

      // 1. Plastic Bottle
      bottleBody: trackGeo(new THREE.CylinderGeometry(0.2, 0.21, 0.64, 12)),
      bottleLabel: trackGeo(new THREE.CylinderGeometry(0.212, 0.212, 0.22, 12)),
      bottleNeck: trackGeo(new THREE.CylinderGeometry(0.1, 0.19, 0.16, 10)),
      bottleCap: trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 10)),

      // 2. Ball
      ballSphere: trackGeo(new THREE.SphereGeometry(0.34, 16, 12)),
      ballBand: trackGeo(new THREE.TorusGeometry(0.335, 0.045, 8, 20)),

      // 3. Wooden Stick
      stickShaft: trackGeo(new THREE.CylinderGeometry(0.095, 0.12, 0.96, 8)),
      stickEnd: trackGeo(new THREE.CylinderGeometry(0.098, 0.098, 0.05, 8)),
      stickTwig: trackGeo(new THREE.CylinderGeometry(0.035, 0.045, 0.24, 6)),
      stickLeaf: trackGeo(new THREE.BoxGeometry(0.16, 0.04, 0.1)),

      // 4. Brick
      brickBody: trackGeo(new THREE.BoxGeometry(0.64, 0.3, 0.36)),
      brickHole: trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8)),
    };

    this.mat = {
      glowRing: trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xffd43b,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        })
      ),

      // Bottle
      bottlePlastic: trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          roughness: 0.2,
          metalness: 0.08,
          transparent: true,
          opacity: 0.88,
        })
      ),
      bottleLabel: trackMat(
        new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 })
      ),
      bottleCap: trackMat(
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
      ),

      // Ball
      ballOrange: trackMat(
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42 })
      ),
      ballStripe: trackMat(
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
      ),

      // Wooden Stick
      woodBark: trackMat(
        new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.85 })
      ),
      woodCore: trackMat(
        new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.8 })
      ),
      leafGreen: trackMat(
        new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.65 })
      ),

      // Brick
      brickRed: trackMat(
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.75 })
      ),
      brickHole: trackMat(
        new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.9 })
      ),
    };
  }

  createMesh(typeId, { includeGroundRing = false } = {}) {
    const root = new THREE.Group();
    const model = new THREE.Group();
    root.add(model);

    if (includeGroundRing) {
      const ring = new THREE.Mesh(this.geo.glowRing, this.mat.glowRing);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      root.add(ring);
    }

    switch (typeId) {
      case 'bottle': {
        const body = new THREE.Mesh(this.geo.bottleBody, this.mat.bottlePlastic);
        body.castShadow = true;
        model.add(body);

        const label = new THREE.Mesh(this.geo.bottleLabel, this.mat.bottleLabel);
        model.add(label);

        const neck = new THREE.Mesh(this.geo.bottleNeck, this.mat.bottlePlastic);
        neck.position.y = 0.4;
        neck.castShadow = true;
        model.add(neck);

        const cap = new THREE.Mesh(this.geo.bottleCap, this.mat.bottleCap);
        cap.position.y = 0.51;
        cap.castShadow = true;
        model.add(cap);

        model.rotation.z = 0.28;
        break;
      }

      case 'ball': {
        const sphere = new THREE.Mesh(this.geo.ballSphere, this.mat.ballOrange);
        sphere.castShadow = true;
        model.add(sphere);

        const bandA = new THREE.Mesh(this.geo.ballBand, this.mat.ballStripe);
        model.add(bandA);

        const bandB = new THREE.Mesh(this.geo.ballBand, this.mat.ballStripe);
        bandB.rotation.y = Math.PI / 2;
        model.add(bandB);
        break;
      }

      case 'stick': {
        const shaft = new THREE.Mesh(this.geo.stickShaft, this.mat.woodBark);
        shaft.castShadow = true;
        model.add(shaft);

        const topEnd = new THREE.Mesh(this.geo.stickEnd, this.mat.woodCore);
        topEnd.position.y = 0.48;
        model.add(topEnd);

        const twig = new THREE.Mesh(this.geo.stickTwig, this.mat.woodBark);
        twig.position.set(0.11, 0.16, 0);
        twig.rotation.z = -0.75;
        model.add(twig);

        const leaf = new THREE.Mesh(this.geo.stickLeaf, this.mat.leafGreen);
        leaf.position.set(0.22, 0.26, 0);
        leaf.rotation.z = 0.35;
        model.add(leaf);

        model.rotation.z = 0.68;
        break;
      }

      case 'brick':
      default: {
        const brick = new THREE.Mesh(this.geo.brickBody, this.mat.brickRed);
        brick.castShadow = true;
        model.add(brick);

        for (const xOff of [-0.18, 0, 0.18]) {
          const hole = new THREE.Mesh(this.geo.brickHole, this.mat.brickHole);
          hole.position.set(xOff, 0.145, 0);
          model.add(hole);
        }

        model.rotation.set(0.2, 0.3, 0.15);
        break;
      }
    }

    return { root, model };
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
