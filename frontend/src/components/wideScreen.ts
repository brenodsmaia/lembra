import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

/** True on computers. On phones, tables become lists and the schedule gets tabs. */
export const useWideScreen = () => useMediaQuery(useTheme().breakpoints.up('md'), { noSsr: true });
