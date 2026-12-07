// uxlab: запись кликов, промахов, «злых» кликов, бездействия и изменений состояния экрана.
// Повтор сессии (rrweb) подгружается с CDN только если включён в исследовании и есть сборщик.

export type RecEvent = { k: string; d?: unknown };

const INTERACTIVE = 'button,a[href],input,select,textarea,label,summary,[role=button],[role=option],[role=tab],[role=checkbox],[role=radio],[role=switch],[role=menuitem],[role=menuitemradio],[role=combobox],[contenteditable=true],[tabindex]:not([tabindex="-1"])';
const OWN_CLASS = /^(pf|pt|proto|nf|ag)-[a-z0-9-]+$/i;

const shortText = (el: Element) => (el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder') || (el as HTMLElement).innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40);

// Устойчивое имя элемента: data-ux → роль/тег + свой класс + подпись. Хеш-классы JSS не используем — они меняются от сборки к сборке.
export function uxId(target: Element | null): string {
  const marked = target?.closest('[data-ux]');
  if (marked) return (marked as HTMLElement).dataset.ux as string;
  const el = target?.closest(INTERACTIVE) ?? target;
  if (!el) return '?';
  const role = el.getAttribute('role') || el.tagName.toLowerCase();
  const own = [...el.classList].find((c) => OWN_CLASS.test(c));
  const text = shortText(el);
  return `${role}${own ? `.${own}` : ''}${text ? ` «${text}»` : ''}`;
}

// Кликабельно ли то, во что попали: интерактивный элемент или курсор-«рука» у него или у предков
function isInteractive(el: Element | null): boolean {
  if (!el) return false;
  if (el.closest(INTERACTIVE)) return true;
  for (let e: Element | null = el, i = 0; e && i < 5; e = e.parentElement, i++) {
    if (getComputedStyle(e).cursor === 'pointer') return true;
  }
  return false;
}

export function startRecorder(emit: (e: RecEvent) => void, opts: { ignore: string; idleSec?: number }): () => void {
  const recent: { t: number; x: number; y: number }[] = [];
  let idleTimer = 0;
  const idleMs = (opts.idleSec ?? 20) * 1000;
  const armIdle = () => { clearTimeout(idleTimer); idleTimer = window.setTimeout(() => emit({ k: 'idle', d: { sec: opts.idleSec ?? 20 } }), idleMs); };

  let lastLabel: { el: HTMLLabelElement; t: number } | null = null;
  const onClick = (e: MouseEvent) => {
    armIdle();
    const target = e.target as Element | null;
    if (!target || target.closest(opts.ignore)) return;
    // клик по подписи браузер повторяет на связанном поле — это одно действие, а не два
    const label = target.closest('label');
    if (label) lastLabel = { el: label, t: performance.now() };
    else if (target.tagName === 'INPUT' && lastLabel && performance.now() - lastLabel.t < 100 && (lastLabel.el.contains(target) || lastLabel.el.htmlFor === target.id)) { lastLabel = null; return; }
    const vw = window.innerWidth; const vh = window.innerHeight;
    const miss = !isInteractive(target);
    emit({ k: 'click', d: { x: e.clientX, y: e.clientY, vw, vh, sy: Math.round(window.scrollY), id: uxId(target), miss } });
    const now = performance.now();
    recent.push({ t: now, x: e.clientX, y: e.clientY });
    while (recent.length && now - recent[0].t > 1000) recent.shift();
    const near = recent.filter((c) => Math.hypot(c.x - e.clientX, c.y - e.clientY) < 30);
    if (near.length >= 3) { emit({ k: 'rage', d: { x: e.clientX, y: e.clientY, id: uxId(target) } }); recent.length = 0; }
  };
  const onKey = (e: KeyboardEvent) => { armIdle(); if (e.key === 'Escape' || e.key === 'Enter' || e.key === '/') emit({ k: 'key', d: { key: e.key, id: uxId(e.target as Element) } }); };
  const onMove = () => armIdle();

  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('wheel', onMove, { passive: true, capture: true });
  armIdle();
  return () => {
    clearTimeout(idleTimer);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('wheel', onMove, true);
  };
}

// ---------- повтор сессии ----------
const RRWEB = 'https://cdn.jsdelivr.net/npm/@rrweb/record@2.4.0/+esm';

export async function startReplay(onChunk: (events: unknown[]) => void, blockClass: string): Promise<() => void> {
  let buf: unknown[] = [];
  const mod: any = await import(/* @vite-ignore */ RRWEB);
  const record = mod.record ?? mod.default?.record;
  const stop = record({
    emit: (ev: unknown) => { buf.push(ev); },
    blockClass,
    maskAllInputs: true,
    sampling: { mousemove: 100, scroll: 150, input: 'last' },
    checkoutEveryNms: 5 * 60 * 1000,
  });
  const flush = () => { if (buf.length) { const out = buf; buf = []; onChunk(out); } };
  const timer = window.setInterval(flush, 10000);
  const hide = () => { if (document.visibilityState === 'hidden') flush(); };
  document.addEventListener('visibilitychange', hide);
  return () => { flush(); clearInterval(timer); document.removeEventListener('visibilitychange', hide); stop?.(); };
}
