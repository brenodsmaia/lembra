import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import { useAvisar } from './Avisos';

/** aoMudar devolve false se não conseguiu gravar. */
type Props = {
  valor: string | null; rotulo: string; aoMudar: (iso: string) => Promise<boolean>;
  descricao: string; // para leitor de tela, ex.: "último contato com Ana"
  erro?: string; dica?: string;
};

/** Data editável no lugar. Salva ao escolher o dia no calendário, com Enter ou ao sair do campo. */
export function CampoData({ valor, rotulo, descricao, aoMudar, erro, dica }: Props) {
  const avisar = useAvisar();
  const inicial = () => (valor ? dayjs(valor) : null);
  const [data, setData] = useState<dayjs.Dayjs | null>(inicial);
  const [versao, setVersao] = useState(0);
  const gravando = useRef(''); // Enter e sair do campo não gravam a mesma data duas vezes

  function voltar() {
    setData(inicial());
    setVersao((n) => n + 1); // recomeça o campo, senão o calendário ignora a mesma data na próxima escolha
  }
  // A data mudou por fora (ex.: "Desfazer").
  useEffect(() => { if (valor ? !data?.isSame(valor, 'day') : data) voltar(); }, [valor]); // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar(nova: dayjs.Dayjs | null) {
    if (!nova && !valor) return;
    if (!nova?.isValid() || nova.year() < 1950 || nova.isAfter(dayjs(), 'day')) {
      voltar();
      return avisar(`Informe dia, mês e ano, até a data de hoje.${valor ? ' A data anterior foi mantida.' : ''}`);
    }
    const iso = nova.format('YYYY-MM-DD');
    if (iso === valor || iso === gravando.current) return;
    gravando.current = iso;
    const gravou = await aoMudar(iso);
    gravando.current = '';
    if (!gravou) voltar();
  }
  return (
    <DatePicker
      key={versao} label={rotulo || undefined} value={data} disableFuture minDate={dayjs('1950-01-01')}
      dayOfWeekFormatter={(d) => d.format('dddd')[0].toUpperCase()} // D S T Q Q S S; o padrão "2ª, 3ª" parecia dia do mês
      onChange={(d) => setData(d)}
      // Só quando a escolha termina: escolher o ano, ou tocar em um dia antes do OK no celular, ainda não grava.
      onAccept={(d, contexto) => { if (contexto.source === 'view') void salvar(d); }}
      slotProps={{
        textField: {
          fullWidth: true, helperText: erro ?? dica, ...(erro && { error: true }),
          onBlur: (e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) void salvar(data); },
          onKeyDown: (e) => { if (e.key === 'Enter') void salvar(data); },
        },
        openPickerButton: { 'aria-label': `Escolher data: ${descricao}` },
      }}
    />
  );
}
