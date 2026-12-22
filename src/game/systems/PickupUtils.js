export function pickUnblockedLane(
  laneCount,
  initialLane,
  isSpotBlocked,
  roadZ,
  minGapZ
) {
  let laneIndex = initialLane;
  if (!isSpotBlocked) return laneIndex;

  for (let attempt = 0; attempt < laneCount; attempt++) {
    if (!isSpotBlocked(roadZ, laneIndex, minGapZ)) {
      break;
    }
    laneIndex = (laneIndex + 1) % laneCount;
  }
  return laneIndex;
}
