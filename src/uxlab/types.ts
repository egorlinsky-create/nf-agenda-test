// uxlab: исследование как данные. Один файл исследования описывает задания, варианты и пороги.

// Условие на состояние экрана. Массив — точное совпадение набора (порядок не важен), примитив — равенство,
// { $includes: [...] } — набор содержит все значения, { $not: v } — не равно.
export type Match = Record<string, unknown>;

export type Ask = { q: string; options?: string[]; correct?: string };

export type Task = {
  id: string;
  text: string;
  hypothesis?: string[];
  variants?: string[];          // только для этих вариантов; по умолчанию для всех
  start?: Record<string, unknown>; // стартовое состояние экрана (уходит в событие ux:reset)
  success?: Match;              // автозавершение; без условия — участник жмёт «Готово»
  ask?: Ask;                    // вопрос после задания (контроль понимания)
  limitSec?: number;
  golden?: string[];            // ожидаемый путь по ux-id, для отчёта и смоук-теста
};

export type Study = {
  id: string;
  title: string;
  version: string;
  intro: string;
  base: string;                 // параметры адреса прототипа, общие для всех
  variants: Record<string, { label: string; query: string }>;
  tasks: Task[];
  post: 'umux' | 'sus' | 'none';
  collector?: string;           // адрес сборщика (Google Apps Script); пусто — только в браузере
  replay?: boolean;             // запись повтора сессии (rrweb), только со сборщиком
  thresholds: { success: number; seq: number };
};

export type Outcome = 'success' | 'fail' | 'giveup' | 'timeout' | 'aborted';

export type TaskResult = {
  task: string;
  attempt: string;              // id сессии, в которой выполнялось
  start: number;                // мс от начала сессии
  end?: number;
  outcome?: Outcome;
  seq?: number;                 // 1–7
  answer?: string;
  correct?: boolean;
  clicks: number;
  miss: number;
  rage: number;
};

// k: click | state | task | seq | note | idle | rage | nav | end
export type Ev = { s: number; t: number; k: string; d?: unknown };

export type Session = {
  id: string;
  study: string;
  version: string;
  pid: string;
  variant: string;
  startedAt: string;
  endedAt?: string;
  end?: 'done' | 'left' | 'restart';
  build: string;                // файл сборки прототипа — чтобы различать версии между раундами
  ua: string;
  vw: number;
  vh: number;
  mod: boolean;
  practice: boolean;
  order: string[];
  tasks: TaskResult[];
  post?: Record<string, number>;
  events: Ev[];
};
