// uxlab — сборщик результатов на Google Apps Script. Сессии лежат JSON-файлами в папке Google Диска:
//   uxlab/<исследование>/<код участника>/<id сессии>.json      — снимок сессии (перезаписывается)
//   uxlab/<исследование>/<код участника>/<id сессии>.rr.<n>.json — куски повтора сессии (rrweb)
// Установка — в README репозитория, раздел «Сборщик на Google Диске».
// Свойства скрипта (Project Settings → Script properties): ADMIN_KEY — ключ для админки, FOLDER_ID — папка (создаётся сама).

const MAX_BODY = 8 * 1024 * 1024;
const SAFE = /^[\w.-]{1,64}$/;

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function root_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* папку удалили — создадим заново */ } }
  const f = DriveApp.createFolder('uxlab');
  props.setProperty('FOLDER_ID', f.getId());
  return f;
}

function sub_(parent, name, create) {
  const it = parent.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return create ? parent.createFolder(name) : null;
}

function put_(folder, name, text) {
  const it = folder.getFilesByName(name);
  if (it.hasNext()) it.next().setContent(text);
  else folder.createFile(name, text, 'application/json');
}

function readSessions_(folder) {
  const out = [];
  const files = folder.getFiles();
  while (files.hasNext()) {
    const f = files.next();
    const n = f.getName();
    if (/\.json$/.test(n) && n.indexOf('.rr.') < 0) { try { out.push(JSON.parse(f.getBlob().getDataAsString())); } catch (e) { /* битый файл пропускаем */ } }
  }
  return out;
}

function doPost(e) {
  const body = e && e.postData && e.postData.contents;
  if (!body || body.length > MAX_BODY) return out_({ error: 'size' });
  let j;
  try { j = JSON.parse(body); } catch (err) { return out_({ error: 'json' }); }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (j.op === 'session') {
      const s = j.session || {};
      if (![s.study, s.pid, s.id].every(function (x) { return SAFE.test(String(x)); })) return out_({ error: 'ids' });
      const dir = sub_(sub_(root_(), s.study, true), s.pid, true);
      put_(dir, s.id + '.json', JSON.stringify(s));
      return out_({ ok: true });
    }
    if (j.op === 'rr') {
      if (![j.study, j.pid, j.session, j.n].every(function (x) { return SAFE.test(String(x)); })) return out_({ error: 'ids' });
      const dir = sub_(sub_(root_(), j.study, true), j.pid, true);
      put_(dir, j.session + '.rr.' + j.n + '.json', JSON.stringify(j.events || []));
      return out_({ ok: true });
    }
    return out_({ error: 'op' });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (!SAFE.test(String(p.study))) return out_({ error: 'study' });
  const study = sub_(root_(), p.study, false);

  // прогресс одного участника — нужен виджету, чтобы продолжить с места остановки
  if (p.op === 'sessions') {
    if (!SAFE.test(String(p.pid))) return out_({ error: 'pid' });
    const dir = study && sub_(study, p.pid, false);
    return out_({ sessions: dir ? readSessions_(dir) : [] });
  }

  // всё исследование и повторы — только по ключу админки
  const key = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!key || p.key !== key) return out_({ error: 'Неверный ключ' });

  if (p.op === 'all') {
    const out = [];
    if (study) { const it = study.getFolders(); while (it.hasNext()) out.push.apply(out, readSessions_(it.next())); }
    return out_({ sessions: out });
  }
  if (p.op === 'rr') {
    if (!SAFE.test(String(p.pid)) || !SAFE.test(String(p.session))) return out_({ error: 'ids' });
    const dir = study && sub_(study, p.pid, false);
    const chunks = [];
    if (dir) {
      const files = dir.getFiles();
      while (files.hasNext()) {
        const f = files.next();
        const m = new RegExp('^' + p.session + '\\.rr\\.(\\d+)\\.json$').exec(f.getName());
        if (m) chunks.push({ n: Number(m[1]), events: JSON.parse(f.getBlob().getDataAsString()) });
      }
    }
    chunks.sort(function (a, b) { return a.n - b.n; });
    return out_({ events: [].concat.apply([], chunks.map(function (c) { return c.events; })) });
  }
  return out_({ error: 'op' });
}
