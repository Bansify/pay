import { useState } from 'react';
import type { BansifySession, PreviewCompareMode } from '../types';

interface LiveProfilePreviewProps {
  session: BansifySession;
}

const COMPARE_MODES: Array<{ id: PreviewCompareMode; label: string }> = [
  { id: 'both', label: 'Side-by-side' },
  { id: 'free', label: 'Free' },
  { id: 'plus', label: 'Bansify Plus' },
];

export function LiveProfilePreview({ session }: LiveProfilePreviewProps) {
  const [customName, setCustomName] = useState('');
  const [mode, setMode] = useState<PreviewCompareMode>('both');

  const user = session.user;
  const typed = customName.trim();
  const sessionName = user
    ? [user.first_name, user.last_name].filter(Boolean).join(' ') || user.name || user.username || ''
    : '';
  const name = typed || sessionName || 'Your Name';
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 20) || 'you';
  const handle = typed
    ? `${slug}@bansify.com`
    : (user && (user.email || (user.username ? `@${user.username}` : ''))) || 'you@bansify.com';
  const initial = name.slice(0, 1).toUpperCase() || 'B';
  const rawAvatar = !typed && user ? (user.avatar_url || user.avatar || user.picture || '') : '';
  const avatarUrl = typeof rawAvatar === 'string' && /^https:\/\//i.test(rawAvatar) ? rawAvatar : '';

  const single = mode !== 'both';
  const showFree = mode === 'both' || mode === 'free';
  const showPlus = mode === 'both' || mode === 'plus';

  const avatarCore = avatarUrl ? (
    <div className="preview-avatar-core">
      <img src={avatarUrl} alt={name} referrerPolicy="no-referrer" />
    </div>
  ) : (
    <div className="preview-avatar-core" aria-hidden="true">
      {initial}
    </div>
  );

  return (
    <>
      <div className="section-bar">
        <div>
          <h2>Live preview of your profile</h2>
          <p className="muted">
            Compare how your profile looks on Free vs Bansify Plus with the avatar ring and verified blue badge.
          </p>
        </div>
      </div>

      <div className="preview-controls">
        <label className="preview-name-input" aria-label="Preview your name">
          <span className="material-symbols-outlined" aria-hidden="true">person</span>
          <input
            type="text"
            maxLength={32}
            autoComplete="off"
            placeholder="Try with your name…"
            value={customName}
            onChange={e => setCustomName(e.target.value)}
          />
        </label>

        <div className="filter-group" role="group" aria-label="Comparison view">
          {COMPARE_MODES.map(item => (
            <button
              key={item.id}
              type="button"
              className={`filter-tab ${mode === item.id ? 'active' : ''}`}
              aria-pressed={mode === item.id}
              onClick={() => setMode(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className={`profile-compare-grid ${single ? 'single-mode' : ''}`}>
        {showFree && (
          <article className="mock-profile-card">
            <div className="mock-profile-label">
              <span>Before · Free account</span>
              <span>Standard</span>
            </div>
            <div className="mock-profile-main">
              <div className="preview-avatar-wrap">{avatarCore}</div>
              <div className="mock-profile-identity">
                <div className="mock-profile-name-row">
                  <span className="mock-profile-name">{name}</span>
                </div>
                <div className="mock-profile-handle">{handle}</div>
              </div>
            </div>
            <div className="quota-box">
              <div className="quota-head">
                <span>Bansify Drive storage</span>
                <strong>Base free quota</strong>
              </div>
              <div className="quota-track" aria-hidden="true">
                <div className="quota-fill" style={{ width: '24%' }} />
              </div>
            </div>
            <div className="mock-profile-foot">Plain avatar · No verified blue badge</div>
          </article>
        )}

        {showPlus && (
          <article className="mock-profile-card is-plus">
            <div className="mock-profile-label">
              <strong>After · Bansify Plus</strong>
              <span>Verified · Ring active</span>
            </div>
            <div className="mock-profile-main">
              <div className="preview-avatar-wrap">
                <span className="plus-ring" aria-hidden="true" />
                {avatarCore}
              </div>
              <div className="mock-profile-identity">
                <div className="mock-profile-name-row">
                  <span className="mock-profile-name">{name}</span>
                  <span
                    className="material-symbols-outlined verified-tick"
                    title="Verified Bansify account"
                    aria-label="Verified"
                  >
                    verified
                  </span>
                </div>
                <div className="mock-profile-handle">{handle} · Bansify Plus</div>
              </div>
            </div>
            <div className="quota-box">
              <div className="quota-head">
                <span>Bansify Drive storage</span>
                <strong>+100 GB unlocked</strong>
              </div>
              <div className="quota-track" aria-hidden="true">
                <div className="quota-fill" style={{ width: '92%' }} />
              </div>
            </div>
            <div className="mock-profile-foot">
              Animated Plus ring &amp; blue tick across Accounts, Mail &amp; Drive
            </div>
          </article>
        )}
      </div>
    </>
  );
}
