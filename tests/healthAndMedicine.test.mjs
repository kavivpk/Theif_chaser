import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  GAME_CONFIG,
  MEDICINE_TYPES,
  MEDICINE_TYPE_IDS,
  THROWABLE_OBJECTS,
} from '../src/game/config.js';
import { DualHealthSystem } from '../src/game/systems/HealthSystem.js';
import { sharedRoadPath } from '../src/game/world/RoadPath.js';
import { MedicineModelCache } from '../src/game/world/MedicineModels.js';
import { MedicineManager } from '../src/game/systems/MedicineManager.js';
import { ObstacleManager } from '../src/game/systems/ObstacleManager.js';
import { ProjectileManager } from '../src/game/systems/ProjectileManager.js';
import { CollectibleModelCache } from '../src/game/world/CollectibleModels.js';
import { Player } from '../src/game/entities/Player.js';
import { Thief } from '../src/game/entities/Thief.js';

test('Running decreases player health at 1 HP per 10 seconds and triggers Game Over at 0', () => {
  let gameOverCount = 0;
  const health = new DualHealthSystem({
    onPlayerGameOver: () => {
      gameOverCount += 1;
    },
  });

  assert.equal(health.player.current, 100);

  // Simulate 10 seconds of running (600 frames at 60 FPS) -> gentle drain (0.8 HP per 10s)
  for (let i = 0; i < 600; i++) {
    health.update(1 / 60);
  }
  const expectedAfter10s = 100 - GAME_CONFIG.health.playerDrainPerSecond * 10;
  assert.ok(
    Math.abs(health.player.current - expectedAfter10s) < 0.01,
    `Expected ~${expectedAfter10s} HP after 10s, got ${health.player.current}`
  );
  assert.equal(gameOverCount, 0);

  // Drain remaining health to 0
  health.player.applyDamage(expectedAfter10s - 0.2);
  for (let i = 0; i < 600; i++) {
    health.update(1 / 60);
  }
  assert.equal(health.player.current, 0);
  assert.equal(gameOverCount, 1);
});

test('Obstacle collision reduces player health by 15 HP, respects jump clearance, and leaves thief health untouched', () => {
  const scene = new THREE.Scene();
  let step = 0;
  // Deterministic 3 calls per obstacle spawn: [laneIndex, severity(0.5 -> barrier 15 HP), spacing]
  const obstacles = new ObstacleManager(scene, {
    random: () => [0.5, 0.5, 0.2][step++ % 3],
  });

  let gameOvers = 0;
  const health = new DualHealthSystem({
    onPlayerGameOver: () => {
      gameOvers += 1;
    },
  });

  const firstObs = obstacles.obstacles[0];
  assert.ok(firstObs);

  // Jumping high above obstacle clears it safely without damage
  let hits = 0;
  obstacles.update(
    new THREE.Vector3(firstObs.x, 0, firstObs.z),
    1.5,
    firstObs.z + 7.4,
    () => {
      hits += 1;
    }
  );
  assert.equal(hits, 0);
  assert.equal(health.player.current, 100);

  // Ground collision deals 15 HP damage and removes obstacle
  obstacles.update(
    new THREE.Vector3(firstObs.x, 0, firstObs.z),
    0,
    firstObs.z + 7.4,
    (_pos, damage) => {
      health.applyObstacleDamage(damage);
    }
  );
  assert.equal(health.player.current, 85);
  assert.equal(health.thief.current, GAME_CONFIG.health.maxThiefHealth);
  assert.ok(!obstacles.obstacles.includes(firstObs));

  // Repeated obstacle hits eventually trigger Game Over
  for (let i = 0; i < 6; i++) {
    health.obstacleCooldown = 0;
    health.applyObstacleDamage();
  }
  assert.equal(health.player.current, 0);
  assert.equal(gameOvers, 1);

  obstacles.dispose();
});

