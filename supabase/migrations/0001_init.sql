-- Deny by default: clients get no table access at all. Every read and write goes through the
-- security definer functions below, and letters are inserted only by the send-letter Edge Function.

create table public.letters (
  id uuid primary key default gen_random_uuid(),
  -- null author means a default (seed) letter
  author_id uuid references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  image_path text unique,
  claimed boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index letters_seed_body on public.letters (md5(body)) where author_id is null;
create index letters_pool on public.letters (id) where author_id is not null and not claimed;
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

-- allowed = false: banned word. allowed = true: normal word that contains a banned one.
create table public.word_filters (
  word text primary key,
  allowed boolean not null default false
);

alter table public.letters enable row level security;
alter table public.deliveries enable row level security;
alter table public.word_filters enable row level security;
revoke all on public.letters, public.deliveries, public.word_filters
  from anon, authenticated;
-- explicit, because new projects may not grant Data API roles access by default
grant select on public.word_filters to service_role;

-- Every browser signs in anonymously. The user id comes from the verified token, never from the request.
create function public.require_user() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'unauthorized' using errcode = '42501';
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
declare uid uuid := public.require_user();
begin
  return jsonb_build_object('remaining', public.remaining_opens(uid));
end $$;

create function public.open_letter() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.require_user();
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
    where author_id is not null and author_id <> uid and not claimed
    order by random() limit 1
    for update skip locked
  )
  returning id into picked;
  is_exclusive := picked is not null;

  if picked is null then
    select l.id into picked from public.letters l
    where l.author_id is null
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
declare uid uuid := public.require_user();
begin
  return query
    select l.id, l.body, l.image_path, d.delivered_at, l.author_id is null
    from public.deliveries d join public.letters l on l.id = d.letter_id
    where d.recipient_id = uid
    order by d.delivered_at desc;
end $$;

-- Image is readable by the author and the recipient.
create function public.can_read_image(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.letters l
    where l.image_path = p_path and (
      l.author_id = auth.uid()
      or exists (select 1 from public.deliveries d where d.letter_id = l.id and d.recipient_id = auth.uid())
    )
  )
$$;

-- Called only by the send-letter Edge Function, after the profanity and image checks.
create function public.create_letter(p_author uuid, p_body text, p_image_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- a null author would turn this into a default letter
  if p_author is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  insert into public.letters (author_id, body, image_path) values (p_author, p_body, p_image_path);
end $$;

-- For the daily keep-alive request.
create function public.ping() returns int language sql stable set search_path = '' as 'select 1';

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.my_status(), public.open_letter(), public.inbox(), public.can_read_image(text)
  to authenticated;
grant execute on function public.ping() to anon, authenticated;
grant execute on function public.create_letter(uuid, text, text) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('letter-images', 'letter-images', false, 614400, array['image/jpeg']);

-- Read only. No insert/update/delete policy: clients cannot write to the bucket.
create policy letter_images_read on storage.objects for select to authenticated
  using (bucket_id = 'letter-images' and public.can_read_image(name));
