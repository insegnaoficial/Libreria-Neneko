# Revisión estética — sitio público y panel

> **Segunda pasada.** La primera revisión se hizo mal y conviene decir por qué, porque el
> error se puede repetir: se miraron **recortes de elementos sueltos** en vez de pantallas
> completas, y con la **base de ejemplo de 9 productos** en vez de una del tamaño de la real
> (40 en 4 grupos y 15 subgrupos, 32 sin precio). Con una pantalla casi vacía no se puede
> juzgar densidad ni equilibrio, y un recorte muestra si un color contrasta pero esconde la
> proporción entre las partes. Además se midió lo fácil de medir —contrastes, desfases en
> píxeles— y ni una vez el espaciado contra la escala de 4 px que este repo exige.
>
> Para la segunda pasada se generó una base local con la forma del catálogo real y se
> miraron las pantallas enteras. Lo que apareció está en "Proporción y distribución".

## Proporción y distribución (segunda pasada)

| Qué pasaba | Cómo quedó |
|---|---|
| **Dos componentes distintos compartían el nombre `.fila-precio`**: el renglón de la pantalla de precios y la etiqueta del precio dentro de cada fila del listado. Las reglas del primero (`min-height:56px`, `padding`, `display:flex`) le caían encima al segundo | El renglón de edición pasa a `.fila-precio-edicion`. Toda fila con precio bajó de **106 a 72 px**, el `.fila-sub` volvió de 56 a sus 21 px de una línea, y el nombre y el precio dejaron de estar separados por 35 px de nada. También le devuelve el respiro de abajo a la tarjeta del grupo, que el `:has()` le estaba sacando |
| **Los dos botones de acción se partían en dos renglones**, cada uno como una caja suelta. Esto lo rompí yo al ponerles íconos: con padding `--s4` suman 174+180+12 = **366 px** y el renglón de un celular de 390 mide **358** | Padding `--s3`: suman 350 y entran los dos. De 390 para arriba van en una fila; en 320 y 360, donde no entran ni así, se estiran a ancho completo y se leen como una pila hecha a propósito |
| **Ritmo vertical plano**: los huecos eran 16, 16, 0, 16, 12, 24, 16. Con casi todo en 16 px nada se agrupaba — lo relacionado se separaba igual que lo que no | 12 adentro de cada bloque y **32 entre bloques**. "Agregar un producto" y "Ver mi página" son un bloque; los filtros y las dos acciones son otro, apoyado 12 px sobre la lista que gobierna |
| **Los filtros contaban toda la sección**: parada en un grupo de 4 productos las chapas decían 8 | Cuentan el grupo donde estás. Se acota antes de filtrar y no con `porCategoria`, que ya aplica el filtro: contar sobre lo filtrado haría que "Todos" mostrara lo que deja pasar el chip activo |
| El precio sobre una fila resaltada daba **4,41:1**, abajo de AA por nueve centésimas, porque el resalte usaba `--surface-2` | El resalte es un lavado del color del texto sobre la superficie. El precio pasa a 5,0 resaltado y sigue en 5,23 en reposo. Y `--surface-2` recupera su significado de "bloque hundido" en vez de gastarse en un estado pasajero |

**10 tests nuevos y uno reforzado**, cada uno verificado reintroduciendo su bug. 265 pasando. Contraste: cero
por debajo de AA en las nueve pantallas del panel y los dos modos, y en el sitio público. Sin
desborde horizontal de 320 a 1440 recorriendo todas las pantallas.

### Recorriendo el resto de las pantallas

Con el catálogo grande, mirando cada pantalla y no sólo la primera:

