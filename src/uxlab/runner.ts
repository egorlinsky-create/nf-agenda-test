// uxlab: виджет заданий поверх прототипа. Без зависимостей, чтобы подключаться к любому прототипу ЛК.
import type { Outcome, Session, Study, Task, TaskResult } from './types';
import { matches, orderFor, tasksFor } from './study';
import { fetchRemote, loadLocal, mergeSessions, pushRemote, saveLocal, exportJson } from './store';
import { startRecorder, startReplay } from './recorder';
import { RUNNER_CSS } from './runner-css';

type Kid = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, unknown> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c != null && c !== false) el.append(c);
  return el;
}

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
const mmss = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const screenKey = (s: Record<string, unknown> | undefined) => (s ? [s.view, s.panelOpen ? 'panel' : '', s.chip ?? '', s.periodMenu ? 'period' : ''].filter(Boolean).join('|') : '');

// Засчитывается первое завершённое прохождение задания: повторное искажено тем, что участник уже знает ответ
export function countedResults(sessions: Session[], practice = false): Map<string, TaskResult> {
  const out = new Map<string, TaskResult>();
  for (const s of sessions) {
    if (!!s.practice !== practice) continue;
    for (const r of s.tasks) if (r.outcome && r.outcome !== 'aborted' && r.seq != null && !out.has(r.task)) out.set(r.task, r);
  }
  return out;
}

function anonId(study: string): string {
  const k = `uxlab:anon:${study}`;
  try { const v = localStorage.getItem(k); if (v) return v; const n = `anon-${Math.random().toString(36).slice(2, 8)}`; localStorage.setItem(k, n); return n; } catch { return `anon-${Math.random().toString(36).slice(2, 8)}`; }
}

