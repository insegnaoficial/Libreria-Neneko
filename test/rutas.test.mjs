// ============================================================
// Tests de las rutas de la API
//
// Lo que se verifica acá y en ningún otro lado es el cableado: que las
// rutas de escritura EXIJAN Access de verdad. Que el verificador de
// tokens sea correcto (test/acceso.test.mjs) no sirve de nada si
// después una ruta se olvida de llamarlo, y ése es justo el error que
// no se ve mirando el código por encima: el panel funciona igual.
//
// D1 se reemplaza por node:sqlite con un adaptador mínimo, y R2 por un
// Map. No son mocks de la lógica: las consultas que corren son las
// mismas, contra el mismo db/schema.sql.
// ============================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import * as listado from '../functions/api/productos.js';
import * as unitario from '../functions/api/productos/[id].js';
import * as imagenes from '../functions/api/imagenes.js';
import * as servirImagen from '../functions/img/[[clave]].js';
import * as clic from '../functions/api/clic.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const esquema = readFileSync(join(raiz, 'db/schema.sql'), 'utf8');

// ------------------------------------------------------------
// Dobles de D1 y R2
// ------------------------------------------------------------

/** Adaptador de node:sqlite a la forma que expone D1. */
// D1 devuelve los BLOB como Array de números; node:sqlite los devuelve
// como Uint8Array. La diferencia no es cosmética: un Array no sirve como
// cuerpo de Response y Workers manda cero bytes sin avisar. Mientras el
// D1 falso devolvía Uint8Array, el test que mide el peso de la foto
// pasaba y en producción no se veía ninguna. La maqueta tiene que
// mentir igual que el original.
const comoD1 = (fila) => {
  if (!fila) return fila;
  const salida = {};
  for (const [k, v] of Object.entries(fila)) {
    salida[k] = ArrayBuffer.isView(v) ? Array.from(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) : v;
  }
  return salida;
};

function d1Falso() {
  const db = new DatabaseSync(':memory:');
  db.exec(esquema);
  return {
    prepare(sql) {
      let binds = [];
      const api = {
        bind(...b) { binds = b; return api; },
        async all() { return { results: db.prepare(sql).all(...binds).map(comoD1) }; },
        async first() { return comoD1(db.prepare(sql).get(...binds)) ?? null; },
        async run() {
          const r = db.prepare(sql).run(...binds);
          return { meta: { changes: Number(r.changes ?? 0) } };
        },
      };
      return api;
    },
    _db: db,
  };
}

const imagenesGuardadas = (env) =>
  env.DB._db.prepare('select clave, tipo, length(bytes) bytes from imagenes').all();

// Access siempre dice que sí / que no, según el test. Las rutas lo
// llaman por el módulo real, así que se controla con la configuración:
// sin ACCESS_* el verificador falla cerrado, que es lo que se quiere
// afirmar en los tests de rechazo.
const ENV_SIN_ACCESS = {};

const pedido = (url, { metodo = 'GET', cuerpo, form } = {}) => new Request(`https://x${url}`, {
  method: metodo,
  headers: cuerpo ? { 'content-type': 'application/json' } : undefined,
  body: form ?? (cuerpo ? JSON.stringify(cuerpo) : undefined),
});

const leer = async (res) => ({ status: res.status, datos: await res.json() });

// Para el camino feliz se arma un env con Access configurado y se
// inyecta un token válido generado con un par de claves propio, igual
// que en acceso.test.mjs pero reducido a lo mínimo.
const EQUIPO = 'neneko.cloudflareaccess.com';
const AUD = 'app-panel';

const b64url = (b) => Buffer.from(b).toString('base64')
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlTexto = (s) => b64url(new TextEncoder().encode(s));

const par = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  true, ['sign', 'verify'],
);
const jwkPub = await crypto.subtle.exportKey('jwk', par.publicKey);

async function tokenValido() {
  const ahora = Math.floor(Date.now() / 1000);
  const h = b64urlTexto(JSON.stringify({ alg: 'RS256', kid: 'k1', typ: 'JWT' }));
  const p = b64urlTexto(JSON.stringify({
    aud: AUD, iss: `https://${EQUIPO}`, exp: ahora + 3600, email: 'duena@neneko.com.ar',
  }));
  const f = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', par.privateKey,
    new TextEncoder().encode(`${h}.${p}`));
  return `${h}.${p}.${b64url(f)}`;
}

