# Crítica de UX/UI do Lembra

Avaliação feita em 23/12/2026, em uma cópia de teste, com conta própria e dados fictícios. É uma avaliação de especialista: **nenhum corretor foi entrevistado ou observado**.

- **[uso]**: visto ao usar o sistema, em 375x812 (celular simulado) ou 1280x800.
- **[código]**: concluído pela leitura do código, sem ver acontecer.
- **[backlog]**: já anotado em `BACKLOG.md`; aqui só é priorizado.

Para testar volume, somei 122 cadastros fictícios aos 8 exemplos. Isso gerou 44 tarefas em um dia. É um teste de carga, não um dia típico comprovado.

## 1. Resumo

1. **A Agenda do celular não funciona como lista de trabalho.** Cabem duas tarefas na tela, e o telefone, que é a ação principal, tem só 24 px de altura.
2. **Com volume, a Agenda desmonta.** Com 44 tarefas, o calendário ficou a mais de 10.000 px do topo no celular.
3. **O sistema diz "Cadastro salvo." sem salvar** quando se toca em Cadastrar com a ficha vazia. É um defeito e quebra a confiança.
4. **A busca falha em casos comuns:** "clinica" não acha "Clínica", e nome mais último sobrenome não acha a pessoa.
5. **Importar parece não reagir no celular:** o resultado aparece fora da tela, e uma linha com erro trava todas as outras.

## 2. O que funciona e deve ser mantido

- "Para fazer hoje" como primeira tela, com atrasados que não somem até serem feitos.
- "Falei hoje" em um toque, com a próxima data e "Desfazer" na mensagem.
- Ficha em painel lateral que salva sozinha, com o estado sempre visível no rodapé ("Tudo salvo.", "Ainda não salvo...").
- Mensagens de erro claras, junto do campo, com o foco levado ao campo errado.
- Conferência antes de importar, repetidos já desmarcados e aviso de coluna ignorada.
- Exclusão com uma única confirmação, que mostra o nome.
- Navegação de quatro itens, embaixo no celular e no topo no computador.
- Contraste dos textos principais: azul sobre branco 8,0:1; texto secundário 6,4:1; erro 6,5:1 (calculado pelas cores do tema).

## 3. Problemas por tela e fluxo

### Agenda

**UX-01. Cada tarefa ocupa espaço demais no celular. Gravidade: alta. [uso]**
- **O que acontece:** cada contato mostra nome, plano, situação, atraso, um botão por telefone, campo "Último contato", "Falei hoje" e "Editar", com 250 a 300 px de altura. A primeira tarefa só começa perto dos 260 px. Só duas aparecem inteiras.
- **Por que atrapalha:** entre visitas, o corretor quer nome, motivo e telefone. Ele rola muito e não enxerga o tamanho do dia.
- **O que fazer:** cartão de até cerca de 130 px, com nome, uma linha de motivo e dois botões: **Ligar** e **Falei hoje**. Tirar da tarefa o campo de data e o botão "Editar"; tocar no nome abre a ficha.

**UX-02. O telefone é o menor alvo da tela. Gravidade: alta. [uso]**
- **O que acontece:** os telefones têm 24 px de altura, com 6 px entre eles. "Falei hoje" e "Editar" têm 31 px.
- **Por que atrapalha:** é fácil ligar para o número errado, sobretudo na empresa, que empilha Decisor, RH e Contato.
- **O que fazer:** um botão "Ligar" com 44 px ou mais. Com um telefone, liga direto. Com vários, abre uma lista com linhas de 48 px: "Decisor, (21) 90000-0006".

**UX-03. Com muitas tarefas não há divisão nem limite. Gravidade: alta. [uso]**
- **O que acontece:** com 44 tarefas, a página do celular passou de 10.800 px. Aniversário, atrasados e tarefas do dia vêm em sequência, sem separação.
- **Por que atrapalha:** o corretor não sabe por onde começar, e a lista parece impossível.
- **O que fazer:** três grupos com contagem: **Aniversários**, **Atrasados**, **Para hoje**. Mostrar 10 por grupo e um botão "Mostrar mais". No topo, uma frase: "1 aniversário, 41 atrasados, 2 para hoje".

