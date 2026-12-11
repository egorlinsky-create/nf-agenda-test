// ПРОТОТИП v43 (09.12): привязка задач к встречам и встреч к задачам в карточке — по макету UI-2026 SUP-395 (14793:41173).
// Встреча: блок «Задачи», задача: блок «Связанные встречи». «Добавить связку» → «Создать новую» (форма прямо в блоке) или
// «Привязать существующую» (модалка с поиском по названию и ID; уже привязанные исключены; нажатие на запись сразу сохраняет связь).
// Отвязка — крестик при наведении на карточку связи, подсказка «Убрать из встречи / задачи». Две первые связи, дальше «Показать все (N)».
// Задача к задаче: привязанная становится подзадачей («903 / 911»), к себе и к своему родителю привязать нельзя.
// Работает только в версии B (есть индекс записей); в версии A блока нет.
import React, { useEffect, useMemo, useState } from 'react';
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
import { ancestorsOf, showId, useAgendaIndex } from './agendaGroups';
import { idQuery, matchId } from './idSearch';
import './agenda-links.scss';
import { openActivity } from './agendaEdit';
import { AgendaAddItem, type AgendaAddItemPayload } from './AgendaAddItemProto';

export const emitLink = (a: number, b: number, on: boolean) =>
  window.dispatchEvent(new CustomEvent('proto:link', { detail: { a, b, on } }));
export const emitParent = (child: number, parent: number | null) =>
  window.dispatchEvent(new CustomEvent('proto:parent', { detail: { child, parent } }));
// v46 (Р6): создание из карточки — та же форма быстрого создания, что в списке (статус, ответственный, дата / метки встречи)
export const emitAddLinked = (payload: AgendaAddItemPayload, linkTo: number) =>
  window.dispatchEvent(new CustomEvent('proto:add-linked', { detail: { ...payload, linkTo } }));

const toast = (title: string) => notify.info({ title, type: 'success', icon: 'success' } as any);
const WORD = {
  task: { section: 'Связанные встречи и задачи', add: 'Добавить задачу или встречу', find: 'Найти', pick: 'Привязать задачу или встречу',
    makeHint: 'Новая задача станет подзадачей', pickHint: 'Найти задачу или встречу в списке', empty: 'Открытых задач и предстоящих встреч, которые можно привязать, нет' },
  meeting: { section: 'Задачи', add: 'Добавить задачу', find: 'Найти задачу', pick: 'Привязать задачу',
    makeHint: 'Задача сразу попадёт во встречу', pickHint: 'Найти задачу в списке', empty: 'Открытых задач, которые можно привязать, нет' },
};
const isClosedStatus = (a: any) => ['completed', 'cancelled'].includes(a.common.status);
const byDay = (x: any, y: any) => isoDay(x).localeCompare(isoDay(y));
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
  const id = showId(a);
  return (
    <div className={cl('lk2-card', { 'is-closed': ['completed', 'cancelled'].includes(a.common.status) })} role="button" tabIndex={0}
      aria-label={label ?? `Открыть: ${a.common.title}`} onClick={() => onOpen(a)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(a); } }}>
      <div className="lk2-top">
        <Tag color={TagColor.Neutral} size="small" classNames="proto-id">{`#${id}`}</Tag>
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

const PickDialog = ({ self, onClose }: { self: any; onClose: () => void }) => {
  const index = useAgendaIndex();
  const type = self.common.type as 'task' | 'meeting';
  const w = WORD[type];
  const selfId = Number(self.common.id);
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    if (!index) return [];
    const s = q.trim().toLowerCase();
    const id = idQuery(q);
    const linked = new Set<number>((self.common.links ?? []).map(Number));
    const above = new Set(ancestorsOf(index, selfId));
    // выполненные и отменённые не предлагаем — привязывают то, что ещё предстоит (вопрос PO).
    // Задача к задаче: не сама, не её родитель (цикл) и не чужая подзадача — родитель у задачи один
    const fits = (a: any) => {
      const other = Number(a.common.id);
      if (isClosedStatus(a) || other === selfId) return false;
      if (a.common.type === 'meeting') return type === 'task' && !linked.has(other);
      if (type === 'meeting') return !linked.has(other);
      return !a.common.parentId && !above.has(other);
    };
    return [...index.values()].filter(fits)
      .filter((a) => !s || a.common.title.toLowerCase().includes(s) || (!!id && matchId(a, id)))
      .sort(byDay);
  }, [index, q]);
  // Esc закрывает только модалку (аннотация макета), карточка остаётся открытой
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  const pick = (a: any) => {
    const other = Number(a.common.id);
    if (type === 'task' && a.common.type === 'task') { emitParent(other, selfId); toast('Задача привязана как подзадача'); }
    else { emitLink(selfId, other, true); toast(type === 'meeting' ? 'Задача привязана к встрече' : 'Встреча привязана к задаче'); }
    onClose();
  };
  return (
    <Dialog visible type="default" title={w.pick} onClose={onClose}>
      <div className="lk2-dialog">
        <div className="lk2-search"><SearchInput searchValue={q} setSearchValue={(v: any) => setQ(v)} placeholder={`${w.find} по названию или ID`} /></div>
        {type === 'task' && <div className="lk2-hint">Выбранная задача станет подзадачей</div>}
        <div className={cl('lk2-pick-list', { 'is-scroll': list.length > 3 })}>
          {list.length ? list.map((a) => (
            <LinkCard key={a.common.id} a={a} onOpen={pick} label={`Привязать: ${a.common.title}`} />
          )) : (
            <div className="lk2-empty">{q ? `Ничего не нашли по запросу «${q}»` : w.empty}</div>
          )}
        </div>
      </div>
    </Dialog>
  );
};

