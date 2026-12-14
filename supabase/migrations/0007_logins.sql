-- Logins managed in Settings → Account. Everyone listed shares the one account (blog, boards, pins).
-- While this table is empty, APP_USERNAME / APP_PASSWORD still log in; the first saved login replaces them.
create table if not exists logins (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,        -- stored lower-case
  password_hash text not null,       -- scrypt$salt$hash, never the password itself
  created_at timestamptz not null default now()
);
alter table logins enable row level security;
grant select, insert, update, delete on logins to service_role;
