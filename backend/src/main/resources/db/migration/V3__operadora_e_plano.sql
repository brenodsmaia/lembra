-- Qual plano a pessoa ou empresa tem, e de qual operadora (ex.: Bradesco Saúde). Opcionais.
alter table pessoa  add column operadora varchar(80), add column plano varchar(120);
alter table empresa add column operadora varchar(80), add column plano varchar(120);
