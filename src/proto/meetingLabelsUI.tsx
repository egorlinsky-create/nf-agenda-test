// v60 (14.12): метки «Метки» — один список для быстрого создания и карточки (Figma UI-2026 15708:12352, 15769:9210).
// Поиск = ввод; нет точного совпадения → «+ Создать «…»». Базовые метки нельзя изменить; свои — карандаш при наведении,
// модалка «Редактировать метку» и подтверждение удаления. Правка и удаление действуют во всех встречах.
import React, { useContext, useEffect, useRef, useState } from 'react';
import cl from 'classnames';
import { FormProvider, useForm } from 'react-hook-form';
import { Close, Edit, Info } from '@finance/icons';
import { EditFieldContext } from '@finance/contexts';
import { Checkbox } from '@finance/toolkit/lib';
import { Dialog } from '@finance/toolkit/dialog';
import { Button, IButton } from '@finance/toolkit/button';
import { Input } from '@finance/toolkit/hook-form';
import { InfoTooltip } from '@finance/toolkit/info-tooltip';
import { notify } from '@finance/toolkit/notify';
import { useAgendaIndex } from './agendaGroups';
import { LABEL_MAX, createLabel, deleteLabel, findByName, labelName, renameLabel, useLabels, type MeetingLabel } from './meetingLabels';

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru').replace(/ё/g, 'е');
const toast = (title: string) => notify.info({ title, type: 'success', icon: 'success' } as any);

// в скольких встречах выбрана метка — для подсказок в модалках
const useUsage = (id: string) => {
  const index = useAgendaIndex();
  return index ? [...index.values()].filter((a: any) => (a.meeting?.contentTypes ?? a.task?.contentTypes)?.includes(id)).length : 0;
};

// Esc закрывает только модалку, карточка под ней остаётся открытой
const useEsc = (onClose: () => void) => useEffect(() => {
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
  document.addEventListener('keydown', onKey, true);
  return () => document.removeEventListener('keydown', onKey, true);
}, [onClose]);