| Qué pasaba | Cómo quedó |
|---|---|
| **El nombre de lo despublicado iba con `opacity:.5`**, que lo tiraba de 12,63:1 a **2,85:1** en modo claro y 4,48 en oscuro. No es un rincón: son los 54 productos sin terminar, el filtro "Sin mostrar" entero. Un texto a 2,85:1 no está atenuado, está ilegible | Se apaga con `--text-3`, que tiene el contraste medido en los dos modos. Y no hacía falta apagarlo tanto: la chapa "NO SE VE" que va al lado ya dice el estado con palabras, a 5,9:1 |
| **El número de cada chapa de filtro iba con `opacity:.7`**: 2,74:1 de día, 4,17 de noche. Aparecía en casi todas las pantallas, porque los filtros están en todas | El peso de la tipografía lo pone en segundo plano sin tocar el contraste |
| **En la pantalla de precios se cortaban 5 de 16 nombres** — "Lápices Color Faber-Caste…", "Pincel Pelo Pony Chato Pl…" — porque piden entre 201 y 231 px y la columna da 190. Poniendo precios, el nombre es lo único que identifica la fila | Envuelve en dos renglones. Las filas pasaron de 60 a 61–62 px: casi no cuesta |

El patrón detrás de los dos primeros es el mismo y vale anotarlo: **la opacidad atenúa sin
pedirle permiso al contraste.** El componente declara un token con contraste verificado y
después lo baja por un costado, así que el sistema de tokens deja de garantizar nada — la
misma clase de agujero que tenía parchear el modo oscuro componente por componente. Hay un
test que ahora lo prohíbe en todo el panel, salvo en controles deshabilitados, que WCAG
exceptúa.

Y un agujero en cómo yo verificaba: **mi barrido de contraste leía el alpha del `color`
pero ignoraba el `opacity` del elemento**, así que medía a fuerza completa un texto que en
pantalla estaba mucho más flojo. Corregido, y ahora recorre las nueve pantallas en los dos
modos en vez de quedarse en la primera: 18 combinaciones, cero por debajo de AA.

### El tutorial y la pantalla de Ayuda

Punto ciego mío: **en cada prueba automática puse la marca `neneko-tutorial-visto` para
saltearlo**, así que nunca lo había mirado — y es lo primero que ve la dueña. El botón de
Ayuda, además, no abre una pantalla aparte: **vuelve a abrir el mismo tutorial.**

Lo único que había para arreglar: **el último paso ofrecía "Cerrar" y "Listo"**, uno al lado
del otro. Los dos llaman al mismo cierre (`siguiente` en el último paso se pasa de
`PASOS.length` y cae en `cerrarTutorial`). Dos salidas con palabras distintas y ninguna pista
de en qué se diferencian, en la última pantalla de algo hecho para quien recién aprende el
panel. "Salir" es para abandonar por la mitad; en el último paso no hay nada que abandonar,
así que ahora no va.

Eso rompió un test que ya existía —"se puede salir del tutorial en cualquier paso"— y estuvo
bien que lo rompiera: afirmaba el mecanismo (que el botón `salir` estuviera siempre) en vez
del invariante que al autor le importaba, que es *"es un tutorial, no una trampa"*. Reescrito
para afirmar la salida y no el botón, quedó **más fuerte**: ahora cacha la doble salida, la
trampa original, y que "Listo" deje de cerrar.

Todo lo demás del tutorial resultó estar bien resuelto:

- **Arranca solo la primera vez** y sólo si hay productos cargados.
- **El foco nunca queda tapado por la tarjeta**, en los nueve pasos, ni en celular ni en
  escritorio, donde la tarjeta además queda siempre entera en pantalla.
- **Los pasos que piden tocar algo no muestran "Siguiente"**: avanzan con el toque de verdad.
- **Contraste dentro de la tarjeta**: de 5,07:1 a 12,63:1 en claro y de 5,2 a 13,94 en
  oscuro. El fondo apagado detrás del velo es intencional y WCAG no lo exige.
- **Se puede abrir desde Resumen, desde adentro de un grupo, desde el catálogo y desde la
  pantalla de precios**, y siempre arranca del paso 1 sin romperse.
- Con la ficha de un producto abierta el botón de Ayuda queda tapado por la hoja modal
  (z-index 40). Es lo correcto: se cierra la ficha y el botón vuelve.
