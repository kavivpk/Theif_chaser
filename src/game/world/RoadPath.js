export const ENVIRONMENT_ZONES = [
  { id: 'city', label: 'City Road', start: 0, length: 72 },
  { id: 'curved_city', label: 'Curved City', start: 72, length: 144 },
  { id: 'forest', label: 'Forest Road', start: 216, length: 168 },
  { id: 'hills', label: 'Hill Road', start: 384, length: 144 },
  { id: 'bridge', label: 'Bridge Road', start: 528, length: 96 },
  { id: 'new_city', label: 'New City', start: 624, length: 144 },
];

export const ROAD_CYCLE_LENGTH = 768;

// Heading & elevation keyframes along arc-length s (in meters) for ONE continuous road.
// Positive yaw = left turn (+90° -> PI/2), Negative yaw = right turn (-90° -> -PI/2).
// Keeping |yaw| <= 90° guarantees dz/ds <= 0 everywhere so the road never overlaps itself
// while allowing full 90° right turns, full 90° left turns, S-bends, and sharper mountain turns.
const TURN_KEYFRAMES = [
  { s: 0, yaw: 0.0, y: 0.0, dy: 0.0 },
  { s: 72, yaw: 0.0, y: 0.0, dy: 0.0 },               // Straight City start (72m)
  { s: 162, yaw: -Math.PI * 0.5, y: 0.0, dy: 0.0 },   // Full 90° RIGHT turn!
  { s: 204, yaw: -Math.PI * 0.5, y: 0.2, dy: 0.01 },  // Running straight East (+X)
  { s: 288, yaw: 0.0, y: 1.0, dy: 0.015 },            // Sweeping 90° turn back into Forest
  { s: 372, yaw: Math.PI * 0.5, y: 1.6, dy: 0.0 },    // Full 90° LEFT turn inside Giant Forest!
  { s: 408, yaw: Math.PI * 0.5, y: 1.5, dy: 0.02 },   // Running straight West (-X) in Forest
  { s: 504, yaw: -Math.PI * 0.25, y: 7.1, dy: 0.01 }, // Big 135° S-bend up Hill Crest
  { s: 552, yaw: Math.PI * 0.12, y: 4.8, dy: -0.02 }, // Mountain reverse curve descending to Bridge
  { s: 600, yaw: 0.0, y: 4.6, dy: 0.0 },              // Elevated Bridge deck
  { s: 672, yaw: -Math.PI * 0.3, y: 1.2, dy: -0.04 }, // Exiting Bridge into curved New City
  { s: 768, yaw: 0.0, y: 0.0, dy: 0.0 },              // Smooth return to 0° for next cycle
];

const LUT_STEP = 0.5;
const LUT_COUNT = Math.round(ROAD_CYCLE_LENGTH / LUT_STEP) + 1;

