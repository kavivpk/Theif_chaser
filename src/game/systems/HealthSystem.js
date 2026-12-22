import { GAME_CONFIG } from '../config.js';

export class HealthValue {
  constructor(maxHealth = 100) {
    this.maxHealth = maxHealth;
    this.current = maxHealth;
  }

  applyDamage(amount) {
    if (amount <= 0 || this.current <= 0) return this.current;
    this.current = Math.max(0, this.current - amount);
    return this.current;
  }

  heal(amount) {
    if (amount <= 0 || this.current <= 0) return 0;
    const prev = this.current;
    this.current = Math.min(this.maxHealth, this.current + amount);
    return this.current - prev;
  }

  reset() {
    this.current = this.maxHealth;
  }

  get ratio() {
    return this.maxHealth > 0 ? this.current / this.maxHealth : 0;
  }

  get isDepleted() {
    return this.current <= 0;
  }
}

export class DualHealthSystem {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.player = new HealthValue(GAME_CONFIG.health.maxPlayerHealth);
    this.thief = new HealthValue(GAME_CONFIG.health.maxThiefHealth);
    this.obstacleCooldown = 0;
  }

  update(dt) {
    if (this.player.isDepleted) return;

    if (this.obstacleCooldown > 0) {
      this.obstacleCooldown = Math.max(0, this.obstacleCooldown - dt);
    }

    const drain = GAME_CONFIG.health.playerDrainPerSecond * dt;
    this.player.applyDamage(drain);
    this.#notifyPlayer();

    if (this.player.isDepleted) {
      this.callbacks.onPlayerGameOver?.();
    }
  }

  applyObstacleDamage(amount = GAME_CONFIG.health.obstacleCollisionDamage) {
    if (this.player.isDepleted || this.obstacleCooldown > 0) {
      return false;
    }
    this.obstacleCooldown = GAME_CONFIG.health.obstacleHitCooldown;
    this.player.applyDamage(amount);
    this.#notifyPlayer();

    if (this.player.isDepleted) {
      this.callbacks.onPlayerGameOver?.();
    }
    return true;
  }

  triggerObstacleCrash() {
    if (this.player.isDepleted) return false;
    this.player.applyDamage(this.player.current);
    this.#notifyPlayer();
    this.callbacks.onPlayerGameOver?.();
    return true;
  }

  healPlayer(amount) {
    const gained = this.player.heal(amount);
    this.#notifyPlayer();
    return gained;
  }

  revivePlayer() {
    this.player.reset();
    this.obstacleCooldown = 0;
    this.#notifyPlayer();
    return this.player.current;
  }

  damageThief(amount) {
    if (this.thief.isDepleted) return false;
    this.thief.applyDamage(amount);
    this.#notifyThief();

    if (this.thief.isDepleted) {
      this.callbacks.onThiefCaught?.();
    }
    return true;
  }

  resetThiefForNextChase(maxHealth = GAME_CONFIG.health.maxThiefHealth) {
    this.thief.maxHealth = maxHealth;
    this.thief.reset();
    this.#notifyThief();
  }

  resetAll() {
    this.player.reset();
    this.thief.maxHealth = GAME_CONFIG.health.maxThiefHealth;
    this.thief.reset();
    this.obstacleCooldown = 0;
    this.#notifyPlayer();
    this.#notifyThief();
  }

  #notifyPlayer() {
    this.callbacks.onPlayerHealthChange?.(this.player.current);
  }

  #notifyThief() {
    this.callbacks.onThiefHealthChange?.(this.thief.current);
  }
}
