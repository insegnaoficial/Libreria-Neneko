#!/usr/bin/env node
// ============================================================
// Cambiar la dirección pública del sitio
//
//   node tools/cambiar-dominio.mjs https://librerianeneko.com.ar/
//
// La dirección del sitio aparece en veintipico de lugares: el canonical,
// los og:*, los tres campos del JSON-LD, el sitemap, el robots.txt, el
// llms.txt, la página de error y varios documentos. Cambiarlos a mano es
// cómo se termina con un canonical que apunta a un lado y un sitemap que
// apunta a otro, que para Google es peor que no tener ninguno.
//
// No hace falta decirle la dirección vieja: la deduce sola. Si encuentra
// más de una, se planta en vez de adivinar.
//
// Corre pocas veces en la vida del proyecto (una mudanza de hosting, un
// dominio propio). No es parte del sitio.
// ============================================================
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// Todo lo que NO es el sitio. Si algún día se suma un servicio nuevo,
// va acá; si no, el script lo confundiría con la dirección propia.
const TERCEROS = new Set([
  'fonts.googleapis.com', 'fonts.gstatic.com', 'schema.org', 'wa.me',
  'www.google.com', 'www.googletagmanager.com', 'www.sitemaps.org',
  'i.postimg.cc',
  // La agencia que hizo el sitio, firmado en el pie. No es una
  // dirección de la librería: el día que Neneko compre su dominio y
  // alguien corra este script, el crédito NO se reescribe.
  'insegna.ar',
]);

// fileURLToPath y no .pathname: .pathname devuelve la ruta percent-
// encoded, así que una carpeta con acento, eñe o un espacio en el
// nombre sale rota ("Mi página" -> "Mi%20p%C3%A1gina") y todo lo que
// cuelgue de acá escribe o lee en un directorio que no existe.
const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CARPETAS = ['src', 'docs'];
const EXTENSIONES = /\.(html|xml|txt|md|json|mjs|js)$/;

function archivos(dir, salida = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) archivos(p, salida);
    else if (EXTENSIONES.test(n)) salida.push(p);
  }
  return salida;
}

/** Los hosts que aparecen en los archivos y no son de terceros. */
export function origenesPropios(textos) {
  const hosts = new Set();
  for (const t of textos) {
    for (const m of t.matchAll(/https?:\/\/([A-Za-z0-9._-]+)/g)) {
      if (!TERCEROS.has(m[1])) hosts.add(m[1]);
    }
  }
  return [...hosts];
}

/**
 * La dirección vieja sale del canonical de src/index.html.
 *
 * La primera versión la deducía por descarte: todo host que no fuera de
 * una lista de terceros. Andaba sobre src/, pero al mirar docs/ se
 * encontró con media docena de hosts de Google y con los marcadores de
 * ejemplo de las guías, y se plantó. La lista de terceros iba a quedar
 * desactualizada cada vez que un documento mencionara un servicio nuevo.
 *
 * El canonical ya es la fuente de verdad de cuál es la dirección del
 * sitio, y un test afirma que todo lo demás coincide con él. Usarlo acá
 * es exacto y no hay nada que mantener.
 */
function baseActual() {
  const indice = readFileSync(join(RAIZ, 'src/index.html'), 'utf8');
  const m = indice.match(/<link[^>]*rel="canonical"[^>]*href="(https:\/\/[^"]+)"/);
  if (!m) throw new Error('No encontré el <link rel="canonical"> en src/index.html.');
  return m[1].endsWith('/') ? m[1] : `${m[1]}/`;
}

function principal(args) {
  const nueva = args[0];
  if (!nueva) throw new Error('Uso: node tools/cambiar-dominio.mjs https://dominio-nuevo/');
  if (!/^https:\/\/[^/]+\//.test(nueva)) {
    throw new Error(`"${nueva}" no sirve. Tiene que empezar con https:// y terminar en /.`);
  }

  const vieja = baseActual();
  if (vieja === nueva) {
    process.stderr.write(`Ya estaba en ${nueva}. No toqué nada.\n`);
    return;
  }

  const rutas = CARPETAS.flatMap((c) => archivos(join(RAIZ, c)));
  const hostViejo = new URL(vieja).host;
  const hostNuevo = new URL(nueva).host;

  let tocados = 0, reemplazos = 0;
  for (const ruta of rutas) {
    const antes = readFileSync(ruta, 'utf8');
    // Primero la base entera (con el /Repo/ de GitHub Pages si lo hay) y
    // después el host suelto, que aparece en el CNAME de la guía de
    // deploy. Al revés quedaría un "dominio-nuevo/Repo/" sin sentido.
    const despues = antes.split(vieja).join(nueva).split(hostViejo).join(hostNuevo);
    if (despues !== antes) {
      writeFileSync(ruta, despues);
      tocados++;
      reemplazos += antes.split(vieja).length - 1;
    }
  }

  process.stderr.write(
    `${vieja}\n  →  ${nueva}\n\n` +
    `${tocados} archivos tocados, ${reemplazos} direcciones reemplazadas.\n` +
    'Corré "npm test" y revisá el diff antes de commitear.\n');
}

if (process.argv[1] && process.argv[1].endsWith('cambiar-dominio.mjs')) {
  try { principal(process.argv.slice(2)); }
  catch (e) { process.stderr.write(`\n${e.message}\n`); process.exit(1); }
}
