// ПРОТОТИП 08.12: чипы быстрого создания по макетам UI-2026.
// Задача: «Ответственный» и «Статус» (15415:7066, 15530:19028). Встреча: метки «Содержание встречи» (15698:30701).
// Чип и всплывающий список — как у MeetingContentSelector из продукта (Tag stroke + popup fixed), содержимое — компоненты ДС.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import cl from 'classnames';
import { FormProvider, useForm } from 'react-hook-form';
import { Checklist, Employee, SwitcherCheck } from '@finance/icons';
import { Tag, TagColor } from '@finance/toolkit/tag';
import { UserLogo } from '@finance/toolkit/lib';
import { Dialog } from '@finance/toolkit/dialog';
import { Button, IButton } from '@finance/toolkit/button';
import { InputText } from '@finance/toolkit/hook-form';
import { notify } from '@finance/toolkit/notify';
import { SearchInput } from 'C:/NF/libs/personal-account/connectors/common/filters/items/src/lib/SearchInput/SearchInput';
import { useStyles } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/MeetingContentSelector/MeetingContentSelector.styles';
import { LABEL_MAX, createLabel, findByName, labelName, useLabels } from './meetingLabels';
import { LabelsList } from './meetingLabelsUI';

const OFFSET = 8;
const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru').replace(/ё/g, 'е');
const fullName = (u: any) => [u?.surname, u?.name].filter(Boolean).join(' ');

// ---------- чип со своим всплывающим окном ----------
function ChipPopover({ icon, label, active, width = 280, children, onClose, hold }: {
  icon: React.ReactNode; label: string; active?: boolean; width?: number;
  children: (close: () => void) => React.ReactNode; onClose?: () => void; hold?: React.MutableRefObject<boolean>;
}) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const tagRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const close = () => { setOpen(false); onClose?.(); };

  useEffect(() => {
    if (!open) return undefined;
    const out = (e: MouseEvent) => {
      const t = e.target as Node;
      if (hold?.current) return;   // открыта модалка метки
      if (tagRef.current?.contains(t) || popRef.current?.contains(t)) return;
      // клики внутри модалки отмены не закрывают чип
      if ((t as HTMLElement).closest?.('[role="dialog"]')) return;
      close();
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !hold?.current) close(); };
    document.addEventListener('mousedown', out);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); };
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !tagRef.current || !popRef.current) return;
    const r = tagRef.current.getBoundingClientRect();
    const p = popRef.current.getBoundingClientRect();
    const left = Math.min(Math.max(r.left, OFFSET), window.innerWidth - p.width - OFFSET);
    const below = window.innerHeight - r.bottom - OFFSET;
    setPos({ top: p.height <= below ? r.bottom + OFFSET : Math.max(r.top - p.height - OFFSET, OFFSET), left });
  }, [open]);

  return (
    <div className={styles.root}>
      <div ref={tagRef}>
        <Tag color={TagColor.Neutral} stroke classNames={cl(styles.contentTag, 'pa-chip', { 'is-open': open, 'is-set': active })} onClick={() => (open ? close() : setOpen(true))}>
          <div className={styles.content}>{icon}<span className="pa-chip-text">{label}</span></div>
        </Tag>
      </div>
      {open && (
        <div ref={popRef} className={cl(styles.popup, 'pa-pop')} style={{ top: pos.top, left: pos.left, width }}>
          {children(close)}
        </div>
      )}
    </div>
  );
}

// ---------- Ответственный ----------
export function ResponsibleChip({ users, value, onChange, onClose }: { users: any[]; value: any | null; onChange: (u: any | null) => void; onClose?: () => void }) {
  const [q, setQ] = useState('');
  const list = users.filter((u) => !q || norm(fullName(u)).includes(norm(q)));
  const role = (u: any) => (u.kratosId === '5' ? 'Вы' : u.side === 'nf' ? 'Команда НФ' : 'Сотрудник клиента');
  return (
    <ChipPopover icon={<Employee width={16} height={16} />} label={value ? fullName(value) : 'Ответственный'} active={!!value} width={300} onClose={() => { setQ(''); onClose?.(); }}>
      {(close) => (
        <>
          <div className="pa-pop-search"><SearchInput searchValue={q} setSearchValue={(v: any) => setQ(String(v ?? ''))} placeholder="Найти по имени" /></div>
          <div className="pa-pop-list" role="listbox" aria-label="Ответственный">
            {value && <button type="button" className="pa-opt pa-opt-muted" onClick={() => { onChange(null); close(); }}>Без ответственного</button>}
            {list.map((u) => (
              <button key={u.kratosId} type="button" role="option" aria-selected={value?.kratosId === u.kratosId}
                className={cl('pa-opt pa-opt-person', { on: value?.kratosId === u.kratosId })}
                onClick={() => { onChange(u); close(); }}>
                <UserLogo user={u} size="small" />
                <span className="pa-opt-body"><span>{fullName(u)}</span><small>{role(u)}</small></span>
              </button>
            ))}
            {!list.length && <div className="pa-opt-empty">Никого не нашли</div>}
          </div>
        </>
      )}
    </ChipPopover>
  );
}

