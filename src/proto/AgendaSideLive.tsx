// ПРОТОТИП 10.11 UXU-57 (v4, по аудиту UX/UI): правый блок «Плана встреч и задач».
// Вкладки «План / Статистика». Дата с иконкой календаря — кнопка: окно «Ближайшие / День / Неделя / Месяц» + календарь + «Сегодня».
// «Ближайшие» — план: неделя от сегодня (меньше 5 событий — до ближайших, не дальше 30 дней), без завершённых и отменённых.
// Просроченные — одной строкой-ссылкой: включает фильтр «Просрочено» в основном списке.
// Строка: полоса типа (встреча Positive, задача Primary), название, справа только время встречи / «N дн.» просрочки / галочка завершённой.
// Настоящие компоненты: Button, DateRangeFinance (как в AgendaDaySelector), Segmented из фильтров, иконки НФ; клик — та же карточка.
import React, { useEffect, useRef, useState } from 'react';
import cl from 'classnames';
import {
  addDays, addMonths, addQuarters, addWeeks, addYears, endOfMonth, endOfQuarter, endOfWeek, endOfYear, format, getQuarter, isSameDay,
  startOfDay, startOfMonth, startOfQuarter, startOfWeek, startOfYear,
} from 'date-fns';
import { ru } from 'date-fns/locale';
import type { Locale } from 'date-fns/locale/types';
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, LineController, Tooltip, Filler } from 'chart.js';
import { Button, IButton } from '@finance/toolkit/button';
import { DateRangeFinance, IDateRangeFinanceChangeParams } from '@finance/toolkit/date-picker-finance';
import { Calendar, Check, Chk, Close } from '@finance/icons';
import { Segmented } from '../live-filters';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, LineController, Tooltip, Filler);

type Mode = 'soon' | 'day' | 'week' | 'month' | 'quarter' | 'year';
type Tab = 'plan' | 'stats';
// Один период на весь блок; во вкладке, где масштаба нет, подставляем ближайший
const PLAN_MODES: Mode[] = ['soon', 'day', 'week', 'month'];
const STAT_MODES: Mode[] = ['week', 'month', 'quarter', 'year'];
const effMode = (tab: Tab, m: Mode): Mode => (tab === 'plan'
  ? (m === 'quarter' || m === 'year' ? 'month' : m)
  : (m === 'soon' ? 'month' : m === 'day' ? 'week' : m));

// Демо-«сегодня»: данные прототипа — ноябрь 2026
export const TODAY = new Date(2026, 10, 10);
const SOON_MIN = 5;
const SOON_MAX_DAYS = 30;

