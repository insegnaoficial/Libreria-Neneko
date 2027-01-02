# Guía del proyecto — Librería Neneko

## Qué es esto

Sitio web para una librería de barrio en Peña 3102, CABA. La única conversión que importa es
**que el visitante escriba por WhatsApp**. No hay carrito,
no hay checkout, no hay cuentas de usuario.

## Idioma

Todo el contenido de cara al usuario va en **español rioplatense** (voseo: "pedí", "escribinos",
"consultá"). La documentación del repo también. Los nombres de archivos, variables y ramas van
en inglés o español sin acentos, indistinto, pero consistentes con lo que ya existe.

## Stack

`src/index.html` es un **único archivo HTML autocontenido**: CSS en un `<style>`, JS en un
`<script>`, iconos como SVG inline. No hay build step, no hay `node_modules`, no hay framework.

**Esto es deliberado.** Antes de introducir un bundler, un framework o una dependencia,
justificá por qué el archivo único ya no alcanza. Un sitio de una página para una librería de
barrio no necesita una toolchain.

Únicas dependencias externas: Google Fonts (Bricolage Grotesque, IBM Plex Sans/Mono) y el
iframe de Google Maps.

Lo que se publica es la carpeta `src/` entera, así que ahí también viven los archivos
sueltos: `robots.txt`, `sitemap.xml` y `logo.png`. Toda imagen que se agregue va acá y se
referencia con ruta relativa (`src="logo.png"`), nunca como data URI: engordan el HTML y
no se cachean aparte.

**Cualquier `<img>` tiene que degradar bien si el archivo no está.** Los del logo llevan
`onerror="this.remove()"`: si falta el archivo desaparecen en vez de dejar un icono roto.

Eso igual no alcanzó: `logo.png` se borró al sacar las referencias al gato y quedaron
tres etiquetas apuntándole, entre ellas el `rel="icon"`, que no tiene `onerror` que
valga. **La página estuvo meses sin favicon** y nadie lo vio, porque un favicon que
falta no rompe nada: simplemente no está. Hoy hay un `favicon.svg` —un monograma, no un
logo— y un test recorre las rutas relativas de todos los HTML publicados y verifica que
el archivo esté en la carpeta.

`404.html` y `privacy.html` también se publican, y **también siguen el sistema de
tokens**: estuvieron escritas enteras con colores literales y sin modo oscuro, o sea dos
rectángulos blancos de noche. Un test por archivo afirma que no haya ningún color fuera
de `:root`, que cada token tenga su par y que el contenido esté adentro de un `<main>`.

El `package.json` no tiene dependencias y no debería tenerlas. Da cuatro comandos:

| | |
|---|---|
| `npm test` | Los tests, con el runner de Node |
| `npm run dev` | Sirve `src/` con Python, para mirar el sitio |
| `npm run panel:base` | Prepara una base local con productos de ejemplo |
| `npm run panel:base grande` | Lo mismo, pero con la forma del catálogo real |
| `npm run panel` | Levanta el sitio y el panel con el runtime de Cloudflare |

**Para mirar el panel, usá `panel:base grande`.** La base de ejemplo tiene nueve
productos y con nueve las pantallas quedan casi vacías: no se puede juzgar ni densidad ni
equilibrio, y los problemas de proporción no aparecen. La grande replica la forma real —
cuatro grupos, quince subgrupos, nombres de hasta 34 caracteres, 32 productos sin precio y
54 sin terminar. Una revisión de diseño hecha sobre la base chica da resultados falsos: se
hizo una así y se le pasaron por alto filas infladas al doble de su altura, dos botones
partidos en dos renglones y filtros que contaban toda la sección en vez del grupo abierto.

Los dos últimos usan `wrangler` por `npx`, que lo baja al momento: **no entra como
dependencia**. Hacen falta porque el panel no se puede probar sin el runtime de Workers, y
porque Cloudflare Access no se puede levantar en una máquina — por eso `npm run panel` abre
el panel sin pedir identificación, cosa que solo funciona desde localhost
(`functions/_lib/acceso.js` explica los tres candados).

### Imágenes de productos — performance

Las imágenes de los productos las sube la dueña desde el panel (`src/admin.html`) y se
guardan en la misma base (D1), en la tabla `imagenes`. Para mantener la página rápida:

- **El panel achica la foto solo, antes de subirla.** La dueña elige la que sacó con el
  celular y listo: `achicarFoto()` en `admin.html` la baja a 900 px de lado largo y la
  recomprime en JPEG hasta entrar, respetando la orientación del EXIF. Medido con una foto
  de 4032×3024 y 11,2 MB: queda en 900×675 y 291 KB.
- **Tamaño máximo por imagen: 500 KB.** Lo sigue validando el Worker, y el panel también
  antes de subir. El achicado automático es comodidad; **el límite es la defensa y no se
  toca**. Si una foto no se puede achicar (un HEIC que el navegador no abre, un archivo
  roto) se sube tal cual y la rechaza el servidor con el mismo mensaje de siempre.
- **Formato preferido: JPEG.** Es a lo que convierte el achicado. PNG entra, pero si tiene
  transparencia se aplana sobre blanco, porque el JPEG no tiene canal alfa.
- **Resolución mínima: 200×200 px.** Menos que eso se pixela. El achicado nunca baja de ahí
  el lado corto, ni para entrar en el límite de peso: si lo hiciera, el servidor la
  rechazaría igual y la dueña no entendería por qué.
