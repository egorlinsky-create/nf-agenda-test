// uxlab: связь прототипа с модулем тестирования. Единственное, что импортирует код экрана.
// Без параметра ?t= в адресе обе функции ничего не делают.
export type UxState = Record<string, unknown>;

export const uxEnabled = typeof location !== 'undefined' && new URLSearchParams(location.search).has('t');

// Экран сообщает своё состояние (фильтры, вид, открытые панели). По нему считается выполнение заданий.
export function uxState(state: UxState): void {
  if (!uxEnabled) return;
  (window as any).__uxState = state;
  window.dispatchEvent(new CustomEvent('ux:state', { detail: state }));
}

// Перед заданием модуль просит экран вернуться в стартовое состояние задания.
export function onUxReset(fn: (start: UxState) => void): () => void {
  if (!uxEnabled) return () => undefined;
  const on = (e: Event) => fn(((e as CustomEvent).detail ?? {}) as UxState);
  window.addEventListener('ux:reset', on);
  return () => window.removeEventListener('ux:reset', on);
}
