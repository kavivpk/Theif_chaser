/**
 * Safe Poki SDK lifecycle bridge with ad-blocker / offline fallback.
 * Works identically on Poki Portal, CrazyGames, and local standalone builds.
 */
export class PokiBridge {
  constructor(getSdk = () => (typeof window !== 'undefined' ? window.PokiSDK : null)) {
    this.getSdk = getSdk;
    this.initialized = false;
    this.isGameplayActive = false;
    this.loadingSent = false;
  }

  async init() {
    if (this.initialized) return true;
    const sdk = this.getSdk();
    if (!sdk || typeof sdk.init !== 'function') {
      return false;
    }
    try {
      await sdk.init();
      this.initialized = true;
      return true;
    } catch {
      return false;
    }
  }

  gameLoadingFinished() {
    if (this.loadingSent) return;
    this.loadingSent = true;
    const sdk = this.getSdk();
    try {
      sdk?.gameLoadingFinished?.();
    } catch {
      // Safe fallback if SDK is unavailable or blocked
    }
  }

  gameplayStart() {
    if (this.isGameplayActive) return;
    this.isGameplayActive = true;
    const sdk = this.getSdk();
    try {
      sdk?.gameplayStart?.();
    } catch {
      // Ignore blocked SDK errors
    }
  }

  gameplayStop() {
    if (!this.isGameplayActive) return;
    this.isGameplayActive = false;
    const sdk = this.getSdk();
    try {
      sdk?.gameplayStop?.();
    } catch {
      // Ignore blocked SDK errors
    }
  }

  async commercialBreak(onBreakStateChange) {
    const sdk = this.getSdk();
    if (!sdk || typeof sdk.commercialBreak !== 'function') {
      return;
    }
    try {
      await sdk.commercialBreak(() => {
        onBreakStateChange?.(true);
      });
    } catch {
      // Never block gameplay if ads fail or ad-blocker is active
    } finally {
      onBreakStateChange?.(false);
    }
  }
}