- **Lazy loading:** Ya está configurado automáticamente (`loading="lazy"` y `IntersectionObserver`).
  Cada tarjeta se carga solo cuando entra en pantalla.
- **Aspect ratio:** Las tarjetas son cuadradas (1:1) por diseño. Si la imagen es rectangular,
  se recorta con `object-fit:cover` — usar imágenes aproximadamente cuadradas para evitar
  sorpresas.

## Tests

```bash
npm test
```

Corren con el runner de Node, sin dependencias. `test/mercadito.test.mjs` extrae el
`<script>` de `index.html` y lo evalúa en un `vm` con un DOM mínimo;
`test/horarios.test.mjs` hace lo mismo congelando el reloj, y además parsea el CSS para
verificar la paleta.

`horarios.test.mjs` existe por algo concreto: el bloque de horarios y su visibilidad en
modo oscuro se rompieron varias veces. Afirma invariantes que no se pueden romper en
silencio:

- **Todo color definido en `:root` tiene su par en el bloque de modo oscuro**, y los
  bordes llegan al contraste mínimo contra la superficie que dividen. Ese era el bug: un
  borde con el valor del modo claro es invisible de noche.
- **El horario de respaldo escrito en el HTML coincide con el que calcula el script.**
- **Ninguna hora escrita en la página contradice a `HORARIOS`.** No se valida una lista de
  lugares, sino toda hora que aparezca en el archivo: el FAQ llegó a declarar que el local
  abría 12:00 mientras el resto decía 11:30, y nadie lo vio.
- **Los textos inversos llegan a AA sobre todas las bandas oscuras**, y la lista de bandas
  **no está escrita en el test**: sale de buscar los tokens `--surface-inv*` en el CSS. Hubo
  un tiempo en que fueron dos, `--surface-inv` y `--surface-inv-2`; se comparaba solo contra
  la primera y `--text-inv-2` quedaba en 3,88:1 sobre la segunda, 45 elementos por debajo del
  mínimo. El par que hay que afirmar no es el documentado, es el peor de los reales — y la
  lista tampoco se escribe a mano, porque se desincroniza en los dos sentidos: sobra una que
  se borró y el test explota, o falta una que se agregó y el test no la cubre, que era el bug
  original. Hoy son dos otra vez; si alguna vez vuelven a ser una, el test se adapta solo.

Es decir: **los tests leen el código de producción, no una copia.** Si movés esas funciones
de lugar, los tests se rompen — que es justamente lo que tienen que hacer.

Corrélos antes de pushear. El deploy no publica si fallan.

### Que las piezas existan no es que estén conectadas

Los tests de acá leen el código de producción, y eso tiene un punto ciego que
costó encontrar: verifican que el código **exista**, no que **corra**. Se midió
comentando de a una las 143 líneas que cablean controles y las guardas del
servidor, corriendo las pruebas cada vez y anotando cuáles se notaban.

- En el panel, **25 de 30 cableados no los notaba nadie**: se podía borrar el
  botón "Nuevo", Cancelar, Borrar o el de la foto con el tablero en verde.
- En la página, **20 de 28**, y los otros 8 sólo se notaban porque comentarlos
  rompía la sintaxis, que no es estar cubierto.
- En `functions/`, en cambio, 65 de 85. El servidor estaba bien.

La salida no fue escribir cuarenta y cinco tests más —serían igual de frágiles, y
una lista escrita a mano se desincroniza en los dos sentidos, que es lo que este
repo ya aprendió con las bandas oscuras—. Fue afirmar el invariante, que **se
deriva solo del archivo**: *un botón existe para que lo aprieten, así que o manda
un formulario, o tiene un onclick al lado, o alguien lo escucha.* Hoy son
dieciséis en el panel y cinco en la página; si mañana hay uno más, queda cubierto
sin que nadie toque el test. Los que dibuja el JS quedan afuera a propósito:
andan por delegación.

Tres cosas más que salieron de ahí, y que conviene no volver a pisar:

- **`index.html` tiene DOS bloques de código.** Los tests tomaban el primero con
  una expresión regular y el segundo —18 KB, la lista de pedido por WhatsApp
  entera— no lo leía nadie. O sea la única conversión que importa. Si agregás un
  bloque, acordate de que hay que juntarlos.
- **El DOM mínimo de `mercadito.test.mjs` devuelve `null` en `getElementById`**,
  así que todo lo que cablea corta en su primera guarda y nunca se ejecuta. Para
  eso está `cableado.test.mjs`, que arma un DOM que devuelve un elemento por id y
  anota quién recibe un oyente. Si una guarda nueva corta antes de tiempo ahí, es
  que al stub le falta algo — el caso típico fue `parentElement`, que en `null`
  cortaba medio archivo.
- **Un test que busca el texto de una llamada da por bueno un `// esaLlamada();`.**
  Pasó: comenté la línea del foco y el test siguió verde. Por eso `admin.test.mjs`
  saca las líneas que son comentario entero antes de buscar. Sacar comentarios al
  final de línea no, que rompería una URL con `//` adentro de un string.

**Y la forma de encontrar todo esto es una sola: romper lo que el test dice
proteger y mirar si se queja.** Cada test nuevo de acá se verificó así. Vale
también para los que ya estaban: tres afirmaban algo que no podían notar.

