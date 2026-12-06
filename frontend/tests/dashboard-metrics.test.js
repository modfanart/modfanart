/**
 * Dashboard data helpers: time ranges, period deltas, chart bucketing, the
 * seller "to ship" rule, and the /licenses/issued normaliser (whose absence
 * crashed both Licensing pages with "licenses.map is not a function").
 *
 * Run: npm test  (from frontend/)
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import Module from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const FRONTEND = path.resolve(import.meta.dirname, '..');

function loadTypescript() {
  try {
    return require(path.join(FRONTEND, 'node_modules/typescript'));
  } catch {
    return require('typescript');
  }
}

// Transpile one TS file to CommonJS in a temp dir and require it, with
// selected imports stubbed.
function loadTs(rel, stubs = {}) {
  const ts = loadTypescript();
  const src = fs.readFileSync(path.join(FRONTEND, rel), 'utf8');
  const out = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-metrics-'));
  const file = path.join(dir, path.basename(rel).replace(/\.tsx?$/, '.js'));
  fs.writeFileSync(file, out);
  const realLoad = Module._load;
  Module._load = function (request) {
    if (request in stubs) return stubs[request];
    return realLoad.apply(this, arguments);
  };
  try {
    return require(file);
  } finally {
    Module._load = realLoad;
  }
}

let M;
let S;
let L;
before(() => {
  M = loadTs('lib/dashboard/metrics.ts');
  S = loadTs('lib/marketplace/seller-metrics.ts');
  L = loadTs('services/api/licenseApi.ts', {
    '@reduxjs/toolkit/query/react': {
      createApi: () => ({}),
      fetchBaseQuery: () => () => null,
    },
    '..': { API_BASE_URL: 'http://api' },
  });
});

// A fixed "now": Wednesday 10 Dec 2025, 15:00 local time.
const NOW = new Date(2025, 11, 10, 15, 0, 0);
const day = (y, m, d, h = 12) => new Date(y, m, d, h).toISOString();

describe('ranges', () => {
  it('7d starts six days before today at midnight, so today is the 7th day', () => {
    const s = M.rangeStart('7d', NOW);
    assert.equal(s.getDate(), 4);
    assert.equal(s.getHours(), 0);
  });

  it('all time has no start and includes anything dated', () => {
    assert.equal(M.rangeStart('all', NOW), null);
    assert.equal(M.inRange(day(2001, 0, 1), 'all', NOW), true);
    assert.equal(M.inRange(null, 'all', NOW), false);
    assert.equal(M.inRange('not a date', 'all', NOW), false);
  });

  it('previous window is the same length and ends where the range starts', () => {
    const start = M.rangeStart('30d', NOW);
    const prev = M.previousRange('30d', NOW);
    assert.equal(prev.end.getTime(), start.getTime());
    assert.equal(Math.round((prev.end - prev.start) / 86400000), 30);
    assert.equal(M.previousRange('all', NOW), null);
  });

  it('12m starts on the 1st of the month eleven months back', () => {
    const s = M.rangeStart('12m', NOW);
    assert.deepEqual([s.getFullYear(), s.getMonth(), s.getDate()], [2025, 0, 1]);
  });
});

describe('percentChange', () => {
  it('hides the badge when there is nothing to compare with', () => {
    assert.equal(M.percentChange(5, 0), null);
  });
  it('rounds the change', () => {
    assert.equal(M.percentChange(15, 10), 50);
    assert.equal(M.percentChange(5, 10), -50);
    assert.equal(M.percentChange(10, 10), 0);
  });
});

describe('bucketSeries', () => {
  it('7d gives seven daily buckets with zeros filled in', () => {
    const rows = [{ d: day(2025, 11, 10) }, { d: day(2025, 11, 10) }, { d: day(2025, 11, 5) }, { d: day(2025, 10, 1) }];
    const s = M.bucketSeries(rows, (r) => r.d, { n: () => 1 }, '7d', NOW);
    assert.equal(s.length, 7);
    assert.equal(s.at(-1).n, 2);
    assert.equal(s.find((p) => p.key === '2025-12-05').n, 1);
    assert.equal(s.reduce((t, p) => t + p.n, 0), 3, 'the November row is outside the range');
  });

  it('sums amounts per series independently', () => {
    const rows = [
      { d: day(2025, 11, 9), a: 1, b: 2.5 },
      { d: day(2025, 11, 9), a: 1, b: 4 },
    ];
    const s = M.bucketSeries(rows, (r) => r.d, { a: (r) => r.a, b: (r) => r.b }, '7d', NOW);
    const p = s.find((x) => x.key === '2025-12-09');
    assert.equal(p.a, 2);
    assert.equal(p.b, 6.5);
  });

  it('12m buckets by month', () => {
    const s = M.bucketSeries([{ d: day(2025, 5, 15) }], (r) => r.d, { n: () => 1 }, '12m', NOW);
    assert.equal(s.length, 12);
    assert.equal(s.find((p) => p.label === 'Jun').n, 1);
  });

  it('all time with no rows is empty, not a crash', () => {
    assert.deepEqual(M.bucketSeries([], (r) => r.d, { n: () => 1 }, 'all', NOW), []);
  });
});

describe('deadlines', () => {
  it('labels days left', () => {
    assert.equal(M.deadlineLabel(new Date(2025, 11, 10, 20), NOW), 'Closes today');
    assert.equal(M.deadlineLabel(new Date(2025, 11, 11, 14), NOW), 'Closes tomorrow');
    assert.equal(M.deadlineLabel(new Date(2025, 11, 20, 15), NOW), '10 days left');
    assert.equal(M.deadlineLabel(new Date(2025, 11, 1), NOW), 'Closed');
    assert.equal(M.deadlineLabel(null, NOW), 'No deadline');
  });
});

describe('seller metrics', () => {
  const item = (o) => ({ item_type: 'merch_variant', seller_id: 'me', unit_price_cents: 1000, quantity: 1, ...o });
  const order = (o) => ({ status: 'paid', items: [item()], fulfillments: [], ...o });

  it('a paid merch order with no shipment needs shipping', () => {
    assert.equal(S.needsShipping(order(), 'me'), true);
  });

  it('stops counting once this seller has shipped', () => {
    assert.equal(S.needsShipping(order({ fulfillments: [{ seller_id: 'me', status: 'shipped' }] }), 'me'), false);
  });

  it("another seller's shipment does not count as ours", () => {
    assert.equal(S.needsShipping(order({ fulfillments: [{ seller_id: 'other', status: 'shipped' }] }), 'me'), true);
  });

  it('licence-only orders and unpaid orders never need shipping', () => {
    assert.equal(S.needsShipping(order({ items: [item({ item_type: 'license' })] }), 'me'), false);
    assert.equal(S.needsShipping(order({ status: 'fulfilled' }), 'me'), false);
  });

  it("revenue counts only this seller's lines", () => {
    const o = order({ items: [item({ quantity: 2 }), item({ seller_id: 'other', unit_price_cents: 9999 })] });
    assert.equal(S.myRevenueCents(o, 'me'), 2000);
  });
});

describe('normalizeIssuedLicenses', () => {
  it('unwraps { issuedLicenses } into an array', () => {
    const rows = L.normalizeIssuedLicenses({ issuedLicenses: [{ id: 'l1' }] });
    assert.ok(Array.isArray(rows));
    assert.equal(rows.length, 1);
  });

  it('still accepts a bare array and survives garbage', () => {
    assert.equal(L.normalizeIssuedLicenses([{ id: 'l1' }]).length, 1);
    assert.deepEqual(L.normalizeIssuedLicenses(null), []);
  });

  it('builds the nested artwork / buyer objects the pages read', () => {
    const [r] = L.normalizeIssuedLicenses({
      issuedLicenses: [
        {
          id: 'l1',
          artwork_id: 'a1',
          artwork_title: 'Moon',
          artwork_thumbnail_url: 't.jpg',
          buyer_id: 'b1',
          buyer_username: 'acme',
          unit_price_cents: '2500',
        },
      ],
    });
    assert.deepEqual(r.artwork, { id: 'a1', title: 'Moon', thumbnail_url: 't.jpg' });
    assert.deepEqual(r.buyer, { id: 'b1', username: 'acme' });
    assert.equal(r.unit_price_cents, 2500);
  });
});
