// ПРОТОТИП 02.11 «Встречи и задачи»: фильтрация, участники у задачи, перетаскивание чек-листа, напоминание клиенту.
// Только вымышленные данные. Всё, что можно, — настоящие компоненты C:\NF; новые сборки помечены «нет в DS».
import React from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Agenda, AgendaRightPanel, AgendaItemTitle, getActivityStatusOptionsMap } from '@finance/personal-account/connectors/agenda/ui';
import { SearchInput } from 'C:/NF/libs/personal-account/connectors/common/filters/items/src/lib/SearchInput/SearchInput';
import { FilterSearch, FilterPopupProvider } from '@finance/personal-account/connectors/common/filters/items';
import { FilterChip } from 'C:/NF/libs/personal-account/connectors/common/filters/ui/src/lib/FilterChip/FilterChip';
import { ArrowSort, FilterAdjust, Bell, Close, SearchOutlined } from '@finance/icons';
import { Button, ButtonGroup, IButton } from '@finance/toolkit/button';
import { TabsMini } from '@finance/toolkit/tabs-mini';
import { Tag, TagColor } from '@finance/toolkit/tag';
import { Checkbox, UserLogo } from '@finance/toolkit/lib';
import { Dialog } from '@finance/toolkit/dialog';
import { notify } from '@finance/toolkit/notify';
import { ToastCustomContainer } from 'C:/NF/libs/personal-account/app/src/lib/ToastCustomContainer/ToastCustomContainer';
import { RadioButton, InputDate, Input } from '@finance/toolkit/hook-form';
import { InfoTooltip } from '@finance/toolkit/info-tooltip';
import { Notifications } from '@finance/toolkit/notifications';
import { AgendaItemDetails } from './proto/AgendaItemDetailsProto';
import { LiveFilters, makeDemo } from './live-filters';
// версия «Период» (07.12): ?scene=agenda-live&v=period; без параметра — основной вариант
import { LiveFilters as LiveFiltersPeriod } from './live-filters-period';
const V = new URLSearchParams(location.search).get('v');
const PERIOD_V = V === 'period';
// версия «Период + простая панель» (08.12): ?scene=agenda-live&v=min
import { LiveFilters as LiveFiltersMin } from './live-filters-min';
const MIN_V = V === 'min';
import { CardLiveScene } from './proto/CardLive';
import { AgendaNotifBell } from './proto/AgendaNotifs';

const person = (id: string, name: string, surname: string) => ({
  kratosId: id, name, surname, avatar: null, email: null, membershipType: 'employee', contract: null, daysOff: [],
});
const U = {
  a: person('1', 'Мария', 'Иванова'), b: person('2', 'Дмитрий', 'Орлов'), c: person('3', 'Елена', 'Быкова'),
  d: person('4', 'Сергей', 'Лавров'), me: person('5', 'Алексей', 'Клиентов'),
};
const iso = (d: string) => `${d}T00:00:00`;
const ALL_METHODS = { 'agenda/activities/update': {}, 'agenda/activities/delete': {}, 'agenda/activities/duplicate': {} };

const base = (id: number, type: 'task' | 'meeting', status: string, title: string, x: any) => ({
  common: { id, type, status, workType: 'client', title, customerId: 1, createdBy: U.c, createdAt: iso('2026-10-12'), visibleFields: { checklist: !!x.cl }, decisions: [] },
  task: type === 'task' ? { responsible: x.owner, plannedDueDate: x.date } : null,
  meeting: type === 'meeting' ? { participants: x.people, meetingStartAt: x.start, meetingEndAt: x.end, contentTypes: x.contents } : null,
  indicators: { displayDate: x.start ?? x.date, displayDateEnd: x.end ?? null, displayDateType: x.dtype ?? 'planned', isOverdue: !!x.overdue, overdueDays: x.overdue ?? 0, daysLeft: x.left ?? null, dateChangesCount: 0, checklist: x.cl, comments: x.unread ? { count: x.unread, unreadCount: x.unread } : null },
  isNew: false,
  methods: ALL_METHODS,
  protoReminder: x.reminder,
});

