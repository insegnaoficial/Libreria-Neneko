-- ============================================================
-- Librería Neneko — esquema del catálogo (Cloudflare D1)
--
-- Se aplica con:
--   npx wrangler d1 execute neneko --remote --file=db/schema.sql
--
-- Es idempotente: volver a correrlo no rompe nada ni duplica datos.
--
-- Reemplaza a la planilla de Google Sheets como fuente de verdad de los
-- productos. El sitio público los lee a través del Worker; el panel de
-- la dueña los escribe por el mismo camino.
--
-- D1 es SQLite, no Postgres. Eso cambia tres cosas respecto de lo que
-- uno escribiría en un Supabase:
--
--   · No hay tipo uuid ni gen_random_uuid(). El id lo genera el Worker
--     con crypto.randomUUID() y acá es TEXT.
--   · No hay timestamptz. Las fechas van como TEXT en ISO-8601 UTC, que
--     ordena bien alfabéticamente y se parsea con new Date() sin ayuda.
--   · No hay RLS, y no hace falta: la base no la toca nunca el
--     navegador. El único que la consulta es el Worker, y la ruta de
--     administración la protege Cloudflare Access antes de llegar al
--     código. No hay clave pública que filtrar.
-- ============================================================


-- ============================================================
-- TABLA productos
--
-- Las columnas calcan el formato de 7 columnas que tenía la planilla
-- (Categoria | Subcategoria | Producto | Precio | Detalle | Imagen |
-- Keywords), así la migración es fiel y sin pérdida. Lo que se agrega
-- es lo que la planilla no podía dar: orden manual, despublicar sin
-- borrar, y saber cuándo se tocó cada cosa.
-- ============================================================
create table if not exists productos (
  id             text primary key,

  -- Las dos solapas que tenía el Sheet. El sitio arma el mercadito con
  -- 'novedades' y la carta de servicios con 'menu'.
  seccion        text not null default 'novedades',

  categoria      text not null,
  subcategoria   text,
  nombre         text not null,

  -- Texto, no número, a propósito. Los datos reales son "$ 100 c/u",
  -- "$ 1.000" y algunos vacíos: pasarlos a número obliga a inventar un
  -- campo "unidad" y a decidir qué significa un precio ausente. Como
  -- texto migra sin pérdida y la dueña escribe lo que quiere mostrar.
  -- Si algún día hace falta ordenar o validar por precio, se agrega una
  -- columna numérica al lado en vez de romper ésta.
  precio         text,

  detalle        text,

  -- URL completa de la imagen en R2. Durante la migración pueden quedar
  -- URLs viejas de Drive y el sitio las banca igual, porque solo mira
  -- que empiece con "http".
  imagen         text,

  keywords       text,

  -- Oferta. Son dos cosas distintas que la dueña vive como una sola:
  --   '2x1' / '3x2'  → no cambian el precio, sólo ponen el cartel.
  --   'rebaja'       → el precio bajó, y hace falta el anterior.
  -- Lista cerrada y no texto libre a propósito: escrito a mano terminan
  -- conviviendo "2x1", "2 X 1" y "2×1" en la misma grilla.
  oferta         text,

  -- Cuánto costaba antes, sólo cuando oferta = 'rebaja'. Texto como
  -- precio y por el mismo motivo, y normalizado por el mismo código.
  -- El porcentaje NO se guarda: se calcula de los dos precios cada vez
  -- que se dibuja. Guardado, una edición del precio lo dejaría mintiendo,
  -- y el cartel es lo primero que se lee.
  precio_antes   text,

  -- Orden manual dentro de cada categoría. Con la planilla el orden era
  -- el de las filas y moverlo era cortar y pegar.
  orden          integer not null default 0,

  -- Despublicar sin borrar. En la planilla había que sacar la fila y
  -- guardarla en otro lado para no perderla.
  -- SQLite no tiene boolean: 0 = oculto, 1 = publicado.
  activo         integer not null default 1,

  creado_en      text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  actualizado_en text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),

  -- Que la sección sea una de las dos conocidas: si el panel manda
  -- cualquier otra cosa, el producto no se muestra en ningún lado y
  -- desaparece en silencio. Mejor que falle acá.
  constraint productos_seccion_valida
    check (seccion in ('novedades', 'menu')),

  constraint productos_activo_booleano
    check (activo in (0, 1)),

  -- Un nombre vacío deja una tarjeta fantasma en la grilla.
  constraint productos_nombre_no_vacio
    check (length(trim(nombre)) > 0),

  constraint productos_categoria_no_vacia
    check (length(trim(categoria)) > 0),

  -- Si el panel manda una oferta que el sitio no sabe dibujar, el
  -- producto se queda sin cartel en silencio. Mejor que falle acá.
  constraint productos_oferta_valida
    check (oferta is null or oferta in ('2x1', '3x2', 'rebaja')),

  -- Un precio anterior sin rebaja es basura que vuelve a aparecer sola
  -- el día que alguien cambie la oferta de tipo.
  -- El coalesce no es adorno: sin él, con oferta en null la comparación
  -- da null, y SQLite sólo rechaza un CHECK cuando da false. Escrito
  -- como "oferta = 'rebaja'" el constraint existía y no frenaba nada.
  constraint productos_precio_antes_solo_con_rebaja
    check (precio_antes is null or coalesce(oferta, '') = 'rebaja')
);


