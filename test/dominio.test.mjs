// ============================================================
// Tests de la dirección pública del sitio
//
// La dirección aparece en veintipico de lugares: el canonical, los og:*,
// los tres campos del JSON-LD, el sitemap, el robots.txt, el llms.txt y
// la página de error. Nada obliga a que coincidan.
//
// Es el mismo problema que tenía el horario antes de HORARIOS: un dato
// repetido a mano en muchos lugares, que se desincroniza en silencio.
// Acá el síntoma no se ve en la página — se ve en Google, semanas
// después, cuando el canonical apunta a un lado y el sitemap a otro.
//
// El proyecto va a mudarse de dirección al menos dos veces (a Cloudflare
// y después a un dominio propio), así que esto se va a ejercitar.
// ============================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

import { origenesPropios } from '../tools/cambiar-dominio.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

function archivosDe(dir, re, salida = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) archivosDe(p, re, salida);
    else if (re.test(n)) salida.push(p);
  }
  return salida;
}

const publicos = archivosDe(join(raiz, 'src'), /\.(html|xml|txt)$/);
const textos = publicos.map((p) => readFileSync(p, 'utf8'));
const indice = readFileSync(join(raiz, 'src/index.html'), 'utf8');

/** La base del sitio según el canonical, que es la fuente de verdad. */
const canonical = indice.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/)[1];


test('todo lo que se publica usa una sola dirección propia', () => {
  // Si aparecen dos, alguien cambió unos archivos y otros no. Es el
  // estado en que Google recibe señales contradictorias y elige él.
  const propios = origenesPropios(textos);
  assert.equal(propios.length, 1,
    `hay más de una dirección propia en src/: ${propios.join(', ')}`);
});

test('el canonical, el og:url y el JSON-LD apuntan al mismo lado', () => {
  const og = indice.match(/<meta[^>]*property="og:url"[^>]*content="([^"]+)"/)[1];
  assert.equal(og, canonical, 'og:url no coincide con el canonical');

  // El JSON-LD trae la dirección en varios campos; todos tienen que
  // colgar de la misma base.
  const jsonld = indice.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g) || [];
  const base = canonical.replace(/\/$/, '');
  for (const bloque of jsonld) {
    for (const m of bloque.matchAll(/"(?:url|@id|item|mainEntityOfPage)"\s*:\s*"(https:\/\/[^"]+)"/g)) {
      if (/schema\.org|wa\.me|google\.com/.test(m[1])) continue;
      assert.ok(m[1].startsWith(base),
        `el JSON-LD apunta a ${m[1]}, que no cuelga de ${canonical}`);
    }
  }
});

