// Upbeat cartoon chase melody notes (Hz) - C major / A minor bouncy progression
const MELODY_PATTERN = [
  523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 659.25,
  523.25, 0, 659.25, 880.0, 783.99, 0, 659.25, 587.33,
];
const BASS_PATTERN = [
  130.81, 0, 196.0, 0, 146.83, 0, 196.0, 0,
  164.81, 0, 220.0, 0, 174.61, 0, 196.0, 0,
];

export class AudioSystem {
  constructor(initialSettings = {}) {
    this.musicVolume = initialSettings.musicVolume ?? 0.6;
    this.sfxVolume = initialSettings.sfxVolume ?? 0.8;
    this.muted = Boolean(initialSettings.muted);

    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;

    this.musicTimer = null;
    this.isMusicPlaying = false;
    this.isMusicPaused = false;
    this.musicStep = 0;
    this.footstepToggle = false;
    this.lastCueTime = new Map();
    this.disposed = false;
  }

  #ensureContext() {
    if (this.disposed) return null;
    if (this.ctx) return this.ctx;

    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext || window.webkitAudioContext
        : null;
    if (!AudioCtx) return null;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.#applyGains();
      return this.ctx;
    } catch {
      this.ctx = null;
      return null;
    }
  }

  unlock() {
    const ctx = this.#ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return true;
  }

  applySettings({ musicVolume, sfxVolume, muted }) {
    if (musicVolume !== undefined) this.musicVolume = musicVolume;
    if (sfxVolume !== undefined) this.sfxVolume = sfxVolume;
    if (muted !== undefined) this.muted = Boolean(muted);
    this.#applyGains();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this.#applyGains();
  }

  #applyGains() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.24, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume * 0.5, now, 0.02);
  }

  #canPlayCue(name, cooldownMs) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this.lastCueTime.get(name) ?? -Infinity;
    if (now - prev < cooldownMs) return false;
    this.lastCueTime.set(name, now);
    return true;
  }

  #playTone({
    freq,
    endFreq = null,
    duration = 0.12,
    type = 'triangle',
    gain = 0.4,
    delay = 0,
    channel = 'sfx',
  }) {
    const ctx = this.#ensureContext();
    if (!ctx || ctx.state === 'suspended') return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(env);
    env.connect(channel === 'music' ? this.musicGain : this.sfxGain);

    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  startMusic() {
    this.unlock();
    if (this.isMusicPlaying) {
      this.isMusicPaused = false;
      return;
    }

    this.isMusicPlaying = true;
    this.isMusicPaused = false;
    this.musicStep = 0;

    // 16th-note groove (~150 BPM -> 185ms per step)
    this.musicTimer = setInterval(() => {
      if (!this.isMusicPlaying || this.isMusicPaused || this.muted || this.disposed) {
        return;
      }
      if (!this.ctx || this.ctx.state !== 'running') return;

      const idx = this.musicStep % MELODY_PATTERN.length;
      const leadFreq = MELODY_PATTERN[idx];
      const bassFreq = BASS_PATTERN[idx];

      if (leadFreq > 0) {
        this.#playTone({
          freq: leadFreq,
          duration: 0.13,
          type: 'triangle',
          gain: 0.35,
          channel: 'music',
        });
      }
      if (bassFreq > 0) {
        this.#playTone({
          freq: bassFreq,
          duration: 0.16,
          type: 'sine',
          gain: 0.55,
          channel: 'music',
        });
      }
      this.musicStep += 1;
    }, 185);
  }

  pauseMusic() {
    this.isMusicPaused = true;
  }

  resumeMusic() {
    this.unlock();
    if (!this.isMusicPlaying) {
      this.startMusic();
      return;
    }
    this.isMusicPaused = false;
  }

  stopMusic() {
    this.isMusicPlaying = false;
    this.isMusicPaused = false;
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  playButton() {
    this.unlock();
    if (!this.#canPlayCue('button', 55)) return;
    this.#playTone({ freq: 520, endFreq: 740, duration: 0.07, type: 'sine', gain: 0.32 });
  }

  playFootstep() {
    if (!this.#canPlayCue('footstep', 210)) return;
    this.footstepToggle = !this.footstepToggle;
    const base = this.footstepToggle ? 150 : 175;
    this.#playTone({
      freq: base,
      endFreq: 70,
      duration: 0.055,
      type: 'triangle',
      gain: 0.18,
    });
  }

  playCollect() {
    if (!this.#canPlayCue('collect', 90)) return;
    this.#playTone({ freq: 660, duration: 0.08, type: 'sine', gain: 0.38 });
    this.#playTone({ freq: 990, duration: 0.12, type: 'sine', gain: 0.38, delay: 0.065 });
  }

  playThrow() {
    if (!this.#canPlayCue('throw', 120)) return;
    this.#playTone({
      freq: 280,
      endFreq: 680,
      duration: 0.14,
      type: 'sine',
      gain: 0.36,
    });
  }

  playImpact() {
    if (!this.#canPlayCue('impact', 80)) return;
    this.#playTone({
      freq: 240,
      endFreq: 85,
      duration: 0.12,
      type: 'square',
      gain: 0.28,
    });
    this.#playTone({
      freq: 520,
      endFreq: 310,
      duration: 0.1,
      type: 'triangle',
      gain: 0.3,
      delay: 0.02,
    });
  }

  playMedicine() {
    if (!this.#canPlayCue('medicine', 120)) return;
    this.#playTone({ freq: 587.33, duration: 0.09, type: 'sine', gain: 0.34 });
    this.#playTone({ freq: 740.0, duration: 0.09, type: 'sine', gain: 0.34, delay: 0.06 });
    this.#playTone({ freq: 987.77, duration: 0.15, type: 'sine', gain: 0.36, delay: 0.12 });
  }

  playCoin() {
    if (!this.#canPlayCue('coin', 50)) return;
    this.#playTone({ freq: 987.77, duration: 0.065, type: 'sine', gain: 0.28 });
    this.#playTone({ freq: 1318.51, duration: 0.11, type: 'sine', gain: 0.3, delay: 0.048 });
  }

  playDiamond() {
    if (!this.#canPlayCue('diamond', 220)) return;
    const notes = [783.99, 1046.5, 1318.51, 1760.0];
    notes.forEach((n, idx) => {
      this.#playTone({
        freq: n,
        duration: idx === notes.length - 1 ? 0.22 : 0.09,
        type: 'sine',
        gain: 0.36,
        delay: idx * 0.055,
      });
    });
  }

  playThiefCaught() {
    if (!this.#canPlayCue('caught', 300)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.#playTone({
        freq: n,
        duration: idx === notes.length - 1 ? 0.26 : 0.11,
        type: 'triangle',
        gain: 0.42,
        delay: idx * 0.085,
      });
    });
  }

  playGameOver() {
    if (!this.#canPlayCue('gameover', 400)) return;
    const notes = [392.0, 349.23, 329.63, 261.63];
    notes.forEach((n, idx) => {
      this.#playTone({
        freq: n,
        duration: idx === notes.length - 1 ? 0.35 : 0.15,
        type: 'sawtooth',
        gain: 0.22,
        delay: idx * 0.14,
      });
    });
  }

  dispose() {
    this.disposed = true;
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
