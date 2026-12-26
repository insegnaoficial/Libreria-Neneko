# Mientras no estabas

Todo lo de abajo está **commiteado, desplegado y verificado en producción**
(`neneko-2qu.pages.dev`). Los seis deploys salieron verdes. Los tests pasaron de
239 a 246.

No toqué el diseño ni el contenido: busqué cosas rotas y las arreglé.

---

## Lo que estaba roto

### 1. El botón principal del pedido era ilegible de noche

El que dice "Pedir N productos". Tenía escrito `color: var(--navy, ...)` y
**`--navy` no existe en el proyecto**. Un token mal escrito no falla: usa el
respaldo en silencio. El respaldo era el color de texto normal, que en modo
oscuro es casi blanco, sobre turquesa claro. Contraste **1,43:1**. Era mío, de
cuando armé la barra flotante.

### 2. "Escribinos" desaparecía de noche

En la sección Ubicación. Usaba un token de **borde** como color de texto. Los
bordes son 1,5:1 por diseño. En modo claro daba 5,22:1 de pura suerte; de noche,
**1,18:1**. El botón no se veía.

### 3. La página se iba de costado en pantallas chicas

A 320px (un iPhone SE) había scroll horizontal y la dirección del local quedaba
cortada. Dos causas, las dos del mismo tipo: un item de grid y uno de flex traen
`min-width:auto`, que significa "nunca más angosto que mi contenido". De paso,
esto hacía que un `text-overflow: ellipsis` que ya estaba escrito ahí al lado
nunca llegara a funcionar.

### 4. Si se corta internet, el panel le hablaba en inglés a la dueña

Al guardar sin conexión, el navegador tira **"Failed to fetch"** y ese texto le
llegaba tal cual. Para alguien que no es técnica eso es un callejón sin salida:
lo más probable es que cierre la ficha pensando que perdió el trabajo.

Ahora dice: *"No se pudo conectar. Fijate si tenés internet y probá de nuevo. Lo
que escribiste no se perdió."* La última frase importa: la ficha queda abierta y
se puede volver a guardar apenas vuelve la conexión. Lo probé de punta a punta
—corto la red, aviso, el botón se reactiva, el texto sigue ahí, vuelve la red y
guarda— pero sin esa frase ella no lo sabe.

### 5. El foco del teclado no se veía en los campos del panel

Dos reglas traían `outline:none` y le apagaban el anillo de foco del proyecto
justo a los campos que ella escribe: precio, grupo, subgrupo, buscador.
Navegando con teclado el único cambio era el borde, 1px.

### 6. Dos conexiones a un host que el sitio ya no usa

Quedaban un `preconnect` y un `dns-prefetch` a `i.postimg.cc`, de cuando las
fotos se alojaban ahí. Consulté la base: **cero productos** apuntan a postimg.
Era un DNS y un TLS a un tercero en cada carga, para nada, y de paso le avisaban
a ese tercero que alguien entró al sitio.

### 7. Cosas más chicas

- Las estrellas de las reseñas, el "hoy" de la tabla de horarios y "Leer la
  nota" no llegaban a AA sobre las bandas oscuras (3,42 / 2,82 / 3,07).
- El botón de Ayuda del panel medía 36px de ancho, abajo del mínimo de 44.
- El botón de cada grupo decía "Ver todo Útiles escolares y de oficina" dos
  elementos debajo de un título que ya decía "Útiles escolares y de oficina".
- En la computadora, "Librería Neneko / Panel Web" aparecía **dos veces en
  pantalla**: en la barra lateral y al revés en el centro de la barra de arriba.

---

## Cómo lo medí

El contraste lo auditè **componiendo los fondos con alfa**, no contra el token.
Es la diferencia: una pastilla con fondo translúcido encima de una banda no es
del color de la banda, y medir contra el token da un número que no existe en
pantalla. Dos de los problemas (el "hoy" y el estado del horario) *pasaban*
contra el token y fallaban en pantalla.

