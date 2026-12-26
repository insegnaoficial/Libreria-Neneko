# Revisión estética — sitio público y panel

Mirado en celular (390px) y computadora (1440px), en modo claro y oscuro. El sitio, desde
producción; el panel, desde el runtime local. Todo está juzgado contra el sistema de diseño
que ya define el `CLAUDE.md` — no propongo uno nuevo.

Esto es un diagnóstico. No toqué nada todavía.

---

## Sitio público

### Graves

**1. El footer del celular perdió el número de WhatsApp.**
En computadora el footer está completo y bien: marca, descriptor, Navegación con cuatro links,
Contacto con `+54 9 11 6169-1209` y la dirección, y una barra inferior con el NAP y el horario.
En el celular queda únicamente: tres links, "Peña 3102, CABA" y "Privacidad".

`.footer-brand` y `.footer-bottom` están en `display:none` por debajo del breakpoint. Con ellos
se van el teléfono, la línea de NAP y la del horario — justamente la que el `CLAUDE.md` describe
como una de las tres que se arman desde `HORARIOS`.

El sitio tiene una sola conversión, que es que escriban por WhatsApp, y el número no está en el
pie de página del dispositivo por donde llega la mayoría. Va contra la regla de mobile-first y
contra la consistencia NAP.

**2. Esa última fila del footer móvil además está desalineada.**
"Peña 3102, CABA" ocupa de x 83 a 202 y "Privacidad" de 241 a 319: ni centradas como par ni
pegadas a los bordes. El "·" que las separa queda colgando en el medio y el pin aparece encima
del texto en vez de al lado. No se lee como una decisión, se lee como un error.

**3. Los párrafos largos están centrados.**
"Quiénes somos" son trece líneas de prosa centrada. Las reseñas, cinco líneas centradas. El
extracto del blog, otras dos. Centrar texto corrido obliga al ojo a buscar dónde arranca cada
línea; funciona para una frase, no para un párrafo. Es lo que más le baja la legibilidad al
sitio y afecta a tres secciones a la vez.

### Medios

**4. Dos acordeones con dos iconografías distintas.**
El FAQ abre con triángulos rellenos (▲ ▼) y el blog con chevrons SVG (⌄). El resto del sitio
usa iconos de línea. El triángulo parece un `<details>` que quedó sin estilar.

**5. Las flechas del FAQ bailan de posición.**
En "¿Hacen fotocopias e impresiones?" la flecha queda pegada al texto; en las demás preguntas
queda contra el borde derecho. Falta que el texto tome el ancho disponible y la flecha quede
fija.

**6. El blog está escrito en español neutro, no rioplatense.**
"Técnicas de apuntes efectivas: escribe menos, aprende más". El `CLAUDE.md` pide voseo en todo
el contenido de cara al usuario: sería "escribí menos, aprendé más". Está incumplido en un
título visible.

**7. Las notas del blog son de septiembre de 2026** — tres meses atrás. Y el contenido es
genérico de papelería; no habla del local, del barrio ni de nada que solo Neneko pueda contar.

**8. Las tarjetas del blog casi no se despegan del fondo.**
Son `--surface-inv-2` sobre `--surface-inv`. La diferencia entre las dos superficies es tan
chica que se leen como manchas, no como tarjetas.

**9. Hay tres CTAs de WhatsApp en una misma pantalla.**
El flotante, el del cierre de productos ("Preguntar por WhatsApp") y el del cierre del FAQ
("Escribinos por WhatsApp"). El `CLAUDE.md` pide un solo CTA principal por sección.

**10. "4,4 · 97 reseñas en Google" aparece tres veces**: en el hero, en el bloque de reseñas y,
de nuevo, en el crédito de cada tarjeta ("· RESEÑA EN GOOGLE").

**11. Las tarjetas de producto desalinean el precio cuando el nombre ocupa dos líneas.**
"2x1 Cuaderno A4 Rayado" rompe en dos y "25% off Carpeta N°3" no, así que en esa fila el precio
y el botón de la izquierda quedan más abajo que los de la derecha.

**12. Los precios tienen formato mezclado en la misma grilla**: "$ 100 c/u", "$ 300 c/u" y
"$ 600 c/u" conviven con "$ 1.200" y "$ 2.000" sin "c/u".

### Menores

