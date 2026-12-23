# Lembra

CRM para corretores de planos de saúde: cadastro de pessoas e empresas, agenda do dia e calendário com lembretes de contato e aniversários. Cada corretor tem sua conta e só vê os próprios cadastros.

## Usar

Com o Docker Desktop aberto, nesta pasta:

    docker compose up -d --build

Abra http://localhost:8080 e crie sua conta. Para parar: `docker compose down`. Os dados continuam guardados (`down -v` **apaga tudo**).

### Pela rede local

Celulares e computadores no mesmo Wi-Fi ou roteador acessam por `http://IP-DESTE-COMPUTADOR:8080` (veja o IP com `ipconfig`, em "Endereço IPv4"). Este computador precisa estar ligado, com o Docker aberto e a rede marcada como Particular no Windows.

A conexão é HTTP, sem criptografia, e quem estiver na rede pode criar conta. Use só em rede de confiança e não abra a porta no roteador. Para voltar a aceitar só este computador, coloque `ACESSO=127.0.0.1` no arquivo `.env` e rode `docker compose up -d`.

## Desenvolver

    docker compose up -d banco                 # só o PostgreSQL
    cd backend  && mvn spring-boot:run         # API em http://localhost:8080
    cd frontend && npm install && npm run dev  # telas em http://localhost:5173

Testes: `cd backend && mvn test` (usa o Docker para criar um PostgreSQL temporário).

## Onde fica cada coisa

| Parte | Tecnologia | Pasta |
|---|---|---|
| Telas | React, TypeScript, Material UI | `frontend/src` |
| Regras e API | Java 21, Spring Boot | `backend/src/main/java/br/com/crmcorretor` |
| Tabelas | PostgreSQL, Flyway | `backend/src/main/resources/db/migration` |

É um back-end único, dividido em módulos (um pacote cada):

- `acesso`: contas, login e segurança
- `pessoas` e `empresas`: um módulo, uma classe e uma tabela para cada
- `periodos`: de quantos em quantos meses lembrar
- `agenda`: junta pessoas e empresas nas tarefas do dia e do mês
- `importacao`: traz clientes de foto, planilha ou digitação rápida, com conferência antes de gravar
- `exemplos`: cadastros fictícios para conta vazia
- `comum`: regras de data (`Calendario`), validações e o que pessoas e empresas compartilham (`Cadastro`)

### Criar um campo novo (ex.: cidade, em pessoas)

1. Nova migração `V6__cidade.sql` (use o próximo número livre): `alter table pessoa add column cidade varchar(80);`. Nunca edite uma migração já usada.
2. Inclua o campo em `Pessoa`, `PessoaDados` e em `PessoaResposta` (dentro de `PessoaController`).
3. Inclua uma linha em `frontend/src/cadastros.ts`. A lista de operadoras sugeridas também fica nesse arquivo.

## Importar clientes

A tela **Importar** aceita planilha (.xlsx, .xls, .csv, até 2000 linhas), digitação rápida e foto de anotações em papel. Tudo passa pela conferência, que aponta campos com erro e cadastros repetidos (mesmo telefone ou CNPJ).

A leitura de fotos usa a API do Claude, da Anthropic, e vem **desligada**. Para ligar, crie uma chave em https://platform.claude.com e coloque no arquivo `.env` desta pasta (ele não vai para o Git):

    ANTHROPIC_API_KEY=sua-chave
    FOTOS_POR_DIA=40

Depois rode `docker compose up -d` de novo. Cada foto é cobrada na conta da chave; `FOTOS_POR_DIA` limita o uso por corretor. O CRM não guarda a foto, mas ela é enviada à Anthropic com dados pessoais de clientes: inclua isso na política de privacidade. O modelo padrão (Claude Opus 5.6) exige que a Anthropic retenha os dados por 30 dias.

## Regras da agenda

- Próximo contato = último contato + período. Atrasados ficam na lista de hoje até serem feitos.
- Sem data informada, o último contato é a data de geração do plano (cliente) ou hoje (potencial).
- A data de nascimento aceita só dia e mês, para quando não se sabe o ano. Com o ano, a agenda mostra a idade.
- "Dei parabéns" vale para o ano e não altera o último contato.

## Antes de publicar na internet

- Servir por HTTPS e definir `COOKIE_SEGURO=true`.
- Definir uma `DB_SENHA` forte (arquivo `.env`, fora do Git) antes da primeira subida.
- Backup automático do PostgreSQL.
- Recuperação de senha e confirmação de e-mail (ainda não existem; precisam de um serviço de e-mail).
- LGPD: política de privacidade e exclusão de conta.
