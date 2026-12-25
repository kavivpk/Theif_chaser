export function MainMenu({
  bestScore,
  wallet,
  onPlay,
  onHowToPlay,
  onSettings,
}) {
  const totalCoins = wallet?.coins ?? 0;
  const totalDiamonds = wallet?.diamonds ?? 0;

  return (
    <div className="menu-overlay" role="region" aria-label="Main Menu">
      <div className="menu-panel">
        <div className="menu-title-block">
          <div className="menu-brand-lockup">
            <img
              src="./title-icon.jpg"
              onError={(e) => {
                if (!e.currentTarget.dataset.fb) {
                  e.currentTarget.dataset.fb = '1';
                  e.currentTarget.src = './title-icon.svg';
                }
              }}
              alt="Thief Chaser emblem"
              className="menu-title-img"
            />
            <h1 className="menu-logo" aria-label="THIEF CHASER">
              <span className="menu-logo-top">THIEF</span>
              <span className="menu-logo-accent">CHASER</span>
            </h1>
          </div>
          <p className="menu-tagline">
            Dodge traffic, sprint the city turns, and bring down all 10 bandits.
          </p>
        </div>

        <div className="menu-stats-strip">
          <div className="menu-best-row" aria-label={`Best score ${bestScore}`}>
            <svg viewBox="0 0 24 24" className="menu-trophy-svg" aria-hidden="true">
              <path
                d="M6 4h12v4a6 6 0 0 1-12 0V4zm-3 1h3v3H4.5A1.5 1.5 0 0 1 3 6.5V5zm15 0h3v1.5A1.5 1.5 0 0 1 19.5 8H18V5zm-7 9h2v4h3v2H8v-2h3v-4z"
                fill="#fbbf24"
              />
            </svg>
            <span className="menu-best-label">BEST SCORE</span>
            <span className="menu-best-value">{bestScore}</span>
          </div>

          <div className="menu-wallet-pill" aria-label={`Saved ${totalCoins} coins and ${totalDiamonds} diamonds`}>
            <span className="menu-wallet-item">
              <svg viewBox="0 0 20 20" className="reward-icon-svg" aria-hidden="true">
                <circle cx="10" cy="10" r="8" fill="#fbbf24" stroke="#fef08a" strokeWidth="1.4" />
                <polygon points="10,5.5 12.2,10 10,14.5 7.8,10" fill="#b45309" />
              </svg>
              <span>{totalCoins}</span>
            </span>
            <span className="menu-wallet-sep" aria-hidden="true" />
            <span className="menu-wallet-item">
              <svg viewBox="0 0 20 20" className="reward-icon-svg" aria-hidden="true">
                <polygon points="6,4 14,4 18,9 10,17 2,9" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.2" />
              </svg>
              <span>{totalDiamonds}</span>
            </span>
          </div>
        </div>

        <div className="menu-actions">
          <button
            type="button"
            className="menu-play-btn"
            onClick={onPlay}
          >
            <span>PLAY</span>
            <svg viewBox="0 0 20 20" className="menu-play-arrow" aria-hidden="true">
              <path d="M6 4l9 6-9 6V4z" fill="currentColor" />
            </svg>
          </button>

          <div className="menu-secondary-row">
            <button
              type="button"
              className="menu-secondary-btn"
              onClick={onHowToPlay}
            >
              HOW TO PLAY
            </button>
            <button
              type="button"
              className="menu-secondary-btn"
              onClick={onSettings}
            >
              SETTINGS
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
