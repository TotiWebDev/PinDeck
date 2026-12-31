# Boardcast Studio

Turns WordPress blog posts, or any article you paste the link of, into branded Pinterest pins: Gemini writes the copy, your Canva templates supply the design, and the app spreads the pins across your boards on a calendar and publishes them on time.

The repo is called PinDeck, but the app is named **Boardcast Studio**. Pinterest's brand guidelines don't allow "Pin" or "Pinterest" in an app's name, so the name you register with Pinterest must not use them either.

## How it works

```
WordPress post ─▶ Gemini writes N pin variations ─▶ rendered on your templates (1000×1500 PNG)
      ─▶ boards picked (category mapping → Gemini's picks → priority)
      ─▶ spread over your daily time slots ─▶ published by the cron ─▶ logged in History
```

- **Auto-draft** (Settings): new WordPress posts are found at the next publishing run (5 a day) and their pins are drafted. You review them in Studio and tick each pin to schedule; nothing is published without that step (Pinterest's developer guidelines require the user to choose each pin).
- **Create pins** (sidebar button), in four steps: 1. add articles, by pasting up to 20 links or picking a blog post (each page's title, text and every photo in it are read); 2. in the pin builder, drag, resize and restyle every part of the pin (text size, font, colours, shapes, photos from the article or your own upload) and check the words; 3. choose boards (suggested ones are marked) and when; 4. add the pins to the schedule.
- **Rules** the scheduler always follows: a daily cap, a per-board daily cap, one pin per time slot, pins of the same post N days apart, and never the same post twice on one board.
- **Failures** get 3 tries in all: the retries happen at the first publishing runs at least 15 and then 30 min later (so usually at the following posting times). After that they show on Today and in History with Pinterest's error and a Retry button.

## Stack

Next.js 16 (App Router, server actions) · Supabase Postgres + Storage · Gemini REST API (free tier) · Pinterest API v5 · pins rendered with `next/og`. One shared account: logins (email and password) are managed in Settings → Account; `APP_USERNAME` / `APP_PASSWORD` log in only until the first login is saved there.

## Setup

1. **Database.** In the Supabase SQL editor, run the files in `supabase/migrations/` in order (`0001_init.sql`, `0002_grant_service_role.sql`, `0003_drop_publish_log.sql`, `0004_posts_from_urls.sql`, `0005_pin_layouts.sql`, … `0010_autopilot_claim.sql`). It creates the tables and the public `templates` storage bucket. If the project already has tables called `settings`, `boards`, `posts`, `pins`, `templates` or `schedules` (for example from an earlier app), use a fresh project instead.
2. **Environment.** Copy `.env.example` to `.env.local` and fill it in. The Supabase service role key is under Project Settings → API.
3. **Run locally.**
   ```bash
   npm install
   ```
   ```bash
   npm run dev
   ```
4. **Deploy** to Vercel with the same environment variables, and set `APP_URL` to the deployed URL.
5. **Cron.** Run migration `0017_tick_follows_slots.sql`, then edit and run `supabase/cron.sql`. It calls `/api/cron/tick` a minute after each posting time and at 03:00 UTC. The runs follow the posting times and time zone in Settings by themselves, summer time included.
6. **Pinterest app.** Create the app at developers.pinterest.com:
   - Redirect URI: `https://YOUR-APP/api/pinterest/callback`, exactly as `APP_URL` spells it (same `https`, same `www` or not, no trailing slash). Pinterest refuses a redirect URI that redirects anywhere else, and Vercel redirects between the `www` and bare domain.
   - App name: at least 3 Latin letters or digits, and no "Pinterest" ("Boardcast Studio" is fine).
   - Website: `https://YOUR-APP/about`, privacy policy: `https://YOUR-APP/privacy`
   - While on Trial access, set `PINTEREST_API_BASE=https://api-sandbox.pinterest.com/v5`. Sandbox pins are visible only to you.
   - Quickest test: paste the sandbox token from your app page into `PINTEREST_ACCESS_TOKEN` (no Connect needed). Sandbox has its own empty boards: create some on the Boards page.
   - Then Settings → Connect Pinterest → Boards: map WordPress categories to boards.
7. **Templates.** Add your Canva designs under Templates; the steps are on that page.

## Getting Standard access approved (why the last app may have been rejected)

Pinterest reviews each app by hand. The common reasons for rejection are:

- The app name uses "Pin" or "Pinterest", or the logo uses Pinterest's marks.
- There's no live website or privacy policy. This app has `/about` and `/privacy`; deploy it before you apply.
- The app publishes pins the user didn't pick. Pinterest requires the end user to choose each pin that is scheduled, so auto-draft only drafts; publishing always starts from Studio.
- There's no way to disconnect. Settings → "Disconnect and delete Pinterest data" removes the token, boards and history.
- The use case is unclear. Describe it as: *"Private tool for one blogger: creates and schedules pins linking to my own WordPress articles on my own account."*
- The demo video doesn't show the full flow. Record it in Trial or sandbox mode: log in, connect Pinterest (show the OAuth consent screen), pick a post, show the generated pins, edit one and tick the ones to schedule, schedule them, then show it created in the sandbox and listed in History, and finish with Disconnect.

The app has a **Pinterest review** page (under Set up) that checks what is ready, gives the form values and the demo-video steps, and lists what to change once approved.

## Tests

```bash
npm test
```

These cover the scheduler (board choice, caps, gaps, time zones) and headline fitting.

## Known limits (v1)

- Headline auto-fit estimates text width (`lib/fit.ts`). Check the preview when you use very wide or very narrow brand fonts.
- Pins dragged on the calendar to a time between the posting times go out at the next publishing run.
- Brand fonts must be TTF, OTF or WOFF, not WOFF2.
- One Pinterest account and one blog.
