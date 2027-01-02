// ============================================================
// Tests del panel de carga (src/admin.html)
//
// Mismo criterio que horarios.test.mjs: se lee el archivo de
// producción, no una copia. Si alguien cambia el CSS del panel, estos
// tests se rompen, que es lo que tienen que hacer.
//
// Dos de los invariantes de acá salieron de bugs reales encontrados
// abriendo la página, no leyendo el código. Están anotados.
// ============================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(raiz, 'src/admin.html'), 'utf8');

// Sin comentarios: la primera versión de estos tests leía adentro de
// uno y daba por declarada una regla que en realidad solo estaba
// explicada en prosa. Un test que se cree un comentario es peor que no
// tener test, porque además da confianza.
const css = html.match(/<style>([\s\S]*?)<\/style>/)[1].replace(/\/\*[\s\S]*?\*\//g, '');

const bloque = (re) => (css.match(re) || [])[0] || '';
const tokensDe = (texto) => {
  const t = {};
  for (const [, k, v] of texto.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) t[k] = v.trim();
  return t;
};

const rootClaro = tokensDe(bloque(/^:root\{[\s\S]*?\n\}/m));
const rootOscuro = tokensDe(bloque(/:root:not\(\[data-theme="light"\]\)\{[\s\S]*?\n  \}/));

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


test('el panel no escribe ningún color literal fuera de :root', () => {
  // La regla que CLAUDE.md marca como innegociable. El modo oscuro del
  // sitio se rompió tres veces por parchear componente por componente.
  const sinRoot = css.replace(/:root[^{]*\{[^}]*\}/g, '');
  const literales = [...sinRoot.matchAll(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g)]
    .map((m) => m[0]);
  assert.deepEqual(literales, [],
    `colores literales fuera de :root: ${literales.join(', ')}`);
});

test('todo token del modo claro tiene su par en el oscuro', () => {
  const colores = Object.keys(rootClaro).filter((t) => /^#|rgb/.test(rootClaro[t]));
  assert.ok(colores.length > 10, 'esperaba encontrar la paleta en :root');
  const faltantes = colores.filter((t) => !(t in rootOscuro));
  assert.deepEqual(faltantes, [],
    `estos colores no están redefinidos para modo oscuro: ${faltantes.join(', ')}`);
});

test('los textos llegan a AA sobre las superficies del panel', () => {
  for (const [modo, t] of [['claro', rootClaro], ['oscuro', rootOscuro]]) {
    for (const token of ['--text', '--text-2', '--text-3']) {
      for (const sup of ['--bg', '--surface']) {
        const r = contraste(t[token], t[sup]);
        assert.ok(r >= 4.5,
          `${token} sobre ${sup} en modo ${modo}: ${r.toFixed(2)}:1, hace falta 4.5:1`);
      }
    }
  }
});

test('los colores de estado se leen sobre la superficie de las tarjetas', () => {
  // --closed marca lo despublicado y el botón de borrar; --ok, el
  // aviso de guardado. Si no contrastan, la dueña no distingue el
  // estado de un producto.
  for (const [modo, t] of [['claro', rootClaro], ['oscuro', rootOscuro]]) {
    for (const token of ['--ok', '--closed', '--brand']) {
      const r = contraste(t[token], t['--surface']);
      assert.ok(r >= 4.5,
        `${token} sobre --surface en modo ${modo}: ${r.toFixed(2)}:1`);
    }
  }
});

test('el texto de la barra superior se lee sobre el navy', () => {
  for (const [modo, t] of [['claro', rootClaro], ['oscuro', rootOscuro]]) {
    for (const token of ['--text-inv', '--text-inv-2']) {
      const r = contraste(t[token], t['--surface-inv']);
      assert.ok(r >= 4.5, `${token} sobre --surface-inv en modo ${modo}: ${r.toFixed(2)}:1`);
    }
  }
});

test('el botón primario mantiene el contraste del sitio', () => {
  for (const [modo, t] of [['claro', rootClaro], ['oscuro', rootOscuro]]) {
    const r = contraste(t['--btn-text'], t['--btn-bg']);
    assert.ok(r >= 4.5, `--btn-text sobre --btn-bg en modo ${modo}: ${r.toFixed(2)}:1`);
  }
});

test('[hidden] le gana a los display de los componentes', () => {
  // Bug real, encontrado abriendo la página y no leyendo el código:
  // .btn declara display:inline-flex y .foto-previa display:block, y
  // los dos le ganaban por especificidad al atributo hidden. Resultado:
  // "Quitar la foto" se veía sin haber foto, y la vista previa se
  // dibujaba rota. Sin esta regla vuelve a pasar.
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important/,
    'falta la regla [hidden]{display:none !important}');
});

test('las áreas de tap llegan a 44px', () => {
  // CLAUDE.md: "Área de tap mínima 44×44 px." La dueña va a usar esto
  // desde el teléfono, y es la que menos margen tiene para errarle.
  const controles = ['.accion-principal', '.segmento', '.fila', '.volver',
                     '.texto-btn', '.btn-chico', '.interruptor', '.buscador input',
                     '.mas > summary'];
  // No alcanza con mirar la PRIMERA regla que matchea: una regla nueva
  // escrita más arriba en el archivo se roba el match y el test pasa a
  // medir otra cosa. Pasó con `.encabezado-fila .accion-principal`, que
  // no toca la altura y dejó el test en rojo con el botón intacto.
  //
  // Lo que hay que afirmar son dos cosas: que ALGUNA regla le dé los
  // 44px, y que NINGUNA se los baje. Así da igual cuántas reglas tenga
  // el selector y en qué orden estén.
  const alto = /(?:min-)?height:\s*(\d+)px/;
  for (const sel of controles) {
    const escapado = sel.replace(/[.>]/g, (c) => `\\${c}`).replace(/\s+/g, '\\s*');
    const reglas = [...css.matchAll(new RegExp(`([^{}]*${escapado})\\{([^}]*)\\}`, 'g'))];
    assert.ok(reglas.length, `no encontré ninguna regla de ${sel}`);

    const medidas = reglas.map((r) => (r[2].match(alto) || [])[1]).filter(Boolean).map(Number);
    assert.ok(medidas.length, `ninguna regla de ${sel} le da una altura`);
    assert.ok(medidas.some((m) => m >= 44),
      `ninguna regla de ${sel} llega a 44px: ${medidas.join(', ')}`);
    assert.ok(medidas.every((m) => m >= 44),
      `una regla de ${sel} lo baja de 44px: ${medidas.join(', ')}`);
  }
});

test('el panel no se indexa', () => {
  // No tiene que aparecer en Google.
  assert.match(html, /<meta\s+name="robots"\s+content="noindex/);
});

test('el límite de peso de las fotos coincide con el del servidor', () => {
  // Si el panel dejara pasar más de lo que el Worker acepta, la dueña
  // subiría medio megabyte por red de celular para que recién el
  // servidor le diga que no.
  const servidor = readFileSync(join(raiz, 'functions/api/imagenes.js'), 'utf8');
  const delServidor = servidor.match(/MAX_BYTES\s*=\s*(\d+)\s*\*\s*1024/)[1];
  const delPanel = html.match(/MAX_BYTES\s*=\s*(\d+)\s*\*\s*1024/)[1];
  assert.equal(delPanel, delServidor,
    `el panel permite ${delPanel} KB y el servidor ${delServidor} KB`);
});

test('ningún botón queda sin nombre que pueda leer un lector de pantalla', () => {
  // Antes esto afirmaba que los tres botones de icono de cada fila
  // tuvieran aria-label. Ya no existen: las filas son botones con el
  // nombre del producto adentro, y las acciones peligrosas se mudaron
  // a la ficha. El invariante que queda es el de fondo, y es más
  // fuerte: ningún botón del HTML puede quedar sin nombre accesible,
  // sea por su texto o por un aria-label. Un botón que solo tiene un
  // SVG adentro se anuncia como "botón" y no se sabe cuál es.
  const sinNombre = [];
  for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
    const [, attrs, contenido] = m;
    const tieneAria = /aria-label\s*=\s*"[^"]+"/.test(attrs);
    const texto = contenido.replace(/<svg[\s\S]*?<\/svg>/g, '')
                           .replace(/<[^>]+>/g, '').trim();
    if (!tieneAria && !texto) {
      sinNombre.push(attrs.trim().slice(0, 70));
    }
  }
  assert.deepEqual(sinNombre, [],
    `botones sin nombre accesible:\n  ${sinNombre.join('\n  ')}`);
});

test('el buscador tiene nombre accesible', () => {
  const campo = html.match(/<input[^>]*id="buscar"[^>]*>/)[0];
  assert.match(campo, /aria-label\s*=\s*"[^"]+"/,
    'el buscador no tiene label visible, así que necesita aria-label');
});

test('borrar pide confirmación, nombra el producto y ofrece la alternativa', () => {
  // Borrar no se deshace. El confirm tiene que nombrar el producto para
  // que no se borre el de al lado por tocar mal, y tiene que recordar
  // que existe la salida no destructiva: ocultarlo.
  const fn = html.match(/async function borrar\(\)[\s\S]*?\n  \}/)[0];
  assert.match(fn, /confirm\(/, 'borra sin confirmar');
  assert.match(fn, /p\.nombre/, 'el confirm no nombra el producto');
  assert.match(fn, /Mostrar en la página|ocultar/i,
    'no ofrece la alternativa de ocultarlo en vez de borrarlo');
});

test('la ficha no ofrece borrar cuando el producto todavía no existe', () => {
  // Un botón de borrar en un producto nuevo no tiene sentido y asusta.
  assert.match(html, /id="zona-peligro"[^>]*\bhidden\b/,
    'la zona de borrado tiene que arrancar oculta');
  assert.match(html, /\$\('#zona-peligro'\)\.hidden\s*=\s*esNuevo/,
    'la zona de borrado no se muestra según si el producto ya existe');
});


// ------------------------------------------------------------
// El tutorial guiado
// ------------------------------------------------------------

const pasos = [...html.matchAll(/\{\s*(?:sel:[^}]*?)?titulo: '([^']+)'/g)].map((m) => m[1]);

test('el tutorial tiene pasos y todos dicen algo', () => {
  assert.ok(pasos.length >= 5, `esperaba varios pasos, encontré ${pasos.length}`);
  for (const titulo of pasos) {
    assert.ok(titulo.trim().length > 2, `un paso sin título: "${titulo}"`);
  }
});

test('se puede salir del tutorial en cualquier paso', () => {
  // Es un tutorial, no una trampa. Si en algún paso no hubiera salida,
  // quedaría encerrada sin saber qué hacer.
  //
  // Lo que se afirma es la salida, no un botón en particular. Antes se
  // exigía que `salir` estuviera siempre y sin condición, y eso obligaba
  // a que el último paso mostrara "Cerrar" al lado de "Listo": dos
  // palabras distintas para el mismo cierre, porque `siguiente` en el
  // último paso se pasa de PASOS.length y cae en cerrarTutorial(). Dos
  // salidas que no se distinguen son su propia trampa.
  //
  // Así que: en los pasos del medio sale con "Salir"; en el último, con
  // "Listo". Lo que no puede pasar nunca es que no haya ninguna.
  const tarjeta = html.match(/tute\.tarjeta\.innerHTML = `[\s\S]*?`;/)[0];

  assert.match(tarjeta, /data-tute="salir"/, 'la tarjeta no ofrece salir');
  assert.ok(
    /ultimo \? '' : '<button[^']*data-tute="salir"/.test(tarjeta),
    'el botón de salir sólo puede faltar en el último paso, y sólo porque '
    + 'ahí cierra "Listo". Si lo condicionás por otra cosa, hay pasos sin salida.',
  );

  // Y el último cierra de verdad: "Listo" es `siguiente`, que se pasa del
  // último índice, e irAPaso cierra cuando se pasa.
  assert.match(tarjeta, /ultimo \? 'Listo' : 'Siguiente'/,
    'el último paso no ofrece "Listo"');
  // Antes acá estaba escrito "PASOS.length" tal cual, y al aparecer el
  // segundo recorrido —el de las fotocopias— la lista pasó a ser una
  // variable y el test se puso rojo contra código correcto. Lo que hay
  // que afirmar es que pasarse del último índice cierra, sea cual sea
  // la lista que se esté recorriendo.
  assert.match(
    html, /if \(i < 0 \|\| i >= \w+\.length\) return cerrarTutorial\(\)/,
    'pasarse del último paso tiene que cerrar el tutorial: si no, "Listo" '
    + 'no cierra nada y el último paso queda sin salida.',
  );
  // Y el largo que se compara es el de la lista que corre, no el de la
  // general: con "PASOS.length" fijo, el recorrido de fotocopias se
  // pasaría de largo o se cortaría antes, según cuál fuera más larga.
  const cuenta = html.match(/const lista = tute\.pasos \|\| PASOS;/);
  assert.ok(cuenta, 'el recorrido dejó de leer la lista que está corriendo');
});

test('los pasos que piden tocar algo no muestran "Siguiente"', () => {
  // Si estuvieran los dos, tocaría Siguiente sin hacer la acción y el
  // tutorial no le enseñaría nada.
  const tarjeta = html.match(/tute\.tarjeta\.innerHTML = `[\s\S]*?`;/)[0];
  assert.match(tarjeta, /p\.tocable \? '' :/,
    'el botón Siguiente no depende de si el paso espera un toque');
});

test('un paso cuyo elemento no está en pantalla se saltea solo', () => {
  // El buscador aparece recién con doce productos y los filtros pueden
  // no estar. Sin esto, el tutorial se clavaría señalando la nada.
  const fn = html.match(/async function irAPaso\([\s\S]*?\n  \}/)[0];
  assert.match(fn, /if \(!sirve\) return irAPaso\(i \+ direccion, direccion\)/,
    'no se saltean los pasos que no aplican');
});

test('el tutorial se puede volver a ver y no solo la primera vez', () => {
  // Antes esto afirmaba que el signo de pregunta llamara a abrirTutorial
  // derecho. Ahora abre la ayuda, y el paseo está abajo de las
  // respuestas: para acordarse de una sola cosa no hace falta hacerlo
  // entero. Lo que no puede pasar es que el paseo quede sin puerta.
  assert.match(html, /id="btn-tutorial"/, 'falta el botón de ayuda');
  assert.match(html, /id="btn-ver-paseo"/, 'falta el botón que vuelve a abrir el paseo');
  assert.match(script, /\$\('#btn-tutorial'\)\.addEventListener\('click', abrirAyuda\)/,
    'el signo de pregunta no abre la ayuda');
  assert.match(script, /\$\('#btn-ver-paseo'\)\.addEventListener\([\s\S]{0,200}?abrirTutorial\(\)/,
    'desde la ayuda no se puede volver a ver el paseo');
});

test('la ayuda se cierra antes de empezar el paseo', () => {
  // El paseo señala cosas de la pantalla de atrás. Con la hoja de ayuda
  // abierta encima no se vería ninguna.
  const h = script.match(/\$\('#btn-ver-paseo'\)\.addEventListener\([\s\S]*?\n  \}\);/);
  assert.ok(h, 'no encontré el handler de #btn-ver-paseo');
  assert.ok(h[0].indexOf('cerrarAyuda()') < h[0].indexOf('abrirTutorial()'),
    'hay que cerrar la ayuda antes de abrir el paseo, o el paseo señala '
    + 'elementos tapados por la hoja.');
});

test('la ayuda responde lo que el panel hace de verdad', () => {
  // Las respuestas nombran botones. Si alguno se renombra y la ayuda no,
  // la manda a buscar algo que no existe, que es peor que no tener ayuda.
  const ayuda = html.slice(html.indexOf('id="ayuda-pantalla"'),
                           html.indexOf('id="ficha"'));
  assert.ok(ayuda.length > 500, 'no encontré la pantalla de ayuda');
  for (const rotulo of ['Agregar un producto', 'Actualizar precios', 'Cambiar el orden',
                        'Mostrar en la página', 'Elegir una foto', 'Borrar este producto',
                        'Guardar']) {
    assert.ok(ayuda.includes(rotulo),
      `la ayuda ya no nombra "${rotulo}"`);
    assert.ok(html.split(rotulo).length > 2,
      `la ayuda nombra "${rotulo}" pero ese rótulo no existe en el panel`);
  }
});

// Devuelve el bloque @media de escritorio que contiene a la ficha,
// recortado por llaves: hay dos bloques de 1024 en el archivo y un
// indexOf suelto agarra el que no es.
function bloqueEscritorio() {
  let i = -1;
  for (;;) {
    const j = css.indexOf('@media (min-width:1024px)', i + 1);
    if (j < 0) break;
    const fin = finDeBloque(j);
    if (css.slice(j, fin).includes('.ficha-panel{')) return css.slice(j, fin);
    i = j;
  }
  throw new Error('no encontré el @media de escritorio de la ficha');
}
function finDeBloque(desde) {
  let n = 0, visto = false;
  for (let k = css.indexOf('{', desde); k < css.length; k++) {
    if (css[k] === '{') { n++; visto = true; }
    else if (css[k] === '}') { n--; if (visto && n === 0) return k + 1; }
  }
  return css.length;
}

test('en precios no hay dos botones principales', () => {
  // "Listo" y "Guardar N precios" quedaban los dos rellenos de --brand,
  // idénticos, en la misma pantalla: rgb(63,117,117) los dos. El
  // relleno es para Guardar, que es la acción de esta pantalla.
  assert.match(css, /#btn-precios\[data-activo="true"\]\{[^}]*background:var\(--surface\)/,
    'el "Listo" de precios vuelve a competir con Guardar');
  assert.match(css, /#btn-guardar-precios:not\(:disabled\)\{[^}]*background:var\(--brand\)/,
    'Guardar dejó de ser el botón principal');
  // En "Cambiar el orden" sí sigue relleno: ahí es el único botón.
  assert.match(css, /\.btn-orden\[data-activo="true"\]\{[^}]*background:var\(--brand\)/,
    'el "Listo" de ordenar tiene que seguir relleno, es el único que hay');
});