// El verificador sale a buscar las claves por red salvo que se le
// inyecten. Las rutas no exponen esa inyección, así que se intercepta
// el fetch global, que es exactamente lo que haría en producción.
const fetchOriginal = globalThis.fetch;
globalThis.fetch = async (url) => {
  if (String(url).includes('cdn-cgi/access/certs')) {
    return new Response(JSON.stringify({
      keys: [{ kty: 'RSA', n: jwkPub.n, e: jwkPub.e, alg: 'RS256', kid: 'k1' }],
    }), { headers: { 'content-type': 'application/json' } });
  }
  return fetchOriginal(url);
};

const envConAccess = (extra) => ({
  ACCESS_TEAM_DOMAIN: EQUIPO, ACCESS_AUD: AUD, ADMIN_EMAILS: 'duena@neneko.com.ar', ...extra,
});

const autenticado = async (url, opciones = {}) => {
  const r = pedido(url, opciones);
  r.headers.set('Cf-Access-Jwt-Assertion', await tokenValido());
  return r;
};

const alta = (env, o) => env.DB._db.prepare(
  `insert into productos (id,seccion,categoria,nombre,precio,activo,orden,imagen)
   values (?,?,?,?,?,?,?,?)`,
).run(o.id, o.seccion ?? 'novedades', o.categoria ?? 'Impresiones',
      o.nombre ?? 'Fotocopia', o.precio ?? null, o.activo ?? 1, o.orden ?? 0,
      o.imagen ?? null);


// ------------------------------------------------------------
// GET público
// ------------------------------------------------------------

test('GET /api/productos es público y devuelve solo lo publicado', async () => {
  const env = { DB: d1Falso() };
  alta(env, { id: 'a', nombre: 'Visible' });
  alta(env, { id: 'b', nombre: 'Oculto', activo: 0 });

  const { status, datos } = await leer(
    await listado.onRequestGet({ request: pedido('/api/productos'), env }));

  assert.equal(status, 200);
  assert.deepEqual(datos.productos.map((p) => p.nombre), ['Visible']);
});

test('GET con una sección que no existe da 400, no una lista vacía', async () => {
  const env = { DB: d1Falso() };
  const { status } = await leer(
    await listado.onRequestGet({ request: pedido('/api/productos?seccion=blog'), env }));
  assert.equal(status, 400);
});

test('el listado público se cachea, pero por poco tiempo', async () => {
  // Es el camino caliente: sin cache, cada visita pega contra D1 para traer
  // exactamente lo mismo. Pero el sitio dejó de mandar cache-buster cuando
  // salió del Sheet, así que este max-age es ahora lo único que decide
  // cuánto tarda en verse un cambio del panel. Si alguien lo sube a una
  // hora, la dueña cambia un precio y no entiende por qué no pasa nada.
  const env = { DB: d1Falso() };
  const res = await listado.onRequestGet({ request: pedido('/api/productos'), env });
  const cc = res.headers.get('cache-control') || '';
  const maxAge = Number((cc.match(/max-age=(\d+)/) || [])[1]);
  assert.ok(Number.isInteger(maxAge), `no declara max-age: "${cc}"`);
  assert.ok(maxAge > 0 && maxAge <= 300,
    `max-age=${maxAge}: tiene que cachear algo pero no más de 5 minutos`);
});


// ------------------------------------------------------------
// Lo importante: las rutas de escritura exigen Access
// ------------------------------------------------------------

test('GET ?todo=1 SIN Access da 403', async () => {
  // Si no, cualquiera ve los borradores agregando un parámetro.
  const env = { DB: d1Falso(), ...ENV_SIN_ACCESS };
  alta(env, { id: 'b', nombre: 'Oculto', activo: 0 });

  const { status } = await leer(
    await listado.onRequestGet({ request: pedido('/api/productos?todo=1'), env }));
  assert.equal(status, 403);
});

test('POST SIN Access da 403 y no escribe nada', async () => {
  const env = { DB: d1Falso() };
  const { status } = await leer(await listado.onRequestPost({
    request: pedido('/api/productos', { metodo: 'POST', cuerpo: { categoria: 'C', nombre: 'N' } }),
    env,
  }));
  assert.equal(status, 403);
  assert.equal(env.DB._db.prepare('select count(*) c from productos').get().c, 0,
    'rechazó el pedido pero igual escribió');
});

