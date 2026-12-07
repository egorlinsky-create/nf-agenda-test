// uxlab: админка исследования — ссылки участникам, прогресс, метрики заданий, клики и тепловая карта.
// Данные: сборщик (по ключу), этот браузер или загруженные файлы. Считает всё сама в браузере.
import type { Session, Study, TaskResult } from './types';
import { STUDIES } from './registry';
import { studyUrl, tasksFor } from './study';
import { countedResults } from './runner';
import { fetchRemote, loadAllLocal, mergeSessions, exportJson } from './store';

type Kid = Node | string | number | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, unknown> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c != null && c !== false) el.append(typeof c === 'number' ? String(c) : c);
  return el;
}

type Invite = { pid: string; variant: string; note: string; createdAt: string };
const LS = { invites: (s: string) => `uxlab:admin:invites:${s}`, key: 'uxlab:admin:key', study: 'uxlab:admin:study' };
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* без памяти */ } };

const median = (xs: number[]) => { if (!xs.length) return NaN; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const pct = (x: number) => (Number.isFinite(x) ? `${Math.round(x * 100)}%` : '—');
const num = (x: number, d = 1) => (Number.isFinite(x) ? x.toFixed(d).replace('.', ',') : '—');
const sec = (ms: number) => (Number.isFinite(ms) ? `${Math.round(ms / 1000)} с` : '—');
const OUT: Record<string, string> = { success: 'успех', fail: 'неуспех', giveup: 'сдался', timeout: 'лимит', aborted: 'прервано' };

let study: Study = STUDIES[read(LS.study, '')] ?? Object.values(STUDIES)[0];
let sessions: Session[] = [];
let source = '';
let variantFilter = 'all';
let showPractice = false;
const app = document.getElementById('app')!;

// ---------- данные ----------
async function load(kind: 'remote' | 'local' | 'files', files?: FileList) {
  try {
    if (kind === 'remote') {
      if (!study.collector) throw new Error('В исследовании не указан сборщик');
      const key = (document.getElementById('uxa-key') as HTMLInputElement | null)?.value.trim() || read(LS.key, '');
      write(LS.key, key);
      sessions = await fetchRemote(study.collector, { op: 'all', study: study.id, key });
      source = 'сборщик';
    } else if (kind === 'local') {
      sessions = loadAllLocal(study.id); source = 'этот браузер';
    } else if (files) {
      const lists = await Promise.all([...files].map(async (f) => { const j = JSON.parse(await f.text()); return (Array.isArray(j) ? j : [j]) as Session[]; }));
      sessions = mergeSessions(sessions, ...lists); source = `файлы (${files.length})`;
    }
    sessions = sessions.filter((s) => s.study === study.id);
  } catch (e) { alertBox(String((e as Error).message ?? e)); }
  render();
}
let alertMsg = '';
const alertBox = (m: string) => { alertMsg = m; };

// ---------- рендер ----------
function render() {
  const real = sessions.filter((s) => !!s.practice === showPractice && (variantFilter === 'all' || s.variant === variantFilter));
  const byPid = new Map<string, Session[]>();
  for (const s of real) byPid.set(s.pid, [...(byPid.get(s.pid) ?? []), s]);
  const results: { pid: string; variant: string; r: TaskResult }[] = [];
  byPid.forEach((list, pid) => countedResults(list, showPractice).forEach((r) => results.push({ pid, variant: list[0].variant, r })));

  app.replaceChildren(...[
    header(),
    alertMsg ? h('div', { class: 'uxa-alert' }, alertMsg) : null,
    section('Участники и ссылки', participants(byPid)),
    section('Задания', tasksTable(results)),
    section('Тепловая карта и клики', heat(real)),
    section('Ответы на вопросы', answers(results)),
    section('Заметки модератора и сигналы', notes(real)),
  ].filter((x): x is HTMLElement => !!x));
  alertMsg = '';
}

function header() {
  const sel = h('select', { onchange: (e: Event) => { study = STUDIES[(e.target as HTMLSelectElement).value]; write(LS.study, study.id); sessions = []; render(); } },
    ...Object.values(STUDIES).map((s) => h('option', { value: s.id, selected: s.id === study.id }, s.title)));
  const vsel = h('select', { onchange: (e: Event) => { variantFilter = (e.target as HTMLSelectElement).value; render(); } },
    h('option', { value: 'all' }, 'Все варианты'), ...Object.entries(study.variants).map(([k, v]) => h('option', { value: k, selected: k === variantFilter }, v.label)));
  const file = h('input', { type: 'file', accept: '.json', multiple: true, hidden: true, onchange: (e: Event) => load('files', (e.target as HTMLInputElement).files ?? undefined) });
  return h('header', { class: 'uxa-head' },
    h('h1', {}, 'uxlab · админка'), sel, vsel,
    h('label', { class: 'uxa-muted' }, h('input', { type: 'checkbox', checked: showPractice, onchange: (e: Event) => { showPractice = (e.target as HTMLInputElement).checked; render(); } }), ' только пробные заходы'),
    h('div', { class: 'uxa-src' },
      study.collector ? h('input', { id: 'uxa-key', type: 'password', placeholder: 'Ключ сборщика', value: read(LS.key, '') }) : null,
      study.collector ? h('button', { onclick: () => load('remote') }, 'Загрузить со сборщика') : null,
      h('button', { onclick: () => load('local') }, 'Из этого браузера'),
      h('button', { onclick: () => file.click() }, 'Загрузить файлы'), file,
      sessions.length ? h('button', { onclick: () => exportJson(`uxlab-${study.id}-all.json`, sessions) }, 'Скачать всё') : null),
    h('p', { class: 'uxa-muted' }, source ? `Источник: ${source} · сессий: ${sessions.length}` : 'Данные не загружены'),
  );
}

const section = (title: string, body: Node) => h('section', {}, h('h2', {}, title), body);

// ---------- участники ----------
function participants(byPid: Map<string, Session[]>) {
  const invites = read<Invite[]>(LS.invites(study.id), []);
  const next = () => `P${String(invites.length + 1).padStart(2, '0')}-${Math.random().toString(36).slice(2, 6)}`;
  const variants = Object.keys(study.variants);
  const code = h('input', { value: next(), size: 12 });
  const vsel = h('select', {}, ...variants.map((v, i) => h('option', { value: v, selected: i === invites.length % variants.length }, study.variants[v].label)));
  const note = h('input', { placeholder: 'Примечание (не обязательно, без ФИО)', size: 32 });
  const mod = h('input', { type: 'checkbox', checked: true });
  const base = new URL('./', location.href).href;
  const link = (i: Invite, m: boolean, pr = false) => studyUrl(study, base, i.pid, i.variant, m) + (pr ? '&pr=1' : '');
  const copy = (txt: string, b: HTMLButtonElement) => { void navigator.clipboard.writeText(txt).then(() => { b.textContent = 'Скопировано'; setTimeout(() => { b.textContent = 'Ссылка'; }, 1200); }); };

  const pids = new Set([...invites.map((i) => i.pid), ...byPid.keys()]);
  const total = (v: string) => tasksFor(study, v).length;
  const rows = [...pids].map((pid) => {
    const inv = invites.find((i) => i.pid === pid);
    const list = byPid.get(pid) ?? [];
    const variant = inv?.variant ?? list[0]?.variant ?? '?';
    const doneN = countedResults(list, showPractice).size;
    const status = list.some((s) => s.end === 'done') ? 'завершил' : list.length ? 'в процессе' : 'не начал';
    const last = list.at(-1)?.endedAt ?? list.at(-1)?.startedAt;
    const b = h('button', { class: 'uxa-sm' }, 'Ссылка');
    b.addEventListener('click', () => copy(link({ pid, variant, note: '', createdAt: '' }, mod.checked), b));
    return h('tr', {}, h('td', {}, pid), h('td', {}, variant), h('td', {}, `${doneN} / ${total(variant)}`), h('td', {}, status), h('td', {}, list.length), h('td', {}, last ? new Date(last).toLocaleString('ru') : '—'), h('td', { class: 'uxa-muted' }, inv?.note ?? ''), h('td', {}, b));
  });

  const add = h('button', {}, 'Создать ссылку');
  add.addEventListener('click', () => {
    const i: Invite = { pid: code.value.trim(), variant: vsel.value, note: note.value.trim(), createdAt: new Date().toISOString() };
    if (!i.pid || invites.some((x) => x.pid === i.pid)) { alertBox('Такой код уже есть'); render(); return; }
    write(LS.invites(study.id), [...invites, i]);
    void navigator.clipboard?.writeText(link(i, mod.checked)).catch(() => undefined);
    render();
  });
  const practice = h('button', { class: 'uxa-sm' }, 'Ссылка для пробы');
  practice.addEventListener('click', () => copy(link({ pid: 'TEST', variant: vsel.value, note: '', createdAt: '' }, true, true), practice));

  return h('div', {},
    h('div', { class: 'uxa-form' }, code, vsel, note, h('label', {}, mod, ' режим модератора'), add, practice),
    h('p', { class: 'uxa-muted' }, 'Ссылка копируется при создании. Код в ссылке — это и есть участник: по нему склеиваются повторные заходы. Список ссылок хранится в этом браузере.'),
    h('table', {}, h('thead', {}, h('tr', {}, ...['Код', 'Вариант', 'Задания', 'Статус', 'Попыток', 'Последняя активность', 'Примечание', ''].map((x) => h('th', {}, x)))), h('tbody', {}, ...rows)),
  );
}

// ---------- задания ----------
function tasksTable(results: { pid: string; variant: string; r: TaskResult }[]) {
  const csv: string[][] = [['pid', 'variant', 'task', 'outcome', 'sec', 'clicks', 'miss', 'rage', 'seq', 'answer']];
  results.forEach(({ pid, variant, r }) => csv.push([pid, variant, r.task, r.outcome ?? '', String(Math.round(((r.end ?? r.start) - r.start) / 1000)), String(r.clicks), String(r.miss), String(r.rage), String(r.seq ?? ''), (r.answer ?? '').replace(/[\n;]/g, ' ')]));
  const rows = study.tasks.map((t) => {
    const rs = results.filter((x) => x.r.task === t.id).map((x) => x.r);
    const n = rs.length;
    const ok = rs.filter((r) => r.outcome === 'success');
    const sr = n ? ok.length / n : NaN;
    const seq = avg(rs.map((r) => r.seq!).filter((x) => x != null));
    const time = median(ok.map((r) => (r.end ?? r.start) - r.start));
    const clicks = median(rs.map((r) => r.clicks));
    const allClicks = rs.reduce((a, r) => a + r.clicks, 0);
    const missRate = allClicks ? rs.reduce((a, r) => a + r.miss, 0) / allClicks : NaN;
    const flag = n > 0 && (sr < study.thresholds.success || seq < study.thresholds.seq);
    return h('tr', { class: flag ? 'uxa-flag' : '' },
      h('td', {}, h('b', {}, t.id), ' ', t.text, t.variants ? h('span', { class: 'uxa-muted' }, ` (${t.variants.join(', ')})`) : null),
      h('td', {}, n), h('td', {}, pct(sr)), h('td', {}, sec(time)), h('td', {}, num(clicks, 0)), h('td', {}, pct(missRate)),
      h('td', {}, rs.filter((r) => r.outcome === 'giveup' || r.outcome === 'timeout').length), h('td', {}, num(seq)), h('td', { class: 'uxa-muted' }, (t.hypothesis ?? []).join(', ')));
  });
  return h('div', {},
    h('table', {}, h('thead', {}, h('tr', {}, ...['Задание', 'N', 'Успех', 'Медиана времени (успешные)', 'Клики', 'Промахи', 'Сдались / лимит', 'SEQ', 'Гипотеза'].map((x) => h('th', {}, x)))), h('tbody', {}, ...rows)),
    h('p', { class: 'uxa-muted' }, `Красным — ниже порогов исследования: успех < ${pct(study.thresholds.success)} или SEQ < ${study.thresholds.seq}. При 5–6 участниках это сигнал, а не процент по всем пользователям. В расчёт идёт первое прохождение каждого задания.`),
    h('button', { onclick: () => exportJson(`uxlab-${study.id}-tasks.json`, csv) }, 'Скачать таблицу'),
  );
}

// ---------- тепловая карта ----------
type Click = { x: number; y: number; vw: number; vh: number; id: string; miss: boolean; task?: string; scr?: string };
function heat(real: Session[]) {
  const clicks: Click[] = real.flatMap((s) => s.events.filter((e) => e.k === 'click').map((e) => e.d as Click));
  const taskSel = h('select', {}, h('option', { value: '' }, 'Все задания'), ...study.tasks.map((t) => h('option', { value: t.id }, `${t.id} — ${t.text.slice(0, 50)}`)));
  const screens = [...new Set(clicks.map((c) => c.scr ?? ''))];
  const scrSel = h('select', {}, h('option', { value: '*' }, 'Все экраны'), ...screens.map((s) => h('option', { value: s }, s || 'начальный')));
  const W = 1440; const H = 900; const scale = 0.62;
  const frame = h('iframe', { src: `./?${study.base}`, width: W, height: H, class: 'uxa-frame', style: `transform:scale(${scale});`, tabindex: -1 });
  const canvas = h('canvas', { width: W, height: H, class: 'uxa-canvas', style: `transform:scale(${scale});` });
  const box = h('div', { class: 'uxa-heatbox', style: `width:${W * scale}px;height:${H * scale}px` }, frame, canvas);
  const table = h('tbody');
  const draw = () => {
    const list = clicks.filter((c) => (!taskSel.value || c.task === taskSel.value) && (scrSel.value === '*' || (c.scr ?? '') === scrSel.value));
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, W, H);
    // точки с прозрачностью → раскраска по плотности (как simpleheat)
    const r = 28;
    for (const c of list) {
      const x = (c.x / c.vw) * W; const y = (c.y / c.vh) * H;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const img = ctx.getImageData(0, 0, W, H); const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3] / 255; if (!a) continue;
      const t = Math.min(1, a * 1.6);
      d[i] = Math.round(255 * Math.min(1, t * 2)); d[i + 1] = Math.round(255 * (t < 0.5 ? t * 2 : 2 - t * 2)); d[i + 2] = Math.round(255 * Math.max(0, 1 - t * 3));
      d[i + 3] = Math.round(Math.min(1, a * 2.2) * 200);
    }
    ctx.putImageData(img, 0, 0);
    for (const c of list.filter((x) => x.miss)) { ctx.strokeStyle = '#0f172a'; ctx.beginPath(); ctx.arc((c.x / c.vw) * W, (c.y / c.vh) * H, 4, 0, Math.PI * 2); ctx.stroke(); }
    const by = new Map<string, { n: number; miss: number }>();
    list.forEach((c) => { const v = by.get(c.id) ?? { n: 0, miss: 0 }; v.n++; if (c.miss) v.miss++; by.set(c.id, v); });
    table.replaceChildren(...[...by.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 25).map(([id, v]) => h('tr', {}, h('td', {}, id), h('td', {}, v.n), h('td', {}, pct(v.n / Math.max(1, list.length))), h('td', {}, v.miss || ''))));
  };
  taskSel.addEventListener('change', draw); scrSel.addEventListener('change', draw);
  setTimeout(draw);
  return h('div', {},
    h('div', { class: 'uxa-form' }, taskSel, scrSel, h('span', { class: 'uxa-muted' }, `кликов: ${clicks.length}`)),
    h('div', { class: 'uxa-heat' }, box,
      h('table', { class: 'uxa-ids' }, h('thead', {}, h('tr', {}, ...['Элемент', 'Клики', 'Доля', 'Промахи'].map((x) => h('th', {}, x)))), table)),
    h('p', { class: 'uxa-muted' }, 'Подложка — стартовый экран прототипа 1440×900; координаты приведены к ширине и высоте окна участника. Кружки — клики мимо интерактивных элементов. Таблица по элементам не зависит от размера окна.'),
  );
}