test('el porcentaje va plegado y no le come la pantalla a los precios', () => {
  // Abierto ocupaba 160 px fijos arriba de la lista y el primer precio
  // arrancaba al 61% de la pantalla: 3,5 filas de 16 visibles en una
  // pantalla cuyo único trabajo es escribir números.
  assert.match(html, /<details class="subir-precios" id="subir-precios"/,
    'el porcentaje dejó de estar plegado');
  const caja = html.slice(html.indexOf('id="subir-precios"'));
  assert.ok(caja.indexOf('<summary>') < caja.indexOf('f-porcentaje'),
    'el campo del porcentaje tiene que estar adentro del desplegable');
  assert.match(script, /\$\('#subir-precios'\)\.open = false;/,
    'entrar a precios tiene que encontrarlo plegado, no abierto de la vez pasada');
  const h = script.match(/\$\('#btn-precios'\)\.addEventListener\([\s\S]*?\n  \}\);/)[0];
  assert.ok(h.includes("$('#subir-precios').open = false;"),
    'el plegado no se hace al entrar y salir de precios');
});

test('el interruptor gana la pelea de especificidad', () => {
  // ".campo > label{ display:block }" tiene 0,1,1 y ".interruptor" sólo
  // 0,1,0, así que el display:flex del interruptor no se aplicaba y con
  // él se caían space-between, align-items y gap. El tilde quedaba
  // pegado al texto, a 164 px del borde izquierdo tanto en un celular
  // de 390 como en el panel de 1440, en vez de irse a la derecha.
  const regla = css.match(/([^\n{]*\.interruptor)\{([^}]*)\}/);
  assert.ok(regla, 'no encontré la regla del interruptor');
  assert.ok(regla[1].includes('.campo > label.interruptor'),
    'el interruptor tiene que ganarle a ".campo > label", que lo deja en '
    + 'display:block y mata su flex; el selector es ' + regla[1].trim());
  assert.match(regla[2], /display:flex/, 'el interruptor dejó de ser flex');
  assert.match(regla[2], /justify-content:space-between/,
    'sin space-between el tilde no se ancla a la derecha');
});

test('en la computadora el grupo y el subgrupo comparten renglón', () => {
  // Con todo en una columna la ficha era el formulario del celular
  // estirado: cada control de 656 px con 60 a 127 px de texto adentro,
  // y 522 px de scroll para seis campos. Grupo y subgrupo son una sola
  // decisión en dos pasos, así que van juntos.
  assert.match(html, /<div class="campo-par">/, 'falta el envoltorio del par');
  const par = html.slice(html.indexOf('<div class="campo-par">'),
                         html.indexOf('/.campo-par'));
  assert.ok(par.includes('f-categoria') && par.includes('f-subcategoria'),
    'el par no envuelve al grupo y al subgrupo');
  assert.ok(!par.includes('f-nombre') && !par.includes('f-precio'),
    'el par se comió campos que no son');
  assert.match(bloqueEscritorio(), /\.campo-par\{[^}]*grid-template-columns:1fr 1fr/,
    'el par no se abre en dos columnas en escritorio');
  const antes = css.slice(0, css.indexOf('@media'));
  assert.ok(!antes.includes('.campo-par{'),
    'el par tiene estilos fuera del @media: en el celular tiene que '
    + 'seguir siendo una columna, dos selects de 179 px no entran');
});

test('en la computadora la foto va en fila', () => {
  // El recuadro apilaba miniatura sobre botón. En fila mide lo mismo de
  // ancho y 56 px menos de alto.
  assert.match(bloqueEscritorio(), /\.foto-zona\{[^}]*flex-direction:row/,
    'la zona de foto no se acuesta en escritorio');
  const movil = css.match(/\.foto-zona\{[^}]*\}/)[0];
  assert.match(movil, /flex-direction:column/,
    'en el celular la foto tiene que seguir apilada');
});

test('el paseo va en el pie fijo, no al final de la lista', () => {
  // En la computadora el panel de la ayuda tiene alto fijo y la lista no
  // entra: con el botón al final de lo que scrollea, el borde del panel
  // lo cortaba al medio y se veía sólo su borde de arriba, que no se lee
  // como "hay más abajo" sino como un botón roto. Achicar la lista para
  // que entrara sólo alcanzaba en 1440x900.
  const hoja = html.slice(html.indexOf('id="ayuda-pantalla"'),
                          html.indexOf('id="ficha"'));
  const finScroll = hoja.indexOf('</div>', hoja.indexOf('ficha-scroll'));
  assert.ok(hoja.indexOf('id="btn-ver-paseo"') > finScroll,
    'el botón del paseo quedó adentro del área que scrollea: en la '
    + 'computadora lo corta el borde del panel');
  assert.match(hoja, /class="ficha-pie ayuda-paseo"/,
    'el paseo no usa el pie fijo de la ficha');
});

test('el pie de la ayuda se apila solo en pantallas angostas', () => {
  // Lado a lado en un celular el botón quedaba de 149 px con el texto
  // partido en dos renglones. Envuelve solo, sin media query.
  const css = html.match(/\.ayuda-paseo[\s\S]*?\.ayuda-paseo button\{[^}]*\}/)[0];
  assert.match(css, /flex-wrap:\s*wrap/, 'el pie no envuelve');
  assert.match(css, /flex:1 1 230px/, 'sin ancho mínimo, el botón se parte en dos renglones');
});

test('la ayuda se puede cerrar y no deja respuestas abiertas', () => {
  const fn = script.match(/function cerrarAyuda\(\)[\s\S]*?\n  \}/);
  assert.ok(fn, 'no encontré cerrarAyuda');
  assert.match(fn[0], /details\[open\]/,
    'abrirla y encontrar media pantalla desplegada de la vez pasada confunde');
  assert.match(script, /if \(e\.key === 'Escape'\) cerrarAyuda\(\)/,
    'la ayuda no se cierra con Escape');
});

test('si el tutorial abrió la ficha, la cierra al salir', () => {
  // Dejarla abierta sobre un producto cualquiera, sin que ella la haya
  // pedido, es la peor forma de terminar un tutorial.
  const fn = html.match(/function cerrarTutorial\(\)[\s\S]*?\n  \}/)[0];
  assert.match(fn, /abrioFicha/, 'no cierra la ficha que abrió el propio tutorial');
});

test('el tutorial aguanta que localStorage falle', () => {
  // En ventana privada o con las cookies bloqueadas, leerlo tira
  // excepción. Si eso explotara, el panel no cargaría.
  const lecturas = [...html.matchAll(/localStorage\.(get|set)Item\([^)]*\)/g)];
  assert.ok(lecturas.length >= 2, 'esperaba lectura y escritura del recordatorio');
  for (const m of lecturas) {
    const alrededor = html.slice(Math.max(0, m.index - 220), m.index + 160);
    assert.match(alrededor, /try\s*\{/, `sin try/catch: ${m[0]}`);
  }
});

test('la tarjeta del tutorial nunca se dibuja encima de lo que pide tocar', () => {
  // Esto se rompió de verdad. La tarjeta se ubicaba con dos números
  // fijos (240 y 232) que suponían su alto; con la línea de «probalo»
  // mide 294, así que en el paso de los grupos quedaba dibujada sobre
  // la fila que pedía tocar. El toque lo recibía la tarjeta, el paso no
  // avanzaba y el tutorial se trababa en el 3 de 9 sin forma de seguir.
  //
  // No se afirma que no haya números fijos, se ejecuta la función con
  // geometrías reales y se mira dónde termina la tarjeta.
  const cuerpo = html.match(/function ubicar\(p\) \{[\s\S]*?\n  \}/)[0];

  const correr = ({ pantalla, fila, alto }) => {
    let caja = { ...fila, bottom: fila.top + fila.height, right: fila.left + fila.width };
    const el = {
      scrollIntoView() {},
      getBoundingClientRect: () => caja,
    };
    const tarjeta = { offsetHeight: alto, style: {}, };
    const foco = { style: {}, dataset: {}, hidden: true };
    const ambito = {
      tute: { foco, tarjeta },
      document: { querySelector: () => el },
      window: {
        innerHeight: pantalla.alto,
        innerWidth: pantalla.ancho,
        scrollBy: ({ top }) => {
          caja = { ...caja, top: caja.top - top, bottom: caja.bottom - top };
        },
      },
    };
    const fn = new Function(...Object.keys(ambito), `${cuerpo}; return ubicar;`)
      (...Object.values(ambito));
    fn({ sel: '.fila', tocable: true });
    const arriba = parseFloat(tarjeta.style.top);
    return { arriba, abajo: arriba + alto, fila: caja };
  };

  const casos = [
    { nombre: 'iPhone, fila abajo',  pantalla: { alto: 844, ancho: 390 }, fila: { top: 536, left: 32, width: 326, height: 83 }, alto: 294 },
    { nombre: 'teléfono chico',      pantalla: { alto: 640, ancho: 360 }, fila: { top: 400, left: 16, width: 328, height: 83 }, alto: 294 },
    { nombre: 'con barra del navegador', pantalla: { alto: 664, ancho: 390 }, fila: { top: 430, left: 32, width: 326, height: 83 }, alto: 294 },
    { nombre: 'fila arriba de todo', pantalla: { alto: 844, ancho: 390 }, fila: { top: 90,  left: 32, width: 326, height: 83 }, alto: 294 },
    { nombre: 'tarjeta muy alta',    pantalla: { alto: 640, ancho: 360 }, fila: { top: 300, left: 16, width: 328, height: 83 }, alto: 380 },
  ];

  for (const c of casos) {
    const { arriba, abajo, fila } = correr(c);
    assert.ok(Number.isFinite(arriba), `${c.nombre}: la tarjeta quedó sin posición`);
    const seSolapan = !(abajo <= fila.top || arriba >= fila.bottom);
    assert.ok(!seSolapan,
      `${c.nombre}: la tarjeta (${arriba}→${abajo}) tapa la fila señalada ` +
      `(${fila.top}→${fila.bottom}); el toque no le llegaría`);
  }
});

test('los botones del tutorial quedan dentro de la pantalla', () => {
  // El mismo número fijo dejaba el pie de la tarjeta, con Siguiente,
  // abajo del borde en pantallas bajas.
  const cuerpo = html.match(/function ubicar\(p\) \{[\s\S]*?\n  \}/)[0];
  for (const alto of [260, 294, 340]) {
    for (const pantalla of [844, 740, 664, 640]) {
      let caja = { top: 400, left: 16, width: 328, height: 83, bottom: 483, right: 344 };
      const tarjeta = { offsetHeight: alto, style: {} };
      const ambito = {
        tute: { foco: { style: {}, dataset: {}, hidden: true }, tarjeta },
        document: { querySelector: () => ({ scrollIntoView() {}, getBoundingClientRect: () => caja }) },
        window: {
          innerHeight: pantalla, innerWidth: 390,
          scrollBy: ({ top }) => { caja = { ...caja, top: caja.top - top, bottom: caja.bottom - top }; },
        },
      };
      new Function(...Object.keys(ambito), `${cuerpo}; return ubicar;`)
        (...Object.values(ambito))({ sel: '.fila', tocable: true });
      const arriba = parseFloat(tarjeta.style.top);
      assert.ok(arriba >= 0,
        `tarjeta de ${alto}px en pantalla de ${pantalla}px: empieza en ${arriba}, fuera de la pantalla`);
      assert.ok(arriba + alto <= pantalla,
        `tarjeta de ${alto}px en pantalla de ${pantalla}px: termina en ${arriba + alto}, el pie con Siguiente queda afuera`);
    }
  }
});

// ------------------------------------------------------------------
// Achicado de fotos
//
// Se ejecuta la función de verdad con un canvas y un decodificador de
// mentira. Lo que se afirma es la decisión: cuánto achica, qué deja en
// paz y qué hace cuando no puede.
// ------------------------------------------------------------------
const achicador = (() => {
  const consts = html.match(/const MAX_BYTES = [\s\S]*?const CALIDADES = \[[^\]]*\];/)[0];
  const aBlob = html.match(/const aBlob = [\s\S]*?;\n/)[0];
  const nombreJpg = html.match(/const nombreJpg = [\s\S]*?;\n/)[0];
  const fn = html.match(/async function achicarFoto\(archivo\) \{[\s\S]*?\n  \}/)[0];

  return ({ ancho, alto, peso, bytesPorPixel = 0.12, decodifica = true }) => {
    const dibujado = [];
    const ambito = {
      createImageBitmap: async () => {
        if (!decodifica) throw new Error('no se puede abrir');
        return { width: ancho, height: alto, close() {} };
      },
      document: {
        createElement: () => ({
          width: 0, height: 0,
          getContext: () => ({ fillRect() {}, drawImage() {}, fillStyle: '' }),
          toBlob(listo, tipo, calidad) {
            dibujado.push({ ancho: this.width, alto: this.height, calidad });
            // Tamaño verosímil: proporcional a los píxeles y a la calidad.
            listo({ size: Math.round(this.width * this.height * bytesPorPixel * calidad) });
          },
        }),
      },
      File: class { constructor(partes, nombre, op) {
        this.size = partes[0].size; this.name = nombre; this.type = op.type; } },
    };
    const correr = new Function(...Object.keys(ambito),
      `${consts}\n${aBlob}\n${nombreJpg}\n${fn}\nreturn achicarFoto;`)(...Object.values(ambito));
    return correr({ size: peso, name: 'IMG_2024.HEIC' }).then((r) => ({ r, dibujado }));
  };
})();

test('una foto de celular se achica sola hasta entrar', async () => {
  // El caso real: 4032×3024 y 11 MB es lo que sale de cualquier celular
  // y el maximo son 500 KB. Sin esto, el panel se las rechazaba todas.
  const { r, dibujado } = await achicador({ ancho: 4032, alto: 3024, peso: 11.2 * 1024 * 1024 });
  assert.ok(r.size <= 500 * 1024, `quedo en ${Math.round(r.size / 1024)} KB, no entra`);
  assert.equal(r.type, 'image/jpeg');
  assert.equal(r.name, 'IMG_2024.jpg', 'tiene que quedar con nombre .jpg');
  assert.equal(dibujado[0].ancho, 900, 'el lado largo tiene que bajar a 900');
  assert.equal(dibujado[0].alto, 675, 'tiene que mantener la proporcion');
});

test('una foto vertical no se acuesta al achicarse', async () => {
  const { dibujado } = await achicador({ ancho: 3024, alto: 4032, peso: 11.2 * 1024 * 1024 });
  assert.ok(dibujado[0].alto > dibujado[0].ancho,
    `quedo ${dibujado[0].ancho}×${dibujado[0].alto}: se acosto`);
});

test('una foto que ya estaba bien no se recomprime', async () => {
  // Recomprimir lo que ya entraba solo le saca calidad sin ganar nada.
  const original = 180 * 1024;
  const { r, dibujado } = await achicador({ ancho: 600, alto: 600, peso: original });
  assert.equal(r.size, original, 'la toco cuando no hacia falta');
  assert.equal(dibujado.length, 0, 'la dibujo en un canvas sin necesidad');
});

test('el lado corto nunca baja del minimo que pide el servidor', async () => {
  // Si para entrar hubiera que achicarla por debajo de 200px, el
  // servidor la rechazaria igual y ella no entenderia por que.
  const { dibujado } = await achicador({
    ancho: 6000, alto: 300, peso: 9 * 1024 * 1024, bytesPorPixel: 4,
  });
  for (const d of dibujado) {
    assert.ok(Math.min(d.ancho, d.alto) >= 200,
      `dibujo ${d.ancho}×${d.alto}: el lado corto quedo abajo de 200`);
  }
});

test('una foto mas chica que el minimo se deja intacta', async () => {
  // Para que el aviso diga su medida real y no la de un recorte nuestro.
  const { r, dibujado } = await achicador({ ancho: 150, alto: 150, peso: 20 * 1024 });
  assert.equal(r.size, 20 * 1024);
  assert.equal(dibujado.length, 0);
});

test('si el navegador no puede abrir la foto, la sube igual', async () => {
  // Un HEIC que Safari no convirtio, un archivo roto. Que conteste el
  // servidor, que valida igual, en vez de romperse acá.
  const { r } = await achicador({ ancho: 0, alto: 0, peso: 8 * 1024 * 1024, decodifica: false });
  assert.equal(r.size, 8 * 1024 * 1024, 'se tiene que devolver el original tal cual');
});

test('el objetivo del achicado deja margen contra el limite del servidor', () => {
  const max = Number(html.match(/const MAX_BYTES = (\d+) \* 1024/)[1]);
  const obj = Number(html.match(/const OBJETIVO = (\d+) \* 1024/)[1]);
  assert.ok(obj < max, `el objetivo (${obj} KB) tiene que ser menor que el maximo (${max} KB)`);
});

test('el achicado respeta la orientacion que trae la foto', () => {
  // Las fotos de celular vienen derechas pero con una marca EXIF que
  // dice cómo rotarlas. Sin imageOrientation, createImageBitmap la
  // ignora y las verticales se suben acostadas.
  //
  // Esto se afirma sobre el código y no ejecutando, a diferencia de los
  // tests de acá arriba: hacen falta los bytes de una foto real con su
  // EXIF para que la diferencia se note, y el canvas de mentira no la
  // puede mostrar. El test de la foto vertical comprueba la proporción,
  // no esto.
  const fn = html.match(/async function achicarFoto\(archivo\) \{[\s\S]*?\n  \}/)[0];
  assert.match(fn, /createImageBitmap\(archivo, \{ imageOrientation: 'from-image' \}\)/,
    'se decodifica sin pedir la orientación del EXIF: las verticales van a salir acostadas');
});

test('el selector de grupo arranca sin elegir cuando no hay uno decidido', () => {
  // Antes se quedaba con el primero de la lista por orden alfabético.
  // Un producto cargado sin mirar ese campo se archivaba solo en un
  // grupo que ella nunca eligió, y después no lo encontraba.
  const fn = html.match(/function llenarSelector\(elegida\) \{[\s\S]*?\n  \}/)[0];
  assert.match(fn, /sinDecidir/, 'no contempla el caso de no tener grupo decidido');
  assert.match(fn, /<option value="" selected>/,
    'falta la opción vacía que la obliga a elegir');
});

