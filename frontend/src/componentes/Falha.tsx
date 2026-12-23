import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import type { SxProps } from '@mui/material/styles';

/** Erro ao carregar uma tela, com botão para tentar de novo. */
export function Falha({ erro, tentar, sx }: { erro: Error; tentar: () => unknown; sx?: SxProps }) {
  return <Alert severity="error" sx={sx} action={<Button color="inherit" size="small" onClick={() => tentar()}>Tentar de novo</Button>}>{erro.message}</Alert>;
}
