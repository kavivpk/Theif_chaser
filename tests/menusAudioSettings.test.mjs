import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';

import { SettingsManager, DEFAULT_SETTINGS } from '../src/game/systems/SettingsManager.js';
import { AudioSystem } from '../src/game/systems/AudioSystem.js';
import { InputController } from '../src/game/systems/InputController.js';
import { CameraController } from '../src/game/systems/CameraController.js';
import { Player } from '../src/game/entities/Player.js';
import { Thief } from '../src/game/entities/Thief.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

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

test('SettingsManager loads defaults, persists updates, tracks best score, and resets best score', () => {
  const storage = createMemoryStorage();
  const mgr = new SettingsManager(storage);

  assert.deepEqual(mgr.getSettings(), DEFAULT_SETTINGS);
  assert.equal(mgr.getBestScore(), 0);

  mgr.saveSettings({
    musicVolume: 0.35,
    sfxVolume: 0.9,
    muted: true,
    graphicsQuality: 'medium',
    controlSensitivity: 1.4,
  });

  // Reload from storage into a fresh instance to verify persistence
  const reloaded = new SettingsManager(storage);
  assert.deepEqual(reloaded.getSettings(), {
    musicVolume: 0.35,
    sfxVolume: 0.9,
    muted: true,
    graphicsQuality: 'medium',
    controlSensitivity: 1.4,
  });

  // Invalid values are safely clamped/sanitized
  const clamped = reloaded.saveSettings({
    musicVolume: 5,
    graphicsQuality: 'ultra_invalid',
    controlSensitivity: 99,
  });
  assert.equal(clamped.musicVolume, 1);
  assert.equal(clamped.graphicsQuality, 'medium');
  assert.equal(clamped.controlSensitivity, 1.6);

  // Best score persistence and reset
  assert.deepEqual(reloaded.updateBestScore(420), { bestScore: 420, isNewBest: true });
  assert.deepEqual(reloaded.updateBestScore(300), { bestScore: 420, isNewBest: false });

  const reloadedScore = new SettingsManager(storage);
  assert.equal(reloadedScore.getBestScore(), 420);

  reloadedScore.resetBestScore();
  assert.equal(reloadedScore.getBestScore(), 0);
  assert.equal(new SettingsManager(storage).getBestScore(), 0);
});

test('AudioSystem manages separate music/sfx volume, mute, single music loop guard, and safe cleanup', () => {
  const audio = new AudioSystem({ musicVolume: 0.5, sfxVolume: 0.7, muted: false });

  assert.equal(audio.musicVolume, 0.5);
  assert.equal(audio.sfxVolume, 0.7);
  assert.equal(audio.muted, false);

  audio.applySettings({ musicVolume: 0.25, sfxVolume: 0.95, muted: true });
  assert.equal(audio.musicVolume, 0.25);
  assert.equal(audio.sfxVolume, 0.95);
  assert.equal(audio.muted, true);

  audio.setMuted(false);
  assert.equal(audio.muted, false);

  // Calling startMusic twice does not create duplicate timers
  audio.startMusic();
  const firstTimer = audio.musicTimer;
  assert.equal(audio.isMusicPlaying, true);
  audio.startMusic();
  assert.equal(audio.musicTimer, firstTimer);

  audio.pauseMusic();
  assert.equal(audio.isMusicPaused, true);
  audio.resumeMusic();
  assert.equal(audio.isMusicPaused, false);

  // Triggering SFX methods without browser AudioContext fails safely
  audio.playButton();
  audio.playFootstep();
  audio.playCollect();
  audio.playThrow();
  audio.playImpact();
  audio.playMedicine();
  audio.playThiefCaught();
  audio.playGameOver();

  audio.dispose();
  assert.equal(audio.isMusicPlaying, false);
  assert.equal(audio.musicTimer, null);
});

test('Menu showcase animates hero, background thief, and camera without starting run distance', () => {
  const scene = new THREE.Scene();
  const player = new Player(scene);
  const thief = new Thief(scene);
  const camera = new CameraController(16 / 9);

  camera.snapToMenuShowcase();
  for (let i = 0; i < 30; i++) {
    player.updateMenuShowcase(1 / 60);
    thief.updateMenuShowcase(1 / 60);
    camera.updateMenuShowcase(1 / 60);
  }

  assert.equal(player.distance, 0);
  assert.ok(thief.position.z < player.position.z);
  assert.equal(thief.healthBarGroup.visible, false);

  // Transition to gameplay resets orientation to forward (-Z) and restores health bar
  player.reset();
  thief.reset();
  camera.startIntroTransition();
  assert.equal(player.rig.root.rotation.y, 0);
  assert.equal(thief.healthBarGroup.visible, true);

  player.dispose();
  thief.dispose();
});

