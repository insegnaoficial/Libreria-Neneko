// ============================================================
// Tests de la verificación de Cloudflare Access
//
// Es el control que decide quién puede escribir el catálogo, así que
// se prueba contra criptografía de verdad: se genera un par de claves
// RSA con WebCrypto, se firman tokens reales y se verifica que los
// buenos pasen y los malos no.
//
// La mitad de los tests son ataques. Un verificador de JWT escrito a
// mano falla casi siempre por lo mismo: acepta el algoritmo que le
// propone el token, no mira la audiencia, o confía en el payload sin
// comprobar la firma. Cada uno de esos tiene su test acá.
// ============================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verificarAcceso, esLocalSinAccess } from '../functions/_lib/acceso.js';

const EQUIPO = 'neneko.cloudflareaccess.com';
const AUD = 'aud-de-la-app-del-panel';
const MAIL = 'duena@neneko.com.ar';
const ENV = { ACCESS_TEAM_DOMAIN: EQUIPO, ACCESS_AUD: AUD, ADMIN_EMAILS: MAIL };

const b64url = (buf) =>
  Buffer.from(buf).toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const b64urlTexto = (s) => b64url(new TextEncoder().encode(s));

async function parDeClaves(kid) {
  const par = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true, ['sign', 'verify'],
  );
  const jwk = await crypto.subtle.exportKey('jwk', par.publicKey);
  return { par, clavePublica: { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', kid } };
}

async function firmar(privada, { kid = 'k1', alg = 'RS256', ...cuerpo }) {
  const ahora = Math.floor(Date.now() / 1000);
  const payload = {
    aud: AUD, iss: `https://${EQUIPO}`, exp: ahora + 3600,
    email: 'duena@neneko.com.ar', ...cuerpo,
  };
  const h = b64urlTexto(JSON.stringify({ alg, kid, typ: 'JWT' }));
  const p = b64urlTexto(JSON.stringify(payload));
  const firma = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5', privada, new TextEncoder().encode(`${h}.${p}`));
  return `${h}.${p}.${b64url(firma)}`;
}

const pedido = (token, { enCookie = false } = {}) => new Request('https://x/api/productos', {
  method: 'POST',
  headers: token
    ? (enCookie
        ? { cookie: `otra=1; CF_Authorization=${token}; mas=2` }
        : { 'Cf-Access-Jwt-Assertion': token })
    : {},
});

// Un JWKS fijo para los tests: nunca sale a la red.
const jwksDe = (...claves) => async () => ({ keys: claves });

const claves = await parDeClaves('k1');
const jwks = jwksDe(claves.clavePublica);


// ------------------------------------------------------------
// El camino feliz
// ------------------------------------------------------------

test('un token bien firmado pasa y devuelve el mail', async () => {
  const t = await firmar(claves.par.privateKey, {});
  const r = await verificarAcceso(pedido(t), ENV, { traerJwks: jwks });
  assert.equal(r.ok, true, r.motivo);
  assert.equal(r.email, 'duena@neneko.com.ar');
});

test('también lo toma de la cookie, no solo del header', async () => {
  // El panel hace fetch desde su propia pantalla: ahí el navegador
  // manda la cookie de Access y no el header.
  const t = await firmar(claves.par.privateKey, {});
  const r = await verificarAcceso(pedido(t, { enCookie: true }), ENV, { traerJwks: jwks });
  assert.equal(r.ok, true, r.motivo);
});


// ------------------------------------------------------------
// Falla cerrada: lo más importante del archivo
// ------------------------------------------------------------

test('sin configuración de Access NO deja pasar', async () => {
  // Si esto devolviera ok, un olvido al desplegar (no cargar las
  // variables) dejaría el catálogo abierto a cualquiera, y el sitio
  // andaría igual, así que nadie se enteraría.
  const t = await firmar(claves.par.privateKey, {});
  const parciales = [
    {}, undefined,
    { ACCESS_AUD: AUD }, { ACCESS_TEAM_DOMAIN: EQUIPO }, { ADMIN_EMAILS: MAIL },
    { ACCESS_TEAM_DOMAIN: EQUIPO, ACCESS_AUD: AUD },          // sin la lista de mails
    { ACCESS_TEAM_DOMAIN: EQUIPO, ADMIN_EMAILS: MAIL },        // sin el AUD
    { ACCESS_AUD: AUD, ADMIN_EMAILS: MAIL },                   // sin el equipo
  ];
  for (const env of parciales) {
    const r = await verificarAcceso(pedido(t), env, { traerJwks: jwks });
    assert.equal(r.ok, false, `dejó pasar con env = ${JSON.stringify(env)}`);
    assert.match(r.motivo, /ACCESS_|ADMIN_EMAILS/);
  }
});

test('si no se pueden leer las claves, tampoco deja pasar', async () => {
  const t = await firmar(claves.par.privateKey, {});
  const r = await verificarAcceso(pedido(t), ENV, {
    traerJwks: async () => { throw new Error('red caída'); },
  });
  assert.equal(r.ok, false);
});

test('un pedido sin credencial no pasa', async () => {
  const r = await verificarAcceso(pedido(null), ENV, { traerJwks: jwks });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /credencial/i);
});