const ACT: any[] = [
  base(1042, 'task', 'in_progress', 'Подготовить сверку дебиторской задолженности за сентябрь', { owner: U.me, date: '2026-11-06', left: 4, cl: { completed: 2, total: 5 }, unread: 2 }),
  base(1038, 'meeting', 'planned', 'Презентация отчётности за III квартал', { people: [U.a, U.b, U.me], start: '2026-11-05T11:00:00', end: '2026-11-05T12:30:00', contents: ['reportPresentation', 'resultsReport'], left: 3 }),
  base(1031, 'task', 'planned', 'Согласовать лимиты по расходам на маркетинг', { owner: U.me, date: '2026-10-28', overdue: 5, cl: { completed: 0, total: 3 }, unread: 5 }),
  base(1027, 'meeting', 'completed', 'Разбор управленческих решений по закупкам', { people: [U.c], start: '2026-10-15T15:00:00', end: '2026-10-15T16:00:00', contents: ['resultsReport'], dtype: 'actual' }),
  base(1019, 'task', 'completed', 'Обновить справочник статей движения денег', { owner: U.d, date: '2026-10-10', dtype: 'actual', cl: { completed: 4, total: 4 } }),
  base(1011, 'task', 'cancelled', 'Подключить банк-клиент второго юрлица', { owner: U.a, date: '2026-10-05' }),
  base(1006, 'task', 'planned', 'Подготовить предложения по оптимизации налогов', { owner: U.b, date: '2026-11-12', left: 10 }),
];
const count = (f: (a: any) => boolean) => ACT.filter(f).length;
const range = { startDate: new Date(2026, 10, 2), endDate: new Date(2026, 10, 2) };
const noop = () => undefined;

// ---------- Фильтрация ----------

const Counter = ({ n }: { n: number }) => <span className="proto-count">{n}</span>;

/** Строка 1: поиск + сортировка + кнопка «Фильтры» со счётчиком (Button из toolkit, без выпадающего меню полей) */
const ControlRow = ({ query = '', active = 0, open = false }: { query?: string; active?: number; open?: boolean }) => (
  <>
    <div style={{ flex: '1 1 auto', minWidth: 0 }}>
      <SearchInput searchValue={query} setSearchValue={noop} placeholder="Найти по названию" />
    </div>
    <ButtonGroup iconLeft={<ArrowSort />} size={IButton.Size.Medium} color={IButton.Color.Secondary} isSquareButton positionX="left" isPortal ariaLabel="Сортировать"
      options={[{ text: 'По сроку ↑', onClick: noop }, { text: 'По сроку ↓', onClick: noop }] as any} />
    <div className={open ? 'proto-btn-open' : undefined}>
      <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} iconLeft={<FilterAdjust />} onClick={noop}>
        <span className="proto-btn-label">Фильтры{active ? <Counter n={active} /> : null}</span>
      </Button>
    </div>
  </>
);

type Quick = { tab: 'all' | 'task' | 'meeting'; overdue?: boolean; mine?: boolean };

/** Строка 2: быстрые виды — TabsMini (тип) + переключаемые Tag (частые сценарии). Значения видны сразу, без открытия списков */
const QuickRow = ({ q }: { q: Quick }) => (
  <div className="proto-quick" data-proto="quick-filters">
    <TabsMini<'all' | 'task' | 'meeting'>
      tabs={[
        { value: 'all', title: <>Все <Counter n={ACT.length} /></> },
        { value: 'task', title: <>Задачи <Counter n={count((a) => a.common.type === 'task')} /></> },
        { value: 'meeting', title: <>Встречи <Counter n={count((a) => a.common.type === 'meeting')} /></> },
      ]}
      active={q.tab}
      onTabChange={noop}
    />
    <span className="proto-sep" />
    <Tag color={q.mine ? TagColor.Indigo : TagColor.Neutral} stroke={!q.mine} onClick={noop} classNames="proto-toggle">
      {`Мои · ${count((a) => a.task?.responsible?.kratosId === '5' || a.meeting?.participants?.some((p: any) => p.kratosId === '5'))}`}
    </Tag>
    <Tag color={q.overdue ? TagColor.Negative : TagColor.Neutral} stroke={!q.overdue} onClick={noop} classNames="proto-toggle">
      {`Просроченные · ${count((a) => a.indicators.isOverdue)}`}
    </Tag>
  </div>
);

