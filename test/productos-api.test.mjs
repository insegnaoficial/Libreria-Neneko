// ============================================================
// Tests del núcleo del catálogo
//
// Corren las consultas de functions/_lib/productos.js contra una base
// SQLite de verdad, creada con el mismo db/schema.sql que se aplica en
// D1. No hay mocks de la base: si una consulta no compila contra el
// esquema real, acá se cae.
//
// D1 es SQLite, así que node:sqlite es un sustituto fiel para la capa
// de datos. Lo que no cubre es el binding de Cloudflare (env.DB), que
// vive en las rutas y se prueba aparte.
// ============================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  validarProducto, consultaListado, consultaListadoAdmin,
  consultaAlta, consultaEdicion, consultaBaja,
  agruparPorCategoria, SECCIONES, normalizarPrecio,
} from '../functions/_lib/productos.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const esquema = readFileSync(join(raiz, 'db/schema.sql'), 'utf8');

function baseNueva() {
  const db = new DatabaseSync(':memory:');
  db.exec(esquema);
  return db;
}

const correr = (db, { sql, binds }) => db.prepare(sql).run(...binds);
const traer  = (db, { sql, binds }) => db.prepare(sql).all(...binds);

// Alta válida mínima, para no repetirla en cada test.
const alta = (db, id, extra = {}) => {
  const v = validarProducto({ categoria: 'Impresiones', nombre: 'Fotocopia', ...extra });
  assert.ok(v.ok, `esperaba un alta válida: ${v.errores?.join(' / ')}`);
  correr(db, consultaAlta(id, v.producto));
  return v.producto;
};


// ------------------------------------------------------------
// Validación
// ------------------------------------------------------------

test('un producto mínimo válido pasa y se normaliza', () => {
  const r = validarProducto({ categoria: '  Impresiones  ', nombre: '  Fotocopia B/N  ' });
  assert.ok(r.ok);
  // Los espacios de los bordes se comen: si no, "Impresiones" y
  // "Impresiones " serían dos categorías distintas en la grilla.
  assert.equal(r.producto.categoria, 'Impresiones');
  assert.equal(r.producto.nombre, 'Fotocopia B/N');
  assert.equal(r.producto.seccion, 'novedades');
  assert.equal(r.producto.activo, 1);
  assert.equal(r.producto.orden, 0);
});

test('sin nombre o sin categoría no pasa, y lo dice en castellano', () => {
  const sinNombre = validarProducto({ categoria: 'C', nombre: '   ' });
  assert.equal(sinNombre.ok, false);
  assert.match(sinNombre.errores.join(' '), /nombre/i);

  const sinCat = validarProducto({ categoria: '', nombre: 'N' });
  assert.equal(sinCat.ok, false);
  assert.match(sinCat.errores.join(' '), /categor/i);
});

test('la sección tiene que ser una de las conocidas', () => {
  for (const s of SECCIONES) {
    assert.ok(validarProducto({ categoria: 'C', nombre: 'N', seccion: s }).ok, s);
  }
  const r = validarProducto({ categoria: 'C', nombre: 'N', seccion: 'blog' });
  assert.equal(r.ok, false);
  assert.match(r.errores.join(' '), /blog/);
});

test('la imagen tiene que ser una foto del panel o una URL http', () => {
  // Este es el bug que el validador existe para frenar: el sitio solo
  // dibuja la imagen si reconoce la forma y si no cae al ícono SVG sin
  // avisar. Sin esto, la dueña pega la ruta de un archivo de su compu,
  // ve el ícono genérico y no entiende por qué.
  const malo = validarProducto({ categoria: 'C', nombre: 'N', imagen: 'C:\\fotos\\lapiz.jpg' });
  assert.equal(malo.ok, false);
  assert.match(malo.errores.join(' '), /panel|http/i);

  // URL absoluta: las que quedan de la época del Sheet (Drive).
  const drive = validarProducto({ categoria: 'C', nombre: 'N', imagen: 'https://x.dev/a.jpg' });
  assert.ok(drive.ok);

  // Ruta relativa: las que sube el panel a R2. Van relativas porque el
  // dominio va a cambiar y una absoluta quedaría rota.
  const subida = validarProducto({ categoria: 'C', nombre: 'N', imagen: '/img/abc.jpg' });
  assert.ok(subida.ok);
  assert.equal(subida.producto.imagen, '/img/abc.jpg');

  // Vacía es válida: significa "sin foto", y el sitio usa el ícono.
  assert.equal(validarProducto({ categoria: 'C', nombre: 'N', imagen: '' }).producto.imagen, null);
});