test('PUT SIN Access da 403 y no modifica', async () => {
  const env = { DB: d1Falso() };
  alta(env, { id: 'a', nombre: 'Original' });

  const { status } = await leer(await unitario.onRequestPut({
    request: pedido('/api/productos/a', { metodo: 'PUT', cuerpo: { nombre: 'Hackeado' } }),
    env, params: { id: 'a' },
  }));
  assert.equal(status, 403);
  assert.equal(env.DB._db.prepare('select nombre from productos where id=?').get('a').nombre,
    'Original');
});

test('DELETE SIN Access da 403 y no borra', async () => {
  const env = { DB: d1Falso() };
  alta(env, { id: 'a' });

  const { status } = await leer(await unitario.onRequestDelete({
    request: pedido('/api/productos/a', { metodo: 'DELETE' }), env, params: { id: 'a' },
  }));
  assert.equal(status, 403);
  assert.equal(env.DB._db.prepare('select count(*) c from productos').get().c, 1);
});

test('POST a /api/imagenes SIN Access da 403', async () => {
  const env = { DB: d1Falso() };
  const { status } = await leer(await imagenes.onRequestPost({
    request: pedido('/api/imagenes', { metodo: 'POST' }), env,
  }));
  assert.equal(status, 403);
  assert.equal(imagenesGuardadas(env).length, 0);
});


// ------------------------------------------------------------
// Con Access, el camino feliz
// ------------------------------------------------------------

test('POST con Access crea el producto', async () => {
  const env = envConAccess({ DB: d1Falso() });
  const { status, datos } = await leer(await listado.onRequestPost({
    request: await autenticado('/api/productos', {
      metodo: 'POST', cuerpo: { categoria: 'Arte', nombre: 'Témperas', precio: '$ 1.000' },
    }),
    env,
  }));

  assert.equal(status, 201);
  assert.ok(datos.id, 'devuelve el id generado');
  const fila = env.DB._db.prepare('select * from productos where id=?').get(datos.id);
  assert.equal(fila.nombre, 'Témperas');
  assert.equal(fila.precio, '$ 1.000');
});

test('POST con Access pero datos inválidos da 400 con el detalle en castellano', async () => {
  const env = envConAccess({ DB: d1Falso() });
  const { status, datos } = await leer(await listado.onRequestPost({
    request: await autenticado('/api/productos', {
      metodo: 'POST', cuerpo: { categoria: 'Arte', nombre: '' },
    }),
    env,
  }));

  assert.equal(status, 400);
  assert.ok(datos.detalles?.length, 'el panel necesita el detalle para mostrárselo a la dueña');
  assert.match(datos.detalles.join(' '), /nombre/i);
});

test('PUT con Access cambia solo lo que vino', async () => {
  const env = envConAccess({ DB: d1Falso() });
  alta(env, { id: 'a', nombre: 'Fotocopia', precio: '$ 100' });

  const { status } = await leer(await unitario.onRequestPut({
    request: await autenticado('/api/productos/a', { metodo: 'PUT', cuerpo: { activo: false } }),
    env, params: { id: 'a' },
  }));

  assert.equal(status, 200);
  const fila = env.DB._db.prepare('select * from productos where id=?').get('a');
  assert.equal(fila.activo, 0);
  assert.equal(fila.precio, '$ 100', 'el precio sobrevivió a despublicar');
});

test('PUT sobre un producto que ya no existe da 404, no 200', async () => {
  // Si devolviera 200, el panel mostraría "guardado" sobre algo que
  // alguien borró en otra pestaña.
  const env = envConAccess({ DB: d1Falso() });
  const { status } = await leer(await unitario.onRequestPut({
    request: await autenticado('/api/productos/fantasma', {
      metodo: 'PUT', cuerpo: { nombre: 'X' } }),
    env, params: { id: 'fantasma' },
  }));
  assert.equal(status, 404);
});

test('DELETE con Access borra, y repetirlo da 404', async () => {
  const env = envConAccess({ DB: d1Falso() });
  alta(env, { id: 'a' });

  const uno = await leer(await unitario.onRequestDelete({
    request: await autenticado('/api/productos/a', { metodo: 'DELETE' }),
    env, params: { id: 'a' },
  }));
  assert.equal(uno.status, 200);

  const dos = await leer(await unitario.onRequestDelete({
    request: await autenticado('/api/productos/a', { metodo: 'DELETE' }),
    env, params: { id: 'a' },
  }));
  assert.equal(dos.status, 404);
});

