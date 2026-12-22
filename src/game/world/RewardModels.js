import * as THREE from 'three';

/**
 * Shared geometry & material cache for 3D road Coins and Rare Diamonds.
 */
export class RewardModelCache {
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
      coinDisc: trackGeo(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 18)),
      coinRim: trackGeo(new THREE.TorusGeometry(0.28, 0.036, 8, 18)),
      coinCenter: trackGeo(new THREE.OctahedronGeometry(0.11, 0)),
      coinRing: trackGeo(new THREE.RingGeometry(0.26, 0.38, 16)),

      diamondCrown: trackGeo(new THREE.CylinderGeometry(0.26, 0.48, 0.22, 8)),
      diamondPavilion: trackGeo(new THREE.ConeGeometry(0.48, 0.54, 8)),
      diamondHalo: trackGeo(new THREE.TorusGeometry(0.56, 0.025, 6, 24)),
      diamondRing: trackGeo(new THREE.RingGeometry(0.42, 0.62, 22)),
    };

    this.mat = {
      coinGold: trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0x78350f,
          emissiveIntensity: 0.28,
          metalness: 0.62,
          roughness: 0.24,
        })
      ),
      coinRim: trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0x92400e,
          emissiveIntensity: 0.22,
          metalness: 0.72,
          roughness: 0.2,
        })
      ),
      coinGround: trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        })
      ),

      diamondGem: trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.55,
          metalness: 0.22,
          roughness: 0.08,
          transparent: true,
          opacity: 0.92,
        })
      ),
      diamondFacet: trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xe0f2fe,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.45,
          metalness: 0.45,
          roughness: 0.12,
        })
      ),
      diamondGround: trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
        })
      ),
    };
  }

  createCoinMesh() {
    const root = new THREE.Group();
    const model = new THREE.Group();
    root.add(model);

    const ground = new THREE.Mesh(this.geo.coinRing, this.mat.coinGround);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0.025;
    root.add(ground);

    const disc = new THREE.Mesh(this.geo.coinDisc, this.mat.coinGold);
    disc.rotation.x = Math.PI / 2;
    disc.castShadow = true;
    model.add(disc);

    const rim = new THREE.Mesh(this.geo.coinRim, this.mat.coinRim);
    model.add(rim);

    const center = new THREE.Mesh(this.geo.coinCenter, this.mat.coinRim);
    center.scale.set(1, 1, 0.55);
    model.add(center);

    return { root, model };
  }

  createDiamondMesh() {
    const root = new THREE.Group();
    const model = new THREE.Group();
    root.add(model);

    const ground = new THREE.Mesh(this.geo.diamondRing, this.mat.diamondGround);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0.03;
    root.add(ground);

    const crown = new THREE.Mesh(this.geo.diamondCrown, this.mat.diamondFacet);
    crown.position.y = 0.16;
    crown.castShadow = true;
    model.add(crown);

    const pavilion = new THREE.Mesh(this.geo.diamondPavilion, this.mat.diamondGem);
    pavilion.rotation.x = Math.PI;
    pavilion.position.y = -0.22;
    pavilion.castShadow = true;
    model.add(pavilion);

    const halo = new THREE.Mesh(this.geo.diamondHalo, this.mat.diamondFacet);
    halo.rotation.x = Math.PI * 0.36;
    model.add(halo);

    return { root, model };
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.geometries = [];
    this.materials = [];
  }
}
