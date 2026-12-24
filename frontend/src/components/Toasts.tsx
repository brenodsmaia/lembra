import Button from '@mui/material/Button';
import Snackbar from '@mui/material/Snackbar';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

type Toast = { id: number; text: string; undo?: () => void };
const ToastContext = createContext<(text: string, undo?: () => void) => void>(() => {});

/** Quick message at the bottom, with an optional "Desfazer" (undo) button. */
export const useToast = () => useContext(ToastContext);

export function Toasts({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [open, setOpen] = useState(false);
  const showToast = useCallback((text: string, undo?: () => void) => {
    setToast({ id: Date.now(), text, undo });
    setOpen(true);
  }, []);
  return (
    <ToastContext value={showToast}>
      {children}
      <Snackbar
        key={toast?.id} open={open} autoHideDuration={7000} message={toast?.text}
        onClose={(_, reason) => { if (reason !== 'clickaway') setOpen(false); }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} sx={{ mb: { xs: 8, md: 0 } }}
        action={toast?.undo && (
          <Button size="small" color="inherit" onClick={() => { setOpen(false); toast.undo!(); }}>Desfazer</Button>
        )}
      />
    </ToastContext>
  );
}