## Reglas de diseño y contenido

Salen de `docs/fundamentos-marketing-web.md`. Al tocar el sitio, respetá:

- **Mobile-first.** La mayoría del tráfico llega desde el celular.
- **El CTA de WhatsApp a un tap de distancia** desde cualquier punto de la página.
- **Un solo CTA principal por sección.** Nada de tres botones compitiendo.
- **Área de tap mínima 44×44 px.**
- **Reseñas cerca del CTA**, no escondidas al final.
- **Microcopy con beneficio**, no genérico: "Pedir por WhatsApp", no "Enviar".
- **Nada de carruseles en el hero, nada de popups de entrada.** Bajan la conversión.
- **Claridad antes que creatividad** cuando hay que elegir.

### Sistema de color — la regla que no se rompe

Todos los colores salen de tokens declarados en `:root`, con su par en el bloque
`@media (prefers-color-scheme: dark)`. **Ningún componente escribe un color literal.**

No es un capricho de prolijidad: el modo oscuro se rompió tres veces seguidas porque se
parcheaba componente por componente sobre una paleta pensada para el modo claro. Con
tokens, si el par tiene contraste, todo lo que lo usa lo tiene — y los tests lo verifican.

Las únicas excepciones son los colores de marca de terceros dentro de la maqueta de
WhatsApp (`#1F2C34`, `#005C4B`), que son de WhatsApp y no cambian con el tema.

**Y hay una forma de escribir un color literal sin escribirlo: no poner ninguno.** Un
`<input>` o un `<button>` al que la regla le da sólo las medidas se queda con la piel del
navegador — `#3B3B3B` de noche, blanco de día. Pasó cuatro veces (el botón "Ver todo", los
campos de precio, el de porcentaje) y las cuatro se encontraron en modo oscuro, nunca en
claro: de día un campo blanco con borde gris se parece demasiado a un campo. Dos tests lo
afirman, uno por archivo: en `index.html` que no haya clases `btn-*` usadas y no declaradas,
y en `admin.html` que toda regla que mida un `input` le dé también el fondo.

Superficies, de atrás hacia adelante: `--bg` → `--surface` → `--surface-2`. Bordes:
`--border` (divisiones) y `--border-strong` (énfasis). Texto: `--text` / `--text-2` /
`--text-3`, los tres a contraste AA sobre `--bg` en los dos modos. Espaciado en escala
base 4 (`--s1`…`--s10`); nada de números mágicos.

### Ofertas

Un producto puede tener una de cuatro cosas: ninguna, `2x1`, `3x2` o `rebaja`. Vive en dos
columnas de `productos`: `oferta` (lista cerrada, con CHECK) y `precio_antes` (sólo con
`rebaja`).

**El porcentaje no se guarda.** Sale de los dos precios cada vez que se dibuja la tarjeta,
igual que el horario sale de `HORARIOS`. Guardado, bastaría con cambiar el precio desde la
pantalla de precios para que el cartel quedara diciendo otra cosa que los números que tiene al
lado — y el cartel es lo primero que se lee. Si los dos precios no se pueden comparar, o el
anterior no es mayor, **no se dibuja ningún cartel**: antes ninguno que uno que miente.

**Todo lo que tiene oferta se dibuja bajo "Ofertas", y Ofertas va primero.** No importa en
qué grupo esté guardado: el grupo no se toca, así que el día que la oferta se termina el
producto vuelve solo al suyo. Y la portada junta además las ofertas del catálogo
(`consultaListado` lo hace sólo para `novedades`, nunca al revés, o aparecerían dos veces):
una oferta tiene que verse donde la gente mira, no enterrada treinta productos abajo.

El orden tampoco se deja al azar: antes salía del orden alfabético del grupo guardado del
primer producto en oferta, así que con uno de "Acrílicos" Ofertas quedaba arriba y con uno de
"Resmas" quedaba abajo.

Y en el "Ver todo", Ofertas **no se subdivide por subgrupo** ni corta en cuatro, al revés que
cualquier otro grupo. Los demás son estantes del local y la pantalla los respeta; Ofertas es
un cruce, y sus productos vienen de cualquier parte: dividirlos por el subgrupo de origen
desparramaba siete ofertas en cinco títulos de una tarjeta cada uno. El que entra ahí viene a
ver qué está rebajado, no de qué estante salió.

En el catálogo real la oferta está escrita adentro del nombre ("2x1 Cuaderno A4 Rayado",
"25% off Carpeta N°3"). Eso es lo que estas columnas vienen a sacar del nombre.

Las columnas se agregan a una base que ya existe con `db/migracion-ofertas.sql`, que **no es
idempotente**: SQLite no tiene `add column if not exists` y una segunda corrida falla sin
cambiar nada.

### La lista del colegio

El panel del pedido tiene **dos caras y una sola lista**. `data-modo` en `.pedido-panel`
decide cuál: `normal` es el carrito de siempre, `escolar` es la lista del colegio, que se
abre desde la tarjeta de Listas escolares. Por debajo es el mismo `Map`, el mismo guardado
y el mismo mensaje. **Dos listas separadas serían dos mecanismos**: dos lugares donde se
pierde un producto y dos mensajes que mandar.

Lo que cambia por modo: el título, la fila de texto libre con su instrucción (sólo en
escolar: en el carrito común no hay nada que escribir a mano) y adónde va el foco al abrir
—en la lista, al campo, porque se entra ahí a escribir veinte renglones—.

