import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the whole page is not a live region (screen readers would re-read everything on each change)', () => {
  const main = /<main[^>]*>/.exec(html)[0];
  assert.doesNotMatch(main, /aria-live/);
  assert.match(html, /class="loading"[^>]*role="status"|role="status"[^>]*class="loading"/);
});

test('no analytics or tracking scripts', () => {
  assert.doesNotMatch(html, /googletagmanager|google-analytics|gtag\(/);
});