function smoothstep(t) {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

function evalHeadingAndElev(cyclePos) {
  let idx = 0;
  for (let i = 0; i < TURN_KEYFRAMES.length - 1; i++) {
    if (cyclePos >= TURN_KEYFRAMES[i].s && cyclePos <= TURN_KEYFRAMES[i + 1].s) {
      idx = i;
      break;
    }
  }
  const a = TURN_KEYFRAMES[idx];
  const b = TURN_KEYFRAMES[idx + 1];
  const span = Math.max(1e-5, b.s - a.s);
  const u = Math.min(1, Math.max(0, (cyclePos - a.s) / span));
  const m = smoothstep(u);

  const yaw = a.yaw + (b.yaw - a.yaw) * m;

  // Cubic Hermite for smooth hills & bridge elevation
  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  const y = h00 * a.y + h10 * span * a.dy + h01 * b.y + h11 * span * b.dy;

  const dh00 = 6 * u2 - 6 * u;
  const dh10 = 3 * u2 - 4 * u + 1;
  const dh01 = -6 * u2 + 6 * u;
  const dh11 = 3 * u2 - 2 * u;
  const dyds = (dh00 * a.y + dh10 * span * a.dy + dh01 * b.y + dh11 * span * b.dy) / span;

  return { yaw, y, dyds };
}

function buildCycleLookupTable() {
  const table = new Array(LUT_COUNT);
  let x = 0;
  let z = 0;

  for (let i = 0; i < LUT_COUNT; i++) {
    const s = i * LUT_STEP;
    const { yaw, y, dyds } = evalHeadingAndElev(s);
    table[i] = { s, x, y, z, yaw, dyds };

    if (i < LUT_COUNT - 1) {
      // Midpoint integration for high accuracy along 90° turns
      const midYaw = evalHeadingAndElev(s + LUT_STEP * 0.5).yaw;
      x += -Math.sin(midYaw) * LUT_STEP;
      z += -Math.cos(midYaw) * LUT_STEP;
    }
  }
  return table;
}

const CYCLE_LUT = buildCycleLookupTable();
const CYCLE_END = CYCLE_LUT[LUT_COUNT - 1];

export class RoadPath {
  constructor() {
    this.zones = ENVIRONMENT_ZONES;
    this.cycleLength = ROAD_CYCLE_LENGTH;
  }

  getZoneAt(worldZOrS) {
    const s = Math.max(0, -worldZOrS);
    const cyclePos = s % this.cycleLength;
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (cyclePos >= z.start && cyclePos < z.start + z.length) {
        return z;
      }
    }
    return this.zones[0];
  }

  getEnvironmentAt(worldZOrS) {
    return this.getZoneAt(worldZOrS).id;
  }

  /**
   * Samples the continuous single 3D road at arc-length coordinate `roadPos` (<= 0, where s = -roadPos).
   * Returns exact world 3D center (centerX, elevationY, centerZ) and orthonormal road frame.
   */
  sampleAt(roadPos) {
    if (roadPos >= 0) {
      return {
        centerX: 0,
        elevationY: 0,
        centerZ: roadPos,
        environment: 'city',
        yaw: 0,
        pitch: 0,
        forwardX: 0,
        forwardY: 0,
        forwardZ: -1,
        rightX: 1,
        rightZ: 0,
      };
    }

    const s = -roadPos;
    const cycleIndex = Math.floor(s / this.cycleLength);
    const cyclePos = s - cycleIndex * this.cycleLength;
    const cycleSign = cycleIndex % 2 === 0 ? 1 : -1;

    // Accumulate net X/Z origin across completed cycles
    // Even cycles shift +CYCLE_END.x, odd cycles mirror lateral X (-CYCLE_END.x), so pairs cancel!
    const completedPairs = Math.floor(cycleIndex / 2);
    const hasOddRemainder = cycleIndex % 2 === 1;
    const baseX = hasOddRemainder ? CYCLE_END.x : 0;
    const baseZ = cycleIndex * CYCLE_END.z;
    void completedPairs;

    const exactIdx = cyclePos / LUT_STEP;
    const i0 = Math.min(LUT_COUNT - 2, Math.floor(exactIdx));
    const frac = exactIdx - i0;
    const p0 = CYCLE_LUT[i0];
    const p1 = CYCLE_LUT[i0 + 1];

    const localX = p0.x + (p1.x - p0.x) * frac;
    const localZ = p0.z + (p1.z - p0.z) * frac;
    const elevationY = p0.y + (p1.y - p0.y) * frac;
    const dyds = p0.dyds + (p1.dyds - p0.dyds) * frac;
    const yaw = cycleSign * (p0.yaw + (p1.yaw - p0.yaw) * frac);

    const centerX = baseX + cycleSign * localX;
    const centerZ = baseZ + localZ;

    const pitch = dyds === 0 ? 0 : Math.atan2(dyds, 1);
    const cosPitch = Math.cos(pitch);
    const forwardX = -Math.sin(yaw) * cosPitch;
    const forwardY = Math.sin(pitch);
    const forwardZ = -Math.cos(yaw) * cosPitch;

    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    return {
      centerX,
      elevationY,
      centerZ,
      environment: this.getZoneAt(roadPos).id,
      yaw,
      pitch,
      forwardX,
      forwardY,
      forwardZ,
      rightX,
      rightZ,
    };
  }

  getWorldPosition(roadPos, laneOffset = 0, out = { x: 0, y: 0, z: 0 }) {
    const s = this.sampleAt(roadPos);
    out.x = s.centerX + laneOffset * s.rightX;
    out.y = s.elevationY;
    out.z = s.centerZ + laneOffset * s.rightZ;
    return out;
  }
}

export const sharedRoadPath = new RoadPath();
