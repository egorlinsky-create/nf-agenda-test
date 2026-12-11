// ПРОТОТИП 03.11 «Встречи и задачи»: живая карточка задачи.
// Настоящие компоненты C:\NF: Dialog с размерами продукта (useAgendaRegisterHash: 1045 / 656, resize 992–1800), Comments, Notifications,
// чек-лист с dnd-kit как в ЛК «Инструменты». Новое (нет в DS): форма напоминания с тогглом. Данные вымышленные.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import cl from 'classnames';
import { AgendaItemTitleProto } from './AgendaItemTitleProto';
import { DatePickerFinance } from '@finance/toolkit/date-picker-finance';
import type { Locale } from 'date-fns/locale/types';
import { Dialog } from '@finance/toolkit/dialog';
import { notify } from '@finance/toolkit/notify';
import { Button, IButton } from '@finance/toolkit/button';
import { InfoTooltip } from '@finance/toolkit/info-tooltip';
import { InputDate, Input } from '@finance/toolkit/hook-form';
import { Notifications } from '@finance/toolkit/notifications';
import { Bell } from '@finance/icons';
import { Comments, CommentsContextProvider } from '@finance/connectors/comments/ui';
import { useStyles as useAgendaDialogStyles } from 'C:/NF/libs/personal-account/connectors/agenda/hooks/src/lib/utils/useAgendaRegisterHash.styles';
import { useStyles as useCommentsStyles } from 'C:/NF/libs/personal-account/connectors/comments/connector/src/lib/CommentsConnector/CommentsConnector.styles';
import { AgendaItemDetails } from './AgendaItemDetailsProto';
import { AgendaPeopleField, PersonName, type AgendaPerson, type PersonField } from './AgendaPeopleField';
import type { IAgenda } from '@finance/personal-account/connectors/agenda/types';
import { Segmented } from '../live-filters';
import { emitEdit } from './agendaEdit';
import { showId, useAgendaIndex } from './agendaGroups';
import { setDefaultOptions } from 'date-fns';
import { ru } from 'date-fns/locale';

// как в apps/finance/pages/_app.tsx: даты в комментариях по-русски («02 ноября 2026»)
setDefaultOptions({ locale: ru as any });

// ---------- даты ----------
const pad = (n: number) => String(n).padStart(2, '0');
const fmt = (d: Date) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
const parse = (date: string, time = '00:00') => {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(date); const t = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!m || !t) return null;
  const d = new Date(+m[3], +m[2] - 1, +m[1], +t[1], +t[2]);
  return Number.isNaN(d.getTime()) || +t[1] > 23 || +t[2] > 59 ? null : d;
};
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

// ---------- данные ----------
const person = (id: string, name: string, surname: string) => ({ kratosId: id, name, surname, avatar: null, email: null, membershipType: 'employee', contract: null, daysOff: [] });
const U = { a: person('1', 'Мария', 'Иванова'), b: person('2', 'Дмитрий', 'Орлов'), c: person('3', 'Елена', 'Быкова'), me: person('5', 'Алексей', 'Клиентов') };
const toAgendaPerson = (user: IAgenda.User): AgendaPerson => ({
  id: user.kratosId,
  fullName: [user.surname, user.name].filter(Boolean).join(' '),
  user,
});
const ALL_METHODS = { 'agenda/activities/update': {}, 'agenda/activities/delete': {}, 'agenda/activities/duplicate': {} };

type ReminderStatus = 'off' | 'scheduled' | 'sent';
type Reminder = { status: ReminderStatus; date: string; time: string; sentAt?: string };
type Scenario = 'off' | 'scheduled' | 'sent' | 'overdue';
type Role = 'fd' | 'client';

const TASKS = {
  normal: { id: 1042, title: 'Подготовить сверку дебиторской задолженности за сентябрь', due: '06.11.2026' },
  overdue: { id: 1031, title: 'Согласовать лимиты по расходам на маркетинг', due: '28.10.2026' },
};
// «Сейчас» для каждого сценария — время в прототипе управляемое, чтобы было что проверять
const PRESETS: Record<Scenario, { task: keyof typeof TASKS; now: string; reminder: Reminder; label: string }> = {
  off: { task: 'normal', now: '03.11.2026 11:00', reminder: { status: 'off', date: '', time: '' }, label: 'Не задано' },
  scheduled: { task: 'normal', now: '03.11.2026 11:00', reminder: { status: 'scheduled', date: '05.11.2026', time: '10:00' }, label: 'Задано' },
  sent: { task: 'normal', now: '05.11.2026 14:00', reminder: { status: 'sent', date: '05.11.2026', time: '10:00', sentAt: '05.11.2026 в 10:00' }, label: 'Отправлено' },
  overdue: { task: 'overdue', now: '03.11.2026 11:00', reminder: { status: 'sent', date: '27.10.2026', time: '10:00', sentAt: '27.10.2026 в 10:00' }, label: 'Задача просрочена' },
};
const toDate = (s: string) => { const [d, t] = s.split(' '); return parse(d, t) as Date; };

