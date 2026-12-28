// ============================================================
// Librería Neneko — núcleo del catálogo
//
// Validación y consultas, sin nada de Cloudflare adentro. Las rutas
// (functions/api/…) traen el request y el binding de D1; acá vive la
// lógica, que por eso se puede probar con SQLite pelado y sin red.
//
// La regla: este archivo no sabe qué es un Request ni un Response.
// Si alguna vez necesita saberlo, la lógica se escapó al lugar
// equivocado.
// ============================================================

export const SECCIONES = ['novedades', 'menu'];

// Las ofertas que el sitio sabe dibujar. Lista cerrada y no texto
// libre a propósito: escrito a mano terminan conviviendo "2x1",
// "2 X 1" y "2×1" en la misma grilla.
//
// Son dos cosas distintas que la dueña vive como una sola. '2x1' y
// '3x2' no tocan el precio, sólo ponen el cartel. 'rebaja' sí: ahí
// hace falta cuánto costaba antes, y el porcentaje sale de los dos
// precios. El porcentaje no se guarda ni se escribe: si se escribiera,
// tarde o temprano diría una cosa distinta de la que dicen los precios,
// y el cartel es lo primero que se lee.
export const OFERTAS = ['2x1', '3x2', 'rebaja'];

// Topes de largo. No son caprichos de prolijidad: el panel es el único
// que escribe, pero si algún día un bug manda un campo enorme, esto lo
// frena antes de que llegue a la base y rompa la grilla del sitio.
const LARGOS = {
  categoria: 80,
  subcategoria: 80,
  nombre: 120,
  precio: 40,
  precio_antes: 40,
  detalle: 200,
  imagen: 600,
  keywords: 300,
};

const texto = (v) => (v === null || v === undefined ? '' : String(v)).trim();

/**
 * Las dos formas de imagen que el sitio sabe dibujar.
 *
 * El "//" descartado en la ruta relativa no es paranoia de más:
 * "//evil.com/x.jpg" es una URL protocol-relative, así que el navegador
 * la va a buscar a otro dominio aunque parezca una ruta local.
 */
export function esImagenValida(v) {
  if (/^https?:\/\//i.test(v)) return true;
  return v.startsWith('/img/') && !v.startsWith('//');
}

/**
 * Normaliza y valida lo que viene del panel.
 *
 * Devuelve { ok:true, producto } o { ok:false, errores:[...] }. Nunca
 * tira: los errores son datos, porque van de vuelta al panel para
 * mostrárselos a la dueña en castellano.
 */
/**
 * Deja un precio en el formato que se usa en Argentina: "$ 1.200".
 *
 * Nace de un problema real. Los precios entraron desde la planilla y
 * quedaron así: "1,200.00", "4,300.00", "100 c/u". Ninguno llevaba el
 * signo, y la coma como separador de miles es la convención inglesa:
 * un cliente argentino lee "1,200" como uno con veinte.
 *
 * Se preserva el sufijo ("c/u", "el par"), que es información de la
 * dueña y no del número.
 *
 * Si no se encuentra un número, se devuelve el texto tal cual. Es a
 * propósito: "A consultar" o "Según medida" son precios válidos acá, y
 * romperlos sería peor que no tocarlos.
 */
/**
 * Parte un precio escrito a mano en { crudo, n, sufijo }.
 *
 * Existe separado de normalizarPrecio porque hay dos preguntas
 * distintas sobre un precio: "¿cómo se escribe?" y "¿cuánto es?". La
 * segunda la necesitan las ofertas, para saber si el precio anterior
 * es mayor que el de ahora. Partirlo en dos evita tener el mismo
 * parseo escrito dos veces y que se despeguen.
 *
 * n viene en null cuando no hay número que sacar ("A consultar").
 */
function partirPrecio(valor) {
  const crudo = String(valor ?? '').trim();
  if (!crudo) return null;

  // El número es la primera tirada de dígitos con sus separadores. Lo
  // que venga después se conserva como sufijo.
  const m = crudo.match(/(\d[\d.,]*)(.*)$/s);
  if (!m) return { crudo, n: null, sufijo: '' };

  const [, numero, resto] = m;
  const sufijo = resto.trim();

  let n;
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(numero)) {
    // Inglés: la coma separa miles. Es lo que vino de la planilla.
    n = Number(numero.replace(/,/g, ''));
  } else if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(numero)) {
    // Argentino: el punto separa miles y la coma es la decimal.
    n = Number(numero.replace(/\./g, '').replace(',', '.'));
  } else if (/^\d+,\d{1,2}$/.test(numero)) {
    n = Number(numero.replace(',', '.'));          // 1200,50
  } else if (/^\d+(\.\d{1,2})?$/.test(numero)) {
    n = Number(numero);                            // 1200 o 1200.50
  } else {
    // Algo con separadores que no arma ningún formato conocido. Antes
    // que inventar un número, se deja como está.
    return { crudo, n: null, sufijo };
  }

  if (!Number.isFinite(n)) return { crudo, n: null, sufijo };
  return { crudo, n, sufijo };
}

