// v65 (15.12): модалки перевода в статус по макетам UI-2026. Сценарии и узлы — knowledge/claude/ui-2026-status-transitions.md.
//  • встреча → «Завершена»: «Дата и время встречи (факт)*» + «Ссылка на презентацию отчётности» (11201:5492, 11348:37217)
//  • задача → «Отменена»: «Причина отмены», необязательно, до 200 символов (15682:9717)
// Подтверждение пишет правку списка (emitEdit), карточка и список обновляются из неё же.
import React, { useEffect, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Dialog } from '@finance/toolkit/dialog';
import { Button, IButton } from '@finance/toolkit/button';
import { InputText } from '@finance/toolkit/hook-form';
import { emitEdit, notifyStatus } from './agendaEdit';

type Req = { id: number; type: 'task' | 'meeting'; to: string; title: string; start: string | null; end: string | null };

// «ДД.ММ.ГГГГ ЧЧ:ММ—ЧЧ:ММ»: вводятся только цифры, разделители ставятся сами
const AT = [2, 4, 8, 10, 12, 14];
const SEP: Record<number, string> = { 2: '.', 4: '.', 8: ' ', 10: ':', 12: '—', 14: ':' };
export const maskRange = (raw: string) => {
  const d = raw.replace(/\D/g, '').slice(0, 16);
  let out = '';
  for (let i = 0; i < d.length; i++) { if (AT.includes(i)) out += SEP[i]; out += d[i]; }
  return out;
};
const pad = (n: number) => String(n).padStart(2, '0');
// «16.08.2026 10:15—11:15» → { start, end } или текст ошибки
export const parseRange = (v: string): { start: string; end: string } | string => {
  const m = /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})—(\d{2}):(\d{2})$/.exec(v.trim());
  if (!m) return 'Укажи дату и время в формате ДД.ММ.ГГГГ ЧЧ:ММ—ЧЧ:ММ';
  const [, dd, mm, yyyy, h1, m1, h2, m2] = m.map(Number) as number[];
  const day = new Date(yyyy, mm - 1, dd);
  if (day.getDate() !== dd || day.getMonth() !== mm - 1 || yyyy < 1920) return 'Такой даты нет в календаре';
  if (h1 > 23 || h2 > 23 || m1 > 59 || m2 > 59) return 'Время — от 00:00 до 23:59';
  if (h2 * 60 + m2 <= h1 * 60 + m1) return 'Конец встречи должен быть позже начала';
  const iso = `${yyyy}-${pad(mm)}-${pad(dd)}`;
  return { start: `${iso}T${pad(h1)}:${pad(m1)}:00`, end: `${iso}T${pad(h2)}:${pad(m2)}:00` };
};

const Foot = ({ onClose }: { onClose: () => void }) => (
  <div className="proto-postpone-foot">
    <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} onClick={onClose}>Отменить</Button>
    <Button size={IButton.Size.Medium} color={IButton.Color.Primary} type="submit">Изменить</Button>
  </div>
);

const CompleteMeeting = ({ req, onClose }: { req: Req; onClose: () => void }) => {
  const methods = useForm<{ when: string; link: string }>({ defaultValues: { when: '', link: '' } });
  const [err, setErr] = useState('');
  const [linkErr, setLinkErr] = useState('');
  // InputText из hook-form берёт только name (useController): onChange из register не вызывается, маску ставим через watch
  const when = methods.watch('when');
  const linkW = methods.watch('link');
  useEffect(() => { const m = maskRange(when); if (m !== when) methods.setValue('when', m); setErr(''); }, [when]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setLinkErr(''); }, [linkW]);
  const submit = methods.handleSubmit((d) => {
    const r = parseRange(d.when);
    if (typeof r === 'string') { setErr(d.when.trim() ? r : 'Укажи дату и время, когда встреча прошла'); return; }
    const link = d.link.trim();
    if (link && !/^https?:\/\/\S+$/i.test(link)) { setLinkErr('Введи ссылку, которая начинается с http:// или https://'); return; }
    emitEdit(req.id, { status: 'completed', fact: r.start, factEnd: r.end, ...(link ? { link } : {}) });
    notifyStatus(req.id, 'meeting', 'completed');
    onClose();
  });
  return (
    <Dialog visible type="default" title="Изменить статус на «Завершена»?" onClose={onClose}>
      <FormProvider {...methods}>
        <form className="proto-postpone pm-form" onSubmit={submit} noValidate>
          <div className="pm-field">
            <InputText label={<>Дата и время встречи (факт)<span className="pm-req" aria-hidden="true">*</span></>} placeholder="ДД.ММ.ГГГГ ЧЧ:ММ—ЧЧ:ММ" maxLength={22} rows={2} name="when" />
            {err && <div className="pm-err" role="alert">{err}</div>}
          </div>
          <div className="pm-field">
            <InputText label="Ссылка на презентацию отчётности" placeholder="https://" rows={2} name="link" />
            {linkErr && <div className="pm-err" role="alert">{linkErr}</div>}
          </div>
          <Foot onClose={onClose} />
        </form>
      </FormProvider>
    </Dialog>
  );
};

const CancelTask = ({ req, onClose }: { req: Req; onClose: () => void }) => {
  const methods = useForm<{ reason: string }>({ defaultValues: { reason: '' } });
  return (
    <Dialog visible type="default" title="Изменить статус на «Отменена»?" onClose={onClose}>
      <FormProvider {...methods}>
        <form className="proto-postpone" onSubmit={methods.handleSubmit((d) => { emitEdit(req.id, { status: 'cancelled', reason: d.reason.trim() }); notifyStatus(req.id, req.type, 'cancelled'); onClose(); })}>
          <InputText rows={4} maxLength={200} label="Причина отмены" placeholder="Кратко опишите причину. Можно оставить пустым" name="reason" />
          <Foot onClose={onClose} />
        </form>
      </FormProvider>
    </Dialog>
  );
};

export const StatusModals = () => {
  const [req, setReq] = useState<Req | null>(null);
  useEffect(() => {
    const on = (e: Event) => setReq((e as CustomEvent).detail as Req);
    window.addEventListener('proto:status-request', on);
    return () => window.removeEventListener('proto:status-request', on);
  }, []);
  if (!req) return null;
  const close = () => setReq(null);
  return req.type === 'meeting' && req.to === 'completed' ? <CompleteMeeting key={req.id} req={req} onClose={close} /> : <CancelTask key={req.id} req={req} onClose={close} />;
};
