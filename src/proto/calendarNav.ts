// v58 (14.12): шапка календаря по дизайн-системе (Calendar-Dropdown): без шевронов у месяца и года;
// клик по месяцу открывает выбор месяца, клик по году — выбор года. Это штатный режим DatePickerFinance «multi»,
// включаем его один раз для всех календарей прототипа. В компоненте это не кнопки, поэтому добавляем роль и клавиатуру.
import { Controller } from '@finance/toolkit/date-picker-finance';

Object.defineProperty(Controller.prototype, 'viewNavsType', { configurable: true, get: () => 'multi', set: () => {} });

const HEAD = '.nfDate-MultiNavs__center > div';
const CELLS = '.nfDate-M__item, .nfDate-Y__item';

const enhance = () => {
  document.querySelectorAll<HTMLElement>(`${HEAD}, ${CELLS}`).forEach((el) => {
    const off = el.classList.contains('disabled');
    if (el.getAttribute('role') !== 'button') el.setAttribute('role', 'button');
    el.tabIndex = off ? -1 : 0;
    if (!el.matches(HEAD)) return;
    const hint = el.classList.contains('nfDateP__months') ? 'Выбрать месяц' : 'Выбрать год';
    const label = `${el.textContent}, ${hint.toLowerCase()}`;
    if (el.getAttribute('aria-label') !== label) { el.setAttribute('aria-label', label); el.title = hint; }
  });
};

if (typeof document !== 'undefined') {
  new MutationObserver(enhance).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  document.addEventListener('keydown', (e) => {
    const el = e.target as HTMLElement;
    if ((e.key === 'Enter' || e.key === ' ') && el.matches?.(`${HEAD}, ${CELLS}`)) { e.preventDefault(); e.stopPropagation(); el.click(); }
  }, true);
}
