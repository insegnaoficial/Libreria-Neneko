// ============================================================
// /api/busqueda
//
//   POST   → anota una búsqueda que no encontró nada. Público.
//   GET    → la lista, de la más pedida a la menos. Exige Access.
//   DELETE → saca un término de la lista. Exige Access.
//
// Es el segundo endpoint público que escribe, y a diferencia de
// /api/clic este SÍ lee el cuerpo: guarda texto que escribió un
// desconocido. Eso cambia el análisis, así que va escrito.
//
// QUÉ PUEDE HACER ALGUIEN QUE LO DESCUBRA
//
// 1. Inflar el contador de un término. Peor caso: la dueña compra
//    algo que nadie quería. Molesto, no grave, y se nota porque un
//    término inflado aparece solo arriba de todo sin que nadie lo
//    haya pedido en el mostrador.
//
// 2. Escribirle algo desagradable, que ella va a leer en su panel.
//    Esto no se puede impedir sin pedirle identificación a cada
//    visitante, que es exactamente lo que este sitio no hace. La
//    salida no es técnica: borrar un término es un toque, y lo viejo
//    se cae solo. Está dicho acá para que nadie crea que se olvidó.
//
// 3. Inyección: no. El texto entra SIEMPRE como parámetro ligado,
//    nunca pegado a la consulta. Y el CHECK de la tabla lo acota
//    aunque esta validación falle: dos candados para el mismo dato.
//
// 4. Llenar la tabla de basura. Acotado por tres lados: el término
//    normalizado no puede pasar de 40 caracteres, se descarta lo que
//    no parece una búsqueda, y las filas que nadie volvió a pedir en
//    OLVIDO_DIAS días se borran solas.
//
// Lo que NO se guarda: ni IP, ni user-agent, ni sesión, ni hora. El
// único dato de tiempo es el día, y está para poder olvidar.
// ============================================================
import { json, error, leerJson } from '../_lib/http.js';
import { verificarAcceso } from '../_lib/acceso.js';

// Mismo criterio que `clics`: Argentina es UTC-3 todo el año.
const HOY = "strftime('%Y-%m-%d', 'now', '-3 hours')";

// Lo que nadie volvió a buscar en dos meses dejó de ser una compra
// pendiente: o lo compró, o se le pasaron las ganas, o era de una
// temporada que ya fue (las listas escolares de marzo no sirven de
// guía en septiembre). Y de paso la tabla no crece para siempre.
const OLVIDO_DIAS = 60;

// Cuántos términos devuelve el panel. Una lista de compras de más de
// treinta renglones no se lee, se abandona.
const TOPE = 30;

/**
 * Deja el texto en la forma en que se guarda: minúsculas, sin
 * acentos, sin espacios de más.
 *
 * Normalizar acá y no al mostrarlo es lo que hace que "Témperas",
 * "temperas" y "TEMPERAS  " sean UNA fila de tres y no tres de una.
 * Al revés, la lista diría tres cosas distintas que son la misma, que
 * es justo lo contrario de lo que sirve para decidir una compra.
 */
export function normalizar(txt) {
  // Sólo texto. Antes acá había un String(txt), y con un cuerpo
  // {"q":{"a":1}} eso daba "[object Object]", que normalizado pasaba
  // todos los filtros y quedaba guardado: la dueña veía
  // "[object object] — 1 vez" en su lista de compras. Lo encontré
  // probando el endpoint a mano, no un test.
  if (typeof txt !== 'string') return '';
  return txt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')   // los acentos, ya separados por NFD
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * ¿Esto parece algo que alguien buscaría en una librería?
 *
 * No es un filtro de contenido —no hay forma de escribir uno que
 * sirva— sino de FORMA: saca lo que no es una búsqueda. Una tecla
 * suelta, un párrafo pegado, una línea de símbolos.
 */
export function pareceBusqueda(t) {
  if (t.length < 2 || t.length > 40) return false;
  // Nadie busca "<" ni ">" en una librería. No es un filtro de
  // seguridad —el panel escapa todo lo que muestra, así que un
  // <script> ahí adentro es texto y nada más— sino de limpieza: lo
  // probé y quedaba "<script>alert(1)</script>" en la lista de
  // compras, al lado de "témperas". La lista tiene que poder leerse
  // de un vistazo.
  if (/[<>]/.test(t)) return false;
  // Al menos dos letras o números. Una cadena de símbolos no es un
  // producto, y es la forma más barata de tirar basura sin ponerse a
  // juzgar palabras.
  const utiles = (t.match(/[\p{L}\p{N}]/gu) || []).length;
  return utiles >= 2;
}

export async function onRequestPost({ request, env }) {
  const cuerpo = await leerJson(request);
  if (!cuerpo.ok) return new Response(null, { status: 204 });

  const texto = normalizar(cuerpo.datos.q);

  // Un 204 también cuando se descarta, y a propósito: esto lo llama la
  // página mientras la persona sigue escribiendo. Contestarle un 400
  // no le sirve de nada a nadie y sólo llena la consola de quien
  // tenga las herramientas abiertas.
  if (!pareceBusqueda(texto)) return new Response(null, { status: 204 });

  await env.DB.prepare(
    `insert into busquedas (texto, cuenta, visto_en) values (?, 1, ${HOY})
       on conflict(texto) do update set cuenta = cuenta + 1, visto_en = ${HOY}`,
  ).bind(texto).run();

  return new Response(null, { status: 204 });
}

export async function onRequestGet({ request, env }) {
  const permiso = await verificarAcceso(request, env);
  if (!permiso.ok) return error(permiso.motivo, { status: 403 });

  // El olvido se hace al LEER y no con una tarea programada, porque no
  // hay dónde correr una tarea programada en este proyecto y no vale
  // la pena agregar una: la única que lee esta tabla es la dueña, una
  // vez por día como mucho, así que limpiar en ese momento alcanza y
  // cuesta una consulta.
  await env.DB.prepare(
    `delete from busquedas where visto_en < date(${HOY}, '-${OLVIDO_DIAS} days')`,
  ).run();

  const { results } = await env.DB.prepare(
    `select texto, cuenta from busquedas order by cuenta desc, texto asc limit ${TOPE}`,
  ).all();

  return json({ busquedas: results || [] });
}

export async function onRequestDelete({ request, env }) {
  const permiso = await verificarAcceso(request, env);
  if (!permiso.ok) return error(permiso.motivo, { status: 403 });

  const cuerpo = await leerJson(request);
  if (!cuerpo.ok) return error('Falta decir cuál', { status: 400 });

  // Se borra por el texto ya normalizado, que es la clave. Si llega
  // sin normalizar —porque alguien llama a mano— se normaliza igual y
  // encuentra la fila lo mismo.
  const texto = normalizar(cuerpo.datos.q);
  if (!texto) return error('Falta decir cuál', { status: 400 });

  await env.DB.prepare('delete from busquedas where texto = ?').bind(texto).run();
  return new Response(null, { status: 204 });
}
