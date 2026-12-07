// uxlab: хранение. Всегда пишем в браузер участника (страховка от обрывов), а если в исследовании указан сборщик —
// отправляем туда снимок сессии целиком. Снимок перезаписывается, поэтому повторная отправка ничего не дублирует.
import type { Session } from './types';

const key = (study: string, pid: string) => `uxlab:${study}:${pid}`;

export function loadLocal(study: string, pid: string): Session[] {
  try { return JSON.parse(localStorage.getItem(key(study, pid)) ?? '[]') as Session[]; } catch { return []; }
}

export function saveLocal(study: string, pid: string, sessions: Session[]): void {
  try { localStorage.setItem(key(study, pid), JSON.stringify(sessions)); } catch { /* память браузера заполнена — останется сборщик */ }
}

// Все сессии всех участников в этом браузере — для админки в режиме «локально»
export function loadAllLocal(study: string): Session[] {
  const out: Session[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i) ?? '';
    if (k.startsWith(`uxlab:${study}:`)) out.push(...loadLocal(study, k.split(':')[2]));
  }
  return out;
}

// Склейка: одна и та же сессия могла прийти и из браузера, и со сборщика — берём более полную копию
export function mergeSessions(...lists: Session[][]): Session[] {
  const by = new Map<string, Session>();
  for (const s of lists.flat()) {
    const prev = by.get(s.id);
    if (!prev || s.events.length > prev.events.length || (s.endedAt && !prev.endedAt)) by.set(s.id, s);
  }
  return [...by.values()].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

// ---------- сборщик: веб-приложение Google Apps Script (см. uxlab/collector/apps-script.gs) ----------

export async function fetchRemote(collector: string, params: Record<string, string>): Promise<Session[]> {
  const q = new URLSearchParams(params).toString();
  const r = await fetch(`${collector}?${q}`, { method: 'GET', redirect: 'follow' });
  if (!r.ok) throw new Error(`Сборщик ответил ${r.status}`);
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return (j.sessions ?? []) as Session[];
}

export function pushRemote(collector: string, body: unknown, beacon = false): void {
  const data = JSON.stringify(body);
  // text/plain — без предварительного CORS-запроса, который Apps Script не обрабатывает
  if (beacon && navigator.sendBeacon) { navigator.sendBeacon(collector, new Blob([data], { type: 'text/plain' })); return; }
  fetch(collector, { method: 'POST', mode: 'no-cors', body: data, headers: { 'Content-Type': 'text/plain' }, keepalive: data.length < 60000 }).catch(() => undefined);
}

export function exportJson(name: string, data: unknown): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
