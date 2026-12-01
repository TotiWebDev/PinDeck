-- Boardcast schema. Single-user app: the server talks to the DB with the service role key only,
-- so RLS is enabled with no policies (blocks the public anon key entirely).

create table settings (
  id int primary key default 1 check (id = 1),
  tz text not null default 'Europe/Lisbon',
  slots text[] not null default '{08:00,12:30,17:00,20:30}',
  daily_cap int not null default 5,
  min_gap_days int not null default 3,
  pins_per_post int not null default 4,
  autopilot boolean not null default false,
  voice text not null default 'Warm, practical travel-blog voice. No hashtags. No clickbait.',
  pinterest_username text,
  pinterest_access_token text,
  pinterest_refresh_token text,
  pinterest_token_expires_at timestamptz,
  wp_last_sync timestamptz
);
insert into settings (id) values (1);

create table boards (
  id uuid primary key default gen_random_uuid(),
  pinterest_id text not null unique,
  name text not null,
  description text not null default '',
  active boolean not null default true,
  priority int not null default 2 check (priority between 1 and 3),
  daily_cap int not null default 1,
  categories text[] not null default '{}',
  synced_at timestamptz not null default now()
);

create table templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  background_url text,
  font_url text,
  -- [{kind:'image'|'headline'|'subline'|'url', x,y,w,h, size, min, color, align, weight}]
  boxes jsonb not null default '[]',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table posts (
  id uuid primary key default gen_random_uuid(),
  wp_id int not null unique,
  url text not null,
  title text not null,
  excerpt text not null default '',
  content_text text not null default '',
  image_url text,
  categories text[] not null default '{}',
  -- boards Gemini suggested for this post, best first
  board_ids uuid[] not null default '{}',
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create table pins (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts(id) on delete cascade,
  template_id uuid references templates(id) on delete set null,
  image_url text,
  headline text not null default '',
  subline text not null default '',
  title text not null default '',
  description text not null default '',
  alt_text text not null default '',
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table schedules (
  id uuid primary key default gen_random_uuid(),
  pin_id uuid not null references pins(id) on delete cascade,
  board_id uuid not null references boards(id) on delete cascade,
  publish_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled','publishing','published','failed')),
  attempts int not null default 0,
  pinterest_pin_id text,
  error text,
  published_at timestamptz
);
create index schedules_due on schedules (status, publish_at);

create table publish_log (
  id bigint generated always as identity primary key,
  schedule_id uuid references schedules(id) on delete set null,
  at timestamptz not null default now(),
  ok boolean not null,
  pinterest_pin_id text,
  error text
);

alter table settings enable row level security;
alter table boards enable row level security;
alter table templates enable row level security;
alter table posts enable row level security;
alter table pins enable row level security;
alter table schedules enable row level security;
alter table publish_log enable row level security;

-- Public bucket for template backgrounds and brand fonts (Pinterest and the renderer fetch them)
insert into storage.buckets (id, name, public) values ('templates', 'templates', true) on conflict do nothing;
