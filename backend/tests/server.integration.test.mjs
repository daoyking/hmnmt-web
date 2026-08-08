// backend/tests/server.integration.test.mjs
// Integration test: boots the real backend (server.js) on an isolated port and
// exercises the public API contract the product-center frontend depends on.
// Run from the backend directory: `node --test`
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = path.resolve(__dirname, '..');
const PORT = 4123;
const BASE = `http://localhost:${PORT}`;

function startServer() {
  const child = spawn('node', ['server.js'], {
    cwd: BACKEND_DIR,
    env: {
      ...process.env,
      PORT: String(PORT),
      JWT_SECRET: 'qa-integration-secret',
      ADMIN_USERNAME: 'admin',
      ADMIN_PASSWORD: 'admin123456',
      CORS_ORIGIN: `http://localhost:${PORT}`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr.on('data', (d) => {
    // surface unexpected startup errors during debugging
    const s = d.toString();
    if (s.toLowerCase().includes('error')) process.stderr.write('[server] ' + s);
  });
  return child;
}

async function waitForHealth(timeoutMs = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) {
        const j = await r.json();
        if (j.ok === true) return true;
      }
    } catch {
      /* not up yet */
    }
    await new Promise((res) => setTimeout(res, 250));
  }
  return false;
}

test('backend API contract', async (t) => {
  const server = startServer();
  t.after(() => {
    try {
      server.kill('SIGKILL');
    } catch {
      /* ignore */
    }
  });

  const up = await waitForHealth();
  assert.ok(up, `backend did not become healthy on port ${PORT} within timeout`);

  // --- health ---
  const health = await (await fetch(`${BASE}/api/health`)).json();
  assert.equal(health.ok, true);
  assert.ok(typeof health.time === 'string');

  // --- products list (frontend grid renders this) ---
  const products = await (await fetch(`${BASE}/api/products`)).json();
  assert.ok(Array.isArray(products), '/api/products should return an array');
  assert.ok(products.length >= 150, `expected >=150 products, got ${products.length}`);
  // every product should carry an id + name so the card grid can render
  for (const p of products.slice(0, 20)) {
    assert.ok(typeof p.id === 'number' && p.id > 0, 'product.id must be a positive number');
    assert.ok(typeof p.name === 'string' && p.name.length > 0, 'product.name must be non-empty');
  }

  // --- aggregate site/full (drives the whole product center) ---
  const full = await (await fetch(`${BASE}/api/site/full`)).json();
  assert.ok(Array.isArray(full.products), 'site/full.products must be an array');
  assert.ok(full.settings && full.settings.id === 1, 'site/full.settings present');
  assert.ok(Array.isArray(full.banners), 'site/full.banners must be an array');

  // --- auth: login with default admin, wrong password rejected ---
  const okLogin = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin123456' }),
  });
  assert.equal(okLogin.status, 200, 'login with default admin should succeed');
  const loginBody = await okLogin.json();
  assert.ok(typeof loginBody.token === 'string' && loginBody.token.split('.').length === 3, 'JWT returned');

  const badLogin = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'wrong' }),
  });
  assert.equal(badLogin.status, 401, 'wrong password must be rejected with 401');

  // --- protected route requires a token ---
  const noToken = await fetch(`${BASE}/api/messages`);
  assert.equal(noToken.status, 401, 'protected route without token must return 401');
});
