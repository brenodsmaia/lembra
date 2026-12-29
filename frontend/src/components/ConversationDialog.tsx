import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../api';
import { useActions, type NoteRequest } from './actions';
import { useFocusError } from './focusError';
import { useToast } from './Toasts';

const MAX = 500;
const ISO = 'YYYY-MM-DD';

type Props = {
  request: NoteRequest; onClose: () => void;
  alive: () => boolean; // false once this account's screens are gone: nothing about its clients is shown anymore
};

/** "Anotar conversa": what was agreed and the day to talk again. Saving also records that they talked today. */
export function ConversationDialog({ request, onClose, alive }: Props) {
  const { saveNote, offerNote, shorten } = useActions();
  const showToast = useToast();
  const [initialDate] = useState(() => (request.returnDate && request.returnDate >= dayjs().format(ISO) ? request.returnDate : null));
  const [text, setText] = useState('');
  const [date, setDate] = useState(() => (initialDate ? dayjs(initialDate) : null));
  const [errors, setErrors] = useState<{ text?: string; returnDate?: string }>({});
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);
  const [partial, setPartial] = useState(false); // some of day, month and year typed, but not all
  const form = useRef<HTMLFormElement>(null);
  const dateInput = useRef<HTMLInputElement>(null);
  const focusError = useFocusError(form);
  const saved = useRef(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);

  const iso = date?.isValid() ? date.format(ISO) : null;
  const changed = !!text.trim() || partial || (date ? iso !== initialDate : initialDate !== null);

  // An incomplete date does not reach "date": the field itself has to be asked.
  const isPartial = () => { const typed = dateInput.current?.value ?? ''; return /\d/.test(typed) && !/^\d{2}\/\d{2}\/\d{4}$/.test(typed); }; // empty shows as "DD/MM/AAAA"

  // However it was left (button, Escape or the phone's Back), "Falei hoje" stays and its message comes back.
  const cancelled = useRef(() => {});
  cancelled.current = () => {
    const { previous, offer } = request;
    if (!saved.current && !inFlight.current && alive() && previous && offer) offerNote({ ...request, previous, offer });
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      queueMicrotask(() => { if (!mounted.current) cancelled.current(); }); // StrictMode mounts twice
    };
  }, []);

  async function save() {
    if (inFlight.current || !changed) return;
    const typed = text.trim();
    const wrong: typeof errors = {};
    if (typed.length > MAX) wrong.text = 'Use até 500 caracteres.';
    if (isPartial() || (date && !date.isValid())) wrong.returnDate = 'Informe dia, mês e ano.';
    else if (date?.isBefore(dayjs(), 'day')) wrong.returnDate = 'Escolha um dia de hoje em diante.';
    else if (date?.isAfter(dayjs().add(2, 'year'), 'day')) wrong.returnDate = 'Escolha um dia até dois anos à frente.';
    setErrors(wrong);
    setFormError('');
    if (Object.keys(wrong).length) return focusError();
    inFlight.current = true;
    setSending(true);
    try {
      await saveNote(request, typed, iso);
      saved.current = true;
      if (mounted.current) onClose();
    } catch (e) {
      const fields = e instanceof ApiError ? e.fields : {};
      const message = e instanceof Error ? e.message : 'Não foi possível salvar.';
      if (mounted.current) {
        setErrors(fields);
        if (Object.keys(fields).length) focusError();
        else setFormError(message);
      } else if (alive()) { // left with the Back button while saving
        const unsure = !(e instanceof ApiError) || e.status === 0 || e.status >= 500; // the server may have stored it
        const warning = unsure ? `Não deu para confirmar se a anotação sobre ${shorten(request.name)} foi salva. Confira na ficha.`
          : `A anotação sobre ${shorten(request.name)} não foi salva. ${Object.values(fields)[0] ?? message}`;
        const { previous, offer } = request;
        if (previous && offer) offerNote({ ...request, previous, offer }, warning);
        else showToast(warning);
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setSending(false);
    }
  }

  return (
    <Dialog open fullWidth maxWidth="xs" aria-labelledby="conversation-title" aria-describedby="conversation-help"
      onClose={(_, reason) => { if (!sending && !(reason === 'backdropClick' && (changed || isPartial()))) onClose(); }}>
      <form ref={form} noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <DialogTitle id="conversation-title" sx={{ pb: 1 }}>Anotar conversa</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            <Typography id="conversation-help" color="textSecondary" sx={{ overflowWrap: 'anywhere' }}>{request.name}. Registra que você falou hoje.</Typography>
            <TextField
              label="O que ficou combinado" multiline minRows={3} maxRows={8} fullWidth autoFocus value={text}
              onChange={(e) => { setText(e.target.value); setErrors((c) => ({ ...c, text: undefined })); }}
              error={!!errors.text}
              helperText={`${errors.text ?? 'Não escreva informações de saúde.'}${text.trim().length > MAX - 100 ? ` ${text.trim().length} de ${MAX}.` : ''}`}
            />
            <DatePicker
              label="Dia do retorno" value={date} minDate={dayjs().startOf('day')} maxDate={dayjs().add(2, 'year')}
              dayOfWeekFormatter={(d) => d.format('dddd')[0].toUpperCase()}
              onChange={(d) => { setDate(d); setPartial(isPartial()); setErrors((c) => ({ ...c, returnDate: undefined })); }}
              slotProps={{
                field: { clearable: true, onClear: () => { setDate(null); setPartial(false); } },
                textField: {
                  fullWidth: true, inputRef: dateInput, helperText: errors.returnDate, ...(errors.returnDate && { error: true }),
                  onKeyUp: () => { setPartial(isPartial()); },
                },
                openPickerButton: { 'aria-label': 'Escolher o dia do retorno' },
              }}
            />
            {formError && <Alert severity="error">{formError}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button disabled={sending} onClick={onClose} sx={{ minHeight: 44 }}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={!changed} loading={sending} sx={{ minHeight: 44 }}>Salvar</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
