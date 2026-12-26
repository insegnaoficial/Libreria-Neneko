# Revisión estética — sitio público y panel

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
