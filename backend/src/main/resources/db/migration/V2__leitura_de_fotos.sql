-- Quantas fotos cada corretor mandou para a IA por dia
create table leitura_foto (
    corretor_id  bigint  not null references corretor (id) on delete cascade,
    dia          date    not null,
    quantidade   integer not null,
    primary key (corretor_id, dia)
);