test('GET ?todo=1 con Access sí muestra lo despublicado', async () => {
  const env = envConAccess({ DB: d1Falso() });
  alta(env, { id: 'a', nombre: 'Visible' });
  alta(env, { id: 'b', nombre: 'Oculto', activo: 0 });

  const { status, datos } = await leer(await listado.onRequestGet({
    request: await autenticado('/api/productos?todo=1'), env,
  }));
  assert.equal(status, 200);
  assert.equal(datos.productos.length, 2);
});


// ------------------------------------------------------------
// Imágenes: los límites de CLAUDE.md, ahora exigidos
// ------------------------------------------------------------

const subir = async (env, { bytes, tipo, nombre = 'foto.jpg' }) => {
  const form = new FormData();
  form.set('archivo', new File([new Uint8Array(bytes)], nombre, { type: tipo }));
  const r = new Request('https://x/api/imagenes', { method: 'POST', body: form });
  r.headers.set('Cf-Access-Jwt-Assertion', await tokenValido());
  return leer(await imagenes.onRequestPost({ request: r, env }));
};

test('una foto dentro del limite se guarda en la base y devuelve ruta relativa', async () => {
  const env = envConAccess({ DB: d1Falso() });
  const { status, datos } = await subir(env, { bytes: 100 * 1024, tipo: 'image/jpeg' });

  assert.equal(status, 201);
  assert.match(datos.url, /^\/img\/[0-9a-f-]+\.jpg$/,
    'relativa, porque el dominio va a cambiar');

  const guardadas = imagenesGuardadas(env);
  assert.equal(guardadas.length, 1);
  assert.equal(guardadas[0].tipo, 'image/jpeg');
  assert.equal(guardadas[0].bytes, 100 * 1024, 'se guardaron todos los bytes');
  assert.equal(`/img/${guardadas[0].clave}`, datos.url, 'la url apunta a la fila guardada');
});

test('una foto de mas de 500 KB se rechaza y explica que hacer', async () => {
  // CLAUDE.md lo documentaba desde siempre, pero nada lo hacia cumplir:
  // la duena subia al Sheet lo que quisiera.
  const env = envConAccess({ DB: d1Falso() });
  const { status, datos } = await subir(env, { bytes: 600 * 1024, tipo: 'image/jpeg' });

  assert.equal(status, 400);
  assert.match(datos.error, /500 KB/);
  assert.match(datos.error, /celular|achic/i, 'tiene que decirle que hacer, no solo que no');
  assert.equal(imagenesGuardadas(env).length, 0);
});

test('un formato que no es imagen se rechaza', async () => {
  const env = envConAccess({ DB: d1Falso() });
  const { status } = await subir(env, { bytes: 10, tipo: 'application/pdf', nombre: 'a.pdf' });
  assert.equal(status, 400);
  assert.equal(imagenesGuardadas(env).length, 0);
});

test('un archivo vacio se rechaza', async () => {
  const env = envConAccess({ DB: d1Falso() });
  const { status } = await subir(env, { bytes: 0, tipo: 'image/jpeg' });
  assert.equal(status, 400);
});