const STATUS_LABEL: Record<string, string> = { draft: 'Черновик', planned: 'Запланирована', in_progress: 'В работе', postponed: 'Отложена', completed: 'Завершена', cancelled: 'Отменена' };
const isDone = (a: any) => a.common.status === 'completed';
const isCancelled = (a: any) => a.common.status === 'cancelled';
const isClosed = (a: any) => isDone(a) || isCancelled(a);
const whenOf = (a: any): Date | null => {
  // UXU-54: отложенная задача стоит в плане по дате возврата
  const s = a.common.type === 'meeting' ? a.meeting?.meetingStartAt : (a.common.status === 'postponed' ? a.task?.returnDate : a.task?.plannedDueDate);
  return s ? new Date(s.length <= 10 ? `${s}T00:00:00` : s) : null;
};
// тот же признак, что у фильтра «Просрочено» в основном списке
const isOverdue = (a: any) => a.common.type === 'task' && !isClosed(a) && !!a.indicators?.isOverdue;
const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());
const cleanTitle = (t: string) => String(t).replace(/ #\d+$/, '');

type Item = { a: any; d: Date };
const items = (data: any[]): Item[] => data.map((a) => ({ a, d: whenOf(a) as Date })).filter((x) => x.d)
  .sort((x, y) => +startOfDay(x.d) - +startOfDay(y.d) || (x.a.common.type === y.a.common.type ? +x.d - +y.d : x.a.common.type === 'meeting' ? -1 : 1));

const soonRange = (all: Item[]) => {
  const start = startOfDay(TODAY);
  let end = addDays(start, 6);
  const ahead = all.filter((x) => x.d >= start && !isClosed(x.a));
  const inWeek = ahead.filter((x) => x.d < addDays(end, 1)).length;
  if (inWeek < SOON_MIN) {
    const limit = addDays(start, SOON_MAX_DAYS - 1);
    const nth = ahead.filter((x) => x.d < addDays(limit, 1))[SOON_MIN - 1];
    end = nth ? startOfDay(nth.d) : limit;
  }
  return { start, end, extended: inWeek < SOON_MIN };
};
const rangeOf = (mode: Mode, anchor: Date, all: Item[]) => {
  if (mode === 'soon') return soonRange(all);
  if (mode === 'week') return { start: startOfWeek(anchor, { weekStartsOn: 1 }), end: startOfDay(endOfWeek(anchor, { weekStartsOn: 1 })), extended: false };
  if (mode === 'month') return { start: startOfMonth(anchor), end: startOfDay(endOfMonth(anchor)), extended: false };
  if (mode === 'quarter') return { start: startOfQuarter(anchor), end: startOfDay(endOfQuarter(anchor)), extended: false };
  if (mode === 'year') return { start: startOfYear(anchor), end: startOfDay(endOfYear(anchor)), extended: false };
  return { start: startOfDay(anchor), end: startOfDay(anchor), extended: false };
};
const shift = (mode: Mode, d: Date, dir: 1 | -1) => (mode === 'year' ? addYears(d, dir) : mode === 'quarter' ? addQuarters(d, dir) : mode === 'month' ? addMonths(d, dir) : mode === 'day' ? addDays(d, dir) : addWeeks(d, dir));

const yearTail = (d: Date) => (d.getFullYear() === TODAY.getFullYear() ? '' : ` ${d.getFullYear()}`);
const spanLabel = (start: Date, end: Date) => (start.getMonth() === end.getMonth()
  ? `${format(start, 'd')}–${format(end, 'd MMMM', { locale: ru })}${yearTail(end)}`
  : `${format(start, 'd MMM', { locale: ru })} – ${format(end, 'd MMM', { locale: ru })}${yearTail(end)}`).replace(/\./g, '');
const periodLabel = (mode: Mode, anchor: Date, all: Item[]) => {
  const { start, end } = rangeOf(mode, anchor, all);
  if (mode === 'day') return cap(`${format(anchor, 'EEEEEE, d MMMM', { locale: ru })}${yearTail(anchor)}`);
  if (mode === 'month') return cap(format(anchor, 'LLLL yyyy', { locale: ru }));
  if (mode === 'quarter') return `${['I', 'II', 'III', 'IV'][getQuarter(anchor) - 1]} квартал ${anchor.getFullYear()}`;
  if (mode === 'year') return `${anchor.getFullYear()} год`;
  return spanLabel(start, end);
};
const MODE_CAPTION: Record<Mode, string> = { soon: 'Ближайшие', day: 'День', week: 'Неделя', month: 'Месяц', quarter: 'Квартал', year: 'Год' };
const SUM_PREFIX: Record<Mode, string> = { soon: 'За 7 дней', day: 'За день', week: 'На неделе', month: 'В месяце', quarter: 'В квартале', year: 'За год' };

const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10; const m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? few : many;
};
const EMPTY_TEXT: Record<Mode, string> = {
  soon: 'В ближайшие 30 дней ничего не запланировано',
  day: 'На этот день ничего не запланировано',
  week: 'На этой неделе ничего не запланировано',
  month: 'В этом месяце ничего не запланировано',
  quarter: 'В этом квартале ничего не запланировано',
  year: 'В этом году ничего не запланировано',
};

