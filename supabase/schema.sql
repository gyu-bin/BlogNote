create table if not exists events (
  id uuid default gen_random_uuid() primary key,
  order_no int,
  name text not null,
  event_period text,
  location text,
  feature text,
  search_volume int,
  scheduled_date date,
  is_uploaded boolean default false,
  official_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists drafts (
  id uuid default gen_random_uuid() primary key,
  event_id uuid references events(id) on delete cascade,
  title text not null,
  content text not null,
  missing_info jsonb default '[]'::jsonb,
  poster_image_url text,
  section_images jsonb,
  status text default 'draft',
  created_at timestamptz default now()
);

create table if not exists app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz default now()
);

insert into app_settings (key, value)
values ('search_volume_threshold', '5000')
on conflict (key) do nothing;

alter table events enable row level security;
alter table drafts enable row level security;
alter table app_settings enable row level security;

drop policy if exists "authenticated_full_access_events" on events;
drop policy if exists "authenticated_full_access_drafts" on drafts;
drop policy if exists "authenticated_full_access_settings" on app_settings;
drop policy if exists "anon_full_access_events" on events;
drop policy if exists "anon_full_access_drafts" on drafts;
drop policy if exists "anon_full_access_settings" on app_settings;

create policy "anon_full_access_events" on events
  for all to anon, authenticated using (true) with check (true);

create policy "anon_full_access_drafts" on drafts
  for all to anon, authenticated using (true) with check (true);

create policy "anon_full_access_settings" on app_settings
  for all to anon, authenticated using (true) with check (true);
