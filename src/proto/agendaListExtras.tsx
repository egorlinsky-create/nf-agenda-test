// ПРОТОТИП v32 (08.12), версия «Период»: правка даты и связи прямо из списка.
// ОС ФД (Дарья Ямная): таблица не нужна, достаточно править всё в списке; в превью не хватает связей.
// Связи — по образцу выпадашки «Связанные встречи и задачи» из реестров УР и целей (LinksLive, 03.11).
import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import cl from 'classnames';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import type { Locale } from 'date-fns/locale/types';
import { DatePickerFinance } from '@finance/toolkit/date-picker-finance';
import { notify } from '@finance/toolkit/notify';
import { InfoTooltip } from '@finance/toolkit/info-tooltip';
import { emitEdit, openActivity } from './agendaEdit';
import { useAgendaIndex } from './agendaGroups';

const stop = (e: React.SyntheticEvent) => e.stopPropagation();
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toDate = (s?: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? ''));
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};
export const isPeriodVariant = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('v') === 'period';

// выпадашка у триггера: fixed, закрывается кликом мимо, Esc и прокруткой списка
const usePop = (width: number, height: number, alignRight = false) => {
  // v39: у нижнего края окна выпадашка раскрывается вверх и крепится нижним краем к кнопке (а не по расчётной высоте) — не отрывается от места клика
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const toggle = () => {
    if (pos) { setPos(null); return; }
    const r = trigger.current!.getBoundingClientRect();
    const left = Math.max(8, Math.min(alignRight ? r.right - width : r.left, window.innerWidth - width - 8));
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    setPos(below >= Math.min(height, 240) || below >= above
      ? { left, top: r.bottom + 4, maxHeight: Math.max(160, Math.min(height, below - 4)) }
      : { left, bottom: window.innerHeight - r.top + 4, maxHeight: Math.max(160, Math.min(height, above - 4)) });
  };
  const close = (focus = true) => { setPos(null); if (focus) trigger.current?.focus(); };
  useEffect(() => {
    if (!pos) return undefined;
    const outside = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (!el.isConnected || panel.current?.contains(el) || trigger.current?.contains(el)) return;
      setPos(null);
    };
    const scroll = (e: Event) => { if ((e.target as HTMLElement).contains?.(trigger.current)) setPos(null); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('scroll', scroll, true);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('scroll', scroll, true); };
  }, [pos]);
  const onKeyDown = (e: React.KeyboardEvent) => { e.stopPropagation(); if (e.key === 'Escape' && pos) close(); };
  return { pos, trigger, panel, toggle, close, onKeyDown };
};

const isClosed = (s: string) => s === 'completed' || s === 'cancelled';

// ---------- дата ----------
export const DateControl = ({ activity, children }: { activity: any; children: React.ReactNode }) => {
  const { id, type, status } = activity.common;
  const isMeeting = type === 'meeting';
  const postponed = status === 'postponed';
  const pop = usePop(304, 380, true);
  if (!isPeriodVariant() || isClosed(status)) return <>{children}</>;
  const raw = isMeeting ? activity.meeting?.meetingStartAt : postponed ? activity.task?.returnDate : activity.task?.plannedDueDate;
  const current = toDate(raw);
  const title = isMeeting ? 'Дата встречи' : postponed ? 'Вернуться к задаче' : 'Срок выполнения';
  const time = isMeeting && activity.meeting?.meetingStartAt
    ? `${String(activity.meeting.meetingStartAt).slice(11, 16)}${activity.meeting.meetingEndAt ? `–${String(activity.meeting.meetingEndAt).slice(11, 16)}` : ''}` : '';
  const pick = (d: Date) => {
    const day = isoDay(d);
    if (current && day === isoDay(current)) { pop.close(); return; }
    emitEdit(id, isMeeting ? { start: day } : postponed ? { returnDate: day } : { due: day });
    const text = format(d, 'd MMMM', { locale: ru });
    notify.info({ title: isMeeting ? `Встреча перенесена на ${text}` : postponed ? `Вернёмся к задаче ${text}` : `Новый срок — ${text}`, type: 'success', icon: 'success' } as any);
    pop.close();
  };
  return (
    <span className="pe-date" onClick={stop} onKeyDown={pop.onKeyDown}>
      <button ref={pop.trigger} type="button" className="pe-date-btn" data-ux={isMeeting ? 'list.date.meeting' : 'list.date.task'}
        aria-haspopup="dialog" aria-expanded={!!pop.pos} title={isMeeting ? 'Изменить дату встречи' : postponed ? 'Изменить дату возврата' : 'Изменить срок'} onClick={pop.toggle}>
        {children}
      </button>
      {pop.pos && ReactDOM.createPortal(
        <div ref={pop.panel} className="pe-pop pe-date-pop" role="dialog" aria-label={title} style={pop.pos} onKeyDown={pop.onKeyDown} translate="no">
          <div className="pe-pop-title">{title}</div>
          <DatePickerFinance date={current ?? new Date()} onChange={pick} locale={ru as Locale} />
          {time && <div className="pe-date-note">{`Время останется прежним: ${time}`}</div>}
        </div>, document.body)}
    </span>
  );
};

