// ПРОТОТИП 04.12 (v24): фильтры «План встреч и задач» ЛК клиента — панель справа по варианту, который понравился команде
// (nf-agenda-filter-sidebar.html). Разделы «Тип и статус», «Люди», «Сроки»; поля раскрываются на месте; применённое — чипсами под тулбаром.
// Названия фильтров — как в продукте и в Figma UI-2026 `14637:66013`: Тип деятельности, Статус задач, Статус встреч (UXU-54 `14706:29763`), Ответственный, Участники,
// Период выполнения, Просроченность («Только просроченные»), До выполнения. Компоненты ДС: Checkbox, DatePickerFinance, FinalSelect, SearchInput, Button, ButtonGroup.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import cl from 'classnames';
import { useTranslation } from 'react-i18next';
import { Agenda, getActivityStatusOptionsMap } from '@finance/personal-account/connectors/agenda/ui';
import { SearchInput } from 'C:/NF/libs/personal-account/connectors/common/filters/items/src/lib/SearchInput/SearchInput';
import { ArrowSort, Close, DownOutlined, FilterAdjust, SearchOutlined } from '@finance/icons';
import { Button, ButtonGroup, IButton } from '@finance/toolkit/button';
import { Checkbox, UserLogo } from '@finance/toolkit/lib';
import { DatePickerFinance } from '@finance/toolkit/date-picker-finance';
import { FinalSelect } from '@finance/toolkit/final-select';
import { ViewCards, ViewTable } from './proto/ViewIcons';
import { applyEdit, setDirectory, type EditPatch } from './proto/agendaEdit';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import type { Locale } from 'date-fns/locale/types';
import { AgendaView, useAgendaView } from './proto/agendaView';
import { uxState, onUxReset } from './uxlab/bus';

type Tab = 'all' | 'task' | 'meeting';
// «До выполнения» — значения из варианта команды
type Due = 'any' | 'today' | '7' | '30';
type Field = 'taskStatus' | 'meetingStatus' | 'owner' | 'participant';
type Panel = { kind: Tab; statuses: string[]; owners: string[]; participants: string[]; from: string; to: string; overdue: boolean; due: Due };
const EMPTY: Panel = { kind: 'all', statuses: [], owners: [], participants: [], from: '', to: '', overdue: false, due: 'any' };
const ME = '5';
const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
const responsibleOf = (a: any): string[] => [a.task?.responsible?.kratosId].filter(Boolean);
const participantsOf = (a: any): string[] => [...(a.meeting?.participants ?? []), ...(a.task?.participants ?? [])].map((p: any) => p.kratosId);
const DUE_LABEL: Record<Due, string> = { any: 'Любой срок', today: 'Сегодня', '7': 'Ближайшие 7 дней', '30': 'Ближайшие 30 дней' };
const KIND_LABEL: Record<Tab, string> = { all: 'Все', task: 'Задачи', meeting: 'Встречи' };
const KIND_CHIP: Record<Tab, string> = { all: 'Все', task: 'Задача', meeting: 'Встреча' };
// «сегодня» демо-данных (как в makeDemo): пресеты срока считаются от неё
export const DEMO_TODAY = new Date(2026, 10, 10);
const isoToDate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const dmy = (iso: string) => iso.split('-').reverse().join('.');
// дата записи (срок задачи / дата встречи) и сколько дней до неё; null — срока нет
const dueIso = (a: any): string | null => /^\d{4}-\d{2}-\d{2}/.exec(a.indicators?.displayDate ?? '')?.[0] ?? null;
const dueDays = (a: any): number | null => { const m = dueIso(a)?.split('-').map(Number); return m ? Math.round((+new Date(m[0], m[1] - 1, m[2]) - +DEMO_TODAY) / 864e5) : null; };
const isOpen = (a: any) => !['completed', 'cancelled'].includes(a.common.status);
// сортировка (UXU-54, микротексты 11.11)
type Sort = 'due-asc' | 'due-desc' | 'created-desc' | 'created-asc';
const SORT_LABEL: Record<Sort, string> = { 'due-asc': 'Сначала срочные', 'due-desc': 'Сначала несрочные', 'created-desc': 'Сначала новые', 'created-asc': 'Сначала старые' };
const dueKey = (a: any) => { const s = a.common.type === 'meeting' ? a.meeting?.meetingStartAt : (a.common.status === 'postponed' ? a.task?.returnDate : a.task?.plannedDueDate); return s ? +new Date(s.length <= 10 ? `${s}T00:00:00` : s) : null; };
// 07.12: открытые всегда сверху, выполненные и отменённые — внизу; внутри групп — выбранная сортировка
const isClosed = (a: any) => ['completed', 'cancelled'].includes(a.common.status);
const sortBy = (list: any[], sort: Sort) => [...list].sort((x, y) => {
  if (isClosed(x) !== isClosed(y)) return isClosed(x) ? 1 : -1;
  if (sort.startsWith('due')) {
    const a = dueKey(x); const b = dueKey(y);
    if (a == null && b == null) return 0; if (a == null) return 1; if (b == null) return -1;
    return sort === 'due-asc' ? a - b : b - a;
  }
  const a = +new Date(x.common.createdAt); const b = +new Date(y.common.createdAt);
  return sort === 'created-desc' ? b - a : a - b;
});

