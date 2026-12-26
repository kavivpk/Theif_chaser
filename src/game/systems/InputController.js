import { GAME_CONFIG } from '../config.js';

const PREVENT_SCROLL_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
]);

// Ergonomic left-hand keyboard keys for throwing on PC (Q or Z)
const THROW_KEYS = new Set(['KeyQ', 'KeyZ']);

const TAP_MAX_MOVE_PX = 12;
const TAP_MAX_DURATION_MS = 280;

export class InputController {
  constructor(targetElement, handlers = {}, options = {}) {
    this.targetElement = targetElement;
    // Support either a callbacks object or legacy function for lane delta
    this.handlers =
      typeof handlers === 'function' ? { onLaneDelta: handlers } : handlers;
    this.now = options.now ?? (() => performance.now());
    this.sensitivity = options.sensitivity ?? 1.0;

    this.touchStartX = null;
    this.touchStartY = null;
    this.touchStartTime = 0;
    this.touchMovedBeyondTap = false;
    this.swipeHandled = false;

    this.lastTapTime = 0;
    this.lastTapX = 0;
    this.lastTapY = 0;
    this.lastTouchEndTime = -1000;

    this.handleKeyDown = this.#onKeyDown.bind(this);
    this.handleKeyUp = this.#onKeyUp.bind(this);
    this.handleDblClick = this.#onDblClick.bind(this);
    this.handleTouchStart = this.#onTouchStart.bind(this);
    this.handleTouchMove = this.#onTouchMove.bind(this);
    this.handleTouchEnd = this.#onTouchEnd.bind(this);
    this.handleTouchCancel = this.#onTouchCancel.bind(this);

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    targetElement.addEventListener('dblclick', this.handleDblClick);
    targetElement.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    targetElement.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    targetElement.addEventListener('touchend', this.handleTouchEnd, { passive: false });
    targetElement.addEventListener('touchcancel', this.handleTouchCancel, { passive: true });
  }

  #onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (PREVENT_SCROLL_KEYS.has(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;

    if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
      this.handlers.onLaneDelta?.(-1);
    } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
      this.handlers.onLaneDelta?.(1);
    } else if (event.code === 'ArrowUp' || event.code === 'KeyW') {
      this.handlers.onJump?.();
    } else if (event.code === 'ArrowDown' || event.code === 'KeyS') {
      this.handlers.onSlide?.();
    } else if (THROW_KEYS.has(event.code)) {
      this.handlers.onThrow?.();
    } else if (
      event.code === 'Space' ||
      event.code === 'Escape' ||
      event.code === 'KeyP'
    ) {
      this.handlers.onPauseToggle?.();
    }
  }

  #onKeyUp(event) {
    // Prevent Spacebar keyup from triggering click on focused HUD/modal buttons
    if (event.code === 'Space') {
      event.preventDefault();
    }
  }

  setSensitivity(value) {
    const num = Number(value);
    this.sensitivity = Number.isFinite(num) ? Math.min(1.6, Math.max(0.6, num)) : 1.0;
  }

  #onDblClick(event) {
    event.preventDefault?.();
    // Ignore synthetic dblclick fired right after a touch sequence
    if (this.now() - this.lastTouchEndTime < 500) {
      return;
    }
    this.handlers.onThrow?.();
  }

  #onTouchStart(event) {
    if (event.target?.closest?.('button, a, input, [role="dialog"]')) {
      this.#resetTouchTracking();
      return;
    }
    if (!event.touches || event.touches.length !== 1) {
      this.touchStartX = null;
      this.touchStartY = null;
      return;
    }
    const touch = event.touches[0];
    this.touchStartX = touch.clientX;
    this.touchStartY = touch.clientY;
    this.touchStartTime = this.now();
    this.touchMovedBeyondTap = false;
    this.swipeHandled = false;
  }

  #onTouchMove(event) {
    if (event.cancelable) {
      event.preventDefault();
    }
    if (
      this.touchStartX === null ||
      !event.touches ||
      event.touches.length === 0
    ) {
      return;
    }

    const touch = event.touches[0];
    const dx = touch.clientX - this.touchStartX;
    const dy = touch.clientY - this.touchStartY;

    if (Math.hypot(dx, dy) > TAP_MAX_MOVE_PX) {
      this.touchMovedBeyondTap = true;
    }

    if (this.swipeHandled) {
      return;
    }

    const threshold = GAME_CONFIG.swipeThresholdPx / this.sensitivity;
    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) {
      return;
    }

    if (Math.abs(dx) >= Math.abs(dy)) {
      this.handlers.onLaneDelta?.(dx > 0 ? 1 : -1);
    } else if (dy < 0) {
      this.handlers.onJump?.();
    } else {
      this.handlers.onSlide?.();
    }

    this.swipeHandled = true;
    this.lastTapTime = 0;
  }

  #onTouchEnd(event) {
    const currentTime = this.now();
    this.lastTouchEndTime = currentTime;

    if (
      this.touchStartX !== null &&
      !this.swipeHandled &&
      !this.touchMovedBeyondTap &&
      currentTime - this.touchStartTime <= TAP_MAX_DURATION_MS
    ) {
      const endTouch = event.changedTouches?.[0];
      const endX = endTouch ? endTouch.clientX : this.touchStartX;
      const endY = endTouch ? endTouch.clientY : this.touchStartY;

      const dtTap = currentTime - this.lastTapTime;
      const tapDist = Math.hypot(endX - this.lastTapX, endY - this.lastTapY);

      if (
        this.lastTapTime > 0 &&
        dtTap <= GAME_CONFIG.doubleTapWindowMs &&
        tapDist <= GAME_CONFIG.doubleTapMaxDistancePx
      ) {
        if (event.cancelable) {
          event.preventDefault();
        }
        this.lastTapTime = 0;
        this.handlers.onThrow?.();
      } else {
        this.lastTapTime = currentTime;
        this.lastTapX = endX;
        this.lastTapY = endY;
      }
    } else {
      this.lastTapTime = 0;
    }

    this.#resetTouchTracking();
  }

  #onTouchCancel() {
    this.lastTapTime = 0;
    this.#resetTouchTracking();
  }

  #resetTouchTracking() {
    this.touchStartX = null;
    this.touchStartY = null;
    this.touchMovedBeyondTap = false;
    this.swipeHandled = false;
  }

  dispose() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.targetElement.removeEventListener('dblclick', this.handleDblClick);
    this.targetElement.removeEventListener('touchstart', this.handleTouchStart);
    this.targetElement.removeEventListener('touchmove', this.handleTouchMove);
    this.targetElement.removeEventListener('touchend', this.handleTouchEnd);
    this.targetElement.removeEventListener('touchcancel', this.handleTouchCancel);
  }
}
