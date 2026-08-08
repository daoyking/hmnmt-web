// backend/tests/db.test.mjs
// Unit tests for the data-layer helpers in backend/db.js
// Run from the backend directory: `node --test`
import { test } from 'node:test';
import assert from 'node:assert/strict';
import db from '../db.js';

const { hashPassword, verifyPassword, create, get, update, remove, list, getOne, init } = db;

// `db.js` builds its column whitelist inside `init()` (which server.js calls at
// boot). Importing the module alone does NOT run it, so we initialize once here
// to populate TABLE_COLUMNS used by create()/update(). init() is idempotent.
init();

// ---------------------------------------------------------------------------
// Password hashing / verification (security-critical)
// ---------------------------------------------------------------------------
test('hashPassword returns a scrypt$ prefixed string', () => {
  const h = hashPassword('secret123');
  assert.match(h, /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);
});

test('verifyPassword accepts the correct password (roundtrip)', () => {
  const h = hashPassword('MyP@ssw0rd');
  assert.equal(verifyPassword('MyP@ssw0rd', h), true);
});

test('verifyPassword rejects a wrong password', () => {
  const h = hashPassword('MyP@ssw0rd');
  assert.equal(verifyPassword('wrong-password', h), false);
});

test('verifyPassword rejects malformed / non-scrypt stored hashes', () => {
  assert.equal(verifyPassword('anything', 'not-a-scrypt-hash'), false);
  assert.equal(verifyPassword('anything', 'scrypt$onlytwo$parts'), false);
});

test('verifyPassword safely handles null / undefined inputs', () => {
  assert.equal(verifyPassword(null, null), false);
  assert.equal(verifyPassword('x', undefined), false);
  assert.equal(verifyPassword(undefined, 'scrypt$a$b'), false);
});

test('verifyPassword is salt-sensitive (same pw, different hash)', () => {
  const a = hashPassword('same');
  const b = hashPassword('same');
  assert.notEqual(a, b); // random salt -> different stored hash
  assert.equal(verifyPassword('same', a), true);
  assert.equal(verifyPassword('same', b), true);
});

// ---------------------------------------------------------------------------
// CRUD helpers + column whitelist (prevents arbitrary-column injection)
// ---------------------------------------------------------------------------
test('list("products") returns a non-empty array', () => {
  const rows = list('products');
  assert.ok(Array.isArray(rows));
  assert.ok(rows.length >= 150, `expected >=150 seeded products, got ${rows.length}`);
});

test('get returns undefined for a non-existent id', () => {
  assert.equal(get('products', 9_999_999), undefined);
});

test('create / get / update / remove honours the column whitelist and cleans up', () => {
  const marker = '__qa_smoke_row__';
  let createdId = null;
  try {
    // A bogus (non-whitelisted) column must be silently dropped, not error out.
    createdId = create('products', {
      category: 'QA',
      name: marker,
      injected_col: 'should-be-ignored',
    });
    assert.ok(createdId > 0, 'create should return a positive row id');

    const row = get('products', createdId);
    assert.equal(row.name, marker);
    assert.equal(row.category, 'QA');
    assert.equal(row.injected_col, undefined, 'non-whitelisted column must not be stored');

    // update only the allowed field
    const changes = update('products', createdId, { category: 'QA2' });
    assert.equal(changes, 1);
    assert.equal(get('products', createdId).category, 'QA2');

    // update with only disallowed columns is a no-op (0 changes)
    assert.equal(update('products', createdId, { ghost: 1 }), 0);
  } finally {
    if (createdId) {
      const removed = remove('products', createdId);
      assert.equal(removed, 1, 'cleanup: row should be removable');
      assert.equal(get('products', createdId), undefined, 'cleanup: row should be gone');
    }
  }
});

test('create throws when no valid (whitelisted) field is supplied', () => {
  assert.throws(() => create('products', { not_a_column: 1 }));
});

test('getOne returns a single object for singleton tables', () => {
  const settings = getOne('site_settings');
  assert.ok(settings && typeof settings === 'object');
  assert.equal(settings.id, 1);
});
