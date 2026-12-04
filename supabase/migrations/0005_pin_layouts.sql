-- Pin builder: a pin can carry its own layout (positions, sizes, colours, photos), edited in Studio.
-- Null means the pin follows its template.
alter table pins add column if not exists boxes jsonb;
