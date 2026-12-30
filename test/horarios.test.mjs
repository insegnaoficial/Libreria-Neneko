// Tests de los horarios y del sistema de color.
//
// Existen por una razón concreta: el bloque de horarios y su visibilidad en
// modo oscuro se rompieron varias veces seguidas. Las dos causas eran
// estructurales, así que se pueden afirmar desde un test:
//
//   1. El horario estaba escrito a mano en tres lugares (tabla, cartel de
//      "abierto ahora", footer) y se desincronizaban entre sí.
//   2. Los colores del modo oscuro se definían salteados, así que algún
//      borde quedaba con el valor del modo claro y no se veía.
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

// Reemplaza Intl para poder pararnos en un día y una hora concretos. El
// script solo le pide weekday/hour/minute, así que con esto alcanza.
function IntlCongelado(weekday, hora, minuto){
  return {
    DateTimeFormat: class {
      formatToParts(){
        return [
          { type: 'weekday', value: weekday },
          { type: 'hour',    value: String(hora).padStart(2, '0') },
          { type: 'minute',  value: String(minuto).padStart(2, '0') },
        ];
      }
    },
  };
}

// Corre el script con el reloj congelado y devuelve sus funciones.
function enElMomento(weekday, hora, minuto){
  const filas = [];
  const ctx = {
    console,
    document: {
      getElementById: (id) => (id === 'horariosBody'
        ? { set innerHTML(v){ filas.push(v); }, get innerHTML(){ return filas.at(-1) ?? ''; } }
        : null),
      querySelector: () => ({ style: {}, getAttribute: () => null, setAttribute() {} }),
      querySelectorAll: () => [],
      elementFromPoint: () => null,
      addEventListener() {},
      documentElement: { getAttribute: () => null, setAttribute() {} },
      hidden: false,
    },
    window: { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {} },
    requestAnimationFrame: (f) => f(),
    IntersectionObserver: class { observe() {} unobserve() {} },
    setTimeout, clearTimeout, AbortController,
    setInterval: () => 0, clearInterval: () => {},
    Intl: IntlCongelado(weekday, hora, minuto),
    fetch: async () => { throw new Error('sin red en los tests'); },
  };
  vm.createContext(ctx);
  vm.runInContext(js, ctx);
  return { ...ctx, tablaRenderizada: filas.at(-1) ?? '' };
}

// Lo que devuelve el script vive en el realm del vm, así que sus objetos y
// arrays tienen otro prototipo y deepEqual (que en assert/strict es estricto)
// los rechaza aunque el contenido sea idéntico. Esto los trae de vuelta.
const plano = (v) => JSON.parse(JSON.stringify(v));

// ---------------------------------------------------------------------------
// Agrupación de días
// ---------------------------------------------------------------------------

test('los días con el mismo horario se agrupan en una sola fila', () => {
  const { filasDeHorario } = enElMomento('Wed', 10, 0);
  const filas = filasDeHorario();
  assert.equal(filas.length, 3, 'esperaba lunes a viernes, sábado y domingo');
  assert.equal(filas[0].etiqueta, 'Lunes a viernes');
  assert.equal(filas[1].etiqueta, 'Sábado');
  assert.equal(filas[2].etiqueta, 'Domingo');
});

test('la semana arranca el lunes, no el domingo', () => {
  const { filasDeHorario } = enElMomento('Wed', 10, 0);
  assert.deepEqual(plano(filasDeHorario()[0].dias), [1, 2, 3, 4, 5]);
});

test('el domingo queda sin bloques, que es como se dibuja "Cerrado"', () => {
  const { filasDeHorario } = enElMomento('Wed', 10, 0);
  assert.deepEqual(plano(filasDeHorario().at(-1).bloques), []);
});

// ---------------------------------------------------------------------------
// Abierto / cerrado
// ---------------------------------------------------------------------------

test('martes 14:00 — abierto, y dice hasta cuándo', () => {
  const { estadoDelLocal } = enElMomento('Tue', 14, 0);
  assert.deepEqual(plano(estadoDelLocal()), { abierto: true, texto: 'Abierto ahora · hasta 20:30' });
});

test('martes 11:00 — todavía no abrió, avisa a qué hora abre', () => {
  const { estadoDelLocal } = enElMomento('Tue', 11, 0);
  assert.deepEqual(plano(estadoDelLocal()), { abierto: false, texto: 'Cerrado · abre 11:30' });
});

test('martes 11:30 — el minuto de apertura ya cuenta como abierto', () => {
  assert.equal(enElMomento('Tue', 11, 30).estadoDelLocal().abierto, true);
});

test('martes 20:29 — todavía abierto un minuto antes de cerrar', () => {
  assert.equal(enElMomento('Tue', 20, 29).estadoDelLocal().abierto, true);
});

test('martes 20:30 — la hora de cierre ya cuenta como cerrado', () => {
  assert.equal(enElMomento('Tue', 20, 30).estadoDelLocal().abierto, false);
});

test('martes 21:00 — cerrado por hoy, abre mañana', () => {
  const { estadoDelLocal } = enElMomento('Tue', 21, 0);
  assert.deepEqual(plano(estadoDelLocal()), { abierto: false, texto: 'Cerrado · abre mañana 11:30' });
});

// El sábado cierra más temprano que el resto: vale la pena afirmar su borde
// aparte del de los días de semana.
test('sábado 15:29 — todavía abierto un minuto antes de cerrar', () => {
  assert.equal(enElMomento('Sat', 15, 29).estadoDelLocal().abierto, true);
});

test('sábado 16:00 — ya cerró y el domingo no abre, así que salta al lunes', () => {
  const { estadoDelLocal } = enElMomento('Sat', 16, 0);
  assert.deepEqual(plano(estadoDelLocal()), { abierto: false, texto: 'Cerrado · abre lunes 11:30' });
});

test('domingo al mediodía — cerrado, abre mañana', () => {
  const { estadoDelLocal } = enElMomento('Sun', 12, 0);
  assert.deepEqual(plano(estadoDelLocal()), { abierto: false, texto: 'Cerrado · abre mañana 11:30' });
});

test('si el navegador no soporta la zona horaria, no explota', () => {
  const ctx = enElMomento('Wed', 10, 0);
  // Intl que tira error, como haría un navegador sin datos de zona horaria.
  ctx.Intl = { DateTimeFormat: class { formatToParts(){ throw new Error('sin ICU'); } } };
  assert.doesNotThrow(() => ctx.estadoDelLocal());
});

// ---------------------------------------------------------------------------
// La tabla que se dibuja
// ---------------------------------------------------------------------------

test('la fila de hoy queda marcada, y solo una', () => {
  const tabla = enElMomento('Sat', 10, 0).tablaRenderizada;
  assert.equal((tabla.match(/class="hoy"/g) || []).length, 1);
  // Sábado es su propia fila, así que el marcador tiene que caer ahí.
  assert.match(tabla, /<tr class="hoy"><th scope="row">Sábado/);
});

test('el día de hoy no se distingue solo por color: también dice "hoy"', () => {
  // Un borde de color no alcanza para daltonismo ni para impresión en gris.
  assert.match(enElMomento('Mon', 10, 0).tablaRenderizada, /class="tag-hoy">hoy</);
});

test('el domingo se dibuja como Cerrado, no como una celda vacía', () => {
  assert.match(enElMomento('Wed', 10, 0).tablaRenderizada, /<td class="cerrado">Cerrado<\/td>/);
});

test('los horarios salen con dos dígitos, para que la columna quede alineada', () => {
  const tabla = enElMomento('Wed', 10, 0).tablaRenderizada;
  assert.match(tabla, /<span>11:30 – 20:30<\/span>/);
  assert.match(tabla, /<span>11:30 – 15:30<\/span>/);
});

