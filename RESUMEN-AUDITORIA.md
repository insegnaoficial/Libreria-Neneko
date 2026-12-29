# Auditoría de la web y el panel — qué hice mientras no estabas

Todo está en `preview-claude`, nada en `main` todavía. Lo podés mirar en
**https://preview-claude.neneko-2qu.pages.dev/** y me decís si lo paso.

Veinticuatro commits, todos con CI en verde. Los tests pasaron de 343 a **392, cero rojos**.

---

## 1. Qué herramientas busqué y cuáles terminé usando

Busqué lo más serio que hay en GitHub para auditar una web, las leí antes de
usarlas y corrí todo contra el sitio y el panel, en tres anchos (390, 768, 1440)
y en los dos temas.

| Herramienta | Qué mide | Veredicto |
|---|---|---|
| **axe-core 4.14** (Deque) | 105 reglas WCAG 2.2 AA | El estándar de la industria. Lo usé como motor principal |
| **HTML_CodeSniffer** (vía pa11y 10) | WCAG2AA con *otro* criterio | Vale porque cruza: encuentra cosas que axe no, y al revés |
| **Lighthouse 13.9** (Google) | Performance, SEO, Best Practices, Agentic Browsing | Contra producción y contra el preview, celular y escritorio |
| **APCA** (`apca-w3`) | Contraste perceptual, borrador de WCAG 3 | Lo corrí, pero **no actué sobre él**. Explico abajo por qué |
| **Playwright + Chromium** | Medición real en el navegador | Todo lo que verifiqué pasó por acá |
| **IBM Equal Access** | WCAG | **No se pudo usar**: baja su motor de un dominio que la red de esta sesión bloquea |

Una cosa que confirmé buscando: **no existe una herramienta que audite
conformidad con un sistema de diseño propio** — que los colores salgan de tokens,
que el espaciado siga la escala, que ningún componente escriba un literal. Eso lo
escribí yo, porque es justamente la regla que este proyecto tiene documentada.

---

## 2. Lo que encontré y arreglé

Lo ordeno por lo que más importa.

### Dos bugs funcionales — nada que ver con estética

**Enter no guardaba, y el botón Guardar era inerte.** El botón `Guardar` vive en
el pie fijo de la ficha, que está *fuera* del `<form>`. Lo descubrí mirando el
DOM: `document.querySelector('#form #btn-guardar')` daba `null`. El listener de
`submit` era código muerto: nunca se disparaba. Ahora el botón está asociado al
formulario con `form="form"`, así que guarda al tocarlo **y** al apretar Enter en
cualquier campo.

**"Precios guardados" se pintaba de rojo.** La función que muestra los avisos
asume "error" cuando no le pasan el tipo. De siete llamadas, la de precios era la
única que no lo pasaba: el cartel que aparece justo después de guardar bien decía
que todo salió bien, en el mismo rojo que significa "cerrado" y "borrar". Para
alguien que recién está aprendiendo a usar el panel, eso es un susto cada vez.

### El panel desbordaba el celular

Con tres solapas, "Catálogo Completo" no entraba en 390 px y la página se iba
**37 px para afuera**. Ahora envuelven. Y la causa de fondo era otra: `.segmento`
no declaraba su `padding`, así que se quedaba con el del navegador. Es el mismo
patrón que ya está documentado en CLAUDE.md para los colores —*se escribe un
valor suelto no escribiendo ninguno*— pero aplicado al espaciado. Revisé todos
los botones: había cuatro así.

### Seis de catorce paradas de Tab caían adentro del menú cerrado

Esto no lo marcó **ninguna** herramienta, y es el hallazgo del que estoy más
conforme. Para axe el panel del menú está "visible", porque se esconde
corriéndolo con `right:-100%` en vez de ocultarlo. Apareció recorriendo la página
con Tab de verdad y mirando dónde quedaba el foco: el botón de cerrar estaba en
x=2812 con la ventana de 1440.

O sea: alguien que navega con teclado apretaba Tab cuatro veces y caía en seis
controles que no ve, antes de llegar a la página. Ahora el cajón cerrado lleva
`visibility:hidden`, con el retardo justo para no cortar la animación. El
recorrido pasó de 14 paradas a 8, todas visibles.

