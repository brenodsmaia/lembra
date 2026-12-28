import Dialog from '@mui/material/Dialog';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { api, type Broker } from '../api';
import { LoginScreen } from '../screens/LoginScreen';
import { LoadError } from './LoadError';
import { Loading } from './Loading';

/** What only a logged in broker sees. Logged out, asks for the login right there. */
export function LoggedIn({ children, ...login }: { children: (me: Broker) => ReactNode; notice?: string; intro?: string }) {
  const { data: me, error, refetch } = useQuery({ queryKey: ['me'], queryFn: api.me, staleTime: Infinity });
  if (error) return <LoadError error={error} retry={refetch} sx={{ m: 3 }} />;
  if (me === undefined) return <Loading />;
  if (!me) return <LoginScreen {...login} />;
  return (
    <>
      {children(me)}
      {/* Expired session: the login opens on top, and whatever was being typed stays underneath. */}
      {me.expired && <Dialog open fullScreen aria-label="Entrar de novo"><LoginScreen me={me} /></Dialog>}
    </>
  );
}
