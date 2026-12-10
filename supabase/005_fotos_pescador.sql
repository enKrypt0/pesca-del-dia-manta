-- Pesca del Día Manta · 005: subir fotos = solo pescadores + límite de velocidad
--
-- CÓMO CORRERLO
--   Supabase > SQL Editor > New query > pegar todo > Run. Idempotente.
--   Requiere haber corrido 002_auth_roles.sql y 003_rate_limit.sql (en cualquier orden).
--
-- POR QUÉ
--   002 crea "pescador sube fotos" y 003 recrea "subir fotos" (abierta, solo con límite).
--   Las políticas permissive se combinan con OR, así que con ambas cualquiera podía subir.
--   Esta deja una sola política que exige las dos cosas.

drop policy if exists "subir fotos" on storage.objects;
drop policy if exists "pescador sube fotos" on storage.objects;

-- CASE fija el orden: el contador de 003 solo corre para pescadores en el bucket fotos.
create policy "subir fotos" on storage.objects for insert to authenticated
  with check (
    case
      when bucket_id = 'fotos' and (select public.rol_actual()) = 'pescador' then limites.subir_foto()
      else false
    end
  );
