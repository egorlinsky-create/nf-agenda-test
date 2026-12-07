// Рендер-стенд: настоящие компоненты из C:\NF (только чтение), вне git и вне Storybook.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

const NF = 'C:/NF';
const paths = JSON.parse(fs.readFileSync(`${NF}/tsconfig.base.json`, 'utf8')).compilerOptions.paths;

// @finance/* -> файл в репозитории (по tsconfig.base.json)
const financeAlias = {
  name: 'finance-alias',
  enforce: 'pre',
  resolveId(id) {
    const t = paths[id];
    return t ? path.resolve(NF, t[0]) : null;
  },
};

// ПРОТОТИП (02.11): строка списка с колокольчиком напоминания — подменяем импорт только внутри AgendaList
const protoSwap = {
  name: 'proto-swap',
  enforce: 'pre',
  resolveId(id, importer) {
    if (id === './AgendaListItem/AgendaListItem' && importer && /AgendaList[\/]AgendaList.tsx$/.test(importer)) {
      return path.resolve(import.meta.dirname, 'proto/AgendaListItemProto.tsx');
    }
    // ПРОТОТИП 01.12: таблица / карточки и подсказка про название — только внутри Agenda
    if (importer && /Agenda[\\/]Agenda\.tsx$/.test(importer)) {
      if (id === '../AgendaList/AgendaList') return path.resolve(import.meta.dirname, 'proto/AgendaListProto.tsx');
      if (id === '../AgendaAddItem/AgendaAddItem') return path.resolve(import.meta.dirname, 'proto/AgendaAddItemProto.tsx');
    }
    return null;
  },
};

// В репозитории сейчас незавершённое слияние (маркеры конфликта в styles.scss): на лету убираем маркеры, файл не меняется
// UXU-58: ???? ??????????? ?????? ? ?????? ?????????? ??????, C:/NF ?? ????????.
const calendarFieldsPrototype = {
  name: 'calendar-fields-prototype',
  enforce: 'pre',
  transform(code, id) {
    const file = id.replaceAll('\\', '/').split('?')[0];
    const meeting = file.endsWith('/DateWithTimePickerFinance/Main/views/ViewDaysAndTime.tsx');
    const task = file.endsWith('/DatePickerFinance/Main/views/ViewDays.tsx');
    if (!meeting && !task) return null;
    const source = path.resolve(import.meta.dirname, 'proto/CalendarFields.tsx').replaceAll('\\', '/');
    const prefix = "import { CalendarFields } from '" + source + "';\n";
    const target = meeting ? '<div className="nfDateP-VD-content">' : '<>';
    return prefix + code.replace(target, target + '\n<CalendarFields ' + (meeting ? 'withTime' : '') + ' />');
  },
};

const stripConflictMarkers = {
  name: 'strip-conflict-markers',
  enforce: 'pre',
  transform(code, id) {
    if (!/\.(scss|css|tsx?)(\?|$)/.test(id) || !/^<<<<<<< /m.test(code)) return null;
    return code.replace(/^<<<<<<< .*\r?\n/gm, '').replace(/^=======\r?\n/gm, '').replace(/^>>>>>>> .*\r?\n/gm, '');
  },
};

// то же для @import внутри sass (читает файлы сам, мимо transform)
const stripImporter = {
  canonicalize(url) {
    return url === 'nf-lab:date-picker'
      ? new URL('file:///C:/NF/libs/toolkit/date-picker-finance/src/lib/styles.scss')
      : null;
  },
  load(canonicalUrl) {
    const src = fs.readFileSync(new URL(canonicalUrl), 'utf8');
    const contents = src.replace(/^<<<<<<< .*\r?\n/gm, '').replace(/^=======\r?\n/gm, '').replace(/^>>>>>>> .*\r?\n/gm, '');
    return { contents, syntax: 'scss' };
  },
};

export default defineConfig({
  root: path.resolve(import.meta.dirname),
  css: { preprocessorOptions: { scss: { importers: [stripImporter] } } },
  plugins: [calendarFieldsPrototype, protoSwap, stripConflictMarkers, financeAlias, react()],
  define: { 'process.env': '{}' },
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: [
      { find: /^(react|react-dom|react-i18next|i18next|date-fns|classnames|react-jss|jss)(\/.*)?$/, replacement: `${NF}/node_modules/$1$2` },
    ],
  },
  server: { port: 5199, strictPort: true, fs: { allow: [NF, path.resolve(import.meta.dirname, '../..')] } },
  optimizeDeps: { force: true, entries: ['index.html'] },
});
