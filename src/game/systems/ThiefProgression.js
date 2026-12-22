import {
  TOTAL_CAMPAIGN_THIEVES,
  getThiefProfileForWave,
} from '../entities/ThiefCatalog.js';

export class ThiefProgression {
  constructor() {
    this.waveNumber = 1;
    this.endlessMode = false;
    this.transitionPending = false;
    this.currentProfile = getThiefProfileForWave(1);
  }

  /**
   * Marks current thief as caught once. Returns null if a transition is already active,
   * preventing duplicate thief spawn events.
   */
  markCaptured() {
    if (this.transitionPending) {
      return null;
    }
    this.transitionPending = true;
    const isCampaignComplete =
      !this.endlessMode && this.waveNumber === TOTAL_CAMPAIGN_THIEVES;

    return {
      waveJustCaught: this.waveNumber,
      caughtProfile: this.currentProfile,
      isCampaignComplete,
    };
  }

  advanceToNextWave() {
    this.waveNumber += 1;
    this.transitionPending = false;
    this.currentProfile = getThiefProfileForWave(this.waveNumber);
    return this.currentProfile;
  }

  peekNextProfile() {
    return getThiefProfileForWave(this.waveNumber + 1);
  }

  enableEndlessMode() {
    this.endlessMode = true;
    return this.advanceToNextWave();
  }

  reset() {
    this.waveNumber = 1;
    this.endlessMode = false;
    this.transitionPending = false;
    this.currentProfile = getThiefProfileForWave(1);
    return this.currentProfile;
  }
}
