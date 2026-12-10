-- Pesca del Día Manta: rate limiting and abuse protection.
--
-- HOW TO RUN
--   1. Supabase dashboard > SQL Editor > New query.
--   2. Paste this whole file and click Run. It is idempotent: running it again is safe.
--   3. Works with or without 002_auth_roles.sql: limits key on auth.uid() (the JWT), not on a column.
--
-- LIMITS (only for API callers: roles anon / authenticated; SQL Editor and service_role are exempt)
--   Publish:          5/min and 30/hour per publisher (auth.uid(), else WhatsApp, else IP)
--                     30/min and 300/hour per IP (whole network, generous for shared Wi-Fi)
--   "Se acabó":       15/min and 100/hour per user (auth.uid(), else IP); only disponible true -> false
--   Photo uploads:    20/min and 200/hour per user/IP; images only, max 5 MB
--
-- ERRORS the client can detect
--   PT429 -> HTTP 429, Spanish message in `message` (rate limit hit)
--   PT403 -> HTTP 403, forbidden update (anything other than marking as sold out)
--   23514 -> check constraint; the constraint name tells which field (capturas_precio_rango, ...)

-- Private schema: not exposed by the Data API, so none of this is callable as RPC.
create schema if not exists limites;

create table if not exists limites.uso (
  clave text not null,
  creado timestamptz not null default now()
);
create index if not exists uso_clave_creado on limites.uso (clave, creado);
-- No policies: only the SECURITY DEFINER functions below (running as the table owner) touch it.
alter table limites.uso enable row level security;

-- Role of the API caller ('anon' / 'authenticated'), null in the SQL Editor.
create or replace function limites.rol_api() returns text
language sql stable set search_path = '' as $$
  select nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
$$;

-- Best-effort client IP from the request headers PostgREST/Storage expose.
create or replace function limites.ip_cliente() returns text
language sql stable set search_path = '' as $$
  select nullif(btrim(coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1))), '')
  from (select nullif(current_setting('request.headers', true), '')::json as h) s
$$;

