import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import dayjs from 'dayjs';
import 'dayjs/locale/pt-br';
import { StrictMode } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ApiError, setSessionExpiredHandler, setShownAccountReader, type Broker } from './api';
import { App } from './App';
import { Toasts } from './components/Toasts';
import { theme } from './theme';

dayjs.locale('pt-br');

export function createQueryClient() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500) } },
  });
  setShownAccountReader(() => queryClient.getQueryData<Broker | null>(['me'])?.id);
  // Expired session: App.tsx asks for the password on top of the screen, without losing what was typed.
  setSessionExpiredHandler(() => queryClient.setQueryData<Broker | null>(['me'], (me) => me && { ...me, expired: true }));
  return queryClient;
}

/** The app with everything around it. main.tsx and the screen tests mount the same thing. */
export function AppRoot({ queryClient }: { queryClient: QueryClient }) {
  return (
    <StrictMode>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="pt-br">
          <QueryClientProvider client={queryClient}>
            <BrowserRouter>
              <Toasts><App /></Toasts>
            </BrowserRouter>
          </QueryClientProvider>
        </LocalizationProvider>
      </ThemeProvider>
    </StrictMode>
  );
}
