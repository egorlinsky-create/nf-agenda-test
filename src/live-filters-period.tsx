// 08.12 (v26): панель фильтров упрощена — плоские аккордеоны без рамок внутри, разделители-линии, значение в заголовке только когда выбрано
// (рефы: Linear, Attio, Baymard). Прежняя панель с разделами и полями в рамках — тег period-v1.
// ВЕРСИЯ «ПЕРИОД» 07.12 (v25, отдельный файл; основной вариант — live-filters.tsx). Период — контекст списка в тулбаре: день / неделя / месяц / свой / всё время.
// Правило попадания (Г1): открытая задача — по плановому сроку, отложенная — по дате возврата, выполненная/отменённая — по факту, встреча — по дате встречи.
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
import { ArrowSort, Calendar, Check, Close, DownOutlined, FilterAdjust, SearchOutlined, SortDown, SortUp } from '@finance/icons';
import { Button, ButtonGroup, IButton } from '@finance/toolkit/button';
import { Checkbox, UserLogo } from '@finance/toolkit/lib';
import { DatePickerFinance, DateRangeFinance, ControllerRange } from '@finance/toolkit/date-picker-finance';
import { InfoTooltip } from '@finance/toolkit/info-tooltip';
import { useLabels, labelName } from './proto/meetingLabels';
import { DECISIONS, OBJECTIVES, decisionById, objectiveById, isClosedDecision, demoDecisionsFor } from './proto/demoDecisions';
import { FinalSelect } from '@finance/toolkit/final-select';
import { applyEdit, setDirectory, setEditToday, type EditPatch } from './proto/agendaEdit';
import { idQuery, matchId } from './proto/idSearch';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import type { Locale } from 'date-fns/locale/types';
import { AgendaView, useAgendaView } from './proto/agendaView';
import { useDateMask } from './proto/dateMask';
import { uxState, onUxReset } from './uxlab/bus';
import { setAgendaGroups, setAgendaEmpty, setAgendaFound, setAgendaIndex, type AgendaGroup } from './proto/agendaGroups';

type Tab = 'all' | 'task' | 'meeting';
// «До выполнения» — значения из варианта команды
type Due = 'any' | 'today' | '7' | '30';
type Field = 'kind' | 'taskStatus' | 'meetingStatus' | 'owner' | 'participant' | 'labels' | 'objectives' | 'decisions';
type Panel = { kind: Tab; statuses: string[]; owners: string[]; participants: string[]; from: string; to: string; overdue: boolean; due: Due; labels: string[]; objectives: string[]; decisions: string[] };
const EMPTY: Panel = { kind: 'all', statuses: [], owners: [], participants: [], from: '', to: '', overdue: false, due: 'any', labels: [], objectives: [], decisions: [] };
// v30–v31 (08.12): атрибуты. «Содержание встречи» — метки (в продукте: contentTypes); «Цели и УР» — несколько УР, выбор цели = все её УР,
// «Без УР», поиск без учёта регистра, завершённые и отменённые УР спрятаны (обратная связь ФД, «Требования к ДК»: Фильтрация 3, 8; Встречи/задачи 5, 7; Удобство ввода 4).
// «Без ответственного», «Без содержания», «Без УР» — чтобы найти неразобранное.
const NONE = '__none';
const decisionIdsOf = (a: any): string[] => (a.common?.decisions ?? []).map((d: any) => String(d.id));
// v30: цели — отдельный фильтр; цель записи — цели её УР
const objectiveIdsOf = (a: any): string[] => [...new Set((a.common?.decisions ?? []).map((d: any) => d.objective?.id).filter((x: any) => x != null).map(String))] as string[];
const ME = '5';
const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
const responsibleOf = (a: any): string[] => [a.task?.responsible?.kratosId].filter(Boolean);
const participantsOf = (a: any): string[] => [...(a.meeting?.participants ?? []), ...(a.task?.participants ?? [])].map((p: any) => p.kratosId);
const DUE_LABEL: Record<Due, string> = { any: 'Любой срок', today: 'Сегодня', '7': 'Ближайшие 7 дней', '30': 'Ближайшие 30 дней' };
const KIND_LABEL: Record<Tab, string> = { all: 'Все', task: 'Задачи', meeting: 'Встречи' };
const KIND_CHIP: Record<Tab, string> = { all: 'Все', task: 'Задача', meeting: 'Встреча' };
// «сегодня» демо-данных (как в makeDemo): пресеты срока считаются от неё
export const DEMO_TODAY = new Date(2026, 10, 10);
setEditToday(DEMO_TODAY);
const isoToDate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const dmy = (iso: string) => iso.split('-').reverse().join('.');
// дата записи (срок задачи / дата встречи) и сколько дней до неё; null — срока нет
const dueIso = (a: any): string | null => /^\d{4}-\d{2}-\d{2}/.exec(a.indicators?.displayDate ?? '')?.[0] ?? null;
const dueDays = (a: any): number | null => { const m = dueIso(a)?.split('-').map(Number); return m ? Math.round((+new Date(m[0], m[1] - 1, m[2]) - +DEMO_TODAY) / 864e5) : null; };
const isOpen = (a: any) => !['completed', 'cancelled'].includes(a.common.status);
// v52 (14.12): сортировка по «Дате выполнения» или «Дате встречи»; пока поле не выбрано — прежний порядок, сброс только «×»
type SortBy = 'due' | 'meet';
type Sort = 'def' | `${SortBy}-${'asc' | 'desc'}`;
const SORT_FIELD: Record<SortBy, string> = { due: 'Дата выполнения', meet: 'Дата встречи' };
const SORT_DIR = { asc: 'по возрастанию', desc: 'по убыванию' } as const;
const sortLabel = (s: Sort) => (s === 'def' ? 'Сортировка' : `${SORT_FIELD[s.split('-')[0] as SortBy]} ${s.endsWith('asc') ? '↑' : '↓'}`);
const SORT_KEY = 'nf-proto-agenda-sort';
const readSort = (): Sort => {
  try { const v = localStorage.getItem(SORT_KEY); if (v && /^(due|meet)-(asc|desc)$/.test(v)) return v as Sort; } catch { /* без сохранения */ }
  return 'def';
};
// дата и время встречи в карточке: у завершённой факт, если он есть, иначе план
const meetAt = (a: any): string | null => (a.common.status === 'completed' && a.meeting?.meetingFactDate) || a.meeting?.meetingStartAt || null;
const dueKey = (a: any) => { const s = a.common.type === 'meeting' ? a.meeting?.meetingStartAt : (a.common.status === 'postponed' ? a.task?.returnDate : a.task?.plannedDueDate); return s ? +new Date(s.length <= 10 ? `${s}T00:00:00` : s) : null; };
const isClosed = (a: any) => ['completed', 'cancelled'].includes(a.common.status);
// по умолчанию (07.12): открытые сверху по сроку, выполненные и отменённые — внизу
const defaultOrder = (list: any[]) => [...list].sort((x, y) => {
  if (isClosed(x) !== isClosed(y)) return isClosed(x) ? 1 : -1;
  const a = dueKey(x); const b = dueKey(y);
  if (a == null && b == null) return 0; if (a == null) return 1; if (b == null) return -1;
  return a - b;
});

