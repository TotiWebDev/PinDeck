-- Pin results: Pinterest's figures for each published pin over the last 90 days, refreshed daily by the tick.
alter table schedules add column if not exists impressions int;
alter table schedules add column if not exists saves int;
alter table schedules add column if not exists pin_clicks int;
alter table schedules add column if not exists outbound_clicks int;
alter table schedules add column if not exists stats_at timestamptz;
-- Seasonal lead time: months (1-12) a post peaks. null = guess from its title and categories; '{}' = not seasonal.
alter table posts add column if not exists peak_months smallint[];
