-- The Loomis Firm website: database setup for Supabase.
-- Run once in Supabase: SQL Editor > New query > paste all of this > Run.
-- Safe to run again; it skips what already exists.
--
-- Who can do what
--   Anyone:          read published posts, site text, the message of the day and photos; send a contact message.
--   Admins only:     everything else (write posts, upload photos, read and manage messages).
--   Admins are the email addresses listed in public.admins (added at the end of setup, not in this file).

-- ---------- Admins ----------
create table if not exists public.admins (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

drop policy if exists "admins can see the admin list" on public.admins;
create policy "admins can see the admin list" on public.admins
  for select to authenticated using (public.is_admin());

-- ---------- Keep updated_at current ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------- Site text and message of the day ----------
create table if not exists public.site (
  key text primary key check (key in ('content', 'motd')),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.site enable row level security;

drop trigger if exists site_touch on public.site;
create trigger site_touch before insert or update on public.site
  for each row execute function public.touch_updated_at();

drop policy if exists "anyone can read site text" on public.site;
create policy "anyone can read site text" on public.site
  for select to anon, authenticated using (true);
drop policy if exists "admins can add site text" on public.site;
create policy "admins can add site text" on public.site
  for insert to authenticated with check (public.is_admin());
drop policy if exists "admins can change site text" on public.site;
create policy "admins can change site text" on public.site
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins can remove site text" on public.site;
create policy "admins can remove site text" on public.site
  for delete to authenticated using (public.is_admin());

-- ---------- Posts ----------
create table if not exists public.posts (
  id text primary key default ('post-' || replace(gen_random_uuid()::text, '-', '')),
  title text not null default '' check (char_length(title) <= 200),
  body text not null default '' check (char_length(body) <= 100000),
  style text not null default 'card' check (style in ('card', 'feature', 'note', 'gallery')),
  places text[] not null default '{}' check (places <@ array['home', 'blog', 'about', 'contact']),
  images jsonb not null default '[]'::jsonb check (jsonb_typeof(images) = 'array'),
  date date not null default current_date,
  pinned boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.posts enable row level security;

drop trigger if exists posts_touch on public.posts;
create trigger posts_touch before update on public.posts
  for each row execute function public.touch_updated_at();

drop policy if exists "anyone can read published posts" on public.posts;
create policy "anyone can read published posts" on public.posts
  for select to anon, authenticated using (status = 'published' or public.is_admin());
drop policy if exists "admins can write posts" on public.posts;
create policy "admins can write posts" on public.posts
  for insert to authenticated with check (public.is_admin());
drop policy if exists "admins can edit posts" on public.posts;
create policy "admins can edit posts" on public.posts
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins can delete posts" on public.posts;
create policy "admins can delete posts" on public.posts
  for delete to authenticated using (public.is_admin());

-- ---------- Contact messages ----------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  phone text not null default '' check (char_length(phone) <= 40),
  email text not null default '' check (char_length(email) <= 200),
  topic text not null default '' check (char_length(topic) <= 100),
  message text not null default '' check (char_length(message) <= 5000),
  read boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.messages enable row level security;

-- a visitor can't backdate a message or mark it read
create or replace function public.messages_on_insert()
returns trigger language plpgsql set search_path = public as $$
begin
  new.created_at := now();
  new.read := false;
  return new;
end;
$$;
drop trigger if exists messages_insert on public.messages;
create trigger messages_insert before insert on public.messages
  for each row execute function public.messages_on_insert();

drop policy if exists "anyone can send a message" on public.messages;
create policy "anyone can send a message" on public.messages
  for insert to anon, authenticated with check (true);
drop policy if exists "admins can read messages" on public.messages;
create policy "admins can read messages" on public.messages
  for select to authenticated using (public.is_admin());
drop policy if exists "admins can mark messages" on public.messages;
create policy "admins can mark messages" on public.messages
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins can delete messages" on public.messages;
create policy "admins can delete messages" on public.messages
  for delete to authenticated using (public.is_admin());

-- ---------- Table access for the website's public key ----------
grant usage on schema public to anon, authenticated;
grant select on public.site, public.posts to anon, authenticated;
grant insert on public.messages to anon, authenticated;
grant insert, update, delete on public.site, public.posts to authenticated;
grant select, update, delete on public.messages to authenticated;
grant select on public.admins to authenticated;

-- ---------- Photos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "admins can list photos" on storage.objects;
create policy "admins can list photos" on storage.objects
  for select to authenticated using (bucket_id = 'media' and public.is_admin());
drop policy if exists "admins can upload photos" on storage.objects;
create policy "admins can upload photos" on storage.objects
  for insert to authenticated with check (bucket_id = 'media' and public.is_admin());
drop policy if exists "admins can replace photos" on storage.objects;
create policy "admins can replace photos" on storage.objects
  for update to authenticated using (bucket_id = 'media' and public.is_admin());
drop policy if exists "admins can delete photos" on storage.objects;
create policy "admins can delete photos" on storage.objects
  for delete to authenticated using (bucket_id = 'media' and public.is_admin());

-- ---------- Starting rows ----------
insert into public.site (key, data) values ('content', '{}'::jsonb) on conflict (key) do nothing;
insert into public.site (key, data) values ('motd', '{"on": false, "text": "", "style": "ribbon"}'::jsonb) on conflict (key) do nothing;

-- Last step (run separately, with the real addresses):
--   insert into public.admins (email) values ('bonnie@lawyerloomis.com') on conflict do nothing;