// ---------- связи ----------
const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10; const m100 = n % 100;
  return `${n} ${m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many}`;
};
const DOT: Record<string, string> = { draft: '#CBD5E1', planned: '#F59E0B', in_progress: '#4B50D8', postponed: '#6366F1', completed: '#10B981', cancelled: '#94A3B8' };
const STATUS_WORD: Record<string, string> = { draft: 'Черновик', planned: 'Запланирована', in_progress: 'В работе', postponed: 'Отложена', completed: 'Выполнена', cancelled: 'Отменена' };
const UR_DOT: Record<string, string> = { draft: '#CBD5E1', inProgress: '#4B50D8', paused: '#F59E0B', completed: '#10B981', cancelled: '#94A3B8' };
const UR_WORD: Record<string, string> = { draft: 'Черновик', inProgress: 'В работе', paused: 'На паузе', completed: 'Выполнено', cancelled: 'Отменено' };

const whenOf = (a: any) => {
  if (a.common.type === 'meeting') {
    const d = toDate(a.meeting?.meetingStartAt);
    return d ? `${format(d, 'dd.MM')}, ${String(a.meeting.meetingStartAt).slice(11, 16)}` : 'без даты';
  }
  const raw = a.common.status === 'postponed' ? a.task?.returnDate : isClosed(a.common.status) ? (a.task?.actualDueDate ?? a.task?.plannedDueDate) : a.task?.plannedDueDate;
  const d = toDate(raw);
  return d ? `${a.common.status === 'postponed' ? 'вернуться ' : isClosed(a.common.status) ? '' : 'до '}${format(d, 'dd.MM')}` : 'без срока';
};
// просроченные → открытые по дате → закрытые
const rank = (a: any) => (isClosed(a.common.status) ? 2 : a.indicators?.isOverdue ? 0 : 1);
const sortActs = (l: any[]) => [...l].sort((x, y) => rank(x) - rank(y) || String(x.indicators?.displayDate ?? '9').localeCompare(String(y.indicators?.displayDate ?? '9')));

