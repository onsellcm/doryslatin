# Club Dorys Latin: registro, ruleta y check-in por QR

| Archivo | Qué es |
| --- | --- |
| `club.html` | La página del cliente: registro, ruleta, tarjeta con sus regalos y check-in. |
| `cartel-qr.html` | El cartel A4 con el QR, listo para imprimir. |
| `apps-script/Club.gs` | El código que va en el Apps Script de las reservas. |
| `test/` | Pruebas. Se corren con `node --test`. |

## Ponerlo en marcha

### 1. Guardar una copia

1. Abrí la hoja **Dorys López - Registro de Reservas**.
2. **Archivo > Hacer una copia**. Si algo sale mal, tenés cómo volver.

### 2. Agregar el código

1. En la hoja original: **Extensiones > Apps Script**. Tiene que abrir el proyecto que tiene el código de las reservas (`Code.gs`).
2. Al lado de **Archivos**, tocá **+ > Secuencia de comandos** y ponele `Club`.
3. Borrá lo que trae y pegá todo el contenido de `apps-script/Club.gs`.
4. Abrí `Code.gs`. Al principio de `doGet` y de `doPost` agregá una línea en cada una, sin borrar nada. La `e` tiene que ser el mismo nombre que está entre paréntesis en la función:

   ```js
   function doGet(e) {
     var club = clubGet(e); if (club) return club;
     // ...lo que ya estaba...
   }

   function doPost(e) {
     var club = clubPost(e); if (club) return club;
     // ...lo que ya estaba...
   }
   ```

5. Guardá con Ctrl + S.

### 3. Crear las pestañas

1. Arriba, en el selector de funciones, elegí `clubInstalar` y tocá **Ejecutar**.
2. Si Google pide permiso, aceptalo con la cuenta dueña de la hoja.
3. En la hoja aparecen cinco pestañas nuevas al final: Club Config, Club Ruleta, Club Clientes, Club Regalos y Club Visitas.

Si dice que no encuentra la hoja: **Configuración del proyecto > Propiedades del script**, agregá `CLUB_HOJA_ID` con el ID de la hoja (lo que está entre `/d/` y `/edit` en su dirección) y ejecutá de nuevo.

### 4. Cargar el regalo y los premios

En **Club Config**, completá `Regalo de bienvenida`.

En **Club Ruleta**, una fila por premio. Hacen falta al menos dos activos. Por ejemplo:

| Premio | Peso | Da regalo | Días de validez | Activo |
| --- | --- | --- | --- | --- |
| 10% en un servicio | 30 | SI | 30 | SI |
| Seguí participando | 70 | NO | | SI |

`Peso` es la probabilidad: con 30 y 70, el premio sale 30 de cada 100 veces.

### 5. Actualizar la versión publicada

1. **Implementar > Administrar implementaciones**.
2. En la implementación que ya usa la web, tocá el **lápiz**.
3. En **Versión** elegí **Versión nueva** y tocá **Implementar**.

No uses "Nueva implementación": crea otra dirección y la web seguiría usando la vieja.

Enseguida hacé una reserva de prueba en la web y fijate que llegue a la pestaña `reservas`.

### 6. Abrir el club

1. Con el pull request fusionado, la página queda en `https://onsellcm.github.io/doryslatin/club.html`.
2. En **Club Config**, poné `SI` en `Club abierto`.
3. Anotate con tu número, girá la ruleta y revisá Club Clientes y Club Regalos.

Mientras diga `NO`, la página muestra "Muy pronto" y no guarda nada.

**Si preferís que quede en doryslatin.systeme.io**, hacelo antes de imprimir el QR: creá una página nueva, agregá un bloque de código, pegá lo que está entre `INICIO DEL BLOQUE` y `FIN DEL BLOQUE` de `club.html`, poné la dirección en `Página del club` (Club Config) y ejecutá `clubInstalar` otra vez.

## Generar e imprimir el QR

1. En **Club Config**, abrí el enlace de `Cartel para imprimir`. El QR ya sale armado.
2. Escaneá el QR de la pantalla con tu celular. Tiene que abrir el club.
3. Tocá **Imprimir el cartel**. Elegí hoja **A4**, escala **100%** y, si aparece, activá **Gráficos de fondo**.
4. Pegalo en el mostrador, a la altura de los ojos y sin reflejos.
5. Escanealo una vez más ya impreso.

El link lleva una clave: no lo publiques en redes. Si se filtra, borrá el valor de `Clave del QR`, ejecutá `clubInstalar` e imprimí el cartel nuevo. El anterior deja de servir.

## Uso de todos los días

- **Cuando alguien usa un regalo**, buscá su código en Club Regalos y cambiá `Estado` a `Usado`. Es el único paso manual.
- **Para una promo**, completá `Promo: nombre`, `Promo: desde` y `Promo: hasta`. Cada persona tiene un giro por nombre de promo.

## Reglas

- Un regalo de bienvenida por WhatsApp, sin importar cómo se escriba el número (Uruguay, Brasil o Argentina).
- Un giro al registrarse, uno por cumpleaños por año y uno por promo. El premio lo sortea el servidor.
- El giro de cumpleaños dura 7 días y pide estar en el club desde antes de esa fecha.
- Una visita por día, solo con la clave del QR y entre las 8:00 y las 21:00.
- Después de 5 cumpleaños errados, ese WhatsApp queda bloqueado 6 horas.

## Límites

- No se comprueba que el WhatsApp sea de quien lo escribe. Conviene mirar el nombre al entregar el regalo.
- Alguien podría guardar el link del QR y marcar una visita desde su casa en horario del salón. Por eso una visita sola no debería dar sellos ni cashback: eso tiene que salir de un servicio cobrado.