test('una URL sin protocolo disfrazada de ruta local se rechaza', () => {
  // "//evil.com/x.jpg" parece una ruta del sitio pero el navegador la
  // va a buscar a otro dominio. Si pasara, el panel serviría para
  // meter una imagen ajena en la página.
  for (const trampa of ['//evil.com/x.jpg', '///evil.com/x.jpg']) {
    const r = validarProducto({ categoria: 'C', nombre: 'N', imagen: trampa });
    assert.equal(r.ok, false, `dejó pasar: ${trampa}`);
  }
});

test('activo acepta las formas en que puede llegar desde el panel', () => {
  const v = (a) => validarProducto({ categoria: 'C', nombre: 'N', activo: a }).producto.activo;
  assert.equal(v(true), 1);
  assert.equal(v(false), 0);
  assert.equal(v(0), 0);
  assert.equal(v('false'), 0);
  assert.equal(v(undefined), 1, 'por defecto se publica');
});

test('el orden tiene que ser entero', () => {
  assert.equal(validarProducto({ categoria: 'C', nombre: 'N', orden: 1.5 }).ok, false);
  assert.ok(validarProducto({ categoria: 'C', nombre: 'N', orden: 3 }).ok);
});

test('un campo demasiado largo se rechaza en vez de romper la grilla', () => {
  const r = validarProducto({ categoria: 'C', nombre: 'x'.repeat(500) });
  assert.equal(r.ok, false);
});

test('en modo parcial solo se valida lo que vino', () => {
  // El panel manda {activo:false} para despublicar. Sin modo parcial
  // eso fallaría por "falta el nombre" y pisaría el resto con nulls.
  const r = validarProducto({ activo: false }, { parcial: true });
  assert.ok(r.ok);
  assert.deepEqual(Object.keys(r.producto), ['activo']);
  assert.equal(r.producto.activo, 0);
});


// ------------------------------------------------------------
// Consultas contra SQLite real
// ------------------------------------------------------------

test('el alta escribe y el listado público la devuelve', () => {
  const db = baseNueva();
  alta(db, 'p1', { precio: '$ 100 c/u' });

  const filas = traer(db, consultaListado('novedades'));
  assert.equal(filas.length, 1);
  assert.equal(filas[0].nombre, 'Fotocopia');
  assert.equal(filas[0].precio, '$ 100 c/u');
});

test('el listado público NO muestra lo despublicado', () => {
  const db = baseNueva();
  alta(db, 'p1');
  alta(db, 'p2', { nombre: 'Oculto', activo: false });

  const publico = traer(db, consultaListado('novedades'));
  assert.deepEqual(publico.map((f) => f.nombre), ['Fotocopia']);

  // Pero el panel sí lo ve: si no, no habría forma de reactivarlo.
  const admin = traer(db, consultaListadoAdmin());
  assert.equal(admin.length, 2);
});

test('el listado público no cruza secciones', () => {
  const db = baseNueva();
  alta(db, 'p1', { seccion: 'novedades', nombre: 'Del mercadito' });
  alta(db, 'p2', { seccion: 'menu', nombre: 'Del menú' });

  assert.deepEqual(traer(db, consultaListado('novedades')).map((f) => f.nombre), ['Del mercadito']);
  assert.deepEqual(traer(db, consultaListado('menu')).map((f) => f.nombre), ['Del menú']);
});

