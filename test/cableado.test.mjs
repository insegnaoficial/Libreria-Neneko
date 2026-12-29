// ============================================================
// Que los controles de la página estén conectados
//
// Esto salió de un barrido: comenté de a una las 28 líneas que cablean
// los controles de index.html y corrí las pruebas cada vez. Veinte
// pasaron sin que nadie dijera nada, y las otras ocho sólo se notaron
// porque comentarlas rompía la sintaxis, que no es estar cubierto.
//
// El motivo es que el DOM mínimo de mercadito.test.mjs devuelve null
// en getElementById, así que todos los bloques que cablean cortan en
// su primera guarda y el cableado ni siquiera se ejecuta. Los tests
// verificaban que el código existiera; nunca que corriera.
//
// Acá el DOM devuelve un elemento por cada id y anota quién recibe un
// oyente. No simula el navegador —no hay layout ni eventos de verdad—,
// pero alcanza para lo que importa: que el script arranque sin
// romperse y que cada control termine con su código enganchado.
// ============================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(raiz, '..', 'src', 'index.html'), 'utf8');

// Los dos bloques de código. El JSON-LD queda afuera por su type.
const bloques = [...html.matchAll(/<script(?![^>]*src=)(?![^>]*ld\+json)[^>]*>([\s\S]*?)<\/script>/g)]
  .map((m) => m[1]);

function correr() {
  const registro = new Map();          // id → Set de eventos
  const anotar = (id, ev) => {
    if (!registro.has(id)) registro.set(id, new Set());
    registro.get(id).add(ev);
  };
  const cache = new Map();
  const porId = (id) => {
    if (!cache.has(id)) cache.set(id, elem(id));
    return cache.get(id);
  };
  function elem(id) {
    const el = {
      id, tagName: 'DIV', hidden: false, value: '', textContent: '', innerHTML: '',
      style: new Proxy({}, { get: () => '', set: () => true }),
      dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      children: [], offsetParent: null, scrollHeight: 0, scrollTop: 0, clientHeight: 0,
      addEventListener(ev) { anotar(id, ev); },
      removeEventListener() {}, getAttribute: () => null, setAttribute() {},
      removeAttribute() {}, hasAttribute: () => false,
      focus() {}, blur() {}, click() {}, remove() {},
      closest: () => elem('closest'), contains: () => false,
      appendChild() {}, insertAdjacentHTML() {}, replaceChildren() {},
      prepend() {}, before() {}, after() {}, cloneNode() { return elem(id); },
      querySelector: (s) => elem('?' + s), querySelectorAll: () => [],
      getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0, bottom: 0, right: 0, x: 0, y: 0 }),
      scrollTo() {}, scrollIntoView() {}, matches: () => false,
      animate: () => ({ finished: Promise.resolve() }),
    };
    // Con parentElement en null el script corta donde sube un nivel
    // para buscar un hermano, y deja de cablear lo que viene después.
    Object.defineProperty(el, 'parentElement', { get: () => porId('padre:' + id) });
    Object.defineProperty(el, 'parentNode', { get: () => porId('padre:' + id) });
    return el;
  }

  const ctx = {
    console: { log() {}, warn() {}, error() {} },
    document: {
      getElementById: porId,
      querySelector: (s) => porId('sel:' + s),
      querySelectorAll: () => [],
      createElement: (t) => elem('nuevo:' + t),
      elementFromPoint: () => elem('punto'),
      addEventListener(ev) { anotar('document', ev); },
      documentElement: elem('html'), body: elem('body'), head: elem('head'),
      hidden: false, title: '', readyState: 'complete', cookie: '',
    },
    window: {
      matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
      addEventListener(ev) { anotar('window', ev); },
      location: { href: '/', search: '', hash: '', pathname: '/' },
      history: { replaceState() {}, pushState() {} },
      scrollTo() {}, innerWidth: 390, innerHeight: 844, getComputedStyle: () => ({}),
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    },
    // Timers y frames en no-op: el cableado ocurre al cargar, y con el
    // setTimeout real la maqueta del chat se anima para siempre y el
    // proceso de tests no termina nunca.
    requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    setTimeout: () => 0, clearTimeout() {}, AbortController,
    setInterval: () => 0, clearInterval() {},
    Intl, URL, URLSearchParams, encodeURIComponent, decodeURIComponent,
    navigator: { userAgent: 'test', language: 'es-AR' },
    fetch: async () => { throw new Error('sin red en los tests'); },
  };
  ctx.globalThis = ctx;
  ctx.window.document = ctx.document;
  vm.createContext(ctx);
  let explotó = null;
  try {
    vm.runInContext(bloques.join('\n;\n'), ctx);
  } catch (e) {
    explotó = e;
  }
  return { registro, explotó };
}

test('el script de la página arranca sin romperse', () => {
  // Con el DOM mínimo de antes esto no probaba nada: todo cortaba en
  // la primera guarda. Con elementos de verdad, el script recorre sus
  // caminos de arranque y una excepción se nota acá y no en el celular
  // de alguien.
  const { explotó } = correr();
  assert.equal(explotó, null,
    `el script tira al cargar: ${explotó && explotó.message}`);
});

test('ningún botón de la página se queda sin su código', () => {
  // El invariante se deriva solo del archivo, igual que en el panel:
  // un botón existe para que lo aprieten, así que o manda un
  // formulario, o tiene un onclick escrito al lado, o alguien lo
  // escucha. Si mañana hay un botón más, el test lo cubre sin que
  // nadie lo toque.
  //
  // Sólo los del HTML estático: los que dibuja el JS andan por
  // delegación, con un oyente en el contenedor.
  const estatico = html.replace(/<script[\s\S]*?<\/script>/g, '');
  const botones = [...estatico.matchAll(/<button[^>]*\bid="([\w-]+)"[^>]*>/g)]
    .map((m) => ({ id: m[1], tag: m[0] }));
  assert.ok(botones.length >= 4,
    `aparecieron sólo ${botones.length} botones con id: ¿cambió el HTML?`);

  const { registro } = correr();
  const sueltos = botones
    .filter((b) => !/type="submit"|onclick=/.test(b.tag) && !registro.has(b.id))
    .map((b) => b.id);
  assert.deepEqual(sueltos, [],
    `estos botones no hacen nada al tocarlos: ${sueltos.join(', ')}`);
});

test('la lista de pedido queda enganchada entera', () => {
  // Es la única conversión que importa y vive en el segundo bloque de
  // código, el que los tests no leían. Si uno de estos se suelta, la
  // persona arma el pedido y no puede mandarlo, o no puede cerrarlo,
  // o no puede vaciarlo — y la página se ve perfecta.
  const { registro } = correr();
  for (const id of ['pedido-pastilla', 'pedido-cerrar', 'pedido-vaciar', 'pedido-enviar']) {
    assert.ok(registro.get(id)?.has('click'),
      `${id} se quedó sin su oyente de click`);
  }
});

test('el menú se puede abrir y cerrar', () => {
  const { registro } = correr();
  assert.ok(registro.get('menuBtn')?.has('click'), 'el botón del menú no abre nada');
  assert.ok(registro.get('menuClose')?.has('click'), 'el menú no se puede cerrar con su botón');
  assert.ok(registro.get('menuOverlay')?.has('click'),
    'tocar fuera del menú ya no lo cierra');
  assert.ok(registro.get('document')?.has('keydown'),
    'nadie escucha el teclado: Escape dejó de cerrar');
});
