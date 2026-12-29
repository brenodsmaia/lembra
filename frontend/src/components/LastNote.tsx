import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useLayoutEffect, useRef, useState } from 'react';
import type { Conversation, Kind } from '../api';
import { formatDate } from '../formats';
import { useConversations } from './useConversations';

/** The newest note, on top of the contact sheet. Nothing at all if there is none. */
export function LastNote({ kind, id, deleted }: { kind: Kind; id: number; deleted: boolean }) {
  const { data, error, isFetchNextPageError } = useConversations(kind, id);
  const note = data?.pages[0]?.items[0];
  const failed = !!error && !isFetchNextPageError && !deleted; // "Mostrar mais" failing says nothing about the newest note
  if (!note && !failed && (data || error)) return null;
  return (
    <Box component="section" aria-labelledby="last-note-title" sx={{ bgcolor: 'background.default', borderRadius: 1, px: 1.5, py: 1 }}>
      <Typography id="last-note-title" variant="subtitle2" component="h3" color="textSecondary">Última anotação</Typography>
      {note && <Note key={note.id} note={note} />}
      {failed && (
        <Typography role="status" variant="body2" color="error">A última anotação não carregou. Tente de novo em Conversas, no fim da ficha.</Typography>
      )}
      {!data && !error && <Typography role="status" variant="body2" color="textSecondary">Carregando a última anotação...</Typography>}
    </Box>
  );
}

const CLAMPED = { overflow: 'hidden', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 3 } as const;

/** The date and up to 3 lines of text. "Ler tudo" is offered only if something was actually cut off. */
function Note({ note }: { note: Conversation }) {
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  const text = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    if (open) return; // only the clamped text can be measured; closing it measures again
    const element = text.current!;
    const measure = () => setCut(element.scrollHeight > element.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure); // the phone turned or the window was resized
    observer.observe(element);
    return () => observer.disconnect();
  }, [open]);
  return (
    <>
      {/* The button is on the date line, above the text, so it stays put when the text grows. */}
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="subtitle2">{formatDate(note.talkedOn)}</Typography>
        {cut && (
          <Button type="button" aria-expanded={open} onClick={() => setOpen(!open)} sx={{ minHeight: 44 }}>{open ? 'Recolher' : 'Ler tudo'}</Button>
        )}
      </Stack>
      <Typography ref={text} variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', ...(!open && CLAMPED) }}>{note.text}</Typography>
    </>
  );
}