- **Sitio público:** 5 estados × 2 modos. Antes **37 pares por debajo de AA**,
  ahora **0**.
- **Panel:** 5 pantallas × 2 modos. Antes 10, ahora **0**.
- **Teclado:** recorriendo con Tab de verdad, no llamando a `focus()` desde el
  script (`:focus-visible` no se activa con un foco programático, y la primera
  medición me dio falsos por todos lados). Hoy: foco visible en cada parada,
  foco atrapado adentro de los dos modales, ningún área de tap abajo de 44px.
- **Anchos:** 320, 360, 390, 430, 768 y 1440. Cero scroll horizontal en los seis.

---

## Lo que revisé y estaba bien

- **Performance.** TTFB 284ms, FCP 476ms, **CLS 0**, 581 nodos, 478 KB. Las
  fuentes ya estaban bien configuradas y las fotos pesan 40–66 KB cada una: el
  achicado del panel haciendo su trabajo.
- **SEO.** 7 bloques JSON-LD, todos válidos. NAP consistente. Todos los meta
  esenciales presentes.
- **Los datos no se filtran.** Las 54 filas sin terminar bajo "Sin mostrar"
  nunca llegan al sitio: la API pública sirve 8 en la home y 32 en el menú,
  ninguna con nombre de relleno.
- **El Resumen dice la verdad.** Los números cierran entre sí.
- **Los caminos de error del panel**, salvo el de internet: el nombre vacío
  avisa y lleva el foco al campo que falta, el campo corta solo en su máximo, y
  una foto de 900 KB se rechaza explicando por qué.

---

## Tests

De 239 a **246**. Cada test nuevo lo verifiqué **volviendo a poner el bug** y
viendo que se ponga rojo. Los escribí por la clase de error, no por el caso
puntual:

- No hay tokens fantasma: todo `var(--x)` tiene su `--x` declarado. Este test no
  existía, y por eso lo de `--navy` entró sin que nadie lo viera.
- Ningún texto se pinta con un token de borde o de superficie.
- Nada apaga el anillo de foco del teclado.
- Todo `preconnect` apunta a un host al que el sitio después le pide algo.
- Un corte de internet se explica en castellano.
- Las columnas de Ubicación pueden achicarse.

Un test que **ya existía** me agarró un error: agregué un token nuevo a una sola
de las dos copias de la paleta oscura. Hacía falta en las dos.

### Regresión completa, al final de todo

Toqué `admin.html` cinco veces, así que volví a correr la suite de punta a punta
que mide **lo que se carga en el panel contra lo que se ve en la web**: alta,
edición, precio con centavos, ocultar, mostrar, sin precio, borrar, foto, menú,
grupo nuevo, orden y caché. **19 de 19.** Nada de lo que hice rompió el flujo
central.

(De paso arreglé dos fallas del propio test: una asumía una base sucia de una
corrida anterior, y la otra buscaba `.product-desc` cuando la clase real es
`.product-detalle`. Las dos eran del test, no del sitio.)

---

## Dos cosas para vos

1. **El token de Cloudflare sigue vivo.** El que pasaste por el chat. Vence el
   31/12/2026. Conviene borrarlo.

2. **Un dato mal cargado en el catálogo:** *"3x2 Block de Notas"* está en el
   subgrupo **"Pinturas"**. No lo toqué porque es tu catálogo, no mío.

Y dos campos del JSON-LD que Google usa para búsquedas locales y que no completé
porque **no los sé y no los iba a inventar**: qué medios de pago acepta
(`paymentAccepted`) y qué zona cubre (`areaServed`). Si me los pasás, los cargo.

---

## Lo que queda, que es trabajo de la dueña

- **54 filas sin terminar** bajo "Sin mostrar" (Cotillón 16, Regalería 18,
  Temática 20), con nombres de relleno `1`, `2`, `3`.
- **24 de los 40 productos publicados no tienen foto.** El panel lo dice en el
  Resumen: son las dos cosas que hacen que alguien escriba por WhatsApp.
