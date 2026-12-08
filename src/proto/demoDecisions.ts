// ПРОТОТИП 08.12: демо-цели и УР для фильтра «Цели и УР» (в продукте — fetchObjectivesExplore + decisions, фильтр decisionIds).
// Статусы как в API: УР — draft / inProgress / paused / completed / cancelled; у УР одна цель или ни одной.
export type DemoDecision = { id: number; title: string; status: 'draft' | 'inProgress' | 'paused' | 'completed' | 'cancelled'; objectiveId: number | null };
export type DemoObjective = { id: number; title: string };

export const OBJECTIVES: DemoObjective[] = [
  { id: 1, title: 'Рост выручки на 20%' },
  { id: 2, title: 'Порядок в деньгах' },
  { id: 3, title: 'Бюджет на 2027 год' },
];

export const DECISIONS: DemoDecision[] = [
  { id: 11, title: 'Запустить отдел продаж B2B', status: 'inProgress', objectiveId: 1 },
  { id: 12, title: 'Пересмотреть прайс-лист', status: 'completed', objectiveId: 1 },
  { id: 21, title: 'Платёжный календарь на 4 недели', status: 'inProgress', objectiveId: 2 },
  { id: 22, title: 'Сократить дебиторку до 30 дней', status: 'inProgress', objectiveId: 2 },
  { id: 23, title: 'Перейти на казначейство', status: 'paused', objectiveId: 2 },
  { id: 31, title: 'Собрать бюджет продаж', status: 'draft', objectiveId: 3 },
  { id: 32, title: 'Утвердить БДДС', status: 'cancelled', objectiveId: 3 },
  { id: 41, title: 'Аудит договоров аренды', status: 'inProgress', objectiveId: null },
];

export const isClosedDecision = (d: DemoDecision) => d.status === 'completed' || d.status === 'cancelled';
export const decisionById = (id: number) => DECISIONS.find((d) => d.id === id);
export const objectiveById = (id: number | null) => OBJECTIVES.find((o) => o.id === id);

// в формате API MeetingDecision — для common.decisions
export const toMeetingDecision = (d: DemoDecision) => {
  const o = objectiveById(d.objectiveId);
  return { id: d.id, title: d.title, status: d.status, objective: o ? { id: o.id, title: o.title, status: 'inProgress' } : null };
};

// демо-раскладка: ~треть записей без УР, у части — два УР
const ROT = [21, 11, null, 22, 41, 12, null, 31, 23, 21, null, 32];
export const demoDecisionsFor = (id: number) => {
  const a = ROT[id % ROT.length];
  if (a == null) return [];
  const list = [a];
  if (id % 7 === 0) list.push(a === 22 ? 21 : 22);
  return list.map((x) => toMeetingDecision(decisionById(x)!));
};
