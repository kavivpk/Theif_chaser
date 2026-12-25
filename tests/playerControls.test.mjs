import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { GAME_CONFIG } from '../src/game/config.js';
import { Player } from '../src/game/entities/Player.js';
import { InputController } from '../src/game/systems/InputController.js';
import { CameraController } from '../src/game/systems/CameraController.js';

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
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    },
  };
}

function stepFrames(player, camera, frames, dt = 1 / 60) {
  for (let i = 0; i < frames; i++) {
    player.update(dt);
    camera?.update(player.position.x, player.position.z, dt, player.verticalOffset);
  }
}

test('Three-lane movement starts at center and enforces left/right boundaries', () => {
  const scene = new THREE.Scene();
  const player = new Player(scene);

  assert.equal(player.laneIndex, 1);
  assert.equal(player.position.x, 0);

  // Move left to lane 0
  assert.equal(player.shiftLane(-1), true);
  assert.equal(player.laneIndex, 0);
  stepFrames(player, null, 40);
  assert.ok(Math.abs(player.position.x - GAME_CONFIG.lanes[0]) < 0.05);

  // Boundary restriction: cannot move past left lane (0)
  assert.equal(player.shiftLane(-1), false);
  assert.equal(player.laneIndex, 0);

  // Move right to center (1) then right (2)
  assert.equal(player.shiftLane(1), true);
  assert.equal(player.laneIndex, 1);
  assert.equal(player.shiftLane(1), true);
  assert.equal(player.laneIndex, 2);
  stepFrames(player, null, 45);
  assert.ok(Math.abs(player.position.x - GAME_CONFIG.lanes[2]) < 0.05);

  // Boundary restriction: cannot move past right lane (2)
  assert.equal(player.shiftLane(1), false);
  assert.equal(player.laneIndex, 2);

  player.dispose();
});

test('Jump system launches smoothly, blocks mid-air re-jump, and lands cleanly', () => {
  const scene = new THREE.Scene();
  const player = new Player(scene);

  assert.equal(player.isGrounded, true);
  assert.equal(player.jump(), true);
  assert.equal(player.isGrounded, false);

  // Repeated jump while airborne must be blocked
  stepFrames(player, null, 5);
  assert.ok(player.verticalOffset > 0);
  assert.equal(player.jump(), false);

  // Simulate full jump arc until landing
  let peakY = 0;
  for (let i = 0; i < 90; i++) {
    player.update(1 / 60);
    peakY = Math.max(peakY, player.verticalOffset);
  }

  assert.ok(peakY > 1.8, `Expected jump peak > 1.8, got ${peakY}`);
  assert.equal(player.isGrounded, true);
  assert.equal(player.verticalOffset, 0);
  assert.equal(player.jump(), true, 'Should be able to jump again after landing');

  player.dispose();
});

test('Slide system animates, recovers to run without getting stuck, and supports combos', () => {
  const scene = new THREE.Scene();
  const player = new Player(scene);

  assert.equal(player.slide(), true);
  assert.equal(player.isSliding, true);
  // Repeated slide while already sliding does not reset/stick
  assert.equal(player.slide(), false);

  // Mid-slide check: body lowers and torso leans backward
  stepFrames(player, null, 12);
  assert.equal(player.isSliding, true);
  assert.ok(player.slideBlend > 0.7);
  assert.ok(player.rig.bodyPivot.position.y < 0);

  // Run out past slideDuration (0.65s) and verify clean return to running
  stepFrames(player, null, 45);
  assert.equal(player.isSliding, false);
  assert.equal(player.slideTimer, 0);
  assert.ok(player.slideBlend < 0.05);
  assert.ok(player.rig.bodyPivot.position.y >= 0);

  // Jump cancels active slide immediately
  assert.equal(player.slide(), true);
  stepFrames(player, null, 5);
  assert.equal(player.jump(), true);
  assert.equal(player.isSliding, false);
  assert.equal(player.isGrounded, false);

  // Slide in mid-air triggers fast-fall and slides upon landing
  assert.equal(player.slide(), true);
  assert.ok(player.velocityY <= GAME_CONFIG.fastFallVelocity);
  stepFrames(player, null, 30);
  assert.equal(player.isGrounded, true);
  assert.equal(player.isSliding, true);

  // Wait for auto-recovery after fast-fall slide
  stepFrames(player, null, 60);
  assert.equal(player.isSliding, false);

  player.dispose();
});

