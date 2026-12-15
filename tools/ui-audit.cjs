// Аудит вёрстки прототипа (08.12). Запуск: node tools/ui-audit.cjs [url]
// Сервер: python -m http.server 8765 из docs/. Проверяет экран в покое, при наведении на каждый контрол и в открытых выпадашках.
// Правила:
//  R1 обрезка: подсветка/рамка контрола не выходит за предка с overflow≠visible и отстоит от края карточки/поповера не меньше 4 px
//  R2 шрифт: размер из шкалы ДС (12/14/16/18/20/24/32/40), вес только 400/500
//  R3 поле ввода: одна строка — инпут не переносится под выбранное значение (пустая вторая строка)
//  R4 выпадашка: целиком в окне; внутренний отступ поповера ≥ 8 px
//  R5 текст не вылезает из контейнера без многоточия
//  R7 прокрутка: колесо над списком сдвигает карточки, если они не помещаются в окно
//  R8 внешнее > внутреннего: зазор между блоками футера карточки больше зазора внутри блока; заголовки строк панели фильтров одного размера
//  R9 выпадашка у кнопки: зазор между кнопкой и выпадашкой ≤ 12 px и у верха, и у низа окна
//  R10 иконки в поле: лупа, крестик и другие иконки внутри поля ввода не перекрываются (проверка с введённым запросом)
//  v43: те же правила в карточке встречи — блок связей, меню «Добавить связку», модалка привязки
//  R11 нижняя строка карточки: центры значков, бейджей, даты и чисел по вертикали — в пределах 1 px
//  R13 сортировка и тулбар: внешний отступ не меньше внутреннего
//  R14 кнопка сортировки всегда показывает поле и направление, значок и подпись на одной оси, без сброса; меню не обрезается
//  R15 значки в пунктах выпадашек целы (без заливки контура и срезов), справа не ближе внутреннего отступа
//  R16 цвет, кегль и вес пунктов меню сортировки и связок — как в других выпадашках
//  R20 нет чёрного текста вместо токена; R21 подсветка обнимает содержимое; R22 края карточек и тулбара; R23 ghost без обводки
//  R19 календарь целиком внутри окошка
//  R18 шапка календаря: месяц и год — кнопки без шевронов
//  R17 связи везде показаны мини-карточками со статусом справа сверху
//  R12 блок «Просроченные»: отступ от шапки панели равен боковым (±1 px)
//  R6 ритм групп: от заголовка группы до её первой карточки меньше, чем от последней карточки до следующего заголовка
const { chromium } = require('playwright');
const URL0 = process.argv[2] || 'http://localhost:8765/?scene=agenda-live&v=period';
const scan = (label) => {
  const SIZES = new Set([12, 14, 16, 18, 20, 24, 32, 40]);
  // готовые компоненты продукта (аватар, счётчик колокольчика) — их размеры задаёт ДС, не прототип
  const SKIP = '[class*=UserLogo], [class*=bellCount]';
  const out = [];
  const name = (e) => `${e.tagName.toLowerCase()}.${String(e.className).split(' ').filter((c) => !/-\d+-\d+-\d+$/.test(c)).slice(0, 2).join('.') || String(e.className).split(' ')[0]} «${(e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 30)}»`;
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && r.bottom > 0 && r.top < innerHeight; };
  // R2
  const seen = new Set();
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n; while ((n = w.nextNode())) {
    const e = n.parentElement; if (!n.textContent.trim() || !vis(e) || e.closest('svg') || e.closest(SKIP)) continue;
    const s = getComputedStyle(e); const fs = parseFloat(s.fontSize); const fw = +s.fontWeight;
    const k = `${fs}/${fw}/${name(e)}`; if (seen.has(k)) continue; seen.add(k);
    if (!SIZES.has(fs)) out.push(`R2 размер ${fs}px: ${name(e)}`);
    if (fw !== 400 && fw !== 500) out.push(`R2 вес ${fw}: ${name(e)}`);
    // R5
    if (e.scrollWidth > e.clientWidth + 1 && s.overflow !== 'visible' && s.textOverflow !== 'ellipsis' && e.children.length === 0) out.push(`R5 текст обрезан без многоточия: ${name(e)}`);
  }
  // R1: контролы в состоянии наведения/раскрытия проверяем отдельно (hovered), здесь — раскрытые
  // R3
  document.querySelectorAll('input').forEach((inp) => {
    if (!vis(inp) || !/inputWrap/.test(String(inp.parentElement.className)) || !inp.parentElement.querySelector('[class*=valueSingle]')) return; const wrap = inp.parentElement; // только выбор одного значения; у мультивыбора перенос чипсов нормален
    const sib = [...wrap.children].find((c) => c !== inp && vis(c));
    if (sib && inp.getBoundingClientRect().top >= sib.getBoundingClientRect().bottom - 1) out.push(`R3 инпут перенесён на вторую строку: ${name(wrap.closest('[class*=block],[class*=wrap]') || wrap)}`);
  });
  // R6
  const heads = [...document.querySelectorAll('.pg-head')].filter((e) => e.getBoundingClientRect().height > 0);
  heads.forEach((h, i) => {
    const sec = h.parentElement; const cards = sec.querySelectorAll('.proto-card'); if (!cards.length) return;
    const inner = cards[0].getBoundingClientRect().top - h.getBoundingClientRect().bottom;
    const next = heads[i + 1]; if (!next) return;
    const outer = next.getBoundingClientRect().top - cards[cards.length - 1].getBoundingClientRect().bottom;
    if (inner >= outer) out.push(`R6 заголовок «${h.innerText.split('\n')[0]}» отстоит от своих карточек (${Math.round(inner)} px) не меньше, чем группы друг от друга (${Math.round(outer)} px)`);
  });
  // R25 «Найдено: N»: закреплена при прокрутке, 16 px / 500; сверху зазор больше, чем снизу, а снизу не меньше зазора между карточками (паддинги плашки считаются)
  { const f = document.querySelector('.pg-found'); const cs = [...document.querySelectorAll('.proto-card')];
    if (f && vis(f) && cs.length) { const fr = f.getBoundingClientRect(); const st = getComputedStyle(f); const par = f.parentElement;
      const above = fr.top - par.getBoundingClientRect().top + (parseFloat(getComputedStyle(par).marginTop) || 0) + parseFloat(st.paddingTop);
      const below = cs[0].getBoundingClientRect().top - fr.bottom + parseFloat(st.paddingBottom);
      const cardGap = cs.length > 1 ? Math.max(0, cs[1].getBoundingClientRect().top - cs[0].getBoundingClientRect().bottom) : 0;
      if (st.position !== 'sticky') out.push('R25 «Найдено» не закреплена при прокрутке');
      if (parseFloat(st.fontSize) !== 16 || +st.fontWeight !== 500) out.push(`R25 «Найдено»: ${st.fontSize}/${st.fontWeight}, нужно 16px/500`);
      if (cs[0].getBoundingClientRect().top >= fr.bottom) { if (above <= below) out.push(`R25 «Найдено»: сверху ${Math.round(above)} px не больше, чем снизу ${Math.round(below)} px`);
      if (cardGap && below + 0.5 < Math.min(cardGap, 16)) out.push(`R25 «Найдено»: снизу ${Math.round(below)} px меньше зазора между карточками ${Math.round(cardGap)} px`); } } }
  // R8
  document.querySelectorAll('.proto-card').forEach((c, i) => {
    if (i > 2) return; const right = c.querySelector('[class*=footerRight]'); if (!right) return;
    const outerGap = parseFloat(getComputedStyle(right).columnGap) || 0;
    right.querySelectorAll('[class*=footerRightItem]').forEach((it) => { const g = parseFloat(getComputedStyle(it).columnGap) || 0; if (g >= outerGap) out.push(`R8 внутренний зазор ${g} px не меньше внешнего ${outerGap} px в футере карточки`); });
  });
  const titles = [...document.querySelectorAll('.pf-panel .pf-acc-title, .pf-panel .pf-switch-label')].filter(vis);
  const sizes = new Set(titles.map((e) => getComputedStyle(e).fontSize + '/' + getComputedStyle(e).fontWeight));
  if (sizes.size > 1) out.push(`R8 заголовки строк панели фильтров разного стиля: ${[...sizes].join(', ')}`);
  // R11: элементы нижней строки карточки на одной оси (центры по вертикали расходятся не больше чем на 1 px)
  document.querySelectorAll('.proto-card [class*=footerRight]').forEach((foot) => {
    if (foot.parentElement.closest('[class*=footerRight]')) return;
    const marks = [];
    foot.parentElement.querySelectorAll('svg, [class*=UserLogo-content], [class*=Badge-badge], [class*=Tag-tag], [class*=ownerName], [class*=AgendaListItem-date], .pe-links-text').forEach((e) => {
      if (vis(e)) { const r = e.getBoundingClientRect(); marks.push([r.top + r.height / 2, name(e)]); }
    });
    if (marks.length < 2) return;
    const ys = marks.map((m) => m[0]); const lo = Math.min(...ys); const hi = Math.max(...ys);
    if (hi - lo > 1) out.push(`R11 нижняя строка не по одной оси (${(hi - lo).toFixed(1)} px): ${marks.find((m) => m[0] === lo)[1]} и ${marks.find((m) => m[0] === hi)[1]}`);
  });
  // R12: блок «Просроченные» отстоит от шапки панели так же, как от её боков
  document.querySelectorAll('.pf-panel').forEach((panel) => {
    const od = panel.querySelector('.pf-od'); const head = panel.querySelector('.pf-panel-head'); const body = panel.querySelector('.pf-panel-body');
    if (!od || !head || !body || !vis(od) || body.scrollTop > 0) return;
    const o = od.getBoundingClientRect(); const bd = body.getBoundingClientRect();
    const top = o.top - head.getBoundingClientRect().bottom; const left = o.left - bd.left; const right = bd.left + body.clientWidth - o.right;
    if (Math.abs(top - left) > 1 || Math.abs(top - right) > 1) out.push(`R12 блок «Просроченные»: сверху ${top.toFixed(0)} px, слева ${left.toFixed(0)} px, справа ${right.toFixed(0)} px`);
  });
  // R13 сортировка: снаружи не меньше, чем внутри (меню → пункт → значок–текст; соседи по тулбару)
  const px = (v) => parseFloat(v) || 0;
  const rect = (e) => e.getBoundingClientRect();
  document.querySelectorAll('.pf-sort').forEach((w) => {
    const btn = w.querySelector('button');
    const gap = px(getComputedStyle(btn).columnGap);
    const tw = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT); let t; let text = null;
    while ((t = tw.nextNode())) if (t.textContent.trim()) { const r = document.createRange(); r.selectNodeContents(t); const b = r.getBoundingClientRect(); text = text ? { right: Math.max(text.right, b.right) } : { right: b.right }; }
    const toolbar = [...w.parentElement.children].filter(vis).map((e) => rect(e));
    for (let i = 1; i < toolbar.length; i++) { const g = toolbar[i].left - toolbar[i - 1].right; if (g + 0.5 < gap) out.push(`R13 между кнопками тулбара ${g.toFixed(0)} px меньше зазора значок–текст ${gap} px`); }
    if (w.querySelectorAll(':scope button').length !== 1) out.push('R14 у сортировки лишняя кнопка (сброса быть не должно)');
    if (!/(Дата выполнения|Дата встречи) [↑↓]/.test(btn.textContent)) out.push(`R14 на кнопке сортировки нет выбранного значения: ${btn.textContent}`);
    const ico = btn.querySelector('svg'); const label = [...btn.querySelectorAll('span')].find((s) => s.textContent.trim() && !s.querySelector('svg'));
    if (ico && label && Math.abs((rect(ico).top + rect(ico).height / 2) - (rect(label).top + rect(label).height / 2)) > 1) out.push('R14 значок и подпись кнопки сортировки не на одной оси');
  });
  document.querySelectorAll('.pf-sort-menu ul').forEach((ul) => {
    const m = rect(ul); const items = [...ul.querySelectorAll('.pf-sort-item, .pf-sort-head')];
    items.forEach((it) => {
      const r = rect(it); const st = getComputedStyle(it); const inner = Math.max(px(st.paddingLeft), px(st.paddingRight), it.matches('.pf-sort-item') ? px(st.columnGap) : 0);
      const outer = Math.min(r.left - m.left, m.right - r.right);
      if (outer + 0.5 < inner) out.push(`R13 меню: от края до пункта ${outer.toFixed(0)} px меньше внутреннего ${inner} px: ${name(it)}`);
    });
    ul.querySelectorAll('.pf-sort-head').forEach((h) => {
      const prev = items[items.indexOf(h) - 1]; if (!prev) return;
      const between = rect(h).top - rect(prev).bottom; const inner = px(getComputedStyle(prev).columnGap);
      if (between + 0.5 < inner) out.push(`R13 меню: между разделами ${between.toFixed(0)} px меньше внутреннего ${inner} px`);
    });
    if (ul.scrollWidth > ul.clientWidth + 1 || ul.scrollHeight > ul.clientHeight + 1 || m.right > innerWidth || m.bottom > innerHeight || m.left < 0) out.push('R14 меню сортировки обрезано');
  });
  // R15: значки в пунктах выпадашек целы — не залиты поверх контура, не срезаны холстом и краем пункта
  const DD = '.pf-sort-item, .pf-pp, .pf-copt, .pf-opt, .pa-opt, .lk2-opt, .lk2-card, .pf-switch-row';
  document.querySelectorAll(DD).forEach((it) => {
    if (!vis(it)) return; const r = rect(it); const pad = px(getComputedStyle(it).paddingLeft);
    const box = it.closest('.pf-sort-menu ul, .pf-cpop, .pe-pop, .pa-pop') || it;
    it.querySelectorAll('svg').forEach((svg) => {
      const v = rect(svg); if (!v.width) return;
      if (v.right > r.right - pad + 0.5 || v.right > rect(box).right - pad + 0.5) out.push(`R15 значок ближе к правому краю, чем внутренний отступ пункта: ${name(it)}`);
      const shapes = [...svg.querySelectorAll('path, polyline')];
      const stroke = shapes.filter((q) => getComputedStyle(q).stroke !== 'none');
      if (stroke.some((q) => getComputedStyle(q).fill !== 'none')) out.push(`R15 контурный значок залит: ${name(it)}`);
      const vb = svg.viewBox.baseVal;
      if (getComputedStyle(svg).overflow !== 'visible' && vb && vb.width) {
        const half = Math.max(0, ...stroke.map((q) => px(getComputedStyle(q).strokeWidth) / 2)); const g = svg.getBBox();
        const over = Math.max(vb.x - (g.x - half), vb.y - (g.y - half), g.x + g.width + half - vb.x - vb.width, g.y + g.height + half - vb.y - vb.height);
        if (over > 0.05) out.push(`R15 значок срезан краем холста на ${over.toFixed(2)}: ${name(it)}`);
      }
    });
  });
  // R16: пункты меню сортировки набраны так же, как пункты других выпадашек
  const style = (e) => { const s = getComputedStyle(e); return `${s.color} ${s.fontSize} ${s.fontWeight}`; };
  const ref = document.querySelector('.pf-copt:not(.on)');
  if (ref) {
    document.querySelectorAll('.pf-sort-item, .lk2-opt, [class*=ComboboxStatus-option-]:not([aria-selected=true])').forEach((e) => { if (vis(e) && style(e).replace(' 500', ' 400') !== style(ref)) out.push(`R16 пункт набран не как в других выпадашках (${style(e)} против ${style(ref)}): ${name(e)}`); });
    document.querySelectorAll('.pf-sort-head').forEach((e) => { if (vis(e) && getComputedStyle(e).color !== getComputedStyle(ref).color) out.push(`R16 цвет заголовка меню не как у пунктов ДС: ${name(e)}`); });
  }
  // R17: в списках связей только мини-карточки, у каждой статус на одном месте — справа сверху
  document.querySelectorAll('.pe-links-pop').forEach((pp) => { if (vis(pp) && pp.querySelector('.lk-row')) out.push('R17 в выпадашке связей строка вместо мини-карточки'); });
  document.querySelectorAll('.lk2-card').forEach((c) => { if (vis(c) && !c.querySelector('.lk2-top .lk2-end [class*=Tag]')) out.push(`R17 у мини-карточки нет статуса справа сверху: ${name(c)}`); });
  // R20: чёрный цвет браузера вместо токена текста
  document.querySelectorAll('[class*=Body-content] *, .pe-pop *, .pf-cpop *, [class*=Dialog] *, [class*=Drawer] *, [class*=ButtonGroup-option] *, [class*=Combobox] *').forEach((el) => { if (!vis(el) || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return; if (getComputedStyle(el).color === 'rgb(0, 0, 0)') out.push(`R20 чёрный текст вместо токена ДС: ${name(el)} «${el.textContent.trim().slice(0, 30)}»`); });
  // R21: содержимое не выступает из подсветки контрола
  document.querySelectorAll('.pe-people-btn, .pe-date-btn, .pe-links-btn, .pf-period-btn').forEach((el) => { if (!vis(el)) return; const r = el.getBoundingClientRect(); const last = [...el.querySelectorAll('*')].reduce((m, c) => Math.max(m, c.getBoundingClientRect().right), 0); if (last > r.right - 1) out.push(`R21 содержимое выступает из кнопки на ${Math.round(last - r.right)} px: ${name(el)}`); });
  // R22: карточки списка по правому краю совпадают с тулбаром
  { const card = document.querySelector('.proto-card'); const btn = document.querySelector('.pf-filter-btn'); if (card && btn && vis(card) && vis(btn) && !document.querySelector('[class*=Filters], .pf-panel.open') ) { const d = Math.round(btn.getBoundingClientRect().right - card.getBoundingClientRect().right); if (Math.abs(d) > 1) out.push(`R22 правый край карточек и тулбара расходятся на ${d} px`); } }
  // R24: шеврон статуса виден на своём фоне: контраст ≥ 3:1 (жёлтый «Запланирована» — токен ДС, 2,15:1, принят как есть)
  { const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
    const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bgOf = (e) => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length === 3 || c[3] > 0.5) return c; } return [255, 255, 255]; };
    document.querySelectorAll('[class*="Tag-chk-"] svg path').forEach((path) => { if (!vis(path)) return; const tag = path.closest('[class*="Tag-tag-"]'); if (!tag) return;
      const fg = getComputedStyle(path).stroke; if (fg === 'rgb(245, 158, 11)') return;
      const [a, b] = [lum(rgb(fg)), lum(bgOf(tag))].sort((m, n) => n - m); const k = (a + 0.05) / (b + 0.05);
      if (k < 3) out.push(`R24 шеврон статуса «${tag.textContent.trim()}» не виден: контраст ${k.toFixed(2)}:1`); }); }
  // R23: стрелки периода — ghost без обводки
  document.querySelectorAll('.pf-period-arrow').forEach((el) => { if (vis(el) && parseFloat(getComputedStyle(el).borderTopWidth) > 0) out.push('R23 у ghost-стрелки периода обводка'); });
  // R19: календарь не вылезает за своё окошко
  document.querySelectorAll('.pe-date-pop, .pf-period-pop').forEach((pp) => { if (!vis(pp)) return; const extra = pp.scrollHeight - pp.clientHeight; if (extra > 1 && getComputedStyle(pp).overflowY === 'visible') out.push(`R19 календарь вылезает за окошко на ${extra} px`); });
  // R18: в шапке календаря месяц и год — кнопки без шевронов (режим ДС multi)
  document.querySelectorAll('.nfDateP__months, .nfDateP__years').forEach((el) => {
    if (!vis(el)) return;
    if (el.tagName === 'SELECT' || getComputedStyle(el).backgroundImage !== 'none') out.push(`R18 у «${el.textContent.slice(0, 20)}» в шапке календаря стрелка`);
    else if (el.getAttribute('role') !== 'button' || el.tabIndex !== 0) out.push(`R18 «${el.textContent}» в шапке календаря не кнопка`);
  });
  // R10
  document.querySelectorAll('[role=search], [class*=SearchInput-root], [class*=inputWrap]').forEach((box) => {
    if (!vis(box)) return;
    const icons = [...box.querySelectorAll('svg, button')].filter((e) => vis(e) && !e.parentElement.closest('svg') && !(e.tagName === 'svg' && e.closest('button') && box.contains(e.closest('button'))));
    for (let i = 0; i < icons.length; i++) for (let j = i + 1; j < icons.length; j++) {
      if (icons[i].contains(icons[j]) || icons[j].contains(icons[i])) continue;
      const a = icons[i].getBoundingClientRect(); const c = icons[j].getBoundingClientRect();
      const ox = Math.min(a.right, c.right) - Math.max(a.left, c.left); const oy = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
      if (ox > 1 && oy > 1) out.push(`R10 иконки в поле перекрываются (${Math.round(ox)}×${Math.round(oy)} px): ${name(icons[i])} и ${name(icons[j])}`);
    }
  });
  // R4
  document.querySelectorAll('.pe-pop, .pf-cpop, [role=dialog], [role=listbox]').forEach((p) => {
    if (!vis(p)) return; const r = p.getBoundingClientRect();
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`R4 выпадашка вне окна: ${name(p)}`);
  });
  return out.map((x) => `[${label}] ${x}`);
};

