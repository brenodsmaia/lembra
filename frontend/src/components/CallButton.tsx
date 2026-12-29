import CloseRounded from '@mui/icons-material/CloseRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import PhoneRounded from '@mui/icons-material/PhoneRounded';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { MouseEvent } from 'react';
import type { Phone } from '../api';
import { formatPhone } from '../formats';
import { useLayer } from './layer';
import { useWideScreen } from './wideScreen';

type Props = {
  phones: Phone[]; name: string;
  detail?: string; // e.g. "Falar com Jorge Alves"
  appearance: 'button' | 'icon' | 'table';
};

const dial = (f: Phone) => `tel:+55${f.number}`;

/** With one phone, calls right away. With several, asks which one. */
export function CallButton({ phones, name, detail, appearance }: Props) {
  const wide = useWideScreen();
  const { data: anchor, show, hide: close } = useLayer<HTMLElement>();
  const [first, ...others] = phones;
  if (!first) return appearance === 'icon' ? null : <Typography variant="body2" color="textSecondary">Sem telefone</Typography>;

  const closeAfterCall = () => setTimeout(close, 500); // going back right away could cancel the call
  const openPicker = { onClick: (e: MouseEvent<HTMLElement>) => show(e.currentTarget), 'aria-haspopup': wide ? 'menu' as const : 'dialog' as const };
  const action = others.length ? openPicker : { href: dial(first) };
  const number = formatPhone(first.number);

  return (
    // It sits inside clickable rows: calling must not open the contact too.
    <Box onClick={(e) => e.stopPropagation()} sx={{ minWidth: 0, ...(appearance === 'button' && { flex: { xs: '1 1 auto', md: 'none' } }) }}>
      {appearance === 'button' && (
        <Button variant="contained" fullWidth startIcon={<PhoneRounded />} aria-label={others.length ? `Ligar para ${name}, ${phones.length} telefones` : `Ligar para ${name}, ${number}`}
          sx={{ minHeight: 44, px: { xs: 1, sm: 2.5 }, whiteSpace: 'nowrap' }} {...action}>
          {!wide ? 'Ligar' : others.length ? `Ligar, ${phones.length} telefones` : number}
        </Button>
      )}
      {appearance === 'icon' && <IconButton color="primary" aria-label={`Ligar para ${name}`} sx={{ width: 48, height: 48 }} {...action}><PhoneRounded /></IconButton>}
      {appearance === 'table' && (
        <>
          <Link href={dial(first)} underline="hover" variant="body2" noWrap sx={{ display: 'block', fontWeight: 500 }}>{number}</Link>
          <PhoneNote first={first} others={others.length} name={name} openPicker={openPicker} />
        </>
      )}
      {wide ? (
        <Menu anchorEl={anchor} open={!!anchor} onClose={close}>
          {phones.map((f) => (
            <MenuItem key={f.label} component="a" href={dial(f)} onClick={closeAfterCall} sx={{ minHeight: 44, gap: 1.5 }}>
              <PhoneRounded color="primary" fontSize="small" />
              <Typography sx={{ fontWeight: 600, minWidth: 84 }}>{f.label}</Typography>{formatPhone(f.number)}
            </MenuItem>
          ))}
        </Menu>
      ) : (
        <Drawer anchor="bottom" open={!!anchor} onClose={close} slotProps={{ paper: { role: 'dialog', 'aria-label': `Ligar para ${name}`, sx: { borderRadius: '20px 20px 0 0', pb: 2 } } }}>
          <Stack direction="row" sx={{ alignItems: 'flex-start', p: 2.5, pb: 1 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="h6" component="h2">Ligar para quem?</Typography>
              <Typography variant="body2" color="textSecondary" sx={{ overflowWrap: 'anywhere' }}>{[name, detail].filter(Boolean).join('. ')}</Typography>
            </Box>
            <IconButton aria-label="Fechar" onClick={close} sx={{ mt: -0.5, mr: -1 }}><CloseRounded /></IconButton>
          </Stack>
          <List disablePadding>
            {phones.map((f) => (
              <ListItemButton key={f.label} component="a" href={dial(f)} onClick={closeAfterCall} sx={{ px: 2.5, minHeight: 60 }}>
                <ListItemIcon sx={{ minWidth: 40 }}><PhoneRounded color="primary" /></ListItemIcon>
                <ListItemText primary={f.label} secondary={formatPhone(f.number)} slotProps={{ primary: { sx: { fontWeight: 600 } } }} />
              </ListItemButton>
            ))}
          </List>
        </Drawer>
      )}
    </Box>
  );
}

/** Second line in the table: whose number it is and how many others there are. "Telefone" alone says nothing, so it is hidden. */
function PhoneNote({ first, others, name, openPicker }: { first: Phone; others: number; name: string; openPicker: object }) {
  const owner = first.label === 'Telefone' ? '' : first.label;
  if (!others) return owner ? <Typography variant="body2" color="textSecondary">{owner}</Typography> : null;
  const more = owner ? `mais ${others}` : `mais ${others} ${others === 1 ? 'telefone' : 'telefones'}`;
  return (
    <Link component="button" underline="hover" variant="body2" color="textSecondary" aria-label={`Ver todos os telefones de ${name}`}
      sx={{ display: 'flex', alignItems: 'center', whiteSpace: 'nowrap' }} {...openPicker}>
      {[owner, more].filter(Boolean).join(', ')}<KeyboardArrowDownRounded sx={{ fontSize: 18 }} />
    </Link>
  );
}
