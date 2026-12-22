export function VictoryModal({ stats, onContinueEndless, onRestart, onMainMenu }) {
  if (!stats) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-title"
    >
      <div className="modal-card victory-card">
        <div className="modal-head">
          <div className="modal-status-row">
            <span className="modal-status-dot modal-status-dot--good" aria-hidden="true" />
            <span className="modal-status-text">All 10 Bandits Apprehended</span>
          </div>
          <h2 id="victory-title" className="modal-title">
            ALL THIEVES CAUGHT!
          </h2>
          <p className="modal-subtitle">
            You cleared every stage including the Master Thief.
          </p>
        </div>

        <div className="gameover-stats">
          <div className="gameover-stat">
            <span className="gameover-stat-label">Total Score</span>
            <span className="gameover-stat-value">{stats.score}</span>
          </div>
          <div className="gameover-stat">
            <span className="gameover-stat-label">Distance</span>
            <span className="gameover-stat-value">{stats.distance} m</span>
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
          <button type="button" className="btn-primary" onClick={onContinueEndless}>
            CONTINUE ENDLESS MODE
          </button>
          <button type="button" className="btn-secondary" onClick={onRestart}>
            RESTART FROM THIEF 01
          </button>
          <button type="button" className="btn-ghost" onClick={onMainMenu}>
            MAIN MENU
          </button>
        </div>
      </div>
    </div>
  );
}
