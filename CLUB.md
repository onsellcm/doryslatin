# Club Dorys Latin: ruleta, sellos, cashback y check-in por QR

| Archivo | Qué es |
| --- | --- |
| `systeme-io/club-bloque.html` | La página del cliente, para pegar en systeme.io: explicación del club, registro, ruleta, tarjeta con sellos, saldo, premios y QR, y check-in. |
| `systeme-io/dorys-bloque.html` | La pantalla de Dorys, para pegar en systeme.io: escanea el QR de la clienta, descuenta su premio y su saldo, y anota lo que cobró. Tiene también el panel **Promos y premios**, para administrar el club. |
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
3. En la hoja aparecen ocho pestañas nuevas al final: Club Config, Club Premios, Club Promos, Club Clientes, Club Cupones, Club Visitas, Club Cobros y Club Señas.

### 4. Revisar los premios

La pestaña **Club Premios** ya viene cargada:

| Premio | Chance | Chance en bienvenida | Chance en cumpleaños | Activo |
| --- | --- | --- | --- | --- |
| 5% de descuento | 50 | 50 | 0 | SI |
| 10% de descuento | 40 | 40 | 50 | SI |
| 15% de descuento | 0 | 0 | 30 | SI |
| 20% de descuento | 0 | 0 | 10 | SI |
| 30% en el servicio que elijas | 10 | 10 | 10 | SI |

`Chance` es la de las promos. Con 0, ese premio no sale en ese giro. Los cambios valen desde el próximo giro, sin publicar nada. Dorys los hace desde su panel, sin abrir la hoja.

**Si el club ya estaba instalado**, reemplazá `Club.gs` y ejecutá `clubInstalar` otra vez: agrega lo que falta (las pestañas Club Cobros y Club Promos, columnas, premios nuevos, el cashback y el link de Dorys), pasa a Club Promos la promo que hubiera en Club Config, y no toca clientas, cupones ni chances cambiadas a mano. Después publicá una versión nueva (paso 5).

### 5. Actualizar la versión publicada

Hacelo con la cuenta de Dorys: los correos salen de la cuenta que creó la implementación, y esa es la de Dorys. Si el navegador tiene varias cuentas abiertas, usá una ventana privada y entrá solo con la suya.

1. **Implementar > Administrar implementaciones**.
2. Elegí la implementación que usa la web: su dirección empieza con `AKfycbw7orv7` y termina en `l1AwebgZ/exec`. Tocá el **lápiz**.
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
4. En el celular de Dorys, abrí ese link. Tiene que decir "Club Dorys Latin".
5. Poné el ícono en la pantalla de inicio:
   - **Android (Chrome):** los tres puntitos de arriba > **Agregar a la pantalla principal**. Si pregunta, elegí **Crear acceso directo**.
   - **iPhone (Safari):** el botón de compartir > **Agregar a inicio**.
6. Arrastrá el ícono al lado del de WhatsApp. Abrilo, tocá **Escanear el QR** y, cuando pregunte por la cámara, tocá **Permitir**.

Si la dirección queda distinta, escribí la real en `Página de Dorys` (Club Config), ejecutá `clubInstalar` antes de copiar el link y cambiala también en `PAGINA_DORYS`, dentro de `club-bloque.html`.

**Si Dorys pierde o cambia el celular:** borrá el valor de `Clave de Dorys`, ejecutá `clubInstalar` y mandale el link nuevo. El anterior deja de servir.

### 9. Activar los correos del club

Se hace una sola vez y con la cuenta de Dorys, porque los correos salen de la cuenta que lo activa.

1. En Apps Script, con `Club.gs` ya actualizado, elegí `clubActivarCorreos` y tocá **Ejecutar**. Incluye lo que hace `clubInstalar`.
2. Aceptá los permisos con la cuenta de Dorys y dejá **todos** marcados. Son dos nuevos: ejecutarse sin que nadie esté presente y ver la dirección de correo de la cuenta.
3. Tienen que llegarle a Dorys dos correos que empiezan con `[Prueba]`: el de bienvenida y el de cumpleaños.
4. Recién ahí publicá una versión nueva (paso 5). Si se publica antes de aceptar los permisos, pueden dejar de andar las reservas y el club.

