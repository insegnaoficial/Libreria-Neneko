-- Los 54 casilleros vacíos del catálogo, tal como estaban el 2026-12-30.
-- Nombre numérico, sin precio, sin foto, sin detalle, y todos ocultos
-- (activo = 0): ninguno se veía en la página. Son los huecos que quedaron
-- de la planilla, cuatro por subgrupo (seis en Libros).
-- Para devolverlos a la base: wrangler d1 execute <base> --remote --file db/casilleros-vacios.sql

INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('8af10aae-7b10-4b10-9de8-f1405cee63ab', 'menu', 'Cotillón', 'Carteles', '1', 4, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('c3c1e46b-5645-4be3-9e8f-1a43f58ebf2f', 'menu', 'Cotillón', 'Carteles', '2', 5, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('35f95876-9115-47c0-be5e-515c02167123', 'menu', 'Cotillón', 'Carteles', '3', 6, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('98a57f4a-aa6e-48ff-9900-8fc6f5b8c730', 'menu', 'Cotillón', 'Carteles', '4', 7, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('ee55c7dd-01c4-4747-a910-da0abb23e664', 'menu', 'Cotillón', 'Globos', '1', 12, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('4af24fa5-2af7-49c8-98b0-2b66f2bf12fd', 'menu', 'Cotillón', 'Globos', '2', 13, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('e3ff4fe0-1178-4677-82cd-e495ef584e60', 'menu', 'Cotillón', 'Globos', '3', 14, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('6f6f3022-cbee-4950-b720-368954cbc9b0', 'menu', 'Cotillón', 'Globos', '4', 15, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('fc8bb82e-bd6d-4f48-9281-f93269362ca4', 'menu', 'Cotillón', 'Vasos', '1', 8, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('5f30f8af-2348-4240-b3cc-5473dea88266', 'menu', 'Cotillón', 'Vasos', '2', 9, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('7f5d4c1c-9ef3-4a5e-a3e6-a1b92fb8e2e0', 'menu', 'Cotillón', 'Vasos', '3', 10, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('cec40f79-a124-46b6-841c-50a9ca1c3cd5', 'menu', 'Cotillón', 'Vasos', '4', 11, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('068e5c75-1f65-4ee8-8f3f-12d155181bea', 'menu', 'Cotillón', 'Velas', '1', 0, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('d8bdd584-fe82-4bd0-acf4-0fcc47a05a1d', 'menu', 'Cotillón', 'Velas', '2', 1, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('47380f38-849e-47b2-9e73-a01dfb58766f', 'menu', 'Cotillón', 'Velas', '3', 2, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('caa332f1-c4d8-41eb-99ba-619077220d5a', 'menu', 'Cotillón', 'Velas', '4', 3, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('c79768d1-880b-4e28-9ad4-11ba23272e9c', 'menu', 'Regalería', 'Juegos', '1', 6, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('1c4c7eba-8b80-4b7d-9e39-a55e7851cdc1', 'menu', 'Regalería', 'Juegos', '2', 7, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('b22a5c24-f016-4610-9a5f-e926a00c3f2a', 'menu', 'Regalería', 'Juegos', '3', 8, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('15782db3-fb12-4740-9278-58f4c1adb4bf', 'menu', 'Regalería', 'Juegos', '4', 9, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('a34cb380-2ae3-41e5-8cb8-eaa1fd59afef', 'menu', 'Regalería', 'Libros', '1', 0, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('5c4a8c2b-ac7c-494f-b2aa-0b1c00ea0818', 'menu', 'Regalería', 'Libros', '2', 1, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('100586b1-6fbb-4f58-bd18-8e35f1138256', 'menu', 'Regalería', 'Libros', '3', 2, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('d6fdb5e4-e611-4eda-9685-454d7619cbf5', 'menu', 'Regalería', 'Libros', '4', 3, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('544f8f7f-8643-4d18-8394-e6721561279a', 'menu', 'Regalería', 'Libros', '5', 4, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('5b0e55f0-f892-49a3-ab3a-43d1d78a1643', 'menu', 'Regalería', 'Libros', '6', 5, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('c84bcf7d-1fb5-4dd1-bb6b-3a5478529ad8', 'menu', 'Regalería', 'Masas y Slim', '1', 14, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('e58a7dbf-5f94-4792-b6d9-ed23b0254f14', 'menu', 'Regalería', 'Masas y Slim', '2', 15, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('86ed6059-3e65-4493-8cbb-a848835c0509', 'menu', 'Regalería', 'Masas y Slim', '3', 16, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('d204edfa-fdf9-4162-b5aa-facb9ca5098f', 'menu', 'Regalería', 'Masas y Slim', '4', 17, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('3ab090f2-76fb-4855-9e22-f9677e6aa56f', 'menu', 'Regalería', 'Stickers', '1', 10, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('01d6a4b1-4494-44e4-afc4-9debe60602b7', 'menu', 'Regalería', 'Stickers', '2', 11, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('f7b0d788-03a8-4f99-94a7-18874c03847c', 'menu', 'Regalería', 'Stickers', '3', 12, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('25edbcee-b827-4b80-869b-5aaef0dcc86e', 'menu', 'Regalería', 'Stickers', '4', 13, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('5d9627a8-53e6-4791-b95a-a93cc70a54db', 'menu', 'Temática', 'Capybara', '1', 12, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('66aad8aa-c91f-45a0-b148-4dfd45f4a087', 'menu', 'Temática', 'Capybara', '2', 13, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('ef20108f-9504-41a1-91c7-3d16e83d120d', 'menu', 'Temática', 'Capybara', '3', 14, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('6b71ba2b-a249-491c-be3f-0ed4dd703d9b', 'menu', 'Temática', 'Capybara', '4', 15, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('60528f89-b2e5-4f65-9770-6a79e8a5fb99', 'menu', 'Temática', 'Hello Kitty', '1', 0, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('c2cb4f4d-41a0-4381-8673-8338827f8f64', 'menu', 'Temática', 'Hello Kitty', '2', 1, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('67e566bb-5d27-4a88-bd8a-38901cd06e84', 'menu', 'Temática', 'Hello Kitty', '3', 2, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('781b561a-f8c0-41e9-b142-4bc3536d623c', 'menu', 'Temática', 'Hello Kitty', '4', 3, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('247ad14f-fd90-40f1-b2c2-12f048ce6187', 'menu', 'Temática', 'La Selección', '1', 16, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('db9612e0-27a2-48c3-b23c-e306a5707371', 'menu', 'Temática', 'La Selección', '2', 17, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('56ff902c-ecb4-4504-85ba-7292d9ec243e', 'menu', 'Temática', 'La Selección', '3', 18, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('db910757-69c5-4125-98dc-da22082ffc6c', 'menu', 'Temática', 'La Selección', '4', 19, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('ef74a931-ce88-496c-a904-ab8364aa9a92', 'menu', 'Temática', 'Snoppy', '1', 4, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('fed8af7e-2cfb-4332-9277-2c4c10dd3f33', 'menu', 'Temática', 'Snoppy', '2', 5, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('92f3814d-1f60-419c-83c9-b84f246546d7', 'menu', 'Temática', 'Snoppy', '3', 6, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('406cc4ec-12d2-480e-b57d-6bc0d9521089', 'menu', 'Temática', 'Snoppy', '4', 7, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('42afed29-4f6c-4c8a-893a-e406c9fc5846', 'menu', 'Temática', 'Stitch', '1', 8, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('3a5d9a80-b366-46c5-9366-4249df6d1ebf', 'menu', 'Temática', 'Stitch', '2', 9, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('c3a851a6-38d7-449b-84e8-b20ea953c3de', 'menu', 'Temática', 'Stitch', '3', 10, 0, '2026-12-24T06:00:45Z');
INSERT INTO productos (id, seccion, categoria, subcategoria, nombre, orden, activo, creado_en) VALUES ('d4dabb3d-6e6f-4099-aa55-0e49810e3073', 'menu', 'Temática', 'Stitch', '4', 11, 0, '2026-12-24T06:00:45Z');
