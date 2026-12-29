import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs from 'dayjs';
import type { RefObject } from 'react';

// The field for the day to talk again, used by the two dialogs that set it.

/** An incomplete date does not reach the value of the field: its input has to be asked. Empty shows as "DD/MM/AAAA". */
export function isPartialDate(input: HTMLInputElement | null) {
  const typed = input?.value ?? '';
  return /\d/.test(typed) && !/^\d{2}\/\d{2}\/\d{4}$/.test(typed);
}

/** The same limits as the server. Undefined if the date can be sent, including no date at all. */
export function returnDateError(date: dayjs.Dayjs | null, partial: boolean) {
  if (partial || (date && !date.isValid())) return 'Informe dia, mês e ano.';
  if (date?.isBefore(dayjs(), 'day')) return 'Escolha um dia de hoje em diante.';
  if (date?.isAfter(dayjs().add(2, 'year'), 'day')) return 'Escolha um dia até dois anos à frente.';
}

type Props = {
  label: string; value: dayjs.Dayjs | null; error?: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onChange: (date: dayjs.Dayjs | null) => void;
  onPartial: (partial: boolean) => void; // some of day, month and year typed, but not all
};

export function ReturnDateField({ label, value, error, inputRef, onChange, onPartial }: Props) {
  return (
    <DatePicker
      label={label} value={value} minDate={dayjs().startOf('day')} maxDate={dayjs().add(2, 'year')}
      dayOfWeekFormatter={(d) => d.format('dddd')[0].toUpperCase()}
      onChange={(d) => { onChange(d); onPartial(isPartialDate(inputRef.current)); }}
      slotProps={{
        field: { clearable: true, onClear: () => { onChange(null); onPartial(false); } },
        textField: {
          fullWidth: true, inputRef, helperText: error, ...(error && { error: true }),
          onKeyUp: () => { onPartial(isPartialDate(inputRef.current)); },
        },
        openPickerButton: { 'aria-label': 'Escolher o dia do retorno' },
      }}
    />
  );
}