test('guardar sin grupo avisa antes de ir al servidor', () => {
  const fn = html.match(/async function guardar\(\) \{[\s\S]*?\n  \}/)[0];
  assert.match(fn, /if \(!categoriaElegida\(\)\.trim\(\)\)/,
    'no se valida el grupo en el panel');
  const aviso = fn.match(/errorEnFicha\('([^']*grupo[^']*)'/);
  assert.ok(aviso, 'el aviso no nombra el grupo');
  assert.ok(aviso[1].length > 20, `aviso demasiado escueto: "${aviso[1]}"`);
  // Y le tiene que señalar el campo: así queda marcado como inválido,
  // apunta al mensaje y el foco va ahí.
  assert.match(fn, /errorEnFicha\([^;]*\$\('#f-categoria'\)\)/s,
    'el aviso del grupo ya no señala la lista de grupos');
});

test('un error de la ficha no deja el foco tirado', () => {
  // Al guardar sin nombre el error lo manda el servidor, y el botón
  // queda deshabilitado un instante mientras dice "Guardando…": el
  // navegador le suelta el foco y cae en BODY. Medido: quien usa
  // teclado quedaba al principio del documento sin saber qué pasó.
  // Sin los comentarios: buscar el texto a secas daba por bueno un
  // "// caja.focus();". Lo descubrí rompiéndolo a propósito y viendo
  // que el test seguía verde, que es exactamente para lo que sirve
  // romperlo a propósito.
  const fn = js.match(/function errorEnFicha\([\s\S]*?\n  \}/)[0]
    .replace(/\/\/[^\n]*/g, '');
  assert.match(fn, /caja\.focus\(\)/,
    'sin campo señalado nadie manda el foco al cartel: se pierde en BODY');
  assert.match(fn, /setAttribute\('aria-invalid'/,
    'el campo con el error ya no queda marcado como inválido');
  assert.match(fn, /removeAttribute\('aria-invalid'\)/,
    'nadie limpia el aria-invalid: el campo queda marcado después de corregirlo');
  // Y la caja tiene que poder recibir el foco.
  assert.match(html, /id="form-errores"[^>]*tabindex="-1"/,
    'la caja de errores dejó de poder recibir el foco');
});

test('el panel tiene un link para ver la página publicada', () => {
  // Sin esto tendría que escribir la dirección a mano para comprobar
  // que su cambio salió.
  assert.match(html, /id="ver-pagina"[^>]*href="\/"/, 'falta el link a la página');
  assert.match(html, /id="ver-pagina"[^>]*target="_blank"/,
    'tiene que abrirse aparte para no perder lo que estaba haciendo');
  assert.match(html, /id="ver-pagina"[^>]*rel="noopener"/, 'falta rel="noopener"');
});

test('al guardar se avisa que la página tarda en reflejarlo', () => {
  // La lista pública se cachea un minuto. Si mira enseguida y no ve el
  // cambio, lo va a cargar de nuevo pensando que falló.
  const fn = html.match(/async function guardar\(\) \{[\s\S]*?\n  \}/)[0];
  assert.match(fn, /tardar un minuto/, 'el aviso de guardado no menciona la demora');
});

test('el modo de reordenar deja las flechas de los extremos apagadas', () => {
  // Una flecha que no hace nada al tocarla es peor que una apagada.
  const fn = html.match(/function dibujarOrdenables\(cont, lista\) \{[\s\S]*?\n  \}/)[0];
  assert.match(fn, /i === 0 \? ' disabled' : ''/, 'el primero puede subir');
  assert.match(fn, /i === lista\.length - 1 \? ' disabled' : ''/, 'el último puede bajar');
  assert.match(fn, /aria-label="Subir /, 'las flechas no tienen nombre para lector de pantalla');
  assert.match(fn, /aria-label="Bajar /, 'las flechas no tienen nombre para lector de pantalla');
});

test('mover renumera la lista en vez de intercambiar dos ordenes', () => {
  // Los productos pueden tener todos orden 0: intercambiar dos ceros no
  // movería nada. Por eso se renumera y se guarda solo lo que cambió.
  const fn = html.match(/async function mover\(id, hacia\) \{[\s\S]*?\n  \}/)[0];
  assert.match(fn, /\(p\.orden \?\? 0\) !== k/, 'no se renumera por posición');
  assert.match(fn, /await cargar\(\)/, 'si falla el guardado no se vuelve al orden real');
});

test('las flechas llegan al area de tap minima', () => {
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1].replace(/\/\*[\s\S]*?\*\//g, '');
  const regla = css.match(/\.flecha\{[^}]*\}/)[0];
  assert.match(regla, /width:44px/, `la flecha no mide 44px de ancho: ${regla}`);
  assert.match(regla, /height:44px/, `la flecha no mide 44px de alto: ${regla}`);
});

// ============================================================
// El selector de "crear uno nuevo" no puede depender de un
// carácter que el parser de HTML reescriba
//
// Bug real, encontrado abriendo el panel. La opción "➕ Crear un grupo
// nuevo…" llevaba como value la cadena '\u0000nueva'. Al escribirse con
// innerHTML, el parser de HTML reemplaza el NUL por U+FFFD, así que el
// value del DOM nunca era igual a la constante del script.
//
// No fallaba a la vista: el campo para escribir el nombre simplemente
// no aparecía, y categoriaElegida() devolvía la cadena rota como si
// fuera el nombre elegido. Un producto guardado así quedaba en un grupo
// llamado "\uFFFDnueva" que no figuraba en ninguna lista. Es decir: la
// dueña no podía crear un grupo, y el intento le ensuciaba la base.
// ============================================================

// Sin comentarios, por el mismo motivo que el CSS de más arriba: acá se
// afirma qué hace el código, no qué dice la prosa que lo acompaña. Y al
// revés también: el comentario que explica este bug nombra el centinela
// viejo, y sin esto el test se marcaría a sí mismo.
const script = html.match(/<script>([\s\S]*?)<\/script>/g).join('\n')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');

test('ningún valor de <option> usa caracteres de control', () => {
  // \u0000-\u001F: el parser de HTML los reescribe o los descarta, así
  // que nunca sobreviven el viaje de ida y vuelta por el DOM.
  const malos = [...script.matchAll(/<option value="([^"]*)"/g)]
    .map((m) => m[1])
    .filter((v) => /[\u0000-\u001F\uFFFD]/.test(v));
  assert.deepEqual(malos, [],
    'un value de <option> con caracteres de control no sobrevive al parser');
  // Ojo con ampliar esto a "ningún \u0000 en el script": el panel usa
  // uno como separador para armar la huella del formulario y detectar
  // cambios sin guardar. Ese nunca pasa por el DOM y está bien. Lo que
  // no puede haber es un carácter de control en un atributo HTML.
});

test('la opción de crear se reconoce por data-, no por su value', () => {
  const opciones = [...script.matchAll(/<option[^>]*>➕ Crear un (grupo|subgrupo) nuevo/g)];
  assert.equal(opciones.length, 2, 'esperaba la opción de crear para grupo y subgrupo');
  for (const [tag] of opciones) {
    assert.match(tag, /data-nueva="1"/,
      `la opción "${tag}" tiene que marcarse con data-nueva`);
  }
  assert.match(script, /dataset\.nueva/,
    'nada lee dataset.nueva: la opción de crear no se puede reconocer');
});

test('el subgrupo es una lista acotada al grupo, no un texto libre', () => {
  // Antes era un <input type="text"> escondido abajo de todo, con la
  // ayuda "Casi nunca hace falta", cuando en los hechos todos los
  // productos tienen subgrupo. Escribirlo a mano obliga a tipear el
  // nombre exacto, y una letra de más crea un subgrupo fantasma.
  assert.match(html, /<select id="f-subcategoria">/,
    'el subgrupo volvió a ser un campo de texto libre');
  assert.ok(!/<input[^>]*id="f-subcategoria"/.test(html),
    'quedó el input de texto del subgrupo');
  assert.match(script, /function subgruposDe\(/,
    'falta la función que saca los subgrupos de un grupo');
  // Cambiar de grupo tiene que rearmar la lista: si no, el producto se
  // archiva en un subgrupo que pertenece a otro grupo.
  assert.match(script, /llenarSelectorSub\(''\)/,
    'cambiar de grupo no vacía la lista de subgrupos');
});

// ============================================================
// Pantalla de precios y barra lateral
// ============================================================

test('el aumento por porcentaje no escribe en la base', () => {
  // Llena las casillas y nada más: ella mira cómo quedarían y recién
  // ahí decide. Un botón que escribe de una en la base de precios da
  // miedo, y con razón. Si alguna vez aplicarPorcentaje() hace un
  // fetch, este test tiene que romperse.
  const fn = script.match(/function aplicarPorcentaje\(\)[\s\S]*?\n  \}/);
  assert.ok(fn, 'no encontré aplicarPorcentaje()');
  assert.ok(!/\bapi\(|fetch\(/.test(fn[0]),
    'aplicarPorcentaje() guarda: tiene que limitarse a llenar las casillas');
});

test('el aumento conserva el sufijo del precio', () => {
  // "$ 100 c/u" subido un 10% es "$ 110 c/u", no "$ 110". El c/u es
  // información de la dueña, no del número.
  const fn = script.match(/function aplicarPorcentaje\(\)[\s\S]*?\n  \}/)[0];
  assert.match(fn, /sufijo/,
    'el aumento tira el sufijo del precio');
});

test('la barra lateral es una sola, y el cajón es ella misma', () => {
  // Con dos juegos habría dos buscadores con estados distintos y dos
  // solapas que se contradicen, y todo el código que los busca por id
  // dejaría de saber a cuál le habla.
  // Por id y no por clase: #nivel1 también usa la clase .segmentos
  // para el estilo, así que contar la clase daba dos sin que nada
  // estuviera duplicado.
  for (const id of ['id="buscador"', 'id="segmentos"', 'id="nivel1"', 'id="ver-pagina"']) {
    assert.equal(html.split(id).length - 1, 1,
      `${id} aparece más de una vez: se duplicó la navegación`);
  }
  assert.match(script, /appendChild/, 'la barra lateral no acomoda nada');

  // Este test afirmaba lo contrario: que los elementos supieran VOLVER
  // a la columna del celular (un insertBefore) cuando la ventana se
  // achicaba. Eso era el diseño de dos casas, y es justo lo que se
  // sacó: en el celular bajaban y se apilaban en tres filas de
  // solapas, que es lo que no se entendía. Hoy los botones no se mudan
  // nunca; la que cambia de forma es la barra, que de 1024 para arriba
  // va al costado y más abajo sube como cajón. Si alguien vuelve a
  // poner una casa angosta, este test se pone rojo y tiene que leer
  // esto antes de darlo vuelta.
  const cajon = css.slice(css.indexOf('@media (max-width:1023px)'));
  // Atado al display:flex y no al selector suelto: el mismo selector
  // aparece dos veces, y la segunda es el `animation:none` de
  // prefers-reduced-motion. Renombrando la regla de verdad, la
  // aserción suelta seguía matcheando la otra y daba verde. Lo mostró
  // el mutante; es la misma trampa del sufijo que ya pasó tres veces
  // en este repo.
  assert.match(cajon, /body\[data-cajon="abierto"\] \.lateral\{[^}]*display:flex/,
    'el cajón no muestra la barra lateral: si es otro menú, son dos')
});

test('el cajón se abre desde abajo y se puede cerrar', () => {
  // La barra del pulgar va abajo y no arriba porque la dueña usa esto
  // parada en el local, con el teléfono en una mano: arriba a la
  // izquierda es el punto más lejos del pulgar que hay en la pantalla.
  const cajon = css.slice(css.indexOf('@media (max-width:1023px)'));
  assert.match(cajon, /\.pulgar\{[^}]*position:fixed/,
    'la barra del pulgar no está fija');
  assert.match(cajon, /\.pulgar\{[^}]*bottom:0/,
    'la barra del pulgar no está abajo: arriba no llega el pulgar');
  assert.match(cajon, /\.pulgar\{[^}]*padding-bottom:calc\(var\(--s3\) \+ env\(safe-area-inset-bottom\)\)/,
    'sin safe-area el botón queda debajo de la barra del iPhone');

  // El botón tiene que decir que abre algo y si está abierto, o un
  // lector de pantalla anuncia "Menú" y nada más.
  assert.match(html, /id="btn-cajon"[^>]*aria-controls="lateral"/,
    'el botón no dice qué abre');
  assert.match(html, /id="btn-cajon"[^>]*aria-expanded="false"/,
    'el botón no dice si está abierto');
  assert.match(script, /aria-expanded', 'true'/, 'aria-expanded no se actualiza al abrir');

  // Tres salidas: el velo, Escape, y elegir un destino. Sin la
  // tercera, elegir "Resumen" dejaría el cajón tapando el Resumen.
  assert.match(script, /velo\.addEventListener\('click', cerrarCajon\)/,
    'tocar afuera no cierra el cajón');
  // Atado a cerrarCajon y no al `=== 'Escape'` suelto: el panel ya
  // tiene otro manejador de Escape (el de la ficha), así que la
  // aserción suelta daba verde con esta línea borrada. Lo mostró el mutante.
  assert.match(script, /e\.key === 'Escape'\) cerrarCajon\(\)/,
    'Escape no cierra el cajón');
  assert.match(script, /closest\('\.segmento, \.lateral-salir, \.ver-pagina'\)/,
    'elegir un destino no cierra el cajón: quedaría tapando la pantalla a la que fuiste');

  // Por delegación y no botón por botón: las secciones las dibuja el
  // JS desde SECCIONES_ROTULO, así que una lista escrita a mano se
  // quedaría corta el día que haya una sección más.
  assert.match(script, /lateral\.addEventListener\('click'/,
    'los destinos se escuchan uno por uno y no por delegación');

  // El foco tiene que volver al botón ANTES de esconder la barra: si
  // se esconde un elemento con el foco adentro, el foco se va al body
  // y con el teclado se arranca de cero desde arriba de la página.
  const cerrar = script.slice(script.indexOf('function cerrarCajon()'));
  const iFoco = cerrar.indexOf('btn.focus()');
  const iOcultar = cerrar.indexOf('lateral.hidden = true');
  assert.ok(iFoco > -1 && iOcultar > iFoco,
    'el foco no vuelve al botón antes de esconder el cajón');
});

test('la barra lateral no existe en el celular', () => {
  // El panel es mobile-first porque la dueña lo usa del teléfono. La
  // barra es un agregado de escritorio, no al revés.
  assert.match(css, /\.lateral\{\s*display:none;?\s*\}/,
    'la barra lateral tiene que estar apagada por defecto');
  assert.match(css, /@media \(min-width:1024px\)/,
    'falta el bloque de escritorio que la enciende');
});

// ============================================================
// Resumen, ficha como panel, y alta de grupos
// ============================================================

test('el resumen y la lista nunca se muestran a la vez', () => {
  // Si quedaran los dos encendidos se verían uno encima del otro, con
  // los filtros y el buscador de una vista flotando sobre las cifras
  // de la otra. Es el "se superponen los menús" que había.
  assert.match(script, /\$\('#vista-resumen'\)\.hidden = !enResumen/,
    'el resumen no se apaga cuando no toca');
  assert.match(script, /\$\('#contenido'\)\.hidden = enResumen/,
    'la lista no se apaga al entrar al resumen');
});

test('el formulario deja lugar para el pie pegajoso', () => {
  // El pie con "Guardar" flota sobre el formulario. Sin este espacio
  // tapaba el último campo —la zona de la foto— incluso bajando del
  // todo, y en el celular también.
  assert.match(css, /#form\{[^}]*padding-bottom:/,
    'el formulario no reserva lugar para el pie: "Guardar" tapa el último campo');
});

test('en escritorio la ficha no tapa la barra lateral', () => {
  // En el celular la ficha ocupa toda la pantalla, que es lo correcto.
  // En la computadora eso tapaba todo y dejaba el formulario flotando
  // en medio de la nada.
  const escritorio = css.slice(css.indexOf('@media (min-width:1024px)'));
  assert.match(escritorio, /\.ficha\{[^}]*place-items:\s*center/,
    'la ficha no se centra en escritorio');
  assert.match(escritorio, /\.ficha\{[^}]*background:var\(--velo\)/,
    'la ficha no atenúa el fondo: no se distingue del contenido de atrás');
  assert.ok(css.indexOf('.ficha{\n  position:fixed') < css.indexOf('@media (min-width:1024px)\n{') ||
    css.lastIndexOf('place-items:center') > css.indexOf('position:fixed'),
    'el bloque de escritorio tiene que ir DESPUÉS de la regla base o no la pisa');
});

test('se puede sumar un grupo desde la pantalla de grupos', () => {
  // Un grupo no es una fila en ninguna tabla: existe mientras haya
  // productos con esa categoría. Por eso el botón abre la ficha con el
  // grupo nuevo ya elegido, en vez de crear algo vacío que
  // desaparecería al recargar.
  assert.match(script, /function botonGrupoNuevo\(\)/,
    'falta el botón para sumar un grupo');
  assert.match(script, /btn-grupo-nuevo/,
    'el botón no está conectado');
  assert.match(script, /sel\.selectedIndex = sel\.options\.length - 1/,
    'el botón no deja la ficha en "crear un grupo nuevo"');
});

test('el color de aviso del resumen es un token', () => {
  // Misma regla de siempre: ningún componente escribe un color. El
  // punto de "Sin foto" usaba --btn-bg-hover, que es turquesa y no se
  // lee como advertencia.
  assert.match(css, /--aviso:/, 'falta el token --aviso');
  assert.match(css, /\[data-tono="aviso"\]\{ background:var\(--aviso\)/,
    'el punto de aviso no usa el token');
});

test('el Resumen y Productos son un solo par de botones, y viven en la barra', () => {
  // Un solo #btn-resumen. Dos botones distintos significarían dos
  // estados de "activo" que se contradicen.
  assert.equal(html.split('id="btn-resumen"').length - 1, 1,
    'hay más de un botón de Resumen');
  assert.equal(html.split('id="btn-productos"').length - 1, 1,
    'hay más de un botón de Productos');

  // Y ahora su casa ES la barra lateral, en los dos tamaños: antes
  // tenían una casa ancha y una angosta y se mudaban al cruzar los
  // 1024 px. En el celular la barra no está apagada, está adentro del
  // cajón, así que escribirlos ahí no los esconde.
  const lateral = html.slice(html.indexOf('<aside class="lateral"'), html.indexOf('</aside>'));
  assert.ok(lateral.includes('id="nivel1"'),
    'el par Resumen|Productos no está en la barra: en el celular el cajón queda sin su primer nivel');
  assert.ok(!html.includes('hueco-nivel1-angosto'),
    'volvió la casa angosta: eso son otra vez dos filas de solapas apiladas en el celular');
});

test('el handler de las solapas no agarra al botón de Resumen', () => {
  // "Resumen" también es un .segmento. Con el selector suelto
  // (.segmento a secas) este handler le ponía estado.seccion =
  // undefined cada vez que se tocaba el resumen.
  assert.ok(!/querySelectorAll\('\.segmento'\)\.forEach\(\(b\) => \{\s*b\.addEventListener/.test(script),
    'el handler de secciones tiene que filtrar por [data-seccion]');
  assert.match(script, /querySelectorAll\('\.segmento\[data-seccion\]'\)\.forEach/,
    'falta el handler de secciones acotado por data-seccion');
});

test('al volver a una sección se sale del resumen', () => {
  // Tiene que pasar DENTRO del handler de la solapa. En un listener
  // aparte se registraba después y corría una vez ya redibujado, así
  // que la lista no volvía a aparecer.
  const h = script.match(/querySelectorAll\('\.segmento\[data-seccion\]'\)\.forEach[\s\S]*?\n  \}\);/);
  assert.ok(h, 'no encontré el handler de secciones');
  assert.match(h[0], /estado\.vista = 'productos'/,
    'tocar una solapa no sale del resumen');
});

test('la pantalla de precios apaga las herramientas de la lista', () => {
  // Quedaban "Agregar un producto" en grande, los filtros y "Cambiar
  // el orden" mientras escribías números. Eso la hacía ver desprolija.
  // El corte iba hasta un '} else if' que después dejó de existir, y sin
  // ese límite el test leía el resto del archivo y encontraba los
  // selectores en cualquier lado. Ahora corta donde cierra el bloque:
  // la primera llave sola en la indentación de la rama.
  const bloque = script.slice(script.indexOf('if (estado.precios) {'));
  const cierre = bloque.search(/\n {4}\}/);
  assert.ok(cierre > 0, 'no se encontró el final de la rama de precios');
  const dentro = bloque.slice(0, cierre);
  for (const sel of ['#btn-nuevo', '#filtros', '#btn-ordenar', '#ver-pagina']) {
    assert.ok(dentro.includes(sel), `precios no apaga ${sel}`);
  }
});

test('la pantalla de precios NO apaga la navegación', () => {
  // Antes se iba entera y desde el celular quedabas encerrada con un
  // "Volver" pelado, mientras que en la computadora "Resumen" seguía
  // ahí porque vivía en la barra: el mismo estado navegaba distinto
  // según el aparato. Salir con precios a medio escribir lo cuida el
  // aviso, no esconder la salida.
  // Mismo corte que el test de arriba, y por el mismo motivo: el
  // '} else if' que lo delimitaba dejó de existir, y sin límite este test
  // leía el resto del archivo y encontraba los selectores en cualquier
  // lado. Cortar mal acá es peor que en el otro, porque el test se vuelve
  // ruidoso en vez de ciego.
  const bloque = script.slice(script.indexOf('if (estado.precios) {'));
  const cierre = bloque.search(/\n {4}\}/);
  assert.ok(cierre > 0, 'no se encontró el final de la rama de precios');
  const dentro = bloque.slice(0, cierre);
  for (const sel of ['#nivel1', '#btn-resumen', '#btn-productos', '#segmentos', '#miga']) {
    assert.ok(!dentro.includes(sel), `precios vuelve a apagar ${sel}: te deja sin salida`);
  }
  assert.match(script, /function salirDePrecios\(\)/,
    'falta el aviso de precios sin guardar');
  assert.match(script, /sin guardar/,
    'el aviso no dice que hay precios sin guardar');
});

test('precios no toca las solapas', () => {
  // Apagarlas acá obligaría a prenderlas en el else, y ahí se verían
  // adentro de un grupo, que es justo lo que no tiene que pasar.
  const bloque = script.slice(script.indexOf('if (estado.precios) {'));
  const dentro = bloque.slice(0, bloque.indexOf('dibujar();'));
  assert.ok(!dentro.includes(".querySelector('.segmentos')"),
    'precios no debería tocar .segmentos: ya se apagan solas adentro de un grupo');
});

test('el pie de precios dice si queda algo sin guardar', () => {
  assert.match(script, /dataset\.hayCambios = n \? 'si' : 'no'/,
    'el pie no marca que hay cambios pendientes');
  assert.match(script, /precios sin guardar/,
    'el pie no dice cuántos precios quedan sin guardar');
  assert.match(css, /\[data-hay-cambios="si"\]/,
    'el pie no cambia de aspecto cuando hay algo sin guardar');
});

test('el subtítulo dice de qué sección habla', () => {
  // Estaba escrito a mano en el HTML y no lo cambiaba nadie: en
  // "Catálogo completo" seguía diciendo "Lo que se ve en la página de
  // inicio", que es justo lo que esa sección NO es.
  assert.match(script, /const SECCIONES_AYUDA = \{/,
    'no hay textos por sección');
  // Desde la DEFINICIÓN, no desde la primera aparición: el uso está
  // más arriba en el archivo que el const y la ventana caía ahí.
  const def = script.slice(script.indexOf('const SECCIONES_AYUDA = {'));
  for (const sec of ['novedades:', 'menu:']) {
    assert.ok(def.slice(0, 300).includes(sec), `SECCIONES_AYUDA no cubre ${sec}`);
  }
  assert.match(script, /encabezado-sub'\)\.textContent = SECCIONES_AYUDA/,
    'el subtítulo no sale del mapa');
});

test('adentro de un grupo el título es el grupo', () => {
  // Decía "Productos" mientras mirabas "Arte y manualidades": el
  // encabezado antes se apagaba adentro de un grupo y al dejarlo
  // prendido quedó con el texto de la lista de grupos.
  assert.match(script, /if \(enGrupo\) \{\s*\$\('#encabezado'\)\.querySelector\('h1'\)\.textContent = estado\.categoria/,
    'el título no toma el nombre del grupo');
});

test('la navegación va antes que las acciones y que el título', () => {
  // Estaba debajo de "Agregar un producto", así que en el celular lo
  // primero de la pantalla era un botón y no el menú. Primero dónde
  // podés ir, después dónde estás, y recién ahí las acciones.
  const pos = (id) => html.indexOf(`id="${id}"`);
  for (const id of ['nivel1', 'segmentos', 'miga', 'encabezado', 'btn-nuevo']) {
    assert.ok(pos(id) > -1, `falta ${id}`);
  }
  // El par Resumen|Productos y las secciones viven los dos en la barra
  // lateral, y ahí el orden es el de la lista: primero el nivel 1,
  // anidadas debajo las secciones.
  assert.ok(pos('nivel1') < pos('segmentos'),
    'el nivel 1 no va antes que las secciones');
  assert.ok(pos('miga') < pos('encabezado'),
    'la miga no va antes que el título');
  assert.ok(pos('encabezado') < pos('btn-nuevo'),
    'el título no va antes que las acciones');
});

test('arriba dice qué es esto', () => {
  // "Panel Web" para saber de un vistazo en qué estás parada; el
  // nombre del local va debajo, chico. El título NO cambia con la
  // navegación: de dónde estás se encargan la miga y el título grande.
  // Sin el id: no lo usaba nadie, ni el CSS ni el script ni un
  // aria-labelledby. Lo que importa es el texto y que nada lo pise.
  assert.match(html, /<h2>Panel Web<small>Librería Neneko<\/small><\/h2>/,
    'falta el título "Panel Web" arriba');
  assert.ok(!/nav-titulo'\)\.textContent|querySelector\('\.nav h2'\)\.textContent/.test(script),
    'el script le pisa el título de arriba');
});

test('ningún filtro puede quedar cortado al costado', () => {
  // Este test afirmaba lo contrario: que los filtros NO envolvieran,
  // porque el tercero solo en el segundo renglón se veía desparejo. Se
  // dio vuelta midiendo lo que costaba la otra mitad del trato: en un
  // solo renglón el tercer filtro quedaba cortado al 80% a 390 px, y el
  // 80% de "Sin mostrar 54" es "Sin mostrar 5". No un texto que se nota
  // truncado: otro número, entero y creíble, contradiciendo al
  // "54 sin mostrar" que la misma pantalla muestra más abajo.
  //
  // Queda escrito para que nadie lo vuelva a dar vuelta sin saber qué
  // se está comprando: desparejo es un problema de prolijidad, un
  // número cortado es un problema de verdad.
  //
  // Anclado al principio de renglón: sin eso, indexOf encuentra primero
  // `#pantalla > main > .filtros{`, la variante de escritorio, que
  // contiene la misma cadena y no declara nada de esto.
  const i = css.indexOf('\n.filtros{') + 1;
  assert.ok(i > 0, 'no se encontró la regla base .filtros');
  const bloque = css.slice(i, i + 1400).split('}')[0];
  assert.match(bloque, /flex-wrap:\s*wrap/,
    'sin envolver, el último filtro se corta justo en el número');
  assert.doesNotMatch(bloque, /overflow-x:\s*(auto|scroll|hidden)/,
    'si vuelve el scroll horizontal vuelve el corte');
});

test('ningún texto usa un token de superficie sin su fondo par', () => {
  // El aviso de desarrollo tenía color:var(--surface-inv) con
  // background:var(--surface-2). En modo claro andaba de casualidad;
  // de noche era navy sobre navy, 1,03:1, ilegible.
  //
  // Un token de superficie como color de texto solo vale cuando la
  // misma regla pinta el fondo que lo vuelve legible: --brand o
  // --surface-inv. Si no, es un par que nadie garantiza.
  const reglas = css.split('}');
  const malas = [];
  for (const r of reglas) {
    const m = r.match(/color:\s*var\(--(bg|surface[\w-]*)\)/);
    if (!m) continue;
    const fondo = r.match(/background(?:-color)?:\s*var\(--([\w-]+)\)/);
    if (!fondo || !['brand', 'brand-bright', 'surface-inv', 'surface-inv-2'].includes(fondo[1])) {
      malas.push((r.split('{')[0] || '').trim().slice(0, 60) + '  →  ' + m[0]);
    }
  }
  assert.deepEqual(malas, [],
    'texto pintado con un token de superficie sin el fondo que lo hace legible');
});

test('nada apaga el anillo de foco del teclado', () => {
  // :root define el anillo del proyecto (2,5px --brand, 3px de
  // separación), pero .campo input:focus traía outline:none y, por
  // ser más específica, se lo apagaba a los campos que la dueña
  // escribe: con teclado el borde pasaba de gris a turquesa y nada
  // más. Un cambio de borde de 1px no es un indicador de foco.
  const malas = [];
  for (const regla of css.split('}')) {
    if (!/outline:\s*none/.test(regla)) continue;
    if (!/:focus/.test(regla)) continue;
    malas.push((regla.split('{')[0] || '').trim().slice(0, 70));
  }
  assert.deepEqual(malas, [], 'reglas que apagan el foco visible');
  assert.match(css, /:focus-visible\{[^}]*outline:\s*2\.5px/,
    'falta el anillo de foco del proyecto');
});

test('un corte de internet se explica en castellano', () => {
  // fetch tira "Failed to fetch" cuando no hay red, y ese texto le
  // llegaba tal cual a la dueña: en inglés y sin decirle qué hacer.
  // Se traduce en api(), que es por donde pasan todas las llamadas.
  const bloque = script.slice(script.indexOf('async function api('),
    script.indexOf('async function api(') + 900);
  assert.match(bloque, /try \{\s*res = await fetch/,
    'el fetch de api() no está protegido: el error del navegador sale crudo');
  assert.match(bloque, /No se pudo conectar/, 'falta el mensaje en castellano');
  assert.match(bloque, /no se perdió/,
    'no le dice que lo que escribió sigue ahí, y va a creer que lo perdió');
});

test('el nombre no se repite dos veces en la pantalla ancha', () => {
  // La barra lateral encabeza con "Librería Neneko / Panel Web" y el
  // título centrado de arriba decía lo mismo al revés, las dos cosas
  // visibles a la vez. En el celular el título sí hace falta, porque
  // no hay barra lateral.
  const ancha = css.slice(css.indexOf('@media (min-width:1024px)'));
  assert.match(ancha.slice(0, 1800), /\.nav h2\{\s*display:\s*none/,
    'en pantalla ancha el nombre aparece dos veces');
  // Y la regla base tiene que seguir existiendo, antes del bloque de
  // 1024px: en el celular no hay barra lateral y el título es lo
  // único que dice dónde está parada.
  assert.ok(css.indexOf('.nav h2{') < css.indexOf('@media (min-width:1024px)'),
    'el título de la barra de arriba tiene que seguir existiendo para el celular');
});

test('la selección de los filtros no se apaga de noche', () => {
  // El elegido se pintaba con --surface-inv. De día eso es navy sobre
  // página clara y daba 10,77:1; de noche --surface-inv vale #16283A y
  // contra el fondo oscuro quedaba en 1,21:1, menos que el borde de un
  // filtro NO elegido, que llega a 1,81:1. O sea que de noche la
  // selección se leía al revés. --brand sí tiene par en los dos modos.
  const regla = (css.match(/\.filtro\[aria-pressed="true"\]\{[^}]*\}/) || [''])[0];
  assert.ok(regla, 'no encontré la regla del filtro elegido');
  assert.ok(!/--surface-inv/.test(regla),
    'el filtro elegido vuelve a usar --surface-inv, que de noche se funde con el fondo');
  assert.match(regla, /var\(--brand\)/,
    'el filtro elegido tiene que marcarse con el acento, que es el que tiene par en los dos modos');
});

test('los filtros y las acciones no se ven iguales', () => {
  // Eran cinco pastillas idénticas en dos filas y dos de ellas hacían
  // algo en vez de filtrar. Las pastillas redondas dicen estado; las
  // acciones van en rectángulo redondeado y con ícono.
  // Hay dos reglas `.filtro{`: una sola de flex:none y la de verdad.
  // Se juntan las dos, que es como las lee el navegador.
  const filtro = (css.match(/^\.filtro\{[^}]*\}/gm) || []).join('\n');
  const accion = (css.match(/^\.btn-orden\{[^}]*\}/gm) || []).join('\n');
  assert.ok(filtro && accion, 'no encontré las reglas de .filtro y .btn-orden');
  assert.match(filtro, /border-radius:\s*var\(--r-full\)/,
    'los filtros dejaron de ser pastillas redondas');
  assert.ok(!/border-radius:\s*var\(--r-full\)/.test(accion),
    'las acciones volvieron a tener la forma de los filtros');
  for (const id of ['btn-ordenar', 'btn-precios']) {
    const boton = (html.match(new RegExp(`<button class="btn-orden" id="${id}">[\\s\\S]*?</button>`)) || [''])[0];
    assert.ok(boton, `no encontré el botón ${id}`);
    assert.match(boton, /<svg/, `${id} perdió el ícono que lo distingue de un filtro`);
    assert.match(boton, /<span class="btn-orden-texto">/,
      `${id} necesita su span de texto: sin él el JS le pisa el ícono`);
  }
  // Y el JS tiene que escribir en el span, no en el botón: con
  // textContent sobre el botón, el ícono se borraba en el primer toque.
  assert.ok(!/\$\('#btn-(ordenar|precios)'\)\.textContent\s*=/.test(html),
    'el JS volvió a escribir sobre el botón entero y le borra el ícono');
});

test('las iniciales del círculo no agarran puntuación', () => {
  // Tomaba el primer carácter de cada palabra, así que
  // `Témperas "Alba" x12` daba un círculo que decía T": se comía la
  // comilla de apertura. Se extrae la función del archivo y se la
  // corre de verdad, para no afirmar sobre una copia.
  const fuente = (html.match(/const iniciales = \(nombre\) =>[\s\S]*?\|\| '\?';/) || [''])[0];
  assert.ok(fuente, 'no encontré la función de iniciales');
  const iniciales = eval(`(${fuente.replace(/^const iniciales = /, '').replace(/;$/, '')})`);
  const casos = [
    ['Témperas "Alba" x12', 'TA'],
    ['Cuaderno A4 rayado', 'CA'],
    ['(Oferta) Carpeta', 'OC'],
    ['2x1 Block de notas', '2B'],
    ['— — —', '?'],
    ['', '?'],
  ];
  for (const [entrada, esperado] of casos) {
    assert.equal(iniciales(entrada), esperado,
      `iniciales(${JSON.stringify(entrada)}) tendría que dar ${esperado}`);
  }
});

test('el foco no dibuja dos bordes turquesa concéntricos', () => {
  // El :root pone un anillo de 2,5px a 3px de separación y, además,
  // el :focus del campo le cambiaba el borde al mismo turquesa: dos
  // bordes del mismo color separados por tres píxeles de blanco se
  // leen como un borde doble mal dibujado. Con el anillo puesto, el
  // borde vuelve al de reposo.
  for (const sel of ['.campo input:focus-visible', '.buscador input:focus-visible']) {
    const escapado = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regla = (css.match(new RegExp(`${escapado}[^{]*\\{[^}]*\\}`)) || [''])[0];
    assert.ok(regla, `falta la regla de ${sel}: vuelve el borde doble`);
    assert.ok(!/border-color:\s*var\(--brand\)/.test(regla),
      `${sel} vuelve a pintar el borde de turquesa encima del anillo`);
  }
  // Y el anillo tiene que seguir existiendo.
  assert.match(css, /:focus-visible\{[^}]*outline:\s*2\.5px/,
    'desapareció el anillo de foco del teclado');
});

test('las preguntas de la ficha mantienen el mismo tono', () => {
  // Los demás rótulos preguntan; "Foto" a secas rompía el patrón.
  // Sólo los campos de la tapa de la ficha: los de la pantalla de
  // precios y los de "más opciones", que está plegada, no siguen este
  // patrón ni tienen por qué.
  const principales = ['f-nombre', 'f-precio', 'f-categoria', 'f-subcategoria'];
  for (const id of principales) {
    const texto = (html.match(new RegExp(`<label for="${id}">([^<]+)</label>`)) || ['', ''])[1].trim();
    assert.ok(texto, `no encontré el rótulo de ${id}`);
    assert.ok(texto.startsWith('¿'),
      `el rótulo de ${id} dejó de preguntar: "${texto}"`);
  }
  // Y el de la foto, que es el que rompía el patrón diciendo "Foto".
  const foto = (html.match(/<label>([^<]*foto[^<]*)<\/label>/i) || ['', ''])[1].trim();
  assert.ok(foto.startsWith('¿'),
    `el rótulo de la foto dejó de preguntar: "${foto}"`);
});

// ============================================================
// Proporción y distribución
//
// Los cuatro de acá salieron de mirar las pantallas completas con un
// catálogo del tamaño del real (40 productos en 4 grupos), no recortes
// de un elemento con la base de ejemplo de 9. Con pocos productos y
// capturas de un elemento suelto ninguno de estos se ve.
// ============================================================

test('la etiqueta de precio de la lista no agarra la caja del renglón de precios', () => {
  // Eran dos componentes con el mismo nombre de clase: el renglón de la
  // pantalla de precios (min-height 56, padding, flex) y la etiqueta
  // monoespaciada que va adentro de cada fila del listado. El primero
  // le caía encima al segundo y toda fila con precio pasaba de 60 a
  // 106 px, con el nombre y el precio separados por 35 px de nada.
  const etiqueta = [...css.matchAll(/(^|\})\s*\.fila-precio\s*\{([^}]*)\}/gm)]
    .map((m) => m[2]).join(' ');
  assert.ok(etiqueta.length > 0, 'no se encontró la regla de .fila-precio');
  for (const prop of ['min-height', 'padding', 'display']) {
    assert.ok(
      !new RegExp(`(^|[;{\\s])${prop}\\s*:`).test(etiqueta),
      `.fila-precio (la etiqueta del listado) no puede declarar ${prop}: `
      + 'eso es del renglón de la pantalla de precios, que se llama '
      + '.fila-precio-edicion justamente para no pisarla.',
    );
  }
});

test('las dos acciones de la lista entran en un solo renglón', () => {
  // Siguen compartiendo renglón, ahora adentro de .acciones y abajo de
  // "Agregar un producto". El motivo del padding no cambió: con --s4
  // los dos sumaban 174 + 180 + 12 de hueco = 366 px contra los 358
  // que mide el renglón de un celular de 390, y flex-wrap los mandaba
  // a una línea cada uno. --s3 los deja en 350.
  //
  // Medido con los tres juntos: en celular la botonera son dos
  // renglones y 120 px —el principal arriba a lo ancho, estos dos
  // abajo—, y de 760 para arriba los tres en un renglón de 52.
  // \n antes del selector, para agarrar la regla BASE y no la primera
  // que termine en ".btn-orden{": desde que existe `.acciones
  // .btn-orden{...}` la expresión vieja matcheaba ésa, que no tiene
  // padding, y el test se puso rojo con el CSS correcto. Es la trampa
  // que este repo ya pisó varias veces: una expresión que toma la
  // primera coincidencia da un resultado que depende del orden.
  const regla = bloque(/\n\.btn-orden\{[^}]*\}/);
  assert.ok(regla, 'no se encontró la regla base de .btn-orden');
  const pad = (regla.match(/padding\s*:\s*([^;]+);/) || [])[1] || '';
  assert.match(
    pad, /var\(--s3\)/,
    'el padding de .btn-orden tiene que ser --s3. Con --s4 los dos '
    + 'botones no entran en 390px y se parten en dos renglones.',
  );
});

test('los controles de la lista se despegan de las acciones del catálogo', () => {
  // El panel tenía casi todos los huecos en 16 o 24 px, así que lo
  // relacionado se separaba igual que lo que no y nada se agrupaba.
  // "Ver mi página" cierra el bloque de acciones: debajo suyo va el
  // corte grande, y los controles quedan pegados a lo que gobiernan.
  const ver = bloque(/\.ver-pagina\{[^}]*\}/);
  const margen = (ver.match(/margin\s*:\s*([^;]+);/) || [])[1] || '';
  assert.match(
    margen, /var\(--s6\)\s*$/,
    'el margen de abajo de .ver-pagina tiene que ser --s6: es el corte '
    + 'entre las acciones del catálogo y los controles de la lista.',
  );
  // Con el punto anclado a renglón, por lo mismo que arriba.
  const filtros = bloque(/\n\.filtros\{[^}]*\}/);
  assert.match(
    (filtros.match(/margin-bottom\s*:\s*([^;]+);/) || [])[1] || '',
    /var\(--s3\)/,
    'los filtros van a --s3 de lo que sigue: son parte del mismo bloque '
    + 'de controles, no un elemento suelto.',
  );
});