test('Keyboard controls map Arrow/WASD for movement and Spacebar for pause/resume while blocking repeat/scroll', () => {
  const originalWindow = globalThis.window;
  const mockWindow = createMockEventTarget();
  globalThis.window = mockWindow;

  try {
    const target = createMockEventTarget();
    const events = [];

    const input = new InputController(target, {
      onLaneDelta: (d) => events.push(`lane:${d}`),
      onJump: () => events.push('jump'),
      onSlide: () => events.push('slide'),
      onPauseToggle: () => events.push('pause'),
    });

    const fireKey = (code, repeat = false) => {
      let prevented = false;
      mockWindow.emit('keydown', {
        code,
        repeat,
        preventDefault: () => {
          prevented = true;
        },
      });
      return prevented;
    };

    assert.equal(fireKey('ArrowLeft'), true);
    assert.equal(fireKey('KeyA'), false);
    assert.equal(fireKey('ArrowRight'), true);
    assert.equal(fireKey('KeyD'), false);
    assert.equal(fireKey('ArrowUp'), true);
    assert.equal(fireKey('KeyW'), false);
    assert.equal(fireKey('Space'), true);
    assert.equal(fireKey('ArrowDown'), true);
    assert.equal(fireKey('KeyS'), false);

    // Held key repeats should be ignored
    fireKey('ArrowLeft', true);

    assert.deepEqual(events, [
      'lane:-1',
      'lane:-1',
      'lane:1',
      'lane:1',
      'jump',
      'jump',
      'pause',
      'slide',
      'slide',
    ]);

    input.dispose();
    assert.equal(mockWindow.listenerCount('keydown'), 0);
  } finally {
    globalThis.window = originalWindow;
  }
});

test('Mobile swipe controls detect left/right/up/down and prevent scrolling', () => {
  const originalWindow = globalThis.window;
  globalThis.window = createMockEventTarget();

  try {
    const target = createMockEventTarget();
    const actions = [];
    const input = new InputController(target, {
      onLaneDelta: (d) => actions.push(`lane:${d}`),
      onJump: () => actions.push('jump'),
      onSlide: () => actions.push('slide'),
    });

    const swipe = (dx, dy) => {
      let movePrevented = false;
      target.emit('touchstart', { touches: [{ clientX: 200, clientY: 300 }] });
      target.emit('touchmove', {
        cancelable: true,
        preventDefault: () => {
          movePrevented = true;
        },
        touches: [{ clientX: 200 + dx, clientY: 300 + dy }],
      });
      // Second move within same gesture must be ignored
      target.emit('touchmove', {
        cancelable: true,
        preventDefault: () => {},
        touches: [{ clientX: 200 + dx * 2, clientY: 300 + dy * 2 }],
      });
      target.emit('touchend', {});
      return movePrevented;
    };

    assert.equal(swipe(-60, 8), true);
    assert.equal(swipe(60, -10), true);
    assert.equal(swipe(6, -65), true);
    assert.equal(swipe(-8, 65), true);

    // Short jitter under threshold should not trigger an action
    swipe(10, -10);

    assert.deepEqual(actions, ['lane:-1', 'lane:1', 'jump', 'slide']);

    input.dispose();
    assert.equal(target.listenerCount('touchmove'), 0);
  } finally {
    globalThis.window = originalWindow;
  }
});

test('Consecutive movements keep animations glitch-free, forward-facing, and camera synced', () => {
  const scene = new THREE.Scene();
  const player = new Player(scene);
  const camera = new CameraController(16 / 9);

  // Rapid multi-action combo script
  const script = new Map([
    [5, () => player.shiftLane(-1)],
    [12, () => player.jump()],
    [20, () => player.shiftLane(1)],
    [28, () => player.slide()],
    [40, () => player.shiftLane(1)],
    [55, () => player.jump()],
    [70, () => player.shiftLane(-1)],
    [76, () => player.slide()],
    [115, () => player.shiftLane(-1)],
    [130, () => player.jump()],
  ]);

  for (let frame = 0; frame < 240; frame++) {
    script.get(frame)?.();
    player.update(1 / 60);
    camera.update(player.position.x, player.position.z, 1 / 60, player.verticalOffset);

    // Character always faces forward (-Z) and moves forward
    assert.equal(player.rig.root.rotation.y, 0);
    assert.ok(Number.isFinite(player.position.x));
    assert.ok(Number.isFinite(player.position.z));
    assert.ok(player.position.x >= GAME_CONFIG.lanes[0] - 0.01);
    assert.ok(player.position.x <= GAME_CONFIG.lanes[2] + 0.01);

    // Blend weights remain strictly within [0, 1]
    assert.ok(player.jumpBlend >= 0 && player.jumpBlend <= 1);
    assert.ok(player.slideBlend >= 0 && player.slideBlend <= 1);

    // Camera stays behind player, above ground, and finite
    assert.ok(Number.isFinite(camera.camera.position.x));
    assert.ok(Number.isFinite(camera.camera.position.y));
    assert.ok(Number.isFinite(camera.camera.position.z));
    assert.ok(camera.camera.position.y >= GAME_CONFIG.camera.offsetY - 0.05);
    assert.ok(camera.camera.position.z > player.position.z);
  }

  // After combo finishes, character recovers cleanly to running state
  assert.equal(player.isGrounded, true);
  assert.equal(player.isSliding, false);
  assert.ok(player.distance > 55);

  player.dispose();
});
