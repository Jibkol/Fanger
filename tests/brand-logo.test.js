import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, access} from 'node:fs/promises';
test('brand logo (ball with F speech bubble) ships as PNG with icons and manifest', async () => {
  for (const f of ['fanger-logo.png', 'favicon.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png']) await access(`public/${f}`);
  const png = await readFile('public/fanger-logo.png');
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  const manifest = JSON.parse(await readFile('public/manifest.webmanifest', 'utf8'));
  assert.equal(manifest.icons[0].src, '/icon-192.png');
  assert.match(await readFile('index.html', 'utf8'), /favicon\.png/);
});
test('primary product views reference the brand mark', async () => {
  for (const file of ['src/App.jsx', 'src/dashboard/Dashboard.jsx', 'src/fixtures/Fixtures.jsx', 'src/owner/OwnerPortal.jsx', 'src/trust/TrustCentre.jsx']) assert.match(await readFile(file, 'utf8'), /\/fanger-logo\.png/);
});
