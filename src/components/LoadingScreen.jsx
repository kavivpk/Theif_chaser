export function LoadingScreen({ progress, statusText, isDone }) {
  return (
    <div
      className={`loading-screen ${isDone ? 'loading-screen--done' : ''}`}
      aria-hidden={isDone}
    >
      <div className="loading-card">
        <h1 className="loading-title">THIEF CHASE 3D</h1>
        <p className="loading-subtitle">Preparing the single winding city chase.</p>
        <div
          className="loading-bar-track"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="loading-bar-fill" style={{ width: `${progress}%` }} />
        </div>
        <div className="loading-status">{statusText}</div>
      </div>
    </div>
  );
}