test('el listado ordena por categoría y después por orden', () => {
  const db = baseNueva();
  alta(db, 'p1', { categoria: 'Zapatería', nombre: 'Z', orden: 0 });
  alta(db, 'p2', { categoria: 'Arte', nombre: 'Segundo', orden: 5 });
  alta(db, 'p3', { categoria: 'Arte', nombre: 'Primero', orden: 1 });

  const filas = traer(db, consultaListado('novedades'));
  assert.deepEqual(filas.map((f) => f.nombre), ['Primero', 'Segundo', 'Z']);
});

test('la edición parcial no pisa los campos que no vinieron', () => {
  const db = baseNueva();
  alta(db, 'p1', { precio: '$ 100', detalle: 'Desde una copia' });

  const cambio = validarProducto({ activo: false }, { parcial: true });
  correr(db, consultaEdicion('p1', cambio.producto));

  const fila = db.prepare('select * from productos where id=?').get('p1');
  assert.equal(fila.activo, 0, 'se despublicó');
  assert.equal(fila.precio, '$ 100', 'el precio sobrevivió');
  assert.equal(fila.detalle, 'Desde una copia', 'el detalle sobrevivió');
});

test('una edición sin campos no arma consulta', () => {
  assert.equal(consultaEdicion('p1', {}), null);
});

test('la baja borra', () => {
  const db = baseNueva();
  alta(db, 'p1');
  correr(db, consultaBaja('p1'));
  assert.equal(traer(db, consultaListado('novedades')).length, 0);
});

test('la base rechaza lo que el validador dejaría pasar por un bug', () => {
  // Cinturón y tiradores: el validador es la primera defensa, pero si
  // alguna vez se lo saltea (una migración, un script), los CHECK del
  // esquema tienen que seguir parando la basura.
  const db = baseNueva();
  assert.throws(() => correr(db, consultaAlta('x', {
    seccion: 'blog', categoria: 'C', nombre: 'N',
  })), /constraint/i);
});

test('el agrupado por categoría respeta el orden de la consulta', () => {
  const db = baseNueva();
  alta(db, 'p1', { categoria: 'Arte', nombre: 'A1', orden: 1 });
  alta(db, 'p2', { categoria: 'Arte', nombre: 'A2', orden: 2 });
  alta(db, 'p3', { categoria: 'Impresiones', nombre: 'I1' });

  const grupos = agruparPorCategoria(traer(db, consultaListado('novedades')));
  assert.deepEqual([...grupos.keys()], ['Arte', 'Impresiones']);
  assert.deepEqual(grupos.get('Arte').map((p) => p.nombre), ['A1', 'A2']);
});

test('las comillas y los acentos sobreviven el viaje', () => {
  // El catálogo real tiene cosas como: Témperas Alba x12, Impresión color A4,
  // y detalles con comas. Si algo se escapa mal, se ve en la tarjeta.
  const db = baseNueva();
  alta(db, 'p1', {
    nombre: 'Témperas Alba x12 "pack"',
    detalle: 'Apuntes, láminas y fotos',
    categoria: 'Arte y manualidades',
  });

  const f = traer(db, consultaListado('novedades'))[0];
  assert.equal(f.nombre, 'Témperas Alba x12 "pack"');
  assert.equal(f.detalle, 'Apuntes, láminas y fotos');
  assert.equal(f.categoria, 'Arte y manualidades');
});

// ============================================================
// El precio se guarda en formato argentino
//
// Los precios entraron desde la planilla y quedaron "1,200.00",
// "4,300.00", "100 c/u": sin signo, y con la coma como separador de
// miles, que es la convención inglesa. Un cliente argentino lee
// "1,200" como uno con veinte. Los ocho precios visibles del sitio
// estaban así.
// ============================================================

test('normalizarPrecio arregla lo que vino de la planilla', () => {
  // Los seis formatos que estaban de verdad en la base.
  assert.equal(normalizarPrecio('1,200.00'), '$ 1.200');
  assert.equal(normalizarPrecio('4,300.00'), '$ 4.300');
  assert.equal(normalizarPrecio('2,500.00'), '$ 2.500');
  assert.equal(normalizarPrecio('6,000.00'), '$ 6.000');
  // El sufijo es información de la dueña, no del número: se conserva.
  assert.equal(normalizarPrecio('100 c/u'), '$ 100 c/u');
  assert.equal(normalizarPrecio('300 c/u'), '$ 300 c/u');
});

