// v46 (09.12), Р3 UX-теста: маска ручного ввода даты и времени — только цифры, точки и двоеточие подставляются сами.
// Ошибку показываем при уходе из поля (blur), не во время ввода. Поля компонентов ДС (C:/NF, только чтение) не меняем:
// маска вешается на контейнер и правит значение до того, как его прочитает React (нативный сеттер value, чтобы onChange сработал).
import { useEffect, type RefObject } from 'react';

export type MaskKind = 'date' | 'time';
const SPEC: Record<MaskKind, { max: number; sep: string; at: number[] }> = {
  date: { max: 8, sep: '.', at: [2, 4] },
  time: { max: 4, sep: ':', at: [2] },
};
export const DATE_PH = 'ДД.ММ.ГГГГ';
export const TIME_PH = 'ЧЧ:ММ';

// цифры → «ДД.ММ.ГГГГ» / «ЧЧ:ММ»; trailing — поставить разделитель сразу после полной группы (при вводе, не при удалении)
export const applyMask = (raw: string, kind: MaskKind, trailing = true) => {
  const { max, sep, at } = SPEC[kind];
  const d = raw.replace(/\D/g, '').slice(0, max);
  let out = '';
  for (let i = 0; i < d.length; i++) { if (at.includes(i)) out += sep; out += d[i]; }
  if (trailing && at.includes(d.length) && d.length < max) out += sep;
  return out;
};

export const validDate = (s: string) => {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s);
  if (!m) return false;
  const dt = new Date(+m[3], +m[2] - 1, +m[1]);
  return dt.getDate() === +m[1] && dt.getMonth() === +m[2] - 1 && +m[3] >= 1920;
};
export const validTime = (s: string) => { const m = /^(\d{2}):(\d{2})$/.exec(s); return !!m && +m[1] <= 23 && +m[2] <= 59; };
export const DATE_ERROR = 'Введите дату в формате ДД.ММ.ГГГГ';
export const TIME_ERROR = 'Введите время от 00:00 до 23:59';

const kindOf = (el: HTMLInputElement): MaskKind | null => (el.placeholder === TIME_PH ? 'time' : el.placeholder === DATE_PH ? 'date' : el.dataset.mask as MaskKind ?? null);
const setNative = (el: HTMLInputElement, v: string) => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v);

// Маска для всех полей с плейсхолдером «ДД.ММ.ГГГГ» / «ЧЧ:ММ» внутри контейнера.
// onBlurError — проверка при уходе из поля: неверное значение остаётся в поле (компонент ДС его не стирает), поле подсвечено.
export const useDateMask = (ref: RefObject<HTMLElement | null>, opts: { validateOnBlur?: boolean; onError?: (msg: string) => void } = {}, deps: unknown[] = []) => {
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const prep = () => root.querySelectorAll('input').forEach((el) => {
      const k = kindOf(el as HTMLInputElement); if (!k) return;
      el.setAttribute('inputmode', 'numeric'); el.setAttribute('maxlength', k === 'date' ? '10' : '5');
    });
    prep();
    const mo = new MutationObserver(prep); mo.observe(root, { childList: true, subtree: true });
    const onInput = (e: Event) => {
      const el = e.target as HTMLInputElement; const k = el instanceof HTMLInputElement ? kindOf(el) : null; if (!k) return;
      const deleting = /^delete/.test((e as InputEvent).inputType ?? '');
      const caret = el.selectionStart ?? el.value.length;
      const digitsBefore = el.value.slice(0, caret).replace(/\D/g, '').length;
      const next = applyMask(el.value, k, !deleting);
      if (el.getAttribute('aria-invalid') === 'true') { el.removeAttribute('aria-invalid'); opts.onError?.(''); }
      if (next === el.value) return;
      setNative(el, next);
      // каретка — после того же числа цифр (плюс подставленный разделитель)
      let pos = 0; let n = 0;
      while (pos < next.length && n < digitsBefore) { if (/\d/.test(next[pos])) n++; pos++; }
      if (!deleting && /[.:]/.test(next[pos] ?? '')) pos++;
      el.setSelectionRange(pos, pos);
    };
    const onBlur = (e: FocusEvent) => {
      if (!opts.validateOnBlur) return;
      const el = e.target as HTMLInputElement; const k = el instanceof HTMLInputElement ? kindOf(el) : null; if (!k) return;
      const v = el.value.trim();
      const ok = !v || (k === 'date' ? validDate(v) : validTime(v));
      if (ok) { el.removeAttribute('aria-invalid'); opts.onError?.(''); return; }
      el.setAttribute('aria-invalid', 'true');
      opts.onError?.(k === 'date' ? DATE_ERROR : TIME_ERROR);
      // компонент ДС на blur стирает неверное значение — не отдаём ему событие, чтобы человек видел, что исправить
      e.stopPropagation();
    };
    root.addEventListener('input', onInput, true);
    root.addEventListener('focusout', onBlur, true);
    return () => { mo.disconnect(); root.removeEventListener('input', onInput, true); root.removeEventListener('focusout', onBlur, true); };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
};
