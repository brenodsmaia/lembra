import { createTheme } from '@mui/material/styles';
import type {} from '@mui/x-date-pickers/themeAugmentation';
import { ptBR } from '@mui/material/locale';
import { ptBR as ptBRDates } from '@mui/x-date-pickers/locales';

/** Colors: info = people, warning = companies, secondary = birthdays. Always light, even when the device is in dark mode. */
export const theme = createTheme({
  cssVariables: true,
  palette: {
    mode: 'light',
    primary: { main: '#23518c' }, secondary: { main: '#7a2a91' }, info: { main: '#0b6478' }, warning: { main: '#8a4b08' }, error: { main: '#b3261e' },
    background: { default: '#f6f7f9', paper: '#ffffff' }, text: { primary: '#1b2430', secondary: '#526070' },
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: '"Roboto Variable", Roboto, sans-serif',
    h5: { fontWeight: 600 }, h6: { fontWeight: 600 }, button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    // Translucent dark blue: content shows through slightly when scrolling.
    MuiAppBar: { styleOverrides: { root: { backgroundColor: 'rgba(24, 45, 77, 0.88)', backdropFilter: 'blur(10px)', color: '#fff' } } },
    MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: { root: { borderRadius: 999 } } },
    MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
    // Borders and hints with enough contrast to read in sunlight.
    MuiOutlinedInput: { styleOverrides: { notchedOutline: { borderColor: '#7b8794' }, input: { '&::placeholder': { color: '#526070', opacity: 1 } } } },
    MuiPickersOutlinedInput: { styleOverrides: { notchedOutline: { borderColor: '#7b8794' } } },
    MuiCard: { defaultProps: { elevation: 0 }, styleOverrides: { root: { borderRadius: 20 } } },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 24 }, paperFullScreen: { borderRadius: 0 } } },
  },
}, ptBR, ptBRDates);

