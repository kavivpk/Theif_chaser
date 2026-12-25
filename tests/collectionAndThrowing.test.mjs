import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  GAME_CONFIG,
  THROWABLE_OBJECTS,
  THROWABLE_OBJECT_IDS,
} from '../src/game/config.js';
import { CollectibleModelCache } from '../src/game/world/CollectibleModels.js';
import { InventorySystem } from '../src/game/systems/InventorySystem.js';
import { CollectibleManager } from '../src/game/systems/CollectibleManager.js';
import { ProjectileManager } from '../src/game/systems/ProjectileManager.js';
import { EffectsManager } from '../src/game/systems/EffectsManager.js';
import { InputController } from '../src/game/systems/InputController.js';
import { CameraController } from '../src/game/systems/CameraController.js';
import { Player } from '../src/game/entities/Player.js';
import { Thief } from '../src/game/entities/Thief.js';

function createMockEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    emit(type, event) {
      for (const fn of listeners.get(type) ?? []) {
        fn(event);
      }
    },
  };
}

test('All four collectible objects have configured damage values and valid 3D models', () => {
  assert.deepEqual(THROWABLE_OBJECT_IDS, ['bottle', 'ball', 'stick', 'brick']);
  assert.equal(THROWABLE_OBJECTS.bottle.damage, 8);
  assert.equal(THROWABLE_OBJECTS.ball.damage, 12);
  assert.equal(THROWABLE_OBJECTS.stick.damage, 15);
  assert.equal(THROWABLE_OBJECTS.brick.damage, 20);

  const cache = new CollectibleModelCache();
  for (const id of THROWABLE_OBJECT_IDS) {
    const { root, model } = cache.createMesh(id, { includeGroundRing: true });
    assert.ok(root.children.length >= 2, `${id} should include ground ring + model`);
    assert.ok(model.children.length >= 1, `${id} should contain 3D geometry`);
  }
  cache.dispose();
});

test('Inventory stores one item at a time, never overwrites, and allows re-collection after throw', () => {
  const notifications = [];
  const inventory = new InventorySystem((item) => notifications.push(item?.id ?? null));

  assert.equal(inventory.hasItem(), false);
  assert.equal(inventory.consume(), null);

  assert.equal(inventory.collect(THROWABLE_OBJECTS.bottle), true);
  assert.equal(inventory.hasItem(), true);
  assert.equal(inventory.getHeldItem().id, 'bottle');

  // Must NOT overwrite existing held object
  assert.equal(inventory.collect(THROWABLE_OBJECTS.brick), false);
  assert.equal(inventory.getHeldItem().id, 'bottle');

  const consumed = inventory.consume();
  assert.equal(consumed.id, 'bottle');
  assert.equal(inventory.hasItem(), false);
  assert.equal(inventory.getHeldItem(), null);

  // Can collect again after throwing
  assert.equal(inventory.collect(THROWABLE_OBJECTS.stick), true);
  assert.equal(inventory.getHeldItem().id, 'stick');
  assert.deepEqual(notifications, ['bottle', null, 'stick']);

  inventory.dispose();
});

test('Collectibles rotate on road, collect on player approach, emit effect, and do not overwrite held item', () => {
  const scene = new THREE.Scene();
  const cache = new CollectibleModelCache();
  const effects = new EffectsManager(scene);
  const inventory = new InventorySystem();

  // Deterministic sequence cycling through all 4 types across lanes
  let step = 0;
  const values = [0.0, 0.5, 0.26, 0.16, 0.51, 0.83, 0.76, 0.5];
  const manager = new CollectibleManager(scene, cache, {
    random: () => values[step++ % values.length],
  });

  assert.ok(manager.items.length >= 3);
  const first = manager.items[0];
  const initialRotY = first.model.rotation.y;

  // Update once far away to verify rotation
  manager.update(1 / 30, new THREE.Vector3(0, 0, 0), 0, 7.4, inventory);
  assert.ok(first.model.rotation.y > initialRotY);

  // Move player directly onto first collectible -> collects & removes from road
  let collectedEvents = 0;
  manager.update(
    1 / 60,
    new THREE.Vector3(first.x, 0, first.z),
    0,
    first.z + 7.4,
    inventory,
    (spec, pos) => {
      collectedEvents += 1;
      effects.spawnPickupBurst(pos, spec.color);
    }
  );

  assert.equal(collectedEvents, 1);
  assert.equal(inventory.getHeldItem().id, first.spec.id);
  assert.ok(!manager.items.includes(first), 'Collected object must be removed from road');
  assert.equal(effects.bursts.length, 1);

  // Approaching second collectible while holding first must NOT overwrite inventory
  const second = manager.items[0];
  manager.update(
    1 / 60,
    new THREE.Vector3(second.x, 0, second.z),
    0,
    second.z + 7.4,
    inventory,
    () => {
      collectedEvents += 1;
    }
  );
  assert.equal(collectedEvents, 1);
  assert.equal(inventory.getHeldItem().id, first.spec.id);
  assert.ok(manager.items.includes(second), 'Second item stays on road while inventory full');

  effects.dispose();
  manager.dispose();
  cache.dispose();
});

