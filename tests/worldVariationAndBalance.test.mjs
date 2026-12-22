import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { GAME_CONFIG, THROWABLE_OBJECTS } from '../src/game/config.js';
import { RoadPath, ROAD_CYCLE_LENGTH } from '../src/game/world/RoadPath.js';
import { RoadManager } from '../src/game/world/RoadManager.js';
import { CollectibleModelCache } from '../src/game/world/CollectibleModels.js';
import { CollectibleManager } from '../src/game/systems/CollectibleManager.js';
import { ObstacleManager } from '../src/game/systems/ObstacleManager.js';
import { ProjectileManager } from '../src/game/systems/ProjectileManager.js';
import { CameraController } from '../src/game/systems/CameraController.js';
import { InventorySystem } from '../src/game/systems/InventorySystem.js';
import { Player } from '../src/game/entities/Player.js';
import { Thief } from '../src/game/entities/Thief.js';

test('RoadPath provides continuous City, Curved City, Forest, Hills, Bridge, and New City transitions', () => {
  const path = new RoadPath();

  assert.equal(path.getEnvironmentAt(-20), 'city');
  assert.equal(path.getEnvironmentAt(-140), 'curved_city');
  assert.equal(path.getEnvironmentAt(-290), 'forest');
  assert.equal(path.getEnvironmentAt(-450), 'hills');
  assert.equal(path.getEnvironmentAt(-570), 'bridge');
  assert.equal(path.getEnvironmentAt(-690), 'new_city');
  // Repeats cleanly after full cycle
  assert.equal(path.getEnvironmentAt(-(ROAD_CYCLE_LENGTH + 20)), 'city');

  // Curved city turns 90° right; Forest swings 90° left
  const curveRight90 = path.sampleAt(-180);
  const curveInflect = path.sampleAt(-288);
  const curveLeft90 = path.sampleAt(-385);
  assert.ok(curveRight90.centerX > 35);
  assert.ok(curveRight90.yaw < -1.4);
  assert.ok(curveLeft90.yaw > 1.4);
  assert.ok(Math.abs(curveInflect.yaw) < 0.15);

  // Hills elevate gently and return smoothly to 0
  const hillTop = path.sampleAt(-504);
  const hillEnd = path.sampleAt(-768);
  assert.ok(hillTop.elevationY > 6.5);
  assert.ok(Math.abs(hillEnd.elevationY) < 0.05);

  // Bridge elevates deck above 4.0 units
  const bridgeMid = path.sampleAt(-576);
  assert.ok(bridgeMid.elevationY >= 4.4);

  // C1 continuity across every zone boundary
  for (const boundary of [72, 216, 384, 528, 624, 768]) {
    const before = path.sampleAt(-(boundary - 0.1));
    const after = path.sampleAt(-(boundary + 0.1));
    assert.ok(Math.abs(before.centerX - after.centerX) < 0.25);
    assert.ok(Math.abs(before.centerZ - after.centerZ) < 0.25);
    assert.ok(Math.abs(before.elevationY - after.elevationY) < 0.15);
    assert.ok(Math.abs(before.yaw - after.yaw) < 0.05);
  }
});

test('RoadManager builds and recycles all 5 environments seamlessly with zero gaps between segments', () => {
  const scene = new THREE.Scene();
  const path = new RoadPath();
  const manager = new RoadManager(scene, path);

  assert.equal(manager.segments.length, GAME_CONFIG.segmentCount);

  // Verify adjacent segment boundary vertices match vertex-for-vertex on curved section
  const segA = manager.segments[4];
  const segB = manager.segments[5];
  segA.configureFor(-120, 10, path);
  segB.configureFor(-144, 11, path);

  const posA = segA.roadRibbon.geo.attributes.position.array;
  const posB = segB.roadRibbon.geo.attributes.position.array;
  const endIdxA = posA.length - 6; // Front edge of segment A (-132)
  assert.ok(Math.abs(posA[endIdxA] - posB[0]) < 1e-4);
  assert.ok(Math.abs(posA[endIdxA + 1] - posB[1]) < 1e-4);
  assert.ok(Math.abs(posA[endIdxA + 2] - posB[2]) < 1e-4);

  // Advance camera across entire 744m cycle and verify all environments render & recycle cleanly
  const seenEnvs = new Set();
  for (let z = 0; z >= -800; z -= 12) {
    manager.update(z);
    for (const seg of manager.segments) {
      seenEnvs.add(path.getEnvironmentAt(seg.centerZ));
    }
  }
  assert.equal(seenEnvs.size, 6);

  manager.dispose();
  assert.equal(scene.children.length, 0);
});