// ---------- Окно периода: вид + календарь + «Сегодня» (ширина блока) ----------
const PeriodPopover = ({ modes, mode, range, onMode, onDate, onToday, onClose, anchorRef }: {
  modes: Mode[]; mode: Mode; range: { start: Date; end: Date }; onMode: (m: Mode) => void; onDate: (d: Date) => void; onToday: () => void; onClose: () => void; anchorRef: React.RefObject<HTMLElement>;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const out = (e: MouseEvent) => { const t = e.target as Node; if (!ref.current?.contains(t) && !anchorRef.current?.contains(t)) onClose(); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', out, true); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', out, true); document.removeEventListener('keydown', esc); };
  }, []);
  const changed = (x?: Date, y?: Date) => !!x && (!y || !isSameDay(x, y));
  return (
    <div ref={ref} className="as-pop" role="dialog" aria-label="Период">
      <Segmented<Mode> full size="s" ariaLabel="Показать" value={mode} onChange={onMode}
        items={modes.map((m) => ({ value: m, label: MODE_CAPTION[m] }))} />
      <div className="as-pop-cal" translate="no">
        <DateRangeFinance key={`${mode}-${+range.start}-${+range.end}`} data={{ startDate: range.start, endDate: range.end }}
          onChange={(v: IDateRangeFinanceChangeParams) => {
            const d = changed(v.startDate, range.start) ? v.startDate : changed(v.endDate, range.end) ? v.endDate : (v.startDate ?? v.endDate);
            if (d) onDate(d);
          }} locale={ru as Locale} dateDisplayFormat="dd.MM.yyyy" />
      </div>
      <div className="as-pop-foot">
        <Button size={IButton.Size.Small} color={IButton.Color.Secondary} onClick={onToday}>Сегодня</Button>
      </div>
    </div>
  );
};

const NavArrow = ({ dir, label, onClick, hidden }: { dir: 1 | -1; label: string; onClick: () => void; hidden?: boolean }) => (
  <span className={cl('as-arrow-btn', { 'is-hidden': hidden })} aria-hidden={hidden || undefined}>
    <Button size={IButton.Size.Small} color={IButton.Color.Ghost} isSquareButton ariaLabel={label}
      iconLeft={<span className={cl('as-arrow', dir < 0 ? 'is-prev' : 'is-next')}><Chk /></span>} onClick={onClick} />
  </span>
);

// ---------- Шапка плана: стрелки (в «Ближайших» скрыты) + дата-кнопка ----------
const PlanNav = ({ mode, note, anchor, all, onShift, open, setOpen, btnRef }: {
  mode: Mode; note?: string; anchor: Date; all: Item[]; onShift: (dir: 1 | -1) => void; open: boolean; setOpen: (v: boolean) => void; btnRef: React.RefObject<HTMLButtonElement>;
}) => {
  const word = mode === 'day' ? 'день' : mode === 'month' ? 'месяц' : mode === 'quarter' ? 'квартал' : mode === 'year' ? 'год' : 'неделя';
  const prev = word === 'неделя' ? 'Предыдущая неделя' : `Предыдущий ${word}`;
  const next = word === 'неделя' ? 'Следующая неделя' : `Следующий ${word}`;
  return (
    <div className="as-nav">
      <NavArrow dir={-1} label={prev} onClick={() => onShift(-1)} hidden={mode === 'soon'} />
      <button ref={btnRef} type="button" className={cl('as-date', { 'is-open': open })} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="as-date-cap">{note ?? MODE_CAPTION[mode]}</span>
        <span className="as-date-row">
          <span className="as-period-label" aria-live="polite">{periodLabel(mode, anchor, all)}</span>
          <span className="as-date-ic"><Calendar width={16} height={16} /></span>
        </span>
      </button>
      <NavArrow dir={1} label={next} onClick={() => onShift(1)} hidden={mode === 'soon'} />
    </div>
  );
};

