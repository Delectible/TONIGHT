const {chromium}=require('playwright');(async()=>{const [,,tag='f',w=412,h=915]=process.argv;const b=await chromium.launch();const c=await b.newContext({viewport:{width:+w,height:+h},deviceScaleFactor:1.5,isMobile:true,hasTouch:true});const p=await c.newPage();p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('file://'+__dirname+'/sample.html');await p.waitForTimeout(800);let n=0;const shot=async l=>{await p.screenshot({path:`${tag}${String(n++).padStart(2,'0')}.png`})};
const at=async t=>{await p.evaluate(t=>{for(const a of document.getAnimations({subtree:true})){a.pause()}},t)};
await shot();
// virtual clock: step every animation by hand
await p.evaluate(()=>{window.step=ms=>{for(const a of document.getAnimations()){a.pause();a.currentTime=(a.currentTime||0)+ms;const e=a.effect.getComputedTiming().endTime;if(a.currentTime>=e)a.finish()}}});
const run=async(k,ms)=>{for(let i=0;i<k;i++){await p.evaluate(m=>step(m),ms);await p.waitForTimeout(15);await shot()}};
await p.evaluate(()=>document.querySelector('#q .primary').click());await p.waitForTimeout(10);await run(5,110);await run(8,110);await p.waitForTimeout(250);await run(5,90);await p.waitForTimeout(900);await shot();
const m=await p.evaluate(()=>[...document.querySelectorAll('#r .lineup button,#r .logos a,#r .trailer,#r .ends,#r .primary,#r .name')].map(e=>{const r=e.getBoundingClientRect();return [e.className||e.ariaLabel,r.x|0,r.y|0,r.width|0,r.height|0].join(' ')}).join('\n'));console.log(m,await p.evaluate(()=>document.documentElement.scrollWidth));
await p.locator('.lineup button').nth(1).click();await p.waitForTimeout(900);await shot();await p.locator('.lineup button').nth(2).click();await p.waitForTimeout(900);await shot();
await p.click('#r .primary');for(let i=0;i<5;i++){await p.waitForTimeout(150);await shot()}await p.waitForTimeout(2200);await shot();console.log('frames',n);await b.close()})()
