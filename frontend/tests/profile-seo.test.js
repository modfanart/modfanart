/**
 * Public profile URLs and SEO helpers (/artist/<username>, /brand/<slug>).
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

function loadTs(rel) {
  let ts;
  try {
    ts = require(path.join(FRONTEND, 'node_modules/typescript'));
  } catch {
    ts = require('typescript');
  }
  const out = ts.transpileModule(fs.readFileSync(path.join(FRONTEND, rel), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'profile-seo-')), path.basename(rel).replace(/\.ts$/, '.js'));
  fs.writeFileSync(file, out);
  return require(file);
}

let links;
let seo;
before(() => {
  links = loadTs('lib/links.ts');
  seo = loadTs('lib/seo/site.ts');
});

describe('profile URLs', () => {
  it('artists live at /artist/<lowercase username>', () => {
    assert.equal(links.artistHref('Dhruv_Art'), '/artist/dhruv_art');
    assert.equal(links.artistHref('  mixed.Case '), '/artist/mixed.case');
  });

  it('encodes anything unsafe in a path segment', () => {
    assert.equal(links.artistHref('a/b?c'), '/artist/a%2Fb%3Fc');
  });

  it('brands live at /brand/<slug>, falling back to the id', () => {
    assert.equal(links.brandHref({ slug: 'marvel' }), '/brand/marvel');
    assert.equal(links.brandHref({ slug: null, id: 'abc' }), '/brand/abc');
    assert.equal(links.brandHref('dc'), '/brand/dc');
  });
});

describe('next.config redirects', () => {
  let redirects;
  before(async () => {
    redirects = await (await import(path.join(FRONTEND, 'next.config.js'))).default.redirects();
  });

  it('/u/<username> moves permanently to /artist/<username>', () => {
    const r = redirects.find((x) => x.source === '/u/:username');
    assert.equal(r.destination, '/artist/:username');
    assert.equal(r.permanent, true);
  });

  it('no redirect captures the bare /artist/<username> profile', () => {
    // Every /artist/... rule must need at least one more segment.
    for (const r of redirects.filter((x) => x.source.startsWith('/artist/'))) {
      const segs = r.source.split('/').filter(Boolean);
      assert.ok(segs.length >= 3, `${r.source} would swallow /artist/<username>`);
      assert.ok(!/^:\w+\*$/.test(segs[2]), `${r.source} matches zero extra segments`);
    }
  });
});

describe('SEO helpers', () => {
  it('meta descriptions are cleaned and cut at a word boundary', () => {
    assert.equal(seo.metaDescription('  <b>Hello</b>\n world  '), 'Hello world');
    const long = 'word '.repeat(60);
    const d = seo.metaDescription(long, 50);
    assert.ok(d.length <= 50, d);
    assert.ok(d.endsWith('…'));
    assert.ok(!/\s…$/.test(d));
  });

  it('JSON-LD cannot break out of its script tag', () => {
    const out = seo.jsonLd({ bio: '</script><script>alert(1)</script>' });
    assert.ok(!out.includes('</script>'));
    assert.deepEqual(JSON.parse(out), { bio: '</script><script>alert(1)</script>' });
  });

  it('only http(s) URLs are accepted for links and sameAs', () => {
    assert.equal(seo.safeUrl('https://x.com/a'), 'https://x.com/a');
    assert.equal(seo.safeUrl('javascript:alert(1)'), null);
    assert.equal(seo.safeUrl(undefined), null);
  });

  it('display name falls back to the username', () => {
    assert.equal(seo.artistDisplayName({ username: 'dhruv', profile: { display_name: ' Dhruv S ' } }), 'Dhruv S');
    assert.equal(seo.artistDisplayName({ username: 'dhruv', profile: {} }), 'dhruv');
  });
});