const LinkIcon = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M8.5 11.5a3.2 3.2 0 0 0 4.6 0l2.6-2.6a3.2 3.2 0 0 0-4.6-4.6l-.9.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M11.5 8.5a3.2 3.2 0 0 0-4.6 0l-2.6 2.6a3.2 3.2 0 0 0 4.6 4.6l.9-.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const LinksControl = ({ activity }: { activity: any }) => {
  const index = useAgendaIndex();
  const pop = usePop(400, 360, true);
  if (!index) return null;
  const decisions: any[] = activity.common.decisions ?? [];
  const linked = ((activity.common.links ?? []) as number[]).map((id) => index.get(Number(id))).filter(Boolean);
  const meetings = sortActs(linked.filter((a) => a.common.type === 'meeting'));
  // задача ↔ задача — это родитель и подзадачи (SUP-395)
  const self = Number(activity.common.id);
  const isTask = activity.common.type === 'task';
  const parent = isTask && activity.common.parentId ? index.get(Number(activity.common.parentId)) : undefined;
  const subtasks = isTask ? sortActs([...index.values()].filter((a) => Number(a.common.parentId) === self)) : [];
  const tasks = isTask ? [] : sortActs(linked.filter((a) => a.common.type === 'task'));
  const total = decisions.length + meetings.length + tasks.length + subtasks.length + (parent ? 1 : 0);
  if (!total) return null;
  const parts = [
    decisions.length ? `${decisions.length} УР` : '',
    meetings.length ? plural(meetings.length, 'встреча', 'встречи', 'встреч') : '',
    tasks.length ? plural(tasks.length, 'задача', 'задачи', 'задач') : '',
    parent ? 'родительская задача' : '',
    subtasks.length ? plural(subtasks.length, 'подзадача', 'подзадачи', 'подзадач') : '',
  ].filter(Boolean);
  // 11.12: в карточке — значок и число, без слова «Связи»; слово и разбивка — в подсказке и aria-label
  const label = `Связи: ${total}`;
  const breakdown = parts.join(', ');
  const overdue = [...meetings, ...tasks, ...subtasks, ...(parent ? [parent] : [])].filter((a) => !isClosed(a.common.status) && a.indicators?.isOverdue).length;
  const Row = ({ a }: { a: any }) => {
    const over = !isClosed(a.common.status) && a.indicators?.isOverdue;
    return (
      <button type="button" className={cl('lk-row', { 'is-done': isClosed(a.common.status), 'is-overdue': over })} data-ux="links.open"
        title={`${STATUS_WORD[a.common.status] ?? a.common.status}${over ? ` · просрочена на ${a.indicators.overdueDays} дн.` : ''}`}
        onClick={() => { pop.close(false); openActivity(a); }}>
        <span className="lk-dot" style={{ background: over ? '#EF4444' : DOT[a.common.status] ?? '#CBD5E1' }} />
        <span className="lk-name">{a.common.title}</span>
        <span className="lk-when">{whenOf(a)}</span>
      </button>
    );
  };
  const groups = [
    { key: 'ur', title: 'Управленческие решения', n: decisions.length },
    { key: 'parent', title: 'Родительская задача', n: parent ? 1 : 0, list: parent ? [parent] : [] },
    { key: 'sub', title: 'Подзадачи', n: subtasks.length, list: subtasks },
    { key: 'meeting', title: 'Встречи', n: meetings.length, list: meetings },
    { key: 'task', title: 'Задачи', n: tasks.length, list: tasks },
  ].filter((g) => g.n);
  return (
    <span className="pe-links" onClick={stop} onKeyDown={pop.onKeyDown}>
      <InfoTooltip info={`Связи: ${breakdown}`} content={(
        <button ref={pop.trigger} type="button" className="pe-links-btn" data-ux="links.toggle" aria-haspopup="dialog" aria-expanded={!!pop.pos}
          aria-label={`${label}: ${breakdown}`} onClick={pop.toggle}>
          <LinkIcon />
          <span className="pe-links-text">{total}</span>
        </button>
      )} />
      {pop.pos && ReactDOM.createPortal(
        <div ref={pop.panel} className="pe-pop pe-links-pop" role="dialog" aria-label="Связанные УР, встречи и задачи" style={pop.pos} onKeyDown={pop.onKeyDown}>
          <div className="lk-list">
            {groups.map((g) => (
              <div key={g.key} className="lk-group">
                <div className="lk-group-title"><span className="lk-group-name">{g.title}</span><span className="lk-group-n">{g.n}</span></div>
                {g.key === 'ur'
                  ? decisions.map((d) => (
                    <div key={d.id} className={cl('lk-row lk-row-static', { 'is-done': ['completed', 'cancelled'].includes(d.status) })} title={d.objective ? `Цель: ${d.objective.title}` : 'Без цели'}>
                      <span className="lk-dot" style={{ background: UR_DOT[d.status] ?? '#CBD5E1' }} />
                      <span className="lk-name">{d.title}</span>
                      <span className="lk-when">{UR_WORD[d.status] ?? ''}</span>
                    </div>
                  ))
                  : g.list!.map((a) => <Row key={a.common.id} a={a} />)}
              </div>
            ))}
          </div>
          {overdue > 0 && <div className="lk-foot"><span className="lk-foot-overdue">{`Просрочено: ${overdue}`}</span></div>}
        </div>, document.body)}
    </span>
  );
};
