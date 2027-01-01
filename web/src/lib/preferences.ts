import type {
  AccentColor,
  AppPreferences,
  IconStyle,
  MotionMode,
  SealShape,
  TextSize,
  ThemeMode,
} from '../types';

export const PREF_STORAGE_KEYS = {
  theme: 'bansify-pay-theme',
  accent: 'bansify-pay-accent',
  sealShape: 'bansify-pay-seal-shape',
  iconStyle: 'bansify-pay-icon-style',
  motion: 'bansify-pay-motion',
  textSize: 'bansify-pay-text-size',
  rail: 'bansify-pay-rail',
} as const;

export const DEFAULT_PREFERENCES: AppPreferences = {
  theme: 'dark',
  accent: 'indigo',
  sealShape: 'seal',
  iconStyle: 'outlined',
  motion: 'full',
  textSize: 'default',
};

const VALID_THEME = new Set<ThemeMode>(['dark', 'light', 'system']);
const VALID_ACCENT = new Set<AccentColor>(['indigo', 'blue', 'emerald', 'rose']);
const VALID_SHAPE = new Set<SealShape>(['seal', 'squircle', 'circle']);
const VALID_ICON = new Set<IconStyle>(['outlined', 'filled']);
const VALID_MOTION = new Set<MotionMode>(['full', 'reduced']);
const VALID_TEXT = new Set<TextSize>(['default', 'large']);

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore storage restrictions
  }
}

export function loadPreferences(): AppPreferences {
  const theme = safeGet(PREF_STORAGE_KEYS.theme) as ThemeMode | null;
  const accent = safeGet(PREF_STORAGE_KEYS.accent) as AccentColor | null;
  const sealShape = safeGet(PREF_STORAGE_KEYS.sealShape) as SealShape | null;
  const iconStyle = safeGet(PREF_STORAGE_KEYS.iconStyle) as IconStyle | null;
  const motion = safeGet(PREF_STORAGE_KEYS.motion) as MotionMode | null;
  const textSize = safeGet(PREF_STORAGE_KEYS.textSize) as TextSize | null;

  return {
    theme: theme && VALID_THEME.has(theme) ? theme : DEFAULT_PREFERENCES.theme,
    accent: accent && VALID_ACCENT.has(accent) ? accent : DEFAULT_PREFERENCES.accent,
    sealShape: sealShape && VALID_SHAPE.has(sealShape) ? sealShape : DEFAULT_PREFERENCES.sealShape,
    iconStyle: iconStyle && VALID_ICON.has(iconStyle) ? iconStyle : DEFAULT_PREFERENCES.iconStyle,
    motion: motion && VALID_MOTION.has(motion) ? motion : DEFAULT_PREFERENCES.motion,
    textSize: textSize && VALID_TEXT.has(textSize) ? textSize : DEFAULT_PREFERENCES.textSize,
  };
}

export function savePreferences(prefs: AppPreferences): void {
  safeSet(PREF_STORAGE_KEYS.theme, prefs.theme);
  safeSet(PREF_STORAGE_KEYS.accent, prefs.accent);
  safeSet(PREF_STORAGE_KEYS.sealShape, prefs.sealShape);
  safeSet(PREF_STORAGE_KEYS.iconStyle, prefs.iconStyle);
  safeSet(PREF_STORAGE_KEYS.motion, prefs.motion);
  safeSet(PREF_STORAGE_KEYS.textSize, prefs.textSize);
}

export function resolveTheme(theme: ThemeMode): 'dark' | 'light' {
  if (theme === 'light') return 'light';
  if (theme === 'dark') return 'dark';
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches) {
    return 'light';
  }
  return 'dark';
}

export function applyPreferences(prefs: AppPreferences): void {
  const root = document.documentElement;
  const resolved = resolveTheme(prefs.theme);

  root.setAttribute('data-theme', resolved);
  root.setAttribute('data-accent', prefs.accent);
  root.setAttribute('data-seal-shape', prefs.sealShape);
  root.setAttribute('data-icon-style', prefs.iconStyle);
  root.setAttribute('data-motion', prefs.motion);
  root.setAttribute('data-text-size', prefs.textSize);

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'light' ? '#F7F5FA' : '#121118');
}
