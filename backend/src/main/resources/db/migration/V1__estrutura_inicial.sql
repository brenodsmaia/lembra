create table corretor (
    id          bigint generated always as identity primary key,
    nome        varchar(120) not null,
    email       varchar(180) not null unique,
    senha_hash  varchar(100) not null,
    criado_em   timestamptz  not null default now()
);

-- De quantos em quantos meses o corretor quer ser lembrado
create table periodo (
    corretor_id     bigint primary key references corretor (id) on delete cascade,
    meses_pessoas   integer not null check (meses_pessoas between 1 and 60),
    meses_empresas  integer not null check (meses_empresas between 1 and 60)
);

create table pessoa (
    id              bigint generated always as identity primary key,
    corretor_id     bigint       not null references corretor (id) on delete cascade,
    nome            varchar(120) not null,
    telefone        varchar(11)  not null,
    telefone2       varchar(11),
    aniversario     varchar(5),            -- dd/mm
    parabens_ano    integer,               -- último ano em que os parabéns foram dados
    situacao        varchar(20)  not null check (situacao in ('CLIENTE', 'POTENCIAL')),
    data_plano      date,
    ultimo_contato  date         not null,
    check (situacao = 'POTENCIAL' or data_plano is not null)
);
create index pessoa_por_corretor on pessoa (corretor_id, lower(nome), id);

create table empresa (
    id                bigint generated always as identity primary key,
    corretor_id       bigint       not null references corretor (id) on delete cascade,
    nome_fantasia     varchar(120) not null,
    cnpj              varchar(14)  not null,
    telefone_decisor  varchar(11),
    telefone_rh       varchar(11),
    telefone_contato  varchar(11),
    responsavel       varchar(120),
    aniversario       varchar(5),
    parabens_ano      integer,
    situacao          varchar(20)  not null check (situacao in ('CLIENTE', 'POTENCIAL')),
    data_plano        date,
    ultimo_contato    date         not null,
    check (situacao = 'POTENCIAL' or data_plano is not null)
);
create index empresa_por_corretor on empresa (corretor_id, lower(nome_fantasia), id);

-- Sessões de login (Spring Session). Ficam no banco para permitir mais de um servidor.
create table spring_session (
    primary_id             char(36) not null primary key,
    session_id             char(36) not null,
    creation_time          bigint   not null,
    last_access_time       bigint   not null,
    max_inactive_interval  integer  not null,
    expiry_time            bigint   not null,
    principal_name         varchar(100)
);
create unique index spring_session_ix1 on spring_session (session_id);
create index spring_session_ix2 on spring_session (expiry_time);
create index spring_session_ix3 on spring_session (principal_name);
create table spring_session_attributes (
    session_primary_id  char(36)     not null references spring_session (primary_id) on delete cascade,
    attribute_name      varchar(200) not null,
    attribute_bytes     bytea        not null,
    primary key (session_primary_id, attribute_name)
);
