// ПРОТОТИП: правка статуса и людей прямо из списка. Статус — ComboboxStatus из ДС, люди — тот же выбор, что в карточке
import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ComboboxStatus } from '@finance/toolkit/combobox-status';
import { TagColor } from '@finance/toolkit/tag';
import { notify } from '@finance/toolkit/notify';
import { EditFieldContext } from '@finance/contexts';
import { getActivityStatusOptionsMap } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/constants/activityMeta';
import { AgendaPeopleField, type AgendaPerson, type PersonField } from './AgendaPeopleField';
import { PostponeDialog } from './CardLive';

// v32 (08.12): due — срок задачи (yyyy-MM-dd), start — день встречи (yyyy-MM-dd; время и длительность сохраняются)
export type EditPatch = { status?: string; returnDate?: string | null; responsible?: any; participants?: any[]; due?: string; start?: string };
export const emitEdit = (id: number, patch: EditPatch) =>
  window.dispatchEvent(new CustomEvent('proto:edit-activity', { detail: { id, patch } }));

let directory: any[] = [];
export const setDirectory = (users: any[]) => { directory = users; };
export const getDirectory = () => directory;

// «сегодня» демо-данных: версия с периодом задаёт его, чтобы просрочка после правки даты считалась так же, как в списке
let editToday = new Date(new Date().toDateString());
export const setEditToday = (d: Date) => { editToday = d; };
const dayDiff = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return Math.round((+new Date(y, m - 1, d) - +editToday) / 864e5);
};

export const applyEdit = (a: any, p?: EditPatch) => {
  if (!p) return a;
  const isMeeting = a.common.type === 'meeting';
  const status = p.status ?? a.common.status;
  const shift = (raw: string | null | undefined, day: string) => (raw ? `${day}${String(raw).slice(10)}` : null);
  const meetingStart = isMeeting && p.start ? shift(a.meeting?.meetingStartAt, p.start) ?? `${p.start}T10:00:00` : null;
  const meetingEnd = isMeeting && p.start ? shift(a.meeting?.meetingEndAt, p.start) : null;
  let indicators = a.indicators;
  const recount = !isMeeting && !!(p.due || p.returnDate);
  if (recount) {
    const ref = status === 'postponed' ? (p.returnDate ?? a.task?.returnDate) : (p.due ?? a.task?.plannedDueDate);
    const open = !['completed', 'cancelled'].includes(status);
    const diff = ref ? dayDiff(ref) : null;
    const over = open && diff != null && diff < 0;
    indicators = { ...indicators, displayDate: ref ?? indicators.displayDate, isOverdue: over, overdueDays: over ? -diff! : 0, daysLeft: open && !over && status !== 'postponed' ? diff : null };
  }
  if (meetingStart) indicators = { ...indicators, displayDate: meetingStart, ...(meetingEnd ? { displayDateEnd: meetingEnd } : {}) };
  // отложенная не просрочена, пока не прошла дата возврата
  if (status === 'postponed' && !recount) indicators = { ...indicators, isOverdue: false };
  return {
    ...a,
    common: { ...a.common, status, ...(isMeeting && p.participants ? { participants: p.participants } : {}) },
    task: a.task && {
      ...a.task,
      ...(p.responsible !== undefined ? { responsible: p.responsible } : {}),
      ...(p.participants ? { participants: p.participants } : {}),
      ...(p.returnDate !== undefined ? { returnDate: p.returnDate } : {}),
      ...(p.due ? { plannedDueDate: p.due } : {}),
    },
    meeting: a.meeting && {
      ...a.meeting,
      ...(p.participants ? { participants: p.participants } : {}),
      ...(meetingStart ? { meetingStartAt: meetingStart, ...(meetingEnd ? { meetingEndAt: meetingEnd } : {}) } : {}),
    },
    indicators,
  };
};

// открыть карточку записи (список, связи)
export const openActivity = (a: any) => {
  const { common, task, meeting } = a;
  window.dispatchEvent(new CustomEvent('proto:open-activity', {
    detail: {
      id: common.id, title: common.title, type: common.type, status: common.status, due: task?.plannedDueDate ?? null, returnDate: task?.returnDate ?? null,
      start: meeting?.meetingStartAt ?? null, end: meeting?.meetingEndAt ?? null,
      responsible: task?.responsible,
      participants: meeting?.participants ?? task?.participants ?? [], contentTypes: meeting?.contentTypes ?? [],
    },
  }));
};

