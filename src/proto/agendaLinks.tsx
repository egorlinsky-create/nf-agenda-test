// ПРОТОТИП v43 (09.12): привязка задач к встречам и встреч к задачам в карточке — по макету UI-2026 SUP-395 (14793:41173).
// Встреча: блок «Задачи», задача: блок «Связанные встречи». «Добавить связку» → «Создать новую» (форма прямо в блоке) или
// «Привязать существующую» (модалка с поиском по названию и ID; уже привязанные исключены; нажатие на запись сразу сохраняет связь).
// Отвязка — крестик при наведении на карточку связи, подсказка «Убрать из встречи / задачи». Две первые связи, дальше «Показать все (N)».
// Работает только в версии B (есть индекс записей); в версии A блока нет.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import cl from 'classnames';
import { useTranslation } from 'react-i18next';
import { Tag, TagColor } from '@finance/toolkit/tag';
import { Button, ButtonGroup, IButton } from '@finance/toolkit/button';
import { Dialog } from '@finance/toolkit/dialog';
import { InfoTooltip } from '@finance/toolkit/info-tooltip';
import { notify } from '@finance/toolkit/notify';
import { Close, Plus } from '@finance/icons';
import { SearchInput } from 'C:/NF/libs/personal-account/connectors/common/filters/items/src/lib/SearchInput/SearchInput';
import { getActivityStatusMeta, getActivityTypeMeta } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/constants/activityMeta';
import { useStyles as useClStyles } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/AgendaItemDetails/CheckList/CheckList.styles';
import { useAgendaIndex } from './agendaGroups';
import './agenda-links.scss';
import { openActivity } from './agendaEdit';

export const emitLink = (a: number, b: number, on: boolean) =>
  window.dispatchEvent(new CustomEvent('proto:link', { detail: { a, b, on } }));
export const emitAddLinked = (type: 'task' | 'meeting', title: string, linkTo: number) =>
  window.dispatchEvent(new CustomEvent('proto:add-linked', { detail: { type, title, linkTo } }));

const toast = (title: string) => notify.info({ title, type: 'success', icon: 'success' } as any);
const WORD = {
  task: { one: 'задачу', ofOne: 'задачи', where: 'задачи', section: 'Связанные встречи', find: 'Найти встречу', pick: 'Привязать встречу', make: 'Какую встречу провести?' },
  meeting: { one: 'встречу', ofOne: 'встречи', where: 'встречи', section: 'Задачи', find: 'Найти задачу', pick: 'Привязать задачу', make: 'Какую задачу нужно решить?' },
};
const SHOW = 2;
const isoDay = (a: any) => String(a.indicators?.displayDate ?? a.task?.plannedDueDate ?? a.meeting?.meetingStartAt ?? '').slice(0, 10);
const dmy = (iso: string) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : 'без срока');
const owner = (a: any) => a.task?.responsible ?? a.meeting?.participants?.[0] ?? a.common.createdBy;
const fio = (u: any) => (u ? `${u.surname} ${u.name}` : 'Без ответственного');

const StatusTag = ({ a }: { a: any }) => {
  const { t } = useTranslation();
  const s = a.common.status === 'postponed' ? { label: 'Отложена', color: TagColor.Indigo } : getActivityStatusMeta(a.common.status, t, a.common.type);
  return <Tag color={s.color} size="small" stroke classNames="lk2-status">{s.label}</Tag>;
};

// Карточка связи — как карточка списка, только компактнее: ID, тип, статус; название; ответственный и дата
const LinkCard = ({ a, onUnlink, unlinkLabel, onOpen = openActivity, label }: { a: any; onUnlink?: () => void; unlinkLabel?: string; onOpen?: (a: any) => void; label?: string }) => {
  const { t } = useTranslation();
  const type = getActivityTypeMeta(a.common.type, t);
  const id = `${a.common.parentId ? `${a.common.parentId}/` : ''}${a.common.id}`;
  return (
    <div className={cl('lk2-card', { 'is-closed': ['completed', 'cancelled'].includes(a.common.status) })} role="button" tabIndex={0}
      aria-label={label ?? `Открыть: ${a.common.title}`} onClick={() => onOpen(a)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(a); } }}>
      <div className="lk2-top">
        <Tag color={TagColor.Neutral} size="small">{`#${id}`}</Tag>
        <Tag color={type.color} size="small">{type.label}</Tag>
        <span className="lk2-end">
          <StatusTag a={a} />
          {onUnlink && (
            <span className="lk2-x" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
              <InfoTooltip info={unlinkLabel} position="left" content={(
                <button type="button" className="lk2-x-btn" aria-label={unlinkLabel} onClick={onUnlink}><Close width={16} height={16} /></button>
              )} />
            </span>
          )}
        </span>
      </div>
      <div className="lk2-title">{a.common.title}</div>
      <div className="lk2-foot"><span>{fio(owner(a))}</span><span>{dmy(isoDay(a))}</span></div>
    </div>
  );
};

