import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';

const SLICES = 12;

function seededUnit(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function createRibbonGeometry() {
  const vertexCount = (SLICES + 1) * 2;
  const positions = new Float32Array(vertexCount * 3);
  const indices = [];

  for (let i = 0; i < SLICES; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c);
    indices.push(b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

function updateRibbonGeometry(
  geo,
  centerZ,
  roadPath,
  xLeft,
  xRight,
  yLeft,
  yRight = yLeft
) {
  const segLen = GAME_CONFIG.segmentLength;
  const halfLen = segLen * 0.5;
  const stepZ = segLen / SLICES;
  const posAttr = geo.attributes.position;
  const arr = posAttr.array;

  for (let i = 0; i <= SLICES; i++) {
    const roadPos = centerZ + halfLen - i * stepZ;
    const s = roadPath.sampleAt(roadPos);

    const idx = i * 6;
    arr[idx] = s.centerX + xLeft * s.rightX;
    arr[idx + 1] = s.elevationY + yLeft;
    arr[idx + 2] = s.centerZ + xLeft * s.rightZ;

    arr[idx + 3] = s.centerX + xRight * s.rightX;
    arr[idx + 4] = s.elevationY + yRight;
    arr[idx + 5] = s.centerZ + xRight * s.rightZ;
  }

  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}

export class RoadSegment {
  constructor(assets, variantIndex) {
    this.assets = assets;
    this.variantIndex = variantIndex;
    this.group = new THREE.Group();
    this.ribbonGeos = [];
    this.dynamicPropsGroup = new THREE.Group();
    this.group.add(this.dynamicPropsGroup);

    this.#buildRibbons();
  }

  #makeRibbonMesh(material, { castShadow = false, receiveShadow = true } = {}) {
    const geo = createRibbonGeometry();
    this.ribbonGeos.push(geo);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return { geo, mesh };
  }

  #buildRibbons() {
    const { mat } = this.assets;
    // Main road ribbons
    this.roadRibbon = this.#makeRibbonMesh(mat.asphalt, { receiveShadow: true });
    this.edgeLeftRibbon = this.#makeRibbonMesh(mat.yellowPaint, { receiveShadow: true });
    this.edgeRightRibbon = this.#makeRibbonMesh(mat.yellowPaint, { receiveShadow: true });

    this.shoulderLeftRibbon = this.#makeRibbonMesh(mat.sidewalk, { receiveShadow: true });
    this.shoulderRightRibbon = this.#makeRibbonMesh(mat.sidewalk, { receiveShadow: true });

    this.vergeLeftRibbon = this.#makeRibbonMesh(mat.grass, { receiveShadow: true });
    this.vergeRightRibbon = this.#makeRibbonMesh(mat.grass, { receiveShadow: true });

    this.bridgeRailLeftRibbon = this.#makeRibbonMesh(mat.bridgeRail, { castShadow: true });
    this.bridgeRailRightRibbon = this.#makeRibbonMesh(mat.bridgeRail, { castShadow: true });
  }

  configureFor(centerZ, variantIndex, roadPath) {
    this.variantIndex = variantIndex;
    const env = roadPath.getEnvironmentAt(centerZ);
    const { mat } = this.assets;

    const roadHalf = GAME_CONFIG.roadWidth * 0.5;
    const swW = GAME_CONFIG.sidewalkWidth;
    const shoulderEnd = roadHalf + swW;
    const vergeEnd = shoulderEnd + 11;

    // Update main continuous 3-lane road & shoulder ribbons
    updateRibbonGeometry(this.roadRibbon.geo, centerZ, roadPath, -roadHalf, roadHalf, 0);
    updateRibbonGeometry(
      this.edgeLeftRibbon.geo,
      centerZ,
      roadPath,
      -roadHalf + 0.25,
      -roadHalf + 0.45,
      0.015
    );
    updateRibbonGeometry(
      this.edgeRightRibbon.geo,
      centerZ,
      roadPath,
      roadHalf - 0.45,
      roadHalf - 0.25,
      0.015
    );

    const shoulderY = env === 'bridge' ? 0.14 : env === 'forest' || env === 'hills' ? 0.04 : 0.16;
    updateRibbonGeometry(
      this.shoulderLeftRibbon.geo,
      centerZ,
      roadPath,
      -shoulderEnd,
      -roadHalf,
      shoulderY
    );
    updateRibbonGeometry(
      this.shoulderRightRibbon.geo,
      centerZ,
      roadPath,
      roadHalf,
      shoulderEnd,
      shoulderY
    );

    const isBridge = env === 'bridge';
    this.vergeLeftRibbon.mesh.visible = !isBridge;
    this.vergeRightRibbon.mesh.visible = !isBridge;
    this.bridgeRailLeftRibbon.mesh.visible = isBridge;
    this.bridgeRailRightRibbon.mesh.visible = isBridge;

    if (isBridge) {
      this.shoulderLeftRibbon.mesh.material = mat.bridgeDeck;
      this.shoulderRightRibbon.mesh.material = mat.bridgeDeck;
      updateRibbonGeometry(
        this.bridgeRailLeftRibbon.geo,
        centerZ,
        roadPath,
        -roadHalf - 0.45,
        -roadHalf - 0.15,
        0.95
      );
      updateRibbonGeometry(
        this.bridgeRailRightRibbon.geo,
        centerZ,
        roadPath,
        roadHalf + 0.15,
        roadHalf + 0.45,
        0.95
      );
    } else if (env === 'forest') {
      this.shoulderLeftRibbon.mesh.material = mat.forestShoulder;
      this.shoulderRightRibbon.mesh.material = mat.forestShoulder;
      this.vergeLeftRibbon.mesh.material = mat.forestGrass;
      this.vergeRightRibbon.mesh.material = mat.forestGrass;
      updateRibbonGeometry(
        this.vergeLeftRibbon.geo,
        centerZ,
        roadPath,
        -vergeEnd,
        -shoulderEnd,
        0.2,
        -0.05
      );
      updateRibbonGeometry(
        this.vergeRightRibbon.geo,
        centerZ,
        roadPath,
        shoulderEnd,
        vergeEnd,
        -0.05,
        0.2
      );
    } else if (env === 'hills') {
      this.shoulderLeftRibbon.mesh.material = mat.forestShoulder;
      this.shoulderRightRibbon.mesh.material = mat.forestShoulder;
      this.vergeLeftRibbon.mesh.material = mat.hillSlope;
      this.vergeRightRibbon.mesh.material = mat.hillSlope;
      updateRibbonGeometry(
        this.vergeLeftRibbon.geo,
        centerZ,
        roadPath,
        -vergeEnd,
        -shoulderEnd,
        1.8,
        -0.05
      );
      updateRibbonGeometry(
        this.vergeRightRibbon.geo,
        centerZ,
        roadPath,
        shoulderEnd,
        vergeEnd,
        -0.05,
        1.8
      );
    } else {
      this.shoulderLeftRibbon.mesh.material = mat.sidewalk;
      this.shoulderRightRibbon.mesh.material = mat.sidewalk;
      this.vergeLeftRibbon.mesh.material = mat.grass;
      this.vergeRightRibbon.mesh.material = mat.grass;
      updateRibbonGeometry(
        this.vergeLeftRibbon.geo,
        centerZ,
        roadPath,
        -vergeEnd,
        -shoulderEnd,
        -0.06
      );
      updateRibbonGeometry(
        this.vergeRightRibbon.geo,
        centerZ,
        roadPath,
        shoulderEnd,
        vergeEnd,
        -0.06
      );
    }

    this.#rebuildProps(centerZ, variantIndex, env, roadPath);
  }

  #placeAtRoad(obj, roadPos, laneX, yOff, roadPath) {
    const s = roadPath.sampleAt(roadPos);
    obj.position.set(
      s.centerX + laneX * s.rightX,
      s.elevationY + yOff,
      s.centerZ + laneX * s.rightZ
    );
    obj.rotation.set(s.pitch, s.yaw, 0, 'YXZ');
  }

  #rebuildProps(centerZ, variant, env, roadPath) {
    this.dynamicPropsGroup.clear();
    const { geo, mat } = this.assets;
    const segLen = GAME_CONFIG.segmentLength;

    // 3-lane dashed white lines along the continuous curved road
    const dashCount = 3;
    const dashSpacing = segLen / dashCount;

    for (const dividerX of [-1.4, 1.4]) {
      for (let i = 0; i < dashCount; i++) {
        const wz = centerZ - segLen * 0.5 + dashSpacing * 0.5 + i * dashSpacing;
        const dash = new THREE.Mesh(geo.laneDash, mat.whitePaint);
        const s = roadPath.sampleAt(wz);
        dash.position.set(
          s.centerX + dividerX * s.rightX,
          s.elevationY + 0.015,
          s.centerZ + dividerX * s.rightZ
        );
        dash.rotation.order = 'YXZ';
        dash.rotation.set(-Math.PI / 2 + s.pitch, s.yaw, 0);
        dash.receiveShadow = true;
        this.dynamicPropsGroup.add(dash);
      }
    }

    if (env === 'bridge') {
      this.#buildBridgeScenery(centerZ, roadPath);
    } else if (env === 'forest') {
      this.#buildForestScenery(centerZ, variant, roadPath);
    } else if (env === 'hills') {
      this.#buildHillScenery(centerZ, variant, roadPath);
    } else {
      this.#buildCityScenery(centerZ, variant, env === 'new_city', roadPath);
    }
  }

  #buildCityScenery(centerZ, variant, isNewCity, roadPath) {
    const { geo, mat, buildingMaterials, awningMaterials } = this.assets;
    const roadHalf = GAME_CONFIG.roadWidth * 0.5;
    const swW = GAME_CONFIG.sidewalkWidth;
    const buildingEdgeX = roadHalf + swW + 0.5;
    const swInnerX = roadHalf + 0.9;
    const swMidX = roadHalf + 2.2;

    if (variant % 3 === 0) {
      const s = roadPath.sampleAt(centerZ);
      for (let x = -3.5; x <= 3.5; x += 1.4) {
        const stripe = new THREE.Mesh(geo.crosswalkStripe, mat.whitePaint);
        stripe.position.set(
          s.centerX + x * s.rightX,
          s.elevationY + 0.018,
          s.centerZ + x * s.rightZ
        );
        stripe.rotation.order = 'YXZ';
        stripe.rotation.set(-Math.PI / 2 + s.pitch, s.yaw, 0);
        this.dynamicPropsGroup.add(stripe);
      }
    }

    const slotsZ = [-6, 6];
    const paletteOffset = isNewCity ? 3 : 0;

    for (const side of [-1, 1]) {
      slotsZ.forEach((localZ, slotIdx) => {
        const wz = centerZ + localZ;
        if (roadPath.sampleAt(wz).elevationY > 1.2) return;

        const seed = variant * 13 + (side > 0 ? 7 : 3) + slotIdx * 5 + paletteOffset;
        const height = 10 + ((seed * 37) % 13);
        const width = 6.8 + ((seed * 19) % 3);
        const depth = 7.4;

        const matIdx = seed % buildingMaterials.length;
        const lateralCenter = side * (buildingEdgeX + width * 0.5);

        const buildingGroup = new THREE.Group();
        this.#placeAtRoad(buildingGroup, wz, lateralCenter, 0, roadPath);

        const body = new THREE.Mesh(geo.unitBox, buildingMaterials[matIdx]);
        body.scale.set(width, height, depth);
        body.position.y = height * 0.5;
        body.castShadow = true;
        body.receiveShadow = true;
        buildingGroup.add(body);

        const roofTrim = new THREE.Mesh(geo.unitBox, mat.roofTrim);
        roofTrim.scale.set(width + 0.35, 0.55, depth + 0.35);
        roofTrim.position.y = height + 0.2;
        roofTrim.castShadow = true;
        buildingGroup.add(roofTrim);

        const door = new THREE.Mesh(geo.door, mat.doorDark);
        door.rotation.y = Math.PI / 2;
        door.position.set(-side * (width * 0.5 + 0.05), 1.33, 0);
        buildingGroup.add(door);

        const awning = new THREE.Mesh(
          geo.awning,
          awningMaterials[seed % awningMaterials.length]
        );
        awning.rotation.y = Math.PI / 2;
        awning.rotation.z = side * 0.22;
        awning.position.set(-side * (width * 0.5 + 0.5), 3.05, 0);
        awning.castShadow = true;
        buildingGroup.add(awning);

        this.dynamicPropsGroup.add(buildingGroup);
      });

      const lamp = this.#createStreetlight(-side);
      this.#placeAtRoad(lamp, centerZ + side * 5.5, side * swInnerX, 0.16, roadPath);
      this.dynamicPropsGroup.add(lamp);

      const tree = this.#createRoundTree(true);
      const treeSeed = variant * 17 + side * 7;
      tree.scale.setScalar(0.9 + seededUnit(treeSeed) * 0.24);
      tree.rotation.y = seededUnit(treeSeed + 1) * Math.PI * 2;
      this.#placeAtRoad(tree, centerZ - side * 4.5, side * swMidX, 0.16, roadPath);
      this.dynamicPropsGroup.add(tree);
    }

    const propMode = variant % 3;
    if (propMode === 0) {
      const hydrant = this.#createHydrant();
      this.#placeAtRoad(hydrant, centerZ - 1.2, -swInnerX, 0.16, roadPath);
      this.dynamicPropsGroup.add(hydrant);
    } else if (propMode === 1) {
      const bench = this.#createBench(1);
      this.#placeAtRoad(bench, centerZ - 6.5, -swMidX - 0.5, 0.16, roadPath);
      this.dynamicPropsGroup.add(bench);
    } else {
      const bin = this.#createTrashBin();
      this.#placeAtRoad(bin, centerZ + 1.5, swInnerX, 0.16, roadPath);
      this.dynamicPropsGroup.add(bin);
    }
  }

  #buildForestScenery(centerZ, variant, roadPath) {
    const { geo, mat } = this.assets;
    const roadHalf = GAME_CONFIG.roadWidth * 0.5;
    const segSeed = Math.round(Math.abs(centerZ) * 0.5) + variant * 19;

    for (const side of [-1, 1]) {
      const sideKey = side > 0 ? 11 : 3;

      // Uneven, non-repeating giant trees across foreground, mid-forest, and deep ridge
      const slots = [-9.5, -3.2, 3.4, 9.6];
      for (let idx = 0; idx < slots.length; idx++) {
        const s0 = segSeed + sideKey * 31 + idx * 17;
        const rPos = seededUnit(s0);
        const rLat = seededUnit(s0 + 1);
        const rScale = seededUnit(s0 + 2);
        const rRot = seededUnit(s0 + 3);
        const rVar = seededUnit(s0 + 4);

        if (!(idx === 1 && seededUnit(s0 + 5) < 0.22)) {
          const wz = centerZ + slots[idx] + (rPos - 0.5) * 3.8;
          const variety = Math.floor(rVar * 4);
          const giantTree =
            variety === 0
              ? this.#createGiantPineTree(true)
              : variety === 1
                ? this.#createGiantOakTree(true)
                : variety === 2
                  ? this.#createGiantBirchTree(true)
                  : this.#createGiantPineTree(true);
          if (variety === 3) {
            giantTree.scale.set(0.84, 1.15, 0.84);
          } else {
            giantTree.scale.setScalar(0.84 + rScale * 0.44);
          }
          this.#placeAtRoad(
            giantTree,
            wz,
            side * (roadHalf + 4.1 + rLat * 2.9),
            0.0,
            roadPath
          );
          giantTree.rotateY(rRot * Math.PI * 2);
          this.dynamicPropsGroup.add(giantTree);
        }

        const mLat = seededUnit(s0 + 6);
        const mScale = seededUnit(s0 + 7);
        const mType = Math.floor(seededUnit(s0 + 8) * 3);
        const midTree =
          mType === 0
            ? this.#createGiantOakTree(false)
            : mType === 1
              ? this.#createGiantBirchTree(false)
              : this.#createGiantPineTree(false);
        midTree.scale.setScalar(1.02 + mScale * 0.46);
        this.#placeAtRoad(
          midTree,
          centerZ + slots[idx] + (seededUnit(s0 + 9) - 0.5) * 4.5,
          side * (roadHalf + 9.4 + mLat * 4.4),
          0.08,
          roadPath
        );
        midTree.rotateY(seededUnit(s0 + 10) * Math.PI * 2);
        this.dynamicPropsGroup.add(midTree);

        const dScale = seededUnit(s0 + 11);
        const bgTree =
          seededUnit(s0 + 12) > 0.35
            ? this.#createGiantPineTree(false)
            : this.#createGiantOakTree(false);
        bgTree.scale.setScalar(1.22 + dScale * 0.48);
        this.#placeAtRoad(
          bgTree,
          centerZ + slots[idx] + (seededUnit(s0 + 13) - 0.5) * 5.0,
          side * (roadHalf + 15.2 + seededUnit(s0 + 14) * 5.2),
          0.22,
          roadPath
        );
        bgTree.rotateY(seededUnit(s0 + 15) * Math.PI * 2);
        this.dynamicPropsGroup.add(bgTree);
      }

      for (let b = 0; b < 3; b++) {
        const bSeed = segSeed + sideKey * 53 + b * 23;
        const wz = centerZ - 8 + b * 7.5 + (seededUnit(bSeed) - 0.5) * 3.6;

        const bush = this.#createBush(false);
        bush.scale.setScalar(0.76 + seededUnit(bSeed + 1) * 0.6);
        this.#placeAtRoad(
          bush,
          wz,
          side * (roadHalf + 1.55 + seededUnit(bSeed + 2) * 1.4),
          0.02,
          roadPath
        );
        bush.rotateY(seededUnit(bSeed + 3) * Math.PI * 2);
        this.dynamicPropsGroup.add(bush);

        const fern = new THREE.Mesh(geo.forestFern, mat.oakCanopyA);
        fern.scale.setScalar(0.75 + seededUnit(bSeed + 4) * 0.55);
        this.#placeAtRoad(
          fern,
          wz + (seededUnit(bSeed + 5) - 0.5) * 3.0,
          side * (roadHalf + 1.15 + seededUnit(bSeed + 6) * 0.8),
          0.28,
          roadPath
        );
        fern.rotateY(seededUnit(bSeed + 7) * Math.PI * 2);
        this.dynamicPropsGroup.add(fern);
      }

      for (let r = 0; r < 2; r++) {
        const rSeed = segSeed + sideKey * 71 + r * 29;
        const boulder = new THREE.Mesh(geo.boulder, mat.hillRock);
        const bScale = 0.6 + seededUnit(rSeed) * 0.85;
        boulder.scale.set(bScale, bScale * (0.75 + seededUnit(rSeed + 1) * 0.4), bScale);
        this.#placeAtRoad(
          boulder,
          centerZ + (r === 0 ? -5.2 : 5.4) + (seededUnit(rSeed + 2) - 0.5) * 3.4,
          side * (roadHalf + 2.35 + seededUnit(rSeed + 3) * 2.2),
          0.28 * bScale,
          roadPath
        );
        boulder.rotateY(seededUnit(rSeed + 4) * Math.PI * 2);
        this.dynamicPropsGroup.add(boulder);
      }

      if (seededUnit(segSeed + sideKey * 97) > 0.42) {
        const stump = new THREE.Mesh(geo.trunk, mat.giantBark);
        stump.scale.set(1.25, 0.55, 1.25);
        this.#placeAtRoad(
          stump,
          centerZ + (seededUnit(segSeed + sideKey * 97 + 1) - 0.5) * 10,
          side * (roadHalf + 2.8 + seededUnit(segSeed + sideKey * 97 + 2) * 1.4),
          0.42,
          roadPath
        );
        this.dynamicPropsGroup.add(stump);
      }
    }
  }

  #buildHillScenery(centerZ, variant, roadPath) {
    const { geo, mat } = this.assets;
    const roadHalf = GAME_CONFIG.roadWidth * 0.5;
    const hillSeed = Math.round(Math.abs(centerZ) * 0.5) + variant * 13;

    for (const side of [-1, 1]) {
      const sKey = hillSeed + (side > 0 ? 19 : 7);
      const mound = new THREE.Mesh(geo.hillMound, mat.hillSlope);
      this.#placeAtRoad(
        mound,
        centerZ + side * 2 + (seededUnit(sKey) - 0.5) * 3,
        side * (roadHalf + 11.5),
        -0.4,
        roadPath
      );
      mound.scale.set(1.2, 0.8 + seededUnit(sKey + 1) * 0.45, 1.5);
      mound.receiveShadow = true;
      this.dynamicPropsGroup.add(mound);

      const rock = new THREE.Mesh(geo.boulder, mat.hillRock);
      rock.scale.setScalar(0.75 + seededUnit(sKey + 2) * 0.65);
      this.#placeAtRoad(
        rock,
        centerZ - side * 4.5 + (seededUnit(sKey + 3) - 0.5) * 3,
        side * (roadHalf + 2.9 + seededUnit(sKey + 4) * 1.4),
        0.35,
        roadPath
      );
      rock.rotateY(seededUnit(sKey + 5) * Math.PI * 2);
      rock.castShadow = true;
      this.dynamicPropsGroup.add(rock);

      const pine =
        seededUnit(sKey + 6) > 0.35 ? this.#createGiantPineTree() : this.#createGiantOakTree();
      pine.scale.setScalar(0.72 + seededUnit(sKey + 7) * 0.42);
      this.#placeAtRoad(
        pine,
        centerZ + side * 5.2 + (seededUnit(sKey + 8) - 0.5) * 3.5,
        side * (roadHalf + 5.2 + seededUnit(sKey + 9) * 2.5),
        0.1,
        roadPath
      );
      pine.rotateY(seededUnit(sKey + 10) * Math.PI * 2);
      this.dynamicPropsGroup.add(pine);

      for (const zOff of [-8, 0, 8]) {
        const post = new THREE.Mesh(geo.woodPost, mat.woodBench);
        this.#placeAtRoad(post, centerZ + zOff, side * (roadHalf + 0.55), 0.45, roadPath);
        post.castShadow = true;
        this.dynamicPropsGroup.add(post);
      }
    }
  }

  #buildBridgeScenery(centerZ, roadPath) {
    const { geo, mat } = this.assets;
    const roadHalf = GAME_CONFIG.roadWidth * 0.5;

    const sCenter = roadPath.sampleAt(centerZ);
    const water = new THREE.Mesh(geo.waterPlane, mat.water);
    water.rotation.order = 'YXZ';
    water.rotation.set(-Math.PI / 2, sCenter.yaw, 0);
    water.position.set(sCenter.centerX, -3.2, sCenter.centerZ);
    water.receiveShadow = true;
    this.dynamicPropsGroup.add(water);

    for (const side of [-1, 1]) {
      for (const zOff of [-9, -3, 3, 9]) {
        const wz = centerZ + zOff;
        const post = new THREE.Mesh(geo.bridgePost, mat.bridgeRail);
        this.#placeAtRoad(post, wz, side * (roadHalf + 0.3), 0.52, roadPath);
        post.castShadow = true;
        this.dynamicPropsGroup.add(post);
      }

      const pier = new THREE.Mesh(geo.bridgePier, mat.bridgePier);
      this.#placeAtRoad(pier, centerZ, side * (roadHalf + 1.4), -4.5, roadPath);
      pier.castShadow = true;
      this.dynamicPropsGroup.add(pier);

      const lamp = this.#createStreetlight(-side);
      this.#placeAtRoad(lamp, centerZ + side * 6, side * (roadHalf + 2.0), 0.14, roadPath);
      this.dynamicPropsGroup.add(lamp);
    }
  }

  #createGiantPineTree(castShadow = true) {
    const { geo, mat } = this.assets;
    const tree = new THREE.Group();

    const flare = new THREE.Mesh(geo.giantRootFlare, mat.giantBark);
    flare.position.y = 0.6;
    tree.add(flare);

    const trunk = new THREE.Mesh(geo.giantTrunk, mat.giantBark);
    trunk.position.y = 3.4;
    trunk.castShadow = castShadow;
    tree.add(trunk);

    const t1 = new THREE.Mesh(geo.giantPineTier1, mat.forestDeepLeaf);
    t1.position.y = 6.8;
    t1.castShadow = castShadow;
    t1.receiveShadow = castShadow;
    tree.add(t1);

    const t2 = new THREE.Mesh(geo.giantPineTier2, mat.pineDark);
    t2.position.y = 9.8;
    t2.castShadow = castShadow;
    tree.add(t2);

    const t3 = new THREE.Mesh(geo.giantPineTier3, mat.pineBright);
    t3.position.y = 12.6;
    t3.castShadow = castShadow;
    tree.add(t3);

    return tree;
  }

  #createGiantOakTree(castShadow = true) {
    const { geo, mat } = this.assets;
    const tree = new THREE.Group();

    const flare = new THREE.Mesh(geo.giantRootFlare, mat.giantBark);
    flare.position.y = 0.6;
    tree.add(flare);

    const trunk = new THREE.Mesh(geo.giantTrunk, mat.giantBark);
    trunk.position.y = 3.2;
    trunk.castShadow = castShadow;
    tree.add(trunk);

    const cMain = new THREE.Mesh(geo.giantOakCanopyMain, mat.oakCanopyB);
    cMain.position.set(0, 7.8, 0);
    cMain.castShadow = castShadow;
    cMain.receiveShadow = castShadow;
    tree.add(cMain);

    const cLeft = new THREE.Mesh(geo.giantOakCanopySub, mat.oakCanopyA);
    cLeft.position.set(-1.9, 6.8, 1.1);
    cLeft.castShadow = castShadow;
    tree.add(cLeft);

    const cRight = new THREE.Mesh(geo.giantOakCanopySub, mat.oakCanopyA);
    cRight.position.set(1.8, 7.1, -1.0);
    cRight.castShadow = castShadow;
    tree.add(cRight);

    return tree;
  }

  #createGiantBirchTree(castShadow = true) {
    const { geo, mat } = this.assets;
    const tree = new THREE.Group();

    const trunk = new THREE.Mesh(geo.birchTrunk, mat.birchBark);
    trunk.position.y = 2.9;
    trunk.castShadow = castShadow;
    tree.add(trunk);

    const cMain = new THREE.Mesh(geo.giantOakCanopySub, mat.birchCanopy);
    cMain.position.set(0, 6.8, 0);
    cMain.castShadow = castShadow;
    tree.add(cMain);

    const cTop = new THREE.Mesh(geo.giantOakCanopySub, mat.oakCanopyA);
    cTop.scale.setScalar(0.8);
    cTop.position.set(0.8, 8.2, -0.5);
    cTop.castShadow = castShadow;
    tree.add(cTop);

    return tree;
  }

  #createRoundTree(withPlanter) {
    const { geo, mat } = this.assets;
    const tree = new THREE.Group();

    if (withPlanter) {
      const planter = new THREE.Mesh(geo.planter, mat.planterStone);
      planter.position.y = 0.11;
      planter.receiveShadow = true;
      tree.add(planter);
    }

    const trunk = new THREE.Mesh(geo.trunk, mat.trunk);
    trunk.position.y = 1.05;
    trunk.castShadow = true;
    tree.add(trunk);

    const foliageMain = new THREE.Mesh(geo.foliageMain, mat.foliageLight);
    foliageMain.position.y = 2.45;
    foliageMain.castShadow = true;
    foliageMain.receiveShadow = true;
    tree.add(foliageMain);

    const foliageTop = new THREE.Mesh(geo.foliageTop, mat.foliageDark);
    foliageTop.position.set(0.25, 3.25, -0.15);
    foliageTop.castShadow = true;
    tree.add(foliageTop);

    return tree;
  }

  #createBush(castShadow = false) {
    const { geo, mat } = this.assets;
    const g = new THREE.Group();
    const main = new THREE.Mesh(geo.bushMain, mat.foliageDark);
    main.position.y = 0.5;
    main.castShadow = castShadow;
    g.add(main);

    const side = new THREE.Mesh(geo.bushSide, mat.foliageLight);
    side.position.set(0.5, 0.35, 0.2);
    g.add(side);
    return g;
  }

  #createStreetlight(inwardSign) {
    const { geo, mat } = this.assets;
    const lamp = new THREE.Group();

    const pole = new THREE.Mesh(geo.lampPole, mat.lampMetal);
    pole.position.y = 2.6;
    pole.castShadow = true;
    lamp.add(pole);

    const arm = new THREE.Mesh(geo.lampArm, mat.lampMetal);
    arm.position.set(inwardSign * 0.6, 5.15, 0);
    arm.castShadow = true;
    lamp.add(arm);

    const head = new THREE.Mesh(geo.lampHead, mat.lampMetal);
    head.position.set(inwardSign * 1.15, 5.1, 0);
    lamp.add(head);

    const bulb = new THREE.Mesh(geo.lampBulb, mat.lampGlow);
    bulb.position.set(inwardSign * 1.15, 4.98, 0);
    lamp.add(bulb);

    return lamp;
  }

  #createHydrant() {
    const { geo, mat } = this.assets;
    const g = new THREE.Group();

    const body = new THREE.Mesh(geo.hydrantBody, mat.hydrantRed);
    body.position.y = 0.32;
    body.castShadow = true;
    g.add(body);

    const cap = new THREE.Mesh(geo.hydrantCap, mat.hydrantRed);
    cap.position.y = 0.65;
    cap.castShadow = true;
    g.add(cap);

    const nozzle = new THREE.Mesh(geo.hydrantNozzle, mat.silverMetal);
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.y = 0.45;
    g.add(nozzle);

    return g;
  }

  #createTrashBin() {
    const { geo, mat } = this.assets;
    const g = new THREE.Group();

    const body = new THREE.Mesh(geo.binBody, mat.binBlue);
    body.position.y = 0.42;
    body.castShadow = true;
    g.add(body);

    const lid = new THREE.Mesh(geo.binLid, mat.silverMetal);
    lid.position.y = 0.88;
    lid.castShadow = true;
    g.add(lid);

    return g;
  }

  #createBench(facingSign) {
    const { geo, mat } = this.assets;
    const g = new THREE.Group();

    const seat = new THREE.Mesh(geo.benchSeat, mat.woodBench);
    seat.position.y = 0.42;
    seat.castShadow = true;
    g.add(seat);

    const back = new THREE.Mesh(geo.benchBack, mat.woodBench);
    back.position.set(-facingSign * 0.24, 0.68, 0);
    back.castShadow = true;
    g.add(back);

    for (const zOff of [-0.72, 0.72]) {
      const leg = new THREE.Mesh(geo.benchLeg, mat.lampMetal);
      leg.position.set(0, 0.21, zOff);
      leg.castShadow = true;
      g.add(leg);
    }

    return g;
  }

  dispose() {
    this.dynamicPropsGroup.clear();
    for (const g of this.ribbonGeos) {
      g.dispose();
    }
    this.ribbonGeos = [];
  }
}
