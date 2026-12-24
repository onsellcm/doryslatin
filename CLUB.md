# Club Dorys Latin: registro, ruleta y check-in por QR

| Archivo | Qué es |
| --- | --- |
| `systeme-io/club-bloque.html` | La página del cliente, para pegar en systeme.io: registro, ruleta, tarjeta con sus premios y check-in. |
| `systeme-io/dorys-bloque.html` | La pantalla de Dorys, para pegar en systeme.io: escanea el QR del premio, muestra a la clienta y marca el premio como usado. |
| `cartel-qr.html` | El cartel A4 con el QR, listo para imprimir. |
| `apps-script/Club.gs` | El código que va en el Apps Script de las reservas. |
| `test/` | Pruebas. Se corren con `node --test`. |

## Ponerlo en marcha

### 1. Guardar una copia

1. Abrí la hoja **Dorys López - Registro de Reservas**.
2. **Archivo > Hacer una copia**. Si algo sale mal, tenés cómo volver.

### 2. Agregar el código

1. Abrí el proyecto de Apps Script que tiene el código de las reservas (`Code.gs`). El club usa la misma hoja que figura ahí en `SHEET_ID`, así que no hay que cargar nada más.
2. Al lado de **Archivos**, tocá **+ > Secuencia de comandos** y ponele `Club`.
3. Borrá lo que trae y pegá todo el contenido de `apps-script/Club.gs`.
4. Abrí `Code.gs`. Agregá la línea de `club` como primera línea de `doGet` y de `doPost`, sin borrar nada. En `doPost` tiene que quedar arriba de `var lock`:

   ```js
   function doGet(e) {
     var club = clubGet(e); if (club) return club;
     var resultado;
     // ...sigue lo que ya estaba...
   }

   function doPost(e) {
     var club = clubPost(e); if (club) return club;
     var lock = LockService.getScriptLock();
     // ...sigue lo que ya estaba...
   }
   ```

5. Guardá con Ctrl + S.

### 3. Crear las pestañas

1. Arriba, en el selector de funciones, elegí `clubInstalar` y tocá **Ejecutar**.
2. Si Google pide permiso, aceptalo con la cuenta dueña de la hoja.
3. En la hoja aparecen cinco pestañas nuevas al final: Club Config, Club Premios, Club Clientes, Club Cupones y Club Visitas.

### 4. Revisar los premios

La pestaña **Club Premios** ya viene cargada:

| Premio | Chance | Chance en bienvenida | Chance en cumpleaños | Activo |
| --- | --- | --- | --- | --- |
| 5% de descuento | 50 | 50 | 0 | SI |
| 10% de descuento | 40 | 40 | 50 | SI |
| 15% de descuento | 0 | 0 | 30 | SI |
| 20% de descuento | 0 | 0 | 10 | SI |
| Servicio chico gratis | 10 | 10 | 10 | SI |

`Chance` es la de las promos. Con 0, ese premio no sale en ese giro. Los cambios que hagas en esta pestaña valen desde el próximo giro, sin publicar nada.

**Si el club ya estaba instalado**, reemplazá `Club.gs` y ejecutá `clubInstalar` otra vez: agrega lo que falta (columnas, premios nuevos y el link de Dorys), y no toca clientas, cupones ni chances cambiadas a mano. Después publicá una versión nueva (paso 5).

### 5. Actualizar la versión publicada

1. **Implementar > Administrar implementaciones**.
2. En la implementación que ya usa la web, tocá el **lápiz**.
3. En **Versión** elegí **Versión nueva** y tocá **Implementar**.

No uses "Nueva implementación": crea otra dirección y la web seguiría usando la vieja.

Enseguida hacé una reserva de prueba en la web y fijate que llegue a la pestaña `reservas`.

### 6. Crear la página en systeme.io

1. En systeme.io, creá una página con el mismo encabezado y pie que las demás (el bloque no trae logo ni menú), en el mismo sitio que las demás y ponele `club` como dirección, para que quede en `https://doryslatin.systeme.io/club`.
2. Agregá un bloque de **código HTML**, igual al que usa la página de la agenda.
3. Abrí `systeme-io/club-bloque.html`, copiá **todo** y pegalo en el bloque.
4. Dejá la sección a todo el ancho y sin márgenes. Guardá y publicá.
5. Entrá a `https://doryslatin.systeme.io/club`. Tiene que decir "Muy pronto".

Si la dirección queda distinta, escribí la real en `Página del club` (Club Config) y ejecutá `clubInstalar` otra vez **antes** de imprimir el QR.

### 7. Abrir el club

1. En **Club Config**, poné `SI` en `Club abierto`.
2. Anotate con tu número, girá la ruleta y revisá Club Clientes y Club Cupones.

Mientras diga `NO`, la página muestra "Muy pronto" y no guarda nada.

### 8. La pantalla de Dorys