// ---------- Строка: полоса типа, название, справа только то, что что-то сообщает ----------
const Row = ({ a, active, onOpen }: { a: any; active: boolean; onOpen: (a: any) => void }) => {
  const meeting = a.common.type === 'meeting';
  const d = whenOf(a);
  const overdue = isOverdue(a);
  const days = a.indicators?.overdueDays ?? 0;
  const right = overdue
    ? <span className="as-when is-late">{`${days} дн.`}</span>
    : isDone(a) ? <span className="as-when is-ic" aria-label="Завершена"><Check width={14} height={14} /></span>
      : meeting && d ? <span className="as-when">{format(d, 'HH:mm')}</span> : null;
  const hint = [
    cleanTitle(a.common.title),
    `${meeting ? 'Встреча' : 'Задача'} · ${STATUS_LABEL[a.common.status] ?? ''}`,
    meeting && d ? `Начало ${format(d, 'd MMMM, HH:mm', { locale: ru })}` : a.common.status === 'postponed' && d ? `Вернуться ${format(d, 'd MMMM', { locale: ru })}` : d ? `Срок ${format(d, 'd MMMM', { locale: ru })}` : '',
    overdue ? `Просрочена на ${days} дн.` : '',
  ].filter(Boolean).join('\n');
  return (
    <button type="button" title={hint} aria-label={hint.replace(/\n/g, '. ')}
      className={cl('as-row', { 'is-done': isDone(a), 'is-cancel': isCancelled(a), 'is-active': active })} onClick={() => onOpen(a)}>
      <span className={cl('as-type', meeting ? 'is-meeting' : 'is-task')} />
      <span className="as-name">{cleanTitle(a.common.title)}</span>
      {right}
    </button>
  );
};

const dayTitle = (d: Date) => {
  const date = format(d, 'd MMMM', { locale: ru });
  if (isSameDay(d, TODAY)) return `Сегодня, ${date}`;
  if (isSameDay(d, addDays(TODAY, 1))) return `Завтра, ${date}`;
  return cap(`${format(d, 'EEEEEE, d MMMM', { locale: ru })}${yearTail(d)}`);
};

const Agenda = ({ mode, anchor, all, activeId, onOpen }: { mode: Mode; anchor: Date; all: Item[]; activeId: number | null; onOpen: (a: any) => void }) => {
  const [overOn, setOverOn] = useState(false);
  useEffect(() => {
    const on = (e: Event) => setOverOn(!!(e as CustomEvent).detail);
    window.addEventListener('proto:overdue-state', on);
    return () => window.removeEventListener('proto:overdue-state', on);
  }, []);
  const { start, end, extended } = rangeOf(mode, anchor, all);
  const inRange = all.filter((x) => x.d >= start && x.d < addDays(end, 1) && (mode !== 'soon' || !isClosed(x.a)));
  const overdueN = mode === 'soon' ? all.filter((x) => isOverdue(x.a)).length : 0;
  const meetings = inRange.filter((x) => x.a.common.type === 'meeting').length;
  const tasks = inRange.length - meetings;
  const groups = mode === 'day'
    ? [{ key: 'd', title: '', today: false, list: inRange }]
    : inRange.reduce<{ key: string; title: string; today: boolean; list: Item[] }[]>((acc, x) => {
      const key = format(x.d, 'yyyy-MM-dd');
      const g = acc.find((y) => y.key === key);
      if (g) g.list.push(x); else acc.push({ key, title: dayTitle(x.d), today: isSameDay(x.d, TODAY), list: [x] });
      return acc;
    }, []);
  const prefix = mode === 'soon' && extended ? `До ${format(end, 'd MMMM', { locale: ru })}` : SUM_PREFIX[mode];
  return (
    <>
      <div className="as-sum">
        {inRange.length ? `${prefix}: ${meetings} ${plural(meetings, 'встреча', 'встречи', 'встреч')}, ${tasks} ${plural(tasks, 'задача', 'задачи', 'задач')}` : ' '}
      </div>
      <div className="as-list">
        {overdueN > 0 && (
          <button type="button" className={cl('as-over', { 'is-on': overOn })} aria-pressed={overOn}
            title={overOn ? 'Убрать фильтр «Просрочено» в списке' : 'Показать просроченные задачи в списке слева'}
            onClick={() => window.dispatchEvent(new CustomEvent('proto:filter-overdue', { detail: !overOn }))}>
            <span className="as-over-text">
              <span>{`Просрочено: ${overdueN} ${plural(overdueN, 'задача', 'задачи', 'задач')}`}</span>
              <span className="as-over-sub">{overOn ? 'Показаны в списке слева' : 'Показать в списке'}</span>
            </span>
            {overOn ? <span className="as-over-x" aria-hidden><Close width={12} height={12} /></span> : <span className="as-arrow is-next"><Chk /></span>}
          </button>
        )}
        {inRange.length === 0 && (
          <div className="as-empty">
            <span className="as-empty-icon"><Calendar width={32} height={32} /></span>
            <span className="as-empty-title">{EMPTY_TEXT[mode]}</span>
          </div>
        )}
        {mode === 'soon' && inRange.length > 0 && !inRange.some((x) => isSameDay(x.d, TODAY)) && (
          <div className="as-group"><div className="as-group-title is-today">{dayTitle(TODAY)}</div><div className="as-none">Ничего не запланировано</div></div>
        )}
        {groups.filter((g) => g.list.length).map((g) => (
          <div key={g.key} className="as-group">
            {g.title && <div className={cl('as-group-title', { 'is-today': g.today })}>{g.title}</div>}
            {g.list.map((x) => <Row key={x.a.common.id} a={x.a} active={activeId === x.a.common.id} onOpen={onOpen} />)}
          </div>
        ))}
      </div>
    </>
  );
};