export function normalizarPrecio(valor) {
  const partes = partirPrecio(valor);
  if (!partes) return null;
  const { crudo, n, sufijo } = partes;
  if (n === null) return crudo;

  // Sin centavos salvo que los tenga: los precios de la librería son
  // redondos y "$ 1.200,00" es ruido.
  const entero = Math.trunc(n);
  const centavos = Math.round((n - entero) * 100);
  const miles = entero.toLocaleString('es-AR');
  const plata = centavos ? `${miles},${String(centavos).padStart(2, '0')}` : miles;

  return `$ ${plata}${sufijo ? ' ' + sufijo : ''}`;
}

/**
 * Cuánto es un precio, como número, o null si no hay número que sacar.
 * "A consultar" y "Según medida" son precios válidos acá y devuelven
 * null a propósito: no son comparables.
 */
export function montoDePrecio(valor) {
  const partes = partirPrecio(valor);
  return partes && partes.n !== null ? partes.n : null;
}

export function validarProducto(entrada, { parcial = false } = {}) {
  const errores = [];
  const p = {};

  // --- sección ---
  if (!parcial || entrada.seccion !== undefined) {
    const s = texto(entrada.seccion) || 'novedades';
    if (!SECCIONES.includes(s)) {
      errores.push(`La sección "${s}" no existe. Tiene que ser una de: ${SECCIONES.join(', ')}.`);
    } else {
      p.seccion = s;
    }
  }

  // --- obligatorios ---
  for (const campo of ['categoria', 'nombre']) {
    if (parcial && entrada[campo] === undefined) continue;
    const v = texto(entrada[campo]);
    if (!v) {
      errores.push(campo === 'nombre'
        ? 'El producto necesita un nombre.'
        : 'El producto necesita una categoría.');
    } else if (v.length > LARGOS[campo]) {
      errores.push(`${campo === 'nombre' ? 'El nombre' : 'La categoría'} no puede pasar de ${LARGOS[campo]} caracteres.`);
    } else {
      p[campo] = v;
    }
  }

  // --- opcionales de texto ---
  for (const campo of ['subcategoria', 'precio', 'detalle', 'keywords']) {
    if (parcial && entrada[campo] === undefined) continue;
    // El precio se normaliza acá y no en el panel: así vale para toda
    // escritura, venga del formulario, de la pantalla de precios o del
    // aumento por porcentaje.
    const v = campo === 'precio'
      ? (normalizarPrecio(entrada[campo]) || '')
      : texto(entrada[campo]);
    if (v.length > LARGOS[campo]) {
      errores.push(`El campo ${campo} no puede pasar de ${LARGOS[campo]} caracteres.`);
    } else {
      p[campo] = v || null;
    }
  }

  // --- imagen ---
  // Se aceptan dos formas, a propósito:
  //
  //   /img/algo.jpg          → subida desde el panel, guardada en la base
  //   https://…/algo.jpg     → URL vieja de Drive, de la época del Sheet
  //
  // Las nuevas van relativas porque el dominio va a cambiar (GitHub
  // Pages → Cloudflare Pages → quizás uno propio) y una URL absoluta
  // guardada hoy quedaría rota en cada mudanza.
  //
  // Cualquier otra cosa se rechaza: el sitio solo dibuja la imagen si
  // reconoce la forma, y si no cae al ícono SVG en silencio. Validar
  // acá convierte ese silencio en un mensaje que la dueña entiende.
  if (!parcial || entrada.imagen !== undefined) {
    const v = texto(entrada.imagen);
    if (!v) {
      p.imagen = null;
    } else if (v.length > LARGOS.imagen) {
      errores.push(`La dirección de la imagen no puede pasar de ${LARGOS.imagen} caracteres.`);
    } else if (!esImagenValida(v)) {
      errores.push('La imagen tiene que ser una foto subida desde el panel, o una dirección que empiece con http:// o https://.');
    } else {
      p.imagen = v;
    }
  }

  // --- oferta y precio anterior ---
  //
  // Van juntos porque el segundo depende del primero: el precio
  // anterior sólo existe si hay una rebaja. Si la oferta cambia de
  // tipo, el precio anterior se limpia solo — si no, queda guardado
  // esperando y reaparece el día que alguien vuelva a poner 'rebaja'.
  if (!parcial || entrada.oferta !== undefined) {
    const v = texto(entrada.oferta);
    if (v && !OFERTAS.includes(v)) {
      errores.push(`La oferta "${v}" no existe. Tiene que ser una de: ${OFERTAS.join(', ')}.`);
    } else if (v !== 'rebaja') {
      p.oferta = v || null;
      p.precio_antes = null;
    } else {
      p.oferta = v;
      const antes = normalizarPrecio(entrada.precio_antes) || '';
      const montoAntes = montoDePrecio(antes);
      // p.precio lo dejó el bucle de arriba. Viene undefined sólo en
      // una edición parcial que no lo mandó, y ahí no hay con qué
      // comparar: antes que guardar una rebaja que no se puede
      // dibujar, se pide el precio.
      const montoAhora = montoDePrecio(p.precio);

      if (antes.length > LARGOS.precio_antes) {
        errores.push(`El precio anterior no puede pasar de ${LARGOS.precio_antes} caracteres.`);
      } else if (!antes) {
        errores.push('Para poner un precio rebajado hace falta cuánto costaba antes.');
      } else if (montoAntes === null) {
        errores.push('El precio anterior tiene que ser un número. "A consultar" no sirve para una rebaja, porque no se puede calcular el descuento.');
      } else if (p.precio === undefined || !p.precio) {
        errores.push('Para poner un precio rebajado hace falta también el precio de ahora.');
      } else if (montoAhora === null) {
        errores.push('Con un precio rebajado, el precio de ahora tiene que ser un número.');
      } else if (montoAntes <= montoAhora) {
        errores.push(`El precio anterior (${antes}) tiene que ser mayor que el de ahora (${p.precio}). Si no, no es una rebaja.`);
      } else {
        p.precio_antes = antes;
      }
    }
  }

  // --- orden ---
  if (!parcial || entrada.orden !== undefined) {
    const n = Number(entrada.orden ?? 0);
    if (!Number.isInteger(n)) {
      errores.push('El orden tiene que ser un número entero.');
    } else {
      p.orden = n;
    }
  }

  // --- activo ---
  // Llega como booleano desde el panel y se guarda como 0/1, porque
  // SQLite no tiene boolean.
  if (!parcial || entrada.activo !== undefined) {
    const v = entrada.activo;
    p.activo = (v === false || v === 0 || v === '0' || v === 'false') ? 0 : 1;
  }

  return errores.length ? { ok: false, errores } : { ok: true, producto: p };
}