-- Sliding-window counter: raises PT429 when `clave` hit its limit, otherwise records one use.
create or replace function limites.chequear(p_clave text, p_por_minuto int, p_por_hora int, p_accion text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  n_min int;
  n_hora int;
begin
  if p_clave is null then return; end if;
  perform pg_advisory_xact_lock(hashtext(p_clave)); -- serialize concurrent requests of the same key
  select count(*) filter (where creado > now() - interval '1 minute'), count(*)
    into n_min, n_hora
    from limites.uso
   where clave = p_clave and creado > now() - interval '1 hour';
  if n_hora >= p_por_hora then
    raise exception using errcode = 'PT429',
      message = format('Llegaste al límite por hora para %s. Intenta más tarde.', p_accion);
  end if;
  if n_min >= p_por_minuto then
    raise exception using errcode = 'PT429',
      message = format('Vas muy rápido: espera un minuto antes de %s otra vez.', p_accion);
  end if;
  insert into limites.uso (clave) values (p_clave);
  delete from limites.uso where creado < now() - interval '1 hour';
end $$;

-- ---------------------------------------------------------------- capturas: INSERT
create or replace function limites.capturas_insertar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ip text := limites.ip_cliente();
begin
  -- Normalize so "+593 99 123 4567" is accepted as 593991234567.
  new.whatsapp := nullif(regexp_replace(coalesce(new.whatsapp, ''), '\D', '', 'g'), '');
  new.especie  := btrim(new.especie);
  new.vendedor := btrim(new.vendedor);
  new.lugar    := btrim(new.lugar);
  new.cantidad := nullif(btrim(new.cantidad), '');

  if coalesce(limites.rol_api(), '') not in ('anon', 'authenticated') then
    return new; -- SQL Editor / service_role
  end if;

  -- Clients cannot backdate, future-date or pre-sell a post.
  new.created_at := now();
  new.disponible := true;

  perform limites.chequear(
    'pub:' || coalesce('uid:' || auth.uid()::text, 'wa:' || new.whatsapp, 'ip:' || ip, 'anon'),
    5, 30, 'publicar');
  perform limites.chequear('pubred:' || ip, 30, 300, 'publicar');
  return new;
end $$;

-- ---------------------------------------------------------------- capturas: UPDATE
create or replace function limites.capturas_actualizar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(limites.rol_api(), '') not in ('anon', 'authenticated') then
    return new;
  end if;
  -- Repeated "Se acabó" on an already sold-out row: skip silently (no write, no Realtime event).
  if to_jsonb(new) = to_jsonb(old) then
    return null;
  end if;
  -- The only allowed change is disponible true -> false; every other column must stay equal
  -- (covers columns added later, e.g. user_id).
  if not (old.disponible and not new.disponible)
     or (to_jsonb(new) - 'disponible') <> (to_jsonb(old) - 'disponible') then
    raise exception using errcode = 'PT403',
      message = 'Solo se puede marcar una captura como agotada.';
  end if;
  perform limites.chequear(
    'ago:' || coalesce('uid:' || auth.uid()::text, 'ip:' || limites.ip_cliente(), 'anon'),
    15, 100, 'marcar como agotado');
  return new;
end $$;

-- ---------------------------------------------------------------- existing data cleanup
-- Bring old rows in line with the new constraints (runs as postgres, so triggers let it through).
update public.capturas
   set whatsapp = case when regexp_replace(whatsapp, '\D', '', 'g') ~ '^[0-9]{10,15}$'
                       then regexp_replace(whatsapp, '\D', '', 'g') end
 where whatsapp is not null and whatsapp !~ '^[0-9]{10,15}$';

update public.capturas
   set especie  = left(btrim(especie), 40),
       vendedor = left(btrim(vendedor), 60),
       lugar    = left(btrim(lugar), 60),
       unidad   = left(btrim(unidad), 15),
       cantidad = left(nullif(btrim(cantidad), ''), 40)
 where char_length(especie) > 40 or char_length(vendedor) > 60 or char_length(lugar) > 60
    or char_length(unidad) > 15 or char_length(cantidad) > 40;

-- ---------------------------------------------------------------- validation constraints
-- NOT VALID: enforced for every new or updated row, without failing on legacy rows.
alter table public.capturas drop constraint if exists capturas_precio_rango;
alter table public.capturas add constraint capturas_precio_rango
  check (precio > 0 and precio < 1000) not valid;

alter table public.capturas drop constraint if exists capturas_especie_largo;
alter table public.capturas add constraint capturas_especie_largo
  check (char_length(especie) between 1 and 40) not valid;

alter table public.capturas drop constraint if exists capturas_vendedor_largo;
alter table public.capturas add constraint capturas_vendedor_largo
  check (char_length(vendedor) between 1 and 60) not valid;

alter table public.capturas drop constraint if exists capturas_lugar_largo;
alter table public.capturas add constraint capturas_lugar_largo
  check (char_length(lugar) between 1 and 60) not valid;

alter table public.capturas drop constraint if exists capturas_unidad_largo;
alter table public.capturas add constraint capturas_unidad_largo
  check (char_length(unidad) between 1 and 15) not valid;

alter table public.capturas drop constraint if exists capturas_cantidad_largo;
alter table public.capturas add constraint capturas_cantidad_largo
  check (cantidad is null or char_length(cantidad) <= 40) not valid;

alter table public.capturas drop constraint if exists capturas_whatsapp_formato;
alter table public.capturas add constraint capturas_whatsapp_formato
  check (whatsapp is null or whatsapp ~ '^[0-9]{10,15}$') not valid;

-- Photos must come from a Supabase Storage "fotos" bucket, not an arbitrary URL.
alter table public.capturas drop constraint if exists capturas_foto_url;
alter table public.capturas add constraint capturas_foto_url
  check (foto_url is null or (char_length(foto_url) <= 500
         and foto_url ~ '^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/fotos/')) not valid;

-- ---------------------------------------------------------------- triggers
-- The leading "_" makes these fire before lowercase-named triggers (e.g. an updated_at trigger),
-- so the update guard compares the row exactly as the client sent it.
drop trigger if exists "_limite_insertar" on public.capturas;
create trigger "_limite_insertar" before insert on public.capturas
  for each row execute function limites.capturas_insertar();

drop trigger if exists "_limite_actualizar" on public.capturas;
create trigger "_limite_actualizar" before update on public.capturas
  for each row execute function limites.capturas_actualizar();

-- ---------------------------------------------------------------- storage bucket "fotos"
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Called from the upload policy below, so the uploading role needs to reach it.
create or replace function limites.subir_foto() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  quien text := coalesce('uid:' || auth.uid()::text, 'ip:' || limites.ip_cliente());
begin
  if quien is null then
    -- No user and no IP header: one shared bucket for all anonymous uploads, so it is wider.
    perform limites.chequear('foto:anon', 60, 600, 'subir fotos');
  else
    perform limites.chequear('foto:' || quien, 20, 200, 'subir fotos');
  end if;
  return true;
end $$;

revoke all on function limites.chequear(text, int, int, text) from public;
revoke all on function limites.subir_foto() from public;
grant usage on schema limites to anon, authenticated;
grant execute on function limites.subir_foto() to anon, authenticated;

drop policy if exists "subir fotos" on storage.objects;
-- CASE guarantees the counter only runs for this bucket (AND has no evaluation order).
create policy "subir fotos" on storage.objects for insert
  with check (case when bucket_id = 'fotos' then limites.subir_foto() else false end);