const hoverCheck = () => {
  const e = document.querySelector(':hover:not(:has(:hover))')?.closest('button,[role=button],a,[tabindex]'); if (!e) return [];
  const r = e.getBoundingClientRect(); const out = [];
  const nm = `${e.tagName.toLowerCase()} «${(e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 30)}»`;
  for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
    const s = getComputedStyle(a); const ar = a.getBoundingClientRect();
    const framed = parseFloat(s.borderTopWidth) > 0 || s.boxShadow !== 'none';
    const clips = s.overflow !== 'visible';
    if (clips && (r.left < ar.left || r.right > ar.right || r.top < ar.top || r.bottom > ar.bottom)) { out.push(`R1 подсветка обрезана контейнером: ${nm}`); break; }
    if (framed && a !== e) {
      const gap = Math.min(r.left - ar.left, ar.right - r.right, r.top - ar.top, ar.bottom - r.bottom);
      if (gap < 8 && getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)') out.push(`R1 подсветка ближе 8 px к краю рамки (${Math.round(gap)} px): ${nm}`);
      break;
    }
  }
  return out;
};

(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const found = new Set(); const add = (l) => l.forEach((x) => found.add(x));
  await p.goto(URL0); await p.waitForTimeout(3000);
  // предпросмотр правок до сборки: AUDIT_CSS='…' добавляет стили поверх
  if (process.env.AUDIT_CSS) await p.addStyleTag({ content: process.env.AUDIT_CSS });
  add(await p.evaluate(scan, 'экран'));
  // R10: поиск с запросом — текстом и номером
  for (const q of ['ап', '903']) {
    const inp = p.locator('.pf-search-title input').first();
    if (await inp.count()) { await inp.fill(q); await p.waitForTimeout(500); add(await p.evaluate(scan, `поиск «${q}»`)); await inp.fill(''); await p.waitForTimeout(300); }
  }
  await p.locator('.pf-filter-btn button').first().click(); await p.waitForTimeout(400);
  add(await p.evaluate(scan, 'панель'));
  await p.locator('.pf-filter-btn button').first().click(); await p.waitForTimeout(300);
  // R24: прошлая неделя — там есть все статусы, включая «Отложена»; и карточка отложенной задачи
  { await p.locator('.pf-period-arrow:not(.next)').click(); await p.waitForTimeout(600); add(await p.evaluate(scan, 'прошлая неделя'));
    const off = p.locator('.proto-card').filter({ hasText: 'Отложена' }).first();
    if (await off.count()) { await off.locator('[data-proto="title"]').click(); await p.waitForTimeout(900); add(await p.evaluate(scan, 'карточка отложенной')); await p.reload(); await p.waitForTimeout(3500); await p.locator('.pf-period-arrow:not(.next)').click(); await p.waitForTimeout(600); }
    else add(['[прошлая неделя] R24 нет отложенной задачи — проверять нечего']);
    await p.locator('.pf-period-arrow.next').click(); await p.waitForTimeout(600); }
  // меню периода: галочка выбранного пресета
  await p.locator('.pf-period-btn').click(); await p.waitForTimeout(500); add(await p.evaluate(scan, 'меню периода')); await p.keyboard.press('Escape'); await p.mouse.click(700, 80); await p.waitForTimeout(300);
  // меню статуса в карточке
  { const st = p.locator('.pe-status button, .pe-status [class*=Combobox]').nth(1); if (await st.count()) { await st.click(); await p.waitForTimeout(500); add(await p.evaluate(scan, 'меню статуса')); await p.keyboard.press('Escape'); await p.mouse.click(700, 80); await p.waitForTimeout(300); } }
  // сортировка: меню при значении по умолчанию и после другого выбора; в конце — обратно на первый пункт
  {
    const trigger = p.locator('.pf-sort > div > button');
    await trigger.click(); await p.waitForTimeout(400); add(await p.evaluate(scan, 'меню сортировки'));
    await p.locator('.pf-sort-item').nth(2).click(); await p.waitForTimeout(500); add(await p.evaluate(scan, 'сортировка выбрана'));
    await trigger.click(); await p.waitForTimeout(400); add(await p.evaluate(scan, 'меню при выбранной'));
    await p.locator('.pf-sort-item').first().click(); await p.waitForTimeout(400);
  }
  // календарь даты прямо из списка (R18, R19)
  { const d = p.locator('.pe-date-btn').first(); if (await d.count()) { await d.click(); await p.waitForTimeout(600); add(await p.evaluate(scan, 'календарь из списка')); await p.keyboard.press('Escape'); await p.mouse.click(700, 80); await p.waitForTimeout(300); } }
  // R7
  {
    const card = p.locator('.proto-card').first(); const y0 = (await card.boundingBox()).y;
    const tall = await p.evaluate(() => { const c = [...document.querySelectorAll('.proto-card')]; return c.length && c[c.length - 1].getBoundingClientRect().bottom > innerHeight; });
    await card.hover(); await p.mouse.wheel(0, 600); await p.waitForTimeout(400);
    if (tall && Math.abs((await card.boundingBox()).y - y0) < 50) add(['[экран] R7 список не прокручивается колесом']);
    await p.mouse.wheel(0, -2000); await p.waitForTimeout(300);
  }
  // наведение на контролы первой карточки
  const ctrls = p.locator('.proto-card').nth(1).locator('button, [role=button]');
  for (let i = 0; i < await ctrls.count(); i++) { const c = ctrls.nth(i); if (!(await c.isVisible())) continue; await c.hover(); await p.waitForTimeout(150); add((await p.evaluate(hoverCheck)).map((x) => `[наведение] ${x}`)); }
  // выпадашки карточки
  for (const sel of ['.pe-people-btn', '.pe-date-btn', '.pe-links-btn']) {
    const t = p.locator('.proto-card').nth(1).locator(sel).first(); if (!(await t.count())) continue;
    await t.click(); await p.waitForTimeout(500); add(await p.evaluate(scan, sel)); await p.keyboard.press('Escape'); await p.mouse.click(5, 5); await p.waitForTimeout(200);
  }
  // R9: те же выпадашки у нижнего края окна (карточка прокручена вниз)
  for (const sel of ['.pe-people-btn', '.pe-date-btn', '.pe-links-btn']) {
    const cards = p.locator('.proto-card'); const n = await cards.count();
    for (const idx of [0, n - 1]) {
      const t = cards.nth(idx).locator(sel).first(); if (!(await t.count())) continue;
      await t.scrollIntoViewIfNeeded(); await p.evaluate((i) => { const c = document.querySelectorAll('.proto-card')[i]; const sc = c.closest('[class*=AgendaList-root],.pg-cards') || document.scrollingElement; c.scrollIntoView({ block: i === 0 ? 'start' : 'end' }); }, idx);
      await p.waitForTimeout(250); await t.click(); await p.waitForTimeout(450);
      const gap = await p.evaluate((q) => {
        const pop = document.querySelector('.pe-pop'); const btn = document.querySelector(`.proto-card ${q}[aria-expanded="true"]`); if (!pop || !btn) return null;
        const a = pop.getBoundingClientRect(); const b = btn.getBoundingClientRect();
        return Math.round(Math.max(a.top - b.bottom, b.top - a.bottom));
      }, sel);
      if (gap !== null && gap > 12) add([`[${sel}] R9 выпадашка оторвана от кнопки на ${gap} px (карточка ${idx === 0 ? 'вверху' : 'внизу'} списка)`]);
      await p.keyboard.press('Escape'); await p.mouse.click(5, 5); await p.waitForTimeout(200);
    }
  }
  // v43: карточка записи с блоком связей (SUP-395): блок, меню «Добавить связку», модалка выбора
  {
    await p.keyboard.press('Escape'); await p.mouse.click(5, 5);
    const meet = p.locator('.proto-card').filter({ hasText: 'Встреча' }).first();
    if (await meet.count()) {
      await meet.locator('[class*=title]').first().click(); await p.waitForTimeout(800);
      add(await p.evaluate(scan, 'карточка встречи'));
      const card = p.locator('.lk2-card').first();
      if (await card.count()) { await card.hover(); await p.waitForTimeout(200); add(await p.evaluate(scan, 'связь при наведении')); }
      const btn = p.locator('.lk2-head button').first();  // «Добавить задачу»
      if (await btn.count()) {
        await btn.click(); await p.waitForTimeout(400); add(await p.evaluate(scan, 'меню связки'));
        const pickOpt = p.getByText('Привязать существующую').first();
        if (await pickOpt.count()) { await pickOpt.click(); await p.waitForTimeout(500); add(await p.evaluate(scan, 'модалка привязки')); await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
      } else add(['[карточка встречи] блок связей не найден']);
    }
  }
  await b.close();
  console.log(found.size ? [...found].join('\n') : 'Нарушений нет'); process.exitCode = found.size ? 1 : 0;
})();
