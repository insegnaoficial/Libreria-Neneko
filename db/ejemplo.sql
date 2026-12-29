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

insert into productos (id, seccion, categoria, subcategoria, nombre, precio, detalle, orden, activo) values
  -- Los servicios llevan subgrupo: es lo que separa "Blanco y negro" de
  -- "Color" en la pantalla de precios, y donde van a entrar los tamaños
  -- de hoja el día que se agreguen.
  ('ej-01','novedades','Servicios','Blanco y negro','Fotocopia A4','$ 100 c/u','Desde una copia',0,1),
  ('ej-02','novedades','Servicios','Color','Impresión A4','$ 300 c/u','Apuntes, láminas y fotos',1,1),
  ('ej-04','novedades','Útiles escolares y de oficina',null,'Cuaderno A4 rayado','$ 3.000','Tapa dura',0,1),
  ('ej-05','novedades','Útiles escolares y de oficina',null,'Lapicera Bic azul x3','$ 1.200',null,1,1),
  ('ej-06','novedades','Arte y manualidades',null,'Témperas "Alba" x12',null,'Los colores de siempre',0,0),
  ('ej-07','novedades','Arte y manualidades',null,'Set de pinceles x6','$ 2.400',null,1,1),
  ('ej-08','menu','Útiles escolares y de oficina',null,'Resma A4 500 hojas','$ 8.900',null,2,1),
  ('ej-09','menu','Arte y manualidades',null,'Block El Nene A4',null,'Sin precio cargado',1,1);
