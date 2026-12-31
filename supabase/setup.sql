-- ระบบเก็บได้-ให้คืน | ตลิ่งชันอยากอยู่ดี
-- รันครั้งเดียวใน Supabase > SQL Editor (รันซ้ำได้ ไม่ลบข้อมูลเดิม)

create extension if not exists pgcrypto with schema extensions;

-- ───────── ตาราง ─────────
create table if not exists public.posts (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  kind        text not null check (kind in ('lost','found')),
  category    text not null check (category in ('pet','key','wallet','document','device','clothing','vehicle','other')),
  title       text not null check (char_length(title) between 2 and 80),
  description text not null default '' check (char_length(description) <= 1500),
  species     text not null default '' check (char_length(species) <= 40),
  color       text not null default '' check (char_length(color) <= 60),
  marks       text not null default '' check (char_length(marks) <= 200),
  area        text not null default '' check (char_length(area) <= 40),
  place       text not null check (char_length(place) between 2 and 160),
  lat         double precision check (lat between 5 and 21),
  lng         double precision check (lng between 97 and 106),
  happened_at timestamptz not null,
  reporter    text not null check (char_length(reporter) between 1 and 80),
  contact     text not null check (char_length(contact) between 3 and 200),
  images      text[] not null default '{}',
  status      text not null default 'open' check (status in ('open','returned')),
  hidden      boolean not null default false,
  token_hash  text,
  consent_at  timestamptz,
  source      text not null default 'web',
  closed_at   timestamptz,
  closed_by   text check (closed_by in ('owner','helper','admin')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists posts_created_idx on public.posts (created_at desc);

create table if not exists public.close_requests (
  id           uuid primary key default gen_random_uuid(),
  post_id      uuid not null references public.posts(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 80),
  contact      text not null check (char_length(contact) between 3 and 200),
  detail       text not null check (char_length(detail) between 5 and 1000),
  evidence     text[] not null check (cardinality(evidence) between 1 and 4),
  status       text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note   text not null default '' check (char_length(admin_note) <= 500),
  decided_by   uuid,
  decided_at   timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists close_requests_post_idx on public.close_requests (post_id);

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);

create table if not exists public.upload_tickets (
  id         uuid primary key default gen_random_uuid(),
  bucket     text not null check (bucket in ('posts','evidence')),
  created_at timestamptz not null default now()
);

create table if not exists public.rate_events (
  id bigint generated always as identity primary key,
  who text not null, action text not null, at timestamptz not null default now()
);
create index if not exists rate_events_idx on public.rate_events (who, action, at);

-- ปิดการอ่าน/เขียนตารางตรงทั้งหมด คนทั่วไปผ่านฟังก์ชันด้านล่างเท่านั้น
alter table public.posts          enable row level security;
alter table public.close_requests enable row level security;
alter table public.admins         enable row level security;
alter table public.upload_tickets enable row level security;
alter table public.rate_events    enable row level security;
revoke all on public.posts, public.close_requests, public.admins, public.upload_tickets, public.rate_events from anon, authenticated;

-- ───────── ฟังก์ชันภายใน ─────────
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()))
$$;

create or replace function public._hash(t text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(t, 'sha256'), 'hex')
$$;

create or replace function public._limit(p_action text, p_max int, p_window interval) returns void
language plpgsql security definer set search_path = '' as $$
declare ip text; w text; hd json;
begin
  hd := nullif(current_setting('request.headers', true), '')::json;
  ip := coalesce(hd->>'cf-connecting-ip', split_part(hd->>'x-forwarded-for', ',', 1), 'none');
  w := public._hash('tl-lostfound:' || ip);
  delete from public.rate_events where at < now() - interval '1 day';
  if (select count(*) from public.rate_events r where r.who = w and r.action = p_action and r.at > now() - p_window) >= p_max then
    raise exception 'RATE_LIMIT' using errcode = 'P0001';
  end if;
  insert into public.rate_events (who, action) values (w, p_action);
end $$;

