// ПРОТОТИП: список в двух видах. «Карточки» — настоящий AgendaList, «Таблица» — новая сборка из Tag и UserLogo (таблицы в разделе нет)
import React, { useEffect, useRef, useState } from 'react';
import { DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, horizontalListSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';
import cl from 'classnames';
import { labelTags } from './meetingLabels';
import { Tag } from '@finance/toolkit/tag';
import { UserLogo, Badge, BadgeColor } from '@finance/toolkit/lib';
import { InfoTooltip } from '@finance/toolkit/info-tooltip';
import { DATE_TIME_UI_FORMAT, DATE_UI_FORMAT, getDate, getDayText, getFullName } from '@finance/utils';
import { AgendaList as CardsList } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/AgendaList/AgendaList';
import { getActivityTypeMeta } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/constants/activityMeta';
import { Button, IButton } from '@finance/toolkit/button';
import { Settings, DownOutlined } from '@finance/icons';
import { useAgendaGroups, useAgendaEmpty, useAgendaFound, toggleAgendaGroup, type AgendaGroup } from './agendaGroups';
import { useAgendaView } from './agendaView';
import { PeopleControl, StatusControl } from './agendaEdit';
import './agenda-views.scss';

const open = ({ common, task, meeting }: any) => window.dispatchEvent(new CustomEvent('proto:open-activity', {
  detail: {
    id: common.id, title: common.title, type: common.type, status: common.status, due: task?.plannedDueDate ?? null, returnDate: task?.returnDate ?? null,
    start: meeting?.meetingStartAt ?? null, end: meeting?.meetingEndAt ?? null, responsible: task?.responsible,
    participants: meeting?.participants ?? task?.participants ?? [], contentTypes: meeting?.contentTypes ?? [],
  },
}));

// столбцы можно переставлять; «Название» закреплено первым — по нему находят строку
type ColumnKey = 'type' | 'status' | 'responsible' | 'participants' | 'planDue' | 'factDue' | 'planMeet' | 'factMeet' | 'content' | 'checklist' | 'links' | 'comments' | 'docs';
type Mark = { className: string };
// столбцы и их порядок — как в макете UI-2026 «Вид списка»; даты план/факт не склеиваем: у них разные события
const LABEL: Record<ColumnKey, string> = {
  type: 'Тип', status: 'Статус', responsible: 'Ответственный', participants: 'Участники',
  planDue: '(П) Дата выполнения', factDue: '(Ф) Дата выполнения', planMeet: '(П) Дата и время встречи', factMeet: '(Ф) Дата и время встречи',
  content: 'Содержание встречи', checklist: 'Чек-лист', links: 'Связанные задачи', comments: 'Комментарии', docs: 'Документы',
};
const DEFAULT_ORDER: ColumnKey[] = ['type', 'status', 'responsible', 'participants', 'planDue', 'factDue', 'planMeet', 'factMeet', 'content', 'checklist', 'links', 'comments', 'docs'];
const ORDER_KEY = 'nf-proto-agenda-columns';
const readOrder = (): ColumnKey[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(ORDER_KEY) || 'null');
    if (Array.isArray(saved) && saved.length === DEFAULT_ORDER.length && DEFAULT_ORDER.every((k) => saved.includes(k))) return saved;
  } catch { /* порядок по умолчанию */ }
  return DEFAULT_ORDER;
};

// ширина столбцов — как в TableFinance (useResizeTh): тянем правую границу заголовка, не шире области минус 40 px
type WidthKey = 'title' | ColumnKey;
type Widths = Record<WidthKey, number>;
const KEYS: WidthKey[] = ['title', ...DEFAULT_ORDER];
const DEFAULT_W: Widths = {
  title: 260, type: 92, status: 164, responsible: 188, participants: 140, planDue: 172, factDue: 132, planMeet: 200, factMeet: 156,
  content: 200, checklist: 96, links: 132, comments: 124, docs: 112,
};
const MIN_W: Widths = {
  title: 160, type: 88, status: 148, responsible: 96, participants: 96, planDue: 160, factDue: 96, planMeet: 188, factMeet: 112,
  content: 112, checklist: 80, links: 96, comments: 96, docs: 88,
};
const WIDTH_KEY = 'nf-proto-agenda-widths';
const readWidths = (): Widths | null => {
  try {
    const saved = JSON.parse(localStorage.getItem(WIDTH_KEY) || 'null');
    if (saved && KEYS.every((k) => Number.isFinite(saved[k]))) return Object.fromEntries(KEYS.map((k) => [k, Math.max(saved[k], MIN_W[k])])) as Widths;
  } catch { /* ширина по умолчанию */ }
  return null;
};
const storeWidths = (w: Widths | null) => {
  try { if (w) localStorage.setItem(WIDTH_KEY, JSON.stringify(w)); else localStorage.removeItem(WIDTH_KEY); } catch { /* без сохранения */ }
};

