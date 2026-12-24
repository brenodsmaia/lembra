import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type ReminderIntervals } from '../api';
import { useActions } from './actions';
import { useToast } from './Toasts';
import { LoadError } from './LoadError';

const OPTIONS = Array.from({ length: 60 }, (_, i) => i + 1).filter((n) => n <= 12 || n % 6 === 0);

/** How often to remind. It changes the whole schedule, so it needs saving and can be undone. */
export function RemindersDialog({ onClose }: { onClose: () => void }) {
  const { run } = useActions();
  const showToast = useToast();
  const { data, error, refetch } = useQuery({ queryKey: ['reminders'], queryFn: api.reminders });
  const [changes, setChanges] = useState<Partial<ReminderIntervals>>({});
  const [saving, setSaving] = useState(false);

  async function save() {
    const previous = data!;
    setSaving(true);
    const saved = await run(() => api.saveReminders({ ...previous, ...changes }));
    setSaving(false);
    if (!saved) return;
    showToast('Lembretes atualizados.', () => void run(() => api.saveReminders(previous)));
    onClose();
  }
  const field = (id: keyof ReminderIntervals, label: string) => {
    const value = changes[id] ?? data?.[id] ?? '';
    return (
      <TextField select fullWidth label={label} value={value} disabled={!data} onChange={(e) => setChanges({ ...changes, [id]: Number(e.target.value) })}>
        {OPTIONS.concat(value === '' || OPTIONS.includes(value) ? [] : value).map((n) => <MenuItem key={n} value={n}>{n === 1 ? '1 mês' : `${n} meses`}</MenuItem>)}
      </TextField>
    );
  };
  return (
    <Dialog open fullWidth maxWidth="xs" aria-labelledby="reminders-title" onClose={() => { if (!saving) onClose(); }}>
      <DialogTitle id="reminders-title" sx={{ pb: 1 }}>Lembretes</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5}>
          <Typography color="textSecondary">De quanto em quanto tempo o Lembra avisa que é hora de falar de novo.</Typography>
          {error && <LoadError error={error} retry={refetch} />}
          {field('personMonths', 'Lembrar de falar com pessoas a cada')}
          {field('companyMonths', 'Lembrar de falar com empresas a cada')}
          <Typography variant="body2" color="textSecondary">Ao salvar, a data do próximo contato muda em todos os cadastros. Dá para desfazer.</Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button disabled={saving} onClick={onClose} sx={{ minHeight: 44 }}>Cancelar</Button>
        <Button variant="contained" disabled={!data} loading={saving} onClick={save} sx={{ minHeight: 44 }}>Salvar</Button>
      </DialogActions>
    </Dialog>
  );
}
