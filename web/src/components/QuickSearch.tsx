import { useEffect, useMemo, useRef, useState } from 'react';
import type { SealTone } from '../types';

interface SearchEntry {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  icon: string;
  tone: SealTone;
  keywords: string;
}

const SEARCH_ENTRIES: SearchEntry[] = [
  {
    id: 'home',
    title: 'Home',
    subtitle: 'Overview, Bansify Plus plans and profile preview',
    href: '#/',
    icon: 'home',
    tone: 'blue',
    keywords: 'home overview start dashboard preview ring badge',
  },
  {
    id: 'plans',
    title: 'Bansify Plus plans',
    subtitle: '1 Month ₹29 · 3 Months ₹79 · 12 Months ₹249',
    href: '#/plans',
    icon: 'workspace_premium',
    tone: 'peach',
    keywords: 'plans pricing plus 29 79 249 month year annual duration membership buy upgrade',
  },
  {
    id: 'badge',
    title: 'Verified blue badge',
    subtitle: 'Blue tick & animated Plus ring across Bansify Accounts',
    href: '#/plans',
    icon: 'verified',
    tone: 'blue',
    keywords: 'verified blue tick badge ring profile accounts',
  },
  {
    id: 'drive',
    title: 'Drive +100 GB storage',
    subtitle: 'Extra cloud storage included with Bansify Plus',
    href: '#/plans',
    icon: 'cloud',
    tone: 'mint',
    keywords: 'drive storage 100gb cloud space mail quota',
  },
  {
    id: 'account',
    title: 'Subscriptions',
    subtitle: 'Active membership status and expiry date',
    href: '#/account',
    icon: 'subscriptions',
    tone: 'purple',
    keywords: 'subscriptions membership active expiry renew account',
  },
  {
    id: 'benefits',
    title: 'Unlocked benefits',
    subtitle: 'Live entitlements synced across Bansify apps',
    href: '#/benefits',
    icon: 'verified_user',
    tone: 'mint',
    keywords: 'benefits entitlements perks unlocked active',
  },
  {
    id: 'billing',
    title: 'Billing & invoices',
    subtitle: 'Payment methods and captured Razorpay receipts',
    href: '#/billing',
    icon: 'receipt_long',
    tone: 'cyan',
    keywords: 'billing invoices payments receipts razorpay history upi card',
  },
  {
    id: 'settings',
    title: 'Settings',
    subtitle: 'Theme, accent color, badge shape and icon style',
    href: '#/settings',
    icon: 'settings',
    tone: 'blue',
    keywords: 'settings theme dark light system accent color icon badge shape animation text size',
  },
];

interface QuickSearchProps {
  open: boolean;
  onClose: () => void;
  onSelect: (href: string) => void;
}

export function QuickSearch({ open, onClose, onSelect }: QuickSearchProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SEARCH_ENTRIES;
    return SEARCH_ENTRIES.filter(
      item =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.includes(q)
    );
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="search-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Search Bansify Pay"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="search-dialog">
        <div className="search-input-row">
          <span className="material-symbols-outlined" aria-hidden="true">search</span>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search plans, benefits, billing or settings…"
            aria-label="Search Bansify Pay"
          />
          <button
            type="button"
            className="icon-circle search-close-btn"
            aria-label="Close search"
            onClick={onClose}
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="search-results">
          {results.length ? (
            results.map(item => (
              <button
                key={item.id}
                type="button"
                className="search-result-item"
                onClick={() => {
                  onSelect(item.href);
                  onClose();
                }}
              >
                <span className={`seal seal-${item.tone} seal-sm`} aria-hidden="true">
                  <span className="material-symbols-outlined">{item.icon}</span>
                </span>
                <span className="search-result-text">
                  <strong>{item.title}</strong>
                  <span>{item.subtitle}</span>
                </span>
                <span className="material-symbols-outlined search-result-arrow" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            ))
          ) : (
            <div className="search-empty">No matching pages or benefits found.</div>
          )}
        </div>
      </div>
    </div>
  );
}