// первое изменение фиксирует текущие ширины всех столбцов, чтобы соседи не «плыли»
const measure = (el: HTMLElement) => {
  const table = el.closest('table') as HTMLTableElement;
  const widths = { ...DEFAULT_W };
  table.querySelectorAll<HTMLElement>('th[data-col]').forEach((th) => { widths[th.dataset.col as WidthKey] = Math.round(th.getBoundingClientRect().width); });
  return { widths, max: (table.parentElement as HTMLElement).clientWidth - 40 };
};

type ResizeProps = { id: WidthKey; label: string; widths: Widths | null; onResize: (next: Widths, done: boolean) => void };
const Resizer = ({ id, label, widths, onResize }: ResizeProps) => {
  const start = useRef<{ x: number; widths: Widths; max: number; next: Widths } | null>(null);
  const clamp = (value: number, max: number) => Math.round(Math.max(MIN_W[id], Math.min(value, Math.max(max, MIN_W[id]))));
  const stop = () => {
    if (!start.current) return;
    onResize(start.current.next, true);
    start.current = null;
  };
  return (
    <span className="pt-resize" role="separator" aria-orientation="vertical" tabIndex={0}
      aria-label={`Ширина столбца «${label}»`} aria-valuenow={widths?.[id] ?? DEFAULT_W[id]} aria-valuemin={MIN_W[id]}
      title="Потяните, чтобы изменить ширину. Двойной клик — вернуть"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        const m = measure(e.currentTarget);
        start.current = { x: e.clientX, widths: m.widths, max: m.max, next: m.widths };
      }}
      onPointerMove={(e) => {
        const from = start.current;
        if (!from) return;
        from.next = { ...from.widths, [id]: clamp(from.widths[id] + e.clientX - from.x, from.max) };
        onResize(from.next, false);
      }}
      onPointerUp={stop} onLostPointerCapture={stop}
      onDoubleClick={(e) => { const m = measure(e.currentTarget); onResize({ ...m.widths, [id]: DEFAULT_W[id] }, true); }}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const m = measure(e.currentTarget);
        const step = (e.shiftKey ? 32 : 8) * (e.key === 'ArrowLeft' ? -1 : 1);
        onResize({ ...m.widths, [id]: clamp(m.widths[id] + step, m.max) }, true);
      }} />
  );
};

const Grip = () => (
  <svg width="8" height="14" viewBox="0 0 8 14" fill="currentColor" aria-hidden="true">
    {[2, 7, 12].map((y) => <React.Fragment key={y}><circle cx="2" cy={y} r="1.25" /><circle cx="6" cy={y} r="1.25" /></React.Fragment>)}
  </svg>
);

const HeadCell = ({ id, mark, widths, onResize }: { id: ColumnKey; mark: Mark } & Omit<ResizeProps, 'id' | 'label'>) => {
  const { attributes, listeners, setNodeRef } = useSortable({ id });
  return (
    <th ref={setNodeRef} data-col={id} style={widths ? { width: widths[id] } : undefined} className={cl(`pt-c-${id}`, 'pt-draggable', mark.className)}>
      <button type="button" className="pt-head" {...attributes} {...listeners} aria-label={`Переместить столбец «${LABEL[id]}»`}>
        <span className="pt-head-label">{LABEL[id]}</span><span className="pt-grip"><Grip /></span>
      </button>
      <Resizer id={id} label={LABEL[id]} widths={widths} onResize={onResize} />
    </th>
  );
};

