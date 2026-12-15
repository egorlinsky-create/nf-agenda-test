// ПРОТОТИП: копия AgendaAddItem из C:/NF (только чтение) + подсказка про название. Подключается через protoSwap в vite.config.mjs
// 08.12: у задачи чипы «Ответственный» и «Статус» (UI-2026 15415:7066, 15530:19028), у встречи — метки «Содержание встречи» (15698:30701)
import { useTranslation } from 'react-i18next';
import { useStyles } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/AgendaAddItem/AgendaAddItem.styles';
import './agenda-views.scss';
import { Button, IButton } from '@finance/toolkit/button';
import { TabsMini } from '@finance/toolkit/tabs-mini';
import { Important, Plus } from '@finance/icons';
import { DateSelector } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/DateSelector/DateSelector';
import { LabelsChip, ResponsibleChip, StatusChip, type NewStatus } from './AddItemChips';
import { getDirectory } from './agendaEdit';
import { useTrackPersonalAccountGoal } from '@finance/personal-account/utils/analytics';
import {
  useEffect, useMemo, useRef, useState,
} from 'react';
import cl from 'classnames';

type AddItemType = 'task' | 'meeting';
const MAX_TEXTAREA_HEIGHT = 160;
const INVISIBLE_SYMBOLS_REGEXP = /\u200B|\u200C|\u200D|\uFEFF/g;

export type AgendaAddItemPayload = {
  type: AddItemType;
  title: string;
  date?: Date;
  contentTypes?: string[];
  responsible?: any | null;
  status?: NewStatus | null;
  cancelReason?: string;
};

interface IProps {
  onAdd: (payload: AgendaAddItemPayload) => Promise<unknown>;
  isPending?: boolean;
  defaultOpen?: boolean;
  onCancel?: () => void;
  // v46 (Р6): тот же компонент в карточке встречи/задачи — тип записи задан, без переключателя «Задача / Встреча»
  lockType?: AddItemType;
}

