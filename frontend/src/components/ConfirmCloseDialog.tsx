import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import { useId } from 'react';

type Props = { title: string; text: string; confirm: string; onContinue: () => void; onConfirm: () => void };

/** Asks before closing something that was not saved. */
export function ConfirmCloseDialog({ title, text, confirm, onContinue, onConfirm }: Props) {
  const id = useId();
  return (
    <Dialog open fullWidth maxWidth="xs" onClose={onContinue} aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`}>
      <DialogTitle id={`${id}-title`}>{title}</DialogTitle>
      <DialogContent id={`${id}-text`}>{text}</DialogContent>
      <DialogActions disableSpacing sx={{ px: 3, pb: 3, gap: 1, flexWrap: 'wrap' }}>
        <Button onClick={onContinue} sx={{ minHeight: 44 }}>Continuar editando</Button>
        <Button color="error" variant="contained" onClick={onConfirm} sx={{ minHeight: 44 }}>{confirm}</Button>
      </DialogActions>
    </Dialog>
  );
}
