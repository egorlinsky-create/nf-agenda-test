'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';
import cl from 'classnames';
import { labelTags } from './meetingLabels';
import {
  UserLogo, Badge, BadgeColor,
} from '@finance/toolkit/lib';
import { Tag, TagColor } from '@finance/toolkit/tag';
import { InfoTooltip } from '@finance/toolkit/info-tooltip';
import { Bell, Checklist, Comments } from '@finance/icons';
import { useStyles } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/AgendaList/AgendaListItem/AgendaListItem.styles';
import { commonPA } from '@finance/personal-account/proxy';
import React from 'react';
import { PeopleControl, StatusControl, openActivity } from './agendaEdit';
import { showId } from './agendaGroups';
import { DateControl, LinksControl, isPeriodVariant } from './agendaListExtras';
import './agenda-views.scss';
import { IAgenda } from '@finance/personal-account/connectors/agenda/types';
import {
  DATE_TIME_UI_FORMAT,
  DATE_UI_FORMAT,
  TIME_FORMAT,
  getDate,
  getDayText,
  getFullName,
} from '@finance/utils';
import {
  getActivityStatusMeta,
  getActivityTypeMeta,
} from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/constants/activityMeta';
import { useIsRecentlyCreated } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/AgendaList/AgendaListItem/useIsRecentlyCreated';

type AgendaListItemProps = {
  activity: IAgenda.ActivityPreview;
};

const MAX_PARTICIPANTS_AVATARS = 3;

const TooltipContent = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => (
  <span
    className={className}
    onClick={(event) => event.stopPropagation()}
  >
    {children}
  </span>
);