test('la foto se puede volver a leer por su url', async () => {
  const env = envConAccess({ DB: d1Falso() });
  const { datos } = await subir(env, { bytes: 2048, tipo: 'image/png', nombre: 'a.png' });
  const clave = datos.url.replace('/img/', '');

  const res = await servirImagen.onRequestGet({
    params: { clave }, env, request: new Request('https://x' + datos.url),
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.match(res.headers.get('cache-control'), /immutable/,
    'la clave es unica por subida, asi que el contenido no cambia nunca');
  assert.equal((await res.arrayBuffer()).byteLength, 2048);
  // El tipo sale de la base y se devuelve tal cual. Sólo puede ser uno
  // de los tres que acepta /api/imagenes, y subir exige Access, pero
  // nosniff cierra igual el caso de un navegador que husmee el
  // contenido y decida que un "JPEG" es HTML: sería HTML en el mismo
  // dominio que el panel. Cuesta una línea y no depende de que la
  // lista de tipos de allá siga siendo correcta mañana.
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff',
    'la foto se sirve sin nosniff: el navegador puede husmear el tipo');
});

test('una foto que no existe da 404', async () => {
  const env = { DB: d1Falso() };
  const res = await servirImagen.onRequestGet({
    params: { clave: 'no-existe.jpg' }, env, request: new Request('https://x/img/no-existe.jpg'),
  });
  assert.equal(res.status, 404);
});

test('si el navegador ya la tiene, no se vuelve a mandar el cuerpo', async () => {
  const env = envConAccess({ DB: d1Falso() });
  const { datos } = await subir(env, { bytes: 4096, tipo: 'image/jpeg' });
  const clave = datos.url.replace('/img/', '');

  const res = await servirImagen.onRequestGet({
    params: { clave }, env,
    request: new Request('https://x' + datos.url, { headers: { 'if-none-match': `"${clave}"` } }),
  });
  assert.equal(res.status, 304);
  assert.equal(await res.text(), '');
});


// ------------------------------------------------------------
// Las fotos huerfanas se juntan solas
// ------------------------------------------------------------

/** Mete una foto con fecha vieja, para saltear el dia de gracia. */
const fotoVieja = (env, clave) => env.DB._db.prepare(
  "insert into imagenes (clave,tipo,bytes,creado_en) values (?,?,?,'2020-01-01T00:00:00Z')",
).run(clave, 'image/jpeg', new Uint8Array([1, 2, 3]));

test('al borrar un producto se borra la foto que nadie mas usa', async () => {
  const env = envConAccess({ DB: d1Falso() });
  fotoVieja(env, 'sola.jpg');
  alta(env, { id: 'a', imagen: '/img/sola.jpg' });

  await unitario.onRequestDelete({
    request: await autenticado('/api/productos/a', { metodo: 'DELETE' }),
    env, params: { id: 'a' },
  });

  assert.equal(imagenesGuardadas(env).length, 0, 'quedo una foto sin dueno ocupando lugar');
});

test('no se borra una foto que otro producto sigue usando', async () => {
  const env = envConAccess({ DB: d1Falso() });
  fotoVieja(env, 'compartida.jpg');
  alta(env, { id: 'a', imagen: '/img/compartida.jpg' });
  alta(env, { id: 'b', imagen: '/img/compartida.jpg' });

  await unitario.onRequestDelete({
    request: await autenticado('/api/productos/a', { metodo: 'DELETE' }),
    env, params: { id: 'a' },
  });

  assert.equal(imagenesGuardadas(env).length, 1, 'se borro una foto que todavia se usa');
});

test('una foto recien subida NO se borra aunque no tenga producto', async () => {
  // El panel sube la foto primero y guarda el producto despues. Sin el
  // dia de gracia, cualquier edicion hecha en el medio se llevaria
  // puesta la foto que la duena acaba de subir.
  const env = envConAccess({ DB: d1Falso() });
  const { datos } = await subir(env, { bytes: 1024, tipo: 'image/jpeg' });
  alta(env, { id: 'otro' });

  await unitario.onRequestDelete({
    request: await autenticado('/api/productos/otro', { metodo: 'DELETE' }),
    env, params: { id: 'otro' },
  });

  assert.equal(imagenesGuardadas(env).length, 1,
    `se borro la foto recien subida (${datos.url})`);
});


// ------------------------------------------------------------
// La guia de puesta en marcha no puede quedar mintiendo
// ------------------------------------------------------------

test('los nombres que documenta la guia son los que usa el codigo', () => {
  // docs/cloudflare-setup.md le dice a quien monte esto como se llama el
  // binding de la base y las variables de Access. Si alguien los renombra en
  // el codigo, la guia manda a configurar algo que no existe, y el sintoma
  // seria un panel que no guarda nada sin decir por que.
  const guia = readFileSync(join(raiz, 'docs/cloudflare-setup.md'), 'utf8');
  const codigo = [
    'functions/api/productos.js',
    'functions/api/productos/[id].js',
    'functions/api/imagenes.js',
    'functions/img/[[clave]].js',
    'functions/_lib/acceso.js',
  ].map((f) => readFileSync(join(raiz, f), 'utf8')).join('\n');

  assert.ok(codigo.includes('env.DB'), 'el codigo ya no usa env.DB');
  assert.ok(guia.includes('DB'), 'la guia no menciona el binding DB');

  for (const v of ['ACCESS_TEAM_DOMAIN', 'ACCESS_AUD']) {
    assert.ok(codigo.includes(v), `el codigo ya no lee ${v}`);
    assert.ok(guia.includes(v), `la guia no menciona ${v}`);
  }
});

test('la guia avisa de no proteger /api/* con Access', () => {
  // Es el error que rompe el sitio para los visitantes: Access filtra por
  // ruta y no por metodo, asi que proteger /api/* tambien corta el GET
  // publico y el catalogo deja de verse.
  const guia = readFileSync(join(raiz, 'docs/cloudflare-setup.md'), 'utf8');
  assert.match(guia, /No protejas `\/api\/\*`/,
    'falta la advertencia sobre proteger /api/* con Access');
});

test('la guia no manda a crear un bucket de R2', () => {
  // R2 se saco a proposito: obliga a pasar por un checkout y dejar datos de
  // pago para activarse, y el requisito es que no quede ninguno cargado. Si
  // la guia lo vuelve a pedir, manda al usuario justo a la caja que se
  // quiso evitar.
  const guia = readFileSync(join(raiz, 'docs/cloudflare-setup.md'), 'utf8');
  assert.ok(!/r2 bucket create|crear.*bucket|R2 bucket/i.test(guia),
    'la guia sigue mandando a crear un bucket de R2');
});

test('la foto se sirve aunque D1 devuelva los bytes como Array', async () => {
  // El bug que esto cubre: D1 devuelve los BLOB como Array de números y
  // un Array no es un cuerpo válido para Response. Workers no tira
  // error, manda cero bytes. Quedaba un 200 con content-type y cache
  // perfectos y la imagen rota en el navegador, así que no se veía
  // ninguna foto de producto y nada lo delataba en los registros.
  const bytes = [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4, 5, 6];
  const env = {
    DB: { prepare: () => ({ bind: () => ({ first: async () => ({ tipo: 'image/jpeg', bytes }) }) }) },
  };
  const res = await servirImagen.onRequestGet({
    params: { clave: 'x.jpg' }, env, request: new Request('https://x/img/x.jpg'),
  });
  assert.equal(res.status, 200);
  const salida = new Uint8Array(await res.arrayBuffer());
  assert.deepEqual([...salida], bytes, 'el cuerpo no son los bytes de la foto');
  assert.equal(res.headers.get('content-length'), String(bytes.length));
});

test('la foto se sirve también si D1 devuelve un ArrayBuffer', async () => {
  // Hoy devuelve Array, pero la documentación habla de ArrayBuffer. Si
  // cambiaran de un lado al otro, las fotos no se tienen que vaciar.
  const bytes = Uint8Array.from([0xFF, 0xD8, 9, 8, 7]);
  const env = {
    DB: { prepare: () => ({ bind: () => ({ first: async () => ({ tipo: 'image/jpeg', bytes: bytes.buffer }) }) }) },
  };
  const res = await servirImagen.onRequestGet({
    params: { clave: 'x.jpg' }, env, request: new Request('https://x/img/x.jpg'),
  });
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [...bytes]);
});

