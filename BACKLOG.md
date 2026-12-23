# Backlog do Lembra

O que falta fazer, da maior para a menor prioridade em cada bloco. Ao terminar um item, mova para "Feito".

## Antes de abrir para outros corretores

- [ ] Hospedagem com HTTPS
- [ ] Backup automático do banco, com teste de restauração
- [ ] Recuperação de senha e confirmação de e-mail (precisa de um serviço de e-mail)
- [ ] LGPD: política de privacidade e exclusão de conta

- [ ] Limite de tentativas por endereço de internet (IP) e tamanho máximo dos pedidos
- [ ] Consultar o nome Lembra no INPI e no registro.br

## Problemas conhecidos

- [ ] Cadastro novo ainda não salvo: o botão Voltar do celular fecha a ficha e descarta o que foi digitado, sem perguntar
- [ ] O botão Voltar do celular sai da tela em vez de fechar "Ligar para quem?" e "Lembretes"
- [ ] Tarde da noite, em fusos atrás de Brasília (Manaus, Acre), a agenda de hoje pode aparecer vazia
- [ ] As telas não têm testes automáticos
- [ ] O mesmo cadastro aberto em duas abas: a última a salvar apaga a alteração da outra
- [ ] "Dei parabéns" logo após a virada do ano, para aniversário de 31/12, conta para o ano novo
- [ ] Importação de empresa com dois telefones genéricos guarda só um, sem avisar
- [ ] O cursor pula para o fim ao corrigir o meio de um telefone ou CNPJ

## Próximos requisitos

Propostos por um agente no papel de corretor. São hipóteses, a confirmar com corretores reais. Detalhes, critérios de pronto e fontes em [docs/requisitos.md](docs/requisitos.md).

- [ ] 1. Anotação do que foi combinado e data de retorno, ao tocar em "Falei hoje" (pequeno)
- [ ] 2. Vigência, mensalidade e aviso de renovação (médio; operadora e plano já feitos)
- [ ] 3. Etapas da venda e pendências (médio)
- [ ] 4. Vidas do plano, mudança de faixa etária e prazo do recém-nascido (médio)
- [ ] 5. Comissões a receber (médio)
- [ ] Botão do WhatsApp com mensagem pronta (pequeno)
- [ ] Exportar meus clientes para planilha
- [ ] Origem e indicação do cliente
- [ ] Pedidos de pós-venda, com protocolo
- [ ] Roteiro de portabilidade
- [ ] Mais de um contrato por cliente
- [ ] Equipe: dono da corretora vê a carteira dos corretores

## Outros itens do produto

- [ ] Redesenho das telas que faltam: cadastro, importar e primeira entrada (veja [docs/critica-ux.md](docs/critica-ux.md))
- [ ] Decidir se empresa pode ser cadastrada sem CNPJ
- [ ] Ligar a leitura de fotos e testar com páginas reais, escritas à mão (precisa de chave da Anthropic)
- [ ] Aplicativo Android: primeiro o site instalável no celular; depois, se fizer falta, o app na Play Store

## Feito

- [x] Agenda do dia, calendário, períodos configuráveis e aniversários
- [x] Pessoas e Empresas separadas, com contas por corretor
- [x] Importação por planilha e digitação rápida, com conferência
- [x] Acesso pela rede local
- [x] Nome Lembra, visual azul sempre claro e exclusão rápida
- [x] Operadora e plano de cada pessoa e empresa
- [x] Data de nascimento (ano opcional) no lugar do aniversário, com a idade na agenda
- [x] Ficha em painel lateral, que salva sozinha ao editar
- [x] Logo nova: laço amarelo sobre azul-escuro
- [x] Busca sem acento e com as palavras em qualquer ordem
- [x] Agenda e listas redesenhadas para o celular e o computador, com filtros e "Ligar para quem?"
- [x] Revisão do back-end e do front-end, com correções e testes
