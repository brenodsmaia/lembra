import { useQueryClient } from '@tanstack/react-query';
import { api, type Tipo } from '../api';
import { dataBr } from '../formatos';
import { useAvisar } from './Avisos';

/** Nome completo pode ter 120 letras; a mensagem fica curta e ainda diz de quem é. */
const curto = (nome: string) => (nome.length > 28 ? `${nome.slice(0, 27).trimEnd()}…` : nome);

/** Ações usadas em mais de uma tela. Depois de cada uma, agenda e listas são recarregadas. */
export function useAcoes() {
  const consultas = useQueryClient();
  const avisar = useAvisar();
  const recarregar = () => consultas.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'eu' });

  /** Devolve false se a ação falhou (a pessoa já foi avisada). */
  async function executar(acao: () => Promise<unknown>) {
    try {
      await acao();
    } catch (e) {
      avisar(e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.');
      void recarregar(); // sem esperar: sem internet, isto só termina quando a conexão volta
      return false;
    }
    await recarregar();
    return true;
  }

  const mudarContato = (tipo: Tipo, id: number, nome: string, anterior: string, data: string) => executar(async () => {
    const c = await api.registrarContato(tipo, id, data);
    avisar(`${curto(nome)}: próximo contato em ${dataBr(c.proximoContato)}`,
      () => executar(() => api.registrarContato(tipo, id, anterior)));
  });
  const darParabens = (tipo: Tipo, id: number, nome: string) => executar(async () => {
    await api.darParabens(tipo, id);
    avisar(`${curto(nome)}: parabéns registrado.`, () => executar(() => api.desfazerParabens(tipo, id)));
  });
  return { executar, recarregar, mudarContato, darParabens };
}
