import Button from '@mui/material/Button';
import Snackbar from '@mui/material/Snackbar';
import { notifyManager, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Broker } from '../api';

// "owner" is the account a message belongs to. Without it, the message shows to whoever is at the screen.
type Toast = { id: number; text: string; owner?: number; undo?: () => void; note?: () => void };
type ShowToast = (text: string, undo?: () => void, note?: () => void, owner?: number) => void;
const ToastContext = createContext<ShowToast>(() => {});

/** Quick message at the bottom, with optional "Anotar" (write a note) and "Desfazer" (undo) buttons. */
export const useToast = () => useContext(ToastContext);

/**
 * For the screens of one account: every message shown from inside belongs to it, so a new component has nothing to remember.
 * "alive" is false once the account left the tab: an answer that arrives later shows nothing.
 */
export function OwnToasts({ owner, alive, children }: { owner: number; alive: () => boolean; children: ReactNode }) {
  const showToast = useToast();
  const ownToast = useCallback<ShowToast>((text, undo, note) => { if (alive()) showToast(text, undo, note, owner); }, [showToast, owner, alive]);
  return <ToastContext value={ownToast}>{children}</ToastContext>;
}

export function Toasts({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const meNow = useCallback(() => queryClient.getQueryData<Broker | null>(['me']), [queryClient]);
  const accountNow = useCallback(() => meNow()?.id, [meNow]);
  // Only listens to what is already known about the account: it never asks the server.
  const me = useSyncExternalStore(useCallback((changed: () => void) => queryClient.getQueryCache().subscribe(notifyManager.batchCalls(changed)), [queryClient]), meNow);
  const showToast = useCallback<ShowToast>((text, undo, note, owner) => {
    if (owner !== undefined && owner !== accountNow()) return;
    setToast({ id: Date.now(), text, owner, undo, note });
    setOpen(true);
  }, [accountNow]);
  // Another account took the tab: the message is removed at once, without the closing animation, and forgotten.
  if (toast?.owner !== undefined && toast.owner !== me?.id) setToast(null);
  // Expired session: the login is on top, and a message of the account may name a client. It is kept, not drawn:
  // drawn again after the same account logs in, its time starts over (a message already closed stays closed).
  const hidden = toast?.owner !== undefined && me?.expired;
  return (
    <ToastContext value={showToast}>
      {children}
      {toast && !hidden && (
        <Snackbar
          key={toast.id} open={open} autoHideDuration={toast.note ? 10_000 : 7000} message={toast.text}
          onClose={(_, reason) => { if (reason !== 'clickaway') setOpen(false); }}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} sx={{ mb: { xs: 8, md: 0 } }}
          action={toast.undo && (
            <>
              {toast.note && <Button color="inherit" sx={{ minHeight: 44 }} onClick={() => { setOpen(false); toast.note!(); }}>Anotar</Button>}
              <Button color="inherit" sx={{ minHeight: 44 }} onClick={() => { setOpen(false); toast.undo!(); }}>Desfazer</Button>
            </>
          )}
        />
      )}
    </ToastContext>
  );
}