Para mandarte una prueba a vos, escribí tu correo en `Correo de prueba` (Club Config) y ejecutá `clubProbarCorreo`. No gasta el giro de nadie.

## Generar e imprimir el QR

1. En **Club Config**, abrí el enlace de `Cartel para imprimir`. El QR ya sale armado. El cartel se publica en GitHub Pages al fusionar el pull request, así que fusionalo antes.
2. Escaneá el QR de la pantalla con tu celular. Tiene que abrir el club.
3. Tocá **Imprimir el cartel**. Elegí hoja **A4**, escala **100%** y, si aparece, activá **Gráficos de fondo**.
4. Pegalo en el mostrador, a la altura de los ojos y sin reflejos.
5. Escanealo una vez más ya impreso.

El link lleva una clave: no lo publiques en redes. Si se filtra, borrá el valor de `Clave del QR`, ejecutá `clubInstalar` e imprimí el cartel nuevo. El anterior deja de servir.

## Uso de todos los días

- **Cada vez que cobra**, Dorys abre su ícono y toca **Escanear el QR**. La clienta muestra el QR de su tarjeta, que es siempre el mismo.
  1. Si tiene premios, elige cuál usa o toca **No, ninguno**.
  2. Escribe cuánto sale el servicio, sin descuentos.
  3. Mira la seña. Si la clienta reservó por la web, aparece sola. Si no, la pantalla pregunta **¿Te dejó seña?**: toca **Sí, dejó** o **No dejó**. El monto lo pone la pantalla. La pantalla resta el premio, el saldo y la seña, y muestra **Cobrale $…**. Si la clienta prefiere guardar su saldo, destilda **Usar su saldo**.
  4. Cobra y toca **Ya le cobré**. El sello y el cashback se suman solos.
- **Si se equivoca**, toca **Me equivoqué, deshacer** ese mismo día: vuelve todo a como estaba.
- **Si no tiene el QR**, toca **No tiene el QR: buscarla** y escribe su WhatsApp. Si la clienta marcó su visita ese día, alcanza con tocar su nombre en la lista.
- Los QR y códigos de premios que ya se entregaron siguen sirviendo.

### Promos y premios

Abajo de todo en la pantalla de Dorys está el botón **Promos y premios**.

- **Crear una promo:** nombre, primer día y último día. En esas fechas cada clienta tiene un giro, que ve al abrir su tarjeta. No se manda ningún correo. Dura 62 días como máximo y no puede haber dos promos en los mismos días.
- **Cambiar o terminar una promo:** tocá su nombre. Si ya empezó, solo se cambia el último día. Lo que ya ganaron las clientas sigue valiendo.
- **Premios de la ruleta:** hay tres, **Al anotarse**, **En su cumpleaños** y **En las promos**, cada una con sus porcentajes. Se cambian con − y +, y solo se guardan si suman 100. **Poner los porcentajes del principio** los vuelve a los de la tabla del paso 4.
- **Agregar otro premio:** un descuento de 5% a 50%. Entra en 0% y no sale hasta que se le ponga un porcentaje. Para borrarlo tiene que estar en 0% en las tres ruletas.
- **Premios de cada tarjeta:** los de la 1 a la 6. Se toca una y se cambian tres descuentos, de 5% a 50%: el del sello 4, el del sello 8 y el que vale en su lugar si elige micropigmentación de labios o Powder Brows. Lo que ya ganaron las clientas no cambia.
- **Días de sello doble:** se tocan los días de la semana y se guarda. Esos días cada visita suma 2 sellos. Al principio no hay ninguno. Conviene elegir uno o dos, los más flojos: con sello doble se regala el doble por visita.
- **Saldo que se le devuelve:** el cashback, de 1% a 20%. Vale desde el próximo cobro.