test('las cuentas de los filtros son del grupo donde estás parada', () => {
  // Adentro de un grupo de 4 productos las chapas decían 8, que es el
  // total de la sección.
  const fn = (html.match(/function dibujarFiltros\(\)\s*\{[\s\S]*?\n  \}/) || [])[0];
  assert.ok(fn, 'no se encontró dibujarFiltros');
  assert.match(
    fn, /estado\.categoria/,
    'dibujarFiltros tiene que acotar la cuenta al grupo abierto.',
  );
  assert.ok(
    !/porCategoria\(/.test(fn),
    'no puede contar con porCategoria: ése ya aplica filtrar(), así que '
    + 'el chip "Todos" mostraría lo que deja pasar el chip activo.',
  );
});

test('el precio sigue legible con la fila resaltada', () => {
  // El resalte de la fila se mezcla sobre la superficie, así que el
  // precio (que va en --brand) queda sobre un fondo más oscuro que el
  // de reposo. Con --surface-2, que es lo que había, daba 4,41:1:
  // abajo de AA por nueve centésimas. Esto afirma el par real, el peor
  // de los dos estados, no el cómodo.
  const regla = bloque(/\.fila:hover,\s*\n\.fila:active\{[^}]*\}/);
  assert.ok(regla, 'no se encontró el resalte de .fila');
  const mezcla = regla.match(
    /color-mix\(in srgb,\s*var\((--[\w-]+)\)\s*(\d+)%,\s*var\((--[\w-]+)\)\)/);
  assert.ok(mezcla, 'el resalte de la fila tiene que ser un color-mix de tokens');
  const [, tokenTinte, pct, tokenBase] = mezcla;

  const mezclar = (a, b, p) => {
    const n = (h) => [1, 3, 5].map((i) => parseInt(h.replace('#', '').slice(i - 1, i + 1), 16));
    const [x, y] = [n(a), n(b)];
    return '#' + x.map((v, i) => Math.round((v * p + y[i] * (100 - p)) / 100)
      .toString(16).padStart(2, '0')).join('');
  };

  for (const [modo, root] of [['claro', rootClaro], ['oscuro', rootOscuro]]) {
    const tinte = root[tokenTinte], base = root[tokenBase], marca = root['--brand'];
    assert.ok(tinte && base && marca, `faltan tokens en el modo ${modo}`);
    const fondo = mezclar(tinte, base, Number(pct));
    const r = contraste(marca, fondo);
    assert.ok(
      r >= 4.5,
      `en modo ${modo} el precio (--brand ${marca}) sobre la fila resaltada `
      + `(${fondo}) da ${r.toFixed(2)}:1, abajo del mínimo AA de 4,5.`,
    );
  }
});

