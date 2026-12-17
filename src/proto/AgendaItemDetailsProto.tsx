'use client';

import { IAgenda } from '@finance/personal-account/connectors/agenda/types';
import { useStyles } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/AgendaItemDetails/AgendaItemDetails.styles';
import cl from 'classnames';
import { useLabels } from './meetingLabels';
import { LabelsField } from './meetingLabelsUI';
import type { PersonField } from './AgendaPeopleField';
import {
  EditFieldDate,
  EditFieldDateWithTime,
  EditFieldFinalSelect,
  EditFieldFinalSelectRemote,
  EditFieldText,
  EditFieldTextArea,
  EditFieldCardTitle,
} from '@finance/toolkit/edit-fields';
import type { IFinalSelect } from '@finance/toolkit/final-select';
import { useTranslation } from 'react-i18next';
import {
  useMemo, useRef, type ReactNode,
} from 'react';
import { EditFieldContext, IEditFieldContext } from '@finance/contexts';
import { ButtonGroup, IButton } from '@finance/toolkit/button';
import {
  Eye, EyeClosed, Settings,
} from '@finance/icons';
import { getFullName, reformatDateToUi } from '@finance/utils';
import { Tag } from '@finance/toolkit/tag';
import {
  getActivityTypeMeta,
  getActivityTypeOptions,
} from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/constants/activityMeta';
import {
  PRESENTATION_URL_MAX_LENGTH,
  RESULT_MAX_LENGTH,
} from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/constants/fieldLimits';
import { httpUrl } from '@finance/validation';
import { CheckList, type ChecklistActions } from './CheckListProto';
import { LinkedSection } from './agendaLinks';
import { Alert } from '@finance/toolkit/alert';
import {
  Badge, BadgeColor, BadgeType, UserLogo,
} from '@finance/toolkit/lib';
import {
  AgendaDecisions,
  type AgendaDecisionCreatePayload,
  type AgendaDecisionObjectiveOption,
  type AgendaDecisionOption,
} from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/AgendaItemDetails/AgendaDecisions';

type AccountingInstrumentSelectOption = {
  label: string;
  value: string;
};

interface IProps {
  activity?: IAgenda.ActivityDetails;
  accountingInstrumentOptions?: AccountingInstrumentSelectOption[];
  decisionOptions?: AgendaDecisionOption[];
  objectiveOptions?: AgendaDecisionObjectiveOption[];
  canCreateDecision?: boolean;
  onAttachDecision?: (decisionId: number) => void;
  onDetachDecision?: (decisionId: number) => void;
  onCreateDecision?: (payload: AgendaDecisionCreatePayload) => Promise<void> | void;
  updateField: (name: string, id: string, value: unknown) => void;
  checklistActions: ChecklistActions;
  onPlannedResultEdit?: () => void;
  onPresentationOpen?: () => void;
  isEditable?: boolean;
  /** Только платформа (реестр задач): показать поле «Клиент». */
  showCustomer?: boolean;
  onCustomerClick?: () => void;
  /** ПРОТОТИП (02.11): участники у задачи, напоминание клиенту, перетаскивание чек-листа */
  proto?: {
    taskParticipants?: IAgenda.User[];
    renderPeople?: (field: PersonField, users: IAgenda.User[]) => ReactNode;
    reminder?: ReactNode;
    /** колокольчик напоминания справа от даты выполнения */
    dateBell?: ReactNode;
    /** ПРОТОТИП: подпись состояния напоминания под датой (как описание поля в DS) */
    dateCaption?: ReactNode;
    /** ПРОТОТИП 03.11: напоминание участникам встречи до начала */
    meetingReminder?: ReactNode;
    dragStates?: Record<number, 'idle' | 'hover' | 'dragging' | 'placeholder'>;
  };
}

const USERS_REMOTE_NAME = 'users';

