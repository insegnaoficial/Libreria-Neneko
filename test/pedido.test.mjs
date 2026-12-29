// ============================================================
// La lista de pedido por WhatsApp
//
// Esto se escribió porque la lógica que arma el mensaje vivía en un
// SEGUNDO bloque <script> de index.html que ningún test cargaba nunca.
// Los tests existentes toman el primer <script> con una expresión
// regular, y ese segundo bloque —18 KB— quedaba entero afuera: el
// armado del mensaje, el tope de largo del link, el localStorage, el
// plegado de las notas del blog.
//
// Es justo la parte donde se cierra la venta. Si el renglón pierde la
// oferta, o el link se pasa de largo y WhatsApp lo corta, no se nota
// mirando la página: se nota en que llegan menos pedidos.
//
// Se lee la función del archivo y se la corre con sus constantes, que
// también salen del archivo. Si alguien cambia el tope, el test usa el
// nuevo; si alguien mueve la función, el test se rompe, que es lo que
// tiene que hacer.
// ============================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(raiz, '..', 'src', 'index.html'), 'utf8');

// Todos los bloques de código, no sólo el primero: el JSON-LD queda
// afuera por su type, y el resto entra.
const bloques = [...html.matchAll(/<script(?![^>]*src=)(?![^>]*ld\+json)[^>]*>([\s\S]*?)<\/script>/g)]
  .map((m) => m[1]);
const js = bloques.join('\n');

const sacar = (re, que) => {
  const m = js.match(re);
  assert.ok(m, `no se encontró ${que}: ¿se movió o se renombró?`);
  return m[0];
};

// La función y sus constantes, tal como están escritas.
function armador() {
  const ctx = vm.createContext({ encodeURIComponent });
  vm.runInContext([
    sacar(/const WHATSAPP = [^;]+;/, 'la constante WHATSAPP'),
    sacar(/const TOPE_LINK = \d+;/, 'el tope de largo del link'),
    sacar(/const TOPE = \d+;/, 'el tope de renglones'),
    sacar(/const SALUDO = '[^']*';/, 'el saludo'),
    sacar(/const linkDe = function\(t\)\{[^}]*\};/, 'linkDe'),
    sacar(/\n    function armar\(\)\{[\s\S]*?\n    \}/, 'la función armar'),
    'globalThis.salida = { armar, TOPE, TOPE_LINK, SALUDO, linkDe,'
      + ' ponerPedido: (m) => { pedido = m; } };',
  ].join('\n'), ctx);
  return ctx.salida;
}

const prod = (nombre, cant = 1, oferta = null) => ({ nombre, cant, oferta });
const conPedido = (items) => {
  const a = armador();
  a.ponerPedido(new Map(items.map((p, i) => [String(i), p])));
  return { ...a, ...a.armar() };
};
const texto = (link) => decodeURIComponent(link.split('?text=')[1]);

test('el mensaje arranca con el saludo y lista lo que se pidió', () => {
  const r = conPedido([prod('Cuaderno A4', 2), prod('Lapicera', 1)]);
  const t = texto(r.link);
  assert.ok(t.startsWith(r.SALUDO), `el mensaje no arranca con el saludo: ${t.slice(0, 40)}`);
  assert.match(t, /• 2 x Cuaderno A4/, 'se perdió la cantidad o el nombre');
  assert.match(t, /• 1 x Lapicera/, 'falta el segundo producto');
  assert.equal(r.entraron, 2);
  assert.equal(r.sobran, 0);
});

test('la oferta viaja en el renglón', () => {
  // Si se pierde acá, se pierde justo donde se cierra la venta: la
  // dueña recibe "2 x Cuaderno" sin saber que el cliente lo vio con
  // el 2x1, y el cliente cree que lo pidió con la oferta.
  const t = texto(conPedido([prod('Cuaderno A4', 1, '2x1')]).link);
  assert.match(t, /• 1 x Cuaderno A4 \(2x1\)/, 'la oferta no llega al mensaje');
});

