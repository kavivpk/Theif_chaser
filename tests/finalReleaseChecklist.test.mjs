import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';

import { GAME_CONFIG, THROWABLE_OBJECTS } from '../src/game/config.js';
import { AssetLibrary } from '../src/game/world/AssetLibrary.js';
import { ObstacleManager } from '../src/game/systems/ObstacleManager.js';
import { EffectsManager } from '../src/game/systems/EffectsManager.js';
import { PokiBridge } from '../src/game/systems/PokiBridge.js';

test('Audit fixes: AssetLibrary has zero dead geometries, ObstacleManager safe default gap, HowToPlay damage sync', () => {
  const assets = new AssetLibrary();
  assert.equal('roadSurface' in assets.geo, false);
  assert.equal('grassVerge' in assets.geo, false);
  assert.equal('pineConeLow' in assets.geo, false);
  assert.equal('sidewalkSeam' in assets.mat, false);
  assets.dispose();

  const scene = new THREE.Scene();
  const obstacles = new ObstacleManager(scene);
  assert.ok(GAME_CONFIG.obstacles.minObstacleGapZ >= 10);
  const first = obstacles.obstacles[0];
  assert.equal(obstacles.hasObstacleNear(first.roadZ, first.laneIndex), true);
  obstacles.dispose();

  const howTo = fs.readFileSync(
    new URL('../src/components/HowToPlayModal.jsx', import.meta.url),
    'utf8'
  );
  assert.ok(howTo.includes('THROWABLE_OBJECTS'));
  assert.equal(howTo.includes('10–35 damage'), false);
  assert.ok(howTo.includes('overhead gates'));
});

test('EffectsManager reuses cached materials cleanly across multiple bursts', () => {
  const scene = new THREE.Scene();
  const effects = new EffectsManager(scene);

  effects.spawnPickupBurst(new THREE.Vector3(0, 1, 0), '#ffd43b');
  effects.spawnPickupBurst(new THREE.Vector3(1, 1, 0), '#ffd43b');
  effects.spawnHealBurst(new THREE.Vector3(2, 1, 0), '#34d399');
  effects.spawnHealBurst(new THREE.Vector3(3, 1, 0), '#34d399');

  assert.equal(effects.bursts.length, 6);
  // 2 particle colors + 1 ring color = only 3 cached materials shared across 6 bursts
  assert.equal(effects.materialCache.size, 3);

  for (let i = 0; i < 60; i++) {
    effects.update(1 / 60);
  }
  assert.equal(effects.bursts.length, 0);
  effects.dispose();
  assert.equal(effects.materialCache.size, 0);
});

test('CrazyGames HTML5 build config uses relative asset paths without dev-server dependencies', () => {
  const viteConfig = fs.readFileSync(new URL('../vite.config.js', import.meta.url), 'utf8');
  assert.ok(viteConfig.includes("base: './'"));

  const distHtmlPath = new URL('../dist/index.html', import.meta.url);
  if (fs.existsSync(distHtmlPath)) {
    const html = fs.readFileSync(distHtmlPath, 'utf8');
    assert.ok(html.includes('./assets/'), 'Built dist/index.html must reference relative ./assets/ paths');
    assert.equal(html.includes('localhost'), false);
  }
});

test('PokiBridge fires lifecycle events safely and degrades gracefully when SDK is blocked or missing', async () => {
  const calls = [];
  const mockSdk = {
    init: async () => calls.push('init'),
    gameLoadingFinished: () => calls.push('loaded'),
    gameplayStart: () => calls.push('start'),
    gameplayStop: () => calls.push('stop'),
    commercialBreak: async (cb) => {
      cb?.();
      calls.push('break');
    },
  };

  const bridge = new PokiBridge(() => mockSdk);
  assert.equal(await bridge.init(), true);
  bridge.gameLoadingFinished();
  bridge.gameLoadingFinished(); // Guarded against duplicate send
  bridge.gameplayStart();
  bridge.gameplayStart();       // Guarded against duplicate start
  bridge.gameplayStop();
  bridge.gameplayStop();        // Guarded against duplicate stop
  await bridge.commercialBreak();

  assert.deepEqual(calls, ['init', 'loaded', 'start', 'stop', 'break']);

  // Ad-blocker / offline fallback: missing SDK never throws
  const blockedBridge = new PokiBridge(() => null);
  assert.equal(await blockedBridge.init(), false);
  blockedBridge.gameLoadingFinished();
  blockedBridge.gameplayStart();
  blockedBridge.gameplayStop();
  await blockedBridge.commercialBreak();
});