export async function runStudy(study: Study, params: URLSearchParams): Promise<void> {
  const pid = params.get('p') || anonId(study.id);
  const variant = params.get('vr') || (params.get('v') === 'period' ? 'B' : 'A');
  const mod = params.get('mod') === '1';
  const practice = params.get('pr') === '1';
  const all = tasksFor(study, variant);
  const byId = new Map(all.map((t) => [t.id, t] as const));
  const order = orderFor(study, variant, pid);

  document.head.append(h('style', {}, RUNNER_CSS));
  const backdrop = h('div', { class: 'uxl-backdrop' });
  const card = h('div', { class: 'uxl-card', role: 'dialog', 'aria-live': 'polite' });
  const root = h('div', { class: 'uxl-root' }, backdrop, card);
  document.body.append(root);
  const show = (...kids: Kid[]) => { card.replaceChildren(...kids.filter(Boolean) as Node[]); };
  const dim = (on: boolean) => backdrop.classList.toggle('on', on);

  // ---------- прошлые попытки: браузер + сборщик ----------
  show(h('p', { class: 'uxl-muted' }, 'Загружаем задания…'));
  dim(true);
  let sessions = loadLocal(study.id, pid);
  if (study.collector) {
    try {
      const remote = await Promise.race([
        fetchRemote(study.collector, { op: 'sessions', study: study.id, pid }),
        new Promise<Session[]>((_, rej) => setTimeout(() => rej(new Error('timeout')), 6000)),
      ]);
      sessions = mergeSessions(sessions, remote);
    } catch { /* сборщик недоступен — продолжаем по данным браузера */ }
  }
  const done = countedResults(sessions, practice);
  const remaining = order.filter((id) => !done.has(id));
  const finished = sessions.some((s) => s.end === 'done' && !!s.practice === practice);

  // ---------- текущая попытка ----------
  const t0 = performance.now();
  const now = () => Math.round(performance.now() - t0);
  const session: Session = {
    id: uid(), study: study.id, version: study.version, pid, variant, startedAt: new Date().toISOString(),
    build: (document.querySelector('script[type=module][src]') as HTMLScriptElement | null)?.src.split('/').pop() ?? '',
    ua: navigator.userAgent, vw: window.innerWidth, vh: window.innerHeight, mod, practice, order, tasks: [], events: [],
  };
  let seqNo = 0;
  let lastState = (window as any).__uxState as Record<string, unknown> | undefined;
  let lastStateJson = '';
  let cur: TaskResult | null = null;
  let curTask: Task | null = null;
  let recording = false;
  let saveT = 0; let pushT = 0;

  const persist = () => {
    clearTimeout(saveT); saveT = window.setTimeout(() => {
      const list = mergeSessions(loadLocal(study.id, pid).filter((s) => s.id !== session.id), [session]);
      saveLocal(study.id, pid, list);
    }, 800);
    if (study.collector) { clearTimeout(pushT); pushT = window.setTimeout(() => pushRemote(study.collector!, { op: 'session', session }), 4000); }
  };
  const ev = (k: string, d?: unknown) => {
    if (!recording) return;
    session.events.push({ s: seqNo++, t: now(), k, d });
    persist();
  };

  const onState = (e: Event) => {
    lastState = (e as CustomEvent).detail;
    const j = JSON.stringify(lastState);
    if (j === lastStateJson) return;
    lastStateJson = j;
    ev('state', lastState);
    if (cur && !cur.end && curTask?.success && matches(lastState, curTask.success)) autoSuccess();
  };
  window.addEventListener('ux:state', onState);

  let stopRec: (() => void) | null = null;
  let stopReplay: (() => void) | null = null;
  let rrChunk = 0;
  const startRecording = async () => {
    if (recording) return;
    recording = true;
    sessions = [...sessions, session];
    ev('start', { pid, variant, order, remaining, vw: session.vw, vh: session.vh });
    if (lastState) ev('state', lastState);
    stopRec = startRecorder((r) => {
      if (r.k === 'click') {
        const d = r.d as Record<string, unknown>;
        d.scr = screenKey(lastState);
        if (cur && !cur.end) { cur.clicks++; if (d.miss) cur.miss++; d.task = cur.task; }
      }
      if (r.k === 'rage' && cur && !cur.end) cur.rage++;
      ev(r.k, r.d);
    }, { ignore: '.uxl-root' });
    if (study.replay && study.collector) {
      try { stopReplay = await startReplay((events) => pushRemote(study.collector!, { op: 'rr', study: study.id, pid, session: session.id, n: rrChunk++, events }), 'uxl-root'); } catch { /* CDN недоступен — без повтора */ }
    }
  };

  const endSession = (why: 'done' | 'left' | 'restart', beacon = false) => {
    if (!recording) return;
    if (cur && !cur.end) { cur.end = now(); cur.outcome = 'aborted'; }
    session.end = session.end === 'done' ? 'done' : why;
    session.endedAt = new Date().toISOString();
    ev('end', { why: session.end });
    clearTimeout(saveT);
    saveLocal(study.id, pid, mergeSessions(loadLocal(study.id, pid).filter((s) => s.id !== session.id), [session]));
    if (study.collector) { clearTimeout(pushT); pushRemote(study.collector, { op: 'session', session }, beacon); }
  };
  window.addEventListener('pagehide', () => { stopReplay?.(); endSession('left', true); });

  // ---------- заметки модератора: N — заметка, P — проблема, Q — цитата ----------
  if (mod) {
    document.addEventListener('keydown', (e) => {
      const tg = e.target as HTMLElement | null;
      if (tg?.closest?.('input,textarea,[contenteditable=true],.uxl-note') || e.ctrlKey || e.metaKey || e.altKey) return;
      const type = ({ n: 'note', p: 'problem', q: 'quote' } as Record<string, string>)[e.key.toLowerCase()];
      if (!type) return;
      e.preventDefault();
      noteBox(type);
    });
  }
  function noteBox(type: string) {
    const label = ({ note: 'Заметка', problem: 'Проблема', quote: 'Цитата' } as Record<string, string>)[type];
    const input = h('input', { class: 'uxl-input', placeholder: `${label} — Enter сохранить, Esc отмена` });
    const box = h('div', { class: 'uxl-note' }, input);
    root.append(box);
    input.focus();
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && input.value.trim()) { ev('note', { type, text: input.value.trim(), task: cur?.task ?? null }); box.remove(); }
      if (e.key === 'Escape') box.remove();
      e.stopPropagation();
    });
  }

  // ---------- экраны ----------
  const head = (i: number, n: number) => h('div', { class: 'uxl-head' }, h('span', {}, `Задание ${i} из ${n}`), mod ? h('span', { class: 'uxl-rec' }, practice ? 'практика' : 'запись') : null);
  const btn = (label: string, on: () => void, kind: 'primary' | 'secondary' | 'link' = 'primary', disabled = false) => h('button', { type: 'button', class: `uxl-btn uxl-${kind}`, onclick: on, disabled }, label);

  if (finished) {
    dim(false);
    show(h('p', { class: 'uxl-title' }, 'Тест уже пройден, спасибо!'), h('p', { class: 'uxl-muted' }, 'Можно свободно посмотреть прототип — действия больше не записываются.'), btn('Закрыть', () => root.remove(), 'secondary'));
    return;
  }

  let queue: string[] = remaining;
  const total = order.length;
  const posOf = (id: string) => order.indexOf(id) + 1;

  function intro() {
    const resumed = remaining.length < order.length;
    show(
      h('p', { class: 'uxl-title' }, study.title),
      h('p', {}, study.intro),
      resumed ? h('p', { class: 'uxl-muted' }, `Вы уже выполнили ${order.length - remaining.length} из ${order.length} заданий.`) : null,
      h('div', { class: 'uxl-row' },
        btn(resumed ? `Продолжить с задания ${posOf(remaining[0])}` : 'Начать', () => { queue = remaining; void startRecording().then(nextTask); }),
        resumed ? btn('Начать заново', () => { queue = order; void startRecording().then(nextTask); }, 'secondary') : null),
    );
  }

  function nextTask() {
    const id = queue[0];
    if (!id) { postSurvey(); return; }
    const task = byId.get(id)!;
    dim(true);
    show(head(posOf(id), total), h('p', { class: 'uxl-task' }, task.text), h('div', { class: 'uxl-row' }, btn('Начать задание', () => runTask(task))));
  }

  let tick = 0;
  function runTask(task: Task) {
    window.dispatchEvent(new CustomEvent('ux:reset', { detail: task.start ?? {} }));
    curTask = task;
    cur = { task: task.id, attempt: session.id, start: now(), clicks: 0, miss: 0, rage: 0 };
    session.tasks.push(cur);
    ev('task', { id: task.id, phase: 'start' });
    dim(false);
    const timer = h('span', { class: 'uxl-timer' }, '00:00');
    const body = h('div', { class: 'uxl-body' }, h('p', { class: 'uxl-task' }, task.text), h('div', { class: 'uxl-row' }, btn('Готово', () => finish(task.success ? (matches(lastState, task.success) ? 'success' : 'fail') : 'success')), btn('Не получается', () => finish('giveup'), 'secondary')));
    const toggle = btn('Свернуть', () => { const c = card.classList.toggle('uxl-min'); toggle.textContent = c ? 'Развернуть' : 'Свернуть'; }, 'link');
    show(h('div', { class: 'uxl-head' }, h('span', {}, `Задание ${posOf(task.id)} из ${total}`), timer, toggle), body);
    const startedAt = performance.now();
    clearInterval(tick);
    tick = window.setInterval(() => {
      const ms = performance.now() - startedAt;
      timer.textContent = mmss(ms);
      if (task.limitSec && ms > task.limitSec * 1000) finish('timeout');
    }, 500);
  }

  let autoT = 0;
  function autoSuccess() {
    clearTimeout(autoT);
    autoT = window.setTimeout(() => { if (cur && !cur.end && curTask?.success && matches(lastState, curTask.success)) finish('success'); }, 700);
  }

  function finish(outcome: Outcome) {
    if (!cur || cur.end) return;
    clearInterval(tick); clearTimeout(autoT);
    card.classList.remove('uxl-min');
    cur.end = now(); cur.outcome = outcome;
    ev('task', { id: cur.task, phase: 'end', outcome, ms: cur.end - cur.start });
    persist();
    const task = curTask!;
    dim(true);
    const lead = outcome === 'success' && task.success ? 'Задание выполнено.' : outcome === 'timeout' ? 'Время на задание вышло — это нормально, переходим дальше.' : null;
    // вопрос о найденном имеет смысл, только если участник дошёл до конца (не сдался и не упёрся в лимит)
    if (task.ask && outcome !== 'giveup' && outcome !== 'timeout') askView(task, lead); else seqView(lead);
  }

  function askView(task: Task, lead: string | null) {
    const a = task.ask!;
    let answer = '';
    const next = btn('Дальше', () => {
      cur!.answer = answer;
      if (a.correct) { cur!.correct = answer === a.correct; if (!task.success && cur!.outcome === 'success') cur!.outcome = cur!.correct ? 'success' : 'fail'; }
      ev('answer', { id: task.id, answer, correct: cur!.correct });
      seqView(lead);
    }, 'primary', true);
    const field = a.options
      ? h('div', { class: 'uxl-options' }, ...a.options.map((o) => h('label', { class: 'uxl-option' }, h('input', { type: 'radio', name: 'uxl-ask', onchange: () => { answer = o; next.disabled = false; } }), o)))
      : h('textarea', { class: 'uxl-input', rows: 3, oninput: (e: Event) => { answer = (e.target as HTMLTextAreaElement).value.trim(); next.disabled = !answer; } });
    show(lead ? h('p', { class: 'uxl-muted' }, lead) : null, h('p', { class: 'uxl-title' }, a.q), field, h('div', { class: 'uxl-row' }, next));
  }

  function scale(q: string, lo: string, hi: string, onPick: (v: number) => void) {
    const row = h('div', { class: 'uxl-scale' }, ...[1, 2, 3, 4, 5, 6, 7].map((v) => btn(String(v), () => onPick(v), 'secondary')));
    return h('div', {}, h('p', { class: 'uxl-title' }, q), row, h('div', { class: 'uxl-scale-ends' }, h('span', {}, lo), h('span', {}, hi)));
  }

  function seqView(lead: string | null) {
    show(lead ? h('p', { class: 'uxl-muted' }, lead) : null, scale('Насколько легко или сложно было выполнить задание?', 'Очень сложно', 'Очень легко', (v) => {
      cur!.seq = v;
      ev('seq', { id: cur!.task, v });
      persist();
      cur = null; curTask = null;
      queue = queue.slice(1);
      nextTask();
    }));
  }

  function postSurvey() {
    if (study.post === 'none') { complete(); return; }
    const items: [string, string][] = [['umux1', 'Возможности этого экрана соответствуют моим задачам'], ['umux2', 'Этим экраном легко пользоваться']];
    const answers: Record<string, number> = {};
    const step = (i: number) => {
      if (i >= items.length) { session.post = answers; ev('post', answers); complete(); return; }
      show(h('p', { class: 'uxl-muted' }, `Последние вопросы: ${i + 1} из ${items.length}`), scale(items[i][1], 'Совсем не согласен', 'Полностью согласен', (v) => { answers[items[i][0]] = v; step(i + 1); }));
    };
    step(0);
  }

  function complete() {
    session.end = 'done';
    endSession('done');
    stopRec?.(); stopReplay?.();
    recording = false;
    dim(false);
    show(
      h('p', { class: 'uxl-title' }, 'Спасибо! Тест завершён.'),
      h('p', { class: 'uxl-muted' }, 'Ваши ответы сохранены. Окно можно закрыть.'),
      h('div', { class: 'uxl-row' },
        mod || !study.collector ? btn('Скачать результаты', () => exportJson(`uxlab-${study.id}-${pid}.json`, mergeSessions(loadLocal(study.id, pid), [session])), 'secondary') : null,
        btn('Закрыть', () => root.remove(), 'link')),
    );
  }

  intro();
}
