export interface PriceItem {
  id: string;
  amountPaise: number;
  currency: string;
  interval: 'month' | 'year' | 'once' | string;
  intervalCount?: number;
}

export interface ProductItem {
  id: string;
  code: string;
  name: string;
  description?: string;
  kind?: string;
  prices: PriceItem[];
}

export interface SubscriptionItem {
  id: string;
  productId: string;
  productCode?: string;
  productName?: string;
  status: string;
  currentPeriodEnd?: number | null;
}

export interface PaymentItem {
  id: string;
  amountPaise: number;
  status: string;
  createdAt: number;
  providerPaymentId?: string;
}

export interface BansifyUser {
  id?: string;
  first_name?: string;
  last_name?: string;
  name?: string;
  username?: string;
  email?: string;
  avatar_url?: string;
  avatar?: string;
  picture?: string;
}

export interface BansifySession {
  authenticated: boolean;
  user: BansifyUser | null;
  authuser?: number;
}

export interface RazorpayCheckoutPayload {
  keyId: string;
  razorpayOrderId: string;
  amountPaise: number;
  currency: string;
  name: string;
  description: string;
  prefill?: Record<string, string>;
  notes?: Record<string, string>;
  priceId?: string;
}

export interface ProductsApiResponse {
  products?: ProductItem[];
  provider?: string;
  freeOffer?: boolean;
  freeOfferMaxMonths?: number;
}

export interface CheckoutApiResponse {
  ok?: boolean;
  provider?: string;
  freeOffer?: boolean;
  alreadyActive?: boolean;
  alreadyPaid?: boolean;
  checkout?: RazorpayCheckoutPayload;
  checkoutUrl?: string;
  order?: { id: string };
  error?: string;
}

export type NavKey = 'home' | 'plans' | 'account' | 'benefits' | 'billing' | 'settings' | 'search';

export type SealTone = 'blue' | 'purple' | 'mint' | 'peach' | 'cyan' | 'rose' | 'primary' | 'surface';

export interface PageHeaderConfig {
  icon: string;
  tone: SealTone;
  title: string;
  subtitle: string;
}

export type PreviewCompareMode = 'both' | 'free' | 'plus';

export type ThemeMode = 'dark' | 'light' | 'system';
export type AccentColor = 'indigo' | 'blue' | 'emerald' | 'rose';
export type SealShape = 'seal' | 'squircle' | 'circle';
export type IconStyle = 'outlined' | 'filled';
export type MotionMode = 'full' | 'reduced';
export type TextSize = 'default' | 'large';

export interface AppPreferences {
  theme: ThemeMode;
  accent: AccentColor;
  sealShape: SealShape;
  iconStyle: IconStyle;
  motion: MotionMode;
  textSize: TextSize;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (response: { error?: { description?: string } }) => void) => void;
    };
  }
}