test('normalizarPrecio entiende las dos convenciones de separador', () => {
  assert.equal(normalizarPrecio('1200'), '$ 1.200');
  assert.equal(normalizarPrecio('1.200'), '$ 1.200');      // argentina
  assert.equal(normalizarPrecio('1,200.50'), '$ 1.200,50'); // inglesa
  assert.equal(normalizarPrecio('1200,50'), '$ 1.200,50');
  assert.equal(normalizarPrecio('12.345.678'), '$ 12.345.678');
  // Sin centavos salvo que los tenga: "$ 1.200,00" es ruido.
  assert.equal(normalizarPrecio('1200.00'), '$ 1.200');
});

test('normalizarPrecio no rompe un precio que no es un número', () => {
  // "A consultar" es un precio válido en una librería. Inventarle un
  // número sería peor que dejarlo.
  assert.equal(normalizarPrecio('A consultar'), 'A consultar');
  assert.equal(normalizarPrecio('Según medida'), 'Según medida');
  assert.equal(normalizarPrecio(''), null);
  assert.equal(normalizarPrecio(null), null);
  assert.equal(normalizarPrecio('   '), null);
});

test('un precio ya normalizado no cambia al volver a guardarlo', () => {
  // Importa porque la pantalla de precios y el aumento por porcentaje
  // reescriben el mismo valor muchas veces: si cada pasada lo moviera,
  // el precio derivaría solo.
  for (const p of ['$ 1.200', '$ 950', '$ 100 c/u', '$ 1.200,50', '$ 15.000 el par']) {
    assert.equal(normalizarPrecio(p), p, `${p} no es estable`);
    assert.equal(normalizarPrecio(normalizarPrecio(p)), p, `${p} no es estable en la segunda pasada`);
  }
});

test('validarProducto normaliza el precio al guardar', () => {
  // Va en el servidor y no en el panel a propósito: vale para toda
  // escritura, venga del formulario o del aumento masivo.
  const r = validarProducto({ categoria: 'Librería', nombre: 'Cuaderno', precio: '4,300.00' });
  assert.equal(r.ok, true);
  assert.equal(r.producto.precio, '$ 4.300');
});

// ------------------------------------------------------------
// Ofertas
//
// Lo que estos tests cuidan no es que el campo exista, es que el
// cartel nunca pueda contradecir a los números que tiene al lado. El
// porcentaje no se guarda: se calcula de los dos precios cada vez. Por
// eso lo único que hay que defender acá es que los dos precios siempre
// sean comparables y estén en el orden correcto.
// ------------------------------------------------------------

test('una oferta que no está en la lista se rechaza', () => {
  const r = validarProducto({ categoria: 'Ofertas', nombre: 'Cuaderno', oferta: 'mitad de precio' });
  assert.equal(r.ok, false);
  assert.match(r.errores.join(' '), /no existe/);
});

test('las ofertas por cantidad no guardan precio anterior, aunque se lo manden', () => {
  // No es una validación estricta a propósito: la ficha manda el campo
  // siempre, esté visible o no. Lo que no puede pasar es que quede
  // guardado esperando y reaparezca el día que alguien ponga 'rebaja'.
  for (const oferta of ['2x1', '3x2']) {
    const r = validarProducto({
      categoria: 'Ofertas', nombre: 'Cuaderno', precio: '1000',
      oferta, precio_antes: '2000',
    });
    assert.ok(r.ok, r.errores?.join(' / '));
    assert.equal(r.producto.oferta, oferta);
    assert.equal(r.producto.precio_antes, null);
  }
});

test('sacar la oferta limpia el precio anterior', () => {
  const r = validarProducto({
    categoria: 'Ofertas', nombre: 'Cuaderno', precio: '1000',
    oferta: '', precio_antes: '2000',
  });
  assert.ok(r.ok, r.errores?.join(' / '));
  assert.equal(r.producto.oferta, null);
  assert.equal(r.producto.precio_antes, null);
});

