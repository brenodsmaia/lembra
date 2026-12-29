import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import visuallyHidden from '@mui/utils/visuallyHidden';
import { useId, type Ref } from 'react';
import type { Kind, Status } from '../api';
import { CONTACT_KINDS, STATUS_LABELS, type Values } from '../contacts';
import { formatDate } from '../formats';

const TITLE = 'Este cadastro foi alterado em outra tela.';

type Props = {
  ref: Ref<HTMLDivElement>; kind: Kind;
  fields: string[]; // the ones changed in both places
  stored: Values; typed: Values;
  onChoose: (keepTyped: boolean) => void;
};

function textOf(field: string, values: Values) {
  if (field === 'status') {
    const status = values.status as Status;
    const planDate = status === 'CLIENT' && values.planDate;
    return `${STATUS_LABELS[status]}${planDate ? `, data do plano ${formatDate(planDate)}` : ''}`;
  }
  const value = values[field];
  if (!value?.trim()) return 'vazio';
  return field === 'lastContact' ? formatDate(value) : value;
}

/** Shows both values of each field changed here and somewhere else, and asks which ones stay. */
export function ConflictAlert({ ref, kind, fields, stored, typed, onChoose }: Props) {
  const id = useId();
  const labelOf = (field: string) => (field === 'status' ? 'Situação' : field === 'lastContact' ? 'Data do último contato'
    : CONTACT_KINDS[kind].fields.find((f) => f.id === field)?.label ?? field);
  return (
    <>
      {/* Announced once. The box below follows what is typed and would be read again at each letter. */}
      <Box role="alert" sx={visuallyHidden}>{TITLE} {fields.map(labelOf).join(', ')}: escolha o que manter.</Box>
      <Alert ref={ref} severity="warning" role="group" aria-labelledby={id} tabIndex={-1}
        sx={{ mb: 1, '& .MuiAlert-message': { flex: 1, minWidth: 0 } }}>
        <AlertTitle id={id}>{TITLE}</AlertTitle>
        {/* Long notes scroll here, so the buttons stay on a phone screen. */}
        <Box tabIndex={0} role="region" aria-label="Valores diferentes" sx={{ maxHeight: { xs: '18vh', sm: '25vh' }, overflowY: 'auto', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
          {fields.map((field) => (
            <Box key={field} sx={{ mb: 1 }}>
              <Typography variant="subtitle2" component="p">{labelOf(field)}</Typography>
              <Typography variant="body2">Está salvo: {textOf(field, stored)}</Typography>
              <Typography variant="body2">Você digitou: {textOf(field, typed)}</Typography>
            </Box>
          ))}
        </Box>
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mt: 1 }}>
          <Button variant="contained" onClick={() => onChoose(true)} sx={{ minHeight: 44, flexGrow: 1 }}>Manter o que digitei</Button>
          <Button variant="outlined" onClick={() => onChoose(false)} sx={{ minHeight: 44, flexGrow: 1 }}>Usar o que está salvo</Button>
        </Stack>
      </Alert>
    </>
  );
}
