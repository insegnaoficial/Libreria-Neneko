// ============================================================
// /img/:clave — entrega las fotos de los productos
//
// Público: las fotos se ven en el sitio, no hay nada que esconder.
//
// Salen de D1. Van por acá y no por una URL de almacenamiento externo
// a propósito: así las imágenes viven en el mismo dominio que el sitio,
// lo que evita CORS y hace que las rutas guardadas en la base
// sobrevivan un cambio de dominio.
//
// Cada clave es única por subida, así que el contenido de una clave no
// cambia nunca. Eso permite cachear para siempre, y es lo que mantiene
// barato este camino: el plan gratis da 100.000 pedidos por día a las
// Functions, y una foto cacheada no vuelve a pedirse.
// ============================================================

const UN_ANIO = 'public, max-age=31536000, immutable';

export async function onRequestGet({ params, env, request }) {
  // [[clave]] captura el resto de la ruta: puede venir como array.
  const clave = Array.isArray(params.clave) ? params.clave.join('/') : params.clave;

  // Nada de subir de directorio ni de claves raras. No cambia el
  // resultado de la consulta (va parametrizada), pero evita ensuciar
  // el cache con variantes de la misma clave.
  if (!clave || clave.includes('..') || clave.startsWith('/')) {
    return new Response('No encontrado', { status: 404 });
  }

  // El navegador ya la tiene: nos ahorramos leer la base y mandar el
  // cuerpo. La clave identifica el contenido, así que sirve de etag.
  const etag = `"${clave}"`;
  if (request.headers.get('if-none-match') === etag) {
    return new Response(null, {
      status: 304,
      headers: { etag, 'cache-control': UN_ANIO },
    });
  }

  const fila = await env.DB
    .prepare('select tipo, bytes from imagenes where clave = ?')
    .bind(clave)
    .first();

  if (!fila) return new Response('No encontrado', { status: 404 });

  // D1 devuelve los BLOB como Array de números, no como ArrayBuffer. Un
  // Array no es un cuerpo válido para Response: Workers no se queja, pero
  // manda el cuerpo vacío. El resultado era un 200 con las cabeceras
  // perfectas y cero bytes, así que ninguna foto se veía y en el navegador
  // quedaba una imagen rota. Hay que envolverlo sí o sí.
  const cuerpo = cuerpoDeBytes(fila.bytes);
  if (!cuerpo) return new Response('No encontrado', { status: 404 });

  return new Response(cuerpo, {
    headers: {
      'content-type': fila.tipo,
      'content-length': String(cuerpo.byteLength),
      'cache-control': UN_ANIO,
      // nosniff: el tipo sale de la base, y aunque sólo puede ser uno
      // de los tres que acepta /api/imagenes —y subir exige Access—,
      // esto cierra el caso de un navegador que husmee el contenido y
      // decida que un "JPEG" es HTML. Sería HTML en el mismo dominio
      // que el panel. Cuesta una línea y no depende de que la lista de
      // tipos de allá siga siendo correcta mañana.
      'x-content-type-options': 'nosniff',
      etag,
    },
  });
}

// Se aceptan las dos formas porque no está garantizado cuál devuelve D1:
// hoy es Array, pero la documentación habla de ArrayBuffer y conviene que
// un cambio de su lado no vuelva a vaciar las fotos en silencio.
export function cuerpoDeBytes(bytes) {
  if (!bytes) return null;
  if (bytes instanceof Uint8Array) return bytes;
  if (bytes instanceof ArrayBuffer) return new Uint8Array(bytes);
  if (ArrayBuffer.isView(bytes)) return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (Array.isArray(bytes)) return bytes.length ? Uint8Array.from(bytes) : null;
  return null;
}