test('el texto no se atenúa con opacidad', () => {
  // Dos bugs iguales, encontrados recorriendo todas las pantallas con el
  // catálogo grande: el nombre de los 54 productos sin terminar caía de
  // 12,63:1 a 2,85:1 con un `opacity:.5`, y el número de cada chapa de
  // filtro a 2,74:1 con un `opacity:.7`. Los dos declaraban un token con
  // contraste medido y después lo bajaban por un costado.
  //
  // La opacidad atenúa sin pedirle permiso al contraste, así que el
  // sistema de tokens deja de garantizar nada: es la misma clase de
  // agujero que tenía parchear el modo oscuro componente por componente.
  // Para apagar un texto está `--text-3`, que ya tiene el contraste
  // verificado en los dos modos.
  //
  // Los controles deshabilitados quedan afuera: WCAG 1.4.3 los exceptúa
  // explícitamente, y ahí la opacidad es la convención.
  const malos = [];
  for (const [, selector, valor] of css.matchAll(
    /([^{}]+)\{([^}]*\bopacity\s*:\s*0?\.\d+[^}]*)\}/g)) {
    const sel = selector.trim().split('\n').pop().trim();
    if (/:disabled|\[disabled\]|@keyframes|\bfrom\b|\bto\b|%$/.test(sel)) continue;
    if (/^\d+%/.test(sel)) continue;
    const op = (valor.match(/\bopacity\s*:\s*(0?\.\d+)/) || [])[1];
    malos.push(`${sel}  (opacity:${op})`);
  }
  assert.deepEqual(
    malos, [],
    'Estos selectores atenúan con opacidad en vez de usar un token:\n  '
    + malos.join('\n  ')
    + '\nSi lo que se busca es un texto apagado, usá var(--text-3).',
  );
});

test('los nombres de la pantalla de precios no se cortan', () => {
  // Con el catálogo de verdad se cortaban 5 de 16: "Lápices Color
  // Faber-Caste…", "Pincel Pelo Pony Chato Pl…". Piden entre 201 y 231
  // px y la columna da 190, porque al lado va el input del precio.
  // Poniendo precios el nombre es lo único que identifica la fila, así
  // que cortarlo deja a la dueña adivinando cuál está tocando.
  const regla = bloque(/\.fila-precio-edicion \.nombre-precio\{[^}]*\}/);
  assert.ok(regla, 'no se encontró .nombre-precio');
  assert.ok(
    !/white-space\s*:\s*nowrap/.test(regla),
    'el nombre de la pantalla de precios no puede ir en nowrap: con los '
    + 'nombres reales se corta y deja de identificar la fila. Que envuelva.',
  );
  assert.match(
    regla, /-webkit-line-clamp\s*:\s*2/,
    'tiene que envolver con tope de dos renglones, para que un nombre muy '
    + 'largo no estire la fila sin control.',
  );
});


test('la columna de escritorio es la misma que la de la ficha', () => {
  // La lista usaba 1100 y la ficha 720: el mismo producto, listado y
  // abierto, en dos columnas distintas.
  //
  // 1100 se eligió "para que la línea de texto no se vuelva ilegible en
  // un monitor grande", que es el criterio correcto para prosa. Pero
  // esta pantalla casi no tiene prosa: son filas de nombre y chevron.
  // Medido con el catálogo real, a 1100 quedaban 744 px de nada entre
  // el final del nombre y el chevron —diez veces el alto de la fila—;
  // a 720 quedan 364.
  const esc = bloque(/#pantalla > main\.container,[\s\S]*?\}/);
  assert.ok(esc, 'no se encontró la regla de ancho de escritorio');
  const tope = (esc.match(/max-width:(\d+)px/) || [])[1];
  assert.equal(
    tope, '720',
    'la columna de escritorio tiene que medir 720: es la que ya usa la '
    + 'ficha. Si la ensanchás, el nombre y el chevron se separan.',
  );
});

test('las cuatro cifras del Resumen entran en un renglón', () => {
  // Con minmax(170px) pedían 728 px y la columna de escritorio da 656:
  // caían 3 + 1 y la cuarta quedaba sola. Son cuatro cifras que se leen
  // de un vistazo; partidas en dos renglones dejan de ser un vistazo.
  const reg = bloque(/\.resumen-cifras\{[^}]*\}/);
  assert.ok(reg, 'no se encontró .resumen-cifras');
  const min = +(reg.match(/minmax\((\d+)px/) || [])[1];
  const columna = 720 - 2 * 32;   // la columna de escritorio, sin su padding
  const hueco = 16;               // --s4
  assert.ok(
    4 * min + 3 * hueco <= columna,
    `con minmax(${min}px) las cuatro cifras piden ${4 * min + 3 * hueco}px `
    + `y la columna de escritorio da ${columna}: la cuarta queda sola en su renglón.`,
  );
});

test('"Listo" en precios guarda, no descarta', () => {
  // Era una trampa de pérdida de datos. Los precios no se guardan hasta
  // tocar "Guardar N precios", y el botón "Listo" —el más visible de la
  // pantalla— sólo invertía el estado: escribir diez precios y tocar
  // Listo los perdía los diez, sin aviso.
  //
  // La protección ya existía (salirDePrecios) y estaba puesta en la miga
  // y en la solapa Resumen. Estaban cuidadas todas las salidas menos la
  // principal, la que dice "Listo".
  //
  // Guardar y no preguntar, porque en "Cambiar el orden" cada movimiento
  // se guarda solo y Listo sólo sale: la dueña aprende ahí que Listo
  // quiere decir "listo, ya está guardado". La palabra tiene que
  // significar lo mismo en los dos modos.
  const h = script.match(/\$\('#btn-precios'\)\.addEventListener\([\s\S]*?\n  \}\);/);
  assert.ok(h, 'no encontré el handler de #btn-precios');
  assert.match(h[0], /await guardarPrecios\(\)/,
    '"Listo" tiene que guardar antes de salir del modo precios.');
  assert.ok(
    /if \(!\(await guardarPrecios\(\)\)\) return;/.test(h[0]),
    'si el guardado falla hay que quedarse en la pantalla: salir igual '
    + 'perdería los precios, que es el bug original.');

  // Que la llamada exista no alcanza: con una salida temprana antes del
  // guardado, el bug vuelve entero y guardarPrecios queda de adorno más
  // abajo. Lo que importa es el orden.
  const guarda = h[0].indexOf('await guardarPrecios()');
  const apaga = h[0].indexOf('estado.precios = false');
  assert.ok(apaga > guarda,
    'el modo precios se apaga antes de guardar: así se pierden los '
    + 'números igual que antes.');

  // Y guardarPrecios tiene que informar si pudo, o el chequeo de arriba
  // sería siempre verdadero y el "return" nunca ocurriría.
  const g = script.match(/async function guardarPrecios\(\)[\s\S]*?\n  \}/);
  assert.ok(g, 'no encontré guardarPrecios');
  assert.match(g[0], /return false;/, 'guardarPrecios no avisa cuando falla');
  assert.match(g[0], /return true;/, 'guardarPrecios no avisa cuando funciona');
});

test('"Ver mi página" no ocupa lugar adentro de un grupo', () => {
  // Adentro de un grupo el link se comía 64 px justo entre el botón de
  // agregar y el buscador: el primer producto empezaba al 71% de un
  // celular de 844 px y entraban tres. Sigue estando en la sección y en
  // el Resumen.
  //
  // La decisión va en el bloque de navegación, que es el único que corre
  // en todas las vistas. Puesta en la rama de productos, el link quedaba
  // escondido al volver al Resumen desde adentro de un grupo, porque esa
  // rama no corre ahí y el hidden quedaba pegado.
  assert.match(script, /\$\('#ver-pagina'\)\.hidden = enGrupo;/,
    'la visibilidad de "Ver mi página" tiene que decidirse junto a la del '
    + 'resto de la navegación, con enGrupo.');
  const nav = script.slice(script.indexOf('const enGrupo'));
  assert.ok(nav.indexOf("$('#ver-pagina').hidden = enGrupo;") < nav.indexOf('if (estado.cargando)'),
    'tiene que estar en el bloque de navegación, antes de que dibujar() '
    + 'se vaya por cualquiera de sus ramas.');
});