-- El sitio siempre pide lo mismo: los publicados de una sección,
-- agrupados por categoría y en orden. Este índice cubre esa consulta.
create index if not exists productos_listado_idx
  on productos (seccion, categoria, orden)
  where activo = 1;


-- ============================================================
-- TABLA imagenes — las fotos de los productos
--
-- Las fotos viven acá y no en R2 por una razón de costo, no técnica:
-- R2 exige pasar por un checkout y dejar datos de pago para activarse,
-- aunque después no cobre. D1 no pide nada de eso, y el requisito del
-- proyecto es que no quede ningún medio de pago cargado.
--
-- Entran holgadas: D1 admite hasta 2 MB por fila y el panel rechaza
-- cualquier foto de más de 500 KB. En los 500 MB que da el plan gratis
-- por base entran más de mil fotos, contra un catálogo que tiene
-- decenas de productos.
--
-- Tabla aparte y no una columna en productos: un "select *" del
-- catálogo se traería todas las fotos en cada carga de la página.
-- ============================================================
create table if not exists imagenes (
  clave      text primary key,
  tipo       text not null,
  bytes      blob not null,
  creado_en  text not null default (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),

  constraint imagenes_tipo_conocido
    check (tipo in ('image/jpeg', 'image/png', 'image/webp'))
);



-- ============================================================
-- TABLA clics — cuántos tocaron WhatsApp
--
-- La única conversión que importa en el sitio es que alguien escriba
-- por WhatsApp, y hasta que existió esta tabla no había forma de saber
-- si pasaba. Se evaluó Cloudflare Web Analytics y no sirve: mide
-- visitas, no tiene eventos propios. Contarlo acá sale gratis, no
-- agrega dependencias y deja el número en el Resumen del panel, que es
-- donde la dueña ya mira.
--
-- Se guarda un día y un número, y nada más: ni IP, ni user-agent, ni
-- referrer, ni identificador de visitante, ni qué producto estaba
-- mirando. No hay nada que pueda identificar a una persona.
--
-- En una base que ya existe se agrega con db/migracion-clics.sql.
-- ============================================================
create table if not exists clics (
  -- El día en hora de Buenos Aires, no UTC. Con UTC el día cambiaría a
  -- las 21:00 local y los clics de la tarde caerían en el día
  -- siguiente, justo cuando el local está abierto. Argentina es UTC-3
  -- todo el año, así que alcanza con restar tres horas.
  dia    text primary key,

  cuenta integer not null default 0,

  constraint clics_cuenta_no_negativa check (cuenta >= 0)
);


-- ============================================================
-- actualizado_en se mantiene solo
--
-- Si dependiera de que el panel lo mande, cualquier edición hecha desde
-- otro lado (wrangler, un script de migración) dejaría la fecha
-- mintiendo.
--
-- El when evita el bucle infinito: sin él, el update del trigger
-- vuelve a dispararlo.
-- ============================================================
drop trigger if exists productos_actualizado_en;
create trigger productos_actualizado_en
  after update on productos
  for each row
  when old.actualizado_en = new.actualizado_en
begin
  update productos
     set actualizado_en = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
   where id = new.id;
end;

-- ============================================================
-- Lo que la gente busca y no está
--
-- Cuando alguien escribe algo en el buscador de la página y no
-- aparece nada, se anota acá. No es tráfico: es la lista de compras.
--
-- No se guarda quién, ni de dónde, ni a qué hora. El único dato de
-- tiempo es el día de la última vez, y está para poder olvidar lo
-- viejo. El análisis completo —qué puede hacer alguien que descubra
-- el endpoint, y qué no se puede evitar— está en
-- functions/api/busqueda.js.
--
-- En una base que ya existe se agrega con db/migracion-busquedas.sql.
-- ============================================================

create table if not exists busquedas (
  -- Ya normalizado por el Worker: minúsculas, sin acentos, recortado.
  texto text primary key,

  cuenta integer not null default 0,

  -- El día en hora de Buenos Aires, igual que en `clics` y por el
  -- mismo motivo: con UTC el día cambiaría a las 21:00 local, en plena
  -- franja de atención. Argentina no mueve el reloj, son tres horas
  -- fijas. Sirve para olvidar lo viejo, no para ubicar a nadie.
  visto_en text not null,

  constraint busquedas_cuenta_no_negativa check (cuenta >= 0),

  -- Menos de dos letras no es una búsqueda, es una tecla suelta. Más
  -- de cuarenta no es un producto, es otra cosa.
  constraint busquedas_texto_sensato check (length(texto) between 2 and 40)
);

-- La lista se pide ordenada por cuántas veces, y recortada a lo
-- reciente. Sin esto son dos barridas de tabla cada vez que abre el
-- Resumen.
create index if not exists busquedas_por_peso on busquedas (visto_en desc, cuenta desc);
