// The trailer's own theater, against a pretend YouTube that speaks like the real one (checked against it on 2026-12-29).
import {expect, test, type Page} from '@playwright/test';
const SITE = process.env.LIVE ?? process.env.APP ?? 'http://localhost:8799/';
const PLAYER = `<body style="background:#345"><script>let s=3,t=0,m=false,cc='en',on=false;const out=(event,info)=>on&&parent.postMessage(JSON.stringify({event,info,channel:'widget',id:1}),'*'),all=()=>out('infoDelivery',{playerState:s,currentTime:t,duration:120,muted:m});window.did=[];
addEventListener('message',e=>{const d=JSON.parse(e.data);if(d.event==='listening'){on=true;out('initialDelivery',{duration:120});out('onReady',null);out('apiInfoDelivery',{captions:{tracklist:[{languageCode:'de'},{languageCode:'en'}]}});setTimeout(()=>{s=1;all()},100);return}
did.push(d.func+JSON.stringify(d.args));if(d.func==='pauseVideo')s=2;if(d.func==='playVideo')s=1;if(d.func==='seekTo'){t=d.args[0];if(t>118){s=0;t=120}}if(d.func==='mute')m=true;if(d.func==='unMute')m=false;if(d.func==='setOption')cc=d.args[2].languageCode||'';document.title=cc;setTimeout(all,30)});</script>`;
async function open(page: Page, player = PLAYER) {
  const asked: string[] = []; await page.route(/youtube-nocookie/, r => { asked.push(r.request().url()); return r.fulfill({contentType: 'text/html', body: player}); });
  await page.goto(SITE); await page.waitForFunction(() => localStorage.tonight_v1?.includes('"snap"')); await page.evaluate(() => { localStorage.tonight_v1 = JSON.stringify({country: 'US', services: ['Apple TV'], library: {}}); }); await page.goto(SITE + '#/title/tv-95396'); await page.reload();
  await page.getByRole('button', {name: 'Trailer for Severance'}).click(); return {box: page.getByRole('dialog', {name: 'Trailer for Severance'}), asked, did: () => page.frames().find(f => /nocookie/.test(f.url()))!.evaluate(() => (window as any).did as string[])};
}
test('our own buttons: play, jump, slide, subtitles, sound, and again at the end', async ({page}) => {
  const {box, did} = await open(page), b = (name: string) => box.getByRole('button', {name, exact: true}), time = box.locator('time').first();
  await expect(b('Pause')).toBeFocused(); await b('Pause').click(); await expect(b('Play')).toBeVisible(); await page.keyboard.press('k'); await expect(b('Pause')).toBeVisible();
  await b('Forward 10 seconds').click(); await expect(time).toHaveText('0:10'); await page.keyboard.press('ArrowRight'); await expect(time).toHaveText('0:20'); await b('Back 10 seconds').click(); await expect(time).toHaveText('0:10');
  const t = (await box.locator('.track').boundingBox())!; await page.mouse.click(t.x + t.width / 2, t.y + t.height / 2); await expect(time).toHaveText(/^(0:59|1:00|1:01)$/);
  // Off from the start, whatever YouTube thinks; English when on.
  await expect.poll(async () => (await did()).filter(d => d.startsWith('setOption'))).toEqual(['setOption["captions","track",{}]']); await b('Subtitles').click(); await expect(b('Subtitles')).toHaveAttribute('aria-pressed', 'true'); await expect.poll(async () => (await did()).at(-1)).toBe('setOption["captions","track",{"languageCode":"en"}]');
  await b('Sound off').click(); await expect(b('Sound on')).toBeVisible(); await page.mouse.click(t.x + t.width - 6, t.y + t.height / 2); await expect(b('Play again')).toBeVisible(); await b('Play again').click(); await expect(b('Pause')).toBeVisible(); await expect(time).toHaveText('0:00');
  // Saved from here; and sound and subtitles stay as you left them.
  await b('Save').click(); await expect(b('Saved')).toHaveAttribute('aria-pressed', 'true'); await expect(box.getByRole('link', {name: 'Open Severance on Apple TV'})).toHaveAttribute('href', /^https:\/\/tv\.apple\.com\//);
  await b('Close').click(); await expect(page.locator('iframe')).toHaveCount(0); await page.getByRole('button', {name: 'Trailer for Severance'}).click(); await expect(b('Sound on')).toBeVisible(); await expect.poll(async () => (await did()).filter(d => /mute|setOption/.test(d)).sort()).toEqual(['mute[]', 'setOption["captions","track",{"languageCode":"en"}]']);
});
test('nothing covers the picture, and every button is on screen, whatever the screen', async ({page}) => {
  const {box} = await open(page); await expect(box.getByRole('button', {name: 'Pause'})).toBeVisible(); await expect(box.getByRole('button', {name: 'Subtitles'})).toBeVisible();
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [568, 320], [667, 375], [740, 304], [932, 430], [700, 840], [820, 1180], [1024, 600], [1440, 900], [2560, 1300]]) {
    await page.setViewportSize({width, height}); await page.waitForTimeout(120);
    const bad = await box.evaluate(d => { const f = d.querySelector('.film')!.getBoundingClientRect(), l = [...d.querySelectorAll('button,a,input')].map(e => [e.getAttribute('aria-label') ?? e.textContent, e.getBoundingClientRect()] as const).filter(([, r]) => r.width);
      return [...l.filter(([, r]) => r.left < 0 || r.top < 0 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5).map(([n]) => n + ' is off the screen'), ...l.filter(([, r]) => r.left < f.right - .5 && r.right > f.left + .5 && r.top < f.bottom - .5 && r.bottom > f.top + .5).map(([n]) => n + ' covers the picture'), ...(f.width < 300 || f.height < 168 || f.right > innerWidth + .5 || Math.abs(f.width / f.height - 16 / 9) > .02 ? [`picture ${f.width} x ${f.height}`] : [])]; });
    expect(bad, `${width} x ${height}`).toEqual([]);
  }
});
test('YouTube says nothing: its own buttons come back; it refuses: we say so', async ({page}) => {
  test.setTimeout(45_000); const {box, asked} = await open(page, '<body>'); expect(asked[0]).toContain('controls=0'); await expect.poll(() => asked.length, {timeout: 12_000}).toBe(2); expect(asked[1]).not.toContain('controls=0'); await expect(box.locator('.booth')).toHaveCount(0); await expect(box.getByRole('button', {name: 'Close'})).toBeVisible(); await expect(box.getByRole('link', {name: 'Watch on YouTube'})).toBeVisible(); await page.keyboard.press('Escape'); await expect(box).toHaveCount(0);
  await page.unroute(/youtube-nocookie/); await page.route(/youtube-nocookie/, r => r.fulfill({contentType: 'text/html', body: `<script>addEventListener('message',()=>parent.postMessage('{"event":"onError","info":150}','*'))</script>`})); await page.getByRole('button', {name: 'Trailer for Severance'}).click(); await expect(box.getByRole('status')).toHaveText('YouTube won’t play this one here.'); await expect(box.locator('.booth')).toHaveCount(0);
});
test('a browser that won’t start with sound: starts without, and says how to get it', async ({page}) => {
  // Only plays while it's muted, until a tap on the speaker.
  const shy = PLAYER.replace("setTimeout(()=>{s=1;all()},100);return", "s=-1;all();return").replace("if(d.func==='playVideo')s=1", "if(d.func==='playVideo'&&m)s=1"), {box} = await open(page, shy), b = (name: string) => box.getByRole('button', {name, exact: true});
  await b('Play').click(); await expect(b('Play')).toBeVisible(); await expect(b('Pause')).toBeVisible({timeout: 4000}); await expect(box.getByRole('status')).toHaveText('Tap the speaker for sound.'); await b('Sound on').click(); await expect(box.getByRole('status')).toHaveText(''); await expect(b('Sound off')).toBeVisible(); await expect(b('Pause')).toBeVisible();
});
test('a player that’s there at once, before we listen, is still heard', async ({page}) => {
  // The page's own timers run late, as on a busy phone; the player's don't.
  await page.addInitScript(() => { if (top !== window) return; const later = window.setTimeout.bind(window); (window as any).requestAnimationFrame = (f: FrameRequestCallback) => later(() => f(performance.now()), 700); (window as any).setTimeout = (f: () => void, ms = 0, ...a: unknown[]) => later(f, ms < 200 ? 700 : ms, ...a); });
  const {box} = await open(page); await expect(box.getByRole('button', {name: 'Pause'})).toBeVisible({timeout: 4000});
});
test('no way to reach YouTube: it says so, and never leaves dead buttons', async ({page}) => {
  await page.clock.install(); const {box} = await open(page); await expect(box.getByRole('button', {name: 'Pause'})).toBeVisible(); await box.getByRole('button', {name: 'Close'}).click();
  await page.unroute(/youtube-nocookie/); await page.route(/youtube-nocookie/, () => { /* never answers */ }); await page.getByRole('button', {name: 'Trailer for Severance'}).click(); await page.clock.runFor(5500); await expect(box.getByRole('status')).toHaveText('One moment…');
  await page.clock.runFor(10_500); await expect(box.locator('.booth')).toHaveCount(0); await page.clock.runFor(9000); await expect(box.getByRole('status')).toHaveText('The trailer isn’t loading. Check your internet, or try it on YouTube.'); await expect(box.getByRole('link', {name: 'Watch on YouTube'})).toBeVisible();
});
