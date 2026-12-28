import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import { useState } from 'react';
import { api, ApiError, type Contact, type Kind } from '../api';
import { cnpjOf, nameOf } from '../contacts';
import { useActions } from './actions';
import { useToast } from './Toasts';

type Props = { kind: Kind; contacts: Contact[]; onClose: () => void; onDeleted: () => void };

/** A single confirmation for one or more contacts. If all were deleted it calls only onDeleted, which also closes it. */
export function DeleteDialog({ kind, contacts, onClose, onDeleted }: Props) {
  const { reload } = useActions();
  const showToast = useToast();
  const [sending, setSending] = useState(false);
  const names = contacts.map((c) => nameOf(kind, c) + (cnpjOf(c) && ` (CNPJ ${cnpjOf(c)})`));

  async function remove() {
    setSending(true);
    const results = await Promise.allSettled(contacts.map((c) => api.remove(kind, c.id)));
    // 404 = already deleted in another tab or device
    const failures = results.filter((r) => r.status === 'rejected' && !(r.reason instanceof ApiError && r.reason.status === 404)).length;
    const done = contacts.length - failures;
    showToast(failures ? `${done} de ${contacts.length} excluídos. Tente de novo com os que ficaram na lista.`
      : done === 1 ? `${names[0]}: cadastro excluído.` : `${done} cadastros excluídos.`);
    if (failures) onClose();
    else onDeleted();
    void reload();
  }

  return (
    <Dialog open fullWidth maxWidth="xs" aria-labelledby="delete-title" onClose={() => { if (!sending) onClose(); }}>
      <DialogTitle id="delete-title" sx={{ overflowWrap: 'anywhere' }}>{names.length === 1 ? `Excluir ${names[0]}?` : `Excluir ${names.length} cadastros?`}</DialogTitle>
      <DialogContent sx={{ overflowWrap: 'anywhere' }}>
        {names.length > 1 && <p style={{ marginTop: 0 }}>{names.join(', ')}.</p>}
        Os dados e os lembretes serão apagados. Isso não pode ser desfeito.
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button disabled={sending} onClick={onClose} sx={{ minHeight: 44 }}>Cancelar</Button>
        <Button color="error" variant="contained" loading={sending} onClick={remove} sx={{ minHeight: 44 }}>Excluir</Button>
      </DialogActions>
    </Dialog>
  );
}
