import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

import { GAME_CONFIG } from '../src/game/config.js';
import { AssetLibrary } from '../src/game/world/AssetLibrary.js';
import { ObstacleManager } from '../src/game/systems/ObstacleManager.js';
import { EffectsManager } from '../src/game/systems/EffectsManager.js';

function collectTextFiles(dirPath, out = []) {
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      collectTextFiles(full, out);
    } else if (/\.(js|jsx|css|html|json|md)$/i.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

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

test('HTML5 production build config uses relative asset paths without dev-server dependencies', () => {
  const viteConfig = fs.readFileSync(new URL('../vite.config.js', import.meta.url), 'utf8');
  assert.ok(viteConfig.includes("base: './'"));

  const distHtmlPath = new URL('../dist/index.html', import.meta.url);
  if (fs.existsSync(distHtmlPath)) {
    const html = fs.readFileSync(distHtmlPath, 'utf8');
    assert.ok(html.includes('./assets/'), 'Built dist/index.html must reference relative ./assets/ paths');
    assert.equal(html.includes('localhost'), false);
  }
});

test('Project source files contain zero external portal brand names', () => {
  const rootDir = path.resolve(process.cwd());
  const srcFiles = collectTextFiles(path.join(rootDir, 'src'));
  const rootFiles = ['index.html', 'package.json', 'README.md', 'vite.config.js']
    .map((f) => path.join(rootDir, f))
    .filter((f) => fs.existsSync(f));
  const forbidden = new RegExp(`\\b(${'po' + 'ki'}|${'crazy' + 'games'}|${'crazy_' + 'games'})\\b`, 'i');

  for (const filePath of [...srcFiles, ...rootFiles]) {
    const content = fs.readFileSync(filePath, 'utf8');
    assert.equal(
      forbidden.test(content),
      false,
      `Unexpected external brand name found in ${filePath}`
    );
  }
});
