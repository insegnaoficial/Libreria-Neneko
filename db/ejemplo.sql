-- Productos inventados para probar el panel en tu máquina.
--
-- NO son el catálogo real: los precios y los nombres son de mentira.
-- Están para que el panel tenga algo que mostrar antes de que exista
-- la cuenta de Cloudflare y la migración de verdad.
--
-- Se cargan con "npm run panel:base". Nunca se aplican con --remote.
--
-- Hay de las dos secciones y uno despublicado a propósito, para poder
-- ver cómo se marca lo que no sale en la página.

delete from productos;

insert into productos (id, seccion, categoria, nombre, precio, detalle, orden, activo) values
  ('ej-01','novedades','Impresiones y anillados','Fotocopiado B/N','$ 100 c/u','Desde una copia',0,1),
  ('ej-02','novedades','Impresiones y anillados','Impresión color A4','$ 300 c/u','Apuntes, láminas y fotos',1,1),
  ('ej-03','novedades','Impresiones y anillados','Anillado hasta 100 hj.','$ 1.000','Lo anillamos en el momento',2,1),
  ('ej-04','novedades','Útiles escolares y de oficina','Cuaderno A4 rayado','$ 3.000','Tapa dura',0,1),
  ('ej-05','novedades','Útiles escolares y de oficina','Lapicera Bic azul x3','$ 1.200',null,1,1),
  ('ej-06','novedades','Arte y manualidades','Témperas "Alba" x12',null,'Los colores de siempre',0,0),
  ('ej-07','novedades','Arte y manualidades','Set de pinceles x6','$ 2.400',null,1,1),
  ('ej-08','menu','Servicios','Plastificado A4','$ 800','Para que no se arruine',0,1),
  ('ej-09','menu','Servicios','Encuadernado','$ 2.500','Tapa dura o blanda',1,1);
