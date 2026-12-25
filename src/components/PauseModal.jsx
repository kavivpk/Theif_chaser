export function PauseModal({
  isMuted,
  onResume,
  onRestart,
  onToggleSound,
  onMainMenu,
}) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <div className="modal-card modal-card--compact">
        <div className="modal-head">
          <h2 id="pause-title" className="modal-title">
            PAUSED
          </h2>
          <p className="modal-subtitle modal-subtitle--tight">
            The street chase is on hold. Press Space or Resume to continue.
          </p>
        </div>

        <div className="modal-stack">
          <button type="button" className="btn-primary" onClick={onResume}>
            RESUME
          </button>
          <button type="button" className="btn-secondary" onClick={onRestart}>
            RESTART
          </button>
          <button type="button" className="btn-secondary" onClick={onToggleSound}>
            SOUND: {isMuted ? 'OFF' : 'ON'}
          </button>
          <button type="button" className="btn-ghost" onClick={onMainMenu}>
            MAIN MENU
          </button>
        </div>
      </div>
    </div>
  );
}
