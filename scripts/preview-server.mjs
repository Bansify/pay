/**
 * Minimal local dev/preview server for Bansify Pay.
 *
 * Runs the unmodified production Worker (`src/index.ts`), applies the real SQL
 * migrations (`migrations/*.sql`) to an in-memory SQLite D1 adapter, and serves
 * the unmodified static frontend from `web/` on port 3000.
 */

import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { build } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const WEB_DIR = path.join(ROOT, 'web');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function createD1Adapter(sqlite) {
  function normalizeParam(value) {
    if (value === undefined) return null;
    if (typeof value === 'boolean') return value ? 1 : 0;
    return value;
  }

  function isReadQuery(sql) {
    return /^\s*(SELECT|PRAGMA|WITH|EXPLAIN)\b/i.test(sql);
  }

  function makeStatement(sql, boundParams = []) {
    return {
      _sql: sql,
      _params: boundParams,
      bind(...params) {
        return makeStatement(sql, params.map(normalizeParam));
      },
      async all() {
        const results = sqlite.prepare(sql).all(...boundParams);
        return { results, success: true, meta: { changes: 0 } };
      },
      async first(colName) {
        const row = sqlite.prepare(sql).get(...boundParams);
        if (row === undefined) return null;
        if (typeof colName === 'string') return row[colName] ?? null;
        return row;
      },
      async run() {
        const info = sqlite.prepare(sql).run(...boundParams);
        return {
          results: [],
          success: true,
          meta: {
            changes: Number(info?.changes ?? 0),
            last_row_id: Number(info?.lastInsertRowid ?? 0),
          },
        };
      },
    };
  }

  return {
    prepare(sql) {
      return makeStatement(sql);
    },
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const outcomes = [];
        for (const item of statements) {
          const stmt = sqlite.prepare(item._sql);
          if (isReadQuery(item._sql)) {
            outcomes.push({ results: stmt.all(...item._params), success: true, meta: { changes: 0 } });
          } else {
            const info = stmt.run(...item._params);
            outcomes.push({
              results: [],
              success: true,
              meta: {
                changes: Number(info?.changes ?? 0),
                last_row_id: Number(info?.lastInsertRowid ?? 0),
              },
            });
          }
        }
        sqlite.exec('COMMIT');
        return outcomes;
      } catch (err) {
        try {
          sqlite.exec('ROLLBACK');
        } catch {
          // ignore rollback error
        }
        throw err;
      }
    },
  };
}

async function createDatabase() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  for (const relFile of ['migrations/0001_init.sql', 'migrations/0002_orders.sql', 'migrations/0003_unified_plus.sql']) {
    const raw = await readFile(path.join(ROOT, relFile), 'utf8');
    const cleaned = raw.replace(/^--.*$/gm, '');
    for (const statement of cleaned.split(';').map((s) => s.trim()).filter(Boolean)) {
      sqlite.exec(statement);
    }
  }

  return createD1Adapter(sqlite);
}

async function loadWorker() {
  const bundle = await build({
    entryPoints: [path.join(ROOT, 'src/index.ts')],
    bundle: true,
    format: 'esm',
    write: false,
    platform: 'browser',
  });
  const code = bundle.outputFiles[0].text;
  const mod = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  return mod.default;
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function start() {
  const worker = await loadWorker();
  const db = await createDatabase();

  const env = {
    DB: db,
    ENVIRONMENT: process.env.ENVIRONMENT || 'development',
    AUTH_HUB_URL: process.env.AUTH_HUB_URL || 'https://api.bansify.com',
    APP_DOMAIN: process.env.APP_DOMAIN || 'bansify.com',
    PROVIDER: process.env.PROVIDER,
    PAY_INTERNAL_TOKEN: process.env.PAY_INTERNAL_TOKEN,
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
  };

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
      const pathname = reqUrl.pathname;

      if (pathname.startsWith('/api/') || pathname === '/health') {
        const bodyBuf =
          req.method && !['GET', 'HEAD'].includes(req.method.toUpperCase())
            ? await readRequestBody(req)
            : undefined;

        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) {
          if (v === undefined) continue;
          headers.set(k, Array.isArray(v) ? v.join(', ') : v);
        }

        const workerRequest = new Request(`http://127.0.0.1:${PORT}${reqUrl.pathname}${reqUrl.search}`, {
          method: req.method,
          headers,
          body: bodyBuf && bodyBuf.length > 0 ? bodyBuf : undefined,
        });

        const workerResponse = await worker.fetch(workerRequest, env);
        const respBuf = Buffer.from(await workerResponse.arrayBuffer());

        const outHeaders = {};
        workerResponse.headers.forEach((value, key) => {
          if (key.toLowerCase() === 'content-length') return;
          outHeaders[key] = value;
        });

        res.writeHead(workerResponse.status, outHeaders);
        res.end(respBuf);
        return;
      }

      const safeRelPath = path.normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(WEB_DIR, safeRelPath);
      let fileStats = await stat(filePath).catch(() => null);
      if (!fileStats || fileStats.isDirectory()) {
        filePath = path.join(WEB_DIR, 'index.html');
        fileStats = await stat(filePath).catch(() => null);
      }

      if (!fileStats) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const content = await readFile(filePath);
      res.writeHead(200, { 'content-type': MIME_TYPES[ext] || 'application/octet-stream' });
      res.end(content);
    } catch (err) {
      console.error('[preview-server] Request error:', err);
      res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'server_error' }));
    }
  });

  server.listen(PORT, HOST, () => {
    console.log(`[bansify-pay] Local preview listening on http://${HOST}:${PORT}`);
  });
}

start().catch((err) => {
  console.error('[preview-server] Failed to start:', err);
  process.exit(1);
});