-- ซ่อนเบอร์โทรที่พิมพ์ปนมาในรายละเอียด
create or replace function public._mask(t text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(t, '0[0-9](?:[ -]?[0-9]){7,8}', '(กดดูช่องทางติดต่อ)', 'g')
$$;

create or replace function public._new_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare a constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; c text; b bytea;
begin
  loop
    b := extensions.gen_random_bytes(5); c := 'TC';
    for i in 0..4 loop c := c || substr(a, 1 + get_byte(b, i) % length(a), 1); end loop;
    exit when not exists (select 1 from public.posts where code = c);
  end loop;
  return c;
end $$;

create or replace function public._public_post(p public.posts) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'code', p.code, 'kind', p.kind, 'category', p.category, 'title', public._mask(p.title),
    'description', public._mask(p.description), 'species', p.species, 'color', p.color,
    'marks', public._mask(p.marks), 'area', p.area, 'place', public._mask(p.place), 'lat', p.lat, 'lng', p.lng,
    'happened_at', p.happened_at, 'images', to_jsonb(p.images), 'status', p.status,
    'closed_at', p.closed_at, 'created_at', p.created_at)
$$;

-- รูปต้องอัปโหลดขึ้นระบบจริงและอยู่ในโฟลเดอร์ที่ออกให้
create or replace function public._check_images(p_bucket text, p_images text[], p_max int, p_keep text[] default '{}') returns void
language plpgsql stable security definer set search_path = '' as $$
declare x text;
begin
  if coalesce(cardinality(p_images), 0) > p_max then raise exception 'TOO_MANY_IMAGES'; end if;
  foreach x in array coalesce(p_images, '{}') loop
    if x is null then raise exception 'BAD_IMAGE'; end if;
    if x = any (coalesce(p_keep, '{}')) then continue; end if;
    if x !~ '^[0-9a-f-]{36}/[0-9]{1,2}\.jpg$'
       or not exists (select 1 from storage.objects o where o.bucket_id = p_bucket and o.name = x)
       or (p_bucket = 'posts' and exists (select 1 from public.posts q where x = any (q.images)))
    then raise exception 'BAD_IMAGE'; end if;
  end loop;
end $$;

-- ───────── ฟังก์ชันสำหรับคนทั่วไป ─────────
create or replace function public.list_posts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public._public_post(p) order by p.created_at desc), '[]'::jsonb)
  from (select * from public.posts where not hidden order by created_at desc limit 2000) p
$$;