### La primera pantalla cargaba más rápido

Dos cosas frenaban el dibujado: las fuentes de Google (bloqueantes) y el iframe
del mapa, que se descargaba entero aunque está al final de la página. Las fuentes
ahora cargan sin bloquear y el mapa recién se pide cuando te estás acercando.

**LCP en celular: 2,1 s → 1,3 s. En escritorio: 0,8 s → 0,4 s.**
Verificado que el mapa hace 0 pedidos al cargar y 17 después de bajar.

### Contraste y títulos

- El botón del menú abierto daba **2,05:1**. Pasó a `--brand`.
- La esquina de referencia ("Esquina Billinghurst, a metros de Coronel Díaz") se
  cortaba con puntos suspensivos en celulares de 320 y 360 px. Lo encontré
  barriendo 16 anchos distintos.
- Cinco textos estaban por debajo del piso de 12 px.
- Los títulos saltaban de nivel en Ofertas y Servicios —los dos únicos grupos que
  no se subdividen—, y también en el pie.

### Las dos páginas que nadie había auditado nunca

`404.html` y `privacy.html` estaban escritas **enteras con colores literales, sin
tokens y sin modo oscuro**: de noche eran dos rectángulos blancos en un sitio que
tiene tema oscuro desde el principio. Además el link de WhatsApp de privacidad no
llegaba al contraste mínimo en ninguno de los dos modos, ninguna de las dos tenía
`<main>`, y la lupa del 404 se leía en voz alta como "lupa inclinada a la
izquierda". Las dos pasaron al sistema.

Y de paso: **la política de privacidad decía que no se recopila nada** y no
mencionaba el contador de clics de WhatsApp. Ahora lo explica — que es un número
y nada más, que no guarda quién ni cuándo ni desde dónde.

### Un dato falso que había puesto yo

Le había puesto `width="900" height="900"` a las fotos para callar un aviso de
Lighthouse. Medido contra el catálogo real: **son de 800×800**, y el panel achica
al lado largo, así que una foto apaisada queda en 900×675. El atributo no era
cierto de ningún archivo, y no compraba nada: el hueco ya lo reservaba el
contenedor, por eso el CLS siempre midió 0. Lo saqué.

---

## 3. Lo que verifiqué y estaba bien

No todo lo que miré estaba roto. Esto lo probé y **no hice falta tocar nada**:

- **Texto al 200% y zoom al 400%** (los dos criterios AA de redimensionado): cero
  desborde horizontal, nada de texto tapado, ni en el sitio ni en el panel.
- **Movimiento reducido**: 101 transiciones pasan a 0 cuando el sistema lo pide.
- **El camino de la foto, de punta a punta, como lo hace la dueña**: subí una foto
  de 4032×3024 y 3,29 MB como la que sale de un celular. Quedó en 900×675 y
  **172 KB**, se guardó y se sirvió. Sin un solo error.
- **Barrido de 16 anchos × 4 pantallas**: ningún desborde, ninguna fila despareja,
  ningún título huérfano.
- **Contraste**: cero elementos por debajo de AA, sitio y panel, claro y oscuro.

---

## 4. Dónde quedó todo

**axe-core: cero violaciones** en 72 corridas — las seis pantallas, por tres
anchos, por dos temas, sitio y panel.

| Lighthouse (preview) | Performance | Accesibilidad | Best Practices | Agentic |
|---|---|---|---|---|
| Celular | 100 | 100 | 100 | **100** (era 67) |
| Escritorio | 100 | 100 | 100 | **100** (era 67) |

El SEO queda en 69 por el `noindex` del preview, que es correcto que esté.

**Sobre cómo medí eso**, porque importa: una sola corrida de Lighthouse en celular
me dio 91, después 96, después 99, sin que cambiara una línea entre medio. El TBT
—lo que bloquea el hilo principal— se movió de 370 ms a 230 ms según qué más
estuviera corriendo en la máquina. Así que la única comparación que vale es
producción y preview una después de la otra, mismo equipo, todo lo demás apagado,
tres vueltas cada una:

