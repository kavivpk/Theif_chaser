import { MinimapRadar } from './MinimapRadar.jsx';

function HeroAvatar() {
  return (
    <svg viewBox="0 0 36 36" className="hud-avatar-svg" aria-hidden="true">
      <circle cx="18" cy="18" r="17" fill="#1e3a8a" />
      <circle cx="18" cy="20" r="8.5" fill="#ffcfa4" />
      <path d="M9.5 16c1.5-5.5 15.5-5.5 17 0z" fill="#2563eb" />
      <rect x="9" y="15.5" width="18" height="3" rx="1.5" fill="#fbbf24" />
      <circle cx="18" cy="12.5" r="1.7" fill="#fbbf24" />
      <circle cx="15" cy="20" r="1.2" fill="#0f172a" />
      <circle cx="21" cy="20" r="1.2" fill="#0f172a" />
    </svg>
  );
}

function ThiefAvatar({ accentHex = '#f8fafc', hatHex = '#111827' }) {
  return (
    <svg viewBox="0 0 36 36" className="hud-avatar-svg" aria-hidden="true">
      <circle cx="18" cy="18" r="17" fill={accentHex} opacity="0.92" />
      <circle cx="18" cy="20.5" r="8.2" fill="#f7c59f" />
      <path d="M9.5 16.5c1.5-6 15.5-6 17 0z" fill={hatHex} />
      <rect x="10.8" y="17.2" width="14.4" height="4.4" rx="2.2" fill="#0f172a" />
      <circle cx="14.8" cy="19.4" r="1.25" fill="#f8fafc" />
      <circle cx="21.2" cy="19.4" r="1.25" fill="#f8fafc" />
    </svg>
  );
}

