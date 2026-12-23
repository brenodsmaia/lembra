# Requisitos novos: a visão do corretor

> **São hipóteses, não pesquisa de campo.** Simula a visão de um corretor; ninguém foi entrevistado. Valide com corretores reais antes de construir. Regra sem fonte está marcada "a confirmar com especialista".

**Ideia central:** hoje o CRM diz *com quem* falar. Falta dizer *por que* falar e *o que ficou combinado*. Os itens abaixo alimentam a mesma agenda.

## 1. Os 5 mais valiosos, em ordem

### 1º Anotações e próximo retorno (esforço pequeno)
**Problema:** o cliente diz "me liga dia 15, depois que eu falar com meu sócio". O sistema só guarda a data do último contato e lembra em 2 ou 3 meses. A venda esfria, ou o corretor volta para o papel.
**O sistema faria:** ao tocar em "Falei hoje", abre um campo opcional "o que foi combinado" e "retornar em". Sem nova data, vale o período de sempre.
**Pronto quando:**
- Retorno marcado para o dia 15 aparece na agenda do dia 15, com a anotação à vista.
- O cadastro mostra as anotações com data, da mais nova para a mais antiga.
- Dá para registrar "Falei hoje" sem escrever nada.

**Campos:** data de retorno; histórico (data, texto).

### 2º Dados do contrato e aviso de renovação (esforço médio)
**Problema:** a empresa recebe o boleto reajustado e liga irritada, ou já fechou com outro corretor.
**O sistema faria:** guardaria o contrato e criaria a tarefa "Renovação" antes do aniversário dele (sugestão: 90 dias, ajustável). Para MEI e empresário individual, lembraria também de separar os comprovantes do CNPJ.
**Pronto quando:**
- Contrato iniciado em 10/06 gera a tarefa em 12/03 (90 dias antes), todo ano.
- Concluir a renovação não altera o último contato nem repete a tarefa no mesmo ano.
- Cadastro antigo, sem esses dados, continua funcionando.

**Campos:** operadora; plano; tipo (individual, adesão, empresarial, empresário individual/MEI); início de vigência; número de vidas; mensalidade; último reajuste (%).
**Atenção:** a "data de geração do plano" atual pode não ser o início de vigência. Não calcular a renovação por ela sem o corretor conferir.

### 3º Etapas da venda e pendências (esforço médio)
**Problema:** a proposta fica parada por falta de um documento e ninguém percebe.
**O sistema faria:** cinco etapas: Novo, Cotação enviada, Proposta na operadora, Implantado, Perdido. Cada venda teria uma lista de pendências para marcar e a data da próxima ação, usando o retorno do item 1.
**Pronto quando:**
- A lista filtra por etapa e mostra há quantos dias cada venda está parada.
- "Implantado" transforma em cliente e pede o início de vigência.
- "Perdido" pede o motivo e tira da agenda, salvo se houver data de retorno.

**Campos:** etapa; data da mudança; valor cotado; pendências (texto, feito); motivo da perda.

### 4º Vidas do plano e datas que não podem passar (esforço médio)
**Problema:** nasce o bebê de um cliente e a família avisa depois de 30 dias. Ou o titular muda de faixa etária e se assusta com o boleto.
**O sistema faria:** uma lista opcional de titular e dependentes, com aviso antes da mudança de faixa etária e prazo contado para inclusão de recém-nascido.
**Pronto quando:**
- Quem completa 59 anos em maio gera aviso antes de maio, dizendo que o aumento, se previsto, vale no mês seguinte ao aniversário.
- Nascimento informado cria tarefa urgente com a data-limite de 30 dias.
- O sistema avisa a mudança, mas não calcula o novo preço: o percentual está no contrato.

**Campos:** por vida: nome, nascimento completo (hoje só há dia e mês), parentesco, data de inclusão e de saída. Sem dados de saúde.

### 5º Comissões a receber (esforço médio)
**Problema:** o corretor fecha várias vendas, recebe um depósito único e não sabe se faltou alguma.
**O sistema faria:** ao implantar, o corretor informa as parcelas esperadas; depois marca "recebi" e vê o que atrasou.
**Pronto quando:**
- A tela mostra previsto, recebido e atrasado no mês.
- Parcela vencida e não marcada aparece como atrasada.
- Dá para registrar valor diferente do previsto e estorno.

**Campos:** contrato; quem paga; parcela; valor e data previstos; valor e data recebidos; estorno.
**Atenção:** não achamos norma geral sobre comissão ou estorno. As condições devem vir do acordo com cada operadora ou corretora (a confirmar com especialista); por isso o corretor digita tudo.

## 2. Backlog restante

| Requisito | Por que importa | Prioridade |
|---|---|---|
| Recuperação de senha, HTTPS e backup | Sem isso não dá para usar com clientes reais | **Obrigatório antes de publicar** |
| Política de privacidade e exclusão de conta (LGPD) | Há dados pessoais, e as fotos vão para um serviço externo | **Obrigatório antes de publicar** |
| Botão do WhatsApp com mensagem pronta | Abre a conversa a partir da tarefa; o corretor revisa e envia. Esforço pequeno | Alta |
| Exportar meus clientes (planilha) | Dá confiança para largar o papel | Alta |
| Origem e indicação ("quem indicou") | Mostra de onde vêm as vendas e a quem agradecer | Média |
| Pedidos de pós-venda (inclusão, exclusão, 2ª via), com protocolo | Evita pedido esquecido entre cliente, RH e operadora | Média |
| Roteiro de portabilidade | Troca de plano sem nova carência, com prazos a cumprir | Média |
| Mais de um contrato por cliente (ex.: saúde e dental) | Permite ver oportunidades na carteira | Média |
| Equipe: dono da corretora vê a carteira dos corretores | Necessário para pequenas corretoras | Depende da pergunta 1 |

