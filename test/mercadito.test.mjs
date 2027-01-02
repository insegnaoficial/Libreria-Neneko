// Tests del catálogo del mercadito.
//
// Corren sin dependencias: extraen el <script> de src/index.html y lo evalúan
// con un DOM mínimo simulado. Cubren cómo se dibujan los productos que vienen
// de la base y el escapado del contenido, que es lo que puede romper la página
// en producción si alguien carga un producto con un carácter raro.
//
//   node --test test/
//
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(raiz, '..', 'src', 'index.html'), 'utf8');
const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// DOM mínimo: alcanza para que el script cargue sin tocar nada real.
const ctx = {
  console,
  document: {
    getElementById: () => null,
    // Sirve como navbar y como <meta>: el script les toca style y atributos.
    querySelector: () => ({ style: {}, getAttribute: () => null, setAttribute() {} }),
    querySelectorAll: () => [],
    elementFromPoint: () => null,
    addEventListener() {},
    // El script lee data-theme de acá para saber qué tema está activo.
    documentElement: { getAttribute: () => null, setAttribute() {} },
    hidden: false,
  },
  window: { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {} },
  requestAnimationFrame: (f) => f(),
  IntersectionObserver: class { observe() {} unobserve() {} },
  setTimeout, clearTimeout, AbortController,
  // No-op a propósito: la página refresca el cartel de "abierto ahora" cada
  // minuto. Con el setInterval real el proceso de tests quedaría con un timer
  // vivo y no terminaría nunca.
  setInterval: () => 0, clearInterval: () => {},
  Intl,
  fetch: async () => { throw new Error('sin red en los tests'); },
};
vm.createContext(ctx);
vm.runInContext(js, ctx);

const { buildMercaditoHTML } = ctx;

// Corre el script otra vez con un DOM propio, para poder mirar qué termina
// dentro del mercadito cuando la respuesta de la API es la que le damos.
//
// `respuesta` puede ser un array de productos (el caso normal) o una función
// que recibe la URL y devuelve la respuesta cruda, para simular fallas.
function correrConApi(respuesta) {
  const pedidos = [];
  const wrap = { innerHTML: '', querySelectorAll: () => [] };
  const c = {
    ...ctx,
    window: { ...ctx.window },
    document: { ...ctx.document, getElementById: (id) => (id === 'mercaditoDynamic' ? wrap : null) },
    fetch: async (url) => {
      pedidos.push(url);
      if (typeof respuesta === 'function') return respuesta(url);
      // Solo la sección pedida, como hace el Worker.
      const seccion = (String(url).match(/seccion=(\w+)/) || [])[1];
      return {
        ok: true,
        json: async () => ({
          productos: respuesta.filter((p) => (p.seccion || 'novedades') === seccion),
        }),
      };
    },
  };
  vm.createContext(c);
  vm.runInContext(js, c);
  // loadProductsFromAPI() se llama al final del script y es async
  return new Promise((r) => setImmediate(() =>
    r({ pedidos, html: wrap.innerHTML, ventana: c.window })));
}

/** Atajo: un producto del mercadito con lo mínimo. */
const prod = (categoria, nombre, precio = '', extra = {}) =>
  ({ categoria, nombre, precio, subcategoria: '', detalle: '', imagen: '', keywords: '', ...extra });


test('buildMercaditoHTML: escapa el contenido que viene de la base', () => {
  const out = buildMercaditoHTML([['Utiles', '<img src=x onerror=alert(1)>', '$100']]);
  // El nombre tiene que terminar como texto visible, nunca como markup.
  assert.ok(out.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!/<img[\s>]/.test(out), 'no debe generar un elemento <img>');
});

test('buildMercaditoHTML: la tarjeta lleva el producto a la lista de pedido', () => {
  // Antes cada tarjeta tenía su propio link de WhatsApp, uno por
  // producto. Se sacó: eran dos acciones compitiendo en una tarjeta
  // de 165px, contra la regla de un solo CTA por sección, y no se
  // veía que se pudieran pedir varias cosas juntas. Ahora la tarjeta
  // suma a la lista y el chat sale del botón flotante, que manda el
  // pedido entero.
  const out = buildMercaditoHTML([['Utiles', 'Cuaderno A4 Rayado', '$ 2.000']]);
  assert.ok(!/href="[^"]*wa\.me/.test(out),
    'volvió el link de WhatsApp por producto: son dos acciones compitiendo');
  const sumar = out.match(/data-sumar="([^"]*)"/);
  assert.ok(sumar, 'la tarjeta no puede sumar el producto a la lista');
  assert.equal(sumar[1], 'Cuaderno A4 Rayado');
  assert.ok(!out.includes('%24%7B') && !out.includes('${'),
    'no debe filtrarse un ${} sin interpolar');
  assert.match(out, /data-precio="\$ 2\.000"/,
    'el precio no viaja a la lista: el pedido saldría sin él');
});

