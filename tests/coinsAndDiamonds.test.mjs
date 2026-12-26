import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';

import { GAME_CONFIG } from '../src/game/config.js';
import { RewardModelCache } from '../src/game/world/RewardModels.js';
import { RewardManager } from '../src/game/systems/RewardManager.js';
import { SettingsManager } from '../src/game/systems/SettingsManager.js';
import { AudioSystem } from '../src/game/systems/AudioSystem.js';
import { InventorySystem } from '../src/game/systems/InventorySystem.js';
import { DualHealthSystem } from '../src/game/systems/HealthSystem.js';
import { ObstacleManager } from '../src/game/systems/ObstacleManager.js';
import { Player } from '../src/game/entities/Player.js';

test('RewardManager spawns road coin trails along turns, collects them without overwriting held item, and awards score', () => {
  const scene = new THREE.Scene();
  const cache = new RewardModelCache();
  const inventory = new InventorySystem();
  inventory.collect({ id: 'bottle', name: 'Plastic Bottle', damage: 8 });

  const manager = new RewardManager(scene, cache, {
    random: () => 0.9, // No early diamond; coin trails only
  });

  assert.ok(manager.coins.length >= 3, 'Should spawn road coin trails ahead');
  assert.equal(manager.diamonds.length, 0, 'Diamond must never spawn at the start');

  const firstCoin = manager.coins[0];
  let collected = 0;
  let scoreAdded = 0;

  manager.update(
    1 / 60,
    new THREE.Vector3(firstCoin.x, firstCoin.y, firstCoin.z),
    0,
    firstCoin.roadZ + 7.4,
    {
      onCoinCollect: (val) => {
        collected += 1;
        scoreAdded += val;
      },
    },
    firstCoin.roadZ,
    firstCoin.laneOffset
  );

  assert.equal(collected, 1);
  assert.equal(scoreAdded, GAME_CONFIG.rewards.coins.scoreValue);
  assert.equal(
    inventory.getHeldItem().id,
    'bottle',
    'Collecting road coins must never overwrite held throwing object'
  );

  manager.dispose();
  cache.dispose();
});

test('Rare Diamonds never appear early, average ~1 in 5 runs, and often require long gameplay distances', () => {
  const scene = new THREE.Scene();
  const cache = new RewardModelCache();

  // Deterministic PRNG (Mulberry32) across 200 runs
  let seed = 1337;
  const nextRand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  let earlyMidCount = 0;
  let longRunCount = 0;
  const manager = new RewardManager(scene, cache, { random: nextRand });

  for (let i = 0; i < 200; i++) {
    manager.reset();
    // Simulate early run up to 350m — diamond must NEVER spawn before 520m
    manager.update(1 / 60, new THREE.Vector3(0, 0, -250), 0, -242, {}, -250, 0);
    assert.equal(manager.diamonds.length, 0, 'Diamond must never spawn before min early distance');

    if (manager.nextDiamondTargetDistance !== null) {
      if (manager.nextDiamondTargetDistance < GAME_CONFIG.rewards.diamonds.longDistanceMin) {
        earlyMidCount += 1;
        assert.ok(manager.nextDiamondTargetDistance >= GAME_CONFIG.rewards.diamonds.earlyDistanceMin);
      } else {
        longRunCount += 1;
        assert.ok(manager.nextDiamondTargetDistance >= GAME_CONFIG.rewards.diamonds.longDistanceMin);
      }
    }
  }

  const totalScheduled = earlyMidCount + longRunCount;
  assert.ok(earlyMidCount >= 10 && longRunCount >= 10, `Expected both early-mid (${earlyMidCount}) and long-run (${longRunCount}) diamonds`);
  assert.ok(
    totalScheduled >= 25 && totalScheduled <= 68,
    `Expected ~1 in 5 runs (~23% of 200) to schedule a diamond, got ${totalScheduled}/200`
  );

  // Verify diamond collection on an explicit long-run diamond roll (roll = 0.15 -> long distance tier)
  let seq = 0;
  const longSeq = [0.15, 0.5, 0.5, 0.5, 0.5, 0.5];
  const diaMgr = new RewardManager(scene, cache, { random: () => longSeq[seq++ % longSeq.length] });
  const targetDist = diaMgr.nextDiamondTargetDistance;
  assert.ok(targetDist >= 1500, `Expected long-run target >= 1500m, got ${targetDist}`);

  // Advance near target distance so diamond spawns
  diaMgr.update(1 / 60, new THREE.Vector3(0, 0, -(targetDist - 50)), 0, -(targetDist - 58), {}, -(targetDist - 50), 0);
  assert.equal(diaMgr.diamonds.length, 1);

  const dia = diaMgr.diamonds[0];
  let diaScore = 0;
  let diaCount = 0;
  diaMgr.update(
    1 / 60,
    new THREE.Vector3(dia.x, dia.y, dia.z),
    0,
    dia.roadZ + 7.4,
    {
      onDiamondCollect: (val) => {
        diaCount += 1;
        diaScore += val;
      },
    },
    dia.roadZ,
    dia.laneOffset
  );
  assert.equal(diaCount, 1);
  assert.equal(diaScore, GAME_CONFIG.rewards.diamonds.scoreValue);

  diaMgr.dispose();
  manager.dispose();
  cache.dispose();
});