export const AgendaAddItem = ({
  onAdd,
  isPending = false,
  defaultOpen = false,
  onCancel,
  lockType,
}: IProps) => {
  const { t } = useTranslation();
  const styles = useStyles();
  const trackGoal = useTrackPersonalAccountGoal();
  const [isEdit, setIsEdit] = useState(defaultOpen);
  const [activeType, setActiveType] = useState<AddItemType>(lockType ?? 'task');
  const [content, setContent] = useState('');
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [contentTypes, setContentTypes] = useState<string[]>([]);
  const [responsible, setResponsible] = useState<any | null>(null);
  const [status, setStatus] = useState<NewStatus | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // ПРОТОТИП: ошибку показываем только после попытки добавить («Добавить» или Enter), выбор даты или типа её не вызывает (NN/g: без преждевременных ошибок)
  const [touched, setTouched] = useState(false);

  const tabs = useMemo(() => [
    { value: 'task' as AddItemType, title: t('Задача') },
    { value: 'meeting' as AddItemType, title: t('Встреча') },
  ], [t]);

  const placeholders: Record<AddItemType, string> = useMemo(() => ({
    task: t('Какую задачу нужно решить?'),
    meeting: t('Какую цель ставим на эту встречу?'),
  }), [t]);

  const normalizedTitle = content
    .replace(INVISIBLE_SYMBOLS_REGEXP, '')
    .trim();

  const isMeetingDateRequired = activeType === 'meeting' && !selectedDate;
  const isAddDisabled = normalizedTitle.length === 0 || isMeetingDateRequired || isPending;

  // сначала название (цель), потом дата встречи
  const titleError = normalizedTitle.length === 0
    ? t(activeType === 'task' ? 'Добавьте название задачи' : 'Добавьте цель встречи')
    : '';
  const problem = titleError || (isMeetingDateRequired ? t('Укажите дату и время встречи') : '');
  const error = touched ? problem : '';

  const focusTitleField = () => {
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  useEffect(() => {
    if (!textareaRef.current) {
      return;
    }

    textareaRef.current.style.height = 'auto';
    const nextHeight = Math.min(textareaRef.current.scrollHeight, MAX_TEXTAREA_HEIGHT);
    textareaRef.current.style.height = `${nextHeight}px`;
    textareaRef.current.style.overflowY = textareaRef.current.scrollHeight > MAX_TEXTAREA_HEIGHT ? 'auto' : 'hidden';
  }, [content, activeType]);

  useEffect(() => {
    if (!isEdit || isPending) {
      return;
    }

    focusTitleField();
  }, [isEdit, activeType, isPending]);

  const resetForm = () => {
    setIsEdit(false);
    setActiveType(lockType ?? 'task');
    setContent('');
    setSelectedDate(undefined);
    setContentTypes([]);
    setResponsible(null);
    setStatus(null);
    setCancelReason('');
    setTouched(false);
  };

  const handleCancel = () => {
    if (isPending) {
      return;
    }

    resetForm();
    onCancel?.();
  };

  const handleOpen = () => {
    setIsEdit(true);
    trackGoal(activeType === 'task' ? 'mt_task_add_open' : 'mt_meeting_add_open');
  };

  const handleTypeChange = (next: AddItemType) => {
    if (next === activeType) {
      return;
    }

    setActiveType(next); setStatus(null); setCancelReason('');
    trackGoal(next === 'meeting' ? 'mt_meeting_add_open' : 'mt_task_add_open');
  };

  const handleAdd = async () => {
    if (isAddDisabled) {
      if (!isPending) {
        setTouched(true);
        if (titleError) focusTitleField();
      }
      return;
    }

    try {
      await onAdd({
        type: activeType,
        title: normalizedTitle,
        date: selectedDate,
        contentTypes: activeType === 'meeting' ? contentTypes : undefined,
        responsible: activeType === 'task' ? responsible : undefined,
        status,
        cancelReason: status === 'cancelled' ? cancelReason : undefined,
      });
      resetForm();
    } catch {
      // Ошибка обрабатывается в connector
    }
  };

  if (!isEdit) {
    return (
      <div
        className={styles.root}
        onClick={handleOpen}
      >
        <Button
          iconLeft={<Plus />}
          size={IButton.Size.ExtraSmall}
          color={IButton.Color.Secondary}
          isSquareButton
          ariaLabel={t('Добавить встречу или задачу')}
        />
        <span>{t('Добавить встречу или задачу')}</span>
      </div>
    );
  }

  return (
    <div className={cl(styles.editorRoot, { 'pa-invalid': !!error })}>
      <div className={styles.editorContent}>
        <textarea
          ref={textareaRef}
          className={styles.editorTextarea}
          value={content}
          placeholder={placeholders[activeType]}
          rows={1}
          disabled={isPending}
          onChange={(event) => setContent(event.target.value)}
          aria-label={placeholders[activeType]}
          aria-required
          aria-invalid={!!(touched && titleError)}
          aria-describedby={error ? 'pa-add-error' : undefined}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            handleAdd();
          }}
        />
      </div>

      <div className={styles.editorFooter}>
        <div className={styles.editorTypesAndDate}>
          {!lockType && (
            <TabsMini<AddItemType>
              tabs={tabs}
              active={activeType}
              onTabChange={handleTypeChange}
            />
          )}
          <div className={cl({ 'pa-date-bad': !!error && !titleError })}>
            <DateSelector
              type={activeType}
              defaultValue={selectedDate}
              onChange={setSelectedDate}
              onClose={focusTitleField}
            />
          </div>
          {activeType === 'task' && (
            <>
              <ResponsibleChip users={getDirectory()} value={responsible} onChange={setResponsible} onClose={focusTitleField} />
              <StatusChip value={status} onChange={(s, reason) => { setStatus(s); setCancelReason(reason ?? ''); }} onClose={focusTitleField} />
            </>
          )}
          {activeType === 'meeting' && (
            <StatusChip meeting value={status} onChange={(s, reason) => { setStatus(s); setCancelReason(reason ?? ''); }} onClose={focusTitleField} />
          )}
          {activeType === 'meeting' && (
            <LabelsChip value={contentTypes} onChange={setContentTypes} onClose={focusTitleField} />
          )}
        </div>

        <div className={styles.editorActions}>
          <Button
            size={IButton.Size.Small}
            color={IButton.Color.Secondary}
            ariaLabel={t('Отменить')}
            onClick={handleCancel}
            disabled={isPending}
          >
            {t('Отменить')}
          </Button>
          {/* неактивная кнопка выглядит как в продукте, но клик по ней ловит обёртка и объясняет, чего не хватает */}
          <div className="pa-add" onClick={handleAdd}>
            <Button
              size={IButton.Size.Small}
              color={IButton.Color.Primary}
              ariaLabel={t('Добавить')}
              disabled={isAddDisabled}
            >
              {t('Добавить')}
            </Button>
          </div>
        </div>
      </div>

      {error && (
        <div className="pa-error" id="pa-add-error" role="alert">
          <Important width={16} height={16} color="#EF4444" /><p>{error}</p>
        </div>
      )}
    </div>
  );
};