/**
 * Lo que el sitio público pide: lo publicado de una sección, agrupado
 * por categoría y en orden.
 *
 * Devuelve { sql, binds } en vez de ejecutar, para que las rutas lo
 * corran con D1 y los tests con SQLite sin duplicar la consulta.
 */
/**
 * Lo que la página dibuja de una sección.
 *
 * La portada junta además toda oferta, viva en la sección que viva. Si
 * la dueña le pone 2x1 a algo del catálogo, la oferta tiene que verse
 * donde la gente mira, no enterrada treinta productos abajo: era el
 * caso en que marcaba la oferta, miraba la portada y no pasaba nada.
 * El catálogo no junta nada en sentido contrario, porque ahí ya está
 * todo.
 */
export function consultaListado(seccion) {
  const juntaOfertas = seccion === 'novedades';
  return {
    sql: `select categoria, subcategoria, nombre, precio, detalle, imagen, keywords,
                 oferta, precio_antes
            from productos
           where activo = 1 and (seccion = ?${juntaOfertas ? ' or oferta is not null' : ''})
           order by categoria collate nocase, orden, nombre collate nocase`,
    binds: [seccion],
  };
}

/** Todo, publicado o no: el panel necesita ver lo oculto para reactivarlo. */
export function consultaListadoAdmin() {
  return {
    sql: `select * from productos
           order by seccion, categoria collate nocase, orden, nombre collate nocase`,
    binds: [],
  };
}