**UX-04. No celular, o calendário fica escondido depois da lista. Gravidade: alta. [uso]**
- **O que acontece:** com 5 tarefas, o mês começa a 1.640 px do topo; com 44, a 10.308 px. Ao tocar em um dia, a tela sobe para a lista, mas para no lugar errado: o título "Para fazer em 31/12/2026" ficou 237 px acima da área visível. Repeti em três dias, com o mesmo resultado.
- **Por que atrapalha:** ver o mês exige rolar tudo. Depois de tocar no dia, não fica claro de que dia é a lista.
- **O que fazer:** no celular, duas abas no topo: **Hoje** e **Mês**. Em Mês, calendário em cima e tarefas do dia escolhido logo abaixo, sem rolagem automática.

**UX-05. O período dos lembretes ocupa o melhor lugar e muda tudo sem avisar. Gravidade: alta. [uso]**
- **O que acontece:** dois seletores ficam acima das tarefas. Ao trocar pessoas de "A cada 2 meses" para "Todo mês", a lista foi de 44 para 85 tarefas, sem mensagem nem "Desfazer".
- **Por que atrapalha:** é um ajuste raro no espaço mais valioso. Um toque errado reorganiza a agenda inteira. "Falar com pessoas" também não explica que é a regra dos lembretes.
- **O que fazer:** levar para uma janela "Lembretes", aberta por um ícone de ajuste na Agenda. Texto: "Lembrar de falar com pessoas a cada...". Botão Salvar e mensagem com "Desfazer".

**UX-06. A tarefa de empresa não diz com quem falar. Gravidade: média. [uso]**
- **O que acontece:** na tarefa de contato aparecem "Oficina Dois Irmãos" e três telefones, mas não "Jorge Alves", o responsável cadastrado.
- **Por que atrapalha:** o corretor liga sem saber por quem perguntar, ou abre a ficha antes.
- **O que fazer:** mostrar "Falar com Jorge Alves" abaixo do nome da empresa. Exige que a agenda receba esse dado também na tarefa de contato.

**UX-07. A mensagem cobre o próximo botão. Gravidade: baixa. [uso]**
- **O que acontece:** depois de "Falei hoje", a mensagem do rodapé fica 7 segundos sobre o "Falei hoje" seguinte.
- **Por que atrapalha:** quem registra vários contatos seguidos precisa esperar ou rolar.
- **O que fazer:** mensagem de uma linha no celular, com "Desfazer" ao lado do texto. O cartão menor (UX-01) também reduz a sobreposição.

**UX-08. O contato registrado não guarda o que foi combinado. Gravidade: alta. [backlog, item 1]**
- **O que acontece:** "Falei hoje" só grava a data. Não há anotação nem "me liga dia 15".
- **Por que atrapalha:** o sistema lembra a pessoa, mas não o assunto. O papel continua necessário.
- **O que fazer:** manter o registro em um toque. Depois dele, oferecer na mensagem "Anotar", que abre "O que foi combinado" e "Retornar em". Os dois são opcionais. **Precisa de mudança no servidor.**

### Pessoas e Empresas

**UX-09. A busca não encontra o que existe. Gravidade: alta. [uso]**
- **O que acontece:** em Empresas, "clinica" traz 0 resultados e "Clínica" traz 1. Em Pessoas, "beatriz horta" traz 0, embora exista "Beatriz Ficticia Horta". "potencial" também traz 0.
- **Por que atrapalha:** no celular quase ninguém digita acento. O corretor conclui que o cliente sumiu e pode cadastrar de novo.
- **O que fazer:** ignorar acentos e procurar cada palavra separadamente. No vazio, dizer "Nada encontrado para 'beatriz horta'" e oferecer "Limpar busca" e "Cadastrar". **A busca é corrigida no servidor.**

**UX-10. No celular, a lista é uma pilha de formulários. Gravidade: alta. [uso]**
- **O que acontece:** cada pessoa ocupa cerca de 215 px, e cada empresa, mais de 300 px. A página com 20 pessoas tem 4.800 px. Cada item traz caixa de marcar, "Editar", lixeira e campo de data.
- **Por que atrapalha:** achar alguém rolando é lento, e os controles de exclusão e edição competem com o nome e o telefone.
- **O que fazer:** linha de 72 a 88 px: nome, plano ou situação, próximo contato e um ícone de telefone de 48 px. O resto fica na ficha.

**UX-11. Não dá para ver só os atrasados, clientes ou potenciais. Gravidade: média. [uso]**
- **O que acontece:** a lista é só alfabética e tem apenas a busca.
- **Por que atrapalha:** "quais potenciais estão parados?" exige passar por todas as páginas.
- **O que fazer:** uma fila de filtros: **Todos, Atrasados, Clientes, Potenciais**. Um por vez. **Precisa de filtro no servidor.**