// El respaldo del HTML es lo que se ve si el JS no llega a correr. Si alguien
// cambia HORARIOS y se olvida de tocarlo, quedan contradiciéndose: esto lo
// detecta antes de que salga a producción.
test('el horario escrito a mano en el HTML coincide con el que calcula el script', () => {
  const { filasDeHorario } = enElMomento('Wed', 10, 0);
  const respaldo = html.slice(html.indexOf('id="horariosBody"'), html.indexOf('</tbody>'));

  filasDeHorario().forEach(({ etiqueta, bloques }) => {
    assert.ok(respaldo.includes(etiqueta),
      `al respaldo del HTML le falta la fila "${etiqueta}"`);
    if(!bloques.length){
      assert.ok(respaldo.includes('Cerrado'), 'falta el "Cerrado" del día sin horario');
    }
  });
});

// El JSON-LD es lo que lee Google, y vive en el <head>, fuera del JS: es el
// único lugar del horario que HORARIOS no puede mantener al día solo. Sin este
// test, cambiar el horario y olvidarse del JSON-LD deja al sitio diciendo una
// cosa y a Google otra, que es exactamente lo que rompe el SEO local.
test('el horario del JSON-LD coincide con HORARIOS', () => {
  const { filasDeHorario } = enElMomento('Wed', 12, 0);
  const ld = JSON.parse(
    html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);

  const DIAS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const aMinutos = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

  // Lo que declara el JSON-LD, aplanado a: día -> [[desde, hasta], ...]
  const declarado = {};
  ld.openingHoursSpecification.forEach((spec) => {
    spec.dayOfWeek.forEach((nombre) => {
      const d = DIAS.indexOf(nombre);
      assert.ok(d >= 0, `día desconocido en el JSON-LD: ${nombre}`);
      (declarado[d] ??= []).push([aMinutos(spec.opens), aMinutos(spec.closes)]);
    });
  });

  // Lo que dice la fuente de verdad, en la misma forma.
  const real = {};
  filasDeHorario().forEach(({ dias, bloques }) => {
    if(bloques.length) dias.forEach((d) => { real[d] = plano(bloques); });
  });

  const orden = (o) => JSON.stringify(
    Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k].slice().sort()])));

  assert.equal(orden(declarado), orden(real),
    'el openingHoursSpecification del <head> quedó desfasado de HORARIOS');
});

// Los dos tests de arriba cubren el <tbody> de respaldo y el JSON-LD, pero el
// horario también está escrito a mano en la prosa, en la respuesta del FAQ (en
// el JSON-LD y en el HTML visible) y en la maqueta de WhatsApp. Esos no los
// miraba nadie, y uno se desincronizó: el FAQ del JSON-LD llegó a declarar que
// el local abría 12:00 mientras HORARIOS decía 11:30, o sea dos horarios
// contradictorios en la misma página, los dos leídos por Google.
//
// En vez de enumerar cada lugar —lista que se desactualiza sola en cuanto
// alguien agrega un párrafo— este test da vuelta la pregunta: toma TODA hora
// escrita en el archivo y exige que sea un borde que HORARIOS produce. Si
// mañana aparece un horario nuevo en cualquier rincón, o alguien cambia uno y
// se olvida del resto, salta acá.
test('ninguna hora escrita en la página contradice a HORARIOS', () => {
  const { filasDeHorario } = enElMomento('Wed', 12, 0);

  const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  const permitidas = new Set(
    filasDeHorario().flatMap(({ bloques }) => plano(bloques).flat().map(hhmm)));

  assert.ok(permitidas.size > 0, 'HORARIOS no produjo ningún horario');

  // La hora tiene que estar aislada. Sin esto pican dos cosas que no son
  // horarios: la escala de espaciado del CSS (--s3:12px se lee como "3:12") y
  // las fechas ISO con hora (2026-09-20T10:30:00). De ahí que se exija que no
  // venga pegada a una letra, un dígito, un guion ni otros dos puntos.
  const escritas = [...html.matchAll(/(?<![A-Za-z\d:-])(\d{1,2}:\d{2})(?![:\dA-Za-z])/g)]
    .map((m) => m[1]);
  assert.ok(escritas.length > 0, 'esperaba encontrar horarios escritos en el HTML');

  const intrusas = [...new Set(escritas)].filter((t) => !permitidas.has(t));
  assert.deepEqual(intrusas, [],
    `estas horas están escritas en la página pero no salen de HORARIOS (${[...permitidas].join(', ')}): ${intrusas.join(', ')}`);
});

// ---------------------------------------------------------------------------
// Sistema de color
// ---------------------------------------------------------------------------

// Los comentarios se sacan primero: adentro se mencionan tokens ("--border
// sobre --bg…") y sin esto el parser los lee como declaraciones y se come la
// que viene después.
const tokensDe = (bloque) =>
  Object.fromEntries([...bloque.replace(/\/\*[\s\S]*?\*\//g, '')
    .matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)]
    .map((m) => [m[1], m[2].trim()]));

const rootClaro = tokensDe(html.match(/:root\{([^}]*)\}/)[1]);

// La paleta oscura, la única que hay. Estuvo escrita dos veces mientras el
// visitante pudo elegir el tema a mano: una para el sistema operativo y otra
// para la elección explícita, con un test que vigilaba que no se despegaran.
// Sacado el botón, queda una sola y ese test ya no tiene qué comparar.
// Las llaves pegadas al selector son a propósito: así el regex no matchea los
// bloques de componentes, que llevan un descendiente antes de la llave.
const rootOscuro = tokensDe(
  html.match(/@media \(prefers-color-scheme: dark\)\{\s*:root\{([^}]*)\}/)[1]);

test('todo color del modo claro tiene su par en el modo oscuro', () => {
  // Este es el test que evita el bug que volvió tres veces: un borde definido
  // solo para el modo claro queda con el mismo valor de noche y desaparece
  // contra el fondo oscuro.
  const colores = Object.entries(rootClaro)
    .filter(([, v]) => v.startsWith('#'))
    .map(([k]) => k);

  assert.ok(colores.length > 10, 'esperaba encontrar la paleta en :root');
  const faltantes = colores.filter((t) => !(t in rootOscuro));
  assert.deepEqual(faltantes, [],
    `estos colores no están redefinidos para modo oscuro: ${faltantes.join(', ')}`);
});

test('los dos modos usan valores distintos para fondo, borde y texto', () => {
  // Si coinciden es que alguien copió el bloque sin cambiarlo.
  ['--bg', '--surface', '--border', '--text'].forEach((t) => {
    assert.notEqual(rootOscuro[t], rootClaro[t], `${t} quedó igual en los dos modos`);
  });
});

