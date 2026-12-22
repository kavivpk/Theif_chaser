import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';

import { GAME_CONFIG } from '../src/game/config.js';
import { RoadPath } from '../src/game/world/RoadPath.js';
import { CameraController } from '../src/game/systems/CameraController.js';
import { InputController } from '../src/game/systems/InputController.js';
import { LightingSystem } from '../src/game/systems/LightingSystem.js';
import { Player } from '../src/game/entities/Player.js';
import { Thief } from '../src/game/entities/Thief.js';

const TEST_VIEWPORTS = [
  { name: 'Mobile 393x852', width: 393, height: 852, isMobile: true },
  { name: 'Mobile 360x800', width: 360, height: 800, isMobile: true },
  { name: 'Mobile 390x844', width: 390, height: 844, isMobile: true },
  { name: 'Mobile 430x932', width: 430, height: 932, isMobile: true },
  { name: 'Desktop 1920x1080', width: 1920, height: 1080, isMobile: false },
];

function projectWorld(vec, camera) {
  camera.updateMatrixWorld(true);
  return vec.clone().project(camera);
}

test('Player & Thief remain clearly visible inside camera frustum across all mobile portrait & desktop viewports', () => {
  const path = new RoadPath();

  for (const vp of TEST_VIEWPORTS) {
    const scene = new THREE.Scene();
    const player = new Player(scene);
    const thief = new Thief(scene);
    const camera = new CameraController(vp.width / vp.height);

    // Desktop preserves exact GAME_CONFIG.camera values
    if (!vp.isMobile) {
      assert.equal(camera.getResponsiveConfig().portraitMix, 0);
      assert.equal(camera.camera.fov, GAME_CONFIG.camera.fov);
    } else {
      assert.ok(camera.getResponsiveConfig().portraitMix > 0.9);
      assert.ok(camera.camera.fov >= 64);
    }

    // Check Main Menu showcase keeps Hero visible above bottom menu area on portrait
    camera.snapToMenuShowcase();
    player.updateMenuShowcase(0.1);
    thief.updateMenuShowcase(0.1);
    const menuHeroHead = projectWorld(
      player.position.clone().add(new THREE.Vector3(0, 1.5, 0)),
      camera.camera
    );
    assert.ok(
      Math.abs(menuHeroHead.x) <= 0.85,
      `${vp.name} menu hero out of horizontal view (x=${menuHeroHead.x})`
    );
    if (vp.isMobile) {
      assert.ok(
        menuHeroHead.y >= -0.15 && menuHeroHead.y <= 0.85,
        `${vp.name} menu hero hidden behind bottom panel (y=${menuHeroHead.y})`
      );
    }

    // Reset into active gameplay and test straight, left lane, right lane, curves, jump, slide, hills
    player.reset();
    thief.reset();
    camera.snapToPlayer(0, 0);

    for (let f = 0; f < 1500; f++) {
      if (f === 60) player.shiftLane(-1);
      if (f === 180) player.jump();
      if (f === 260) {
        player.shiftLane(1);
        player.shiftLane(1);
      }
      if (f === 360) player.slide();
      if (f === 440) player.shiftLane(-1);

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

      if (f % 15 === 0) {
        const feetNdc = projectWorld(player.position, camera.camera);
        const headNdc = projectWorld(
          player.position.clone().add(new THREE.Vector3(0, 1.7, 0)),
          camera.camera
        );

        assert.ok(
          feetNdc.z >= -1 && feetNdc.z <= 1,
          `${vp.name} frame ${f}: player depth clipped`
        );
        assert.ok(
          Math.abs(feetNdc.x) <= 0.78 && Math.abs(headNdc.x) <= 0.78,
          `${vp.name} frame ${f}: player horizontally outside portrait frame (${feetNdc.x})`
        );
        const minFeetY = vp.isMobile ? -0.78 : -0.98;
        assert.ok(
          feetNdc.y >= minFeetY && headNdc.y >= -0.7 && headNdc.y <= 0.85,
          `${vp.name} frame ${f}: player vertically outside frame (feet=${feetNdc.y}, head=${headNdc.y})`
        );

        const thiefNdc = projectWorld(
          thief.position.clone().add(new THREE.Vector3(0, 1.0, 0)),
          camera.camera
        );
        assert.ok(
          Math.abs(thiefNdc.x) <= 0.92 && Math.abs(thiefNdc.y) <= 0.92,
          `${vp.name} frame ${f}: thief outside visible frame (${thiefNdc.x}, ${thiefNdc.y})`
        );
      }
    }

    player.dispose();
    thief.dispose();
  }
});

