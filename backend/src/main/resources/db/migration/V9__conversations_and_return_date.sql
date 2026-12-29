-- The day agreed for getting back to someone. While set, it replaces "last contact + interval".
alter table person  add column return_date date;
alter table company add column return_date date;

-- What was agreed in each talk. Belongs to a person or a company, and goes away with it (and so with the account).
create table conversation (
    id         bigint generated always as identity primary key,
    person_id  bigint references person (id) on delete cascade,
    company_id bigint references company (id) on delete cascade,
    talked_on  date         not null,
    text       varchar(500) not null,
    constraint conversation_has_one_owner check (num_nonnulls(person_id, company_id) = 1)
);
create index conversation_by_person  on conversation (person_id, talked_on desc, id desc);
create index conversation_by_company on conversation (company_id, talked_on desc, id desc);
