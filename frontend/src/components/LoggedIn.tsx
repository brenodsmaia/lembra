import Dialog from '@mui/material/Dialog';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { api, type Broker } from '../api';
import { LoginScreen } from '../screens/LoginScreen';
import { LoadError } from './LoadError';
import { Loading } from './Loading';

/** What only a logged in broker sees. Logged out, asks for the login right there. */
export function LoggedIn({ children, ...login }: { children: (me: Broker) => ReactNode; notice?: string; intro?: string }) {
  const { data: me, error, refetch } = useQuery({ queryKey: ['me'], queryFn: api.me, staleTime: Infinity });
  const [swapping, setSwapping] = useState(false);
  /**
   * For the login of another account: "swap" throws away the data of the previous one with its screens already gone.
   * Still there, anything that drew them again would ask for that data with the new session.
   */
  function withoutScreens(swap: () => void) {
    flushSync(() => setSwapping(true));
    swap();
    setSwapping(false);
  }
  if (swapping) return <Loading />;
  if (error) return <LoadError error={error} retry={refetch} sx={{ m: 3 }} />;
  if (me === undefined) return <Loading />;
  if (!me) return <LoginScreen {...login} />;
  return (
    <>
      {children(me)}
      {/* Expired session: the login opens on top, and whatever was being typed stays underneath. */}
      {me.expired && (
        // The name goes on the element with the dialog role. There is no title for the "aria-labelledby" MUI adds.
        <Dialog open fullScreen slotProps={{ paper: { 'aria-label': 'Entrar de novo', 'aria-labelledby': undefined } }}>
          <LoginScreen me={me} withoutScreens={withoutScreens} />
        </Dialog>
      )}
    </>
  );
}
