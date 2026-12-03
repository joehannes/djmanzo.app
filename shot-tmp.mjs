import { chromium } from '@playwright/test';
const OUT = '/tmp/claude-0/-home-user-djmanzo/418794d9-ec65-5fd9-bce4-16fdc52cc4a3/scratchpad/chassis';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1340, height: 980 }, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0,140)));
for (const skin of ['tropical','oasis','neon']) {
  await p.goto(`http://localhost:5192/?skin=${skin}&lang=en`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForTimeout(2600);
  const st = p.locator('[data-stage]').first();
  await st.scrollIntoViewIfNeeded().catch(()=>{});
  await p.waitForTimeout(600);
  const box = await st.boundingBox();
  if (box) await p.screenshot({ path: `${OUT}/dress-${skin}.png`, clip: { x: Math.max(0,box.x-26), y: Math.max(0,box.y-26), width: Math.min(1340, box.width+52), height: box.height+52 } });
  console.log(skin.padEnd(9), box ? `${Math.round(box.width)}x${Math.round(box.height)}` : 'no box', 'film=', await p.locator('.film').count());
}
errs.slice(0,3).forEach(e=>console.log('!',e));
await b.close();
