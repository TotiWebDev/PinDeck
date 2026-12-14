-- Pinterest analytics per published pin, one row per day (Insights page).
-- Deleted with its schedule, so "Disconnect and delete Pinterest data" removes it too.
create table if not exists pin_stats (
  schedule_id uuid not null references schedules(id) on delete cascade,
  day date not null,
  impressions int not null default 0,
  pin_clicks int not null default 0,
  outbound_clicks int not null default 0,
  saves int not null default 0,
  primary key (schedule_id, day)
);
alter table pin_stats enable row level security;
grant select, insert, update, delete on pin_stats to service_role;
-- When the cron last fetched a pin's analytics (fetched at most once a day per pin)
alter table schedules add column if not exists stats_synced_at timestamptz;
