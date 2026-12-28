-- Free text about a person or company. Optional.
alter table person  add column notes varchar(1000);
alter table company add column notes varchar(1000);