// ---------- Период (v25) ----------
type PKind = 'all' | 'day' | 'week' | 'month' | 'custom';
type Period = { kind: PKind; anchor: string; from: string; to: string };
const isoD = (d: Date) => format(d, 'yyyy-MM-dd');
const TODAY_ISO = isoD(DEMO_TODAY);
const PERIOD0: Period = { kind: 'week', anchor: TODAY_ISO, from: '', to: '' };
const PREV_LABEL: Record<PKind, string> = { day: 'Предыдущий день', week: 'Предыдущая неделя', month: 'Предыдущий месяц', custom: '', all: '' };
const NEXT_LABEL: Record<PKind, string> = { day: 'Следующий день', week: 'Следующая неделя', month: 'Следующий месяц', custom: '', all: '' };
const plural = (n: number, one: string, few: string, many: string) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many; };
// «Ищем только за ноябрь 2026» / «за 9–15 ноября» / «за 10 ноября» / «с 4 ноября»
const searchScope = (p: Period) => {
  const l = periodLabel(p);
  if (p.kind === 'month') return `Ищем только за ${l.toLowerCase()}`;
  if (p.kind === 'day') return `Ищем только за ${l.replace(/^[^,]+, /, '')}`;
  return /^(с|по) /.test(l) ? `Ищем только ${l}` : `Ищем только за ${l}`;
};
// v41: подсветка совпадений без правки разметки карточки — CSS Custom Highlight API (Chrome 105+)
const paintHits = (query: string, idQ: string) => {
  const reg = (window as any).CSS?.highlights; const HL = (window as any).Highlight;
  if (!reg || !HL) return;
  const q = query.trim().toLowerCase();
  if (!q) { reg.delete('pf-hit'); return; }
  const ranges: Range[] = [];
  const mark = (el: Element, needle: string) => {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const t = (n.textContent ?? '').toLowerCase();
      for (let i = t.indexOf(needle); needle && i >= 0; i = t.indexOf(needle, i + needle.length)) {
        const r = new Range(); r.setStart(n, i); r.setEnd(n, i + needle.length); ranges.push(r);
      }
    }
  };
  document.querySelectorAll('[data-proto="title"]').forEach((el) => mark(el, q));
  // на экране ID с пробелами вокруг «/», запрос уже без пробелов — подсветке возвращаем их
  if (idQ) document.querySelectorAll('[data-proto="id"]').forEach((el) => mark(el, idQ.replace('/', ' / ').trimEnd()));
  reg.set('pf-hit', new HL(...ranges));
};
const PKIND_LABEL: Record<PKind, string> = { day: 'День', week: 'Неделя', month: 'Месяц', custom: 'Свой период', all: 'За всё время' };
const addDays = (iso: string, n: number) => { const d = isoToDate(iso); d.setDate(d.getDate() + n); return isoD(d); };
const rangeOf = (p: Period): [string, string] | null => {
  const a = isoToDate(p.anchor);
  if (p.kind === 'day') return [p.anchor, p.anchor];
  if (p.kind === 'week') { const mon = addDays(p.anchor, -((a.getDay() + 6) % 7)); return [mon, addDays(mon, 6)]; }
  if (p.kind === 'month') return [isoD(new Date(a.getFullYear(), a.getMonth(), 1)), isoD(new Date(a.getFullYear(), a.getMonth() + 1, 0))];
  if (p.kind === 'custom') return p.from || p.to ? [p.from || '0000-01-01', p.to || '9999-12-31'] : null;
  return null;
};
const shiftPeriod = (p: Period, dir: 1 | -1): Period => {
  if (p.kind === 'day') return { ...p, anchor: addDays(p.anchor, dir) };
  if (p.kind === 'week') return { ...p, anchor: addDays(p.anchor, 7 * dir) };
  if (p.kind === 'month') { const a = isoToDate(p.anchor); return { ...p, anchor: isoD(new Date(a.getFullYear(), a.getMonth() + dir, 1)) }; }
  return p;
};
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const withTyped = (c: any, ref: { current: boolean }) => {
  const orig = c.setValue.bind(c);
  c.setValue = (v: Date | undefined, i: number) => { ref.current = true; try { orig(v, i); } finally { ref.current = false; } };
  return c;
};
// свой период — как неделя: «4–18 ноября», «28 окт – 5 ноя», через год — «28 дек 2026 – 5 янв 2027»; год не пишем, если он демо-текущий
const rangeText = (from: string, to: string) => {
  const f = from ? isoToDate(from) : null; const t = to ? isoToDate(to) : null;
  const yr = (d: Date) => (d.getFullYear() === DEMO_TODAY.getFullYear() ? '' : ` ${d.getFullYear()}`);
  if (f && !t) return `с ${format(f, 'd MMMM', { locale: ru })}${yr(f)}`;
  if (!f && t) return `по ${format(t, 'd MMMM', { locale: ru })}${yr(t)}`;
  if (!f || !t) return '';
  if (from === to) return `${format(f, 'd MMMM', { locale: ru })}${yr(f)}`;
  if (f.getFullYear() !== t.getFullYear()) return `${format(f, 'd MMM yyyy', { locale: ru })} – ${format(t, 'd MMM yyyy', { locale: ru })}`;
  if (f.getMonth() === t.getMonth()) return `${f.getDate()}–${format(t, 'd MMMM', { locale: ru })}${yr(t)}`;
  return `${format(f, 'd MMM', { locale: ru })} – ${format(t, 'd MMM', { locale: ru })}${yr(t)}`;
};
const periodLabel = (p: Period) => {
  const r = rangeOf(p);
  if (!r) return p.kind === 'custom' ? 'Выберите даты' : 'Без ограничения по датам';
  const [f, t] = r.map(isoToDate);
  if (p.kind === 'day') return `${p.anchor === TODAY_ISO ? 'Сегодня' : cap(format(f, 'EEEEEE', { locale: ru }))}, ${format(f, 'd MMMM', { locale: ru })}`;
  if (p.kind === 'month') return cap(format(f, 'LLLL yyyy', { locale: ru }));
  if (p.kind === 'custom') return rangeText(p.from, p.to);
  return f.getMonth() === t.getMonth() ? `${f.getDate()}–${format(t, 'd MMMM', { locale: ru })}` : `${format(f, 'd MMM', { locale: ru })} – ${format(t, 'd MMM', { locale: ru })}`;
};
// «актуальная дата» записи для периода (Г1)
const day10 = (s?: string | null) => (s ? String(s).slice(0, 10) : null);
const periodDate = (a: any): string | null => {
  if (a.common.type === 'meeting') return day10(meetAt(a));
  if (['completed', 'cancelled'].includes(a.common.status)) return day10(a.task?.actualDueDate ?? a.task?.plannedDueDate);
  if (a.common.status === 'postponed') return day10(a.task?.returnDate ?? a.task?.plannedDueDate);
  return day10(a.task?.plannedDueDate);
};
// дата, по которой идёт порядок: та же, что в карточке
const sortStamp = (a: any): string => String((a.common.type === 'meeting' ? meetAt(a) : periodDate(a)) ?? '');
const byStamp = (list: any[], dir: 'asc' | 'desc') => [...list].sort((x, y) => (dir === 'asc' ? 1 : -1) * sortStamp(x).localeCompare(sortStamp(y)));
const DATE_RULE = 'Открытые задачи попадают в период по сроку, отложенные — по дате возврата, выполненные и отменённые — по дате закрытия. Встречи — по дате встречи.';

