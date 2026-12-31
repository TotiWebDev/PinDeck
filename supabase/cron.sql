-- The publishing job: a minute after each posting time in Settings, plus 03:00 UTC to sync the blog and Pinterest figures.
-- Run migration 0017 first. Replace the two placeholders, then run this once in the Supabase SQL editor.
-- The slot runs are rebuilt by public.sync_tick_jobs() whenever the posting times or time zone change in Settings,
-- and every night at 02:55 UTC, so they stay on local time across summer time.
-- (Vercel's free Hobby plan only allows daily crons, so Supabase calls the app instead.)
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- The night run; the slot runs copy its command.
select cron.schedule(
  'boardcast-tick-night',
  '0 3 * * *',
  $$ select net.http_get(
       url := 'https://YOUR-APP.vercel.app/api/cron/tick',
       headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET'),
       timeout_milliseconds := 60000
     ) $$
);
select cron.schedule('boardcast-cron-sync', '55 2 * * *', 'select public.sync_tick_jobs()');
select public.sync_tick_jobs(); -- creates boardcast-slot-1, -2, … now

-- To stop everything:  select cron.unschedule(jobname) from cron.job where jobname like 'boardcast-%';
