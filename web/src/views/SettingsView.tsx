import { useState } from 'react';
import type {
  AccentColor,
  AppPreferences,
  IconStyle,
  MotionMode,
  SealShape,
  TextSize,
  ThemeMode,
} from '../types';
import { ACCOUNTS_ORIGIN } from '../lib/format';
import { DEFAULT_PREFERENCES } from '../lib/preferences';

interface SettingsViewProps {
  prefs: AppPreferences;
  railCollapsed: boolean;
  onUpdatePrefs: (patch: Partial<AppPreferences>) => void;
  onResetPrefs: () => void;
  onSetRailCollapsed: (collapsed: boolean) => void;
}

const THEME_OPTIONS: Array<{ id: ThemeMode; label: string; desc: string; icon: string }> = [
  { id: 'dark', label: 'Dark', desc: 'Deep indigo night surface', icon: 'dark_mode' },
  { id: 'light', label: 'Light', desc: 'Soft crisp daylight look', icon: 'light_mode' },
  { id: 'system', label: 'System', desc: 'Follow device setting', icon: 'contrast' },
];

const ACCENT_OPTIONS: Array<{ id: AccentColor; label: string; swatch: string }> = [
  { id: 'indigo', label: 'Indigo', swatch: '#4B46C8' },
  { id: 'blue', label: 'Ocean', swatch: '#1D6FD6' },
  { id: 'emerald', label: 'Emerald', swatch: '#1A7F5A' },
  { id: 'rose', label: 'Rose', swatch: '#B8326A' },
];

const SHAPE_OPTIONS: Array<{ id: SealShape; label: string; desc: string }> = [
  { id: 'seal', label: 'Scalloped', desc: 'Classic Bansify seal' },
  { id: 'squircle', label: 'Rounded', desc: 'Soft square badge' },
  { id: 'circle', label: 'Circle', desc: 'Clean round badge' },
];

const ICON_STYLE_OPTIONS: Array<{ id: IconStyle; label: string; desc: string; fill: number }> = [
  { id: 'outlined', label: 'Outlined', desc: 'Light crisp strokes', fill: 0 },
  { id: 'filled', label: 'Filled', desc: 'Bold solid icons', fill: 1 },
];

const TEXT_SIZE_OPTIONS: Array<{ id: TextSize; label: string }> = [
  { id: 'default', label: 'Default' },
  { id: 'large', label: 'Larger' },
];

