// Исследование: фильтры и период в «Плане встреч и задач», раунд 1 с финансовыми директорами.
// Данные демо: «сегодня» 10.11.2026, ответственные — коды из makeDemo (u29 — Полина Соловьева, u7 — Ольга Попова).
import type { Study } from '../types';

export const fdFilters: Study = {
  id: 'fd-filters',
  title: 'Фильтры и период — раунд 1',
  version: '2026-12-07',
  intro: 'Мы проверяем новый экран «План встреч и задач», а не вас. Неправильных действий нет: если что-то непонятно, это наша ошибка, и её важно увидеть. Выполняйте задания так, как сделали бы в работе. Записываются только клики и экран прототипа с вымышленными данными — без звука, камеры и личных данных.',
  base: 'scene=agenda-live',
  variants: {
    A: { label: 'A — без периода', query: '' },
    B: { label: 'B — с периодом', query: 'v=period' },
    C: { label: 'C — период + простая панель', query: 'v=min' },
  },
  post: 'umux',
  replay: true, // работает только когда указан сборщик (collector)
  thresholds: { success: 0.8, seq: 5 },
  tasks: [
    {
      id: 'T1',
      text: 'Найдите все просроченные задачи, за которые отвечает Полина Соловьева.',
      hypothesis: ['H-filters-findable'],
      start: { view: 'cards' },
      success: { owners: ['u29'], overdue: true },
      golden: ['filters.open', 'owner', 'overdue'],
      limitSec: 150,
    },
    {
      id: 'T2',
      text: 'Оставьте в списке только встречи, которые ещё запланированы.',
      hypothesis: ['H-status-blocks'],
      start: { view: 'cards' },
      success: { kind: 'meeting', statuses: ['meeting:planned'] },
      limitSec: 150,
    },
    {
      id: 'T3',
      text: 'Сейчас показаны задачи Полины Соловьевой. Покажите вместо них задачи Ольги Поповой.',
      hypothesis: ['H-chip-editable'],
      start: { view: 'cards', filters: { owners: ['u29'] } },
      success: { owners: ['u7'] },
      golden: ['chip.owners', 'owner'],
      limitSec: 120,
    },
    {
      id: 'T4',
      text: 'Уберите все фильтры, чтобы снова видеть весь список.',
      hypothesis: ['H-reset'],
      start: { view: 'cards', filters: { kind: 'task', overdue: true, owners: ['u29'] } },
      success: { active: 0 },
      limitSec: 90,
    },
    {
      id: 'T5',
      text: 'Переключитесь на таблицу и найдите задачу, которая просрочена дольше всех. Когда найдёте — нажмите «Готово».',
      hypothesis: ['H-table-overdue'],
      start: { view: 'cards' },
      ask: { q: 'Как называется эта задача и на сколько дней она просрочена?' },
      limitSec: 180,
    },
    {
      id: 'T6',
      variants: ['B', 'C'],
      text: 'Покажите задачи и встречи на следующую неделю.',
      hypothesis: ['H-period-nav'],
      start: { view: 'cards' },
      success: { periodKind: 'week', periodFrom: '2026-11-16' },
      limitSec: 120,
    },
    {
      id: 'T7',
      variants: ['B', 'C'],
      text: 'Посмотрите на список за эту неделю. Нажмите «Готово» и ответьте на вопрос.',
      hypothesis: ['Г1'],
      start: { view: 'cards' },
      ask: { q: 'По какой дате, на ваш взгляд, задача попадает в выбранную неделю?', options: ['По плановому сроку', 'По дате выполнения', 'По дате создания', 'По-разному, в зависимости от статуса', 'Не знаю'], correct: 'По-разному, в зависимости от статуса' },
      limitSec: 120,
    },
  ],
};
