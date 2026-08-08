// frontend/tests/i18n.test.mjs
// Unit tests for the i18n helpers (frontend/src/i18n/index.js)
// Run from the frontend directory: `node --test`
//
// NOTE: the module touches `localStorage` at import time, so we polyfill a
// minimal localStorage before importing it dynamically.
import { test } from 'node:test';
import assert from 'node:assert/strict';

// --- minimal browser global polyfills (node has none) ---
const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => {
    store[k] = String(v);
  },
  removeItem: (k) => {
    delete store[k];
  },
};

const { t, pick, tSpecValue, setLocale } = await import('../src/i18n/index.js');

test('t() returns the English copy by default (default locale is en)', () => {
  setLocale('en');
  assert.equal(t('viewDetails'), 'View Details');
  assert.equal(t('requestSample'), 'Sample Application');
});

test('t() returns Chinese copy after switching to zh', () => {
  setLocale('zh');
  assert.equal(t('viewDetails'), '查看详情');
  assert.equal(t('requestSample'), '申请样品');
});

test('t() falls back to the key for unknown keys', () => {
  setLocale('en');
  assert.equal(t('someUnknownKeyXYZ'), 'someUnknownKeyXYZ');
});

test('pick() prefers the English field in en mode', () => {
  setLocale('en');
  const obj = { name: '环氧树脂', name_en: 'Epoxy Resin' };
  assert.equal(pick(obj, 'name', 'name_en'), 'Epoxy Resin');
});

test('pick() prefers the Chinese field in zh mode', () => {
  setLocale('zh');
  const obj = { name: '环氧树脂', name_en: 'Epoxy Resin' };
  assert.equal(pick(obj, 'name', 'name_en'), '环氧树脂');
});

test('pick() falls back to the other language when one is missing', () => {
  setLocale('en');
  assert.equal(pick({ name: 'Only Chinese' }, 'name', 'name_en'), 'Only Chinese');
  setLocale('zh');
  assert.equal(pick({ name_en: 'Only English' }, 'name', 'name_en'), 'Only English');
});

test('pick() returns empty string for null/undefined object', () => {
  setLocale('en');
  assert.equal(pick(null, 'name', 'name_en'), '');
  assert.equal(pick(undefined, 'name', 'name_en'), '');
});

test('tSpecValue() translates known Chinese spec values to English in en mode', () => {
  setLocale('en');
  assert.equal(tSpecValue('液体'), 'Liquid');
  assert.equal(tSpecValue('固体'), 'Solid');
});

test('tSpecValue() passes unknown values through unchanged', () => {
  setLocale('en');
  assert.equal(tSpecValue('SomeCustomValue'), 'SomeCustomValue');
});