// клики и клавиши внутри контрола не должны открывать карточку
const stop = (e: React.SyntheticEvent) => e.stopPropagation();
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const StatusControl = ({ activity }: { activity: any }) => {
  const { t } = useTranslation();
  const [postpone, setPostpone] = useState(false);
  const { id, type, status } = activity.common;
  const options: any[] = [];
  Object.values(getActivityStatusOptionsMap(t, type) as any).forEach((o: any) => {
    options.push(o);
    if (type !== 'meeting' && o.value === 'in_progress' && ['planned', 'in_progress', 'postponed'].includes(status)) {
      options.push({ value: 'postponed', label: 'Отложена', color: TagColor.Indigo });
    }
  });
  const change = (value: string) => {
    if (value === status) return;
    if (value === 'postponed') { setPostpone(true); return; }
    emitEdit(id, { status: value, returnDate: null });
    const label = options.find((o) => o.value === value)?.label;
    notify.info({ title: `#${id}: статус «${label}»`, type: 'success', icon: 'success' } as any);
  };
  return (
    <span className="pe-status" onClick={stop} onKeyDown={stop}>
      <ComboboxStatus<string> value={status} options={options} onChange={change} isPortal positionX="right" />
      {postpone && (
        <PostponeDialog onClose={() => setPostpone(false)}
          onSave={(d: Date) => { emitEdit(id, { status: 'postponed', returnDate: isoDay(d) }); setPostpone(false); }} />
      )}
    </span>
  );
};

const toPerson = (u: any): AgendaPerson => ({ id: u.kratosId, fullName: [u.surname, u.name].filter(Boolean).join(' '), user: u });
const toUser = (p: AgendaPerson) => {
  if (p.user) return p.user;
  const [surname, ...name] = p.fullName.split(' ');
  return { kratosId: p.id, surname, name: name.join(' '), avatar: null };
};
const editContext = { update: () => undefined, isEditable: true };

export const PeopleControl = ({ activity, children }: { activity: any; children: React.ReactNode }) => {
  const { id, type } = activity.common;
  const isMeeting = type === 'meeting';
  const field: PersonField = isMeeting ? 'participants' : 'responsible';
  const title = isMeeting ? 'Участники встречи' : 'Ответственный';
  const users: any[] = (isMeeting ? activity.meeting?.participants : [activity.task?.responsible])?.filter(Boolean) ?? [];
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = () => { setPos(null); trigger.current?.focus(); };
  const toggle = () => {
    if (pos) { setPos(null); return; }
    const r = trigger.current!.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.left, window.innerWidth - 336));
    // v39: внизу окна раскрываем вверх от кнопки, а не по расчётной высоте — не отрывается от места клика
    setPos(window.innerHeight - r.bottom >= 360 ? { left, top: r.bottom + 4 } : { left, bottom: window.innerHeight - r.top + 4 });
  };
  useEffect(() => {
    if (!pos) return undefined;
    // выпадающий список выбора может рисоваться вне панели — такие клики панель не закрывают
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
  const known = new Map([...directory, ...users].map((u) => [u.kratosId, toPerson(u)]));
  return (
    <span className="pe-people" onClick={stop} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' && pos) close(); }}>
      <button ref={trigger} type="button" className="pe-people-btn" aria-haspopup="dialog" aria-expanded={!!pos}
        title={isMeeting ? 'Изменить участников' : 'Изменить ответственного'} onClick={toggle}>
        {children}
      </button>
      {pos && ReactDOM.createPortal(
        <div ref={panel} className="pe-pop" role="dialog" aria-label={title} style={pos}>
          <div className="pe-pop-title">{title}</div>
          <EditFieldContext.Provider value={editContext as any}>
            <AgendaPeopleField field={field} activityId={id} people={[...known.values()]} value={users.map(toPerson)} editable startEdit
              onSave={(selected) => {
                if (!isMeeting && !selected.length) {
                  notify.info({ title: 'У задачи должен быть ответственный', type: 'error', icon: 'error' } as any);
                  return false;
                }
                emitEdit(id, isMeeting ? { participants: selected.map(toUser) } : { responsible: toUser(selected[0]) });
                return true;
              }} />
          </EditFieldContext.Provider>
        </div>, document.body)}
    </span>
  );
};
