-- Connection health: when the publishing job last ran and its last error, and when the Pinterest refresh token runs out.
alter table settings add column if not exists last_tick_at timestamptz;
alter table settings add column if not exists last_tick_error text;
alter table settings add column if not exists pinterest_refresh_expires_at timestamptz;
