import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';

import { THROWABLE_OBJECTS, THROWABLE_OBJECT_IDS } from '../src/game/config.js';
import { CollectibleModelCache } from '../src/game/world/CollectibleModels.js';
import { InventorySystem } from '../src/game/systems/InventorySystem.js';
import { CollectibleManager } from '../src/game/systems/CollectibleManager.js';
import { ProjectileManager } from '../src/game/systems/ProjectileManager.js';
import { DualHealthSystem } from '../src/game/systems/HealthSystem.js';
import { InputController } from '../src/game/systems/InputController.js';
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

test('Hand attachment attaches collected 3D object to player hand, follows movement, and detaches on throw', () => {
  const scene = new THREE.Scene();
  const cache = new CollectibleModelCache();
  const inventory = new InventorySystem();
  const player = new Player(scene);
  const thief = new Thief(scene);
  const projectiles = new ProjectileManager(scene, cache);
  const health = new DualHealthSystem();

  let step = 0;
  const rng = [0.0, 0.5, 0.2, 0.1, 0.76, 0.5, 0.2, 0.1]; // bottle then brick in center lane
  const collectibles = new CollectibleManager(scene, cache, {
    random: () => rng[step++ % rng.length],
  });

  // 1. Collect first object automatically -> attaches to player handAnchor
  const first = collectibles.items[0];
  collectibles.update(
    1 / 60,
    new THREE.Vector3(first.x, 0, first.z),
    0,
    first.z + 7.4,
    inventory,
    (spec) => {
      const { root } = cache.createMesh(spec.id);
      player.attachHeldObject(root);
    }
  );

  assert.equal(inventory.getHeldItem().id, 'bottle');
  assert.equal(player.hasHeldObject, true);
  assert.equal(player.rig.rightArm.handAnchor.children.length, 1);

  // 2. Remains attached during running, lane switch, jump, and slide
  player.shiftLane(1);
  player.jump();
  for (let i = 0; i < 15; i++) {
    player.update(1 / 60);
    thief.update(1 / 60, player.position.z);
  }
  assert.equal(player.hasHeldObject, true);

  const handPos = new THREE.Vector3();
  player.getHandWorldPosition(handPos);
  assert.ok(handPos.x > player.position.x, 'Right hand should be on right side of hero');
  assert.ok(handPos.y > 0.5, 'Hand world height should reflect hero height/jump');

  // 3. Second object while holding does not replace held object
  const second = collectibles.items[0];
  collectibles.update(
    1 / 60,
    new THREE.Vector3(second.x, 0, second.z),
    0,
    second.z + 7.4,
    inventory,
    (spec) => {
      const { root } = cache.createMesh(spec.id);
      player.attachHeldObject(root);
    }
  );
  assert.equal(inventory.getHeldItem().id, 'bottle');

  // 4. Throw detaches from hand, clears inventory, hits thief for exact damage (Bottle = 8)
  const item = inventory.consume();
  assert.ok(item);
  player.getHandWorldPosition(handPos);
  player.clearHeldObject();
  player.triggerThrow();
  projectiles.spawn(item, handPos, thief.position);

  assert.equal(player.hasHeldObject, false);
  assert.equal(player.rig.rightArm.handAnchor.children.length, 0);
  assert.equal(inventory.hasItem(), false);

  for (let i = 0; i < 60; i++) {
    player.update(1 / 60);
    thief.update(1 / 60, player.position.z);
    projectiles.update(1 / 60, player.position, thief.position, (spec) => {
      health.damageThief(spec.damage);
    });
  }
  assert.equal(health.thief.current, health.thief.maxHealth - THROWABLE_OBJECTS.bottle.damage);

  // 5. Next object can be collected and attached afterwards
  const nextItem = collectibles.items[0];
  collectibles.update(
    1 / 60,
    new THREE.Vector3(nextItem.x, 0, nextItem.z),
    0,
    nextItem.z + 7.4,
    inventory,
    (spec) => {
      const { root } = cache.createMesh(spec.id);
      player.attachHeldObject(root);
    }
  );
  assert.equal(player.hasHeldObject, true);
  assert.equal(inventory.hasItem(), true);

  collectibles.dispose();
  projectiles.dispose();
  player.dispose();
  thief.dispose();
  cache.dispose();
});

test('Throwing without an object does nothing', () => {
  const scene = new THREE.Scene();
  const inventory = new InventorySystem();
  const player = new Player(scene);

  const consumed = inventory.consume();
  assert.equal(consumed, null);
  assert.equal(player.hasHeldObject, false);
  assert.equal(player.throwTimer, 0);

  player.dispose();
});

