-- Runs the publisher a minute after each posting slot (Settings: 08:00, 12:30, 17:00, 20:30) and at 03:00 to sync the blog and Pinterest figures.
-- pg_cron uses UTC: these match Lisbon/London time in winter; in summer each run is an hour after the slot (pins go out an hour late).
-- If you change the posting times in Settings, change these schedules too. Replace the two placeholders, then run once in the Supabase SQL editor.
-- (Vercel's free Hobby plan only allows daily crons, so Supabase calls the app instead.)
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'boardcast-tick',
  '1 8,17 * * *',
  $$ select net.http_get(
       url := 'https://YOUR-APP.vercel.app/api/cron/tick',
       headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET'),
       timeout_milliseconds := 60000
     ) $$
);
select cron.schedule('boardcast-tick-half', '31 12,20 * * *', (select command from cron.job where jobname = 'boardcast-tick'));
select cron.schedule('boardcast-tick-night', '0 3 * * *', (select command from cron.job where jobname = 'boardcast-tick'));

-- To stop them:  select cron.unschedule('boardcast-tick'); select cron.unschedule('boardcast-tick-half'); select cron.unschedule('boardcast-tick-night');
