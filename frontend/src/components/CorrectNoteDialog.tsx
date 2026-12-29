import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useRef, useState } from 'react';
import { ApiError, isConversation, type Conversation, type Kind } from '../api';
import { formatDate } from '../formats';
import { maybeStored, useActions } from './actions';
import { useFocusError } from './focusError';
import { useToast } from './Toasts';

const MAX = 500;

type Props = { kind: Kind; contactId: number; note: Conversation; onClose: () => void };

/** "Corrigir anotação": changes only the text of a saved note. */
export function CorrectNoteDialog({ kind, contactId, note, onClose }: Props) {
  const { correctNote } = useActions();
  const showToast = useToast();
  // The stored text as the user last saw it here. Only a 409 replaces it: the list behind reloads by itself.
  const [shown, setShown] = useState(note.text);
  const [text, setText] = useState(note.text);
  const [error, setError] = useState<string>();
  const [formError, setFormError] = useState('');
  const [changedTo, setChangedTo] = useState<string>(); // the text stored now, after a 409
  const [gone, setGone] = useState(false);
  const [unsure, setUnsure] = useState(false); // an answer got lost: even the original text may have to be sent
  const [sending, setSending] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const focusError = useFocusError(form);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const cursorPlaced = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const date = formatDate(note.talkedOn);
  const typed = text.trim();
  const changed = typed !== shown.trim();
  const canSave = !gone && (changed || unsure);

  async function save() {
    if (inFlight.current || !canSave) return;
    const wrong = !typed ? 'Escreva o que ficou combinado. Para tirar a anotação, use Apagar.'
      : typed.length > MAX ? 'Use até 500 caracteres.' : undefined;
    setError(wrong);
    setFormError('');
    setChangedTo(undefined);
    if (wrong) return focusError();
    inFlight.current = true;
    setSending(true);
    try {
      await correctNote({ kind, id: contactId, conversationId: note.id }, { text: typed, shown });
      if (mounted.current) onClose();
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      const current = e instanceof ApiError && status === 409 && isConversation(e.current) ? e.current.text : undefined;
      const fieldError = e instanceof ApiError ? e.fields.text : undefined;
      const message = e instanceof Error ? e.message : 'Não foi possível salvar.';
      if (mounted.current) {
        if (current !== undefined) {
          setShown(current);
          setChangedTo(current);
          setUnsure(false); // the server has just said what it holds
        } else if (status === 404) setGone(true);
        else if (fieldError) setError(fieldError);
        else {
          setFormError(message);
          if (maybeStored(e)) setUnsure(true);
        }
        focusError();
      } else { // left with the Back button while saving
        const reason = current !== undefined ? 'Ela mudou em outra tela.' : status === 404 ? 'Ela foi apagada.' : fieldError ?? message;
        showToast(maybeStored(e) ? `Não deu para confirmar se a anotação de ${date} foi corrigida. Confira em Conversas.`
          : `A anotação de ${date} não foi corrigida. ${reason}`);
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setSending(false);
    }
  }

  return (
    <Dialog open fullWidth maxWidth="xs" aria-labelledby="correct-note-title" aria-describedby="correct-note-help"
      onClose={(_, reason) => { if (!sending && !(reason === 'backdropClick' && (changed || gone))) onClose(); }}>
      {/* Portals still bubble in React: without stopping here, "Salvar" would also submit the form of the contact sheet. */}
      <form ref={form} noValidate onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); void save(); }}>
        <DialogTitle id="correct-note-title" sx={{ pb: 1 }}>Corrigir anotação</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            <Typography id="correct-note-help" color="textSecondary">
              Conversa de {date}. Só o texto muda: a data, o último contato e o retorno ficam como estão.
            </Typography>
            <TextField
              label="O que ficou combinado" multiline minRows={3} maxRows={8} fullWidth autoFocus value={text}
              onFocus={(e) => {
                if (cursorPlaced.current) return; // only on opening: later the cursor stays where the user left it
                cursorPlaced.current = true;
                const field = e.target as HTMLTextAreaElement;
                field.setSelectionRange(field.value.length, field.value.length);
                field.scrollTop = field.scrollHeight;
              }}
              onChange={(e) => { setText(e.target.value); setError(undefined); }}
              error={!!error}
              helperText={`${error ?? 'Não escreva informações de saúde.'}${typed.length > MAX - 100 ? ` ${typed.length} de ${MAX}.` : ''}`}
            />
            {changedTo !== undefined && (
              <Alert severity="warning" tabIndex={-1} sx={{ '& .MuiAlert-message': { minWidth: 0 } }}>
                Esta anotação mudou depois que você a abriu. Salvar de novo troca o texto guardado pelo seu. Texto guardado agora:
                <Typography variant="body2" sx={{ mt: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{changedTo}</Typography>
              </Alert>
            )}
            {gone && <Alert severity="warning" tabIndex={-1}>Esta anotação não existe mais. Se quiser guardar o texto, copie e anote de novo.</Alert>}
            {formError && <Alert severity="error" tabIndex={-1}>{formError}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button disabled={sending} onClick={onClose} sx={{ minHeight: 44 }}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={!canSave} loading={sending} sx={{ minHeight: 44 }}>Salvar</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