**UX-12. A seleção para excluir está sempre à vista. Gravidade: média. [uso]**
- **O que acontece:** "Marcar todos desta página" vem antes do primeiro nome, e há uma caixa e uma lixeira por linha. No computador, 20 pessoas geram 145 paradas da tecla Tab.
- **Por que atrapalha:** uma ação rara e destrutiva ganha destaque diário, e o teclado fica cansativo.
- **O que fazer:** botão "Selecionar" que mostra as caixas. Exclusão rápida continua: na ficha e, no computador, na lixeira da linha.

**UX-13. "Próximo contato" aparece no passado. Gravidade: média. [uso]**
- **O que acontece:** lista e ficha mostram em vermelho "Próximo contato: 23/11/2026", um mês atrás.
- **Por que atrapalha:** a frase se contradiz, e só a cor indica o atraso.
- **O que fazer:** "Atrasado há 30 dias". Quando estiver em dia: "Próximo contato em 23/02/2027". Usar o mesmo texto em Agenda, lista e ficha.

### Ficha e cadastro novo

**UX-14. "Cadastro salvo." sem nada salvo. Gravidade: alta. Defeito. [uso]**
- **O que acontece:** em Nova pessoa, tocar em Cadastrar com tudo vazio fecha a ficha e mostra "Cadastro salvo.". Nada foi gravado (a lista continuou com total zero). Aconteceu nas duas tentativas.
- **Causa [código]:** em `Ficha.tsx`, `salvar()` trata "nada mudou" como sucesso, também no cadastro novo. Empresa usa o mesmo código, mas não testei nela.
- **Por que atrapalha:** o sistema afirma algo falso sobre o dado mais importante.
- **O que fazer:** no cadastro novo, sempre enviar e mostrar os erros nos campos obrigatórios. Corrigir antes de qualquer redesenho.

**UX-15. O cadastro novo pede demais e esconde uma obrigação. Gravidade: alta. [uso]**
- **O que acontece:** pessoa tem 6 campos de texto, a situação e 2 datas; empresa tem 9, mais isso. "Já é cliente" vem marcado e torna obrigatória a "Data de geração do plano", que não tem asterisco. Preenchi nome e telefone, toquei em Cadastrar e recebi o erro no fim do formulário. Na digitação rápida, o padrão é o contrário: "Cliente em potencial".
- **Por que atrapalha:** o corretor preenche o que está marcado como obrigatório e ainda assim erra.
- **O que fazer:** começar pela situação, sem escolha prévia, ou usar "Cliente em potencial" nos dois lugares. Mostrar primeiro nome, telefone e, se for cliente, a data do plano com asterisco. O resto fica em "Mais dados", recolhido.

**UX-16. A ficha aberta é um formulário, não um resumo. Gravidade: média. [uso]**
- **O que acontece:** os telefones do topo não dizem de quem são. Na empresa são três números iguais na aparência; é preciso comparar com os campos abaixo.
- **Por que atrapalha:** quem abre a ficha para ligar precisa decifrar os números.
- **O que fazer:** no topo, linhas "Decisor / RH / Contato" com botão Ligar. Abaixo, os dados em grupos com título: **Contato, Plano, Acompanhamento**. Continua salvando sozinho.

**UX-17. Avisos do navegador e perda ao voltar. Gravidade: média. [código] e [backlog]**
- **O que acontece:** fechar a ficha com erro usa a janela padrão do navegador, fora do visual do sistema. O botão Voltar do celular descarta o cadastro novo sem perguntar (já no backlog).
- **Por que atrapalha:** "OK/Cancelar" não diz o que acontece com os dados. Perder a digitação faz o corretor voltar ao papel.
- **O que fazer:** janela do próprio sistema, com "Continuar editando" e "Descartar", nos dois casos.

**UX-18. Os dias da semana parecem números no calendário de datas. Gravidade: média. [uso]**
- **O que acontece:** ao escolher uma data, o cabeçalho mostra "D 2 3 4 5 6 S" (de 2ª, 3ª...). Parece uma linha de dias do mês.
- **Por que atrapalha:** confunde justamente onde se escolhe um número.
- **O que fazer:** "D S T Q Q S S", com a opção de formato de dia da semana do próprio componente.

### Importar

