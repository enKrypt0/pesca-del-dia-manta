-- Pesca del Día Manta · 002: registro, login y roles
--
-- CÓMO CORRERLO
--   1. Supabase > SQL Editor > New query.
--   2. Pegar TODO este archivo y pulsar Run. Es idempotente: se puede correr más de una vez.
--   3. (Recomendado para la demo) Authentication > Sign In / Providers > Email:
--      desactivar "Confirm email" para que el registro inicie sesión al instante.
--      Si se deja activo, el usuario debe confirmar su correo antes de entrar.
--   4. Para crear un admin: registrarse en la app y luego correr
--        update public.profiles set rol = 'admin' where id = (select id from auth.users where email = 'TU_CORREO');
--
-- Requiere haber corrido antes schema.sql. Las 4 capturas de ejemplo quedan con user_id null:
-- se siguen viendo, y solo un admin puede marcarlas como agotadas.

-- 1. Perfiles ----------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null default '',
  whatsapp text,
  rol text not null default 'comprador' check (rol in ('pescador', 'comprador', 'admin')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Rol del usuario actual. security definer para que las políticas lo consulten sin recursión de RLS.
create or replace function public.rol_actual()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select rol from public.profiles where id = auth.uid()
$$;

drop policy if exists "ver mi perfil" on public.profiles;
create policy "ver mi perfil" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.rol_actual()) = 'admin');
-- Sin políticas de insert/update: el perfil lo crea el trigger y el rol solo se cambia desde el SQL Editor.

-- 2. Crear el perfil al registrarse ------------------------------------------
-- El rol viene de los metadatos del signUp; cualquier valor que no sea 'pescador' queda como 'comprador'
-- (nadie puede registrarse como admin).
create or replace function public.crear_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, nombre, whatsapp, rol)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nombre', ''),
    nullif(new.raw_user_meta_data ->> 'whatsapp', ''),
    case when new.raw_user_meta_data ->> 'rol' = 'pescador' then 'pescador' else 'comprador' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists al_registrarse on auth.users;
create trigger al_registrarse
  after insert on auth.users
  for each row execute function public.crear_perfil();

-- Usuarios que ya existían antes de esta migración
insert into public.profiles (id, nombre, whatsapp, rol)
select u.id,
       coalesce(u.raw_user_meta_data ->> 'nombre', ''),
       nullif(u.raw_user_meta_data ->> 'whatsapp', ''),
       case when u.raw_user_meta_data ->> 'rol' = 'pescador' then 'pescador' else 'comprador' end
from auth.users u
on conflict (id) do nothing;

-- 3. Dueño de cada captura ---------------------------------------------------
alter table public.capturas
  add column if not exists user_id uuid references auth.users (id) on delete set null;
alter table public.capturas alter column user_id set default auth.uid();
create index if not exists capturas_user_id_idx on public.capturas (user_id);

-- 4. RLS de capturas: reemplaza las políticas abiertas de la demo ------------
drop policy if exists "leer capturas" on public.capturas;
drop policy if exists "publicar capturas" on public.capturas;
drop policy if exists "marcar agotado" on public.capturas;
drop policy if exists "pescador publica" on public.capturas;
drop policy if exists "dueño o admin actualiza" on public.capturas;

create policy "leer capturas" on public.capturas for select using (true);

create policy "pescador publica" on public.capturas for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.rol_actual()) = 'pescador');

create policy "dueño o admin actualiza" on public.capturas for update to authenticated
  using (user_id = (select auth.uid()) or (select public.rol_actual()) = 'admin')
  with check (user_id = (select auth.uid()) or (select public.rol_actual()) = 'admin');

-- 5. Storage: solo pescadores autenticados suben fotos -----------------------
drop policy if exists "subir fotos" on storage.objects;
drop policy if exists "pescador sube fotos" on storage.objects;
create policy "pescador sube fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (select public.rol_actual()) = 'pescador');
-- "ver fotos" (lectura pública) se mantiene de schema.sql.
