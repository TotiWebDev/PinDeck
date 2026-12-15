-- Set by the one autopilot run that drafts a post's pins, so the Sync button and the cron never both draft it.
alter table posts add column if not exists autopilot_at timestamptz;