// Contraste mínimo del borde contra la superficie que divide. Por debajo de
// ~1.5:1 una línea de 1px deja de percibirse; el valor viejo (#3A3428 sobre
// #1A202C) daba 1.44:1 y era justamente el que no se veía.
const luminancia = (hex) => {
  const c = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(c.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a, b) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

test('en modo oscuro el borde se distingue de la superficie que divide', () => {
  const ratio = contraste(rootOscuro['--border'], rootOscuro['--surface']);
  assert.ok(ratio >= 1.5,
    `--border sobre --surface da ${ratio.toFixed(2)}:1 en oscuro, hace falta 1.5:1`);
});

test('en modo claro el borde también se distingue', () => {
  const ratio = contraste(rootClaro['--border'], rootClaro['--surface']);
  assert.ok(ratio >= 1.2,
    `--border sobre --surface da ${ratio.toFixed(2)}:1 en claro`);
});

test('el texto principal llega a AA sobre el fondo, en los dos modos', () => {
  [['claro', rootClaro], ['oscuro', rootOscuro]].forEach(([modo, t]) => {
    const ratio = contraste(t['--text'], t['--bg']);
    assert.ok(ratio >= 4.5, `--text sobre --bg en modo ${modo}: ${ratio.toFixed(2)}:1`);
  });
});

test('el texto secundario también llega a AA', () => {
  [['claro', rootClaro], ['oscuro', rootOscuro]].forEach(([modo, t]) => {
    ['--text-2', '--text-3'].forEach((token) => {
      const ratio = contraste(t[token], t['--bg']);
      assert.ok(ratio >= 4.5, `${token} sobre --bg en modo ${modo}: ${ratio.toFixed(2)}:1`);
    });
  });
});

// Las bandas oscuras no son necesariamente una sola. Hubo un momento en que
// fueron dos: --surface-inv (la barra, el pie) y --surface-inv-2, más clara,
// que era el fondo de Servicios, Reseñas, Ubicación y Blog. Los tests de acá
// abajo comparaban solo contra la primera, y por eso nadie vio que
// --text-inv-2 daba 3,88:1 sobre la segunda: 45 elementos por debajo de AA en
// modo claro, con el token documentado como "5,6:1" porque ese era el número
// contra la superficie equivocada.
//
// La lección es que el par que hay que afirmar no es el documentado sino el
// peor de los reales — y que la lista de superficies tampoco se escribe a
// mano, porque entonces se desincroniza del CSS en cualquiera de los dos
// sentidos: sobra una que se borró (y el test explota) o falta una que se
// agregó (y el test no la cubre, que es el bug original).
//
// Así que las superficies se descubren del CSS: todo token --surface-inv*
// cuenta. Hoy hay una sola, porque las cuatro secciones volvieron a fondo
// claro y dos tonos navy quedaban desordenados. Si mañana aparece una segunda,
// queda cubierta sin tocar este archivo.
const SUPERFICIES_OSCURAS = Object.keys(rootClaro)
  .filter((t) => /^--surface-inv/.test(t))
  .sort();

test('el CSS tiene al menos una banda oscura y el test la encontró', () => {
  // Si esto falla, o se renombraron los tokens o el parseo se rompió: sin
  // superficies, los dos tests de abajo pasarían recorriendo una lista vacía.
  assert.ok(SUPERFICIES_OSCURAS.length >= 1,
    'no encontré ningún token --surface-inv* en :root');
});

test('los textos inversos llegan a AA sobre TODAS las bandas oscuras, no solo una', () => {
  [['claro', rootClaro], ['oscuro', rootOscuro]].forEach(([modo, t]) => {
    ['--text-inv', '--text-inv-2'].forEach((token) => {
      SUPERFICIES_OSCURAS.forEach((superficie) => {
        const ratio = contraste(t[token], t[superficie]);
        assert.ok(ratio >= 4.5,
          `${token} sobre ${superficie} en modo ${modo}: ${ratio.toFixed(2)}:1, hace falta 4.5:1`);
      });
    });
  });
});

// El acento carga el puntaje de Google, las estrellas y los hovers del pie.
// Sobre --surface-inv, la banda principal, llega a AA en los dos modos y eso
// se exige.
//
// Sobre cualquier banda secundaria el piso es 3:1, no 4,5:1. Viene de cuando
// existía --surface-inv-2: ahí el acento daba 3,81:1 en modo claro y se
// decidió no tocarlo para no mover el color de marca, sabiendo que las
// estrellas son aria-hidden y que el "4,4" también va en texto. El piso más
// bajo deja esa decisión por escrito y frena que empeore. Hoy no hay banda
// secundaria, así que ese bucle no recorre nada; si vuelve a haber una, la
// decisión ya está tomada. Si algún día se aclara el acento, subir el piso
// a 4.5 y borrar este párrafo.
test('el acento se lee sobre la banda oscura, en los dos modos', () => {
  [['claro', rootClaro], ['oscuro', rootOscuro]].forEach(([modo, t]) => {
    const ratio = contraste(t['--brand-bright'], t['--surface-inv']);
    assert.ok(ratio >= 4.5,
      `--brand-bright sobre --surface-inv en modo ${modo}: ${ratio.toFixed(2)}:1`);

    SUPERFICIES_OSCURAS.filter((s) => s !== '--surface-inv').forEach((superficie) => {
      const sobreLaOtra = contraste(t['--brand-bright'], t[superficie]);
      assert.ok(sobreLaOtra >= 3,
        `--brand-bright sobre ${superficie} en modo ${modo}: ${sobreLaOtra.toFixed(2)}:1, el piso es 3:1`);
    });
  });
});

// La barra no lleva CTA: la página ya tiene el del hero, el de cada sección
// y la barra fija del celular. El contraste del .btn-primary lo afirma su
// propio test, más abajo.

test('la píldora de la barra se distingue del fondo, en los dos modos', () => {
  // Dos cosas, y hacen falta las dos: que la píldora use el token de énfasis,
  // y que ese token tenga contraste contra el fondo. Afirmar sólo lo segundo
  // deja pasar que alguien le cambie el borde a la píldora, que es
  // exactamente la regresión que hay que atajar.
  const regla = html.match(/\.nav-inner\{[\s\S]*?\n\}/)[0];
  const token = (regla.match(/border:[^;]*var\((--[\w-]+)\)/) || [])[1];
  assert.equal(
    token, '--border-strong',
    'el contorno de la píldora tiene que ser el token de énfasis: en modo '
    + 'claro es blanca sobre un fondo casi blanco y el borde es lo único que '
    + 'la separa de la página.',
  );
  [['claro', rootClaro], ['oscuro', rootOscuro]].forEach(([modo, t]) => {
    const borde = contraste(t[token], t['--bg']);
    assert.ok(borde >= 2,
      `el borde de la barra contra el fondo en modo ${modo}: ${borde.toFixed(2)}:1`);
  });
});

test('el botón primario tiene contraste suficiente entre su fondo y su texto', () => {
  [['claro', rootClaro], ['oscuro', rootOscuro]].forEach(([modo, t]) => {
    const ratio = contraste(t['--btn-text'], t['--btn-bg']);
    assert.ok(ratio >= 4.5, `botón primario en modo ${modo}: ${ratio.toFixed(2)}:1`);
  });
});

// ============================================================
// El borde de un control tiene que dibujarse contra su fondo
//
// El botón "Ver las otras notas" del blog no tiene relleno: lo único que
// lo dibuja es el borde. Con el valor que tenía daba 1,7:1 contra la
// banda y la WCAG pide 3:1 para el contorno de un control (1.4.11).
//
// Va acá y no en un test aparte porque es la misma clase de bug que el
// resto de este archivo: un token calibrado de ojo contra una superficie
// que no es la que termina abajo.
// ============================================================

test('--border-inv-strong llega a 3:1 sobre las bandas oscuras, en los dos modos', () => {
  for (const [modo, t] of [['claro', rootClaro], ['oscuro', rootOscuro]]) {
    const borde = t['--border-inv-strong'];
    assert.ok(borde, `falta --border-inv-strong en modo ${modo}`);
    // Contra la banda donde se apoya el botón, que es la más clara:
    // si pasa ahí, pasa sobre las demás.
    const peor = SUPERFICIES_OSCURAS
      .map((s) => ({ s, r: contraste(borde, t[s]) }))
      .sort((a, b) => a.r - b.r)[0];
    assert.ok(peor.r >= 3,
      `--border-inv-strong sobre ${peor.s} en modo ${modo}: ${peor.r.toFixed(2)}:1, hace falta 3:1`);
  }
});

test('una tarjeta con hidden no se sigue viendo', () => {
  // `.blog-card` es `display:flex`, que le gana al `[hidden]{display:none}`
  // del navegador. Sin la regla explícita el botón "Ver las otras notas"
  // ponía el atributo, decía que las plegaba, y la sección medía lo mismo
  // con dos notas que con cuatro.
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.match(css, /\.blog-card\[hidden\]\s*\{\s*display:\s*none/,
    'falta .blog-card[hidden]{display:none}; el atributo hidden no alcanza con display:flex');
});

test('los links adentro de un párrafo no se inflan a 44px', () => {
  // La regla de área de tap agarraba cualquier link con "maps" en la URL,
  // incluso el que va en medio de una oración del FAQ. Un inline-block de
  // 44px no entra en el renglón: se iba solo a una línea y dejaba el punto
  // final suelto ("Google Maps ."). La WCAG exime a los links en línea.
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const regla = css.match(/a\[href\*="wa\.me"\][^{]*\{[^}]*\}/s);
  assert.ok(regla, 'no encontré la regla de área de tap');
  assert.match(regla[0], /:not\(\.link-en-texto\)/,
    'la regla de 44px no exime a los links en línea');
  assert.match(css, /\.link-en-texto\{[^}]*text-decoration:\s*underline/,
    'un link en medio de un texto tiene que ir subrayado siempre, no solo en hover');
});

// Todos los bloques <style>, no el primero: los tests viejos de este
// archivo miran solo uno y estas reglas viven más abajo.
// Sin comentarios: un comentario que explica un bug nombra el token
// que lo causaba, y si no se sacan el test se dispara con su propia
// documentación.
const cssTodo = html.match(/<style>([\s\S]*?)<\/style>/g).join('\n')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('no hay tokens fantasma', () => {
  // var(--algo, respaldo) con --algo sin definir no falla: usa el
  // respaldo en silencio. El botón del pedido decía
  // color:var(--navy, var(--text)); --navy nunca existió, así que
  // tomaba --text, que de noche es casi blanco sobre turquesa claro:
  // 1,43:1. Un token mal escrito se ve igual que uno que anda.
  const definidos = new Set([...cssTodo.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const usados = new Set([...cssTodo.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]));
  const fantasma = [...usados].filter((t) => !definidos.has(t));
  assert.deepEqual(fantasma, [], 'se usan tokens que no están declarados en ningún lado');
});

test('ningún texto se pinta con un token de borde o de superficie', () => {
  // Los bordes son 1,5:1 por diseño: nunca llegan al 4,5:1 que pide
  // AA para texto. #ubicacion .btn-ghost usaba color:var(--border) y
  // en modo claro daba 5,22:1 de pura suerte, porque el valor claro
  // cae bien sobre esa banda oscura. De noche: 1,18:1, invisible.
  //
  // Una superficie como color de texto solo vale si la misma regla
  // pinta el fondo que la vuelve legible.
  const fondosQueSalvan = ['brand', 'brand-bright', 'btn-bg',
    'surface-inv', 'surface-inv-2', 'surface-inv-3'];
  const malas = [];
  for (const regla of cssTodo.split('}')) {
    const m = regla.match(/(?:^|[;{\s])color:\s*var\(--(border[\w-]*|bg|surface[\w-]*)\)/);
    if (!m) continue;
    // Un tinte del mismo token es el patrón de las pastillas de icono
    // (.product-thumb.tone-*): el fondo es un color-mix del color que
    // se pinta encima, así que el par está garantizado por
    // construcción y el umbral de un icono es 3:1, no 4,5:1.
    const tinte = new RegExp('background:\\s*color-mix\\([^;]*var\\(--' + m[1] + '\\)');
    if (tinte.test(regla)) continue;
    const fondo = regla.match(/background(?:-color)?:\s*var\(--([\w-]+)\)/);
    if (!fondo || !fondosQueSalvan.includes(fondo[1])) {
      malas.push((regla.split('{')[0] || '').trim().slice(0, 70) + '  →  color:var(--' + m[1] + ')');
    }
  }
  assert.deepEqual(malas, [],
    'texto pintado con un token que no es de texto: no hay par que garantice contraste');
});

test('el nombre del sitio no queda en un cuadrado blanco sobre el pie', () => {
  // La barra flota y es blanca. Sobre las bandas navy —el pie, reseñas,
  // ubicación, el blog— la píldora quedaba recortada contra el fondo
  // oscuro: un cuadrado blanco alrededor del nombre, que pasaba a ser
  // lo más llamativo de la pantalla.
  //
  // Transparente del todo no se puede: el texto es --text y sobre el
  // navy no se leería. Tiene que darse vuelta al par inverso.
  const regla = cssTodo.match(/\.navbar\[data-sobre="oscuro"\][^{]*\{([^}]*)\}/);
  assert.ok(regla, 'no hay estilo para la barra sobre las bandas oscuras');
  assert.match(regla[1], /background:[^;]*--surface-inv/,
    'el fondo de la píldora tiene que salir del par inverso, no quedar blanco');
  assert.match(regla[1], /color:\s*var\(--text-inv\)/,
    'sin el texto inverso el nombre queda oscuro sobre navy');
});

test('las bandas oscuras no están enumeradas a mano', () => {
  // Una lista escrita a mano se desincroniza en los dos sentidos: sobra
  // una que se borró, o falta una que se agregó y la barra se queda
  // blanca encima. Es el mismo bug que tuvo --surface-inv-2 en el test
  // de los textos inversos, por el mismo motivo.
  //
  // Así que el script busca las bandas por su color, y este test afirma
  // que no se le escapa ningún token: si mañana aparece
  // --surface-inv-4, el test cae hasta que el script lo mire.
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const bloque = script.match(/\[([^\]]*--surface-inv[^\]]*)\]/);
  assert.ok(bloque, 'el script ya no busca las bandas por sus tokens');
  const declarados = [...new Set([...cssTodo.matchAll(/(--surface-inv[\w-]*)\s*:/g)]
    .map((m) => m[1]))];
  const olvidados = declarados.filter((t) => !bloque[1].includes("'" + t + "'"));
  assert.deepEqual(olvidados, [],
    'hay bandas oscuras que el script no reconoce: encima de ellas la '
    + 'píldora se queda blanca');
});

test('el botón del pedido no pierde su flex por la regla de los links de WhatsApp', () => {
  // "a[href*=\"wa.me\"]:not(...)" vale 0,3,1 y ".pedido-mandar" sólo
  // 0,1,0, así que le pisaba el display:inline-flex con inline-block.
  // Con el flex muerto, justify-content:center quedaba de adorno: el
  // ícono y el texto se apoyaban contra el borde izquierdo y dejaban
  // 130 px de vacío a la derecha en un celular de 390.
  //
  // Es el tercero al que esta misma regla se lo hace: ya le había
  // pasado a .fc-enlace, y está contado en su comentario.
  const ancha = cssTodo.match(/(a\[href\*="wa\.me"\][^,{]*)/);
  assert.ok(ancha, 'no encontré la regla ancha de los links de WhatsApp');
  assert.ok(ancha[1].includes(':not(.pedido-mandar)'),
    'la regla ancha le pisa el display al botón del pedido; el selector es '
    + ancha[1].trim());
  const propio = cssTodo.match(/(?:^|\n)\.pedido-mandar\{([^}]*)\}/);
  assert.match(propio[1], /display:inline-flex/, 'el botón del pedido dejó de ser flex');
  assert.match(propio[1], /justify-content:center/,
    'sin justify-content el contenido no se va al medio');
});

test('el botón de ver el pedido centra su contenido', () => {
  // Es flex y sin justify-content el contenido se apoya al inicio. Se
  // nota poco con "Ver 1", pero cuando la cuenta llega a dos cifras el
  // botón crece y el texto deja de estar al medio.
  const regla = cssTodo.match(/(?:^|\n)\.pedido-ver\{([^}]*)\}/);
  assert.ok(regla, 'no encontré la regla del botón de ver el pedido');
  assert.match(regla[1], /justify-content:center/);
});

test('la vista de categoría no enumera a mano lo que esconde', () => {
  // Era una lista escrita: hero, services, trust, nosotros, faq, blog.
  // Ubicación nunca estuvo en ella, así que al abrir una categoría
  // seguían apareciendo el mapa y la tabla de horarios —1094 px— pegados
  // abajo de los productos.
  //
  // Escrita al revés no se puede olvidar ninguna. Este test afirma el
  // mecanismo, no la lista: si alguien vuelve a enumerar, cae.
  const regla = cssTodo.match(/([^{]*data-category-view[^{]*)\{\s*display:none\s*!important/);
  assert.ok(regla, 'no encontré la regla que esconde lo que no es el catálogo');
  const sel = regla[1];
  assert.ok(sel.includes('main > section:not(#productos)'),
    'la vista de categoría volvió a esconder una lista escrita a mano; '
    + 'el selector es ' + sel.trim().replace(/\s+/g, ' ').slice(0, 120));

  // Y que ninguna sección quede nombrada de a una: eso sería la lista
  // de vuelta, aunque convivan las dos formas.
  const secciones = [...html.matchAll(/<section\b([^>]*)>/g)]
    .map((m) => (m[1].match(/id="([^"]+)"/) || [])[1])
    .filter((id) => id && id !== 'productos');
  const sueltas = secciones.filter((id) => sel.includes('#' + id));
  assert.deepEqual(sueltas, [],
    'hay secciones nombradas de a una en la vista de categoría: '
    + 'la lista se desincroniza, por eso se escribe al revés');
});

test('en la vista de categoría queda un WhatsApp a un tap', () => {
  // El CTA flotante estaba escondido en esta vista. Mientras Ubicación
  // quedaba visible no se notaba: sus dos botones de WhatsApp eran los
  // que sostenían la regla. Al esconder Ubicación esos botones se van
  // con ella, y sin el CTA flotante la clienta no tendría ningún modo
  // de escribir hasta sumar un producto.
  const regla = cssTodo.match(/([^{]*data-category-view[^{]*)\{\s*display:none\s*!important/);
  assert.ok(!regla[1].includes('sticky-cta'),
    'el CTA flotante volvió a esconderse en la vista de categoría, y '
    + 'con Ubicación escondida no queda ningún WhatsApp a la vista');
  // Es un <nav>, no un <div>: axe marcaba que el único contenido fuera
  // de todo landmark de la página era justamente este. El test no se
  // ata a la etiqueta, para que cambiarla otra vez no lo rompa de
  // mentira: busca el elemento por su clase, sea cual sea.
  const cta = html.match(/<(\w+) class="sticky-cta"[\s\S]*?<\/\1>/);
  assert.ok(cta && /href="[^"]*wa\.me/.test(cta[0]),
    'el CTA flotante ya no lleva a WhatsApp');
  assert.match(cta[0], /aria-label=/,
    'el CTA flotante quedó sin nombre: un landmark sin rótulo no se '
    + 'distingue de los otros en un lector de pantalla');
});

test('en la computadora el título de la categoría no se va al filo derecho', () => {
  // .category-header tenía justify-content:space-between, así que el h2
  // de la pantalla —el nombre de lo que estás mirando— terminaba contra
  // el borde derecho: en 1440 quedaban 609 px de nada entre "Volver al
  // inicio" y "Todo Librería Artística", y el título caía lejos de la
  // primera tarjeta que describe. Son tres partes de una misma frase:
  // de dónde volvés, dónde estás y cuántos hay.
  //
  // El bloque de ≤480 es otro asunto: ahí la flecha es sólo una flecha
  // y el título va centrado, y eso no lo toca este test.
  const base = cssTodo.match(/(?:^|\n)\.category-header\{([^}]*)\}/);
  assert.ok(base, 'no encontré la regla del encabezado de categoría');
  assert.ok(!/justify-content:\s*space-between/.test(base[1]),
    'volvió el space-between: el título se va al filo derecho y deja '
    + 'medio encabezado vacío en el medio');
  const grupo = cssTodo.match(/\.category-header > div:last-child\{([^}]*)\}/);
  assert.ok(grupo && !/text-align:\s*right/.test(grupo[1]),
    'el grupo del título sigue alineado a la derecha, de cuando vivía '
    + 'contra ese filo');
});

test('en el celular el título de la categoría queda centrado de verdad', () => {
  // La flecha vive a la izquierda y el título ocupa el resto, así que
  // sin compensar queda centrado en lo que sobra, no en la fila. La
  // compensación decía 32px: la caja de la flecha (44) menos los 12
  // que se corre para afuera. Se olvidaba el gap, así que el título
  // quedaba 4 px corrido a la derecha en 320, 360, 390, 430 y 480.
  //
  // Este test hace la cuenta, no compara contra un número escrito: si
  // mañana cambia el gap, el ancho de la flecha o su corrimiento, cae
  // hasta que la compensación los siga.
  const tokens = {};
  for (const m of cssTodo.matchAll(/(--s\d+)\s*:\s*(\d+)px/g)) tokens[m[1]] = +m[2];

  // El bloque de ≤480 que trae el encabezado de categoría.
  const i = cssTodo.indexOf('.category-title-group{\n    order:2;');
  assert.ok(i > 0, 'no encontré el bloque móvil del encabezado de categoría');
  const bloque = cssTodo.slice(cssTodo.lastIndexOf('@media', i), i + 2000);

  const valor = (expr) => {
    // Primero los tokens, después los paréntesis: al revés, el
    // strip de paréntesis rompe var(--s2) antes de poder leerlo.
    const limpio = expr
      .replace(/calc\(\s*var\((--s\d+)\)\s*\*\s*-1\s*\)/g, (_, t) => '-' + tokens[t])
      .replace(/var\((--s\d+)\)/g, (_, t) => String(tokens[t]))
      .replace(/calc\(|\)/g, '')
      .replace(/px/g, '')
      .trim();
    assert.match(limpio, /^[-\d\s+*]+$/, 'no sé resolver la expresión ' + expr);
    return limpio.split('+').reduce((a, parte) => a
      + parte.split('-').reduce((x, y, k) => (k ? x - +y : +y), 0), 0);
  };

  const ancho = valor(bloque.match(/\.category-header button\{[^}]*?width:\s*([^;]+);/)[1]);
  const corrim = valor(bloque.match(/\.category-header button\{[^}]*?margin-left:\s*([^;]+);/)[1]);
  const gap = valor(bloque.match(/\.category-header\{[^}]*?gap:\s*([^;]+);/)[1]);
  const compensa = valor(bloque.match(/\.category-title-group\{[^}]*?padding-right:\s*([^;]+);/)[1]);

  assert.equal(compensa, ancho + corrim + gap,
    'la compensación no coincide con lo que la flecha ocupa a la izquierda: '
    + 'caja ' + ancho + ' + corrimiento ' + corrim + ' + separación ' + gap
    + ' = ' + (ancho + corrim + gap) + ', pero compensa ' + compensa
    + '; el título queda corrido ' + Math.abs(ancho + corrim + gap - compensa) / 2 + 'px');
});

// Las bandas oscuras de Ubicación no se ven peladas: encima llevan velos de
// blanco translúcido que las aclaran (la tarjeta de horarios, su cabecera,
// las pastillas de icono). Un texto medido contra la banda pelada puede
// aprobar y fallar contra el velo, que es lo que pasó con "Abierto ahora":
// iba en --brand-bright, daba 2,74:1 en modo claro sobre el compuesto y
// nadie lo vio porque el cartel sólo se dibuja en horario de atención.
//
// Los velos no se escriben acá: se buscan en el CSS, igual que las bandas.
const sobreVelo = (velo, fondo) => {
  const c = fondo.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const base = parseInt(c.slice(i, i + 2), 16);
    return Math.round(255 * velo + base * (1 - velo));
  });
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
};

test('el cartel de abierto/cerrado se lee sobre el fondo que realmente tiene', () => {
  // La cabecera de horarios no es la banda pelada: lleva un velo de blanco
  // translúcido encima que la aclara. "Abierto ahora" iba en --brand-bright
  // y daba 2,74:1 en modo claro sobre ese compuesto —abajo de AA— mientras
  // "hasta 20:30", al lado y en --text-inv, se leía el doble de bien.
  //
  // No se vio antes porque el cartel sólo se dibuja en horario de atención:
  // todos los barridos habían corrido con el local cerrado. Por eso vive
  // acá, donde no depende de a qué hora se corran los tests.
  //
  // La banda, el velo y el token salen del código, no están escritos acá.
  const banda = html.match(/<section id="ubicacion"[^>]*background:\s*var\((--[\w-]+)\)/)[1];
  const velo = parseFloat(cssTodo
    .match(/#ubicacion \.horarios-head\{[^}]*background:\s*rgba\(255,\s*255,\s*255,\s*(\.?\d*\.?\d+)\)/)[1]);
  const token = cssTodo.match(/#ubicacion \.status b\{[^}]*color:\s*var\((--[\w-]+)\)/)[1];

  [['claro', rootClaro], ['oscuro', rootOscuro]].forEach(([modo, t]) => {
    const fondo = sobreVelo(velo, t[banda]);
    const r = contraste(t[token], fondo);
    assert.ok(r >= 4.5,
      `${token} sobre ${banda} con el velo de ${velo} en modo ${modo}: `
      + `${r.toFixed(2)}:1, hace falta 4.5:1`);
  });
});

test('los dos estados del cartel se pintan igual', () => {
  // Si uno de los dos vuelve a tener su propia regla, vuelve a poder
  // quedarse sin medir contra el velo, que es exactamente lo que pasó.
  const sueltas = [...cssTodo.matchAll(/#ubicacion \.status\[data-abierto[^{]*\{([^}]*)\}/g)]
    .filter((m) => /(?:^|[;\s])color:/.test(m[1]))
    .map((m) => m[0].split('{')[0].trim());
  assert.deepEqual(sueltas, [],
    'un estado del cartel volvió a pintarse por su cuenta: los dos van en '
    + 'el mismo token, y el punto de color da la señal');
});

// La píldora de la barra es de vidrio: traslúcida, con el contenido pasando
// difuminado por detrás. Eso significa que su fondo ya no es un color sino
// lo que haya abajo, y lo que haya abajo puede ser cualquier cosa: una foto
// de producto, una banda navy, el blanco de la página.
//
// Así que el piso no se puede medir contra un fondo: se mide contra el peor
// fondo imaginable, negro puro o blanco puro. Si aguanta ahí, aguanta todo.
//
// Medido en el navegador recorriendo la página entera, el peor real fue
// 5,10:1 en el celular. Este test no mide eso —no hay navegador acá—, mide
// el límite teórico, que es más exigente y no depende de qué haya en la
// página hoy.
const sobreFondo = (hex, alfa, detras) => {
  const c = hex.replace('#', '');
  const v = [0, 2, 4].map((i) => {
    const base = parseInt(c.slice(i, i + 2), 16);
    return Math.round(base * alfa + detras * (1 - alfa));
  });
  return '#' + v.map((x) => x.toString(16).padStart(2, '0')).join('');
};

test('el vidrio de la barra no baja del piso que deja leer el texto', () => {
  const capas = [
    ['la píldora clara', /\.nav-inner\{[^}]*background:\s*color-mix\(in srgb,\s*var\((--[\w-]+)\)\s*(\d+)%/,
      '--text'],
    ['la píldora sobre bandas oscuras',
      /\.navbar\[data-sobre="oscuro"\] \.nav-inner\{[^}]*background:\s*color-mix\(in srgb,\s*var\((--[\w-]+)\)\s*(\d+)%/,
      '--text-inv'],
  ];

  capas.forEach(([nombre, patron, tokenTexto]) => {
    const m = cssTodo.match(patron);
    assert.ok(m, `${nombre} dejó de ser de vidrio, o cambió de forma`);
    const [, tokenFondo, pct] = m;
    const alfa = Number(pct) / 100;

    [['claro', rootClaro], ['oscuro', rootOscuro]].forEach(([modo, t]) => {
      // los dos extremos: lo más oscuro y lo más claro que puede pasar por detrás
      [0, 255].forEach((detras) => {
        const r = contraste(t[tokenTexto], sobreFondo(t[tokenFondo], alfa, detras));
        assert.ok(r >= 4.5,
          `${nombre} en modo ${modo}: con ${pct}% de ${tokenFondo} y `
          + `${detras === 0 ? 'negro' : 'blanco'} detrás, ${tokenTexto} da ${r.toFixed(2)}:1. `
          + 'Hace falta 4.5:1 — subí la opacidad.');
      });
    });
  });
});

test('las dos caras de la píldora son el mismo vidrio', () => {
  // Si cada una declara su propio filtro, al cruzar el borde de una banda
  // se ve cambiar la materia y no sólo el color. El filtro vive en un token
  // y se nombra una sola vez.
  // Sólo la barra: hay otros backdrop-filter legítimos en la página.
  const reglasBarra = [...cssTodo.matchAll(/[^{}]*\.nav-inner\{[^}]*\}/g)].map((m) => m[0]);
  const sueltos = reglasBarra
    .flatMap((r) => [...r.matchAll(/(?<!-webkit-)backdrop-filter:\s*([^;]+);/g)].map((m) => m[1].trim()))
    .filter((v) => v !== 'var(--nav-vidrio)');
  assert.deepEqual(sueltos, [],
    'hay un backdrop-filter escrito a mano en la barra: el vidrio va en --nav-vidrio');

  const alfas = [...cssTodo.matchAll(/\.nav-inner\{[^}]*?color-mix\(in srgb,\s*var\(--[\w-]+\)\s*(\d+)%/g)]
    .map((m) => m[1]);
  assert.equal(new Set(alfas).size, 1,
    `las dos caras tienen opacidades distintas (${alfas.join(', ')}): es un vidrio, no dos`);
});

test('la chapa de oferta se despega de cualquier foto que tenga atrás', () => {
  // Atrás de la chapa hay una foto, y una foto no cambia con el tema.
  // Los tokens sí: de día la chapa es rosa oscuro, de noche rosa claro.
  // Sobre las fotos del catálogo, que son producto sobre fondo blanco,
  // la de noche daba 1,97:1 — por debajo del 3:1 que pide un elemento
  // de interfaz — y la chapa flotaba sin borde.
  //
  // No se puede saber qué hay en una foto, así que se afirma contra
  // los dos extremos: blanco puro y negro puro. En cada modo y contra
  // cada extremo, la chapa o su aro tienen que llegar a 3:1. El aro
  // existe justamente para los casos en que la chapa sola no llega.
  // El selector tiene que ser .oferta-chapa a secas, al principio de un
  // renglón. Antes bastaba con que dijera ".oferta-chapa{" en cualquier
  // parte, y la primera regla que apareciera en el archivo ganaba: al
  // agregar "#servicios .oferta-chapa{position:static}" más arriba, el
  // test leyó ésa, no encontró borde y falló sobre un CSS correcto.
  // Podría haber pasado al revés y ser peor: una regla acotada con aro
  // dejando pasar una regla general sin aro.
  const regla = cssTodo.match(/^\.oferta-chapa\s*\{([^}]*)\}/m);
  assert.ok(regla, 'no encontré la regla de .oferta-chapa');

  const borde = regla[1].match(/border\s*:\s*[^;]*var\((--[\w-]+)\)/);
  assert.ok(borde, 'la chapa no tiene aro: sin él no se despega de una foto clara');

  const MIN = 3;
  for (const [modo, tokens] of [['claro', rootClaro], ['oscuro', rootOscuro]]) {
    const chapa = tokens['--oferta'];
    const aro = tokens[borde[1]];
    assert.ok(chapa && aro, `faltan los tokens de la chapa en el modo ${modo}`);

    for (const [queFoto, extremo] of [['blanca', '#FFFFFF'], ['negra', '#000000']]) {
      const cChapa = contraste(chapa, extremo);
      const cAro = contraste(aro, extremo);
      assert.ok(Math.max(cChapa, cAro) >= MIN,
        `modo ${modo} sobre una foto ${queFoto}: la chapa da ${cChapa.toFixed(2)}:1 y el aro ` +
        `${cAro.toFixed(2)}:1, y ninguno llega a ${MIN}:1`);
    }
  }
});

test('no hay clases de botón fantasma', () => {
  // El botón "Ver todo" decía class="btn btn-secondary" y .btn-secondary
  // no existía en ninguna parte del CSS. Una clase que no existe no
  // falla: el botón se queda con el estilo del navegador, que de día es
  // un gris clarito con texto negro — lo bastante parecido a un botón
  // como para que nadie lo mire dos veces — y de noche un gris medio.
  // Era el único elemento de la página que no salía de la paleta.
  const definidas = new Set(
    [...cssTodo.matchAll(/\.(btn-[\w-]+)\s*[{,:]/g)].map((m) => m[1]));
  const usadas = new Set(
    [...html.matchAll(/class="[^"]*\b(btn-[\w-]+)/g)].map((m) => m[1]));

  const fantasma = [...usadas].filter((c) => !definidas.has(c));
  assert.deepEqual(fantasma, [],
    `estas clases de botón se usan y no están en el CSS: ${fantasma.join(', ')}`);
});

test('el botón secundario cambia de borde al pasarle el mouse', () => {
  // El hover usaba --border-strong y el reposo --border. Al subir el
  // reposo a --border-strong, los dos quedaron iguales y pasar el
  // mouse dejó de decir nada. Es el tipo de cosa que no rompe nada y
  // nadie mira: el estado existe en el CSS y no se ve.
  // Anclado a principio de renglón: sin eso el regex también agarra
  // "#ubicacion .btn-ghost", que es la variante de la banda oscura y
  // usa otros tokens. Y .pop() porque la regla base está declarada dos
  // veces y gana la última.
  const reposo = cssTodo.match(/\n\.btn-ghost\{([^}]*)\}/g).pop();
  const hover = cssTodo.match(/\n\.btn-ghost:hover\{([^}]*)\}/g).pop();
  assert.ok(reposo && hover, 'no encontré las reglas del botón secundario');

  const tokenDe = (regla, prop) => {
    const m = regla.match(new RegExp(`${prop}\\s*:[^;]*var\\((--[\\w-]+)\\)`));
    return m && m[1];
  };
  const enReposo = tokenDe(reposo, 'border');
  const enHover = tokenDe(hover, 'border-color');
  assert.ok(enReposo && enHover, `no pude leer los bordes: ${enReposo} / ${enHover}`);
  assert.notEqual(enHover, enReposo,
    `el borde del hover (${enHover}) es el mismo que el de reposo: el estado no se ve`);

  // Y el del hover tiene que ser el más marcado de los dos.
  for (const [modo, tokens] of [['claro', rootClaro], ['oscuro', rootOscuro]]) {
    const fondo = tokens['--bg'];
    assert.ok(contraste(tokens[enHover], fondo) > contraste(tokens[enReposo], fondo),
      `en modo ${modo} el borde del hover no se marca más que el de reposo`);
  }
});

test('el borde del botón secundario se recorta contra el fondo', () => {
  // El botón no tiene fondo propio: el borde es lo único que dice
  // dónde empieza y dónde termina, así que es información necesaria
  // para identificar el control y va al 3:1 de los elementos de
  // interfaz. Pasó por --border (1,44 y 1,81) y por --border-strong
  // (2,07 y 2,63) antes de llegar ahí: las dos veces se dio por bueno
  // sin medirlo contra el umbral.
  const reposo = cssTodo.match(/\n\.btn-ghost\{([^}]*)\}/g).pop();
  const token = reposo.match(/border\s*:[^;]*var\((--[\w-]+)\)/)[1];

  for (const [modo, tokens] of [['claro', rootClaro], ['oscuro', rootOscuro]]) {
    const c = contraste(tokens[token], tokens['--bg']);
    assert.ok(c >= 3,
      `en modo ${modo} el borde (${token}) da ${c.toFixed(2)}:1 contra el fondo, y hace falta 3:1`);
  }
});

test('el mapa se atenúa en modo oscuro', () => {
  // El iframe de Google Maps es de otro dominio y no tiene modo
  // oscuro: sin filtro queda un rectángulo claro encima de la banda
  // azul. El filtro ya existía y nada lo cuidaba, así que podía
  // desaparecer en cualquier limpieza sin que nadie se enterara hasta
  // mirar la página de noche.
  const oscuro = cssTodo.match(/@media \(prefers-color-scheme: dark\)\{[\s\S]*?\n\}/g) || [];
  const regla = oscuro.map((b) => (b.match(/\.map iframe\{[^}]*\}/) || [])[0]).find(Boolean);
  assert.ok(regla, 'el mapa no se atenúa en el bloque de modo oscuro');

  const brillo = Number((regla.match(/brightness\(([\d.]+)\)/) || [])[1]);
  assert.ok(brillo > 0 && brillo < 1,
    `el filtro del mapa tiene que bajar el brillo, y declara brightness(${brillo})`);
});

test('la referencia para llegar al local no se corta en un celular angosto', () => {
  // Tenía nowrap con ellipsis y a 360px quedaba en "…a metros de": la
  // esquina, que es lo que sirve para ubicarlo, se perdía. Se encontró
  // midiendo el ancho real del texto contra el de su caja en 16 anchos
  // distintos, no leyendo el CSS.
  const regla = cssTodo.match(/#ubicacion \.loc-list \.sub\{([^}]*)\}/);
  assert.ok(regla, 'se fue la regla de la referencia de ubicación');
  assert.doesNotMatch(regla[1], /white-space:\s*nowrap/,
    'volvió el nowrap y la referencia se corta otra vez en celular');
});

test('el menú cerrado no se puede tabular', () => {
  // El cajón se corre con right:-100%, que lo saca de la vista pero NO
  // del orden de tabulación. Medido con un recorrido real de Tab: seis
  // de las catorce paradas de la página caían adentro del menú cerrado,
  // y caían en la cuarta, así que quien navega con teclado pasaba por
  // seis controles invisibles antes de llegar a la página. Ninguna
  // herramienta automática lo marcó: para axe el panel está "visible".
  //
  // visibility:hidden los saca sin tocar el diseño. Va con un retardo
  // igual a lo que dura el deslizamiento para no cortar la animación
  // de salida, y sin retardo al abrir.
  const cerrado = cssTodo.match(/\.menu-panel\{([^}]*)\}/);
  assert.ok(cerrado, 'se fue la regla del panel del menú');
  assert.match(cerrado[1], /visibility:\s*hidden/,
    'el menú cerrado volvió a quedar en el orden de tabulación');
  const abierto = cssTodo.match(/\.menu-panel\.active\{([^}]*)\}/);
  assert.ok(abierto, 'se fue la regla del menú abierto');
  assert.match(abierto[1], /visibility:\s*visible/,
    'el menú abierto quedó oculto: no se puede tabular adentro');
  // El retardo tiene que estar sólo al cerrar, o la animación de salida
  // se corta de golpe.
  assert.match(cerrado[1], /visibility\s+0s\s+linear\s+\.?\d/,
    'falta el retardo de visibility al cerrar: el menú desaparece de golpe');
});

// ============================================================
// Las otras dos páginas: 404 y privacidad
//
// Nadie las había auditado nunca. Estaban escritas enteras con colores
// literales y sin modo oscuro —de noche eran dos rectángulos blancos—,
// con contrastes por debajo del mínimo y sin <main>. Estos tests
// afirman que no vuelvan a salirse del sistema.
// ============================================================
for (const archivo of ['404.html', 'privacy.html']) {
  const otra = fs.readFileSync(path.join(raiz, '..', 'src', archivo), 'utf8');
  const otroCss = (otra.match(/<style>([\s\S]*?)<\/style>/) || [, ''])[1]
    .replace(/\/\*[\s\S]*?\*\//g, '');

  test(`${archivo} no escribe ningún color literal fuera de :root`, () => {
    // La regla del proyecto: todo color sale de un token con su par en
    // modo oscuro. Los únicos hexadecimales permitidos son los que
    // definen los tokens, o sea los que están adentro de un :root.
    const sinRoots = otroCss.replace(/:root\{[^}]*\}/g, '');
    const literales = [...sinRoots.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0]);
    assert.deepEqual(literales, [],
      `${archivo} volvió a escribir colores sueltos: ${literales.join(', ')}`);
    // Y tampoco en atributos style del HTML.
    const enLinea = [...otra.matchAll(/style="[^"]*#[0-9a-fA-F]{3,8}/g)].map((m) => m[0]);
    assert.deepEqual(enLinea, [],
      `${archivo} tiene un color escrito en un atributo style`);
  });

  test(`${archivo} tiene su par de modo oscuro`, () => {
    const claro = otroCss.match(/:root\{([^}]*)\}/);
    const oscuro = otroCss.match(/prefers-color-scheme: dark\)\{\s*:root\{([^}]*)\}/);
    assert.ok(claro, `${archivo} no declara tokens`);
    assert.ok(oscuro, `${archivo} se quedó sin bloque de modo oscuro`);
    // Todo token de color del modo claro tiene que tener su par.
    const deColor = (t) => [...t.matchAll(/(--[\w-]+)\s*:\s*#[0-9a-fA-F]{3,8}/g)].map((m) => m[1]);
    const faltan = deColor(claro[1]).filter((k) => !deColor(oscuro[1]).includes(k));
    assert.deepEqual(faltan, [],
      `${archivo}: estos colores no tienen par de noche: ${faltan.join(', ')}`);
  });

  test(`${archivo} pone su contenido adentro de un landmark`, () => {
    assert.match(otra, /<main[\s>]/,
      `${archivo} no tiene <main>: todo su contenido queda fuera de un landmark`);
  });
}

test('la maqueta del chat dice la verdad cualquier día de la semana', () => {
  // Decía "Hoy abrimos de 11:30 a 20:30" escrito a mano, y eso es cierto
  // de lunes a viernes nada más: el sábado el local cierra 15:30 y el
  // domingo no abre. Dos días de siete en los que la página le decía al
  // cliente que abría cinco horas más, justo al lado del cartel que dice
  // lo contrario. Alguien podía caer un sábado a las 19 a un local
  // cerrado.
  //
  // El test de "ninguna hora contradice a HORARIOS" no lo agarraba,
  // porque 11:30 y 20:30 SON horas de HORARIOS: la contradicción no
  // estaba en los números sino en el "hoy". Por eso este test recorre
  // los siete días en vez de mirar el archivo.
  // Primero: que la maqueta USE la función. Verificar que la función
  // conteste bien no sirve de nada si el renglón del chat sigue escrito
  // a mano al lado. Lo comprobé volviendo a poner el texto fijo: sin
  // esta línea, el test seguía en verde.
  // La pregunta pasó de "¿qué horarios tienen hoy?" a "¿hasta qué hora
  // están hoy?", así que lo que se busca es "hora" y no "horarios". Lo
  // que el test ata no es el texto de la pregunta sino que la respuesta
  // salga de la función: es lo único que no se puede romper en silencio.
  assert.match(html, /\{\s*user:\s*"[^"]*hora[^"]*",\s*bot:\s*respuestaDeHorario\(\)/,
    'el renglón del horario de la maqueta volvió a estar escrito a mano');

  const DIAS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const ESPERADO = [
    { dia: 'Sun', abre: false },
    { dia: 'Mon', abre: true, hasta: '20:30' },
    { dia: 'Sat', abre: true, hasta: '15:30' },
  ];
  for (const caso of ESPERADO) {
    const { respuestaDeHorario } = enElMomento(caso.dia, 12, 0);
    const texto = respuestaDeHorario();
    if (caso.abre) {
      assert.match(texto, new RegExp(`hasta las ${caso.hasta}`),
        `el ${caso.dia} la maqueta tendría que decir que cierra ${caso.hasta}, y dice: ${texto}`);
      assert.doesNotMatch(texto, /cerrado/i,
        `el ${caso.dia} abre y la maqueta dice que está cerrado: ${texto}`);
    } else {
      assert.match(texto, /cerrado/i,
        `el ${caso.dia} el local no abre y la maqueta dice: ${texto}`);
    }
  }
  // Y ninguna respuesta puede nombrar una hora que no esté en HORARIOS
  // para ESE día.
  // HORARIOS sale del archivo: un const dentro de un vm no es propiedad
  // del contexto, así que enElMomento no lo devuelve.
  const bloquesPorDia = [...html.match(/const HORARIOS = \[([\s\S]*?)\];/)[1]
    .matchAll(/bloques:\s*\[(.*?)\]\s*\}/g)]
    .map((m) => [...m[1].matchAll(/\[(\d+),\s*(\d+)\]/g)].map((b) => [+b[1], +b[2]]));
  assert.equal(bloquesPorDia.length, 7, 'HORARIOS dejó de tener siete días');

  for (const dia of DIAS) {
    const { respuestaDeHorario } = enElMomento(dia, 12, 0);
    const texto = respuestaDeHorario();
    const horasDelDia = bloquesPorDia[DIAS.indexOf(dia)].flat()
      .map((m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    for (const h of texto.match(/\d{2}:\d{2}/g) || []) {
      // Si hoy está cerrado, las horas son del próximo día que abre.
      if (!horasDelDia.length) continue;
      assert.ok(horasDelDia.includes(h),
        `el ${dia} la maqueta nombra ${h}, que no es horario de ese día (${horasDelDia.join(', ')})`);
    }
  }
});

test('la barra pegajosa no deja una franja de otro color arriba del hero', () => {
  // La barra es transparente y pegajosa, así que arriba del hero se ve
  // una franja de --bg del alto de la barra. Si el hero se pinta de
  // otro color, esa franja queda como una raya suelta cruzando el tope
  // —y --bg no aparece en ninguna otra parte de la página, porque todas
  // las bandas son --surface o la navy, así que se lee como un error y
  // no como el fondo.
  //
  // De día la diferencia es #F8F9FA contra #FFFFFF y no la ve nadie: por
  // eso estuvo así tanto tiempo. De noche es #12161B contra #1A1F26.
  //
  // No se arregla pintando la barra, que se desliza por encima de bandas
  // de distinto color: un color fijo ahí devuelve el rectángulo cruzando
  // la pantalla que esta misma barra ya tuvo y se sacó.
  const hero = html.match(/<section class="hero"[^>]*>/);
  assert.ok(hero, 'no está la sección del hero');
  assert.ok(!/background/i.test(hero[0]),
    `el hero volvió a pintarse de un color propio y la barra deja una franja arriba: ${hero[0]}`);
});
