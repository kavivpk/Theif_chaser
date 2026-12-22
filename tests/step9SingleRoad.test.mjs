import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { GAME_CONFIG } from '../src/game/config.js';
import { RoadPath, ROAD_CYCLE_LENGTH } from '../src/game/world/RoadPath.js';
import { AssetLibrary } from '../src/game/world/AssetLibrary.js';
import { RoadSegment } from '../src/game/world/RoadSegment.js';
import { CameraController } from '../src/game/systems/CameraController.js';
import { buildRadarSnapshot } from '../src/game/systems/RadarSnapshot.js';
import { Player } from '../src/game/entities/Player.js';
import { Thief } from '../src/game/entities/Thief.js';

test('Single continuous road executes full 90° right/left turns, S-bends, and has zero branches', () => {
  const path = new RoadPath();
  const assets = new AssetLibrary();
  const seg = new RoadSegment(assets, 0);

  // Branch APIs & parallel side-branch ribbons are completely removed
  assert.equal('branchZones' in path, false);
  assert.equal('getBranchZoneAt' in path, false);
  assert.equal('branchLeftRoad' in seg, false);
  assert.equal('branchRightRoad' in seg, false);

  // 1. Full 90° RIGHT turn (s = 162..204 -> yaw = -PI/2, forwardX = +1)
  const fullRight = path.sampleAt(-180);
  assert.ok(fullRight.yaw <= -Math.PI * 0.48, `Expected ~-90° right turn, got ${fullRight.yaw}`);
  assert.ok(fullRight.forwardX > 0.98, `Expected road heading East (+X), got ${fullRight.forwardX}`);

  // 2. Full 90° LEFT turn inside Giant Forest (s = 372..408 -> yaw = +PI/2, forwardX = -1)
  const fullLeft = path.sampleAt(-385);
  assert.ok(fullLeft.yaw >= Math.PI * 0.48, `Expected ~+90° left turn, got ${fullLeft.yaw}`);
  assert.ok(fullLeft.forwardX < -0.98, `Expected road heading West (-X), got ${fullLeft.forwardX}`);

  // 3. Odd cycle mirrors yaw (what was 90° right becomes 90° left)
  const cycle2FullLeft = path.sampleAt(-(ROAD_CYCLE_LENGTH + 180));
  assert.ok(cycle2FullLeft.yaw >= Math.PI * 0.48);

  // 4. Verify C1 smoothness, bounded radius (>= 25m), and non-overlapping centerZ across 2+ cycles
  let prevZ = Infinity;
  for (let s = 0; s <= ROAD_CYCLE_LENGTH * 2; s += 1) {
    const a = path.sampleAt(-s);
    const b = path.sampleAt(-(s + 0.5));
    const dyaw = Math.abs(b.yaw - a.yaw) / 0.5;
    const radius = dyaw > 1e-4 ? 1 / dyaw : Infinity;
    assert.ok(radius >= 25, `Curve radius too tight (${radius}) at s=${s}`);
    assert.ok(a.centerZ <= prevZ + 1e-5, `Road folded backwards in Z at s=${s}`);
    prevZ = a.centerZ;
  }

  seg.dispose();
  assets.dispose();
});

test('Player, Thief, Camera, and Mini-map rotate smoothly around full 90° turns without clipping', () => {
  const scene = new THREE.Scene();
  const path = new RoadPath();
  const player = new Player(scene);
  const thief = new Thief(scene);
  const camera = new CameraController(16 / 9);

  const roadHalf = GAME_CONFIG.roadWidth * 0.5;
  let maxCameraLatDiff = 0;
  let maxYawJump = 0;
  let prevCamYaw = camera.smoothYaw;
  let sawFullRightCam = false;
  let sawFullLeftCam = false;

  // Simulate 1800 frames (~30s at 60 FPS -> ~450m covering straight, 90° right, 90° left, forest S-turn)
  for (let f = 0; f < 1800; f++) {
    if (f === 120) player.shiftLane(-1);
    if (f === 400) player.shiftLane(1);
    if (f === 650) player.shiftLane(1);
    if (f === 1100) player.shiftLane(-1);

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

    if (camera.smoothYaw < -Math.PI * 0.42) sawFullRightCam = true;
    if (camera.smoothYaw > Math.PI * 0.42) sawFullLeftCam = true;

    // Player stays strictly inside the 3 lanes around 90° turns
    const pSample = path.sampleAt(player.roadZ);
    const pLatDist = Math.hypot(
      player.position.x - pSample.centerX,
      player.position.z - pSample.centerZ
    );
    assert.ok(
      pLatDist <= roadHalf - 0.5,
      `Player wandered outside road (${pLatDist}m) at s=${-player.roadZ}`
    );
    assert.ok(Math.abs(player.rig.root.rotation.y - pSample.yaw) < 0.02);

    // Thief stays on the same turned road with steady lead distance
    const tSample = path.sampleAt(thief.roadZ);
    const tLatDist = Math.hypot(
      thief.position.x - tSample.centerX,
      thief.position.z - tSample.centerZ
    );
    assert.ok(
      tLatDist <= roadHalf - 0.5,
      `Thief wandered outside road (${tLatDist}m) at s=${-thief.roadZ}`
    );
    const worldDist = Math.hypot(
      thief.position.x - player.position.x,
      thief.position.z - player.position.z
    );
    assert.ok(
      worldDist >= 10 && worldDist <= 18,
      `Thief distance drifted to ${worldDist} at frame ${f}`
    );

    // Camera lateral offset relative to the turned road corridor never clips into trees/buildings
    const camRoad = path.sampleAt(player.roadZ + GAME_CONFIG.camera.offsetZ);
    const camLat = Math.abs(
      (camera.camera.position.x - camRoad.centerX) * camRoad.rightX +
        (camera.camera.position.z - camRoad.centerZ) * camRoad.rightZ
    );
    maxCameraLatDiff = Math.max(maxCameraLatDiff, camLat);
    maxYawJump = Math.max(maxYawJump, Math.abs(camera.smoothYaw - prevCamYaw));
    prevCamYaw = camera.smoothYaw;

    if (f % 60 === 0) {
      const snap = buildRadarSnapshot(player, thief, path);
      assert.ok(snap.roadPathPoints.split(' ').length >= 15);
      assert.ok(snap.thiefDistanceMeters >= 10 && snap.thiefDistanceMeters <= 18);
    }
  }

  assert.equal(sawFullRightCam, true, 'Camera should rotate fully for 90° right turn');
  assert.equal(sawFullLeftCam, true, 'Camera should rotate fully for 90° left turn');
  assert.ok(
    maxCameraLatDiff <= roadHalf + 0.65,
    `Camera drifted into roadside scenery (${maxCameraLatDiff})`
  );
  assert.ok(maxYawJump < 0.04, `Sudden camera yaw jump detected (${maxYawJump})`);

  player.dispose();
  thief.dispose();
});
