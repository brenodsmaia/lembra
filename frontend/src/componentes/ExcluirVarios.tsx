import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import { useState } from 'react';
import { api, ErroApi, type Cadastro, type Tipo } from '../api';
import { cnpjDe, nomeDe } from '../cadastros';
import { useAcoes } from './acoes';
import { useAvisar } from './Avisos';

type Props = { tipo: Tipo; cadastros: Cadastro[]; aoFechar: () => void; aoExcluir?: () => void };

/** Uma confirmação só, para um ou vários cadastros. */
export function ExcluirVarios({ tipo, cadastros, aoFechar, aoExcluir }: Props) {
  const { recarregar } = useAcoes();
  const avisar = useAvisar();
  const [enviando, setEnviando] = useState(false);
  const nomes = cadastros.map((c) => nomeDe(tipo, c) + (cnpjDe(c) && ` (CNPJ ${cnpjDe(c)})`));

  async function excluir() {
    setEnviando(true);
    const respostas = await Promise.allSettled(cadastros.map((c) => api.excluir(tipo, c.id)));
    // 404 = já tinha sido excluído em outra aba ou aparelho
    const falhas = respostas.filter((r) => r.status === 'rejected' && !(r.reason instanceof ErroApi && r.reason.status === 404)).length;
    const feitos = cadastros.length - falhas;
    avisar(falhas ? `${feitos} de ${cadastros.length} excluídos. Tente de novo com os que ficaram na lista.`
      : feitos === 1 ? `${nomes[0]}: cadastro excluído.` : `${feitos} cadastros excluídos.`);
    aoFechar();
    if (!falhas) aoExcluir?.();
    void recarregar();
  }

  return (
    <Dialog open fullWidth maxWidth="xs" aria-labelledby="titulo-excluir" onClose={() => { if (!enviando) aoFechar(); }}>
      <DialogTitle id="titulo-excluir" sx={{ overflowWrap: 'anywhere' }}>{nomes.length === 1 ? `Excluir ${nomes[0]}?` : `Excluir ${nomes.length} cadastros?`}</DialogTitle>
      <DialogContent sx={{ overflowWrap: 'anywhere' }}>
        {nomes.length > 1 && <p style={{ marginTop: 0 }}>{nomes.join(', ')}.</p>}
        Os dados e os lembretes serão apagados. Isso não pode ser desfeito.
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button disabled={enviando} onClick={aoFechar}>Cancelar</Button>
        <Button color="error" variant="contained" loading={enviando} onClick={excluir}>Excluir</Button>
      </DialogActions>
    </Dialog>
  );
}
