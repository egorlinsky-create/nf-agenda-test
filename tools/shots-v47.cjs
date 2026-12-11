// Скриншоты v47: node tools/shots-v47.cjs <папка> [url]. Блок «Просроченные» (выкл/вкл, прокрутка панели), карточки с бейджем просрочки и «Связи: N».
const { chromium } = require('playwright');
const path = require('node:path'); const fs = require('node:fs');
const dir = path.resolve(process.argv[2] || 'shots'); const URL0 = process.argv[3] || 'http://localhost:8765/?scene=agenda-live&v=period';
fs.mkdirSync(dir, { recursive: true });
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await p.goto(URL0); await p.evaluate(() => Object.keys(localStorage).forEach((k) => k.startsWith('nf-proto-') && localStorage.removeItem(k)));
  await p.goto(URL0); await p.waitForTimeout(4000);
  const shot = async (n, el, pad = 8) => { const r = await p.locator(el).first().boundingBox(); await p.screenshot({ path: path.join(dir, `v47-${n}.png`), clip: { x: r.x - pad, y: r.y - pad, width: r.width + pad * 2, height: Math.min(r.height, 640) + pad * 2 } }); console.log('saved', n); };
  // карточки: бейдж просрочки рядом с датой, «Связи: N»
  await shot('1-cards', '.pg-cards', 0);
  const over = p.locator('.proto-card').filter({ has: p.locator('.pa-overdue') }).first();
  if (await over.count()) { await over.locator('.pa-overdue').hover(); await p.waitForTimeout(600); const r = await over.boundingBox(); await p.screenshot({ path: path.join(dir, 'v47-2-overdue-tooltip.png'), clip: { x: r.x, y: r.y - 48, width: r.width, height: r.height + 48 } }); console.log('saved 2'); }
  const links = p.locator('.pe-links-btn').first();
  if (await links.count()) { await links.hover(); await p.waitForTimeout(600); const c = p.locator('.proto-card').filter({ has: links }).first(); const r = await c.boundingBox(); await p.screenshot({ path: path.join(dir, 'v47-3-links-tooltip.png'), clip: { x: r.x, y: r.y - 48, width: r.width, height: r.height + 48 } }); console.log('saved 3'); }
  // панель фильтров
  await p.mouse.move(5, 5); await p.locator('.pf-filter-btn button').first().click(); await p.waitForTimeout(600);
  await shot('4-panel-off', '.pf-panel');
  await p.locator('.pf-od .pf-switch-row').click(); await p.waitForTimeout(500);
  await shot('5-panel-on', '.pf-panel');
  await p.locator('.pf-panel-body').evaluate((e) => { e.scrollTop = 400; }); await p.waitForTimeout(300);
  await shot('6-panel-scrolled', '.pf-panel');
  await b.close();
})();
