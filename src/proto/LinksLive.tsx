// ПРОТОТИП 03.11: колонка «Связанные встречи и задачи» в реестрах УР и целей бизнеса — выпадающий список связей.
// Настоящие компоненты НФ: Tag (тип и статус как в «Плане встреч и задач»), UserLogo. Таблица — упрощённая подложка для контекста.
// Отличия от текущей реализации (ColumnDecisionInfo): без повтора «УР: …» в реестре УР, статус и срок у каждого пункта,
// просроченные сверху, завершённые отдельно и приглушены, пункт открывает карточку, внизу переход в план с фильтром.
import React, { useEffect, useRef, useState } from 'react';
import cl from 'classnames';
import { useTranslation } from 'react-i18next';
import { Tag, TagColor } from '@finance/toolkit/tag';
import { InfoTooltip } from '@finance/toolkit/info-tooltip';
import { getActivityStatusMeta } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/constants/activityMeta';

type Act = {
  id: number; type: 'task' | 'meeting'; status: string; title: string;
  date: string; time?: string; overdueDays?: number; who: { name: string; surname: string }; decision?: string;
};
const P = (name: string, surname: string) => ({ name, surname });
const UR1 = 'Пересмотреть условия работы с поставщиками и сократить расходы на закупки в следующем квартале';
const UR2 = 'Лимитирование МЗ для выполнения плана по выручке';

const ACTS: Act[] = [
  { id: 1201, type: 'meeting', status: 'planned', title: 'Обсуждение результатов месяца', date: '12.11.2026', time: '11:00–12:00', who: P('Мария', 'Иванова'), decision: UR1 },
  { id: 1202, type: 'task', status: 'in_progress', title: 'Подготовить финансовую модель с несколькими сценариями изменения закупочных цен и отсрочек платежей', date: '15.11.2026', who: P('Дмитрий', 'Орлов'), decision: UR1 },
  { id: 1203, type: 'meeting', status: 'planned', title: 'Встреча с руководителями отделов закупок и продаж для согласования плана оптимизации затрат', date: '18.11.2026', time: '15:00–16:30', who: P('Елена', 'Быкова'), decision: UR1 },
  { id: 1204, type: 'task', status: 'in_progress', title: 'Собрать условия текущих договоров с поставщиками', date: '31.10.2026', overdueDays: 3, who: P('Алексей', 'Клиентов'), decision: UR1 },
  { id: 1205, type: 'task', status: 'completed', title: 'Сверить закупочные цены с рынком', date: '20.10.2026', who: P('Мария', 'Иванова'), decision: UR2 },
  { id: 1206, type: 'meeting', status: 'completed', title: 'Стартовая встреча по закупкам', date: '10.10.2026', time: '10:00–11:00', who: P('Елена', 'Быкова'), decision: UR2 },
];
const isDone = (a: Act) => a.status === 'completed' || a.status === 'cancelled';
const parse = (s: string) => { const [d, m, y] = s.split('.').map(Number); return new Date(y, m - 1, d).getTime(); };
// просроченные → активные по ближайшей дате → завершённые
const sortActs = (l: Act[]) => [...l].sort((a, b) => (Number(isDone(a)) - Number(isDone(b))) || ((b.overdueDays ?? 0) - (a.overdueDays ?? 0)) || (parse(a.date) - parse(b.date)));

const Item = ({ a, withType }: { a: Act; withType: boolean }) => {
  const { t } = useTranslation();
  const status = getActivityStatusMeta(a.status, t, a.type);
  const short = a.date.slice(0, 5);
  const when = a.type === 'meeting' ? `${short}, ${a.time?.slice(0, 5)}` : `до ${short}`;
  const hint = `${status.label}${a.overdueDays ? ` · просрочена на ${a.overdueDays} дн.` : ''} · ${a.who.surname} ${a.who.name[0]}.`;
  return (
    // одна строка: статус точкой, название в одну строку, справа один атрибут — дата
    <button type="button" className={cl('lk-row', { 'is-done': isDone(a), 'is-overdue': !!a.overdueDays })}>
      <InfoTooltip
        info={hint}
        content={<span className="lk-dot" style={{ background: a.overdueDays ? '#EF4444' : STATUS_DOT[a.status] }} aria-label={hint} />}
      />
      <span className="lk-name">{a.title}</span>
      <span className="lk-when">{withType ? `${typeWord[a.type]}, ${when}` : when}</span>
    </button>
  );
};
const typeWord: Record<Act['type'], string> = { task: 'задача', meeting: 'встреча' };
const STATUS_DOT: Record<string, string> = { draft: '#CBD5E1', planned: '#F59E0B', in_progress: '#4B50D8', completed: '#10B981', cancelled: '#94A3B8' };