Lo que se suma desde la lista lleva `escolar: true`, y **se agrupa bajo "Pedido escolar"**
en pantalla y bajo "Lista del colegio:" en el mensaje. Los títulos aparecen **sólo si hay
dos grupos**: con la lista sola, un título arriba de todo lo que hay no separa nada y
repite el encabezado. En el mensaje los títulos no cuentan como producto para el `TOPE`
pero sí entran en la prueba de largo del link, que es lo que de verdad corta.

**Hay DOS lugares que ponen la marca** —el renglón que cruzó con el catálogo y el que se
escribió a mano— y el test tiene que exigir los dos: con una sola aserción, un mutante que
perdía la marca en uno quedó verde y lo del catálogo se iba al grupo equivocado.

Y `abrir` no se pasa pelado a `addEventListener`: le llega el evento como primer argumento
y un `MouseEvent` es verdadero, así que la pastilla del carrito abriría siempre en modo
escolar. Un test lo afirma.

#### El reparto vertical del panel

Medido a 390×844 con cinco renglones: de 726 px de panel la lista se quedaba con **273, el
38%**, y entraban **cuatro renglones** en una pantalla cuyo trabajo es cargar veinte. A
360×740 entraban tres. Hoy son 56% y seis renglones, con cuatro cambios medidos:

- La hoja usa `92vh` y no `86vh`.
- La cabeza lleva `--s4` de aire vertical, no `--s5`.
- El pie lleva `--s4` y separación `--s2`: 24 px menos sin tocar sus tres piezas. **El
  aviso se queda entero**: "vos la revisás antes de mandarla" es lo que le dice a quien
  nunca lo hizo que no se manda nada sin que lo vea.
- La instrucción desaparece apenas hay un renglón cargado, y entonces el aire lo pone la
  fila del campo (si no, el aro de foco se montaba sobre la línea de la cabeza).

Dos bugs de proporción que se encontraron mirando, no leyendo:

- **La fila de texto libre colgaba del panel sin canal lateral.** La cabeza, la lista y el
  pie usan `--s5`; ella tenía cero, así que el campo arrancaba en x=0 y "Agregar" terminaba
  exactamente en 390, cortado contra el borde.
- **La barra flotante se quedaba abajo del panel abierto**, con su propio "Pedir N
  productos" mientras adentro había "Pedir por WhatsApp": dos CTA principales a la vez. El
  `body` ya traía `data-pedido-abierto` desde que existe el panel —lo escribe `abrir()`—
  pero **ninguna regla lo usaba**.

### Lo que buscan y no está

Cuando alguien escribe algo en el buscador de la página y no aparece nada, se anota en la
tabla `busquedas`. **No es una métrica de tráfico: es la lista de compras.** "Buscaron
témperas siete veces y no tenés" es una decisión de compra; "entraron 340 personas" no le
dice qué hacer el lunes.

Se guarda el texto normalizado —minúsculas, sin acentos, sin espacios de más— y cuántas
veces. **No se guarda quién, ni de dónde, ni a qué hora**: ni IP, ni user-agent, ni sesión.
El único dato de tiempo es el día de la última vez, y está para poder olvidar: lo que nadie
vuelve a buscar en 60 días se borra solo, al leer la lista.

`/api/busqueda` es el **segundo endpoint público que escribe**, y a diferencia de
`/api/clic` este sí lee el cuerpo. Eso cambia el análisis y está escrito entero arriba del
archivo. Lo que importa acá:

- El texto entra **siempre ligado**, nunca pegado a la consulta.
- El largo está acotado en **dos lugares**: el Worker y un CHECK de la tabla. Si los dos
  números se separan, la base rechaza lo que el Worker aceptó; un test los compara.
- Lo que no parece una búsqueda se descarta: menos de dos caracteres útiles, más de 40, o
  cualquier cosa con `<` o `>`. Esto último no es seguridad —el panel escapa todo— sino que
  la lista se pueda leer de un vistazo.
- **Lo que no se puede evitar:** alguien puede escribir cualquier cosa y la dueña la va a
  leer. No hay forma de impedirlo sin pedirle identificación a cada visitante, que es
  exactamente lo que este sitio no hace. La salida es que sacar un término sea un toque.

Dos agujeros que aparecieron probando el endpoint con `curl` y que ningún test había
previsto: un cuerpo `{"q":{"a":1}}` guardaba `[object object]` en la lista de compras, y un
`<script>` quedaba ahí al lado de "témperas". **Los encontró la prueba a mano, no el
razonamiento.**

La página anota **sólo cuando el buscador no encontró nada**, y sólo al confirmar con Enter
o el icono. Si alguna vez se agrega búsqueda en vivo, hay que sacar esa llamada de ahí: la
lista se llenaría de prefijos ("te", "tem", "temp") y el término real quedaría enterrado
abajo de sus propios pedazos. Un test lo afirma.

Las columnas se agregan a una base que ya existe con `db/migracion-busquedas.sql`.

### Las tres secciones del panel

La base conoce dos secciones y tiene un CHECK que lo exige: `novedades` y `menu`.
El panel muestra tres, y la tercera no existe en la base:

