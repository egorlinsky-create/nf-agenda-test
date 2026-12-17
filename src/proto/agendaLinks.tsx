// ПРОТОТИП v43 (09.12): привязка задач к встречам и встреч к задачам в карточке — по макету UI-2026 SUP-395 (14793:41173).
// Встреча: блок «Задачи», задача: блок «Связанные встречи». «Добавить связку» → «Создать новую» (форма прямо в блоке) или
// «Привязать существующую» (модалка с поиском по названию и ID; уже привязанные исключены; нажатие на запись сразу сохраняет связь).
// Отвязка — крестик при наведении на карточку связи, подсказка «Убрать из встречи / задачи». Две первые связи, дальше «Показать все (N)».
// Задача к задаче: привязанная становится подзадачей («903 / 911»), к себе и к своему родителю привязать нельзя.
// Работает только в версии B (есть индекс записей); в версии A блока нет.
import React, { useEffect, useMemo, useState } from 'react';
import cl from 'classnames';
import { Button, ButtonGroup, IButton } from '@finance/toolkit/button';
import { Dialog } from '@finance/toolkit/dialog';
import { notify } from '@finance/toolkit/notify';
import { FilterAdjust, Plus } from '@finance/icons';
import { SearchInput } from 'C:/NF/libs/personal-account/connectors/common/filters/items/src/lib/SearchInput/SearchInput';
import { MiniCard } from './MiniCard';
import { useStyles as useClStyles } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/AgendaItemDetails/CheckList/CheckList.styles';
import { ancestorsOf, useAgendaIndex } from './agendaGroups';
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
  task: { section: 'Связанные встречи и задачи', add: 'Добавить связку', find: 'Найти', pick: 'Привязать задачу или встречу',
    makeHint: 'Новая задача станет подзадачей', pickHint: 'Найти задачу или встречу в списке', empty: 'Открытых задач и предстоящих встреч, которые можно привязать, нет' },
  meeting: { section: 'Связанные встречи и задачи', add: 'Добавить связку', find: 'Найти встречу или задачу', pick: 'Привязать встречу или задачу',
    makeHint: 'Задача сразу попадёт во встречу', pickHint: 'Найти задачу или встречу в списке', empty: 'Открытых задач и предстоящих встреч, которые можно привязать, нет' },
};
const isClosedStatus = (a: any) => ['completed', 'cancelled'].includes(a.common.status);
const byDay = (x: any, y: any) => isoDay(x).localeCompare(isoDay(y));
const SHOW = 2;
const isoDay = (a: any) => String(a.indicators?.displayDate ?? a.task?.plannedDueDate ?? a.meeting?.meetingStartAt ?? '').slice(0, 10);
const PickDialog = ({ self, onClose }: { self: any; onClose: () => void }) => {
  const index = useAgendaIndex();
  const type = self.common.type as 'task' | 'meeting';
  const w = WORD[type];
  const selfId = Number(self.common.id);
  const [q, setQ] = useState('');
  // v73 (Милена 16.12): у задачи в окне и задачи, и встречи скопом — иконка-фильтр по типу; у встречи предлагаются только задачи, фильтра нет
  const [kind, setKind] = useState<'all' | 'task' | 'meeting'>('all');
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
      // встреча привязывается и к встрече (макет 16694:12662, допущение: связь двусторонняя, видна в блоке обеих)
      if (a.common.type === 'meeting') return !linked.has(other);
      if (type === 'meeting') return !linked.has(other);
      return !a.common.parentId && !above.has(other);
    };
    return [...index.values()].filter(fits).filter((a) => kind === 'all' || a.common.type === kind)
      .filter((a) => !s || a.common.title.toLowerCase().includes(s) || (!!id && matchId(a, id)))
      .sort(byDay);
  }, [index, q, kind]);
  const KIND_OPTS: { v: 'all' | 'task' | 'meeting'; text: string }[] = [{ v: 'all', text: 'Все' }, { v: 'task', text: 'Задачи' }, { v: 'meeting', text: 'Встречи' }];
  const kindOptions = KIND_OPTS.map(({ v, text }) => ({
    id: v, onClick: () => setKind(v),
    text: (
      <button type="button" className={cl('pf-sort-item', { on: v === kind })} aria-pressed={v === kind}>
        <span className="pf-sort-text">{text}</span>
      </button>
    ),
  }));
  // Esc закрывает только модалку (аннотация макета), карточка остаётся открытой
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      // открыто меню фильтра: Esc закрывает только его (клик мимо меню внутри окна), окно остаётся
      const menu = document.querySelector<HTMLElement>('.pf-sort-menu');
      if (menu && menu.getClientRects().length && getComputedStyle(menu).visibility !== 'hidden') {
        const inside = document.querySelector<HTMLElement>('.lk2-dialog');
        ['mousedown', 'mouseup', 'click'].forEach((type) => inside?.dispatchEvent(new MouseEvent(type, { bubbles: true })));
        return;
      }
      onClose();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  const pick = (a: any) => {
    const other = Number(a.common.id);
    if (type === 'task' && a.common.type === 'task') { emitParent(other, selfId); toast('Задача привязана как подзадача'); }
    else { emitLink(selfId, other, true); toast(a.common.type === 'meeting' ? (type === 'meeting' ? 'Встреча привязана к встрече' : 'Встреча привязана к задаче') : 'Задача привязана к встрече'); }
    onClose();
  };
  return (
    <Dialog visible type="default" title={w.pick} onClose={onClose}>
      <div className="lk2-dialog">
        <div className="lk2-search">
          <div className="lk2-search-field"><SearchInput searchValue={q} setSearchValue={(v: any) => setQ(v)} placeholder={w.find} /></div>
          {(
            <div className={cl('pf-filter-btn', { applied: kind !== 'all' })} title="Фильтр по типу">
              <ButtonGroup iconLeft={<FilterAdjust />} size={IButton.Size.Medium} color={IButton.Color.Secondary} positionX="right" isSquareButton isPortal
                ariaLabel={`Фильтр по типу: ${KIND_OPTS.find((o) => o.v === kind)!.text}`} optionsMenuClassName="pf-sort-menu lk2-kind-menu" options={kindOptions as any} />
              {kind !== 'all' && <span className="pf-dot-badge" aria-hidden="true" />}
            </div>
          )}
        </div>
        {type === 'task' && kind !== 'meeting' && <div className="lk2-hint">Выбранная задача станет подзадачей</div>}
        <div className={cl('lk2-pick-list', { 'is-scroll': list.length > 3 })}>
          {list.length ? list.map((a) => (
            <MiniCard key={a.common.id} a={a} onOpen={pick} label={`Привязать: ${a.common.title}`} />
          )) : (
            <div className="lk2-nothing" data-ux="links.nothing">
              {q.trim() ? (
                <>
                  <p className="lk2-nothing-title">Ничего не найдено</p>
                  <p className="lk2-nothing-text">{`По запросу «${q.trim()}» ${kind === 'meeting' ? 'встреч' : kind === 'task' ? 'задач' : 'задач и встреч'} нет. Измени запрос${kind === 'all' ? '' : ' или выбери другой тип'}.`}</p>
                </>
              ) : kind !== 'all' ? (
                // тип выбран, поиска нет, записей этого типа нет — текст из макета, шаг 8 (17.12)
                <>
                  <p className="lk2-nothing-title">{kind === 'meeting' ? 'Встреч' : 'Задач'} для привязки нет</p>
                  <p className="lk2-nothing-text">{kind === 'meeting' ? 'Выбери «Задачи» или сбрось фильтр.' : 'Выбери «Встречи» или сбрось фильтр.'}</p>
                </>
              ) : <div className="lk2-empty">{w.empty}</div>}
            </div>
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
      {shown.map((a: any) => <MiniCard key={a.common.id} a={a} onOpen={openActivity} unlinkLabel={group.unlinkLabel} onUnlink={() => group.unlink(a)} />)}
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
    ? [
      { key: 'task', title: 'Задачи', list: linked('task'), unlinkLabel: 'Убрать из встречи', unlink: unlinkPair('Задача убрана из встречи') },
      { key: 'meeting', title: 'Встречи', list: linked('meeting'), unlinkLabel: 'Убрать из связей', unlink: unlinkPair('Встреча убрана из связей') },
    ]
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
      {/* пустое состояние по макету 16691:15669 (в макете у встречи «Задач пока нет»; теперь встреча связывается и со встречами, и с задачами, поэтому у обоих «Встреч и задач пока нет» — решение 17.12) */}
      {!total && !creating && <div className="lk2-none">Встреч и задач пока нет</div>}
      {groups.map((g) => <LinkGroup key={g.key} group={g} titled={type === 'task' || groups.length > 1} />)}
      {dialog && <PickDialog self={self} onClose={() => setDialog(false)} />}
    </section>
  );
};

export const LinkedSection = ({ activityId }: { activityId: number }) => {
  const self = useAgendaIndex()?.get(Number(activityId));
  // key — чтобы форма и «Показать все» не переезжали в другую карточку
  return self ? <Section key={self.common.id} self={self} /> : null;
};