const PickDialog = ({ self, linked, onClose }: { self: any; linked: Set<number>; onClose: () => void }) => {
  const index = useAgendaIndex();
  const w = WORD[self.common.type as 'task' | 'meeting'];
  const want = self.common.type === 'meeting' ? 'task' : 'meeting';
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/^#/, '');
    return [...(index?.values() ?? [])]
      // выполненные и отменённые не предлагаем — привязывают то, что ещё предстоит (вопрос PO)
      .filter((a) => a.common.type === want && !linked.has(Number(a.common.id)) && !['completed', 'cancelled'].includes(a.common.status))
      .filter((a) => !s || a.common.title.toLowerCase().includes(s) || String(a.common.id).startsWith(s))
      .sort((x, y) => isoDay(x).localeCompare(isoDay(y)));
  }, [index, q, want, linked]);
  const pick = (a: any) => {
    emitLink(Number(self.common.id), Number(a.common.id), true);
    toast(want === 'task' ? 'Задача привязана к встрече' : 'Встреча привязана к задаче');
    onClose();
  };
  return (
    <Dialog visible type="default" title={w.pick} onClose={onClose}>
      <div className="lk2-dialog">
        <div className="lk2-search"><SearchInput searchValue={q} setSearchValue={(v: any) => setQ(v)} placeholder={`${w.find} по названию или ID`} /></div>
        <div className={cl('lk2-pick-list', { 'is-scroll': list.length > 3 })}>
          {list.length ? list.map((a) => (
            <LinkCard key={a.common.id} a={a} onOpen={pick} label={`Привязать: ${a.common.title}`} />
          )) : (
            <div className="lk2-empty">{q ? `Ничего не нашли по запросу «${q}»` : want === 'task' ? 'Открытых задач, которые можно привязать, нет' : 'Предстоящих встреч, которые можно привязать, нет'}</div>
          )}
        </div>
      </div>
    </Dialog>
  );
};

export const LinkedSection = ({ activityId }: { activityId: number }) => {
  const cls = useClStyles();
  const index = useAgendaIndex();
  const [dialog, setDialog] = useState(false);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [all, setAll] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (creating) inputRef.current?.focus(); }, [creating]);
  const self = index?.get(Number(activityId));
  if (!index || !self) return null;
  const type = self.common.type as 'task' | 'meeting';
  const w = WORD[type];
  const want = type === 'meeting' ? 'task' : 'meeting';
  const ids: number[] = (self.common.links ?? []).map(Number);
  const linked = ids.map((id) => index.get(id)).filter((a) => a && a.common.type === want)
    .sort((x: any, y: any) => isoDay(x).localeCompare(isoDay(y)));
  const shown = all ? linked : linked.slice(0, SHOW);
  const unlinkLabel = type === 'meeting' ? 'Убрать из встречи' : 'Убрать из задачи';
  const create = () => {
    const v = title.trim(); if (!v) return;
    emitAddLinked(want, v, Number(activityId));
    toast(want === 'task' ? 'Задача создана и привязана к встрече' : 'Встреча создана и привязана к задаче');
    setTitle(''); setCreating(false);
  };
  return (
    <section className="lk2" aria-label={w.section} data-ux="links.section">
      <div className="lk2-head">
        <h4 className={`${cls.title} proto-cl-head lk2-h`}>{w.section}{linked.length > 0 && <span className={cls.titleCount}>{linked.length}</span>}</h4>
        {/* «Добавить связку» в макете; в карточке так же подписана кнопка УР, поэтому называем по тому, что добавляем */}
        <ButtonGroup size={IButton.Size.Small} color={IButton.Color.Secondary} iconLeft={<Plus width={16} height={16} />} positionX="right" isPortal
          options={[
            { text: 'Создать новую', onClick: () => setCreating(true) },
            { text: 'Привязать существующую', onClick: () => setDialog(true) },
          ] as any}>
          {want === 'task' ? 'Добавить задачу' : 'Добавить встречу'}
        </ButtonGroup>
      </div>
      {creating && (
        <div className="lk2-new">
          <input ref={inputRef} className="lk2-new-input" value={title} placeholder={w.make} aria-label={w.make}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') create(); if (e.key === 'Escape') { setCreating(false); setTitle(''); } }} />
          <div className="lk2-new-actions">
            <Button size={IButton.Size.Small} color={IButton.Color.Secondary} onClick={() => { setCreating(false); setTitle(''); }}>Отменить</Button>
            <Button size={IButton.Size.Small} color={IButton.Color.Primary} onClick={create} disabled={!title.trim()}>Добавить</Button>
          </div>
        </div>
      )}
      {linked.length > 0 && (
        <div className="lk2-list">
          {shown.map((a: any) => (
            <LinkCard key={a.common.id} a={a} unlinkLabel={unlinkLabel}
              onUnlink={() => { emitLink(Number(activityId), Number(a.common.id), false); toast(want === 'task' ? 'Задача убрана из встречи' : 'Встреча убрана из задачи'); }} />
          ))}
          {linked.length > SHOW && (
            <button type="button" className="lk2-more" onClick={() => setAll((v) => !v)}>{all ? 'Свернуть' : `Показать все (${linked.length})`}</button>
          )}
        </div>
      )}
      {dialog && <PickDialog self={self} linked={new Set(ids)} onClose={() => setDialog(false)} />}
    </section>
  );
};