const matchPanel = (a: any, p: Panel) => {
  if (p.kind !== 'all' && a.common.type !== p.kind) return false;
  if (p.statuses.length && !p.statuses.includes(`${a.common.type}:${a.common.status}`)) return false;
  if (p.owners.length && !responsibleOf(a).some((id) => p.owners.includes(id))) return false;
  if (p.participants.length && !participantsOf(a).some((id) => p.participants.includes(id))) return false;
  if (p.from || p.to) {
    const iso = dueIso(a);
    if (!iso || (p.from && iso < p.from) || (p.to && iso > p.to)) return false;
  }
  if (p.overdue && !a.indicators.isOverdue) return false;
  if (p.due !== 'any') {
    const d = dueDays(a);
    const max = p.due === 'today' ? 0 : Number(p.due);
    if (!(isOpen(a) && !a.indicators.isOverdue && d != null && d >= 0 && d <= max)) return false;
  }
  return true;
};

// ---------- Сегментед контрол (нет в DS): «таблетка» скользит к выбранному сегменту ----------
type SegItem<T> = { value: T; label: React.ReactNode; title?: string; icon?: React.ReactNode; count?: number; tone?: 'danger'; disabled?: boolean };
export function Segmented<T extends string>({ items, value, onChange, size = 'm', full, ariaLabel, iconOnly }: {
  items: SegItem<T>[]; value: T; onChange: (v: T) => void; size?: 's' | 'm'; full?: boolean; ariaLabel: string; iconOnly?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const el = rootRef.current?.querySelector<HTMLElement>(`[data-value="${value}"]`);
    if (el) setThumb({ left: el.offsetLeft, width: el.offsetWidth });
  }, [value, items.map((i) => `${i.value}${i.count}`).join()]);
  useEffect(() => {
    const ro = new ResizeObserver(() => {
      const el = rootRef.current?.querySelector<HTMLElement>(`[data-value="${value}"]`);
      if (el) setThumb({ left: el.offsetLeft, width: el.offsetWidth });
    });
    if (rootRef.current) ro.observe(rootRef.current);
    return () => ro.disconnect();
  }, [value]);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const enabled = items.filter((i) => !i.disabled);
    const idx = enabled.findIndex((i) => i.value === value);
    const next = enabled[(idx + (e.key === 'ArrowRight' ? 1 : -1) + enabled.length) % enabled.length];
    onChange(next.value);
    e.preventDefault();
  };
  return (
    <div ref={rootRef} className={cl('pf-seg', `pf-seg-${size}`, { 'pf-seg-full': full, 'pf-seg-icon': iconOnly })} role="radiogroup" aria-label={ariaLabel} onKeyDown={onKey}>
      {thumb && <span className="pf-seg-thumb" style={{ transform: `translateX(${thumb.left}px)`, width: thumb.width }} />}
      {items.map((i) => {
        const on = i.value === value;
        return (
          <button
            key={i.value} type="button" role="radio" aria-checked={on} data-value={i.value} tabIndex={on ? 0 : -1}
            title={i.title} aria-label={i.title} disabled={i.disabled} className={cl('pf-seg-item', { on, 'pf-danger': i.tone === 'danger' })} onClick={() => onChange(i.value)}
          >
            {i.icon}
            {iconOnly ? <span className="pf-sr">{i.label}</span> : <span>{i.label}</span>}
            {i.count != null && <span className="pf-seg-count">{i.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

// Аватар без фото: инициалы на пастельном фоне (палитра Colors/* 100/700), цвет постоянный для человека
const AVA = [['#E0E7FF', '#4338CA'], ['#D1FAE5', '#047857'], ['#FEF3C7', '#B45309'], ['#FFE4E6', '#BE123C'], ['#E0F2FE', '#0369A1'], ['#EDE9FE', '#6D28D9']];
const PersonAvatar = ({ u, size = 24 }: { u: any; size?: number }) => {
  const [bg, fg] = AVA[[...String(u.kratosId)].reduce((n, c) => n + c.charCodeAt(0), 0) % AVA.length];
  return (
    <span className="pf-ava" style={{ width: size, height: size, background: bg, color: fg, fontSize: Math.round(size * 0.38) }}>
      {u.avatar ? <UserLogo user={u} size="small" /> : `${u.surname[0]}${u.name[0]}`}
    </span>
  );
};

export const LiveFilters = ({ data, users }: { data: any[]; users: any[] }) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [view, setView] = useAgendaView();
  // созданные в прототипе записи и правки из списка/карточки живут до перезагрузки страницы
  const [added, setAdded] = useState<any[]>([]);
  const [edits, setEdits] = useState<Record<number, EditPatch>>({});
  useEffect(() => {
    const on = (e: Event) => {
      const { id, patch } = (e as CustomEvent).detail;
      setEdits((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
    };
    window.addEventListener('proto:edit-activity', on);
    return () => window.removeEventListener('proto:edit-activity', on);
  }, []);
  setDirectory(users);
  const all = useMemo(() => [...added, ...data].map((a) => applyEdit(a, edits[a.common.id])), [added, data, edits]);
  // 08.12: быстрое создание по макетам UI-2026 — ответственный и статус у задачи (15415:7066, 15530:19028), метки у встречи
  // Статус не выбран: только название → Черновик; есть дата → В работе; ответственный без даты → Запланирована. Выполнена: дата = факт и план
  const addActivity = async ({ type, title, date, contentTypes, responsible, status, cancelReason }: any) => {
    const me = users.find((u) => u.kratosId === ME);
    const isMeeting = type === 'meeting';
    const start = date ? format(date, isMeeting ? "yyyy-MM-dd'T'HH:mm:ss" : 'yyyy-MM-dd') : null;
    const st = isMeeting ? 'planned' : status ?? (start ? 'in_progress' : responsible ? 'planned' : 'draft');
    const done = st === 'completed';
    const open = !['completed', 'cancelled'].includes(st);
    const diff = start ? Math.round((+isoToDate(start.slice(0, 10)) - +DEMO_TODAY) / 864e5) : null;
    const overdue = !isMeeting && open && diff != null && diff < 0;
    setAdded((prev) => [{
      common: { id: 1000 + prev.length, type, status: st, workType: 'client', title, customerId: 1, createdBy: me, createdAt: new Date().toISOString(), decisions: [], participants: isMeeting ? [me] : [], ...(st === 'cancelled' ? { cancellationReason: cancelReason || 'Причина не указана' } : {}) },
      task: isMeeting ? null : { responsible: responsible ?? null, plannedDueDate: start, ...(done ? { actualDueDate: start } : {}), participants: [] },
      meeting: isMeeting ? { participants: [me], meetingStartAt: start, meetingEndAt: null, contentTypes } : null,
      indicators: { displayDate: start, displayDateType: done ? 'actual' : 'planned', isOverdue: overdue, overdueDays: overdue ? -diff! : 0, daysLeft: open && diff != null && diff >= 0 ? diff : null, dateChangesCount: 0, checklist: null, comments: null },
      isNew: true, methods: {},
    }, ...prev]);
  };

  // Фильтр применяется сразу
  const [f, setF] = useState<Panel>(EMPTY);
  const [open, setOpen] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => { setSlot(document.getElementById('pf-side-slot')); }, []);
  useLayoutEffect(() => { if (slot) slot.dataset.open = String(open); }, [slot, open]);
  const [sort, setSort] = useState<Sort>('due-asc');
  // UXU-57: строка «Просрочено» в правом блоке включает «Только просроченные»
  useEffect(() => {
    const on = (e: Event) => setF((p) => ({ ...p, overdue: (e as CustomEvent).detail !== false }));
    window.addEventListener('proto:filter-overdue', on);
    return () => window.removeEventListener('proto:filter-overdue', on);
  }, []);
  useEffect(() => { window.dispatchEvent(new CustomEvent('proto:overdue-state', { detail: f.overdue })); }, [f.overdue]);
  // раскрытые поля запоминаются; по умолчанию все свёрнуты, как в варианте команды
  const FIELD_KEY = 'nf-proto-filter-fields';
  const [openF, setOpenF] = useState<Field[]>(() => { try { const v = JSON.parse(localStorage.getItem(FIELD_KEY) ?? 'null'); if (Array.isArray(v)) return v as Field[]; } catch (e) { /* нет доступа */ } return []; });
  useEffect(() => { try { localStorage.setItem(FIELD_KEY, JSON.stringify(openF)); } catch (e) { /* без сохранения */ } }, [openF]);
  const toggleF = (k: Field) => setOpenF((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]));
  const [peopleQ, setPeopleQ] = useState<Record<string, string>>({});

  // Поиск свёрнут в лупу; поле — настоящий SearchInput. С запросом поле не сворачивается
  const [searchOpen, setSearchOpen] = useState(false);
  const titleRef = useRef<HTMLDivElement>(null);
  const loupeRef = useRef<HTMLDivElement>(null);
  const focusTitle = () => setTimeout(() => titleRef.current?.querySelector('input')?.focus(), 0);
  const openSearch = () => { setSearchOpen(true); focusTitle(); };
  const collapseSearch = (returnFocus: boolean) => {
    setSearchOpen(false);
    if (returnFocus) setTimeout(() => loupeRef.current?.querySelector('button')?.focus(), 0);
  };
  useEffect(() => {
    const onSlash = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== '/' || el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      e.preventDefault(); openSearch();
    };
    document.addEventListener('keydown', onSlash);
    return () => document.removeEventListener('keydown', onSlash);
  }, []);

  const base = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((a) => !q || a.common.title.toLowerCase().includes(q));
  }, [all, query]);
  const shown = useMemo(() => sortBy(base.filter((a) => matchPanel(a, f)), sort), [base, f, sort]);

  // ---------- Значения и подписи ----------
  const statusOpts = (k: 'task' | 'meeting'): { value: string; label: string }[] => {
    const list = Object.values(getActivityStatusOptionsMap(t, k)) as any[];
    if (k === 'meeting') return list;
    // UXU-54: «Отложена» — новый статус задачи (в API пока нет), после «В работе»
    const i = list.findIndex((o) => o.value === 'in_progress');
    return [...list.slice(0, i + 1), { value: 'postponed', label: 'Отложена' }, ...list.slice(i + 1)];
  };
  const byId = (id: string) => users.find((x) => x.kratosId === id);
  const fullName = (u: any) => `${u.surname} ${u.name}`;
  // «Все» / одно значение / «первое +N» — как в варианте команды
  const summary = (labels: string[], empty = 'Все') => (!labels.length ? empty : labels.length === 1 ? labels[0] : `${labels[0]} +${labels.length - 1}`);
  const statusLabels = (k: 'task' | 'meeting') => statusOpts(k).filter((o) => f.statuses.includes(`${k}:${o.value}`)).map((o) => o.label);
  const peopleLabels = (ids: string[]) => ids.map((id) => fullName(byId(id)));
  // смена типа снимает статусы другого типа (решение 11.11)
  const setKind = (kind: Tab) => setF((p) => ({ ...p, kind, statuses: kind === 'all' ? p.statuses : p.statuses.filter((x) => x.startsWith(`${kind}:`)) }));
  const period = f.from || f.to ? `${f.from ? dmy(f.from) : '…'} – ${f.to ? dmy(f.to) : '…'}` : '';
  const isApplied = f.kind !== 'all' || f.statuses.length > 0 || f.owners.length > 0 || f.participants.length > 0 || !!period || f.overdue || f.due !== 'any';
  const reset = () => { setF(EMPTY); setPeopleQ({}); };

  // ---------- Поле-аккордеон: название слева, значение справа, раскрывается на месте ----------
  const fieldBox = (k: Field, title: string, value: string, body: React.ReactNode) => {
    const on = openF.includes(k);
    return (
      <div className={cl('pf-field', { open: on })} key={k}>
        <button type="button" className="pf-field-head" aria-expanded={on} onClick={() => toggleF(k)}>
          <span className="pf-field-title">{title}</span>
          <span className="pf-field-val">{value}</span>
          <span className="pf-field-chev"><DownOutlined width={12} height={12} /></span>
        </button>
        {on && <div className="pf-field-body">{body}</div>}
      </div>
    );
  };
  const statusBody = (k: 'task' | 'meeting') => (
    <div className="pf-checks" role="group" aria-label={k === 'task' ? 'Статус задач' : 'Статус встреч'}>
      {statusOpts(k).map((o) => {
        const key = `${k}:${o.value}`;
        return <Checkbox key={key} className="pf-cb" checked={f.statuses.includes(key)} label={o.label} onChange={() => setF((p) => ({ ...p, statuses: toggle(p.statuses, key) }))} />;
      })}
    </div>
  );
  const statusField = (k: 'task' | 'meeting') => fieldBox(k === 'task' ? 'taskStatus' : 'meetingStatus', k === 'task' ? 'Статус задач' : 'Статус встреч', summary(statusLabels(k), 'Все статусы'), statusBody(k));
  const peopleBody = (k: 'owner' | 'participant') => {
    const prop = k === 'owner' ? 'owners' : 'participants';
    const ids = f[prop];
    const q = (peopleQ[k] ?? '').trim().toLowerCase();
    const list = users.filter((u) => !q || fullName(u).toLowerCase().includes(q)).sort((a, b) => (a.kratosId === ME ? -1 : b.kratosId === ME ? 1 : 0));
    return (
      <>
        <SearchInput searchValue={peopleQ[k] ?? ''} setSearchValue={(v: string) => setPeopleQ((s) => ({ ...s, [k]: v }))} placeholder="Поиск по имени" />
        <div className="pf-checks pf-checks-scroll" role="group" aria-label={k === 'owner' ? 'Ответственный' : 'Участники'}>
          {list.map((u) => (
            <Checkbox key={u.kratosId} className="pf-cb" checked={ids.includes(u.kratosId)}
              label={<span className="pf-cb-person"><PersonAvatar u={u} />{fullName(u)}</span>}
              onChange={() => setF((p) => ({ ...p, [prop]: toggle(p[prop], u.kratosId) }))} />
          ))}
          {!list.length && <div className="pf-nobody">Никого не нашли</div>}
        </div>
      </>
    );
  };
  const peopleField = (k: 'owner' | 'participant') => fieldBox(k, k === 'owner' ? 'Ответственный' : 'Участники', summary(peopleLabels(f[k === 'owner' ? 'owners' : 'participants'])), peopleBody(k));
  const dateOf = (iso: string) => (iso ? isoToDate(iso) : undefined);
  const isoOf = (d?: Date) => (d ? format(d, 'yyyy-MM-dd') : '');
  const kindBody = (
    <Segmented<Tab> full size="s" ariaLabel="Тип деятельности" value={f.kind} onChange={setKind}
      items={(['all', 'task', 'meeting'] as Tab[]).map((v) => ({ value: v, label: KIND_LABEL[v] }))} />
  );
  const datesBody = (
    <div className="pf-dates" translate="no">
      <label className="pf-date"><span className="pf-label-xs">Дата с</span>
        <DatePickerFinance input locale={ru as Locale} dateDisplayFormat="dd.MM.yyyy" placeholder="ДД.ММ.ГГГГ" date={dateOf(f.from)} maxDate={dateOf(f.to)}
          onChange={(d) => setF((p) => ({ ...p, from: isoOf(d) }))} />
      </label>
      <label className="pf-date"><span className="pf-label-xs">Дата по</span>
        <DatePickerFinance input locale={ru as Locale} dateDisplayFormat="dd.MM.yyyy" placeholder="ДД.ММ.ГГГГ" date={dateOf(f.to)} minDate={dateOf(f.from)}
          onChange={(d) => setF((p) => ({ ...p, to: isoOf(d) }))} />
      </label>
    </div>
  );
  const overdueBody = <Checkbox className="pf-cb" checked={f.overdue} label="Только просроченные" onChange={() => setF((p) => ({ ...p, overdue: !p.overdue }))} />;

  const panel = (slot || open) && (
    <div className={cl('pf-panel pf-side', { 'pf-dock': !!slot })} data-proto="filter-panel" role="region" aria-label="Фильтры">
      <div className="pf-panel-head">
        <span className="pf-panel-title">Фильтры</span>
        <span className="pf-panel-actions">
          {isApplied && <button type="button" className="pf-link" onClick={reset}>Сбросить</button>}
          <button type="button" className="pf-panel-close" aria-label="Закрыть фильтры" title="Закрыть фильтры" onClick={() => setOpen(false)}><Close width={16} height={16} /></button>
        </span>
      </div>
      <div className="pf-panel-body">
        <section className="pf-sec" aria-label="Тип и статус">
          <div className="pf-sec-title">Тип и статус</div>
          <div className="pf-label">Тип деятельности</div>
          {kindBody}
          {f.kind !== 'meeting' && statusField('task')}
          {f.kind !== 'task' && statusField('meeting')}
        </section>
        <section className="pf-sec" aria-label="Люди">
          <div className="pf-sec-title">Люди</div>
          {peopleField('owner')}
          {peopleField('participant')}
        </section>
        <section className="pf-sec" aria-label="Сроки">
          <div className="pf-sec-title">Сроки</div>
          <div className="pf-label">Период выполнения</div>
          {datesBody}
          {overdueBody}
          <div className="pf-label">До выполнения</div>
          <FinalSelect<Due> isSearch={false} value={f.due} placeholder={DUE_LABEL.any}
            options={(Object.keys(DUE_LABEL) as Due[]).map((v) => ({ value: v, label: DUE_LABEL[v] }))}
            onChange={(v) => setF((p) => ({ ...p, due: (v as Due) ?? 'any' }))} />
        </section>
      </div>
    </div>
  );

  // ---------- Применённое: чипсы под тулбаром; клик по чипсу открывает его выпадашку для изменения этого условия ----------
  const [pop, setPop] = useState<{ key: string; x: number; y: number } | null>(null);
  const openPop = (key: string, el: HTMLElement) => {
    if (pop?.key === key) { setPop(null); return; }
    const r = el.getBoundingClientRect();
    setPop({ key, x: Math.min(r.left, window.innerWidth - 296), y: r.bottom + 4 });
  };
  useEffect(() => {
    if (!pop) return;
    const out = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('.pf-cpop') || el.closest(`[data-chip="${pop.key}"]`)) return;
      setPop(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const k = pop.key; setPop(null);
      setTimeout(() => (document.querySelector(`[data-chip="${k}"] .pf-fchip-main`) as HTMLElement | null)?.focus(), 0);
    };
    const move = (e: Event) => { if (!(e.target as HTMLElement)?.closest?.('.pf-cpop')) setPop(null); };
    document.addEventListener('mousedown', out);
    document.addEventListener('keydown', esc);
    window.addEventListener('resize', move);
    window.addEventListener('scroll', move, true);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); window.removeEventListener('resize', move); window.removeEventListener('scroll', move, true); };
  }, [pop]);
  const dueBody = (
    <div className="pf-copts" role="radiogroup" aria-label="До выполнения">
      {(Object.keys(DUE_LABEL) as Due[]).map((v) => (
        <button key={v} type="button" role="radio" aria-checked={f.due === v} className={cl('pf-copt', { on: f.due === v })}
          onClick={() => { setF((p) => ({ ...p, due: v })); setPop(null); }}>{DUE_LABEL[v]}</button>
      ))}
    </div>
  );
  const chips: { key: string; label?: string; value?: string; field?: Field; remove: () => void }[] = [
    ...(f.kind !== 'all' ? [{ key: 'kind', label: 'Тип деятельности', value: KIND_CHIP[f.kind], remove: () => setKind('all') }] : []),
    ...(statusLabels('task').length ? [{ key: 'ts', label: 'Статус задач', value: summary(statusLabels('task')), field: 'taskStatus' as Field, remove: () => setF((p) => ({ ...p, statuses: p.statuses.filter((x) => !x.startsWith('task:')) })) }] : []),
    ...(statusLabels('meeting').length ? [{ key: 'ms', label: 'Статус встреч', value: summary(statusLabels('meeting')), field: 'meetingStatus' as Field, remove: () => setF((p) => ({ ...p, statuses: p.statuses.filter((x) => !x.startsWith('meeting:')) })) }] : []),
    ...(f.owners.length ? [{ key: 'ow', label: 'Ответственный', value: summary(peopleLabels(f.owners)), field: 'owner' as Field, remove: () => setF((p) => ({ ...p, owners: [] })) }] : []),
    ...(f.participants.length ? [{ key: 'pa', label: 'Участники', value: summary(peopleLabels(f.participants)), field: 'participant' as Field, remove: () => setF((p) => ({ ...p, participants: [] })) }] : []),
    ...(period ? [{ key: 'pe', label: 'Период выполнения', value: period, remove: () => setF((p) => ({ ...p, from: '', to: '' })) }] : []),
    ...(f.overdue ? [{ key: 'od', label: undefined, value: 'Только просроченные', remove: () => setF((p) => ({ ...p, overdue: false })) }] : []),
    ...(f.due !== 'any' ? [{ key: 'du', label: 'До выполнения', value: DUE_LABEL[f.due], remove: () => setF((p) => ({ ...p, due: 'any' })) }] : []),
  ];

  // uxlab: состояние экрана для тестирования и сброс к старту задания (без ?t= в адресе ничего не делает)
  useEffect(() => {
    uxState({ variant: 'A', kind: f.kind, statuses: f.statuses, owners: f.owners, participants: f.participants, from: f.from, to: f.to, overdue: f.overdue, due: f.due,
      active: chips.length, query, view, sort, panelOpen: open, chip: pop?.key ?? null, search: searchOpen, count: shown.length });
  });
  useEffect(() => onUxReset((s: any) => {
    setF({ ...EMPTY, ...(s.filters ?? {}) }); setPeopleQ({}); setQuery(''); setSearchOpen(false); setPop(null); setOpen(false); setSort('due-asc');
    if (s.view) setView(s.view);
  }), []);

  const controls = (
    <div className="pf-controls">
      <div className="pf-row1">
        {/* слева — вид списка, справа — действия со списком (поиск, сортировка, фильтры), как в варианте команды */}
        <div className="pf-view">
          <Segmented<AgendaView> iconOnly ariaLabel="Вид списка" value={view} onChange={setView}
            items={[
              { value: 'cards', title: 'Карточки', label: 'Карточки', icon: <ViewCards /> },
              { value: 'table', title: 'Таблица', label: 'Таблица', icon: <ViewTable /> },
            ]} />
        </div>
        <div className="pf-right">
          {searchOpen || query ? (
            <div ref={titleRef} className="pf-search pf-search-title" role="search"
              onKeyDown={(e) => { if (e.key !== 'Escape') return; e.stopPropagation(); if (query) { setQuery(''); focusTitle(); } else collapseSearch(true); }}
              onBlur={(e) => { const box = e.currentTarget; setTimeout(() => { if (!box.contains(document.activeElement) && !box.querySelector('input')?.value) setSearchOpen(false); }, 150); }}>
              <SearchInput searchValue={query} setSearchValue={(v: any) => { setSearchOpen(true); setQuery(v); }} placeholder="Найти по названию" />
              <button type="button" className="pf-search-clear" aria-label={query ? 'Очистить поиск и закрыть' : 'Закрыть поиск'} title="Очистить и закрыть"
                onClick={() => { setQuery(''); collapseSearch(true); }}><Close width={16} height={16} /></button>
            </div>
          ) : (
            <div ref={loupeRef} className="pf-loupe" title="Поиск по названию">
              <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} iconLeft={<SearchOutlined />} isSquareButton ariaLabel="Поиск по названию" onClick={openSearch} />
            </div>
          )}
          <ButtonGroup
            iconLeft={<ArrowSort />} size={IButton.Size.Medium} color={IButton.Color.Secondary} isSquareButton positionX="right" isPortal ariaLabel={`Сортировка: ${SORT_LABEL[sort]}`}
            optionsMenuClassName="pf-sort-dsmenu"
            options={[
              ...(['due-asc', 'due-desc'] as Sort[]).map((o) => ({ text: SORT_LABEL[o], textStyles: o === sort ? 'pf-sort-on' : undefined, onClick: () => setSort(o) })),
              'line',
              ...(['created-desc', 'created-asc'] as Sort[]).map((o) => ({ text: SORT_LABEL[o], textStyles: o === sort ? 'pf-sort-on' : undefined, onClick: () => setSort(o) })),
            ] as any}
          />
          <div className="pf-anchor">
            <div className={cl('pf-filter-btn', { open, applied: isApplied })} title={open ? 'Скрыть фильтры' : 'Показать фильтры'}>
              <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} iconLeft={<FilterAdjust />} isSquareButton
                ariaLabel={`${open ? 'Скрыть' : 'Показать'} фильтры${isApplied ? ', есть применённые' : ''}`} onClick={() => setOpen((v) => !v)} />
              {isApplied && <span className="pf-dot-badge" aria-hidden="true" />}
            </div>
            {slot ? null : panel}
          </div>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="pf-applied" data-proto="applied-filters">
          {chips.map((c) => (
            <span key={c.key} className={cl('pf-fchip', { open: pop?.key === c.key })} data-chip={c.key}>
              <button type="button" className="pf-fchip-main" aria-haspopup="dialog" aria-expanded={pop?.key === c.key} onClick={(e) => openPop(c.key, e.currentTarget.parentElement as HTMLElement)}>
                {c.label && <span className="pf-fchip-label">{c.label}:</span>}
                <span className={cl({ 'pf-fchip-val': !!c.label })}>{c.value}</span>
              </button>
              <button type="button" className="pf-fchip-x" aria-label={`Убрать: ${c.label ?? c.value}`} onClick={() => { c.remove(); if (pop?.key === c.key) setPop(null); }}><Close width={12} height={12} /></button>
            </span>
          ))}
          <span className="pf-found" role="status">Найдено {shown.length}</span>
          <button type="button" className="pf-link" onClick={reset}>Сбросить фильтры</button>
        </div>
      )}

      {!shown.length && (
        <div className="pf-empty">
          <div className="pf-empty-icon"><FilterAdjust width={24} height={24} /></div>
          <div className="pf-empty-title">Ничего не нашлось</div>
          <span>Попробуйте убрать часть условий</span>
          <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} onClick={() => { reset(); setQuery(''); setSearchOpen(false); }}>Сбросить фильтры и поиск</Button>
        </div>
      )}
    </div>
  );

  const popBody: Record<string, { title: string; body: React.ReactNode; wide?: boolean }> = {
    // в панели — вкладки, в выпадашке чипса — список, как в макете 14706:29763
    kind: { title: 'Тип деятельности', body: (
      <div className="pf-copts" role="radiogroup" aria-label="Тип деятельности">
        {(['task', 'meeting'] as Tab[]).map((v) => (
          <button key={v} type="button" role="radio" aria-checked={f.kind === v} className={cl('pf-copt', { on: f.kind === v })}
            onClick={() => { setKind(v); setPop(null); }}>{KIND_CHIP[v]}</button>
        ))}
      </div>
    ) },
    ts: { title: 'Статус задач', body: statusBody('task') },
    ms: { title: 'Статус встреч', body: statusBody('meeting') },
    ow: { title: 'Ответственный', body: peopleBody('owner') },
    pa: { title: 'Участники', body: peopleBody('participant') },
    pe: { title: 'Период выполнения', body: datesBody, wide: true },
    od: { title: 'Просроченность', body: overdueBody },
    du: { title: 'До выполнения', body: dueBody },
  };
  const popChip = pop && chips.find((c) => c.key === pop.key);
  const chipPop = pop && popBody[pop.key] && createPortal(
    <div className={cl('pf-cpop', { 'pf-cpop-dates': popBody[pop.key].wide })} role="dialog" aria-label={popBody[pop.key].title} style={{ left: pop.x, top: pop.y }}>
      <div className="pf-cpop-title">{popBody[pop.key].title}</div>
      <div className="pf-cpop-body">{popBody[pop.key].body}</div>
      {popChip && <div className="pf-cpop-foot"><button type="button" className="pf-link" onClick={() => { popChip.remove(); setPop(null); }}>Сбросить</button></div>}
    </div>,
    document.body,
  );

  return <>{slot && createPortal(panel, slot)}{chipPop}<Agenda activities={shown} sortComponent={controls} filtersComponent={null} onAddActivity={addActivity} /></>;
};