const statusOpts = (t: any) => Object.values(getActivityStatusOptionsMap(t, 'task')).map((o: any) => ({ value: o.value, label: o.label }));

/** Строка 3: применённые фильтры — настоящий FilterChip (клик по значению открывает его же список) + «Сбросить все» */
const AppliedRow = () => {
  const { t } = useTranslation();
  const chip = (name: string, title: string, options: any[], data: string[]) => (
    <FilterChip
      key={name}
      filter={{ name, title, type: 'list', getComponent: (p: any) => <FilterSearch {...p} options={options} isMulti hideSearch placeholder="Выбрать" /> } as any}
      defaultValues={{ type: 'search', data } as any}
      saveFilter={noop} clearFilter={noop} onRemove={noop}
    />
  );
  return (
    <FilterPopupProvider>
      <div className="proto-applied" data-proto="applied-filters">
        {chip('status', 'Статус', statusOpts(t), ['planned', 'in_progress'])}
        {chip('people', 'Ответственный или участник', [{ value: '5', label: 'Алексей Клиентов' }], ['5'])}
        <Button size={IButton.Size.Small} color={IButton.Color.Ghost} onClick={noop}>Сбросить все</Button>
      </div>
    </FilterPopupProvider>
  );
};

/** Панель «Фильтры» (нет в DS: новая сборка из Checkbox, InputDate, SearchInput, UserLogo, Button). Пакетное применение. */
const FilterPanel = () => {
  const { t } = useTranslation();
  const methods = useForm({ defaultValues: { due: 'any', from: '', to: '' } });
  const sel = new Set(['planned', 'in_progress']);
  const statusCount: Record<string, number> = {};
  ACT.forEach((a) => { statusCount[a.common.status] = (statusCount[a.common.status] ?? 0) + 1; });
  const people = [U.me, U.a, U.b, U.c, U.d];
  return (
    <FormProvider {...methods}>
      <div className="proto-panel" data-proto="filter-panel" role="dialog" aria-label="Фильтры">
        <div className="proto-panel-head">
          <span>Фильтры</span>
          <Button size={IButton.Size.ExtraSmall} color={IButton.Color.Ghost} isSquareButton iconLeft={<Close width={16} height={16} />} ariaLabel="Закрыть" onClick={noop} />
        </div>
        <div className="proto-panel-body">
          <section>
            <div className="proto-group-title">Статус</div>
            {statusOpts(t).map((o) => (
              <div className="proto-opt" key={o.value}>
                <Checkbox checked={sel.has(o.value)} label={o.label} onChange={noop} />
                <span className="proto-opt-count">{statusCount[o.value] ?? 0}</span>
              </div>
            ))}
          </section>
          <section>
            <div className="proto-group-title">Срок</div>
            {[['any', 'Любой'], ['overdue', 'Просрочено'], ['7_days', 'В ближайшие 7 дней'], ['1_month', 'В ближайший месяц']].map(([v, l]) => (
              <RadioButton key={v} {...(methods.register('due') as any)} value={v} label={l} checked={v === 'any'} />
            ))}
            <div className="proto-dates">
              <InputDate {...(methods.register('from') as any)} label="Период с" placeholder="ДД.ММ.ГГГГ" />
              <InputDate {...(methods.register('to') as any)} label="по" placeholder="ДД.ММ.ГГГГ" />
            </div>
          </section>
          <section>
            <div className="proto-group-title">Ответственный или участник</div>
            <SearchInput searchValue="" setSearchValue={noop} placeholder="Найти сотрудника" />
            {people.map((u) => (
              <div className="proto-opt" key={u.kratosId}>
                <Checkbox checked={u.kratosId === '5'} onChange={noop} label={<span className="proto-user"><UserLogo user={u as any} size="extrasmall" />{`${u.surname} ${u.name}`}{u.kratosId === '5' ? ' (вы)' : ''}</span>} />
              </div>
            ))}
          </section>
          <section>
            <div className="proto-group-title">Содержание встречи</div>
            {[['reportPresentation', 'Презентация отчетности', 1], ['resultsReport', 'Отчет о результатах', 2], ['none', 'Не указано', 0]].map(([v, l, n]) => (
              <div className="proto-opt" key={v as string}>
                <Checkbox checked={false} label={l as string} onChange={noop} disabled={n === 0} />
                <span className="proto-opt-count">{n as number}</span>
              </div>
            ))}
            <div className="proto-hint">Только для встреч</div>
          </section>
        </div>
        <div className="proto-panel-foot">
          <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} onClick={noop}>Сбросить</Button>
          <Button size={IButton.Size.Medium} color={IButton.Color.Primary} onClick={noop}>Показать 3</Button>
        </div>
      </div>
    </FormProvider>
  );
};

