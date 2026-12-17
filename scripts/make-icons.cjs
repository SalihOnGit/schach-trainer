// Erzeugt die App-Icons als PNG (einmalig, mit Playwright).
const { chromium } = require('playwright');
const path = require('path');
const out = path.join(__dirname, '..', 'public', 'icons');
const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b93f0"/><stop offset="1" stop-color="#1c62c4"/></linearGradient></defs>
  <rect width="512" height="512" fill="url(#g)"/>
  <text x="256" y="${pad ? 345 : 375}" font-size="${pad ? 250 : 330}" text-anchor="middle" fill="#fff" font-family="DejaVu Sans, sans-serif">♞</text>
</svg>`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [name, size, pad] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['apple-touch-icon.png', 180, false], ['icon-maskable-512.png', 512, true]]) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0">${svg(pad).replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
    await p.screenshot({ path: path.join(out, name) });
  }
  await b.close();
  console.log('Icons erstellt');
})();
