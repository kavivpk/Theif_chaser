import * as THREE from 'three';

/**
 * Shared 3D cartoon models for Small (+15), Medium (+30), and Large (+50) medicine pickups.
 */
export class MedicineModelCache {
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
      glowRing: trackGeo(new THREE.RingGeometry(0.38, 0.56, 20)),

      // Small: compact med capsule / bottle
      smallBody: trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.44, 12)),
      smallCap: trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12)),
      crossHSmall: trackGeo(new THREE.BoxGeometry(0.22, 0.08, 0.48)),
      crossVSmall: trackGeo(new THREE.BoxGeometry(0.08, 0.22, 0.48)),

      // Medium: classic first-aid box
      medBox: trackGeo(new THREE.BoxGeometry(0.56, 0.46, 0.34)),
      medHandle: trackGeo(new THREE.TorusGeometry(0.12, 0.035, 6, 12, Math.PI)),
      crossHMed: trackGeo(new THREE.BoxGeometry(0.28, 0.09, 0.38)),
      crossVMed: trackGeo(new THREE.BoxGeometry(0.09, 0.28, 0.38)),

      // Large: deluxe glowing med pack
      largeBox: trackGeo(new THREE.BoxGeometry(0.72, 0.58, 0.44)),
      largeTrim: trackGeo(new THREE.BoxGeometry(0.76, 0.12, 0.48)),
      crossHLarge: trackGeo(new THREE.BoxGeometry(0.36, 0.12, 0.48)),
      crossVLarge: trackGeo(new THREE.BoxGeometry(0.12, 0.36, 0.48)),
    };

    this.mat = {
      glowRing: trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        })
      ),
      whiteCase: trackMat(
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38 })
      ),
      smallMint: trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x34d399,
          roughness: 0.35,
          emissive: 0x10b981,
          emissiveIntensity: 0.15,
        })
      ),
      medGreen: trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x10b981,
          roughness: 0.4,
          emissive: 0x059669,
          emissiveIntensity: 0.18,
        })
      ),
      largeEmerald: trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x059669,
          roughness: 0.35,
          emissive: 0x34d399,
          emissiveIntensity: 0.22,
        })
      ),
      goldTrim: trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffd43b,
          roughness: 0.3,
          metalness: 0.25,
        })
      ),
      crossRed: trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xef4444,
          roughness: 0.35,
          emissive: 0xef4444,
          emissiveIntensity: 0.18,
        })
      ),
    };
  }

  createMesh(sizeId) {
    const root = new THREE.Group();
    const model = new THREE.Group();
    root.add(model);

    const ring = new THREE.Mesh(this.geo.glowRing, this.mat.glowRing);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.032;
    root.add(ring);

    if (sizeId === 'small') {
      const body = new THREE.Mesh(this.geo.smallBody, this.mat.smallMint);
      body.castShadow = true;
      model.add(body);

      const cap = new THREE.Mesh(this.geo.smallCap, this.mat.whiteCase);
      cap.position.y = 0.28;
      cap.castShadow = true;
      model.add(cap);

      const cH = new THREE.Mesh(this.geo.crossHSmall, this.mat.whiteCase);
      const cV = new THREE.Mesh(this.geo.crossVSmall, this.mat.whiteCase);
      model.add(cH, cV);
    } else if (sizeId === 'medium') {
      const box = new THREE.Mesh(this.geo.medBox, this.mat.whiteCase);
      box.castShadow = true;
      model.add(box);

      const handle = new THREE.Mesh(this.geo.medHandle, this.mat.medGreen);
      handle.position.y = 0.23;
      model.add(handle);

      const cH = new THREE.Mesh(this.geo.crossHMed, this.mat.medGreen);
      const cV = new THREE.Mesh(this.geo.crossVMed, this.mat.medGreen);
      model.add(cH, cV);
    } else {
      const box = new THREE.Mesh(this.geo.largeBox, this.mat.largeEmerald);
      box.castShadow = true;
      model.add(box);

      const trim = new THREE.Mesh(this.geo.largeTrim, this.mat.goldTrim);
      trim.position.y = 0.2;
      model.add(trim);

      const cH = new THREE.Mesh(this.geo.crossHLarge, this.mat.whiteCase);
      const cV = new THREE.Mesh(this.geo.crossVLarge, this.mat.whiteCase);
      cH.position.y = -0.04;
      cV.position.y = -0.04;
      model.add(cH, cV);
    }

    return { root, model };
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
