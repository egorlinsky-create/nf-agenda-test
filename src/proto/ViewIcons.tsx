// ПРОТОТИП: в ДС нет иконок «карточки» и «таблица» (ни в @finance/icons, ни в Figma Icons).
// Нарисованы по правилам SearchOutlined: сетка 20×20, штрих 1.25, скруглённые концы, цвет currentColor.
// Если макет согласуют — добавить в ДС и заменить этот файл импортом из @finance/icons.
import React from 'react';

type P = { width?: number; height?: number; color?: string };
const base = (w: number, h: number, c: string) => ({ width: w, height: h, viewBox: '0 0 20 20', fill: 'none', 'aria-hidden': true, xmlns: 'http://www.w3.org/2000/svg', stroke: c, strokeWidth: 1.25, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

export const ViewCards = ({ width = 20, height = 20, color = 'currentColor' }: P) => (
  <svg {...base(width, height, color)}>
    <rect x="2.5" y="3" width="15" height="5.5" rx="1.75" />
    <rect x="2.5" y="11.5" width="15" height="5.5" rx="1.75" />
  </svg>
);

export const ViewTable = ({ width = 20, height = 20, color = 'currentColor' }: P) => (
  <svg {...base(width, height, color)}>
    <rect x="2.5" y="3" width="15" height="14" rx="2" />
    <path d="M2.5 7.75H17.5M2.5 12.25H17.5M8 7.75V17" />
  </svg>
);