- El texto final dice "tocá Ayuda arriba a la derecha", y ahí está el botón.

### El panel en escritorio

Acá estaba el problema más grande de todos, y lo que lo tapaba es que yo venía midiendo
desborde horizontal y contraste a 1440, que daban bien, sin mirar nunca las proporciones.

**Cada fila era la fila del celular estirada a un metro.** El contenido topaba en 1100 px, así
que el nombre quedaba pegado a la izquierda y el chevron a la derecha del todo, con **744 px
de nada en el medio** — diez veces el alto de la fila, dieciséis veces seguidas. El precio no
llena ese hueco: va *debajo* del nombre, con lo cual todo el contenido vive en los primeros
150 px de una fila de 1036.

El tope de 1100 no era un descuido: el comentario del autor explica que es *"para que la
línea de texto no se vuelva ilegible en un monitor grande"*. Ese es el criterio correcto —
**para prosa**. Esta pantalla casi no tiene prosa.

Y el número no había que inventarlo: **la ficha ya usaba 720 px** en escritorio. El mismo
producto, listado y abierto, estaba en dos columnas distintas. Ahora los dos usan 720, el
hueco bajó de 744 a 364 px, y "Ayuda" quedó alineada al píxel con el borde de las filas.

| ancho de columna | fila | hueco entre el nombre y el chevron |
|---|---|---|
| 1100 (antes) | 1036 | **744 px** — 10,3 veces el alto de la fila |
| 860 | 796 | 504 px |
| **720 (ahora)** | 656 | **364 px** — 5,1 veces |

Al angostar la columna rompí algo en el Resumen y lo arreglé en el mismo movimiento: las
cuatro cifras pedían 728 px con `minmax(170px)` y pasaron a caer **3 + 1**, con la cuarta
sola en su renglón. Con `minmax(150px)` entran las cuatro en 152 px cada una, y la etiqueta
más larga sigue sin partirse. Abajo de 1100 no cambia nada.

**Lo que dejé como está, a propósito:** en un monitor de 1920 la columna queda a la
izquierda con la mitad derecha vacía. El autor ancló el contenido a la barra lateral
deliberadamente, los breakpoints documentados llegan hasta 1440, y la dueña trabaja casi
siempre desde el celular. Centrar la columna en pantallas muy anchas sería agregar un
breakpoint que el sistema no tiene, para un caso que ella probablemente no vea.

Y un error de medición mío que vale anotar, porque es el mismo de siempre: la primera vez
medí el hueco contra `.fila-titulo` y me dio 12 px en los tres anchos que probé. El título es
`flex:1`, así que **la caja siempre llega hasta el chevron** — estaba midiendo el elemento,
no el texto. Con un `Range` sobre el contenido salieron los números de arriba.

### Lo que se miró y está bien

- **La navegación no duplica nada.** La miga muestra la *sección* y el título el *grupo*.
  Parecen repetirse sólo en el grupo que se llama igual que su sección ("Novedades" adentro
  de "Novedades"); con "Ofertas" se ve que funciona. Es cómo están nombrados los grupos, no
  un defecto. Si molesta, se renombra el grupo desde el panel.
- **El aviso "Modo de prueba" no existe en producción.** Ocupa 110 px en la pantalla local y
  llegué a contarlo como andamiaje: sin él el contenido empieza en y=493, no en 603.
- **El anillo de foco es uno solo**: el turquesa del `outline` más el borde gris. Lo que en
  una captura al doble de escala parecía un segundo anillo turquesa es el borde.
- **El título grande tiene 85 px de bloque con 40 de padding**, parejo en todas las
  pantallas. Es el patrón de título grande, no un desbalance.
- **En escritorio las filas miden 1036 px** con el contenedor ya topado en 1100. Es el patrón
  normal de una lista; no se tocó.
- **La pantalla de precios sobrevivió el renombrado de clase**: 16 renglones, nombre e
  input en línea, y la barra pegajosa de Guardar deja libre el último input por 32 px.
