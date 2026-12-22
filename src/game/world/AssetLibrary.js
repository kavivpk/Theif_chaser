import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';

function makeBuildingFacadeTexture(wallHex) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Base wall color
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle horizontal floor bands
  ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
  for (let y = 0; y < canvas.height; y += 64) {
    ctx.fillRect(0, y, canvas.width, 4);
  }

  // Cartoon window grid (skipping bottom ground floor band for shopfront)
  const cols = 3;
  const rows = 6;
  const marginX = 24;
  const gapX = 20;
  const winW = (canvas.width - marginX * 2 - gapX * (cols - 1)) / cols;
  const winH = 44;
  const startY = 30;
  const rowStep = 66;

  for (let r = 0; r < rows; r++) {
    const wy = startY + r * rowStep;
    for (let c = 0; c < cols; c++) {
      const wx = marginX + c * (winW + gapX);

      // Outer frame
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(wx - 3, wy - 3, winW + 6, winH + 6);

      // Window glass gradient
      const isWarmLit = (r * 3 + c * 7) % 5 === 0;
      ctx.fillStyle = isWarmLit ? '#ffeaa7' : '#74b9ff';
      ctx.fillRect(wx, wy, winW, winH);

      // Diagonal specular cartoon shine
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.beginPath();
      ctx.moveTo(wx + 4, wy);
      ctx.lineTo(wx + 16, wy);
      ctx.lineTo(wx + 4, wy + 22);
      ctx.closePath();
      ctx.fill();

      // Window sill
      ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
      ctx.fillRect(wx - 4, wy + winH + 2, winW + 8, 5);
    }
  }

  // Ground floor band slightly darker trim
  ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
  ctx.fillRect(0, canvas.height - 84, canvas.width, 84);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export class AssetLibrary {
  constructor() {
    this.geometries = [];
    this.materials = [];
    this.textures = [];

    const segLen = GAME_CONFIG.segmentLength;
    const roadW = GAME_CONFIG.roadWidth;
    const swW = GAME_CONFIG.sidewalkWidth;

    // --- Road & Scenery Geometries ---
    this.geo = {
      laneDash: this.#trackGeo(new THREE.PlaneGeometry(0.22, 3.2)),
      crosswalkStripe: this.#trackGeo(new THREE.PlaneGeometry(0.7, 2.8)),

      // Buildings
      unitBox: this.#trackGeo(new THREE.BoxGeometry(1, 1, 1)),
      awning: this.#trackGeo(new THREE.BoxGeometry(4.4, 0.35, 1.3)),
      door: this.#trackGeo(new THREE.BoxGeometry(1.5, 2.3, 0.2)),

      // City Trees
      trunk: this.#trackGeo(new THREE.CylinderGeometry(0.2, 0.28, 1.7, 8)),
      foliageMain: this.#trackGeo(new THREE.IcosahedronGeometry(1.25, 1)),
      foliageTop: this.#trackGeo(new THREE.IcosahedronGeometry(0.9, 1)),
      planter: this.#trackGeo(new THREE.CylinderGeometry(0.72, 0.78, 0.22, 10)),

      // Streetlights
      lampPole: this.#trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 5.2, 8)),
      lampArm: this.#trackGeo(new THREE.BoxGeometry(1.35, 0.1, 0.1)),
      lampHead: this.#trackGeo(new THREE.BoxGeometry(0.55, 0.16, 0.32)),
      lampBulb: this.#trackGeo(new THREE.SphereGeometry(0.14, 8, 8)),

      // Sidewalk Props
      hydrantBody: this.#trackGeo(new THREE.CylinderGeometry(0.18, 0.21, 0.65, 8)),
      hydrantCap: this.#trackGeo(new THREE.SphereGeometry(0.19, 8, 6)),
      hydrantNozzle: this.#trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 0.46, 6)),
      binBody: this.#trackGeo(new THREE.CylinderGeometry(0.26, 0.22, 0.85, 8)),
      binLid: this.#trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 8)),
      benchSeat: this.#trackGeo(new THREE.BoxGeometry(0.55, 0.08, 1.8)),
      benchBack: this.#trackGeo(new THREE.BoxGeometry(0.08, 0.45, 1.8)),
      benchLeg: this.#trackGeo(new THREE.BoxGeometry(0.45, 0.42, 0.1)),

      // Forest, Hills & Bridge props
      bushMain: this.#trackGeo(new THREE.IcosahedronGeometry(0.78, 1)),
      bushSide: this.#trackGeo(new THREE.IcosahedronGeometry(0.55, 1)),
      boulder: this.#trackGeo(new THREE.DodecahedronGeometry(0.85, 0)),
      hillMound: this.#trackGeo(new THREE.SphereGeometry(5.5, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      woodPost: this.#trackGeo(new THREE.BoxGeometry(0.18, 0.9, 0.18)),
      bridgePost: this.#trackGeo(new THREE.BoxGeometry(0.22, 1.05, 0.22)),
      bridgePier: this.#trackGeo(new THREE.BoxGeometry(1.4, 9.5, 1.4)),
      waterPlane: this.#trackGeo(new THREE.PlaneGeometry(76, segLen + 1)),

      // Giant Forest Tree Varieties (11-18 units tall, thick trunks, broad canopies)
      giantTrunk: this.#trackGeo(new THREE.CylinderGeometry(0.45, 0.72, 6.8, 10)),
      birchTrunk: this.#trackGeo(new THREE.CylinderGeometry(0.32, 0.48, 5.8, 10)),
      giantPineTier1: this.#trackGeo(new THREE.ConeGeometry(3.4, 4.8, 9)),
      giantPineTier2: this.#trackGeo(new THREE.ConeGeometry(2.6, 4.2, 9)),
      giantPineTier3: this.#trackGeo(new THREE.ConeGeometry(1.8, 3.6, 9)),
      giantOakCanopyMain: this.#trackGeo(new THREE.IcosahedronGeometry(3.2, 1)),
      giantOakCanopySub: this.#trackGeo(new THREE.IcosahedronGeometry(2.35, 1)),
      giantRootFlare: this.#trackGeo(new THREE.ConeGeometry(1.15, 1.2, 8)),
      forestFern: this.#trackGeo(new THREE.ConeGeometry(0.85, 0.65, 7)),
    };

    // --- Shared Materials ---
    this.mat = {
      asphalt: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x353e52, roughness: 0.92, metalness: 0.05 })
      ),
      grass: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x6dd47e, roughness: 0.95 })
      ),
      sidewalk: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0xd9e1ec, roughness: 0.88 })
      ),
      whitePaint: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 })
      ),
      yellowPaint: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0xffd43b, roughness: 0.55 })
      ),
      roofTrim: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 })
      ),
      doorDark: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
      ),
      awningRed: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.65 })
      ),
      awningTeal: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x14b8a6, roughness: 0.65 })
      ),
      awningGold: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65 })
      ),
      awningBlue: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.65 })
      ),
      trunk: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x8d5b34, roughness: 0.9 })
      ),
      foliageLight: this.#trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x34d399,
          roughness: 0.8,
          flatShading: true,
        })
      ),
      foliageDark: this.#trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x10b981,
          roughness: 0.8,
          flatShading: true,
        })
      ),
      planterStone: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 })
      ),
      lampMetal: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.45 })
      ),
      lampGlow: this.#trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfff3b0,
          emissive: 0xffd43b,
          emissiveIntensity: 0.75,
          roughness: 0.2,
        })
      ),
      hydrantRed: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 })
      ),
      silverMetal: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.55 })
      ),
      binBlue: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5 })
      ),
      woodBench: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.75 })
      ),
      forestGrass: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x38a169, roughness: 0.95 })
      ),
      forestShoulder: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x48bb78, roughness: 0.92 })
      ),
      pineDark: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85, flatShading: true })
      ),
      pineBright: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.82, flatShading: true })
      ),
      hillRock: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9, flatShading: true })
      ),
      hillSlope: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x52c46c, roughness: 0.94, flatShading: true })
      ),
      bridgeDeck: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75, metalness: 0.18 })
      ),
      bridgeRail: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.35 })
      ),
      bridgePier: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.82 })
      ),
      water: this.#trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x2299dd,
          roughness: 0.2,
          metalness: 0.15,
        })
      ),
      giantBark: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.94 })
      ),
      birchBark: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0xe2d9c8, roughness: 0.88 })
      ),
      oakCanopyA: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.84, flatShading: true })
      ),
      oakCanopyB: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.85, flatShading: true })
      ),
      birchCanopy: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.8, flatShading: true })
      ),
      forestDeepLeaf: this.#trackMat(
        new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.88, flatShading: true })
      ),
    };

    const buildingPalette = [
      '#ff7675', // Coral
      '#ffd166', // Buttercream gold
      '#4ecdc4', // Mint teal
      '#74b9ff', // Sky blue
      '#a29bfe', // Pastel lavender
      '#ff9f43', // Tangerine
      '#f8efd4', // Warm cream
      '#ff85a1', // Bubblegum rose
    ];

    this.buildingMaterials = buildingPalette.map((hex) => {
      const tex = makeBuildingFacadeTexture(hex);
      if (tex) this.textures.push(tex);
      return this.#trackMat(
        new THREE.MeshStandardMaterial({
          map: tex,
          color: tex ? 0xffffff : hex,
          roughness: 0.78,
          metalness: 0.04,
        })
      );
    });

    this.awningMaterials = [
      this.mat.awningRed,
      this.mat.awningTeal,
      this.mat.awningGold,
      this.mat.awningBlue,
    ];
  }

  #trackGeo(g) {
    this.geometries.push(g);
    return g;
  }

  #trackMat(m) {
    this.materials.push(m);
    return m;
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}
