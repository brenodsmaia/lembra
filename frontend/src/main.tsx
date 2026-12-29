import '@fontsource-variable/roboto';
import { createRoot } from 'react-dom/client';
import { AppRoot, createQueryClient } from './AppRoot';

createRoot(document.getElementById('root')!).render(<AppRoot queryClient={createQueryClient()} />);
