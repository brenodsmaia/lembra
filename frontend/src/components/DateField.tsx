import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import { useToast } from './Toasts';

/** onChange returns false if it could not save. */
type Props = {
  value: string | null; label: string; onChange: (iso: string) => Promise<boolean>;
  description: string; // for screen readers, e.g. "último contato com Ana"
  error?: string; hint?: string;
};

/** Date edited in place. Saves when a day is picked, on Enter or when leaving the field. */
export function DateField({ value, label, description, onChange, error, hint }: Props) {
  const showToast = useToast();
  const initial = () => (value ? dayjs(value) : null);
  const [date, setDate] = useState<dayjs.Dayjs | null>(initial);
  const [version, setVersion] = useState(0);
  const saving = useRef(''); // Enter followed by leaving the field does not save the same date twice

  function goBack() {
    setDate(initial());
    setVersion((n) => n + 1); // restarts the field, otherwise the calendar ignores the same date next time
  }
  // The date changed from outside (e.g. "Desfazer").
  useEffect(() => { if (value ? !date?.isSame(value, 'day') : date) goBack(); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(next: dayjs.Dayjs | null) {
    if (!next && !value) return;
    if (!next?.isValid() || next.year() < 1950 || next.isAfter(dayjs(), 'day')) {
      goBack();
      return showToast(`Informe dia, mês e ano, até a data de hoje.${value ? ' A data anterior foi mantida.' : ''}`);
    }
    const iso = next.format('YYYY-MM-DD');
    if (iso === value || iso === saving.current) return;
    saving.current = iso;
    const saved = await onChange(iso);
    saving.current = '';
    if (!saved) goBack();
  }
  return (
    <DatePicker
      key={version} label={label || undefined} value={date} disableFuture minDate={dayjs('1950-01-01')}
      dayOfWeekFormatter={(d) => d.format('dddd')[0].toUpperCase()} // D S T Q Q S S; the default "2ª, 3ª" looked like days of the month
      onChange={(d) => setDate(d)}
      // Only when the choice is complete: picking the year, or tapping a day before OK on a phone, does not save yet.
      onAccept={(d, context) => { if (context.source === 'view') void save(d); }}
      slotProps={{
        textField: {
          fullWidth: true, helperText: error ?? hint, ...(error && { error: true }),
          onBlur: (e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) void save(date); },
          onKeyDown: (e) => { if (e.key === 'Enter') void save(date); },
        },
        openPickerButton: { 'aria-label': `Escolher data: ${description}` },
      }}
    />
  );
}
