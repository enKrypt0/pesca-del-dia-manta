-- Pesca del Día Manta: validaciones en la base (correr después de schema.sql; 002/003 en cualquier orden).
-- Mismas reglas que el formulario de app/page.js, pero aquí nadie se las salta llamando a la API directo.
-- Se puede correr varias veces.

alter table public.capturas drop constraint if exists capturas_especie_valida;
alter table public.capturas add constraint capturas_especie_valida check (especie in (
  'Atún aleta amarilla', 'Dorado', 'Pargo', 'Corvina', 'Picudo', 'Albacora',
  'Camarón', 'Concha', 'Langosta', 'Pulpo', 'Otro'
));

alter table public.capturas drop constraint if exists capturas_lugar_valido;
alter table public.capturas add constraint capturas_lugar_valido check (lugar in (
  'Playita Mía', 'Los Esteros', 'Mercado Central', 'San Mateo', 'Jaramijó', 'Santa Marianita'
));

alter table public.capturas drop constraint if exists capturas_unidad_valida;
alter table public.capturas add constraint capturas_unidad_valida check (unidad in ('lb', 'kg', 'unidad', 'docena'));

alter table public.capturas drop constraint if exists capturas_precio_valido;
alter table public.capturas add constraint capturas_precio_valido check (precio > 0);

alter table public.capturas drop constraint if exists capturas_vendedor_valido;
alter table public.capturas add constraint capturas_vendedor_valido check (char_length(btrim(vendedor)) between 1 and 60);

alter table public.capturas drop constraint if exists capturas_cantidad_valida;
alter table public.capturas add constraint capturas_cantidad_valida check (cantidad is null or char_length(cantidad) <= 40);

-- Celular de Ecuador en formato internacional: 593 + 9 dígitos que empiezan en 9.
alter table public.capturas drop constraint if exists capturas_whatsapp_valido;
alter table public.capturas add constraint capturas_whatsapp_valido check (whatsapp is null or whatsapp ~ '^5939[0-9]{8}$');

alter table public.capturas drop constraint if exists capturas_foto_valida;
alter table public.capturas add constraint capturas_foto_valida check (foto_url is null or (foto_url like 'https://%' and char_length(foto_url) <= 500));
