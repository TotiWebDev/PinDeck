-- Brand colours: saved once (Settings or the pin builder) and offered on every pin.
alter table settings add column if not exists brand_colors text[] not null default '{}';
