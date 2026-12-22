import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { THROWABLE_OBJECTS, GAME_CONFIG } from '../src/game/config.js';
import {
  THIEF_ROSTER,
  TOTAL_CAMPAIGN_THIEVES,
  getThiefProfileForWave,
} from '../src/game/entities/ThiefCatalog.js';
import { Thief } from '../src/game/entities/Thief.js';
import { Player } from '../src/game/entities/Player.js';
import { ThiefProgression } from '../src/game/systems/ThiefProgression.js';
import { LootRelayManager } from '../src/game/systems/LootRelayManager.js';
import { DualHealthSystem } from '../src/game/systems/HealthSystem.js';
import { InventorySystem } from '../src/game/systems/InventorySystem.js';
import { CollectibleModelCache } from '../src/game/world/CollectibleModels.js';

test('All 10 thief characters have unique appearances, animations, hit reactions, and progressive difficulty', () => {
  assert.equal(TOTAL_CAMPAIGN_THIEVES, 10);

  const expected = [
    { name: 'Classic Thief', speed: 1.0, hp: 280 },
    { name: 'Red Hoodie', speed: 1.04, hp: 320 },
    { name: 'Green Bandit', speed: 1.08, hp: 360 },
    { name: 'Speed Thief', speed: 1.13, hp: 400 },
    { name: 'Purple Bandit', speed: 1.18, hp: 450 },
    { name: 'Yellow Thief', speed: 1.23, hp: 500 },
    { name: 'Shadow Thief', speed: 1.28, hp: 550 },
    { name: 'Orange Bandit', speed: 1.33, hp: 600 },
    { name: 'Night Thief', speed: 1.39, hp: 680 },
    { name: 'Master Thief', speed: 1.45, hp: 760 },
  ];

  const torsoColors = new Set();
  const strideFreqs = new Set();

  THIEF_ROSTER.forEach((profile, index) => {
    assert.equal(profile.number, index + 1);
    assert.equal(profile.name, expected[index].name);
    assert.equal(profile.speedMultiplier, expected[index].speed);
    assert.equal(profile.maxHealth, expected[index].hp);

    torsoColors.add(profile.palette.torso);
    strideFreqs.add(profile.anim.strideFreq);
    assert.ok(profile.hitReaction.recoilPitch > 0);
  });

  assert.equal(torsoColors.size, 10, 'Each thief must have a unique torso color');
  assert.equal(strideFreqs.size, 10, 'Each thief must have a running animation variation');
});

test('Sequential thief progression spawns 1..10 in order, keeps only one thief in scene, and prevents duplicate spawns', () => {
  const scene = new THREE.Scene();
  const progression = new ThiefProgression();
  const thief = new Thief(scene, progression.currentProfile);

  let caughtEvents = 0;
  const health = new DualHealthSystem({
    onThiefCaught: () => {
      const result = progression.markCaptured();
      if (result) {
        caughtEvents += 1;
        thief.triggerCaught();
      }
    },
  });
  health.resetThiefForNextChase(progression.currentProfile.maxHealth);

  // Only 1 thief root should ever exist in scene
  assert.equal(scene.children.length, 1);
  assert.equal(thief.profile.name, 'Classic Thief');

  for (let wave = 1; wave <= 10; wave++) {
    const profile = progression.currentProfile;
    assert.equal(profile.waveNumber, wave);
    assert.equal(health.thief.current, profile.maxHealth);
    assert.equal(scene.children.length, 1, `Duplicate thief detected at wave ${wave}`);

    // Deplete thief health completely
    health.damageThief(profile.maxHealth);
    assert.equal(health.thief.isDepleted, true);
    assert.equal(thief.isCaught, true);

    // Repeated hits while caught must NOT trigger duplicate capture/spawn
    assert.equal(health.damageThief(35), false);
    assert.equal(progression.markCaptured(), null);
    assert.equal(caughtEvents, wave);

    // Simulate caught animation frames without freeze
    for (let f = 0; f < 30; f++) {
      thief.update(1 / 60, -wave * 20);
      assert.ok(Number.isFinite(thief.position.z));
    }

    if (wave < 10) {
      const next = progression.advanceToNextWave();
      thief.prepareNextThief(-wave * 20, next);
      health.resetThiefForNextChase(next.maxHealth);
      assert.equal(thief.isCaught, false);
      assert.equal(scene.children.length, 1);
    }
  }

  // After Thief 10 (Master Thief), Endless Mode reuses designs with higher difficulty
  const endless11 = progression.enableEndlessMode();
  assert.equal(endless11.waveNumber, 11);
  assert.equal(endless11.isEndless, true);
  assert.equal(endless11.name, 'Classic Thief');
  assert.ok(endless11.speedMultiplier > 1.45);
  assert.ok(endless11.maxHealth > 760);

  thief.prepareNextThief(-300, endless11);
  health.resetThiefForNextChase(endless11.maxHealth);
  assert.equal(scene.children.length, 1);
  assert.equal(health.thief.current, endless11.maxHealth);

  thief.dispose();
  assert.equal(scene.children.length, 0);
});