**UX-19. Depois de enviar a planilha, nada muda à vista no celular. Gravidade: alta. [uso]**
- **O que acontece:** "Conferir (5)" apareceu a 846 px do topo, abaixo da tela de 812 px e da barra inferior. "Começar", na digitação, também abre o formulário embaixo; ali o foco leva a tela até ele.
- **Por que atrapalha:** parece que falhou. O corretor pode enviar de novo e duplicar a lista em conferência.
- **O que fazer:** Importar em etapas na mesma tela: **1. Escolher, 2. Conferir, 3. Pronto**. Ao entrar em Conferir, as opções de origem somem.

**UX-20. Uma linha com erro impede importar as certas. Gravidade: alta. [uso]**
- **O que acontece:** com 2 erros em 5 linhas, "Importar 4" fica desligado até corrigir ou desmarcar cada uma. Não há filtro de pendências, e a lista tem 25 por página.
- **Por que atrapalha:** em uma planilha de centenas de linhas, o corretor procura os erros página por página.
- **O que fazer:** botão "Importar 2 prontos", sempre que houver algum. Os demais continuam na lista. Separar em abas: **Prontos, Corrigir, Repetidos**, com contagem.

**UX-21. Importar clientes antigos cria atrasos enormes. Gravidade: alta. [uso]**
- **O que acontece:** a planilha tinha a data do plano (10/03/2025), sem último contato. A pessoa entrou como "Atrasado desde 10/05/2025" e foi para o topo dos atrasados. A tela não avisou antes.
- **Por que atrapalha:** quem traz a carteira toda pode começar com uma lista de atrasos que não são reais.
- **O que fazer:** em Conferir, avisar "38 clientes estão sem último contato" e perguntar uma vez: "Começar a contar de hoje" ou "Usar a data do plano". **É uma mudança de regra: o dono precisa confirmar.**

**UX-22. A primeira opção é a que não funciona. Gravidade: média. [uso]**
- **O que acontece:** "Está no papel" vem primeiro, com o botão desligado. Na conta vazia, a Agenda também promete "Trazer meus clientes (foto ou planilha)".
- **Por que atrapalha:** o primeiro contato com o sistema é uma promessa que não se cumpre.
- **O que fazer:** enquanto a foto estiver desligada, não mostrar o cartão nem citar foto. Quando ligar, ele volta.

**UX-23. A importação termina sem próximo passo. Gravidade: média. [uso]**
- **O que acontece:** aparece "2 cadastros importados." por alguns segundos. Ficam na tela as linhas restantes e "Importar 0".
- **Por que atrapalha:** o corretor não sabe se acabou nem onde estão os clientes.
- **O que fazer:** etapa "Pronto": "2 cadastros importados. 3 ficaram para corrigir." Botões "Ver agenda" e "Corrigir os que faltam".

### Primeira entrada

**UX-24. A conta vazia não ensina o ciclo do produto. Gravidade: média. [uso]**
- **O que acontece:** o destaque é só "Nova pessoa"; não há "Nova empresa". O calendário vazio e os períodos ocupam a tela. Pessoas vazia só diz "Nenhuma pessoa cadastrada ainda.".
- **Por que atrapalha:** o corretor não vê como o sistema vai lembrá-lo, e quem atende empresas não encontra seu caminho.
- **O que fazer:** esconder calendário e períodos até o primeiro cadastro. Mostrar uma frase ("Cadastre com quem você fala. O Lembra avisa quando for hora de falar de novo.") e três caminhos: Pessoa, Empresa, Planilha.

**UX-25. Os exemplos não têm saída. Gravidade: média. [uso] e [código]**
- **O que acontece:** depois de carregados, nada na tela diz que são exemplos nem oferece removê-los. É preciso marcar e excluir em Pessoas e em Empresas. Além disso, só podem ser criados com a conta vazia.
- **Por que atrapalha:** dados falsos se misturam aos reais, inclusive na agenda.
- **O que fazer:** faixa "Você está vendo exemplos" com "Apagar exemplos". **Precisa de uma marca no servidor.**

### Acabamento em todas as telas

**UX-26. Campos com pouco contraste. Gravidade: média. [uso, calculado]**
- **O que acontece:** o texto de ajuda dentro da busca tem cerca de 2,5:1, e a borda dos campos, cerca de 1,7:1. Referências: 4,5:1 e 3:1. No celular, a ajuda da busca aparece cortada ("telefone ou ope").
- **Por que atrapalha:** sob sol, o campo quase desaparece.
- **O que fazer:** no tema, borda `#7b8794` e texto de ajuda `#526070`. No celular, encurtar para "Buscar".