1. En systeme.io, creá una página **en blanco**, sin encabezado ni pie, con la dirección `dorys`, para que quede en `https://doryslatin.systeme.io/dorys`.
2. Agregá un bloque de **código HTML** y pegá **todo** `systeme-io/dorys-bloque.html`. Dejá la sección a todo el ancho y sin márgenes. Guardá y publicá.
3. En la hoja, pestaña **Club Config**, copiá el valor de `Link de Dorys` y mandáselo a Dorys por WhatsApp. Es privado: quien lo tenga ve los datos de las clientas.
4. En el celular de Dorys, abrí ese link. Tiene que decir "Premios del club".
5. Poné el ícono en la pantalla de inicio:
   - **Android (Chrome):** los tres puntitos de arriba > **Agregar a la pantalla principal**. Si pregunta, elegí **Crear acceso directo**.
   - **iPhone (Safari):** el botón de compartir > **Agregar a inicio**.
6. Arrastrá el ícono al lado del de WhatsApp. Abrilo, tocá **Escanear el QR** y, cuando pregunte por la cámara, tocá **Permitir**.

Si la dirección queda distinta, escribí la real en `Página de Dorys` (Club Config), ejecutá `clubInstalar` antes de copiar el link y cambiala también en `PAGINA_DORYS`, dentro de `club-bloque.html`.

**Si Dorys pierde o cambia el celular:** borrá el valor de `Clave de Dorys`, ejecutá `clubInstalar` y mandale el link nuevo. El anterior deja de servir.

## Generar e imprimir el QR

1. En **Club Config**, abrí el enlace de `Cartel para imprimir`. El QR ya sale armado. El cartel se publica en GitHub Pages al fusionar el pull request, así que fusionalo antes.
2. Escaneá el QR de la pantalla con tu celular. Tiene que abrir el club.
3. Tocá **Imprimir el cartel**. Elegí hoja **A4**, escala **100%** y, si aparece, activá **Gráficos de fondo**.
4. Pegalo en el mostrador, a la altura de los ojos y sin reflejos.
5. Escanealo una vez más ya impreso.

El link lleva una clave: no lo publiques en redes. Si se filtra, borrá el valor de `Clave del QR`, ejecutá `clubInstalar` e imprimí el cartel nuevo. El anterior deja de servir.

## Uso de todos los días

- **Cuando alguien usa un premio**, la clienta muestra el QR de su tarjeta. Dorys abre su ícono, toca **Escanear el QR** y después **Usar este premio**. Si la clienta marcó su visita ese día, también puede tocar su nombre en la lista. Si se equivoca, lo puede deshacer ese mismo día. Si la cámara falla, puede escribir el código que está debajo del QR, o el WhatsApp de la clienta. No hace falta abrir la hoja.
- **Para una promo**, completá `Promo: nombre`, `Promo: desde` y `Promo: hasta`. Cada persona tiene un giro por nombre de promo.

## Reglas

- Se anotan celulares de cualquier país. Los que no son de Uruguay van con el código de país, por ejemplo +53 para Cuba.
- Bienvenida: un giro por WhatsApp, sin importar cómo se escriba: con o sin código de país y, en Brasil, con o sin el 9. Da 5%, 10% o un servicio chico gratis, para el primer turno. Giro y cupón vencen a los 30 días del registro.
- Cumpleaños: un giro por año, durante todo el mes, con sus propias chances. Quien se anota en su mes de cumpleaños recibe solo el giro de bienvenida, y el de cumpleaños le queda para el año siguiente. La fecha se guarda al registrarse y desde la página no se puede cambiar.
- Promo: un giro por persona, entre las fechas de la promo.
- Los cupones de cumpleaños y de promo vencen el último día del mes siguiente a la última visita. Si se ganan sin haber venido después, se cuenta desde el día del giro. Cada check-in corre la fecha, pero no revive un cupón vencido.
- El premio lo sortea el servidor, que también controla que cada giro se use una sola vez.
- No borres filas de Club Cupones: ahí queda anotado quién ya giró. Si borrás una, esa persona puede girar de nuevo.
- El QR de un premio lleva solo su código, sin datos de la clienta. Si lo escanea otra persona, no ve nada ni lo puede usar. Cada premio se usa una sola vez.
- Un solo premio por día para cada clienta: si ya usó uno, la pantalla de Dorys no deja usar otro.
- Una visita por día, solo con la clave del QR y entre las 8:00 y las 21:00.
- Después de 5 cumpleaños errados, ese WhatsApp queda bloqueado 6 horas.

## Límites

- No se comprueba que el WhatsApp sea de quien lo escribe. Conviene mirar el nombre al aceptar el cupón.
- Alguien podría guardar el link del QR y marcar una visita desde su casa en horario del salón. Por eso una visita sola no debería dar sellos ni cashback: eso tiene que salir de un servicio cobrado.
