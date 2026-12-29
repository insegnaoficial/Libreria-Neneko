-- ============================================================
-- Base local con la FORMA del catálogo real.
--
-- Los nombres salen del catálogo publicado; los precios y las fotos no
-- son dato sensible, pero igual esto NO es la base de la dueña: es una
-- copia de la forma, para poder mirar el panel con algo parecido a lo
-- que ella ve.
--
-- Para qué: `db/ejemplo.sql` tiene nueve productos y con nueve el panel
-- se ve casi vacío. Varios problemas de proporción y densidad sólo
-- aparecen con los cuatro grupos, los quince subgrupos, los nombres de
-- hasta 34 caracteres y los 54 sin terminar. Una revisión de diseño
-- hecha sobre la base chica no sirve: se midió eso y se pasaron por
-- alto filas infladas, botones partidos y filtros que contaban mal.
--
-- Se carga con:  npm run panel:base grande
-- Nunca se aplica con --remote.
-- ============================================================

delete from productos;

insert into productos (id, seccion, categoria, subcategoria, nombre, precio, detalle, orden, activo) values
  ('ej-001', 'novedades', 'Servicios', 'Blanco y negro', 'Fotocopia A4', '$ 100 c/u', null, 0, 1),
  ('ej-002', 'novedades', 'Servicios', 'Blanco y negro', 'Fotocopia A3', '$ 180 c/u', null, 1, 1),
  ('ej-003', 'novedades', 'Servicios', 'Color', 'Impresión A4', '$ 300 c/u', null, 2, 1),
  -- Las ofertas NO viven en un grupo llamado "Ofertas": viven en su
  -- grupo de siempre, con la columna oferta puesta, igual que en
  -- producción. El grupo no se toca justamente para que el día que la
  -- oferta se termine el producto vuelva solo a su estante. Tenerlas
  -- acá en un grupo propio mostraba una pantalla que no existe.
  ('ej-005', 'menu', 'Librería Escolar', 'Escritura', 'Cuaderno A4 Rayado', '$ 2.000', null, 0, 1),
  ('ej-006', 'menu', 'Librería Escolar', 'Carpetas', 'Carpeta N°3', '$ 1.875', null, 1, 1),
  ('ej-007', 'menu', 'Librería Escolar', 'Papelería', 'Block de Notas', '$ 4.300', null, 2, 1),
  ('ej-008', 'menu', 'Librería Escolar', 'Papelería', 'Cartuchera', '$ 4.200', null, 3, 1),
  ('ej-009', 'menu', 'Librería Artística', 'Pinturas y Tintas', 'Acrílicos Plantec', null, null, 0, 1),
  ('ej-010', 'menu', 'Librería Artística', 'Pinturas y Tintas', 'Acuarelas Giotto x24', null, null, 1, 1),
  ('ej-011', 'menu', 'Librería Artística', 'Pinturas y Tintas', 'Pintura para Tela Delarte', null, null, 2, 1),
  ('ej-012', 'menu', 'Librería Artística', 'Pinturas y Tintas', 'Óleo Pastel Trabi x12', null, null, 3, 1),
  ('ej-013', 'menu', 'Librería Artística', 'Herramientas y Accesorios', 'Pincel Escolar Redondo', null, null, 4, 1),
  ('ej-014', 'menu', 'Librería Artística', 'Herramientas y Accesorios', 'Pincel Escolar Chato', null, null, 5, 1),
  ('ej-015', 'menu', 'Librería Artística', 'Herramientas y Accesorios', 'Pincel Pelo Pony Chato Plantec', null, null, 6, 1),
  ('ej-016', 'menu', 'Librería Artística', 'Herramientas y Accesorios', 'Pincel Sintético Chato Plantec', null, null, 7, 1),
  ('ej-017', 'menu', 'Librería Artística', 'Dibujo y Papel', 'Block Dibujo Plantec A4 40 hojas', null, null, 8, 1),
  ('ej-018', 'menu', 'Librería Artística', 'Dibujo y Papel', 'Marcador Acrílico Pastel Kiruki', null, null, 9, 1),
  ('ej-019', 'menu', 'Librería Artística', 'Dibujo y Papel', 'Lápices Color Faber-Castell 12 + 3', null, null, 10, 1),
  ('ej-020', 'menu', 'Librería Artística', 'Dibujo y Papel', 'Giotto Colors 3.0', null, null, 11, 1),
  ('ej-021', 'menu', 'Librería Artística', 'Manualidades y Maquetería', 'Varillas de Pino Redondas', null, null, 12, 1),
  ('ej-022', 'menu', 'Librería Artística', 'Manualidades y Maquetería', 'Varillas de Pino Chatas', null, null, 13, 1),
  ('ej-023', 'menu', 'Librería Artística', 'Manualidades y Maquetería', 'Cartón Gris 70x1 de 1mm', null, null, 14, 1),
  ('ej-024', 'menu', 'Librería Artística', 'Manualidades y Maquetería', 'Cartón Gris 70x1 de 2mm', null, null, 15, 1),
  ('ej-025', 'menu', 'Librería Escolar', 'Escritura', 'Bic Opaca', null, '¡Disponibles en todos los colores!', 0, 1),
  ('ej-026', 'menu', 'Librería Escolar', 'Escritura', 'Bic Cristal', null, '¡Disponibles en todos los colores!', 1, 1),
  ('ej-027', 'menu', 'Librería Escolar', 'Escritura', 'Simball City', null, '¡Disponibles en todos los colores!', 2, 1),
  ('ej-028', 'menu', 'Librería Escolar', 'Escritura', 'Consul Trío', null, '¡Disponibles en todos los colores!', 3, 1),
  ('ej-029', 'menu', 'Librería Escolar', 'Papelería', 'Cuaderno A4 AVON', null, '¡Rayado o Cuadriculado!', 4, 1),
  ('ej-030', 'menu', 'Librería Escolar', 'Papelería', 'Cuaderno A4 Tapa Dura', null, '¡Rayado o Cuadriculado!', 5, 1),
  ('ej-031', 'menu', 'Librería Escolar', 'Papelería', 'Repuesto Hojas A4 Autor', null, '500 hojas ¡Rayadas o Cuadriculadas!', 6, 1),
  ('ej-032', 'menu', 'Librería Escolar', 'Papelería', 'Repuesto Hojas A4 Rivadavia', null, '98 hojas ¡Rayadas o Cuadriculadas!', 7, 1),
  ('ej-033', 'menu', 'Librería Escolar', 'Carpetas', 'Carpeta N3 Tapa Vinilo', null, null, 8, 1),
  ('ej-034', 'menu', 'Librería Escolar', 'Carpetas', 'Carpeta N4 Tapa Vinilo', null, null, 9, 1),
  ('ej-035', 'menu', 'Librería Escolar', 'Carpetas', 'Carpeta Bibliorato A4', null, null, 10, 1),
  ('ej-036', 'menu', 'Librería Escolar', 'Carpetas', 'Carpeta Bibliorato Oficio', null, null, 11, 1),
  ('ej-037', 'menu', 'Librería Escolar', 'Cartucheras', 'Cartuchera Canopla 1 Piso', null, null, 12, 1),
  ('ej-038', 'menu', 'Librería Escolar', 'Cartucheras', 'Cartuchera Canopla 2 Piso', null, null, 13, 1),
  ('ej-039', 'menu', 'Librería Escolar', 'Cartucheras', 'Cartuchera Canopla 3 Piso', null, null, 14, 1),
  ('ej-040', 'menu', 'Librería Escolar', 'Cartucheras', 'Cartuchera Canopla Tubo', null, null, 15, 1),
  ('ej-041', 'menu', 'Librería Escolar', null, '1', null, null, 1, 0),
  ('ej-042', 'menu', 'Librería Escolar', null, '2', null, null, 2, 0),
  ('ej-043', 'menu', 'Librería Escolar', null, '3', null, null, 3, 0),
  ('ej-044', 'menu', 'Librería Escolar', null, '4', null, null, 4, 0),
  ('ej-045', 'menu', 'Librería Escolar', null, '5', null, null, 5, 0),
  ('ej-046', 'menu', 'Librería Escolar', null, '6', null, null, 6, 0),
  ('ej-047', 'menu', 'Librería Escolar', null, '7', null, null, 7, 0),
  ('ej-048', 'menu', 'Librería Escolar', null, '8', null, null, 8, 0),
  ('ej-049', 'menu', 'Librería Escolar', null, '9', null, null, 9, 0),
  ('ej-050', 'menu', 'Librería Escolar', null, '10', null, null, 10, 0),
  ('ej-051', 'menu', 'Librería Escolar', null, '11', null, null, 11, 0),
  ('ej-052', 'menu', 'Librería Escolar', null, '12', null, null, 12, 0),
  ('ej-053', 'menu', 'Librería Escolar', null, '13', null, null, 13, 0),
  ('ej-054', 'menu', 'Librería Escolar', null, '14', null, null, 14, 0),
  ('ej-055', 'menu', 'Librería Escolar', null, '15', null, null, 15, 0),
  ('ej-056', 'menu', 'Librería Escolar', null, '16', null, null, 16, 0),
  ('ej-057', 'menu', 'Librería Escolar', null, '17', null, null, 17, 0),
  ('ej-058', 'menu', 'Librería Escolar', null, '18', null, null, 18, 0),
  ('ej-059', 'menu', 'Librería Escolar', null, '19', null, null, 19, 0),
  ('ej-060', 'menu', 'Librería Escolar', null, '20', null, null, 20, 0),
  ('ej-061', 'menu', 'Librería Escolar', null, '21', null, null, 21, 0),
  ('ej-062', 'menu', 'Librería Escolar', null, '22', null, null, 22, 0),
  ('ej-063', 'menu', 'Librería Escolar', null, '23', null, null, 23, 0),
  ('ej-064', 'menu', 'Librería Escolar', null, '24', null, null, 24, 0),
  ('ej-065', 'menu', 'Librería Escolar', null, '25', null, null, 25, 0),
  ('ej-066', 'menu', 'Librería Escolar', null, '26', null, null, 26, 0),
  ('ej-067', 'menu', 'Librería Escolar', null, '27', null, null, 27, 0),
  ('ej-068', 'menu', 'Librería Escolar', null, '28', null, null, 28, 0),
  ('ej-069', 'menu', 'Librería Escolar', null, '29', null, null, 29, 0),
  ('ej-070', 'menu', 'Librería Escolar', null, '30', null, null, 30, 0),
  ('ej-071', 'menu', 'Librería Escolar', null, '31', null, null, 31, 0),
  ('ej-072', 'menu', 'Librería Escolar', null, '32', null, null, 32, 0),
  ('ej-073', 'menu', 'Librería Escolar', null, '33', null, null, 33, 0),
  ('ej-074', 'menu', 'Librería Escolar', null, '34', null, null, 34, 0),
  ('ej-075', 'menu', 'Librería Escolar', null, '35', null, null, 35, 0),
  ('ej-076', 'menu', 'Librería Escolar', null, '36', null, null, 36, 0),
  ('ej-077', 'menu', 'Librería Escolar', null, '37', null, null, 37, 0),
  ('ej-078', 'menu', 'Librería Escolar', null, '38', null, null, 38, 0),
  ('ej-079', 'menu', 'Librería Escolar', null, '39', null, null, 39, 0),
  ('ej-080', 'menu', 'Librería Escolar', null, '40', null, null, 40, 0),
  ('ej-081', 'menu', 'Librería Escolar', null, '41', null, null, 41, 0),
  ('ej-082', 'menu', 'Librería Escolar', null, '42', null, null, 42, 0),
  ('ej-083', 'menu', 'Librería Escolar', null, '43', null, null, 43, 0),
  ('ej-084', 'menu', 'Librería Escolar', null, '44', null, null, 44, 0),
  ('ej-085', 'menu', 'Librería Escolar', null, '45', null, null, 45, 0),
  ('ej-086', 'menu', 'Librería Escolar', null, '46', null, null, 46, 0),
  ('ej-087', 'menu', 'Librería Escolar', null, '47', null, null, 47, 0),
  ('ej-088', 'menu', 'Librería Escolar', null, '48', null, null, 48, 0),
  ('ej-089', 'menu', 'Librería Escolar', null, '49', null, null, 49, 0),
  ('ej-090', 'menu', 'Librería Escolar', null, '50', null, null, 50, 0),
  ('ej-091', 'menu', 'Librería Escolar', null, '51', null, null, 51, 0),
  ('ej-092', 'menu', 'Librería Escolar', null, '52', null, null, 52, 0),
  ('ej-093', 'menu', 'Librería Escolar', null, '53', null, null, 53, 0),
  ('ej-094', 'menu', 'Librería Escolar', null, '54', null, null, 54, 0);

