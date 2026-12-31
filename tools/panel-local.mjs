#!/usr/bin/env node
// ============================================================
// Levantar el panel en tu máquina
//
//   npm run panel:base    prepara la base con productos de ejemplo
//   npm run panel         levanta el sitio y el panel en :8788
//
// Existe porque Cloudflare Access no se puede levantar localmente: sin
// esto, el panel no se podría probar hasta tener la cuenta montada.
//
// ------------------------------------------------------------
// POR QUÉ UN SCRIPT Y NO UNA LÍNEA EN package.json
//
// `wrangler pages dev` no acepta --config con una ruta propia: exige un
// wrangler.toml estándar en la raíz. Y ese archivo NO se puede
// versionar, porque Pages también lo lee al publicar y pisaría los
// bindings reales de la cuenta con los de mentira de acá.
//
// Así que el archivo se arma en el momento, está en .gitignore, y si ya
// existe no se toca: puede ser el de producción de quien lo corra.
// ============================================================
import { existsSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// fileURLToPath y no .pathname: .pathname devuelve la ruta percent-
// encoded, así que una carpeta con acento, eñe o un espacio en el
// nombre sale rota ("Mi página" -> "Mi%20p%C3%A1gina") y todo lo que
// cuelgue de acá escribe o lee en un directorio que no existe.
const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CONFIG = join(RAIZ, 'wrangler.toml');

const PLANTILLA = `# Generado por tools/panel-local.mjs para probar en esta máquina.
# Está en .gitignore y no tiene que subirse: en producción los bindings
# se configuran en el panel de Cloudflare.
name = "neneko-local"
pages_build_output_dir = "src"
compatibility_date = "2026-06-01"

[[d1_databases]]
binding = "DB"
database_name = "neneko"
database_id = "local"

[vars]
# Deja entrar al panel sin Access, pero SOLO desde localhost y solo si
# el pedido no pasó por Cloudflare. Los tres candados están en
# functions/_lib/acceso.js, con sus tests.
DEV_SIN_ACCESS = "1"
`;

function asegurarConfig() {
  if (existsSync(CONFIG)) {
    // Puede ser el de producción de quien corre esto. No se toca.
    console.error('Uso el wrangler.toml que ya está en la raíz.');
    console.error('Si el panel pide Access, agregale:  [vars]\n  DEV_SIN_ACCESS = "1"\n');
    return;
  }
  writeFileSync(CONFIG, PLANTILLA);
  console.error('Creé wrangler.toml para esta máquina (está en .gitignore).\n');
}

const correr = (args) => {
  const r = spawnSync('npx', ['--yes', 'wrangler@4', ...args],
    { cwd: RAIZ, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

const d1 = (...extra) =>
  correr(['d1', 'execute', 'neneko', '--local', ...extra]);

asegurarConfig();

if (process.argv[2] === 'base') {
  // `base grande` carga una base con la forma del catálogo real en vez
  // de los nueve productos de muestra. Para mirar el panel hay que usar
  // ésa: con nueve productos las pantallas quedan casi vacías y no se
  // puede juzgar ni la densidad ni el equilibrio. Varios problemas de
  // proporción sólo aparecen con los cuatro grupos y los nombres
  // largos de verdad.
  const grande = process.argv[3] === 'grande';
  // La tabla se tira antes de recrearla. schema.sql es "create table
  // if not exists", así que sobre una base local vieja no agrega las
  // columnas nuevas y el panel revienta con "no such column". Son
  // datos de ejemplo y la línea de abajo los reemplaza igual, así que
  // tirarla no pierde nada — y mantiene a panel:base valiendo como
  // "dejame la base como está hoy en el repo".
  d1('--command=drop table if exists productos');
  d1('--file=db/schema.sql');
  d1(grande ? '--file=db/ejemplo-grande.sql' : '--file=db/ejemplo.sql');
  console.error(grande
    ? '\nBase lista con la forma del catálogo real. Ahora: npm run panel'
    : '\nBase lista con productos de ejemplo. Ahora: npm run panel');
} else {
  console.error('Panel:  http://127.0.0.1:8788/admin');
  console.error('Sitio:  http://127.0.0.1:8788/\n');
  correr(['pages', 'dev', '--port', '8788', '--ip', '127.0.0.1']);
}
