// uxlab: точка входа. Подключается из entry прототипа динамическим импортом только при ?t=<исследование>,
// поэтому обычный прототип ничего лишнего не грузит.
import { STUDIES } from './registry';
import { runStudy } from './runner';

export async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const study = STUDIES[params.get('t') ?? ''];
  if (!study) { console.warn('[uxlab] нет исследования', params.get('t')); return; }
  await runStudy(study, params);
}
