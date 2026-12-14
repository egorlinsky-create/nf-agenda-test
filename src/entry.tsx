// Только вымышленные данные. Компоненты — настоящие, из C:\NF (libs/personal-account/connectors/agenda/ui).
import React from 'react';
import { createRoot } from 'react-dom/client';
import { DefaultTheme } from '@finance/styles';
import { Agenda, AgendaRightPanel } from '@finance/personal-account/connectors/agenda/ui';
import { Orders, Filters } from '@finance/personal-account/connectors/common/filters/ui';
import { SearchInput } from 'C:/NF/libs/personal-account/connectors/common/filters/items/src/lib/SearchInput/SearchInput';
import { CommonHeader, CommonMenu, Body } from '@finance/personal-account/connectors/layouts/ui';
import { useStyles as useLayoutStyles } from 'C:/NF/libs/personal-account/connectors/layouts/connector/src/lib/layouts/CommonLayoutConnector/CommonLayoutConnector.styles';
import { Logo, ArrowSort, FilterAdjust } from '@finance/icons';
import { ButtonGroup, IButton } from '@finance/toolkit/button';
import cl from 'classnames';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { PathParamsContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
const router: any = { push: () => undefined, replace: () => undefined, back: () => undefined, forward: () => undefined, refresh: () => undefined, prefetch: () => undefined };
import './stand.scss';
import './proto.scss';
import './pf.scss';
import './proto/calendarNav';
import './links.scss';
import './side.scss';
import { LinksLiveScene } from './proto/LinksLive';
import { isProtoScene, ProtoContent, AgendaHeaderNotifs } from './agenda2';
import 'C:/NF/apps/finance-personal-account/public/fonts/ptrootui/ptrootui.css';

const person = (id: string, name: string, surname: string) => ({
  kratosId: id, name, surname, avatar: null, email: null, membershipType: 'employee', contract: null, daysOff: [],
});
const U = { a: person('1', 'Мария', 'Иванова'), b: person('2', 'Дмитрий', 'Орлов'), c: person('3', 'Елена', 'Быкова'), d: person('4', 'Сергей', 'Лавров') };
const iso = (d: string) => `${d}T00:00:00`;

const base = (id: number, type: 'task' | 'meeting', status: string, title: string, extra: any) => ({
  common: { id, type, status, workType: 'nf', title, customerId: 1, createdBy: U.c, createdAt: iso('2026-11-16'), ...extra.common },
  task: type === 'task' ? { responsible: extra.owner, plannedDueDate: extra.date, ...extra.task } : null,
  meeting: type === 'meeting' ? { participants: extra.people, meetingStartAt: extra.start, meetingEndAt: extra.end, contentTypes: extra.contents, ...extra.meeting } : null,
  indicators: { displayDate: extra.start ?? extra.date, displayDateEnd: extra.end ?? null, displayDateType: extra.dtype ?? 'planned', isOverdue: !!extra.overdue, overdueDays: extra.overdue ?? 0, daysLeft: extra.left ?? null, dateChangesCount: 0, checklist: extra.cl, comments: extra.unread ? { count: extra.unread, unreadCount: extra.unread } : null },
  isNew: !!extra.isNew,
  methods: {},
});

const ACTIVITIES: any[] = [
  base(1042, 'task', 'in_progress', 'Подготовить сверку дебиторской задолженности за сентябрь', { owner: U.a, date: '2026-12-02', left: 3, cl: { completed: 2, total: 5 }, unread: 2, isNew: true }),
  base(1038, 'meeting', 'planned', 'Презентация отчётности за III квартал', { people: [U.a, U.b, U.c, U.d], start: '2026-12-03T11:00:00', end: '2026-12-03T12:30:00', contents: ['reportPresentation', 'resultsReport'], left: 4 }),
  base(1031, 'task', 'planned', 'Согласовать лимиты по расходам на маркетинг', { owner: U.b, date: '2026-11-24', overdue: 8, cl: { completed: 0, total: 3 }, unread: 5 }),
  base(1027, 'meeting', 'completed', 'Разбор управленческих решений по закупкам', { people: [U.c], start: '2026-11-19T15:00:00', end: '2026-11-19T16:00:00', contents: ['resultsReport'], dtype: 'actual' }),
  base(1019, 'task', 'completed', 'Обновить справочник статей движения денег', { owner: U.d, date: '2026-11-14', dtype: 'actual', cl: { completed: 4, total: 4 } }),
  base(1011, 'task', 'cancelled', 'Подключить банк-клиент второго юрлица', { owner: U.a, date: '2026-11-09' }),
  base(1006, 'task', 'draft', 'Подготовить предложения по оптимизации налогов', { owner: U.b, date: '2026-12-07', left: 5 }),
];

const params = new URLSearchParams(location.search);
const scene = params.get('scene') ?? (import.meta.env.VITE_SCENE || 'list');
const range = { startDate: new Date(2026, 11, 2), endDate: new Date(2026, 11, 2) };

// Сортировка и фильтры в продукте — OrdersConnector/FiltersConnector (redux); здесь кнопки из того же toolkit
const sort = <Orders options={[{ text: 'По возрастанию', onClick: () => undefined }, { text: 'По убыванию', onClick: () => undefined }] as any} />;
const filters = <Filters filters={[{ name: 'activity', title: 'Деятельность' }] as any} visibilityMap={{}} onToggleFilter={() => undefined} onRemoveFilter={() => undefined} onSaveFilter={() => undefined} />;

// Сцены search / search-filled: поиск вынесен в строку управления (настоящий SearchInput из filters/items), слева от сортировки и фильтра
const withSearch = scene.startsWith('search');
const query = scene === 'search-filled' ? 'сверк' : '';
const SearchSlot = (
  <div style={{ flex: '1 1 auto', minWidth: 0 }}>
    <SearchInput searchValue={query} setSearchValue={() => undefined} placeholder="Найти по названию" />
  </div>
);
const shown = query ? ACTIVITIES.filter((a) => a.common.title.toLowerCase().includes(query)) : ACTIVITIES;

// Те же настоящие кнопки (ButtonGroup из toolkit, как в Orders/Filters), но Medium 40 под высоту поля поиска
const sortM = (
  <ButtonGroup iconLeft={<ArrowSort />} size={IButton.Size.Medium} color={IButton.Color.Secondary} isSquareButton positionX="left" isPortal ariaLabel="Сортировать"
    options={[{ text: 'По возрастанию', onClick: () => undefined }, { text: 'По убыванию', onClick: () => undefined }] as any} />
);
const filtersM = (
  <div style={{ flexGrow: 1 }}>
    <ButtonGroup iconLeft={<FilterAdjust />} size={IButton.Size.Medium} color={IButton.Color.Secondary} isSquareButton positionX="left" isPortal ariaLabel="Фильтровать"
      options={[{ text: 'Деятельность', onClick: () => undefined }] as any}>Фильтровать</ButtonGroup>
  </div>
);

const MENU = [
  { title: 'Главная', href: '/1' },
  { title: 'Пользователи и права', href: '/1/employees' },
  { title: 'Инструменты УУ', href: '/1/instruments' },
  { title: 'Отчеты', href: '/1/reports' },
  { title: 'Встречи и задачи', href: '/1/agenda', active: true, isNew: true },
  { title: 'Цели и УР', href: '/1/objectives' },
];
const noop = () => undefined;

const Content = () => (
  <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'stretch', gap: 16, width: '100%', height: '100%', minHeight: 0 }}>
    <div style={{ flex: '1 1 540px', minWidth: 540, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <Agenda activities={shown} sortComponent={withSearch ? <>{SearchSlot}{sortM}</> : sort} filtersComponent={withSearch ? filtersM : filters} onAddActivity={async () => undefined} />
    </div>
    <div style={{ flex: '0 0 424px', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <AgendaRightPanel activities={ACTIVITIES.slice(0, 3)} total={3} selectedRange={range} onRangeChange={noop} />
    </div>
  </div>
);

const Layout = () => {
  const styles = useLayoutStyles();
  return (
    <div id="frame" className={styles.root}>
      <div className={styles.header}>
        <div className={styles.headerContent}>
          <CommonHeader notification={scene === 'agenda-live' ? <AgendaHeaderNotifs /> : undefined} openMenu={noop} isVisible={false} isFixed menuTitle="ООО «Ромашка»" user={{ name: 'Алексей', surname: 'Клиентов' }} onLogout={noop} onOpenProfile={noop} />
        </div>
      </div>
      <CommonMenu isFixed isVisible={false} menu={MENU as any} fixedMainMenu={noop} visibleMainMenu={noop} logo={<Logo width={40} height={40} />} />
      <Body isFixed>{scene.startsWith('links-') ? <LinksLiveScene registry={scene === 'links-objectives' ? 'objectives' : 'decisions'} /> : isProtoScene(scene) ? <ProtoContent scene={scene} /> : <Content />}</Body>
    </div>
  );
};

const App = () => (
  <DefaultTheme>
    <AppRouterContext.Provider value={router}>
      <PathParamsContext.Provider value={{ customerId: '1' }}><Layout /></PathParamsContext.Provider>
    </AppRouterContext.Provider>
  </DefaultTheme>
);

createRoot(document.getElementById('root')!).render(<App />);
if (!import.meta.env.VITE_SCENE) document.title = `ready:${scene}`;
// uxlab: режим тестирования включается параметром ?t=<исследование>; без него модуль не загружается
if (params.has('t')) void import('./uxlab').then((m) => m.boot());