function EditLabelDialog({ label, onClose }: { label: MeetingLabel; onClose: () => void }) {
  const [asking, setAsking] = useState(false);
  const used = useUsage(label.id);
  const methods = useForm<{ name: string }>({ defaultValues: { name: label.name } });
  useEsc(onClose);
  const error = methods.formState.errors.name?.message;
  const save = methods.handleSubmit(({ name }) => {
    if (norm(name) !== norm(label.name) || name.trim() !== label.name) {
      renameLabel(label.id, name);
      toast('Метка переименована');
    }
    onClose();
  });
  if (asking) {
    return (
      <Dialog visible type="default" title="Удалить метку?" onClose={onClose}>
        <div className="lbl-dialog">
          <div className="lbl-text">{`«${label.name}» пропадёт из списка и из встреч, где она выбрана (${used}). Действие нельзя отменить.`}</div>
          <div className="lbl-foot">
            <Button size={IButton.Size.Medium} color={IButton.Color.Secondary} onClick={onClose}>Отмена</Button>
            <Button size={IButton.Size.Medium} color={IButton.Color.Danger} onClick={() => { deleteLabel(label.id); toast('Метка удалена'); onClose(); }}>Удалить</Button>
          </div>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog visible type="default" title="Редактировать метку" onClose={onClose}>
      <FormProvider {...methods}>
        <form className="lbl-dialog" onSubmit={save} noValidate>
          <Input label="Название*" maxLength={LABEL_MAX} autoFocus {...methods.register('name', {
            validate: (v: string) => {
              if (!v.trim()) return 'Введи название';
              const same = findByName(v);
              return !same || same.id === label.id || 'Метка с таким названием уже есть';
            },
          })} />
          {error ? <div className="lbl-error" role="alert">{String(error)}</div>
            : <div className="lbl-hint"><Info width={16} height={16} />{`Используется во встречах: ${used}. Новое название появится в каждой.`}</div>}
          <div className="lbl-foot">
            <Button size={IButton.Size.Medium} color={IButton.Color.Danger} onClick={() => setAsking(true)}>Удалить</Button>
            <Button size={IButton.Size.Medium} color={IButton.Color.Primary} type={IButton.Type.Submit}>Сохранить</Button>
          </div>
        </form>
      </FormProvider>
    </Dialog>
  );
}

// список под полем поиска: создание, отметки, замок у базовых, карандаш у своих
export function LabelsList({ q, setQ, value, onChange, onModal }: {
  q: string; setQ: (v: string) => void; value: string[]; onChange: (ids: string[]) => void; onModal: (open: boolean) => void;
}) {
  const labels = useLabels();
  const [editing, setEditing] = useState<MeetingLabel | null>(null);
  const query = q.trim().slice(0, LABEL_MAX);
  const found = query ? labels.filter((l) => norm(l.name).includes(norm(query))) : labels;
  const canCreate = !!query && !findByName(query);
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const create = () => { const l = createLabel(query); onChange([...value, l.id]); toast('Метка создана'); setQ(''); };
  const openEdit = (l: MeetingLabel) => { setEditing(l); onModal(true); };
  const closeEdit = React.useCallback(() => { setEditing(null); onModal(false); }, [onModal]);
  return (
    <>
      <div className="pa-pop-list">
        {canCreate && <button type="button" className="pa-opt pa-opt-create" onClick={create}>{`+ Создать «${query}»`}</button>}
        {canCreate && found.length > 0 && <div className="pa-opt-sep" />}
        {found.map((l, i) => (
          <React.Fragment key={l.id}>
            {!l.base && found[i - 1]?.base && <div className="pa-opt-sep" />}
            <div className="pa-opt pa-opt-check lbl-row">
              <Checkbox label={l.name} checked={value.includes(l.id)} onChange={() => toggle(l.id)} />
              {l.base ? (
                <InfoTooltip info="Базовый пункт: нельзя изменить" position="left"
                  content={<span className="lbl-base" tabIndex={0} aria-label="Базовый пункт: нельзя изменить"><Info width={16} height={16} /></span>} />
              ) : (
                <button type="button" className="lbl-edit" aria-label={`Редактировать метку «${l.name}»`} title="Редактировать метку" onClick={() => openEdit(l)}>
                  <Edit width={16} height={16} />
                </button>
              )}
            </div>
          </React.Fragment>
        ))}
        {!found.length && !canCreate && <div className="pa-opt-empty">Меток пока нет</div>}
      </div>
      <div className="pa-pop-note">Новая метка будет доступна во всех встречах и задачах</div>
      {editing && <EditLabelDialog label={editing} onClose={closeEdit} />}
    </>
  );
}

// поле в карточке встречи: чипы с крестиками, ввод ищет, список под полем
export function LabelsField({ activityId, value }: { activityId: number; value: string[] }) {
  const { update, isEditable } = useContext(EditFieldContext);
  const labels = useLabels();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const modal = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const selected = value.filter((id) => labels.some((l) => l.id === id));
  const save = (ids: string[]) => update('contentTypes', activityId, ids);
  const setModal = React.useCallback((v: boolean) => { modal.current = v; }, []);
  useEffect(() => {
    if (!open) return undefined;
    const out = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (modal.current || !t.isConnected || root.current?.contains(t)) return;
      setOpen(false); setQ('');
    };
    document.addEventListener('mousedown', out);
    return () => document.removeEventListener('mousedown', out);
  }, [open]);
  if (!isEditable) return <div className="lbl-field is-static">{selected.map((id) => <span key={id} className="lbl-chip">{labelName(id)}</span>)}</div>;
  return (
    <div ref={root} className="lbl-wrap" onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); setQ(''); } }}>
      <div className={cl('lbl-field', { 'is-open': open, 'is-empty': !open && !selected.length })} onClick={() => setOpen(true)}>
        {selected.map((id) => (
          <span key={id} className="lbl-chip">
            {labelName(id)}
            <button type="button" className="lbl-chip-x" aria-label={`Убрать метку «${labelName(id)}»`} onClick={(e) => { e.stopPropagation(); save(value.filter((x) => x !== id)); }}>
              <Close width={12} height={12} />
            </button>
          </span>
        ))}
        <input className="lbl-input" value={q} maxLength={LABEL_MAX} placeholder={selected.length ? '' : 'Добавить'} aria-label="Метки: найти или создать метку"
          onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !q.trim()) return;
            e.preventDefault();
            const isNew = !findByName(q);
            const l = createLabel(q);
            if (!value.includes(l.id)) save([...value, l.id]);
            if (isNew) toast('Метка создана');
            setQ('');
          }} />
        {!open && !selected.length && <span className="lbl-pencil" aria-hidden><Edit width={16} height={16} /></span>}
      </div>
      {open && <div className="lbl-pop"><LabelsList q={q} setQ={setQ} value={selected} onChange={save} onModal={setModal} /></div>}
    </div>
  );
}
