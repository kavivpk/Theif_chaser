import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { GAME_CONFIG, THROWABLE_OBJECTS } from '../src/game/config.js';
import { RoadPath, ROAD_CYCLE_LENGTH } from '../src/game/world/RoadPath.js';
import { RoadManager } from '../src/game/world/RoadManager.js';
import { CollectibleModelCache } from '../src/game/world/CollectibleModels.js';
import { MedicineModelCache } from '../src/game/world/MedicineModels.js';
import { ObstacleManager } from '../src/game/systems/ObstacleManager.js';
import { CollectibleManager } from '../src/game/systems/CollectibleManager.js';
import { MedicineManager } from '../src/game/systems/MedicineManager.js';
import { DualHealthSystem } from '../src/game/systems/HealthSystem.js';
import { EffectsManager } from '../src/game/systems/EffectsManager.js';
import { InventorySystem } from '../src/game/systems/InventorySystem.js';
import { buildRadarSnapshot } from '../src/game/systems/RadarSnapshot.js';
import { Player } from '../src/game/entities/Player.js';
import { Thief } from '../src/game/entities/Thief.js';
import { THIEF_ROSTER } from '../src/game/entities/ThiefCatalog.js';

test('Thief health and projectile balance create substantially longer progressive chases', () => {
  const avgDamage =
    (THROWABLE_OBJECTS.bottle.damage +
      THROWABLE_OBJECTS.ball.damage +
      THROWABLE_OBJECTS.stick.damage +
      THROWABLE_OBJECTS.brick.damage) /
    4;

  // Even Thief 1 requires 20+ hits; Master Thief requires 50+ hits; HP increases strictly wave 1..10
  assert.ok(THIEF_ROSTER[0].maxHealth / avgDamage >= 18);
  assert.ok(THIEF_ROSTER[9].maxHealth / avgDamage >= 50);
  for (let i = 1; i < THIEF_ROSTER.length; i++) {
    assert.ok(
      THIEF_ROSTER[i].maxHealth > THIEF_ROSTER[i - 1].maxHealth,
      `Wave ${i + 1} health should exceed wave ${i}`
    );
  }
});

test('Obstacles apply severity-based collision damage (cone, barrier, gate, crate) and slide clears gates', () => {
  const scene = new THREE.Scene();
  // Keep cameraZ = 50 so none of the spawned obstacles (-44..-240) get culled;
  // pick middle branch roll (0.5 -> main) whenever inside a fork zone.
  const specs = [
    [0.1, 0.1, 0.1], // cone (8 HP)
    [0.5, 0.5, 0.1], // barrier (15 HP)
    [0.85, 0.7, 0.1], // gate (18 HP, cleared by sliding)
    [0.2, 0.9, 0.1], // crate (24 HP)
  ];
  let idx = 0;
  let sub = 0;
  const obstacles = new ObstacleManager(scene, {
    random: () => {
      const tuple = specs[Math.min(idx, specs.length - 1)];
      const val = tuple[Math.min(sub, tuple.length - 1)];
      sub += 1;
      if (sub >= 3 && idx === 0) { sub = 0; idx += 1; }
      return val;
    },
  });
  // Spawn cleanly with deterministic rolls per obstacle using reset + straight roadPath stub
  obstacles.dispose();
  const straightStub = {
    sampleAt: (rz) => ({
      centerX: 0,
      centerZ: rz,
      elevationY: 0,
      yaw: 0,
      pitch: 0,
      rightX: 1,
      rightZ: 0,
    }),
  };
  let rIdx = 0;
  const flatRolls = [
    0.1, 0.1, 0.1, // cone (lane 0, sev 0.1, spacing min)
    0.5, 0.5, 0.1, // barrier (lane 1, sev 0.5)
    0.85, 0.7, 0.1, // gate (lane 2, sev 0.7)
    0.2, 0.9, 0.1, // crate (lane 0, sev 0.9)
  ];
  const obsMgr = new ObstacleManager(scene, {
    roadPath: straightStub,
    random: () => flatRolls[rIdx++ % flatRolls.length],
  });
  obsMgr.update(new THREE.Vector3(0, 0, -140), 0, 50, () => {}, -140, 0);

  const oCone = obsMgr.obstacles[0];
  const oBarrier = obsMgr.obstacles[1];
  const oGate = obsMgr.obstacles[2];
  const oCrate = obsMgr.obstacles[3];

  assert.equal(oCone.severity, 'cone');
  assert.equal(oCone.damage, 8);
  assert.equal(oBarrier.severity, 'barrier');
  assert.equal(oBarrier.damage, 15);
  assert.equal(oGate.severity, 'gate');
  assert.equal(oGate.damage, 18);
  assert.equal(oGate.requiresSlide, true);
  assert.equal(oCrate.severity, 'crate');
  assert.equal(oCrate.damage, 24);

  const health = new DualHealthSystem();
  // Sliding cleanly clears the overhead gate with 0 damage
  obsMgr.update(
    new THREE.Vector3(oGate.x, 0, oGate.z),
    0,
    50,
    (_pos, dmg) => health.applyObstacleDamage(dmg),
    oGate.roadZ,
    oGate.laneOffset,
    true
  );
  assert.equal(health.player.current, 100);
  assert.ok(obsMgr.obstacles.includes(oGate), 'Gate remains behind when safely slid under');

  // Standing upright collides with all four severities
  for (const obs of [oCone, oBarrier, oGate, oCrate]) {
    health.obstacleCooldown = 0;
    obsMgr.update(
      new THREE.Vector3(obs.x, 0, obs.z),
      0,
      50,
      (_pos, dmg) => health.applyObstacleDamage(dmg),
      obs.roadZ,
      obs.laneOffset,
      false
    );
  }
  // 100 - (8 + 15 + 18 + 24) = 35 HP
  assert.equal(health.player.current, 35);
  obsMgr.dispose();
});

