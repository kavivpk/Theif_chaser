import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';

import { GAME_CONFIG, THROWABLE_OBJECTS } from '../src/game/config.js';
import { RoadPath } from '../src/game/world/RoadPath.js';
import { AssetLibrary } from '../src/game/world/AssetLibrary.js';
import { RoadSegment } from '../src/game/world/RoadSegment.js';
import { CollectibleModelCache } from '../src/game/world/CollectibleModels.js';
import { ProjectileManager } from '../src/game/systems/ProjectileManager.js';
import { buildRadarSnapshot } from '../src/game/systems/RadarSnapshot.js';
import { Player } from '../src/game/entities/Player.js';
import { Thief } from '../src/game/entities/Thief.js';
import { THIEF_ROSTER } from '../src/game/entities/ThiefCatalog.js';

test('Giant forest environment creates tall multi-variety trees and dense undergrowth', () => {
  const path = new RoadPath();
  const assets = new AssetLibrary();
  const seg = new RoadSegment(assets, 0);

  seg.configureFor(-288, 5, path);
  assert.ok(
    seg.dynamicPropsGroup.children.length > 35,
    'Forest should contain dense trees, bushes, ferns, and boulders'
  );

  const box = new THREE.Box3().setFromObject(seg.dynamicPropsGroup);
  const maxHeight = box.max.y - box.min.y;
  assert.ok(maxHeight >= 13.5, `Expected giant forest canopy height >= 13.5, got ${maxHeight}`);

  seg.dispose();
  assets.dispose();
});

test('Human-like character models preserve hero uniform details and all 10 thieves', () => {
  const scene = new THREE.Scene();
  const path = new RoadPath();
  const cache = new CollectibleModelCache();
  const projectiles = new ProjectileManager(scene, cache);
  const player = new Player(scene);
  const thief = new Thief(scene, THIEF_ROSTER[9]);

  assert.equal(thief.profile.name, 'Master Thief');
  assert.ok(player.rig.torsoGroup.children.length >= 6);
  assert.ok(player.rig.headGroup.children.length >= 9);

  // Place player and thief mid-way through the 90° right turn
  player.roadZ = -150;
  thief.roadZ = -164;
  player.update(1 / 60, 1.0, path);
  thief.update(1 / 60, player.roadZ, GAME_CONFIG.baseRunSpeed, path);

  const origin = new THREE.Vector3(player.position.x, player.position.y + 1.3, player.position.z);
  projectiles.spawn(THROWABLE_OBJECTS.brick, origin, thief.position, {
    roadPath: path,
    playerRoadZ: player.roadZ,
    thiefRoadZ: thief.roadZ,
    playerLaneOffset: player.laneOffset,
  });

  let hits = 0;
  for (let f = 0; f < 60; f++) {
    player.update(1 / 60, 1.0, path);
    thief.update(1 / 60, player.roadZ, GAME_CONFIG.baseRunSpeed, path);
    projectiles.update(
      1 / 60,
      player.position,
      thief.position,
      () => {
        hits += 1;
      },
      {
        playerRoadZ: player.roadZ,
        thiefLaneOffset: thief.swayOffset,
      }
    );
  }
  assert.equal(hits, 1, 'Projectile must curve around full 90° turn and hit thief cleanly');

  projectiles.dispose();
  player.dispose();
  thief.dispose();
  cache.dispose();
});

test('Minimal circular portrait HUD and radar exclude branching UI and THROW button', () => {
  const hud = fs.readFileSync(new URL('../src/components/HudOverlay.jsx', import.meta.url), 'utf8');
  const radar = fs.readFileSync(new URL('../src/components/MinimapRadar.jsx', import.meta.url), 'utf8');

  assert.ok(hud.includes('hud-portrait-pill'));
  assert.ok(hud.includes('hud-avatar-ring'));
  assert.ok(hud.includes('MinimapRadar'));
  assert.equal(hud.includes('JunctionBanner'), false);
  assert.ok(radar.includes('radar-wrap'));
  assert.ok(radar.includes('radar-player-dot'));
  assert.ok(radar.includes('radar-thief-dot'));
  assert.equal(radar.includes('leftPath'), false);
  assert.equal(radar.includes('rightPath'), false);
  assert.equal(hud.includes('hud-throw-btn'), false);
  assert.equal(hud.includes('hud-inventory-slot'), false);
});

test('Mini-map radar tracks live player/thief positions around 90° turns without branches', () => {
  const scene = new THREE.Scene();
  const path = new RoadPath();
  const player = new Player(scene);
  const thief = new Thief(scene);

  // Mid-90° right turn
  player.roadZ = -150;
  player.update(1 / 60, 1.0, path);
  thief.roadZ = -165;
  thief.update(1 / 60, player.roadZ, GAME_CONFIG.baseRunSpeed, path);

  const snap = buildRadarSnapshot(player, thief, path);
  assert.ok(snap.roadPathPoints.length > 0);
  assert.equal('leftPath' in snap, false);
  assert.equal('rightPath' in snap, false);
  assert.equal('upcomingJunction' in snap, false);
  assert.ok(snap.thiefDistanceMeters >= 12);
  assert.ok(snap.thiefDot.y < snap.playerDot.y, 'Thief ahead along 90° turn renders ahead on player-oriented radar');

  player.dispose();
  thief.dispose();
});
