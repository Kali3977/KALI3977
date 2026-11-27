import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_CANONICAL_ORIGIN,
  buildAbsoluteAssetUrl,
  resolveCanonicalBaseUrl,
  rewriteHtmlSeoUrls,
} from './seo';

test('SEO: canonical URL resolution validates APP_URL and builds absolute asset URLs', () => {
  assert.equal(resolveCanonicalBaseUrl(undefined), DEFAULT_CANONICAL_ORIGIN);
  assert.equal(resolveCanonicalBaseUrl('MY_APP_URL'), DEFAULT_CANONICAL_ORIGIN);
  assert.equal(resolveCanonicalBaseUrl('not-a-url'), DEFAULT_CANONICAL_ORIGIN);
  assert.equal(resolveCanonicalBaseUrl('https://kali3977.org/'), 'https://kali3977.org');
  assert.equal(
    buildAbsoluteAssetUrl('https://kali3977.org/', '/og-image.png'),
    'https://kali3977.org/og-image.png',
  );
});

test('SEO: index.html includes canonical link, absolute Open Graph URLs, and KALI3977 branding', () => {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.match(html, /<title>KALI3977 — Zero to Advanced Cybersecurity Learning &amp; Competition Platform<\/title>/);
  assert.match(html, new RegExp(`<link rel="canonical" href="${DEFAULT_CANONICAL_ORIGIN}/"\\s*/>`));
  assert.match(html, new RegExp(`<meta property="og:url" content="${DEFAULT_CANONICAL_ORIGIN}/"\\s*/>`));
  assert.match(html, new RegExp(`<meta property="og:image" content="${DEFAULT_CANONICAL_ORIGIN}/og-image\\.png"\\s*/>`));
  assert.match(html, new RegExp(`<meta name="twitter:image" content="${DEFAULT_CANONICAL_ORIGIN}/og-image\\.png"\\s*/>`));

  const rewritten = rewriteHtmlSeoUrls(html, 'https://kali3977.org');
  assert.match(rewritten, /<link rel="canonical" href="https:\/\/kali3977\.org\/"\s*\/>/);
  assert.match(rewritten, /<meta property="og:image" content="https:\/\/kali3977\.org\/og-image\.png"\s*\/>/);
});
