// ПРОТОТИП UXU-54: копия AgendaItemTitle — в меню статуса задачи добавлен «Отложена» (в API пока нет).

import { Dotted } from '@finance/icons';
import {
  ButtonGroup, IButton, IButtonOptionItem,
} from '@finance/toolkit/button';
import { ComboboxStatus } from '@finance/toolkit/combobox-status';
import { IAgenda } from '@finance/personal-account/connectors/agenda/types';
import { reformatDateToUi } from '@finance/utils';
import cl from 'classnames';
import { useMemo, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DEFAULT_ACTIVITY_STATUS,
  getActivityStatusOptionsMap,
} from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/constants/activityMeta';
import { TagColor } from '@finance/toolkit/tag';
import { useStyles } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/AgendaItemTitle/AgendaItemTitle.styles';

interface IProps {
  id: string;
  type?: IAgenda.ActivityType;
  status?: IAgenda.ActivityStatus;
  createdByName?: string;
  createdAt?: string;
  availableStatusTransitions?: IAgenda.AvailableStatusTransition[];
  onStatusChange?: (status: IAgenda.ActivityStatus) => void;
  onCreatedByClick?: () => void;
  onDuplicate?: () => void;
  onCopyLink?: () => void;
  onDelete?: () => void;
  methods?: IAgenda.ActivityMethods;
}

export const AgendaItemTitleProto = ({
  id,
  type,
  status = DEFAULT_ACTIVITY_STATUS,
  createdByName,
  createdAt,
  availableStatusTransitions,
  onStatusChange,
  onCreatedByClick,
  onDuplicate,
  onCopyLink,
  onDelete,
  methods,
}: IProps) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const formattedCreatedAt = reformatDateToUi(createdAt);
  const statusOptionsMap = useMemo(() => {
    const m: any = getActivityStatusOptionsMap(t, type);
    if (type === 'meeting') return m;
    // «Отложена» — после «В работе»
    const out: any = {};
    Object.entries(m).forEach(([k, v]) => { out[k] = v; if (k === 'in_progress' && ['planned', 'in_progress', 'postponed'].includes(String(status))) out.postponed = { value: 'postponed', label: 'Отложена', color: TagColor.Indigo }; });
    return out;
  }, [t, type, status]);

  const statusOptions = useMemo(() => {
    if (!availableStatusTransitions?.length) {
      return Object.values(statusOptionsMap);
    }

    const allowedStatuses = new Set<IAgenda.ActivityStatus>([
      status,
      ...availableStatusTransitions.map((transition) => transition.status),
    ]);

    return Object.values(statusOptionsMap).filter(
      (option) => allowedStatuses.has(option.value)
    );
  }, [availableStatusTransitions, status, statusOptionsMap]);

  const hasMethod = (method?: Record<string, never>) => method !== undefined;

  const canUpdate = hasMethod(methods?.['agenda/activities/update']);
  const canDuplicate = hasMethod(methods?.['agenda/activities/duplicate']);
  const canDelete = hasMethod(methods?.['agenda/activities/delete']);

  const isStatusChangeDisabled = methods !== undefined && !canUpdate;
  const isCreatedByClickable = Boolean(onCreatedByClick);

  const actions = useMemo<IButtonOptionItem[]>(() => {
    const items: IButtonOptionItem[] = [];

    if (canDuplicate) {
      items.push({
        text: 'Дублировать',
        onClick: () => {
          onDuplicate?.();
        },
      });
    }

    items.push({
      text: 'Скопировать ссылку',
      onClick: () => {
        void onCopyLink?.();
      },
    });

    if (canDelete) {
      items.push({
        text: 'Удалить',
        textStyles: styles.actionDanger,
        onClick: () => {
          onDelete?.();
        },
      });
    }

    return items;
  }, [canDelete, canDuplicate, onCopyLink, onDelete, onDuplicate, styles.actionDanger]);

  const handleCreatedByKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    if (!onCreatedByClick) {
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onCreatedByClick();
    }
  };

  return (
    <div className={styles.root}>
      <div className={styles.title}>
        <div className={styles.titleMain}>
          <span className={styles.titleId}>#{id}</span>
          {createdByName && (
            <>
              <span className={styles.separator}>|</span>
              <span className={styles.titleCreatedBy}>
                Создано:
                {' '}
                <span
                  className={cl(
                    styles.titleCreatedByName,
                    isCreatedByClickable && styles.titleCreatedByNameClickable
                  )}
                  role={isCreatedByClickable ? 'button' : undefined}
                  tabIndex={isCreatedByClickable ? 0 : undefined}
                  aria-label={isCreatedByClickable ? `Открыть профиль: ${createdByName}` : undefined}
                  onClick={onCreatedByClick}
                  onKeyDown={isCreatedByClickable ? handleCreatedByKeyDown : undefined}
                >
                  {createdByName}
                </span>
              </span>
            </>
          )}
        </div>
        {formattedCreatedAt && (
          <span className={styles.titleCreatedAt}>{formattedCreatedAt}</span>
        )}
      </div>
      <div className={styles.meta}>
        <div className={styles.status}>
          <ComboboxStatus<IAgenda.ActivityStatus>
            value={status}
            options={statusOptions}
            disabled={isStatusChangeDisabled}
            onChange={(value) => {
              onStatusChange?.(value);
            }}
          />
        </div>

        {actions.length > 0 && (
          <div className={styles.actions}>
            <ButtonGroup
              color={IButton.Color.Ghost}
              size={IButton.Size.ExtraSmall}
              iconLeft={<Dotted width={20} height={20} color="#64748B" />}
              options={actions}
              optionsMenuClassName={styles.actionsMenu}
              positionX="right"
              isSquareButton
              isPortal
              ariaLabel="Действия с карточкой"
            />
          </div>
        )}
      </div>
    </div>
  );
};