| Solapa | Qué muestra |
|---|---|
| **Página Principal** (`novedades`) | Lo mismo que muestra la portada: los servicios, las novedades, y **las ofertas del catálogo**, que la portada junta aunque estén guardadas en el menú |
| **Menú Desplegable** (`menu`) | La lista larga, tal cual está guardada |
| **Catálogo Completo** (`todo`) | Las dos juntas, sin repetir. Es para encontrar algo sin acordarse de dónde se guardó |

Los rótulos salen de `SECCIONES_ROTULO` y las solapas las dibuja el JS: escritos a
mano en el HTML se desincronizan, que ya pasó con el subtítulo de esa misma pantalla.

Dos cosas que parecen detalles y son errores de datos silenciosos:

- **Guardar no mueve un producto de sección.** El cuerpo llevaba `estado.seccion`
  siempre, así que editar una oferta del catálogo desde Página Principal la mandaba
  a la portada para siempre, y guardar desde Catálogo Completo mandaba `'todo'`, que
  el CHECK rechaza. Hoy, editando va la sección del producto; creando, la de la
  pantalla, y desde Catálogo Completo sale del grupo elegido (si el grupo ya existe,
  la sección de ese grupo; si es nuevo, al menú).
- **En Página Principal, lo que tiene oferta se agrupa bajo "Ofertas"**, igual que en
  la página, y no bajo su grupo guardado. Si no, la fila decía "Librería Escolar · 4
  productos" cuando ese grupo tiene veinte. El grupo guardado no se toca nunca.
  Y ahí **no se puede cambiar el orden**: sus productos vienen de grupos distintos y
  el `orden` que tienen es relativo a su grupo, así que moverlos ahí les cambiaría el
  lugar en el estante de origen. Es el mismo criterio que usa la página: Ofertas es un
  cruce, no un estante.

## Lo que la ley argentina exige, y lo que no

El detalle está en `docs/legal-argentina.md`, verificado contra el texto oficial. Lo que
hay que saber antes de tocar el pie de la página:

- **El botón de arrepentimiento NO aplica.** La norma vigente es la Disposición 954/2025
  (la 424/2020 que cita todo internet está derogada desde septiembre de 2025), y su
  Artículo 1º alcanza a quien *comercializa a distancia a través de la página*. Acá la
  página no vende: muestra y abre un WhatsApp. **El día que cobre, aplica.**
- **El Artículo 6º SÍ aplica**, y alcanza a cualquiera que atienda por medios informáticos,
  venda online o no: la página tiene que informar el canal para consultas y reclamos y el
  **área responsable** de la atención. Es la línea del pie "Consultas y reclamos: escribinos
  por WhatsApp. Te responde la librería". **Esa línea no se borra**, y no lleva el horario
  escrito a mano: sale de `HORARIOS` como todo lo demás. Dos tests lo afirman.
- **El crédito de la agencia** vive en `.footer-firma` y apunta a `insegna.ar`. Ese host
  está en la lista de terceros de `tools/cambiar-dominio.mjs`: el día que Neneko compre su
  dominio y alguien corra ese script, el crédito no se reescribe. La palabra "Insegna" no la
  pone la tipografía de acá: la pone el **logo de Insegna, inline** como todos los iconos.
  El archivo original son 26 KB porque los contornos vienen con quince decimales
  (`606.3331630365836`); redondeados a uno queda en **7,9 KB** y a 108 px no se nota
  ninguna diferencia. Un test afirma que no vuelva a entrar el archivo sin redondear.
- **El rótulo "Sitio hecho por" va en cursiva**, y no es un adorno: todo el pie es palo seco
  derecho, así que lo único inclinado de la banda se lee como una firma. Lleva
  `font-synthesis:none`, que es la parte importante. **Bricolage no tiene cursiva** —Google
  Fonts rechaza el pedido— así que la tipografía de los títulos no se puede usar acá; si
  alguien lo intenta, o si se saca el `ital` del pedido de Plex Sans, sin esa propiedad el
  navegador **fabrica** una cursiva inclinando la redonda y se ve torcida. Con synthesis en
  none sale derecha y el problema se ve. Un test exige las dos mitades: la regla y el pedido
  de fuentes.
- **El crédito ocupa el lugar donde estaba el horario del pie**, y eso fue un canje, no un
  descuido: ver más abajo, en HORARIOS.

## Datos del negocio — consistencia NAP

Estos valores aparecen en varios lugares del HTML (navbar, hero, badges, sección ubicación,
footer, links de `wa.me` y de Maps). **Si cambia uno, hay que cambiarlos todos** — y también
en el Google Business Profile. Las inconsistencias bajan el posicionamiento local.

- Peña 3102, CABA
- +54 9 11 6169-1209 · `https://wa.me/5491161691209`
  Es un número **solo de WhatsApp**: no se atienden llamadas, así que no va con `tel:`.
- Lunes a viernes 11:30–20:30 · Sábado 11:30–15:30 · Domingo cerrado

El horario **no se escribe a mano** en la página: sale de la constante `HORARIOS` del
`<script>`, y de ahí se arman **dos** salidas: la tabla de la sección Ubicación y el cartel
de "abierto ahora".

