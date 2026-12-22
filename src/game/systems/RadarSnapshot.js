const RADAR_CENTER_X = 50;
const RADAR_CENTER_Y = 58;
const RADAR_SCALE = 0.92;
const RADAR_CLAMP_RADIUS = 40;

function toRadarCoords(wx, wz, playerPos, playerSample, clampToCircle = true) {
  const dx = wx - playerPos.x;
  const dz = wz - playerPos.z;

  const localRight = dx * playerSample.rightX + dz * playerSample.rightZ;
  const localForward = dx * playerSample.forwardX + dz * playerSample.forwardZ;

  let rx = localRight * RADAR_SCALE;
  let ry = -localForward * RADAR_SCALE;

  const distFromCenter = Math.hypot(rx, ry);
  let clamped = false;
  if (clampToCircle && distFromCenter > RADAR_CLAMP_RADIUS) {
    const ratio = RADAR_CLAMP_RADIUS / distFromCenter;
    rx *= ratio;
    ry *= ratio;
    clamped = true;
  }

  return {
    x: Number((RADAR_CENTER_X + rx).toFixed(1)),
    y: Number((RADAR_CENTER_Y + ry).toFixed(1)),
    clamped,
  };
}

function sampleSingleRoadPolyline(roadPath, playerPos, playerSample, startRoadZ, endRoadZ) {
  const pts = [];
  for (let rz = startRoadZ; rz >= endRoadZ; rz -= 2.5) {
    const s = roadPath.sampleAt(rz);
    // Use true 3D road center (s.centerX, s.centerZ) so 90° left/right turns plot accurately
    const pt = toRadarCoords(s.centerX, s.centerZ, playerPos, playerSample, false);
    pts.push(`${pt.x},${pt.y}`);
  }
  return pts.length >= 2 ? pts.join(' ') : '';
}

export function buildRadarSnapshot(player, thief, roadPath) {
  const playerPos = player.position;
  const thiefPos = thief.position;
  const playerSample = roadPath.sampleAt(player.roadZ);

  const thiefDot = toRadarCoords(thiefPos.x, thiefPos.z, playerPos, playerSample, true);
  const thiefDistanceMeters = Math.round(
    Math.hypot(thiefPos.x - playerPos.x, thiefPos.y - playerPos.y, thiefPos.z - playerPos.z)
  );

  const startRoadZ = player.roadZ + 18;
  const endRoadZ = player.roadZ - 85;
  const roadPathPoints = sampleSingleRoadPolyline(
    roadPath,
    playerPos,
    playerSample,
    startRoadZ,
    endRoadZ
  );

  return {
    playerDot: { x: RADAR_CENTER_X, y: RADAR_CENTER_Y },
    thiefDot,
    thiefDistanceMeters,
    roadPathPoints,
  };
}
