-- Pesca del Día Manta: pegar en Supabase > SQL Editor > Run
-- Después correr 002_auth_roles.sql (login, roles y RLS que reemplaza las políticas abiertas de abajo).

create table if not exists public.capturas (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  especie text not null,
  precio numeric(8,2) not null check (precio >= 0),
  unidad text not null default 'lb',
  cantidad text,
  vendedor text not null,
  lugar text not null,
  whatsapp text,
  foto_url text,
  disponible boolean not null default true
);

alter table public.capturas enable row level security;

-- Demo de hackatón: lectura pública, publicar y marcar agotado sin login
create policy "leer capturas" on public.capturas for select using (true);
create policy "publicar capturas" on public.capturas for insert with check (true);
create policy "marcar agotado" on public.capturas for update using (true) with check (true);

-- Realtime
alter publication supabase_realtime add table public.capturas;

-- Bucket público para fotos
insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', true)
on conflict (id) do nothing;

create policy "subir fotos" on storage.objects for insert with check (bucket_id = 'fotos');
create policy "ver fotos" on storage.objects for select using (bucket_id = 'fotos');

-- Datos de ejemplo
insert into public.capturas (especie, precio, unidad, cantidad, vendedor, lugar, whatsapp) values
('Atún aleta amarilla', 2.50, 'lb', '80 lb', 'Don Pepe', 'Playita Mía', '593999999999'),
('Dorado', 3.00, 'lb', '40 lb', 'La Flaca', 'Playita Mía', '593999999999'),
('Pargo', 3.50, 'lb', '25 lb', 'Ramón', 'Los Esteros', '593999999999'),
('Camarón', 4.00, 'lb', '15 lb', 'Mariscos Doña Rosa', 'Mercado Central', '593999999999');
