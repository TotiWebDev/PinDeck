-- Why Pinterest refused a pin's figures (last attempt), shown on History; null once figures arrive.
alter table schedules add column if not exists stats_error text;