test('SettingsManager persists coins & diamonds and AudioSystem + UI expose reward counters', () => {
  const store = new Map();
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };

  const settings = new SettingsManager(mockStorage);
  assert.deepEqual(settings.getWallet(), { coins: 0, diamonds: 0 });
  settings.addCoins(12);
  settings.addDiamonds(2);

  const reloaded = new SettingsManager(mockStorage);
  assert.deepEqual(reloaded.getWallet(), { coins: 12, diamonds: 2 });

  // Spending 1 diamond to continue/revive deducts cleanly and stops at 0
  const spend1 = reloaded.spendDiamonds(1);
  assert.equal(spend1.success, true);
  assert.equal(spend1.wallet.diamonds, 1);

  const spend2 = reloaded.spendDiamonds(1);
  assert.equal(spend2.success, true);
  assert.equal(spend2.wallet.diamonds, 0);

  const spend3 = reloaded.spendDiamonds(1);
  assert.equal(spend3.success, false);
  assert.equal(spend3.wallet.diamonds, 0);

  const audio = new AudioSystem(settings.getSettings());
  audio.playCoin();
  audio.playDiamond();
  audio.dispose();

  const hud = fs.readFileSync(new URL('../src/components/HudOverlay.jsx', import.meta.url), 'utf8');
  const menu = fs.readFileSync(new URL('../src/components/MainMenu.jsx', import.meta.url), 'utf8');
  const gameOver = fs.readFileSync(new URL('../src/components/GameOverModal.jsx', import.meta.url), 'utf8');

  assert.ok(hud.includes('hud-rewards-pill'));
  assert.ok(hud.includes('RARE DIAMOND'));
  assert.ok(menu.includes('menu-wallet-pill'));
  assert.ok(gameOver.includes('Coins'));
  assert.ok(gameOver.includes('Diamonds'));
  assert.ok(gameOver.includes('CONTINUE CHASE'));
});

test('Diamond revive restores full player HP, clears nearby obstacles, keeps progress, and enables shield', () => {
  const scene = new THREE.Scene();
  const obstacles = new ObstacleManager(scene);
  const player = new Player(scene);
  const health = new DualHealthSystem();

  // Simulate run progress & crash Game Over
  for (let i = 0; i < 180; i++) {
    player.update(1 / 60);
  }
  const distBeforeCrash = player.distance;
  health.damageThief(95);
  const thiefHpBeforeCrash = health.thief.current;
  health.triggerObstacleCrash();
  assert.equal(health.player.isDepleted, true);

  // Revive using 1 diamond: full HP, shield active, obstacles within 28m ahead cleared, distance & thief HP preserved
  obstacles.clearObstaclesNear(player.roadZ, 28, 12);
  health.revivePlayer();
  player.prepareForRevive(2.6);

  assert.equal(health.player.current, 100);
  assert.equal(health.player.isDepleted, false);
  assert.equal(player.reviveShieldTimer, 2.6);
  assert.equal(player.distance, distBeforeCrash);
  assert.equal(health.thief.current, thiefHpBeforeCrash);

  for (const obs of obstacles.obstacles) {
    assert.ok(
      obs.roadZ < player.roadZ - 28 || obs.roadZ > player.roadZ + 12,
      'Revive must clear nearby obstacles to prevent instant re-crash'
    );
  }

  obstacles.dispose();
  player.dispose();
});

test('freshPlayerStart ensures every new player/session starts at 0 coins, 0 diamonds, and 0 best score', () => {
  const store = new Map([
    ['thief_chase_3d_best_score_v1', '2500'],
    ['thief_chase_3d_total_coins_v1', '468'],
    ['thief_chase_3d_total_diamonds_v1', '3'],
  ]);
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  // Even if old localStorage data exists, freshPlayerStart begins at 0 for new member
  const session = new SettingsManager(mockStorage, { freshPlayerStart: true });
  assert.deepEqual(session.getWallet(), { coins: 0, diamonds: 0 });
  assert.equal(session.getBestScore(), 0);

  // Within the active run, claimed diamond works for revive on Game Over
  session.addCoins(25);
  session.addDiamonds(1);
  session.updateBestScore(640);
  assert.deepEqual(session.getWallet(), { coins: 25, diamonds: 1 });
  assert.equal(session.spendDiamonds(1).success, true);

  // Starting next player/run resets coins, diamonds, and best score cleanly to 0
  session.resetPlayerProgress();
  assert.deepEqual(session.getWallet(), { coins: 0, diamonds: 0 });
  assert.equal(session.getBestScore(), 0);
  assert.equal(new SettingsManager(mockStorage, { freshPlayerStart: true }).getBestScore(), 0);
});
