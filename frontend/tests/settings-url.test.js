/**
 * /settings URL scheme (lib/settings-url.ts) and the redirects that moved
 * orders and addresses into Settings.
 *
 * Run: npm test  (from frontend/)
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const FRONTEND = path.resolve(import.meta.dirname, '..');

let S;
before(() => {
  let ts;
  try {
    ts = require(path.join(FRONTEND, 'node_modules/typescript'));
  } catch {
    ts = require('typescript');
  }
  const out = ts.transpileModule(fs.readFileSync(path.join(FRONTEND, 'lib/settings-url.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'settings-url-')), 'settings-url.js');
  fs.writeFileSync(file, out);
  S = require(file);
});

const q = (s) => new URLSearchParams(s);
const parse = (s) => {
  const { section, value } = S.parseSettingsQuery(q(s));
  return { section, value };
};

describe('parseSettingsQuery', () => {
  it('bare /settings is the profile', () => {
    assert.deepEqual(parse(''), { section: 'profile', value: null });
  });

  it('bare keys select a section', () => {
    assert.deepEqual(parse('orders'), { section: 'orders', value: null });
    assert.deepEqual(parse('addresses'), { section: 'addresses', value: null });
    assert.deepEqual(parse('notifications'), { section: 'notifications', value: null });
  });

  it('?orders= with an empty value (how redirects serialise it) is the list', () => {
    assert.deepEqual(parse('orders='), { section: 'orders', value: null });
  });

  it('a value deep-links into the section', () => {
    assert.deepEqual(parse('orders=abc-123'), { section: 'orders', value: 'abc-123' });
    assert.deepEqual(parse('addresses=new'), { section: 'addresses', value: 'new' });
  });

  it('accepts singular aliases and the old ?tab=', () => {
    assert.equal(parse('address').section, 'addresses');
    assert.equal(parse('order=1').section, 'orders');
    assert.equal(parse('tab=notifications').section, 'notifications');
  });

  it('ignores unrelated params', () => {
    assert.deepEqual(parse('utm_source=mail&orders'), { section: 'orders', value: null });
    assert.deepEqual(parse('foo=bar'), { section: 'profile', value: null });
  });
});

describe('settingsHref', () => {
  it('builds canonical links', () => {
    assert.equal(S.settingsHref('profile'), '/settings');
    assert.equal(S.settingsHref('orders'), '/settings?orders');
    assert.equal(S.settingsHref('orders', 'a b'), '/settings?orders=a%20b');
    assert.equal(S.settingsHref('addresses', 'new'), '/settings?addresses=new');
  });

  it('round-trips through the parser', () => {
    for (const [section, value] of [['orders', 'x1'], ['addresses', 'new'], ['account', null]]) {
      const href = S.settingsHref(section, value);
      assert.deepEqual(parse(href.split('?')[1] ?? ''), { section, value });
    }
  });
});

describe('needsCanonicalRewrite', () => {
  const needs = (s) => S.needsCanonicalRewrite(q(s), S.parseSettingsQuery(q(s)));
  it('rewrites aliases and ?tab=', () => {
    assert.equal(needs('address'), true);
    assert.equal(needs('tab=orders'), true);
    assert.equal(needs('profile'), true);
  });
  it('leaves canonical URLs alone', () => {
    assert.equal(needs(''), false);
    assert.equal(needs('orders'), false);
    assert.equal(needs('orders=abc'), false);
    assert.equal(needs('addresses=new'), false);
  });
});

describe('redirects into Settings', () => {
  let redirects;
  before(async () => {
    redirects = await (await import(path.join(FRONTEND, 'next.config.js'))).default.redirects();
  });
  const to = (source) => redirects.find((r) => r.source === source)?.destination;

  it('old order and address pages land on the matching section', () => {
    assert.equal(to('/marketplace/orders'), '/settings?orders');
    assert.equal(to('/marketplace/orders/:id'), '/settings?orders=:id');
    assert.equal(to('/marketplace/addresses'), '/settings?addresses');
    assert.equal(to('/orders'), '/settings?orders');
    assert.equal(to('/notifications'), '/settings?notifications');
  });

  it('the old page files are gone, so nothing shadows the redirects', () => {
    for (const p of ['marketplace/orders', 'marketplace/addresses', 'orders']) {
      assert.equal(fs.existsSync(path.join(FRONTEND, 'app/(storefront)', p)), false, p);
    }
  });
});
