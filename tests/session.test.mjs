/**
 * Bug 5.1 — the Pay Worker must keep the session cookies Accounts rotates, and
 * must not treat a broken Accounts as "signed out".
 *
 * These tests replace `fetch` with a stub, so no network and no Miniflare are
 * involved: the module under test is `src/session.ts`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function loadSession() {
  const out = path.join(ROOT_DIR, ".tmp-session.mjs");
  await build({
    entryPoints: [path.join(ROOT_DIR, "src/session.ts")],
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: out,
    logLevel: "silent",
  });
  const mod = await import(`${pathToFileURL(out).href}?t=${Date.now()}`);
  fs.rmSync(out, { force: true });
  return mod;
}

const env = { AUTH_HUB_URL: "https://accounts.test" };

/** Builds a Response whose getSetCookie() returns the given cookies. */
function accountsResponse(status, body, cookies = []) {
  const response = new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
  Object.defineProperty(response.headers, "getSetCookie", { value: () => cookies });
  return response;
}

function stubFetch(handler) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return handler(String(url), init);
  };
  return calls;
}

test("no cookie and no bearer is unauthenticated without calling Accounts", async () => {
  const { resolveSession } = await loadSession();
  const calls = stubFetch(() => accountsResponse(200, { user: { id: "u1" } }));

  const result = await resolveSession(new Request("https://pay.test/api/v1/me"), env);
  assert.equal(result.status, "unauthenticated");
  assert.equal(calls.length, 0, "Accounts should not be called without credentials");
});

test("a signed-in user comes back with the rotated bansify cookies", async () => {
  const { resolveSession } = await loadSession();
  stubFetch(() =>
    accountsResponse(200, { user: { id: "u1", username: "alice", email: "alice@bansify.com" } }, [
      "bansify_at=new; Path=/; HttpOnly",
      "bansify_rt=newrefresh; Path=/; HttpOnly",
      "gothwad_sess_a=keep; Path=/",
      "theme=dark; Path=/",
    ])
  );

  const request = new Request("https://pay.test/api/v1/me", { headers: { cookie: "bansify_at=old" } });
  const result = await resolveSession(request, env);

  assert.equal(result.status, "ok");
  assert.equal(result.user.id, "u1");
  assert.equal(result.user.email, "alice@bansify.com");
  assert.deepEqual(result.setCookies, [
    "bansify_at=new; Path=/; HttpOnly",
    "bansify_rt=newrefresh; Path=/; HttpOnly",
    "gothwad_sess_a=keep; Path=/",
  ], "only bansify_/gothwad_ cookies may be forwarded");
});

test("a 5xx from Accounts is unavailable, never unauthenticated", async () => {
  const { resolveSession } = await loadSession();
  stubFetch(() => accountsResponse(503, { error: "down" }));

  const request = new Request("https://pay.test/api/v1/me", { headers: { cookie: "bansify_at=old" } });
  const result = await resolveSession(request, env);
  assert.equal(result.status, "unavailable");
});

test("a network failure is unavailable, never unauthenticated", async () => {
  const { resolveSession } = await loadSession();
  globalThis.fetch = async () => {
    throw new Error("ECONNRESET");
  };

  const request = new Request("https://pay.test/api/v1/me", { headers: { cookie: "bansify_at=old" } });
  const result = await resolveSession(request, env);
  assert.equal(result.status, "unavailable");
});

test("401 is unauthenticated and still forwards a clearing cookie", async () => {
  const { resolveSession } = await loadSession();
  stubFetch(() => accountsResponse(401, { error: "unauthenticated" }, ["bansify_at=; Max-Age=0; Path=/"]));

  const request = new Request("https://pay.test/api/v1/me", { headers: { cookie: "bansify_at=old" } });
  const result = await resolveSession(request, env);
  assert.equal(result.status, "unauthenticated");
  assert.deepEqual(result.setCookies, ["bansify_at=; Max-Age=0; Path=/"]);
});

test("the tab's account slot is forwarded as a header and a query parameter", async () => {
  const { resolveSession } = await loadSession();
  const calls = stubFetch(() => accountsResponse(200, { user: { id: "u2" } }));

  const request = new Request("https://pay.test/api/v1/me", {
    headers: { cookie: "bansify_at=old", "x-bansify-authuser": "3" },
  });
  const result = await resolveSession(request, env);

  assert.equal(result.status, "ok");
  assert.match(calls[0].url, /authuser=3/, "the slot must reach Accounts as a query parameter");
  assert.equal(calls[0].init.headers["x-bansify-authuser"], "3");
});

test("an out-of-range slot is ignored rather than forwarded", async () => {
  const { resolveSession } = await loadSession();
  const calls = stubFetch(() => accountsResponse(200, { user: { id: "u1" } }));

  const request = new Request("https://pay.test/api/v1/me?authuser=9", { headers: { cookie: "bansify_at=old" } });
  await resolveSession(request, env);
  assert.doesNotMatch(calls[0].url, /authuser=/, "slot 9 does not exist in the 0..4 contract");
});