// Группировка — вместо плашки типа у каждого пункта. В реестре УР — по типу, в реестре целей — по УР (тип словом в дате).
const Popover = ({ acts, groupByDecision }: { acts: Act[]; groupByDecision: boolean }) => {
  const overdue = acts.filter((a) => a.overdueDays).length;
  const groups = groupByDecision
    ? [...new Set(acts.map((a) => a.decision as string))].map((d) => ({ title: d, list: sortActs(acts.filter((a) => a.decision === d)) }))
    : (['task', 'meeting'] as const).map((tp) => ({ title: tp === 'task' ? 'Задачи' : 'Встречи', list: sortActs(acts.filter((a) => a.type === tp)) })).filter((g) => g.list.length);
  return (
    <div className="lk-pop" role="dialog" aria-label="Связанные встречи и задачи">
      <div className="lk-list">
        {groups.map((g) => (
          <div key={g.title} className="lk-group">
            <div className="lk-group-title">
              <span className="lk-group-name">{g.title}</span>
              <span className="lk-group-n">{g.list.length}</span>
            </div>
            {g.list.map((a) => <Item key={a.id} a={a} withType={groupByDecision} />)}
          </div>
        ))}
      </div>
      <div className="lk-foot">
        <a className="lk-link" href="#plan">Все в «Плане встреч и задач»</a>
        {overdue > 0 && <span className="lk-foot-overdue">{`Просрочено: ${overdue}`}</span>}
      </div>
    </div>
  );
};

const ROWS = [
  ['ООО «ЭВЕРЕСТ»', 'Собирать данные о планируемых закупках', 'Точность планирования выручки', 'В работе', '1', '3 г 5 мес'],
  ['ООО «Рога и копыта»', UR1, 'Точность планирования выручки', 'В работе', '6', '9 дней'],
  ['ООО «ЭВЕРЕСТ22»', 'Лимитирование МЗ для выполнения плана', 'Точность планирования выручки', 'Черновик', '—', '1 месяц'],
  ['ИП Соколовский С.С.', 'Выручка по Электро и монтажу', 'Рост маржинальности', 'Готово', '2', '4 мес'],
];

export const LinksLiveScene = ({ registry }: { registry: 'decisions' | 'objectives' }) => {
  const [open, setOpen] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, []);
  const cols = registry === 'decisions'
    ? ['Клиент', 'Управленческое решение', 'Связанные цели бизнеса', 'Статус УР', 'Связанные встречи и задачи', 'LT клиента']
    : ['Клиент', 'Цель бизнеса', 'Связанные УР', 'Статус цели', 'Связанные встречи и задачи', 'Срок цели'];
  return (
    <div className="lk-stage">
      <div className="lk-caption">{registry === 'decisions' ? 'Реестр управленческих решений' : 'Реестр целей бизнеса'}</div>
      <div className="lk-table" role="table">
        <div className="lk-tr lk-th" role="row">{cols.map((c) => <div key={c} className="lk-td" role="columnheader">{c}</div>)}</div>
        {ROWS.map((r, i) => (
          <div key={i} className="lk-tr" role="row">
            <div className="lk-td">{r[0]}</div>
            <div className="lk-td lk-clip">{registry === 'decisions' ? r[1] : r[2]}</div>
            <div className="lk-td lk-clip">{registry === 'decisions' ? r[2] : (i === 1 ? '2' : '1')}</div>
            <div className="lk-td"><Tag color={TagColor.Primary} stroke size="small" classNames="lk-tag-inline">{r[3]}</Tag></div>
            <div className="lk-td" ref={i === 1 ? ref : undefined}>
              {r[4] === '—' ? <span className="lk-mdash">—</span> : (
                <button type="button" className={cl('lk-count', { on: i === 1 && open })} onClick={() => i === 1 && setOpen((v) => !v)}>{r[4]}</button>
              )}
              {i === 1 && open && <Popover acts={ACTS} groupByDecision={registry === 'objectives'} />}
            </div>
            <div className="lk-td">{r[5]}</div>
          </div>
        ))}
      </div>
    </div>
  );
};