// ---------- Статус ----------
export type NewStatus = 'draft' | 'planned' | 'in_progress' | 'completed' | 'cancelled';
export const NEW_STATUS_LABEL: Record<NewStatus, string> = {
  draft: 'Черновик', planned: 'Запланирована', in_progress: 'В работе', completed: 'Выполнена', cancelled: 'Отменена',
};

// у встречи три статуса, как в меню Drawer (UI-2026 11197:3965): Запланирована, Завершена, Отменена; решение Милены 15.12
const MEETING_STATUS: NewStatus[] = ['planned', 'completed', 'cancelled'];
const MEETING_LABEL: Partial<Record<NewStatus, string>> = { planned: 'Запланирована', completed: 'Завершена', cancelled: 'Отменена' };

export function StatusChip({ value, onChange, onClose, meeting }: { value: NewStatus | null; meeting?: boolean; onChange: (s: NewStatus | null, reason?: string) => void; onClose?: () => void }) {
  const [askCancel, setAskCancel] = useState(false);
  return (
    <>
      <ChipPopover icon={<SwitcherCheck width={16} height={16} />} label={value ? (meeting ? MEETING_LABEL[value] : undefined) ?? NEW_STATUS_LABEL[value] : 'Статус'} active={!!value} width={200} onClose={onClose}>
        {(close) => (
          <div className="pa-pop-list" role="listbox" aria-label="Статус">
            {(meeting ? MEETING_STATUS : (Object.keys(NEW_STATUS_LABEL) as NewStatus[])).map((s) => (
              <button key={s} type="button" role="option" aria-selected={value === s} className={cl('pa-opt', { on: value === s })}
                onClick={() => { close(); if (s === 'cancelled') setAskCancel(true); else onChange(s); }}>
                {(meeting ? MEETING_LABEL[s] : undefined) ?? NEW_STATUS_LABEL[s]}
              </button>
            ))}
          </div>
        )}
      </ChipPopover>
      {askCancel && <CancelDialog onClose={() => setAskCancel(false)} onConfirm={(reason) => { setAskCancel(false); onChange('cancelled', reason); }} />}
    </>
  );
}

// «Отменена» в быстром создании нужна для переноса старых задач: причина до 200 символов, необязательна
function CancelDialog({ onClose, onConfirm }: { onClose: () => void; onConfirm: (reason: string) => void }) {
  const methods = useForm<{ reason: string }>({ defaultValues: { reason: '' } });
  return (
    <Dialog visible type="default" title="Изменить статус на «Отменена»?" onClose={onClose}>
      <FormProvider {...methods}>
        <form className="proto-postpone" onSubmit={methods.handleSubmit((d) => onConfirm(d.reason.trim()))}>
          <InputText rows={4} maxLength={200} label="Причина отмены" placeholder="Кратко опишите причину. Можно оставить пустым" {...methods.register('reason')} />
          <div className="proto-postpone-foot">
            <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} onClick={onClose}>Отменить</Button>
            <Button size={IButton.Size.Medium} color={IButton.Color.Primary} type="submit">Изменить</Button>
          </div>
        </form>
      </FormProvider>
    </Dialog>
  );
}

// ---------- Метки «Содержание встречи» ----------
export function LabelsChip({ value, onChange, onClose }: { value: string[]; onChange: (ids: string[]) => void; onClose?: () => void }) {
  const [q, setQ] = useState('');
  const modal = useRef(false);
  const setModal = React.useCallback((v: boolean) => { modal.current = v; }, []);
  const labels = useLabels();
  const selected = value.filter((id) => labels.some((l) => l.id === id));
  const query = q.trim().slice(0, LABEL_MAX);
  const label = selected.length ? selected.map(labelName).join(', ') : 'Содержание встречи';
  return (
    <ChipPopover icon={<Checklist width={16} height={16} />} label={label} active={!!selected.length} width={300} hold={modal} onClose={() => { setQ(''); onClose?.(); }}>
      {() => (
        <>
          <div className="pa-pop-search" onKeyDown={(e) => {
            if (e.key !== 'Enter' || !query) return;
            e.preventDefault();
            const isNew = !findByName(query);
            const l = createLabel(query);
            if (!selected.includes(l.id)) onChange([...selected, l.id]);
            if (isNew) notify.info({ title: 'Метка создана', type: 'success', icon: 'success' } as any);
            setQ('');
          }}>
            <SearchInput searchValue={q} setSearchValue={(v: any) => setQ(String(v ?? ''))} placeholder="Найти или создать метку" />
          </div>
          <LabelsList q={q} setQ={setQ} value={selected} onChange={onChange} onModal={setModal} />
        </>
      )}
    </ChipPopover>
  );
}