const ListScene = ({ scene }: { scene: string }) => {
  const applied = scene === 'flt-applied' || scene === 'flt-empty';
  const q: Quick = { tab: scene === 'flt-applied' ? 'task' : 'all', overdue: false, mine: false };
  const filtered = scene === 'flt-empty' ? [] : applied
    ? ACT.filter((a) => a.common.type === 'task' && ['planned', 'in_progress'].includes(a.common.status) && a.task?.responsible?.kratosId === '5')
    : ACT;
  const controls = (
    <div className="proto-controls">
      <div className="proto-row1">
        <ControlRow query={scene === 'flt-empty' ? 'договор аренды' : ''} active={applied ? 2 : 0} open={scene === 'flt-panel'} />
        {scene === 'flt-panel' && <FilterPanel />}
      </div>
      <QuickRow q={q} />
      {applied && <AppliedRow />}
      {applied && <div className="proto-found">{`Найдено: ${filtered.length}`}</div>}
    </div>
  );
  return (
    <Agenda
      activities={filtered}
      sortComponent={controls}
      filtersComponent={null}
      onAddActivity={async () => undefined}
    />
  );
};

// ---------- Карточка (Drawer) ----------

const checklist = {
  completedCount: 2, totalCount: 5,
  items: [
    { id: 1, activityId: 1042, title: 'Выгрузить оборотно-сальдовую ведомость по 62 счёту', isCompleted: true, position: 1 },
    { id: 2, activityId: 1042, title: 'Сверить остатки с банком', isCompleted: true, position: 2 },
    { id: 3, activityId: 1042, title: 'Запросить акты сверки у трёх крупнейших покупателей', isCompleted: false, position: 3 },
    { id: 4, activityId: 1042, title: 'Отметить просроченную задолженность', isCompleted: false, position: 4 },
    { id: 5, activityId: 1042, title: 'Передать сверку финансовому директору', isCompleted: false, position: 5 },
  ],
};

/** Колокольчик напоминания справа от даты: включено — Primary, выключено — серый. Время — в подсказке (InfoTooltip). */
const DateBell = ({ on, client }: { on: boolean; client?: boolean }) => (
  <InfoTooltip
    info={on ? (client ? 'Напоминание придёт 05.11.2026 в 10:00' : 'Напоминание клиенту: 05.11.2026 в 10:00') : 'Напоминание выключено'}
    content={(
      <span className={on ? 'proto-bell proto-bell-on' : 'proto-bell proto-bell-off'} role={client ? undefined : 'button'} aria-label="Напоминание клиенту" data-proto="date-bell">
        <Bell width={20} height={20} color={on ? '#4B50D8' : '#94A3B8'} />
      </span>
    )}
  />
);

/** Переключатель (нет в коде, есть в Noboring DS: Switchers / Toggle) */
const ProtoToggle = ({ on, label }: { on: boolean; label: string }) => (
  <label className="proto-toggle-row" data-proto="toggle">
    <span className={on ? 'proto-switch on' : 'proto-switch'} role="switch" aria-checked={on}><span /></span>
    <span>{label}</span>
  </label>
);

