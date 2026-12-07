import React, { useMemo, useState } from 'react';
import { IAgenda } from '@finance/personal-account/connectors/agenda/types';
import { useStyles } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/AgendaItemDetails/CheckList/CheckList.styles';
import { useTranslation } from 'react-i18next';
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors,
  defaultDropAnimationSideEffects, type DragEndEvent, type DragStartEvent, type DropAnimation,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CheckListItem } from './CheckListItemProto';
import { CheckListAddItem } from 'C:/NF/libs/personal-account/connectors/agenda/ui/src/lib/AgendaItemDetails/CheckList/CheckListAddItem/CheckListAddItem';

export type ChecklistActions = {
  onAdd: (title: string) => void;
  onUpdate: (id: number, title: string) => void;
  onDelete: (id: number) => void;
  onToggle: (id: number, isCompleted: boolean) => void;
  /** ПРОТОТИП (03.11): новый порядок после перетаскивания; вернуть false — «не удалось сохранить», пункт возвращается */
  onReorder?: (ids: number[]) => boolean | void;
};

interface IProps {
  checklist?: IAgenda.ActivityDetailsChecklist;
  checklistActions: ChecklistActions;
  isEditable?: boolean;
  /** ПРОТОТИП: состояния перетаскивания по id пункта (статичные снимки) */
  dragStates?: Record<number, 'idle' | 'hover' | 'dragging' | 'placeholder'>;
}

// ЛК «Инструменты» (Instruments.tsx): посадка 200 ms ease, исходный пункт скрыт
const dropAnimation: DropAnimation = {
  duration: 200,
  easing: 'ease',
  sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: '0' } } }),
};

type Item = IAgenda.ActivityDetailsChecklist['items'][number];

const SortableRow = ({ item, actions, isEditable, landed }: { item: Item; actions: ChecklistActions; isEditable: boolean; landed: boolean }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}>
      <CheckListItem
        id={item.id}
        title={item.title}
        isActive={item.isCompleted}
        onUpdate={actions.onUpdate}
        onDelete={actions.onDelete}
        onToggle={actions.onToggle}
        isEditable={isEditable}
        dragState={isDragging ? 'placeholder' : 'idle'}
        dragHandleProps={{ ...attributes, ...listeners }}
        landed={landed}
      />
    </div>
  );
};

export const CheckList = ({
  checklist,
  checklistActions,
  isEditable = true,
  dragStates,
}: IProps) => {
  const styles = useStyles();
  const { t } = useTranslation();
  const items = checklist?.items ?? [];
  const completedCount = checklist?.completedCount ?? items.filter((item) => item.isCompleted).length;
  const totalCount = checklist?.totalCount ?? items.length;
  const live = Boolean(checklistActions.onReorder) && !dragStates;
  const [activeId, setActiveId] = useState<number | null>(null);
  const [landedId, setLandedId] = useState<number | null>(null);
  const ids = useMemo(() => items.map((i) => i.id), [items]);
  // те же датчики, что в «Инструментах»: мышь — 3 px, палец — удержание 250 ms, клавиатура — стрелки
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 3 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragStart = (e: DragStartEvent) => setActiveId(Number(e.active.id));
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const next = arrayMove(ids, ids.indexOf(Number(active.id)), ids.indexOf(Number(over.id)));
    if (checklistActions.onReorder?.(next) === false) return;
    setLandedId(Number(active.id));
    window.setTimeout(() => setLandedId(null), 2000); // Figma 8368:4507: обводка после посадки 2000 мс
  };
  const activeItem = items.find((i) => i.id === activeId);

  return (
    <div className={`${styles.root} proto-cl-section`}>
      <div className={`${styles.title} proto-cl-head`}>
        {t('Чек-лист')}
        {totalCount > 0 && (
          <span className={styles.titleCount}>
            {completedCount}
            {' '}
            <span className={styles.titleCountValue}>
              /
              {' '}
              {totalCount}
            </span>
          </span>
        )}
      </div>

      {isEditable && (
        <CheckListAddItem onAdd={checklistActions.onAdd} />
      )}

      {live ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <div className={styles.list}>
              {items.map((item) => (
                <SortableRow key={item.id} item={item} actions={checklistActions} isEditable={isEditable} landed={landedId === item.id} />
              ))}
            </div>
          </SortableContext>
          <DragOverlay dropAnimation={dropAnimation}>
            {activeItem ? (
              <CheckListItem
                id={activeItem.id}
                title={activeItem.title}
                isActive={activeItem.isCompleted}
                onUpdate={checklistActions.onUpdate}
                onDelete={checklistActions.onDelete}
                onToggle={checklistActions.onToggle}
                isEditable={isEditable}
                dragState="dragging"
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <div className={styles.list}>
          {items.map((item) => (
            <CheckListItem
              key={item.id}
              id={item.id}
              title={item.title}
              isActive={item.isCompleted}
              onUpdate={checklistActions.onUpdate}
              onDelete={checklistActions.onDelete}
              onToggle={checklistActions.onToggle}
              isEditable={isEditable}
              dragState={dragStates?.[item.id]}
            />
          ))}
        </div>
      )}
    </div>
  );
};
