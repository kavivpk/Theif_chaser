import { THROWABLE_OBJECTS } from '../game/config.js';

const DAMAGE_LIST = Object.values(THROWABLE_OBJECTS).map((o) => o.damage);
const MIN_DAMAGE = Math.min(...DAMAGE_LIST);
const MAX_DAMAGE = Math.max(...DAMAGE_LIST);

const GUIDE_ITEMS = [
  {
    icon: 'lanes',
    title: '3-Lane Dodging',
    desc: 'Press A / D, Left / Right arrows, or swipe sideways around turns. Any obstacle crash ends the chase immediately!',
  },
  {
    icon: 'jump',
    title: 'Jump & Slide',
    desc: 'Press W / Up arrows or swipe up to clear barriers & crates. Press S / Down or swipe down under overhead gates. Spacebar pauses or resumes.',
  },
  {
    icon: 'pickup',
    title: 'Auto Object Pickup',
    desc: 'Cross Bottles, Balls, Sticks, or Bricks to arm your hand. Grab Coins for bonus score and Rare Diamonds to continue after Game Over!',
  },
  {
    icon: 'throw',
    title: 'Double-Tap to Throw',
    desc: 'On PC, press Q or Z (or double-click). On mobile, double-tap anywhere to throw.',
  },
  {
    icon: 'thief',
    title: 'Thief Health',
    desc: `Hits deal ${MIN_DAMAGE}–${MAX_DAMAGE} damage. Empty the thief’s health bar to catch them and score a bonus.`,
  },
  {
    icon: 'health',
    title: 'Player Health & Meds',
    desc: 'Running slowly drains stamina over time. Collect green medicine kits (+15 / +30 / +50 HP) to stay in the race.',
  },
  {
    icon: 'ten',
    title: '10 City Bandits',
    desc: 'Catch all 10 unique thieves ending with the Master Thief to unlock Endless Mode!',
  },
];

function GuideIcon({ kind }) {
  switch (kind) {
    case 'lanes':
      return (
        <svg viewBox="0 0 24 24" className="guide-svg" aria-hidden="true">
          <path d="M7 12l4-4v3h2V8l4 4-4 4v-3h-2v3l-4-4z" fill="#60a5fa" />
        </svg>
      );
    case 'jump':
      return (
        <svg viewBox="0 0 24 24" className="guide-svg" aria-hidden="true">
          <path d="M12 4l4 4h-3v8h3l-4 4-4-4h3V8H8l4-4z" fill="#fbbf24" />
        </svg>
      );
    case 'pickup':
      return (
        <svg viewBox="0 0 24 24" className="guide-svg" aria-hidden="true">
          <rect x="6" y="8" width="12" height="8" rx="2" fill="#f97316" />
          <circle cx="12" cy="12" r="2" fill="#fef3c7" />
        </svg>
      );
    case 'throw':
      return (
        <svg viewBox="0 0 24 24" className="guide-svg" aria-hidden="true">
          <circle cx="12" cy="12" r="7" fill="none" stroke="#38bdf8" strokeWidth="2.2" />
          <circle cx="12" cy="12" r="3" fill="#fbbf24" />
        </svg>
      );
    case 'thief':
      return (
        <svg viewBox="0 0 24 24" className="guide-svg" aria-hidden="true">
          <circle cx="12" cy="12" r="8" fill="#ef4444" />
          <rect x="7" y="10" width="10" height="3.5" rx="1.5" fill="#0f172a" />
        </svg>
      );
    case 'health':
      return (
        <svg viewBox="0 0 24 24" className="guide-svg" aria-hidden="true">
          <rect x="5" y="5" width="14" height="14" rx="3" fill="#10b981" />
          <path d="M10.5 8h3v2.5H16v3h-2.5V16h-3v-2.5H8v-3h2.5V8z" fill="#ffffff" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className="guide-svg" aria-hidden="true">
          <path d="M12 3l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="#fbbf24" />
        </svg>
      );
  }
}

export function HowToPlayModal({ onClose }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="howto-title">
      <div className="modal-card modal-card--wide">
        <div className="modal-head">
          <h2 id="howto-title" className="modal-title">
            HOW TO PLAY
          </h2>
          <p className="modal-subtitle modal-subtitle--tight">
            One crash ends the run — dodge obstacles and knock down the thief ahead.
          </p>
        </div>

        <div className="guide-grid">
          {GUIDE_ITEMS.map((item) => (
            <div key={item.title} className="guide-item">
              <div className="guide-icon-wrap">
                <GuideIcon kind={item.icon} />
              </div>
              <div className="guide-copy">
                <h3 className="guide-item-title">{item.title}</h3>
                <p className="guide-item-desc">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <button type="button" className="btn-primary" onClick={onClose}>
          GOT IT
        </button>
      </div>
    </div>
  );
}
