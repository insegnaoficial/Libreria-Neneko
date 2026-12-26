// ============================================================
// Tests de que el repo se pueda entregar limpio
//
// Este repo es el banco de pruebas: se monta en una cuenta de Cloudflare
// para probar, y cuando está aprobado se monta de cero en la cuenta del
// cliente. Para que esa entrega sea cinco pasos y no una cacería, el
// código no puede saber en qué cuenta vive.
//
// Hoy no sabe, y es a propósito: el dominio del equipo de Access y el
// AUD de la aplicación entran por variables de entorno, no por el
// código. Estos tests existen para que siga así, porque pegar el AUD
// "por ahora, después lo saco" es exactamente lo que no se nota hasta
// el día de la entrega.
// ============================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

// Lo que se versiona y podría arrastrar configuración de una cuenta.
const CARPETAS = ['src', 'functions', 'db', 'docs', 'tools', '.github'];
const EXTENSIONES = /\.(html|xml|txt|md|json|mjs|js|sql|yml|yaml|toml)$/;

function archivos(dir, salida = []) {
  if (!existsSync(dir)) return salida;
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) archivos(p, salida);
    else if (EXTENSIONES.test(n)) salida.push(p);
  }
  return salida;
}

const rutas = [
  ...CARPETAS.flatMap((c) => archivos(join(raiz, c))),
  ...['package.json', 'README.md', 'CLAUDE.md']
    .map((f) => join(raiz, f)).filter(existsSync),
];
const leer = (p) => readFileSync(p, 'utf8');

// Marcadores que las guías usan a propósito. Cualquier otro host de
// estos dominios es de una cuenta real y no va en el repo.
const MARCADORES = new Set(['TU-SITIO', 'algo', 'tu-sitio', 'TU_SITIO']);


test('no hay identificadores de Cloudflare commiteados', () => {
  // El database_id de D1, el id de cuenta y el AUD de Access son de la
  // cuenta donde se monta. Si entran al repo, la entrega al cliente
  // arrastra la cuenta del demo y alguien termina escribiendo en la
  // base equivocada.
  const uuidOHex = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|\b[0-9a-f]{32,64}\b/;
  const encontrados = [];
  for (const p of rutas) {
    const m = leer(p).match(uuidOHex);
    if (m) encontrados.push(`${relative(raiz, p)}: ${m[0]}`);
  }
  assert.deepEqual(encontrados, [],
    'esto parece configuración de una cuenta y tiene que ir por variable de entorno:\n  ' +
    encontrados.join('\n  '));
});

test('no hay direcciones de una cuenta de Cloudflare, solo marcadores', () => {
  // Una excepción, estrecha y a propósito: la dirección pública del
  // sitio, la que declara el canonical. El sitio TIENE que decirle a
  // Google dónde vive, y un canonical que apunta a otro lado le dice
  // que indexe aquel y no este. Mientras no haya dominio propio, esa
  // dirección es la de Cloudflare y no hay forma de que no esté.
  //
  // Es temporal. Cuando se compre el dominio se corre
  // "node tools/cambiar-dominio.mjs https://eldominio/" y la
  // excepción se apaga sola, porque el canonical deja de ser un
  // .pages.dev.
  //
  // Lo que esto NO permite: cualquier OTRO host de esos dominios, ni
  // el de Access, ni los workers. El riesgo que el test cuida —que la
  // entrega arrastre la cuenta del demo y alguien escriba en la base
  // equivocada— sigue cubierto, porque eso viaja en los ids y en el
  // AUD, que siguen prohibidos por los otros dos tests.
  const indice = leer(join(raiz, 'src/index.html'));
  const publico = (indice.match(/rel="canonical" href="https?:\/\/([^/"]+)/) || [])[1] || '';
  const permitido = publico.replace(/\.(pages\.dev|workers\.dev)$/, '');

  const reales = [];
  for (const p of rutas) {
    for (const m of leer(p).matchAll(/([A-Za-z0-9_-]+)\.(pages\.dev|cloudflareaccess\.com|workers\.dev)/g)) {
      if (MARCADORES.has(m[1])) continue;
      if (permitido && m[0] === publico) continue;
      reales.push(`${relative(raiz, p)}: ${m[0]}`);
    }
  }
  assert.deepEqual(reales, [],
    'hay direcciones de una cuenta concreta; usá un marcador o una variable:\n  ' +
    reales.join('\n  '));
});

test('Access se configura por variables de entorno, no por código', () => {
  // Es lo que hace que el mismo código sirva en las dos cuentas sin
  // tocar una línea.
  const acceso = leer(join(raiz, 'functions/_lib/acceso.js'));
  assert.match(acceso, /env\?\.ACCESS_TEAM_DOMAIN/, 'el dominio del equipo no sale de env');
  assert.match(acceso, /env\?\.ACCESS_AUD/, 'el AUD no sale de env');
});

test('wrangler.toml y la migración están ignorados por git', () => {
  // wrangler.toml lleva el database_id de una cuenta; migracion.sql
  // lleva los productos. Ninguno de los dos es del proyecto.
  const ignore = leer(join(raiz, '.gitignore'));
  for (const patron of ['wrangler.toml', 'migracion.sql']) {
    assert.match(ignore, new RegExp(`^${patron.replace('.', '\\.')}$`, 'm'),
      `${patron} no está en .gitignore`);
  }
});

test('la guía de entrega existe y nombra los cuatro recursos que no se mudan solos', () => {
  // El repo se transfiere en cinco clics; lo que vive en Cloudflare, no.
  // Si la guía no los enumera, el día de la entrega se olvida alguno y
  // el síntoma aparece tarde.
  const guia = leer(join(raiz, 'docs/entrega.md'));
  for (const recurso of [/D1|base/i, /Pages/, /Access/, /variables de entorno/i]) {
    assert.match(guia, recurso, `la guía de entrega no menciona ${recurso}`);
  }
});


test('Access y las cabeceras apuntan a /admin, no a /admin.html', () => {
  // Pages publica src/admin.html en /admin y redirige /admin.html para
  // allá. Apuntar al .html deja la página real sin proteger y sin
  // cabeceras: las dos caen sobre el redirect. Se descubrió corriendo
  // el proyecto con wrangler; leyendo el código se veía perfecto.
  const cabeceras = leer(join(raiz, 'src/_headers'));
  assert.match(cabeceras, /^\/admin$/m,
    'src/_headers no tiene una regla para /admin');

  const guia = leer(join(raiz, 'docs/cloudflare-setup.md'));
  assert.match(guia, /path `\/admin`/,
    'la guía no dice que Access tiene que proteger /admin');
  assert.ok(!/path `\/admin\.html`/.test(guia),
    'la guía sigue mandando a proteger /admin.html');
});
