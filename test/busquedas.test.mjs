// ============================================================
// Lo que la gente busca y no está
//
// Dos clases de test acá adentro, y la diferencia importa:
//
// 1. normalizar() y pareceBusqueda() se importan y se corren de
//    verdad. Son funciones puras y es el único dato público que llega
//    a la base, así que se prueban con los valores que de verdad
//    llegaron cuando probé el endpoint a mano: un objeto, un
//    <script>, una cadena de símbolos.
//
// 2. La escritura corre contra una base SQLite creada con el mismo
//    db/schema.sql que se aplica en D1. Si la consulta no compila
//    contra el esquema real, acá se cae.
//
// Los dos agujeros que tiene este archivo salieron de probar el
// endpoint con curl, no de pensarlo: `{"q":{"a":1}}` guardaba
// "[object object]" y un <script> quedaba en la lista de compras.
// Están acá para que no vuelvan.
// ============================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { normalizar, pareceBusqueda } from '../functions/api/busqueda.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const esquema = readFileSync(join(raiz, 'db/schema.sql'), 'utf8');
const fuente = readFileSync(join(raiz, 'functions/api/busqueda.js'), 'utf8');

const baseNueva = () => {
  const db = new DatabaseSync(':memory:');
  db.exec(esquema);
  return db;
};

test('normalizar junta lo que es la misma búsqueda', () => {
  // Si no se juntan, la lista muestra tres renglones de una vez en vez
  // de uno de tres, que es justo al revés de lo que sirve para decidir
  // una compra.
  const mismas = ['Témperas', 'temperas', 'TEMPERAS', '  Témperas  ', 'Témperas'];
  const salida = new Set(mismas.map(normalizar));
  assert.equal(salida.size, 1, `quedaron ${salida.size} variantes: ${[...salida]}`);
  assert.equal([...salida][0], 'temperas');

  // Y los espacios de adentro también: "cinta   de  papel" es una sola
  // cosa escrita con el pulgar gordo.
  assert.equal(normalizar('cinta   de  papel'), 'cinta de papel');
});

test('normalizar no acepta nada que no sea texto', () => {
  // Esto es un agujero que existió: el cuerpo {"q":{"a":1}} pasaba por
  // un String() y daba "[object Object]", que normalizado pasaba todos
  // los filtros. La dueña veía "[object object] — 1 vez" en su lista
  // de compras. Lo encontré probando el endpoint a mano.
  for (const basura of [{ a: 1 }, [1, 2], 42, true, null, undefined, () => {}]) {
    assert.equal(normalizar(basura), '',
      `${JSON.stringify(basura) ?? String(basura)} se coló como texto`);
  }
});

test('pareceBusqueda deja pasar búsquedas y tira lo que no lo es', () => {
  for (const si of ['temperas', 'cinta de papel', 'A4', 'cuaderno rayado tapa dura']) {
    assert.ok(pareceBusqueda(normalizar(si)), `rechazó "${si}", que es una búsqueda`);
  }
  for (const no of ['a', '', ' ', '!!!!', '...', '-', 'a'.repeat(41)]) {
    assert.ok(!pareceBusqueda(normalizar(no)), `aceptó "${no}", que no es una búsqueda`);
  }
  // Justo en el borde: 40 entra, 41 no. El CHECK de la tabla dice lo
  // mismo, así que si estos dos números se separan, la base rechaza lo
  // que el Worker aceptó y el insert tira.
  assert.ok(pareceBusqueda('a'.repeat(40)), '40 caracteres tendría que entrar');
  assert.ok(!pareceBusqueda('a'.repeat(41)), '41 caracteres no tendría que entrar');
});

test('no entra nada con < ni >', () => {
  // No es seguridad —el panel escapa todo lo que muestra— sino que la
  // lista se pueda leer de un vistazo. Lo probé y quedaba
  // "<script>alert(1)</script>" al lado de "témperas".
  for (const t of ['<script>alert(1)</script>', 'cuaderno <b>', '> ver']) {
    assert.ok(!pareceBusqueda(normalizar(t)), `aceptó "${t}"`);
  }
});