**UX-27. Resíduos do nome antigo. Gravidade: baixa. [uso]**
- **O que acontece:** "Colunas que o CRM não usa" e o arquivo `modelo-crm.xlsx`.
- **Por que atrapalha:** o corretor conhece o produto como Lembra.
- **O que fazer:** trocar por "Lembra" e `modelo-lembra.xlsx`.

Sobre a marca: a cópia testada ainda mostrava um coração. O código atual já traz o laço, então isso não conta como problema.

## 4. Fluxos propostos

"Passo" é um toque ou um campo preenchido. Rolagem é citada à parte. "Depois" é a meta do desenho, ainda não medida.

### A. Falar com alguém e registrar (celular)

| | Hoje | Proposto |
|---|---|---|
| 1 | Rolar até a tarefa (duas por tela) | Ver quatro ou mais tarefas por tela |
| 2 | Tocar no telefone certo, de 24 px | Tocar em **Ligar** (44 px); com vários, escolher de quem |
| 3 | Voltar e tocar em "Falei hoje" | Voltar e tocar em **Falei hoje** |
| 4 | Não há como anotar | Opcional: "Anotar" e data de retorno |
| **Total** | **2 toques**, com muita rolagem | **2 toques** (3 com vários telefones), com pouca rolagem |

O ganho não é ter menos toques: é errar menos e enxergar o dia.

### B. Cadastrar um cliente que já tem plano

- **Hoje, 7 passos:** Pessoas, Nova pessoa, nome, telefone, Cadastrar (erro), data do plano, Cadastrar.
- **Proposto, 7 passos, sem erro:** Pessoas, Nova pessoa, "Já é cliente", nome, telefone, data do plano, Cadastrar.
- **Cliente em potencial:** de 6 para 5 passos, se esse for o padrão (sem tocar na situação).

### C. Achar um cliente e ligar

- **Hoje, 3 passos:** Pessoas, buscar, tocar no número (17 px de altura na lista). Sem o acento certo, a busca falha e o fluxo para.
- **Proposto, 3 passos:** Pessoas, buscar com ou sem acento, tocar no ícone de telefone (48 px).

### D. Importar 5 linhas, 2 com erro

- **Hoje, 5 passos e uma rolagem sem aviso:** Importar, enviar planilha, desmarcar um erro, desmarcar outro, "Importar 2". Cada erro a mais soma um passo.
- **Proposto, 4 passos:** Importar, enviar planilha, "Importar 2 prontos", "Ver agenda". O número de erros não muda a conta.

### E. Ver um dia do mês (celular)

- **Hoje:** rolar a lista inteira, tocar no dia, rolar para achar o título.
- **Proposto, 2 toques:** aba **Mês**, dia. As tarefas aparecem abaixo do calendário.

## 5. Briefing para o designer

### Não mudar

- Nome, laço amarelo sobre azul-escuro, visual sóbrio, azul e sempre claro, sem verde como cor da marca.
- Cabeçalho azul-escuro translúcido, ícones atuais, quatro itens de navegação.
- Pessoas e Empresas separadas; edição em painel lateral, tela cheia no celular; salvamento automático; exclusão rápida; rótulo "Operadora".
- Cores de tipo: pessoa azul-petróleo `#0b6478`, empresa marrom `#8a4b08`, aniversário roxo `#7a2a91`. Sempre com ícone ou texto, nunca só a cor.

### Regras para todas as telas

- Só componentes do MUI (Tabs, List, Chip, Dialog, Drawer, Snackbar, Alert). Ajustes no tema, não tela a tela.
- Toque de 44 px ou mais no celular, com 8 px entre alvos. Texto de leitura com 14 px ou mais.
- **Um botão cheio por bloco.** Na tarefa, "Ligar" é cheio e "Falei hoje" é contornado, porque ligar vem antes. Ação perigosa nunca é cheia fora da confirmação.
- Mesmo texto de atraso em todo lugar: "Atrasado há 30 dias".
- Desenhar com nomes longos, empresa com três telefones e cadastro sem plano. Usar só dados fictícios.
- Marcar no desenho o que depende do servidor: anotação e retorno, filtros, responsável na tarefa, faixa de exemplos.

### Telas, por prioridade