**13.** Viuda en el hero: "Fotocopias · Anillados · Útiles · Plastificado" corta dejando
"Plastificado" solo y centrado en su propia línea.

**14.** Tres líneas seguidas de IBM Plex Mono en el hero (dirección, servicios, estado) antes de
que aparezca el primer texto en sans. Mucho peso de monoespaciado arriba de todo.

**15.** "Ver todo" quedó débil: después de acortarlo es un pill gris chico y centrado, sin
jerarquía, flotando entre dos grupos.

**16.** El carrusel de reseñas no avisa que se desliza. No hay puntos ni flechas: la única pista
es que la tarjeta siguiente queda cortada.

**17.** El crédito de cada reseña ocupa tres líneas en mono mayúsculas centrado
("FLORENCIA FERNÁNDEZ MADERO · RESEÑA EN GOOGLE"). Es mucho peso para una firma.

**18.** Las fotos de producto no tienen criterio común de encuadre ni de escala: la resma sale
chica y centrada, el anillado cortado al borde, la cartuchera a sangre. Es lo que más abarata la
grilla, y se arregla sacando las fotos parejas, no con CSS.

**19.** El "Cerrado" del hero usa un rojo que no figura entre los tokens documentados.

---

## Panel

### Graves

**20. En modo oscuro la selección de los filtros se invierte.**
El filtro elegido ("Todos") mide **1,21:1** contra el fondo, y un filtro **no** elegido tiene su
borde a **1,81:1**. O sea: el seleccionado se ve *menos* que los que no lo están. En modo claro
el mismo chip mide 10,77:1 y se entiende perfecto.

Es exactamente el tipo de falla que el `CLAUDE.md` dice que rompió el modo oscuro tres veces
seguidas: un valor pensado para el modo claro que de noche no significa nada.

### Medios

**21. Doble anillo de foco en los campos.**
Se ven a la vez el outline de 2px con 3px de separación y el borde turquesa del `:focus`. Son
dos señales para la misma cosa y juntas se leen como un borde doble mal hecho. Lo introduje yo
al sacar el `outline:none`; hay que quedarse con una de las dos.

**22. Dos lenguajes de selección en la misma pantalla.**
El segmento Resumen/Productos marca lo elegido con blanco y sombra; los filtros de abajo, con
navy sólido. Son dos vocabularios distintos para "esto es lo que está activo", a quince píxeles
de distancia.

**23. Los filtros y las acciones se ven iguales.**
"Todos / En la página / Sin mostrar" filtran la lista. "Cambiar el orden / Actualizar precios"
hacen algo. Tienen exactamente el mismo pill y están pegados en la fila de abajo. Para una
usuaria a la que le cuesta esto, es un tropiezo garantizado.

**24. Las iniciales del avatar toman las comillas.**
`Témperas "Alba" x12` genera un círculo que dice `T"`.

### Menores

**25.** "Foto" rompe el patrón de los labels. Los demás preguntan ("¿Qué es?", "¿Cuánto sale?",
"¿En qué grupo va?", "¿Y en qué subgrupo?") y ese dice "Foto" a secas.

**26.** La barra de la ficha queda renga: "Cancelar" a la izquierda, "Editar" al centro y nada a
la derecha.

**27.** El título del grupo pesa como el h1 de una página entera ("Arte y manualidades" enorme)
cuando justo arriba ya está la miga "‹ Novedades".

**28.** "Ver mi página ↗" queda suelto entre el botón de agregar y los filtros, sin pertenecer a
ninguno de los dos bloques.

**29.** Los puntos de color del Resumen no están en el sistema documentado (verde, gris,
marrón), y la semántica no cierra: "Sin precio: 0" lleva punto verde y "Sin foto: 8" lleva
marrón, pero nada explica la escala.

---

## Cosas que parecían defectos y no lo son

Las verifiqué para no hacerte perder tiempo:

- **El subrayado bajo la "Q"** de "Quiénes somos" y de "Qué tan completo está" es la cola de la
  "Q" de Bricolage Grotesque. No hay `::before`, `::after` ni `text-decoration`.
- **El "$ 3.000" gris** del campo de precio es el placeholder; ese producto de ejemplo no tiene
  precio cargado. El valor sí se carga cuando existe.
- **El navbar y el CTA flotante apareciendo en medio de una sección** en algunas capturas es un
  artefacto de fotografiar el elemento entero, no un solapamiento real.
