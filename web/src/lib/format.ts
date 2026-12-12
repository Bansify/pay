import type { PriceItem, ProductItem, SealTone } from '../types';

export const ACCOUNTS_ORIGIN = 'https://accounts.bansify.com';

export function isBansifyOrigin(): boolean {
  if (typeof location === 'undefined') return false;
  return location.hostname === 'bansify.com' || location.hostname.endsWith('.bansify.com');
}

export function signinUrl(): string {
  return `${ACCOUNTS_ORIGIN}/signin?next=${encodeURIComponent(location.href)}`;
}

export function money(paise: number): string {
  const n = Number(paise);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: n % 100 ? 2 : 0,
  }).format(n / 100);
}

export function when(ms: number): string {
  return new Date(Number(ms)).toLocaleDateString('en-IN', { dateStyle: 'medium' });
}

export function monthsOf(intervalType: string, intervalCount = 1): number {
  const count = Math.max(1, Math.trunc(Number(intervalCount) || 1));
  if (intervalType === 'year') return count * 12;
  if (intervalType === 'month') return count;
  return 0;
}

export function durationTitle(intervalType: string, intervalCount = 1): string {
  const months = monthsOf(intervalType, intervalCount);
  if (months === 12) return '12 Months';
  if (months === 1) return '1 Month';
  if (months > 1) return `${months} Months`;
  return 'One-time';
}

export function durationShort(intervalType: string, intervalCount = 1): string {
  const months = monthsOf(intervalType, intervalCount);
  if (months === 12) return '/year';
  if (months === 1) return '/month';
  if (months > 1) return `/${months} months`;
  if (intervalType === 'once') return ' once';
  return '';
}

export function billingNote(intervalType: string, intervalCount = 1): string {
  const months = monthsOf(intervalType, intervalCount);
  if (months === 12) return 'Full year access · single payment';
  if (months === 1) return 'Flexible month-to-month access';
  if (months > 1) return `${months} months access · single payment`;
  return 'Single one-time payment';
}

export function getSortedPlusPrices(plusProduct: ProductItem | null): PriceItem[] {
  return [...(plusProduct?.prices || [])].sort(
    (a, b) => monthsOf(a.interval, a.intervalCount) - monthsOf(b.interval, b.intervalCount)
  );
}

interface EntitlementMeta {
  title: string;
  app: string;
  icon: string;
  tone: SealTone;
  format: (value: unknown) => string;
}

const ENTITLEMENT_INFO: Record<string, EntitlementMeta> = {
  'bansify.plus': {
    title: 'Bansify Plus membership',
    app: 'All Bansify apps',
    icon: 'auto_awesome',
    tone: 'peach',
    format: () => 'Active',
  },
  'accounts.verified_badge': {
    title: 'Verified blue badge',
    app: 'Bansify Accounts',
    icon: 'verified',
    tone: 'blue',
    format: () => 'Enabled',
  },
  'drive.storage.extra_gb': {
    title: 'Extra Drive storage',
    app: 'Bansify Drive',
    icon: 'cloud',
    tone: 'mint',
    format: v => `+${String(v)} GB`,
  },
};

export function describeEntitlement(key: string, value: unknown) {
  const info = ENTITLEMENT_INFO[key];
  if (info) {
    return {
      title: info.title,
      app: info.app,
      icon: info.icon,
      tone: info.tone,
      displayValue: info.format(value),
    };
  }
  return {
    title: key,
    app: 'Bansify service',
    icon: 'verified',
    tone: 'mint' as SealTone,
    displayValue: JSON.stringify(value),
  };
}

export interface ApiResult<T = Record<string, unknown>> {
  status: number;
  ok: boolean;
  body: T;
}

export async function api<T = Record<string, unknown>>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResult<T>> {
  try {
    const response = await fetch(path, {
      credentials: 'include',
      headers: { 'content-type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const body = (await response.json()) as T;
    return { status: response.status, ok: response.ok, body };
  } catch {
    return { status: 0, ok: false, body: { error: 'network_error' } as T };
  }
}

let razorpayLoader: Promise<void> | null = null;

export function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  if (!razorpayLoader) {
    razorpayLoader = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      const timer = window.setTimeout(() => {
        script.remove();
        reject(new Error('Checkout could not load. Check your connection and try again.'));
      }, 20000);
      script.onload = () => {
        window.clearTimeout(timer);
        if (window.Razorpay) resolve();
        else reject(new Error('Checkout could not start. Please try again.'));
      };
      script.onerror = () => {
        window.clearTimeout(timer);
        script.remove();
        reject(new Error('Checkout could not load. Check your connection and try again.'));
      };
      document.head.append(script);
    }).catch(error => {
      razorpayLoader = null;
      throw error;
    });
  }
  return razorpayLoader;
}
