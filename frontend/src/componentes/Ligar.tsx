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
import { useState, type MouseEvent } from 'react';
import type { Fone } from '../api';
import { telefone } from '../formatos';
import { useTelaLarga } from './telaLarga';

type Props = {
  telefones: Fone[]; nome: string;
  detalhe?: string; // ex.: "Falar com Jorge Alves"
  aparencia: 'botao' | 'icone' | 'tabela';
};

const discar = (f: Fone) => `tel:+55${f.numero}`;

/** Com um telefone, liga direto. Com vários, pergunta para quem. */
export function Ligar({ telefones, nome, detalhe, aparencia }: Props) {
  const larga = useTelaLarga();
  const [ancora, setAncora] = useState<HTMLElement | null>(null);
  const [primeiro, ...outros] = telefones;
  if (!primeiro) return aparencia === 'icone' ? null : <Typography variant="body2" color="textSecondary">Sem telefone</Typography>;

  const fechar = () => setAncora(null);
  const escolher = { onClick: (e: MouseEvent<HTMLElement>) => setAncora(e.currentTarget), 'aria-haspopup': larga ? 'menu' as const : 'dialog' as const };
  const acao = outros.length ? escolher : { href: discar(primeiro) };
  const numero = telefone(primeiro.numero);

  return (
    // Fica dentro de linhas clicáveis: ligar não pode abrir a ficha junto.
    <Box onClick={(e) => e.stopPropagation()} sx={{ minWidth: 0, ...(aparencia === 'botao' && { flex: { xs: 1, md: 'none' } }) }}>
      {aparencia === 'botao' && (
        <Button variant="contained" fullWidth startIcon={<PhoneRounded />} aria-label={outros.length ? `Ligar para ${nome}, ${telefones.length} telefones` : `Ligar para ${nome}, ${numero}`}
          sx={{ minHeight: 44, px: 2.5, whiteSpace: 'nowrap' }} {...acao}>
          {!larga ? 'Ligar' : outros.length ? `Ligar, ${telefones.length} telefones` : numero}
        </Button>
      )}
      {aparencia === 'icone' && <IconButton color="primary" aria-label={`Ligar para ${nome}`} sx={{ width: 48, height: 48 }} {...acao}><PhoneRounded /></IconButton>}
      {aparencia === 'tabela' && (
        <>
          <Link href={discar(primeiro)} underline="hover" variant="body2" noWrap sx={{ display: 'block', fontWeight: 500 }}>{numero}</Link>
          <Complemento primeiro={primeiro} outros={outros.length} nome={nome} escolher={escolher} />
        </>
      )}
      {larga ? (
        <Menu anchorEl={ancora} open={!!ancora} onClose={fechar}>
          {telefones.map((f) => (
            <MenuItem key={f.rotulo} component="a" href={discar(f)} onClick={fechar} sx={{ minHeight: 44, gap: 1.5 }}>
              <PhoneRounded color="primary" fontSize="small" />
              <Typography sx={{ fontWeight: 600, minWidth: 84 }}>{f.rotulo}</Typography>{telefone(f.numero)}
            </MenuItem>
          ))}
        </Menu>
      ) : (
        <Drawer anchor="bottom" open={!!ancora} onClose={fechar} slotProps={{ paper: { role: 'dialog', 'aria-label': `Ligar para ${nome}`, sx: { borderRadius: '20px 20px 0 0', pb: 2 } } }}>
          <Stack direction="row" sx={{ alignItems: 'flex-start', p: 2.5, pb: 1 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="h6" component="h2">Ligar para quem?</Typography>
              <Typography variant="body2" color="textSecondary" sx={{ overflowWrap: 'anywhere' }}>{[nome, detalhe].filter(Boolean).join('. ')}</Typography>
            </Box>
            <IconButton aria-label="Fechar" onClick={fechar} sx={{ mt: -0.5, mr: -1 }}><CloseRounded /></IconButton>
          </Stack>
          <List disablePadding>
            {telefones.map((f) => (
              <ListItemButton key={f.rotulo} component="a" href={discar(f)} onClick={fechar} sx={{ px: 2.5, minHeight: 60 }}>
                <ListItemIcon sx={{ minWidth: 40 }}><PhoneRounded color="primary" /></ListItemIcon>
                <ListItemText primary={f.rotulo} secondary={telefone(f.numero)} slotProps={{ primary: { sx: { fontWeight: 600 } } }} />
              </ListItemButton>
            ))}
          </List>
        </Drawer>
      )}
    </Box>
  );
}

/** Segunda linha da tabela: de quem é o número e quantos outros existem. "Telefone" sozinho não diz nada, então some. */
function Complemento({ primeiro, outros, nome, escolher }: { primeiro: Fone; outros: number; nome: string; escolher: object }) {
  const dono = primeiro.rotulo === 'Telefone' ? '' : primeiro.rotulo;
  if (!outros) return dono ? <Typography variant="body2" color="textSecondary">{dono}</Typography> : null;
  const mais = dono ? `mais ${outros}` : `mais ${outros} ${outros === 1 ? 'telefone' : 'telefones'}`;
  return (
    <Link component="button" underline="hover" variant="body2" color="textSecondary" aria-label={`Ver todos os telefones de ${nome}`}
      sx={{ display: 'flex', alignItems: 'center', whiteSpace: 'nowrap' }} {...escolher}>
      {[dono, mais].filter(Boolean).join(', ')}<KeyboardArrowDownRounded sx={{ fontSize: 18 }} />
    </Link>
  );
}
