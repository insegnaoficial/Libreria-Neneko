-- Los 54 casilleros vacíos del catálogo, tal como estaban el 2026-12-30.
-- Nombre numérico, sin precio, sin foto, sin detalle, y todos ocultos
-- (activo = 0): ninguno se veía en la página. Son los huecos que quedaron
-- de la planilla, cuatro por subgrupo (seis en Libros).
-- Los ids los genera SQLite al restaurar: eran UUID de fila, no los
-- referencia nadie, y un UUID escrito en el repo lo rechaza el test
-- que impide commitear identificadores de una cuenta.
-- Para devolverlos a la base: wrangler d1 execute <base> --remote --file db/casilleros-vacios.sql

INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Carteles', '1', 4, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Carteles', '2', 5, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Carteles', '3', 6, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Carteles', '4', 7, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Globos', '1', 12, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Globos', '2', 13, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Globos', '3', 14, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Globos', '4', 15, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Vasos', '1', 8, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Vasos', '2', 9, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Vasos', '3', 10, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Vasos', '4', 11, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Velas', '1', 0, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Velas', '2', 1, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Velas', '3', 2, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Cotillón', 'Velas', '4', 3, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Juegos', '1', 6, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Juegos', '2', 7, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Juegos', '3', 8, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Juegos', '4', 9, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Libros', '1', 0, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Libros', '2', 1, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Libros', '3', 2, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Libros', '4', 3, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Libros', '5', 4, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Libros', '6', 5, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Masas y Slim', '1', 14, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Masas y Slim', '2', 15, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Masas y Slim', '3', 16, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Masas y Slim', '4', 17, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Stickers', '1', 10, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Stickers', '2', 11, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Stickers', '3', 12, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Regalería', 'Stickers', '4', 13, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Capybara', '1', 12, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Capybara', '2', 13, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Capybara', '3', 14, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Capybara', '4', 15, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Hello Kitty', '1', 0, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Hello Kitty', '2', 1, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Hello Kitty', '3', 2, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Hello Kitty', '4', 3, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'La Selección', '1', 16, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'La Selección', '2', 17, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'La Selección', '3', 18, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'La Selección', '4', 19, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Snoppy', '1', 4, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Snoppy', '2', 5, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Snoppy', '3', 6, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Snoppy', '4', 7, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Stitch', '1', 8, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Stitch', '2', 9, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Stitch', '3', 10, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES (lower(hex(randomblob(16))), 'menu', 'Temática', 'Stitch', '4', 11, 0, '2026-12-24T06:00:45Z');
