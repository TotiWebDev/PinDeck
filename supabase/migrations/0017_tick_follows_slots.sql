-- The publishing job runs a minute after each posting time in Settings, in the account's time zone.
-- sync_tick_jobs() rebuilds one pg_cron job per slot from settings.slots and settings.tz. It runs when those change
-- (trigger below) and every night at 02:55 UTC (supabase/cron.sql), which keeps the runs on time across summer time.
-- The HTTP call is copied from the 'boardcast-tick-night' job, so the cron secret is written in one place only.
create or replace function public.sync_tick_jobs() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  cmd text;
  s record;
  t text;
  at_utc timestamp;
  i int := 0;
  j record;
begin
  if to_regnamespace('cron') is null then return; end if;
  select command into cmd from cron.job where jobname = 'boardcast-tick-night';
  if cmd is null then return; end if; -- cron.sql not run yet
  select tz, slots into s from settings where id = 1;
  for j in select jobname from cron.job where jobname like 'boardcast-slot-%' or jobname in ('boardcast-tick', 'boardcast-tick-half') loop
    perform cron.unschedule(j.jobname);
  end loop;
  foreach t in array coalesce(s.slots, '{}') loop
    i := i + 1;
    -- today's local slot time in UTC, plus a minute so pins due at the slot are already due
    at_utc := (((current_date + t::time) at time zone s.tz) at time zone 'UTC') + interval '1 minute';
    perform cron.schedule('boardcast-slot-' || i, extract(minute from at_utc)::int || ' ' || extract(hour from at_utc)::int || ' * * *', cmd);
  end loop;
end $$;

-- Not callable through the API (functions in public are exposed as /rpc/...)
revoke execute on function public.sync_tick_jobs() from public, anon, authenticated;

create or replace function public.settings_slots_changed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.sync_tick_jobs();
  return new;
end $$;
revoke execute on function public.settings_slots_changed() from public, anon, authenticated;

drop trigger if exists slots_follow_cron on settings;
create trigger slots_follow_cron after update of slots, tz on settings
  for each row when (old.slots is distinct from new.slots or old.tz is distinct from new.tz)
  execute function public.settings_slots_changed();