test('Player health and held inventory persist when switching between thieves', () => {
  const scene = new THREE.Scene();
  const cache = new CollectibleModelCache();
  const player = new Player(scene);
  const progression = new ThiefProgression();
  const thief = new Thief(scene, progression.currentProfile);
  const inventory = new InventorySystem();
  const health = new DualHealthSystem({
    onThiefCaught: () => progression.markCaptured(),
  });

  // Player takes damage and holds a Brick in hand
  health.applyObstacleDamage(15);
  assert.equal(health.player.current, 85);

  inventory.collect(THROWABLE_OBJECTS.brick);
  const { root } = cache.createMesh('brick');
  player.attachHeldObject(root);
  assert.equal(player.hasHeldObject, true);

  // Catch Thief 1 (280 HP) -> transition to Thief 2 (Red Hoodie, 320 HP)
  health.resetThiefForNextChase(progression.currentProfile.maxHealth);
  health.damageThief(280);
  const next = progression.advanceToNextWave();
  thief.prepareNextThief(player.position.z, next);
  health.resetThiefForNextChase(next.maxHealth);

  assert.equal(thief.profile.name, 'Red Hoodie');
  assert.equal(health.thief.current, 320);
  assert.equal(health.player.current, 85, 'Player health must persist across thief switch');
  assert.equal(inventory.getHeldItem().id, 'brick', 'Inventory must persist across thief switch');
  assert.equal(player.hasHeldObject, true, 'Hand-held mesh must persist across thief switch');

  thief.dispose();
  player.dispose();
  cache.dispose();
});

test('getThiefProfileForWave returns correct campaign and endless scaling', () => {
  const w1 = getThiefProfileForWave(1);
  const w10 = getThiefProfileForWave(10);
  const w12 = getThiefProfileForWave(12);

  assert.equal(w1.isEndless, false);
  assert.equal(w1.name, 'Classic Thief');
  assert.equal(w10.isEndless, false);
  assert.equal(w10.name, 'Master Thief');
  assert.equal(w12.isEndless, true);
  assert.equal(w12.name, 'Red Hoodie');
  assert.equal(w12.maxHealth, 840);
});

test('LootRelayManager tosses caught thief loot ahead to next thief and medicine spacing stays far apart', () => {
  assert.ok(GAME_CONFIG.medicine.spawnSpacingMin >= 200, 'Medkits should be spaced far apart');
  assert.ok(GAME_CONFIG.health.playerDrainPerSecond >= 0.5, 'Running HP drain should matter');

  const scene = new THREE.Scene();
  const progression = new ThiefProgression();
  const caughtThief = new Thief(scene, progression.currentProfile);
  const relay = new LootRelayManager(scene);

  const nextProfile = progression.peekNextProfile();
  assert.equal(nextProfile.name, 'Red Hoodie');
  assert.equal(progression.waveNumber, 1, 'peekNextProfile must not mutate active waveNumber');

  caughtThief.triggerCaught();
  caughtThief.setLootVisible(false);
  assert.equal(caughtThief.lootSack.visible, false);

  let grabbedProfile = null;
  relay.startRelay({
    fromRoadZ: caughtThief.roadZ,
    fromLaneOffset: 0,
    sackColor: caughtThief.profile.palette.sack,
    playerRoadZ: 0,
    nextProfile,
    onLootGrabbed: (_pos, profile) => {
      grabbedProfile = profile;
    },
  });

  assert.equal(relay.active, true);
  assert.equal(relay.lootGrabbed, false);
  assert.equal(relay.receiverThief.lootSack.visible, false);
  assert.ok(relay.receiverRoadZ < caughtThief.roadZ, 'Next thief should wait ahead of caught thief');

  for (let i = 0; i < 80; i++) {
    relay.update(1 / 60, -i * 0.25);
  }

  assert.equal(relay.lootGrabbed, true);
  assert.equal(relay.receiverThief.lootSack.visible, true);
  assert.equal(grabbedProfile?.name, 'Red Hoodie');

  relay.dispose();
  caughtThief.dispose();
  assert.equal(scene.children.length, 0);
});
