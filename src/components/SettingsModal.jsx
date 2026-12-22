import { useState } from 'react';

const QUALITY_LEVELS = [
  { id: 'low', label: 'Low', hint: '1x · Flat' },
  { id: 'medium', label: 'Medium', hint: 'Balanced' },
  { id: 'high', label: 'High', hint: 'Crisp Shadows' },
];

export function SettingsModal({
  settings,
  bestScore,
  onUpdateSettings,
  onResetBestScore,
  onClose,
}) {
  const [resetConfirmed, setResetConfirmed] = useState(false);

  const handleResetClick = () => {
    onResetBestScore();
    setResetConfirmed(true);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <div className="modal-card">
        <div className="modal-head">
          <h2 id="settings-title" className="modal-title">
            SETTINGS
          </h2>
          <p className="modal-subtitle modal-subtitle--tight">
            Audio balance, rendering quality, and swipe speed.
          </p>
        </div>

        <div className="settings-list">
          <label className="setting-row">
            <div className="setting-header">
              <span>Music Volume</span>
              <span className="setting-val">
                {Math.round(settings.musicVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.musicVolume}
              onChange={(e) =>
                onUpdateSettings({ musicVolume: Number(e.target.value) })
              }
              className="setting-slider"
            />
          </label>

          <label className="setting-row">
            <div className="setting-header">
              <span>SFX Volume</span>
              <span className="setting-val">
                {Math.round(settings.sfxVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.sfxVolume}
              onChange={(e) =>
                onUpdateSettings({ sfxVolume: Number(e.target.value) })
              }
              className="setting-slider"
            />
          </label>

          <label className="setting-row">
            <div className="setting-header">
              <span>Control Sensitivity</span>
              <span className="setting-val">
                {settings.controlSensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min="0.6"
              max="1.6"
              step="0.1"
              value={settings.controlSensitivity}
              onChange={(e) =>
                onUpdateSettings({ controlSensitivity: Number(e.target.value) })
              }
              className="setting-slider"
            />
          </label>

          <div className="setting-row">
            <div className="setting-header">
              <span>Graphics Quality</span>
            </div>
            <div className="quality-group" role="group" aria-label="Graphics quality">
              {QUALITY_LEVELS.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  className={`quality-btn ${
                    settings.graphicsQuality === q.id ? 'quality-btn--active' : ''
                  }`}
                  onClick={() => onUpdateSettings({ graphicsQuality: q.id })}
                >
                  <span className="quality-btn-label">{q.label}</span>
                  <span className="quality-btn-hint">{q.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="settings-footer-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onUpdateSettings({ muted: !settings.muted })}
            >
              MASTER SOUND: {settings.muted ? 'MUTED' : 'ON'}
            </button>

            <button
              type="button"
              className="btn-danger-outline"
              onClick={handleResetClick}
              disabled={bestScore === 0 && resetConfirmed}
            >
              {resetConfirmed || bestScore === 0
                ? 'BEST SCORE RESET (0)'
                : `RESET BEST SCORE (${bestScore})`}
            </button>
          </div>
        </div>

        <button type="button" className="btn-primary" onClick={onClose}>
          DONE
        </button>
      </div>
    </div>
  );
}
