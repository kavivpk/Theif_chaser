export const GAME_CONFIG = {
  // Lane layout (3 running lanes along X axis; forward motion is -Z)
  lanes: [-2.8, 0, 2.8],
  defaultLaneIndex: 1,
  laneSwitchSpeed: 13.5,

  // Jump & Slide physics
  jumpVelocity: 12.6,
  gravity: 34.0,
  fastFallVelocity: -22.0,
  slideDuration: 0.65,
  swipeThresholdPx: 26,
  doubleTapWindowMs: 320,
  doubleTapMaxDistancePx: 50,

  // Forward movement
  baseRunSpeed: 15.0,
  thiefLeadDistance: 13.5,

  // Road recycling
  roadWidth: 9.6,
  sidewalkWidth: 3.8,
  segmentLength: 24,
  segmentCount: 9,
  recycleBehindCameraMargin: 14,

  // Camera
  camera: {
    fov: 54,
    near: 0.5,
    far: 220,
    offsetXFactor: 0.45,
    offsetY: 4.55,
    offsetZ: 7.4,
    lookAtXFactor: 0.35,
    lookAtY: 1.65,
    lookAtZOffset: -13.5,
    followSmoothness: 9.5,
  },

  // Lighting & Atmosphere
  skyTopColor: 0x3b8dff,
  skyHorizonColor: 0xaee4ff,
  fogColor: 0xaee4ff,
  fogNear: 68,
  fogFar: 175,

  // Performance
  maxPixelRatio: 2,
  maxDeltaSeconds: 0.05,

  // Collectibles & Projectiles (spaced cleanly without road clutter)
  collectibles: {
    spawnSpacingMin: 34,
    spawnSpacingMax: 50,
    firstSpawnZ: -32,
    lookAheadDistance: 135,
    pickupRadiusX: 1.35,
    pickupRadiusZ: 1.45,
    pickupMaxJumpY: 2.4,
    rotateSpeed: 2.1,
    minObstacleGapZ: 10.0,
  },
  projectiles: {
    forwardSpeed: 56.0,
    maxRelativeTravelZ: 62.0,
    thiefHitRadius: 1.05,
    homingStrength: 12.0,
  },

  // Health & Long-Run Balancing
  health: {
    maxPlayerHealth: 100,
    maxThiefHealth: 280,
    playerDrainPerSecond: 0.55, // ~5.5 HP every 10s so medkits truly matter
    instantGameOverOnObstacle: true,
    obstacleCollisionDamage: 15,
    obstacleHitCooldown: 0.7,
    thiefCaughtBonusScore: 250,
    thiefRespawnDelay: 2.1,
  },

  // Medicine pickups (farther apart so stamina drops and medkits feel essential)
  medicine: {
    spawnSpacingMin: 210,
    spawnSpacingMax: 300,
    firstSpawnZ: -190,
    lookAheadDistance: 330,
    pickupRadiusX: 1.35,
    pickupRadiusZ: 1.45,
    pickupMaxJumpY: 2.4,
    rotateSpeed: 1.8,
    minObstacleGapZ: 10.0,
  },

  // Road Coins (frequent lane trails) & Rare Diamonds (~1 in 5 runs or deep long runs)
  rewards: {
    coins: {
      firstSpawnZ: -18,
      lookAheadDistance: 135,
      trailGapMin: 18,
      trailGapMax: 30,
      trailCountMin: 3,
      trailCountMax: 5,
      coinStepZ: 2.8,
      pickupRadiusX: 1.35,
      pickupRadiusZ: 1.45,
      pickupMaxJumpY: 2.35,
      rotateSpeed: 3.4,
      scoreValue: 10,
      minObstacleGapZ: 7.5,
    },
    diamonds: {
      earlyRunChance: 0.11,         // ~11% of runs spawn a diamond at 520m–980m
      longRunChance: 0.12,          // ~12% of runs reserve the diamond for 1500m–2500m
      earlyDistanceMin: 520,
      earlyDistanceMax: 980,
      longDistanceMin: 1500,
      longDistanceMax: 2500,
      ultraLongBaseDistance: 2700,  // Extra endurance check on very long runs
      ultraLongInterval: 1400,
      ultraLongChance: 0.3,
      lookAheadDistance: 140,
      pickupRadiusX: 1.45,
      pickupRadiusZ: 1.55,
      pickupMaxJumpY: 2.6,
      rotateSpeed: 2.6,
      scoreValue: 150,
      minObstacleGapZ: 9.0,
    },
  },

  // Road obstacles (wide reaction gaps, anti-same-lane repeat, severity & slide-gate tiers)
  obstacles: {
    spawnSpacingMin: 54,
    spawnSpacingMax: 78,
    firstSpawnZ: -44,
    lookAheadDistance: 140,
    minObstacleGapZ: 10.0,
    hitRadiusX: 1.05,
    hitRadiusZ: 0.9,
    clearJumpHeight: 0.94,
    severities: {
      cone: {
        id: 'cone',
        name: 'Traffic Cone',
        damage: 8,
        hitRadiusX: 0.85,
        hitRadiusZ: 0.85,
        clearJumpHeight: 0.74,
        requiresSlide: false,
      },
      barrier: {
        id: 'barrier',
        name: 'Road Barrier',
        damage: 15,
        hitRadiusX: 1.12,
        hitRadiusZ: 0.96,
        clearJumpHeight: 0.94,
        requiresSlide: false,
      },
      crate: {
        id: 'crate',
        name: 'Heavy Roadblock',
        damage: 24,
        hitRadiusX: 1.12,
        hitRadiusZ: 1.0,
        clearJumpHeight: 1.08,
        requiresSlide: false,
      },
      gate: {
        id: 'gate',
        name: 'Overhead Gate',
        damage: 18,
        hitRadiusX: 1.12,
        hitRadiusZ: 0.9,
        clearJumpHeight: 2.3,
        requiresSlide: true,
      },
    },
  },
};

export const MEDICINE_TYPES = {
  small: {
    id: 'small',
    name: 'Small Medicine',
    healAmount: 15,
    color: '#34d399',
  },
  medium: {
    id: 'medium',
    name: 'Medium Medicine',
    healAmount: 30,
    color: '#10b981',
  },
  large: {
    id: 'large',
    name: 'Large Medicine',
    healAmount: 50,
    color: '#059669',
  },
};

export const MEDICINE_TYPE_IDS = Object.keys(MEDICINE_TYPES);

export const THROWABLE_OBJECTS = {
  bottle: {
    id: 'bottle',
    name: 'Plastic Bottle',
    damage: 8,
    color: '#38bdf8',
    accentColor: '#2563eb',
    radius: 0.34,
  },
  ball: {
    id: 'ball',
    name: 'Ball',
    damage: 12,
    color: '#f97316',
    accentColor: '#f8fafc',
    radius: 0.36,
  },
  stick: {
    id: 'stick',
    name: 'Wooden Stick',
    damage: 15,
    color: '#b45309',
    accentColor: '#65a30d',
    radius: 0.38,
  },
  brick: {
    id: 'brick',
    name: 'Brick',
    damage: 20,
    color: '#dc2626',
    accentColor: '#991b1b',
    radius: 0.38,
  },
};

export const THROWABLE_OBJECT_IDS = Object.keys(THROWABLE_OBJECTS);