test('sin nada pedido manda el saludo solo', () => {
  const r = conPedido([]);
  assert.equal(texto(r.link), r.SALUDO);
  assert.equal(r.entraron, 0);
});

test('el tope del link no se puede subir sin querer', () => {
  // El test de abajo compara contra TOPE_LINK, que sale del archivo:
  // si alguien sube la constante, el test la sigue y no dice nada.
  // Verificado inflándola a 99950 y viendo que todo quedaba en verde.
  // Así que el techo también se afirma, y con un número fijo.
  //
  // El número sale del razonamiento que está escrito al lado de la
  // constante: wa.me?text= no tiene límite publicado, lo que circula
  // como "~1000" no sale de ninguna fuente oficial, y por eso el
  // proyecto se queda abajo con margen. Mientras no haya un dato mejor,
  // pasar de 1000 es apostar a ciegas con el único mensaje que importa.
  const { TOPE_LINK, TOPE } = armador();
  assert.ok(TOPE_LINK <= 1000,
    `el tope del link quedó en ${TOPE_LINK}: arriba de 1000 nadie sabe si WhatsApp lo corta`);
  assert.ok(TOPE_LINK >= 300,
    `el tope del link quedó en ${TOPE_LINK}: tan bajo no entra casi nada`);
  assert.ok(TOPE >= 5 && TOPE <= 40, `el tope de renglones quedó en ${TOPE}`);
});

test('el link nunca se pasa del tope, por larga que sea la lista', () => {
  // Si se pasa, WhatsApp corta el mensaje por la mitad y el pedido
  // llega mutilado, sin que nadie se entere.
  for (const n of [5, 20, 50, 200]) {
    const items = Array.from({ length: n }, (_, i) =>
      prod(`Producto de nombre bastante largo número ${i}`, i + 1, i % 3 === 0 ? '2x1' : null));
    const r = conPedido(items);
    assert.ok(r.link.length <= r.TOPE_LINK,
      `con ${n} productos el link mide ${r.link.length} y el tope es ${r.TOPE_LINK}`);
  }
});

test('lo que no entra se cuenta, y la cuenta cierra', () => {
  const items = Array.from({ length: 60 }, (_, i) => prod(`Producto ${i}`, 1));
  const r = conPedido(items);
  assert.ok(r.entraron > 0, 'no entró ni un producto');
  assert.ok(r.entraron <= r.TOPE, `entraron ${r.entraron} y el tope de renglones es ${r.TOPE}`);
  assert.equal(r.entraron + r.sobran, 60,
    `la cuenta no cierra: ${r.entraron} + ${r.sobran} ≠ 60`);
  assert.match(texto(r.link), new RegExp(`• y ${r.sobran} productos más$`),
    'el renglón final no dice cuántos quedaron afuera');
});

test('el plural del renglón final está bien escrito', () => {
  // "y 1 productos más" se lee como un error y lo lee el cliente.
  const uno = conPedido(Array.from({ length: 21 }, (_, i) => prod(`Producto ${i}`, 1)));
  assert.equal(uno.sobran, 1, 'con 21 productos y tope 20 tendría que sobrar uno');
  assert.match(texto(uno.link), /• y 1 producto más$/, 'le puso una s de más al singular');
});

test('los dos bloques de código de la página se cargan en los tests', () => {
  // El motivo de este archivo. Los tests tomaban el primer <script> y
  // el segundo —toda la lista de pedido— no lo miraba nadie.
  assert.ok(bloques.length >= 2,
    'ya no hay un segundo bloque de código: ¿se juntaron? revisá que los tests sigan cubriéndolo');
  const pedidoEnAlguno = bloques.filter((b) => /function armar\(\)/.test(b));
  assert.equal(pedidoEnAlguno.length, 1, 'la función armar está duplicada o desapareció');
});
