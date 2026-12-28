-- ============================================================
-- Librería Neneko — agrega las ofertas al catálogo
--
-- Se aplica una sola vez, con:
--   npx wrangler d1 execute neneko --remote --file=db/migracion-ofertas.sql
--
-- OJO: esto NO es idempotente, al revés que db/schema.sql. SQLite no
-- tiene "add column if not exists", así que si se corre dos veces la
-- segunda falla con "duplicate column name: oferta" y no hace nada.
-- Esa falla es inofensiva: no toca ningún dato.
--
-- Las dos columnas nacen en null, así que todos los productos que ya
-- están quedan sin oferta, que es exactamente lo que son hoy.
--
-- Los CHECK van en el ALTER y no sólo en el Worker porque el día que
-- alguien escriba con wrangler a mano, el Worker no está en el medio.
-- SQLite los acepta en "add column" (probado); lo único que no acepta
-- ahí son PRIMARY KEY y UNIQUE.
-- ============================================================

alter table productos add column oferta text
  check (oferta is null or oferta in ('2x1', '3x2', 'rebaja'));

alter table productos add column precio_antes text
  check (precio_antes is null or coalesce(oferta, '') = 'rebaja');