function HeldItemIcon({ id, color = '#38bdf8' }) {
  if (id === 'ball') {
    return (
      <svg viewBox="0 0 20 20" className="hud-held-svg" aria-hidden="true">
        <circle cx="10" cy="10" r="7" fill={color} stroke="#ffffff" strokeWidth="1.5" />
        <path d="M5 10h10M10 3v14" stroke="#ffffff" strokeWidth="1.2" opacity="0.7" />
      </svg>
    );
  }
  if (id === 'stick') {
    return (
      <svg viewBox="0 0 20 20" className="hud-held-svg" aria-hidden="true">
        <rect
          x="3"
          y="8"
          width="14"
          height="4"
          rx="2"
          fill={color}
          transform="rotate(-25 10 10)"
        />
      </svg>
    );
  }
  if (id === 'brick') {
    return (
      <svg viewBox="0 0 20 20" className="hud-held-svg" aria-hidden="true">
        <rect x="3" y="6" width="14" height="8" rx="1.8" fill={color} />
        <line x1="3" y1="10" x2="17" y2="10" stroke="#fef2f2" strokeWidth="1.2" opacity="0.55" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" className="hud-held-svg" aria-hidden="true">
      <rect x="7" y="5" width="6" height="11" rx="2" fill={color} />
      <rect x="8.2" y="2.8" width="3.6" height="2.4" rx="1" fill="#ffffff" />
    </svg>
  );
}

function CoinIcon() {
  return (
    <svg viewBox="0 0 20 20" className="hud-reward-svg" aria-hidden="true">
      <circle cx="10" cy="10" r="8" fill="#fbbf24" stroke="#fef08a" strokeWidth="1.4" />
      <polygon points="10,5.5 12.2,10 10,14.5 7.8,10" fill="#b45309" />
    </svg>
  );
}

function DiamondIcon() {
  return (
    <svg viewBox="0 0 20 20" className="hud-reward-svg" aria-hidden="true">
      <polygon points="6,4 14,4 18,9 10,17 2,9" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.2" />
    </svg>
  );
}

export function HudOverlay({
  distance,
  coins = 0,
  diamonds = 0,
  playerHealth,
  thiefHealth,
  thiefInfo,
  radar,
  heldItem,
  healNotice,
  diamondNotice,
  caughtNotice,
  onPause,
  visible,
  showHint,
}) {
  const playerPct = Math.max(0, Math.min(100, Math.round(playerHealth)));
  const thiefMax = Math.max(1, thiefInfo?.maxHealth ?? 280);
  const thiefCurrent = Math.max(0, Math.round(thiefHealth));
  const thiefBarPct = Math.max(0, Math.min(100, (thiefHealth / thiefMax) * 100));

  const thiefNumberStr = String(thiefInfo?.number ?? 1).padStart(2, '0');
  const thiefTag = thiefInfo?.isEndless
    ? `Endless #${thiefNumberStr}`
    : `${thiefNumberStr} / ${thiefInfo?.total ?? 10}`;
  const thiefName = thiefInfo?.name ?? 'Classic Thief';

  const playerBarTone =
    playerPct > 55
      ? 'hud-bar-fill--good'
      : playerPct > 25
        ? 'hud-bar-fill--warn'
        : 'hud-bar-fill--danger';

  return (
    <div className={`hud-overlay ${visible ? '' : 'hud-overlay--hidden'}`}>
      <div className="hud-top">
        <div className="hud-top-left-col">
          <div className="hud-portrait-pill" aria-label={`Player health ${playerPct} percent`}>
            <div className="hud-avatar-ring hud-avatar-ring--hero">
              <HeroAvatar />
            </div>
            <div className="hud-slim-meta">
              <div className="hud-slim-row">
                <span className="hud-slim-label">HERO</span>
                <span className="hud-slim-val">{playerPct}%</span>
              </div>
              <div className="hud-slim-track">
                <div
                  className={`hud-bar-fill ${playerBarTone}`}
                  style={{ width: `${Math.max(0, Math.min(100, playerHealth))}%` }}
                />
              </div>
            </div>
          </div>

          <MinimapRadar radar={radar} />
        </div>

        <div className="hud-top-right">
          <div className="hud-top-right-primary">
            <div
              className="hud-portrait-pill hud-portrait-pill--thief"
              aria-label={`Thief ${thiefTag} ${thiefName} health ${thiefCurrent} of ${thiefMax}`}
            >
              <div className="hud-avatar-ring hud-avatar-ring--thief">
                <ThiefAvatar
                  accentHex={thiefInfo?.accentHex}
                  hatHex={thiefInfo?.hatHex}
                />
              </div>
              <div className="hud-slim-meta">
                <div className="hud-slim-row">
                  <span className="hud-thief-tag">{thiefTag}</span>
                  <span className="hud-slim-val">
                    {thiefCurrent}/{thiefMax}
                  </span>
                </div>
                <div className="hud-thief-name">{thiefName}</div>
                <div className="hud-slim-track">
                  <div
                    className="hud-bar-fill hud-bar-fill--thief"
                    style={{ width: `${thiefBarPct}%` }}
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              className="hud-pause-btn"
              onClick={onPause}
              onTouchStart={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              aria-label="Pause game"
              title="Pause (Space / Esc / P)"
            >
              <svg viewBox="0 0 24 24" className="hud-pause-svg" aria-hidden="true">
                <rect x="6.5" y="5" width="3.8" height="14" rx="1.4" fill="currentColor" />
                <rect x="13.7" y="5" width="3.8" height="14" rx="1.4" fill="currentColor" />
              </svg>
            </button>
          </div>

          <div className="hud-top-right-secondary">
            <div className="hud-rewards-pill" aria-label={`${coins} coins and ${diamonds} diamonds collected`}>
              <span className="hud-reward-item">
                <CoinIcon />
                <span className="hud-reward-val">{coins}</span>
              </span>
              {diamonds > 0 && (
                <span className="hud-reward-item hud-reward-item--diamond">
                  <DiamondIcon />
                  <span className="hud-reward-val">{diamonds}</span>
                </span>
              )}
            </div>

            <div className="hud-distance-pill" aria-label="Distance chased">
              <span className="hud-distance-value">{distance}</span>
              <span className="hud-distance-unit">m</span>
            </div>

            {heldItem && (
              <div
                className="hud-held-badge"
                aria-label={`Holding ${heldItem.name}, press Q or Z or double-tap to throw`}
              >
                <HeldItemIcon id={heldItem.id} color={heldItem.color} />
                <span className="hud-held-label">{heldItem.name.split(' ').pop()}</span>
                <kbd className="hud-held-key">Q</kbd>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="hud-toasts" aria-live="polite">
        {healNotice && (
          <div key={healNotice.key} className="hud-toast hud-toast--heal">
            +{healNotice.amount} HP
          </div>
        )}
        {diamondNotice && (
          <div key={diamondNotice.key} className="hud-toast hud-toast--diamond">
            +{diamondNotice.amount} RARE DIAMOND!
          </div>
        )}
        {caughtNotice && (
          <div key={caughtNotice.key} className="hud-toast hud-toast--caught">
            {caughtNotice.nextName
              ? `#${String(caughtNotice.caughtNumber ?? caughtNotice.count).padStart(2, '0')} ${caughtNotice.name} Caught! → #${String(caughtNotice.nextNumber).padStart(2, '0')} ${caughtNotice.nextName} grabbed the loot!`
              : `THIEF CAUGHT!${caughtNotice.name ? ` · ${caughtNotice.name}` : ''}`}
          </div>
        )}
      </div>

      <div className="hud-bottom">
        <div className={`hud-bottom-hint ${showHint ? '' : 'hud-bottom-hint--faded'}`}>
          Arrows / WASD or swipe · Q / Z or Double-tap throw · Space pause
        </div>
      </div>
    </div>
  );
}
