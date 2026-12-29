/**
 * Text of /privacidade, drawn by PrivacyScreen: "## " and "### " are titles, "- " is a list item, **bold**.
 * Never guess what goes in a [PREENCHER: ...]: only the owner knows. The draft notice stays on the page while one is left.
 */
export const POLICY = `
Versão de [PREENCHER: data de publicação].

O Lembra é um sistema para corretores de planos de saúde organizarem seus clientes e lembrarem de falar com eles. Esta página explica quais dados ele guarda, para quê, por quanto tempo e como pedir que sejam corrigidos ou apagados.

## Quem é responsável pelos dados

O Lembra é mantido por [PREENCHER: nome completo ou razão social, CPF ou CNPJ e endereço].

- **Dados da conta do corretor:** o Lembra é o controlador, ou seja, decide como esses dados são usados.
- **Dados dos clientes cadastrados pelo corretor:** o corretor é o controlador. É ele quem decide quem cadastrar e para quê, e quem responde aos seus clientes. O Lembra é o operador: guarda e mostra esses dados para o corretor, seguindo o que ele faz no sistema.

Para falar sobre privacidade: [PREENCHER: e-mail de contato]. [PREENCHER: nome do encarregado de dados, ou informar que este e-mail é o canal de comunicação, se a lei dispensar o encarregado].

## Quais dados guardamos

### Da sua conta

- Nome, e-mail e data de criação da conta.
- Senha, guardada de forma embaralhada (hash). Não conseguimos ler a senha original.
- Se o seu e-mail foi confirmado e quando. Quando você pede um link por e-mail, guardamos um código embaralhado (hash) dele, que vale por 1 hora para a senha e por 7 dias para a confirmação.
- De quantos em quantos meses você quer ser lembrado.
- Quantas fotos você enviou por dia para leitura, quando esse recurso está ativado.

### Dos seus clientes, digitados ou importados por você

- Pessoas: nome, telefones, data de nascimento, operadora, plano e observação.
- Empresas: nome fantasia, CNPJ, telefones, nome e data de nascimento do responsável, operadora, plano e observação.
- Acompanhamento: se já é cliente, data de geração do plano, data do último contato, dia de retorno, histórico das conversas (data e o que ficou combinado) e ano dos últimos parabéns.

O Lembra não tem campos para informações de saúde, como doenças, exames ou tratamentos. Não use os outros campos para isso, nem a observação e as anotações das conversas, que são textos livres.

Planilhas enviadas são lidas na hora. O arquivo não é guardado; ficam só os cadastros que você confirmar.

## Para que usamos

- Dados da conta: para você entrar, ver só os seus cadastros e receber os lembretes. Base legal: execução do contrato com você. [PREENCHER: confirmar na revisão jurídica]
- Dados dos seus clientes: para montar sua lista, sua agenda e seus lembretes. A base legal é definida por você, como controlador.
- E-mail: para enviar o link de senha nova e o de confirmação. Não enviamos propaganda.
- Endereço de internet (IP) e registros do servidor: para proteger as contas e corrigir falhas. Base legal: legítimo interesse. [PREENCHER: confirmar na revisão jurídica]

O Lembra não usa ferramentas de publicidade nem de análise de comportamento. [PREENCHER: confirmar o compromisso de não vender dados nem usá-los para outros fins]

## Cookies

Usamos só dois, necessários para o sistema funcionar:

- **SESSION:** mantém você conectado, por até 7 dias.
- **XSRF-TOKEN:** impede que outro site faça ações no seu nome. Some quando o navegador é fechado.

## Onde ficam os dados e quem recebe

- **Amazon Web Services (AWS):** o servidor, o banco de dados e as cópias de segurança ficam na região de São Paulo.
- **Anthropic, só quando a leitura de fotos está ativada e você envia uma foto:** a imagem vai para a Anthropic, fora do Brasil, que lê as anotações por inteligência artificial. A foto pode conter dados dos seus clientes. Antes do envio, ela é reduzida, se for grande, e a localização gravada na imagem é retirada. O Lembra não guarda a foto. A Anthropic guarda os dados por 30 dias. Se não quiser esse envio, use a planilha ou a digitação. [PREENCHER: país de destino e mecanismo da LGPD para a transferência internacional, com o link das cláusulas, se houver]
- **[PREENCHER: serviço de envio de e-mails], quando o envio está ativado:** recebe seu e-mail e o texto da mensagem para fazer a entrega. [PREENCHER: país e por quanto tempo guarda os registros de envio]

Quem administra o servidor do Lembra tem acesso técnico ao banco de dados, para manter o sistema funcionando. Também podemos entregar dados quando a lei ou uma ordem judicial obrigar.

## Como protegemos

- A conexão com o site é criptografada (HTTPS).
- Cada corretor vê somente os próprios cadastros.
- O disco do servidor e as cópias de segurança são criptografados.
- Muitas tentativas de senha errada bloqueiam novas tentativas por alguns minutos. Para isso, o endereço de internet fica na memória do servidor, de forma embaralhada.

Nenhum sistema é totalmente seguro. Se houver um incidente com risco relevante para os seus dados, avisaremos você e a Autoridade Nacional de Proteção de Dados (ANPD), como a lei exige.

## Registros do servidor

O servidor não registra cada página que você visita. Ele anota falhas e bloqueios por excesso de tentativas. Algumas anotações de falha podem conter dados pessoais: quando uma conexão cai no meio de uma resposta, ficam o endereço de internet, o tipo de navegador e o endereço acessado, que pode incluir o texto de uma busca; e um erro do banco de dados pode incluir parte do dado que causou o erro. Esses registros têm tamanho limitado, e os mais antigos são apagados conforme chegam novos. Não há um prazo fixo em dias. [PREENCHER: confirmar na revisão jurídica se é preciso guardar registros de acesso por 6 meses, pelo Marco Civil da Internet]

## Por quanto tempo guardamos

- **Conta e cadastros:** enquanto a conta existir. Você pode apagar um cadastro a qualquer momento.
- **Anotações das conversas:** enquanto o cadastro existir. Você pode apagar cada uma separadamente.
- **Sessão:** termina quando você sai ou 7 dias depois de entrar. O registro dela no servidor é apagado em até 7 dias sem uso.
- **Cópias de segurança:** uma por dia. As cópias ficam por cerca de 6 semanas: 35 dias e mais 7 até a remoção definitiva. O servidor também mantém as 7 mais recentes.

O que você apaga some do sistema na hora, mas continua nas cópias de segurança até elas vencerem. As cópias servem só para recuperar o sistema depois de um problema. Se uma cópia for usada, apagaremos de novo as contas que já tinham sido excluídas.

## Como excluir sua conta

Entre no Lembra, toque em **Minha conta** e depois em **Excluir minha conta**. Sua conta e todos os seus cadastros são apagados na hora, e isso não pode ser desfeito. O Lembra ainda não tem uma função para baixar os cadastros. Se não lembrar a senha e seu e-mail estiver confirmado, toque em **Esqueci minha senha** na tela de entrada. Se não conseguir, escreva para [PREENCHER: e-mail de contato].

## Seus direitos

A Lei Geral de Proteção de Dados (LGPD) garante a você, entre outros, o direito de:

- confirmar se tratamos seus dados e ter acesso a eles;
- corrigir dados incompletos, errados ou desatualizados;
- pedir que dados desnecessários, excessivos ou tratados fora da lei sejam bloqueados ou apagados;
- pedir a portabilidade dos dados, conforme as regras da ANPD;
- saber com quem os dados foram compartilhados;
- se opor a um uso que descumpra a lei;
- reclamar à ANPD.

**Se você é corretor:** escreva para [PREENCHER: e-mail de contato], usando o e-mail da sua conta. Respondemos em até [PREENCHER: prazo]. Podemos pedir uma confirmação de que é você.

**Se você é cliente de um corretor que usa o Lembra:** fale primeiro com o corretor, que é o responsável pelos seus dados. Se escrever para nós, encaminharemos o pedido a ele, quando for possível identificá-lo.

## Se você é corretor: sua parte

Cadastre só os dados de que precisa, informe seus clientes sobre o uso e atenda aos pedidos deles. Você pode corrigir ou apagar qualquer cadastro no próprio sistema.

## Mudanças nesta política

Se algo importante mudar, publicaremos a nova versão nesta página, com a data. [PREENCHER: como os corretores serão avisados]
`;