// ---------- Демо-данные: 32 человека и ~40 задач/встреч ----------
const NAMES = [
  ['Алексей', 'Клиентов'], ['Мария', 'Иванова'], ['Дмитрий', 'Орлов'], ['Елена', 'Быкова'], ['Сергей', 'Лавров'],
  ['Анна', 'Смирнова'], ['Павел', 'Кузнецов'], ['Ольга', 'Попова'], ['Игорь', 'Васильев'], ['Наталья', 'Петрова'],
  ['Андрей', 'Соколов'], ['Татьяна', 'Михайлова'], ['Виктор', 'Новиков'], ['Ирина', 'Федорова'], ['Максим', 'Морозов'],
  ['Юлия', 'Волкова'], ['Роман', 'Алексеев'], ['Светлана', 'Лебедева'], ['Кирилл', 'Семенов'], ['Екатерина', 'Егорова'],
  ['Николай', 'Павлов'], ['Ксения', 'Козлова'], ['Артём', 'Степанов'], ['Дарья', 'Николаева'], ['Евгений', 'Орехов'],
  ['Алина', 'Андреева'], ['Олег', 'Макаров'], ['Вера', 'Захарова'], ['Глеб', 'Зайцев'], ['Полина', 'Соловьева'],
  ['Тимур', 'Борисов'], ['Людмила', 'Яковлева'],
];
export const makeDemo = (seed: any[]) => {
  const users = NAMES.map(([name, surname], i) => ({
    kratosId: i === 0 ? ME : i <= 4 ? String(i) : `u${i}`, name, surname, avatar: null, email: null, membershipType: 'employee', contract: null, daysOff: [],
    side: i % 4 === 3 ? 'nf' : 'client',
  }));
  const titles = ['Сверка с банком', 'Отчёт ДДС за месяц', 'Платёжный календарь', 'Согласовать бюджет отдела', 'Акт сверки с поставщиком', 'Проверить дебиторку', 'Разбор P&L', 'Обновить справочник статей'];
  const statuses = ['planned', 'in_progress', 'completed', 'planned', 'in_progress', 'cancelled', 'draft', 'planned'];
  const extra = Array.from({ length: 36 }, (_, i) => {
    const isMeeting = i % 5 === 0;
    const owner = users[(i * 7) % users.length];
    const part = [users[(i * 3 + 1) % users.length], users[(i * 11 + 2) % users.length]];
    const left = (i % 9) - 3;
    const overdue = left < 0 && statuses[i % 8] !== 'completed' ? -left : 0;
    const day = String(1 + (i % 27)).padStart(2, '0');
    return {
      common: { id: 900 + i, type: isMeeting ? 'meeting' : 'task', status: statuses[i % 8], workType: 'client', title: `${titles[i % titles.length]} #${900 + i}`, customerId: 1, createdBy: users[3], createdAt: '2026-10-12T00:00:00', decisions: [] },
      task: isMeeting ? null : { responsible: owner, plannedDueDate: `2026-11-${day}`, participants: i % 2 ? part : [] },
      meeting: isMeeting ? { participants: [owner, ...part], meetingStartAt: `2026-11-${day}T11:00:00`, meetingEndAt: `2026-11-${day}T12:00:00`, contentTypes: i % 10 === 0 ? ['reportPresentation'] : ['resultsReport'] } : null,
      indicators: { displayDate: isMeeting ? `2026-11-${day}T11:00:00` : `2026-11-${day}`, displayDateType: 'planned', isOverdue: !!overdue, overdueDays: overdue, daysLeft: overdue ? null : Math.abs(left) * 4, dateChangesCount: 0, checklist: null, comments: null },
      isNew: false, methods: {},
    };
  });
  const today = DEMO_TODAY;
  const POSTPONED: Record<number, string> = { 906: '2026-11-20', 913: '2026-12-01', 921: '2026-11-17' };
  const fix = (a0: any) => {
    const a = POSTPONED[a0.common.id] && a0.common.type === 'task'
      ? { ...a0, common: { ...a0.common, status: 'postponed' }, task: { ...a0.task, returnDate: POSTPONED[a0.common.id] } } : a0;
    // у встречи только «Запланирована / Завершена / Отменена» (черновик и «в работе» — статусы задач)
    if (a.common.type !== 'task') return { ...a, common: { ...a.common, status: ['draft', 'in_progress'].includes(a.common.status) ? 'planned' : a.common.status }, indicators: { ...a.indicators, isOverdue: false, overdueDays: 0 } };
    // отложенная: просрочки нет, пока не прошла дата возврата
    if (a.common.status === 'postponed') {
      const back = Math.round((+new Date(`${a.task.returnDate}T00:00:00`) - +today) / 864e5);
      return { ...a, indicators: { ...a.indicators, isOverdue: back < 0, overdueDays: back < 0 ? -back : 0, daysLeft: null } };
    }
    const d = new Date(`${a.task.plannedDueDate}T00:00:00`);
    const diff = Math.round((+d - +today) / 864e5);
    const closed = a.common.status === 'completed' || a.common.status === 'cancelled';
    const over = !closed && diff < 0;
    return { ...a, indicators: { ...a.indicators, isOverdue: over, overdueDays: over ? -diff : 0, daysLeft: over || closed ? null : diff } };
  };
  // демо: у завершённых есть факт, у части записей — чек-лист и непрочитанные комментарии (иначе в таблице одни прочерки)
  const withFacts = (a: any) => {
    const done = a.common.status === 'completed';
    const id = Number(a.common.id) || 0;
    const task = a.task && done && !a.task.actualDueDate && a.task.plannedDueDate
      ? { ...a.task, actualDueDate: new Date(+isoToDate(String(a.task.plannedDueDate).slice(0, 10)) - 864e5).toLocaleDateString('sv') } : a.task;
    const meeting = a.meeting && done && !a.meeting.meetingFactDate && a.meeting.meetingStartAt
      ? { ...a.meeting, meetingFactDate: `${String(a.meeting.meetingStartAt).slice(0, 14)}10:00` } : a.meeting;
    const indicators = { ...a.indicators,
      checklist: a.indicators.checklist ?? (id % 4 === 0 && a.common.type === 'task' ? { completed: id % 3, total: 4 } : null),
      comments: a.indicators.comments ?? (id % 5 === 1 ? { unreadCount: 1 + (id % 3) } : null) };
    return { ...a, task, meeting, indicators };
  };
  return { users, data: [...seed, ...extra].map(fix).map(withFacts) };
};