test('una foto guardada vacía da 404 y no un 200 en blanco', async () => {
  // Un 200 sin cuerpo deja una imagen rota sin explicación. Mejor que
  // diga que no está.
  const env = {
    DB: { prepare: () => ({ bind: () => ({ first: async () => ({ tipo: 'image/jpeg', bytes: [] }) }) }) },
  };
  const res = await servirImagen.onRequestGet({
    params: { clave: 'x.jpg' }, env, request: new Request('https://x/img/x.jpg'),
  });
  assert.equal(res.status, 404);
});

// ============================================================
// /api/clic — el contador de WhatsApp
//
// Es el único endpoint público que ESCRIBE, así que lo que se afirma
// acá no es que cuente bien: es que no pueda hacer nada más que
// contar. Lo demás del panel vive detrás de Access; esto no, y por eso
// se prueba con más desconfianza que el resto.
// ============================================================

test('POST /api/clic es público: no pide Access', async () => {
  // A propósito con ENV_SIN_ACCESS, que es el entorno donde cualquier
  // ruta protegida falla cerrada. Si algún día alguien le agrega un
  // verificarAcceso "por las dudas", el beacon del sitio empezaría a
  // dar 403 y dejaría de contar sin que nadie se entere: el visitante
  // no ve el error y la dueña vería el número planchado.
  const env = { ...ENV_SIN_ACCESS, DB: d1Falso() };
  const res = await clic.onRequestPost({ request: pedido('/api/clic', { metodo: 'POST' }), env });
  assert.equal(res.status, 204);
});