| Celular, 3 vueltas | Puntaje | LCP (mediana) | TBT | CLS |
|---|---|---|---|---|
| Producción (lo que está publicado) | 97 / 98 / 98 | 1928 ms | 17 ms | 0 |
| Preview (este trabajo) | **100 / 100 / 100** | **1229 ms** | 32 ms | 0 |

700 ms menos de LCP y perfecto las tres veces. Una de las corridas marcó CLS
0,001; lo medí aparte con un observador de verdad, en las dos, incluyendo después
de scrollear para que carguen las fotos: **cero y cero**. Fue un artefacto de esa
corrida, y no viene de las fotos.

Lo único que sigue apareciendo en HTML_CodeSniffer es un falso positivo ya
documentado: lee los links con `#` como anclas y no sabe que el JS los interpreta
al cargar.

---

## 4bis. Lo más importante que encontré, y fue lo último

Después de dejar el arnés en cero me puse a preguntar otra cosa: no "¿la
página está bien?" sino **"¿los tests se darían cuenta si se rompiera?"**. Para
contestarla hay una sola forma: romper cosas a propósito y ver si el tablero se
queja. Comenté de a una las 58 líneas que conectan los controles del panel y de
la web, corrí las 369 pruebas cada vez y anoté el resultado.

**De 30 cableados del panel, 25 no los notaba nadie.** Se podía borrar el botón
"Nuevo", o Cancelar, o Borrar, o el buscador, o el de la foto, y las 369 pruebas
pasaban en verde con el panel roto. En la web, de 28 oyentes, 20 iguales — y los
otros 8 sólo "pasaban" porque comentarlos rompía la sintaxis, que no es lo mismo
que estar cubierto.

El motivo de fondo: los tests leen el código y verifican que las piezas
**existan**, pero no que estén **conectadas**.

Y tirando de ese hilo apareció lo peor:

> **La lista de pedido por WhatsApp no la cubría ningún test.** index.html tiene
> dos bloques de código y los tests leían sólo el primero. El segundo son 18 KB
> que nunca se cargaron, y adentro está la lista de pedido entera: lo que arma el
> mensaje, lo que decide cuántos productos entran antes de que el link se pase de
> largo, lo que escribe la oferta en el renglón.

O sea, **la única conversión que importa**. Y no es código que se vea roto: si el
renglón pierde la oferta, o el link se pasa y WhatsApp corta el mensaje, no hay
nada que mirar en la página. Se nota en que llegan menos pedidos, o en que llegan
mutilados.

Lo cubrí con ocho tests nuevos, y la solución al problema general no fue escribir
veinticinco tests más —serían igual de frágiles— sino afirmar el invariante, que
se deriva solo del archivo: *un botón existe para que lo aprieten, así que o manda
el formulario o tiene quien lo escuche*. Hoy son dieciséis y están los dieciséis;
si mañana son veinte, el test cubre los veinte sin que nadie lo toque.

Encontré además **tres tests que no guardaban lo que decían guardar**: uno daba
por bueno que la línea estuviera comentada (un `//` no cambia el texto que
buscaba), otro verificaba que las solapas estuvieran declaradas pero no que
alguien las dibujara, y otro comparaba el largo del link contra la constante leída
del mismo archivo, así que subir la constante subía también el test. Los tres
arreglados y verificados en rojo.

### Y la pestaña del navegador estaba en blanco

`logo.png` se borró hace tiempo en "Eliminar todas las referencias al gato", pero
quedaron tres etiquetas apuntándole. Verificado contra producción: **la web no
tiene favicon**, y quien se la guarde en la pantalla de inicio se lleva un icono
genérico. Nadie lo vio porque un favicon que falta no rompe nada: simplemente no
está.

Le puse un `favicon.svg` — la N sobre el turquesa de la marca, que es lo más
neutro que se puede poner sin inventarle una identidad a la librería. **Se
reemplaza cambiando ese archivo solo**, y si tenés un logo de verdad es el momento
de pasármelo. El gato no vuelve: eso se sacó a propósito.