test('Left-hand throw keys (Q, Z) trigger throw while extra keys are ignored and movement keys work', () => {
  const originalWindow = globalThis.window;
  const mockWindow = createMockEventTarget();
  globalThis.window = mockWindow;

  try {
    const target = createMockEventTarget();
    const calls = [];
    const input = new InputController(target, {
      onLaneDelta: (d) => calls.push(`lane:${d}`),
      onJump: () => calls.push('jump'),
      onSlide: () => calls.push('slide'),
      onThrow: () => calls.push('throw'),
      onPauseToggle: () => calls.push('pause'),
    });

    mockWindow.emit('keydown', { code: 'KeyQ', repeat: false, preventDefault() {} });
    mockWindow.emit('keydown', { code: 'KeyZ', repeat: false, preventDefault() {} });
    // Removed extra keys and modifier combos must NOT trigger throw
    for (const ignored of ['KeyE', 'KeyR', 'KeyF', 'KeyX', 'KeyC']) {
      mockWindow.emit('keydown', { code: ignored, repeat: false, preventDefault() {} });
    }
    mockWindow.emit('keydown', { code: 'KeyQ', ctrlKey: true, repeat: false, preventDefault() {} });

    mockWindow.emit('keydown', { code: 'ArrowLeft', repeat: false, preventDefault() {} });
    mockWindow.emit('keydown', { code: 'KeyW', repeat: false, preventDefault() {} });
    mockWindow.emit('keydown', { code: 'Space', repeat: false, preventDefault() {} });
    mockWindow.emit('keydown', { code: 'ArrowDown', repeat: false, preventDefault() {} });

    assert.deepEqual(calls, ['throw', 'throw', 'lane:-1', 'jump', 'pause', 'slide']);
    input.dispose();
  } finally {
    globalThis.window = originalWindow;
  }
});

test('All four thrown projectiles travel forward, hit the moving thief without tunneling, and trigger hit effects & reaction', () => {
  for (const id of THROWABLE_OBJECT_IDS) {
    const scene = new THREE.Scene();
    const cache = new CollectibleModelCache();
    const projectiles = new ProjectileManager(scene, cache);
    const effects = new EffectsManager(scene);
    const player = new Player(scene);
    const thief = new Thief(scene);
    const camera = new CameraController(16 / 9);

    // Move player to right lane to verify projectiles launched from side lanes still hit thief
    player.shiftLane(1);
    for (let i = 0; i < 20; i++) {
      player.update(1 / 60);
      thief.update(1 / 60, player.position.z);
    }

    const spec = THROWABLE_OBJECTS[id];
    const origin = new THREE.Vector3(
      player.position.x + 0.36,
      1.32,
      player.position.z - 0.55
    );

    player.triggerThrow();
    projectiles.spawn(spec, origin, thief.position);
    assert.equal(projectiles.projectiles.length, 1);

    let hitSpec = null;
    for (let frame = 0; frame < 90; frame++) {
      const dt = 1 / 60;
      player.update(dt);
      thief.update(dt, player.position.z);
      camera.update(player.position.x, player.position.z, dt, player.verticalOffset);

      projectiles.update(dt, player.position, thief.position, (s, hitPos) => {
        hitSpec = s;
        effects.spawnHitBurst(hitPos, s.color);
        thief.triggerHitReaction(s.damage);
      });
      effects.update(dt);
    }

    assert.ok(hitSpec, `Expected ${id} projectile to collide with thief`);
    assert.equal(hitSpec.damage, spec.damage);
    assert.equal(projectiles.projectiles.length, 0, 'Projectile removed after collision');
    assert.equal(thief.lastHitDamage, spec.damage);
    assert.ok(Number.isFinite(camera.camera.position.z));

    effects.dispose();
    projectiles.dispose();
    player.dispose();
    thief.dispose();
    cache.dispose();
  }
});

test('Projectiles that travel too far without hitting a target are cleaned up', () => {
  const scene = new THREE.Scene();
  const cache = new CollectibleModelCache();
  const projectiles = new ProjectileManager(scene, cache);

  // Spawn projectile far ahead of thief so it exceeds maxRelativeTravelZ
  const playerPos = new THREE.Vector3(0, 0, 0);
  const farThiefPos = new THREE.Vector3(0, 0, -120);
  projectiles.spawn(THROWABLE_OBJECTS.brick, new THREE.Vector3(0, 1.3, -5), farThiefPos);

  for (let i = 0; i < 90; i++) {
    projectiles.update(1 / 60, playerPos, farThiefPos, () => {});
  }

  assert.equal(projectiles.projectiles.length, 0);
  projectiles.dispose();
  cache.dispose();
});