// ---------- Статистика: итоги выбранного периода (задачи по сроку, встречи по дате) ----------
const MiniLine = ({ labels, values, label }: { labels: string[]; values: number[]; label: string }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return undefined;
    const chart = new ChartJS(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          data: values, borderColor: '#4B50D8', pointBackgroundColor: '#4B50D8', pointRadius: 3, pointHoverRadius: 4, pointBorderColor: '#FFFFFF', pointBorderWidth: 1, cubicInterpolationMode: 'monotone', fill: true,
          backgroundColor: (c: any) => {
            const { ctx: cx, chartArea } = c.chart;
            if (!chartArea) return 'rgba(0,0,0,0)';
            const g = cx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
            g.addColorStop(0, 'rgba(75, 80, 216, 0.25)'); g.addColorStop(1, 'rgba(75, 80, 216, 0)');
            return g;
          },
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: { duration: 300 },
        plugins: { legend: { display: false }, tooltip: { displayColors: false, backgroundColor: '#060728', cornerRadius: 8, callbacks: { label: (t: any) => `${label}: ${t.formattedValue}` } } },
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: '#64748B', font: { size: 12, family: 'PT Root UI' }, maxRotation: 0, autoSkip: true, maxTicksLimit: 6 } },
          y: { display: false, beginAtZero: true },
        },
      },
    });
    return () => chart.destroy();
  }, [labels.join(), values.join(), label]);
  return <canvas ref={ref} />;
};

