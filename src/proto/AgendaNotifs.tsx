// ПРОТОТИП 03.11: центр уведомлений в шапке ЛК для общего прототипа «Встречи и задачи».
// Уведомления получают ответственный и участники (не клиент как отдельная роль): добавили во встречу/задачу,
// скоро встреча (за 30 минут по умолчанию), завтра срок задачи, задача просрочена. Клик — карточка в этом же окне.
// Настоящие компоненты: колокольчик как NotificationConnector ЛК (стили оттуда), Dialog rightPanel, Notifications.
import React, { useState } from 'react';
import cl from 'classnames';
import { Bell } from '@finance/icons';
import { InfoTooltip } from '@finance/toolkit/info-tooltip';
import { Dialog } from '@finance/toolkit/dialog';
import { Notifications } from '@finance/toolkit/notifications';
import { useStyles as useBellStyles } from 'C:/NF/libs/personal-account/connectors/notifications/connector/src/lib/NotificationConnector/NotificationConnector.styles';

type Item = {
  uuid: string; createdAt: string; read?: boolean; title: string; template: string;
  values: Record<string, string>; activity: { id: number; type: 'task' | 'meeting' }; initiator?: { name: string; surname: string };
};

// Тексты — без канцелярита, время и срок в тексте, название кликабельно
export const makeAgendaNotifs = (acts: any[]): Item[] => {
  const byId = (id: number) => acts.find((a) => a.common.id === id);
  const t = (id: number) => `«${byId(id)?.common.title ?? ''}»`;
  return [
    { uuid: 'n1', createdAt: '2026-11-05T10:30:00', title: 'Скоро встреча', template: 'Через 30 минут начнётся встреча {{task}}, {{time}}', values: { task: t(1038), time: '05.11, 11:00–12:30' }, activity: { id: 1038, type: 'meeting' } },
    { uuid: 'n2', createdAt: '2026-11-05T10:00:00', title: 'Срок задачи завтра', template: 'Завтра срок задачи {{task}} — {{due}}', values: { task: t(1042), due: '06.11.2026' }, activity: { id: 1042, type: 'task' } },
    { uuid: 'n3', createdAt: '2026-11-02T15:10:00', read: true, title: 'Вас добавили во встречу', template: 'Вы участник встречи {{task}}, {{time}}', values: { task: t(1038), time: '05.11, 11:00–12:30' }, activity: { id: 1038, type: 'meeting' }, initiator: { name: 'Елена', surname: 'Быкова' } },
    { uuid: 'n4', createdAt: '2026-11-02T12:00:00', read: true, title: 'Вас добавили в задачу', template: 'Вы участник задачи {{task}}, срок {{due}}', values: { task: t(1006), due: '12.11.2026' }, activity: { id: 1006, type: 'task' }, initiator: { name: 'Мария', surname: 'Иванова' } },
    { uuid: 'n5', createdAt: '2026-10-29T10:00:00', read: true, title: 'Задача просрочена', template: 'Срок задачи {{task}} прошёл {{due}}. Посмотрите, что осталось сделать', values: { task: t(1031), due: '28.10.2026' }, activity: { id: 1031, type: 'task' } },
  ];
};

const toEntity = (n: Item) => ({
  uuid: n.uuid, createdAt: n.createdAt, readAt: n.read ? n.createdAt : undefined, title: n.title,
  message: { preview: '', template: n.template },
  values: Object.entries(n.values).map(([key, value]) => ({ key, value, type: 'text', needsHighlight: key === 'task', isClickable: key === 'task' })),
  initiator: n.initiator ? { id: 3, avatar: null, ...n.initiator } : { id: 0, name: 'Нескучные', surname: 'финансы', avatar: null },
  mainAction: { type: 'open_agenda_activity', id: n.activity.id },
});

export const AgendaNotifBell = ({ acts, openActivity }: { acts: any[]; openActivity: (a: any) => void }) => {
  const styles = useBellStyles();
  const [items, setItems] = useState<Item[]>(() => makeAgendaNotifs(acts));
  const [open, setOpen] = useState(false);
  const unread = items.filter((i) => !i.read).length;
  return (
    <>
      <InfoTooltip
        info="Уведомления"
        position="bottom"
        noMobileDevice
        content={(
          <div className={cl(styles.bell, { [styles.bellHasUnread]: unread })} role="button" tabIndex={0} aria-label="Уведомления" onClick={() => setOpen(true)}>
            <Bell />
            {!!unread && <div className={styles.bellCount}>{unread}</div>}
          </div>
        )}
      />
      {open && (
        <Dialog visible type="rightPanel" title="Уведомления" onClose={() => setOpen(false)}>
          <Notifications
            data={{ count: items.length, unreadCount: unread, entities: items.map(toEntity) } as any}
            onRead={(uuid: string) => setItems((l) => l.map((i) => (i.uuid === uuid ? { ...i, read: true } : i)))}
            onAction={(entity: any) => {
              const it = items.find((i) => i.uuid === entity.uuid);
              setItems((l) => l.map((i) => (i.uuid === entity.uuid ? { ...i, read: true } : i)));
              setOpen(false);
              const act = it && acts.find((a) => a.common.id === it.activity.id);
              if (act) openActivity(act);
            }}
            telegramConnect={() => undefined}
            notificationsHideAlertTelegram
            setNotificationsHideAlertTelegram={() => undefined}
          />
        </Dialog>
      )}
    </>
  );
};
