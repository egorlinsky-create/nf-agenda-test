// Сборка для теста с ФД (07.12): статический сайт для GitHub Pages, пишется прямо в ../docs. Основа — vite.config.mjs стенда (компоненты из C:\NF, только чтение).
// Отличия: относительные пути (base './'), шрифт PT Root UI наружу не отдаём — вместо него Roboto, без параметров открывается «Встречи и задачи».
import { mergeConfig } from 'vite';
import path from 'node:path';
import base from './vite.config.mjs';

const fontSwap = {
  name: 'font-swap-roboto',
  enforce: 'pre',
  resolveId(id) {
    return /ptrootui[\\/]ptrootui\.css$/.test(id) ? path.resolve(import.meta.dirname, 'fonts-roboto.css') : null;
  },
};

const defaultScene = {
  name: 'default-scene',
  transformIndexHtml(html) {
    const boot = "<script>(function(){var q=new URLSearchParams(location.search);if(!q.get('scene')){q.set('scene','agenda-live');history.replaceState(null,'','?'+q.toString()+location.hash);}})();</script>";
    return html.replace('<title>real-render</title>', '<title>НФ · Встречи и задачи — прототип</title><meta name="robots" content="noindex">' + boot);
  },
};

export default mergeConfig(base, {
  base: './',
  plugins: [fontSwap, defaultScene],
  build: { outDir: path.resolve(import.meta.dirname, '../docs'), emptyOutDir: true, chunkSizeWarningLimit: 100000, sourcemap: false },
});