export const AgendaListItem = ({
  activity,
}: AgendaListItemProps) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const { common, task, meeting, indicators } = activity;
  const isMeeting = common.type === 'meeting';

  const typeMeta = getActivityTypeMeta(common.type, t);
  // UXU-54: статус «Отложена» (нет в API) — тег Indigo; неизвестный статус — нейтрально, а не как «Запланирована»
  const isPostponed = common.status === 'postponed';
  const knownStatus = ['draft', 'planned', 'in_progress', 'completed', 'cancelled'].includes(common.status);
  const statusMeta = isPostponed ? { label: 'Отложена', color: TagColor.Indigo }
    : knownStatus ? getActivityStatusMeta(common.status, t, common.type) : { label: String(common.status), color: TagColor.Neutral };
  const isInactive = common.status === 'completed' || common.status === 'cancelled';
  const isRecentlyCreated = useIsRecentlyCreated(common.createdAt);
  const dateLabelColor = indicators.displayDateType === 'actual'
    ? TagColor.Primary
    : TagColor.Neutral;

  const owner = task?.responsible ?? common.createdBy;
  const ownerName = getFullName(owner);

  const participants = useMemo(
    () => (meeting?.participants ?? []).slice(0, MAX_PARTICIPANTS_AVATARS),
    [meeting?.participants]
  );

  const contentTypeTags = useMemo(
    () => labelTags(meeting?.contentTypes ?? (task as any)?.contentTypes),
    [meeting?.contentTypes, (task as any)?.contentTypes, t]
  );

  const displayDate = useMemo(() => {
    if (isMeeting) {
      // v46 (Р7): у завершённой встречи в версии B — фактическая дата и время
      const factRaw = isPeriodVariant() && common.status === 'completed' ? (meeting as any)?.meetingFactDate : null;
      if (factRaw) { const fd = getDate(factRaw); return fd ? format(fd, DATE_TIME_UI_FORMAT) : factRaw; }
      const startRaw = indicators.displayDate ?? meeting?.meetingStartAt ?? null;
      const endRaw = indicators.displayDateEnd ?? meeting?.meetingEndAt ?? null;

      if (!startRaw) {
        return '';
      }

      const startDate = getDate(startRaw);

      if (!startDate) {
        return startRaw;
      }

      const startFormatted = format(startDate, DATE_TIME_UI_FORMAT);
      const endDate = endRaw ? getDate(endRaw) : null;

      if (!endDate) {
        return startFormatted;
      }

      return `${startFormatted} - ${format(endDate, TIME_FORMAT)}`;
    }

    // v46 (Р7): у выполненной задачи в версии B — фактическая дата
    const factDue = isPeriodVariant() && common.status === 'completed' ? task?.actualDueDate : null;
    const rawDate =
      factDue
      ?? indicators.displayDate
      ?? task?.plannedDueDate
      ?? task?.actualDueDate
      ?? null;

    if (!rawDate) {
      return '';
    }

    const date = getDate(rawDate);

    return date ? format(date, DATE_UI_FORMAT) : rawDate;
  }, [
    indicators.displayDate,
    indicators.displayDateEnd,
    isMeeting,
    meeting?.meetingEndAt,
    meeting?.meetingStartAt,
    task?.actualDueDate,
    task?.plannedDueDate,
    common.status,
  ]);

  const daysLeft = indicators.daysLeft ?? null;
  const hasDaysLeft = !isInactive
    && !isPostponed
    && !indicators.isOverdue
    && daysLeft !== null
    && daysLeft > 0;
  const showOverdueBadge = !isInactive
    && !isPostponed
    && indicators.isOverdue
    && indicators.overdueDays > 0;

  const idTooltip = common.parentId ? `Подзадача задачи ${common.parentId}` : isMeeting ? t('ID встречи') : t('ID задачи');
  const daysLeftTooltip = hasDaysLeft
    ? t('Осталось {{count}}{{dayLabel}}', {
      count: daysLeft,
      dayLabel: getDayText(daysLeft, true),
    })
    : '';
  const overdueTooltip = isMeeting
    ? t('Просрочена дата встречи')
    : t('Просрочена дата выполнения');
  const overdueBadgeLabel = `${indicators.overdueDays} ${getDayText(indicators.overdueDays, true).trim()}`;
  // 11.12: в бейдже только «13 дн.», без слова «Просрочено» (решение 08.12); бейдж — часть элемента даты (одна группа, 4 px внутри)
  const overdueBadgeText = overdueBadgeLabel;
  const overdueTip = isPeriodVariant() ? `Просрочено на ${overdueBadgeLabel}` : overdueTooltip;

  // v46 (Р7, UI-2026 18:83608): перед датой бейдж «П» — плановая дата, «Ф» — фактическая. Запланированная, черновик, в работе — «П»;
  // выполненная задача / завершённая встреча — «Ф». Отменённая (решение Милены 15.12): была запланирована — «П»; если факт уже зафиксирован — «Ф».
  const pfKind: 'plan' | 'fact' | null = !isPeriodVariant() ? null
    : common.status === 'completed' || (common.status === 'cancelled' && indicators.displayDateType === 'actual') ? 'fact' : 'plan';
  const pfTooltip = pfKind ? `${isMeeting ? 'Дата встречи' : 'Дата выполнения'} ${pfKind === 'fact' ? 'факт' : 'план'}` : '';

  // v52: задача в связке со встречей — подсвечена дата встречи, своя дата задачи серым
  const bundle = (activity as any).protoMeeting as { at: string | null; fact: boolean; cancelled: boolean } | undefined;
  const bundleDate = bundle?.at ? getDate(bundle.at) : null;
  const bundleText = bundleDate ? format(bundleDate, DATE_TIME_UI_FORMAT) : '';
  const bundleKind = !bundle ? null : bundle.fact ? 'fact' : 'plan';
  const bundleTip = `Дата встречи${bundleKind ? (bundleKind === 'fact' ? ' факт' : ' план') : ''}`;

  const checklistCounter = indicators.checklist;
  const checklistLabel = checklistCounter
    && checklistCounter.total > 0
    ? `${checklistCounter.completed}/${checklistCounter.total}`
    : null;

  // UXU-57: подсветка записи, пока открыта её карточка (в т.ч. из правого блока) + прокрутка к ней
  const [isActive, setIsActive] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = (e: Event) => {
      const on2 = (e as CustomEvent).detail === common.id;
      setIsActive(on2);
      if (on2) cardRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    window.addEventListener('proto:active-activity', on);
    return () => window.removeEventListener('proto:active-activity', on);
  }, [common.id]);

  // ПРОТОТИП: открываем живую карточку в этом же окне (общий прототип «список + фильтры + карточка») вместо перехода по хэшу
  const handleClick = () => openActivity(activity);
  const handleKeyDown: React.KeyboardEventHandler<HTMLDivElement> = (event) => {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }
    event.preventDefault();
    handleClick();
  };

  return (
    <div
      ref={cardRef}
      className={cl(styles.card, 'proto-card', isActive && 'proto-card-active', {
        [styles.cardInactive]: isInactive,
        [styles.cardMeeting]: isMeeting && !isInactive,
        [styles.cardNew]: isRecentlyCreated,
        'proto-bundle-start': !!(activity as any).protoBundleStart,
      })}
      tabIndex={0}
      role="button"
      aria-label={`Открыть карточку ${common.id}`}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      <div className={styles.cardTop}>
        <div className={styles.labels}>
          <InfoTooltip
            classNameWrap={styles.labelTooltip}
            info={idTooltip}
            content={(
              <TooltipContent className={styles.tooltipWrap}>
                <Tag
                  color={TagColor.Neutral}
                  size="small"
                  classNames={styles.labelTag}
                >
                  <span data-proto="id" className="proto-id">{`#${showId(activity)}`}</span>
                </Tag>
              </TooltipContent>
            )}
          />
          <Tag
            color={typeMeta.color}
            size="small"
            classNames={styles.labelTag}
          >
            {typeMeta.label}
          </Tag>
          {contentTypeTags.map((contentTypeTag) => (
            <Tag
              key={contentTypeTag.value}
              color={contentTypeTag.color}
              size="small"
              classNames={styles.labelTag}
            >
              {contentTypeTag.label}
            </Tag>
          ))}
          {/* v39: в версии B тега нет — УР показаны в «Связях» (скрепка со счётчиком) */}
          {/* ПРОТОТИП 08.12: УР в карточке (обратная связь ФД: «нужно видеть в списке задач УР»); первое УР и «+N» */}
          {!!common.decisions?.length && !isPeriodVariant() && (
            <Tag
              color={TagColor.Neutral}
              size="small"
              classNames={styles.labelTag}
            >
              {`УР: ${common.decisions[0].title.length > 32 ? `${common.decisions[0].title.slice(0, 31)}…` : common.decisions[0].title}${common.decisions.length > 1 ? ` +${common.decisions.length - 1}` : ''}`}
            </Tag>
          )}
          {isRecentlyCreated && (
            <Tag
              color={TagColor.Indigo}
              size="small"
              classNames={styles.labelTag}
            >
              {t('Новая')}
            </Tag>
          )}
        </div>
        <StatusControl activity={activity} />
      </div>

      <div data-proto="title" className={cl(styles.title, {
        [styles.titleInactive]: isInactive,
      })}
      >
        {common.title}
      </div>

      <div className={styles.footer}>
        <PeopleControl activity={activity}>
          {isMeeting ? (
            participants.length === 1 ? (
              <span className={styles.owner}><UserLogo user={participants[0]} size="small" /><span className={styles.ownerName}>{getFullName(participants[0])}</span></span>
            ) : participants.length ? (
              <span className={styles.participants}>{participants.map((participant) => <UserLogo key={participant.kratosId} user={participant} size="small" />)}</span>
            ) : <span className={styles.ownerName}>Добавить участников</span>
          ) : (
            <span className={styles.owner}><UserLogo user={owner} size="small" /><span className={styles.ownerName}>{ownerName}</span></span>
          )}
        </PeopleControl>
        <div className={styles.footerRight}>
          {/* ПРОТОТИП: напоминание клиенту по задаче — колокольчик, дата и время в подсказке */}
          {(activity as any).protoReminder && (
            <div className={styles.footerRightItem} data-proto="reminder-bell">
              <InfoTooltip
                info={(activity as any).protoReminder}
                content={(
                  <TooltipContent className="proto-reminder-bell">
                    <Bell width={20} height={20} color="#94A3B8" />
                  </TooltipContent>
                )}
              />
            </div>
          )}
          {checklistLabel && (
            <div className={styles.footerRightItem}>
              <Checklist width={20} height={20} color="#94A3B8" />
              <Tag
                color={TagColor.Neutral}
                size="small"
              >
                {checklistLabel}
              </Tag>
            </div>
          )}
          {!!indicators.comments?.unreadCount && (
            <div className={styles.footerRightItem}>
              <Comments width={20} height={20} color="#94A3B8" />
              <Tag
                color={TagColor.Indigo}
                size="small"
              >
                {`+${indicators.comments.unreadCount}`}
              </Tag>
            </div>
          )}
          <LinksControl activity={activity} />
          {bundleText && (
            <div className={styles.footerRightItem}>
              <span className="pa-meet" role="group" aria-label={`${bundleTip}: ${bundleText}`} title={bundleTip}>
                {bundleKind && <Badge color={bundleKind === 'fact' ? BadgeColor.Primary : BadgeColor.Neutral} classNames="pa-pf">{bundleKind === 'fact' ? 'Ф' : 'П'}</Badge>}
                <span className={styles.date}>{bundleText}</span>
              </span>
            </div>
          )}
          {displayDate && (
            <div className={styles.footerRightItem}>
              <DateControl activity={activity}>
              {indicators.displayDateLabel && (
                <Tag
                  color={dateLabelColor}
                  size="small"
                  stroke
                >
                  {indicators.displayDateLabel}
                </Tag>
              )}
              {bundleText ? (
                // v67 (15.12): своя дата задачи в связке — тоже с буквой П или Ф, без слов «срок» и «выполнена»: буква уже говорит, план это или факт
                <span className={cl('pa-dt', 'pa-own')} title={pfTooltip || 'Дата выполнения'}>
                  {pfKind && <Badge color={pfKind === 'fact' ? BadgeColor.Primary : BadgeColor.Neutral} classNames="pa-pf">{pfKind === 'fact' ? 'Ф' : 'П'}</Badge>}
                  <span className={styles.date}>{displayDate}</span>
                </span>
              ) : pfKind ? (
                <InfoTooltip
                  info={hasDaysLeft ? `${pfTooltip}. ${daysLeftTooltip}` : pfTooltip}
                  content={(
                    <span className="pa-dt" data-proto="date-pf">
                      <Badge color={pfKind === 'fact' ? BadgeColor.Primary : BadgeColor.Neutral} classNames="pa-pf">{pfKind === 'fact' ? 'Ф' : 'П'}</Badge>
                      <span className={styles.date}>{displayDate}</span>
                    </span>
                  )}
                />
              ) : hasDaysLeft ? (
                <InfoTooltip
                  info={daysLeftTooltip}
                  content={(
                    <TooltipContent className={styles.date}>
                      {displayDate}
                    </TooltipContent>
                  )}
                />
              ) : (
                <div className={styles.date}>
                  {displayDate}
                </div>
              )}
              {showOverdueBadge && (
                <InfoTooltip
                  info={overdueTip}
                  content={(
                    <span className="pa-overdue">
                      <Badge color={BadgeColor.Negative}>
                        {overdueBadgeText}
                      </Badge>
                    </span>
                  )}
                />
              )}
              </DateControl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