/** Форма напоминания у ФД: тоггл, дата, время. Состояния E1–E6 как в Figma. */
type ReminderState = 'filled' | 'off' | 'past' | 'empty' | 'late' | 'error';
const RS: Record<ReminderState, { on: boolean; date: string; time: string; dateErr?: string; timeErr?: string; dateNote?: string; saveOff?: boolean }> = {
  off: { on: false, date: '', time: '', saveOff: true },
  filled: { on: true, date: '06.11.2026', time: '10:00' },
  past: { on: true, date: '28.10.2026', time: '10:00', dateErr: 'Дата уже прошла', saveOff: true },
  empty: { on: true, date: '', time: '', dateErr: 'Укажите дату', timeErr: 'Укажите время' },
  late: { on: true, date: '08.11.2026', time: '10:00', dateNote: 'Позже срока выполнения 06.11.2026' },
  error: { on: true, date: '05.11.2026', time: '10:00' },
};
const ReminderPopover = ({ state = 'filled' }: { state?: ReminderState }) => {
  const c = RS[state];
  const methods = useForm({ defaultValues: { date: c.date, time: c.time } });
  React.useEffect(() => {
    if (state === 'error') notify.info({ title: 'Не удалось сохранить напоминание', type: 'error', icon: 'error' } as any, { autoClose: false } as any);
  }, [state]);
  return (
    <FormProvider {...methods}>
      <div className="proto-panel proto-reminder-pop" data-proto="reminder-popover" data-state={state} role="dialog" aria-label="Напоминание клиенту">
        <div className="proto-panel-body">
          <ProtoToggle on={c.on} label={c.on ? 'Напоминание включено' : 'Напоминание выключено'} />
          <InputDate {...(methods.register('date') as any)} label="Дата напоминания" placeholder="ДД.ММ.ГГГГ" disabled={!c.on} error={c.dateErr} description={c.dateNote} />
          <Input {...(methods.register('time') as any)} label="Время напоминания" placeholder="ЧЧ:ММ" disabled={!c.on} error={c.timeErr || undefined} />
        </div>
        <div className="proto-panel-foot">
          <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} onClick={noop}>Отменить</Button>
          <Button size={IButton.Size.Medium} color={IButton.Color.Primary} onClick={noop} disabled={c.saveOff}>Сохранить</Button>
        </div>
      </div>
    </FormProvider>
  );
};

const CardScene = ({ scene }: { scene: string }) => {
  const isMeeting = scene === 'card-meeting';
  const a = isMeeting ? ACT[1] : ACT[0];
  const activity = { ...a, common: { ...a.common, customer: { id: 1, name: 'ООО «Ромашка»' } }, checklist: isMeeting ? undefined : checklist, availableStatusTransitions: [] };
  const isClient = scene === 'card-task-client';
  const bellOn = scene !== 'card-drag';
  const dragStates: any = scene === 'card-drag' ? { 3: 'placeholder', 4: 'dragging' } : { 2: 'hover' };
  const details = (
    <div style={{ position: 'relative' }}>
      <AgendaItemDetails
        activity={activity as any}
        updateField={noop}
        checklistActions={{ onAdd: noop, onUpdate: noop, onDelete: noop, onToggle: noop }}
        isEditable
        showCustomer={!isClient}
        proto={{
          taskParticipants: isMeeting ? undefined : [U.a, U.b],
          dateBell: isMeeting ? undefined : <DateBell on={bellOn} client={isClient} />,
          dragStates,
        }}
      />
      {scene.startsWith('card-reminder') && <ReminderPopover state={(scene.split('card-reminder-')[1] || 'filled') as ReminderState} />}
    </div>
  );
  return (
    <Dialog
      visible
      type="rightPanel"
      borderBottom
      className="dualPanel proto-dialog"
      title={(
        <AgendaItemTitle id={String(a.common.id)} type={a.common.type} status={a.common.status} createdByName="Быкова Елена" createdAt="2026-10-12" methods={ALL_METHODS as any} />
      )}
      rightPanel={{ component: <div className="proto-comments">Комментарии</div>, visibleTablet: false }}
    >
      {details}
    </Dialog>
  );
};

// ---------- Уведомление клиенту ----------

