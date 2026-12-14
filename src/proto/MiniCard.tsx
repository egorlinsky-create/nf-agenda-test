// v55 (14.12): одна мини-карточка для всех списков связей (выпадашка в списке, блок в карточке, модалка привязки, подзадачи).
// Макет UI-2026: «Мини-карточка / Задачи» 12246:169684, «Мини-карточка / Встречи» 12246:169321, связи SUP-395 14793:41173,
// «Card / Decision item / УР» 12241:220395. Сверху ID и тип, справа статус; название; снизу люди, справа счётчики и дата с «П» / «Ф».
import React from 'react';
import cl from 'classnames';
import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { Tag, TagColor } from '@finance/toolkit/tag';
import { UserLogo, Badge, BadgeColor } from '@finance/toolkit/lib';
import { InfoTooltip } from '@finance/toolkit/info-tooltip';
import { Checklist, Close, Comments } from '@finance/icons';
import { DATE_TIME_UI_FORMAT, DATE_UI_FORMAT, getDate, getDayText, getFullName } from '@finance/utils';
import { getActivityStatusMeta, getActivityTypeMeta } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/constants/activityMeta';
import { showId } from './agendaGroups';
import './agenda-links.scss';

const isClosed = (status: string) => status === 'completed' || status === 'cancelled';

// дата записи — та же, что в карточке списка: у выполненной задачи и завершённой встречи факт, у остальных план
const dateOf = (a: any) => {
  const { type, status } = a.common;
  const meeting = type === 'meeting';
  const fact = status === 'completed' ? (meeting ? a.meeting?.meetingFactDate : a.task?.actualDueDate) : null;
  const raw = fact ?? (meeting ? a.meeting?.meetingStartAt : a.task?.plannedDueDate);
  const date = raw ? getDate(raw) : null;
  if (!date) return null;
  const end = meeting && !fact && a.meeting?.meetingEndAt ? getDate(a.meeting.meetingEndAt) : null;
  const text = format(date, meeting ? DATE_TIME_UI_FORMAT : DATE_UI_FORMAT) + (end ? ` - ${format(end, 'HH:mm')}` : '');
  const kind: 'plan' | 'fact' | null = status === 'cancelled' ? null : status === 'completed' ? 'fact' : 'plan';
  return { text, kind, tip: `${meeting ? 'Дата встречи' : 'Дата выполнения'}${kind ? (kind === 'fact' ? ' факт' : ' план') : ''}` };
};

const People = ({ a }: { a: any }) => {
  const meeting = a.common.type === 'meeting';
  const list: any[] = (meeting ? a.meeting?.participants ?? [] : [a.task?.responsible]).filter(Boolean);
  if (!list.length) return <span className="lk2-people">{meeting ? 'Без участников' : 'Без ответственного'}</span>;
  return (
    <span className="lk2-people" title={list.map((u) => getFullName(u)).join(', ')}>
      {list.slice(0, 3).map((u) => <UserLogo key={u.kratosId} user={u} size="small" />)}
      {list.length === 1 && <span className="lk2-name">{getFullName(list[0])}</span>}
      {list.length > 3 && <span className="lk2-name">{`+${list.length - 3}`}</span>}
    </span>
  );
};

type Props = { a: any; onOpen: (a: any) => void; label?: string; onUnlink?: () => void; unlinkLabel?: string };

export const MiniCard = ({ a, onOpen, label, onUnlink, unlinkLabel }: Props) => {
  const { t } = useTranslation();
  const { type, status, title } = a.common;
  const typeMeta = getActivityTypeMeta(type, t);
  const s = status === 'postponed' ? { label: 'Отложена', color: TagColor.Indigo } : getActivityStatusMeta(status, t, type);
  const date = dateOf(a);
  const i = a.indicators ?? {};
  const overdue = !isClosed(status) && status !== 'postponed' && i.isOverdue && i.overdueDays > 0
    ? `${i.overdueDays} ${getDayText(i.overdueDays, true).trim()}` : '';
  return (
    <div className={cl('lk2-card', { 'is-closed': isClosed(status) })} role="button" tabIndex={0}
      aria-label={label ?? `Открыть: ${title}`} onClick={() => onOpen(a)}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(a); } }}>
      <div className="lk2-top">
        <Tag color={TagColor.Neutral} size="small" classNames="proto-id">{`#${showId(a)}`}</Tag>
        <Tag color={typeMeta.color} size="small">{typeMeta.label}</Tag>
        <span className="lk2-end">
          <Tag color={s.color} size="small" stroke classNames="lk2-status">{s.label}</Tag>
          {onUnlink && (
            <span className="lk2-x" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
              <InfoTooltip info={unlinkLabel} position="left" content={(
                <button type="button" className="lk2-x-btn" aria-label={unlinkLabel} onClick={onUnlink}><Close width={16} height={16} /></button>
              )} />
            </span>
          )}
        </span>
      </div>
      <div className="lk2-title">{title}</div>
      <div className="lk2-foot">
        <People a={a} />
        <span className="lk2-meta">
          {i.checklist?.total > 0 && <span className="lk2-metric"><Checklist width={16} height={16} />{`${i.checklist.completed}/${i.checklist.total}`}</span>}
          {!!i.comments?.unreadCount && <span className="lk2-metric"><Comments width={16} height={16} />{`+${i.comments.unreadCount}`}</span>}
          {date && (
            <span className="lk2-metric" title={date.tip}>
              {date.kind && <Badge color={date.kind === 'fact' ? BadgeColor.Primary : BadgeColor.Neutral} classNames="pa-pf">{date.kind === 'fact' ? 'Ф' : 'П'}</Badge>}
              {date.text}
              {overdue && <span title={`Просрочено на ${overdue}`}><Badge color={BadgeColor.Negative}>{overdue}</Badge></span>}
            </span>
          )}
        </span>
      </div>
    </div>
  );
};

const UR_STATUS: Record<string, { label: string; color: TagColor }> = {
  draft: { label: 'Черновик', color: TagColor.Neutral }, inProgress: { label: 'В работе', color: TagColor.Indigo },
  paused: { label: 'На паузе', color: TagColor.Neutral }, completed: { label: 'Выполнено', color: TagColor.Neutral }, cancelled: { label: 'Отменено', color: TagColor.Neutral },
};

// решение: название и статус (дата и счётчик связей есть в макете, но в данных прототипа их нет — не выдумываем)
export const DecisionMiniCard = ({ d }: { d: any }) => {
  const s = UR_STATUS[d.status];
  return (
    <div className={cl('lk2-card is-static', { 'is-closed': isClosed(d.status) })} title={d.objective ? `Цель: ${d.objective.title}` : 'Без цели'}>
      <div className="lk2-top">
        <div className="lk2-title">{d.title}</div>
        {s && <span className="lk2-end"><Tag color={s.color} size="small" stroke>{s.label}</Tag></span>}
      </div>
    </div>
  );
};
