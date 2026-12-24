import Box from '@mui/material/Box';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import type { ImportRow } from '../api';
import { CONTACT_KINDS, STATUS_LABELS } from '../contacts';
import { TextInput } from './TextInput';
import { formatPartialDate } from '../formats';

export const emptyRow = (type: ImportRow['type'] = 'PERSON'): ImportRow => ({
  type, status: 'LEAD', name: '', phone: '', phone2: '', cnpj: '', decisionMakerPhone: '', hrPhone: '', contactPhone: '',
  contactPerson: '', birthDate: '', planDate: '', lastContact: '', insurer: '', plan: '',
});

type Props = { row: ImportRow; errors: Record<string, string>; onChange: (l: ImportRow) => void };

/** Fields of an import row, used in the review and in quick entry. */
export function ImportRowFields({ row, errors, onChange }: Props) {
  const update = (field: string, value: string) => onChange({ ...row, [field]: value });
  const fields = CONTACT_KINDS[row.type === 'PERSON' ? 'people' : 'companies'].fields
    .map((c) => ({ ...c, id: (c.id === 'tradeName' ? 'name' : c.id) as keyof ImportRow }));
  const dateField = (id: 'planDate' | 'lastContact', label: string, hint?: string) => (
    <TextField size="small" label={label} value={row[id]} placeholder="dd/mm/aaaa" error={!!errors[id]} helperText={errors[id] ?? hint}
      onChange={(e) => update(id, formatPartialDate(e.target.value))} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
  );
  return (
    <Box sx={{ display: 'grid', gap: 2, alignItems: 'start', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' }}>
      <TextField select size="small" label="Tipo" value={row.type} onChange={(e) => update('type', e.target.value)}>
        <MenuItem value="PERSON">Pessoa</MenuItem><MenuItem value="COMPANY">Empresa</MenuItem>
      </TextField>
      {fields.map((c) => (
        <TextInput key={c.id} options={c.options} size="small" name={c.id} label={c.label} required={c.required} placeholder={c.hint} type={c.phone ? 'tel' : 'text'}
          {...(c.digitsOnly && { slotProps: { htmlInput: { inputMode: 'numeric' } } })}
          value={row[c.id]} error={!!errors[c.id]} helperText={errors[c.id] ?? c.help}
          onChange={(t) => update(c.id, c.format ? c.format(t) : t)} />
      ))}
      <TextField select size="small" label="Situação" value={row.status} onChange={(e) => update('status', e.target.value)}>
        {Object.entries(STATUS_LABELS).map(([v, r]) => <MenuItem key={v} value={v}>{r}</MenuItem>)}
      </TextField>
      {row.status === 'CLIENT' && dateField('planDate', 'Data de geração do plano')}
      {dateField('lastContact', 'Último contato', row.status === 'CLIENT' ? 'Se ficar vazio, vale a data do plano.' : 'Se ficar vazio, vale hoje.')}
    </Box>
  );
}