const INITIAL_CHECKLIST = [
  { id: 1, title: 'Выгрузить оборотно-сальдовую ведомость по 62 счёту', isCompleted: true },
  { id: 2, title: 'Сверить остатки с банком', isCompleted: true },
  { id: 3, title: 'Запросить акты сверки у трёх крупнейших покупателей', isCompleted: false },
  { id: 4, title: 'Отметить просроченную задолженность', isCompleted: false },
  { id: 5, title: 'Передать сверку финансовому директору', isCompleted: false },
];

const author = (u: typeof U.a, id: number) => ({ id, name: u.name, surname: u.surname, avatar: '', contract: { isActive: true }, daysOff: [] });
const INITIAL_COMMENTS = [
  { id: 1, author: author(U.c, 3), body: '<p>Алексей, добрый день! Выгрузите, пожалуйста, ОСВ по 62 счёту за сентябрь — начну сверку.</p>', created_at: '2026-11-02T10:12:00', entity: { id: 1042, type: 'agenda/activity' } },
  { id: 2, author: author(U.me, 5), body: '<p>Выгрузил, приложил в задачу. По двум покупателям жду акты сверки до среды.</p>', created_at: '2026-11-02T15:40:00', entity: { id: 1042, type: 'agenda/activity' } },
  { id: 3, author: author(U.c, 3), body: '<p>Спасибо! Поставлю напоминание на 5 ноября, чтобы не потерять акты.</p>', created_at: '2026-11-03T09:05:00', entity: { id: 1042, type: 'agenda/activity' } },
];

// ---------- колокольчик + форма напоминания ----------
const bellText = (r: Reminder, role: Role, overdue: boolean) => {
  if (r.status === 'sent') return `Напоминание отправлено ${r.sentAt}${overdue ? ' · срок задачи прошёл' : ''}`;
  if (r.status === 'scheduled') return role === 'client' ? `Напоминание придёт ${r.date} в ${r.time}` : `Напоминание клиенту: ${r.date} в ${r.time}`;
  return 'Напоминание выключено';
};

const Toggle = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <button type="button" className="proto-toggle-row proto-toggle-btn" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
    <span className={on ? 'proto-switch on' : 'proto-switch'}><span /></span>
    <span>{label}</span>
  </button>
);