test('buildMercaditoHTML: agrupa por categoría y cuenta bien', () => {
  const out = buildMercaditoHTML([
    ['Impresiones', 'Copia', '$150'],
    ['Impresiones', 'Color', '$400'],
    ['Utiles', 'Bic', '$900'],
  ]);
  assert.equal((out.match(/shop-group"/g) || []).length, 2);
  assert.ok(out.includes('2 productos'));
  assert.ok(out.includes('1 producto<'));
});

test('buildMercaditoHTML: si no hay precio muestra "Consultar"', () => {
  const out = buildMercaditoHTML([['Utiles', 'Bic', '']]);
  assert.ok(out.includes('<div class="price">Consultar</div>'));
});

// ---------------------------------------------------------------------------
// Conexion con la base
// ---------------------------------------------------------------------------

test('el catalogo pide los productos a la API del sitio', () => {
  // Antes esto afirmaba que la URL del Sheet no hubiera quedado en el
  // placeholder. La intencion es la misma: que el origen del catalogo este
  // configurado de verdad y no a medio hacer.
  const ruta = js.match(/const API_PRODUCTOS = '([^']*)'/)[1];
  assert.equal(ruta, '/api/productos');
  assert.ok(ruta.startsWith('/'),
    'tiene que ser relativa: el dominio va a cambiar y una absoluta quedaria rota');
  assert.ok(!/docs\.google\.com/.test(js),
    'quedo una referencia al Sheet; los productos ahora salen de la base');
});

test('cada carga pide las dos secciones', async () => {
  // Dos pedidos: el mercadito y, siempre despues (en un finally, no importa
  // si el de arriba salio bien), el menu - asi el hamburguesa no se queda
  // sin categorias cuando el primero falla.
  const { pedidos } = await correrConApi([prod('Utiles', 'Bic', '$ 900')]);
  assert.equal(pedidos.length, 2);
  assert.match(pedidos[0], /seccion=novedades/);
  assert.match(pedidos[1], /seccion=menu/);
});

test('el sitio no le pone cache-buster a la API', async () => {
  // Con el Sheet se agregaba ?_=timestamp para esquivar el cache del
  // navegador. Ahora la frescura la controla el Worker con un max-age corto,
  // asi que un cache-buster solo tiraria abajo el cache del borde y haria
  // que cada visita pegue contra la base.
  const { pedidos } = await correrConApi([prod('Utiles', 'Bic', '$ 900')]);
  for (const url of pedidos) {
    assert.ok(!/[?&]_=\d+/.test(url), `quedo un cache-buster en ${url}`);
  }
});

test('los precios de la base reemplazan a los de ejemplo', async () => {
  const { html } = await correrConApi([
    prod('Impresiones', 'Fotocopia B/N', '$ 90 c/u'),
    prod('Utiles', 'Cuaderno', '$ 4.100'),
  ]);
  assert.match(html, /\$ 90 c\/u/);
  assert.match(html, /\$ 4\.100/);
  assert.ok(!html.includes('$ 150 c/u'), 'quedo un precio de ejemplo');
});

test('si la API no responde, no se toca el mercadito', async () => {
  const { html } = await correrConApi(() => ({ ok: false, status: 404 }));
  assert.equal(html, '', 'no debe vaciar ni pisar los productos de ejemplo');
});

test('si el pedido de productos falla, el del menu se hace igual', async () => {
  // Antes el menu se cargaba adentro del try, despues del de arriba: si ese
  // fetch fallaba, el catch cortaba la cadena y el hamburguesa se quedaba
  // sin categorias. Tiene que pedirse pase lo que pase.
  const { pedidos } = await correrConApi(() => ({ ok: false, status: 404 }));
  assert.ok(pedidos.some((url) => /seccion=menu/.test(url)),
    'no se pidio la seccion menu cuando la de productos fallo');
});

test('si la base viene vacia, tampoco se toca', async () => {
  const { html } = await correrConApi([]);
  assert.equal(html, '');
});

test('un producto sin nombre o sin categoria no entra a la grilla', async () => {
  // La base lo impide con sus CHECK, pero si alguna vez llegara igual no
  // tiene que dejar una tarjeta fantasma.
  const { html } = await correrConApi([
    prod('Utiles', 'Bic', '$ 900'),
    prod('', 'Sin categoria', '$ 1'),
    prod('Utiles', '', '$ 2'),
  ]);
  assert.ok(html.includes('Bic'));
  assert.ok(!html.includes('Sin categoria'));
});

// ---------------------------------------------------------------------------
// Iconos y detalle
// ---------------------------------------------------------------------------

const familiaIcono = (nombre) =>
  (buildMercaditoHTML([['X', nombre, '']]).match(/data-icono="(\w+)"/) || [])[1];

test('el icono sale del nombre del producto, no de la posición', () => {
  const casos = {
    'Fotocopiado B/N': 'impresion',
    'Impresión color A4': 'impresion',
    'Cuaderno A4 rayado': 'cuaderno',
    'Repuesto x100 hojas': 'hojas',
    'Cartulina color': 'hojas',
    'Lapicera Bic azul': 'escritura',
    'Carpeta N°3': 'carpeta',
    'Témperas Alba x12': 'pintura',
    'Set de pinceles x6': 'pincel',
    'Block de dibujo El Nene': 'dibujo',
  };
  for (const [producto, esperado] of Object.entries(casos)) {
    assert.equal(familiaIcono(producto), esperado, `${producto} debería usar "${esperado}"`);
  }
});

test('el icono matchea sin importar acentos ni mayúsculas', () => {
  assert.equal(familiaIcono('TEMPERAS ALBA'), 'pintura');
  assert.equal(familiaIcono('impresion color'), 'impresion');
});

test('un producto desconocido cae en el icono genérico', () => {
  assert.equal(familiaIcono('Mochila escolar'), 'generico');
});

test('una fila de 4 productos no repite tono de fondo', () => {
  const out = buildMercaditoHTML([
    ['X', 'Uno', ''], ['X', 'Dos', ''], ['X', 'Tres', ''], ['X', 'Cuatro', ''],
  ]);
  const tonos = [...out.matchAll(/product-thumb tone-(\w+)/g)].map((m) => m[1]);
  assert.equal(tonos.length, 4);
  assert.equal(new Set(tonos).size, 4, 'los 4 tonos deben ser distintos');
});

test('la columna Detalle es opcional y se muestra cuando está', () => {
  const con = buildMercaditoHTML([['X', 'Cuaderno', '$ 100', 'Tapa dura']]);
  assert.match(con, /<p class="product-detalle">Tapa dura<\/p>/);

  const sin = buildMercaditoHTML([['X', 'Cuaderno', '$ 100']]);
  assert.ok(!sin.includes('product-detalle'), 'sin detalle no debe quedar el <p> vacío');
});

test('el detalle también se escapa', () => {
  const out = buildMercaditoHTML([['X', 'Cuaderno', '$ 100', '<b>oferta</b>']]);
  assert.ok(out.includes('&lt;b&gt;oferta&lt;/b&gt;'));
  assert.ok(!/<b>/.test(out));
});

test('el HTML de respaldo no trae precios inventados', () => {
  // Si la API falla se ven estas tarjetas: mejor "Consultar" que un número
  // que nadie va a respetar en el mostrador.
  const cuerpo = html.slice(html.indexOf('id="productos"'), html.indexOf('</section>', html.indexOf('id="productos"')));
  const precios = [...cuerpo.matchAll(/<div class="price">([^<]*)<\/div>/g)].map((m) => m[1]);
  assert.ok(precios.length > 0, 'debería haber tarjetas de respaldo');
  precios.forEach((p) => assert.equal(p, 'Consultar', `precio inventado en el respaldo: ${p}`));
});

// ---------------------------------------------------------------------------
// Color de las barras del navegador en el teléfono
// ---------------------------------------------------------------------------

// Antes el color de la barra lo escribía el script en cada cambio de tema,
// porque el visitante podía elegirlo a mano y había que seguirlo. Sin ese
// botón, el tema lo decide el teléfono y el navegador puede elegir solo entre
// dos metas con `media`. Lo que se afirma sigue siendo lo mismo: que el color
// de la barra no se despegue del fondo de la página.
//
// Y son el --bg y no el --surface-inv de antes porque la barra ahora flota:
// lo que toca el borde de arriba de la pantalla es el fondo, no la barra.

function metaTema(modo) {
  const re = new RegExp(
    `<meta name="theme-color" content="([^"]+)" media="\\(prefers-color-scheme: ${modo}\\)">`);
  const m = html.match(re);
  assert.ok(m, `no hay meta theme-color para el modo ${modo}`);
  return m[1].toUpperCase();
}

function fondoDe(modo) {
  const bloque = modo === 'light'
    ? html.match(/:root\{([\s\S]*?)\n\}/)[1]
    : html.match(/@media \(prefers-color-scheme: dark\)\{\s*:root\{([\s\S]*?)\n  \}/)[1];
  const m = bloque.match(/--bg:\s*(#[0-9A-Fa-f]{3,8})/);
  assert.ok(m, `no se encontró --bg en la paleta ${modo}`);
  return m[1].toUpperCase();
}

test('el color de la barra del navegador es el fondo de la página, en los dos modos', () => {
  for (const modo of ['light', 'dark']) {
    assert.equal(
      metaTema(modo), fondoDe(modo),
      `el theme-color de ${modo} no coincide con --bg: la barra del teléfono `
      + 'queda de un color que la página ya no usa.',
    );
  }
});

test('no quedó nada del botón de tema', () => {
  // Se sacó a pedido: el tema lo decide el teléfono. Si vuelve a aparecer
  // media palabra de aquello, vuelve también la paleta escrita dos veces.
  for (const rastro of ['data-theme', 'tema-btn', 'neneko-tema', 'temaActivo']) {
    assert.ok(!html.includes(rastro),
      `quedó "${rastro}" en el HTML: el tema ya no se elige a mano.`);
  }
});

// ------------------------------------------------------------
// Qué cuenta como "este producto tiene foto"
//
// Esto existe por un bug que estuvo vivo todo el tiempo que el panel
// llevó andando: la condición era `p.imagen.startsWith('http')`, escrita
// cuando las fotos vivían todas en un hosting de afuera. El panel guarda
// las que sube la dueña en la misma base y las sirve desde `/img/<clave>`,
// así que ninguna de esas se mostró nunca: la tarjeta caía al dibujito,
// sin error en la consola y sin imagen rota. Se descubrió recién al pasar
// las 16 fotos del catálogo a la base y ver que desaparecían todas juntas.
// ------------------------------------------------------------

test('una foto guardada en la base se muestra en la tarjeta', async () => {
  const { html } = await correrConApi([
    prod('Utiles', 'Cuaderno A4', '$ 900', { imagen: '/img/abc-123.jpg' }),
  ]);
  assert.match(html, /<img[^>]+src="\/img\/abc-123\.jpg"/,
    'la foto de la base tiene que salir como <img>, no como dibujito');
});

test('una foto en un hosting de afuera se sigue mostrando', async () => {
  // El catálogo viejo tenía URLs completas y no se pueden romper.
  const { html } = await correrConApi([
    prod('Utiles', 'Bic', '$ 100', { imagen: 'https://ejemplo.com/bic.png' }),
  ]);
  assert.match(html, /<img[^>]+src="https:\/\/ejemplo\.com\/bic\.png"/);
});

test('un producto sin foto cae al dibujito', async () => {
  const { html } = await correrConApi([prod('Utiles', 'Goma', '$ 50')]);
  assert.ok(!/<img[\s>]/.test(html), 'sin foto no tiene que haber <img>');
});

test('una ruta que no es de fotos no se mete en un <img>', async () => {
  // El valor sale de la base: una ruta cualquiera no tiene por qué ser
  // una imagen, y `//evil.com` es un host de afuera disfrazado de ruta
  // relativa. Los dos tienen que caer al dibujito.
  for (const imagen of ['//evil.com/x.png', '/etc/passwd', 'javascript:alert(1)']) {
    const { html } = await correrConApi([prod('Utiles', 'X', '$ 1', { imagen })]);
    assert.ok(!/<img[\s>]/.test(html), `no debería mostrar <img> para ${imagen}`);
  }
});

// ============================================================
// Lista de pedido por WhatsApp
//
// No es un carrito: no hay pago, ni stock, ni cuenta. Junta varios
// productos en un solo mensaje. Estos tests fijan los cuatro
// tropiezos que costaron encontrar al armarla.
// ============================================================

const css = html.match(/<style>([\s\S]*?)<\/style>/g).join('\n');
// Todos los <script> del body, no solo el primero.
const todoElJs = (html.match(/<script>([\s\S]*?)<\/script>/g) || []).join('\n');

test('la barra del pedido respeta [hidden]', () => {
  // display:flex le gana a [hidden]{display:none} del navegador. Sin
  // esta regla la barra se ve desde el arranque, con la lista vacía.
  // Es el mismo tropiezo que ya hubo con las tarjetas del blog.
  assert.match(css, /\.pedido-barra\[hidden\]\{\s*display:none;?\s*\}/,
    'la barra se va a ver aunque esté escondida');
});

test('pintar() no se puede llamar a sí mismo', () => {
  // pintar() escribe adentro de #mercaditoDynamic (el texto de los
  // botones "Sumar"), que es justo la zona que mira el
  // MutationObserver. Sin la guarda se llamaba sin parar y la página
  // se congelaba entera: no cargaba ni el catálogo.
  assert.match(todoElJs, /let pintando = false/,
    'falta la guarda de reentrada de pintar()');
  assert.match(todoElJs, /if\(pintando\) return;/,
    'pintar() no corta la reentrada: se cuelga la página');
  assert.match(todoElJs, /if\(t && t\.textContent !== dice\)/,
    'escribir textContent igual igual reemplaza el nodo y dispara el observer');
});

test('el markup del pedido va antes del script que lo usa', () => {
  // El script corre al final del body. Si el markup quedaba después,
  // getElementById devolvía null y la guarda cortaba en silencio: la
  // lista no funcionaba y no había ningún error en consola.
  const marca = html.indexOf('id="pedido-pastilla"');
  const script = html.lastIndexOf('<script>');
  assert.ok(marca > 0, 'no está la pastilla del pedido');
  assert.ok(marca < script,
    'el markup del pedido quedó después del script: getElementById da null y no funciona nada');
});

test('el mensaje se corta por largo del link, no por cantidad', () => {
  // Meta documenta 140 caracteres para los QR y los short links, pero
  // no para el wa.me?text= común. Como el límite real no se conoce,
  // se corta por largo con margen. Capeando de a 15 productos, un
  // pedido de cuadernos con nombre largo daba un link de 1399
  // caracteres.
  assert.match(todoElJs, /TOPE_LINK\s*=\s*\d+/, 'falta el tope por largo del link');
  const tope = Number(todoElJs.match(/TOPE_LINK\s*=\s*(\d+)/)[1]);
  assert.ok(tope <= 1000, `el tope de ${tope} no deja margen suficiente`);
  assert.match(todoElJs, /linkDe\(prueba\)\.length > TOPE_LINK/,
    'el corte no mide el link ya codificado');
});

test('con el pedido abierto no hay dos botones de WhatsApp', () => {
  // El CTA flotante quedaba encima del panel: dos "Pedir por
  // WhatsApp" idénticos uno arriba del otro, y el de abajo mandaba un
  // saludo genérico en vez del pedido. Además tapaba "Vaciar".
  assert.match(css, /body\[data-pedido-abierto="true"\] #stickyCta\{\s*display:none;?\s*\}/,
    'el CTA flotante no se esconde con el panel abierto');
});

test('abajo nunca hay dos botones flotantes', () => {
  // Antes la pastilla del pedido y el CTA genérico de WhatsApp
  // convivían: se superponían y el tap se lo comía el CTA, que encima
  // manda un saludo sin producto. Ahora la barra del pedido ocupa su
  // lugar en cuanto hay algo en la lista.
  assert.match(css, /body\[data-pedido-lleno="true"\] #stickyCta\{\s*display:none;?\s*\}/,
    'el CTA genérico sigue apareciendo con la lista llena');
  assert.match(todoElJs, /dataset\.pedidoLleno = n > 0 \? 'true' : 'false'/,
    'nadie marca que la lista tiene algo');
});

test('se puede mandar el pedido sin abrir la lista', () => {
  // Dos toques desde que sumaste, sean uno o diez productos. Sin esto
  // pedir una sola cosa costaba tres (sumar, abrir, pedir), contra el
  // único que costaba antes con el link por producto.
  assert.match(html, /id="pedido-mandar"/, 'falta el botón que manda directo');
  assert.match(todoElJs, /mandar\.href = armado\.link/,
    'el botón directo no lleva el pedido armado');
  assert.match(todoElJs, /Pedir 1 producto/,
    'el botón no dice cuántos productos va a mandar');
});

test('el velo del pedido es un token con par en modo oscuro', () => {
  // La regla que no se rompe: ningún componente escribe un color.
  const veces = (css.match(/--velo-pedido:/g) || []).length;
  assert.ok(veces >= 2,
    `--velo-pedido está declarado ${veces} vez/veces: falta el par del modo oscuro`);
  assert.match(css, /background:var\(--velo-pedido\)/,
    'el velo no usa el token');
});

test('el precio no lleva dos signos pesos', () => {
  // El Worker normaliza los precios al formato argentino, así que el
  // dato ya viene con su signo ("$ 1.200"). Un ::before con '$' en el
  // CSS ponía un segundo y se leía "$ $ 1.200" en los ocho productos
  // con precio. Encima se lo ponía también a "Consultar".
  assert.ok(!/\.price::before\{[^}]*content:\s*'\$'/.test(css),
    'el CSS vuelve a agregar un $ que el dato ya trae');
});

test('el precio no se parte en varios renglones', () => {
  // "$ 600 c/u" quedaba como "$" / "600" / "c/u": tres renglones en
  // una tarjeta de dos columnas, y parecía otra cosa.
  assert.match(css, /\.product-info \.price\{[^}]*white-space:nowrap/,
    'sin nowrap el precio se parte cuando la tarjeta es angosta');
});

test('"Sumar" no parte el renglón del precio', () => {
  // En la grilla de dos columnas la tarjeta mide unos 165px: precio,
  // "Sumar" y "Pedir" no entran juntos. Sumar baja a su propio
  // renglón, pero en el HTML va antes de "Pedir", así que sin order
  // partía el renglón y "Pedir" caía suelto abajo a la izquierda.
  assert.match(css, /\.product-footer\{[^}]*flex-wrap:wrap/,
    'el pie de la tarjeta no envuelve: los tres se exprimen');
  assert.match(css, /\.product-footer \.sumar-pedido\{[^}]*order:3/,
    'sin order, "Pedir" se separa del precio');
});

test('en el celular el hero arranca arriba y ocupa la pantalla entera', () => {
  // Son dos cosas distintas y cada una tiene su palanca. Este test
  // antes pedía una sola, y de la forma equivocada.
  //
  // La reseña y el "abierto ahora" tienen que entrar en la primera
  // pantalla: son las dos cosas que convencen a alguien de escribir.
  // Achicar la caja fue lo que se hizo una vez, con min-height:0, y
  // trajo el problema del otro lado: el hero medía 507px y la franja
  // de servicios se metía 251px adentro de la primera pantalla en un
  // iPhone 15 y 339 en un Pro Max, con una tarjeta cortada al medio.
  // El bloque de arriba del hero dice, desde siempre, que la franja
  // tiene que arrancar recién pasado el pliegue.
  //
  // Lo que este test protege es eso: que la caja mida la pantalla
  // entera. Dónde se para el contenido adentro es otra decisión, y
  // vive en el test de abajo.
  const chico = css.slice(css.indexOf('@media (max-width:640px)'));
  const regla = chico.match(/\.hero\{([^}]*)\}/);
  assert.ok(regla, 'no encontré la regla del hero en el celular');
  assert.doesNotMatch(regla[1], /min-height:\s*0/,
    'el hero no reserva la pantalla: la franja de servicios asoma desde el principio');
});

test('en el celular el contenido del hero va centrado', () => {
  // Estuvo pegado arriba, y con razón: centrado dejaba 176px de aire
  // y empujaba la reseña fuera de la primera pantalla. Pero eso era
  // con el hero en svh y la franja de servicios asomando abajo. Con
  // lvh hay lugar, medido contra lo que queda visible arriba de la
  // barra de Safari (unos 58px): sobran 27px en un SE, 116 en un
  // iPhone 15 y 160 en un Pro Max.
  //
  // Si alguna vez el hero vuelve a svh o le crece contenido, esto hay
  // que volver a medirlo antes de dejarlo centrado.
  const chico = css.slice(css.indexOf('@media (max-width:640px)'));
  const regla = chico.match(/\.hero\{([^}]*)\}/);
  assert.ok(regla, 'no encontré la regla del hero en el celular');
  assert.match(regla[1], /justify-content:center/,
    'el contenido del hero no está centrado en el celular');
});

test('el hero reserva la pantalla entera, barras del navegador incluidas', () => {
  // En iOS la barra de abajo flota por encima de la página y es
  // translúcida: la franja que tapa igual muestra lo que la página
  // dibuja ahí. Con svh el hero termina justo donde empieza esa barra,
  // así que lo que asoma a través es la sección siguiente, y el borde
  // de abajo queda con un cuadro de color que cambia según dónde estés
  // parado: azul marino sobre la franja de servicios, turquesa sobre
  // el botón de WhatsApp. Parece un error de la página, y lo es.
  // Con lvh el hero mide la pantalla completa y lo que queda abajo de
  // la barra es su propio fondo.
  const regla = css.match(/\.hero\{([^}]*)\}/);
  assert.ok(regla, 'no encontré la regla del hero');
  assert.match(regla[1], /min-height:calc\(100lvh - var\(--nav-total\)\)/,
    'el hero no reserva la pantalla entera: lo que tape la barra del navegador va a mostrar la sección de abajo');
  assert.doesNotMatch(regla[1], /100svh/,
    'el hero vuelve a medir sólo lo visible y deja la sección siguiente abajo de la barra');
});

test('el botón de la tarjeta no dice "+ Agregado"', () => {
  // Con un solo ícono el botón se contradecía: seguía mostrando el +
  // después de sumar. El tilde dice lo que es.
  assert.match(css, /\.sumar-pedido\[aria-pressed="true"\] \.icono-mas\{\s*display:none/,
    'el + sigue visible después de agregar');
  assert.match(css, /\.sumar-pedido\[aria-pressed="true"\] \.icono-ok\{\s*display:inline/,
    'no aparece el tilde al agregar');
  assert.match(css, /\.sumar-pedido \.icono-ok\{\s*display:none/,
    'el tilde se ve antes de agregar');
});

test('el link de categoría del menú funciona también si se entra por esa dirección', () => {
  // Los links del menú llevan href="#productos?cat=Servicios" y abren
  // la categoría con un handler de click. El href era decorativo: al
  // entrar por esa dirección, compartirla o recargar después de hacer
  // clic, caías en la grilla de inicio sin aviso.
  assert.match(html, /function abrirCategoriaDeLaDireccion\(\)/,
    'nadie lee la categoría de la dirección');
  assert.match(html, /#productos\?/,
    'no se reconoce el formato del link');
  assert.match(html, /abrirCategoriaDeLaDireccion\(\);/,
    'se define pero no se llama');
  const cuerpo = html.slice(html.indexOf('function abrirCategoriaDeLaDireccion()'));
  assert.match(cuerpo.slice(0, 1100), /hasOwnProperty\.call\(hay, cat\)/,
    'una categoría inventada en la dirección tiene que no hacer nada');
  assert.match(cuerpo.slice(0, 1100), /location\.search/,
    'no cubre la forma ?cat= del query');
  // Por la definición y la llamada, no por la palabra: el comentario
  // de la función nueva la nombra para contar por qué no estaba.
  assert.ok(!/function checkURLParams/.test(html),
    'quedó definido el checkURLParams viejo, que corría antes de cargar el menú y no hacía nada nunca');
  assert.ok(!/^\s*checkURLParams\(\);/m.test(html),
    'quedó la llamada al checkURLParams viejo');
});

test('no se abren conexiones a hosts que el sitio ya no usa', () => {
  // Quedaron un preconnect y un dns-prefetch a i.postimg.cc después
  // de migrar las fotos a la base. Un preconnect muerto cuesta un DNS
  // y un TLS a un tercero en cada carga, y le avisa a ese tercero que
  // alguien entró al sitio.
  // Sin comentarios: el comentario que cuenta por qué se sacó nombra
  // el host, y si no se saca el test se dispara con su propia
  // documentación.
  const limpio = html.replace(/<!--[\s\S]*?-->/g, '');
  const hosts = [...limpio.matchAll(/<link[^>]+rel="(?:preconnect|dns-prefetch)"[^>]*>/g)]
    .map((m) => (m[0].match(/href="https?:\/\/([^/"]+)/) || [])[1])
    .filter(Boolean);
  for (const h of hosts) {
    assert.ok(limpio.includes('//' + h + '/') || /fonts\.(googleapis|gstatic)/.test(h),
      `se abre conexión a ${h} pero no se le pide nada`);
  }
  assert.ok(!/(?:href|src)="[^"]*postimg/.test(limpio),
    'quedó alguna referencia a postimg, que ya no aloja ninguna foto');
});

test('las columnas de Ubicación pueden achicarse', () => {
  // Un item de grid trae min-width:auto y no baja de su contenido. La
  // columna medía 272px, el contenido 328, y a 320px de ancho la
  // página se iba de costado. El ellipsis que ya estaba escrito para
  // esa línea no servía de nada mientras el elemento no pudiera
  // achicarse.
  assert.match(css, /\.loc-grid\s*>\s*\*\{[^}]*min-width:\s*0/,
    'sin min-width:0 las columnas de Ubicación no se achican y la página scrollea de costado');
  // Hace falta en los dos niveles: cada li es a su vez un flex y el
  // bloque de texto repone su propio mínimo. Con uno solo no alcanza,
  // comprobado midiendo.
  assert.match(css, /\.loc-list li\s*>\s*\*\{[^}]*min-width:\s*0/,
    'falta el min-width:0 adentro del li: el texto desborda igual');
});

test('el botón de cada grupo no repite el título que tiene arriba', () => {
  // Decía "Ver todo Útiles escolares y de oficina" justo debajo de un
  // h3 que ya decía "Útiles escolares y de oficina". Además .btn es
  // white-space:nowrap, así que a 320px no entraba y empujaba la
  // página de costado. El nombre completo queda en aria-label.
  // Se busca en el HTML entero: el botón se arma dentro de un
  // template literal y `script` no siempre lo trae como texto suelto.
  // Se lo busca por data-category y no por su clase: la clase es una
  // decisión de estilo y ya cambió una vez (btn-secondary no existía en
  // el CSS y el botón quedaba con el gris del navegador). Un test que
  // se engancha al estilo se rompe cuando se arregla el estilo.
  const linea = (html.match(/<button class="btn[^"]*" data-category=[\s\S]{0,260}?<\/button>/) || [''])[0];
  assert.ok(linea, 'no encontré el botón "Ver todo" de los grupos');
  assert.ok(!/>Ver todo \$\{esc\(categoria\)\}</.test(linea),
    'el botón vuelve a escribir la categoría entera y no entra en pantallas chicas');
  assert.match(linea, /aria-label="Ver todo \$\{esc\(categoria\)\}"/,
    'sin aria-label, quien escucha la página oye "Ver todo" y no sabe de qué grupo');
});

// Sin los comentarios: estos tests nombran las reglas que arreglaron un
// bug, y el comentario que lo explica cita el valor viejo. Comparando
// contra el CSS pelado, la documentación no dispara el test.
const cssPelado = css.replace(/\/\*[\s\S]*?\*\//g, '');

test('los enlaces de Contacto del pie no caen en la regla de área de tap', () => {
  // Esa regla es para links sueltos dentro de un texto. Les pone
  // display:inline-block, y le gana por especificidad —(0,2,1) contra
  // el (0,1,1) de .footer-col-contacto a— al inline-flex del pie.
  // Adentro de un inline-block, el .fc-texto, que es display:flex y por
  // lo tanto de bloque, se va al renglón de abajo: el ícono quedaba
  // 21px arriba de la dirección, en todos los anchos de celular.
  for (const dominio of ['wa.me', 'maps']) {
    const regla = new RegExp(`a\\[href\\*="${dominio}"\\][^,{]*`);
    const encontrada = (cssPelado.match(regla) || [''])[0];
    assert.ok(encontrada, `no encontré la regla de área de tap de ${dominio}`);
    assert.ok(/:not\(\.fc-enlace\)/.test(encontrada),
      `la regla de ${dominio} vuelve a agarrar los enlaces del pie y les parte el ícono del texto`);
  }
  // Y la clase tiene que estar puesta, o el :not() no excluye nada.
  const contacto = (html.match(/<div class="footer-col footer-col-contacto">[\s\S]*?<\/div>/) || [''])[0];
  assert.ok(contacto, 'no encontré la columna de Contacto del pie');
  const enlaces = contacto.match(/<a [^>]*href="https?:\/\/[^"]*(?:wa\.me|maps)[^"]*"/g) || [];
  assert.equal(enlaces.length, 2, 'esperaba los dos enlaces de Contacto, WhatsApp y Maps');
  for (const a of enlaces) {
    assert.match(a, /class="[^"]*\bfc-enlace\b/,
      `este enlace del pie no lleva fc-enlace, así que la regla de área de tap lo sigue agarrando: ${a.slice(0, 60)}`);
  }
});

test('el pie del celular no se queda vacío, y el horario sigue a un tap', () => {
  // ESTE TEST AFIRMABA LO CONTRARIO. Exigía el horario en el pie del
  // celular, porque .footer-bottom entero había estado en display:none
  // y el pie terminaba sin contestar "¿a qué hora abren?", que es la
  // pregunta que más se hace en una librería de barrio.
  //
  // Se pidió el cambio: ahí va ahora la firma de quien hizo el sitio.
  // El canje es real y conviene tenerlo escrito, porque el motivo de
  // antes sigue siendo cierto. Se eligió igual porque el horario no
  // desaparece de la página: está la tabla de Ubicación, está el cartel
  // de "abierto ahora", y la navegación del pie tiene "Ubicación" dos
  // renglones más arriba. Queda a un tap.
  //
  // Lo que sí no puede volver a pasar es que el pie del celular se
  // apague entero, que era el bug original.
  assert.ok(!/\.footer-bottom\{[^}]*display:\s*none/.test(cssPelado),
    'el pie del celular vuelve a apagarse entero');
  assert.ok(!/\.footer-firma\{[^}]*display:\s*none/.test(cssPelado),
    'la firma quedó oculta en el celular y el pie de abajo se queda sin nada');

  // Y el horario tiene que seguir teniendo sus dos salidas. Si alguien
  // saca también la tabla o el cartel, la página se queda sin decir el
  // horario en ningún lado y este test es el que tiene que gritar.
  assert.match(html, /id="horariosBody"|<tbody[^>]*id=/,
    'se fue la tabla de horarios de la sección Ubicación');
  assert.match(html, /id="estadoTexto"/,
    'se fue el cartel de "abierto ahora"');

  // Nadie puede estar escribiéndole a un id que ya no existe.
  assert.ok(!todoElJs.includes('footerHorario'),
    'quedó JS escribiendo en el horario del pie, que ya no está');
});

test('en el celular va centrado todo el texto, no sólo los títulos', () => {
  // Esto afirmaba lo contrario hasta que se pidió el cambio, y el
  // motivo de antes sigue siendo cierto: centrar texto corrido obliga
  // al ojo a buscar dónde arranca cada renglón, y eso aguanta una
  // frase mejor que un párrafo de trece. Se eligió igual, porque en
  // una pantalla angosta un bloque corrido contra el borde izquierdo
  // abajo de un título centrado se ve desparejo. Queda escrito para
  // que el canje se conozca si alguien lo vuelve a dar vuelta.
  //
  // El grueso lo hace una sola regla sobre los contenedores. Las dos
  // excepciones traen alineado propio: el <summary> del FAQ, que es
  // un control, y la banda de servicios, cuya regla base vive más
  // abajo en el archivo y le ganaba por orden con la misma
  // especificidad.
  const chico = cssPelado.slice(cssPelado.indexOf('@media (max-width:640px)'));
  assert.match(chico, /main,\s*\.site-footer\{[^}]*text-align:center/,
    'se cayó la regla que centra el texto del celular');
  // La pregunta del FAQ no alcanza con text-align: es un flex con el
  // chevron al lado, así que el texto se encoge a su ancho y queda a
  // la izquierda igual. Se centra de verdad dándole el renglón entero
  // y sacando el chevron del flujo. Medido: desvío 0 del centro en
  // las seis preguntas, y sin pisar el chevron de 320 a 430.
  assert.match(chico, /\.faq-summary > span:first-child\{[^}]*flex:1/,
    'la pregunta del FAQ no toma el renglón entero: text-align sola no la centra');
  assert.match(chico, /\.faq-summary \.faq-chevron\{[^}]*position:absolute/,
    'el chevron del FAQ volvió al flujo y vuelve a correr la pregunta');
  // Y el "Leer la nota" del blog, que también es flex. Se busca en
  // todo el CSS y no en el recorte: su regla vive en el bloque de
  // 520, que está más arriba en el archivo que el de 640.
  assert.match(cssPelado, /#blog \.blog-toggle\{[^}]*justify-content:center/,
    'el "Leer la nota" del blog quedó pegado al borde');

  for (const [selector, qué] of [
    ['.faq-summary', 'la pregunta del FAQ'],
    ['.services-grid .service', 'la banda de servicios'],
  ]) {
    const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regla = chico.match(new RegExp(`${escapado}\\{[^}]*\\}`));
    assert.ok(regla, `no encontré la regla de ${qué} (${selector})`);
    assert.match(regla[0], /text-align:center/, `${qué} dejó de centrarse`);
  }
  // Y que el selector de la banda siga ganándole a su regla base, que
  // está más abajo en el archivo: con .service a secas empataban en
  // especificidad y ganaba la de abajo. Un selector perdido por orden
  // no falla ni avisa.
  assert.ok(cssPelado.indexOf('.services-grid .service{') < cssPelado.indexOf('\n.service{'),
    'la regla base de .service ya no está después: revisá si todavía hace falta la especificidad extra');
});

test('los dos acordeones de la página abren con el mismo ícono', () => {
  // El FAQ abría con el carácter ▼, un triángulo relleno, y el blog con
  // un chevron SVG: dos acordeones con dos iconografías, en una página
  // donde todos los demás íconos son SVG de línea. El triángulo parecía
  // un <details> al que se le olvidó el estilo.
  // Sin comentarios de ningún tipo: el comentario que explica este
  // arreglo nombra el triángulo que sacamos, y el test se disparaba
  // solo con su propia documentación.
  const sinComentarios = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/[▼▲▸▾]/.test(sinComentarios),
    'volvió un triángulo de texto como flecha: el resto de la página usa SVG de línea');
  const chevronFaq = (html.match(/<span class="faq-chevron"[^>]*>([\s\S]*?)<\/span>/) || ['', ''])[1];
  assert.ok(chevronFaq, 'no encontré el chevron del FAQ');
  assert.match(chevronFaq, /<svg/, 'el chevron del FAQ dejó de ser un SVG');
  // Y el mismo trazo que el del blog, que se arma desde el script.
  const trazo = /polyline points="6 9 12 15 18 9"/;
  assert.match(chevronFaq, trazo, 'el chevron del FAQ no es el mismo que el del blog');
  // En `html` y no en `js`: `js` es sólo el primer bloque <script>, y
  // el chevron del blog se arma en otro, más abajo del archivo.
  const flechaBlog = (html.match(/const flecha = '([^']*)'/) || ['', ''])[1];
  assert.ok(flechaBlog, 'no encontré el chevron que el script le pone al blog');
  assert.match(flechaBlog, trazo, 'cambió el chevron del blog y el del FAQ quedó desparejo');
});

test('las tarjetas del blog se despegan de su banda', () => {
  // El relleno contra la banda da 1,24:1 en claro y 1,28:1 en oscuro:
  // el escalón de superficie casi no se ve, así que el canto lo tiene
  // que dibujar el borde. Con --border-inv llegaba a 1,36; con el
  // fuerte, a 3,81 y 3,94.
  const regla = (cssPelado.match(/#blog \.blog-card\{[^}]*\}/) || [''])[0];
  assert.ok(regla, 'no encontré la regla de las tarjetas del blog');
  assert.match(regla, /border-color:var\(--border-inv-strong\)/,
    'las tarjetas del blog volvieron al borde suave y se leen como manchas');
});

test('la barra de arriba no repite el CTA de WhatsApp', () => {
  // La página ya ofrece WhatsApp en el hero, en cada sección y en la barra
  // fija del celular. Uno más arriba no agrega un camino nuevo, repite el
  // mismo: es un segundo CTA principal compitiendo con el que ya está.
  const barra = html.match(/<header class="navbar">[\s\S]*?<\/header>/);
  assert.ok(barra, 'no se encontró la barra');
  assert.ok(
    !barra[0].includes('wa.me'),
    'volvió un enlace de WhatsApp a la barra de arriba.',
  );
});

test('la barra flota: no tiene una banda detrás', () => {
  // Hubo una banda opaca del ancho completo para que no se viera pasar el
  // contenido alrededor de la píldora. Tapaba, pero sobre la sección navy
  // dejaba un rectángulo claro cruzando la pantalla: se veía un recuadro
  // detrás de la barra en vez de una barra flotando.
  //
  // Lo que la sostiene ahora es la sombra. Si alguien le baja el peso, la
  // píldora vuelve a quedar al ras del contenido que le pasa por debajo y
  // parece pegada, que es el problema que la banda intentaba resolver.
  const barra = html.match(/\.navbar\{[\s\S]*?\n\}/)[0];
  assert.match(barra, /background:\s*transparent/,
    'la barra no puede tener fondo: detrás se ve el recuadro.');

  const pildora = html.match(/\.nav-inner\{[\s\S]*?\n\}/)[0];
  assert.match(pildora, /box-shadow:\s*var\(--shadow-md\)/,
    'sin banda detrás, la píldora necesita --shadow-md para despegarse del '
    + 'contenido que le pasa por debajo.');
});

test('la barra no se sombrea desde el JS', () => {
  // Había una sombra que el scroll pintaba a mano con rgba(0,0,0,.22): un
  // color literal esquivando la regla de tokens por estar afuera del CSS.
  // Era para despegar la banda navy del crema; ahora el objeto es la píldora
  // y lleva su propia sombra, así que una sombra bajo la banda la delataría.
  assert.ok(
    !/navbar\.style\.boxShadow/.test(html),
    'volvió la sombra de la barra escrita desde el JS.',
  );
});

// ------------------------------------------------------------
// Carteles de oferta
//
// El porcentaje no se guarda en ningún lado: sale de los dos precios
// cada vez que se dibuja la tarjeta. Estos tests afirman esa propiedad
// desde afuera — qué termina adentro del HTML — y no la función que la
// calcula, para que sigan valiendo si cambia de nombre o de lugar.
// ------------------------------------------------------------

const conOferta = (extra) => correrConApi([{
  categoria: 'Ofertas', subcategoria: '', nombre: 'Cuaderno',
  precio: '$ 700', detalle: '', imagen: '', keywords: '', ...extra,
}]);

test('el porcentaje del cartel sale de los dos precios', async () => {
  const { html } = await conOferta({ oferta: 'rebaja', precio_antes: '$ 1.000' });
  assert.match(html, /oferta-chapa">-30%</);
  // Y el precio anterior se ve tachado, no sólo el porcentaje: el
  // número es lo que hace creíble al cartel.
  assert.match(html, /price-antes">\$ 1\.000</);
});

test('una rebaja al revés no dibuja ningún cartel', async () => {
  // Esto no es un caso de laboratorio: la pantalla de precios del panel
  // puede subir el precio de ahora. Antes que un cartel que miente, se
  // prefiere ninguno.
  const { html } = await conOferta({ precio: '$ 1.200', oferta: 'rebaja', precio_antes: '$ 1.000' });
  assert.doesNotMatch(html, /oferta-chapa/);
  assert.doesNotMatch(html, /price-antes/);
});

test('un precio que no es un número tampoco dibuja cartel', async () => {
  const { html } = await conOferta({ precio: 'A consultar', oferta: 'rebaja', precio_antes: '$ 1.000' });
  assert.doesNotMatch(html, /oferta-chapa/);
});

test('las ofertas por cantidad ponen el cartel y no tocan el precio', async () => {
  for (const oferta of ['2x1', '3x2']) {
    const { html } = await conOferta({ oferta });
    assert.match(html, new RegExp(`oferta-chapa">${oferta}<`));
    assert.doesNotMatch(html, /price-antes/);
  }
});

test('un producto sin oferta no trae nada de todo esto', async () => {
  const { html } = await conOferta({});
  assert.doesNotMatch(html, /oferta-chapa/);
  assert.doesNotMatch(html, /price-antes/);
});

test('con rebaja, el precio de ahora queda legible por su cuenta', async () => {
  // Los dos precios viven adentro del mismo .price. El catálogo de
  // respaldo lee esa caja entera, así que sin un elemento propio para
  // el precio de ahora devolvería "$ 1.000$ 700" y guardaría eso como
  // precio. Hoy el respaldo sale de las tarjetas escritas a mano, que
  // no tienen oferta — por eso se rompería en silencio.
  const { html } = await conOferta({ oferta: 'rebaja', precio_antes: '$ 1.000' });
  assert.match(html, /price-ahora">\$ 700</);
});

test('la oferta viaja hasta el mensaje de WhatsApp', async () => {
  // El botón de sumar es lo único que une la tarjeta con el pedido: si
  // la oferta no sale de acá, el mensaje que le llega a la dueña no
  // dice que el cliente la está pidiendo en oferta.
  const { html } = await conOferta({ oferta: '2x1' });
  assert.match(html, /data-oferta="2x1"/);
  const rebaja = await conOferta({ oferta: 'rebaja', precio_antes: '$ 1.000' });
  assert.match(rebaja.html, /data-oferta="-30%"/);
});

test('lo que tiene oferta se dibuja bajo Ofertas, venga del grupo que venga', async () => {
  // Era el caso que parecía "no guardó": le ponía 2x1 a algo de
  // Librería, miraba la portada y el producto seguía donde estaba.
  const { html } = await correrConApi([
    { categoria: 'Librería', subcategoria: '', nombre: 'Cuaderno',
      precio: '$ 700', detalle: '', imagen: '', keywords: '', oferta: '2x1' },
    { categoria: 'Librería', subcategoria: '', nombre: 'Regla',
      precio: '$ 200', detalle: '', imagen: '', keywords: '' },
  ]);
  const grupos = [...html.matchAll(/shop-group-head[\s\S]*?<h3[^>]*>([^<]+)</g)].map((m) => m[1].trim());
  assert.deepEqual(grupos.sort(), ['Librería', 'Ofertas']);
  // Y el que no tiene oferta se queda en el suyo.
  const ofertas = html.slice(html.indexOf('Ofertas'));
  assert.match(ofertas, /Cuaderno/);
});

test('sacarle la oferta lo devuelve solo a su grupo', async () => {
  // Por eso el grupo no se guarda en la base: si se guardara, el
  // producto quedaría en Ofertas para siempre.
  const { html } = await correrConApi([
    { categoria: 'Librería', subcategoria: '', nombre: 'Cuaderno',
      precio: '$ 700', detalle: '', imagen: '', keywords: '', oferta: '' },
  ]);
  assert.doesNotMatch(html, />Ofertas</);
  assert.match(html, />Librería</);
});

test('Ofertas va primero, llegue el producto en oferta donde llegue', async () => {
  // Los grupos se arman en el orden en que llegan los productos, y ése
  // sale del orden alfabético del grupo GUARDADO. Con un producto de
  // "Acrílicos" en oferta, Ofertas quedaba arriba; con uno de "Resmas",
  // abajo. Lo primero que se ve no puede depender de eso, así que el
  // caso que importa es justamente el que llega último.
  const conOfertaAlFinal = [
    { categoria: 'Librería', subcategoria: '', nombre: 'Sin oferta',
      precio: '$ 200', detalle: '', imagen: '', keywords: '' },
    { categoria: 'Resmas', subcategoria: '', nombre: 'Con oferta',
      precio: '$ 700', detalle: '', imagen: '', keywords: '', oferta: '2x1' },
  ];
  for (const productos of [conOfertaAlFinal, [...conOfertaAlFinal].reverse()]) {
    const { html } = await correrConApi(productos);
    const grupos = [...html.matchAll(/shop-group-head[\s\S]*?<h3[^>]*>([^<]+)</g)].map((m) => m[1].trim());
    assert.equal(grupos[0], 'Ofertas',
      `llegando ${productos.map((p) => p.nombre).join(' y después ')} quedó: ${grupos.join(', ')}`);
  }
});

// --- La pantalla "Ver todo" -------------------------------------------
//
// Devuelve el HTML que renderCategoryView escribe para un grupo, con los
// productos que le damos.
function verTodo(categoria, productos, subcategoria) {
  const wrap = { innerHTML: '', querySelectorAll: () => [] };
  const c = {
    ...ctx,
    document: {
      ...ctx.document,
      body: { setAttribute() {}, removeAttribute() {}, classList: { add() {}, remove() {} } },
      getElementById: (id) => (id === 'mercaditoDynamic' ? wrap : null),
    },
  };
  vm.createContext(c);
  vm.runInContext(js, c);
  c.window._neneko_home_products = { [categoria]: productos };
  c.renderCategoryView(categoria, subcategoria);
  return wrap.innerHTML;
}

test('"Ver todo" de un grupo del local sí divide por subgrupo', () => {
  // Es lo que tiene que seguir pasando: Librería Escolar está ordenada
  // en estantes y la pantalla los respeta.
  const escritura = ['Bic Cristal', 'Bic Opaca', 'Simball City', 'Consul Trío', 'Pilot G2']
    .map((n) => prod('Librería Escolar', n, '$ 100', { subcategoria: 'Escritura' }));
  const html = verTodo('Librería Escolar', [
    ...escritura,
    prod('Librería Escolar', 'Carpeta N3', '$ 900', { subcategoria: 'Carpetas' }),
  ]);
  assert.match(html, /<h[23]>Escritura<\/h[23]>/);
  assert.match(html, /<h[23]>Carpetas<\/h[23]>/);
  // Y el corte en 4 sigue rigiendo acá, que es para lo que está: cinco
  // en un subgrupo se muestran de a cuatro. La excepción es sólo para
  // Ofertas, que no tiene subgrupos que acotar.
  assert.match(html, /grupo-ver-mas/,
    'un subgrupo de cinco tiene que seguir cortando en cuatro');
});

test('"Ver todo" de Ofertas no divide por subgrupo', () => {
  // Ofertas es un cruce, no un estante: sus productos vienen de
  // cualquier parte. Dividirlos por el subgrupo de origen desparramaba
  // siete ofertas en cinco títulos de una tarjeta cada uno. Acá el
  // subgrupo no dice nada.
  // Seis, para pasarse del corte en 4 que rige en los demás grupos.
  const html = verTodo('Ofertas', [
    prod('Ofertas', 'Cuaderno A4 Rayado', '$ 2.000', { subcategoria: 'Papelería', oferta: '2x1' }),
    prod('Ofertas', 'Block de Notas', '$ 4.300', { subcategoria: 'Escritura', oferta: '3x2' }),
    prod('Ofertas', 'Fotocopia B/N', '$ 100', { subcategoria: '', oferta: '2x1' }),
    prod('Ofertas', 'Carpeta N°3', '$ 1.875', { subcategoria: 'Carpetas', oferta: 'rebaja' }),
    prod('Ofertas', 'Cartuchera', '$ 4.200', { subcategoria: 'Cartucheras', oferta: 'rebaja' }),
    prod('Ofertas', 'Block de Notas', '$ 4.300', { subcategoria: '', oferta: '3x2' }),
  ]);
  for (const t of ['Papelería', 'Escritura', 'Otros']) {
    assert.doesNotMatch(html, new RegExp(`<h[23]>${t}</h[23]>`),
      `Ofertas no tiene que encabezar por subgrupo, y encabezó por "${t}"`);
  }
  // Y los tres siguen estando, en una sola grilla.
  for (const n of ['Cuaderno A4 Rayado', 'Block de Notas', 'Fotocopia B/N']) {
    assert.ok(html.includes(n), `falta ${n}`);
  }
  assert.equal((html.match(/class="product-grid"/g) || []).length, 1,
    'las ofertas tienen que quedar en una sola grilla');
  // Y ninguna cabecera, ni vacía. Sin esto, dejar la cabecera prendida
  // sobre el grupo único pasaba el test y pintaba un <h3>null</h3>:
  // el subgrupo de ese grupo es null a propósito.
  assert.doesNotMatch(html, /shop-group-head/,
    'la pantalla de todo el grupo no lleva cabecera de subgrupo');
  // Y sin corte en 4: el corte existe para que un subgrupo no se coma
  // la pantalla cuando hay varios. Con uno solo escondería ofertas que
  // antes se veían, que es lo contrario de lo que vino a arreglar.
  assert.doesNotMatch(html, /grupo-ver-mas/,
    'la pantalla de todo Ofertas no esconde productos detrás de "Ver más"');
  assert.doesNotMatch(html, /data-limitado/,
    'la grilla de Ofertas no va limitada');
});

test('al entrar a un subgrupo de Ofertas sí se encabeza', () => {
  // La excepción es sólo para la pantalla de todo el grupo. Si alguien
  // entra a un subgrupo puntual, el título dice en cuál está.
  const html = verTodo('Ofertas', [
    prod('Ofertas', 'Cuaderno A4 Rayado', '$ 2.000', { subcategoria: 'Papelería', oferta: '2x1' }),
  ], 'Papelería');
  assert.match(html, /<h[23]>Papelería<\/h[23]>/);
});

test('contar el clic nunca puede impedir que se abra WhatsApp', () => {
  // Escribir por WhatsApp es la única conversión de la página. El
  // contador es lo prescindible de los dos, así que el handler no
  // puede frenar el link por ningún motivo: ni con preventDefault, ni
  // devolviendo false, ni dejando que una excepción burbujee.
  //
  // El riesgo es real y silencioso: si el handler tirara antes de que
  // el navegador siga el link, la dueña no vería ningún error y el
  // botón simplemente no haría nada para algunos visitantes.
  // El handler del contador es el que se registra en captura (`, true`).
  // Antes la búsqueda arrancaba en el PRIMER document.addEventListener
  // ('click' del archivo y corría hasta el `}, true);` más cercano: al
  // agregarse otro handler de click más arriba —el del botón de
  // servicios, que sí hace preventDefault y debe hacerlo— el match se
  // comió los dos y el test falló culpando al contador. Mismo error que
  // el del aro de la chapa: el patrón no estaba anclado a su objeto.
  const bloque = html.match(
    /document\.addEventListener\('click',(?:(?!document\.addEventListener)[\s\S])*?\}, true\);/);
  assert.ok(bloque, 'no se encontró el handler que cuenta los clics');
  assert.equal((bloque[0].match(/addEventListener/g) || []).length, 1,
    'el match agarró más de un handler: el patrón volvió a desanclarse');

  assert.doesNotMatch(bloque[0], /preventDefault|return false/,
    'el handler del contador frena el link a WhatsApp');
  assert.match(bloque[0], /try\s*\{/,
    'el handler tiene que estar adentro de un try: si contar falla, el link abre igual');
});

test('el contador de clics está delegado, no enganchado link por link', () => {
  // Hay dieciocho enlaces a wa.me y varios los dibuja el JS después:
  // las tarjetas del mercadito y la barra del pedido. Con un listener
  // por link, los que nacen después quedarían sin contar y el número
  // del panel mentiría para abajo sin que nadie lo note.
  const bloque = (html.match(/document\.addEventListener\('click'[\s\S]*?\}, true\);/) || [])[0] || '';
  assert.match(bloque, /closest\(['"]a\[href\*=["']wa\.me/,
    'el contador tiene que reconocer el link por el href, desde document');
  // Pegado al argumento a propósito. Con un /sendBeacon/ suelto, el
  // test seguía verde cambiando la llamada por un fetch: la palabra
  // quedaba igual en el `if (navigator.sendBeacon)` que la guarda. El
  // mutante sobrevivió y se vio recién al probarlo.
  assert.match(bloque, /sendBeacon\(\s*['"]\/api\/clic/,
    'tiene que LLAMAR a sendBeacon: un fetch se cancela cuando el navegador se va a WhatsApp');
});


test('los servicios no se dibujan entre los productos, pero la pantalla de precios los tiene', async () => {
  // El pedido fue que las impresiones dejaran de ser "un producto más".
  // Salen de la grilla, pero tienen que seguir existiendo en el mapa que
  // alimenta la pantalla de precios, o el botón de la barra abre una
  // pantalla vacía.
  const { html, ventana } = await correrConApi([
    prod('Servicios', 'Fotocopia A4', '$ 100 c/u', { subcategoria: 'Blanco y negro' }),
    prod('Ofertas', 'Cuaderno A4 Rayado', '$ 2.000', { oferta: '2x1' }),
  ]);
  assert.doesNotMatch(html, /Fotocopia A4/,
    'el servicio volvió a la grilla de productos');
  assert.match(html, /Cuaderno A4 Rayado/,
    'el filtro se llevó puesto un producto que no es servicio');

  const mapa = ventana._neneko_home_products || {};
  assert.ok(mapa.Servicios, 'no hay clave Servicios: el botón abriría una pantalla vacía');
  assert.deepEqual(mapa.Servicios.map(p => p.nombre), ['Fotocopia A4']);
  assert.equal(mapa.Servicios[0].subcategoria, 'Blanco y negro',
    'sin subgrupo la pantalla no puede separar blanco y negro de color');
});

test('una oferta en un servicio no se lleva puesta la clave Servicios', async () => {
  // agruparProductos manda a "Ofertas" todo lo que tenga oferta puesta.
  // Si la clave saliera de ahí, el día que la dueña ponga un 2x1 en las
  // fotocopias el botón de la barra abriría una pantalla vacía. Por eso
  // se escribe aparte, y por eso esto se afirma.
  const { ventana } = await correrConApi([
    prod('Servicios', 'Fotocopia A4', '$ 100 c/u', { subcategoria: 'Blanco y negro', oferta: '2x1' }),
  ]);
  const mapa = ventana._neneko_home_products || {};
  assert.ok(mapa.Servicios && mapa.Servicios.length,
    'con una oferta puesta, el servicio desapareció de su propia pantalla');
});

test('el botón de la barra abre la pantalla de precios y no promete lo que no hay', () => {
  const banda = html.match(/<section class="services"[\s\S]*?<\/section>/)[0];
  const tarjetas = banda.match(/class="service"/g) || [];
  assert.ok(tarjetas.length >= 1, 'la barra se quedó sin servicios');
  // Cada tarjeta tiene que llevar a algún lado, que es lo único que no
  // se puede romper en silencio: una tarjeta sin destino se ve igual de
  // tocable y no hace nada.
  //
  // Pero el destino no es siempre el mismo, y por eso esto no se puede
  // escribir como "todas son <button data-ver-servicios>", que es como
  // estaba. La de fotocopias abre la pantalla de precios, que la arma
  // el JS y no tiene ancla adonde ir, así que es un <button> con el
  // marcador que escucha el handler. La de listas escolares va a
  // WhatsApp, que sí es una URL, así que es un <a> con href y anda sin
  // JavaScript. Lo que se afirma es que cada tarjeta tenga uno de los
  // dos, no cuál.
  const destinos = (banda.match(/<(?:button|a)[^>]*class="service"[^>]*>/g) || [])
    .filter((t) => /data-ver-servicios/.test(t) || /href="https?:\/\/[^"]+"/.test(t));
  assert.equal(tarjetas.length, destinos.length,
    'hay una tarjeta de servicio que no abre nada: ni data-ver-servicios ni un href');

  // Y la que va por href tiene que abrir en otra pestaña con rel, como
  // todos los links externos de la página.
  for (const t of banda.match(/<a[^>]*class="service"[^>]*>/g) || []) {
    assert.match(t, /rel="noopener"/, 'una tarjeta de servicio sale sin rel="noopener"');
    assert.match(t, /target="_blank"/, 'una tarjeta de servicio no abre en otra pestaña');
  }

  // El <a> de servicio tiene que estar excluido de la regla que le da
  // display:inline-block a todo link de wa.me, o pierde el flex de la
  // tarjeta y queda distinto al de al lado. Ya pasó tres veces con
  // otros elementos; ésta es la cuarta y está documentada en el CSS.
  if (/<a[^>]*class="service"[^>]*href="[^"]*wa\.me/.test(banda)) {
    assert.match(cssPelado, /a\[href\*="wa\.me"\][^,{]*:not\(\.service\)/,
      'el <a> de servicio no está excluido de la regla de wa.me: pierde el display:flex');
  }
  assert.match(html, /neneko_viewCategory\(GRUPO_SERVICIOS\)/,
    'el botón no abre la pantalla de precios de los servicios');
  // Los anillados y el plastificado no existen en el local.
  assert.doesNotMatch(html, /anillad|plastific/i, 'volvió un servicio que no se hace');
});

test('en la vista de categoría los títulos no saltan de nivel', () => {
  // El título de la categoría es un h1 porque esa pantalla esconde el
  // del hero y se quedaba sin encabezado de nivel 1 (lo marcó axe).
  // Hecho eso, los subgrupos tienen que ser h2: con h3 el nivel salta
  // de 1 a 3, que es la misma violación con otro nombre. En la portada,
  // en cambio, la sección ya es un h2 y ahí los grupos sí van en h3.
  const html = verTodo('Librería Escolar', [
    prod('Librería Escolar', 'Bic Cristal', '$ 100', { subcategoria: 'Escritura' }),
    prod('Librería Escolar', 'Carpeta N3', '$ 900', { subcategoria: 'Carpetas' }),
  ]);
  assert.match(html, /<h1[^>]*>Todo Librería Escolar<\/h1>/,
    'la vista de categoría se quedó sin encabezado de nivel 1');

  // Lo que hay que afirmar es que el nivel no SALTE, no que falte un
  // nivel concreto. Escrito como "que no haya ningún h3" sólo valía
  // mientras el nombre del producto era h4: en cuanto pasó a depender
  // de la cabecera, el test se puso rojo con el HTML correcto.
  const niveles = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => +m[1]);
  assert.ok(niveles.length > 1, 'no hay títulos que revisar');
  for (let i = 1; i < niveles.length; i++) {
    assert.ok(niveles[i] <= niveles[i - 1] + 1,
      `el nivel salta de h${niveles[i - 1]} a h${niveles[i]}: ${niveles.join(' → ')}`);
  }
});

test('sin subgrupo el nombre del producto no salta de nivel', () => {
  // Ofertas y Servicios no se subdividen, así que no hay cabecera de
  // subgrupo y el nombre del producto cuelga directo del h1 de la
  // pantalla. Con un h4 fijo el nivel saltaba de 1 a 4, que es lo que
  // encontró axe en la pantalla de fotocopias.
  const html = verTodo('Ofertas', [
    prod('Ofertas', 'Cuaderno A4', '$ 2.000', { oferta: '2x1' }),
  ]);
  const niveles = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => +m[1]);
  for (let i = 1; i < niveles.length; i++) {
    assert.ok(niveles[i] <= niveles[i - 1] + 1,
      `el nivel salta de h${niveles[i - 1]} a h${niveles[i]}: ${niveles.join(' → ')}`);
  }
});

// ============================================================
// Las dos barras flotantes de abajo, y el nombre de la tarjeta.
// Los dos salieron de mirar la página en un celular de verdad.
// ============================================================

const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

test('las barras flotantes no dibujan un rectángulo', () => {
  // La barra del CTA y la del pedido son la misma caja: una reemplaza
  // a la otra y no tiene que saltar nada. Las dos son fijas y pasan
  // por encima de todas las bandas, así que un fondo plano con una
  // línea arriba se recorta como un rectángulo apenas lo de atrás no
  // es --bg. Pasó sobre la sección blanca del catálogo, de punta a
  // punta, y se ve sólo en el celular: la barra aparece de 860 abajo.
  for (const sel of ['.sticky-cta', '.pedido-barra']) {
    const bloque = css.match(new RegExp(`\\${sel}\\{([^}]*)\\}`));
    assert.ok(bloque, `no encontré la regla de ${sel}`);
    const cuerpo = sinComentarios(bloque[1]);
    assert.match(cuerpo, /background:linear-gradient\(to top, ?var\(--bg\)/,
      `${sel} tiene un fondo plano: se corta como un rectángulo`);
    assert.doesNotMatch(cuerpo, /border-top:/,
      `${sel} volvió a tener una línea arriba, que es lo que marca el borde`);
    assert.doesNotMatch(cuerpo, /backdrop-filter:/,
      `${sel} difumina toda la caja, rectángulo incluido: vuelve el escalón`);
    // Y el aire de abajo, que no es estético: la barra del navegador
    // de iOS flota por encima de la página y es translúcida, así que
    // muestra lo que la página dibuja ahí. Si le queda botón turquesa
    // abajo, la barra se tiñe entera de turquesa y parece un error de
    // la página. Mide unos 50pt y flota unos 8 sobre el borde: su
    // techo está a unos 58. --s5 (24) más el inset del teléfono (34)
    // dan 58 en un iPhone, y 24 donde no hay barra abajo.
    assert.match(cuerpo, /padding-bottom:calc\(var\(--s5\) \+ env\(safe-area-inset-bottom/,
      `${sel} deja poco aire abajo: el botón queda atrás de la barra del navegador y la tiñe`);
  }
});

test('el nombre del producto se centra en el alto que le sobra', () => {
  // Las tarjetas de un renglón miden todas lo mismo y el pie va abajo
  // de todo, así que la holgura caía junta entre el nombre y la línea
  // del precio: una tarjeta con precio tachado trae un renglón más y
  // le sobran 12px, una sin tachar 24. El nombre quedaba pegado al
  // borde de la foto en unas sí y en otras no.
  // Hay seis reglas que tocan .product-content y la base no es la
  // primera, así que mirar sólo una da un resultado al azar: ese
  // mismo tropiezo ya había dejado pasar un botón chico en el panel.
  const reglas = [...sinComentarios(css).matchAll(/([^{}\n]*\.product-content)\{([^}]*)\}/g)]
    .map((m) => ({ sel: m[1].trim(), cuerpo: m[2] }));
  assert.ok(reglas.length, 'no encontré ninguna regla de .product-content');
  assert.ok(reglas.some((r) => /flex:1/.test(r.cuerpo)),
    'el bloque del nombre no se estira: la holgura se junta toda abajo');
  assert.ok(reglas.some((r) => /justify-content:center/.test(r.cuerpo)),
    'el nombre no se centra en el espacio que le queda');
  // Y que ninguna lo vuelva a pegar arriba más adelante.
  for (const r of reglas) {
    const jc = r.cuerpo.match(/justify-content:\s*([\w-]+)/);
    if (jc) assert.equal(jc[1], 'center',
      `${r.sel} alinea el nombre a ${jc[1]}: vuelve a quedar pegado a un borde`);
  }
});

test('hay un ancla sólida en el borde de abajo para la barra de iOS', () => {
  // Safari 26 decide el color de la franja que queda detrás de su barra
  // flotante mirando si hay un elemento fijo pegado al borde de abajo
  // con fondo sólido. Si lo encuentra, pinta esa franja con ese color;
  // si no, deja ver la página y la barra se tiñe con lo que pase por
  // ahí: azul marino sobre la franja de servicios, turquesa sobre el
  // botón de WhatsApp. Un fondo translúcido o con backdrop-filter no
  // cuenta, y la barra del botón tiene las dos cosas.
  assert.match(html, /<div class="ancla-barra" aria-hidden="true"><\/div>/,
    'no está el ancla: la barra de iOS vuelve a teñirse con la página');
  const regla = css.match(/\.ancla-barra\{([^}]*)\}/);
  assert.ok(regla, 'no encontré la regla del ancla');
  assert.match(regla[1], /position:fixed/, 'el ancla no es fija: Safari no la mira');
  assert.match(regla[1], /bottom:0/, 'el ancla no toca el borde de abajo');
  assert.match(regla[1], /background:var\(--bg\)/,
    'el ancla no tiene fondo sólido de token: translúcido no cuenta para Safari');
});

test('cada reseña visible tiene su par en el JSON-LD, y el promedio coincide', () => {
  // Las reseñas se escriben dos veces: en el HTML que lee la gente y
  // en el JSON-LD que lee Google. Nada las ataba, así que agregar una
  // en un solo lado no rompía nada y quedaba una página diciendo tres
  // cosas y un structured data diciendo dos.
  // La lista no se escribe acá: sale del archivo, así que una reseña
  // nueva queda cubierta sin que nadie toque el test.
  const visibles = [...html.matchAll(/<blockquote class="review">([\s\S]*?)<\/blockquote>/g)]
    .map(m => ({
      texto: (m[1].match(/<p>([\s\S]*?)<\/p>/) || ['', ''])[1].trim(),
      autor: (m[1].match(/<cite>([\s\S]*?)<\/cite>/) || ['', ''])[1].trim(),
    }));
  assert.ok(visibles.length >= 2, 'no encontré las reseñas visibles');

  for (const { texto, autor } of visibles) {
    assert.ok(texto && autor, 'una reseña visible quedó sin texto o sin firma');
    assert.ok(html.includes(`"reviewBody": "${texto}"`),
      `la reseña de ${autor} no está en el JSON-LD con el mismo texto`);
    assert.ok(html.includes(`"name": "${autor}"`),
      `${autor} no figura como autor en el JSON-LD`);
  }

  const enJsonLd = (html.match(/"reviewBody":/g) || []).length;
  assert.equal(enJsonLd, visibles.length,
    'el JSON-LD tiene otra cantidad de reseñas que la página');

  // Y el promedio, que está escrito en cuatro lugares: el JSON-LD, la
  // chapa del hero y el bloque grande de la sección de reseñas.
  const nota = (html.match(/"ratingValue": "(\d[.,]\d)"/) || [])[1];
  const cuenta = (html.match(/"reviewCount": "(\d+)"/) || [])[1];
  assert.ok(nota && cuenta, 'no encontré el promedio en el JSON-LD');
  const conComa = nota.replace('.', ',');
  assert.ok(html.includes(`<strong>${conComa}</strong>`),
    `la chapa del hero no dice ${conComa}`);
  assert.ok(html.includes(`<div class="score-num">${conComa}</div>`),
    `el bloque de reseñas no dice ${conComa}`);
  assert.equal((html.match(new RegExp(`${cuenta} reseñas en Google`, 'g')) || []).length, 2,
    `las dos menciones de "${cuenta} reseñas en Google" no coinciden con el JSON-LD`);

  // Y el título de la sección, que también lleva la cifra escrita en
  // la prosa. Decía "Casi 100" cuando eran 97; al pasar a 100 quedó
  // diciendo "casi" de un número exacto. Cualquier número que aparezca
  // ahí tiene que ser el mismo que el del JSON-LD.
  const titulo = (html.match(/<h2>([^<]*reseñas nos respaldan)<\/h2>/) || [])[1];
  assert.ok(titulo, 'no encontré el título de la sección de reseñas');
  for (const n of titulo.match(/\d+/g) || []) {
    assert.equal(n, cuenta,
      `el título dice "${titulo}" y el JSON-LD cuenta ${cuenta} reseñas`);
  }
  assert.doesNotMatch(titulo, /casi/i,
    `el título dice "${titulo}": la cifra es exacta, no aproximada`);
});

test('las bandas de la página alternan: nunca dos seguidas del mismo color', () => {
  // La página es una pila de bandas que van alternando fondo claro y
  // fondo oscuro. Ese ritmo es lo que hace que se lean como secciones
  // distintas; dos seguidas del mismo color se funden en un bloque
  // largo y se pierde el corte.
  // Es justo lo que un reordenamiento rompe sin avisar: mover una
  // sección de lugar no falla, sólo deja dos claras pegadas. Pasó al
  // intercambiar Quiénes somos con Novedades y Ofertas, que por suerte
  // comparten fondo; con cualquier otro par no habría salido gratis.
  // La lista no se escribe acá: sale del archivo en el orden en que
  // están, así que una sección nueva queda cubierta sola.
  const bandas = [...html.matchAll(/<section([^>]*)>/g)].map((m) => {
    const id = (m[1].match(/id="([^"]+)"/) || [, 'sin id'])[1];
    const fondo = (m[1].match(/background:\s*([^;"]+)/) || [, 'var(--bg)'])[1].trim();
    return { id, fondo };
  });
  assert.ok(bandas.length >= 6, `esperaba varias secciones y encontré ${bandas.length}`);
  for (let i = 1; i < bandas.length; i++) {
    assert.notEqual(bandas[i].fondo, bandas[i - 1].fondo,
      `"${bandas[i - 1].id}" y "${bandas[i].id}" quedaron seguidas con el mismo fondo (${bandas[i].fondo})`);
  }
});

test('las texturas salen de tokens y no pisan el contenido', () => {
  // Cuatro tramas, una por superficie. Lo que este test protege no es
  // el dibujo —eso se juzga mirando— sino las tres cosas que al
  // romperse no se notan.
  const capas = [
    ['.hero', 'el hero'],
    ['section\\[style\\*="var\\(--surface\\)"\\]', 'las bandas claras'],
    ['section\\[style\\*="var\\(--surface-inv-2\\)"\\]', 'las bandas oscuras'],
    ['\\.site-footer', 'el pie'],
  ];
  // Se exige que cada capa tenga una regla PROPIA con su dibujo, no
  // sólo que el selector aparezca. Las cuatro comparten una regla
  // agrupada que las posiciona, y esa agrupada termina justo con
  // ".site-footer::before{": buscando el selector a secas, borrar la
  // regla del pie no se notaba. Lo encontró el mutante, no la lectura.
  const propia = (sel) => [...cssPelado.matchAll(new RegExp(`${sel}::before\\{([^}]*)\\}`, 'g'))]
    .map((m) => m[1]).filter((cuerpo) => /background-image:/.test(cuerpo));
  for (const [sel, qué] of capas) {
    assert.equal(propia(sel).length, 1,
      `${qué} se quedó sin su propia textura (${sel}::before con background-image)`);
  }

  // 1. Ningún color literal: las tramas salen de tokens, que es lo que
  //    hace que el modo oscuro no necesite una segunda versión.
  const bloque = cssPelado.slice(cssPelado.indexOf('.hero::before'));
  const trozo = bloque.slice(0, bloque.indexOf('@media'));
  assert.doesNotMatch(trozo, /#[0-9a-f]{3,8}\b/i,
    'una textura escribió un color literal en vez de salir de un token');
  assert.doesNotMatch(trozo, /\brgba?\(/i,
    'una textura escribió un color literal en vez de salir de un token');

  // 2. Los tokens de trama tienen su par oscuro, como todos.
  const claro = cssPelado.slice(cssPelado.indexOf(':root{'));
  const oscuro = cssPelado.slice(cssPelado.indexOf('prefers-color-scheme: dark'));
  for (const t of ['--trama', '--trama-inv']) {
    assert.ok(new RegExp(`${t}\\s*:`).test(claro), `falta ${t} en :root`);
    assert.ok(new RegExp(`${t}\\s*:`).test(oscuro), `${t} no tiene par en el modo oscuro`);
  }

  // 3. Van en un ::before y nunca se comen un toque. La capa cubre la
  //    banda entera, así que sin pointer-events:none se tragaría cada
  //    tap de la sección y nada avisaría: los botones simplemente
  //    dejarían de responder.
  for (const [sel, qué] of capas) {
    const regla = cssPelado.match(new RegExp(`${sel}::before\\{([^}]*)\\}`))[1];
    const comunes = cssPelado.match(/\.hero::before,[\s\S]*?\{([^}]*)\}/);
    const todo = regla + (comunes ? comunes[1] : '');
    assert.match(todo, /pointer-events:none/,
      `la textura de ${qué} se puede comer los toques de la sección`);
  }

  // Y el archivo del grano existe de verdad: una url(...) que no está
  // no rompe nada, sólo deja la banda sin textura.
  assert.match(cssPelado, /url\(grano\.svg\)/, 'cambió la ruta del grano');
  assert.ok(fs.existsSync(new URL('../src/grano.svg', import.meta.url)),
    'falta src/grano.svg: la banda oscura se queda sin grano y nadie se entera');
});

test('el monograma de la barra degrada y se despega de la píldora', () => {
  // La marca de la barra es el mismo archivo que el favicon, que trae
  // su propio modo oscuro adentro. Tres cosas que al romperse no se
  // notan mirando la página en un solo estado.
  const marca = html.match(/<a class="brand" href="\.\/">([\s\S]*?)<\/a>/);
  assert.ok(marca, 'no encontré la marca de la barra');
  const img = marca[1].match(/<img[^>]*>/);
  assert.ok(img, 'la barra se quedó sin el monograma');

  // 1. Degrada si el archivo no está. Es la regla de la casa desde que
  //    logo.png se borró y quedaron tres etiquetas apuntándole: la
  //    página estuvo meses sin favicon y nadie lo vio.
  assert.match(img[0], /onerror="this\.remove\(\)"/,
    'el monograma no se borra solo si falta el archivo: queda un icono roto');
  assert.ok(fs.existsSync(new URL('../src/favicon.svg', import.meta.url)),
    'falta src/favicon.svg, al que apunta la marca de la barra');

  // 2. alt vacío: el nombre ya está en el <span> del mismo link, así que
  //    un alt escrito lo haría decir dos veces a un lector de pantalla.
  assert.match(img[0], /alt=""/,
    'el monograma tiene alt con texto y el nombre queda duplicado en el link');
  assert.match(marca[1], /<span>Librería Neneko<\/span>/,
    'si se va el nombre escrito, el alt vacío deja el link sin nombre accesible');

  // 3. El aro sobre banda oscura. El SVG reacciona al tema del sistema
  //    y la píldora a la banda que tiene detrás: en modo claro sobre
  //    oscuro la baldosa queda en 1,92:1 contra la píldora, abajo del
  //    3:1 de un elemento de interfaz. Con aro da 9,15 y 11,68.
  const aro = cssPelado.match(/\.navbar\[data-sobre="oscuro"\] \.brand img\{([^}]*)\}/);
  assert.ok(aro, 'se fue el aro del monograma sobre las bandas oscuras');
  assert.match(aro[1], /box-shadow:[^;]*var\(--/,
    'el aro no sale de un token');
  assert.doesNotMatch(aro[1], /#[0-9a-f]{3,8}\b|\brgba?\(/i,
    'el aro escribió un color literal');
});

test('la maqueta la abre el visitante, no el local', () => {
  // La maqueta existe para mostrar lo que el visitante va a hacer, y lo
  // que va a hacer es escribir él. Abría el local con un "¿en qué te
  // puedo ayudar?", o sea una burbuja a la izquierda: la primera cosa
  // que se veía era el negocio hablando solo.
  const demo = js.match(/async function playDemo\(\)\{([\s\S]*?)\n  \}/);
  assert.ok(demo, 'no encontré playDemo');
  const primera = demo[1].match(/addBubble\([^)]*'(user|bot)'\)/);
  assert.ok(primera, 'playDemo no dibuja ninguna burbuja');
  assert.equal(primera[1], 'user',
    'la primera burbuja de la maqueta la manda el local y no el visitante');

  // El estado quieto de prefers-reduced-motion dibuja lo mismo: si se
  // le agrega un saludo del local ahí, la maqueta arranca distinto
  // según la preferencia del sistema y nadie lo ve.
  const quieto = js.slice(js.indexOf('if(menosMovimiento)', js.indexOf('playDemo();')));
  assert.doesNotMatch(quieto.slice(0, 400), /addBubble\([^)]*'bot'\)\s*;/,
    'el estado sin animación abre con una burbuja del local');

  // El orden de las preguntas. Primero el servicio que trae a la
  // mayoría, después el horario.
  const seq = js.match(/const SEQUENCE = \[([\s\S]*?)\];/);
  assert.ok(seq, 'no encontré SEQUENCE');
  const preguntas = [...seq[1].matchAll(/user:\s*"([^"]*)"/g)].map((m) => m[1]);
  assert.ok(/impres|imprim/i.test(preguntas[0]),
    `la primera pregunta tendría que ser por las impresiones, y es: ${preguntas[0]}`);
  assert.ok(/hora/i.test(preguntas[1]),
    `la segunda pregunta tendría que ser por el horario, y es: ${preguntas[1]}`);
});

test('las reseñas entran todas en un renglón', () => {
  // Con tres reseñas y un tope de 380 por columna entraban dos arriba y
  // una sola abajo, y un renglón con un hueco se lee como si faltara
  // una. El tope es lo que hay que no volver a poner.
  const g = cssPelado.match(/\.review-grid\{([^}]*)\}/);
  assert.ok(g, 'no encontré .review-grid');
  const cols = g[1].match(/grid-template-columns:([^;]*)/);
  assert.ok(cols, '.review-grid se quedó sin columnas');
  assert.doesNotMatch(cols[1], /minmax\([^)]*\d+px\s*\)/,
    'la columna de reseñas volvió a tener un tope en px: con tres, la tercera cae sola');
  assert.match(cols[1], /auto-fit/,
    'las columnas de reseñas dejaron de salir de la cantidad que haya');

  // Y que la cantidad del HTML no quede escrita en el CSS: pasamos de
  // dos reseñas a tres y vamos a volver a pasar.
  assert.doesNotMatch(cols[1], /repeat\(\s*\d/,
    'la cantidad de columnas quedó escrita a mano y se desincroniza del HTML');
});


// Los dos tests de acá abajo buscan en `todoElJs` y no en `js`: el
// módulo de la lista de pedido vive en el TERCER bloque <script> del
// archivo, y `js` es sólo el primero. Es la misma trampa que este repo
// ya documentó —18 KB de la lista de pedido que no leía ningún test— y
// la volví a morder escribiéndolos. Los dos salieron rojos con el
// código correcto, que por suerte es ruidoso.
test('la lista se puede cargar escribiendo, y cruza con el catálogo', () => {
  // El campo de texto libre existe por las listas del colegio: la mitad
  // de los renglones de una lista no son productos del catálogo, y sin
  // esto había que escribirlos aparte, o sea romper la lista en dos
  // mensajes.
  const form = html.match(/<form class="pedido-agregar"[\s\S]*?<\/form>/);
  assert.ok(form, 'se fue el campo para cargar la lista escribiendo');
  assert.match(form[0], /<input[^>]*list="pedido-sugerencias"/,
    'el campo perdió el datalist: se queda sin el cruce con el catálogo');
  assert.match(form[0], /<button[^>]*type="submit"/,
    'el botón de agregar no manda el formulario, así que Enter deja de cargar');
  assert.match(html, /<datalist id="pedido-sugerencias">/,
    'falta el datalist al que apunta el campo');
  assert.match(form[0], /<label class="sr-only" for="pedido-libre"/,
    'el campo se quedó sin etiqueta');

  // La trampa de las cuatro veces: un input o un button al que la
  // regla le da sólo las medidas se queda con la piel del navegador,
  // #3B3B3B de noche. Las cuatro se encontraron en modo oscuro.
  for (const sel of ['\\.pedido-agregar input', '\\.pedido-agregar-btn']) {
    const r = cssPelado.match(new RegExp(sel + '\\{([^}]*)\\}'));
    assert.ok(r, `no encontré la regla de ${sel}`);
    assert.match(r[1], /background:/, `${sel} no declara fondo: se queda con la piel del navegador`);
    assert.match(r[1], /color:/, `${sel} no declara color de texto`);
    assert.doesNotMatch(r[1], /#[0-9a-f]{3,8}\b|\brgba?\(/i, `${sel} escribió un color literal`);
  }

  // El catálogo viene agrupado por categoría, o sea un OBJETO y no un
  // array. Escribirlo como array reventó en la primera prueba en el
  // navegador y ningún test lo notó, porque el DOM de los tests no
  // tiene catálogo. Lo que se afirma es que no se vuelva a dar por
  // sentada la forma.
  assert.match(todoElJs, /function aplanar\(x\)\{[\s\S]*?Object\.values\(x\)/,
    'el cruce volvió a dar por sentado que el catálogo es un array');
  assert.match(todoElJs, /aplanar\(window\._neneko_menu_products\)/,
    'el cruce dejó de mirar el catálogo del menú');
  assert.match(todoElJs, /aplanar\(window\._neneko_home_products\)/,
    'el cruce dejó de mirar el catálogo de la portada');

  // Un renglón que no está en el catálogo entra SIN precio. Poner uno
  // inventado es peor que no poner ninguno: el mensaje que le llega a
  // la dueña es el que va a preparar.
  const alta = todoElJs.match(/pedido\.set\(txt, \{([^}]*)\}\)/);
  assert.ok(alta, 'no encontré el alta del renglón de texto libre');
  assert.match(alta[1], /precio:\s*''/,
    'el renglón de texto libre entra con un precio que nadie puso');
});

test('la tarjeta de listas escolares sigue andando sin JavaScript', () => {
  const banda = html.match(/<section class="services"[\s\S]*?<\/section>/)[0];
  const t = banda.match(/<a[^>]*data-lista-escolar[^>]*>/);
  assert.ok(t, 'la tarjeta de listas escolares perdió su marcador');
  // Es un <a> con href de verdad y no un <button>: con JavaScript abre
  // el panel para armar la lista, y sin JavaScript lleva al chat. Si
  // se convierte en <button>, el que no tiene JS se queda sin nada.
  assert.match(t[0], /href="https:\/\/wa\.me\/\d+/,
    'la tarjeta dejó de tener un destino propio: sin JS no lleva a ningún lado');
  assert.match(todoElJs, /closest\('\[data-lista-escolar\]'\)/,
    'nadie escucha la tarjeta de listas escolares');
  assert.match(todoElJs, /\[data-lista-escolar\][\s\S]{0,400}?preventDefault\(\)/,
    'la tarjeta abre el panel y además se va a WhatsApp');
});

test('el contador de servicios no se escribe a sí mismo en bucle', () => {
  // ESTE es el test que importa de los de acá abajo. Hay un
  // MutationObserver sobre la zona de productos que llama a pintar()
  // en cada cambio del DOM. pintar() dibuja los contadores, así que
  // escribir el número siempre —y no sólo cuando cambia— es un bucle
  // infinito: pintar escribe, el observer ve el cambio, llama a
  // pintar. La página quedaba congelada al abrir Servicios y el
  // navegador no respondía más.
  //
  // La guarda ya existía para el texto del botón "Sumar", puesta por
  // el mismo motivo, y la leí sin registrar para qué era. No la
  // encontró ningún test: la encontró el navegador, colgado.
  assert.match(todoElJs, /new MutationObserver\(function\(\)\{ pintar\(\); \}\)/,
    'cambió el observer: revisá si los contadores todavía pueden entrar en bucle');

  const fn = todoElJs.match(/function pintarContadores\(\)\{([\s\S]*?)\n    \}/);
  assert.ok(fn, 'no encontré pintarContadores');
  // Toda escritura de textContent adentro tiene que estar guardada por
  // una comparación con lo que ya dice.
  const escrituras = [...fn[1].matchAll(/(\w+)\.textContent = (\w+)/g)];
  assert.ok(escrituras.length >= 2, 'pintarContadores dejó de escribir los contadores');
  for (const [, quien, que] of escrituras) {
    const guarda = new RegExp(`${quien}\\.textContent !== ${que}`);
    assert.match(fn[1], guarda,
      `pintarContadores escribe ${quien}.textContent sin comparar antes: `
      + 'con el MutationObserver eso es un bucle infinito y cuelga la página');
  }
});

test('la pantalla de servicios cuenta y muestra el total, sin inventarlo', () => {
  // Una fotocopia no se pide de a una: se piden treinta, y lo que la
  // persona quiere saber antes de escribir es cuánto le sale.
  assert.match(js, /const contadorServicio = /, 'se fue el contador de servicios');
  assert.match(js, /esServicioVista \? contadorServicio\(/,
    'las tarjetas de servicio dejaron de usar el contador');
  assert.match(js, /const esServicioVista = categoryName === GRUPO_SERVICIOS;/,
    'el contador dejó de limitarse a la pantalla de Servicios');

  // El total se calcula al dibujar y no se guarda, por el mismo motivo
  // que el porcentaje de la oferta: guardado, cambiar el precio desde
  // el panel dejaría un total diciendo otra cosa que el precio de al
  // lado.
  assert.match(todoElJs, /monto \* cant/, 'el total dejó de calcularse');
  assert.doesNotMatch(js, /data-total-guardado|totalGuardado/, 'el total se está guardando');

  // Y sin precio no hay total: "Consultar" no es un número, y un total
  // inventado al lado de un precio que no existe es peor que nada.
  assert.match(todoElJs, /\(cant > 0 && monto !== null\)/,
    'el total se dibuja aunque no haya precio con qué calcularlo');

  // Un solo parser de precios en toda la página.
  assert.match(js, /window\._nenekoMonto = montoCanonico;/,
    'se dejó de compartir el parser de precios');
  const parsers = (todoElJs.match(/match\(\/\(\\d\[\\d\.\]\*\)/g) || []).length;
  assert.equal(parsers, 1, `hay ${parsers} parsers de precio: se van a desincronizar`);

  // Los renglones entran a la lista de pedido de siempre, no a una
  // segunda lista.
  assert.doesNotMatch(todoElJs, /const servPedido|servicios\s*=\s*new Map\(\)/,
    'el contador se armó una lista propia en vez de usar la que ya hay');
});

test('la lista del colegio es otra cara de la misma lista, no una segunda lista', () => {
  // Es la regla que decide todo lo demás: un solo Map, un solo
  // guardado, un solo mensaje. Dos listas separadas serían dos
  // lugares donde se pierde un producto y dos mensajes que mandar.
  assert.equal((todoElJs.match(/let pedido = leer\(\)|const LLAVE =/g) || []).length, 2,
    'apareció un segundo almacén de pedido');
  assert.doesNotMatch(todoElJs, /pedidoEscolar\s*=\s*new Map|listaEscolar\s*=\s*new Map/,
    'la lista del colegio se armó su propio Map');

  // El modo es una cara, y vive en un atributo del panel.
  assert.match(todoElJs, /panel\.dataset\.modo = modoEscolar \? 'escolar' : 'normal'/,
    'el panel dejó de marcar en qué modo está');
  assert.match(html, /data-modo="normal"/, 'el panel no arranca en modo normal');

  // Las dos puertas de entrada, cada una con su modo.
  assert.match(todoElJs, /\[data-lista-escolar\]'\)[\s\S]{0,120}abrir\(true\)/,
    'la tarjeta de listas escolares dejó de abrir el modo escolar');
  assert.match(todoElJs, /pastilla\.addEventListener\('click', function\(\)\{ abrir\(false\); \}\)/,
    'la pastilla del carrito tiene que abrir en modo normal. Ojo: '
    + 'addEventListener le pasa el evento como primer argumento y un '
    + 'MouseEvent es verdadero, así que `abrir` pelado abre siempre en escolar');
});

test('lo del colegio se agrupa, en la pantalla y en el mensaje', () => {
  // Una lista son quince o veinte renglones. Mezclados con un cuaderno
  // suelto el carrito es una pared y el mensaje que recibe la dueña
  // también.
  // DOS lugares marcan, y hay que exigir los dos: el renglón que
  // cruzó con el catálogo y el que se escribió a mano. Con un solo
  // /escolar: modoEscolar/ el test daba verde habiendo perdido la
  // marca en uno de los dos, y lo que cruzaba con el catálogo se iba
  // al grupo equivocado. El mutante sobrevivió así.
  assert.equal((todoElJs.match(/escolar: modoEscolar/g) || []).length, 2,
    'los dos caminos que suman a la lista del colegio —el que cruza con '
    + 'el catálogo y el de texto libre— tienen que marcar el renglón');
  assert.match(todoElJs, /escolar: i\.escolar === true/,
    'la marca no sobrevive a una recarga');

  // En pantalla.
  assert.match(todoElJs, /const partido = delCole\.length && sueltos\.length;/,
    'la pantalla dejó de partir la lista en dos grupos');
  assert.match(todoElJs, /titulo\('Pedido escolar'/, 'se fue el título del grupo escolar');

  // Y en el mensaje, que es lo que la dueña va a preparar.
  assert.match(todoElJs, /'Lista del colegio:'/, 'el mensaje dejó de separar la lista');
  assert.match(todoElJs, /'Y aparte:'/, 'el mensaje no separa lo que no es de la lista');

  // Los títulos sólo con DOS grupos: con la lista sola, un título
  // arriba de todo lo que hay no separa nada y repite el encabezado.
  assert.match(todoElJs, /const encabezado = !partido \? ''/,
    'los títulos del mensaje dejaron de depender de que haya dos grupos');

  // Y no cuentan como producto para el TOPE, pero sí entran en la
  // prueba de largo del link, que es lo que de verdad corta.
  assert.match(todoElJs, /const nuevos = encabezado \? \[encabezado, r\] : \[r\];/,
    'el título dejó de entrar en la prueba de largo del link');
  assert.doesNotMatch(todoElJs, /if\(encabezado\) entraron\+\+/,
    'un título está contando como producto');
});

test('con el panel abierto hay un solo CTA, y la fila respeta el canal', () => {
  // La barra flotante traía su propio "Pedir N productos" y se quedaba
  // abajo del panel abierto, que adentro tiene "Pedir por WhatsApp".
  // Dos CTA principales a la vez, que es justo lo que prohíbe la guía
  // del proyecto. El body ya traía el atributo desde que existe el
  // panel; lo que faltaba era que alguna regla lo usara.
  assert.match(css, /body\[data-pedido-abierto="true"\] \.pedido-barra\{[^}]*transform:translateY/,
    'la barra volvió a quedarse visible abajo del panel abierto');
  assert.match(todoElJs, /document\.body\.dataset\.pedidoAbierto = 'true'/,
    'nadie marca que el panel está abierto');

  // Y el canal lateral: la cabeza, la lista y el pie usan --s5, y la
  // fila de texto colgaba del panel sin ninguno. Medido a 390, el
  // campo arrancaba en x=0 y "Agregar" terminaba exactamente en 390,
  // cortado contra el borde de la pantalla.
  const fila = css.match(/\.pedido-agregar\{[^}]*\}/)[0];
  assert.match(fila, /padding:0 var\(--s5\)/,
    'la fila de texto libre volvió a quedarse sin canal lateral');
});

test('el pie firma quién hizo el sitio, con un link usable', () => {
  // Va en el lugar donde antes estaba el horario, y es un link entero
  // —rótulo y logo— para que todo el bloque sea tocable.
  const firma = html.match(/<a class="footer-firma"[\s\S]*?<\/a>/);
  assert.ok(firma, 'se fue la firma del pie');
  assert.match(firma[0], /href="https:\/\/insegna\.ar\/"/, 'la firma perdió su link');
  assert.match(firma[0], /rel="noopener"/,
    'el link de la firma sale del sitio y necesita rel="noopener"');
  assert.match(firma[0], /Sitio hecho por/, 'se fue el rótulo de la firma');

  // La palabra "Insegna" la pone el logo, no el texto, así que el nombre
  // accesible del link tiene que salir del aria-label del SVG. Sin él, un
  // lector de pantalla anuncia "Sitio hecho por" y nada más: el crédito
  // deja de decir de quién es.
  assert.match(firma[0], /class="firma-wm"[^>]*aria-label="Insegna"/,
    'el logo perdió su aria-label y el link ya no dice de quién es');
  assert.match(firma[0], /class="firma-wm"[^>]*role="img"/,
    'el logo necesita role="img" para que el aria-label cuente');

  // Inline y no un <img>: el archivo no se cachea aparte, pero tampoco
  // pide una conexión más para 8 KB. Lo que sí importa es que no vuelva
  // a entrar el original de 26 KB, que son los mismos contornos con
  // quince decimales de precisión que a 108 px no se ven.
  assert.ok(firma[0].includes('<svg'), 'el logo dejó de ser SVG inline');
  assert.ok(firma[0].length < 12000,
    'el logo creció: volvió el archivo sin redondear, 26 KB para un crédito');

  const regla = (sel) => {
    // Anclado a principio de renglón: `/\.firma-marca\{/` suelto agarraba
    // primero `.footer-firma:hover .firma-marca{`, que termina con el mismo
    // sufijo. Pasó dos veces en este archivo y una en el script que armaba
    // las variantes para elegir esta firma.
    const m = css.match(new RegExp(`^\\${sel}\\{[^}]*\\}`, 'm'));
    assert.ok(m, `no está la regla ${sel}`);
    return m[0];
  };
  assert.match(regla('.firma-rotulo'), /color:var\(--text-inv-2\)/,
    'el rótulo no declara color y se queda con la piel del navegador');
  assert.match(regla('.footer-firma'), /padding:var\(--s2\) var\(--s3\)/,
    'la firma perdió su área de toque');
});

test('la cursiva de la firma es de verdad, no inclinada a la fuerza', () => {
  // Dos mitades que se tienen que mover juntas: la regla pide cursiva y el
  // pedido de Google Fonts la trae. Si se separan, el navegador fabrica una
  // inclinando la redonda, y en pantalla eso se ve torcido.
  const r = css.match(/^\.firma-rotulo\{[^}]*\}/m);
  assert.ok(r, 'no está la regla del rótulo');
  assert.match(r[0], /font-style:\s*italic/, 'el rótulo dejó de ser cursiva');
  assert.match(r[0], /font-family:'IBM Plex Sans'/,
    'Bricolage no tiene cursiva: Google Fonts rechaza el pedido, así que acá no va');

  // La red de seguridad: con synthesis en none, una cursiva que no existe
  // sale derecha en vez de salir torcida. El problema se ve.
  assert.match(r[0], /font-synthesis:\s*none/,
    'sin font-synthesis:none, una cursiva que falte se fabrica y se ve torcida');

  // Y la familia tiene que pedirse CON el eje ital, o no hay qué usar.
  const fuentes = html.match(/fonts\.googleapis\.com\/css2\?[^"']+/g) || [];
  assert.ok(fuentes.length >= 2, 'faltan los pedidos de fuentes (link y noscript)');
  for(const u of fuentes){
    assert.match(u, /IBM\+Plex\+Sans:ital,wght@[^&]*1,400/,
      'el pedido de Plex Sans perdió la cursiva: ' + u);
  }
});

test('la página dice quién atiende consultas y reclamos', () => {
  // Artículo 6 de la Disposición 954/2025: la página tiene que informar
  // el canal para consultas y reclamos y el área responsable de la
  // atención. Acá el área es la librería, que es la verdad.
  const linea = html.match(/<li class="fc-atencion">([\s\S]*?)<\/li>/);
  assert.ok(linea, 'se fue la línea de consultas y reclamos');
  const texto = linea[1].replace(/\s+/g, ' ').trim();
  assert.match(texto, /[Cc]onsultas y reclamos/, 'no nombra las consultas y los reclamos');
  assert.match(texto, /WhatsApp/, 'no dice por dónde se reclama');
  assert.match(texto, /librería/, 'no dice quién responde');

  // Y NO escribe el horario: sale de HORARIOS como todo lo demás. Una
  // hora escrita a mano acá sería la quinta vez que la página se
  // contradice sola.
  assert.doesNotMatch(texto, /\d{1,2}[:.]\d{2}/,
    'la línea de atención tiene un horario escrito a mano: tiene que salir de HORARIOS');

  // Renglón entero: en celular la lista de contacto va en fila y sin
  // esto la frase entra como una columna más, estrangulada.
  assert.match(css.match(/\.fc-atencion\{[^}]*\}/)[0], /flex-basis:100%/,
    'la línea de atención volvió a entrar como columna en la fila de contacto');
});
