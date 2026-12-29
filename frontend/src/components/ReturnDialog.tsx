import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import { ApiError, isContact } from '../api';
import { formatDate } from '../formats';
import { maybeStored, useActions, type ReturnRequest } from './actions';
import { useFocusError } from './focusError';
import { isPartialDate, ReturnDateField, returnDateError } from './ReturnDateField';
import { useToast } from './Toasts';

const ISO = 'YYYY-MM-DD';

type Props = { request: ReturnRequest; onClose: () => void };
/** Which button is saving. */
type Choice = 'tomorrow' | 'monday' | 'other' | 'cancel';

/** "Quando falar de novo?": moves or cancels the return, without recording a talk. */
export function ReturnDialog({ request, onClose }: Props) {
  const { changeReturn, shorten } = useActions();
  const showToast = useToast();
  // What the screen shows as the return: sent with the change, and what "Desfazer" goes back to.
  const [shown, setShown] = useState(request.returnDate);
  const [date, setDate] = useState<dayjs.Dayjs | null>(null);
  const [partial, setPartial] = useState(false);
  const [dateError, setDateError] = useState<string>();
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState<Choice | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const dateInput = useRef<HTMLInputElement>(null);
  const focusError = useFocusError(form);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const today = dayjs().startOf('day');
  const tomorrow = today.add(1, 'day');
  const monday = today.add((8 - today.day()) % 7 || 7, 'day'); // the next one
  const quickDays = [
    { choice: 'tomorrow' as const, label: 'Amanhã', day: tomorrow },
    ...(monday.isSame(tomorrow) ? [] : [{ choice: 'monday' as const, label: 'Segunda', day: monday }]),
  ];
  const iso = date?.isValid() ? date.format(ISO) : null;
  const changed = partial || (!!date && (!date.isValid() || iso !== shown));

  async function send(returnDate: string | null, choice: Choice) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(choice);
    setDateError(undefined);
    setFormError('');
    try {
      await changeReturn(request, returnDate, shown);
      if (mounted.current) onClose();
    } catch (e) {
      let message = e instanceof Error ? e.message : 'Não foi possível salvar.';
      const fieldError = e instanceof ApiError ? e.fields.returnDate : undefined;
      // Changed somewhere else: nothing was stored. Choosing again now replaces what is there.
      const current = e instanceof ApiError && e.status === 409 && isContact(e.current) ? e.current : undefined;
      if (current) {
        message = `O retorno mudou em outra tela. ${current.returnDate ? `Agora é ${formatDate(current.returnDate)}.` : 'Agora não há retorno.'}`;
      }
      if (mounted.current) {
        if (current) setShown(current.returnDate);
        if (fieldError) {
          setDateError(fieldError);
          focusError();
        } else setFormError(message);
      } else { // left with the Back button while saving
        const who = shorten(request.name);
        showToast(maybeStored(e) ? `Não deu para confirmar se o retorno de ${who} foi mudado. Confira na ficha.`
          : `O retorno de ${who} não foi mudado. ${fieldError ?? message}`);
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setSending(null);
    }
  }

  /** "Salvar", for the typed day. */
  function save() {
    if (!changed) return;
    // With no date there is nothing to send: only "Cancelar o retorno" may send null. The field may have been emptied after some typing.
    const wrong = date ? returnDateError(date, isPartialDate(dateInput.current)) : 'Informe dia, mês e ano.';
    setDateError(wrong);
    if (wrong) return focusError();
    void send(iso, 'other');
  }

  /** A button that changes the return with one tap. */
  const choiceButton = (choice: Choice, returnDate: string | null) => ({
    variant: 'outlined' as const, loading: sending === choice, disabled: !!sending, onClick: () => void send(returnDate, choice),
  });

  return (
    <Dialog open fullWidth maxWidth="xs" aria-labelledby="return-title" aria-describedby="return-help"
      onClose={(_, reason) => { if (!sending && !(reason === 'backdropClick' && (date || isPartialDate(dateInput.current)))) onClose(); }}>
      <form ref={form} noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        <DialogTitle id="return-title" sx={{ pb: 1 }}>Quando falar de novo?</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            <Box id="return-help">
              <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{request.name}</Typography>
              <Typography color="textSecondary">Não registra conversa. O último contato não muda.</Typography>
              {shown && <Typography sx={{ mt: 1 }}>Retorno atual: {formatDate(shown)}</Typography>}
            </Box>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
              {quickDays.map((q) => {
                const value = q.day.format(ISO);
                return (
                  <Button key={q.choice} {...choiceButton(q.choice, value)} disabled={!!sending || value === shown}
                    sx={{ minHeight: 44, flex: '1 1 auto', whiteSpace: 'nowrap' }}>
                    {q.label}, {q.day.format('DD/MM')}
                  </Button>
                );
              })}
            </Stack>
            <ReturnDateField
              label="Outro dia" value={date} error={dateError} inputRef={dateInput} onPartial={setPartial}
              onChange={(d) => { setDate(d); setDateError(undefined); }}
            />
            {formError && <Alert severity="error">{formError}</Alert>}
            {shown && (
              <Box>
                <Button {...choiceButton('cancel', null)} color="error" fullWidth aria-describedby="return-cancel-help" sx={{ minHeight: 44 }}>
                  Cancelar o retorno
                </Button>
                <Typography id="return-cancel-help" variant="body2" color="textSecondary" sx={{ mt: 0.5 }}>
                  O próximo contato volta a ser contado pelo último contato e já pode estar atrasado.
                </Typography>
              </Box>
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button disabled={!!sending} onClick={onClose} sx={{ minHeight: 44 }}>Voltar</Button>
          <Button type="submit" variant="contained" disabled={!changed || (!!sending && sending !== 'other')} loading={sending === 'other'} sx={{ minHeight: 44 }}>Salvar</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
