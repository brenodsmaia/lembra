import '@fontsource-variable/roboto';
import 'dayjs/locale/pt-br';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ErroApi, quandoSessaoVencer, type Corretor } from './api';
import { App } from './App';
import { Avisos } from './componentes/Avisos';
import { tema } from './tema';

dayjs.locale('pt-br');

const consultas = new QueryClient({
  defaultOptions: { queries: { retry: (n, e) => n < 2 && !(e instanceof ErroApi && e.status >= 400 && e.status < 500) } },
});
// Sessão vencida: App.tsx pede a senha por cima da tela, sem perder o que estava digitado.
quandoSessaoVencer(() => consultas.setQueryData<Corretor | null>(['eu'], (eu) => eu && { ...eu, vencida: true }));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={tema}>
      <CssBaseline />
      <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="pt-br">
        <QueryClientProvider client={consultas}>
          <BrowserRouter>
            <Avisos><App /></Avisos>
          </BrowserRouter>
        </QueryClientProvider>
      </LocalizationProvider>
    </ThemeProvider>
  </StrictMode>,
);
