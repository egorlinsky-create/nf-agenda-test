// UXU-58 — локальная композиция, исходники C:/NF не меняются.
import React, { useContext, useEffect, useId, useRef, useState } from 'react';
import { useDateMask, DATE_PH, TIME_PH, DATE_ERROR, TIME_ERROR } from './dateMask';
import { MainContext } from 'C:/NF/libs/toolkit/date-picker-finance/src/lib/contexts/MainContext';
import { PickerContext } from 'C:/NF/libs/toolkit/date-picker-finance/src/lib/contexts/PickerContext';
import { TimeContext } from 'C:/NF/libs/toolkit/date-picker-finance/src/lib/contexts/TimeContext';
import '../assets/tokens.css';
import './calendar-fields.scss';

const pad = (n: number) => String(n).padStart(2, '0');
const dateText = (d?: Date) => d ? [pad(d.getDate()), pad(d.getMonth() + 1), d.getFullYear()].join('.') : '';
const timeText = (d?: Date) => d ? pad(d.getHours()) + ':' + pad(d.getMinutes()) : '';
export const CalendarFields = ({ withTime = false }: { withTime?: boolean }) => {
  const { ctrl, disabled, minDate, maxDate } = useContext(MainContext);
  const { selectables } = useContext(PickerContext);
  const time = useContext(TimeContext);
  const current = selectables[0];
  const stamp = current?.getTime();
  const [date, setDate] = useState(dateText(current));
  const [clock, setClock] = useState(timeText(current));
  const [dateError, setDateError] = useState('');
  const [timeError, setTimeError] = useState('');
  const id = useId();
  // v46 (Р3): маска — только цифры, точки и двоеточие подставляются сами; ошибка — при уходе из поля
  const rootRef = useRef<HTMLDivElement>(null);
  useDateMask(rootRef);
  useEffect(() => {
    setDate(dateText(current)); setClock(timeText(current)); setDateError(''); setTimeError('');
  }, [stamp]);
  if (new URLSearchParams(location.search).get('scene') !== 'agenda-live') return null;
  const commitDate = () => {
    const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(date.trim());
    const next = m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
    if (!m || !next || next.getDate() !== +m[1] || next.getMonth() !== +m[2] - 1 || +m[3] < 1920) {
      setDateError(DATE_ERROR); return;
    }
    const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    if ((minDate && day(next) < day(minDate)) || (maxDate && day(next) > day(maxDate))) {
      setDateError('Выберите дату в доступном диапазоне'); return;
    }
    if (withTime) next.setHours(current?.getHours() ?? time.hours, current?.getMinutes() ?? time.minutes, current?.getSeconds() ?? 0, 0);
    ctrl.setValue(next, 0); setDate(dateText(next)); setDateError('');
  };
  const commitTime = () => {
    // Отсутствие времени требует отдельного контракта; пустое не превращаем в полночь.
    if (!clock.trim()) { setClock(timeText(current)); setTimeError(''); return; }
    const m = /^(\d{1,2}):(\d{2})$/.exec(clock.trim()) ?? /^(\d{2})(\d{2})$/.exec(clock.trim());
    if (!m || +m[1] > 23 || +m[2] > 59) { setTimeError(TIME_ERROR); return; }
    if (!current) { setTimeError('Сначала укажите дату встречи'); return; }
    const next = new Date(current);
    next.setHours(+m[1], +m[2], 0, 0);
    ctrl.setValue(next, 0); setClock(timeText(next)); setTimeError('');
  };
  const key = (e: React.KeyboardEvent<HTMLInputElement>, commit: () => void) => {
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); commit(); }
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      setDate(dateText(current)); setClock(timeText(current)); setDateError(''); setTimeError('');
    }
  };
  return <div ref={rootRef} className="nf-calendar-fields" data-uxu58="fields">
    <div className="nf-calendar-fields__field">
      <label htmlFor={id + '-date'}>Дата</label>
      <input id={id + '-date'} value={date} placeholder={DATE_PH} inputMode="numeric" autoComplete="off" disabled={disabled}
        aria-invalid={!!dateError} aria-describedby={dateError ? id + '-date-error' : undefined}
        onChange={e => { setDate(e.target.value); setDateError(''); }} onBlur={commitDate} onKeyDown={e => key(e, commitDate)} />
      {dateError && <span id={id + '-date-error'} role="alert">{dateError}</span>}
    </div>
    {withTime && <div className="nf-calendar-fields__field nf-calendar-fields__field--time">
      <label htmlFor={id + '-time'}>Время</label>
      <input id={id + '-time'} value={clock} placeholder={TIME_PH} inputMode="numeric" autoComplete="off" disabled={disabled}
        aria-invalid={!!timeError} aria-describedby={timeError ? id + '-time-error' : undefined}
        onChange={e => { setClock(e.target.value); setTimeError(''); }} onBlur={commitTime} onKeyDown={e => key(e, commitTime)} />
      {timeError && <span id={id + '-time-error'} role="alert">{timeError}</span>}
    </div>}
  </div>;
};
