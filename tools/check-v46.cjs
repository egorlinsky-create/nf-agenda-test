// Проверка правок v46 (Р1–Р3, Р6, Р7): node tools/check-v46.cjs [url]. Правила R1–R5 ui-audit — в состояниях, которых нет в ui-audit:
// открытая выпадашка периода, наведение на стрелки и поле периода, быстрое создание во встрече. Плюс поведение: маска, «Применить», П/Ф.
const { chromium } = require('playwright');
const fs = require('node:fs');
const URL0 = process.argv[2] || 'http://localhost:8765/?scene=agenda-live&v=period';
const src = fs.readFileSync(require('node:path').join(__dirname, 'ui-audit.cjs'), 'utf8').split(String.fromCharCode(13)).join('');
const grab = (name) => { const a = src.indexOf(`const ${name} = `); const b = src.indexOf('\n};\n', a); return src.slice(a + `const ${name} = `.length, b + 2); };
const scan = eval(grab('scan')); const hoverCheck = eval(grab('hoverCheck'));
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const out = []; const ok = []; const add = (l) => out.push(...l);
  const expect = (cond, msg) => (cond ? ok : out).push(msg);
  await p.goto(URL0); await p.evaluate(() => Object.keys(localStorage).forEach((k) => k.startsWith('nf-proto-') && localStorage.removeItem(k)));
  await p.goto(URL0); await p.waitForTimeout(2500);
  // Р1: три элемента, одной высоты, без шеврона, иконка календаря слева
  const geo = await p.evaluate(() => {
    const g = document.querySelector('.pf-period'); const kids = [...g.children].map((e) => { const r = e.getBoundingClientRect(); return { cls: e.className, h: r.height, x: r.left }; });
    const btn = g.querySelector('.pf-period-btn'); const ico = btn.querySelector('.pf-period-ico').getBoundingClientRect(); const txt = btn.querySelector('.pf-period-range').getBoundingClientRect();
    const row = getComputedStyle(document.querySelector('.pf-row1')).columnGap; const inner = getComputedStyle(g).columnGap;
    return { kids, chev: !!btn.querySelector('.pf-field-chev'), icoLeft: ico.right <= txt.left, border: getComputedStyle(btn).borderTopWidth, row, inner, today: [...document.querySelectorAll('.pf-row1 .pf-link')].map((e) => e.textContent) };
  });
  expect(geo.kids.length === 3 && geo.kids.every((k) => k.h === 40), `Р1 три элемента высотой 40: ${JSON.stringify(geo.kids.map((k) => k.h))}`);
  expect(!geo.chev && geo.icoLeft && geo.border === '1px', 'Р1 поле: рамка 1px, календарь слева, без шеврона');
  expect(parseFloat(geo.row) > parseFloat(geo.inner), `Р2 внешний отступ ${geo.row} > внутреннего ${geo.inner}`);
  expect(!geo.today.length, `Р2 ссылок в тулбаре нет: ${geo.today.join(',')}`);
  for (const sel of ['.pf-period-arrow', '.pf-period-btn', '.pf-period-arrow.next']) { await p.locator(sel).first().hover(); await p.waitForTimeout(200); add((await p.evaluate(hoverCheck)).map((x) => `[наведение ${sel}] ${x}`)); }
  // Р2: выпадашка, пресеты с диапазоном, «Применить»
  await p.locator('.pf-period-btn').click(); await p.waitForTimeout(500);
  add(await p.evaluate(scan, 'выпадашка периода'));
  const pres = await p.$$eval('.pf-pp', (l) => l.map((e) => e.innerText.replace(/\n/g, ' | ')));
  expect(pres.some((x) => /^Сегодня \| 14\.12\.2026/.test(x)) && pres.some((x) => /^Текущая неделя \| 14\.12–20\.12\.2026/.test(x)), `Р2 пресеты: ${pres.join('; ')}`);
  const fonts = await p.$$eval('.pf-period-pop *', (l) => [...new Set(l.filter((e) => e.children.length === 0 && e.textContent.trim()).map((e) => `${getComputedStyle(e).fontSize}/${getComputedStyle(e).lineHeight}/${getComputedStyle(e).fontWeight}`))]);
  ok.push(`шрифты выпадашки: ${fonts.join(', ')}`);
  await p.locator('.pf-pp').filter({ hasText: 'Текущий месяц' }).click(); await p.waitForTimeout(300);
  expect(await p.locator('.pf-period-pop').count() === 1 && (await p.locator('.pf-period-range').innerText()).includes('14–20'), 'Р2 пресет без «Применить» список не меняет');
  await p.getByRole('button', { name: 'Применить' }).click(); await p.waitForTimeout(400);
  expect(await p.locator('.pf-period-pop').count() === 0 && /Декабрь 2026/.test(await p.locator('.pf-period-range').innerText()), 'Р2 «Применить» меняет период и закрывает');
  // Р3: маска
  await p.locator('.pf-period-btn').click(); await p.waitForTimeout(400);
  const inp = p.locator('.pf-period-pop input').first(); await inp.click(); await inp.press('Control+a'); await inp.press('Backspace');
  await p.keyboard.type('05a11-2026', { delay: 20 }); const v1 = await inp.inputValue();
  expect(v1 === '05.11.2026', `Р3 маска даты: «${v1}»`);
  expect(!(await p.locator('.pf-pcal-err').count()), 'Р3 нет ошибки во время ввода');
  await inp.press('Control+a'); await inp.press('Backspace'); await p.keyboard.type('3102', { delay: 20 });
  expect(!(await p.locator('.pf-pcal-err').count()), 'Р3 нет ошибки на недописанной дате');
  await p.locator('.pf-pcal-hint').click(); await p.waitForTimeout(200);
  expect(await p.locator('.pf-pcal-err').count() === 1 && (await inp.getAttribute('aria-invalid')) === 'true', 'Р3 ошибка после ухода из поля');
  add(await p.evaluate(scan, 'выпадашка периода с ошибкой'));
  await p.keyboard.press('Escape'); await p.mouse.click(5, 5); await p.waitForTimeout(300);
  // Р3: дата + время в быстром создании встречи
  await p.getByText('Добавить встречу или задачу').first().click(); await p.waitForTimeout(300);
  await p.locator('[class*=editorFooter]').getByText('Встреча', { exact: true }).click(); await p.waitForTimeout(200);
  await p.getByText('Дата и время встречи (план)').first().click(); await p.waitForTimeout(500);
  const t = p.locator('.nf-calendar-fields input[placeholder="ЧЧ:ММ"]').first();
  if (await t.count()) {
    await t.click(); await t.press('Control+a'); await t.press('Backspace'); await p.keyboard.type('1430', { delay: 20 });
    expect((await t.inputValue()) === '14:30', `Р3 маска времени: «${await t.inputValue()}»`);
    const d = p.locator('.nf-calendar-fields input[placeholder="ДД.ММ.ГГГГ"]').first();
    await d.click(); await d.press('Control+a'); await d.press('Backspace'); await p.keyboard.type('121120', { delay: 20 });
    expect((await d.inputValue()) === '12.11.20' && !(await p.locator('.nf-calendar-fields [role=alert]').count()), `Р3 дата+время: без ошибки при вводе «${await d.inputValue()}»`);
    await t.click(); await p.waitForTimeout(200);
    expect(await p.locator('.nf-calendar-fields [role=alert]').count() === 1, 'Р3 дата+время: ошибка после ухода из поля');
  } else out.push('Р3 поля даты и времени не найдены');
  await p.keyboard.press('Escape'); await p.mouse.click(5, 5); await p.waitForTimeout(300);
  await p.goto(URL0); await p.waitForTimeout(2500);
  // Р7: бейджи
  const pf = await p.$$eval('.proto-card', (l) => l.map((c) => ({ st: c.innerText, b: c.querySelector('[data-proto="date-pf"] .pa-pf')?.textContent ?? '', comp: getComputedStyle(c.querySelector('[data-proto="date-pf"] .pa-pf') ?? c).fontSize })));
  // v57: записи без даты видны всегда (после «Без даты: N»), бейджа у них нет
  expect(pf.filter((x) => x.b && /Запланирована|В работе|Черновик/.test(x.st)).every((x) => x.b === 'П'), 'Р7 открытые — «П»');
  // Р6: создание задачи из встречи со статусом и ответственным
  const meet = p.locator('.proto-card').filter({ hasText: 'Встреча' }).first();
  await meet.locator('[data-proto="title"]').click(); await p.waitForTimeout(800);
  await p.locator('.lk2-head button').first().click(); await p.waitForTimeout(300);
  await p.getByText('Создать новую').first().click(); await p.waitForTimeout(400);
  add(await p.evaluate(scan, 'быстрое создание во встрече'));
  const chips = await p.locator('.lk2-new').innerText();
  expect(/Ответственный/.test(chips) && /Статус/.test(chips) && !/Встреча\s/.test(chips), `Р6 форма со статусом и ответственным: ${chips.replace(/\n/g, ' | ')}`);
  await p.locator('.lk2-new textarea').fill('Проверка v46');
  await p.locator('.lk2-new').getByText('Статус').click(); await p.waitForTimeout(300);
  await p.locator('.pa-opt').filter({ hasText: 'В работе' }).first().click(); await p.waitForTimeout(200);
  await p.locator('.lk2-new').getByRole('button', { name: 'Добавить' }).click(); await p.waitForTimeout(600);
  const linked = await p.locator('.lk2-list').innerText();
  expect(/Проверка v46/.test(linked) && /В работе/.test(linked), 'Р6 задача создана со статусом «В работе» и привязана к встрече');
  await b.close();
  console.log('OK:\n ' + ok.join('\n ')); console.log(out.length ? 'ОШИБКИ:\n ' + out.join('\n ') : 'Ошибок нет'); process.exitCode = out.length ? 1 : 0;
})();