export function SettingsView({
  prefs,
  railCollapsed,
  onUpdatePrefs,
  onResetPrefs,
  onSetRailCollapsed,
}: SettingsViewProps) {
  const [resetNote, setResetNote] = useState(false);

  const isDefault =
    prefs.theme === DEFAULT_PREFERENCES.theme &&
    prefs.accent === DEFAULT_PREFERENCES.accent &&
    prefs.sealShape === DEFAULT_PREFERENCES.sealShape &&
    prefs.iconStyle === DEFAULT_PREFERENCES.iconStyle &&
    prefs.motion === DEFAULT_PREFERENCES.motion &&
    prefs.textSize === DEFAULT_PREFERENCES.textSize &&
    !railCollapsed;

  function handleReset() {
    onResetPrefs();
    onSetRailCollapsed(false);
    setResetNote(true);
    window.setTimeout(() => setResetNote(false), 2600);
  }

  return (
    <div className="settings-stack">
      <section className="featured-card settings-preview-card" aria-label="Live appearance preview">
        <div className="featured-body">
          <div className="featured-top">
            <span className="seal seal-blue seal-md" aria-hidden="true">
              <span className="material-symbols-outlined">palette</span>
            </span>
            <div>
              <h2>Live appearance preview</h2>
              <p className="muted">Changes apply immediately across Bansify Pay and stay saved on this device.</p>
            </div>
          </div>
          <div className="settings-preview-row" aria-hidden="true">
            <span className="seal seal-primary seal-sm">
              <span className="material-symbols-outlined">home</span>
            </span>
            <span className="seal seal-peach seal-sm">
              <span className="material-symbols-outlined">workspace_premium</span>
            </span>
            <span className="seal seal-mint seal-sm">
              <span className="material-symbols-outlined">verified</span>
            </span>
            <span className="seal seal-purple seal-sm">
              <span className="material-symbols-outlined">subscriptions</span>
            </span>
            <span className="seal seal-cyan seal-sm">
              <span className="material-symbols-outlined">receipt_long</span>
            </span>
          </div>
        </div>
      </section>

      <section className="panel settings-group">
        <div className="settings-group-head">
          <h2>Appearance</h2>
          <p className="muted">Choose your preferred theme and highlight color.</p>
        </div>

        <div className="settings-field">
          <div className="settings-label">Theme</div>
          <div className="settings-choice-grid settings-choice-3" role="radiogroup" aria-label="Color theme">
            {THEME_OPTIONS.map(opt => {
              const selected = prefs.theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`settings-option-card ${selected ? 'is-selected' : ''}`}
                  onClick={() => onUpdatePrefs({ theme: opt.id })}
                >
                  <span className="seal seal-surface seal-sm" aria-hidden="true">
                    <span className="material-symbols-outlined">{opt.icon}</span>
                  </span>
                  <span className="settings-option-text">
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="settings-field">
          <div className="settings-label">Accent color</div>
          <div className="accent-swatch-row" role="radiogroup" aria-label="Accent color">
            {ACCENT_OPTIONS.map(opt => {
              const selected = prefs.accent === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`accent-swatch-btn ${selected ? 'is-selected' : ''}`}
                  onClick={() => onUpdatePrefs({ accent: opt.id })}
                >
                  <span
                    className="accent-dot"
                    style={{ background: opt.swatch }}
                    aria-hidden="true"
                  >
                    {selected && <span className="material-symbols-outlined">check</span>}
                  </span>
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="panel settings-group">
        <div className="settings-group-head">
          <h2>Icons &amp; badges</h2>
          <p className="muted">Customize badge shapes and icon weight used everywhere in the app.</p>
        </div>

        <div className="settings-field">
          <div className="settings-label">Badge shape</div>
          <div className="settings-choice-grid settings-choice-3" role="radiogroup" aria-label="Badge shape">
            {SHAPE_OPTIONS.map(opt => {
              const selected = prefs.sealShape === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`settings-option-card ${selected ? 'is-selected' : ''}`}
                  onClick={() => onUpdatePrefs({ sealShape: opt.id })}
                >
                  <span className={`seal seal-blue seal-sm preview-shape-${opt.id}`} aria-hidden="true">
                    <span className="material-symbols-outlined">workspace_premium</span>
                  </span>
                  <span className="settings-option-text">
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="settings-field">
          <div className="settings-label">Icon style</div>
          <div className="settings-choice-grid settings-choice-2" role="radiogroup" aria-label="Icon style">
            {ICON_STYLE_OPTIONS.map(opt => {
              const selected = prefs.iconStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`settings-option-card ${selected ? 'is-selected' : ''}`}
                  onClick={() => onUpdatePrefs({ iconStyle: opt.id })}
                >
                  <span className="seal seal-purple seal-sm" aria-hidden="true">
                    <span
                      className="material-symbols-outlined"
                      style={{ fontVariationSettings: `'FILL' ${opt.fill}, 'wght' 500, 'GRAD' 0, 'opsz' 24` }}
                    >
                      settings
                    </span>
                  </span>
                  <span className="settings-option-text">
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="panel settings-group">
        <div className="settings-group-head">
          <h2>Display &amp; motion</h2>
          <p className="muted">Adjust readability, sidebar layout and animations.</p>
        </div>

        <div className="list-row">
          <div className="list-row-left">
            <span className="seal seal-cyan seal-sm" aria-hidden="true">
              <span className="material-symbols-outlined">format_size</span>
            </span>
            <div>
              <div className="list-row-title">Text size</div>
              <div className="list-row-meta">Slightly larger text for easier reading on mobile.</div>
            </div>
          </div>
          <div className="filter-group" role="group" aria-label="Text size">
            {TEXT_SIZE_OPTIONS.map(opt => (
              <button
                key={opt.id}
                type="button"
                className={`filter-tab ${prefs.textSize === opt.id ? 'active' : ''}`}
                aria-pressed={prefs.textSize === opt.id}
                onClick={() => onUpdatePrefs({ textSize: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="list-row">
          <div className="list-row-left">
            <span className="seal seal-peach seal-sm" aria-hidden="true">
              <span className="material-symbols-outlined">animation</span>
            </span>
            <div>
              <div className="list-row-title">Reduce animations</div>
              <div className="list-row-meta">Pauses the spinning Plus ring and speeds up transitions.</div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.motion === 'reduced'}
            aria-label="Reduce animations"
            className={`m3-switch ${prefs.motion === 'reduced' ? 'is-on' : ''}`}
            onClick={() => {
              const next: MotionMode = prefs.motion === 'reduced' ? 'full' : 'reduced';
              onUpdatePrefs({ motion: next });
            }}
          >
            <span className="m3-switch-thumb" />
          </button>
        </div>

        <div className="list-row">
          <div className="list-row-left">
            <span className="seal seal-mint seal-sm" aria-hidden="true">
              <span className="material-symbols-outlined">view_sidebar</span>
            </span>
            <div>
              <div className="list-row-title">Compact desktop sidebar</div>
              <div className="list-row-meta">Show icon rail only on wider screens.</div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={railCollapsed}
            aria-label="Compact desktop sidebar"
            className={`m3-switch ${railCollapsed ? 'is-on' : ''}`}
            onClick={() => onSetRailCollapsed(!railCollapsed)}
          >
            <span className="m3-switch-thumb" />
          </button>
        </div>
      </section>

      <section className="panel settings-group">
        <div className="settings-group-head">
          <h2>Account &amp; preferences</h2>
          <p className="muted">Settings are stored locally on this device and never affect your billing.</p>
        </div>

        <div className="list-row">
          <div className="list-row-left">
            <span className="seal seal-blue seal-sm" aria-hidden="true">
              <span className="material-symbols-outlined">manage_accounts</span>
            </span>
            <div>
              <div className="list-row-title">Bansify Account</div>
              <div className="list-row-meta">Profile, password, security and connected devices.</div>
            </div>
          </div>
          <a className="tonal-btn" href={ACCOUNTS_ORIGIN} target="_blank" rel="noopener noreferrer">
            Open
          </a>
        </div>

        <div className="list-row">
          <div className="list-row-left">
            <span className="seal seal-rose seal-sm" aria-hidden="true">
              <span className="material-symbols-outlined">restart_alt</span>
            </span>
            <div>
              <div className="list-row-title">Reset appearance</div>
              <div className="list-row-meta">
                {resetNote
                  ? 'All display settings restored to defaults.'
                  : 'Restore default dark theme, indigo accent and scalloped seals.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="tonal-btn"
            disabled={isDefault}
            onClick={handleReset}
          >
            Reset
          </button>
        </div>
      </section>
    </div>
  );
}
