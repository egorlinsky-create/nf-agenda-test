// ПРОТОТИП (08.12): группы списка для версии «Период» — «Просрочено», дни периода, «Без срока».
import type React from 'react';
// Версия с периодом кладёт сюда группы, список (AgendaListProto) рисует заголовки. В версии A групп нет (null) — список как раньше.
import { useEffect, useState } from 'react';

export type AgendaGroup = {
  key: string;
  title: string;          // «Просрочено», «Вт, 10 ноября»
  badge?: string;         // «Сегодня»
  note?: string;          // серым после заголовка: «срок прошёл до 9 ноября»
  info?: string;          // подсказка «i»: почему записи в этой группе
  tone?: 'negative';
  ids: (string | number)[];
  collapsed?: boolean;
  collapsible?: boolean;
  plain?: boolean;        // v35: без заголовка — основной список
  divider?: string;       // v52: строка-разделитель перед записями (сортировка)
};

let current: AgendaGroup[] | null = null;
const EVT = 'proto:agenda-groups';

export const setAgendaGroups = (next: AgendaGroup[] | null) => {
  current = next;
  window.dispatchEvent(new Event(EVT));
};
export const toggleAgendaGroup = (key: string) => window.dispatchEvent(new CustomEvent('proto:agenda-group-toggle', { detail: key }));

export const useAgendaGroups = () => {
  const [g, setG] = useState(current);
  useEffect(() => {
    const on = () => setG(current);
    on();
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  return g;
};

// v42 (09.12): «Найдено: N» — под строкой создания, первой строкой списка (как сверстал фронт). В версии A null — не рисуется.
let foundN: number | null = null;
const FOUND_EVT = 'proto:agenda-found';
export const setAgendaFound = (n: number | null) => { foundN = n; window.dispatchEvent(new Event(FOUND_EVT)); };
export const useAgendaFound = () => {
  const [n, setN] = useState<number | null>(foundN);
  useEffect(() => {
    const on = () => setN(foundN);
    on();
    window.addEventListener(FOUND_EVT, on);
    return () => window.removeEventListener(FOUND_EVT, on);
  }, []);
  return n;
};

// v31 (08.12): заглушка «Ничего не нашлось» рисуется в самом списке — под блоком создания, а не в тулбаре
let emptyNode: React.ReactNode = null;
const EMPTY_EVT = 'proto:agenda-empty';
export const setAgendaEmpty = (node: React.ReactNode) => { emptyNode = node; window.dispatchEvent(new Event(EMPTY_EVT)); };
export const useAgendaEmpty = () => {
  const [n, setN] = useState<React.ReactNode>(emptyNode);
  useEffect(() => {
    const on = () => setN(emptyNode);
    on();
    window.addEventListener(EMPTY_EVT, on);
    return () => window.removeEventListener(EMPTY_EVT, on);
  }, []);
  return n;
};

// v32 (08.12): связи в списке — версия с периодом кладёт сюда все записи (с правками), карточка берёт по id связанные.
// В версии A индекса нет (null) — счётчик связей не рисуется.
let linkIndex: Map<number, any> | null = null;
const LINKS_EVT = 'proto:agenda-links';
export const setAgendaIndex = (all: any[] | null) => {
  linkIndex = all ? new Map(all.map((a) => [Number(a.common.id), a])) : null;
  window.dispatchEvent(new Event(LINKS_EVT));
};
// ID подзадачи — «ID родителя / ID подзадачи», с пробелами вокруг «/», чтобы номера читались по отдельности
export const showId = (a: any) => (a.common.parentId ? `${a.common.parentId} / ${a.common.id}` : String(a.common.id));
// цепочка родителей задачи (для запрета циклов); повтор в цепочке обрывает обход
export const ancestorsOf = (index: Map<number, any>, id: number) => {
  const out: number[] = [];
  let p = Number(index.get(id)?.common.parentId ?? 0);
  while (p && p !== id && !out.includes(p)) { out.push(p); p = Number(index.get(p)?.common.parentId ?? 0); }
  return out;
};

export const useAgendaIndex = () => {
  const [m, setM] = useState(linkIndex);
  useEffect(() => {
    const on = () => setM(linkIndex);
    on();
    window.addEventListener(LINKS_EVT, on);
    return () => window.removeEventListener(LINKS_EVT, on);
  }, []);
  return m;
};
