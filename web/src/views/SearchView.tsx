import { useEffect, useMemo, useRef, useState } from 'react';
import type { SealTone } from '../types';

type SearchCategory = 'all' | 'plans' | 'benefits' | 'account' | 'settings';

interface SearchEntry {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  icon: string;
  tone: SealTone;
  category: Exclude<SearchCategory, 'all'>;
  keywords: string;
}

const SEARCH_ENTRIES: SearchEntry[] = [
  {
    id: 'plans-plus',
    title: 'Bansify Plus',
    subtitle: 'One membership for every Bansify app - starting at ₹29',
    href: '#/plans',
    icon: 'workspace_premium',
    tone: 'peach',
    category: 'plans',
    keywords: 'plans pricing plus membership buy upgrade unified ecosystem',
  },
  {
    id: 'plan-1m',
    title: '1 Month - ₹29',
    subtitle: 'Flexible month-to-month Bansify Plus access',
    href: '#/plans',
    icon: 'calendar_today',
    tone: 'blue',
    category: 'plans',
    keywords: '29 monthly 1 month duration price plan',
  },
  {
    id: 'plan-3m',
    title: '3 Months - ₹79',
    subtitle: '₹26.33/mo effective · Save ₹8 over monthly',
    href: '#/plans',
    icon: 'date_range',
    tone: 'mint',
    category: 'plans',
    keywords: '79 3 months quarterly duration price save plan',
  },
  {
    id: 'plan-12m',
    title: '12 Months - ₹249',
    subtitle: 'Best value · ₹20.75/mo effective · Save ₹99',
    href: '#/plans',
    icon: 'workspace_premium',
    tone: 'peach',
    category: 'plans',
    keywords: '249 annual yearly 12 months best value save plan',
  },
  {
    id: 'benefit-badge',
    title: 'Verified blue badge & Plus ring',
    subtitle: 'Blue tick and animated profile ring across Bansify Accounts',
    href: '#/plans',
    icon: 'verified',
    tone: 'blue',
    category: 'benefits',
    keywords: 'verified blue tick badge ring profile accounts avatar preview',
  },
  {
    id: 'benefit-drive',
    title: 'Drive +100 GB extra storage',
    subtitle: 'Extra cloud space synced directly to Bansify Drive and Mail',
    href: '#/plans',
    icon: 'cloud',
    tone: 'mint',
    category: 'benefits',
    keywords: 'drive storage 100gb cloud space mail quota backup',
  },
  {
    id: 'account-subs',
    title: 'Subscriptions',
    subtitle: 'Active membership status and expiry date',
    href: '#/account',
    icon: 'subscriptions',
    tone: 'purple',
    category: 'account',
    keywords: 'subscriptions membership active expiry renew account',
  },
  {
    id: 'account-benefits',
    title: 'Unlocked benefits',
    subtitle: 'See live perks synced to Drive and Accounts',
    href: '#/benefits',
    icon: 'verified_user',
    tone: 'mint',
    category: 'benefits',
    keywords: 'benefits entitlements perks unlocked live status',
  },
  {
    id: 'account-billing',
    title: 'Billing & invoices',
    subtitle: 'Payment methods and captured Razorpay receipts',
    href: '#/billing',
    icon: 'receipt_long',
    tone: 'cyan',
    category: 'account',
    keywords: 'billing invoices payments receipts razorpay history upi card netbanking',
  },
  {
    id: 'settings-theme',
    title: 'Theme & accent color',
    subtitle: 'Dark, Light, System theme and highlight colors',
    href: '#/settings',
    icon: 'palette',
    tone: 'blue',
    category: 'settings',
    keywords: 'settings theme dark light system accent color appearance indigo emerald rose',
  },
  {
    id: 'settings-icons',
    title: 'Icons & badge shape',
    subtitle: 'Switch between Scalloped, Rounded, Circle and Outlined or Filled',
    href: '#/settings',
    icon: 'interests',
    tone: 'purple',
    category: 'settings',
    keywords: 'settings icons badge shape scalloped seal squircle circle outlined filled',
  },
  {
    id: 'settings-display',
    title: 'Display & motion',
    subtitle: 'Text size, reduce animations and compact desktop sidebar',
    href: '#/settings',
    icon: 'tune',
    tone: 'cyan',
    category: 'settings',
    keywords: 'settings display motion animations text size sidebar rail reset',
  },
];

const CATEGORIES: Array<{ id: SearchCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'plans', label: 'Plans' },
  { id: 'benefits', label: 'Benefits' },
  { id: 'account', label: 'Account' },
  { id: 'settings', label: 'Settings' },
];

interface SearchViewProps {
  onNavigate: (hash: string) => void;
  onClose: () => void;
  freeOffer?: boolean;
}

export function SearchView({ onNavigate, onClose, freeOffer = false }: SearchViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SearchCategory>('all');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const results = useMemo(() => {
    const entries = freeOffer
      ? SEARCH_ENTRIES.map(item => {
          if (item.id === 'plans-plus') return { ...item, subtitle: 'FREE for everyone during early launch' };
          if (item.id === 'plan-1m') return { ...item, title: '1 Month - FREE (was ₹29)', subtitle: 'Early launch offer · No payment required' };
          if (item.id === 'plan-3m') return { ...item, title: '3 Months - FREE (was ₹79)', subtitle: 'Early launch offer · No payment required' };
          if (item.id === 'plan-12m') return { ...item, title: '12 Months - ₹249 (Not in free offer)', subtitle: 'Coming soon - launches with paid checkout' };
          if (item.id === 'account-billing') return { ...item, subtitle: 'Free launch offer status and receipts' };
          return item;
        })
      : SEARCH_ENTRIES;
    const q = query.trim().toLowerCase();
    return entries.filter(item => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.includes(q)
      );
    });
  }, [query, category, freeOffer]);

  return (
    <div className="search-page-stack">
      <div className="search-page-bar">
        <span className="material-symbols-outlined search-page-icon" aria-hidden="true">search</span>
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search plans, benefits, billing or settings…"
          aria-label="Search Bansify Pay"
        />
        {query && (
          <button
            type="button"
            className="search-clear-btn"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        )}
      </div>

      <div className="filter-group" role="tablist" aria-label="Filter search results">
        {CATEGORIES.map(cat => (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={category === cat.id}
            className={`filter-tab ${category === cat.id ? 'active' : ''}`}
            onClick={() => setCategory(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className="panel search-page-panel">
        {results.length ? (
          results.map(item => (
            <button
              key={item.id}
              type="button"
              className="search-result-item"
              onClick={() => onNavigate(item.href)}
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
          <div className="search-empty">
            No matching results for &ldquo;{query.trim()}&rdquo;.
          </div>
        )}
      </div>
    </div>
  );
}