const ReminderForm = ({ reminder, due, now, overdue, failSave, onSave, onClose }: {
  reminder: Reminder; due: string; now: Date; overdue: boolean; failSave: boolean;
  onSave: (r: Reminder) => boolean; onClose: () => void;
}) => {
  const sent = reminder.status === 'sent';
  // после отправки форма предлагает новое напоминание, поля пустые
  const [on, setOn] = useState(reminder.status === 'scheduled');
  const methods = useForm({ defaultValues: { date: sent ? '' : reminder.date, time: sent ? '' : reminder.time } });
  const [tried, setTried] = useState(false);
  const date = methods.watch('date'); const time = methods.watch('time');
  const dueDate = parse(due, '23:59') as Date;
  const at = parse(date, time);
  const dateOnly = parse(date, '23:59');
  const errs = {
    date: on && tried && !date ? 'Укажите дату' : on && date && !dateOnly ? 'Дата в формате ДД.ММ.ГГГГ' : on && at && at <= now ? 'Дата и время уже прошли' : undefined,
    time: on && tried && !time ? 'Укажите время' : on && time && !/^\d{1,2}:\d{2}$/.test(time) ? 'Время в формате ЧЧ:ММ' : undefined,
  };
  const note = on && !overdue && dateOnly && dateOnly > dueDate ? `Позже срока выполнения ${due}` : undefined;
  const changed = on !== (reminder.status === 'scheduled') || (on && (date !== reminder.date || time !== reminder.time));
  const pastBlock = Boolean(on && at && at <= now);
  const ref = useRef<HTMLDivElement>(null);
  // 03.11: после отправки — статус и одна кнопка «Напомнить ещё раз»; поля появляются только по ней
  const [again, setAgain] = useState(false);
  const showFields = !sent || again;

  const toggle = (v: boolean) => {
    setOn(v);
    // E2: при включении подставляем срок и 10:00; если срок прошёл — завтрашний день
    if (v && !methods.getValues('date')) {
      const dueAt = parse(due, '10:00') || now;
      const base = overdue || dueAt.getTime() <= now.getTime() ? addDays(now, 1) : dueAt;
      methods.setValue('date', fmt(base)); methods.setValue('time', '10:00');
    }
  };
  const save = () => {
    setTried(true);
    if (on && (!date || !time || !at || errs.date || errs.time)) return;
    if (failSave) { notify.info({ title: 'Не удалось сохранить напоминание', type: 'error', icon: 'error' } as any); return; }
    const ok = onSave(on ? { status: 'scheduled', date, time } : { status: sent ? 'sent' : 'off', date: sent ? reminder.date : '', time: sent ? reminder.time : '', sentAt: reminder.sentAt });
    if (ok) onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('[data-proto="date-bell"], .react-datepicker, [class*="DatePicker"], .Toastify')) onClose(); };
    document.addEventListener('keydown', onKey, true); document.addEventListener('mousedown', onDown);
    return () => { document.removeEventListener('keydown', onKey, true); document.removeEventListener('mousedown', onDown); };
  }, [onClose]);

  return (
    <FormProvider {...methods}>
      <div ref={ref} className="proto-panel proto-reminder-live" role="dialog" aria-label="Напоминание клиенту">
        <div className="proto-panel-body">
          {sent && (
            <div className={cl('proto-reminder-status', { 'is-overdue': overdue })} role="status">
              <span className="proto-reminder-status-text">
                <b>{`Напоминание отправлено ${reminder.sentAt}`}</b>
                {overdue
                  ? `Срок задачи прошёл ${due}. Новое напоминание клиент получит как о просроченной задаче.`
                  : 'Клиент получил уведомление в личном кабинете. Больше ничего делать не нужно.'}
              </span>
            </div>
          )}
          {sent && !again && (
            <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} onClick={() => { setAgain(true); toggle(true); }}>Напомнить ещё раз</Button>
          )}
          {showFields && (
            <>
              {!sent && <Toggle on={on} onChange={toggle} label={on ? 'Напоминание включено' : 'Напоминание выключено'} />}
              <InputDate {...(methods.register('date') as any)} label="Дата напоминания" placeholder="ДД.ММ.ГГГГ" disabled={!on} error={errs.date} description={note} />
              <Input {...(methods.register('time') as any)} label="Время напоминания" placeholder="ЧЧ:ММ" disabled={!on} error={errs.time} />
              <div className="proto-hint">Время клиента (МСК). Получат ответственный и участники со стороны клиента.</div>
            </>
          )}
        </div>
        {showFields ? (
          <div className="proto-panel-foot">
            <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} onClick={sent ? () => { setAgain(false); setOn(false); } : onClose}>Отменить</Button>
            <Button size={IButton.Size.Medium} color={IButton.Color.Primary} onClick={save} disabled={!changed || pastBlock}>Сохранить</Button>
          </div>
        ) : (
          <div className="proto-panel-foot">
            <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} onClick={onClose}>Закрыть</Button>
          </div>
        )}
      </div>
    </FormProvider>
  );
};

const DateBell = (p: { reminder: Reminder; role: Role; overdue: boolean; due: string; now: Date; failSave: boolean; onSave: (r: Reminder) => boolean }) => {
  const [open, setOpen] = useState(false);
  const cls = p.reminder.status === 'scheduled' ? 'proto-bell-on' : 'proto-bell-off';
  const color = p.reminder.status === 'scheduled' ? '#4B50D8' : '#94A3B8';
  const canEdit = p.role === 'fd';
  const bell = (
    <span
      className={cl('proto-bell', cls, { 'is-readonly': !canEdit })}
      role={canEdit ? 'button' : 'img'}
      tabIndex={canEdit ? 0 : undefined}
      aria-label={bellText(p.reminder, p.role, p.overdue)}
      aria-expanded={canEdit ? open : undefined}
      data-proto="date-bell"
      onClick={canEdit ? () => setOpen((v) => !v) : undefined}
      onKeyDown={canEdit ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen((v) => !v); } } : undefined}
    >
      <Bell width={20} height={20} color={color} />
    </span>
  );
  return (
    <span className="proto-bell-wrap">
      {open ? bell : <InfoTooltip info={bellText(p.reminder, p.role, p.overdue)} content={bell} />}
      {open && <ReminderForm {...p} onClose={() => setOpen(false)} />}
    </span>
  );
};

// 03.11: подпись под датой (описание поля, как в Figma D1/D6) — состояние видно без наведения
const reminderCaption = (r: Reminder, role: Role) => {
  const short = `${r.date.slice(0, 5)} в ${r.time}`;
  if (r.status === 'sent') return `Отправлено клиенту ${short}`;
  if (r.status === 'scheduled') return role === 'fd' ? `Напомним клиенту ${short}` : `Напоминание придёт ${short}`;
  return null;
};