test('el sitemap y el robots.txt usan la misma dirección que el canonical', () => {
  const base = canonical.replace(/\/$/, '');
  for (const archivo of ['src/sitemap.xml', 'src/robots.txt', 'src/llms.txt']) {
    const txt = readFileSync(join(raiz, archivo), 'utf8');
    for (const m of txt.matchAll(/https:\/\/[^\s"'<)]+/g)) {
      if (/sitemaps\.org|schema\.org|wa\.me|google\.com/.test(m[0])) continue;
      assert.ok(m[0].startsWith(base),
        `${archivo} apunta a ${m[0]}, que no cuelga de ${canonical}`);
    }
  }
});

test('la dirección termina en barra, para que las rutas relativas peguen', () => {
  // Sin la barra final, "canonical + /privacy.html" da una ruta con dos
  // barras o le come el último segmento, según quién la arme.
  assert.match(canonical, /\/$/, `el canonical "${canonical}" no termina en /`);
});

test('no quedó ninguna dirección de ejemplo sin reemplazar', () => {
  // Sensible a mayúsculas a propósito. La primera versión usaba /i y
  // marcaba la palabra "pegar" en un comentario en castellano: un test
  // que grita por prosa correcta entrena a ignorarlo. Los marcadores de
  // plantilla van en mayúsculas, así que eso alcanza para distinguirlos.
  const marcadores = [
    /\bPEGAR[_A-Z]*/, /\bTU-SITIO\b/, /\bTU_DOMINIO\b/,
    /ejemplo\.com/, /example\.com/, /localhost/, /127\.0\.0\.1/,
  ];
  const malas = [];
  publicos.forEach((p, i) => {
    const pega = marcadores.find((re) => re.test(textos[i]));
    if (pega) malas.push(`${relative(raiz, p)} (${textos[i].match(pega)[0]})`);
  });
  assert.deepEqual(malas, [],
    `quedó una dirección de ejemplo en lo que se publica: ${malas.join(', ')}`);
});

test('ningún archivo publicado apunta a otro que no existe', () => {
  // logo.png se borró y quedaron tres etiquetas apuntándole: el icono
  // de la pestaña, el de pantalla de inicio de iOS y uno en el panel.
  // Verificado contra producción: daba 404, o sea que la página estuvo
  // meses sin favicon y nadie lo vio, porque un favicon que falta no
  // rompe nada, simplemente no está.
  //
  // Se miran sólo las rutas relativas, que son las que salen de esta
  // carpeta. Lo que empieza con http, con / o con data: es de otro lado.
  const dir = join(raiz, 'src');
  const hay = new Set(readdirSync(dir));
  const faltan = [];
  for (const archivo of readdirSync(dir).filter((f) => f.endsWith('.html'))) {
    const texto = readFileSync(join(dir, archivo), 'utf8')
      .replace(/<!--[\s\S]*?-->/g, '');   // sin los comentarios
    for (const m of texto.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const ruta = m[1];
      if (/^(https?:|\/\/|\/|#|data:|mailto:|tel:|\{)/.test(ruta)) continue;
      if (ruta === './' || ruta.endsWith('/')) continue;   // la raíz del sitio
      if (ruta.includes('${')) continue;  // lo arma el JS
      const base = ruta.split(/[?#]/)[0];
      if (!hay.has(base)) faltan.push(`${archivo} → ${base}`);
    }
  }
  assert.deepEqual(faltan, [],
    `estos archivos se referencian y no están: ${faltan.join(', ')}`);
});

test('los siete bloques de JSON-LD parsean', () => {
  // Hay siete y sólo uno estaba cubierto, de refilón, por el test del
  // horario. Una coma de más en cualquiera de los otros seis no rompe
  // nada visible: la página se ve igual, el script no se ejecuta
  // —JSON-LD son datos, no código— y Google descarta el bloque en
  // silencio. Se pierden los rich results y nadie se entera.
  const html = readFileSync(join(raiz, 'src', 'index.html'), 'utf8');
  const bloques = [...html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)];
  assert.ok(bloques.length >= 4,
    `aparecieron sólo ${bloques.length} bloques de JSON-LD: ¿se borró alguno?`);
  const rotos = [];
  const tipos = [];
  bloques.forEach((m, i) => {
    try {
      const o = JSON.parse(m[1]);
      tipos.push(o['@type']);
      assert.ok(o['@context'], `el bloque ${i} no declara @context`);
      assert.ok(o['@type'], `el bloque ${i} no declara @type`);
    } catch (e) {
      rotos.push(`bloque ${i}: ${e.message}`);
    }
  });
  assert.deepEqual(rotos, [], `JSON-LD que no parsea: ${rotos.join(' | ')}`);
  // El del negocio es el que sostiene el posicionamiento local.
  assert.ok(tipos.includes('LocalBusiness'),
    'se fue el LocalBusiness: es el bloque que sostiene el SEO local');
});

test('ninguna página publicada ofrece un servicio que el local no hace', () => {
  // El anillado y el plastificado se sacaron de la página porque el
  // local no los hace, pero quedaron tres menciones sueltas y ninguna
  // estaba en la lista de servicios, que es donde se buscó: una en el
  // twitter:description ("anillamos trabajos"), otra en el JSON-LD del
  // negocio ("encuadernación") —o sea las dos que leen Google y quien
  // comparte el link, no una persona mirando la página— y una tercera
  // adentro de un párrafo de prosa.
  //
  // Por eso el test no mira la sección de servicios: recorre todo el
  // texto publicado. Si el local algún día vuelve a anillar, esto se
  // borra; mientras no lo haga, la página no puede decir que sí.
  const PROHIBIDAS = /anilla|plastific|encuaderna/i;
  for (const archivo of readdirSync(join(raiz, 'src')).filter((f) => f.endsWith('.html'))) {
    const texto = readFileSync(join(raiz, 'src', archivo), 'utf8')
      // Los comentarios del código explican por qué se sacaron: no cuentan.
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    for (const linea of texto.split('\n')) {
      assert.ok(!PROHIBIDAS.test(linea),
        `${archivo} ofrece algo que el local no hace: ${linea.trim().slice(0, 110)}`);
    }
  }
});

test('ninguna página publicada usa viewport-fit=cover', () => {
  // Con cover la página se dibuja debajo de las barras del navegador.
  // En iOS esas barras son translúcidas, así que mostraban la página
  // que les quedaba atrás y se teñían con ella: la de abajo salía
  // turquesa cuando le tocaba el botón de WhatsApp y azul marino
  // cuando le tocaba la franja de servicios. Desde el teléfono se ve
  // como un cuadro de color pegado al borde, que cambia solo, y se
  // confunde con un error de la página.
  //
  // El comentario que lo justificaba decía que sin cover la barra fija
  // de abajo se mete debajo del indicador de inicio del iPhone. Es al
  // revés: sin cover el navegador recorta la página él mismo y ahí no
  // se dibuja nada; env(safe-area-inset-*) vale 0 porque ya no hay
  // nada que corregir. Los insets existen para arreglar lo que cover
  // rompe, así que pedirlos no es razón para activarlo.
  for (const archivo of readdirSync(join(raiz, 'src')).filter((f) => f.endsWith('.html'))) {
    const texto = readFileSync(join(raiz, 'src', archivo), 'utf8');
    const meta = texto.match(/<meta[^>]+name="viewport"[^>]*>/i);
    assert.ok(meta, `${archivo} no declara viewport`);
    assert.doesNotMatch(meta[0], /viewport-fit\s*=\s*cover/i,
      `${archivo} vuelve a dibujarse abajo de las barras del navegador`);
  }
});