test('una rebaja al revés se rechaza, y la de igual precio también', () => {
  for (const [ahora, antes] of [['1200', '1000'], ['1000', '1000']]) {
    const r = validarProducto({
      categoria: 'Ofertas', nombre: 'Cuaderno', precio: ahora,
      oferta: 'rebaja', precio_antes: antes,
    });
    assert.equal(r.ok, false, `esperaba rechazo con ahora=${ahora} antes=${antes}`);
    assert.match(r.errores.join(' '), /mayor que el de ahora/);
  }
});

test('una rebaja necesita dos precios que se puedan comparar', () => {
  const sinAnterior = validarProducto({
    categoria: 'Ofertas', nombre: 'Cuaderno', precio: '1000', oferta: 'rebaja',
  });
  assert.equal(sinAnterior.ok, false);

  // "A consultar" es un precio válido en el resto del panel, pero no
  // hay porcentaje que calcular contra él.
  const sinNumero = validarProducto({
    categoria: 'Ofertas', nombre: 'Cuaderno', precio: '1000',
    oferta: 'rebaja', precio_antes: 'A consultar',
  });
  assert.equal(sinNumero.ok, false);
  assert.match(sinNumero.errores.join(' '), /número/);
});

test('una rebaja bien puesta se guarda con los dos precios normalizados', () => {
  const r = validarProducto({
    categoria: 'Ofertas', nombre: 'Cuaderno', precio: '700', oferta: 'rebaja',
    precio_antes: '1,000.00',
  });
  assert.ok(r.ok, r.errores?.join(' / '));
  assert.equal(r.producto.precio, '$ 700');
  assert.equal(r.producto.precio_antes, '$ 1.000');
});

test('el listado que lee la página trae la oferta y el precio anterior', () => {
  // Sin esto la base guarda la oferta, el panel la muestra y la página
  // no dibuja nada: pasó, y no falla ningún otro test.
  const db = baseNueva();
  alta(db, 'p1', {
    categoria: 'Ofertas', nombre: 'Cuaderno', precio: '700',
    oferta: 'rebaja', precio_antes: '1000',
  });
  const [fila] = traer(db, consultaListado('novedades'));
  assert.equal(fila.oferta, 'rebaja');
  assert.equal(fila.precio_antes, '$ 1.000');
});

test('la base rechaza un precio anterior sin rebaja', () => {
  // El coalesce del CHECK no es adorno: sin él, con oferta en null la
  // comparación da null, SQLite sólo rechaza un CHECK cuando da false,
  // y el constraint existía sin frenar nada.
  const db = baseNueva();
  assert.throws(() => db.prepare(
    `insert into productos (id, categoria, nombre, precio_antes) values ('x', 'c', 'n', '$ 1.000')`
  ).run());
});

test('la portada junta las ofertas del catálogo, el catálogo no junta nada', () => {
  const db = baseNueva();
  // Con oferta a propósito: es el único producto que distingue "el
  // catálogo no junta nada" de "junta y no se nota".
  alta(db, 'p1', { seccion: 'novedades', categoria: 'Novedades', nombre: 'Fotocopia',
                   precio: '100', oferta: '3x2' });
  alta(db, 'p2', { seccion: 'menu', categoria: 'Librería', nombre: 'Cuaderno',
                   precio: '700', oferta: '2x1' });
  alta(db, 'p3', { seccion: 'menu', categoria: 'Librería', nombre: 'Regla', precio: '200' });

  const portada = traer(db, consultaListado('novedades')).map((p) => p.nombre).sort();
  assert.deepEqual(portada, ['Cuaderno', 'Fotocopia']);

  // El catálogo ya tiene todo lo suyo: si juntara también lo de la
  // portada, los productos en oferta aparecerían dos veces.
  const catalogo = traer(db, consultaListado('menu')).map((p) => p.nombre).sort();
  assert.deepEqual(catalogo, ['Cuaderno', 'Regla']);
});
