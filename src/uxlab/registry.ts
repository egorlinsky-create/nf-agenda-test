// uxlab: список исследований. Новое исследование для другого раздела ЛК — новый файл в studies/ и строка здесь.
import type { Study } from './types';
import { fdFilters } from './studies/fd-filters';

export const STUDIES: Record<string, Study> = {
  [fdFilters.id]: fdFilters,
};
