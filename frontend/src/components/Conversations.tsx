import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import EditNoteRounded from '@mui/icons-material/EditNoteRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError, type Conversation, type Kind } from '../api';
import { formatDate } from '../formats';
import { useActions } from './actions';
import { CorrectNoteDialog } from './CorrectNoteDialog';
import { useLayer } from './layer';
import { LoadError } from './LoadError';
import { useToast } from './Toasts';
import { useConversations } from './useConversations';

/** "Conversas" in the contact sheet: the notes, newest first. */
export function Conversations({ kind, id, deleted, onNote }: { kind: Kind; id: number; deleted: boolean; onNote: () => void }) {
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useConversations(kind, id);
  const deleting = useLayer<Conversation>();
  const heading = useRef<HTMLHeadingElement>(null);
  const items = data?.pages.flatMap((p) => p.items) ?? [];
  const correcting = useLayer<Conversation>();
  // Closed (by any way, the Back button too) with the note gone: its pencil cannot take the focus back.
  const corrected = useRef<number>(null);
  useEffect(() => {
    if (correcting.data) {
      corrected.current = correcting.data.id;
    } else if (corrected.current !== null) {
      if (!items.some((c) => c.id === corrected.current)) heading.current?.focus();
      corrected.current = null;
    }
  }, [correcting.data]);
  return (
    <Box component="section" aria-labelledby="conversations-title">
      <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}>
        <Typography ref={heading} id="conversations-title" variant="h6" component="h3" tabIndex={-1} sx={{ outline: 'none' }}>Conversas</Typography>
        <Button variant="outlined" startIcon={<EditNoteRounded />} onClick={onNote} sx={{ minHeight: 44, px: 2 }}>Anotar conversa</Button>
      </Stack>
      {error && !deleted && <LoadError error={error} retry={refetch} />}
      {!data && !error && <CircularProgress size={24} aria-label="Carregando conversas" />}
      {data && !items.length && <Typography color="textSecondary">Nenhuma conversa anotada ainda.</Typography>}
      <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
        {items.map((c) => (
          <Box component="li" key={c.id} sx={{ py: 1, borderTop: 1, borderColor: 'divider' }}>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
              <Typography variant="subtitle2" component="p" sx={{ flex: 1 }}>{formatDate(c.talkedOn)}</Typography>
              <IconButton aria-label={`Corrigir anotação de ${formatDate(c.talkedOn)}`} title="Corrigir" onClick={() => correcting.show(c)} sx={{ width: 44, height: 44 }}>
                <EditOutlined />
              </IconButton>
              <IconButton aria-label={`Apagar anotação de ${formatDate(c.talkedOn)}`} title="Apagar" onClick={() => deleting.show(c)} sx={{ width: 44, height: 44 }}>
                <DeleteOutlineRounded />
              </IconButton>
            </Stack>
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.text}</Typography>
          </Box>
        ))}
      </Box>
      {hasNextPage && <Button fullWidth loading={isFetchingNextPage} onClick={() => void fetchNextPage()} sx={{ minHeight: 44 }}>Mostrar mais</Button>}
      {correcting.data && <CorrectNoteDialog key={correcting.data.id} kind={kind} contactId={id} note={correcting.data} onClose={correcting.hide} />}
      {deleting.data && (
        <RemoveDialog kind={kind} contactId={id} conversationId={deleting.data.id} onClose={deleting.hide}
          onRemoved={() => { deleting.hide(); setTimeout(() => heading.current?.focus(), 300); }} />
      )}
    </Box>
  );
}

function RemoveDialog({ kind, contactId, conversationId, onClose, onRemoved }: {
  kind: Kind; contactId: number; conversationId: number; onClose: () => void; onRemoved: () => void;
}) {
  const { reload } = useActions();
  const showToast = useToast();
  const [sending, setSending] = useState(false);

  async function remove() {
    setSending(true);
    try {
      await api.removeConversation(kind, contactId, conversationId);
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 404)) { // 404 = already erased somewhere else
        showToast(e instanceof Error ? e.message : 'Não foi possível apagar.');
        setSending(false);
        return;
      }
    }
    await reload();
    showToast('Anotação apagada.');
    onRemoved();
  }

  return (
    <Dialog open fullWidth maxWidth="xs" aria-labelledby="remove-note-title" aria-describedby="remove-note-text" onClose={() => { if (!sending) onClose(); }}>
      <DialogTitle id="remove-note-title">Apagar esta anotação?</DialogTitle>
      <DialogContent id="remove-note-text">O dia do retorno não muda. Isso não pode ser desfeito.</DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button disabled={sending} onClick={onClose} sx={{ minHeight: 44 }}>Cancelar</Button>
        <Button color="error" variant="contained" loading={sending} onClick={remove} sx={{ minHeight: 44 }}>Apagar</Button>
      </DialogActions>
    </Dialog>
  );
}
