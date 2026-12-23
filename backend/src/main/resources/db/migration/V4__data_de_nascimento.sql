-- Data de nascimento no lugar do aniversário: dd/mm/aaaa, ou dd/mm quando não se sabe o ano
alter table pessoa  rename column aniversario to nascimento;
alter table empresa rename column aniversario to nascimento;
alter table pessoa  alter column nascimento type varchar(10);
alter table empresa alter column nascimento type varchar(10);