test('cada POST suma uno, en la fila del día y sin abrir otra', async () => {
  const env = { DB: d1Falso() };
  for (let i = 0; i < 5; i++) {
    await clic.onRequestPost({ request: pedido('/api/clic', { metodo: 'POST' }), env });
  }
  const filas = env.DB._db.prepare('select dia, cuenta from clics').all();
  assert.equal(filas.length, 1, 'cinco clics del mismo día tienen que ser una sola fila');
  assert.equal(filas[0].cuenta, 5);
  const hoyBA = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
  assert.equal(filas[0].dia, hoyBA);
});

test('el día del contador se calcula en hora de Buenos Aires', () => {
  // Esta se afirma leyendo la consulta y no corriéndola, y no es
  // pereza: adentro de SQLite el día sale de 'now', que no se puede
  // congelar desde acá. Comparar el día guardado contra el día local
  // sólo distingue UTC de Buenos Aires entre las 00:00 y las 03:00
  // UTC; el resto del día las dos fechas coinciden y el test pasa con
  // el error puesto. Se vio: el mutante que sacaba el '-3 hours'
  // sobrevivió al test de arriba.
  //
  // Importa porque el local cierra 20:30 y en UTC esos clics, los de
  // la franja en que la librería está abierta, caerían en el día
  // siguiente. Argentina no mueve el reloj en verano, así que son tres
  // horas fijas y no hace falta una tabla de husos.
  const fuente = readFileSync(join(raiz, 'functions/api/clic.js'), 'utf8');
  assert.match(fuente, /strftime\('%Y-%m-%d',\s*'now',\s*'-3 hours'\)/,
    'el día tiene que calcularse corrido tres horas, no en UTC');
  assert.doesNotMatch(fuente, /strftime\('%Y-%m-%d',\s*'now'\s*\)/,
    'quedó un cálculo de día en UTC');
});

test('el POST ignora todo lo que le manden', async () => {
  // La defensa de este endpoint no es validar la entrada: es no tener
  // entrada. No lee body, ni query, ni headers, así que no hay nada
  // que inyectar ni nada que falsear más allá del número.
  const env = { DB: d1Falso() };
  const hostil = new Request('https://x/api/clic?dia=2000-01-01&cuenta=9999', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ dia: "2000-01-01'); drop table productos; --", cuenta: 9999 }),
  });
  const res = await clic.onRequestPost({ request: hostil, env });
  assert.equal(res.status, 204);

  const filas = env.DB._db.prepare('select dia, cuenta from clics').all();
  assert.equal(filas.length, 1);
  assert.equal(filas[0].cuenta, 1, 'la cuenta la pone el servidor, no el que llama');
  assert.notEqual(filas[0].dia, '2000-01-01', 'el día lo pone SQLite, no el que llama');
  // Y la tabla que no tiene nada que ver sigue ahí.
  assert.doesNotThrow(() => env.DB._db.prepare('select 1 from productos').all());
});

test('GET /api/clic SIN Access da 403', async () => {
  // El número es del negocio: cuánta gente escribe no se publica.
  const env = { ...ENV_SIN_ACCESS, DB: d1Falso() };
  const res = await clic.onRequestGet({ request: pedido('/api/clic'), env });
  assert.equal(res.status, 403);
});

test('GET /api/clic con Access devuelve la semana y el mes', async () => {
  const env = envConAccess({ DB: d1Falso() });
  const poner = (dias, cuenta) => {
    const d = new Date(Date.now() - 3 * 3600 * 1000 - dias * 86400 * 1000)
      .toISOString().slice(0, 10);
    env.DB._db.prepare('insert into clics (dia, cuenta) values (?, ?)').run(d, cuenta);
  };
  poner(0, 2);    // hoy
  poner(6, 3);    // último día que entra en la semana
  poner(7, 10);   // ya fuera de la semana, adentro del mes
  poner(29, 100); // último día del mes
  poner(30, 999); // afuera de todo

  const { status, datos } = await leer(await clic.onRequestGet({
    request: await autenticado('/api/clic'), env,
  }));
  assert.equal(status, 200);
  assert.equal(datos.semana, 5, 'la semana son hoy y los seis días de atrás');
  assert.equal(datos.mes, 115, 'el mes son hoy y los veintinueve de atrás');
});