test('el límite del Worker y el CHECK de la tabla dicen lo mismo', () => {
  // Dos candados para el mismo dato, a propósito: si algún día alguien
  // se saltea la validación, la base rechaza igual. Pero si los dos
  // números se separan, el insert tira en producción con un término
  // que el Worker dio por bueno.
  const check = esquema.match(/busquedas_texto_sensato check \(length\(texto\) between (\d+) and (\d+)\)/);
  assert.ok(check, 'el esquema dejó de acotar el largo del texto');
  const enWorker = fuente.match(/t\.length < (\d+) \|\| t\.length > (\d+)/);
  assert.ok(enWorker, 'el Worker dejó de acotar el largo del texto');
  assert.equal(check[1], enWorker[1], 'el mínimo no coincide');
  assert.equal(check[2], enWorker[2], 'el máximo no coincide');
});

test('la misma búsqueda suma en vez de duplicar, contra el esquema real', () => {
  const db = baseNueva();
  const guardar = (q) => {
    const t = normalizar(q);
    if (!pareceBusqueda(t)) return false;
    db.prepare(
      `insert into busquedas (texto, cuenta, visto_en) values (?, 1, '2026-12-30')
         on conflict(texto) do update set cuenta = cuenta + 1, visto_en = '2026-12-30'`,
    ).run(t);
    return true;
  };

  assert.ok(guardar('Témperas'));
  assert.ok(guardar('temperas'));
  assert.ok(guardar('  TEMPERAS  '));
  assert.ok(!guardar('x'), 'una tecla suelta no es una búsqueda');

  const filas = db.prepare('select texto, cuenta from busquedas').all();
  assert.equal(filas.length, 1, 'se guardaron variantes como filas distintas');
  assert.equal(filas[0].texto, 'temperas');
  assert.equal(filas[0].cuenta, 3);
  db.close();
});

test('la base rechaza lo que el Worker dejaría pasar por error', () => {
  // El segundo candado, probado de verdad: si la validación del Worker
  // desapareciera, esto es lo que queda.
  const db = baseNueva();
  const meter = (t) => db.prepare(
    "insert into busquedas (texto, cuenta, visto_en) values (?, 1, '2026-12-30')",
  ).run(t);

  assert.throws(() => meter('a'), /CHECK|constraint/i, 'la base aceptó una sola letra');
  assert.throws(() => meter('a'.repeat(41)), /CHECK|constraint/i, 'la base aceptó 41 caracteres');
  db.close();
});