// ---------- комментарии (настоящий Comments) ----------
const LiveComments = ({ isAccessExplore = true }: { isAccessExplore?: boolean }) => {
  const styles = useCommentsStyles();
  const [data, setData] = useState<any[]>(INITIAL_COMMENTS);
  const ctx = useMemo(() => ({ uploadFile: () => [new AbortController(), ''] as any, showPdf: () => undefined, showDocumentOffice: () => undefined, videoShowcase: () => undefined }), []);
  return (
    <CommentsContextProvider value={ctx}>
      <Comments
        className={styles.comments}
        data={data}
        user={{ id: 5 }}
        onSend={({ comment }: any, onSendSuccess?: () => void) => {
          if (!comment) return;
          setData((d) => [...d, { id: Date.now(), author: author(U.me, 5), body: comment, created_at: new Date().toISOString(), entity: { id: 1042, type: 'agenda/activity' } }]);
          onSendSuccess?.();
        }}
        isAccessExplore={isAccessExplore}
        isAccessNew
        placeholder="Комментарий или @ФИО"
        showCommentsFileDialog={() => undefined}
      />
    </CommentsContextProvider>
  );
};

// ---------- уведомления клиента (настоящий Notifications) ----------
type Notif = { uuid: string; createdAt: string; readAt?: string; title: string; template: string; task: string; activityId: number; overdue?: boolean };
const toEntity = (n: Notif) => ({
  uuid: n.uuid, createdAt: n.createdAt, readAt: n.readAt, title: n.title,
  message: { preview: '', template: n.overdue ? 'Срок задачи {{task}} прошёл. Посмотрите, что осталось сделать' : 'Срок задачи {{task}} — {{due}}' },
  values: [
    { key: 'task', needsHighlight: true, isClickable: true, type: 'text', value: `«${n.task}»` },
    { key: 'due', needsHighlight: false, type: 'text', value: n.template },
  ],
  initiator: { id: 3, name: 'Елена', surname: 'Быкова', avatar: null },
  mainAction: { type: 'open_agenda_activity', id: n.activityId },
});

// ---------- сцена ----------
type Picked = {
  id: number; title: string; due: string; type: 'task' | 'meeting'; status?: string;
  start?: string | null; end?: string | null; participants?: any[]; responsible?: IAgenda.User; contentTypes?: string[];
};
// общий прототип: у каждой задачи списка своё состояние (для отдельной сцены card-live)
const SCENARIO_BY_TASK: Record<number, Scenario> = { 1042: 'scheduled', 1031: 'overdue', 1006: 'sent' };

// 03.11: уведомления ответственному и участникам (не клиенту). Встреча — напоминание до начала, по умолчанию за 30 минут.
type Lead = 'none' | '15' | '30' | '60';
const LEAD_LABEL: Record<Lead, string> = { none: 'Нет', '15': '15 мин', '30': '30 мин', '60': '1 ч' };
export const meetingCaption = (lead: Lead) => (lead === 'none' ? undefined : `Напомним участникам за ${LEAD_LABEL[lead]} до начала`);

// Окно «Напоминание участникам»: тоггл, за сколько до начала (сегменты), кому придёт, Отменить / Сохранить
const MeetingRemindForm = ({ lead, start, now, participants, onSave, onClose }: {
  lead: Lead; start: string; now: Date; participants: number; onSave: (l: Lead) => void; onClose: () => void;
}) => {
  const [on, setOn] = useState(lead !== 'none');
  const [val, setVal] = useState<Exclude<Lead, 'none'>>(lead === 'none' ? '30' : lead);
  const ref = useRef<HTMLDivElement>(null);
  const startAt = new Date(start);
  const past = startAt.getTime() <= now.getTime();
  const minutesLeft = Math.round((startAt.getTime() - now.getTime()) / 60000);
  const late = on && !past && minutesLeft < Number(val);
  const next: Lead = on ? val : 'none';
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('[data-proto="date-bell"]')) onClose(); };
    document.addEventListener('keydown', onKey, true); document.addEventListener('mousedown', onDown);
    return () => { document.removeEventListener('keydown', onKey, true); document.removeEventListener('mousedown', onDown); };
  }, [onClose]);
  return (
    <div ref={ref} className="proto-panel proto-reminder-live" role="dialog" aria-label="Напоминание участникам">
      <div className="proto-panel-body">
        <Toggle on={on && !past} onChange={(v) => !past && setOn(v)} label="Напомнить участникам" />
        <div className="proto-field-label">За сколько до начала</div>
        <Segmented<Exclude<Lead, 'none'>>
          full size="s" ariaLabel="За сколько до начала" value={val} onChange={setVal}
          items={(['15', '30', '60'] as const).map((v) => ({ value: v, label: LEAD_LABEL[v], disabled: !on || past }))}
        />
        <div className={cl('proto-hint', { 'is-warn': late })}>
          {past ? 'Встреча уже прошла — напоминание не отправляется'
            : late ? `До встречи меньше ${LEAD_LABEL[val]} — напоминание придёт сразу после сохранения`
              : `Получат все участники встречи: ${participants}`}
        </div>
      </div>
      <div className="proto-panel-foot">
        <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} onClick={onClose}>Отменить</Button>
        <Button size={IButton.Size.Medium} color={IButton.Color.Primary} disabled={past || next === lead} onClick={() => { onSave(next); onClose(); }}>Сохранить</Button>
      </div>
    </div>
  );
};

