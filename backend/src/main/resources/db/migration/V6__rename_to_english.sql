-- Renames tables, columns and stored values from Portuguese to English. No record is created or lost.
-- Earlier migrations stay in Portuguese because Flyway does not allow changing one that was already applied.

alter table corretor     rename to broker;
alter table periodo      rename to reminder_settings;
alter table pessoa       rename to person;
alter table empresa      rename to company;
alter table leitura_foto rename to photo_reading;

alter table broker rename column nome       to name;
alter table broker rename column senha_hash to password_hash;
alter table broker rename column criado_em  to created_at;

alter table reminder_settings rename column corretor_id    to broker_id;
alter table reminder_settings rename column meses_pessoas  to person_months;
alter table reminder_settings rename column meses_empresas to company_months;

alter table person rename column corretor_id    to broker_id;
alter table person rename column nome           to name;
alter table person rename column telefone       to phone;
alter table person rename column telefone2      to phone2;
alter table person rename column nascimento     to birth_date; -- dd/mm/yyyy, or dd/mm when the year is unknown
alter table person rename column parabens_ano   to congratulated_year; -- last year the broker congratulated them
alter table person rename column situacao       to status;
alter table person rename column data_plano     to plan_date;
alter table person rename column ultimo_contato to last_contact;
alter table person rename column operadora      to insurer;
alter table person rename column plano          to plan;

alter table company rename column corretor_id      to broker_id;
alter table company rename column nome_fantasia    to trade_name;
alter table company rename column telefone_decisor to decision_maker_phone;
alter table company rename column telefone_rh      to hr_phone;
alter table company rename column telefone_contato to contact_phone;
alter table company rename column responsavel      to contact_person;
alter table company rename column nascimento       to birth_date;
alter table company rename column parabens_ano     to congratulated_year;
alter table company rename column situacao         to status;
alter table company rename column data_plano       to plan_date;
alter table company rename column ultimo_contato   to last_contact;
alter table company rename column operadora        to insurer;
alter table company rename column plano            to plan;

alter table photo_reading rename column corretor_id to broker_id;
alter table photo_reading rename column dia         to day;
alter table photo_reading rename column quantidade  to count;

-- CLIENTE and POTENCIAL become CLIENT and LEAD
alter table person  drop constraint pessoa_situacao_check,  drop constraint pessoa_check;
alter table company drop constraint empresa_situacao_check, drop constraint empresa_check;
update person  set status = case status when 'CLIENTE' then 'CLIENT' else 'LEAD' end;
update company set status = case status when 'CLIENTE' then 'CLIENT' else 'LEAD' end;
alter table person
    add constraint person_status_check check (status in ('CLIENT', 'LEAD')),
    add constraint person_client_has_plan_date check (status = 'LEAD' or plan_date is not null);
alter table company
    add constraint company_status_check check (status in ('CLIENT', 'LEAD')),
    add constraint company_client_has_plan_date check (status = 'LEAD' or plan_date is not null);

-- Names the database gave to keys, checks, indexes and sequences
alter table broker rename constraint corretor_pkey      to broker_pkey;
alter table broker rename constraint corretor_email_key to broker_email_key;
alter table reminder_settings rename constraint periodo_pkey                 to reminder_settings_pkey;
alter table reminder_settings rename constraint periodo_corretor_id_fkey     to reminder_settings_broker_id_fkey;
alter table reminder_settings rename constraint periodo_meses_pessoas_check  to reminder_settings_person_months_check;
alter table reminder_settings rename constraint periodo_meses_empresas_check to reminder_settings_company_months_check;
alter table person  rename constraint pessoa_pkey              to person_pkey;
alter table person  rename constraint pessoa_corretor_id_fkey  to person_broker_id_fkey;
alter table company rename constraint empresa_pkey             to company_pkey;
alter table company rename constraint empresa_corretor_id_fkey to company_broker_id_fkey;
alter table photo_reading rename constraint leitura_foto_pkey             to photo_reading_pkey;
alter table photo_reading rename constraint leitura_foto_corretor_id_fkey to photo_reading_broker_id_fkey;
alter index pessoa_por_corretor  rename to person_by_broker;
alter index empresa_por_corretor rename to company_by_broker;
alter sequence corretor_id_seq rename to broker_id_seq;
alter sequence pessoa_id_seq   rename to person_id_seq;
alter sequence empresa_id_seq  rename to company_id_seq;

drop function busca_em(text, text);
drop function sem_acento(text);

-- "Clínica São José" becomes "clinica sao jose"
create function remove_accents(value text) returns text language sql immutable as $$
    select lower(regexp_replace(normalize(value, NFD), '[\u0300-\u036f]', '', 'g'))
$$;

-- True if every searched word appears in the text, in any order
create function matches_search(value text, search text) returns boolean language sql immutable as $$
    select bool_and(position(word in remove_accents(value)) > 0)
    from regexp_split_to_table(trim(remove_accents(search)), '\s+') as word
$$;

-- Saved sessions point to a Java class that was renamed, so everyone logs in again once
delete from spring_session;