type Tally = { done: number; overdue: number; left: number; postponed: number; held: number; planned: number; cancelled: number };
const ZERO: Tally = { done: 0, overdue: 0, left: 0, postponed: 0, held: 0, planned: 0, cancelled: 0 };
const REAL_FROM = new Date(2026, 9, 1);
const REAL_TO = new Date(2026, 10, 30);
// Демо: в октябре–ноябре 2026 — настоящие записи прототипа; вне них — ровный синтетический фон
const rnd = (d: Date, k: number) => { const x = Math.sin((+startOfDay(d) / 864e5) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
const synthDay = (d: Date): Tally => {
  const wd = d.getDay(); if (wd === 0 || wd === 6) return ZERO;
  const past = d < startOfDay(TODAY);
  const t = rnd(d, 1) < 0.55 ? 1 : 0; const m = rnd(d, 2) < 0.18 ? 1 : 0;
  return past
    ? { ...ZERO, done: t && rnd(d, 3) < 0.9 ? 1 : 0, overdue: t && rnd(d, 3) >= 0.9 ? 1 : 0, held: m }
    : { ...ZERO, left: t, planned: m };
};
const tallyItem = (x: Item): Tally => {
  const a = x.a;
  if (a.common.type === 'task') {
    if (isCancelled(a)) return ZERO;
    return isDone(a) ? { ...ZERO, done: 1 } : isOverdue(a) ? { ...ZERO, overdue: 1 } : a.common.status === 'postponed' ? { ...ZERO, postponed: 1 } : { ...ZERO, left: 1 };
  }
  if (isCancelled(a)) return { ...ZERO, cancelled: 1 };
  return x.d < TODAY && !isSameDay(x.d, TODAY) ? { ...ZERO, held: 1 } : { ...ZERO, planned: 1 };
};
const add = (a: Tally, b: Tally): Tally => ({ done: a.done + b.done, overdue: a.overdue + b.overdue, left: a.left + b.left, postponed: a.postponed + b.postponed, held: a.held + b.held, planned: a.planned + b.planned, cancelled: a.cancelled + b.cancelled });
const tallyRange = (all: Item[], start: Date, end: Date): Tally => {
  let t = ZERO;
  for (let d = startOfDay(start); d <= end; d = addDays(d, 1)) {
    if (d >= REAL_FROM && d <= REAL_TO) t = all.filter((x) => isSameDay(x.d, d)).reduce((s, x) => add(s, tallyItem(x)), t);
    else t = add(t, synthDay(d));
  }
  return t;
};

const Bars = ({ title, total, rows }: { title: string; total: number; rows: { label: string; n: number; color: string }[] }) => (
  <div className="as-card as-bars">
    <div className="as-total"><span>{title}</span><b>{total}</b></div>
    {rows.map((b) => (
      <div key={b.label} className="as-bar">
        <div className="as-bar-head"><span><i style={{ background: b.color }} />{b.label}</span><b>{b.n}</b></div>
        <div className="as-bar-track"><div className="as-bar-fill" style={{ width: total ? `${(b.n / total) * 100}%` : 0, background: b.color }} /></div>
      </div>
    ))}
  </div>
);

const Stats = ({ mode, anchor, all, note }: { mode: Mode; anchor: Date; all: Item[]; note?: string }) => {
  const [yearByMonth, setYearByMonth] = useState(false);
  const [menu, setMenu] = useState(false);
  const { start, end } = rangeOf(mode, anchor, all);
  const t = tallyRange(all, start, end);
  const tasks = t.done + t.overdue + t.left + t.postponed;
  const meets = t.held + t.planned + t.cancelled;
  // шаг графика: месяц — по неделям, квартал — по месяцам, год — по кварталам или месяцам, неделя — без графика
  const buckets: { label: string; s: Date; e: Date }[] = [];
  if (mode === 'month') {
    for (let w = startOfWeek(start, { weekStartsOn: 1 }); w <= end; w = addWeeks(w, 1)) {
      const s = w < start ? start : w; const e = addDays(w, 6) > end ? end : addDays(w, 6);
      buckets.push({ label: format(s, 'd MMM', { locale: ru }).replace('.', ''), s, e });
    }
  }
  if (mode === 'quarter' || (mode === 'year' && yearByMonth)) {
    for (let m = start; m <= end; m = addMonths(m, 1)) buckets.push({ label: format(m, 'LLL', { locale: ru }).replace('.', ''), s: m, e: startOfDay(endOfMonth(m)) });
  }
  if (mode === 'year' && !yearByMonth) {
    for (let q = start; q <= end; q = addQuarters(q, 1)) buckets.push({ label: `${['I', 'II', 'III', 'IV'][getQuarter(q) - 1]} кв.`, s: q, e: startOfDay(endOfQuarter(q)) });
  }
  const series = buckets.map((b) => tallyRange(all, b.s, b.e).done);
  const step = mode === 'month' ? 'по неделям' : mode === 'quarter' || yearByMonth ? 'по месяцам' : 'по кварталам';
  return (
    <div className="as-stats">
      <div className={cl('as-sum', { 'is-note': !!note })}>{note ?? `${SUM_PREFIX[mode]}: ${tasks} ${plural(tasks, 'задача', 'задачи', 'задач')}, ${meets} ${plural(meets, 'встреча', 'встречи', 'встреч')}`}</div>
      {tasks + meets === 0 ? (
        <div className="as-empty"><span className="as-empty-title">За этот период нет встреч и задач</span></div>
      ) : (
        <>
          <Bars title="Задачи со сроком в периоде" total={tasks} rows={[
            { label: 'Выполнено', n: t.done, color: '#10B981' },
            { label: 'Просрочено', n: t.overdue, color: '#DC2626' },
            { label: 'Осталось', n: t.left, color: '#4B50D8' },
            ...(t.postponed ? [{ label: 'Отложено', n: t.postponed, color: '#6366F1' }] : []),
          ]} />
          <Bars title="Встречи в периоде" total={meets} rows={[
            { label: 'Проведено', n: t.held, color: '#10B981' },
            { label: 'Запланировано', n: t.planned, color: '#4B50D8' },
            ...(t.cancelled ? [{ label: 'Отменено', n: t.cancelled, color: '#94A3B8' }] : []),
          ]} />
          {buckets.length > 1 && (
            <div className="as-card as-chart">
              <div className="as-chart-head">
                <span className="as-chart-title">Выполнено задач</span>
                {mode === 'year' ? (
                  <span className="as-menu-wrap">
                    <button type="button" className="as-menu-btn" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
                      {step}<span className={cl('as-arrow', menu ? 'is-up' : 'is-down')}><Chk /></span>
                    </button>
                    {menu && (
                      <span className="as-menu" role="menu">
                        {[false, true].map((m) => (
                          <button key={String(m)} type="button" role="menuitemradio" aria-checked={m === yearByMonth} className={cl('as-menu-item', { on: m === yearByMonth })}
                            onClick={() => { setYearByMonth(m); setMenu(false); }}>{m ? 'по месяцам' : 'по кварталам'}</button>
                        ))}
                      </span>
                    )}
                  </span>
                ) : <span className="as-chart-step">{step}</span>}
              </div>
              <div className="as-chart-box"><MiniLine labels={buckets.map((b) => b.label)} values={series} label="Выполнено" /></div>
            </div>
          )}
          <div className="as-foot-note">Задачи считаем по сроку, встречи — по дате. Фильтры списка не влияют.</div>
        </>
      )}
    </div>
  );
};

// ---------- Блок целиком: один период над вкладками «План / Статистика» ----------
const SUBST: Partial<Record<Mode, string>> = {
  soon: 'Для статистики — текущий месяц',
  day: 'Для статистики — вся неделя',
  quarter: 'В плане — по месяцам',
  year: 'В плане — по месяцам',
};
export const AgendaSideLive = ({ data, onOpen }: { data: any[]; onOpen: (a: any) => void }) => {
  const [tab, setTab] = useState<Tab>('plan');
  const [mode, setMode] = useState<Mode>('soon');
  const [anchor, setAnchor] = useState<Date>(TODAY);
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const all = items(data);
  const eff = effMode(tab, mode);
  const note = eff !== mode ? SUBST[mode] : undefined;
  useEffect(() => {
    const on = (e: Event) => setActiveId((e as CustomEvent).detail ?? null);
    window.addEventListener('proto:active-activity', on);
    return () => window.removeEventListener('proto:active-activity', on);
  }, []);
  // стрелки листают видимый масштаб и закрепляют его
  const onShift = (dir: 1 | -1) => { setMode(eff); setAnchor((d) => shift(eff, d, dir)); };
  return (
    <aside className="as-root" aria-label="Встречи и задачи за период">
      <div className="as-anchor">
        <PlanNav mode={eff} anchor={anchor} all={all} onShift={onShift} open={open} setOpen={setOpen} btnRef={btnRef} />
        {open && (
          <PeriodPopover modes={tab === 'plan' ? PLAN_MODES : STAT_MODES} mode={eff} range={rangeOf(eff, anchor, all)} anchorRef={btnRef} onClose={() => setOpen(false)}
            onMode={(m) => { setMode(m); if (m === 'soon') setAnchor(TODAY); }}
            onDate={(d) => { setAnchor(d); if (eff === 'soon') setMode('day'); setOpen(false); }}
            onToday={() => { setMode(tab === 'plan' ? 'soon' : eff); setAnchor(TODAY); setOpen(false); }} />
        )}
      </div>
      <Segmented<Tab> full size="m" ariaLabel="Вид блока" value={tab} onChange={setTab}
        items={[{ value: 'plan', label: 'План' }, { value: 'stats', label: 'Статистика' }]} />
      {tab === 'plan' ? (
        <>
          {note && <div className="as-sum is-note">{note}</div>}
          <Agenda mode={eff} anchor={anchor} all={all} activeId={activeId} onOpen={onOpen} />
        </>
      ) : <Stats mode={eff} anchor={anchor} all={all} note={note} />}
    </aside>
  );
};