test('Medicine pickups heal Small (+15), Medium (+30), Large (+50), clamp at 100, and never heal thief', () => {
  assert.deepEqual(MEDICINE_TYPE_IDS, ['small', 'medium', 'large']);
  assert.equal(MEDICINE_TYPES.small.healAmount, 15);
  assert.equal(MEDICINE_TYPES.medium.healAmount, 30);
  assert.equal(MEDICINE_TYPES.large.healAmount, 50);

  const scene = new THREE.Scene();
  const medCache = new MedicineModelCache();
  let idx = 0;
  // Deterministic 4 calls per spawn: [typeIndex, laneIndex, phase, spacing]
  const rng = [
    0.0, 0.5, 0.2, 0.1, // small (+15)
    0.4, 0.5, 0.2, 0.1, // medium (+30)
    0.8, 0.5, 0.2, 0.1, // large (+50)
  ];
  const manager = new MedicineManager(scene, medCache, {
    random: () => rng[idx++ % rng.length],
  });

  const health = new DualHealthSystem();
  const thiefStartHp = health.thief.current;
  health.player.applyDamage(70); // Player at 30 HP
  health.damageThief(60);        // Thief down by 60 HP
  assert.equal(health.player.current, 30);
  assert.equal(health.thief.current, thiefStartHp - 60);

  // Pickup 1: Small (+15 -> 45)
  const p1 = manager.pickups[0];
  const initRot = p1.model.rotation.y;
  manager.update(1 / 30, new THREE.Vector3(0, 0, 0), 0, 7.4);
  assert.ok(p1.model.rotation.y > initRot, 'Medicine should rotate slowly');

  manager.update(
    1 / 60,
    new THREE.Vector3(p1.x, p1.y, p1.z),
    0,
    p1.z + 7.4,
    (spec) => health.healPlayer(spec.healAmount),
    p1.roadZ,
    p1.laneOffset
  );
  assert.equal(health.player.current, 45);
  assert.equal(health.thief.current, thiefStartHp - 60, 'Medicine must never restore thief health');
  assert.ok(!manager.pickups.includes(p1));

  // Pickup 2: Medium (+30 -> 75)
  const p2 = manager.pickups[0];
  manager.update(
    1 / 60,
    new THREE.Vector3(p2.x, p2.y, p2.z),
    0,
    p2.z + 7.4,
    (spec) => health.healPlayer(spec.healAmount),
    p2.roadZ,
    p2.laneOffset
  );
  assert.equal(health.player.current, 75);

  // Pickup 3: Large (+50 -> clamped at 100)
  const p3 = manager.pickups[0];
  manager.update(
    1 / 60,
    new THREE.Vector3(p3.x, p3.y, p3.z),
    0,
    p3.z + 7.4,
    (spec) => health.healPlayer(spec.healAmount),
    p3.roadZ,
    p3.laneOffset
  );
  assert.equal(health.player.current, 100);
  assert.equal(health.thief.current, thiefStartHp - 60);

  manager.dispose();
  medCache.dispose();
});

test('Projectiles reduce thief health by exact damage values, trigger caught state at 0, and prepare next thief', () => {
  const scene = new THREE.Scene();
  const cache = new CollectibleModelCache();
  const projectiles = new ProjectileManager(scene, cache);
  const player = new Player(scene);
  const thief = new Thief(scene);

  let caughtCount = 0;
  const health = new DualHealthSystem({
    onThiefCaught: () => {
      caughtCount += 1;
      thief.triggerCaught();
    },
  });

  // Hit sequence summing to 280 HP: Brick (20)*9 + Stick (15)*4 + Ball (12)*2 + Bottle (8)*2 = 280
  const sequence = [
    { spec: THROWABLE_OBJECTS.brick, expectedHp: 260 },
    { spec: THROWABLE_OBJECTS.brick, expectedHp: 240 },
    { spec: THROWABLE_OBJECTS.brick, expectedHp: 220 },
    { spec: THROWABLE_OBJECTS.brick, expectedHp: 200 },
    { spec: THROWABLE_OBJECTS.brick, expectedHp: 180 },
    { spec: THROWABLE_OBJECTS.brick, expectedHp: 160 },
    { spec: THROWABLE_OBJECTS.brick, expectedHp: 140 },
    { spec: THROWABLE_OBJECTS.brick, expectedHp: 120 },
    { spec: THROWABLE_OBJECTS.brick, expectedHp: 100 },
    { spec: THROWABLE_OBJECTS.stick, expectedHp: 85 },
    { spec: THROWABLE_OBJECTS.stick, expectedHp: 70 },
    { spec: THROWABLE_OBJECTS.stick, expectedHp: 55 },
    { spec: THROWABLE_OBJECTS.stick, expectedHp: 40 },
    { spec: THROWABLE_OBJECTS.ball, expectedHp: 28 },
    { spec: THROWABLE_OBJECTS.ball, expectedHp: 16 },
    { spec: THROWABLE_OBJECTS.bottle, expectedHp: 8 },
    { spec: THROWABLE_OBJECTS.bottle, expectedHp: 0 },
  ];

  for (const step of sequence) {
    const origin = new THREE.Vector3(
      player.position.x + 0.36,
      1.32,
      player.position.z - 0.55
    );
    projectiles.spawn(step.spec, origin, thief.position, {
      roadPath: sharedRoadPath,
      playerRoadZ: player.roadZ,
      thiefRoadZ: thief.roadZ,
      playerLaneOffset: player.laneOffset,
    });

    for (let f = 0; f < 60; f++) {
      player.update(1 / 60);
      thief.update(1 / 60, player.roadZ);
      projectiles.update(
        1 / 60,
        player.position,
        thief.position,
        (s) => {
          health.damageThief(s.damage);
          thief.setHealthRatio(health.thief.ratio);
        },
        {
          playerRoadZ: player.roadZ,
          thiefLaneOffset: thief.swayOffset,
        }
      );
    }

    assert.equal(health.thief.current, step.expectedHp);
  }

  assert.equal(caughtCount, 1);
  assert.equal(thief.isCaught, true);

  // Prepare next thief resets thief health to maxThiefHealth and clears caught state
  thief.prepareNextThief(player.roadZ);
  health.resetThiefForNextChase();
  assert.equal(thief.isCaught, false);
  assert.equal(health.thief.current, GAME_CONFIG.health.maxThiefHealth);
  assert.equal(thief.healthRatio, 1);

  projectiles.dispose();
  player.dispose();
  thief.dispose();
  cache.dispose();
});

