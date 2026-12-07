import {
  ChangeEvent, useEffect, useRef, useState,
} from 'react';
import cl from 'classnames';
import {
  Apply, ApplyCircleFill, Basket, Close, Drop, Edit,
} from '@finance/icons';
import { InfoTooltip } from '@finance/toolkit/info-tooltip';
import { Button, IButton } from '@finance/toolkit/button';
import { useStyles } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/AgendaItemDetails/CheckList/CheckListItem/CheckListItem.styles';
import { useChecklistTextarea } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/AgendaItemDetails/CheckList/hooks/useChecklistTextarea';
import { useStyles as useDndStyles } from 'C:/NF/libs/personal-account/connectors/audit/ui/src/lib/InstrumentItem/InstrumentItem.styles';
import { CHECKLIST_ITEM_TITLE_MAX_LENGTH } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/AgendaItemDetails/CheckList/constants';

interface IProps {
  id: number;
  title: string;
  isActive?: boolean;
  onUpdate: (id: number, title: string) => void;
  onDelete: (id: number) => void;
  onToggle: (id: number, isCompleted: boolean) => void;
  isEditable?: boolean;
  /** ПРОТОТИП: состояние перетаскивания для статичного снимка */
  dragState?: 'idle' | 'hover' | 'dragging' | 'placeholder';
  /** ПРОТОТИП (03.11): живое перетаскивание — слушатели dnd-kit на ручку и обводка после посадки */
  dragHandleProps?: Record<string, unknown>;
  landed?: boolean;
}

export const CheckListItem = ({
  id,
  title,
  isActive = false,
  onUpdate,
  onDelete,
  onToggle,
  isEditable = true,
  dragState = 'idle',
  dragHandleProps,
  landed = false,
}: IProps) => {
  const styles = useStyles();
  const dnd = useDndStyles();
  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [isTitleTruncated, setIsTitleTruncated] = useState(false);
  const [tooltipWidth, setTooltipWidth] = useState<number | undefined>(undefined);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editValue, setEditValue] = useState(title);
  const isApplyDisabled = editValue.trim().length === 0
    || editValue.length > CHECKLIST_ITEM_TITLE_MAX_LENGTH;

  useEffect(() => {
    setEditValue(title);
  }, [title]);

  useEffect(() => {
    const updateTooltipState = () => {
      if (!rootRef.current)
        return;

      setTooltipWidth(rootRef.current.clientWidth);
      if (!titleRef.current)
        return;

      setIsTitleTruncated(titleRef.current.scrollWidth > titleRef.current.clientWidth);
    };

    updateTooltipState();
    window.addEventListener('resize', updateTooltipState);

    return () => window.removeEventListener('resize', updateTooltipState);
  }, [title]);

  const handleEditStart = () => setIsEditMode(true);

  const handleEditCancel = () => {
    setEditValue(title);
    setIsEditMode(false);
  };

  const handleEditApply = () => {
    if (isApplyDisabled)
      return;

    onUpdate(id, editValue.trim());
    setIsEditMode(false);
  };

  const handleToggle = () => {
    onToggle(id, !isActive);
  };

  const handleDelete = () => {
    onDelete(id);
  };

  const handleEditBlur = () => {
    if (editValue.trim())
      return;

    handleEditCancel();
  };

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setEditValue(event.target.value.slice(0, CHECKLIST_ITEM_TITLE_MAX_LENGTH));
  };

  const { handleTextareaInput, handleTextareaKeyDown } = useChecklistTextarea({
    textareaRef,
    value: editValue,
    isEnabled: isEditMode,
    onApply: handleEditApply,
    onCancel: handleEditCancel,
  });

  // ПРОТОТИП: заглушка на месте вставки — класс placeholder из InstrumentItem (ЛК «Инструменты»)
  if (dragState === 'placeholder') {
    return <div className={cl(dnd.placeholder, 'proto-cl-placeholder')} style={{ height: 42, minHeight: 42 }} />;
  }

  return (
    <div ref={rootRef} className={cl(styles.root, { active: isActive }, 'proto-cl-drag', `proto-drag-${dragState}`, { 'proto-landed': landed })}>
      {/* ПРОТОТИП: ручка — класс drag из InstrumentItem (полоса 24 px слева, иконка Drop 16) */}
      {isEditable && (
        <div className={dnd.drag} role="button" tabIndex={0} aria-label="Перетащить пункт чек-листа" {...dragHandleProps}>
          <Drop width={16} height={16} />
        </div>
      )}
      <div
        className={styles.icon}
        role={isEditable ? 'button' : undefined}
        tabIndex={isEditable ? 0 : undefined}
        aria-label={isEditable
          ? (isActive ? 'Отметить пункт как невыполненный' : 'Отметить пункт как выполненный')
          : undefined}
        onClick={isEditable ? handleToggle : undefined}
        onKeyDown={isEditable ? (event) => {
          if (event.key !== 'Enter' && event.key !== ' ')
            return;

          event.preventDefault();
          handleToggle();
        } : undefined}
      >
        <ApplyCircleFill width={24} height={24} />
      </div>
      {isEditMode ? (
        <div className={styles.editContent}>
          <textarea
            ref={textareaRef}
            className={styles.titleEditor}
            rows={1}
            value={editValue}
            maxLength={CHECKLIST_ITEM_TITLE_MAX_LENGTH}
            onChange={handleChange}
            onInput={handleTextareaInput}
            onBlur={handleEditBlur}
            onKeyDown={handleTextareaKeyDown}
            aria-label="Редактировать пункт чек-листа"
          />
          <div className={styles.editFooter}>
            <div className={styles.counter}>
              {editValue.length}/{CHECKLIST_ITEM_TITLE_MAX_LENGTH}
            </div>
            <div className={styles.editActions}>
              <Button
                size={IButton.Size.ExtraSmall}
                color={IButton.Color.Ghost}
                isSquareButton
                onClick={handleEditCancel}
                ariaLabel="Отменить редактирование пункта чек-листа"
                iconLeft={<Close width={16} height={16} />}
              />
              <Button
                size={IButton.Size.ExtraSmall}
                color={IButton.Color.Secondary}
                isSquareButton
                onClick={handleEditApply}
                ariaLabel="Применить изменения пункта чек-листа"
                disabled={isApplyDisabled}
                iconLeft={<Apply width={16} height={16} />}
              />
            </div>
          </div>
        </div>
      ) : (
        <>
          <InfoTooltip
            classNameWrap={styles.titleTooltip}
            content={(
              <div ref={titleRef} className={cl(styles.title, 'proto-cl-title')}>
                {editValue}
              </div>
            )}
            info={editValue}
            disabled={!isTitleTruncated}
            style={tooltipWidth ? { width: tooltipWidth, maxWidth: tooltipWidth } : undefined}
          />
          {isEditable && (
            <div className={styles.actions}>
              <span
                className={styles.actionEdit}
                role="button"
                tabIndex={0}
                aria-label="Редактировать пункт чек-листа"
                onClick={handleEditStart}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ')
                    return;

                  event.preventDefault();
                  handleEditStart();
                }}
              >
                <Edit width={20} height={20} />
              </span>
              <span
                className={styles.actionDelete}
                role="button"
                tabIndex={0}
                aria-label="Удалить пункт чек-листа"
                onClick={handleDelete}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ')
                    return;

                  event.preventDefault();
                  handleDelete();
                }}
              >
                <Basket width={20} height={20} />
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
};