// ПРОТОТИП: настройка столбцов живёт на самой таблице (в виде «Карточки» её нет) — шестерёнка в конце шапки, закреплена справа
const GEAR_W = 44;
const ColumnsMenu = ({ changed, onReset }: { changed: boolean; onReset: () => void }) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number }>({ top: 0, right: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const toggle = () => {
    if (open) { setOpen(false); return; }
    const r = btnRef.current!.getBoundingClientRect();
    setPos({ top: r.bottom + 4, right: window.innerWidth - r.right });
    setOpen(true);
  };
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onDown = (e: MouseEvent) => {
      const n = e.target as Node;
      if (!menuRef.current?.contains(n) && !btnRef.current?.contains(n)) close();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); btnRef.current?.focus(); } };
    const onScroll = (e: Event) => { if (!menuRef.current?.contains(e.target as Node)) close(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);
  return (
    <>
      <button ref={btnRef} type="button" className={cl('pt-gear', { 'pt-gear-open': open })} title="Настройка столбцов" aria-label="Настройка столбцов"
        aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
        <Settings width={20} height={20} />
        {changed && <span className="pt-gear-dot" aria-hidden="true" />}
        {changed && <span className="pa-sr">, порядок или ширина изменены</span>}
      </button>
      {open && (
        <div ref={menuRef} className="pt-menu" role="menu" style={{ top: pos.top, right: pos.right }}>
          <button type="button" role="menuitem" className="pt-menu-item" disabled={!changed} autoFocus={changed}
            onClick={() => { setOpen(false); onReset(); btnRef.current?.focus(); }}>
            Сбросить порядок и ширину
          </button>
          <p className="pt-menu-note">{changed ? 'Столбцы вернутся к исходному виду. Фильтры и сортировка не изменятся.' : 'Порядок и ширина столбцов исходные.'}</p>
        </div>
      )}
    </>
  );
};

const Row = ({ activity, order, markOf }: { activity: any; order: ColumnKey[]; markOf: (key: ColumnKey) => Mark }) => {
  const { t } = useTranslation();
  const { common, task, meeting, indicators } = activity;
  const isMeeting = common.type === 'meeting';
  const type = getActivityTypeMeta(common.type, t);
  const dash = <span className="pt-dash">—</span>;
  const responsible = !isMeeting ? task?.responsible : null;
  const participants: any[] = ((isMeeting ? meeting?.participants : task?.participants) ?? []).filter(Boolean);
  const fmt = (raw: any, withTime: boolean) => {
    if (!raw) return null;
    const d = getDate(raw);
    return d ? format(d, withTime && String(raw).includes('T') ? DATE_TIME_UI_FORMAT : DATE_UI_FORMAT) : null;
  };
  // 07.12: просрочка как в карточке — дата обычным цветом + бейдж ДС «N дн.» с подсказкой (условия как в AgendaListItem)
  const showOverdue = common.status !== 'completed' && common.status !== 'cancelled' && common.status !== 'postponed'
    && indicators.isOverdue && indicators.overdueDays > 0;
  const overdueBadge = showOverdue ? (
    <InfoTooltip
      info={isMeeting ? t('Просрочена дата встречи') : t('Просрочена дата выполнения')}
      content={(
        <span className="pt-overdue" onClick={(e) => e.stopPropagation()}>
          <Badge color={BadgeColor.Negative}>{`${indicators.overdueDays} ${getDayText(indicators.overdueDays, true).trim()}`}</Badge>
        </span>
      )}
    />
  ) : null;
  const planDue = !isMeeting ? fmt(common.status === 'postponed' ? task?.returnDate : task?.plannedDueDate, false) : null;
  const tags: any[] = isMeeting ? labelTags(meeting?.contentTypes) : [];
  const checklist = indicators.checklist && indicators.checklist.total > 0 ? `${indicators.checklist.completed} из ${indicators.checklist.total}` : null;
  const comments = indicators.comments?.unreadCount ? String(indicators.comments.unreadCount) : null;
  const inactive = common.status === 'completed' || common.status === 'cancelled';
  const avatars = (list: any[]) => (
    <span className="pt-person" title={list.map((p) => getFullName(p)).join(', ')}>
      {list.slice(0, 3).map((p) => <UserLogo key={p.kratosId} user={p} size="small" />)}
      {list.length > 3 && <span className="pt-more">+{list.length - 3}</span>}
      <span className="pa-sr">{list.map((p) => getFullName(p)).join(', ')}</span>
    </span>
  );

  const cell: Record<ColumnKey, (mark: Mark) => React.ReactNode> = {
    type: (mark) => <td {...mark}><div className="pt-tag"><Tag color={type.color}>{type.label}</Tag></div></td>,
    status: (mark) => <td {...mark}><StatusControl activity={activity} /></td>,
    responsible: (mark) => (
      <td {...mark}>
        {isMeeting ? dash : (
          <PeopleControl activity={activity}>
            {responsible ? <span className="pt-person"><UserLogo user={responsible} size="small" /><span className="pt-name">{getFullName(responsible)}</span></span> : <span className="pt-more">Добавить</span>}
          </PeopleControl>
        )}
      </td>
    ),
    participants: (mark) => <td {...mark}>{participants.length ? (isMeeting ? <PeopleControl activity={activity}>{avatars(participants)}</PeopleControl> : avatars(participants)) : dash}</td>,
    planDue: (mark) => <td {...mark}>{planDue ? <span className="pt-date">{`${common.status === 'postponed' ? 'до ' : ''}${planDue}`}{!isMeeting && overdueBadge}</span> : dash}</td>,
    factDue: (mark) => <td {...mark}>{(!isMeeting && fmt(task?.actualDueDate, false)) || dash}</td>,
    planMeet: (mark) => <td {...mark}>{isMeeting && fmt(meeting?.meetingStartAt, true) ? <span className="pt-date">{fmt(meeting?.meetingStartAt, true)}{overdueBadge}</span> : dash}</td>,
    factMeet: (mark) => <td {...mark}>{(isMeeting && fmt(meeting?.meetingFactDate, true)) || dash}</td>,
    content: (mark) => <td {...mark}>{tags.length ? <span className="pt-tags">{tags.map((g) => <Tag key={g.value} color={g.color} size="small">{g.label}</Tag>)}</span> : dash}</td>,
    checklist: (mark) => <td {...mark}>{checklist ?? dash}</td>,
    links: (mark) => <td {...mark}>{dash}</td>,
    comments: (mark) => <td {...mark}>{comments ?? dash}</td>,
    docs: (mark) => <td {...mark}>{dash}</td>,
  };

  return (
    <tr className={cl({ 'pt-inactive': inactive })} onClick={() => open(activity)}>
      <td className="pt-sticky">
        <button type="button" className="pt-title" title={common.title}>{common.title}</button>
        <span className="pt-id">#{common.id}</span>
      </td>
      {order.map((key) => <React.Fragment key={key}>{cell[key](markOf(key))}</React.Fragment>)}
      <td className="pt-gear-td" aria-hidden="true" />
    </tr>
  );
};