const matchPanel = (a: any, p: Panel) => {
  if (p.kind !== 'all' && a.common.type !== p.kind) return false;
  if (p.statuses.length && !p.statuses.includes(`${a.common.type}:${a.common.status}`)) return false;
  if (p.owners.length) {
    const r = responsibleOf(a);
    const ok = p.owners.some((id) => (id === NONE ? a.common.type === 'task' && !r.length : r.includes(id)));
    if (!ok) return false;
  }
  if (p.labels.length) {
    if (a.common.type !== 'meeting') return false;
    const ct: string[] = a.meeting?.contentTypes ?? [];
    if (!p.labels.some((l) => (l === NONE ? !ct.length : ct.includes(l)))) return false;
  }
  if (p.objectives.length) {
    const ids = objectiveIdsOf(a);
    if (!p.objectives.some((x) => (x === NONE ? !ids.length : ids.includes(x)))) return false;
  }
  if (p.decisions.length) {
    const ids = decisionIdsOf(a);
    if (!p.decisions.some((x) => (x === NONE ? !ids.length : ids.includes(x)))) return false;
  }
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
  // v30: в версии B только карточки — табличный вид убран, вид из прошлых заходов сбрасываем
  useEffect(() => { if (view !== 'cards') setView('cards'); }, [view]);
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
  // v43 (09.12): привязка задач к встречам из карточки (SUP-395) — пары «a-b»: true привязаны, false отвязаны поверх демо-связей
  const [pairs, setPairs] = useState<Record<string, boolean>>({});
  const pairKey = (x: number, y: number) => (x < y ? `${x}-${y}` : `${y}-${x}`);
  useEffect(() => {
    const on = (e: Event) => { const { a, b, on: v } = (e as CustomEvent).detail; setPairs((p) => ({ ...p, [pairKey(a, b)]: v })); };
    window.addEventListener('proto:link', on);
    return () => window.removeEventListener('proto:link', on);
  }, []);
  const withLinks = (a: any) => {
    const id = Number(a.common.id); const set = new Set<number>((a.common.links ?? []).map(Number));
    for (const [k, v] of Object.entries(pairs)) {
      const [x, y] = k.split('-').map(Number); const other = x === id ? y : y === id ? x : null;
      if (other == null) continue; if (v) set.add(other); else set.delete(other);
    }
    return set.size || a.common.links ? { ...a, common: { ...a.common, links: [...set] } } : a;
  };
  // SUP-395: задача, привязанная к задаче, — подзадача. Ключ — подзадача, значение — родитель (null — отвязана)
  const [parents, setParents] = useState<Record<number, number | null>>({});
  useEffect(() => {
    const on = (e: Event) => { const { child, parent } = (e as CustomEvent).detail; if (child !== parent) setParents((p) => ({ ...p, [child]: parent })); };
    window.addEventListener('proto:parent', on);
    return () => window.removeEventListener('proto:parent', on);
  }, []);
  const withParent = (a: any) => {
    const id = Number(a.common.id);
    return id in parents ? { ...a, common: { ...a.common, parentId: parents[id] ?? undefined } } : a;
  };
  setDirectory(users);
  const all = useMemo(() => [...added, ...data].map((a) => withParent(withLinks(applyEdit(a, edits[a.common.id])))), [added, data, edits, pairs, parents]);
  // v32: индекс записей для выпадашки связей в карточках списка
  useEffect(() => { setAgendaIndex(all); }, [all]);
  useEffect(() => () => setAgendaIndex(null), []);
  // 08.12: быстрое создание по макетам UI-2026 — ответственный и статус у задачи (15415:7066, 15530:19028), метки у встречи
  // Статус не выбран: только название → Черновик; есть дата → В работе; ответственный без даты → Запланирована. Выполнена: дата = факт и план
  // id новых записей — после самого большого id в демо, чтобы не совпасть с существующими (#1006, #1011…)
  const nextId = useRef(Math.max(999, ...data.map((a: any) => Number(a.common.id) || 0)) + 1);
  // v43: «Создать новую» из блока связей карточки — запись создаётся и сразу привязывается
  useEffect(() => {
    // v46 (Р6): из карточки приходят те же поля, что из быстрого создания в списке (дата, ответственный, статус, метки)
    const on = (e: Event) => { addActivity((e as CustomEvent).detail); };
    window.addEventListener('proto:add-linked', on);
    return () => window.removeEventListener('proto:add-linked', on);
  });
  const addActivity = async ({ type, title, date, contentTypes, responsible, status, cancelReason, linkTo }: any) => {
    const newId = nextId.current++;
    if (linkTo) {
      // задача из карточки задачи — подзадача; остальное — обычная связь «встреча — задача»
      const from = [...added, ...data].find((a) => Number(a.common.id) === Number(linkTo));
      if (type === 'task' && from?.common.type === 'task') setParents((p) => ({ ...p, [newId]: Number(linkTo) }));
      else setPairs((p) => ({ ...p, [pairKey(newId, Number(linkTo))]: true }));
    }
    const me = users.find((u) => u.kratosId === ME);
    const isMeeting = type === 'meeting';
    const start = date ? format(date, isMeeting ? "yyyy-MM-dd'T'HH:mm:ss" : 'yyyy-MM-dd') : null;
    const st = isMeeting ? 'planned' : status ?? (start ? 'in_progress' : responsible ? 'planned' : 'draft');
    const done = st === 'completed';
    const open = !['completed', 'cancelled'].includes(st);
    const diff = start ? Math.round((+isoToDate(start.slice(0, 10)) - +DEMO_TODAY) / 864e5) : null;
    const overdue = !isMeeting && open && diff != null && diff < 0;
    setAdded((prev) => [{
      common: { id: newId, type, status: st, workType: 'client', title, customerId: 1, createdBy: me, createdAt: new Date().toISOString(), decisions: [], participants: isMeeting ? [me] : [], ...(st === 'cancelled' ? { cancellationReason: cancelReason || 'Причина не указана' } : {}) },
      task: isMeeting ? null : { responsible: responsible ?? null, plannedDueDate: start, ...(done ? { actualDueDate: start } : {}), participants: [] },
      meeting: isMeeting ? { participants: [me], meetingStartAt: start, meetingEndAt: null, contentTypes } : null,
      indicators: { displayDate: start, displayDateType: done ? 'actual' : 'planned', isOverdue: overdue, overdueDays: overdue ? -diff! : 0, daysLeft: open && diff != null && diff >= 0 ? diff : null, dateChangesCount: 0, checklist: null, comments: null },
      isNew: true, methods: {},
    }, ...prev]);
  };

  // Фильтр применяется сразу
  const [f, setF] = useState<Panel>(EMPTY);
  const [pinned, setPinned] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => { setSlot(document.getElementById('pf-side-slot')); }, []);
  useLayoutEffect(() => { if (slot) slot.dataset.open = String(open); }, [slot, open]);
  const [sort, setSort] = useState<Sort>(readSort);
  useEffect(() => { try { localStorage.setItem(SORT_KEY, sort); } catch { /* без сохранения */ } }, [sort]);
  // Период: по умолчанию текущая неделя (Г3), выбор запоминается
  const PERIOD_KEY = 'nf-proto-period';
  const [period, setPeriod] = useState<Period>(() => { try { const v = JSON.parse(localStorage.getItem(PERIOD_KEY) ?? 'null'); if (v && v.kind) return v as Period; } catch (e) { /* нет доступа */ } return PERIOD0; });
  useEffect(() => { try { localStorage.setItem(PERIOD_KEY, JSON.stringify(period)); } catch (e) { /* без сохранения */ } }, [period]);
  const [showCarry, setShowCarry] = useState(true);   // Г4: просроченные открытые из прошлых периодов
  const [showNoDate, setShowNoDate] = useState(false); // Г5: без срока
  const [periodMenu, setPeriodMenu] = useState<{ x: number; y: number } | null>(null);
  // v46 (Р2): в выпадашке выбор — черновик; список меняется по «Применить», закрытие без него ничего не меняет
  const [draft, setDraft] = useState<Period>(PERIOD0);
  // v46 (Р3): маска ввода дат в полях календаря и ошибка при уходе из поля
  const calRef = useRef<HTMLDivElement>(null);
  const [calErr, setCalErr] = useState('');
  useDateMask(calRef, { validateOnBlur: true, onError: setCalErr }, [!!periodMenu]);
  useEffect(() => { if (!periodMenu) setCalErr(''); }, [periodMenu]);
  // выбор своего периода: пока не выбраны обе даты, список остаётся в прежнем периоде
  const [pick, setPick] = useState<{ from: string; to: string } | null>(null);
  useEffect(() => { if (!periodMenu) setPick(null); }, [periodMenu]);
  // UXU-57: строка «Просрочено» в правом блоке включает «Только просроченные»
  useEffect(() => {
    const on = (e: Event) => setF((p) => ({ ...p, overdue: (e as CustomEvent).detail !== false }));
    window.addEventListener('proto:filter-overdue', on);
    return () => window.removeEventListener('proto:filter-overdue', on);
  }, []);
  useEffect(() => { window.dispatchEvent(new CustomEvent('proto:overdue-state', { detail: f.overdue })); }, [f.overdue]);
  // раскрытые поля запоминаются; по умолчанию все свёрнуты, как в варианте команды
  const FIELD_KEY = 'nf-proto-min-fields';
  const [openF, setOpenF] = useState<Field[]>(() => { try { const v = JSON.parse(localStorage.getItem(FIELD_KEY) ?? 'null'); if (Array.isArray(v)) return v as Field[]; } catch (e) { /* нет доступа */ } return ['kind', 'taskStatus', 'meetingStatus']; });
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

  // v41 (09.12): поиск по названию и по ID. ID подзадачи — «ID родителя/ID подзадачи» (903/911):
  // «903» находит задачу и её подзадачи, «911» — подзадачу. Запрос-ID ищет за всё время, без периода.
  const idQ = idQuery(query);
  const base = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((a) => (idQ ? matchId(a, idQ) : false) || a.common.title.toLowerCase().includes(q));
  }, [all, query, idQ]);
  const range = idQ ? null : rangeOf(period);
  const isCurrent = !!range && range[0] <= TODAY_ISO && TODAY_ISO <= range[1];
  // v29 (08.12): список периода разбит на группы — «Просрочено», дни периода, «Без срока».
  // Каждая запись стоит под той датой, по которой попала в период; в карточке показана эта же дата (план, возврат или факт).
  // v44 (09.12): созданные сейчас записи всегда первыми под строкой создания — вне периода, фильтров и сортировки (новые сверху).
  // Учитывается только поиск. После перезагрузки (следующий заход) запись встаёт на место по сортировке.
  const freshIds = useMemo(() => new Set(added.map((a) => Number(a.common.id))), [added]);
  const facet = useMemo(() => {
    const fresh = base.filter((a) => freshIds.has(Number(a.common.id)));
    const byPanel = base.filter((a) => !freshIds.has(Number(a.common.id)) && matchPanel(a, f)).map((a) => {
      if (a.common.type !== 'task') return a;
      const d = periodDate(a);
      if (!d || String(a.indicators?.displayDate ?? '').slice(0, 10) === d) return a;
      const fact = ['completed', 'cancelled'].includes(a.common.status) && !!a.task?.actualDueDate;
      return { ...a, indicators: { ...a.indicators, displayDate: d, displayDateType: fact ? 'actual' : 'planned' } };
    });
    // v37 (08.12): плашки «Просрочено» нет — просроченные ищутся фильтром «Только просроченные» (за любые даты).
    // Остальное: список по периоду и сортировке; «Без срока» — единственная группа, снизу.
    const noDate: any[] = []; const rest: any[] = [];
    for (const a of byPanel) {
      const d = periodDate(a);
      // v45 (09.12): «Только просроченные» работает внутри периода (ноябрь → просроченные со сроком в ноябре); за всё время — все
      if (!d) { noDate.push(a); continue; }
      if (!range || (d >= range[0] && d <= range[1])) rest.push(a);
    }
    const groups: AgendaGroup[] = [];
    const list: any[] = [];
    const push = (g: Omit<AgendaGroup, 'ids'>, items: any[], keepOrder = false) => {
      if (!items.length) return;
      const sorted = keepOrder ? items : defaultOrder(items);
      groups.push({ ...g, ids: sorted.map((a) => a.common.id) });
      list.push(...sorted);
    };
    let hidden = 0;
    if (sort === 'def') {
      // одна общая группа, без лишнего зазора: сначала новые (в порядке создания, свежая сверху), затем остальные
      push({ key: 'rest', title: '', plain: true }, [...fresh, ...defaultOrder(rest)], true);
      push({ key: 'nodate', title: 'Без срока', collapsible: true, collapsed: !showNoDate, note: range ? 'не попадают ни в один период' : 'дата не указана' }, noDate);
      hidden = showNoDate ? 0 : noDate.length;
    } else {
      const [by, dir] = sort.split('-') as [SortBy, 'asc' | 'desc'];
      const tasks = rest.filter((a) => a.common.type === 'task');
      const meetings = byStamp(rest.filter((a) => a.common.type === 'meeting'), dir);
      if (by === 'due') {
        // задачи одним массивом по дате в карточке (закрытые не уходят вниз), встречи — отдельной группой по своей дате
        push({ key: 'rest', title: '', plain: true }, [...fresh, ...byStamp(tasks, dir)], true);
        push({ key: 'meetings', title: '', plain: true, divider: `Встречи: не имеют поля «${SORT_FIELD.due}», по своей дате` }, meetings, true);
      } else {
        // связки: встреча, под ней привязанные задачи по своей дате по возрастанию; задача стоит только в одной связке
        const used = new Set<number>();
        const bundles = meetings.flatMap((m) => {
          const links = new Set<number>((m.common.links ?? []).map(Number));
          const linked = byStamp(tasks.filter((t) => !used.has(Number(t.common.id)) && links.has(Number(t.common.id))), 'asc');
          linked.forEach((t) => used.add(Number(t.common.id)));
          return [m, ...linked.map((t) => ({ ...t, protoMeeting: { at: meetAt(m), fact: m.common.status === 'completed' && !!m.meeting?.meetingFactDate, cancelled: m.common.status === 'cancelled' } }))];
        });
        const free = byStamp(tasks.filter((t) => !used.has(Number(t.common.id))), dir);
        // встреча задачи может быть отфильтрована или вне периода — тогда задача не «без встречи»
        const noMeeting = free.every((t) => !(t.common.links ?? []).length);
        push({ key: 'rest', title: '', plain: true }, [...fresh, ...bundles], true);
        push({ key: 'free', title: '', plain: true, divider: `${noMeeting ? 'Задачи без встречи' : 'Остальные задачи'}: по своей дате` }, free, true);
      }
      push({ key: 'nodate', title: '', plain: true, divider: `Без даты: ${noDate.length}` }, noDate, true);
    }
    return { list, groups, total: list.length, visible: list.length - hidden, carry: 0, noDate: noDate.length };
  }, [base, f, range?.[0], range?.[1], isCurrent, showCarry, showNoDate, sort, period.kind, freshIds]);
  const shown = facet.list;
  useEffect(() => { setAgendaGroups(facet.groups); }, [facet.groups]);
  useEffect(() => () => setAgendaGroups(null), []);
  // v42 (09.12): «Найдено: N» переехал из строки чипсов под строку создания — в список
  useEffect(() => { setAgendaFound(facet.total); }, [facet.total]);
  useEffect(() => () => setAgendaFound(null), []);
  useEffect(() => {
    const on = (e: Event) => {
      const key = (e as CustomEvent).detail;
      if (key === 'overdue') setShowCarry((v) => !v);
      if (key === 'nodate') setShowNoDate((v) => !v);
    };
    window.addEventListener('proto:agenda-group-toggle', on);
    return () => window.removeEventListener('proto:agenda-group-toggle', on);
  }, []);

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
  const peopleLabels = (ids: string[]) => ids.map((id) => (id === NONE ? 'Без ответственного' : fullName(byId(id))));
  const labelList = useLabels();
  const labelLabels = (ids: string[]) => ids.map((id) => (id === NONE ? 'Без содержания' : labelName(id)));
  const objectiveLabels = (ids: string[]) => ids.map((id) => (id === NONE ? 'Без цели' : objectiveById(Number(id))?.title ?? `Цель №${id}`));
  const decisionLabels = (ids: string[]) => ids.map((id) => (id === NONE ? 'Без УР' : decisionById(Number(id))?.title ?? `УР №${id}`));
  const [decQ, setDecQ] = useState('');
  const [showClosed, setShowClosed] = useState(false);
  // смена типа снимает статусы другого типа (решение 11.11)
  const setKind = (kind: Tab) => setF((p) => ({ ...p, kind, statuses: kind === 'all' ? p.statuses : p.statuses.filter((x) => x.startsWith(`${kind}:`)), labels: kind === 'task' ? [] : p.labels, owners: kind === 'meeting' ? p.owners.filter((x) => x !== NONE) : p.owners }));
  const fPeriod = f.from || f.to ? `${f.from ? dmy(f.from) : '…'} – ${f.to ? dmy(f.to) : '…'}` : '';
  const isApplied = f.kind !== 'all' || f.statuses.length > 0 || f.owners.length > 0 || f.participants.length > 0 || !!fPeriod || f.overdue || f.due !== 'any' || f.labels.length > 0 || f.objectives.length > 0 || f.decisions.length > 0 || pinned.length > 0;
  const reset = () => { setF(EMPTY); setPeopleQ({}); setPinned([]); };

  // ---------- Аккордеон без рамки: строка-заголовок «Название · значение ⌄», тело раскрывается под ней; между строками — линия ----------
  const EMPTY_VALS = ['Все', 'Все статусы', ''];
  const fieldBox = (k: Field, title: string, value: string, body: React.ReactNode) => {
    const on = openF.includes(k);
    const set = !EMPTY_VALS.includes(value);
    return (
      <div className={cl('pf-acc', { open: on, set })} key={k}>
        <button type="button" className="pf-acc-head" aria-expanded={on} onClick={() => toggleF(k)}>
          <span className="pf-acc-title">{title}</span>
          {set && <span className="pf-acc-val">{value}</span>}
          <span className="pf-field-chev"><DownOutlined width={12} height={12} /></span>
        </button>
        {on && <div className="pf-acc-body">{body}</div>}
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
          {k === 'owner' && !q && (
            <Checkbox className="pf-cb" checked={ids.includes(NONE)} label="Без ответственного"
              onChange={() => setF((p) => ({ ...p, owners: toggle(p.owners, NONE) }))} />
          )}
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
    <div className="pf-copts" role="radiogroup" aria-label="Тип деятельности">
      {(['all', 'task', 'meeting'] as Tab[]).map((v) => (
        <button key={v} type="button" role="radio" aria-checked={f.kind === v} className={cl('pf-copt', { on: f.kind === v })} onClick={() => setKind(v)}>{KIND_LABEL[v]}</button>
      ))}
    </div>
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
  const labelsBody = (
    <div className="pf-checks" role="group" aria-label="Содержание встречи">
      {labelList.map((l) => (
        <Checkbox key={l.id} className="pf-cb" checked={f.labels.includes(l.id)} label={l.name}
          onChange={() => setF((p) => ({ ...p, labels: toggle(p.labels, l.id) }))} />
      ))}
      <Checkbox className="pf-cb" checked={f.labels.includes(NONE)} label="Без содержания"
        onChange={() => setF((p) => ({ ...p, labels: toggle(p.labels, NONE) }))} />
    </div>
  );
  // v30 (08.12): «Цели» и «УР» — два отдельных фильтра без вложенности: у цели свои связи (УР, привязки), вложенный список потом пришлось бы разбирать
  const DEC_CLOSED_LABEL: Record<string, string> = { completed: 'выполнено', cancelled: 'отменено' };
  const objectivesBody = (
    <div className="pf-checks" role="group" aria-label="Цели">
      <Checkbox className="pf-cb" checked={f.objectives.includes(NONE)} label="Без цели"
        onChange={() => setF((p) => ({ ...p, objectives: toggle(p.objectives, NONE) }))} />
      {OBJECTIVES.map((o) => (
        <Checkbox key={o.id} className="pf-cb" checked={f.objectives.includes(String(o.id))} label={o.title}
          onChange={() => setF((p) => ({ ...p, objectives: toggle(p.objectives, String(o.id)) }))} />
      ))}
    </div>
  );
  const decisionsBody = (() => {
    const q = decQ.trim().toLocaleLowerCase('ru');
    const closedCount = DECISIONS.filter(isClosedDecision).length;
    const list = DECISIONS.filter((d) => (q ? d.title.toLocaleLowerCase('ru').includes(q) : showClosed || !isClosedDecision(d)));
    return (
      <>
        <SearchInput searchValue={decQ} setSearchValue={setDecQ} placeholder="Поиск по УР" />
        <div className="pf-checks pf-checks-scroll" role="group" aria-label="УР">
          {!q && (
            <Checkbox className="pf-cb" checked={f.decisions.includes(NONE)} label="Без УР"
              onChange={() => setF((p) => ({ ...p, decisions: toggle(p.decisions, NONE) }))} />
          )}
          {list.map((d) => (
            <Checkbox key={d.id} className="pf-cb" checked={f.decisions.includes(String(d.id))}
              label={<span className="pf-dlabel">{d.title}{isClosedDecision(d) && <span className="pf-dstatus"> · {DEC_CLOSED_LABEL[d.status]}</span>}</span>}
              onChange={() => setF((p) => ({ ...p, decisions: toggle(p.decisions, String(d.id)) }))} />
          ))}
          {!list.length && <div className="pf-nobody">Ничего не нашли</div>}
        </div>
        {!q && closedCount > 0 && (
          <button type="button" className="pf-link pf-dmore" onClick={() => setShowClosed((v) => !v)}>
            {showClosed ? 'Скрыть выполненные и отменённые УР' : `Показать выполненные и отменённые УР · ${closedCount}`}
          </button>
        )}
      </>
    );
  })();
  // v29: «Только просроченные» — тоггл, а не чекбокс: это режим списка, а не значение из перечня. v45: работает внутри выбранного периода
  const overdueAllList = base.filter((a) => isOpen(a) && a.indicators.isOverdue && matchPanel(a, { ...f, overdue: false }));
  const inRange = (a: any) => { const d = periodDate(a); return !range || (!!d && d >= range[0] && d <= range[1]); };
  const overdueCount = overdueAllList.filter(inRange).length;
  const overdueAll = overdueAllList.length;
  const scopeWord = range ? searchScope(period).replace(/^Ищем только /, '') : 'за всё время';
  const overdueBody = (
    <button type="button" role="switch" aria-checked={f.overdue} className="pf-switch-row" data-ux="overdue" onClick={() => setF((p) => ({ ...p, overdue: !p.overdue }))}>
      <span className="pf-switch-text">
        {/* v47 (11.12): название точное — «Просроченные»; счётчик — за выбранный период, без периода — за всё время */}
        <span className="pf-switch-label">Просроченные</span>
        <span className="pf-switch-sub">{`Найдено: ${overdueCount} · ${scopeWord}`}</span>
      </span>
      <span className="pf-switch" aria-hidden="true" />
    </button>
  );

  const panel = (slot || open) && (
    <div className={cl('pf-panel pf-side pf-min', { 'pf-dock': !!slot })} data-proto="filter-panel" role="region" aria-label="Фильтры">
      <div className="pf-panel-head">
        <span className="pf-panel-title">Фильтры</span>
        <span className="pf-panel-actions">
          {isApplied && <button type="button" className="pf-link" onClick={reset}>Сбросить</button>}
          <button type="button" className="pf-panel-close" aria-label="Закрыть фильтры" title="Закрыть фильтры" onClick={() => setOpen(false)}><Close width={16} height={16} /></button>
        </span>
      </div>
      <div className="pf-panel-body">
        {/* v47: блок просрочек с заливкой (реф — «Просрочено» в фильтрах WB), закреплён сверху панели и не уезжает со списком */}
        <div className="pf-od-wrap"><div className={cl('pf-od', { on: f.overdue })}>{overdueBody}</div></div>
        {fieldBox('kind', 'Тип деятельности', f.kind === 'all' ? '' : KIND_LABEL[f.kind], kindBody)}
        {f.kind !== 'meeting' && statusField('task')}
        {f.kind !== 'task' && statusField('meeting')}
        {peopleField('owner')}
        {peopleField('participant')}
        {f.kind !== 'task' && fieldBox('labels', 'Содержание встречи', summary(labelLabels(f.labels), ''), labelsBody)}
        {fieldBox('objectives', 'Цели', summary(objectiveLabels(f.objectives), ''), objectivesBody)}
        {fieldBox('decisions', 'УР', summary(decisionLabels(f.decisions), ''), decisionsBody)}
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
  useEffect(() => {
    if (!periodMenu) return;
    const out = (e: MouseEvent) => { const el = e.target as HTMLElement; if (el.closest('.pf-period-pop') || el.closest('.pf-period-btn')) return; setPeriodMenu(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPeriodMenu(null); setTimeout(() => (document.querySelector('.pf-period-btn') as HTMLElement | null)?.focus(), 0); } };
    const move = (e: Event) => { if (!(e.target as HTMLElement)?.closest?.('.pf-period-pop')) setPeriodMenu(null); };
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc);
    window.addEventListener('resize', move); window.addEventListener('scroll', move, true);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); window.removeEventListener('resize', move); window.removeEventListener('scroll', move, true); };
  }, [periodMenu]);
  const dueBody = (
    <div className="pf-copts" role="radiogroup" aria-label="До выполнения">
      {(Object.keys(DUE_LABEL) as Due[]).map((v) => (
        <button key={v} type="button" role="radio" aria-checked={f.due === v} className={cl('pf-copt', { on: f.due === v })}
          onClick={() => { setF((p) => ({ ...p, due: v })); setPop(null); }}>{DUE_LABEL[v]}</button>
      ))}
    </div>
  );
  // v30 (08.12): чипс живёт, пока его не убрали крестиком. Крестик — убрать фильтр из применённых (и его значения).
  // «Очистить» в выпадашке чипса — снять выбранные значения, а сам фильтр-чипс оставить («Ответственный: Все»).
  // Так в исследовании видно, какие фильтры держат постоянно, — кандидаты в фильтры по умолчанию.
  type ChipDef = { label?: string; value: string; has: boolean; clear: () => void };
  const chipDefs: Record<string, ChipDef> = {
    kind: { label: 'Тип деятельности', value: f.kind === 'all' ? 'Все' : KIND_CHIP[f.kind], has: f.kind !== 'all', clear: () => setKind('all') },
    ts: { label: 'Статус задач', value: summary(statusLabels('task'), 'Все статусы'), has: statusLabels('task').length > 0, clear: () => setF((p) => ({ ...p, statuses: p.statuses.filter((x) => !x.startsWith('task:')) })) },
    ms: { label: 'Статус встреч', value: summary(statusLabels('meeting'), 'Все статусы'), has: statusLabels('meeting').length > 0, clear: () => setF((p) => ({ ...p, statuses: p.statuses.filter((x) => !x.startsWith('meeting:')) })) },
    ow: { label: 'Ответственный', value: summary(peopleLabels(f.owners)), has: f.owners.length > 0, clear: () => setF((p) => ({ ...p, owners: [] })) },
    pa: { label: 'Участники', value: summary(peopleLabels(f.participants)), has: f.participants.length > 0, clear: () => setF((p) => ({ ...p, participants: [] })) },
    lb: { label: 'Содержание встречи', value: summary(labelLabels(f.labels)), has: f.labels.length > 0, clear: () => setF((p) => ({ ...p, labels: [] })) },
    gl: { label: 'Цели', value: summary(objectiveLabels(f.objectives)), has: f.objectives.length > 0, clear: () => setF((p) => ({ ...p, objectives: [] })) },
    dc: { label: 'УР', value: summary(decisionLabels(f.decisions)), has: f.decisions.length > 0, clear: () => setF((p) => ({ ...p, decisions: [] })) },
    od: { label: 'Просроченность', value: f.overdue ? 'Просроченные' : 'Все', has: f.overdue, clear: () => setF((p) => ({ ...p, overdue: false })) },
  };
  // выбрал значение где угодно (панель, выпадашка) — фильтр попадает в применённые
  const withValue = Object.keys(chipDefs).filter((k) => chipDefs[k].has).join();
  useEffect(() => {
    const add = withValue ? withValue.split(',') : [];
    setPinned((prev) => (add.every((k) => prev.includes(k)) ? prev : [...prev, ...add.filter((k) => !prev.includes(k))]));
  }, [withValue]);
  const chips = pinned.filter((k) => chipDefs[k]).map((key) => ({ key, ...chipDefs[key], remove: () => { chipDefs[key].clear(); setPinned((prev) => prev.filter((x) => x !== key)); } }));


  // uxlab: состояние экрана для тестирования и сброс к старту задания (без ?t= в адресе ничего не делает)
  useEffect(() => {
    uxState({ variant: 'B', labels: f.labels, objectives: f.objectives, decisions: f.decisions, pinned, kind: f.kind, statuses: f.statuses, owners: f.owners, participants: f.participants, from: f.from, to: f.to, overdue: f.overdue, periodKind: period.kind, periodFrom: range?.[0] ?? null, periodTo: range?.[1] ?? null, periodMenu: !!periodMenu, carryShown: showCarry, noDateShown: showNoDate,
      active: chips.length, query, view, sort, panelOpen: open, chip: pop?.key ?? null, search: searchOpen, count: shown.length });
  });
  useEffect(() => onUxReset((s: any) => {
    setF({ ...EMPTY, ...(s.filters ?? {}) }); setPeopleQ({}); setQuery(''); setSearchOpen(false); setPop(null); setOpen(false); setSort('def'); setPeriod(s.period ?? PERIOD0); setPeriodMenu(null); setShowCarry(true); setShowNoDate(false); setPinned([]);
    if (s.view) setView(s.view);
  }), []);

  // v31: заглушка — в списке под блоком создания; если список продукта пустым не рисуется, остаётся под тулбаром
  const emptyBox = (
    <div className="pf-empty">
      <div className="pf-empty-icon"><FilterAdjust width={24} height={24} /></div>
      {range && f.overdue && overdueCount === 0 && overdueAll > 0 && !query ? (<>
        <div className="pf-empty-title">{`Просроченных ${scopeWord} нет`}</div>
        <span>{`Всего просрочено: ${overdueAll}`}</span>
      </>) : idQ ? (<>
        <div className="pf-empty-title">Нет задачи или встречи с ID {idQ}</div>
        <span>Проверьте номер. Если его дал коллега, возможно, у вас нет доступа — попросите его у ответственного</span>
      </>) : (<>
        <div className="pf-empty-title">Ничего не нашлось</div>
        <span>Попробуйте убрать часть условий</span>
      </>)}
      {range && f.overdue && overdueCount === 0 && overdueAll > 0 && !query
        ? <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} onClick={() => setPeriod((p) => ({ ...p, kind: 'all' }))}>{`Показать все просроченные (${overdueAll})`}</Button>
        : <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} onClick={() => { reset(); setQuery(''); setSearchOpen(false); }}>Сбросить фильтры и поиск</Button>}
    </div>
  );
  const isEmpty = !shown.length;
  const [emptyInList, setEmptyInList] = useState(true);
  useEffect(() => {
    setAgendaEmpty(isEmpty ? emptyBox : null);
    if (!isEmpty) return;
    const t = setTimeout(() => setEmptyInList(!!document.querySelector('.pg-empty-slot')), 300);
    return () => clearTimeout(t);
  }, [isEmpty, idQ, f.overdue, overdueCount, overdueAll, scopeWord]);
  // v41: подсветка совпадений после отрисовки списка
  useEffect(() => { const t = setTimeout(() => paintHits(query, idQ), 60); return () => clearTimeout(t); }, [query, idQ, shown]);
  useEffect(() => () => { (window as any).CSS?.highlights?.delete('pf-hit'); }, []);
  useEffect(() => () => setAgendaEmpty(null), []);

  // v52: меню сортировки — DropDown ДС (ButtonGroup); пункты — настоящие кнопки, чтобы работать с клавиатуры
  const sortRef = useRef<HTMLDivElement>(null);
  const sortTrigger = () => sortRef.current?.querySelector<HTMLButtonElement>('button:not(.pf-sort-x)');
  const pickSort = (v: Sort) => { setSort(v); setTimeout(() => sortTrigger()?.focus(), 0); };
  const sortKeys = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); document.body.click(); sortTrigger()?.focus(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...document.querySelectorAll<HTMLButtonElement>('.pf-sort-menu .pf-sort-item')];
    items[(items.indexOf(e.currentTarget) + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  };
  const sortItem = (v: Sort, text: string, label: string, icon: React.ReactNode, first: boolean) => ({
    id: v,
    onClick: () => pickSort(v),
    text: (
      <button type="button" className={cl('pf-sort-item', { on: v === sort })} aria-pressed={v === sort} aria-label={label} onKeyDown={sortKeys}
        ref={v === sort || (sort === 'def' && first) ? (el) => { if (el && !el.dataset.focused) { el.dataset.focused = '1'; setTimeout(() => el.focus({ preventScroll: true }), 30); } } : undefined}>
        <span className="pf-sort-ico" aria-hidden="true">{icon}</span>
        <span className="pf-sort-text">{text}</span>
        {v === sort && <span className="pf-sort-check" aria-hidden="true"><Check width={16} height={16} /></span>}
      </button>
    ),
  });
  const sortGroup = (by: SortBy) => [
    ...(by === 'due' ? [] : ['line']),
    { id: `head-${by}`, textStyles: 'pf-sort-headrow', onClick: () => false, text: <span className="pf-sort-head">{SORT_FIELD[by]}</span> },
    ...(['asc', 'desc'] as const).map((d) => sortItem(`${by}-${d}`, cap(SORT_DIR[d]), `${SORT_FIELD[by]}, ${SORT_DIR[d]}`,
      d === 'asc' ? <SortUp width={16} height={16} /> : <SortDown width={16} height={16} />, by === 'due' && d === 'asc')),
  ];

  const controls = (
    <div className="pf-controls">
      <div className="pf-row1">
        {/* v41 (09.12): слева сначала период (контекст списка), за ним поиск; справа сортировка и фильтры */}
        {/* v46 (Р1, Р2 UX-теста): три отдельных элемента — «<», поле периода как кнопка (рамка поля ДС, календарь слева, без шеврона), «>».
            Ссылки «Сегодня» в тулбаре нет — это пресет в выпадашке; «Сбросить» и «Применить» — внизу выпадашки */}
        <div className="pf-period" role="group" aria-label="Период списка">
          {['day', 'week', 'month'].includes(period.kind) && (
            <button type="button" className="pf-period-arrow" aria-label={PREV_LABEL[period.kind]} title={PREV_LABEL[period.kind]} onClick={() => setPeriod((p) => shiftPeriod(p, -1))}><DownOutlined width={12} height={12} /></button>
          )}
          <button type="button" className={cl('pf-period-btn', { open: !!periodMenu })} aria-haspopup="dialog" aria-expanded={!!periodMenu}
            onClick={(e) => { if (periodMenu) { setPeriodMenu(null); return; } const r = (e.currentTarget.parentElement ?? e.currentTarget).getBoundingClientRect(); setDraft(period); setPeriodMenu({ x: r.left, y: r.bottom + 4 }); }}>
            <span className="pf-period-ico" aria-hidden="true"><Calendar width={16} height={16} /></span>
            <span className="pf-period-range" aria-label={`Период: ${PKIND_LABEL[period.kind]}, ${period.kind === 'all' ? 'без ограничений' : periodLabel(period)}`}>{period.kind === 'all' ? 'За всё время' : periodLabel(period)}</span>
          </button>
          {['day', 'week', 'month'].includes(period.kind) && (
            <button type="button" className="pf-period-arrow next" aria-label={NEXT_LABEL[period.kind]} title={NEXT_LABEL[period.kind]} onClick={() => setPeriod((p) => shiftPeriod(p, 1))}><DownOutlined width={12} height={12} /></button>
          )}
        </div>
        <div ref={titleRef} className={cl('pf-search pf-search-title pf-search-fixed', { 'has-q': !!query })} role="search"
          onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery(''); } }}>
          <SearchInput searchValue={query} setSearchValue={(v: any) => setQuery(v)} placeholder="Найти по названию или ID" />
          {query && <button type="button" className="pf-search-clear" aria-label="Очистить поиск" title="Очистить поиск" onClick={() => { setQuery(''); focusTitle(); }}><Close width={16} height={16} /></button>}
        </div>
        <div className="pf-right">
          <div ref={sortRef} className={cl('pf-sort', { applied: sort !== 'def' })}>
            <ButtonGroup
              iconLeft={<ArrowSort />} size={IButton.Size.Medium} color={IButton.Color.Secondary} positionX="right" isPortal
              ariaLabel={sort === 'def' ? 'Сортировка' : `Сортировка: ${SORT_FIELD[sort.split('-')[0] as SortBy]}, ${SORT_DIR[sort.split('-')[1] as 'asc' | 'desc']}`}
              optionsMenuClassName="pf-sort-menu"
              options={[...sortGroup('due'), ...sortGroup('meet')] as any}
            >
              {sortLabel(sort)}
            </ButtonGroup>
            {sort !== 'def' && (
              <button type="button" className="pf-sort-x" aria-label="Сбросить сортировку" title="Сбросить сортировку" onClick={() => { pickSort('def'); }}>
                <Close width={12} height={12} />
              </button>
            )}
          </div>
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

      {!!idQ && period.kind !== 'all' && (
        <div className="pf-period-note" role="status"><span>Ищем по ID за всё время, период не учитываем</span></div>
      )}
      {/* v45: просроченные считаются внутри периода — говорим, за какой, и даём выйти на все */}
      {range && f.overdue && (
        <div className="pf-period-note" role="status">
          <span>{`Просроченные ${scopeWord}`}{overdueAll > overdueCount && overdueCount > 0 && <> · <button type="button" className="pf-link" onClick={() => setPeriod((p) => ({ ...p, kind: 'all' }))}>{`Показать все просроченные (${overdueAll})`}</button></>}</span>
        </div>
      )}
      {range && !!query && period.kind !== 'all' && (
        <div className="pf-period-note" role="status">
          <span>{searchScope(period)} · <button type="button" className="pf-link" onClick={() => setPeriod((p) => ({ ...p, kind: 'all' }))}>Искать за всё время</button></span>
        </div>
      )}

      {/* v42: строка применённых условий — только если они есть; «Найдено» теперь в списке под строкой создания */}
      {chips.length > 0 && (
        <div className="pf-applied" data-proto="applied-filters">
          {chips.map((c) => (
            <span key={c.key} className={cl('pf-fchip', { open: pop?.key === c.key })} data-chip={c.key}>
              <button type="button" className="pf-fchip-main" aria-haspopup="dialog" aria-expanded={pop?.key === c.key} onClick={(e) => openPop(c.key, e.currentTarget.parentElement as HTMLElement)}>
                {c.label && <span className="pf-fchip-label">{c.label}:</span>}
                <span className={cl({ 'pf-fchip-val': !!c.label, 'pf-fchip-empty': !c.has })}>{c.value}</span>
              </button>
              <button type="button" className="pf-fchip-x" data-ux={`chip.remove.${c.key}`} aria-label={`Убрать фильтр «${c.label ?? c.value}»`} title="Убрать фильтр" onClick={() => { c.remove(); if (pop?.key === c.key) setPop(null); }}><Close width={12} height={12} /></button>
            </span>
          ))}
          {chips.length > 0 && <button type="button" className="pf-link" onClick={reset}>Сбросить фильтры</button>}
        </div>
      )}

      {!shown.length && !emptyInList && emptyBox}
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
    lb: { title: 'Содержание встречи', body: labelsBody },
    gl: { title: 'Цели', body: objectivesBody },
    dc: { title: 'УР', body: decisionsBody },
    du: { title: 'До выполнения', body: dueBody },
  };
  const popChip = pop && chips.find((c) => c.key === pop.key);
  // ---------- Меню периода (v28, 08.12; v46, 09.12 — по итогам UX-теста): пресеты слева (название + диапазон дат под ним, выбранный — фон и галочка), календарь ДС справа ----------
  // v46 (Р2): выбор в меню — черновик (draft); список меняется по «Применить». «Сбросить» возвращает черновик к текущей неделе (по умолчанию).
  // Пресеты: «Сегодня», «Текущая неделя», «Текущий месяц», «Прошлый месяц», «Свой период», «За всё время»; под названием — диапазон «08.12–14.12.2026».
  // Стрелки в тулбаре шагают днём / неделей / месяцем по выбранному виду; пресет подсвечен, только когда выбран ровно его интервал.
  const PREV_MONTH = isoD(new Date(DEMO_TODAY.getFullYear(), DEMO_TODAY.getMonth() - 1, 1));
  const dp = draft;
  type Preset = 'day' | 'week' | 'month' | 'prevMonth' | 'custom' | 'all';
  const PRESET_PERIOD: Record<Exclude<Preset, 'custom'>, Period> = {
    day: { ...PERIOD0, kind: 'day' }, week: { ...PERIOD0, kind: 'week' }, month: { ...PERIOD0, kind: 'month' },
    prevMonth: { ...PERIOD0, kind: 'month', anchor: PREV_MONTH }, all: { ...PERIOD0, kind: 'all' },
  };
  const sameRange = (a: Period, b: Period) => a.kind === b.kind && (a.kind === 'all' || rangeOf(a)?.join() === rangeOf(b)?.join());
  const presetOn = (id: Preset) => (pick ? id === 'custom' : id === 'custom' ? dp.kind === 'custom' : sameRange(dp, PRESET_PERIOD[id]));
  const dmyShort = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
  const numRange = (r: [string, string] | null) => {
    if (!r) return '';
    const [f, t] = r;
    if (f === t) return dmy(f);
    if (f.startsWith('0000')) return `по ${dmy(t)}`;
    if (t.startsWith('9999')) return `с ${dmy(f)}`;
    return f.slice(0, 4) === t.slice(0, 4) ? `${dmyShort(f)}–${dmy(t)}` : `${dmy(f)}–${dmy(t)}`;
  };
  const subOf = (id: Preset) => {
    if (id === 'custom') return dp.kind === 'custom' && !pick && rangeOf(dp) ? numRange(rangeOf(dp)) : 'Любые даты';
    if (id === 'all') return 'Все встречи и задачи';
    return numRange(rangeOf(PRESET_PERIOD[id]));
  };
  const PRESETS: { id: Preset; label: string; sep?: boolean }[] = [
    { id: 'day', label: 'Сегодня' }, { id: 'week', label: 'Текущая неделя' }, { id: 'month', label: 'Текущий месяц' }, { id: 'prevMonth', label: 'Прошлый месяц' },
    { id: 'custom', label: 'Свой период', sep: true }, { id: 'all', label: 'За всё время' },
  ];
  const choosePreset = (id: Preset) => {
    setCalErr('');
    if (id === 'custom') { setPick({ from: '', to: '' }); return; }
    setPick(null);
    setDraft(PRESET_PERIOD[id]);
  };
  const picking = !!pick || dp.kind === 'custom';
  const calRange: [string, string] | null = pick ? (pick.from || pick.to ? [pick.from, pick.to] : null)
    : dp.kind === 'custom' ? (dp.from || dp.to ? [dp.from, dp.to] : null) : rangeOf(dp);
  // при выборе своего периода календарь не пересоздаётся — иначе теряется фокус в полях ввода
  const calKey = pick ? 'pick' : dp.kind === 'custom' ? 'custom' : `${dp.kind}|${calRange?.join('|') ?? ''}`;
  // ввод даты руками идёт через ctrl.setValue, клик по дню — через addValue: так отличаем одно от другого
  const typedRef = useRef(false);
  const calCtrl = useMemo(() => withTyped(new ControllerRange(calRange?.[0] ? isoToDate(calRange[0]) : (rangeOf(dp)?.[0] ? isoToDate(rangeOf(dp)![0]) : DEMO_TODAY)), typedRef), [calKey, !!periodMenu]); // eslint-disable-line react-hooks/exhaustive-deps
  const onCal = ({ startDate, endDate }: { startDate?: Date; endDate?: Date }) => {
    setCalErr('');
    const s = startDate ? isoD(startDate) : ''; const e = endDate ? isoD(endDate) : '';
    // дату ввели руками в любом пресете — это свой период (меню не закрываем, можно дописать вторую дату)
    if (typedRef.current && !pick && dp.kind !== 'custom') {
      if (s && e) setDraft((p) => ({ ...p, kind: 'custom', from: s, to: e })); else setPick({ from: s, to: e });
      return;
    }
    if (pick || dp.kind === 'custom') {
      if (s && e) { setDraft((p) => ({ ...p, kind: 'custom', from: s, to: e })); setPick(null); } else setPick({ from: s, to: e });
      return;
    }
    if (dp.kind === 'all' || !calRange) { setPick({ from: s || e, to: '' }); return; }
    const clicked = !s ? calRange[0] : !e ? calRange[1] : s !== calRange[0] ? s : e !== calRange[1] ? e : s;
    setDraft((p) => ({ ...p, anchor: clicked }));
  };
  const hint = picking ? (pick?.from && !pick?.to ? 'Выберите дату окончания' : 'Выберите дату начала')
    : dp.kind === 'day' ? 'Выберите день' : dp.kind === 'week' ? 'Выберите неделю'
    : dp.kind === 'month' ? 'Выберите месяц' : 'Выберите дату начала';
  // «Применить»: незаконченный свой период (одна дата) применяется как «с …»; без дат — нечего применять
  const pending: Period | null = pick ? (pick.from || pick.to ? { ...dp, kind: 'custom', from: pick.from, to: pick.to } : null) : dp;
  const applyDraft = () => { if (!pending || calErr) return; setPeriod(pending); setPeriodMenu(null); setTimeout(() => (document.querySelector('.pf-period-btn') as HTMLElement | null)?.focus(), 0); };
  const resetDraft = () => { setPick(null); setCalErr(''); setDraft(PERIOD0); };
  const isDefault = !pick && sameRange(dp, PERIOD0);
  const periodPop = periodMenu && createPortal(
    <div className="pf-cpop pf-period-pop pf-pcal" role="dialog" aria-label="Период списка" style={{ left: Math.max(8, Math.min(periodMenu.x, window.innerWidth - 600)), top: periodMenu.y }}>
      <div className="pf-pcal-row">
        <div className="pf-pcal-side" role="radiogroup" aria-label="Период">
          {PRESETS.map((o) => {
            const on = presetOn(o.id);
            return (
              <React.Fragment key={o.id}>
                {o.sep && <div className="pf-pp-sep" role="separator" />}
                <button type="button" role="radio" aria-checked={on} className={cl('pf-pp', { on })} onClick={() => choosePreset(o.id)}>
                  <span className="pf-pp-text">
                    <span className="pf-pp-title">{o.label}</span>
                    <span className="pf-pp-sub">{subOf(o.id)}</span>
                  </span>
                  {on && <span className="pf-pp-check" aria-hidden="true"><Check width={14} height={10} /></span>}
                </button>
              </React.Fragment>
            );
          })}
        </div>
        <div ref={calRef} className="pf-pcal-main" translate="no">
          <div className="pf-pcal-head">
            <span className="pf-pcal-hint" role="status">{hint}</span>
            <InfoTooltip type="info" size={16} position="bottomRight" info={DATE_RULE} />
          </div>
          <DateRangeFinance key={calKey} ctrl={calCtrl} months={1} locale={ru as Locale}
            editableDateInputs dateDisplayFormat="dd.MM.yyyy" startDatePlaceholder="ДД.ММ.ГГГГ" endDatePlaceholder="ДД.ММ.ГГГГ"
            data={calRange ? { startDate: calRange[0] ? isoToDate(calRange[0]) : undefined, endDate: calRange[1] ? isoToDate(calRange[1]) : undefined } : undefined}
            onChange={onCal} />
          {calErr && <div className="pf-pcal-err" role="alert">{calErr}</div>}
        </div>
      </div>
      <div className="pf-pcal-foot">
        <Button size={IButton.Size.Small} color={IButton.Color.Secondary} onClick={resetDraft} disabled={isDefault}>Сбросить</Button>
        <Button size={IButton.Size.Small} color={IButton.Color.Primary} onClick={applyDraft} disabled={!pending || !!calErr}>Применить</Button>
      </div>
    </div>,
    document.body,
  );
  const chipPop = pop && popBody[pop.key] && createPortal(
    <div className={cl('pf-cpop', { 'pf-cpop-dates': popBody[pop.key].wide })} role="dialog" aria-label={popBody[pop.key].title} style={{ left: pop.x, top: pop.y }}>
      <div className="pf-cpop-title">{popBody[pop.key].title}</div>
      <div className="pf-cpop-body">{popBody[pop.key].body}</div>
      {popChip && <div className="pf-cpop-foot"><button type="button" className="pf-link" data-ux={`chip.clear.${popChip.key}`} disabled={!popChip.has} onClick={() => popChip.clear()}>Очистить</button></div>}
    </div>,
    document.body,
  );

  return <>{slot && createPortal(panel, slot)}{chipPop}{periodPop}<Agenda activities={shown} sortComponent={controls} filtersComponent={null} onAddActivity={addActivity} /></>;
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
// v41: подзадачи в демо — ID показывается как «ID родителя/ID подзадачи»
const PARENT_OF: Record<number, number> = { 911: 903, 917: 903, 922: 906 };
const CHILD_TITLE: Record<number, string> = { 911: 'Собрать заявки отделов', 917: 'Свести бюджет в одну таблицу', 922: 'Разобрать отклонения по выручке' };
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
      common: { id: 900 + i, type: isMeeting ? 'meeting' : 'task', status: statuses[i % 8], workType: 'client', title: CHILD_TITLE[900 + i] ?? titles[i % titles.length], parentId: PARENT_OF[900 + i], customerId: 1, createdBy: users[3], createdAt: '2026-10-12T00:00:00', decisions: [] },
      task: isMeeting ? null : { responsible: owner, plannedDueDate: `2026-11-${day}`, participants: i % 2 ? part : [] },
      meeting: isMeeting ? { participants: [owner, ...part], meetingStartAt: `2026-11-${day}T11:00:00`, meetingEndAt: `2026-11-${day}T12:00:00`, contentTypes: [['reportPresentation'], ['resultsReport'], ['label:Квартальный обзор'], [], ['resultsReport', 'label:Бюджетирование'], ['reportPresentation', 'label:Квартальный обзор']][i % 6] } : null,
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
    // демо: УР у двух третей записей, у части — два
    const common = a.common.decisions?.length ? a.common : { ...a.common, decisions: demoDecisionsFor(id) };
    return { ...a, common, task, meeting, indicators };
  };
  // v32 (08.12): связи «задача ↔ встреча» (задачи, поставленные на встрече): у двух третей задач — одна встреча, у встречи — обратные связи
  const rows = [...seed, ...extra].map(fix).map(withFacts);
  const meetings = rows.filter((a) => a.common.type === 'meeting').map((a) => Number(a.common.id));
  const links = new Map<number, number[]>();
  const link = (x: number, y: number) => { links.set(x, [...(links.get(x) ?? []), y]); links.set(y, [...(links.get(y) ?? []), x]); };
  if (meetings.length) rows.filter((a) => a.common.type === 'task').forEach((a, j) => { if (j % 3 !== 2) link(Number(a.common.id), meetings[j % meetings.length]); });
  // v52: черновики без даты — при сортировке они всегда в конце под «Без даты: N»
  const drafts = ['Проверить договор аренды', 'Подготовить вопросы по кредитной линии'].map((title, i) => ({
    common: { id: 936 + i, type: 'task', status: 'draft', workType: 'client', title, customerId: 1, createdBy: users[3], createdAt: '2026-10-12T00:00:00', decisions: [], links: [] as number[] },
    task: { responsible: users[i + 1], plannedDueDate: null, participants: [] }, meeting: null,
    indicators: { displayDate: null, displayDateType: 'planned', isOverdue: false, overdueDays: 0, daysLeft: null, dateChangesCount: 0, checklist: null, comments: null },
    isNew: false, methods: {},
  }));
  return { users, data: [...rows.map((a) => ({ ...a, common: { ...a.common, links: a.common.links ?? links.get(Number(a.common.id)) ?? [] } })), ...drafts] };
};