test('Space, Escape, and P keys toggle pause and sensitivity scales swipe threshold', () => {
  const originalWindow = globalThis.window;
  const mockWindow = createMockEventTarget();
  globalThis.window = mockWindow;

  try {
    const target = createMockEventTarget();
    const events = [];
    const input = new InputController(
      target,
      {
        onLaneDelta: (d) => events.push(`lane:${d}`),
        onPauseToggle: () => events.push('pause'),
      },
      { sensitivity: 1.5 }
    );

    mockWindow.emit('keydown', { code: 'Space', repeat: false, preventDefault() {} });
    mockWindow.emit('keydown', { code: 'Escape', repeat: false, preventDefault() {} });
    mockWindow.emit('keydown', { code: 'KeyP', repeat: false, preventDefault() {} });

    // 20px swipe would fail default 26px threshold, but succeeds at 1.5x sensitivity (17.3px)
    target.emit('touchstart', { touches: [{ clientX: 100, clientY: 200 }] });
    target.emit('touchmove', {
      cancelable: true,
      preventDefault: () => {},
      touches: [{ clientX: 120, clientY: 200 }],
    });
    target.emit('touchend', { cancelable: true, preventDefault() {}, changedTouches: [] });

    assert.deepEqual(events, ['pause', 'pause', 'pause', 'lane:1']);
    input.dispose();
  } finally {
    globalThis.window = originalWindow;
  }
});

test('UI screens contain all required Step 6 elements and keep bottom-right THROW controls removed', () => {
  const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

  const mainMenu = read('../src/components/MainMenu.jsx');
  assert.ok(mainMenu.includes('THIEF CHASER'));
  assert.equal(/\b3d\b/i.test(mainMenu), false, 'MainMenu must not contain 3D branding');
  assert.ok(mainMenu.includes('PLAY'));
  assert.ok(mainMenu.includes('HOW TO PLAY'));
  assert.ok(mainMenu.includes('SETTINGS'));
  assert.ok(mainMenu.includes('BEST SCORE'));

  const loadingScreen = read('../src/components/LoadingScreen.jsx');
  assert.ok(loadingScreen.includes('THIEF CHASER'));
  assert.equal(/\b3d\b/i.test(loadingScreen), false, 'LoadingScreen must not contain 3D branding');

  const indexHtml = read('../index.html');
  assert.ok(indexHtml.includes('<title>Thief Chaser</title>'));
  assert.equal(/\b3d\b/i.test(indexHtml), false, 'index.html must not contain 3D branding');

  const pauseModal = read('../src/components/PauseModal.jsx');
  assert.ok(pauseModal.includes('RESUME'));
  assert.ok(pauseModal.includes('RESTART'));
  assert.ok(pauseModal.includes('SOUND'));
  assert.ok(pauseModal.includes('MAIN MENU'));

  const howTo = read('../src/components/HowToPlayModal.jsx');
  assert.ok(howTo.includes('3-Lane Dodging'));
  assert.ok(howTo.includes('Jump & Slide'));
  assert.ok(howTo.includes('Auto Object Pickup'));
  assert.ok(howTo.includes('Double-Tap to Throw'));
  assert.ok(howTo.includes('Thief Health'));
  assert.ok(howTo.includes('Player Health & Meds'));
  assert.ok(howTo.includes('10 City Bandits'));

  const settingsModal = read('../src/components/SettingsModal.jsx');
  assert.ok(settingsModal.includes('Music Volume'));
  assert.ok(settingsModal.includes('SFX Volume'));
  assert.ok(settingsModal.includes('Graphics Quality'));
  assert.ok(settingsModal.includes('Control Sensitivity'));
  assert.ok(settingsModal.includes('RESET BEST SCORE'));

  const gameOver = read('../src/components/GameOverModal.jsx');
  assert.ok(gameOver.includes('Final Score'));
  assert.ok(gameOver.includes('Distance'));
  assert.ok(gameOver.includes('Thieves Caught'));
  assert.ok(gameOver.includes('Best Score'));
  assert.ok(gameOver.includes('RESTART CHASE'));
  assert.ok(gameOver.includes('MAIN MENU'));

  const hud = read('../src/components/HudOverlay.jsx');
  assert.ok(hud.includes('hud-pause-btn'));
  assert.equal(hud.includes('hud-throw-btn'), false);
  assert.equal(hud.includes('hud-inventory-slot'), false);
});
