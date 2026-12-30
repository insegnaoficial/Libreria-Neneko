-- ============================================================
-- Lo que la gente busca y no está
--
-- Cuando alguien escribe algo en el buscador de la página y no
-- aparece nada, eso se anota acá. No es una métrica de tráfico: es la
-- lista de compras. "Buscaron témperas siete veces este mes y no
-- tenés" es una decisión de compra, no un número para mirar.
--
-- QUÉ SE GUARDA Y QUÉ NO. Se guarda el texto que escribieron, ya
-- normalizado, y cuántas veces. No se guarda quién, ni de dónde, ni a
-- qué hora: ni IP, ni user-agent, ni identificador de sesión, ni la
-- hora exacta. El único dato de tiempo es el DÍA de la última vez, y
-- está para poder olvidar lo viejo, no para seguir a nadie. Dos
-- personas que buscan lo mismo son indistinguibles, y la misma persona
-- buscando dos cosas también.
--
-- Por eso no hay nada que anonimizar ni que declarar: no hay dato
-- personal que borrar porque no entró nunca.
--
-- POR QUÉ EL TEXTO ES LA CLAVE. Normalizado —minúsculas, sin acentos,
-- sin espacios de más— "Témperas", "temperas" y "TEMPERAS " son la
-- misma fila. Si fueran tres, la lista mostraría tres renglones de uno
-- en vez de uno de tres, que es justo al revés de lo que sirve.
--
-- EL LÍMITE DE LARGO NO ES PROLIJIDAD. Es la defensa: el texto lo
-- escribe cualquiera que entre a la página, así que es el único dato
-- público que llega a la base. Entra por un parámetro ligado, nunca
-- pegado a la consulta, y además el CHECK lo acota acá: si algún día
-- alguien se saltea la validación del Worker, la base lo rechaza
-- igual. Dos candados para el mismo dato, a propósito.
--
-- LO QUE ESTO NO PUEDE EVITAR. Alguien puede escribir cualquier cosa
-- en el buscador y la dueña la va a leer en su panel. No hay forma de
-- impedirlo sin pedirle identificación a cada visitante, que es
-- exactamente lo que este sitio no hace. La salida es que borrar un
-- término sea un toque, y que las filas viejas se caigan solas.
-- ============================================================

create table if not exists busquedas (
  -- Ya normalizado por el Worker: minúsculas, sin acentos, recortado.
  texto text primary key,

  cuenta integer not null default 0,

  -- El día en hora de Buenos Aires, igual que en `clics` y por el
  -- mismo motivo: con UTC el día cambiaría a las 21:00 local, en plena
  -- franja de atención. Argentina no mueve el reloj, son tres horas
  -- fijas. Sirve para olvidar lo viejo, no para ubicar a nadie.
  visto_en text not null,

  constraint busquedas_cuenta_no_negativa check (cuenta >= 0),

  -- Menos de dos letras no es una búsqueda, es una tecla suelta. Más
  -- de cuarenta no es un producto, es otra cosa.
  constraint busquedas_texto_sensato check (length(texto) between 2 and 40)
);

-- La lista se pide ordenada por cuántas veces, y recortada a lo
-- reciente. Sin esto son dos barridas de tabla cada vez que abre el
-- Resumen.
create index if not exists busquedas_por_peso on busquedas (visto_en desc, cuenta desc);
