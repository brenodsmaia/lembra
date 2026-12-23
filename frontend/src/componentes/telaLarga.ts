import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

/** Verdadeiro no computador. No celular, tabelas viram listas e a agenda ganha abas. */
export const useTelaLarga = () => useMediaQuery(useTheme().breakpoints.up('md'), { noSsr: true });