create or replace function public.get_contact(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.posts;
begin
  perform public._limit('contact', 60, interval '1 hour');
  select * into r from public.posts where code = p_code and not hidden and status = 'open';
  if not found then raise exception 'NOT_FOUND'; end if;
  return jsonb_build_object('reporter', r.reporter, 'contact', r.contact);
end $$;

create or replace function public.new_upload_ticket(p_bucket text) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare t uuid;
begin
  perform public._limit('ticket', 40, interval '1 hour');
  insert into public.upload_tickets (bucket) values (p_bucket) returning id into t;
  return t;
end $$;

create or replace function public.can_upload(p_bucket text, p_name text) returns boolean
language sql volatile security definer set search_path = '' as $$
  select p_name ~ '^[0-9a-f-]{36}/[0-9]{1,2}(_t)?\.jpg$'
     and exists (select 1 from public.upload_tickets t
                 where t.id::text = split_part(p_name, '/', 1) and t.bucket = p_bucket
                   and t.created_at > now() - interval '1 hour')
     and (select count(*) from storage.objects o
          where o.bucket_id = p_bucket and o.name like split_part(p_name, '/', 1) || '/%') < 12
$$;

create or replace function public.create_post(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c text; k text; imgs text[]; h timestamptz;
begin
  perform public._limit('create', 20, interval '1 hour');
  if coalesce((p->>'consent')::boolean, false) is not true then raise exception 'NO_CONSENT'; end if;
  imgs := array(select jsonb_array_elements_text(coalesce(p->'images', '[]'::jsonb)));
  perform public._check_images('posts', imgs, 5);
  h := (p->>'happened_at')::timestamptz;
  if h > now() + interval '1 day' then raise exception 'BAD_TIME'; end if;
  c := public._new_code();
  k := encode(extensions.gen_random_bytes(18), 'hex');
  insert into public.posts (code, kind, category, title, description, species, color, marks, area, place, lat, lng,
                            happened_at, reporter, contact, images, token_hash, consent_at)
  values (c, p->>'kind', p->>'category', btrim(p->>'title'), btrim(coalesce(p->>'description','')), btrim(coalesce(p->>'species','')),
          btrim(coalesce(p->>'color','')), btrim(coalesce(p->>'marks','')), coalesce(p->>'area',''), btrim(p->>'place'),
          (p->>'lat')::double precision, (p->>'lng')::double precision, h, btrim(p->>'reporter'), btrim(p->>'contact'),
          imgs, public._hash(k), now());
  return jsonb_build_object('code', c, 'key', k);
end $$;

create or replace function public._owned(p_code text, p_key text) returns public.posts
language plpgsql volatile security definer set search_path = '' as $$
declare r public.posts;
begin
  select * into r from public.posts where code = p_code and token_hash is not null and token_hash = public._hash(coalesce(p_key, ''));
  if not found then raise exception 'BAD_KEY'; end if;
  return r;
end $$;

create or replace function public.owner_get(p_code text, p_key text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r public.posts;
begin
  r := public._owned(p_code, p_key);
  return to_jsonb(r) - 'token_hash' - 'id';
end $$;

create or replace function public._apply_edit(r public.posts, p jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare imgs text[];
begin
  imgs := array(select jsonb_array_elements_text(coalesce(p->'images', '[]'::jsonb)));
  perform public._check_images('posts', imgs, 5, r.images);
  if (p->>'happened_at')::timestamptz > now() + interval '1 day' then raise exception 'BAD_TIME'; end if;
  update public.posts set
    kind = p->>'kind', category = p->>'category', title = btrim(p->>'title'), description = btrim(coalesce(p->>'description','')),
    species = btrim(coalesce(p->>'species','')), color = btrim(coalesce(p->>'color','')), marks = btrim(coalesce(p->>'marks','')),
    area = coalesce(p->>'area',''), place = btrim(p->>'place'),
    lat = (p->>'lat')::double precision, lng = (p->>'lng')::double precision,
    happened_at = (p->>'happened_at')::timestamptz, reporter = btrim(p->>'reporter'), contact = btrim(p->>'contact'),
    images = imgs, updated_at = now()
  where id = r.id;
end $$;

create or replace function public.owner_update(p_code text, p_key text, p jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._apply_edit(public._owned(p_code, p_key), p);
end $$;

create or replace function public.owner_set_status(p_code text, p_key text, p_returned boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.posts;
begin
  r := public._owned(p_code, p_key);
  update public.posts set status = case when p_returned then 'returned' else 'open' end,
    closed_at = case when p_returned then now() end, closed_by = case when p_returned then 'owner' end, updated_at = now()
  where id = r.id;
end $$;

-- คนอื่นแจ้งปิด: ต้องแนบหลักฐาน และรอแอดมินอนุมัติ
create or replace function public.request_close(p_code text, p jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.posts; ev text[];
begin
  perform public._limit('close', 10, interval '1 hour');
  select * into r from public.posts where code = p_code and not hidden and status = 'open';
  if not found then raise exception 'NOT_FOUND'; end if;
  ev := array(select jsonb_array_elements_text(coalesce(p->'evidence', '[]'::jsonb)));
  if cardinality(ev) < 1 then raise exception 'NO_EVIDENCE'; end if;
  perform public._check_images('evidence', ev, 4);
  insert into public.close_requests (post_id, name, contact, detail, evidence)
  values (r.id, btrim(p->>'name'), btrim(p->>'contact'), btrim(p->>'detail'), ev);
end $$;

-- ───────── ฟังก์ชันสำหรับแอดมิน ─────────
create or replace function public._need_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if; end $$;

create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._need_admin();
  return jsonb_build_object(
    'posts', (select coalesce(jsonb_agg((to_jsonb(p) - 'token_hash') || jsonb_build_object('has_key', p.token_hash is not null) order by p.created_at desc), '[]') from public.posts p),
    'requests', (select coalesce(jsonb_agg(to_jsonb(q) || jsonb_build_object('code', p.code, 'title', p.title, 'kind', p.kind) order by q.created_at desc), '[]')
                 from public.close_requests q join public.posts p on p.id = q.post_id));
end $$;

create or replace function public.admin_decide(p_id uuid, p_approve boolean, p_note text default '') returns void
language plpgsql volatile security definer set search_path = '' as $$
declare q public.close_requests;
begin
  perform public._need_admin();
  update public.close_requests set status = case when p_approve then 'approved' else 'rejected' end,
    admin_note = coalesce(p_note, ''), decided_by = auth.uid(), decided_at = now()
  where id = p_id and status = 'pending' returning * into q;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_approve then
    update public.posts set status = 'returned', closed_at = now(), closed_by = 'helper', updated_at = now()
    where id = q.post_id and status = 'open';
  end if;
end $$;

create or replace function public.admin_set(p_code text, p_hidden boolean default null, p_status text default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._need_admin();
  update public.posts set hidden = coalesce(p_hidden, hidden), status = coalesce(p_status, status),
    closed_at = case when p_status = 'returned' then now() when p_status = 'open' then null else closed_at end,
    closed_by = case when p_status = 'returned' then 'admin' when p_status = 'open' then null else closed_by end,
    updated_at = now()
  where code = p_code;
  if not found then raise exception 'NOT_FOUND'; end if;
end $$;

create or replace function public.admin_update(p_code text, p jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r public.posts;
begin
  perform public._need_admin();
  select * into r from public.posts where code = p_code;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform public._apply_edit(r, p);
end $$;

-- ออกลิงก์แก้ไขใหม่ให้เจ้าของที่ทำลิงก์หาย (ลิงก์เก่าใช้ไม่ได้ทันที)
create or replace function public.admin_new_key(p_code text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare k text;
begin
  perform public._need_admin();
  k := encode(extensions.gen_random_bytes(18), 'hex');
  update public.posts set token_hash = public._hash(k) where code = p_code;
  if not found then raise exception 'NOT_FOUND'; end if;
  return k;
end $$;

create or replace function public.admin_delete(p_code text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._need_admin();
  delete from public.posts where code = p_code;
  if not found then raise exception 'NOT_FOUND'; end if;
end $$;

-- ───────── สิทธิ์เรียกฟังก์ชัน ─────────
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname as n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.proname in ('is_admin','_hash','_limit','_mask','_new_code','_public_post','_check_images','_owned','_apply_edit','_need_admin',
             'list_posts','get_contact','new_upload_ticket','can_upload','create_post','owner_get','owner_update','owner_set_status','request_close',
             'admin_overview','admin_decide','admin_set','admin_update','admin_new_key','admin_delete')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.n in ('list_posts','get_contact','new_upload_ticket','can_upload','create_post','owner_get','owner_update','owner_set_status','request_close') then
      execute format('grant execute on function %s to anon, authenticated', f.sig);
    elsif f.n like 'admin\_%' or f.n = 'is_admin' then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

-- ───────── ที่เก็บรูป ─────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('posts', 'posts', true, 1048576, array['image/jpeg']),
       ('evidence', 'evidence', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "lf upload with ticket" on storage.objects;
create policy "lf upload with ticket" on storage.objects for insert to anon, authenticated
  with check (bucket_id in ('posts','evidence') and public.can_upload(bucket_id, name));
drop policy if exists "lf admin read" on storage.objects;
create policy "lf admin read" on storage.objects for select to authenticated
  using (bucket_id in ('posts','evidence') and public.is_admin());
drop policy if exists "lf admin delete" on storage.objects;
create policy "lf admin delete" on storage.objects for delete to authenticated
  using (bucket_id in ('posts','evidence') and public.is_admin());