// ------------------------------------------------------------
// Ataques
// ------------------------------------------------------------

test('alg:none se rechaza', async () => {
  // El clásico: el token dice "no tengo firma" y un verificador
  // ingenuo le cree.
  const h = b64urlTexto(JSON.stringify({ alg: 'none', kid: 'k1', typ: 'JWT' }));
  const p = b64urlTexto(JSON.stringify({
    aud: AUD, iss: `https://${EQUIPO}`, exp: Math.floor(Date.now() / 1000) + 3600,
    email: 'intruso@ejemplo.com',
  }));
  const r = await verificarAcceso(pedido(`${h}.${p}.`), ENV, { traerJwks: jwks });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /Algoritmo/i);
});

test('cambiar el algoritmo a HS256 se rechaza', async () => {
  // La otra variante: el atacante firma con HMAC usando como secreto la
  // clave pública, que es pública justamente.
  const t = await firmar(claves.par.privateKey, { alg: 'HS256' });
  const r = await verificarAcceso(pedido(t), ENV, { traerJwks: jwks });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /Algoritmo/i);
});

test('un token firmado con OTRA clave se rechaza', async () => {
  const intruso = await parDeClaves('k1'); // mismo kid, clave distinta
  const t = await firmar(intruso.par.privateKey, {});
  const r = await verificarAcceso(pedido(t), ENV, { traerJwks: jwks });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /firma/i);
});

test('manipular el payload invalida la firma', async () => {
  const t = await firmar(claves.par.privateKey, {});
  const [h, , s] = t.split('.');
  const falso = b64urlTexto(JSON.stringify({
    aud: AUD, iss: `https://${EQUIPO}`, exp: Math.floor(Date.now() / 1000) + 3600,
    email: 'intruso@ejemplo.com',
  }));
  const r = await verificarAcceso(pedido(`${h}.${falso}.${s}`), ENV, { traerJwks: jwks });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /firma/i);
});

test('un kid desconocido se rechaza', async () => {
  const otro = await parDeClaves('k99');
  const t = await firmar(otro.par.privateKey, { kid: 'k99' });
  const r = await verificarAcceso(pedido(t), ENV, { traerJwks: jwks });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /desconocida/i);
});

test('un token de otra aplicación del mismo equipo se rechaza', async () => {
  // Sin control de audiencia, cualquier app de Access del equipo
  // serviría de llave para el panel.
  const t = await firmar(claves.par.privateKey, { aud: 'otra-app-cualquiera' });
  const r = await verificarAcceso(pedido(t), ENV, { traerJwks: jwks });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /otra aplicación/i);
});

test('un token de otro equipo se rechaza', async () => {
  const t = await firmar(claves.par.privateKey, { iss: 'https://otro.cloudflareaccess.com' });
  const r = await verificarAcceso(pedido(t), ENV, { traerJwks: jwks });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /otro equipo/i);
});

test('un token vencido se rechaza', async () => {
  const t = await firmar(claves.par.privateKey, { exp: Math.floor(Date.now() / 1000) - 10 });
  const r = await verificarAcceso(pedido(t), ENV, { traerJwks: jwks });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /venció/i);
});