**Fueron tres.** La tercera era una línea en el pie, y se sacó a pedido para poner ahí el
crédito de la agencia. El canje está escrito en el test y conviene saberlo: en el celular
esa línea era lo único que quedaba contestando "¿a qué hora abren?", que es la pregunta que
más se hace en una librería de barrio —el pie ya había terminado una vez sin contestarla, y
por eso existía—. Se eligió igual porque el horario sigue en la tabla y en el cartel, y la
navegación del pie tiene "Ubicación" dos renglones más arriba: queda a un tap. **Si alguna
vez se nota que la gente pregunta el horario igual, esto es lo primero que hay que volver
atrás.** El test afirma hoy que las otras dos salidas sigan existiendo y que el pie del
celular no se apague entero, que era el bug original.

Si cambia el horario del local, el punto de partida es `HORARIOS`, más el
`openingHoursSpecification` del JSON-LD (vive en el `<head>`, fuera del JS) y el Google
Business Profile. Pero hay además horas escritas a mano en la prosa, en la respuesta del
FAQ (en el JSON-LD y en el HTML visible) y en la maqueta de WhatsApp: **corré los tests y
ellos te dicen cuáles quedaron desfasadas**, porque validan toda hora que aparezca en el
archivo, no una lista fija de lugares. No confíes en esta enumeración, confiá en el test.

## Skills

Hay 15 skills en `.claude/skills/` (se podó de 40: sacamos las de React/Next.js/React
Native, redundancias, una que no cargaba, y las 15 de n8n cuando se dio de baja el plan del
bot de WhatsApp — el detalle está en el README de skills). Las más pertinentes acá:

- `web-quality-audit`, `performance`, `accessibility`, `seo-mastery` → antes de cada deploy.
- `web-design-guidelines`, `apple-design` → al tocar la UI.
- `ponytail` → cuando una solución empieza a crecer de más.

El inventario completo está en `.claude/skills/README.md`.

## Design Principles — Sistema de Diseño Actual

**Este documento define el sistema de diseño real del proyecto.** Las auditorías de diseño se hacen CONTRA este sistema, nunca proponiendo uno nuevo. 

### Paleta de Colores

Todos los colores usan tokens CSS definidos en `:root` con pares en modo oscuro:

**Modo Claro:**
- `--bg: #F8F9FA` (fondo de página, muy claro)
- `--surface: #FFFFFF` (tarjetas, blanco puro)
- `--surface-2: #E9ECEF` (bloques hundidos, gris muy claro)
- `--brand: #3F7575` (turquesa oscuro, acentos, links)
- `--brand-bright: #6BC2C2` (turquesa brillante, botones, over navy)
- `--text: #333333` (texto principal, contraste 12:1)
- `--text-2: #5A6169` (texto secundario, contraste 6:1)
- `--text-3: #696F77` (texto terciario, contraste 4.8:1 — AA mínimo)
- `--border: #CBD3DA` (divisiones finas, 1.5:1)
- `--border-strong: #A6B1BA` (énfasis, 2.07:1 contra `--bg` — medido)

**Ningún token de borde llega a 3:1**, que es lo que pide un elemento de interfaz. Por eso el
botón secundario, que no tiene fondo propio y se identifica sólo por su contorno, usa
`--text-3` de borde (4,81 y 5,70) y `--text-2` en hover. Es raro que un borde salga de un
token de texto, y se eligió antes que agregar un valor más a la escala para un solo
componente. Un test lo afirma en los dos modos.

**Modo Oscuro:**
- `--bg: #12161B` (fondo muy oscuro)
- `--surface: #1A1F26` (tarjetas oscuras)
- `--surface-2: #232932` (bloques hundidos)
- `--brand: #6BC2C2` (turquesa claro, acentos — 8.8:1)
- `--text: #E8ECEF` (texto claro, 15.3:1)
- `--text-2: #B0B7BE` (secundario, 9:1)
- `--text-3: #8A9199` (terciario, 5.7:1)

**Tokens semánticos** (estado, no marca). Tienen su par como todos los demás, y son los
únicos colores que no salen de la escala de grises ni del turquesa:

| Token | Claro | Oscuro | Para qué |
|---|---|---|---|
| `--ok` | `#17795F` | `#4ECB93` | Abierto ahora; una cifra que ya está resuelta |
| `--closed` | `#A8452A` | `#F0846A` | Cerrado; la chapa "NO SE VE"; borrar |
| `--aviso` | `#8A5A0B` | `#E0A94A` | Falta algo pero no está roto (sólo en el panel) |
| `--oferta` | `#9A2B62` | `#F2A0C8` | 2x1, 3x2, precio rebajado |
| `--oferta-ink` | `#FFFFFF` | `#12161B` | Lo que se escribe encima de la chapa |

`--oferta` es rosa y no rojo porque `--closed` ya significa "cerrado" y "borrar": una oferta
pintada de ese rojo se lee como un error. La chapa va **llena**, no teñida: es lo único de la
tarjeta que tiene que verse antes que la foto, y llena tampoco depende de lo que haya atrás —
y atrás hay una foto. Texto en `--oferta-ink`, 7,25:1 de día y 9,20 de noche.

Y lleva un **aro** en `--oferta-ink`, que no es adorno: una foto no cambia con el tema, pero
el token sí. Las fotos del catálogo son todas producto sobre fondo blanco, y contra ese
blanco la chapa de noche da 1,97:1 — por debajo del 3:1 de un elemento de interfaz — así que
flotaba sin borde. El aro cubre los cuatro casos, porque es justo el color que contrasta con
la chapa. El test no puede saber qué hay en una foto: afirma contra blanco puro y negro puro
que, en cada modo, la chapa **o** su aro llegan a 3:1.