- **La fila de chapas scrollea**, no está recortada: con tres filtros mide 434 px en 390 y
  vuelve al inicio sin problema.
- **El modo ordenar ya envolvía los nombres en dos renglones**, y las flechas de los
  extremos aparecen deshabilitadas.
- **La búsqueda anda** y muestra el grupo como subtítulo; sin resultados dice "No encontré
  nada. Probá con otra palabra."
- **Al agregar un producto desde adentro de un grupo, el grupo viene preseleccionado.**
- **El sitio público quedó bien con datos reales**: tarjetas parejas, nombre, precio y botón
  apretados, el CTA flotante siempre a un tap.


Mirado en celular (320–430px) y computadora (1440px), en modo claro y oscuro, contra el
sistema de diseño que define el `CLAUDE.md`.

**Estado: resuelto todo lo que era defecto.** Lo que queda abierto depende de la dueña o es
una decisión que se tomó a propósito. Abajo está el detalle, incluido lo que anoté como
defecto y después, al medirlo, resultó no serlo.

---

## Arreglado

### Sitio

| # | Qué pasaba | Cómo quedó |
|---|---|---|
| 1 | El ícono del Contacto del pie caía un renglón arriba de su texto, **en todos los anchos** | La causa no era el pie: la regla de área de tap para links sueltos en prosa (`a[href*="wa.me"]`, `a[href*="maps"]`) tiene especificidad (0,2,1) y le ganaba al (0,1,1) de `.footer-col-contacto a`, cambiándole el display a `inline-block`; adentro de un inline-block el `.fc-texto`, que es `display:flex`, se va al renglón siguiente. Se excluyen con `.fc-enlace`. Arregló también el modo ancho |
| 2 | El horario no existía en el pie del celular | `.footer-bottom` entero estaba en `display:none`. Vuelve el horario, que es una de las tres salidas que el `CLAUDE.md` le pide a `HORARIOS`. La línea de NAP sigue oculta: repetiría la dirección que está justo arriba |
| 3 | Trece renglones de prosa centrada en Quiénes somos, cinco en las reseñas, dos en el blog | A la izquierda, que es como ya iban en modo ancho. Títulos y antetítulos siguen centrados |
| 4 | Dos acordeones con dos iconografías: el FAQ con el carácter ▼ y el blog con un chevron SVG | Los seis del FAQ usan el mismo trazo que el blog, y un test verifica que sigan siendo el mismo |
| 5 | Las tarjetas del blog no se despegaban de su banda (1,24:1 en claro, 1,28:1 en oscuro) | El canto lo dibuja el borde, que pasa al fuerte: 3,81 y 3,94 |
| 6 | El título de la segunda nota en español neutro: "escribe menos, aprende más" | "escribí menos, aprendé más". El cuerpo ya voseaba |
| 7 | Typo en el FAQ: "¿Hay algo que no encontras?" | Con tilde |
| 8 | La línea de servicios del hero dejaba "Plastificado" solo | Espacios duros atan cada "·" a la palabra de antes, así el corte cae después del separador. Medido en 320, 360, 390 y 430 |
| 9 | Las firmas de las reseñas repetían "· reseña en Google" en tres renglones | Queda sólo el nombre. El bloque de arriba y el hero ya lo dicen |

### Panel

| # | Qué pasaba | Cómo quedó |
|---|---|---|
| 10 | **De noche la selección se leía al revés**: el filtro elegido medía 1,21:1 contra el fondo y el borde de uno NO elegido llegaba a 1,81:1 | Se marca con `--brand`, que tiene par en los dos modos. Teñido al 8%, no 12%, porque con 12 el texto daba 4,46:1, a cuatro centésimas de AA. Queda 4,72:1 en claro y 6,9:1 en oscuro |
| 11 | Filtrar y ejecutar se veían igual: cinco pastillas idénticas en dos filas, dos de ellas acciones | Las acciones pasan a rectángulo redondeado con ícono. El texto va en un span, porque el JS escribía sobre el botón entero y le borraba el ícono en el primer toque |
| 12 | Doble anillo de foco: el anillo del `:root` más el recoloreo del borde | Con el anillo puesto, el borde vuelve al de reposo. (Lo había introducido yo al sacar el `outline:none`) |
| 13 | `Témperas "Alba" x12` daba un círculo que decía `T"` | Toma la primera letra o número de cada palabra y saltea las que son sólo puntuación |
| 14 | El rótulo de la foto decía "Foto" y los otros cuatro campos preguntan | "¿Tenés una foto?" |
| 15 | "Ver mi página" quedaba centrado y solo entre dos bloques alineados a la izquierda | A la izquierda, en la misma columna |

