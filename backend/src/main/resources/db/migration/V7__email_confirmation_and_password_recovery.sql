alter table broker add column email_confirmed_at timestamptz; -- null: not confirmed, so the password cannot be recovered

-- Links sent by email. Only the SHA-256 of the secret is stored, so reading this table does not let anyone in.
create table account_token (
    hash        varchar(64)  primary key,
    broker_id   bigint       not null references broker (id) on delete cascade,
    purpose     varchar(20)  not null check (purpose in ('PASSWORD', 'EMAIL')),
    expires_at  timestamptz  not null,
    unique (broker_id, purpose) -- a new link replaces the earlier one
);