const NotifScene = () => (
  <div className="proto-notif" data-proto="client-notification">
    <div className="proto-panel-head"><span>Уведомления</span></div>
    <Notifications
      data={{
        count: 2, unreadCount: 1,
        entities: [
          {
            uuid: 'n1', createdAt: '2026-11-05T10:00:00', title: 'Напоминание о задаче',
            message: { preview: '', template: 'Срок задачи {{task}} — 06.11.2026. Ответственный: {{owner}}' },
            values: [
              { key: 'task', needsHighlight: true, isClickable: true, type: 'text', value: '«Подготовить сверку дебиторской задолженности за сентябрь»' },
              { key: 'owner', needsHighlight: false, type: 'text', value: 'Алексей Клиентов' },
            ],
            initiator: { id: 3, name: 'Елена', surname: 'Быкова', avatar: null },
            mainAction: { type: 'open_agenda_activity', id: 1042 },
          },
          {
            uuid: 'n2', createdAt: '2026-10-27T10:00:00', readAt: '2026-10-27T10:05:00', title: 'Напоминание о задаче',
            message: { preview: '', template: 'Срок задачи {{task}} — 28.10.2026' },
            values: [{ key: 'task', needsHighlight: true, isClickable: true, type: 'text', value: '«Согласовать лимиты по расходам на маркетинг»' }],
            initiator: { id: 2, name: 'Дмитрий', surname: 'Орлов', avatar: null },
            mainAction: { type: 'open_agenda_activity', id: 1031 },
          },
        ],
      } as any}
      onRead={noop}
      telegramConnect={noop}
      notificationsHideAlertTelegram
      setNotificationsHideAlertTelegram={noop}
    />
  </div>
);

// agenda-live — общий прототип: список + фильтры + карточка задачи по клику
// UXU-57: одни и те же данные у списка и правого блока
const DEMO_ALL = makeDemo(ACT);
export const isProtoScene = (scene: string) => /^(flt-|card-|notif|agenda-)/.test(scene);

export const ProtoContent = ({ scene }: { scene: string }) => (
  <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'stretch', gap: 16, width: '100%', height: '100%', minHeight: 0 }}>
    <div style={{ flex: '1 1 540px', minWidth: 540, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {scene === 'flt-live' || scene === 'agenda-live' ? (MIN_V ? <LiveFiltersMin {...DEMO_ALL} /> : PERIOD_V ? <LiveFiltersPeriod {...DEMO_ALL} /> : <LiveFilters {...DEMO_ALL} />) : <ListScene scene={scene.startsWith('flt-') ? scene : 'flt-quick'} />}
    </div>
    {scene === 'agenda-live'
      // справа вместо «План / Статистика» — панель фильтров (её рисует LiveFilters через портал), открывается иконкой в тулбаре
      ? <div id="pf-side-slot" className="pf-slot" />
      : (
        <div style={{ flex: '0 0 424px', minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: 0, position: 'relative' }}>
          <AgendaRightPanel activities={ACT.slice(0, 2)} total={2} selectedRange={range} onRangeChange={noop} />
          {scene === 'notif' && <NotifScene />}
        </div>
      )}
    {scene === 'agenda-live' ? <CardLiveScene embedded demoUsers={ACT.flatMap((item) => [item.task?.responsible, ...(item.meeting?.participants ?? [])].filter(Boolean))} /> : scene === 'card-live' ? <CardLiveScene /> : scene.startsWith('card-') && <CardScene scene={scene} />}
    <ToastCustomContainer />
  </div>
);

// 03.11: колокольчик уведомлений в шапке общего прототипа — открывает карточку как клик в списке
const openActivity = (a: any) => window.dispatchEvent(new CustomEvent('proto:open-activity', {
  detail: {
    id: a.common.id, title: a.common.title, type: a.common.type, status: a.common.status, due: a.task?.plannedDueDate ?? null,
    start: a.meeting?.meetingStartAt ?? null, end: a.meeting?.meetingEndAt ?? null,
    responsible: a.task?.responsible, participants: a.meeting?.participants ?? a.task?.participants ?? [], contentTypes: a.meeting?.contentTypes ?? [],
  },
}));
export const AgendaHeaderNotifs = () => <AgendaNotifBell acts={ACT} openActivity={openActivity} />;
