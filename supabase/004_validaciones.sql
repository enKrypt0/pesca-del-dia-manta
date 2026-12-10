-- Pesca del Día Manta: listas cerradas y WhatsApp de Ecuador (correr después de 003_rate_limit.sql).
-- 003 ya limita precio, largos y URL de foto; esto agrega lo que el formulario ofrece como opciones fijas.
-- NOT VALID, como en 003: aplica a filas nuevas o editadas sin romper las viejas. Se puede correr varias veces.

alter table public.capturas drop constraint if exists capturas_especie_valida;
alter table public.capturas add constraint capturas_especie_valida check (especie in (
  'Atún aleta amarilla', 'Dorado', 'Pargo', 'Corvina', 'Picudo', 'Albacora',
  'Camarón', 'Concha', 'Langosta', 'Pulpo', 'Otro'
)) not valid;

alter table public.capturas drop constraint if exists capturas_lugar_valido;
alter table public.capturas add constraint capturas_lugar_valido check (lugar in (
  'Playita Mía', 'Los Esteros', 'Mercado Central', 'San Mateo', 'Jaramijó', 'Santa Marianita'
)) not valid;

alter table public.capturas drop constraint if exists capturas_unidad_valida;
alter table public.capturas add constraint capturas_unidad_valida
  check (unidad in ('lb', 'kg', 'unidad', 'docena')) not valid;

-- Celular de Ecuador en formato internacional: 593 + 9 dígitos que empiezan en 9.
alter table public.capturas drop constraint if exists capturas_whatsapp_ecuador;
alter table public.capturas add constraint capturas_whatsapp_ecuador
  check (whatsapp is null or whatsapp ~ '^5939[0-9]{8}$') not valid;