test('el tutorial no manda a buscar una palabra que en el celular no está', () => {
  // El botón de ayuda muestra la palabra "Ayuda" recién desde 430 px de
  // ancho; en un celular de 320 o 390 es sólo el signo de pregunta. El
  // tutorial decía "tocá Ayuda arriba a la derecha", así que la mandaba a
  // buscar un rótulo que en su pantalla no existe. El panel está hecho
  // para alguien que sigue las instrucciones al pie de la letra: si dice
  // Ayuda y ve un "?", se frena.
  const medias = css.match(/@media[^{]*max-width:\s*(\d+)px[^{]*\{[\s\S]*?\n\}/g) || [];
  const ocultan = medias.filter((m) => /\.ayuda-txt\{[^}]*display:\s*none/.test(m));
  assert.ok(ocultan.length, 'ya no se esconde .ayuda-txt: revisá si el texto del tutorial puede volver a nombrarla');

  const pasos = script.slice(script.indexOf('const PASOS'), script.indexOf('const tute ='));
  assert.ok(!/\bAyuda\b/.test(pasos),
    'el tutorial vuelve a nombrar "Ayuda": en un celular angosto ese botón '
    + 'es sólo un signo de pregunta.');
  assert.match(pasos, /signo de pregunta/,
    'el tutorial tiene que nombrar el botón por lo que se ve, el signo de pregunta.');
});

test('el tutorial devuelve a donde estaba', () => {
  // El tutorial navega sola para mostrar las cosas: varios pasos vuelven
  // al inicio. Si lo abría estando adentro de un grupo para refrescar una
  // duda, al salir quedaba en "Productos" y tenía que volver a entrar.
  // Son dos toques, pero perder el lugar donde una estaba trabajando
  // desorienta, y es justo lo que el panel trata de evitar.
  assert.match(script, /tute\.volverA = \{ vista: estado\.vista, seccion: estado\.seccion, categoria: estado\.categoria \}/,
    'abrirTutorial no se acuerda de dónde salió');

  const cerrar = script.match(/function cerrarTutorial\(\)[\s\S]*?\n  \}/);
  assert.ok(cerrar, 'no encontré cerrarTutorial');
  assert.match(cerrar[0], /estado\.categoria = v\.categoria/,
    'cerrarTutorial no la devuelve al grupo donde estaba');
  assert.match(cerrar[0], /tute\.volverA = null/,
    'hay que limpiar volverA, o la próxima vez la manda a un lugar viejo');
  // Volver a una lista a medio ordenar o con precios a medio escribir
  // sería peor que volver a la lista limpia.
  assert.match(cerrar[0], /estado\.ordenando = false/, 'vuelve con el modo orden prendido');
  assert.match(cerrar[0], /estado\.precios = false/, 'vuelve con el modo precios prendido');
});

test('el contenido del panel no arranca pegado a la barra de arriba', () => {
  // La barra es sticky y tiene borde abajo. Lo primero del contenido en
  // el celular es el riel segmentado —una cápsula gris con las esquinas
  // redondeadas— y arrancaba exactamente sobre el borde: la línea le
  // cruzaba la curva de arriba y el riel no se leía como un control
  // apoyado en la página sino como uno cortado por la barra. Pasaba en
  // las seis pantallas, no sólo en Productos.
  //
  // El aire de arriba tiene que ser el mismo que el de abajo del riel,
  // que es lo que arma el ritmo 16-16-16 con las solapas y el título.
  // Por eso el test compara los dos y no contra un número escrito.
  const main = css.match(/#pantalla > main\.container\{([^}]*)\}/);
  assert.ok(main, 'no encontré la regla de la columna de contenido del panel');
  const arriba = (main[1].match(/padding-top:\s*var\((--s\d+)\)/) || [])[1];
  const abajo = (css.match(/(?:^|\n)\.segmentos\{[^}]*margin-bottom:\s*var\((--s\d+)\)/) || [])[1];
  assert.ok(abajo, 'no encontré el margen de abajo del riel segmentado');
  assert.equal(arriba, abajo,
    'el aire arriba del riel no coincide con el de abajo: arriba '
    + (arriba || 'ninguno') + ', abajo ' + abajo
    + (arriba ? '' : ' — sin padding, la cápsula se apoya sobre el borde de la barra'));
});

test('en la computadora ese aire se anula, porque ahí el riel no está', () => {
  // Arriba del corte el riel se muda a la barra lateral y lo primero
  // del contenido es el h1, que ya trae el suyo: con el padding del
  // celular quedaban 44 px entre la barra y el título.
  const i = css.indexOf('@media (min-width:1024px)');
  assert.ok(i > 0, 'no encontré el bloque de escritorio del panel');
  const bloque = css.slice(i);
  const regla = bloque.match(/#pantalla > main\.container\{([^}]*)\}/);
  assert.ok(regla && /padding-top:\s*0/.test(regla[1]),
    'el padding del celular se está colando en la computadora');
});

// La barra de arriba es de vidrio, y eso le saca el fondo: ya no tiene un
// color abajo sino lo que pase por detrás, que en el panel son las fotos de
// los productos y pueden ser oscuras. Así que el piso no se mide contra un
// fondo, se mide contra el peor fondo imaginable: negro puro y blanco puro.
//
// El eslabón flojo no es el que uno esperaría. Los botones van en --brand y
// aguantan hasta 94%, pero el subtítulo "Librería Neneko" va en --text-3 y
// no baja de 95%. Por eso la barra del panel es mucho menos vidrio que la
// del sitio, que está en 76%: no es una decisión estética sino el techo que
// imponen los colores que el header ya tenía, y se decidió no tocarlos.
//
// Este test no sabe cuánto es, lo calcula. Si mañana se aclaran esos colores
// y se baja la opacidad, el test deja pasar la bajada que los colores nuevos
// permitan y frena la que no.
const velo = (hex, alfa, detras) => {
  const c = hex.replace('#', '');
  const v = [0, 2, 4].map((i) => {
    const base = parseInt(c.slice(i, i + 2), 16);
    return Math.round(base * alfa + detras * (1 - alfa));
  });
  return '#' + v.map((x) => x.toString(16).padStart(2, '0')).join('');
};

test('el vidrio de la barra del panel no tapa lo que la barra dice', () => {
  const m = css.match(/(?:^|\n)\.nav\{[^}]*background:\s*color-mix\(in srgb,\s*var\((--[\w-]+)\)\s*(\d+)%/);
  assert.ok(m, 'la barra del panel dejó de ser de vidrio, o cambió de forma');
  const [, tokenFondo, pct] = m;
  const alfa = Number(pct) / 100;

  // los tokens que el header usa de verdad, sacados del CSS y no escritos acá
  const reglas = [...css.matchAll(/(?:^|\n)([^{}\n]*\.nav[^{}\n]*)\{([^}]*)\}/g)];
  const usados = [...new Set(reglas
    .flatMap(([, , cuerpo]) => [...cuerpo.matchAll(/(?:^|[;{\s])color:\s*var\((--[\w-]+)\)/g)]
      .map((x) => x[1])))];
  assert.ok(usados.length >= 2,
    `esperaba varios tokens de texto en la barra y encontré ${usados.length}: ${usados.join(', ')}`);

  const fallas = [];
  for (const [modo, t] of [['claro', rootClaro], ['oscuro', rootOscuro]]) {
    for (const token of usados) {
      if (!t[token] || !/^#/.test(t[token])) continue;
      for (const detras of [0, 255]) {
        const r = contraste(t[token], velo(t[tokenFondo], alfa, detras));
        if (r < 4.5) {
          fallas.push(`${token} en ${modo} con ${detras === 0 ? 'negro' : 'blanco'} detrás: ${r.toFixed(2)}:1`);
        }
      }
    }
  }
  assert.deepEqual(fallas, [],
    `con ${pct}% de ${tokenFondo} hay texto de la barra que no llega a AA sobre el peor fondo`);
});

test('el vidrio del panel se nombra una sola vez', () => {
  const reglasBarra = [...css.matchAll(/(?:^|\n)[^{}\n]*\.nav\{[^}]*\}/g)].map((x) => x[0]);
  const sueltos = reglasBarra
    .flatMap((r) => [...r.matchAll(/(?<!-webkit-)backdrop-filter:\s*([^;]+);/g)].map((x) => x[1].trim()))
    .filter((v) => v !== 'var(--nav-vidrio)');
  assert.deepEqual(sueltos, [],
    'hay un backdrop-filter escrito a mano en la barra: el vidrio va en --nav-vidrio');
});

test('la columna de escritorio se centra y no se encoge', () => {
  // Dos declaraciones que parecen independientes pero son una sola cosa.
  // main es un ítem del grid, y un margin auto en un ítem del grid le
  // apaga el stretch: pasa a medir lo que mide su contenido. Sin el
  // width:100% la columna cae de 720 a 337 px, a cualquier ancho.
  // El width parece de adorno y por eso se borra; este test lo frena.
  const i = css.indexOf('@media (min-width:1024px)');
  assert.ok(i > 0, 'no encontré el bloque de escritorio del panel');
  const regla = css.slice(i).match(/#pantalla > main\.container,\s*#pantalla > \.nav \.container\{([^}]*)\}/);
  assert.ok(regla, 'cambió la regla de la columna de escritorio');

  const centra = /margin-inline:\s*auto/.test(regla[1]);
  const ancho = /width:\s*100%/.test(regla[1]);
  assert.ok(centra,
    'la columna dejó de centrarse: pegada al borde, el vacío de la derecha '
    + 'crece sin tope (2440 px en una pantalla de 3440)');
  assert.ok(ancho,
    'falta el width:100%: con margin auto, un ítem del grid se encoge al '
    + 'ancho de su contenido y la columna queda en 337 px');
});

test('el punto de color tiene tamaño afuera de un contenedor flex', () => {
  // width y height no le hacen nada a un elemento inline vacío.
  // .cifra-punto se usa en dos lados: adentro de .cifra-rotulo, que es
  // flex y lo blockifica solo, y en la línea de ofertas del Resumen,
  // que es un párrafo. Ahí quedó en 0 px de ancho: el color estaba
  // bien puesto y el punto no se veía. Se encontró mirando el panel.
  const punto = bloque(/\.cifra-punto\{[^}]*\}/);
  assert.ok(punto, 'no encontré la regla del punto');
  assert.match(punto, /display\s*:\s*(inline-block|block|flex|inline-flex)/,
    'el punto no declara un display que le dé tamaño: afuera de un flex queda invisible');
});

test('el punto de la línea de ofertas no queda pegado al texto', () => {
  // Esa línea no es flex, así que el gap no existe y el aire tiene
  // que venir de un margen.
  const regla = bloque(/\.resumen-ofertas \.cifra-punto\{[^}]*\}/);
  assert.match(regla, /margin-right\s*:\s*var\(--s\d\)/,
    'falta el margen entre el punto y el texto de la línea de ofertas');
});

test('el campo de precio no se queda con el color del navegador', () => {
  // La regla ponía sólo geometría (ancho, alto, alineación) y dejaba
  // el fondo al user-agent: #3B3B3B de noche. Era lo único del panel
  // fuera de la paleta. De día no se notaba, porque el campo blanco
  // del navegador se parece a un campo. Se encontró en modo oscuro.
  const regla = bloque(/\.fila-precio-edicion input\{[^}]*\}/);
  assert.ok(regla, 'no encontré la regla del campo de precio');
  for (const prop of ['background', 'color', 'border']) {
    assert.match(regla, new RegExp(`${prop}\\s*:[^;]*var\\(--`),
      `el campo de precio no declara ${prop} con un token: se lo pone el navegador`);
  }
});

test('la marca de precio tocado no repinta el fondo', () => {
  // El background de ese estado era un parche contra el color del
  // navegador, no una señal: con la caja ya pintada en reposo, repetir
  // el fondo no dice nada y esconde que el reposo estaba sin pintar.
  const regla = bloque(/\.fila-precio-edicion input\[data-cambiado="si"\]\{[^}]*\}/);
  assert.ok(regla, 'no encontré la regla del precio tocado');
  assert.doesNotMatch(regla, /(^|[;{\s])background\s*:/,
    'el estado "tocado" vuelve a pintar el fondo: la señal son el borde y el halo');
});

test('ningún campo de texto se queda con la piel del navegador', () => {
  // Tres veces pasó lo mismo: una regla le da las medidas al campo
  // (ancho, alto, alineación) y nadie le da el color, así que lo pone
  // el user-agent. De noche sale un #3B3B3B marrón que no está en
  // ninguna paleta; de día sale blanco con borde gris, que se parece
  // tanto a un campo que nadie lo mira dos veces. Por eso los tres se
  // encontraron en modo oscuro y ninguno en modo claro.
  //
  // El invariante es la forma exacta del defecto: si una regla se toma
  // el trabajo de medir un input, es la regla que lo dibuja, y tiene
  // que darle también el fondo. No hay lista de componentes escrita
  // acá: se recorren todas las reglas del CSS que midan un input.
  const reglas = css.match(/[^{}]*\binput\b[^{}]*\{[^}]*\}/g) || [];
  const miden = reglas.filter((r) =>
    /(^|[;{\s])(width|min-height)\s*:/.test(r) &&
    // accent-color es la forma de pintar un control nativo (la casilla
    // de "se muestra en la página"). Ésos no llevan fondo propio: el
    // navegador dibuja la casilla y el token le da el color.
    !/accent-color\s*:/.test(r));

  assert.ok(miden.length >= 3,
    `esperaba varias reglas que midan un input, encontré ${miden.length}`);

  const sinFondo = miden
    .filter((r) => !/background\s*:\s*var\(--/.test(r))
    .map((r) => r.slice(0, r.indexOf('{')).trim().replace(/\s+/g, ' '));

  assert.deepEqual(sinFondo, [],
    `estas reglas miden un campo y no le dan fondo, así que se lo pone el navegador: ${sinFondo.join(' | ')}`);
});

test('la grilla de escritorio no se activa en el modo de ordenar', () => {
  // En escritorio la lista se acomoda en tarjetas, y eso está bien para
  // mirar. Para ordenar no: se ordena con flechas ↑↓ y el cartel dice
  // "movelos con las flechas", pero en una grilla de tres columnas la
  // flecha de abajo manda el producto a la celda de AL LADO. Se vio
  // probándolo, no leyendo el CSS.
  //
  // Lo que lo evita es que la grilla esté scopeada a `:has(> .fila)`:
  // al ordenar las filas pasan a ser `.fila-orden`, y en la pantalla de
  // precios son `.fila-precio-edicion`, así que el selector se apaga
  // solo en los dos modos donde estorba. Simplificarlo a `.grupo` a
  // secas es un cambio que parece inocente y rompe esto en silencio.
  const reglas = css.match(/[^{}]*\.grupo[^{}]*\{[^}]*\}/g) || [];
  const enGrilla = reglas.filter((r) => /display\s*:\s*grid/.test(r));
  assert.ok(enGrilla.length > 0, 'no se encontró la grilla de escritorio');

  const sinScope = enGrilla
    .filter((r) => !/:has\(\s*>\s*\.fila\s*\)/.test(r))
    .map((r) => (r.split('{')[0] || '').trim());
  assert.deepEqual(sinScope, [],
    'una regla pone .grupo en grilla sin limitarla a :has(> .fila): '
    + 'en modo ordenar las flechas van a mover de costado');
});

test('los filtros no se centran sin `safe`', () => {
  // .filtros lleva overflow-x:auto para que en pantallas chicas se
  // llegue al último filtro deslizando. Un contenedor flex centrado que
  // desborda se recorta por los DOS lados, y lo que sale por la
  // izquierda no se alcanza ni con scroll: no hay scroll negativo.
  //
  // `safe center` alinea al principio en cuanto no entra. Es la
  // diferencia entre un filtro inalcanzable y uno al que se llega.
  //
  // Antes este test exigía además que los filtros ESTUVIERAN
  // centrados, y eso era el mecanismo de entonces: eran una fila sola
  // a todo el ancho. Hoy son la mitad derecha de la barra de
  // herramientas y no se centran, así que esa exigencia dejaba el test
  // en rojo por un peligro que ya no existe. Lo que sigue valiendo, y
  // es lo único que hace falta afirmar, es que nadie los vuelva a
  // centrar sin `safe`.
  const centrados = (css.match(/[^{}]*\.filtros[^{}]*\{[^}]*\}/g) || [])
    .filter((r) => /justify-content\s*:[^;]*center/.test(r));

  const sinSafe = centrados
    .filter((r) => !/justify-content\s*:\s*safe\s+center/.test(r))
    .map((r) => (r.split('{')[0] || '').trim());
  assert.deepEqual(sinSafe, [],
    'los filtros se centran sin `safe`: si algún día no entran, '
    + 'los primeros quedan fuera de alcance');
});

test('lo que el JS dibuja adentro de main también queda topado en escritorio', () => {
  // El tope de 720 del escritorio se escribió al principio como
  // `#pantalla > main > .X`, con el combinador de hijo directo. Para la
  // mitad de los elementos eso es verdad —el título, el aviso, los
  // filtros cuelgan de main—, pero el botón de grupo nuevo y la barra
  // de guardar precios los dibuja el JS adentro de otro div. Los
  // selectores existían, eran válidos, y no pintaban nada: quedaban de
  // 1496 px al lado de la lista de 720 que gobiernan.
  //
  // Un selector que no matchea no falla ni avisa, así que no se puede
  // confiar en leerlo. Lo que se afirma acá es lo único que un test de
  // texto puede afirmar: que estos dos NO están escritos como hijos
  // directos de main. Encontrarlo hizo falta medir el DOM.
  for (const clase of ['btn-grupo-nuevo', 'barra-guardar-precios']) {
    const reglas = (css.match(new RegExp(`[^{}]*\\.${clase}[^{}]*\\{[^}]*\\}`, 'g')) || [])
      .filter((r) => /max-width|justify-content/.test(r));
    assert.ok(reglas.length > 0, `no se encontró ninguna regla de ancho para .${clase}`);
    const comoHijoDirecto = reglas
      .map((r) => (r.split('{')[0] || '').trim())
      .filter((sel) => new RegExp(`main\\s*>\\s*\\.${clase}`).test(sel));
    assert.deepEqual(comoHijoDirecto, [],
      `.${clase} no cuelga de main: escrito con > el selector no matchea nada`);
  }
});

test('el botón de grupo nuevo se alinea con la grilla, no con un ancho propio', () => {
  // El botón viene pegado abajo de la lista de grupos, así que comparte
  // sus bordes. Lo que se afirma no es el número sino que sea EL MISMO
  // número: dos topes que tienen que coincidir, escritos por separado,
  // coinciden hasta que alguien toca uno.
  const tope = (termina) => {
    const regla = (css.match(/[^{}]*\{[^}]*\}/g) || []).find((r) => {
      const sel = (r.split('{')[0] || '').trim();
      return sel.endsWith(termina) && /max-width/.test(r);
    });
    assert.ok(regla, `no se encontró una regla con max-width que termine en "${termina}"`);
    return (regla.match(/max-width\s*:\s*([^;}]+)/) || [])[1].trim();
  };
  // El de la grilla termina ahí; el del botón sigue con el hermano.
  const grilla = tope('.grupo:has(> .fila)');
  const boton = tope('.grupo:has(> .fila) + .btn-grupo-nuevo');
  assert.equal(boton, grilla,
    `el botón topa en ${boton} y la grilla en ${grilla}: no van a alinear`);

  // Y que el tope salga de una variable y no de un número suelto: el
  // mismo ancho lo usan la grilla, las cifras del Resumen y este botón.
  assert.match(grilla, /^var\(--/, 'el ancho de la grilla tiene que salir de un token');
});

// ============================================================
// Las tres secciones del panel
//
// Estas funciones se extraen del archivo y se evalúan, no se copian:
// si alguien las mueve o las reescribe, el test se rompe, que es lo
// que tiene que hacer. Dependen sólo de `estado` y de dos constantes,
// así que corren con un sandbox mínimo.
// ============================================================
// Sin las líneas comentadas. Un test que busca el texto de una llamada
// da por bueno un "// esaLlamada();", así que afirma algo que ya no es
// cierto sin poder notarlo. Pasó con el manejo del foco: comenté la
// línea y el test siguió verde.
//
// Se sacan sólo las líneas que son comentario enteras, que es la forma
// en que se desactiva código. Un comentario al final de una línea deja
// la línea, y así no se rompe una URL con // adentro de un string.
const js = html.match(/<script>([\s\S]*?)<\/script>/)[1]
  .split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');

/** Saca el cuerpo de una const con función flecha o de una function. */
function fuenteDe(nombre) {
  const re = new RegExp(`\\n  (?:const|function) ${nombre}\\b[\\s\\S]*?\\n  \\};?\\n`);
  const m = js.match(re);
  assert.ok(m, `no encontré ${nombre} en admin.html: ¿se renombró o se movió?`);
  return m[0];
}

