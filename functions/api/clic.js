// ============================================================
// /api/clic
//
//   POST → suma uno al contador de hoy. Público, sin Access.
//   GET  → cuántos van en la semana y en el mes. Exige Access.
//
// Es el único endpoint público que escribe, y eso está pensado.
//
// Qué puede hacer alguien que lo descubra: inflar un número. Nada más.
// El POST no lee el body, no lee la query, no lee ningún header: no
// hay un solo dato del que lo manda que llegue a la base. La consulta
// es una constante, el día lo pone SQLite, y la tabla crece una fila
// por día pase lo que pase. No hay inyección posible porque no hay
// nada que inyectar, y no hay forma de borrar ni de leer nada.
//
// El peor caso es que el Resumen diga 400 en vez de 12. Eso no cuesta
// plata, no rompe el catálogo y no filtra nada. Poner una defensa
// contra eso — una firma, un token, un rate limit con estado — cuesta
// más complejidad de la que justifica un contador de una librería de
// barrio. Si algún día el número se ve inventado, se mira la curva por
// día y se nota solo.
// ============================================================
import { json, error } from '../_lib/http.js';
import { verificarAcceso } from '../_lib/acceso.js';

// El día en hora de Buenos Aires. Mismo criterio que el esquema: el
// local está abierto hasta las 20:30 y con UTC esos clics caerían en
// el día siguiente. Argentina no mueve el reloj, así que son tres
// horas fijas.
const HOY = "strftime('%Y-%m-%d', 'now', '-3 hours')";

export async function onRequestPost({ env }) {
  await env.DB.prepare(
    `insert into clics (dia, cuenta) values (${HOY}, 1)
       on conflict(dia) do update set cuenta = cuenta + 1`,
  ).run();

  // 204 y sin cuerpo: esto lo llama navigator.sendBeacon mientras el
  // navegador ya se está yendo a WhatsApp. Nadie lee la respuesta.
  return new Response(null, { status: 204 });
}

export async function onRequestGet({ request, env }) {
  const permiso = await verificarAcceso(request, env);
  if (!permiso.ok) return error(permiso.motivo, { status: 403 });

  // Dos ventanas en una sola consulta. Los días sin ningún clic no
  // tienen fila, así que esto cuenta lo que hay y no hace falta
  // rellenar huecos.
  //
  // Los coalesce hacen falta de verdad: con la tabla vacía, que es
  // como arranca esto, sum() sobre cero filas da null y el panel
  // escribiría "null veces". Un select de agregación sin group by
  // devuelve siempre exactamente una fila, así que el cero sale de acá
  // y no de un `|| 0` del lado de JavaScript. Tenerlo en los dos
  // lugares suena prudente y no lo es: el de JavaScript tapa al de
  // SQL, y entonces se puede borrar el de SQL sin que ningún test se
  // queje. Pasó: el mutante sobrevivió.
  const fila = await env.DB.prepare(
    `select
       coalesce(sum(case when dia >= date(${HOY}, '-6 days')  then cuenta end), 0) as semana,
       coalesce(sum(case when dia >= date(${HOY}, '-29 days') then cuenta end), 0) as mes
     from clics`,
  ).first();

  return json({ semana: fila.semana, mes: fila.mes });
}
