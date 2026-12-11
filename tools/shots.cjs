// Скриншоты варианта B для отчёта: node tools/shots.cjs <папка> <префикс>
// Панель периода, открытая выпадашка периода, мини-карточки, быстрое создание задачи во встрече.
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const dir = path.resolve(process.argv[2] || 'shots-v44');
const pre = process.argv[3] || 'after';
const URL0 = process.argv[4] || 'http://localhost:8765/?scene=agenda-live&v=period';
fs.mkdirSync(dir, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await p.goto(URL0); await p.evaluate(() => { Object.keys(localStorage).forEach((k) => k.startsWith('nf-proto-') && localStorage.removeItem(k)); });
  await p.goto(URL0); await p.waitForTimeout(3000);
  const shot = async (name, clip) => { await p.screenshot({ path: path.join(dir, `${pre}-${name}.png`), clip }); console.log('saved', `${pre}-${name}.png`); };
  const box = async (sel, pad = 16) => { const r = await p.locator(sel).first().boundingBox(); return r && { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.width + pad * 2, height: r.height + pad * 2 }; };
  // 1. панель: период, поиск, сортировка, фильтры
  await shot('1-panel', await box('.pf-row1', 12));
  // 2. выпадашка периода
  await p.locator('.pf-period-btn').first().click(); await p.waitForTimeout(500);
  {
    const a = await box('.pf-row1', 12); const c = await box('.pf-period-pop', 12);
    const x = Math.min(a.x, c.x); const y = a.y;
    await shot('2-period-menu', { x, y, width: Math.max(a.x + a.width, c.x + c.width) - x, height: c.y + c.height - y });
  }
  // 2b. ручной ввод даты: неверная дата подсвечивается при уходе из поля
  const inp = p.locator('.pf-period-pop input').first();
  if (await inp.count()) {
    await inp.click(); await inp.fill(''); await p.keyboard.type('31022026', { delay: 30 }); await p.waitForTimeout(200);
    await shot('2b-period-typing', await box('.pf-period-pop', 12));
    await p.locator('.pf-pcal-hint').first().click(); await p.waitForTimeout(300);
    await shot('2c-period-invalid', await box('.pf-period-pop', 12));
  }
  await p.keyboard.press('Escape'); await p.mouse.click(5, 5); await p.waitForTimeout(300);
  // 3. мини-карточки: открытые и завершённые
  await shot('3-cards', await box('.pg-cards', 0) && { ...(await box('.pg-cards', 0)), height: 560 });
  // 3b. завершённая запись и подсказка у даты: период «За всё время», чтобы в списке были выполненные
  await p.evaluate(() => localStorage.setItem('nf-proto-period', JSON.stringify({ kind: 'all', anchor: '2026-11-10', from: '', to: '' })));
  await p.reload(); await p.waitForTimeout(2500);
  const done = p.locator('.proto-card').filter({ has: p.locator('[data-proto="date-pf"]') }).filter({ hasText: 'Выполнена' }).first();
  if (await done.count()) {
    await done.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    const r = await done.boundingBox(); await shot('3b-card-done', r);
    const dt = done.locator('[data-proto="date-pf"]').first();
    await dt.hover(); await p.waitForTimeout(600); await shot('3c-card-tooltip-fact', { x: r.x, y: r.y - 48, width: r.width, height: r.height + 48 });
  }
  const plan = p.locator('.proto-card').filter({ has: p.locator('[data-proto="date-pf"]') }).filter({ hasText: 'В работе' }).first();
  if (await plan.count()) {
    await plan.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await p.mouse.move(5, 5);
    const r = await plan.boundingBox(); await plan.locator('[data-proto="date-pf"]').first().hover(); await p.waitForTimeout(600);
    await shot('3d-card-tooltip-plan', { x: r.x, y: r.y - 48, width: r.width, height: r.height + 48 });
  }
  await p.evaluate(() => localStorage.removeItem('nf-proto-period')); await p.reload(); await p.waitForTimeout(2500);
  // 4. быстрое создание задачи во встрече
  await p.mouse.wheel(0, -3000); await p.waitForTimeout(300);
  const meet = p.locator('.proto-card').filter({ hasText: 'Встреча' }).first();
  await meet.locator('[data-proto="title"]').click(); await p.waitForTimeout(900);
  const sec = p.locator('.lk2').first();
  if (await sec.count()) {
    await sec.scrollIntoViewIfNeeded();
    await p.locator('.lk2-head button').first().click(); await p.waitForTimeout(400);
    await p.getByText('Создать новую').first().click(); await p.waitForTimeout(600);
    await sec.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    await shot('4-meeting-quick-create', await box('.lk2', 16));
  } else console.log('нет блока связей');
  await b.close();
})();