// ---------- ответы ----------
function answers(results: { pid: string; variant: string; r: TaskResult }[]) {
  const asks = study.tasks.filter((t) => t.ask);
  return h('div', {}, ...asks.map((t) => h('div', { class: 'uxa-ask' }, h('p', {}, h('b', {}, `${t.id}. `), t.ask!.q),
    h('ul', {}, ...results.filter((x) => x.r.task === t.id).map((x) => h('li', {}, h('span', { class: 'uxa-muted' }, `${x.pid} (${x.variant}): `), x.r.answer || '—', x.r.correct == null ? null : x.r.correct ? ' ✓' : ' ✗'))))));
}

// ---------- заметки и сигналы ----------
function notes(real: Session[]) {
  const items = real.flatMap((s) => s.events.filter((e) => e.k === 'note' || e.k === 'rage' || e.k === 'idle').map((e) => ({ s, e })));
  if (!items.length) return h('p', { class: 'uxa-muted' }, 'Пока нет. Заметки модератор ставит клавишами N, P, Q в режиме модератора.');
  const label: Record<string, string> = { note: 'заметка', problem: 'проблема', quote: 'цитата' };
  return h('table', {}, h('tbody', {}, ...items.map(({ s, e }) => {
    const d = e.d as Record<string, unknown>;
    const what = e.k === 'note' ? `${label[String(d.type)] ?? 'заметка'}: ${d.text}` : e.k === 'rage' ? `злой клик: ${d.id}` : `бездействие ${d.sec} с`;
    const task = s.events.filter((x) => x.k === 'task' && x.t <= e.t).at(-1)?.d as Record<string, unknown> | undefined;
    return h('tr', {}, h('td', {}, s.pid), h('td', {}, task?.phase === 'start' ? String(task.id) : '—'), h('td', {}, sec(e.t)), h('td', {}, what));
  })));
}

render();
