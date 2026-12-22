// Draws the home screen icons from the ticket mark: node scripts/build-icons.mjs
import {chromium} from '@playwright/test';
const d = 'M4 2h32a2 2 0 0 1 2 2v5.500a4.500 4.500 0 0 0 0 9V24a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5.500a4.500 4.500 0 0 0 0-9V4a2 2 0 0 1 2-2zM25.500 17A7 7 0 1 1 19 7a5.600 5.600 0 0 0 6.500 10z';
const b = await chromium.launch(), p = await b.newPage();
for (const s of [180, 192, 512]) {
  await p.setViewportSize({width: s, height: s});
  // The ticket stays inside the middle 80%, so a phone may round or crop the edges.
  await p.setContent(`<body style="margin:0;background:#1b1130"><svg style="display:block" width="${s}" height="${s}" viewBox="0 0 100 100"><g transform="translate(50 50) rotate(-9) scale(1.680) translate(-20 -14)"><path fill="#ffb938" fill-rule="evenodd" d="${d}"/></g></svg>`);
  await p.screenshot({path: `site/icon-${s}.png`});
}
await b.close();