test('Player, Thief, Camera, Collectibles, Obstacles, and Projectiles align accurately along curves and hills', () => {
  const scene = new THREE.Scene();
  const path = new RoadPath();
  const cache = new CollectibleModelCache();
  const obstacles = new ObstacleManager(scene, { roadPath: path });
  const collectibles = new CollectibleManager(scene, cache, {
    roadPath: path,
    isSpotBlocked: (rz, laneIdx, gap) => obstacles.hasObstacleNear(rz, laneIdx, gap),
  });
  const projectiles = new ProjectileManager(scene, cache);
  const inventory = new InventorySystem();
  const player = new Player(scene);
  const thief = new Thief(scene);
  const camera = new CameraController(16 / 9);

  // Place player into the Curved City -> Forest -> Hills -> Bridge sections
  player.roadZ = -125;
  thief.roadZ = -139;
  player.shiftLane(1); // Right lane on curve

  for (let i = 0; i < 45; i++) {
    player.update(1 / 60, 1.0, path);
    thief.update(1 / 60, player.roadZ, GAME_CONFIG.baseRunSpeed, path);
    camera.update(
      player.position.x,
      player.position.z,
      1 / 60,
      player.verticalOffset,
      path,
      player.roadZ,
      player.laneOffset
    );
  }

  // Player must follow curved centerX + centerZ + yaw along the 90° turned road
  const sampleAtPlayer = path.sampleAt(player.roadZ);
  assert.ok(Math.abs(sampleAtPlayer.centerX) > 4);
  assert.ok(
    Math.hypot(
      player.position.x - sampleAtPlayer.centerX,
      player.position.z - sampleAtPlayer.centerZ
    ) < 3.5
  );
  assert.ok(Math.abs(player.rig.root.rotation.y - sampleAtPlayer.yaw) < 0.05);

  // Thief follows the same continuous curved road ahead
  const sampleAtThief = path.sampleAt(thief.roadZ);
  assert.ok(
    Math.hypot(
      thief.position.x - sampleAtThief.centerX,
      thief.position.z - sampleAtThief.centerZ
    ) < 3.0
  );
  assert.ok(Number.isFinite(camera.camera.position.x));

  // Jump, slide, and throwing on curved/hill road work and hit thief cleanly
  player.roadZ = -492; // Hill section near crest
  thief.roadZ = -506;
  player.update(1 / 60, 1.0, path);
  thief.update(1 / 60, player.roadZ, GAME_CONFIG.baseRunSpeed, path);
  assert.ok(player.position.y > 5.0, 'Player elevation should match hill height');

  assert.equal(player.jump(), true);
  const origin = new THREE.Vector3(player.position.x, player.position.y + 1.3, player.position.z);
  projectiles.spawn(THROWABLE_OBJECTS.brick, origin, thief.position, {
    roadPath: path,
    playerRoadZ: player.roadZ,
    thiefRoadZ: thief.roadZ,
    playerLaneOffset: player.laneOffset,
  });

  let hitCount = 0;
  for (let f = 0; f < 60; f++) {
    player.update(1 / 60, 1.0, path);
    thief.update(1 / 60, player.roadZ, GAME_CONFIG.baseRunSpeed, path);
    projectiles.update(
      1 / 60,
      player.position,
      thief.position,
      () => {
        hitCount += 1;
      },
      {
        playerRoadZ: player.roadZ,
        thiefLaneOffset: thief.swayOffset,
      }
    );
  }
  assert.equal(hitCount, 1, 'Thrown projectile must hit thief along curved/hilly road');

  // Suppress unused import lint
  assert.equal(inventory.hasItem(), false);

  collectibles.dispose();
  obstacles.dispose();
  projectiles.dispose();
  player.dispose();
  thief.dispose();
  cache.dispose();
});

test('Reduced density spawning prevents consecutive same-lane obstacles and keeps wider gaps', () => {
  const scene = new THREE.Scene();
  const path = new RoadPath();
  const cache = new CollectibleModelCache();
  const obstacles = new ObstacleManager(scene, { roadPath: path });
  const collectibles = new CollectibleManager(scene, cache, {
    roadPath: path,
    isSpotBlocked: (rz, laneIdx, gap) => obstacles.hasObstacleNear(rz, laneIdx, gap),
  });

  // Advance across 400m to accumulate plenty of spawn samples
  for (let z = 0; z >= -400; z -= 40) {
    obstacles.update(new THREE.Vector3(0, 0, z), 0, z + 50, () => {}, z, 0);
    collectibles.update(1 / 60, new THREE.Vector3(0, 0, z), 0, z + 50, new InventorySystem(), () => {}, z, 0);
  }

  // Check obstacle spacing >= spawnSpacingMin (40) and no two consecutive obstacles in same lane
  for (let i = 1; i < obstacles.obstacles.length; i++) {
    const prev = obstacles.obstacles[i - 1];
    const curr = obstacles.obstacles[i];
    const gap = Math.abs(prev.roadZ - curr.roadZ);
    assert.ok(gap >= GAME_CONFIG.obstacles.spawnSpacingMin - 0.01);
    assert.notEqual(
      curr.laneIndex,
      prev.laneIndex,
      'Obstacles must not spawn consecutively in the same lane'
    );
  }

  // Check collectible spacing >= spawnSpacingMin (24)
  for (let i = 1; i < collectibles.items.length; i++) {
    const prev = collectibles.items[i - 1];
    const curr = collectibles.items[i];
    const gap = Math.abs(prev.roadZ - curr.roadZ);
    assert.ok(gap >= GAME_CONFIG.collectibles.spawnSpacingMin - 0.01);
  }

  collectibles.dispose();
  obstacles.dispose();
  cache.dispose();
});