export function consultaAlta(id, p) {
  return {
    sql: `insert into productos
            (id, seccion, categoria, subcategoria, nombre, precio, detalle, imagen, keywords,
             oferta, precio_antes, orden, activo)
          values (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    binds: [id, p.seccion ?? 'novedades', p.categoria, p.subcategoria ?? null, p.nombre,
            p.precio ?? null, p.detalle ?? null, p.imagen ?? null, p.keywords ?? null,
            p.oferta ?? null, p.precio_antes ?? null,
            p.orden ?? 0, p.activo ?? 1],
  };
}

/**
 * Update parcial: arma el SET solo con los campos presentes, así el
 * panel puede mandar {activo:false} sin pisar el resto del producto
 * con nulls.
 */
export function consultaEdicion(id, p) {
  const campos = ['seccion','categoria','subcategoria','nombre','precio',
                  'detalle','imagen','keywords','oferta','precio_antes','orden','activo']
    .filter((c) => p[c] !== undefined);

  if (!campos.length) return null;

  return {
    sql: `update productos set ${campos.map((c) => `${c} = ?`).join(', ')} where id = ?`,
    binds: [...campos.map((c) => p[c]), id],
  };
}

export function consultaBaja(id) {
  return { sql: 'delete from productos where id = ?', binds: [id] };
}

/**
 * Borra las fotos que ya no usa ningún producto.
 *
 * Se juntan solas: cada vez que la dueña cambia la foto de un producto
 * o lo borra, la anterior queda ocupando lugar sin que nadie la pida.
 * El plan gratis da 500 MB por base, así que no es infinito.
 *
 * El corte por antigüedad evita la carrera obvia: el panel sube la foto
 * primero y recién después guarda el producto, así que una foto recién
 * subida todavía no figura en ninguna fila. Un día de gracia es de
 * sobra y hace que el peor caso sea "ocupa lugar un rato más", nunca
 * "desaparece la foto que acabo de subir".
 *
 * Se usa el mismo formato de fecha que el default de la tabla; si no,
 * la comparación de textos daría cualquier cosa.
 */
export function consultaLimpiarHuerfanas() {
  return {
    sql: `delete from imagenes
           where creado_en < strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-1 day')
             and ('/img/' || clave) not in (
                   select coalesce(imagen, '') from productos
                 )`,
    binds: [],
  };
}

/**
 * Agrupa las filas por categoría, que es como las dibuja el sitio.
 * Mantiene el orden en que vinieron: la consulta ya ordenó.
 */
export function agruparPorCategoria(filas) {
  const grupos = new Map();
  for (const f of filas) {
    if (!grupos.has(f.categoria)) grupos.set(f.categoria, []);
    grupos.get(f.categoria).push(f);
  }
  return grupos;
}