En el Resumen del panel el punto dice **cuánto falta**, no qué es: "Sin precio: 0" va en
`--ok` porque no falta ninguno, y "Sin foto: 8" en `--aviso` porque faltan ocho. Cuando una
de esas cifras llega a cero, el punto se pone verde solo. Y hay dos pesos: una foto que
falta es `--aviso`, un precio que falta es `--closed`, porque sin precio nadie escribe.

**Excepciones:** Colores de WhatsApp (`#1F2C34`, `#005C4B`) no cambian con tema.

Y el **iframe del mapa**, que es de otro dominio y no tiene modo oscuro. No se puede
tematizar desde acá: lo único que se le puede hacer es un `filter`. De noche va en
`brightness(.6) contrast(1.12)`.

El valor no se elige a ojo, porque a ojo estos pasos no se distinguen: `.86` y `.60` se ven
iguales en una captura y difieren 30%. La medida es **cuánto resalta el mapa sobre la banda
en la que está**, y la referencia es el modo claro, donde nadie se queja: de día el mapa mide
232 sobre una banda de 80, o sea **2,91 veces**. De noche la banda cae a 54, así que el mismo
mapa resalta más: con el `.86` que había antes daba **3,74** — más que de día, y por eso
encandilaba. Con `.60` da **2,59**, apenas por debajo del día.

No se baja más porque atenuar achica el contraste entre las calles y sus nombres: el rango
interno del mapa cae de 15,91:1 en `.86` a 7,65:1 en `.60` y a 5,32:1 en `.50`, que además lo
dejaría en 2,10 veces, más apagado que de día. Un test afirma que el filtro existe y que baja
el brillo.

### Tipografía

- **Títulos (h1-h4):** Bricolage Grotesque, 600+ weight, `letter-spacing: -0.02em`, `line-height: 1.1`
- **Cuerpo:** IBM Plex Sans, 400/500 weight, `line-height: 1.6` para párrafos largos
- **Código/Etiquetas:** IBM Plex Mono, 400/600 weight, `font-size: 0.8125rem`

**Escala de tamaños:** 17px base (mobile), 16px (desktop)  
**Mínimo para AA:** 12px con contraste 4.5:1

### Espaciado

Base 4px en escala: `--s1:4px` → `--s10:128px`

```
--s1:4px; --s2:8px; --s3:12px; --s4:16px; --s5:24px;
--s6:32px; --s7:48px; --s8:64px; --s9:96px; --s10:128px;
```

Nunca números mágicos. Siempre usar variables.

### Radios y Sombras

- `--r-sm: 8px` (botones, inputs)
- `--r-md: 12px` (tarjetas)
- `--r-lg: 18px` (paneles grandes)
- `--r-full: 999px` (pills)
- `--shadow-sm: 0 1px 2px rgba(...), 0 2px 8px rgba(...)`
- `--shadow-md: 0 4px 12px rgba(...), 0 12px 32px -12px rgba(...)`

### El panel en escritorio — dos anchos, no uno

De 1024 para arriba el panel tiene **barra lateral de 280** y, a su derecha, un área con **dos
anchos y nada en el medio**:

| Ancho | Qué va | Por qué |
|---|---|---|
| **720**, centrado | Título, aviso, buscador, filtros, barra de orden, botón de grupo nuevo, y la lista en modo ordenar y en modo precios | Son controles y listas de nombre‑a‑la‑izquierda / dato‑a‑la‑derecha. Más ancho los empeora: el dato se va a media cuadra del nombre |
| **1284** (tres tarjetas de 420 más dos gaps de 12) | La grilla de productos, y en el Resumen tanto las cuatro cifras como las cajas | Es contenido que el ancho ayuda: más por renglón |

El Resumen es la excepción a la regla de arriba: sus cajas son listas de
nombre‑a‑la‑izquierda, que por el criterio general irían a 720, y aun así van al
ancho de grilla. Van ahí porque están **justo debajo** de las cifras: con dos topes
distintos el bloque tenía dos márgenes, uno arriba del otro, y las cajas quedaban
metidas 188 px para adentro. El desalineado pesa más que la distancia entre el
nombre y el dato. Un test lo afirma.

**El buscador no vive en la barra lateral.** Estuvo ahí y quedaba arriba de todo,
incluso de "Resumen", o sea leído como un buscador del panel entero cuando lo que
busca son los productos de la sección abierta. Ahora es el mismo elemento en los dos
tamaños, adentro de la columna de contenido. Aparece recién con `MINIMO_BUSCADOR`
(12) productos en la sección: con menos no sirve de nada y ocupa un renglón.

El botón principal es la excepción: mantiene su tope de **380** y sólo se centra.

**Ojo con el `>` al topar algo.** La mitad de esos elementos cuelgan de `main` y la otra
mitad las dibuja el JS adentro de otro `div`. Escritos todos como `#pantalla > main > .X`,
los del segundo grupo quedan con un selector válido que no matchea nada: el botón de grupo
nuevo y la barra de guardar precios se quedaron en 1496 px al lado de la lista de 720 que
gobiernan. Un selector que no matchea no falla ni avisa, así que leerlo no alcanza: se
encontró midiendo el DOM. Un test afirma que esos dos no estén escritos como hijos directos.

Antes era un solo ancho de 720 y el resto quedaba vacío: medido, 31% de la pantalla a 1440,
48% a 1920 y 61% a 2560, con 460 px de nada entre la barra lateral y el contenido que esa
barra controla.