function sandbox(estado, extra = {}) {
  const ctx = {
    estado,
    categoriaElegida: () => extra.categoriaElegida || '',
    assert,
  };
  vm.createContext(ctx);
  vm.runInContext(
    // Las dos constantes salen del archivo, no escritas acá: si cambian
    // de valor el test sigue afirmando lo que el panel hace de verdad.
    js.match(/\n  const SECCION_TODO = .*;/)[0] +
    js.match(/\n  const GRUPO_OFERTAS = .*;/)[0] +
    fuenteDe('deSeccion') + fuenteDe('catMostrada') + fuenteDe('seccionParaGuardar') +
    // const no queda como propiedad del contexto: hay que sacarlas a mano.
    '\nglobalThis.salida = { deSeccion, catMostrada, seccionParaGuardar };',
    ctx,
  );
  return ctx.salida;
}

const prodP = (id, seccion, categoria, extra = {}) =>
  ({ id, seccion, categoria, nombre: id, activo: 1, orden: 0, ...extra });

test('Página Principal muestra lo que muestra la página: servicios, novedades y ofertas', () => {
  const productos = [
    prodP('s1', 'novedades', 'Servicios'),
    prodP('n1', 'novedades', 'Novedades'),
    prodP('c1', 'menu', 'Librería Escolar', { oferta: '2x1' }),
    prodP('c2', 'menu', 'Librería Escolar'),
  ];
  const ctx = sandbox({ seccion: 'novedades', productos });
  assert.deepEqual(ctx.deSeccion().map((p) => p.id), ['s1', 'n1', 'c1'],
    'la oferta del catálogo tiene que estar, y lo que no está en oferta no');
});

test('la oferta del catálogo se agrupa bajo Ofertas, no bajo su grupo', () => {
  // Si se mostrara bajo "Librería Escolar", la fila diría "Librería
  // Escolar · 4 productos" cuando ese grupo tiene veinte. El número
  // sería falso y la pantalla no se parecería a la página.
  const p = prodP('c1', 'menu', 'Librería Escolar', { oferta: '2x1' });
  const enPortada = sandbox({ seccion: 'novedades', productos: [p] });
  assert.equal(enPortada.catMostrada(p), 'Ofertas');
  // Pero el grupo guardado no se toca: es lo que hace que el día que la
  // oferta se termine el producto vuelva solo a su estante.
  assert.equal(p.categoria, 'Librería Escolar');
  const enMenu = sandbox({ seccion: 'menu', productos: [p] });
  assert.equal(enMenu.catMostrada(p), 'Librería Escolar',
    'en el menú se agrupa por su grupo de verdad');
});

test('Catálogo Completo junta las dos secciones y no repite nada', () => {
  const productos = [
    prodP('s1', 'novedades', 'Servicios'),
    prodP('c1', 'menu', 'Librería Escolar', { oferta: '2x1' }),
    prodP('c2', 'menu', 'Librería Escolar'),
  ];
  const ctx = sandbox({ seccion: 'todo', productos });
  const ids = ctx.deSeccion().map((p) => p.id);
  assert.deepEqual(ids, ['s1', 'c1', 'c2']);
  assert.equal(new Set(ids).size, ids.length, 'un producto aparece dos veces');
});

test('guardar nunca mueve un producto de sección', () => {
  // Era un error de datos silencioso: editando una oferta del catálogo
  // desde Página Principal, el cuerpo llevaba seccion:'novedades' y la
  // movía a la portada para siempre.
  const p = prodP('c1', 'menu', 'Librería Escolar', { oferta: '2x1' });
  const ctx = sandbox({ seccion: 'novedades', productos: [p], editando: p });
  assert.equal(ctx.seccionParaGuardar(), 'menu');
});

test('un producto nuevo nunca se guarda en la sección "todo", que la base rechaza', () => {
  // La base tiene un CHECK: seccion sólo puede ser 'novedades' o 'menu'.
  // 'todo' es una vista del panel, no una sección.
  const productos = [prodP('s1', 'novedades', 'Servicios')];
  const nuevoEnGrupoQueExiste = sandbox(
    { seccion: 'todo', productos, editando: {} }, { categoriaElegida: 'Servicios' });
  assert.equal(nuevoEnGrupoQueExiste.seccionParaGuardar(), 'novedades',
    'el grupo elegido ya vive en novedades: el producto nuevo va ahí');

  const nuevoEnGrupoNuevo = sandbox(
    { seccion: 'todo', productos, editando: {} }, { categoriaElegida: 'Un grupo que no existe' });
  assert.equal(nuevoEnGrupoNuevo.seccionParaGuardar(), 'menu');
});

test('en Ofertas de Página Principal no se puede cambiar el orden', () => {
  // Sus productos vienen de grupos distintos y el orden guardado es
  // relativo a SU grupo: reordenarlos acá les cambiaría el lugar en el
  // estante de origen.
  assert.match(js, /esCruceDeOfertas[\s\S]{0,200}?puedeOrdenar/,
    'la guarda del cruce de ofertas no está antes de puedeOrdenar');
  const linea = js.match(/const puedeOrdenar =[\s\S]*?;/)[0];
  assert.match(linea, /!esCruceDeOfertas/,
    'puedeOrdenar no mira si estás en el cruce de ofertas');
});

test('el buscador no vive en la barra lateral', () => {
  // Ahí quedaba arriba de todo, incluso de "Resumen", leído como un
  // buscador del panel entero cuando busca los productos de la sección
  // abierta.
  assert.doesNotMatch(html, /hueco-buscador/,
    'el buscador volvió a tener casa en la barra lateral');

  // Y que en escritorio tenga tope de ancho, o se estira los 1560 de
  // la columna. Antes esto nombraba `#pantalla > main > .buscador`, que
  // era el mecanismo de entonces: el día que el buscador se mudó
  // adentro de la barra de herramientas, el selector dejó de existir y
  // el test se puso en rojo con el ancho perfectamente topado. Ahora el
  // envoltorio sale del HTML, así que el test sobrevive a la mudanza y
  // sigue afirmando lo mismo.
  const envoltorio = html.match(/<div class="([\w-]+)"[^>]*>\s*(?:<!--[\s\S]*?-->\s*)*<div class="buscador"/);
  assert.ok(envoltorio, 'el buscador no está adentro de ningún contenedor propio');
  assert.match(css, new RegExp(`#pantalla > main[^,{]*\\.${envoltorio[1]}[,{]`),
    `en escritorio .${envoltorio[1]}, que es quien lleva el buscador, quedó sin tope de ancho`);
});

test('las solapas de sección salen de SECCIONES_ROTULO, no del HTML', () => {
  // El subtítulo de esta pantalla estuvo escrito a mano en el HTML y se
  // quedó diciendo "Lo que se ve en la página de inicio" dentro del
  // catálogo. Con tres secciones, un rótulo en dos lados se desincroniza.
  const marca = html.match(/<div class="segmentos" id="segmentos"[^>]*><\/div>/);
  assert.ok(marca, 'las solapas volvieron a estar escritas a mano en el HTML');
  for (const r of ['Página Principal', 'Menú Desplegable', 'Catálogo Completo']) {
    assert.ok(js.includes(`'${r}'`) || js.includes(`"${r}"`), `falta el rótulo ${r}`);
  }
  // Y que alguien las dibuje. Sin esto el test daba verde con el div
  // vacío, los rótulos declarados y nadie que los pusiera en pantalla:
  // o sea, el panel sin ninguna solapa. Se encontró comentando esa
  // línea y viendo que ninguna de las 369 pruebas se quejaba.
  assert.match(js, /\$\('#segmentos'\)\.innerHTML\s*=[\s\S]{0,120}SECCIONES_ROTULO/,
    'nadie dibuja las solapas a partir de SECCIONES_ROTULO: el panel se queda sin ellas');
});

test('las cajas del Resumen terminan donde terminan las cifras', () => {
  const regla = css.match(/\.resumen-cifras,\s*\.resumen-caja\s*\{([^}]*)\}/);
  assert.ok(regla, 'las cifras y las cajas dejaron de compartir el tope de ancho');
  assert.match(regla[1], /--ancho-grilla/,
    'las cajas volvieron al ancho de lectura y quedan metidas para adentro de las cifras');
});

test('el botón de guardar está asociado al formulario, y una sola vez', () => {
  // El botón vive en el pie fijo, fuera del <form>. Estuvo mucho tiempo
  // como type="button" con un listener de click, y además había un
  // listener de submit en el formulario que NUNCA corría: la submisión
  // implícita (Enter en un campo) sólo ocurre si el formulario tiene un
  // botón de submit asociado, y no lo tenía. O sea que Enter no
  // guardaba y nadie se había dado cuenta.
  //
  // Hoy es type="submit" con form="form". Las dos mitades importan: sin
  // el atributo form, un submit fuera del formulario es inerte y el
  // botón no guarda nada.
  const btn = html.match(/<button[^>]*id="btn-guardar"[^>]*>/);
  assert.ok(btn, 'no está el botón de guardar');
  assert.match(btn[0], /type="submit"/, 'el botón de guardar dejó de ser submit: Enter no guarda');
  assert.match(btn[0], /form="form"/,
    'el botón está fuera del <form> y sin form="form" no dispara nada');

  // Y que el botón esté de verdad fuera del formulario, que es lo que
  // hace necesario el atributo: si algún día entra, el test tiene que
  // avisar para poder sacarlo.
  const form = html.match(/<form[^>]*id="form"[\s\S]*?<\/form>/);
  assert.ok(form, 'no está el formulario');
  assert.ok(!form[0].includes('id="btn-guardar"'),
    'el botón entró al formulario: ya no hace falta form="form"');

  // Un solo camino hasta guardar. Con el listener de click además del
  // submit, se guardaba dos veces.
  assert.doesNotMatch(js, /\$\('#btn-guardar'\)\.addEventListener\('click'/,
    'volvió el listener de click: con el submit, guarda dos veces');
  assert.match(js, /\$\('#form'\)\.addEventListener\('submit'/,
    'se fue el listener de submit, que ahora es el único camino');
});

test('las solapas de sección entran en un celular de 390', () => {
  // Con tres solapas "Catálogo Completo" no entra en un renglón y la
  // página desbordaba 37px. Envuelven, que es el mismo canje que se
  // hizo con los filtros: un bloque desparejo antes que un rótulo
  // cortado. min-width:max-content es lo que impide que se achiquen.
  const seg = css.match(/\.segmentos\{([^}]*)\}/);
  assert.ok(seg, 'no está la regla de .segmentos');
  assert.match(seg[1], /flex-wrap:\s*wrap/,
    'las solapas volvieron a un solo renglón y la página desborda en 390');
  const uno = css.match(/\n\.segmento\{([^}]*)\}/);
  assert.match(uno[1], /min-width:\s*max-content/,
    'sin min-width:max-content las solapas se achican y cortan el texto');
});

test('ningún botón del panel se queda con el padding del navegador', () => {
  // Es la misma trampa que el color que no se escribe: un <button> sin
  // padding declarado se queda con el del navegador (1px 6px en
  // Chromium, otro en cada uno), que es un número mágico que el sistema
  // de diseño no eligió. Se encontró midiendo el DOM, no leyendo.
  for (const clase of ['.segmento', '.accion-principal', '.filtro', '.ayuda-btn']) {
    // Todas las reglas del selector, no la primera: .filtro tiene dos y
    // la primera es un `flex:none` suelto. Leer sólo la primera es el
    // error que este repo ya cometió con .oferta-chapa.
    const reglas = [...css.matchAll(
      new RegExp('(?:^|\\n|,)\\s*\\' + clase + '\\s*\\{([^}]*)\\}', 'g'))];
    assert.ok(reglas.length, `no está la regla de ${clase}`);
    assert.ok(reglas.some((r) => /padding(-inline)?:/.test(r[1])),
      `${clase} no declara padding en ninguna de sus ${reglas.length} reglas, `
      + 'así que se queda con el del navegador');
  }
});

test('el texto más chico del panel llega al piso de 12px', () => {
  // CLAUDE.md fija 12px como mínimo. Había tres lugares abajo: el
  // rótulo de la barra lateral, el texto del hueco de la foto y las
  // chapas de "oculto" y "oferta", todos en mayúsculas y monoespaciados,
  // que es donde menos se perdona.
  const chicos = [...css.matchAll(/font-size:\s*([\d.]+)rem/g)]
    .map((m) => +m[1]).filter((v) => v < 0.75);
  assert.deepEqual(chicos, [],
    `hay texto por debajo de 12px: ${chicos.map((v) => v * 16 + 'px').join(', ')}`);
});

test('un aviso de que algo salió bien no se pinta de error', () => {
  // avisar() asume 'error' cuando no le pasan el tipo, y el color de
  // error es --closed, el mismo de "cerrado" y de "borrar". El cartel
  // de "Precios guardados" no pasaba el tipo: decía que todo salió
  // bien, en rojo, justo después de guardar.
  for (const [, texto, tipo] of js.matchAll(/avisar\(\s*([`'][^`']*[`'])([^)]*)\)/g)) {
    if (!/guardad|guardó|agregó|Listo|borró/i.test(texto)) continue;
    assert.match(tipo, /'ok'/,
      `este aviso de éxito se pinta de error por no pasar el tipo: ${texto.slice(0, 50)}`);
  }
});

test('los avisos del panel se anuncian en voz alta', () => {
  // role="alert" en un elemento que se acaba de insertar se pierde: el
  // lector de pantalla anuncia lo que cambia adentro de una región
  // viva que YA existía. Por eso el aria-live va en el contenedor fijo.
  const caja = html.match(/<div id="aviso-global"[^>]*>/);
  assert.ok(caja, 'no está la caja de avisos');
  assert.match(caja[0], /aria-live=/,
    'la caja de avisos dejó de ser una región viva: lo que aparezca ahí no se anuncia');
});

test('ningún botón del panel se queda sin su código', () => {
  // Esto sale de un barrido: comenté de a una las 30 líneas que cablean
  // los controles del panel y corrí las pruebas cada vez. Veinticinco
  // pasaron sin que nadie dijera nada. O sea que se podía borrar el
  // botón "Nuevo", o Cancelar, o Borrar, o el de la foto, y las 369
  // pruebas seguían en verde con el panel roto.
  //
  // El problema de fondo es que los tests leen el código y verifican
  // que las piezas existan, pero no que estén conectadas. La salida no
  // es escribir veinticinco tests más —serían igual de frágiles y una
  // lista escrita a mano se desincroniza—, sino afirmar el invariante,
  // que se deriva solo del archivo: un botón existe para que lo
  // aprieten, así que o manda el formulario o tiene quien lo escuche.
  //
  // Sólo los del HTML estático: los que dibuja el JS andan por
  // delegación, con un oyente en el contenedor.
  const estatico = html.replace(/<script>[\s\S]*?<\/script>/g, '');
  const botones = [...estatico.matchAll(/<button[^>]*\bid="([\w-]+)"[^>]*>/g)]
    .map((m) => ({ id: m[1], tag: m[0] }));
  assert.ok(botones.length >= 15, `aparecieron sólo ${botones.length} botones: ¿cambió el HTML?`);
  const sueltos = botones.filter((b) => !/type="submit"/.test(b.tag)
    && !new RegExp(`\\$\\('#${b.id}'\\)\\.addEventListener`).test(js)).map((b) => b.id);
  assert.deepEqual(sueltos, [],
    `estos botones no hacen nada al tocarlos: ${sueltos.join(', ')}`);
});

