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
import { api, type Periodos } from '../api';
import { useAcoes } from './acoes';
import { useAvisar } from './Avisos';
import { Falha } from './Falha';

const OPCOES = Array.from({ length: 60 }, (_, i) => i + 1).filter((n) => n <= 12 || n % 6 === 0);

/** De quanto em quanto tempo lembrar. Muda a agenda inteira, por isso pede para salvar e pode ser desfeito. */
export function Lembretes({ aoFechar }: { aoFechar: () => void }) {
  const { executar } = useAcoes();
  const avisar = useAvisar();
  const { data, error, refetch } = useQuery({ queryKey: ['periodos'], queryFn: api.periodos });
  const [mudancas, setMudancas] = useState<Partial<Periodos>>({});
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    const antes = data!;
    setSalvando(true);
    const gravou = await executar(() => api.salvarPeriodos({ ...antes, ...mudancas }));
    setSalvando(false);
    if (!gravou) return;
    avisar('Lembretes atualizados.', () => void executar(() => api.salvarPeriodos(antes)));
    aoFechar();
  }
  const campo = (id: keyof Periodos, rotulo: string) => {
    const valor = mudancas[id] ?? data?.[id] ?? '';
    return (
      <TextField select fullWidth label={rotulo} value={valor} disabled={!data} onChange={(e) => setMudancas({ ...mudancas, [id]: Number(e.target.value) })}>
        {OPCOES.concat(valor === '' || OPCOES.includes(valor) ? [] : valor).map((n) => <MenuItem key={n} value={n}>{n === 1 ? '1 mês' : `${n} meses`}</MenuItem>)}
      </TextField>
    );
  };
  return (
    <Dialog open fullWidth maxWidth="xs" aria-labelledby="titulo-lembretes" onClose={() => { if (!salvando) aoFechar(); }}>
      <DialogTitle id="titulo-lembretes" sx={{ pb: 1 }}>Lembretes</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5}>
          <Typography color="textSecondary">De quanto em quanto tempo o Lembra avisa que é hora de falar de novo.</Typography>
          {error && <Falha erro={error} tentar={refetch} />}
          {campo('mesesPessoas', 'Lembrar de falar com pessoas a cada')}
          {campo('mesesEmpresas', 'Lembrar de falar com empresas a cada')}
          <Typography variant="body2" color="textSecondary">Ao salvar, a data do próximo contato muda em todos os cadastros. Dá para desfazer.</Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button disabled={salvando} onClick={aoFechar} sx={{ minHeight: 44 }}>Cancelar</Button>
        <Button variant="contained" disabled={!data} loading={salvando} onClick={salvar} sx={{ minHeight: 44 }}>Salvar</Button>
      </DialogActions>
    </Dialog>
  );
}
