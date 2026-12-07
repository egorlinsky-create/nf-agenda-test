// ПРОТОТИП: вид списка «Карточки / Таблица», общий для переключателя в строке и самого списка
import { useEffect, useState } from 'react';

export type AgendaView = 'cards' | 'table';
const KEY = 'nf-proto-agenda-view';
const read = (): AgendaView => { try { return localStorage.getItem(KEY) === 'table' ? 'table' : 'cards'; } catch { return 'cards'; } };
let current = read();

export const useAgendaView = () => {
  const [view, setView] = useState(current);
  useEffect(() => {
    const on = () => setView(current);
    window.addEventListener('proto:agenda-view', on);
    return () => window.removeEventListener('proto:agenda-view', on);
  }, []);
  const change = (next: AgendaView) => {
    current = next;
    try { localStorage.setItem(KEY, next); } catch { /* без памяти вида */ }
    window.dispatchEvent(new Event('proto:agenda-view'));
  };
  return [view, change] as const;
};