## 3. O que NÃO fazer agora

- **Declaração de saúde, laudos, CID ou "observações de saúde".** Dado de saúde é sensível na LGPD. Envie pelo canal da operadora. Nas anotações, avisar: "não escreva informações de saúde".
- **Guardar cópias de documentos.** Basta marcar "recebido"; guardar cópias aumenta o risco.
- **Cotador com tabelas de preço.** Preços variam por operadora, região e faixa, e mudam sempre.
- **Calcular o reajuste ou dizer que é abusivo.** Depende do contrato; é orientação técnica ou jurídica.
- **Disparo automático em massa no WhatsApp.** Traz custo e risco de incomodar o cliente.

## 4. Regras do setor usadas (consulta em 23/12/2026)

| Regra | Fonte |
|---|---|
| Coletivos: reajuste no aniversário do contrato, sem aumento em menos de 12 meses (exceto, entre outros, faixa etária). Contratos com menos de 30 vidas são agrupados e recebem percentual único da operadora; as vidas são contadas no mês de aniversário. | [RN 565/2022, arts. 24, 25 e 37 a 41](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2022/res0565_30_12_2022.html) |
| Individual ou familiar (contratado após 1999 ou adaptado): reajuste anual depende de autorização da ANS e se aplica a partir do mês de aniversário. | [RN 565/2022, arts. 3 e 9](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2022/res0565_30_12_2022.html) |
| Faixa etária: 10 faixas (0-18, 19-23, 24-28, 29-33, 34-38, 39-43, 44-48, 49-53, 54-58, 59+), com aumento no mês seguinte ao aniversário. Contratos anteriores a 2004 seguem outras regras. | [RN 563/2022](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2022/res0563_30_12_2022.html); [ANS](https://www.gov.br/ans/pt-br/assuntos/consumidor/reajuste-variacao-de-mensalidade/reajuste-por-mudanca-de-faixa-etaria) |
| Empresário individual (ex.: MEI): 6 meses de registro para contratar; comprovação anual no aniversário; rescisão pela operadora com aviso de 60 dias, salvo exceções. | [RN 557/2022, arts. 9, 10 e 14](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2022/res0557_30_12_2022.html); [ANS](https://www.gov.br/ans/pt-br/assuntos/contratacao-e-troca-de-plano/dicas-de-como-escolher-um-plano-de-saude-1/formas-de-contratacao-de-planos-de-saude-1/planos-coletivos-empresariais-contratados-por-empresario-individual) |
| Carência máxima: 24 h urgência e emergência, 300 dias parto a termo, 180 dias demais casos. Recém-nascido ou adotado inscrito em até 30 dias não cumpre carência (plano com obstetrícia). | [Lei 9.656/1998, art. 12](https://www.planalto.gov.br/ccivil_03/leis/l9656.htm) |
| Empresarial com 30 ou mais vidas: sem carência para quem entra em até 30 dias. Adesão: exige vínculo com entidade de classe ou similar; há janelas de entrada sem carência na contratação e no aniversário. | [RN 557/2022, arts. 6, 7, 16 e 17](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2022/res0557_30_12_2022.html) |
| Portabilidade: em geral 2 anos no plano (3 se cumpriu cobertura parcial temporária); 1 ano nas seguintes, ou 2 se houver cobertura nova. Na perda do vínculo, 60 dias para pedir. | [RN 438/2018, arts. 3 e 8](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2018/res0438_05_12_2018.html); [ANS](https://www.gov.br/ans/pt-br/assuntos/contratacao-e-troca-de-plano/formas-de-ingressar-num-plano-sem-carencias-ou-cobertura-parcial-temporaria/portabilidade-de-carencias) |
| Exclusão no empresarial: titular pede à empresa, que tem 30 dias para avisar a operadora. | [RN 561/2022, art. 7](https://bvsms.saude.gov.br/bvs/saudelegis/ans/2022/res0561_30_12_2022.html) |
| LGPD: dado de saúde é sensível; coletar só o necessário; cuidado extra com dados de crianças; direitos do titular; segurança. | [Lei 13.709/2018, arts. 5, 6, 11, 14, 18 e 46](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm) |

**A confirmar com especialista:**
- Se a ANS mudou o agrupamento de contratos pequenos: há revisão em discussão e não achamos norma nova publicada. O limite de 30 vidas deve ser fácil de alterar. Conferir também alterações posteriores às RNs acima, consultadas na versão publicada originalmente e por leitura automática.
- Se há prazo sem carência para incluir cônjuge recém-casado (não achamos regra geral da ANS).
- Se vender plano de saúde exige registro na Susep (as fontes consultadas não resolvem).
- LGPD: papéis do corretor e do CRM, base legal para dados de dependentes, tempo de guarda e envio de fotos ao exterior.

## 5. Perguntas para o dono

1. O primeiro público é o corretor que trabalha sozinho ou a corretora com equipe? (Equipe muda acesso e telas.)
2. O que mais dói hoje: perder venda no meio, perder cliente na renovação ou não saber a comissão? (Define a ordem dos itens 2, 3 e 5.)
3. A carteira inicial é mais de empresas/MEI ou de pessoas e famílias? (Empresas puxam o item 2; famílias, o item 4.)
4. A "data de geração do plano" que os corretores anotam é a assinatura ou o início de vigência? (Define se dá para aproveitar os cadastros atuais no item 2.)
5. A comissão vem direto da operadora ou por uma corretora ou plataforma? (Define o tamanho do item 5.)