**La salida no es estirar la fila.** Se probó: a 1920 la fila queda de 1576 px y el chevron
termina a más de mil píxeles del nombre — justo lo que el tope de 720 venía a evitar. El
ancho se gana con **más filas por renglón**, no con filas más largas.

**Y la grilla no va en todas las pantallas.** Se ordena con flechas ↑↓ y el cartel dice
"movelos con las flechas"; en una grilla de tres columnas la flecha de abajo manda el
producto a la celda de al lado. Por eso la grilla está scopeada a `.grupo:has(> .fila)`: al
ordenar las filas pasan a ser `.fila-orden` y en precios son `.fila-precio-edicion`, así que
el selector se apaga solo justo donde estorba. Un test lo afirma.

Los filtros se centran con `justify-content:safe center`, no con `center` a secas: un flex
centrado que desborda recorta por los dos lados, y lo que sale por la izquierda no se
alcanza de ninguna manera. Otro test lo afirma.

**Y envuelven: no se deslizan.** Estuvieron un tiempo en un solo renglón con
`overflow-x:auto`, puesto a propósito porque envolviendo el tercer filtro queda solo abajo y
el bloque se ve desparejo. Lo que no se había medido es el otro lado del trato. En un solo
renglón el tercer filtro quedaba cortado, y cuánto depende del ancho: 30% a 320, 59% a 360,
69% a 375, **80% a 390**, 96% a 412. El tramo peligroso es el de los celulares más usados,
porque ahí el chip se ve casi entero: el 80% de "Sin mostrar 54" es "Sin mostrar 5", que no
es un texto que se note truncado sino **otro número, entero y creíble** — y tres renglones
más abajo la misma pantalla dice "54 sin mostrar". Se contradecía sola.

Entre un bloque desparejo y un número que miente, desparejo. Cuesta 52 px de alto en
celular. El test que antes exigía `nowrap` hoy exige lo contrario y explica el canje, para
que nadie lo vuelva a dar vuelta sin saber qué está comprando.

### Breakpoints Responsivos

**Principales (documentados):**
- **1440px:** Desktop wide
- **960px:** Desktop normal
- **760px:** Tablet horizontal / mobile wide
- **640px:** Tablet portrait
- **480px:** Mobile normal
- **420px:** Mobile small

**Intermedios (refinamientos visuales):**
- **1000px:** Grid de productos 4 → 3 columnas
- **860px:** Navbar responsive (brand reducido, menú, review 1 col, footer 1 col)
- **520px:** Navbar compacto (solo icono del menú)

Mobile-first: media queries siempre `max-width`.

### Patrones de Interacción

- **Touch targets:** Mínimo 44×44px (48dp en Material)
- **Transiciones:** `cubic-bezier(0.4, 0, 0.2, 1)` (ease-in-out estándar)
- **Estados:** `:hover`, `:focus-visible`, `:active` siempre definidos
- **Focus:** Outline 2.5px color `--brand`, offset 3px

### Accesibilidad No Negociable

- [ ] Contraste mínimo 4.5:1 para texto (WCAG AA)
- [ ] Contraste mínimo 3:1 para elementos UI grandes
- [ ] Todos los colores + patrones/iconos (no solo color)
- [ ] Touch targets ≥ 44×44px
- [ ] `lang="es-AR"` en `<html>`
- [ ] Heading hierarchy lógica (no saltear niveles)
- [ ] Links con `:focus-visible` siempre visibles

---

## Git

Dos ramas, y sólo dos:

- **`main`** es lo que se publica, en `https://neneko-2qu.pages.dev/`.
- **`preview-claude`** es el banco de pruebas, en
  `https://preview-claude.neneko-2qu.pages.dev/`.

Lo que se puede romper mirando se empuja primero a `preview-claude`, se mira ahí, y recién
después va a `main`. Un arreglo chico y verificado puede ir directo a `main`; el criterio
es si hay algo que mirar antes.

No se abren ramas por tarea. Si `preview-claude` quedó atrás, se la pone al día desde
`main` (`git push origin main:preview-claude`), que es un avance directo mientras no se le
escriba nada propio.

### Qué es y qué no es el preview

Cloudflare construye una vista previa para **cualquier** rama que se empuje, así que una
rama nueva también publica sola. El entorno de preview se configuró así a propósito:

- **Lee la base de producción.** Ves el catálogo, los precios y las fotos de verdad: por eso
  sirve para juzgar cómo queda la página.
- **No puede escribir nada.** El entorno de preview no tiene `ACCESS_TEAM_DOMAIN`,
  `ACCESS_AUD` ni `ADMIN_EMAILS`, y `verificarAcceso` falla cerrado cuando faltan. Toda
  escritura (POST, PUT, DELETE) pasa por ahí, así que las tres dan 403. Verificado.
- **El panel no se puede probar ahí.** `/admin` carga la pantalla, pero cada llamada que
  hace vuelve 403. El panel se prueba en la máquina, con `npm run panel`.
- **La URL es pública** para quien tenga el link. No está indexada, pero no está protegida.

Si alguna vez hiciera falta probar el panel contra un preview, **no** se le agregan las
variables de Access a este entorno: eso lo dejaría escribiendo sobre los datos reales de la
dueña. Haría falta primero una base D1 aparte.