type Group = { key: string; title: string; list: any[]; unlinkLabel: string; unlink: (a: any) => void };

// группа связей: две первые карточки, дальше «Показать все (N)»
const LinkGroup = ({ group, titled }: { group: Group; titled: boolean }) => {
  const [all, setAll] = useState(false);
  const shown = all ? group.list : group.list.slice(0, SHOW);
  return (
    <div className="lk2-list">
      {titled && <div className="lk2-group">{group.title}</div>}
      {shown.map((a: any) => <LinkCard key={a.common.id} a={a} unlinkLabel={group.unlinkLabel} onUnlink={() => group.unlink(a)} />)}
      {group.list.length > SHOW && (
        <button type="button" className="lk2-more" onClick={() => setAll((v) => !v)}>{all ? 'Свернуть' : `Показать все (${group.list.length})`}</button>
      )}
    </div>
  );
};

const option = (title: string, hint: string) => <span className="lk2-opt">{title}<span className="lk2-opt-hint">{hint}</span></span>;

const Section = ({ self }: { self: any }) => {
  const cls = useClStyles();
  const index = useAgendaIndex()!;
  const [dialog, setDialog] = useState(false);
  const [creating, setCreating] = useState(false);
  const selfId = Number(self.common.id);
  const type = self.common.type as 'task' | 'meeting';
  const w = WORD[type];
  const ids: number[] = (self.common.links ?? []).map(Number);
  const linked = (want: string) => ids.map((id) => index.get(id)).filter((a) => a && a.common.type === want).sort(byDay);
  const unlinkPair = (text: string) => (a: any) => { emitLink(selfId, Number(a.common.id), false); toast(text); };
  const parent = type === 'task' && self.common.parentId ? index.get(Number(self.common.parentId)) : undefined;
  const subtasks = [...index.values()].filter((a) => Number(a.common.parentId) === selfId).sort(byDay);
  const all: Group[] = type === 'meeting'
    ? [{ key: 'task', title: 'Задачи', list: linked('task'), unlinkLabel: 'Убрать из встречи', unlink: unlinkPair('Задача убрана из встречи') }]
    : [
      { key: 'parent', title: 'Родительская задача', list: parent ? [parent] : [], unlinkLabel: 'Отвязать от родительской',
        unlink: () => { emitParent(selfId, null); toast('Задача больше не подзадача'); } },
      { key: 'sub', title: 'Подзадачи', list: subtasks, unlinkLabel: 'Убрать из подзадач',
        unlink: (a: any) => { emitParent(Number(a.common.id), null); toast('Задача убрана из подзадач'); } },
      { key: 'meeting', title: 'Встречи', list: linked('meeting'), unlinkLabel: 'Убрать из задачи', unlink: unlinkPair('Встреча убрана из задачи') },
    ];
  const groups = all.filter((g) => g.list.length);
  const total = groups.reduce((n, g) => n + g.list.length, 0);
  const create = async (payload: AgendaAddItemPayload) => {
    emitAddLinked(payload, selfId);
    toast(type === 'meeting' ? 'Задача создана и привязана к встрече'
      : payload.type === 'task' ? 'Подзадача создана' : 'Встреча создана и привязана к задаче');
    setCreating(false);
  };
  return (
    <section className="lk2" aria-label={w.section} data-ux="links.section">
      <div className="lk2-head">
        <h4 className={`${cls.title} proto-cl-head lk2-h`}>{w.section}{total > 0 && <span className={cls.titleCount}>{total}</span>}</h4>
        {/* «Добавить связку» в макете; в карточке так же подписана кнопка УР, поэтому называем по тому, что добавляем */}
        <ButtonGroup size={IButton.Size.Small} color={IButton.Color.Secondary} iconLeft={<Plus width={16} height={16} />} positionX="right" isPortal
          options={[
            { text: option('Создать новую', w.makeHint), onClick: () => setCreating(true) },
            { text: option('Привязать существующую', w.pickHint), onClick: () => setDialog(true) },
          ] as any}>
          {w.add}
        </ButtonGroup>
      </div>
      {/* как быстрое создание в списке: из задачи — «Задача / Встреча», во встрече — только задача */}
      {creating && (
        <div className="lk2-new">
          <AgendaAddItem defaultOpen lockType={type === 'meeting' ? 'task' : undefined} onAdd={create} onCancel={() => setCreating(false)} />
        </div>
      )}
      {groups.map((g) => <LinkGroup key={g.key} group={g} titled={type === 'task'} />)}
      {dialog && <PickDialog self={self} onClose={() => setDialog(false)} />}
    </section>
  );
};

export const LinkedSection = ({ activityId }: { activityId: number }) => {
  const self = useAgendaIndex()?.get(Number(activityId));
  // key — чтобы форма и «Показать все» не переезжали в другую карточку
  return self ? <Section key={self.common.id} self={self} /> : null;
};