// 08.12: заголовок группы (версия «Период»): «Просрочено · 14», «Вт, 10 ноября · Сегодня», «Без срока · 3»
const GroupHead = ({ g, count }: { g: AgendaGroup; count: number }) => {
  const body = (
    <>
      {g.collapsible && <span className={cl('pg-chev', { 'pg-chev-closed': g.collapsed })} aria-hidden="true"><DownOutlined width={12} height={12} /></span>}
      <span className={cl('pg-title', { 'pg-negative': g.tone === 'negative' })}>{g.title}</span>
      {g.badge && <span className="pg-badge">{g.badge}</span>}
      <span className="pg-count">{count}</span>
      {g.note && <span className="pg-note">{g.note}</span>}
    </>
  );
  return (
    <div className="pg-head" data-ux={`group.${g.key}`}>
      {g.collapsible
        ? <button type="button" className="pg-toggle" aria-expanded={!g.collapsed} onClick={() => toggleAgendaGroup(g.key)}>{body}</button>
        : <span className="pg-toggle pg-static">{body}</span>}
      {g.info && <span className="pg-info" onClick={(e) => e.stopPropagation()}><InfoTooltip type="info" size={16} position="bottomRight" info={g.info} /></span>}
    </div>
  );
};

export const AgendaList = ({ activities }: { activities: any[] }) => {
  const [view] = useAgendaView();
  const groups = useAgendaGroups();
  const emptyState = useAgendaEmpty();
  const found = useAgendaFound();
  const foundLine = found != null && activities.length > 0 ? <div className="pg-found" role="status">Найдено: {found}</div> : null;
  const byId = new Map(activities.map((a) => [a.common.id, a]));
  const grouped = groups?.map((g) => ({ g, items: g.ids.map((id) => byId.get(id)).filter(Boolean) as any[] })).filter((x) => x.items.length) ?? null;
  const [order, setOrder] = useState<ColumnKey[]>(readOrder);
  const [drag, setDrag] = useState<{ active: ColumnKey; over: ColumnKey } | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 3 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const save = (next: ColumnKey[]) => {
    setOrder(next);
    try { localStorage.setItem(ORDER_KEY, JSON.stringify(next)); } catch { /* без сохранения */ }
  };
  // подсветка переносимого столбца и линия там, куда он встанет
  const markOf = (key: ColumnKey): Mark => {
    if (!drag) return { className: '' };
    const from = order.indexOf(drag.active); const to = order.indexOf(drag.over);
    return { className: cl({ 'pt-col-active': key === drag.active, 'pt-drop-before': key === drag.over && to < from, 'pt-drop-after': key === drag.over && to > from }) };
  };
  const pos = (id: any) => `позиция ${order.indexOf(id) + 2} из ${order.length + 1}`;
  const [widths, setWidths] = useState<Widths | null>(readWidths);
  const resize = (next: Widths, done: boolean) => { setWidths(next); if (done) storeWidths(next); };
  const total = widths ? KEYS.reduce((sum, k) => sum + widths[k], 0) : 0;
  const changed = order.join() !== DEFAULT_ORDER.join() || widths !== null;
  const reset = () => { save(DEFAULT_ORDER); setWidths(null); storeWidths(null); };

  if (!activities.length && emptyState) return <div className="pg-empty-slot">{emptyState}</div>;
  if (view === 'cards') {
    if (!grouped) return <CardsList activities={activities} />;
    return (
      <div className="pg-cards">
        {foundLine}
        {grouped.map(({ g, items }) => (
          <section key={g.key} className="pg-section" aria-label={g.plain ? undefined : `${g.title}, ${items.length}`}>
            {!g.plain && <GroupHead g={g} count={items.length} />}
            {g.divider && <div className="pg-divider" data-ux={`group.${g.key}`}>{g.divider}</div>}
            {!g.collapsed && <CardsList activities={items} />}
          </section>
        ))}
      </div>
    );
  }
  if (!activities.length) return null;
  return (
    <>
      {foundLine}
      {/* 08.12: при горизонтальной прокрутке у закреплённого «Названия» появляется тень — видно, что соседний столбец ушёл под него, а не стал пустым */}
      <div className="pt-wrap" onScroll={(e) => { const el = e.currentTarget; el.classList.toggle('pt-scrolled', el.scrollLeft > 0); }}>
        <DndContext sensors={sensors} collisionDetection={closestCenter}
          accessibility={{
            screenReaderInstructions: { draggable: 'Пробел — взять столбец, стрелки влево и вправо — переместить, пробел — отпустить, Esc — отменить.' },
            announcements: {
              onDragStart: ({ active }) => `Взят столбец «${LABEL[active.id as ColumnKey]}», ${pos(active.id)}`,
              onDragOver: ({ over }) => (over ? pos(over.id) : undefined),
              onDragEnd: ({ active, over }) => (over ? `Столбец «${LABEL[active.id as ColumnKey]}» перемещён, ${pos(over.id)}` : 'Перемещение отменено'),
              onDragCancel: () => 'Перемещение отменено',
            },
          }}
          onDragStart={({ active }) => setDrag({ active: active.id as ColumnKey, over: active.id as ColumnKey })}
          onDragOver={({ active, over }) => over && setDrag({ active: active.id as ColumnKey, over: over.id as ColumnKey })}
          onDragCancel={() => setDrag(null)}
          onDragEnd={({ active, over }) => {
            setDrag(null);
            if (over && active.id !== over.id) save(arrayMove(order, order.indexOf(active.id as ColumnKey), order.indexOf(over.id as ColumnKey)));
          }}>
          <table className="pt-table" style={widths ? { width: total + GEAR_W, minWidth: total + GEAR_W } : undefined}>
            <thead>
              <tr>
                <th className="pt-sticky" data-col="title" style={widths ? { width: widths.title } : undefined}>
                  <span className="pt-head">Название</span>
                  <Resizer id="title" label="Название" widths={widths} onResize={resize} />
                </th>
                <SortableContext items={order} strategy={horizontalListSortingStrategy}>
                  {order.map((key) => <HeadCell key={key} id={key} mark={markOf(key)} widths={widths} onResize={resize} />)}
                </SortableContext>
                <th className="pt-gear-th" style={{ width: GEAR_W }}><ColumnsMenu changed={changed} onReset={reset} /></th>
              </tr>
            </thead>
            <tbody>
              {grouped
                ? grouped.map(({ g, items }) => (
                  <React.Fragment key={g.key}>
                    <tr className="pg-row"><td colSpan={order.length + 2}><GroupHead g={g} count={items.length} /></td></tr>
                    {!g.collapsed && items.map((a) => <Row key={a.common.id} activity={a} order={order} markOf={markOf} />)}
                  </React.Fragment>
                ))
                : activities.map((a) => <Row key={a.common.id} activity={a} order={order} markOf={markOf} />)}
            </tbody>
          </table>
          <DragOverlay dropAnimation={null}>
            {drag && <div className="pt-ghost"><Grip />{LABEL[drag.active]}</div>}
          </DragOverlay>
        </DndContext>
      </div>
    </>
  );
};
