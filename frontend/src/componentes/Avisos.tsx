import Button from '@mui/material/Button';
import Snackbar from '@mui/material/Snackbar';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

type Aviso = { id: number; texto: string; desfazer?: () => void };
const Contexto = createContext<(texto: string, desfazer?: () => void) => void>(() => {});

/** Mensagem rápida no rodapé, com "Desfazer" opcional. */
export const useAvisar = () => useContext(Contexto);

export function Avisos({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [aberto, setAberto] = useState(false);
  const avisar = useCallback((texto: string, desfazer?: () => void) => {
    setAviso({ id: Date.now(), texto, desfazer });
    setAberto(true);
  }, []);
  return (
    <Contexto value={avisar}>
      {children}
      <Snackbar
        key={aviso?.id} open={aberto} autoHideDuration={7000} message={aviso?.texto}
        onClose={(_, motivo) => { if (motivo !== 'clickaway') setAberto(false); }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} sx={{ mb: { xs: 8, md: 0 } }}
        action={aviso?.desfazer && (
          <Button size="small" color="inherit" onClick={() => { setAberto(false); aviso.desfazer!(); }}>Desfazer</Button>
        )}
      />
    </Contexto>
  );
}
