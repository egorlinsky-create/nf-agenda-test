// ПРОТОТИП (08.12): группы списка для версии «Период» — «Просрочено», дни периода, «Без срока».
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