La página del club muestra los cambios sola.

Todo queda en las pestañas Club Promos, Club Premios y Club Config. La cantidad de sellos (8) y las tarjetas que pide cada nivel no se cambian desde el panel, porque alterarían las tarjetas ya empezadas. Las filas `Tres tarjetas: %` y `Mitad de tarjeta: %` de Club Config, si están, ya no se usan.

## Reglas

- **Cashback:** 5% de lo cobrado (se cambia en el panel), ya descontados el premio y el saldo usado, redondeado a pesos enteros. También suma cuando se usa un premio, sea de la ruleta o de la tarjeta de sellos: el porcentaje es sobre lo que se paga. Si no paga nada, no suma.
- **Seña:** es parte de lo que paga la clienta. No cambia el sello ni el cashback, que se calculan sobre el total con la seña incluida; solo baja lo que falta cobrar ese día.
  - Se busca en la pestaña `reservas`, por WhatsApp, y vale si el `Estado` empieza con `Comprobante recibido`, `Pagado` o `Confirmado`, o si tiene `Fecha de pago confirmado`. El club solo lee esa pestaña.
  - El monto se anota en **Club Señas** cuando la clienta manda el comprobante. Si falta (comprobantes viejos, un servicio sin precio cargado o un turno por WhatsApp), la pantalla calcula el 30% del precio del servicio, sin descuentos ni lo que se haya hecho además. Es la misma cuenta de la página de confirmar la seña: si ese porcentaje cambia, hay que cambiar también `SENA` en `dorys-bloque.html`. Si dejó otro monto, Dorys toca **Dejó otra cantidad** y lo escribe.
  - Con turno hoy y sin comprobante, queda puesto "No dejó seña". Dorys lo puede cambiar.
  - Si la seña es de un turno de otro día (hasta 60 días atrás), la pantalla avisa pero no la resta sola.
  - Cada seña se descuenta una sola vez. Al deshacer el cobro, vuelve a estar disponible.
- **Sellos:** 1 por visita pagada, o 2 en los días de sello doble. Un segundo cobro del mismo día no suma. Si no paga nada, no suma sello. Los sellos no vencen.
- **Dónde vale:** en lo que hace y cobra Dorys, uñas incluidas. Lo que hacen y cobran las otras chicas queda afuera: no suma sello ni saldo, y ahí no se usan premios, porque esa plata no entra a Dorys. Sus clientas se pueden anotar igual y usar su premio con Dorys.
- **Tope por turno:** entre el premio y el saldo, Dorys nunca descuenta más de la mitad del precio. La pantalla lo calcula sola, y el saldo que sobra le queda a la clienta. Por eso no hay nada gratis.
- **Premios por tarjeta:** van subiendo. Desde la 7 se repiten los de la 4, la 5 y la 6.

  | Tarjeta | Sello 4 | Sello 8, en el servicio que elija | Si elige micropigmentación de labios o Powder Brows | Nivel |
  | --- | --- | --- | --- | --- |
  | 1 | 10% | 25% | 10% | |
  | 2 | 10% | 30% | 10% | Bronce |
  | 3 | 15% | 35% | 15% | |
  | 4 | 15% | 40% | 15% | Plata |
  | 5 | 20% | 45% | 20% | |
  | 6 | 20% | 50% | 25% | Oro |

  El premio del sello 8 vale en un solo servicio por turno: Dorys toca en cuál lo usa y escribe aparte el precio de lo demás. El del sello 4 y el "30% en el servicio que elijas" de la ruleta no valen en micropigmentación de labios ni Powder Brows.
