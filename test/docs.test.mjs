// ============================================================
// Tests de la documentación del repo
//
// La documentación se pudre en silencio: nadie la ejecuta, así que un
// link roto o una guía que describe un sistema que ya no existe pueden
// quedar meses sin que nadie los note. Estos tests la tratan como
// código.
//
// Solo cubren lo que escribimos nosotros (README, CLAUDE.md y docs/).
// Los .md de .claude/skills/ vienen de afuera y no los mantenemos.
// ============================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, relative } from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

const nuestros = [
  join(raiz, 'README.md'),
  join(raiz, 'CLAUDE.md'),
  ...readdirSync(join(raiz, 'docs'))
    .filter((f) => f.endsWith('.md'))
    .map((f) => join(raiz, 'docs', f)),
];

test('ningún link relativo de la documentación apunta a un archivo que no existe', () => {
  // Al sacar la guía del Sheet quedaron links colgando desde tres
  // documentos distintos. Un link roto no rompe nada, y por eso se
  // queda ahí para siempre.
  const rotos = [];
  for (const archivo of nuestros) {
    const txt = readFileSync(archivo, 'utf8');
    for (const m of txt.matchAll(/\]\((\.[^)#\s]*?)(#[^)]*)?\)/g)) {
      const destino = resolve(dirname(archivo), m[1]);
      if (!existsSync(destino)) {
        rotos.push(`${relative(raiz, archivo)} -> ${m[1]}`);
      }
    }
  }
  assert.deepEqual(rotos, [], `links rotos:\n  ${rotos.join('\n  ')}`);
});

test('la documentación no manda a configurar el catálogo por Google Sheets', () => {
  // El catálogo salió del Sheet en noviembre de 2026. Hablar de la planilla
  // está bien y es necesario: la guía de migración tiene que nombrarla para
  // explicar de dónde salen los datos y cuándo archivarla. Lo que no puede
  // quedar es la MAQUINARIA de la configuración vieja, porque quien la siga
  // va a armar algo que el sitio ya no lee.
  //
  // La primera versión de este test marcaba cualquier línea con la palabra
  // "planilla" y daba cinco falsos positivos, todos legítimos. Un test que
  // grita por cosas correctas enseña a ignorarlo, así que ahora busca solo
  // marcas inequívocas del sistema viejo.
  const marcas = [
    /SHEET_CSV_URL/,
    /SHEET_MENU_URL/,
    /output=csv/,
    /pub\?gid=/,
    /Publicar en la Web/i,
    /catalogo-google-sheets/,
    /plantilla-catalogo/,
  ];
  const sospechosas = [];
  for (const archivo of nuestros) {
    const txt = readFileSync(archivo, 'utf8');
    txt.split('\n').forEach((linea, i) => {
      if (marcas.some((re) => re.test(linea))) {
        sospechosas.push(`${relative(raiz, archivo)}:${i + 1}  ${linea.trim()}`);
      }
    });
  }
  assert.deepEqual(sospechosas, [],
    `quedó maquinaria de la configuración vieja:\n  ${sospechosas.join('\n  ')}`);
});

// ------------------------------------------------------------
// La planilla está jubilada
//
// El catálogo vivía en una hoja de Google publicada como CSV. Se migró
// a la base y ahí se le corrigieron seis erratas, se ocultaron 54 filas
// que la dueña había dejado sin terminar y se pasaron las 16 fotos de
// un hosting de afuera a la misma base.
//
// Nada de eso está en la planilla, que no se puede editar desde acá.
// Así que reimportarla no es "refrescar el catálogo": es revertir las
// tres cosas de un saque. El camino de importación se borró por eso, y
// estos tests existen para que no vuelva sin que alguien lo decida.
// ------------------------------------------------------------

test('no quedó herramienta que importe la planilla', () => {
  assert.ok(!existsSync(join(raiz, 'tools', 'migrar-csv.mjs')),
    'volvió el importador de CSV; la planilla está jubilada');
});

test('ningún archivo vivo trae la maquinaria del Sheet', () => {
  // `para-descargar/` queda afuera a propósito: es una copia congelada
  // del sitio viejo, con las URLs adentro, y su README avisa que no se
  // publica. Congelarla es el punto; limpiarla la volvería mentira.
  const marcas = [/SHEET_CSV_URL/, /SHEET_MENU_URL/, /SHEET_NOVEDADES_URL/,
                  /output=csv/, /spreadsheets\/d\//];
  const mirar = (dir) => {
    if (!existsSync(dir)) return [];
    return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = join(dir, e.name);
      if (e.isDirectory()) return mirar(p);
      return /\.(html|js|mjs|sql|json)$/.test(e.name) ? [p] : [];
    });
  };
  const sospechosos = [];
  for (const archivo of [...mirar(join(raiz, 'src')), ...mirar(join(raiz, 'functions')),
                         ...mirar(join(raiz, 'db')), ...mirar(join(raiz, 'tools'))]) {
    const txt = readFileSync(archivo, 'utf8');
    txt.split('\n').forEach((linea, i) => {
      if (marcas.some((re) => re.test(linea))) {
        sospechosos.push(`${relative(raiz, archivo)}:${i + 1}  ${linea.trim().slice(0, 90)}`);
      }
    });
  }
  assert.deepEqual(sospechosos, [],
    `volvió la planilla al código vivo:\n  ${sospechosos.join('\n  ')}`);
});

// Acá vivía un test que exigía el aviso "no publicar" en el README de
// para-descargar/, la copia congelada de septiembre. La carpeta se
// borró: era un sitio entero de 412 KB que nadie referenciaba, con las
// URLs de la planilla jubilada adentro, y el riesgo de que alguien la
// publicara y volviera el catálogo atrás. Git la tiene si hace falta.
// El invariante que importaba —que la planilla no vuelva al código
// vivo— lo afirma el test de acá arriba, que mira src/ y functions/.

test('todos los archivos que nombran los scripts de package.json existen', () => {
  // Borrando el importador de CSV me lleve puestas `panel-local.mjs` y
  // `cambiar-dominio.mjs`, que estaban en la misma carpeta y no tenian
  // nada que ver. La primera la usa `npm run panel`, y nada la testea:
  // el borrado no se iba a notar hasta que alguien quisiera levantar el
  // panel y no arrancara. El deploy lo agarro de casualidad, porque la
  // otra si tenia un test que la importa.
  const pkg = JSON.parse(readFileSync(join(raiz, 'package.json'), 'utf8'));
  const faltan = [];
  for (const [nombre, cmd] of Object.entries(pkg.scripts || {})) {
    for (const m of String(cmd).matchAll(/(?:^|\s)([\w./-]+\.(?:mjs|js|cjs))(?=\s|$)/g)) {
      if (!existsSync(join(raiz, m[1]))) faltan.push(`${nombre} -> ${m[1]}`);
    }
  }
  assert.deepEqual(faltan, [],
    `scripts que apuntan a archivos que no existen:\n  ${faltan.join('\n  ')}`);
});

test('la guía de entrega no manda a reimportar la planilla', () => {
  const entrega = readFileSync(join(raiz, 'docs/entrega.md'), 'utf8');
  assert.ok(!/migrar-csv/.test(entrega),
    'la guía de entrega todavía manda a correr el importador, que ya no existe');
  assert.match(entrega, /d1 export/,
    'tiene que decir que los productos se copian de la base, no de la planilla');
});

test('la guía de deploy dice cómo no perder el portón de los tests', () => {
  // El deploy estuvo seis semanas sin publicar porque los tests estaban
  // en rojo y nadie lo miraba. Al mudarse a Cloudflare ese portón hay
  // que reconstruirlo a mano, y es justo el tipo de detalle que se
  // pierde en una migración.
  const deploy = readFileSync(join(raiz, 'docs/deploy.md'), 'utf8');
  assert.match(deploy, /npm test.*build command|build command.*npm test/is,
    'no explica que el build command tiene que correr los tests');
  assert.match(deploy, /seis semanas/,
    'no cuenta el antecedente, que es lo que hace entender por qué importa');
});

test('las herramientas arman su ruta raíz sin romperse con un acento', () => {
  // Se encontró armando la copia para la dueña, en una carpeta llamada
  // "entrega-dueña": `new URL('..', import.meta.url).pathname` devuelve
  // la ruta PERCENT-ENCODED, así que la eñe salía como %C3%B1 y
  // panel-local.mjs intentaba escribir wrangler.toml en un directorio
  // que no existe. Muere con un stack trace de node:fs, que no le dice
  // nada a nadie.
  //
  // No es rebuscado: alcanza con un espacio o un acento en cualquier
  // carpeta del camino. "C:\Users\María\...", "Mi página", el nombre de
  // cualquiera que no escriba en ASCII. Y es justo el camino de la
  // entrega, donde quien clona no tiene con quién preguntar.
  for (const archivo of ['tools/panel-local.mjs', 'tools/cambiar-dominio.mjs']) {
    const fuente = readFileSync(join(raiz, archivo), 'utf8');
    assert.doesNotMatch(fuente, /new URL\([^)]*import\.meta\.url\)\.pathname/,
      `${archivo} arma la raíz con .pathname: se rompe con un acento o un espacio en la ruta`);
    if (/import\.meta\.url/.test(fuente)) {
      assert.match(fuente, /fileURLToPath\(new URL\([^)]*import\.meta\.url\)\)/,
        `${archivo} tiene que pasar la URL por fileURLToPath`);
    }
  }
});