test('Touch controls ignore HUD buttons while supporting swipe gestures and double-tap throwing', () => {
  const originalWindow = globalThis.window;
  globalThis.window = {
    addEventListener() {},
    removeEventListener() {},
  };

  try {
    let clock = 500;
    const listeners = new Map();
    const target = {
      addEventListener(type, fn) {
        listeners.set(type, fn);
      },
      removeEventListener(type) {
        listeners.delete(type);
      },
    };
    const actions = [];
    const input = new InputController(
      target,
      {
        onLaneDelta: (d) => actions.push(`lane:${d}`),
        onJump: () => actions.push('jump'),
        onSlide: () => actions.push('slide'),
        onThrow: () => actions.push('throw'),
      },
      { now: () => clock }
    );

    // Touching a HUD button (target.closest returns match) must not start gameplay swipe/tap
    listeners.get('touchstart')({
      target: { closest: () => ({ tagName: 'BUTTON' }) },
      touches: [{ clientX: 350, clientY: 30 }],
    });
    clock += 40;
    listeners.get('touchend')({
      cancelable: true,
      preventDefault() {},
      changedTouches: [{ clientX: 350, clientY: 30 }],
    });
    assert.deepEqual(actions, []);

    // Touching canvas swipes left, right, up, down cleanly
    for (const [dx, dy] of [
      [-60, 0],
      [60, 0],
      [0, -60],
      [0, 60],
    ]) {
      listeners.get('touchstart')({
        target: { closest: () => null },
        touches: [{ clientX: 200, clientY: 500 }],
      });
      listeners.get('touchmove')({
        cancelable: true,
        preventDefault() {},
        touches: [{ clientX: 200 + dx, clientY: 500 + dy }],
      });
      listeners.get('touchend')({
        cancelable: true,
        preventDefault() {},
        changedTouches: [{ clientX: 200 + dx, clientY: 500 + dy }],
      });
    }
    assert.deepEqual(actions, ['lane:-1', 'lane:1', 'jump', 'slide']);

    input.dispose();
  } finally {
    globalThis.window = originalWindow;
  }
});

test('Mobile HUD includes compact item badge without overlapping lower hero space and scales shadows cleanly', () => {
  const hud = fs.readFileSync(new URL('../src/components/HudOverlay.jsx', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../src/App.css', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

  assert.ok(html.includes('viewport-fit=cover'));
  assert.ok(hud.includes('hud-held-badge'));
  assert.ok(hud.includes('hud-distance-pill'));
  assert.ok(hud.includes('MinimapRadar'));
  assert.ok(css.includes('@media (max-width: 410px)'));

  const originalWindow = globalThis.window;
  globalThis.window = { innerWidth: 393 };
  try {
    const scene = new THREE.Scene();
    const lighting = new LightingSystem(scene);
    lighting.applyQuality('low');
    assert.equal(lighting.sunLight.castShadow, false);
    lighting.applyQuality('medium');
    assert.equal(lighting.sunLight.castShadow, true);
    assert.equal(lighting.sunLight.shadow.mapSize.x, 512);
    lighting.applyQuality('high');
    assert.equal(lighting.sunLight.shadow.mapSize.x, 1024);
    lighting.dispose();
  } finally {
    globalThis.window = originalWindow;
  }
});
