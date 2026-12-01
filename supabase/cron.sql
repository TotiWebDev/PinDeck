-- Runs the publisher every 5 minutes. Replace the two placeholders, then run once in the Supabase SQL editor.
-- (Vercel's free Hobby plan only allows daily crons, so Supabase calls the app instead.)
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'boardcast-tick',
  '*/5 * * * *',
  $$ select net.http_get(
       url := 'https://YOUR-APP.vercel.app/api/cron/tick',
       headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET'),
       timeout_milliseconds := 60000
     ) $$
);

-- To stop it:  select cron.unschedule('boardcast-tick');
