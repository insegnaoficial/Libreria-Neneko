# Entregar el sitio a la cuenta del cliente

Este repo es el **banco de pruebas**. Se monta en una cuenta de Cloudflare propia, se prueba
con datos de mentira, y cuando está aprobado se monta **de cero** en la cuenta del cliente.

Este documento es el procedimiento de esa entrega. Está escrito con anticipación a propósito:
el día que haga falta, lo que se olvida es siempre lo mismo.

---

## Lo que se muda solo y lo que no

El repositorio se transfiere en cinco clics y se lleva todo: historial, ramas, issues, y un
redirect desde la dirección vieja.

**Lo que vive en Cloudflare no se transfiere.** Son cuatro cosas, y hay que crearlas de nuevo:

| Recurso | Qué pasa si se olvida |
|---|---|
| Base **D1** | La API devuelve error y el sitio muestra los productos de ejemplo del HTML |
| Proyecto de **Pages** | No hay sitio |
| Aplicación de **Access** (sobre `/admin`, sin `.html`) | El panel queda abierto a cualquiera que sepa la dirección |
| **Variables de entorno** (`ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`) | El Worker rechaza toda escritura, y el panel no guarda nada |

El tercero es el único que falla en silencio: el sitio anda igual, el panel anda igual, y
nadie se entera hasta que entra alguien que no tenía que entrar.

---

## Por qué el código no hay que tocarlo

El repo no sabe en qué cuenta vive, y eso está sostenido por tests (`test/entrega.test.mjs`):

- El dominio del equipo de Access y el AUD de la aplicación entran por **variables de
  entorno**, no por el código.
- No hay ningún `database_id` ni id de cuenta commiteado. `wrangler.toml` está en
  `.gitignore` justamente porque lleva uno.
- La dirección pública del sitio está en un solo lugar conceptual y se cambia con
  `tools/cambiar-dominio.mjs`.

O sea: **el mismo código corre en las dos cuentas sin cambiar una línea.** Lo único que se
rehace es la infraestructura.

---

## El orden

### 1. Antes de tocar nada

- [ ] Confirmar que el demo está aprobado y que no quedan cambios pendientes de pushear.
- [ ] Confirmar que **el dominio está comprado y a nombre del cliente**. Es lo único de todo
      esto que no se puede reconstruir; si queda a nombre del proveedor, el día que la
      relación termine se convierte en un problema.

### 2. Montar la infraestructura en la cuenta del cliente

Seguir [`cloudflare-setup.md`](./cloudflare-setup.md) completo, desde cero, en la cuenta
nueva. No reutilizar nada del demo.

Al llegar a Access, usar **el mail de la dueña**, no el del proveedor.

### 3. Cargar los productos

El demo ya tiene el catálogo real, así que los productos se copian **de la base del demo a
la base nueva**, no de la planilla:

```bash
npx wrangler d1 export neneko --remote --output=respaldo.sql      # desde la cuenta del demo
npx wrangler d1 execute neneko --remote --file=respaldo.sql       # en la cuenta de la dueña
```

El export arrastra las fotos, que viven en la misma base (tabla `imagenes`).

**No volver a importar la planilla de Google.** Está jubilada: quedó con las erratas que ya
se corrigieron en la base, con filas sin terminar que están ocultas, y con las fotos
apuntando a un hosting de afuera en vez de a `/img/`. Reimportarla revierte las tres cosas.
Por eso la herramienta que la leía se borró del repo.

### 4. Cambiar la dirección del sitio

Una sola vez, al dominio definitivo:

```bash
node tools/cambiar-dominio.mjs https://eldominio.com.ar/
npm test
```

Revisar el diff antes de commitear. El test de dominio verifica que el canonical, los `og:*`,
el JSON-LD, el sitemap, el `robots.txt` y el `llms.txt` queden todos de acuerdo.

### 5. Verificar antes de anunciar

- [ ] `GET /api/productos` devuelve el catálogo real, no una lista vacía.
- [ ] Un `POST` a `/api/productos` **sin credencial devuelve 403**. Si devuelve 201, parar
      todo: las variables del paso 2 no llegaron y cualquiera puede escribir el catálogo.
- [ ] `/admin` pide identificarse con Access.
- [ ] Desde una ventana privada con otro mail, Access **rechaza**.
- [ ] La dueña entra al panel desde su teléfono, agrega un producto de prueba y lo borra.
- [ ] El sitio muestra los precios correctos.

El segundo y el cuarto son los que importan: son los únicos que fallan sin hacer ruido.

### 6. Transferir el repositorio

Recién ahora, con todo funcionando:

1. Settings → Danger Zone → **Transfer** → cuenta del cliente.
2. Aceptar desde esa cuenta.
3. Reconectar el proyecto de Pages al repositorio en su ubicación nueva.
4. `git remote set-url origin <url nueva>` en las copias locales.

### 7. Apagar el demo

- [ ] Borrar el proyecto de Pages del demo, para que no queden dos sitios publicados
      diciendo cosas distintas.
- [ ] Borrar la base D1 del demo.
- [ ] Borrar la aplicación de Access del demo.
- [ ] Archivar cualquier repo viejo que haya quedado dando vueltas.

Dejar el demo prendido es cómo se termina con dos sitios en línea y nadie sabiendo cuál es
el bueno.

---

## Lo que queda a nombre de quién

Conviene decidirlo a propósito y no por inercia:

| | Recomendado | Por qué |
|---|---|---|
| Dominio | **El cliente** | Es el único activo que no se puede rehacer |
| Cuenta de Cloudflare | **El cliente** | Quien la tiene, controla el sitio en vivo |
| Repositorio | A convenir | Es producto de trabajo; se transfiere cuando se acuerde |

Si la cuenta de Cloudflare queda a nombre del proveedor, el cliente depende de él para
cualquier cambio de infraestructura, y la factura —aunque hoy sea cero— también.