test('un token sin exp se rechaza', async () => {
  // Sin vencimiento, una credencial filtrada sirve para siempre.
  const t = await firmar(claves.par.privateKey, { exp: undefined });
  const r = await verificarAcceso(pedido(t), ENV, { traerJwks: jwks });
  assert.equal(r.ok, false);
});

test('un token que todavía no empezó a valer se rechaza', async () => {
  // El nbf dice desde cuándo vale la credencial. Sin esta puerta, un
  // token emitido para mañana entra hoy, y el margen de un minuto que
  // el código deja para relojes desfasados se vuelve infinito.
  //
  // Lo encontré con un barrido: comenté las 85 guardas de functions/
  // de a una y miré cuáles se notaban. Esta no se notaba, y es de las
  // pocas que son de seguridad y no de forma.
  const ahora = Math.floor(Date.now() / 1000);
  const t = await firmar(claves.par.privateKey, { exp: ahora + 3600, nbf: ahora + 3600 });
  const r = await verificarAcceso(pedido(t), ENV, { traerJwks: jwks });
  assert.equal(r.ok, false, 'entró un token que todavía no empezó a valer');
  assert.match(r.motivo, /todavía no/i);
});

test('el margen del nbf aguanta un reloj apenas desfasado', async () => {
  // La otra mitad del trato: si el margen desapareciera, un reloj
  // adelantado unos segundos —que es lo normal— dejaría a la dueña
  // afuera del panel sin ninguna explicación que sirva.
  const ahora = Math.floor(Date.now() / 1000);
  const t = await firmar(claves.par.privateKey, { exp: ahora + 3600, nbf: ahora + 20 });
  const r = await verificarAcceso(pedido(t), ENV, { traerJwks: jwks });
  assert.equal(r.ok, true, `un desfasaje de 20 segundos no tendría que molestar: ${r.motivo}`);
});

test('basura en el header se rechaza sin romper', async () => {
  for (const basura of ['', 'no-es-un-jwt', 'a.b', 'a.b.c.d', '....', '%%%.%%%.%%%']) {
    const r = await verificarAcceso(pedido(basura), ENV, { traerJwks: jwks });
    assert.equal(r.ok, false, `dejó pasar: ${basura}`);
    assert.ok(typeof r.motivo === 'string' && r.motivo.length > 0);
  }
});


// ------------------------------------------------------------
// La lista de mails, que es la segunda puerta
// ------------------------------------------------------------

test('un token valido de OTRO mail del mismo equipo se rechaza', async () => {
  // Esta es la razón de tener la lista además de la política de Access.
  // Si alguien afloja la política en el panel de Cloudflare —un dominio
  // entero en vez de un mail, una regla de más— el token que llega acá
  // es legítimo: bien firmado, del equipo correcto, para esta misma
  // aplicación. Lo único que lo frena es que el mail no esté en la lista.
  const t = await firmar(claves.par.privateKey, { email: 'cualquiera@gmail.com' });
  const r = await verificarAcceso(pedido(t), ENV, { traerJwks: jwks });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /no tiene permiso/i);
});

test('un token sin mail se rechaza', async () => {
  const t = await firmar(claves.par.privateKey, { email: undefined });
  const r = await verificarAcceso(pedido(t), ENV, { traerJwks: jwks });
  assert.equal(r.ok, false);
});

test('la lista admite varios mails y no se marea con espacios ni mayusculas', async () => {
  // La dueña y quien le dé soporte. Se escriben separados por coma en
  // una variable de entorno, así que llegan como venga.
  const env = { ...ENV, ADMIN_EMAILS: ' Otro@Ejemplo.com , DUENA@neneko.com.ar ' };
  const t = await firmar(claves.par.privateKey, { email: 'duena@neneko.com.ar' });
  const r = await verificarAcceso(pedido(t), env, { traerJwks: jwks });
  assert.equal(r.ok, true, r.motivo);
  assert.equal(r.email, 'duena@neneko.com.ar');
});

