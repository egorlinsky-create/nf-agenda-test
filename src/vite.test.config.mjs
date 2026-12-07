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
    // в режиме теста (?t=) участник всегда начинает с чистого прототипа: убираем запомненные вид, период, ширины колонок
    const boot = "<script>(function(){var q=new URLSearchParams(location.search);if(!q.get('scene')){q.set('scene','agenda-live');history.replaceState(null,'','?'+q.toString()+location.hash);}if(q.has('t')){try{Object.keys(localStorage).forEach(function(k){if(k.indexOf('nf-proto-')===0)localStorage.removeItem(k);});}catch(e){}}})();</script>";
    return html.replace('<title>real-render</title>', '<title>НФ · Встречи и задачи — прототип</title><meta name="robots" content="noindex">' + boot);
  },
};

export default mergeConfig(base, {
  base: './',
  plugins: [fontSwap, defaultScene],
  build: {
    outDir: path.resolve(import.meta.dirname, '../docs'), emptyOutDir: true, chunkSizeWarningLimit: 100000, sourcemap: false,
    // uxlab: вторая страница — админка исследований (…/admin.html)
    rollupOptions: { input: { main: path.resolve(import.meta.dirname, 'index.html'), admin: path.resolve(import.meta.dirname, 'admin.html') } },
  },
});
