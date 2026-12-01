-- Kendali jarak jauh Jam Masjid: pairing TV <-> HP dengan PIN, sinkron pengaturan, dan MP3 adzan.
-- Semua tabel ada di skema `app` (tidak diekspos ke API). Akses hanya lewat fungsi RPC di skema
-- `public` yang SECURITY DEFINER dan dijaga: TV memakai (device id + secret acak), HP memakai
-- token kendali yang didapat setelah memasukkan PIN 6 digit (sekali pakai, berlaku 10 menit).

create schema if not exists app;
revoke all on schema app from public, anon, authenticated;

create table app.devices (
  id uuid primary key,
  secret_hash text not null,
  settings jsonb not null default '{}'::jsonb,
  settings_version integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table app.pairings (
  pin text primary key,
  device_id uuid not null references app.devices(id) on delete cascade,
  expires_at timestamptz not null
);
create table app.controllers (
  token_hash text primary key,
  device_id uuid not null references app.devices(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create table app.claim_failures (at timestamptz not null default now());
create table app.audio (
  device_id uuid not null references app.devices(id) on delete cascade,
  kind text not null check (kind in ('adzan', 'subuh')),
  version integer not null default 0,
  chunks integer not null default 0,
  size integer not null default 0,
  ready boolean not null default false,
  primary key (device_id, kind)
);
create table app.audio_chunks (
  device_id uuid not null,
  kind text not null,
  idx integer not null,
  data text not null,
  primary key (device_id, kind, idx),
  foreign key (device_id, kind) references app.audio (device_id, kind) on delete cascade
);
alter table app.devices enable row level security;
alter table app.pairings enable row level security;
alter table app.controllers enable row level security;
alter table app.claim_failures enable row level security;
alter table app.audio enable row level security;
alter table app.audio_chunks enable row level security;

-- ---------- fungsi internal ----------
create function app.h(t text) returns text language sql immutable set search_path = '' as $$
  select pg_catalog.encode(extensions.digest(t, 'sha256'), 'hex')
$$;

create function app.auth_tv(p_device uuid, p_secret text) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_secret is null or not exists (
    select 1 from app.devices where id = p_device and secret_hash = app.h(p_secret)
  ) then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
end $$;

create function app.auth_phone(p_token text) returns uuid
language plpgsql stable set search_path = '' as $$
declare v uuid;
begin
  select device_id into v from app.controllers
    where token_hash = app.h(coalesce(p_token, '')) and expires_at > pg_catalog.now();
  if v is null then raise exception 'unauthorized' using errcode = '28000'; end if;
  return v;
end $$;

create function app.info(p_device uuid) returns jsonb language sql stable set search_path = '' as $$
  select pg_catalog.jsonb_build_object(
    'settings', d.settings,
    'version', d.settings_version,
    'phones', (select pg_catalog.count(*) from app.controllers c
               where c.device_id = d.id and c.expires_at > pg_catalog.now()),
    'audio', coalesce((select pg_catalog.jsonb_object_agg(a.kind,
               pg_catalog.jsonb_build_object('version', a.version, 'size', a.size, 'chunks', a.chunks))
             from app.audio a where a.device_id = d.id and a.ready), '{}'::jsonb)
  ) from app.devices d where d.id = p_device
$$;

-- ---------- RPC untuk TV ----------
create function public.tv_hello(p_device uuid, p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_secret is null or pg_catalog.length(p_secret) < 24 then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  if not exists (select 1 from app.devices where id = p_device)
     and (select pg_catalog.count(*) from app.devices) < 2000 then
    insert into app.devices (id, secret_hash) values (p_device, app.h(p_secret)) on conflict (id) do nothing;
  end if;
  perform app.auth_tv(p_device, p_secret);
  delete from app.pairings where expires_at < pg_catalog.now();
  delete from app.controllers where expires_at < pg_catalog.now();
  return app.info(p_device);
end $$;

create function public.tv_save(p_device uuid, p_secret text, p_settings jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare v integer;
begin
  perform app.auth_tv(p_device, p_secret);
  if pg_catalog.length(p_settings::text) > 20000 then raise exception 'terlalu besar'; end if;
  update app.devices set settings = p_settings, settings_version = settings_version + 1,
    updated_at = pg_catalog.now() where id = p_device returning settings_version into v;
  return v;
end $$;

create function public.tv_new_pin(p_device uuid, p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_pin text; i integer := 0;
begin
  perform app.auth_tv(p_device, p_secret);
  delete from app.pairings where device_id = p_device or expires_at < pg_catalog.now();
  loop
    v_pin := pg_catalog.lpad(((pg_catalog.random() * 999999)::integer)::text, 6, '0');
    begin
      insert into app.pairings (pin, device_id, expires_at)
        values (v_pin, p_device, pg_catalog.now() + interval '10 minutes');
      exit;
    exception when unique_violation then
      i := i + 1;
      if i > 20 then raise exception 'gagal membuat PIN'; end if;
    end;
  end loop;
  return pg_catalog.jsonb_build_object('pin', v_pin, 'expires_in', 600);
end $$;

create function public.tv_disconnect_phones(p_device uuid, p_secret text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.auth_tv(p_device, p_secret);
  delete from app.controllers where device_id = p_device;
  delete from app.pairings where device_id = p_device;
end $$;

create function public.tv_audio_chunk(p_device uuid, p_secret text, p_kind text, p_version integer, p_idx integer)
returns text language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  perform app.auth_tv(p_device, p_secret);
  select c.data into v from app.audio_chunks c join app.audio a
    on a.device_id = c.device_id and a.kind = c.kind
    where c.device_id = p_device and c.kind = p_kind and c.idx = p_idx and a.ready and a.version = p_version;
  return v;
end $$;

-- ---------- RPC untuk HP ----------
create function public.phone_claim(p_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_dev uuid; v_token text;
begin
  delete from app.claim_failures where at < pg_catalog.now() - interval '10 minutes';
  if (select pg_catalog.count(*) from app.claim_failures where at > pg_catalog.now() - interval '1 minute') >= 15 then
    return pg_catalog.jsonb_build_object('error', 'terlalu_banyak');
  end if;
  select device_id into v_dev from app.pairings
    where pin = pg_catalog.btrim(coalesce(p_pin, '')) and expires_at > pg_catalog.now();
  if v_dev is null then
    insert into app.claim_failures default values;
    return pg_catalog.jsonb_build_object('error', 'pin_salah');
  end if;
  delete from app.pairings where device_id = v_dev;
  v_token := pg_catalog.encode(extensions.gen_random_bytes(24), 'hex');
  insert into app.controllers (token_hash, device_id, expires_at)
    values (app.h(v_token), v_dev, pg_catalog.now() + interval '60 days');
  return pg_catalog.jsonb_build_object('token', v_token, 'info', app.info(v_dev));
end $$;

create function public.phone_get(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return app.info(app.auth_phone(p_token));
end $$;

create function public.phone_save(p_token text, p_settings jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_dev uuid; v integer;
begin
  v_dev := app.auth_phone(p_token);
  if pg_catalog.length(p_settings::text) > 20000 then raise exception 'terlalu besar'; end if;
  update app.devices set settings = p_settings, settings_version = settings_version + 1,
    updated_at = pg_catalog.now() where id = v_dev returning settings_version into v;
  return v;
end $$;

create function public.phone_audio_begin(p_token text, p_kind text, p_chunks integer, p_size integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_dev uuid; v integer;
begin
  v_dev := app.auth_phone(p_token);
  if p_kind not in ('adzan', 'subuh') or p_chunks < 1 or p_chunks > 40 or p_size < 1 or p_size > 6000000 then
    raise exception 'parameter tidak valid';
  end if;
  insert into app.audio (device_id, kind, version, chunks, size, ready)
    values (v_dev, p_kind, 1, p_chunks, p_size, false)
  on conflict (device_id, kind) do update
    set version = app.audio.version + 1, chunks = excluded.chunks, size = excluded.size, ready = false
  returning version into v;
  delete from app.audio_chunks where device_id = v_dev and kind = p_kind;
  return v;
end $$;

create function public.phone_audio_chunk(p_token text, p_kind text, p_version integer, p_idx integer, p_data text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_dev uuid; a app.audio%rowtype;
begin
  v_dev := app.auth_phone(p_token);
  select * into a from app.audio where device_id = v_dev and kind = p_kind;
  if not found or a.version <> p_version or a.ready or p_idx < 0 or p_idx >= a.chunks
     or pg_catalog.length(p_data) > 400000 then
    raise exception 'unggahan tidak valid';
  end if;
  insert into app.audio_chunks (device_id, kind, idx, data) values (v_dev, p_kind, p_idx, p_data)
    on conflict (device_id, kind, idx) do update set data = excluded.data;
end $$;

create function public.phone_audio_finish(p_token text, p_kind text, p_version integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_dev uuid; a app.audio%rowtype; n integer;
begin
  v_dev := app.auth_phone(p_token);
  select * into a from app.audio where device_id = v_dev and kind = p_kind and version = p_version;
  if not found then return false; end if;
  select pg_catalog.count(*) into n from app.audio_chunks where device_id = v_dev and kind = p_kind;
  if n <> a.chunks then return false; end if;
  update app.audio set ready = true where device_id = v_dev and kind = p_kind;
  return true;
end $$;

create function public.phone_audio_delete(p_token text, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_dev uuid;
begin
  v_dev := app.auth_phone(p_token);
  delete from app.audio where device_id = v_dev and kind = p_kind;
end $$;

-- Hanya fungsi RPC yang boleh dipanggil dari internet.
revoke all on all functions in schema app from public, anon, authenticated;
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and (p.proname like 'tv\_%' or p.proname like 'phone\_%') loop
    execute format('revoke all on function %s from public', f.sig);
    execute format('grant execute on function %s to anon, authenticated', f.sig);
  end loop;
end $$;
