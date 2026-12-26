export const DEFAULT_SETTINGS = {
  musicVolume: 0.6,
  sfxVolume: 0.8,
  muted: false,
  graphicsQuality: 'high', // 'low' | 'medium' | 'high'
  controlSensitivity: 1.0, // 0.6 .. 1.6
};

const SETTINGS_KEY = 'thief_chase_3d_settings_v1';
const BEST_SCORE_KEY = 'thief_chase_3d_best_score_v1';
const TOTAL_COINS_KEY = 'thief_chase_3d_total_coins_v1';
const TOTAL_DIAMONDS_KEY = 'thief_chase_3d_total_diamonds_v1';
const VALID_QUALITIES = new Set(['low', 'medium', 'high']);

function getDefaultStorage() {
  try {
    return typeof window !== 'undefined' && window.localStorage
      ? window.localStorage
      : null;
  } catch {
    return null;
  }
}

function clamp(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export class SettingsManager {
  constructor(storage = getDefaultStorage(), options = {}) {
    this.storage = storage;
    this.freshPlayerStart = Boolean(options.freshPlayerStart);
    this.settings = this.loadSettings();

    if (this.freshPlayerStart) {
      this.bestScore = 0;
      this.totalCoins = 0;
      this.totalDiamonds = 0;
      this.#clearPlayerProgressStorage();
    } else {
      this.bestScore = this.loadBestScore();
      this.totalCoins = this.#loadNonNegInt(TOTAL_COINS_KEY);
      this.totalDiamonds = this.#loadNonNegInt(TOTAL_DIAMONDS_KEY);
    }
  }

  #clearPlayerProgressStorage() {
    if (!this.storage) return;
    try {
      this.storage.removeItem?.(BEST_SCORE_KEY);
      this.storage.removeItem?.(TOTAL_COINS_KEY);
      this.storage.removeItem?.(TOTAL_DIAMONDS_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  #loadNonNegInt(key) {
    if (!this.storage) return 0;
    try {
      const val = Number(this.storage.getItem(key));
      return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
    } catch {
      return 0;
    }
  }

  #saveValue(key, val) {
    if (!this.storage || this.freshPlayerStart) return;
    try {
      this.storage.setItem(key, String(val));
    } catch {
      // Ignore storage quota errors
    }
  }

  resetWallet() {
    this.totalCoins = 0;
    this.totalDiamonds = 0;
    this.#saveValue(TOTAL_COINS_KEY, 0);
    this.#saveValue(TOTAL_DIAMONDS_KEY, 0);
    return this.getWallet();
  }

  resetPlayerProgress() {
    this.resetWallet();
    this.bestScore = 0;
    this.#saveValue(BEST_SCORE_KEY, 0);
    return { bestScore: 0, wallet: this.getWallet() };
  }

  getWallet() {
    return { coins: this.totalCoins, diamonds: this.totalDiamonds };
  }

  addCoins(amount = 1) {
    const clean = Math.max(0, Math.floor(Number(amount) || 0));
    if (clean > 0) {
      this.totalCoins += clean;
      this.#saveValue(TOTAL_COINS_KEY, this.totalCoins);
    }
    return this.getWallet();
  }

  addDiamonds(amount = 1) {
    const clean = Math.max(0, Math.floor(Number(amount) || 0));
    if (clean > 0) {
      this.totalDiamonds += clean;
      this.#saveValue(TOTAL_DIAMONDS_KEY, this.totalDiamonds);
    }
    return this.getWallet();
  }

  spendDiamonds(amount = 1) {
    const clean = Math.max(1, Math.floor(Number(amount) || 1));
    if (this.totalDiamonds < clean) {
      return { success: false, wallet: this.getWallet() };
    }
    this.totalDiamonds -= clean;
    this.#saveValue(TOTAL_DIAMONDS_KEY, this.totalDiamonds);
    return { success: true, wallet: this.getWallet() };
  }

  loadSettings() {
    if (!this.storage) return { ...DEFAULT_SETTINGS };
    try {
      const raw = this.storage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw);
      return {
        musicVolume: clamp(parsed.musicVolume, 0, 1, DEFAULT_SETTINGS.musicVolume),
        sfxVolume: clamp(parsed.sfxVolume, 0, 1, DEFAULT_SETTINGS.sfxVolume),
        muted: Boolean(parsed.muted),
        graphicsQuality: VALID_QUALITIES.has(parsed.graphicsQuality)
          ? parsed.graphicsQuality
          : DEFAULT_SETTINGS.graphicsQuality,
        controlSensitivity: clamp(
          parsed.controlSensitivity,
          0.6,
          1.6,
          DEFAULT_SETTINGS.controlSensitivity
        ),
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  saveSettings(nextPartial) {
    const merged = {
      ...this.settings,
      ...nextPartial,
    };
    this.settings = {
      musicVolume: clamp(merged.musicVolume, 0, 1, this.settings.musicVolume),
      sfxVolume: clamp(merged.sfxVolume, 0, 1, this.settings.sfxVolume),
      muted: Boolean(merged.muted),
      graphicsQuality: VALID_QUALITIES.has(merged.graphicsQuality)
        ? merged.graphicsQuality
        : this.settings.graphicsQuality,
      controlSensitivity: clamp(
        merged.controlSensitivity,
        0.6,
        1.6,
        this.settings.controlSensitivity
      ),
    };

    if (this.storage) {
      try {
        this.storage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
      } catch {
        // Ignore storage quota errors
      }
    }
    return { ...this.settings };
  }

  getSettings() {
    return { ...this.settings };
  }

  loadBestScore() {
    if (!this.storage) return 0;
    try {
      const raw = this.storage.getItem(BEST_SCORE_KEY);
      const val = Number(raw);
      return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
    } catch {
      return 0;
    }
  }

  getBestScore() {
    return this.bestScore;
  }

  updateBestScore(score) {
    const cleanScore = Math.max(0, Math.floor(Number(score) || 0));
    const isNewBest = cleanScore > this.bestScore;
    if (isNewBest) {
      this.bestScore = cleanScore;
      if (this.storage && !this.freshPlayerStart) {
        try {
          this.storage.setItem(BEST_SCORE_KEY, String(this.bestScore));
        } catch {
          // Ignore storage quota errors
        }
      }
    }
    return { bestScore: this.bestScore, isNewBest };
  }

  resetBestScore() {
    this.bestScore = 0;
    if (this.storage) {
      try {
        this.storage.setItem(BEST_SCORE_KEY, '0');
      } catch {
        // Ignore storage errors
      }
    }
    return 0;
  }
}
