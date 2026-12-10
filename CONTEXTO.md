# Pesca del Día Manta: contexto para continuar

## Hackatón
- Supabase Builder Day, ciudad **Manta**, 10 dic 2026.
- Build de 90 min: **10:52 a 12:22 (UTC-5)**. Hay que entregar antes de las 12:22 en supabase.com/builderday/city/manta.
- Reglas: app real y funcional hecha con **Supabase**, **desplegada** (Vercel) con link, **repo público nuevo**, push frecuente (no todo al final). Una sola entrega, que no se puede editar (se puede borrar y reenviar antes del minuto 90, pero se pierden los votos).
- Votación: el público de Manta (10 votos cada uno, 1 punto por voto) y scouts (5 puntos por voto). El leaderboard es visible desde el minuto 60. El top 3 hace demo en el escenario.

## Idea
Marketplace en vivo de la pesca del día en Manta. Los pescaderos publican lo que llegó (especie, precio, unidad, cantidad, lugar, WhatsApp, foto) y la gente lo ve aparecer en tiempo real, filtra por especie y escribe por WhatsApp ("Lo quiero"). El botón "Se acabó" marca la captura como agotada. Arriba hay estadísticas: capturas disponibles, pescadores vendiendo y el atún más barato por libra.

## Stack y archivos
Carpeta: `C:\Users\Diego Velez\Documents\pesca-del-dia-manta`
- Next.js 15 (App Router, JS) + `@supabase/supabase-js`
- `app/page.js`: toda la UI (componente cliente): feed, formulario, Realtime con `postgres_changes` sobre `capturas`, subida de fotos a Storage.
- `app/layout.js`, `app/globals.css`: estilos (colores mar/arena/coral).
- `lib/supabase.js`: cliente con `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- `supabase/schema.sql`: tabla `capturas`, RLS abierta para la demo (select/insert/update públicos), Realtime, bucket público `fotos` y 4 datos de ejemplo.
- Compila bien con `next build`.

## Pasos pendientes
1. Crear el proyecto en Supabase. En SQL Editor, pegar y ejecutar `supabase/schema.sql`.
2. Crear `.env.local` con la URL y la anon key (Project Settings → API).
3. Ejecutar `npm install`, `git init`, `git add .`, `git commit -m "base"` y `gh repo create pesca-del-dia-manta --public --source=. --push`.
4. Probar con `npm run dev` en http://localhost:3000.
5. Importar el repo en Vercel con las 2 variables de entorno y desplegar.
6. Enviar el link en la página de Manta antes de las 12:22.

## Mejoras si sobra tiempo (en orden)
- Vista "pantalla grande" (/tv) para proyectar el feed en vivo durante la demo.
- Mapa de los puertos (Playita Mía, Los Esteros, etc.) con conteo por lugar.
- Auth anónimo de Supabase, para que solo el autor pueda marcar "Se acabó".
- Texto y metadatos para compartir (og:image) bonitos.
