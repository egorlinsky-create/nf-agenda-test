// v41: запрос похож на ID — цифры, можно с # и «/» для подзадачи: 911, #911, 903/911, 903 / 911 (пробелы не важны)
export const idQuery = (q: string) => { const v = q.trim().replace(/^#/, '').replace(/\s+/g, ''); return /^\d+(\/\d*)?$/.test(v) ? v : ''; };
const compactId = (a: any) => (a.common.parentId ? `${a.common.parentId}/${a.common.id}` : String(a.common.id));
export const matchId = (a: any, q: string) => compactId(a).startsWith(q) || String(a.common.id).startsWith(q);
