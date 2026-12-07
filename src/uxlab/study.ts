// uxlab: проверка условий заданий и порядок заданий для участника.
import type { Match, Study, Task } from './types';

const sameSet = (a: unknown[], b: unknown[]) => a.length === b.length && [...a].map(String).sort().join('\u0001') === [...b].map(String).sort().join('\u0001');

export function matches(state: Record<string, unknown> | undefined, m: Match | undefined): boolean {
  if (!state || !m) return false;
  return Object.entries(m).every(([k, want]) => {
    const have = state[k];
    if (Array.isArray(want)) return Array.isArray(have) && sameSet(have, want);
    if (want && typeof want === 'object') {
      const o = want as Record<string, unknown>;
      if ('$includes' in o) return Array.isArray(have) && (o.$includes as unknown[]).every((v) => have.map(String).includes(String(v)));
      if ('$not' in o) return have !== o.$not;
      return false;
    }
    return have === want;
  });
}

// Номер участника из кода: P07-k3x9 → 7
export const pidNumber = (pid: string) => Number(/\d+/.exec(pid)?.[0] ?? 1);

export const tasksFor = (study: Study, variant: string): Task[] => study.tasks.filter((t) => !t.variants || t.variants.includes(variant));

// Сбалансированный латинский квадрат: каждое задание на каждой позиции и после каждого другого одинаково часто
export function orderFor(study: Study, variant: string, pid: string): string[] {
  const ids = tasksFor(study, variant).map((t) => t.id);
  const n = ids.length;
  const row = (pidNumber(pid) - 1) % n;
  const seq: number[] = [];
  for (let i = 0, j = 0, h = n - 1; i < n; i++) seq.push(i === 0 ? 0 : i % 2 ? ++j : h--);
  const out = seq.map((x) => ids[(x + row) % n]);
  return n % 2 && Math.floor((pidNumber(pid) - 1) / n) % 2 ? out.reverse() : out;
}

export const studyUrl = (study: Study, origin: string, pid: string, variant: string, mod = false) => {
  const q = new URLSearchParams(study.base);
  new URLSearchParams(study.variants[variant]?.query ?? '').forEach((v, k) => q.set(k, v));
  q.set('t', study.id);
  q.set('p', pid);
  q.set('vr', variant);
  if (mod) q.set('mod', '1');
  return `${origin}?${q.toString()}`;
};
