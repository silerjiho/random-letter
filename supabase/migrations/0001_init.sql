-- Deny by default: clients get no table access at all. Every read and write goes through the
-- security definer functions below, and letters are inserted only by the send-letter Edge Function.

create table public.app_config (
  key text primary key,
  value text not null
);

create table public.letters (
  id uuid primary key default gen_random_uuid(),
  -- null author means a default (seed) letter
  author_id uuid references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  image_path text unique,
  claimed boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index letters_seed_body on public.letters (md5(body)) where author_id is null;
create index letters_pool on public.letters (id) where author_id is not null and not claimed and not hidden;
create index letters_author on public.letters (author_id);

create table public.deliveries (
  recipient_id uuid not null references auth.users (id) on delete cascade,
  letter_id uuid not null references public.letters (id) on delete cascade,
  -- true for coworker letters: they go to exactly one person
  exclusive boolean not null,
  delivered_at timestamptz not null default now(),
  primary key (recipient_id, letter_id)
);
create unique index deliveries_one_recipient on public.deliveries (letter_id) where exclusive;

create table public.reports (
  id bigint generated always as identity primary key,
  letter_id uuid not null references public.letters (id) on delete cascade,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (letter_id, reporter_id)
);

-- allowed = false: banned word. allowed = true: normal word that contains a banned one.
create table public.word_filters (
  word text primary key,
  allowed boolean not null default false
);

alter table public.app_config enable row level security;
alter table public.letters enable row level security;
alter table public.deliveries enable row level security;
alter table public.reports enable row level security;
alter table public.word_filters enable row level security;
revoke all on public.app_config, public.letters, public.deliveries, public.reports, public.word_filters
  from anon, authenticated;
-- explicit, because new projects may not grant Data API roles access by default
grant select on public.word_filters to service_role;

-- A member signed in with Google and has a confirmed address in the configured domain.
-- With no domain configured, nobody is a member.
create function public.is_member(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    join public.app_config c on c.key = 'allowed_domain'
    where u.id = p_uid
      and u.email_confirmed_at is not null
      and lower(split_part(u.email, '@', 2)) = lower(c.value)
      and coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google'
  )
$$;

create function public.require_member() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not public.is_member(uid) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return uid;
end $$;

create function public.remaining_opens(p_uid uuid) returns int
language sql stable security definer set search_path = '' as $$
  select greatest(0,
    1 + (select count(*) from public.letters where author_id = p_uid)
      - (select count(*) from public.deliveries where recipient_id = p_uid))::int
$$;

create function public.my_status() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.require_member();
begin
  return jsonb_build_object('remaining', public.remaining_opens(uid));
end $$;

create function public.open_letter() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.require_member();
  picked uuid;
  is_exclusive boolean;
begin
  -- one open at a time per user, so the limit cannot be raced
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  if public.remaining_opens(uid) = 0 then
    return jsonb_build_object('status', 'limit');
  end if;

  -- skip locked + the claimed flag: two users can never take the same coworker letter
  update public.letters set claimed = true
  where id = (
    select id from public.letters
    where author_id is not null and author_id <> uid and not claimed and not hidden
    order by random() limit 1
    for update skip locked
  )
  returning id into picked;
  is_exclusive := picked is not null;

  if picked is null then
    select l.id into picked from public.letters l
    where l.author_id is null and not l.hidden
      and not exists (select 1 from public.deliveries d where d.recipient_id = uid and d.letter_id = l.id)
    order by random() limit 1;
  end if;

  if picked is null then
    return jsonb_build_object('status', 'empty');
  end if;

  insert into public.deliveries (recipient_id, letter_id, exclusive) values (uid, picked, is_exclusive);

  return (
    select jsonb_build_object('status', 'opened', 'letter',
      jsonb_build_object('id', l.id, 'body', l.body, 'image_path', l.image_path, 'opened_at', now(),
        'is_default', l.author_id is null))
    from public.letters l where l.id = picked
  );
end $$;

-- Only these fields ever reach a recipient: nothing about who wrote it or when.
-- is_default only says whether it is a prepared letter, so the screen can sign it honestly.
create function public.inbox()
returns table (id uuid, body text, image_path text, opened_at timestamptz, is_default boolean)
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.require_member();
begin
  return query
    select l.id, l.body, l.image_path, d.delivered_at, l.author_id is null
    from public.deliveries d join public.letters l on l.id = d.letter_id
    where d.recipient_id = uid and not l.hidden
      and not exists (select 1 from public.reports r where r.letter_id = l.id and r.reporter_id = uid)
    order by d.delivered_at desc;
end $$;

create function public.report_letter(p_letter_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.require_member();
begin
  if not exists (select 1 from public.deliveries where recipient_id = uid and letter_id = p_letter_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into public.reports (letter_id, reporter_id) values (p_letter_id, uid) on conflict do nothing;
  -- a coworker letter is hidden outright; a default letter only for the reporter (inbox skips it)
  update public.letters set hidden = true where id = p_letter_id and author_id is not null;
end $$;

-- Image is readable by the author and by a recipient who has not had it hidden.
create function public.can_read_image(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_member(auth.uid()) and exists (
    select 1 from public.letters l
    where l.image_path = p_path and (
      l.author_id = auth.uid()
      or (not l.hidden and exists (
        select 1 from public.deliveries d where d.letter_id = l.id and d.recipient_id = auth.uid())
        and not exists (
          select 1 from public.reports r where r.letter_id = l.id and r.reporter_id = auth.uid()))
    )
  )
$$;

-- Called only by the send-letter Edge Function, after the profanity and image checks.
create function public.create_letter(p_author uuid, p_body text, p_image_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_author is null or not public.is_member(p_author) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.letters (author_id, body, image_path) values (p_author, p_body, p_image_path);
end $$;

-- For the daily keep-alive request.
create function public.ping() returns int language sql stable set search_path = '' as 'select 1';

-- Auth hook "Before User Created": rejects other domains at sign-up.
-- is_member() is the real boundary; this only keeps outsiders out of auth.users.
create function public.before_user_created(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.app_config
    where key = 'allowed_domain'
      and lower(value) = lower(split_part(event -> 'user' ->> 'email', '@', 2))
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'not_allowed'));
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.my_status(), public.open_letter(), public.inbox(), public.report_letter(uuid), public.can_read_image(text)
  to authenticated;
grant execute on function public.ping() to anon, authenticated;
grant execute on function public.is_member(uuid), public.create_letter(uuid, text, text) to service_role;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.before_user_created(jsonb) to supabase_auth_admin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('letter-images', 'letter-images', false, 614400, array['image/jpeg']);

-- Read only. No insert/update/delete policy: clients cannot write to the bucket.
create policy letter_images_read on storage.objects for select to authenticated
  using (bucket_id = 'letter-images' and public.can_read_image(name));