- **Numeración:** la clienta ve su tarjeta en curso y las que le faltan, bloqueadas y con sus premios. Después de la 6 sigue la 7.
- **Niveles:** Bronce con 2 tarjetas completas, Plata con 4 y Oro con 6. No se pierden. Bronce ve en su tarjeta la próxima promo antes que las demás; Plata tiene prioridad cuando se libera un turno (la maneja Dorys); a Oro, en el mes de su cumpleaños, la pantalla le recuerda a Dorys darle un mimo.
- **Vencimiento del saldo:** el último día del mes siguiente al último cobro. Cada cobro lo renueva.
- El saldo y los sellos se calculan a partir de **Club Cobros**: no borres filas. Para anular un cobro de otro día, cambiá su `Estado` a `Anulado`. Si con ese cobro usó o ganó un premio, corregilo también en Club Cupones.
- Para anotarse hacen falta nombre y apellido, WhatsApp, cumpleaños y correo. Quien se anotó antes sin correo entra igual a su tarjeta.
- Se anotan celulares de cualquier país. Los que no son de Uruguay van con el código de país, por ejemplo +53 para Cuba.
- Bienvenida: un giro por WhatsApp, sin importar cómo se escriba: con o sin código de país y, en Brasil, con o sin el 9. Da 5%, 10% o 30% en el servicio que elija, salvo que se cambie en el panel, para el primer turno. Giro y cupón vencen a los 30 días del registro.
- Cumpleaños: un giro por año, durante todo el mes, con sus propias chances. Quien se anota en su mes de cumpleaños recibe solo el giro de bienvenida, y el de cumpleaños le queda para el año siguiente. La fecha se guarda al registrarse y desde la página no se puede cambiar.
- Correo de bienvenida: uno solo por clienta. Sale apenas gira la ruleta, con su premio y el botón para agendar. Si no giró, al otro día le recuerda el giro, y ya no se le manda otro. Queda anotado en la columna `Correo de bienvenida` de Club Clientes.
- Correo de la cita: lo mandan las reservas (`Código.gs`) al recibir el comprobante de la seña, con el link a la tarjeta.
- Correo de cumpleaños: uno por clienta y por año, el día 1 de su mes entre las 10 y las 11. Sale solo si tiene el giro disponible. Si se anotó sin correo o ya giró, no se le manda.
- Si un envío falla, se intenta de nuevo al otro día, durante todo ese mes. Google deja mandar unos 100 correos por día: se guardan 40 para las reservas y, si no alcanza, el resto sale al otro día.
- En Club Clientes, `Correo de cumpleaños` tiene el año del último que se mandó y `Recibe correos` dice `NO` si la clienta pidió no recibir más. Para que vuelva a recibirlos, borrá ese `NO`.
- Promo: un giro por persona, entre las fechas de la promo.
- Los cupones de cumpleaños y de promo vencen el último día del mes siguiente a la última visita. La última visita es el último cobro; si no hubo, se cuenta desde el día en que ganó el premio. Marcar la visita con el QR del salón no corre la fecha, y un cupón vencido no revive.
- El premio lo sortea el servidor, que también controla que cada giro se use una sola vez.
- No borres filas de Club Cupones: ahí queda anotado quién ya giró. Si borrás una, esa persona puede girar de nuevo.
- El QR de la clienta lleva solo un código, sin sus datos. Si lo escanea otra persona, no ve nada ni puede usar nada. Cada premio se usa una sola vez.
- Un solo premio por día para cada clienta: si ya usó uno, la pantalla de Dorys no deja usar otro.
- Una visita por día, solo con la clave del QR y entre las 8:00 y las 21:00.
- Después de 5 cumpleaños errados, ese WhatsApp queda bloqueado 6 horas.

## Límites

- No se comprueba que el WhatsApp sea de quien lo escribe. Conviene mirar el nombre al aceptar el cupón.
- Alguien podría guardar el link del QR y marcar una visita desde su casa en horario del salón. Por eso el check-in no da sellos ni cashback: salen solo de lo que Dorys cobra.
