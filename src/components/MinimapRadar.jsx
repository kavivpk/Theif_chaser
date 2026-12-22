export function MinimapRadar({ radar }) {
  const playerDot = radar?.playerDot ?? { x: 50, y: 58 };
  const thiefDot = radar?.thiefDot ?? { x: 50, y: 42 };
  const roadPathPoints = radar?.roadPathPoints || '50,74 50,16';
  const relDist = radar?.thiefDistanceMeters ?? 14;

  return (
    <div
      className="radar-wrap"
      aria-label={`Radar: thief ${relDist} meters ahead`}
    >
      <svg viewBox="0 0 100 100" className="radar-svg" aria-hidden="true">
        <defs>
          <clipPath id="radar-clip">
            <circle cx="50" cy="50" r="46" />
          </clipPath>
        </defs>

        <circle cx="50" cy="50" r="20" className="radar-ring" />
        <circle cx="50" cy="50" r="36" className="radar-ring" />
        <line x1="50" y1="8" x2="50" y2="92" className="radar-axis" />
        <line x1="8" y1="50" x2="92" y2="50" className="radar-axis" />

        <g clipPath="url(#radar-clip)">
          <polyline points={roadPathPoints} className="radar-road radar-road--edge" />
          <polyline points={roadPathPoints} className="radar-road radar-road--main" />
        </g>

        <circle
          cx={thiefDot.x}
          cy={thiefDot.y}
          r="6"
          className="radar-thief-pulse"
        />
        <circle cx={thiefDot.x} cy={thiefDot.y} r="3.8" className="radar-thief-dot" />

        <polygon
          points={`${playerDot.x},${playerDot.y - 7.8} ${playerDot.x - 4},${playerDot.y - 2} ${playerDot.x + 4},${playerDot.y - 2}`}
          className="radar-player-dir"
        />
        <circle cx={playerDot.x} cy={playerDot.y} r="4.1" className="radar-player-dot" />
      </svg>
      <span className="radar-dist">{relDist}m</span>
    </div>
  );
}