test('el texto entra siempre ligado, nunca pegado a la consulta', () => {
  // Es el único dato público que llega a la base. Pegado a la
  // consulta, "cuaderno'); drop table productos;--" sería otra cosa.
  // Lo probé contra el endpoint y productos siguió en pie, pero eso no
  // sirve de nada si mañana alguien arma la consulta con un template.
  // Ojo con cómo se afirma esto: la primera versión buscaba
  // /insert into busquedas[\s\S]*?\.bind\(/ y daba por bueno un insert
  // SIN bind, porque el .bind( que encontraba era el del delete,
  // cincuenta líneas más abajo. El mutante que le sacaba el bind al
  // insert quedó verde. Hay que acotar la búsqueda al insert mismo.
  const elInsert = fuente.match(/env\.DB\.prepare\(\s*`insert into busquedas[\s\S]*?`,\s*\)([\s\S]{0,20})/);
  assert.ok(elInsert, 'cambió el insert de búsquedas');
  assert.match(elInsert[1], /\.bind\(/,
    'el insert de búsquedas dejó de ligar el texto: pegado a la consulta, '
    + 'lo que escribe un desconocido es SQL');
  // Ninguna consulta de esta ruta puede interpolar el texto.
  assert.doesNotMatch(fuente, /texto\s*=\s*'\$\{/, 'hay texto pegado a una consulta');
  assert.doesNotMatch(fuente, /values\s*\(\s*'\$\{/, 'hay texto pegado a un insert');
  // El delete también.
  assert.match(fuente, /delete from busquedas where texto = \?'?\s*\)\s*\.bind\(/,
    'el delete dejó de usar bind()');
});

test('leer y borrar exigen Access; anotar no', () => {
  // Anotar es público a propósito: lo llama el visitante. Leer la
  // lista y borrar de ella son de la dueña.
  const post = fuente.match(/export async function onRequestPost[\s\S]*?\n}/)[0];
  const get = fuente.match(/export async function onRequestGet[\s\S]*?\n}/)[0];
  const del = fuente.match(/export async function onRequestDelete[\s\S]*?\n}/)[0];

  assert.doesNotMatch(post, /verificarAcceso/, 'anotar dejó de ser público');
  assert.match(get, /verificarAcceso/, 'leer la lista quedó sin Access');
  assert.match(del, /verificarAcceso/, 'borrar quedó sin Access');
  assert.match(get, /permiso\.ok.*\n?.*403|if \(!permiso\.ok\) return error/, 'leer no corta en 403');
  assert.match(del, /if \(!permiso\.ok\) return error/, 'borrar no corta en 403');
});

test('anotar nunca contesta un error, y nunca lee nada del que lo manda', () => {
  const post = fuente.match(/export async function onRequestPost[\s\S]*?\n}/)[0];
  // 204 siempre, también cuando se descarta: lo llama la página
  // mientras la persona sigue usándola. Un 400 no le sirve a nadie.
  assert.doesNotMatch(post, /return error\(/, 'anotar contesta errores');

  // Y antes de guardar pasa por los dos filtros. Probar que las
  // funciones andan no alcanza: un mutante que le sacaba la llamada a
  // pareceBusqueda dejó todos los tests en verde, porque los tests de
  // arriba las corren a mano y nadie afirmaba que el endpoint las use.
  assert.match(post, /normalizar\(/, 'anotar dejó de normalizar el texto');
  assert.match(post, /if \(!pareceBusqueda\(texto\)\) return/,
    'anotar dejó de filtrar: entra cualquier cosa a la lista de compras');
  // Y del que manda no se guarda nada más que el texto: ni IP, ni
  // user-agent, ni hora. Si algún día entra uno de estos, es un dato
  // personal que antes no existía.
  for (const dato of ['cf-connecting-ip', 'user-agent', 'CF-IPCountry', 'headers.get']) {
    assert.ok(!post.includes(dato), `anotar empezó a guardar "${dato}"`);
  }
});

test('lo viejo se olvida solo, y la lista tiene tope', () => {
  // Sin esto la tabla crece para siempre y la lista de compras de
  // marzo sigue ahí en septiembre.
  assert.match(fuente, /delete from busquedas where visto_en </,
    'dejó de olvidarse lo viejo');
  assert.match(fuente, /const OLVIDO_DIAS = \d+/, 'no hay plazo de olvido');
  assert.match(fuente, /limit \$\{TOPE\}/, 'la lista dejó de tener tope');
});

test('la página sólo anota cuando no encontró nada, y sólo al confirmar', () => {
  const html = readFileSync(join(raiz, 'src/index.html'), 'utf8');

  // Anotar una búsqueda que SÍ encontró algo no le dice a la dueña
  // nada que no sepa: la lista es de lo que falta.
  const cero = html.match(/if\(searchResults\.length === 0\)\{[\s\S]*?\n      \} else \{/);
  assert.ok(cero, 'cambió el bloque de "no encontramos nada"');
  assert.match(cero[0], /\/api\/busqueda/, 'la página dejó de anotar las búsquedas sin resultado');
  assert.equal((html.match(/'\/api\/busqueda'/g) || []).length, 1,
    'la página llama a /api/busqueda desde más de un lugar');

  // Y la búsqueda se dispara con Enter o con el icono, nunca tecla por
  // tecla. Si algún día se agrega búsqueda en vivo, la lista se llena
  // de prefijos —"te", "tem", "temp"— y el término real queda
  // enterrado abajo de sus propios pedazos.
  assert.doesNotMatch(html, /menuSearch\.addEventListener\('input'/,
    'el buscador pasó a buscar mientras se escribe: sacá la llamada a '
    + '/api/busqueda del bloque de cero resultados o la lista se llena de prefijos');
  assert.match(html, /menuSearch\.addEventListener\('keypress'/,
    'cambió cómo se dispara la búsqueda');

  // sendBeacon y no fetch: la persona se puede estar yendo.
  assert.match(cero[0], /navigator\.sendBeacon/, 'dejó de usarse sendBeacon');
  // Y falla en silencio: que no se pueda anotar no rompe la pantalla.
  assert.match(cero[0], /try \{[\s\S]*sendBeacon[\s\S]*\} catch/, 'anotar puede tirar');
});