test('el mail se compara sin importar mayusculas', async () => {
  const t = await firmar(claves.par.privateKey, { email: 'DUENA@Neneko.com.ar' });
  const r = await verificarAcceso(pedido(t), ENV, { traerJwks: jwks });
  assert.equal(r.ok, true, r.motivo);
});


// ------------------------------------------------------------
// La puerta de desarrollo
//
// Es un salteo de autenticacion, asi que lo que se prueba no es que
// funcione: es que CADA candado alcance por si solo para cerrarla.
// ------------------------------------------------------------

const DEV = { DEV_SIN_ACCESS: '1' };
const local = (url = 'http://localhost:8795/api/productos', headers = {}) =>
  new Request(url, { method: 'POST', headers });

test('con los tres candados puestos, la puerta de desarrollo abre', async () => {
  assert.equal(esLocalSinAccess(local(), DEV), true);
  const r = await verificarAcceso(local(), DEV, { traerJwks: jwks });
  assert.equal(r.ok, true);
  assert.equal(r.dev, true, 'tiene que avisar que entro por la puerta de desarrollo');
});

test('127.0.0.1 y ::1 tambien son locales', () => {
  assert.equal(esLocalSinAccess(local('http://127.0.0.1:8795/x'), DEV), true);
  assert.equal(esLocalSinAccess(local('http://[::1]:8795/x'), DEV), true);
});

test('SIN la variable no abre, aunque sea local', async () => {
  assert.equal(esLocalSinAccess(local(), {}), false);
  assert.equal(esLocalSinAccess(local(), { DEV_SIN_ACCESS: '0' }), false);
  assert.equal(esLocalSinAccess(local(), { DEV_SIN_ACCESS: 'true' }), false);
  assert.equal(esLocalSinAccess(local(), { DEV_SIN_ACCESS: 'si' }), false);
  // Sin configuracion de Access, cae en la falla cerrada de siempre.
  const r = await verificarAcceso(local(), {}, { traerJwks: jwks });
  assert.equal(r.ok, false);
});

test('con la variable puesta pero en un dominio real, NO abre', async () => {
  // Este es el candado que importa: aunque alguien cargue la variable
  // en produccion por error, el panel sigue pidiendo Access.
  for (const url of ['https://neneko.pages.dev/api/productos',
                     'https://librerianeneko.com.ar/api/productos',
                     'http://localhost.ejemplo.com/api/productos',
                     'http://mi-localhost/api/productos']) {
    assert.equal(esLocalSinAccess(local(url), DEV), false, `abrio en ${url}`);
  }
  const r = await verificarAcceso(local('https://neneko.pages.dev/x'), DEV, { traerJwks: jwks });
  assert.equal(r.ok, false, 'dejo entrar desde un dominio publicado');
});

test('si el pedido paso por la red de Cloudflare, NO abre', async () => {
  // cf-ray la agrega Cloudflare en produccion y wrangler local no.
  // Es el candado que no depende de como este escrita la configuracion.
  const conRay = local('http://localhost:8795/x', { 'cf-ray': '8d2f1a9c0e3b4567-EZE' });
  assert.equal(esLocalSinAccess(conRay, DEV), false);
  const r = await verificarAcceso(conRay, DEV, { traerJwks: jwks });
  assert.equal(r.ok, false, 'dejo entrar un pedido que vino por Cloudflare');
});

test('la puerta de desarrollo no afecta la verificacion normal', async () => {
  // Con la variable puesta pero en produccion, un token valido tiene
  // que seguir entrando y uno invalido tiene que seguir sin entrar.
  const env = { ...ENV, ...DEV };
  const bueno = await firmar(claves.par.privateKey, {});
  const r1 = await verificarAcceso(pedido(bueno), env, { traerJwks: jwks });
  assert.equal(r1.ok, true, r1.motivo);
  assert.ok(!r1.dev, 'no tendria que marcarse como desarrollo');

  const ajeno = await firmar(claves.par.privateKey, { email: 'intruso@gmail.com' });
  const r2 = await verificarAcceso(pedido(ajeno), env, { traerJwks: jwks });
  assert.equal(r2.ok, false);
});