**1. Agenda do dia (celular)** (UX-01 a 08, 13)
- **Mostra:** abas Hoje e Mês; resumo do dia; grupos Aniversários, Atrasados e Para hoje; ícone de ajuste que abre "Lembretes".
- **Hierarquia da tarefa:** nome; motivo ("Atrasado há 30 dias"); plano ou "Falar com Jorge Alves"; Ligar e Falei hoje. No aniversário, "Dei parabéns" no lugar de "Falei hoje".
- **Estados:** 4 tarefas; 44 tarefas; tudo em dia; carregando; sem conexão com a lista antiga à vista; tarefa recém-registrada com "Desfazer" e "Anotar"; lista de telefones aberta; janela "Lembretes"; aba Mês com um dia escolhido.
- **Meta:** quatro contatos visíveis em 375x812.

**2. Pessoas e Empresas (celular e computador)** (UX-09 a 13)
- **Mostra:** título, botão Novo, busca, filtros Todos, Atrasados, Clientes e Potenciais, total de resultados e lista.
- **Hierarquia no celular:** nome; operadora e plano, ou situação; próximo contato; ícone de telefone à direita. Tocar na linha abre a ficha.
- **No computador:** manter a tabela, com último contato como texto simples. Editar ao clicar na linha; lixeira discreta.
- **Estados:** vazia; busca sem resultado; 20 por página com 126 no total; modo Selecionar com 3 marcados; carregando; erro.

**3. Ficha e cadastro novo (celular e computador)** (UX-14 a 18)
- **Ficha existente:** nome, plano, situação do contato, telefones com rótulo e Ligar, Falei hoje. Depois, os grupos Contato, Plano e Acompanhamento. Excluir no fim. Prever espaço para o histórico de anotações, sem desenhá-lo como pronto.
- **Cadastro novo:** situação, nome, telefone e, se cliente, data do plano. "Mais dados" recolhido. Cadastrar fixo embaixo.
- **Estados:** novo vazio; novo com erros; salvando; salvo; não salvo; janela "Continuar editando / Descartar"; confirmação de exclusão. Desenhar pessoa e empresa.

**4. Importar (celular e computador)** (UX-19 a 23)
- **Etapa 1, Escolher:** planilha e digitação. A foto só aparece quando ligada; desenhar as duas versões.
- **Etapa 2, Conferir:** contagem, abas Prontos, Corrigir e Repetidos, linha com o erro escrito e botão "Importar N prontos" sempre visível. Incluir a pergunta sobre último contato (UX-21), marcada como "a confirmar com o dono".
- **Etapa 3, Pronto:** quantos entraram, quantos faltam, "Ver agenda".
- **Estados:** lendo arquivo; arquivo recusado; todos certos; 2 com erro em 5; 200 linhas; correção de uma linha; saída com lista não gravada.

**5. Agenda (computador)** (UX-03, 05, 06)
- **Mostra:** lista do dia à esquerda, com os mesmos grupos e cartões; mês à direita, fixo enquanto a lista rola.
- **Hierarquia:** a lista pesa mais que o calendário. No dia do mês, até dois nomes e "+N".
- **Estados:** 44 tarefas; outro dia escolhido, com "Voltar para hoje"; mês sem tarefas.

**6. Primeira entrada (celular e computador)** (UX-24, 25)
- **Mostra:** frase que explica o produto; Cadastrar pessoa, Cadastrar empresa, Trazer planilha; "Ver com exemplos" como opção discreta. Sem calendário nem períodos.
- **Estados:** conta vazia; agenda com a faixa "Você está vendo exemplos"; Pessoas e Empresas vazias com botão de cadastrar; logo após o primeiro cadastro, com a data do próximo lembrete.

### Corrigir já, sem esperar o desenho

1. UX-14: "Cadastro salvo." falso.
2. UX-09: busca sem acento e por palavras separadas.
3. UX-15: asterisco na data do plano e o mesmo padrão de situação nos dois cadastros.
4. UX-18, UX-26 e UX-27: dias da semana, contraste e nome antigo.

## 6. O que não foi avaliado

- Aparelho real: teclado aberto, sol, uma mão, ligação de verdade e retorno ao sistema. O celular foi simulado no navegador.
- Leitor de tela. Pelo teclado, percorri só o início da lista e alguns campos.
- Leitura de fotos (desligada) e seletor de arquivos do aparelho: a planilha de teste foi entregue ao campo por script.
- Sessão vencida, bloqueio por tentativas de senha e edição em duas abas.
- Cadastro de empresa até o fim: testei só o erro de CNPJ.
- A falta de conexão foi simulada no navegador, na Agenda.
- Se 44 tarefas em um dia é comum, e se os corretores preferem ligar ou mandar WhatsApp. São perguntas para corretores reais.