-- ============================================================
-- Ofertas
--
-- Un servicio con oferta, a propósito. En producción hoy no hay ninguno
-- (los tres que había eran de prueba y se borraron), pero es un estado
-- que la dueña puede crear desde el panel cuando quiera, y es justo donde
-- se escondieron dos errores: con oferta, buildMercaditoHTML manda el
-- producto al grupo "Ofertas", así que la sección de servicios quedaba
-- titulada "Ofertas", y la chapa —que vive adentro de la miniatura— se
-- iba junto con ella. Con los tres servicios limpios eso no se ve.
update productos set oferta='rebaja', precio_antes='$ 150' where id='ej-001';
-- Y las cuatro ofertas del catálogo, como están hoy en producción.
update productos set oferta='2x1'                              where id='ej-005';
update productos set oferta='rebaja', precio_antes='$ 2.500'   where id='ej-006';
update productos set oferta='3x2'                              where id='ej-007';
update productos set oferta='rebaja', precio_antes='$ 6.000'   where id='ej-008';

-- En el catálogo real la oferta está escrita adentro del nombre:
-- "2x1 Cuaderno A4 Rayado", "25% off Carpeta N°3", "3x2 Block de
-- Notas", "30% off Cartuchera". Eso es justo lo que el campo de oferta
-- viene a sacar del nombre: escrito a mano cada uno queda distinto, no
-- se puede filtrar ni contar, y el día que la oferta se termina hay que
-- acordarse de editar el nombre.
--
-- Acá quedan como van a quedar después: el nombre dice qué es el
-- producto y la oferta va en su campo. El porcentaje no se carga, sale
-- de los dos precios.
-- ============================================================

update productos set nombre = 'Cuaderno A4 Rayado', oferta = '2x1'
  where id = 'ej-005';
update productos set nombre = 'Carpeta N°3', oferta = 'rebaja',
                     precio = '$ 2.500', precio_antes = '$ 5.000'
  where id = 'ej-006';
update productos set nombre = 'Block de Notas', oferta = '3x2'
  where id = 'ej-007';
update productos set nombre = 'Cartuchera', oferta = 'rebaja',
                     precio = '$ 6.000', precio_antes = '$ 8.600'
  where id = 'ej-008';