test('GET /api/clic no se rompe con la tabla vacía', async () => {
  // Antes de que alguien toque el primer botón no hay ninguna fila, y
  // un sum() sobre cero filas da null. Sin el coalesce el panel
  // recibiría null y escribiría "null veces".
  const env = envConAccess({ DB: d1Falso() });
  const { datos } = await leer(await clic.onRequestGet({
    request: await autenticado('/api/clic'), env,
  }));
  assert.deepEqual(datos, { semana: 0, mes: 0 });
});

// ============================================================
// Las puertas de validación del PUT
//
// Esto sale de un barrido: comenté de a una las 85 guardas y retornos
// de functions/ y corrí las pruebas cada vez. Sesenta y cinco se
// notaron. Entre las veinte que no, estaban las tres puertas del PUT:
// el cuerpo mal formado, los datos inválidos y el pedido vacío.
//
// Importa porque el PUT es el único camino que pisa datos que ya
// existen. Si la puerta se cae, un cuerpo inválido no rebota: pasa de
// largo y escribe, y el producto de la dueña queda con un precio o
// una sección que la base no debería aceptar. Las del POST sí estaban
// cubiertas; las de editar, no.
// ============================================================

test('PUT con datos inválidos rebota y no pisa lo que había', async () => {
  const env = envConAccess({ DB: d1Falso() });
  alta(env, { id: 'a', nombre: 'Original', precio: '$ 100' });

  const { status, datos } = await leer(await unitario.onRequestPut({
    request: await autenticado('/api/productos/a', { metodo: 'PUT', cuerpo: { seccion: 'inventada' } }),
    env, params: { id: 'a' },
  }));
  assert.equal(status, 400, 'una sección que no existe tendría que rebotar');
  assert.ok(datos.error, 'rebotó sin decir por qué');
  assert.equal(env.DB._db.prepare('select nombre from productos where id=?').get('a').nombre,
    'Original', 'rechazó el pedido pero igual escribió');
});

test('PUT con el nombre vacío rebota', async () => {
  const env = envConAccess({ DB: d1Falso() });
  alta(env, { id: 'a', nombre: 'Original' });

  const { status } = await leer(await unitario.onRequestPut({
    request: await autenticado('/api/productos/a', { metodo: 'PUT', cuerpo: { nombre: '   ' } }),
    env, params: { id: 'a' },
  }));
  assert.equal(status, 400, 'un nombre en blanco tendría que rebotar');
  assert.equal(env.DB._db.prepare('select nombre from productos where id=?').get('a').nombre,
    'Original', 'le borró el nombre al producto');
});

test('PUT sin ningún campo para cambiar rebota', async () => {
  // Sin esta puerta se arma una consulta de edición vacía, que es un
  // UPDATE sin SET: SQLite lo rechaza y la dueña ve un error del motor
  // en vez de una frase.
  const env = envConAccess({ DB: d1Falso() });
  alta(env, { id: 'a', nombre: 'Original' });

  const { status, datos } = await leer(await unitario.onRequestPut({
    request: await autenticado('/api/productos/a', { metodo: 'PUT', cuerpo: {} }),
    env, params: { id: 'a' },
  }));
  assert.equal(status, 400);
  assert.match(datos.error || '', /campo/i,
    'el mensaje no dice que no vino nada para cambiar');
});

test('PUT con un cuerpo que no es JSON rebota', async () => {
  const env = envConAccess({ DB: d1Falso() });
  alta(env, { id: 'a', nombre: 'Original' });

  const { status } = await leer(await unitario.onRequestPut({
    request: await (async () => {
      const r = new Request('https://x/api/productos/a', {
        method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{roto',
      });
      r.headers.set('Cf-Access-Jwt-Assertion', await tokenValido());
      return r;
    })(),
    env, params: { id: 'a' },
  }));
  assert.equal(status, 400, 'un JSON roto tendría que rebotar');
  assert.equal(env.DB._db.prepare('select nombre from productos where id=?').get('a').nombre,
    'Original');
});