**14 tests nuevos**, cada uno verificado reintroduciendo su bug y viéndolo dar rojo.
256 pasando, 0 fallando. Contraste: cero elementos por debajo de AA en las dos superficies
y los dos modos, compuesto por alpha.

---

## Lo que anoté y no era un defecto

Lo verifiqué midiendo, para que no se vuelva a revisar:

- **Las flechas del FAQ no bailan.** Las seis terminan exactamente en 349px. Lo que cambia
  es el hueco entre el texto y la flecha, según el largo de la pregunta, y eso engaña al ojo.
- **Las tarjetas de producto no desalinean el precio.** Con un nombre de dos líneas (35px
  contra 18px) el desfase del precio y del botón es 0px en todas las filas.
- **La barra de la ficha no está renga.** "Editar" cae en 199 y el centro de la barra en 195.
- **El rojo de "Cerrado" y los puntos del Resumen no son colores literales**: son `--ok`,
  `--closed` y `--aviso`, con par en los dos modos. El panel no tiene un solo color literal
  fuera de `:root`. Lo que faltaba era documentarlos, y ya están en el `CLAUDE.md`.
- **El título grande del grupo no sobra**: es el patrón de título grande que el panel usa
  parejo en todas las pantallas, "Resumen" incluida.
- **El subrayado bajo la "Q"** de "Quiénes somos" es la cola de la Q de Bricolage Grotesque.
  No hay `::before`, `::after` ni `text-decoration`.
- **El "$ 3.000" gris** del campo de precio es el placeholder; ese producto de ejemplo no
  tiene precio cargado.

---

## Decisiones tomadas a propósito

- **Los dos CTAs de WhatsApp de sección se quedan.** Mandan mensajes distintos ("estoy
  buscando un producto" y "tengo una pregunta"), así que no son redundantes en función,
  sólo en apariencia. El sitio tiene una sola conversión y no vale la pena debilitarla por
  prolijidad visual.
- **El número de WhatsApp sigue sin aparecer en el pie del celular.** Es una decisión que ya
  estaba documentada en el código: el CTA flotante lo tiene siempre a un tap. Lo que faltaba
  ahí era el horario, y eso sí se repuso.
- **El carrusel de reseñas no lleva puntos ni flechas.** La tarjeta siguiente asomando
  cortada es la convención de deslizamiento en celular, y ya está.

---

## Queda para vos

Nada de esto lo puedo resolver yo: es contenido del negocio.

1. **Las fotos de los productos no tienen criterio común** de encuadre ni de escala: la resma
   sale chica y centrada, el anillado cortado al borde, la cartuchera a sangre. Es lo que más
   abarata la grilla, y se arregla sacando las fotos parejas, no con CSS.
2. **Los precios tienen formato mezclado**: "$ 100 c/u", "$ 300 c/u" y "$ 600 c/u" conviven
   con "$ 1.200" y "$ 2.000" sin "c/u", en la misma grilla.
3. **Las notas del blog son de septiembre de 2026** y el contenido es genérico de papelería:
   no habla del local, del barrio ni de nada que sólo Neneko pueda contar.
4. **"3x2 Block de Notas" está en el subgrupo "Pinturas".**
5. **54 productos sin terminar** bajo "Sin mostrar", con nombres de relleno (`1`, `2`, `3`),
   y 24 de los 40 que se ven no tienen foto.