### Qué más probé por el lado del error

Probé a guardar mal a propósito, que es lo que no hace ninguna herramienta. Los
mensajes resultaron **muy buenos** —el de la foto que no se pudo achicar dice
cuánto pesa y por qué importa, el de "no hay internet" aclara que lo escrito no se
perdió, y es cierto, lo verifiqué—. Pero el foco se perdía: al fallar el guardado,
quien usa teclado quedaba tirado al principio del documento. Arreglado.

### El sábado la página mentía sobre el horario

Esto apareció mirando una captura, no corriendo una herramienta. La maqueta del
chat del hero tenía la respuesta escrita a mano: *"Hoy abrimos de 11:30 a 20:30"*.
Es cierto de lunes a viernes nada más. **El sábado el local cierra 15:30 y el
domingo no abre**, así que dos días de siete la página le decía al cliente que
abría cinco horas más de lo que abre — y se lo decía justo al lado del cartel de
"abierto ahora", que dice lo contrario. Alguien podía caer un sábado a las siete
de la tarde a un local cerrado.

El test de "ninguna hora escrita contradice a `HORARIOS`" no lo agarraba, y tenía
razón: 11:30 y 20:30 **son** horas de HORARIOS. La contradicción no estaba en los
números, estaba en el "hoy". Ahora esa respuesta sale de HORARIOS como todo lo
demás, y el test nuevo recorre los siete días en vez de mirar el archivo.

### Y después me fui al servidor, que no había tocado

Mismo barrido sobre `functions/`: comenté de a una las 85 guardas y retornos y
corrí las pruebas cada vez. **El servidor está bastante mejor que el navegador —65
de 85 se notan—**, pero entre las veinte que no había cosas que importan:

- **Las tres puertas del PUT.** Es el único camino que pisa datos que ya existen.
  Las del POST estaban cubiertas; las de editar, no. Si una se cae, un cuerpo
  inválido no rebota: pasa de largo y escribe.
- **El `nbf` del token.** Dice desde cuándo vale una credencial. Sin esa guarda,
  **un token emitido para mañana entraba hoy**. Es de las pocas que quedaban sin
  red y que son de seguridad, no de forma.

De las otras, la mayoría son ramas que no cambian nada si se sacan o textos de
error de caminos que ya rebotan por otro lado.

Aparte: **seis de los siete bloques de JSON-LD no los miraba nadie**. Una coma de
más en cualquiera no rompe nada visible —la página se ve igual, son datos y no
código— y Google descarta el bloque en silencio. Y agregué `nosniff` a las fotos y
a todo lo que sirve Pages, verificado corriendo y no leyendo, porque ese archivo
ya mordió antes.

---

## 5. Una decisión que tomé y quiero que sepas

Corrí **APCA**, el modelo de contraste del borrador de WCAG 3, y marca 128
elementos — incluido el botón principal del panel. **No toqué nada por eso**, a
propósito: CLAUDE.md dice que las auditorías se hacen *contra* el sistema de
diseño que ya está escrito, nunca proponiendo uno nuevo. APCA es un borrador, no
es norma, y hacerle caso significaría rehacer la paleta entera — la misma paleta
que ya cumple AA medida tres veces y que costó arreglar. Te lo dejo dicho por si
algún día querés ir por ahí, pero es una decisión tuya, no mía.

---

## 6. Lo que sigue necesitando algo tuyo

1. **Los precios de fotocopia e impresión** siguen siendo de mentira ($100 y
   $300). Si no los tenés a mano, los cambio por "Consultar" en cinco minutos.
2. **Borrar el token de Cloudflare** que pasaste por el chat.
3. **Apagar GitHub Pages** (Settings → Pages → Source: None).
4. **El catálogo de la dueña**: la mayoría de los productos se llaman "1", "2",
   "3" y no tienen precio.
5. **Si tenés un logo de la librería**, pasámelo: el favicon que puse es un
   monograma provisorio.
6. Decidirme si paso estos veinticuatro commits a `main`.

(El `lastmod` viejo del sitemap ya lo arreglé.)
