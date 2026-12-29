import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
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
import { useInfiniteQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { api, ApiError, type Conversation, type Kind } from '../api';
import { formatDate } from '../formats';
import { useActions } from './actions';
import { useLayer } from './layer';
import { LoadError } from './LoadError';
import { useToast } from './Toasts';

/** "Conversas" in the contact sheet: the notes, newest first. */
export function Conversations({ kind, id, onNote }: { kind: Kind; id: number; onNote: () => void }) {
  const { data, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['conversations', kind, id],
    queryFn: ({ pageParam }) => api.conversations(kind, id, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.items.length && pages.reduce((n, p) => n + p.items.length, 0) < last.total ? pages.length : undefined),
  });
  const deleting = useLayer<Conversation>();
  const heading = useRef<HTMLHeadingElement>(null);
  const items = data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Box component="section" aria-labelledby="conversations-title">
      <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}>
        <Typography ref={heading} id="conversations-title" variant="h6" component="h3" tabIndex={-1} sx={{ outline: 'none' }}>Conversas</Typography>
        <Button variant="outlined" startIcon={<EditNoteRounded />} onClick={onNote} sx={{ minHeight: 44, px: 2 }}>Anotar conversa</Button>
      </Stack>
      {error && <LoadError error={error} retry={refetch} />}
      {!data && !error && <CircularProgress size={24} aria-label="Carregando conversas" />}
      {data && !items.length && <Typography color="textSecondary">Nenhuma conversa anotada ainda.</Typography>}
      <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
        {items.map((c) => (
          <Stack component="li" direction="row" key={c.id} sx={{ alignItems: 'flex-start', gap: 1, py: 1, borderTop: 1, borderColor: 'divider' }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="subtitle2" component="p">{formatDate(c.talkedOn)}</Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.text}</Typography>
            </Box>
            <IconButton aria-label={`Apagar anotação de ${formatDate(c.talkedOn)}`} title="Apagar" onClick={() => deleting.show(c)} sx={{ width: 44, height: 44 }}>
              <DeleteOutlineRounded />
            </IconButton>
          </Stack>
        ))}
      </Box>
      {hasNextPage && <Button fullWidth loading={isFetchingNextPage} onClick={() => void fetchNextPage()} sx={{ minHeight: 44 }}>Mostrar mais</Button>}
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