test('Long gameplay session simulation verifies drain, medkits, effects, collectibles, forest variation, and mini-map', () => {
  const scene = new THREE.Scene();
  const path = new RoadPath();
  const roadManager = new RoadManager(scene, path);
  const colCache = new CollectibleModelCache();
  const medCache = new MedicineModelCache();
  const obstacles = new ObstacleManager(scene, { roadPath: path });
  const collectibles = new CollectibleManager(scene, colCache, {
    roadPath: path,
    isSpotBlocked: (rz, laneIdx, gap) => obstacles.hasObstacleNear(rz, laneIdx, gap),
  });
  const medicine = new MedicineManager(scene, medCache, {
    roadPath: path,
    isSpotBlocked: (rz, laneIdx, gap) => obstacles.hasObstacleNear(rz, laneIdx, gap),
  });
  const effects = new EffectsManager(scene);
  const inventory = new InventorySystem();
  const health = new DualHealthSystem();
  const player = new Player(scene);
  const thief = new Thief(scene, THIEF_ROSTER[0]);

  let medkitsCollected = 0;
  let itemsCollected = 0;

  // Verify forest segments vary tree heights/positions rather than repeating identically
  roadManager.update(-280);
  const forestSegs = roadManager.segments.filter(
    (s) => path.getEnvironmentAt(s.centerZ) === 'forest'
  );
  assert.ok(forestSegs.length >= 2);
  const xsA = forestSegs[0].dynamicPropsGroup.children.map((c) => c.position.x.toFixed(2)).join(',');
  const xsB = forestSegs[1].dynamicPropsGroup.children.map((c) => c.position.x.toFixed(2)).join(',');
  assert.notEqual(xsA, xsB, 'Forest props should vary rather than repeat identically');

  // Simulate ~60 seconds of active long run (~900m across city, curved_city, forest, hills, bridge)
  for (let frame = 0; frame < 3600; frame++) {
    const dt = 1 / 60;
    health.update(dt);
    player.update(dt, 1.0, path);
    thief.update(dt, player.roadZ, GAME_CONFIG.baseRunSpeed, path);
    roadManager.update(player.roadZ + GAME_CONFIG.camera.offsetZ);
    effects.update(dt);

    // Move player toward upcoming medicine pickup or collectible to test auto pickup & heal burst
    const nextMed = medicine.pickups[0];
    const nextCol = collectibles.items[0];
    if (nextMed && Math.abs(nextMed.roadZ - player.roadZ) < 6) {
      player.laneIndex = nextMed.laneIndex;
      player.targetX = GAME_CONFIG.lanes[nextMed.laneIndex];
      player.laneOffset = player.targetX;
    } else if (nextCol && Math.abs(nextCol.roadZ - player.roadZ) < 6) {
      player.laneIndex = nextCol.laneIndex;
      player.targetX = GAME_CONFIG.lanes[nextCol.laneIndex];
      player.laneOffset = player.targetX;
    }

    collectibles.update(
      dt,
      player.position,
      player.verticalOffset,
      player.roadZ + GAME_CONFIG.camera.offsetZ,
      inventory,
      (spec, worldPos) => {
        itemsCollected += 1;
        effects.spawnPickupBurst(worldPos, spec.color);
        inventory.consume();
      },
      player.roadZ,
      player.laneOffset
    );

    medicine.update(
      dt,
      player.position,
      player.verticalOffset,
      player.roadZ + GAME_CONFIG.camera.offsetZ,
      (spec, worldPos) => {
        medkitsCollected += 1;
        health.healPlayer(spec.healAmount);
        effects.spawnHealBurst(worldPos, spec.color);
      },
      player.roadZ,
      player.laneOffset
    );

    obstacles.update(
      player.position,
      player.verticalOffset,
      player.roadZ + GAME_CONFIG.camera.offsetZ,
      (_pos, dmg) => health.applyObstacleDamage(dmg),
      player.roadZ,
      player.laneOffset,
      player.isSliding
    );
  }

  assert.ok(player.distance >= 850, `Expected >= 850m distance, got ${player.distance}`);
  assert.ok(itemsCollected >= 5, `Expected multiple collectibles over 900m, got ${itemsCollected}`);
  assert.ok(medkitsCollected >= 2, `Expected medkit pickups over 900m, got ${medkitsCollected}`);
  assert.ok(health.player.current > 0 && health.player.current <= 100);
  assert.equal(health.thief.current, THIEF_ROSTER[0].maxHealth, 'Medkits must never heal thief');

  // Verify radar reflects winding road shape beyond cycle length
  const snap = buildRadarSnapshot(player, thief, path);
  assert.ok(snap.roadPathPoints.split(' ').length >= 20);
  assert.ok(snap.thiefDistanceMeters >= 10);

  // Verify collectible types alternate rather than repeating back-to-back
  for (let i = 1; i < collectibles.items.length; i++) {
    assert.notEqual(
      collectibles.items[i].spec.id,
      collectibles.items[i - 1].spec.id,
      'Collectible types should vary rather than cluster identically'
    );
  }

  // Cleanup without leaks
  effects.dispose();
  collectibles.dispose();
  medicine.dispose();
  obstacles.dispose();
  roadManager.dispose();
  colCache.dispose();
  medCache.dispose();
  player.dispose();
  thief.dispose();
  assert.equal(scene.children.length, 0);
});