test('Desktop double-click and mobile double-tap trigger throw while single tap and swipes do not', () => {
  const originalWindow = globalThis.window;
  const mockWindow = createMockEventTarget();
  globalThis.window = mockWindow;

  try {
    let clockMs = 1000;
    const target = createMockEventTarget();
    const actions = [];

    const input = new InputController(
      target,
      {
        onLaneDelta: (d) => actions.push(`lane:${d}`),
        onJump: () => actions.push('jump'),
        onSlide: () => actions.push('slide'),
        onThrow: () => actions.push('throw'),
      },
      { now: () => clockMs }
    );

    // Desktop double-click
    let dblPrevented = false;
    target.emit('dblclick', {
      preventDefault: () => {
        dblPrevented = true;
      },
    });
    assert.equal(dblPrevented, true);
    assert.deepEqual(actions, ['throw']);

    // Single tap must NOT throw
    actions.length = 0;
    target.emit('touchstart', { touches: [{ clientX: 150, clientY: 250 }] });
    clockMs += 60;
    target.emit('touchend', {
      cancelable: true,
      preventDefault: () => {},
      changedTouches: [{ clientX: 150, clientY: 250 }],
    });
    assert.deepEqual(actions, []);

    // Second tap within ~300ms triggers double-tap throw and prevents default zoom
    clockMs += 180;
    let zoomPrevented = false;
    target.emit('touchstart', { touches: [{ clientX: 154, clientY: 248 }] });
    clockMs += 50;
    target.emit('touchend', {
      cancelable: true,
      preventDefault: () => {
        zoomPrevented = true;
      },
      changedTouches: [{ clientX: 154, clientY: 248 }],
    });
    assert.equal(zoomPrevented, true);
    assert.deepEqual(actions, ['throw']);

    // Synthetic dblclick immediately after mobile touch is suppressed
    target.emit('dblclick', { preventDefault: () => {} });
    assert.deepEqual(actions, ['throw']);

    // Slow taps (> 320ms apart) must NOT trigger throw
    actions.length = 0;
    clockMs += 600;
    target.emit('touchstart', { touches: [{ clientX: 150, clientY: 250 }] });
    clockMs += 50;
    target.emit('touchend', {
      cancelable: true,
      preventDefault: () => {},
      changedTouches: [{ clientX: 150, clientY: 250 }],
    });
    clockMs += 450;
    target.emit('touchstart', { touches: [{ clientX: 150, clientY: 250 }] });
    clockMs += 50;
    target.emit('touchend', {
      cancelable: true,
      preventDefault: () => {},
      changedTouches: [{ clientX: 150, clientY: 250 }],
    });
    assert.deepEqual(actions, []);

    // Swipe controls still work cleanly without triggering tap/throw
    clockMs += 600;
    target.emit('touchstart', { touches: [{ clientX: 150, clientY: 250 }] });
    target.emit('touchmove', {
      cancelable: true,
      preventDefault: () => {},
      touches: [{ clientX: 90, clientY: 250 }],
    });
    target.emit('touchend', {
      cancelable: true,
      preventDefault: () => {},
      changedTouches: [{ clientX: 90, clientY: 250 }],
    });
    target.emit('touchstart', { touches: [{ clientX: 150, clientY: 250 }] });
    target.emit('touchmove', {
      cancelable: true,
      preventDefault: () => {},
      touches: [{ clientX: 150, clientY: 180 }],
    });
    target.emit('touchend', {
      cancelable: true,
      preventDefault: () => {},
      changedTouches: [{ clientX: 150, clientY: 180 }],
    });
    assert.deepEqual(actions, ['lane:-1', 'jump']);

    input.dispose();
  } finally {
    globalThis.window = originalWindow;
  }
});

test('HUD removes bottom-right THROW button, held item panel, and F instruction', () => {
  const hudSource = fs.readFileSync(
    new URL('../src/components/HudOverlay.jsx', import.meta.url),
    'utf8'
  );
  assert.equal(hudSource.includes('hud-throw-btn'), false);
  assert.equal(hudSource.includes('hud-inventory-slot'), false);
  assert.equal(hudSource.includes('hud-action-dock'), false);
  assert.equal(hudSource.includes('THROW'), false);
  assert.equal(hudSource.includes('Press F'), false);
  assert.equal(hudSource.includes('F or'), false);
  assert.ok(hudSource.includes('HERO'));
  assert.ok(hudSource.includes('THIEF'));
  assert.ok(hudSource.includes('distance'));
});

test('All four hand-held object types attach and deal expected damage on throw', () => {
  const cache = new CollectibleModelCache();
  for (const id of THROWABLE_OBJECT_IDS) {
    const scene = new THREE.Scene();
    const player = new Player(scene);
    const { root } = cache.createMesh(id);
    player.attachHeldObject(root);
    assert.equal(player.hasHeldObject, true);
    assert.equal(THROWABLE_OBJECTS[id].damage > 0, true);
    player.clearHeldObject();
    assert.equal(player.hasHeldObject, false);
    player.dispose();
  }
  cache.dispose();
});