const MeetingBell = (p: { lead: Lead; start: string; now: Date; participants: number; onSave: (l: Lead) => void }) => {
  const [open, setOpen] = useState(false);
  const on = p.lead !== 'none';
  const info = on ? `Напоминание участникам за ${LEAD_LABEL[p.lead]} до начала` : 'Напоминание участникам выключено';
  const bell = (
    <span
      className={cl('proto-bell', on ? 'proto-bell-on' : 'proto-bell-off')}
      role="button" tabIndex={0} aria-label={info} aria-expanded={open} data-proto="date-bell"
      onClick={() => setOpen((v) => !v)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen((v) => !v); } }}
    >
      <Bell width={20} height={20} color={on ? '#4B50D8' : '#94A3B8'} />
    </span>
  );
  return (
    <span className="proto-bell-wrap">
      {open ? bell : <InfoTooltip info={info} content={bell} />}
      {open && <MeetingRemindForm {...p} onClose={() => setOpen(false)} />}
    </span>
  );
};
const taskRuleCaption = (overdue: boolean) => (overdue
  ? 'Срок прошёл — ответственный и участники получили уведомление о просрочке'
  : 'Напомним ответственному и участникам за день до срока');
const isoToRu = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-'); return `${d}.${m}.${y}`; };

// ---------- UXU-54: окно «Отложить задачу» — дата возврата обязательна (быстрые варианты или своя дата) ----------
type Back = '7' | '14' | '30' | 'custom';
const BASE_TODAY = new Date(2026, 10, 10);
const plusDays = (n: number) => { const d = new Date(BASE_TODAY); d.setDate(d.getDate() + n); return d; };
const ruDay = (d: Date) => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
export const PostponeDialog = ({ onSave, onClose }: { onSave: (d: Date) => void; onClose: () => void }) => {
  const [back, setBack] = useState<Back>('7');
  const [custom, setCustom] = useState<Date | null>(null);
  const date = back === 'custom' ? custom : plusDays(+back);
  return (
    <Dialog visible type="default" title="Отложить задачу" onClose={onClose}>
      <div className="proto-postpone">
        <p className="proto-postpone-text">Пока задача отложена, она не считается просроченной и напоминания о сроке не приходят. В выбранный день ответственному придёт уведомление вернуться к задаче.</p>
        <div className="proto-field-label">Вернуться к задаче</div>
        <Segmented<Back> full size="s" ariaLabel="Вернуться к задаче" value={back} onChange={setBack}
          items={[{ value: '7', label: 'Через неделю' }, { value: '14', label: 'Через 2 недели' }, { value: '30', label: 'Через месяц' }, { value: 'custom', label: 'Своя дата' }]} />
        {back === 'custom' && (
          <div className="proto-postpone-cal" translate="no">
            <DatePickerFinance date={custom ?? plusDays(1)} minDate={plusDays(1)} onChange={(d: Date) => setCustom(d)} locale={ru as Locale} />
          </div>
        )}
        <div className={cl('proto-hint', { 'is-warn': !date })}>{date ? `Вернёмся к задаче ${ruDay(date)}` : 'Выберите дату возврата'}</div>
        <div className="proto-postpone-foot">
          <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} onClick={onClose}>Отменить</Button>
          <Button size={IButton.Size.Medium} color={IButton.Color.Primary} disabled={!date} onClick={() => date && onSave(date)}>Отложить</Button>
        </div>
      </div>
    </Dialog>
  );
};
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// embedded — карточка внутри общего прототипа: открывается кликом по задаче в списке
export const CardLiveScene = ({ embedded = false, demoUsers = [] }: { embedded?: boolean; demoUsers?: IAgenda.User[] }) => {
  const dialogStyles = useAgendaDialogStyles();
  const [scenario, setScenario] = useState<Scenario>('scheduled');
  const [role, setRole] = useState<Role>('fd');
  const [failSave, setFailSave] = useState(false);
  const [picked, setPicked] = useState<Picked | null>(null);
  const preset = PRESETS[scenario];
  const task = picked ?? TASKS[preset.task];
  // ID в шапке — из списка: после привязки задача становится подзадачей и номер меняется сразу
  const record = useAgendaIndex()?.get(Number(task.id));
  const [now, setNow] = useState<Date>(toDate(preset.now));
  const [reminder, setReminder] = useState<Reminder>(preset.reminder);
  const [items, setItems] = useState(INITIAL_CHECKLIST);
  const [notifs, setNotifs] = useState<Notif[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [open, setOpen] = useState(!embedded);
  const [meetLead, setMeetLead] = useState<Lead>('30');
  // UXU-54: смена статуса в карточке и дата возврата у «Отложена»
  const [statusOv, setStatusOv] = useState<string | null>(null);
  const [backDate, setBackDate] = useState<string | null>(null);
  const [postponeOpen, setPostponeOpen] = useState(false);

  useEffect(() => {
    if (!embedded) return undefined;
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent).detail as Picked & { due: string | null };
      setPicked({ ...d, due: d.due ? isoToRu(d.due) : TASKS.normal.due });
      setMeetLead('30');
      setStatusOv(null); setBackDate((d as any).returnDate ?? null); setPostponeOpen(false);
      // состояние напоминания задано у задач в списке — без отдельной панели переключателей
      apply(SCENARIO_BY_TASK[d.id] ?? 'off');
      setOpen(true);
    };
    window.addEventListener('proto:open-activity', onOpen);
    return () => window.removeEventListener('proto:open-activity', onOpen);
  }, []);
  useEffect(() => {
    if (!embedded) return;
    // после закрытия запись остаётся выделенной — видно, где были
    if (open && picked) window.dispatchEvent(new CustomEvent('proto:active-activity', { detail: picked.id }));
  }, [open, picked?.id]);
  useEffect(() => {
  }, [embedded]);

  const sentNotif = (r: Reminder, t: typeof task, overdue: boolean, read = false): Notif => ({
    uuid: `n-${t.id}-${r.date}-${r.time}`, createdAt: (() => { const d = parse(r.date, r.time) as Date; return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`; })(),
    readAt: read ? 'read' : undefined, title: 'Напоминание о задаче', template: t.due, task: t.title, activityId: t.id, overdue,
  });

  const apply = (s: Scenario) => {
    const p = PRESETS[s]; const t = TASKS[p.task];
    setScenario(s); setNow(toDate(p.now)); setReminder(p.reminder); setItems(INITIAL_CHECKLIST);
    if (!embedded || picked) setOpen(true);
    setNotifs(p.reminder.status === 'sent' ? [sentNotif(p.reminder, t, false, s === 'overdue')] : []);
  };
  useEffect(() => { apply('scheduled'); }, []);

  const [drafts, setDrafts] = useState<AgendaPerson[]>([]);
  const [assignments, setAssignments] = useState<Record<string, AgendaPerson[]>>({});
  useEffect(() => {
    const on = (e: Event) => {
      const { id, patch } = (e as CustomEvent).detail;
      const next: Record<string, AgendaPerson[]> = {};
      if (patch.responsible) next[`${id}:responsible`] = [toAgendaPerson(patch.responsible)];
      if (patch.participants) { next[`${id}:participants`] = patch.participants.map(toAgendaPerson); next[`${id}:taskParticipants`] = patch.participants.map(toAgendaPerson); }
      if (Object.keys(next).length) setAssignments((current) => ({ ...current, ...next }));
    };
    window.addEventListener('proto:edit-activity', on);
    return () => window.removeEventListener('proto:edit-activity', on);
  }, []);
  const directory = [...Array.from(new Map([...Object.values(U), ...demoUsers].map((user) => [user.kratosId, user])).values()).map(toAgendaPerson), ...drafts];
  const renderPeople = (field: PersonField, users: IAgenda.User[]) => {
    const key = `${task.id}:${field}`;
    return <AgendaPeopleField key={key} activityId={task.id} field={field} people={directory}
      value={assignments[key] ?? users.map(toAgendaPerson)} editable={role === 'fd'}
      onSave={(selected, newDrafts) => {
        if (failSave) { notify.info({ title: "Не удалось сохранить. Попробуйте ещё раз.", type: "error", icon: "error" }); return false; }
        setDrafts((current) => [...current, ...newDrafts.filter((draft) => !current.some((person) => person.id === draft.id))]);
        setAssignments((current) => ({ ...current, [key]: selected }));
        const list = selected.map((p) => p.user ?? { kratosId: p.id, surname: p.fullName.split(' ')[0], name: p.fullName.split(' ').slice(1).join(' '), avatar: null });
        if (field === 'responsible') { if (list[0]) emitEdit(task.id, { responsible: list[0] }); } else emitEdit(task.id, { participants: list });
        return true;
      }} />;
  };
  const overdue = parse(task.due, '23:59')! < now;
  const overdueDays = overdue ? Math.floor((now.getTime() - (parse(task.due, '23:59') as Date).getTime()) / 864e5) + 1 : 0;

  // «Промотать время»: наступает момент напоминания — у ФД отмечается «Отправлено», клиенту приходит уведомление
  const fastForward = () => {
    const at = parse(reminder.date, reminder.time);
    if (reminder.status !== 'scheduled' || !at) return;
    setNow(new Date(at.getTime() + 60000));
    const r: Reminder = { ...reminder, status: 'sent', sentAt: `${reminder.date} в ${reminder.time}` };
    setReminder(r);
    setNotifs((n) => [sentNotif(r, task, overdue), ...n]);
    notify.info({ title: `Напоминание отправлено клиенту ${r.sentAt}`, type: 'success', icon: 'success' } as any);
  };

  const saveReminder = (r: Reminder) => {
    setReminder(r);
    notify.info({ title: r.status === 'scheduled' ? `Напоминание клиенту: ${r.date} в ${r.time}` : 'Напоминание выключено', type: 'success', icon: 'success' } as any);
    return true;
  };

  const checklist = { completedCount: items.filter((i) => i.isCompleted).length, totalCount: items.length, items: items.map((i, k) => ({ ...i, activityId: task.id, position: k + 1 })) };
  const isMeeting = picked?.type === 'meeting';
  const activity: any = {
    common: { id: task.id, type: isMeeting ? 'meeting' : 'task', status: statusOv ?? picked?.status ?? (overdue ? 'planned' : 'in_progress'), workType: 'client', title: task.title, customerId: 1, customer: { id: 1, name: 'ООО «Ромашка»' }, createdBy: U.c, createdAt: '2026-10-12T00:00:00', visibleFields: { checklist: true }, decisions: [] },
    task: isMeeting ? null : { responsible: picked?.responsible ?? U.me, participants: picked?.participants?.length ? picked.participants : [U.a, U.b], plannedDueDate: (() => { const d = parse(task.due) as Date; return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; })() },
    meeting: isMeeting ? { participants: picked?.participants ?? [], meetingStartAt: picked?.start?.replace('T', ' '), meetingEndAt: picked?.end?.replace('T', ' '), contentTypes: picked?.contentTypes ?? [] } : null,
    indicators: { displayDate: null, displayDateEnd: null, displayDateType: 'planned', isOverdue: overdue && (statusOv ?? picked?.status) !== 'postponed', overdueDays, daysLeft: overdue ? null : 3, dateChangesCount: 0, checklist: { completed: checklist.completedCount, total: checklist.totalCount }, comments: null },
    checklist, availableStatusTransitions: [], methods: ALL_METHODS, isNew: false,
  };
  const actions = {
    onAdd: (title: string) => setItems((l) => [...l, { id: Date.now(), title, isCompleted: false }]),
    onUpdate: (id: number, title: string) => setItems((l) => l.map((i) => (i.id === id ? { ...i, title } : i))),
    onDelete: (id: number) => setItems((l) => l.filter((i) => i.id !== id)),
    onToggle: (id: number, v: boolean) => setItems((l) => l.map((i) => (i.id === id ? { ...i, isCompleted: v } : i))),
    onReorder: (ids: number[]) => {
      if (failSave) { notify.info({ title: 'Не удалось сохранить порядок', type: 'error', icon: 'error' } as any); return false; }
      setItems((l) => ids.map((id) => l.find((i) => i.id === id)!)); return true;
    },
  };
  const unread = notifs.filter((n) => !n.readAt).length;

  return (
    <>
      <div className="proto-live-bar" role="group" aria-label="Панель прототипа" hidden={embedded}>
        <div className="proto-live-row">
          <span className="proto-live-lbl">Напоминание</span>
          {(Object.keys(PRESETS) as Scenario[]).map((s) => (
            <button key={s} type="button" className={cl('proto-live-btn', { on: scenario === s })} aria-pressed={scenario === s} onClick={() => apply(s)}>{PRESETS[s].label}</button>
          ))}
        </div>
        <div className="proto-live-row">
          <span className="proto-live-lbl">Роль</span>
          <button type="button" className={cl('proto-live-btn', { on: role === 'fd' })} aria-pressed={role === 'fd'} onClick={() => { setRole('fd'); setShowNotifs(false); }}>ФД (платформа)</button>
          <button type="button" className={cl('proto-live-btn', { on: role === 'client' })} aria-pressed={role === 'client'} onClick={() => setRole('client')}>Клиент (ЛК)</button>
          <label className="proto-live-check"><input type="checkbox" checked={failSave} onChange={(e) => setFailSave(e.target.checked)} /> Ошибка сохранения</label>
        </div>
        <div className="proto-live-row">
          <span className="proto-live-lbl">{`Сейчас: ${fmt(now)} ${pad(now.getHours())}:${pad(now.getMinutes())}`}</span>
          <button type="button" className="proto-live-btn" disabled={reminder.status !== 'scheduled'} onClick={fastForward}>Наступило время напоминания</button>
          {role === 'client' && (
            <button type="button" className={cl('proto-live-btn', { on: showNotifs })} onClick={() => setShowNotifs((v) => !v)}>
              {`Уведомления клиента${unread ? ` · ${unread}` : ''}`}
            </button>
          )}
          {!open && <button type="button" className="proto-live-btn" onClick={() => setOpen(true)}>Открыть карточку</button>}
        </div>
      </div>

      {role === 'client' && showNotifs && (
        <div className="proto-notif proto-notif-live" data-proto="client-notification">
          <div className="proto-panel-head"><span>Уведомления</span></div>
          <Notifications
            data={{ count: notifs.length, unreadCount: unread, entities: notifs.map(toEntity) } as any}
            onRead={(uuid: string) => setNotifs((l) => l.map((n) => (n.uuid === uuid ? { ...n, readAt: 'read' } : n)))}
            onAction={() => { setShowNotifs(false); setOpen(true); }}
            telegramConnect={() => undefined}
            notificationsHideAlertTelegram
            setNotificationsHideAlertTelegram={() => undefined}
          />
          {!notifs.length && <div className="proto-hint proto-notif-empty">Уведомлений пока нет. Нажмите «Наступило время напоминания».</div>}
        </div>
      )}

      {open && (
        <Dialog
          visible
          type="rightPanel"
          borderBottom
          className={cl(dialogStyles.commonDialog, 'dualPanel')}
          resize={{ name: 'agendaCardProto', maxWidth: 1800, minWidth: 992 }}
          onClose={() => setOpen(false)}
          title={<AgendaItemTitleProto id={record ? showId(record) : String(task.id)} type={isMeeting ? 'meeting' : 'task'} status={activity.common.status} createdByName="Быкова Елена" createdAt="2026-10-12" methods={ALL_METHODS as any}
            onStatusChange={(v: string) => { if (v === 'postponed') { setPostponeOpen(true); return; } setStatusOv(v); setBackDate(null); emitEdit(task.id, { status: v, returnDate: null }); }} />}
          rightPanel={{ component: <LiveComments />, visibleTablet: false }}
        >
          <AgendaItemDetails
            key={`${scenario}-${role}`}
            activity={activity}
            updateField={() => undefined}
            checklistActions={actions}
            isEditable={role === 'fd'}
            showCustomer={role === 'fd'}
            proto={{
              renderPeople,
              taskParticipants: activity.task?.participants ?? [U.a, U.b],
              // общий прототип: «напоминание клиенту» снято на уточнение — уведомления ответственному и участникам
              ...(embedded ? {
                dateCaption: isMeeting ? meetingCaption(meetLead)
                  : activity.common.status === 'postponed' && backDate
                    ? `Отложена до ${ruDay(new Date(`${backDate}T00:00:00`))} — в этот день напомним ответственному вернуться к задаче. Просрочки пока нет`
                    : taskRuleCaption(overdue),
                dateBell: isMeeting && picked?.start
                  ? <MeetingBell lead={meetLead} start={picked.start} now={now} participants={(picked.participants ?? []).length} onSave={setMeetLead} /> : undefined,
              } : {
                dateBell: <DateBell reminder={reminder} role={role} overdue={overdue} due={task.due} now={now} failSave={failSave} onSave={saveReminder} />,
                dateCaption: reminderCaption(reminder, role),
              }),
            }}
          />
        </Dialog>
      )}
      {postponeOpen && (
        <PostponeDialog onClose={() => setPostponeOpen(false)}
          onSave={(d) => { setStatusOv('postponed'); setBackDate(isoDay(d)); emitEdit(task.id, { status: 'postponed', returnDate: isoDay(d) }); setPostponeOpen(false); notify.info({ title: `Задача отложена до ${ruDay(d)}`, type: 'success', icon: 'success' } as any); }} />
      )}
    </>
  );
};