test('Restart resets player health, thief health, player position, and obstacles cleanly', () => {
  const scene = new THREE.Scene();
  const player = new Player(scene);
  const thief = new Thief(scene);
  const health = new DualHealthSystem();

  player.shiftLane(1);
  for (let i = 0; i < 60; i++) {
    player.update(1 / 60);
    thief.update(1 / 60, player.position.z);
  }
  health.player.applyDamage(100);
  health.damageThief(65);
  assert.equal(health.player.isDepleted, true);
  assert.ok(player.distance > 10);

  // Restart reset
  player.reset();
  thief.reset();
  health.resetAll();

  assert.equal(health.player.current, 100);
  assert.equal(health.thief.current, GAME_CONFIG.health.maxThiefHealth);
  assert.equal(player.laneIndex, GAME_CONFIG.defaultLaneIndex);
  assert.equal(player.position.x, 0);
  assert.equal(player.position.z, 0);
  assert.equal(player.distance, 0);
  assert.equal(thief.position.z, -GAME_CONFIG.thiefLeadDistance);

  player.dispose();
  thief.dispose();
});

test('Instant obstacle crash triggers immediate Game Over and swept collision catches fast frame crossings', () => {
  assert.equal(GAME_CONFIG.health.instantGameOverOnObstacle, true);

  const scene = new THREE.Scene();
  let step = 0;
  // Spawn an overhead gate (roll = 0.72 -> gate) in lane 1
  const obstacles = new ObstacleManager(scene, {
    random: () => [0.5, 0.72, 0.2][step++ % 3],
  });

  let gameOvers = 0;
  const health = new DualHealthSystem({
    onPlayerGameOver: () => {
      gameOvers += 1;
    },
  });

  const gateObs = obstacles.obstacles[0];
  assert.equal(gateObs.severity, 'gate');
  assert.equal(gateObs.requiresSlide, true);

  // Sliding through gate clears safely
  let hits = 0;
  obstacles.update(
    new THREE.Vector3(gateObs.x, 0, gateObs.z),
    0,
    gateObs.z + 7.4,
    () => {
      hits += 1;
    },
    gateObs.roadZ,
    gateObs.laneOffset,
    true,
    gateObs.roadZ + 1.2
  );
  assert.equal(hits, 0);
  assert.equal(gameOvers, 0);

  // Standing run crossing gate in a single wide frame triggers swept hit + instant Game Over
  obstacles.update(
    new THREE.Vector3(gateObs.x, 0, gateObs.z - 1.3),
    0,
    gateObs.z + 7.4,
    (_pos, _damage, severity, name) => {
      hits += 1;
      assert.equal(severity, 'gate');
      assert.equal(name, 'Overhead Gate');
      health.triggerObstacleCrash();
    },
    gateObs.roadZ - 1.3,
    gateObs.laneOffset,
    false,
    gateObs.roadZ + 1.3
  );

  assert.equal(hits, 1);
  assert.equal(health.player.current, 0);
  assert.equal(gameOvers, 1);

  obstacles.dispose();
});