const UserSelectValue = ({ user }: { user: IAgenda.User }) => {
  const styles = useStyles();
  const fullName = getFullName({
    name: user.name ?? undefined,
    surname: user.surname ?? undefined,
  });

  return (
    <span className={styles.userOption}>
      <UserLogo
        user={{
          name: user.name ?? undefined,
          surname: user.surname ?? undefined,
          avatar: user.avatar ?? undefined,
        }}
        size="small"
      />
      <span>{fullName}</span>
    </span>
  );
};

const mapUsersToSelectOptions = (users: IAgenda.User[] = []): IFinalSelect.Option<string>[] => (
  users.map((user) => ({
    value: user.kratosId,
    label: () => <UserSelectValue user={user} />,
    display: <UserSelectValue user={user} />,
  }))
);

const getRawDate = (activity: IAgenda.ActivityDetails) => (
  activity.indicators.displayDate
  ?? activity.task?.plannedDueDate
  ?? activity.task?.actualDueDate
  ?? activity.meeting?.meetingStartAt
  ?? null
);

const hasValue = (value?: string | null): value is string => Boolean(value?.trim());

export const AgendaItemDetails = ({
  activity,
  accountingInstrumentOptions = [],
  decisionOptions = [],
  objectiveOptions = [],
  canCreateDecision = false,
  onAttachDecision,
  onDetachDecision,
  onCreateDecision,
  updateField,
  checklistActions,
  onPlannedResultEdit,
  onPresentationOpen,
  isEditable = true,
  showCustomer = false,
  onCustomerClick,
  proto,
}: IProps) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const decisionsRowRef = useRef<HTMLDivElement>(null);

  const typeOptions = useMemo(() => getActivityTypeOptions(t), [t]);
  // 08.12: «Содержание встречи» — метки (базовые + свои, UI-2026 15698:30701)
  const labels = useLabels();
  const contentTypeOptions = useMemo(() => labels.map((l) => ({ label: l.name, value: l.id })), [labels]);
  const validatePresentationUrl = useMemo(
    () => httpUrl(t('Введи корректную ссылку (http:// или https://)')),
    [t]
  );
  const renderActivityTypeTag = useMemo<IFinalSelect.DecoratorValueFunc<IAgenda.ActivityType>>(() => (
    ({ option }) => {
      const typeMeta = getActivityTypeMeta(option.value as IAgenda.ActivityType, t);

      return (
        <Tag color={typeMeta.color}>
          {typeMeta.label}
        </Tag>
      );
    }
  ), [t]);

  const contextEditFieldValue: IEditFieldContext = useMemo(() => ({
    update: (name: string, id: number | string, value: unknown) => {
      updateField(name, String(id), value);
    },
    isEditable,
  }), [isEditable, updateField]);

  const options = useMemo(() => {
    if (!activity) {
      return [];
    }

    const { common } = activity;
    const activityId = common.id;
    const isMeeting = common.type === 'meeting';
    const isChecklistVisible = common.visibleFields?.checklist ?? false;
    const isPlannedResultVisible = common.visibleFields?.plannedResult ?? false;
    const isAuditInstrumentsVisible = common.visibleFields?.auditInstruments ?? false;
    const menuOptions: { text: ReactNode; onClick: () => void }[] = [];

    const getOptionTextWithEye = (text: ReactNode, isVisible: boolean) => (
      <span className={styles.optionTextWithEye}>
        <span className={styles.optionLabelWithBadge}>{text}</span>
        <span className={styles.optionEye}>
          {isVisible ? (
            <Eye width={13} height={10} color="#4B50D8" />
          ) : (
            <EyeClosed width={13} height={13} color="#94A3B8" />
          )}
        </span>
      </span>
    );

    if (!isMeeting) {
      menuOptions.push({
        text: getOptionTextWithEye(t('Результат (План)'), isPlannedResultVisible),
        onClick: () => {
          updateField(
            'visibleFields',
            String(activityId),
            {
              ...common.visibleFields,
              plannedResult: !isPlannedResultVisible,
            }
          );
        },
      });
    }

    menuOptions.push({
      text: getOptionTextWithEye(t('Инструмент УУ'), isAuditInstrumentsVisible),
      onClick: () => {
        updateField(
          'visibleFields',
          String(activityId),
          {
            ...common.visibleFields,
            auditInstruments: !isAuditInstrumentsVisible,
          }
        );
      },
    });

    menuOptions.push({
      text: getOptionTextWithEye(t('Чек-лист'), isChecklistVisible),
      onClick: () => {
        updateField(
          'visibleFields',
          String(activityId),
          {
            ...common.visibleFields,
            checklist: !isChecklistVisible,
          }
        );
      },
    });

    return menuOptions;
  }, [
    activity,
    styles,
    t,
    updateField,
  ]);

  const participantKratosIds = useMemo(
    () => activity?.meeting?.participants?.map((participant) => participant.kratosId) ?? [],
    [activity?.meeting?.participants]
  );

  const participantOptions = useMemo(
    () => mapUsersToSelectOptions(activity?.meeting?.participants),
    [activity?.meeting?.participants]
  );

  const taskParticipantOptions = useMemo(
    () => mapUsersToSelectOptions(proto?.taskParticipants),
    [proto?.taskParticipants]
  );

  const responsibleOptions = useMemo(
    () => (activity?.task?.responsible ? mapUsersToSelectOptions([activity.task.responsible]) : []),
    [activity?.task?.responsible]
  );

  if (!activity) {
    return <div>{t('Карточка не найдена')}</div>;
  }

  const { common, task, meeting } = activity;
  const activityId = common.id;
  const rawDate = getRawDate(activity);
  const isMeeting = common.type === 'meeting';
  const isChecklistVisible = common.visibleFields?.checklist ?? false;
  const isPlannedResultVisible = common.visibleFields?.plannedResult ?? false;
  const isAuditInstrumentsVisible = common.visibleFields?.auditInstruments ?? false;
  const hasPlannedDueDate = hasValue(task?.plannedDueDate);
  const hasActualDueDate = common.status === 'completed' && hasValue(task?.actualDueDate);
  const hasActualResult = hasValue(task?.actualResult);
  const meetingStartAt = meeting?.meetingStartAt ?? null;
  // v65: факт встречи (UI-2026 11201:4955) — вторая строка под планом, когда встреча завершена; конец встречи — не факт
  const meetingFactAt = (meeting as any)?.meetingFactDate as string | undefined;
  const hasMeetingFact = common.status === 'completed' && hasValue(meetingFactAt);
  const contentTypes: string[] = meeting?.contentTypes ?? (task as any)?.contentTypes ?? [];
  const presentationUrl = meeting?.presentationUrl ?? '';
  // когда встреча прошла, поле ссылки появляется (аннотация 11147:6411, п. 3)
  const isPresentationUrlVisible = contentTypes.includes('reportPresentation')
    || common.status === 'completed'
    || hasValue(presentationUrl);

  const plannedDateLabel = (
    <>
      <Badge type={BadgeType.Stroked} classNames={styles.badge} color={BadgeColor.Neutral}>П</Badge>
      {t('Дата выполнения')}
    </>
  );

  const actualDateLabel = (
    <>
      <Badge type={BadgeType.Stroked} classNames={styles.badge} color={BadgeColor.Primary}>Ф</Badge>
      {t('Дата выполнения')}
    </>
  );

  const plannedMeetingDateLabel = (
    <>
      <Badge type={BadgeType.Stroked} classNames={styles.badge} color={BadgeColor.Neutral}>П</Badge>
      {t('Дата и время встречи')}
    </>
  );

  const actualMeetingDateLabel = (
    <>
      <Badge type={BadgeType.Stroked} classNames={styles.badge} color={BadgeColor.Primary}>Ф</Badge>
      {t('Дата и время встречи')}
    </>
  );

  const plannedResultLabel = (
    <>
      <Badge type={BadgeType.Stroked} classNames={styles.badge} color={BadgeColor.Neutral}>П</Badge>
      {t('Результат')}
    </>
  );

  const actualResultLabel = (
    <>
      <Badge type={BadgeType.Stroked} classNames={styles.badge} color={BadgeColor.Primary}>Ф</Badge>
      {t('Результат')}
    </>
  );

  return (
    <EditFieldContext.Provider value={contextEditFieldValue}>
      <div className={styles.root}>
        {common.status === 'cancelled' && common.cancellationReason && (
          <Alert
            type="warn"
            title={t('Причина отмены')}
            color="destructive"
            className={styles.alertCancelReason}
          >
            {common.cancellationReason}
          </Alert>
        )}

        <EditFieldCardTitle
          id={activityId}
          name="title"
          value={common.title}
        />

        <div className={styles.fields}>
          <div className={cl(styles.td, styles.tdTitle)}>
            <span className={styles.title}>{t('Тип')}</span>
          </div>
          <div className={cl(styles.td, styles.tdField)}>
            <EditFieldFinalSelect
              name="type"
              id={activityId}
              options={typeOptions}
              value={common.type}
              asTag
              isEditable={false}
              decoratorDisplayValue={renderActivityTypeTag}
            />
          </div>

          {showCustomer && (
            <>
              <div className={cl(styles.td, styles.tdTitle)}>
                <span className={styles.title}>{t('Клиент')}</span>
              </div>
              <div className={cl(styles.td, styles.tdField)}>
                {common.customer?.name ? (
                  <span
                    className={cl(styles.customerName, {
                      clickable: Boolean(onCustomerClick),
                    })}
                    role={onCustomerClick ? 'button' : undefined}
                    tabIndex={onCustomerClick ? 0 : undefined}
                    aria-label={onCustomerClick ? t('Открыть кабинет клиента') : undefined}
                    onClick={onCustomerClick}
                    onKeyDown={onCustomerClick ? (event) => {
                      if (event.key !== 'Enter' && event.key !== ' ') {
                        return;
                      }

                      event.preventDefault();
                      onCustomerClick();
                    } : undefined}
                  >
                    {common.customer.name}
                  </span>
                ) : (
                  <span className={styles.customerEmpty}>—</span>
                )}
              </div>
            </>
          )}

          {isMeeting ? (
            <>
              <div className={cl(styles.td, styles.tdTitle)}>
                <span className={styles.title}>{plannedMeetingDateLabel}</span>
              </div>
              <div className={cl(styles.td, styles.tdField)}>
                {/* ПРОТОТИП 03.11: колокольчик напоминания участникам справа от даты встречи, настройка — во всплывающем окне */}
                <div className="proto-date-bell">
                  <EditFieldDateWithTime
                    name="date"
                    id={activityId}
                    value={meetingStartAt ?? rawDate ?? undefined}
                    isActions
                    getValueDisplay={() => reformatDateToUi(meetingStartAt ?? rawDate ?? undefined) ?? ''}
                  />
                  {proto?.dateBell}
                </div>
                {proto?.dateCaption && <div className="proto-date-caption">{proto.dateCaption}</div>}
              </div>


              {hasMeetingFact && (
                <>
                  <div className={cl(styles.td, styles.tdTitle)}>
                    <span className={styles.title}>{actualMeetingDateLabel}</span>
                  </div>
                  <div className={cl(styles.td, styles.tdField)}>
                    <EditFieldDateWithTime
                      name="meetingFactDate"
                      id={activityId}
                      value={meetingFactAt}
                      isActions
                      getValueDisplay={() => reformatDateToUi(meetingFactAt) ?? ''}
                    />
                  </div>
                </>
              )}

              <div className={cl(styles.td, styles.tdTitle)}>
                <span className={styles.title}>{t('Участники встречи')}</span>
              </div>
              <div className={cl(styles.td, styles.tdField)}>
                {proto?.renderPeople ? proto.renderPeople('participants', activity?.meeting?.participants ?? []) : <EditFieldFinalSelectRemote
                  name="participants"
                  id={activityId}
                  remoteName={USERS_REMOTE_NAME}
                  options={participantOptions}
                  value={participantKratosIds}
                  multi
                  noTag
                  isActions
                  searchOnlyAfterInput
                />}
              </div>

              <div className={cl(styles.td, styles.tdTitle)}>
                <span className={styles.title}>{t('Метки')}</span>
              </div>
              <div className={cl(styles.td, styles.tdField)}>
                <LabelsField activityId={activityId} value={contentTypes} />
              </div>

              {isPresentationUrlVisible && (
                <>
                  <div className={cl(styles.td, styles.tdTitle)}>
                    <span className={styles.title}>{t('Ссылка на презентацию')}</span>
                  </div>
                  <div className={cl(styles.td, styles.tdField)}>
                    <EditFieldText
                      name="presentationUrl"
                      id={activityId}
                      value={presentationUrl}
                      isActions
                      maxLength={PRESENTATION_URL_MAX_LENGTH}
                      validate={validatePresentationUrl}
                      getValueDisplay={(value) => (value ? (
                        <a
                          className={styles.presentationLink}
                          href={value}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(event) => {
                            event.stopPropagation();
                            onPresentationOpen?.();
                          }}
                        >
                          {value}
                        </a>
                      ) : null)}
                    />
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <div className={cl(styles.td, styles.tdTitle)}>
                <span className={styles.title}>{t('Ответственный')}</span>
              </div>
              <div className={cl(styles.td, styles.tdField)}>
                {proto?.renderPeople ? proto.renderPeople('responsible', task?.responsible ? [task.responsible] : []) : <EditFieldFinalSelectRemote
                  name="responsible"
                  id={activityId}
                  remoteName={USERS_REMOTE_NAME}
                  options={responsibleOptions}
                  value={task?.responsible?.kratosId}
                  isActions
                  searchOnlyAfterInput
                />}
              </div>

              {/* ПРОТОТИП: «Участники» у задачи — тот же мультивыбор, что у встречи */}
              {proto?.taskParticipants && (
                <>
                  <div className={cl(styles.td, styles.tdTitle)}>
                    <span className={styles.title}>{t('Участники')}</span>
                  </div>
                  <div className={cl(styles.td, styles.tdField)}>
                    {proto?.renderPeople ? proto.renderPeople('taskParticipants', proto.taskParticipants) : <EditFieldFinalSelectRemote
                      name="taskParticipants"
                      id={activityId}
                      remoteName={USERS_REMOTE_NAME}
                      options={taskParticipantOptions}
                      value={proto.taskParticipants.map((user) => user.kratosId)}
                      multi
                      noTag
                      isActions
                      searchOnlyAfterInput
                    />}
                  </div>
                </>
              )}

              <div className={cl(styles.td, styles.tdTitle)}>
                <span className={styles.title}>{plannedDateLabel}</span>
              </div>
              <div className={cl(styles.td, styles.tdField)}>
                {/* ПРОТОТИП: колокольчик напоминания справа от даты */}
                <div className="proto-date-bell">
                  <EditFieldDate
                    name="date"
                    id={activityId}
                    value={reformatDateToUi(task?.plannedDueDate ?? undefined)}
                    isActions
                  />
                  {proto?.dateBell}
                </div>
                {proto?.dateCaption && <div className="proto-date-caption">{proto.dateCaption}</div>}
              </div>

              {/* ПРОТОТИП: напоминание клиенту по задаче */}
              {proto?.reminder && (
                <>
                  <div className={cl(styles.td, styles.tdTitle)}>
                    <span className={styles.title}>{t('Напоминание')}</span>
                  </div>
                  <div className={cl(styles.td, styles.tdField)}>
                    {proto.reminder}
                  </div>
                </>
              )}

              {hasActualDueDate && (
                <>
                  <div className={cl(styles.td, styles.tdTitle)}>
                    <span className={styles.title}>{actualDateLabel}</span>
                  </div>
                  <div className={cl(styles.td, styles.tdField)}>
                    <EditFieldDate
                      name="actualDueDate"
                      id={activityId}
                      value={reformatDateToUi(task?.actualDueDate ?? undefined)}
                      isActions
                    />
                  </div>
                </>
              )}

              {/* 17.12: на проде «Содержание встречи» стало «Метки» и есть у задачи */}
              <div className={cl(styles.td, styles.tdTitle)}>
                <span className={styles.title}>{t('Метки')}</span>
              </div>
              <div className={cl(styles.td, styles.tdField)}>
                <LabelsField activityId={activityId} value={contentTypes} />
              </div>

              {isPlannedResultVisible && (
                <>
                  <div className={cl(styles.td, styles.tdTitle)}>
                    <span className={styles.title}>{plannedResultLabel}</span>
                  </div>
                  <div className={cl(styles.td, styles.tdField)}>
                    <EditFieldTextArea
                      name="plannedResult"
                      id={activityId}
                      value={task?.plannedResult ?? ''}
                      isActions
                      rows={3}
                      maxLength={RESULT_MAX_LENGTH}
                      onEdit={!hasPlannedDueDate ? onPlannedResultEdit : undefined}
                    />
                  </div>
                </>
              )}

              {hasActualResult && (
                <>
                  <div className={cl(styles.td, styles.tdTitle)}>
                    <span className={styles.title}>{actualResultLabel}</span>
                  </div>
                  <div className={cl(styles.td, styles.tdField)}>
                    <EditFieldTextArea
                      name="actualResult"
                      id={activityId}
                      value={task?.actualResult ?? ''}
                      isActions
                      rows={3}
                      maxLength={RESULT_MAX_LENGTH}
                    />
                  </div>
                </>
              )}
            </>
          )}

          {isAuditInstrumentsVisible && (
            <>
              <div className={cl(styles.td, styles.tdTitle)}>
                <span className={styles.title}>{t('Инструмент УУ')}</span>
              </div>
              <div className={cl(styles.td, styles.tdField)}>
                <EditFieldFinalSelect
                  name="auditInstrumentUuids"
                  id={activityId}
                  options={accountingInstrumentOptions}
                  value={common.auditInstrumentUuids ?? []}
                  multi
                  isActions
                />
              </div>
            </>
          )}

          <div ref={decisionsRowRef} className={styles.decisionsRow}>
            <div className={cl(styles.td, styles.tdTitle)}>
              <span className={styles.title}>{t('Управленческие решения')}</span>
            </div>
            <div className={cl(styles.td, styles.tdField)}>
              <AgendaDecisions
                decisions={common.decisions ?? []}
                availableDecisions={decisionOptions}
                objectives={objectiveOptions}
                isEditable={isEditable}
                canCreate={canCreateDecision}
                menuAnchorRef={decisionsRowRef}
                onAttach={(decisionId) => onAttachDecision?.(decisionId)}
                onDetach={(decisionId) => onDetachDecision?.(decisionId)}
                onCreate={async (payload) => {
                  await onCreateDecision?.(payload);
                }}
              />
            </div>
          </div>
        </div>

        {isEditable && (
          <div className={styles.buttonSettings}>
            <ButtonGroup
              options={options}
              color={IButton.Color.Secondary}
              size={IButton.Size.Small}
              positionX="left"
              isSquareButton
              isPortal
              iconLeft={<Settings width={16} height={16} />}
            >
              {t('Добавить')}
            </ButtonGroup>
          </div>
        )}

        {/* v43 (09.12): привязка задач к встрече и встреч к задаче — SUP-395; только в версии B */}
        <LinkedSection activityId={Number(common.id)} />

        {isChecklistVisible && (
          <CheckList
            checklist={activity.checklist}
            checklistActions={checklistActions}
            isEditable={isEditable}
            dragStates={proto?.dragStates}
          />
        )}
      </div>
    </EditFieldContext.Provider>
  );
};
