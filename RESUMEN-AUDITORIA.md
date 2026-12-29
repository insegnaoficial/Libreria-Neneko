# Auditoría de la web y el panel — qué hice mientras no estabas

Todo está en `preview-claude`, nada en `main` todavía. Lo podés mirar en
**https://preview-claude.neneko-2qu.pages.dev/** y me decís si lo paso.

Ocho commits, todos con CI en verde. Los tests pasaron de 343 a **368, cero rojos**.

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
| Celular | 99 | 100 | 100 | **100** (era 67) |
| Escritorio | 100 | 97* | 100 | **100** (era 67) |

\* Ese 97 es un falso positivo que rastreé: Lighthouse mide el texto del hero
**mientras se está apareciendo**, a mitad del fundido. Quieto da 5,65:1. El SEO
en 69 es el `noindex` del preview, que es correcto que esté.

Lo único que sigue apareciendo en HTML_CodeSniffer es un falso positivo ya
documentado: lee los links con `#` como anclas y no sabe que el JS los interpreta
al cargar.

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
5. `src/sitemap.xml` tiene un `lastmod` viejo.
6. Decidirme si paso estos ocho commits a `main`.
