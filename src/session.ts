/**
 * Bansify Accounts session resolution for the Pay Worker.
 *
 * Kept out of index.ts so it can be tested without Miniflare: the only input is a
 * Request and the only side effect is one fetch to Accounts.
 */
import type { Env } from './index';

export interface AccountsUser {
  id: string;
  email?: string;
  name?: string;
}

export type SessionResult =
  | { status: 'ok'; user: AccountsUser; setCookies: string[] }
  | { status: 'unauthenticated'; setCookies: string[] }
  | { status: 'unavailable' };

/** Only the cookies the Accounts origin owns are forwarded back to the browser. */
export function accountsCookies(upstream: Response | null): string[] {
  if (!upstream || typeof upstream.headers.getSetCookie !== 'function') return [];
  return upstream.headers
    .getSetCookie()
    .filter((cookie) => /^(?:bansify|gothwad)_[a-z_]+=/i.test(cookie.trim()));
}

/**
 * Resolves the caller through Accounts and keeps the rotated session cookies.
 *
 * A network failure or a 5xx from Accounts is NOT a signed-out user: it returns
 * `unavailable` so the route can answer 503 instead of bouncing a signed-in
 * person to the sign-in page.
 */
export async function resolveSession(request: Request, env: Env): Promise<SessionResult> {
  const authorization = request.headers.get('authorization');
  const cookie = request.headers.get('cookie');
  if (!authorization && !cookie) return { status: 'unauthenticated', setCookies: [] };

  const url = new URL(`${env.AUTH_HUB_URL}/api/auth/me`);
  // The tab's account slot decides which of the five signed-in accounts answers.
  const requested =
    request.headers.get('x-bansify-authuser') ??
    request.headers.get('x-gothwad-authuser') ??
    new URL(request.url).searchParams.get('authuser') ??
    '';
  if (/^[0-4]$/.test(requested.trim())) url.searchParams.set('authuser', requested.trim());

  const upstream = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      accept: 'application/json',
      ...(authorization ? { authorization } : {}),
      ...(cookie ? { cookie } : {}),
      ...(requested.trim() ? { 'x-bansify-authuser': requested.trim() } : {}),
    },
  }).catch(() => null);

  const setCookies = accountsCookies(upstream);
  if (!upstream) return { status: 'unavailable' };
  if (upstream.status === 401 || upstream.status === 403) return { status: 'unauthenticated', setCookies };
  if (!upstream.ok) return { status: 'unavailable' };

  const body = (await upstream.json().catch(() => null)) as
    | { user?: Record<string, unknown>; id?: string }
    | null;
  if (!body) return { status: 'unavailable' };

  const user = body.user ?? null;
  const id = user?.id ?? user?.userId ?? body.id;
  if (typeof id !== 'string' || !id) return { status: 'unauthenticated', setCookies };

  const first = typeof user?.first_name === 'string' ? user.first_name : '';
  const last = typeof user?.last_name === 'string' ? user.last_name : '';
  const username = typeof user?.username === 'string' ? user.username : '';
  return {
    status: 'ok',
    setCookies,
    user: {
      id,
      email: typeof user?.email === 'string' && user.email ? user.email : undefined,
      name: [first, last].filter(Boolean).join(' ') || username || undefined,
    },
  };
}
