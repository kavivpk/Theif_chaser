export function GameOverModal({
  stats,
  diamondsAvailable = 0,
  onContinueWithDiamond,
  onRestart,
  onMainMenu,
}) {
  if (!stats) return null;

  const availableDiamonds = stats.diamondsAvailable ?? diamondsAvailable ?? 0;
  const canContinue = availableDiamonds >= 1 && typeof onContinueWithDiamond === 'function';

  const reasonLine =
    stats.reason === 'crash'
      ? `Crashed into ${stats.obstacleName || 'an obstacle'}!`
      : 'You ran out of stamina on the streets!';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
    >
      <div className="modal-card modal-card--gameover">
        <div className="modal-head">
          <div className="modal-status-row">
            <span className="modal-status-dot modal-status-dot--danger" aria-hidden="true" />
            <span className="modal-status-text">
              {stats.isNewBest ? 'New Best Score' : stats.reason === 'crash' ? 'Obstacle Crash' : 'Chase Ended'}
            </span>
          </div>
          <h2 id="gameover-title" className="modal-title">
            GAME OVER
          </h2>
          <p className="modal-subtitle">{reasonLine}</p>
        </div>

        <div className="gameover-stats gameover-stats--compact">
          <div className="gameover-stat">
            <span className="gameover-stat-label">Final Score</span>
            <span className="gameover-stat-value">{stats.score}</span>
          </div>
          <div className="gameover-stat">
            <span className="gameover-stat-label">Distance</span>
            <span className="gameover-stat-value">{stats.distance} m</span>
          </div>
          <div className="gameover-stat">
            <span className="gameover-stat-label">Thieves Caught</span>
            <span className="gameover-stat-value">{stats.thievesCaught ?? 0}</span>
          </div>
          <div className="gameover-stat">
            <span className="gameover-stat-label">Best Score</span>
            <span className="gameover-stat-value">{stats.bestScore ?? stats.score}</span>
          </div>
          <div className="gameover-stat">
            <span className="gameover-stat-label">Coins</span>
            <span className="gameover-stat-value">{stats.coins ?? 0}</span>
          </div>
          <div className="gameover-stat">
            <span className="gameover-stat-label">Diamonds</span>
            <span className="gameover-stat-value gameover-stat-value--diamond">{stats.diamonds ?? 0}</span>
          </div>
        </div>

        <div className="modal-stack">
          {canContinue ? (
            <button
              type="button"
              className="btn-diamond"
              onClick={onContinueWithDiamond}
            >
              <svg viewBox="0 0 20 20" className="btn-diamond-svg" aria-hidden="true">
                <polygon points="6,4 14,4 18,9 10,17 2,9" fill="#e0f2fe" stroke="#0b1220" strokeWidth="1.2" />
              </svg>
              <span>CONTINUE CHASE · 1 DIAMOND ({availableDiamonds} SAVED)</span>
            </button>
          ) : (
            <div className="gameover-diamond-hint">
              Collect a Rare Diamond on the road to revive and continue mid-chase.
            </div>
          )}

          <button
            type="button"
            className={canContinue ? 'btn-secondary' : 'btn-primary'}
            onClick={onRestart}
          >
            RESTART CHASE
          </button>
          <button type="button" className="btn-ghost" onClick={onMainMenu}>
            MAIN MENU
          </button>
        </div>
      </div>
    </div>
  );
}