test('el campo de la foto sigue conectado', () => {
  // El camino que más usa la dueña, y el único que toca el disco de su
  // celular. Verificado de punta a punta en el navegador: una foto de
  // 4032x3024 y 3,29 MB queda en 900x675 y 172 KB. Nada de eso pasa si
  // se cae este oyente, y el barrido mostró que nadie lo notaba.
  assert.match(js, /\$\('#f-archivo'\)\.addEventListener\('change'/,
    'el input de la foto se quedó sin su código: elegir una foto no hace nada');
  assert.match(js, /achicarFoto/,
    'se fue el achicado: la dueña va a subir fotos de 3 MB y el servidor se las va a rechazar');
});

test('el título y la acción principal están en la misma fila', () => {
  // Pedido: título y subtítulo a la izquierda, "Agregar un producto" a
  // la derecha y a la misma altura. Antes el botón iba abajo, centrado
  // y a todo el ancho.
  // Se corta en la barra de herramientas, que es lo que viene después,
  // y no en el primer </div>: los botones se agruparon adentro de un
  // .acciones, así que el primer cierre ya no es el de la fila. Con el
  // corte viejo el test se puso rojo con el markup correcto.
  const desde = html.indexOf('<div class="encabezado-fila">');
  const hasta = html.indexOf('class="herramientas"', desde);
  assert.ok(desde >= 0 && hasta > desde, 'no está la fila del encabezado');
  const dentro = html.slice(desde, hasta);
  assert.match(dentro, /id="encabezado"/, 'el título no está en la fila');
  assert.match(dentro, /id="btn-nuevo"/, 'el botón principal no está en la fila');

  // Y que la fila sea fila de verdad en escritorio: sin esto el markup
  // está bien y el botón sigue apilado abajo.
  const regla = css.match(/\.encabezado-fila\{[^}]*flex-direction:row[^}]*\}/)
    || css.match(/@media[^{]*min-width:\s*7[0-9]{2}px[^{]*\{[\s\S]*?\.encabezado-fila\{([^}]*)\}/);
  assert.ok(regla && /row/.test(regla[0]) && /space-between/.test(regla[0]),
    'la fila no se pone en horizontal con el título a un lado y el botón al otro');
});

test('el buscador y el filtro comparten la barra de herramientas', () => {
  const barra = html.match(/<div class="herramientas"[\s\S]*?<\/div>\s*<\/div>/);
  assert.ok(barra, 'no está la barra de herramientas');
  assert.match(barra[0], /id="buscador"/, 'el buscador no está en la barra');
  assert.match(barra[0], /id="filtros"/, 'el filtro no está en la barra');
  // El buscador va primero: buscar arranca algo, filtrar acota lo que ya está.
  assert.ok(barra[0].indexOf('id="buscador"') < barra[0].indexOf('id="filtros"'),
    'el filtro quedó antes que el buscador');
  // Y la barra se apaga sola cuando no tiene nada prendido, sin que
  // ninguna rama del JS se tenga que acordar.
  assert.match(css, /\.herramientas:not\(:has\(>\s*:not\(\[hidden\]\)\)\)\{[^}]*display:none/,
    'la barra vacía sigue ocupando lugar en el Resumen');
});

test('el encabezado comparte el borde izquierdo con el contenido', () => {
  // Medido a 1440 antes de esto: "Resumen" arrancaba en x=800 y las
  // cifras que encabeza en x=500, o sea el título metido 300px adentro.
  // Lo mismo en las pantallas de productos contra las tarjetas de grupo.
  const anchos = css.match(/#pantalla > main \.encabezado-fila,[\s\S]{0,300}?\}/);
  assert.ok(anchos, 'el encabezado no tiene tope de ancho propio en escritorio');
  assert.match(anchos[0], /--ancho-grilla/,
    'el encabezado no va al ancho de grilla, que es el del contenido');
  for (const sel of ['.herramientas', '#aviso-dev', '#aviso-global']) {
    assert.ok(anchos[0].includes(sel),
      `${sel} quedó con otro ancho que el encabezado: vuelven los dos márgenes`);
  }
});

test('el buscador está siempre en las pantallas de productos', () => {
  // Salía recién con doce productos, así que en Página Principal —que
  // tiene pocos— no aparecía nunca: la dueña aprendía que el panel no
  // tiene buscador justo en la pantalla por la que entra.
  assert.doesNotMatch(js, /MINIMO_BUSCADOR/,
    'volvió el mínimo de productos para mostrar el buscador');
  assert.match(js, /\$\('#buscador'\)\.hidden\s*=\s*estado\.cargando/,
    'el buscador se esconde por algo más que la carga');
});

test('el encabezado y la barra de orden siguen el ancho de la lista', () => {
  // La pantalla tiene dos anchos: grilla (1284) cuando abajo hay
  // tarjetas, y lectura (720) en ordenar y precios, donde la lista es
  // de nombre a la izquierda y dato a la derecha.
  //
  // Lo que no puede pasar es que el encabezado se quede en uno mientras
  // la lista está en el otro, en cualquiera de las dos direcciones.
  // Medido a 1440: con la barra de orden fija en lectura empezaba en
  // x=500 mientras el encabezado y las tarjetas empezaban en 312; y con
  // el encabezado fijo en grilla, en modo precios sobraba 188px por
  // cada lado de la lista.
  //
  // Las dos reglas se enganchan a la clase de la fila y no a una
  // bandera del estado, que es lo mismo que mira la grilla para
  // apagarse: así no se pueden desincronizar.
  // La miga de pan va en el mismo grupo, y se agregó tarde: cuando se
  // arregló la barra de orden se arregló lo que se estaba mirando y la
  // miga quedó con el tope de 720. Medido adentro de un grupo a 1920,
  // el botón de volver arrancaba en x=740 mientras todo lo demás
  // arrancaba en 458.
  //
  // No se busca el selector literal, que es como estaba y se puso rojo
  // en cuanto la regla pasó a tener dos: se busca la regla que
  // ensancha y se mira que los dos estén adentro. Así agregar un
  // tercero no rompe el test, y sacar uno sí.
  const ensancha = [...css.matchAll(/([^{}]*):has\(\.grupo > \.fila\)([^{]*)\{([^}]*)\}/g)]
    .filter((m) => m[3].includes('--ancho-grilla'));
  assert.ok(ensancha.length, 'no hay ninguna regla que ensanche con la grilla');
  // Partido por coma y comparando el selector entero, no con includes:
  // escrito con includes, renombrar .miga a .miga-x lo daba por bueno
  // porque una cadena contiene a la otra. El mutante sobrevivió y por
  // eso se vio.
  const selectores = ensancha.flatMap((m) => (m[1] + ':has(.grupo > .fila)' + m[2])
    .split(',').map((x) => x.trim()));
  for (const quien of ['.barra-orden', '.miga']) {
    assert.ok(selectores.some((sel) => sel.endsWith(quien)),
      `${quien} no se ensancha con la grilla: queda en 720 al lado de una lista de 1284`);
  }
  for (const modo of ['.fila-orden', '.fila-precio-edicion']) {
    const re = new RegExp(`#pantalla > main:has\\(\\${modo}\\) \\.encabezado-fila`);
    assert.match(css, re, `en ${modo} el encabezado no vuelve al ancho de lectura`);
    assert.match(css, new RegExp(`#pantalla > main:has\\(\\${modo}\\) \\.herramientas`),
      `en ${modo} la barra de herramientas no vuelve al ancho de lectura`);
  }
});

test('cada paso del tutorial señala algo que existe en el panel', () => {
  // El tutorial se escribió una vez y el panel siguió cambiando. Un
  // paso que apunta a un id que ya no está no falla ni avisa: la
  // tarjeta aparece sin señalar nada, o el paso se saltea solo.
  // Lo que se afirma es que todo selector del paseo exista en el
  // archivo, que es lo que no se puede romper en silencio.
  const pasos = html.match(/const PASOS = \[([\s\S]*?)\n  \];/);
  assert.ok(pasos, 'no encontré los pasos del tutorial');
  const sels = [...pasos[1].matchAll(/sel:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.ok(sels.length >= 5, 'el tutorial se quedó casi sin pasos que señalen algo');
  for (const sel of sels) {
    // Un paso puede ofrecer varios candidatos separados por coma; basta
    // con que exista uno, que es lo que hace querySelector.
    const alguno = sel.split(',').map((x) => x.trim()).some((uno) => {
      const id = uno.match(/^#([\w-]+)$/);
      if (id) return new RegExp(`id="${id[1]}"`).test(html);
      const cls = uno.match(/^\.([\w-]+)$/);
      if (cls) return new RegExp(`class="[^"]*\\b${cls[1]}\\b`).test(html)
        || new RegExp(`'${cls[1]}'`).test(html);
      return html.includes(uno);
    });
    assert.ok(alguno, `el tutorial señala "${sel}", que no existe en el panel`);
  }

  // Y que nombre las ofertas: es la única función que cambia cómo se
  // ve el producto sin tocar el nombre ni el precio, y el paseo
  // estuvo sin mencionarlas desde que se agregaron.
  assert.ok(sels.includes('#f-oferta'),
    'el tutorial dejó de mostrar las ofertas, que es la función que nadie descubre sola');

  // El tutorial no puede prometer una cantidad de campos: la ficha ya
  // pasó de cuatro a diez una vez.
  //
  // Sobre `sinNotas` y no sobre el bloque crudo, por la lección que
  // este archivo ya aprendió: un test que busca texto adentro de un
  // comentario se cree lo que el comentario cuenta. Acá salió al
  // revés y por eso se vio: el comentario que explica el arreglo cita
  // la frase vieja, y el test se puso rojo con el código correcto.
  const sinNotas = pasos[1].split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  assert.doesNotMatch(sinNotas, /pide cuatro cosas/,
    'el tutorial volvió a prometer que la ficha pide exactamente cuatro cosas');
});

test('la pestaña del panel dice qué es, y el grupo nuevo no se abre desde Catálogo Completo', () => {
  // La pestaña decía "Productos · Librería Neneko". El panel no es la
  // pantalla de productos: es el panel, y tiene además el Resumen, la
  // ayuda y las tres secciones. Con varias pestañas abiertas, el
  // rótulo es lo único que las distingue.
  const t = html.match(/<title>([^<]*)<\/title>/);
  assert.ok(t, 'el panel se quedó sin <title>');
  assert.match(t[1], /^Panel\s·\sLibrería Neneko$/,
    `la pestaña del panel dice "${t[1]}"`);

  // El botón de grupo nuevo no va en Catálogo Completo. Esa solapa no
  // es una sección de la base —es las otras dos juntas— así que un
  // grupo abierto desde ahí tiene que caer en alguna, y la única
  // respuesta posible era "en el menú": una decisión que la pantalla
  // toma sola y que el que aprieta no pidió. Cada sección tiene su
  // botón en su propia solapa, que es donde la pregunta no existe.
  const fn = html.match(/function botonGrupoNuevo\(\) \{([\s\S]*?)\n  \}/);
  assert.ok(fn, 'no encontré botonGrupoNuevo');
  assert.match(fn[1], /if \(estado\.seccion === SECCION_TODO\) return '';/,
    'el botón de grupo nuevo volvió a aparecer en Catálogo Completo');
  // Y que la guarda esté ANTES de armar el rótulo: puesta después
  // sigue devolviendo el botón y el test de arriba pasaría igual.
  const corte = fn[1].indexOf("SECCION_TODO) return '';");
  assert.ok(corte >= 0 && corte < fn[1].indexOf('btn-grupo-nuevo'),
    'la guarda quedó después de armar el botón, así que no lo evita');
});

test('las tres acciones del catálogo viven juntas', () => {
  // Las tres cambian algo del catálogo: una suma un producto, otra el
  // orden y otra los precios. Estaban en dos alturas distintas —
  // "Agregar" en el encabezado y las otras dos en una barra abajo del
  // buscador— así que la misma clase de acción se buscaba en dos
  // lugares de la pantalla.
  const desde = html.indexOf('<div class="acciones">');
  assert.ok(desde >= 0, 'se fue el grupo de acciones del encabezado');
  const grupo = html.slice(desde, html.indexOf('class="herramientas"', desde));
  for (const id of ['btn-nuevo', 'btn-ordenar', 'btn-precios']) {
    assert.ok(grupo.includes(`id="${id}"`), `${id} no está con las otras acciones`);
  }
  // Y que el grupo esté adentro del encabezado, no suelto arriba.
  assert.ok(html.indexOf('<div class="encabezado-fila">') < desde,
    'el grupo de acciones se salió del encabezado');

  // La barra de orden se queda sólo con su instrucción, y se muestra
  // sólo cuando esa instrucción se muestra: atada a
  // (puedeOrdenar || puedePrecios) quedaba un renglón vacío con su
  // margen en toda pantalla de grupo, ahora que no tiene botones.
  const barra = html.match(/<div class="barra-orden"[\s\S]*?<\/div>/);
  assert.ok(barra, 'no está la barra de orden');
  assert.doesNotMatch(barra[0], /<button/,
    'volvió a haber botones en la barra de orden, abajo del buscador');
  assert.match(html, /\$\('#barra-orden'\)\.hidden = \$\('#orden-texto'\)\.hidden;/,
    'la barra de orden puede quedar visible y vacía');

  // Misma altura en la fila: sueltos no importaba, juntos un botón de
  // 44 al lado de uno de 52 se ve como un escalón.
  const r = css.match(/\.acciones \.btn-orden\{([^}]*)\}/g) || [];
  assert.ok(r.some((x) => /min-height:52px/.test(x)),
    'los botones secundarios no igualan la altura del principal en la fila');
});

test('el panel explica cómo se carga un servicio, y nombra el mismo grupo que la página', () => {
  // La pantalla de precios parte los servicios en "Blanco y negro" y
  // "Color" por el SUBGRUPO, y lista los tamaños por el NOMBRE. Sin
  // decirlo en el panel, la forma correcta de cargar una fotocopia
  // nueva hay que adivinarla mirando las dos que ya están.
  assert.match(html, /grupoElegido === GRUPO_SERVICIOS/,
    'el panel dejó de dar la ayuda propia de los servicios');
  assert.match(html, /«Blanco y negro» o «Color»/,
    'la ayuda dejó de decir cuáles son los dos subgrupos');
  assert.match(html, /el tamaño va en el nombre/i,
    'la ayuda dejó de decir dónde va el tamaño');

  // Y el nombre del grupo es el mismo de los dos lados: está escrito
  // en el panel y en la página, y si se desincronizan la ayuda sale
  // en el grupo equivocado sin que nada falle.
  const aca = html.match(/const GRUPO_SERVICIOS = '([^']+)'/);
  assert.ok(aca, 'el panel no declara el grupo de servicios');
  const pagina = readFileSync(join(raiz, 'src/index.html'), 'utf8')
    .match(/const GRUPO_SERVICIOS = '([^']+)'/);
  assert.ok(pagina, 'la página no declara el grupo de servicios');
  assert.equal(aca[1], pagina[1],
    `el panel dice "${aca[1]}" y la página "${pagina[1]}"`);
});

test('la ayuda explica cómo cargar un tamaño de fotocopia', () => {
  // La pantalla de precios es la única del sitio donde el nombre, el
  // grupo y el subgrupo significan algo distinto de lo habitual: el
  // subgrupo parte la pantalla y el tamaño va adentro del nombre.
  const ayuda = html.match(/<summary>Agregar un tamaño de fotocopia[\s\S]*?<\/details>/);
  assert.ok(ayuda, 'la ayuda no explica cómo cargar un tamaño nuevo');
  for (const pieza of ['Fotocopia A3', 'Servicios', 'Blanco y negro', 'Color', 'c/u']) {
    assert.ok(ayuda[0].includes(pieza), `la respuesta no dice "${pieza}"`);
  }
  // Y que no prometa que hay que cargar el total: lo calcula la página.
  assert.match(ayuda[0], /no hay que cargarlo/,
    'la ayuda no aclara que el total sale solo del precio');
});

test('las fotocopias tienen su propio paseo, y se abre donde se usan', () => {
  // La pantalla de Servicios es la única del panel con reglas propias:
  // el tamaño va adentro del nombre y el subgrupo parte la pantalla del
  // cliente en dos listas. Mirando las filas no se deduce.
  assert.match(html, /const PASOS_SERVICIOS = \[/, 'se fue el paseo de las fotocopias');

  // Va aparte del general: los tamaños se cargan una vez, y un paso
  // sobre fotocopias en el paseo que hace todo el mundo se lo come
  // también quien nunca va a tocar esa pantalla.
  const general = html.match(/const PASOS = \[[\s\S]*?\n  \];/)[0];
  assert.doesNotMatch(general, /Fotocopia|fotocopias/i,
    'el paseo general volvió a hablar de fotocopias: va en el suyo');

  // Mismo motor, no una copia: una máquina duplicada se arregla en un
  // lado y se queda rota en el otro.
  assert.equal((html.match(/function irAPaso\(/g) || []).length, 1,
    'hay dos motores de paseo');
  assert.match(html, /abrirTutorial\(PASOS_SERVICIOS\)/,
    'nada abre el paseo de las fotocopias');

  // Y el botón que lo abre vive adentro de ese grupo, no en la ayuda:
  // la explicación tiene que estar donde pasa la cosa.
  assert.match(html, /id="miga-paseo"/, 'no está el botón del paseo de fotocopias');
  assert.match(html, /\$\('#miga-paseo'\)\.hidden = !enGrupo \|\| estado\.categoria !== GRUPO_SERVICIOS;/,
    'el botón del paseo de fotocopias dejó de limitarse a ese grupo');

  // Cada paso tiene que señalar algo que exista, igual que el general.
  const pasos = html.match(/const PASOS_SERVICIOS = \[[\s\S]*?\n  \];/)[0];
  for (const [, sel] of pasos.matchAll(/sel: '([^']+)'/g)) {
    const id = sel.startsWith('#') ? sel.slice(1) : null;
    if (id) {
      assert.ok(html.includes(`id="${id}"`), `el paseo señala "${sel}", que no existe`);
    }
  }
  // Y el precio tiene que decir que es el de una sola: es el error que
  // deja a la página calculando totales con el precio de un paquete.
  // La alternación que había acá ("el de UNA" O "cuánto sale una sola")
  // daba por bueno el título solo: un mutante que vaciaba la
  // explicación del cuerpo y dejaba el título quedó verde. El título
  // no explica nada, lo explica el cuerpo.
  assert.match(pasos, /cuánto sale una sola/,
    'el paseo dejó de explicar que el precio es el de una sola');
  assert.match(pasos, /el total lo calcula/,
    'el paseo dejó de aclarar que el total no se carga a mano');
});

test('las solapas de sección no se meten bajo la barra de arriba', () => {
  // La barra está bien arriba (z-index 20) y es vidrio esmerilado a
  // propósito. El problema no era el z-index: esta fila envuelve en dos
  // renglones —canje ya documentado en .segmentos, un bloque desparejo
  // antes que "Catálogo Completo" cortado— así que al scrollear el primer
  // renglón se metía bajo el vidrio y el subrayado de la solapa elegida
  // quedaba abajo, solo, sin la palabra al lado. Un subrayado huérfano se
  // lee como algo roto.
  const m = css.match(/@media \(max-width:1023px\)\{\s*#segmentos\{[^}]*\}/);
  assert.ok(m, 'se fue la regla que pega las solapas debajo de la barra');
  assert.match(m[0], /position:sticky/, 'las solapas volvieron a pasar por atrás');

  // El top sale del alto de la barra, no de un número escrito a mano:
  // dos copias del mismo valor se desincronizan en cuanto una cambia.
  assert.match(m[0], /top:var\(--nav-alto\)/,
    'el top de las solapas no sale del alto de la barra');

  // Y la variable vive en :root, NO adentro de .nav: #segmentos no es
  // hija de la barra, así que declarada ahí no la heredaría y el `top`
  // quedaría inválido, o sea sin pegarse. Pasó escribiendo esto.
  const raiz = css.match(/^:root\{[\s\S]*?\n\}/m);
  assert.ok(raiz, 'no está el bloque :root');
  assert.match(raiz[0], /--nav-alto:/,
    '--nav-alto tiene que vivir en :root o #segmentos no la hereda');
  assert.match(raiz[0], /--nav-fila:/, 'falta --nav-fila, de donde sale el alto');

  // Fondo propio y opaco, o las filas se le transparentan encima al pasar.
  assert.match(m[0], /background:var\(--bg\)/,
    'las solapas pegadas sin fondo propio dejan pasar el contenido');

  // De 1024 para arriba estas solapas viven en la barra lateral: pegarlas
  // ahí no tiene sentido. Por eso la regla está dentro del max-width.
  assert.ok(!/^#segmentos\{[^}]*position:sticky/m.test(css),
    'las solapas quedaron pegadas también en escritorio, donde van en la lateral');
});
