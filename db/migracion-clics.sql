-- ============================================================
-- Librería Neneko — contador de clics a WhatsApp
--
-- Se aplica con:
--   npx wrangler d1 execute neneko --remote --file=db/migracion-clics.sql
--
-- Es idempotente, al revés que db/migracion-ofertas.sql: ésa agrega
-- columnas y SQLite no tiene "add column if not exists", así que una
-- segunda corrida falla. Acá se crea una tabla y sí existe el "if not
-- exists", así que volver a correrla no hace nada.
--
-- Para qué existe
--
-- La única conversión que importa en este sitio es que alguien escriba
-- por WhatsApp, y hasta ahora no había forma de saber si pasaba. Se
-- evaluó Cloudflare Web Analytics y no sirve para esto: mide visitas y
-- tiempos de carga, y no tiene eventos propios. La alternativa de
-- Cloudflare que sí los tiene es Zaraz, que es un gestor de etiquetas
-- entero para contar un clic.
--
-- Contarlo en la base propia sale gratis, no agrega ninguna
-- dependencia, y sobre todo deja el número donde la dueña ya mira: en
-- el Resumen del panel, al lado de "Sin precio". Un panel de analítica
-- que no abre nunca no le sirve a nadie.
--
-- Qué NO se guarda
--
-- Ni IP, ni user-agent, ni referrer, ni identificador de visitante, ni
-- qué producto estaba mirando. Sólo un día y un número. No hay nada
-- que pueda identificar a una persona, así que no hay nada que
-- proteger, que anonimizar ni que declarar.
-- ============================================================

create table if not exists clics (
  -- El día en hora de Buenos Aires, no UTC. Con UTC el día cambiaría a
  -- las 21:00 local y los clics de la tarde caerían en el día
  -- siguiente, justo en la franja en que la librería está abierta.
  -- Argentina es UTC-3 todo el año y no mueve el reloj en verano, así
  -- que alcanza con restar tres horas: no hace falta una tabla de
  -- husos ni una biblioteca.
  dia    text primary key,

  cuenta integer not null default 0,

  constraint clics_cuenta_no_negativa check (cuenta >= 0)
);
