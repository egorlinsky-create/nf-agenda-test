// ПРОТОТИП 08.12: чипы быстрого создания по макетам UI-2026.
// Задача: «Ответственный» и «Статус» (15415:7066, 15530:19028). Встреча: метки «Содержание встречи» (15698:30701).
// Чип и всплывающий список — как у MeetingContentSelector из продукта (Tag stroke + popup fixed), содержимое — компоненты ДС.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import cl from 'classnames';
import { FormProvider, useForm } from 'react-hook-form';
import { Checklist, Employee, SwitcherCheck } from '@finance/icons';
import { Tag, TagColor } from '@finance/toolkit/tag';
import { Checkbox, UserLogo } from '@finance/toolkit/lib';
import { Dialog } from '@finance/toolkit/dialog';
import { Button, IButton } from '@finance/toolkit/button';
import { InputText } from '@finance/toolkit/hook-form';
import { notify } from '@finance/toolkit/notify';
import { SearchInput } from 'C:/NF/libs/personal-account/connectors/common/filters/items/src/lib/SearchInput/SearchInput';
import { useStyles } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/MeetingContentSelector/MeetingContentSelector.styles';
import { LABEL_MAX, createLabel, findByName, labelName, useLabels } from './meetingLabels';

const OFFSET = 8;
const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru').replace(/ё/g, 'е');
const fullName = (u: any) => [u?.surname, u?.name].filter(Boolean).join(' ');

// ---------- чип со своим всплывающим окном ----------
function ChipPopover({ icon, label, active, width = 280, children, onClose }: {
  icon: React.ReactNode; label: string; active?: boolean; width?: number;
  children: (close: () => void) => React.ReactNode; onClose?: () => void;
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
      if (tagRef.current?.contains(t) || popRef.current?.contains(t)) return;
      // клики внутри модалки отмены не закрывают чип
      if ((t as HTMLElement).closest?.('[role="dialog"]')) return;
      close();
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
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

export function StatusChip({ value, onChange, onClose }: { value: NewStatus | null; onChange: (s: NewStatus | null, reason?: string) => void; onClose?: () => void }) {
  const [askCancel, setAskCancel] = useState(false);
  return (
    <>
      <ChipPopover icon={<SwitcherCheck width={16} height={16} />} label={value ? NEW_STATUS_LABEL[value] : 'Статус'} active={!!value} width={200} onClose={onClose}>
        {(close) => (
          <div className="pa-pop-list" role="listbox" aria-label="Статус">
            {(Object.keys(NEW_STATUS_LABEL) as NewStatus[]).map((s) => (
              <button key={s} type="button" role="option" aria-selected={value === s} className={cl('pa-opt', { on: value === s })}
                onClick={() => { close(); if (s === 'cancelled') setAskCancel(true); else onChange(s); }}>
                {NEW_STATUS_LABEL[s]}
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
  const labels = useLabels();
  const [q, setQ] = useState('');
  const query = q.trim().slice(0, LABEL_MAX);
  const found = query ? labels.filter((l) => norm(l.name).includes(norm(query))) : labels;
  const canCreate = !!query && !findByName(query);
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const created = () => notify.info({ title: 'Метка создана', type: 'success', icon: 'success' } as any);
  const label = value.length ? value.map(labelName).join(', ') : 'Содержание встречи';
  return (
    <ChipPopover icon={<Checklist width={16} height={16} />} label={label} active={!!value.length} width={300} onClose={() => { setQ(''); onClose?.(); }}>
        {() => (
          <>
            <div className="pa-pop-search" onKeyDown={(e) => {
              if (e.key !== 'Enter' || !query) return;
              e.preventDefault();
              const l = createLabel(query);
              if (!value.includes(l.id)) onChange([...value, l.id]);
              if (canCreate) created();
              setQ('');
            }}>
              <SearchInput searchValue={q} setSearchValue={(v: any) => setQ(String(v ?? ''))} placeholder="Найти или создать метку" />
            </div>
            <div className="pa-pop-list">
              {canCreate && (
                <button type="button" className="pa-opt pa-opt-create" onClick={() => { const l = createLabel(query); onChange([...value, l.id]); created(); setQ(''); }}>
                  + Создать «{query}»
                </button>
              )}
              {canCreate && found.length > 0 && <div className="pa-opt-sep" />}
              {found.map((l) => (
                <div key={l.id} className="pa-opt pa-opt-check">
                  <Checkbox label={l.name} checked={value.includes(l.id)} onChange={() => toggle(l.id)} />
                </div>
              ))}
              {!found.length && !canCreate && <div className="pa-opt-empty">Меток пока нет</div>}
            </div>
            <div className="pa-pop-note">Новая метка будет доступна во всех встречах</div>
          </>
        )}
      </ChipPopover>
  );
}
