-- Runs once, when the production database is created (compose.prod.yaml).
-- The app owns its database and nothing else: it cannot read server files, run programs or create users.
\getenv password DB_PASSWORD
create role lembra login password :'password';
create database lembra owner lembra;

-- Without a password, the administrator (postgres) only gets in from inside this container
alter role postgres password null;
