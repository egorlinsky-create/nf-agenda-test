// ПРОТОТИП 08.12: метки «Содержание встречи» (Figma UI-2026 «Презентации v 2 (Расширенные)» 15698:30701).
// Две базовые метки первыми, их нельзя изменить или удалить; свои — по алфавиту, общие для всех встреч, живут до перезагрузки.
// В contentTypes встречи хранится id метки: у базовых — значения API, у своих — «label:<название>».
import { useEffect, useState } from 'react';
import { TagColor } from '@finance/toolkit/tag';

export type MeetingLabel = { id: string; name: string; base?: boolean };
export const LABEL_MAX = 60;

const BASE: MeetingLabel[] = [
  { id: 'reportPresentation', name: 'Презентация отчётности', base: true },
  { id: 'resultsReport', name: 'Отчёт о результатах', base: true },
];
let custom: MeetingLabel[] = [
  { id: 'label:Квартальный обзор', name: 'Квартальный обзор' },
  { id: 'label:Бюджетирование', name: 'Бюджетирование' },
];

const key = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru').replace(/ё/g, 'е');
const sorted = () => [...custom].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
const emit = () => window.dispatchEvent(new Event('proto:labels'));

export const allLabels = (): MeetingLabel[] => [...BASE, ...sorted()];
export const findByName = (name: string) => allLabels().find((l) => key(l.name) === key(name));
export const labelName = (id: string) => allLabels().find((l) => l.id === id)?.name ?? id.replace(/^label:/, '');

// дубликаты без учёта регистра не создаются: вернётся существующая метка
export const createLabel = (raw: string): MeetingLabel => {
  const name = raw.trim().replace(/\s+/g, ' ').slice(0, LABEL_MAX);
  const found = findByName(name);
  if (found) return found;
  let id = `label:${name}`;
  while (custom.some((l) => l.id === id) || removed.has(id)) id += '*';   // переименованная метка держит прежний id
  const label = { id, name };
  custom = [...custom, label];
  emit();
  return label;
};

// переименование и удаление своих меток действуют во всех встречах; базовые не меняются
const removed = new Set<string>();
export const renameLabel = (id: string, raw: string) => {
  const name = raw.trim().replace(/\s+/g, ' ').slice(0, LABEL_MAX);
  custom = custom.map((l) => (l.id === id ? { ...l, name } : l));
  emit();
};
export const deleteLabel = (id: string) => {
  removed.add(id);
  custom = custom.filter((l) => l.id !== id);
  emit();
};

export const liveLabelIds = (ids: string[] | undefined) => (ids ?? []).filter((id) => !removed.has(id));

export const useLabels = () => {
  const [list, setList] = useState(allLabels);
  useEffect(() => {
    const on = () => setList(allLabels());
    window.addEventListener('proto:labels', on);
    return () => window.removeEventListener('proto:labels', on);
  }, []);
  return list;
};

// теги в списке и таблице: базовые — цветом из продукта, свои — нейтральные
export const labelTags = (ids: string[] | undefined) => (ids ?? []).filter((id) => !removed.has(id)).map((id) => ({
  value: id,
  label: labelName(id),
  color: id === 'reportPresentation' ? TagColor.Primary : TagColor.Neutral,
}));
