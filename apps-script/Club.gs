/**
 * CLUB DORYS LATIN: registro, giro de bienvenida, ruleta, check-in por QR,
 * tarjeta de sellos, cashback, pantalla de Dorys para cobrar y administrar el
 * club, y correos automáticos.
 *
 * Este archivo va en el MISMO proyecto de Apps Script que las reservas, como un
 * archivo nuevo. Lee la pestaña "reservas" para saber quién dejó seña, pero no
 * escribe en ella ni en "Reseñas". Todo lo que
 * define empieza con "club" para no chocar con lo que ya existe.
 *
 * En el código de las reservas se agrega una línea al principio de cada función:
 *
 *   function doGet(e)  { var club = clubGet(e);  if (club) return club;  ...lo de siempre... }
 *   function doPost(e) { var club = clubPost(e); if (club) return club;  ...lo de siempre... }
 *
 * Si el pedido no es del club, clubGet y clubPost devuelven null y la reserva
 * sigue por el camino de siempre.
 */

var CLUB_ZONA = 'America/Montevideo';
var CLUB_AVISO_WHATSAPP = 'Revisá el WhatsApp. Si no es de Uruguay, escribilo con el código de país. Por ejemplo, +53 para Cuba.';
var CLUB_MAX_FALLOS = 5;            // intentos de cumpleaños errado por WhatsApp
var CLUB_BLOQUEO_SEGUNDOS = 6 * 60 * 60;
var CLUB_PAGINA_INICIAL = 'https://doryslatin.systeme.io/club';
var CLUB_PAGINA_AGENDA = 'https://doryslatin.systeme.io/agenda';
var CLUB_PAGINA_DORYS = 'https://doryslatin.systeme.io/dorys';
var CLUB_CARTEL = 'https://onsellcm.github.io/doryslatin/cartel-qr.html';

/* Sirve para comprobar desde afuera qué versión quedó publicada. */
var CLUB_VERSION = '2026-12-25.7';

/* Cashback y sellos. Salen de lo que Dorys cobra, nunca del check-in. */
var CLUB_CASHBACK = 5;              // % de lo cobrado que vuelve como saldo, si en Club Config no hay otro
var CLUB_SELLOS = 8;                // sellos para completar una tarjeta
var CLUB_SELLO_MITAD = 4;           // sello que da un descuento a mitad de la tarjeta
/* Los premios suben de la tarjeta 1 a la 6. Después se repiten los de la 4, la 5 y la 6.
   "premio" es el % en el servicio que la clienta elija; "grandes", el que vale en su lugar
   si elige micropigmentación de labios o Powder Brows.
   Dorys los cambia desde su panel; lo que cambia queda en Club Config. */
var CLUB_CARTAS = [
  { mitad: 10, premio: 25, grandes: 10 },
  { mitad: 10, premio: 30, grandes: 10 },
  { mitad: 15, premio: 35, grandes: 15 },
  { mitad: 15, premio: 40, grandes: 15 },
  { mitad: 20, premio: 45, grandes: 20 },
  { mitad: 20, premio: 50, grandes: 25 }
];
var CLUB_CARTAS_REPITEN = 3;        // cuántas de las últimas se repiten al terminar
var CLUB_SIN_DESCUENTO = 'micropigmentación de labios ni Powder Brows'; // acá no vale el descuento del sello 4 ni el de la ruleta que se elige
var CLUB_ELECCION = '% en el servicio que elijas';
var CLUB_NIVELES = ['Bronce', 'Plata', 'Oro']; // no se pierden
var CLUB_TARJETAS_POR_NIVEL = 2;    // Bronce con 2 tarjetas completas, Plata con 4 y Oro con 6
var CLUB_DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
var CLUB_DATO_GRANDES = ' en micropigmentación o Powder Brows'; // termina el nombre del dato en Club Config
var CLUB_ORIGEN_TARJETA = 'Tarjeta de sellos ';
var CLUB_ORIGEN_MAYOR = 'Tres tarjetas ';
var CLUB_ORIGEN_MITAD = 'Mitad de tarjeta ';
var CLUB_PRECIO_MAXIMO = 500000;    // para frenar un cero de más

/* Topes del panel de Dorys, para que un toque de más no salga caro. */
var CLUB_CASHBACK_MAXIMO = 20;
var CLUB_DESCUENTO_MAXIMO = 50;     // también es lo máximo que se descuenta en un turno, sumando premio y saldo
var CLUB_PROMO_DIAS = 62;
var CLUB_SENA_DIAS = 60;            // hasta cuándo se recuerda la seña de un turno que pasó y no se cobró

/* Correos de bienvenida y de cumpleaños. Google deja mandar unos 100 por día y las reservas usan
   la misma cuenta: siempre se les guarda un resto, y lo que falte sale al otro día. */
var CLUB_CORREO_HORA = 10;          // sale entre las 10 y las 11
var CLUB_CORREOS_RESERVADOS = 40;
var CLUB_CORREO_MINUTOS = 4;        // Google corta a los 6
var CLUB_BIENVENIDA_DIAS = 7;       // después de estos días ya no se manda la bienvenida
var CLUB_MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];

var CLUB_HOJAS = {
  config: { nombre: 'Club Config', columnas: ['Dato', 'Valor', 'Qué es'] },
  premios: { nombre: 'Club Premios', columnas: ['Premio', 'Chance', 'Chance en bienvenida', 'Chance en cumpleaños', 'Activo'] },
  clientes: { nombre: 'Club Clientes', columnas: ['Fecha', 'Nombre', 'WhatsApp', 'Email', 'Cumpleaños', 'Token', 'Correo de cumpleaños', 'Recibe correos', 'Correo de bienvenida'] },
  cupones: { nombre: 'Club Cupones', columnas: ['Código', 'Fecha', 'Nombre', 'WhatsApp', 'Origen', 'Premio', 'Vence', 'Estado', 'Usado el'] },
  promos: { nombre: 'Club Promos', columnas: ['Promo', 'Desde', 'Hasta', 'Estado'] },
  visitas: { nombre: 'Club Visitas', columnas: ['Fecha', 'Hora', 'Nombre', 'WhatsApp'] },
  // El saldo y los sellos no se guardan: se calculan siempre a partir de estas filas.
  cobros: { nombre: 'Club Cobros', columnas: ['Fecha', 'Hora', 'Nombre', 'WhatsApp', 'Precio', 'Premio usado', 'Código del premio', 'Descuento', 'Saldo usado', 'Cobrado', 'Cashback', 'Sello', 'Premios ganados', 'Estado', 'Id', 'Seña', 'Reserva'] },
  // La pestaña de las reservas no guarda el monto de la seña: se anota acá cuando llega el comprobante.
  senas: { nombre: 'Club Señas', columnas: ['Fecha', 'Nombre', 'Servicio', 'Monto', 'ID reserva'] }
};

var CLUB_CONFIG_INICIAL = [
  ['Club abierto', 'NO', 'Poné SI para abrir el club. Con NO la página dice "Muy pronto".'],
  ['Bienvenida: días de validez', '30', 'Días desde el registro para girar y usar el premio de bienvenida.'],
  ['Cashback: %', String(CLUB_CASHBACK), 'Qué parte de lo cobrado vuelve como saldo. Se cambia desde el panel de Dorys.'],
  ['Sello doble: días', '', 'Días en que cada visita suma 2 sellos. Vacío = ninguno. Se cambia desde el panel de Dorys.'],
  ['Check-in: desde', '08:00', 'Antes de esta hora el QR no marca visitas.'],
  ['Check-in: hasta', '21:00', 'Después de esta hora el QR no marca visitas.'],
  ['Página del club', CLUB_PAGINA_INICIAL, 'Dirección de la página del club. Si la cambiás, corré clubInstalar otra vez y reimprimí el QR.'],
  ['Clave del QR', '', 'Se crea sola. Si la borrás y corrés clubInstalar, se crea otra y el cartel viejo deja de servir.'],
  ['Link del QR', '', 'Se completa solo. Es lo que abre el QR del salón.'],
  ['Cartel para imprimir', '', 'Se completa solo. Abrilo y tocá Imprimir.'],
  ['Página de Dorys', CLUB_PAGINA_DORYS, 'Dirección de la pantalla de Dorys. Si la cambiás, corré clubInstalar otra vez.'],
  ['Clave de Dorys', '', 'Se crea sola. Si Dorys pierde el celular, borrala y corré clubInstalar: el link viejo deja de servir.'],
  ['Link de Dorys', '', 'Se completa solo. PRIVADO: abre los datos de las clientas. Mandáselo solo a Dorys.'],
  ['Correo de prueba', '', 'A quién le llega clubProbarCorreo. Vacío = a la cuenta de Dorys.']
];

/* "Chance" es la de las promos; bienvenida y cumpleaños tienen la suya.
   Con 0, ese premio no sale en ese giro. */
var CLUB_PREMIOS_INICIALES = [
  ['5% de descuento', '50', '50', '0', 'SI'],
  ['10% de descuento', '40', '40', '50', 'SI'],
  ['15% de descuento', '0', '0', '30', 'SI'],
  ['20% de descuento', '0', '0', '10', 'SI'],
  ['30' + CLUB_ELECCION, '10', '10', '10', 'SI']
];
/* Lo que había en su lugar cuando se instaló el club. Nada puede ser gratis: el tope es la mitad del precio. */
var CLUB_PREMIO_ANTERIOR = 'Servicio chico gratis';

/* ------------------------------------------------------------------
   Instalación: se corre una vez a mano desde el editor. Se puede repetir:
   crea lo que falta y nunca pisa lo que ya está escrito.
------------------------------------------------------------------ */
function clubInstalar() {
  clubOlvidar_();
  var libro = clubLibro_();
  Object.keys(CLUB_HOJAS).forEach(function (clave) {
    var def = CLUB_HOJAS[clave];
    var hoja = clubCrearHoja_(clave);
    if (!hoja) return;
    if (clave === 'premios') {
      hoja.getRange(2, 1, CLUB_PREMIOS_INICIALES.length, def.columnas.length).setValues(CLUB_PREMIOS_INICIALES);
    }
    if (clave === 'promos') clubMudarPromo_();
  });

  clubActualizarPremios_();
  clubSumarColumnas_('cupones');
  clubSumarColumnas_('clientes');
  clubSumarColumnas_('cobros');
  var cupones = libro.getSheetByName(CLUB_HOJAS.cupones.nombre);
  cupones.getRange(2, clubColumnas_('cupones').indexOf('Estado') + 1, cupones.getMaxRows() - 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['Disponible', 'Usado', 'Anulado'], true).build());

  var config = clubConfig_();
  CLUB_CONFIG_INICIAL.forEach(function (fila) {
    if (!(fila[0] in config)) clubAgregar_('config', { 'Dato': fila[0], 'Valor': fila[1], 'Qué es': fila[2] });
  });

  config = clubConfig_();
  if (!config['Clave del QR']) clubGuardarConfig_('Clave del QR', Utilities.getUuid().replace(/-/g, '').slice(0, 16));
  config = clubConfig_();
  var pagina = config['Página del club'];
  var link = pagina + (pagina.indexOf('?') < 0 ? '?' : '&') + 'k=' + encodeURIComponent(config['Clave del QR']);
  clubGuardarConfig_('Link del QR', link);
  clubGuardarConfig_('Cartel para imprimir', CLUB_CARTEL + '#' + encodeURIComponent(link));

  if (!config['Clave de Dorys']) clubGuardarConfig_('Clave de Dorys', Utilities.getUuid().replace(/-/g, ''));
  config = clubConfig_();
  // Va después del #: así el navegador no se la manda a systeme.io.
  clubGuardarConfig_('Link de Dorys', config['Página de Dorys'] + '#dorys-' + config['Clave de Dorys']);
}

/** Crea una pestaña del club. Si ya está, no la toca y devuelve null. */
function clubCrearHoja_(clave) {
  var libro = clubLibro_(), def = CLUB_HOJAS[clave];
  if (libro.getSheetByName(def.nombre)) return null;
  // Al final, para no cambiar el orden de las pestañas que ya existen.
  var hoja = libro.insertSheet(def.nombre, libro.getSheets().length);
  // Texto plano: así la hoja no convierte teléfonos ni fechas por su cuenta.
  hoja.getRange(1, 1, hoja.getMaxRows(), def.columnas.length).setNumberFormat('@');
  hoja.getRange(1, 1, 1, def.columnas.length).setValues([def.columnas]).setFontWeight('bold');
  hoja.setFrozenRows(1);
  return hoja;
}

/** Antes había una sola promo y se escribía en Club Config. Se pasa una vez, al crear la pestaña. */
function clubMudarPromo_() {
  clubOlvidar_();
  var config = clubConfig_();
  var desde = clubFecha_(config['Promo: desde']), hasta = clubFecha_(config['Promo: hasta']);
  if (config['Promo: nombre'] && desde && hasta) {
    clubAgregar_('promos', { 'Promo': config['Promo: nombre'], 'Desde': desde, 'Hasta': hasta, 'Estado': 'Activa' });
  }
  clubFilas_('config').forEach(function (f) {
    if (f['Dato'].indexOf('Promo: ') === 0) clubEscribir_('config', f, 'Qué es', 'Ya no se usa: las promos están en Club Promos y se cargan desde el panel de Dorys.');
  });
}

/** Agrega al final las columnas que no existían cuando se instaló. */
function clubSumarColumnas_(clave) {
  var columnas = clubColumnas_(clave);
  var faltan = CLUB_HOJAS[clave].columnas.filter(function (c) { return columnas.indexOf(c) < 0; });
  if (!faltan.length) return;
  var hoja = clubLibro_().getSheetByName(CLUB_HOJAS[clave].nombre);
  faltan.forEach(function (nombre, i) {
    var ultima = columnas.length + i;
    hoja.insertColumnAfter(ultima);
    hoja.getRange(1, ultima + 1, hoja.getMaxRows(), 1).setNumberFormat('@');
    hoja.getRange(1, ultima + 1).setValue(nombre);
  });
  SpreadsheetApp.flush();
  clubOlvidar_();
}

/**
 * Las primeras instalaciones no tenían chances propias para el cumpleaños.
 * Agrega esa columna y los premios nuevos una sola vez: si la columna ya está,
 * no toca nada. Las chances cambiadas a mano y los premios propios se respetan.
 */
function clubCambiarPremioAnterior_() {
  clubFilas_('premios').forEach(function (f) {
    if (f['Premio'] === CLUB_PREMIO_ANTERIOR) clubEscribir_('premios', f, 'Premio', '30' + CLUB_ELECCION);
  });
}

function clubActualizarPremios_() {
  clubCambiarPremioAnterior_();
  var hoja = clubLibro_().getSheetByName(CLUB_HOJAS.premios.nombre);
  var filas = clubFilas_('premios');
  var columnas = clubColumnas_('premios');
  if (columnas.indexOf('Chance en cumpleaños') >= 0) return;

  var iniciales = {};
  CLUB_PREMIOS_INICIALES.forEach(function (valores) {
    var premio = {};
    CLUB_HOJAS.premios.columnas.forEach(function (c, i) { premio[c] = valores[i]; });
    iniciales[premio['Premio']] = premio;
  });

  // El premio mayor pasa a salir en la bienvenida, salvo que ya le hayan puesto otra chance.
  var bienvenida = columnas.indexOf('Chance en bienvenida') + 1;
  filas.forEach(function (f) {
    if (f['Premio'] === '30' + CLUB_ELECCION && f['Chance en bienvenida'] === '0') {
      hoja.getRange(f._fila, bienvenida).setValue(iniciales[f['Premio']]['Chance en bienvenida']);
    }
  });
  ['15% de descuento', '20% de descuento'].forEach(function (nombre) {
    if (!filas.some(function (f) { return f['Premio'] === nombre; })) clubAgregar_('premios', iniciales[nombre]);
  });

  // La columna va al final: es la señal de que la actualización ya se hizo.
  clubOlvidar_();
  var valores = [['Chance en cumpleaños']];
  clubFilas_('premios').forEach(function (f) {
    var inicial = iniciales[f['Premio']];
    valores.push([inicial ? inicial['Chance en cumpleaños'] : f['Chance']]);
  });
  hoja.insertColumnAfter(bienvenida);
  hoja.getRange(1, bienvenida + 1, valores.length, 1).setNumberFormat('@').setValues(valores);
  SpreadsheetApp.flush();
  clubOlvidar_();
}

/* ------------------------------------------------------------------
   Entrada: se llaman desde doGet y doPost de las reservas.
------------------------------------------------------------------ */
function clubGet(e) {
  if (!e || !e.parameter || e.parameter.action !== 'club_estado') return null;
  return clubResponder_(function () {
    return { ok: true, club: true, abierto: clubAbierto_(clubConfig_()), version: CLUB_VERSION, cashback: clubCashback_(), cartas: clubCartas_(1, CLUB_CARTAS.length), dobles: clubDobles_() };
  });
}

function clubPost(e) {
  var datos;
  try { datos = JSON.parse(e.postData.contents); } catch (err) { return null; }
  if (datos && datos.action === 'comprobante') clubAnotarSena_(datos); // y sigue por las reservas, como siempre
  if (!datos || typeof datos.action !== 'string' || datos.action.indexOf('club_') !== 0) return null;

  return clubResponder_(function () {
    var config = clubConfig_();
    // La pantalla de Dorys anda siempre: un premio ganado vale aunque el club esté cerrado.
    if (datos.action.indexOf('club_dorys_') === 0) return clubDorys_(datos, config);
    // Dejar de recibir correos también anda siempre.
    if (datos.action === 'club_baja') return clubConCandado_(function () { return clubBaja_(datos); });
    if (!clubAbierto_(config)) return clubError_('cerrado', 'El club todavía no abrió. ¡Muy pronto!');
    switch (datos.action) {
      case 'club_registro': return clubConCandado_(function () { return clubRegistrar_(datos, config); });
      case 'club_checkin': return clubConCandado_(function () { return clubCheckin_(datos, config); });
      case 'club_girar': return clubGirarYAvisar_(datos, config);
      case 'club_recuperar': return clubRecuperar_(datos, config);
      case 'club_tarjeta': return clubVerTarjeta_(datos, config);
      default: return clubError_('accion', 'No entendí el pedido.');
    }
  });
}

/* ------------------------------------------------------------------
   Acciones
------------------------------------------------------------------ */
function clubRegistrar_(datos, config) {
  var nombre = clubLimpiar_(datos.nombre, 60);
  var whatsapp = clubWhatsapp_(datos.whatsapp);
  var cumple = clubCumple_(datos.dia, datos.mes);
  var email = String(datos.email || '').trim().toLowerCase();

  if (nombre.length < 2) return clubError_('nombre', 'Escribí tu nombre y apellido.');
  if (!whatsapp) return clubError_('whatsapp', CLUB_AVISO_WHATSAPP);
  if (!cumple) return clubError_('cumple', 'Elegí el día y el mes de tu cumpleaños.');
  if (email && !/^[a-z0-9][^\s@<>"',;]*@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)) {
    return clubError_('email', 'Revisá el correo, parece que le falta algo.');
  }

  var existente = clubBuscarCliente_('WhatsApp', whatsapp);
  if (existente) {
    // Mismo WhatsApp: nunca hay un segundo giro de bienvenida. Si el cumpleaños coincide, es
    // la misma persona y se le muestra la tarjeta que ya tenía.
    var fallo = clubVerificarCumple_(existente, cumple);
    if (!fallo) return clubTarjeta_(existente, config, { yaEstaba: true });
    if (fallo.codigo === 'bloqueado') return fallo;
    return clubError_('ya_registrada', 'Ese WhatsApp ya está en el club y ya tuvo su giro de bienvenida. Si es tuyo, revisá la fecha de cumpleaños.');
  }

  // Va después de buscarla: quien se anotó antes de esta regla entra igual a su tarjeta.
  var palabras = nombre.split(/\s+/).filter(function (p) { return /\p{L}.*\p{L}/u.test(p); });
  if (palabras.length < 2) return clubError_('nombre', 'Nos falta tu apellido. Escribí tu nombre y apellido.');
  if (!email) return clubError_('email', 'Escribí tu correo, así te avisamos de tus premios.');

  var cliente = {
    'Fecha': clubHoy_(), 'Nombre': nombre, 'WhatsApp': whatsapp,
    'Email': email, 'Cumpleaños': cumple, 'Token': Utilities.getUuid()
  };
  clubAgregar_('clientes', cliente);
  return clubTarjeta_(cliente, config, { nueva: true });
}

function clubRecuperar_(datos, config) {
  var whatsapp = clubWhatsapp_(datos.whatsapp);
  var cumple = clubCumple_(datos.dia, datos.mes);
  if (!whatsapp) return clubError_('whatsapp', CLUB_AVISO_WHATSAPP);
  if (!cumple) return clubError_('cumple', 'Elegí el día y el mes de tu cumpleaños.');
  var cliente = clubBuscarCliente_('WhatsApp', whatsapp);
  if (!cliente) return clubError_('no_registrada', 'Ese WhatsApp todavía no está en el club. ¡Anotate!');
  return clubVerificarCumple_(cliente, cumple) || clubTarjeta_(cliente, config);
}

function clubVerTarjeta_(datos, config) {
  var cliente = clubPorToken_(datos.token);
  return cliente ? clubTarjeta_(cliente, config) : clubTokenInvalido_();
}

function clubCheckin_(datos, config) {
  if (!config['Clave del QR'] || String(datos.k || '') !== config['Clave del QR']) {
    return clubError_('qr', 'Este QR no es válido. Escaneá el cartel que está en el salón.');
  }
  var hora = Utilities.formatDate(clubReloj_(), CLUB_ZONA, 'HH:mm');
  if (hora < clubHora_(config['Check-in: desde'], '08:00') || hora > clubHora_(config['Check-in: hasta'], '21:00')) {
    return clubError_('horario', 'El check-in funciona solo en el horario del salón.');
  }

  var cliente;
  if (datos.token) {
    cliente = clubPorToken_(datos.token);
    if (!cliente) return clubTokenInvalido_();
  } else {
    var whatsapp = clubWhatsapp_(datos.whatsapp);
    if (!whatsapp) return clubError_('whatsapp', CLUB_AVISO_WHATSAPP);
    cliente = clubBuscarCliente_('WhatsApp', whatsapp);
    if (!cliente) return clubError_('no_registrada', 'Ese WhatsApp todavía no está en el club. ¡Anotate y girá la ruleta!');
  }

  var hoy = clubHoy_();
  var yaMarcada = clubFilas_('visitas').some(function (v) {
    return v['WhatsApp'] === cliente['WhatsApp'] && clubFecha_(v['Fecha']) === hoy;
  });
  if (!yaMarcada) {
    clubAgregar_('visitas', { 'Fecha': hoy, 'Hora': hora, 'Nombre': cliente['Nombre'], 'WhatsApp': cliente['WhatsApp'] });
  }
  // Solo con el número no se muestra el nombre ni los cupones de nadie.
  if (!datos.token) return { ok: true, yaMarcada: yaMarcada };
  return clubTarjeta_(cliente, config, { yaMarcada: yaMarcada });
}

function clubGirar_(datos, config) {
  var cliente = clubPorToken_(datos.token);
  if (!cliente) return clubTokenInvalido_();
  var disponible = clubGiros_(cliente, config).filter(function (g) { return g.clave === datos.giro; })[0];
  if (!disponible) return clubError_('sin_giro', 'Ese giro ya se usó o venció.');

  var indice = clubSortear_(disponible.premios);
  var premio = disponible.premios[indice].nombre;
  clubDarCupon_(cliente, disponible, premio);
  return clubTarjeta_(cliente, config, { indice: indice, premio: premio, ruleta: clubNombres_(disponible.premios) });
}

/**
 * El correo de bienvenida sale recién con el giro, para poder nombrar el premio.
 * Un problema con el correo nunca hace perder el giro: lo reintenta clubCorreoDiario.
 */
function clubGirarYAvisar_(datos, config) {
  var cliente = null;
  var respuesta = clubConCandado_(function () {
    var r = clubGirar_(datos, config);
    if (r.ok && datos.giro === 'bienvenida') {
      try {
        if (MailApp.getRemainingDailyQuota() > CLUB_CORREOS_RESERVADOS) {
          cliente = clubAnotarCorreo_(datos.token, CLUB_CORREO_BIENVENIDA, config);
        }
      } catch (err) { console.error('Club, bienvenida: ' + (err && err.message || err)); }
    }
    return r;
  });
  if (cliente) clubEnviarCorreo_(cliente, CLUB_CORREO_BIENVENIDA, config);
  return respuesta;
}

/* ------------------------------------------------------------------
   Pantalla de Dorys: muestra datos de las clientas, así que cada pedido
   tiene que traer la clave que va en su link privado.
------------------------------------------------------------------ */
function clubDorys_(datos, config) {
  var clave = config['Clave de Dorys'];
  if (!clave || String(datos.clave || '') !== clave) {
    return clubError_('clave', 'Este link ya no sirve. Pedí que te manden el nuevo.');
  }
  switch (datos.action) {
    case 'club_dorys_hoy': return clubDorysHoy_();
    case 'club_dorys_buscar': return clubDorysBuscar_(datos);
    case 'club_dorys_usar': return clubConCandado_(function () { return clubDorysUsar_(datos); });
    case 'club_dorys_deshacer': return clubConCandado_(function () { return clubDorysDeshacer_(datos); });
    case 'club_dorys_cobrar': return clubConCandado_(function () { return clubDorysCobrar_(datos); });
    case 'club_dorys_panel': return clubPanel_();
    case 'club_dorys_promo': return clubConCandado_(function () { return clubPanelPromo_(datos); });
    case 'club_dorys_promo_fin': return clubConCandado_(function () { return clubPanelPromoFin_(datos); });
    case 'club_dorys_ruleta': return clubConCandado_(function () { return clubPanelRuleta_(datos); });
    case 'club_dorys_regalo': return clubConCandado_(function () { return clubPanelRegalo_(datos); });
    case 'club_dorys_regalo_borrar': return clubConCandado_(function () { return clubPanelRegaloBorrar_(datos); });
    case 'club_dorys_porcentajes': return clubConCandado_(function () { return clubPanelPorcentajes_(datos); });
    case 'club_dorys_carta': return clubConCandado_(function () { return clubPanelCarta_(datos); });
    case 'club_dorys_dobles': return clubConCandado_(function () { return clubPanelDobles_(datos); });
    case 'club_dorys_deshacer_cobro': return clubConCandado_(function () { return clubDorysDeshacerCobro_(datos); });
    default: return clubError_('accion', 'No entendí el pedido.');
  }
}

/** Las que marcaron su visita hoy, la última primero. */
function clubDorysHoy_() {
  var hoy = clubHoy_();
  var clientas = clubFilas_('visitas').filter(function (v) { return clubFecha_(v['Fecha']) === hoy; }).reverse();
  return { ok: true, clientas: clientas.map(function (v) {
    return { nombre: v['Nombre'], whatsapp: v['WhatsApp'], premios: clubCuponesDe_(v).filter(clubVigente_).length, cobrada: !!clubCobroDeHoy_(v['WhatsApp']) };
  }) };
}

/**
 * Guarda de cuánto fue la seña de una reserva de la web. Pase lo que pase acá, el
 * comprobante sigue su camino: sin este dato, Dorys escribe el monto y listo.
 */
function clubAnotarSena_(datos) {
  try {
    var monto = Number(datos.monto), id = String(datos.idReserva || '');
    if (!clubEnteroEntre_(monto, 1, CLUB_PRECIO_MAXIMO) || !/^[\w-]{1,60}$/.test(id)) return;
    clubOlvidar_();
    if (!clubPanelInstalado_()) return;
    clubConCandado_(function () {
      if (clubCrearHoja_('senas')) SpreadsheetApp.flush();
      if (clubFilas_('senas').some(function (s) { return s['ID reserva'] === id; })) return;
      clubAgregar_('senas', { 'Fecha': clubHoy_(), 'Nombre': clubLimpiar_(datos.nombre, 60), 'Servicio': clubLimpiar_(datos.servicio, 60), 'Monto': monto, 'ID reserva': id });
    });
  } catch (err) { console.error('Club, seña: ' + (err && err.stack || err)); }
}

/**
 * Qué se sabe de la seña de esta clienta por las reservas de la web:
 *   pagada: tiene turno hoy y mandó el comprobante. Monto 0 = no se sabe de cuánto fue.
 *   sin:    tiene turno hoy y no lo mandó.
 *   otra:   mandó el de un turno de otro día que todavía no se descontó, por si lo cambió para hoy.
 *   null:   no hay nada (agendó por WhatsApp, por ejemplo).
 */
function clubSena_(whatsapp) {
  try {
    var hoy = clubHoy_(), usadas = {}, montos = {};
    clubCobrosDe_(whatsapp).forEach(function (c) { (c['Reserva'] || '').split(' ').forEach(function (id) { usadas[id] = true; }); });
    clubFilas_('senas').forEach(function (s) { montos[s['ID reserva']] = clubNumero_(s['Monto']); });
    var turnos = clubReservas_().filter(function (t) { return t.id && t.fecha && t.whatsapp === whatsapp && !usadas[t.id]; });
    var pagados = turnos.filter(function (t) { return t.pago; });
    var deHoy = pagados.filter(function (t) { return t.fecha === hoy; });
    function lejos(t) { return Math.abs(Date.parse(t.fecha) - Date.parse(hoy)); }
    var otra = pagados.filter(function (t) { return t.fecha >= clubSumarDias_(hoy, -CLUB_SENA_DIAS); }).sort(function (a, b) { return lejos(a) - lejos(b); }).slice(0, 1);
    var sin = turnos.filter(function (t) { return t.fecha === hoy && t.pendiente; });
    var caso = deHoy.length ? 'pagada' : otra.length ? 'otra' : sin.length ? 'sin' : '';
    if (!caso) return null;
    var elegidos = deHoy.length ? deHoy : otra.length ? otra : sin;
    var saben = elegidos.every(function (t) { return montos[t.id] > 0; });
    return {
      caso: caso,
      monto: caso !== 'sin' && saben ? elegidos.reduce(function (s, t) { return s + montos[t.id]; }, 0) : 0,
      reserva: caso === 'sin' ? '' : elegidos.map(function (t) { return t.id; }).join(' '),
      turnos: elegidos.map(function (t) { return { servicio: t.servicio, fecha: t.fecha, horario: t.horario }; })
    };
  } catch (err) { // las reservas no pueden frenar un cobro: Dorys lo marca a mano
    console.error('Club, seña: ' + (err && err.stack || err));
    return null;
  }
}

/** Las reservas de la web, por posición, igual que las lee el código de las reservas. Solo lectura. */
function clubReservas_() {
  var libro = clubLibro_(), zona = libro.getSpreadsheetTimeZone();
  var hoja = libro.getSheetByName(typeof NOMBRE_HOJA === 'string' ? NOMBRE_HOJA : 'reservas');
  return !hoja ? [] : hoja.getDataRange().getValues().slice(1).map(function (fila) {
    var f = fila.map(function (v) { return clubCelda_(v, zona); });
    return {
      // Al guardarlo, la hoja lo toma como número y le saca el + o el 0 de adelante.
      whatsapp: clubWhatsapp_(f[2]) || clubWhatsapp_('+' + f[2]),
      servicio: f[4] || '', fecha: clubFecha_(f[5]), horario: f[6] || '', id: f[11] || '',
      pago: /^(comprobante recibido|pagad|confirmad)/i.test(f[8] || '') || (!!f[10] && !/^cancel/i.test(f[8] || '')),
      pendiente: /^pendiente/i.test(f[8] || '')
    };
  });
}

/** Busca por el QR de la clienta, por el código de un premio o por WhatsApp. */
function clubDorysBuscar_(datos) {
  if (/^DC-/i.test(String(datos.texto || ''))) {
    var cliente = clubFilas_('clientes').filter(function (c) { return clubCodigoClienta_(c) === String(datos.texto).toUpperCase(); })[0];
    return cliente ? clubDorysFicha_(cliente['WhatsApp']) : clubError_('no_existe', 'Ese QR no es de una clienta del club.');
  }
  var cupon = clubCuponPorCodigo_(datos.texto);
  if (cupon) return clubDorysFicha_(cupon['WhatsApp'], cupon);
  var whatsapp = clubWhatsapp_(datos.texto);
  if (whatsapp && clubBuscarCliente_('WhatsApp', whatsapp)) return clubDorysFicha_(whatsapp);
  return clubError_('no_existe', whatsapp ? 'Ese WhatsApp no está en el club.' : 'No encontré ese código. Miralo bien y escribilo de nuevo.');
}

function clubDorysUsar_(datos) {
  var cupon = clubCuponPorCodigo_(datos.codigo);
  if (!cupon) return clubError_('no_existe', 'No encontré ese código.');
  // Si ya se usó, si venció o si hoy ya usó otro, la ficha lo explica.
  if (!clubVigente_(cupon) || clubUsadoHoy_(cupon['WhatsApp'])) return clubDorysFicha_(cupon['WhatsApp'], cupon);
  clubEscribir_('cupones', cupon, 'Usado el', clubHoy_());
  clubEscribir_('cupones', cupon, 'Estado', 'Usado');
  SpreadsheetApp.flush();
  var ficha = clubDorysFicha_(cupon['WhatsApp'], cupon);
  ficha.recienUsado = true;
  return ficha;
}

/** Para un toque sin querer: solo el mismo día. */
function clubDorysDeshacer_(datos) {
  var cupon = clubCuponPorCodigo_(datos.codigo);
  if (!cupon) return clubError_('no_existe', 'No encontré ese código.');
  if (cupon['Estado'] === 'Usado') {
    // Si se usó al cobrar, se deshace el cobro entero: el sello y el saldo también.
    var cobro = clubCobrosDe_(cupon['WhatsApp']).filter(function (c) { return c['Código del premio'] === cupon['Código']; })[0];
    if (cobro) return clubDorysDeshacerCobro_({ id: cobro['Id'] });
    if (clubFecha_(cupon['Usado el']) !== clubHoy_()) return clubError_('tarde', 'Ese premio se usó otro día y ya no se puede deshacer.');
    clubEscribir_('cupones', cupon, 'Estado', 'Disponible');
    clubEscribir_('cupones', cupon, 'Usado el', '');
    SpreadsheetApp.flush();
  }
  return clubDorysFicha_(cupon['WhatsApp'], cupon);
}

/**
 * Anota lo que se cobró. Con eso se descuenta el premio y el saldo, y se suman
 * el sello y el cashback. "id" lo inventa la pantalla para cada cobro: si se
 * corta internet y se toca de nuevo, no se anota dos veces.
 */
function clubDorysCobrar_(datos) {
  if (!clubColumnas_('cobros').length) return clubError_('instalar', 'Falta un paso de la instalación: ejecutar clubInstalar.');
  if (clubColumnas_('cobros').indexOf('Reserva') < 0) clubSumarColumnas_('cobros'); // hoja instalada antes de la seña
  var id = String(datos.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 40);
  var whatsapp = String(datos.whatsapp || '');
  var cliente = clubBuscarCliente_('WhatsApp', whatsapp);
  if (!id || !cliente) return clubError_('no_existe', 'No encontré a esa clienta. Volvé y buscala de nuevo.');

  var repetido = clubFilas_('cobros').filter(function (c) { return c['Id'] === id; })[0];
  if (repetido) return repetido['Estado'] === 'OK' ? clubRecienCobrado_(whatsapp) : clubError_('anulado', 'Ese cobro ya se deshizo. Volvé y cargalo de nuevo.');

  var usadoHoy = clubUsadoHoy_(whatsapp);
  var cupon = datos.codigo ? clubCuponPorCodigo_(datos.codigo) : null;
  if (datos.codigo && (!cupon || cupon['WhatsApp'] !== whatsapp || !clubVigente_(cupon) || usadoHoy)) {
    return clubError_('cambio', 'Ese premio ya no se puede usar hoy. Volvé y buscala de nuevo.');
  }
  var porcentaje = cupon && clubPorcentaje_(cupon['Premio']);
  var grandes = cupon ? clubGrandes_(cupon['Premio']) : 0;
  if (grandes) {
    if (typeof datos.grande !== 'boolean') return clubError_('grande', 'Elegí en qué servicio usa el premio.');
    if (datos.grande) porcentaje = grandes;
  }
  // "otros": lo que se hizo además y no entra en el descuento del premio.
  var conDescuento = Number(datos.precio), otros = Number(datos.otros || 0), precio = conDescuento + otros;
  if (!(conDescuento % 1 === 0 && conDescuento >= 0 && otros % 1 === 0 && otros >= 0 && precio <= CLUB_PRECIO_MAXIMO)) return clubError_('precio', 'Revisá el precio.');
  // Solo un servicio gratis puede salir $0.
  if (!conDescuento && (!cupon || porcentaje)) return clubError_('precio', 'Escribí cuánto sale el servicio.');

  // Entre el premio y el saldo, nunca más de la mitad del precio. El saldo que sobra le queda a la clienta.
  var descuento = porcentaje ? Math.min(Math.round(conDescuento * porcentaje / 100), clubTope_(conDescuento)) : 0;
  // La seña es parte de lo que paga: no cambia el total, solo lo que falta cobrar hoy.
  var sena = Number(datos.sena || 0), web = sena ? clubSena_(whatsapp) : null;
  if (!clubEnteroEntre_(sena, 0, precio)) return clubError_('sena', 'La seña no puede ser más que el precio. Revisá los dos números.');
  var saldoUsado = datos.usarSaldo ? Math.max(0, Math.min(clubCuenta_(whatsapp).saldo, clubTope_(precio) - descuento, precio - descuento - sena)) : 0;
  var cobrado = precio - descuento - saldoUsado;
  // Lo que se anota tiene que ser lo mismo que Dorys vio en la pantalla y cobró.
  if (Number(datos.total) !== cobrado) return clubError_('cambio', 'Cambiaron los datos de la clienta. Volvé y buscala de nuevo.');

  var hoy = clubHoy_();
  // Un sello por visita pagada, o dos en los días de sello doble: ni un servicio gratis solo ni un segundo cobro del mismo día suman otro.
  var yaTieneSello = clubCobrosDe_(whatsapp).some(function (c) { return clubFecha_(c['Fecha']) === hoy && clubNumero_(c['Sello']) > 0; });
  var sello = cobrado + saldoUsado > 0 && !yaTieneSello ? clubSellosDeHoy_() : 0;

  clubAgregar_('cobros', {
    'Fecha': hoy, 'Hora': Utilities.formatDate(clubReloj_(), CLUB_ZONA, 'HH:mm'),
    'Nombre': cliente['Nombre'], 'WhatsApp': whatsapp, 'Precio': precio,
    'Premio usado': cupon ? cupon['Premio'] : '', 'Código del premio': cupon ? cupon['Código'] : '',
    'Descuento': descuento, 'Saldo usado': saldoUsado, 'Cobrado': cobrado,
    'Cashback': Math.round(cobrado * clubCashback_() / 100),
    'Sello': sello, 'Premios ganados': '', 'Estado': 'OK', 'Id': id,
    'Seña': sena || '', 'Reserva': web && web.reserva && web.reserva === datos.reserva ? web.reserva : ''
  });
  if (cupon) {
    clubEscribir_('cupones', cupon, 'Usado el', hoy);
    clubEscribir_('cupones', cupon, 'Estado', 'Usado');
  }

  var total = clubCuenta_(whatsapp).totalSellos, ganados = [];
  var mitad = clubPasaPor_(total - sello, total, CLUB_SELLO_MITAD), completa = clubPasaPor_(total - sello, total, 0);
  if (mitad) {
    var enCurso = Math.floor(mitad / CLUB_SELLOS) + 1;
    ganados.push(clubDarCupon_(cliente, { origen: CLUB_ORIGEN_MITAD + enCurso }, clubCarta_(enCurso).mitad + '% de descuento'));
  }
  if (completa) {
    var tarjeta = completa / CLUB_SELLOS;
    ganados.push(clubDarCupon_(cliente, { origen: CLUB_ORIGEN_TARJETA + tarjeta }, clubCarta_(tarjeta).premio));
  }
  if (ganados.length) clubEscribir_('cobros', clubCobroDeHoy_(whatsapp), 'Premios ganados', ganados.join(' '));
  clubRenovarCupones_(cliente);
  SpreadsheetApp.flush();
  return clubRecienCobrado_(whatsapp);
}

function clubRecienCobrado_(whatsapp) {
  var ficha = clubDorysFicha_(whatsapp);
  ficha.recienCobrado = true;
  return ficha;
}

/** Vuelve todo a como estaba antes del cobro. Solo el mismo día y empezando por el último. */
function clubDorysDeshacerCobro_(datos) {
  var cobro = clubFilas_('cobros').filter(function (c) { return c['Id'] && c['Id'] === String(datos.id || ''); })[0];
  if (!cobro) return clubError_('no_existe', 'No encontré ese cobro.');
  var whatsapp = cobro['WhatsApp'];
  if (cobro['Estado'] === 'OK') {
    if (clubFecha_(cobro['Fecha']) !== clubHoy_()) return clubError_('tarde', 'Ese cobro es de otro día y ya no se puede deshacer.');
    if (clubCobroDeHoy_(whatsapp) !== cobro) return clubError_('orden', 'Hoy hay otro cobro después de ese. Volvé, buscala de nuevo y deshacé primero el último.');
    clubEscribir_('cobros', cobro, 'Estado', 'Anulado');
    var ganados = cobro['Premios ganados'].split(' ');
    clubCuponesDe_(cobro).forEach(function (c) {
      if (c['Código'] === cobro['Código del premio']) {
        clubEscribir_('cupones', c, 'Estado', 'Disponible');
        clubEscribir_('cupones', c, 'Usado el', '');
      } else if (ganados.indexOf(c['Código']) >= 0) {
        clubEscribir_('cupones', c, 'Estado', 'Anulado');
      }
    });
    // El cobro había corrido los vencimientos: vuelven a contar desde la visita anterior.
    var ultima = clubCuenta_(whatsapp).ultima;
    clubCuponesDe_(cobro).filter(clubVigente_).forEach(function (c) {
      if (c['Origen'] === 'Bienvenida' || clubFecha_(c['Vence']) !== clubFinMesSiguiente_(clubHoy_())) return;
      var alta = clubFecha_(c['Fecha']);
      clubEscribir_('cupones', c, 'Vence', clubFinMesSiguiente_(alta > ultima ? alta : ultima));
    });
    SpreadsheetApp.flush();
  }
  return clubDorysFicha_(whatsapp);
}

function clubDorysFicha_(whatsapp, cupon) {
  var cliente = clubBuscarCliente_('WhatsApp', whatsapp) || {};
  var visitas = clubFechasDeVisita_(whatsapp);
  var cobro = clubCobroDeHoy_(whatsapp);
  var usadoHoy = clubUsadoHoy_(whatsapp);
  var cuenta = clubCuentaPublica_(whatsapp);
  var ganados = cobro ? clubFilas_('cupones').filter(function (c) { return c['Código'] && cobro['Premios ganados'].split(' ').indexOf(c['Código']) >= 0; }) : [];
  return {
    ok: true,
    mimo: clubTocaMimo_(cliente, cuenta),
    clienta: {
      nombre: cliente['Nombre'] || (cupon && cupon['Nombre']) || '',
      whatsapp: whatsapp,
      email: cliente['Email'] || '',
      cumple: clubPartesCumple_(cliente['Cumpleaños']),
      desde: clubFecha_(cliente['Fecha']),
      visitas: visitas.length,
      ultima: visitas.length ? visitas[visitas.length - 1] : ''
    },
    premio: cupon ? clubDorysPremio_(cupon) : null,
    usadoHoy: usadoHoy ? clubDorysPremio_(usadoHoy) : null,
    sena: clubSena_(whatsapp),
    cuenta: cuenta,
    cobroHoy: cobro ? {
      id: cobro['Id'], cobrado: clubNumero_(cobro['Cobrado']), sena: clubNumero_(cobro['Seña']), premio: cobro['Premio usado'],
      saldoUsado: clubNumero_(cobro['Saldo usado']), cashback: clubNumero_(cobro['Cashback']), sello: clubNumero_(cobro['Sello']),
      ganados: ganados.map(function (c) { return c['Premio']; }),
      completo: ganados.filter(function (c) { return c['Origen'].indexOf(CLUB_ORIGEN_TARJETA) === 0; }).map(function (c) { return Number(c['Origen'].slice(CLUB_ORIGEN_TARJETA.length)); })[0] || 0
    } : null,
    premios: clubCuponesDe_({ 'WhatsApp': whatsapp }).filter(clubVigente_).map(clubDorysPremio_)
  };
}

function clubDorysPremio_(cupon) {
  return {
    codigo: cupon['Código'], nombre: cupon['Premio'], origen: cupon['Origen'],
    vence: clubFecha_(cupon['Vence']), usadoEl: clubFecha_(cupon['Usado el']),
    ruleta: clubEsDeRuleta_(cupon), unSolo: cupon['Premio'].indexOf(CLUB_ELECCION) > 0, grandes: clubGrandes_(cupon['Premio']), noVale: clubNoVale_(cupon),
    estado: clubVigente_(cupon) ? 'vale' : cupon['Estado'] === 'Disponible' ? 'vencido' : cupon['Estado'] === 'Anulado' ? 'anulado' : 'usado'
  };
}

/** Un descuento por turno: el cupón que esa clienta ya usó hoy, si hay. */
function clubUsadoHoy_(whatsapp) {
  var hoy = clubHoy_();
  return clubCuponesDe_({ 'WhatsApp': whatsapp }).filter(function (c) {
    return c['Estado'] === 'Usado' && clubFecha_(c['Usado el']) === hoy;
  })[0] || null;
}

/** Acepta el código en minúsculas, con espacios, sin guion o sin el DL. */
function clubCuponPorCodigo_(texto) {
  var codigo = String(texto || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^DL/, '');
  if (codigo.length !== 5) return null;
  return clubFilas_('cupones').filter(function (c) { return c['Código'] === 'DL-' + codigo; })[0] || null;
}

/* ------------------------------------------------------------------
   Panel de Dorys: promos, ruletas y porcentajes. Escribe en las mismas
   pestañas que lee el club, así que lo que guarda vale enseguida. Nada de acá
   cambia los premios ni el saldo que las clientas ya ganaron.
------------------------------------------------------------------ */
var CLUB_RULETAS = {
  bienvenida: { columna: 'Chance en bienvenida', titulo: 'Al anotarse' },
  cumple: { columna: 'Chance en cumpleaños', titulo: 'En su cumpleaños' },
  promo: { columna: 'Chance', titulo: 'En las promos' }
};

function clubPanel_(guardado) {
  if (!clubPanelInstalado_()) return clubFaltaInstalar_();
  var hoy = clubHoy_();
  var premios = clubPremiosActivos_();
  return {
    ok: true, guardado: guardado || '', hoy: hoy,
    abierto: clubAbierto_(clubConfig_()),
    promos: clubPromos_().filter(function (p) { return p.hasta >= hoy; })
      .sort(function (a, b) { return a.desde < b.desde ? -1 : 1; })
      .map(function (p) { return { nombre: p.nombre, desde: p.desde, hasta: p.hasta, enCurso: p.desde <= hoy }; }),
    ruletas: Object.keys(CLUB_RULETAS).map(function (clave) {
      var r = CLUB_RULETAS[clave];
      var chances = clubSobreCien_(premios.map(function (f) { return clubPeso_(f, r.columna); }));
      var posicion = CLUB_HOJAS.premios.columnas.indexOf(r.columna);
      return { clave: clave, titulo: r.titulo, premios: premios.map(function (f, i) {
        var inicial = CLUB_PREMIOS_INICIALES.filter(function (p) { return p[0] === f['Premio']; })[0];
        return { nombre: f['Premio'], chance: chances[i], original: inicial ? Number(inicial[posicion]) : 0 };
      }) };
    }),
    cashback: clubCashback_(), dobles: clubDobles_(),
    cartas: clubCartas_(1, CLUB_CARTAS.length),
    topes: { cashback: CLUB_CASHBACK_MAXIMO, descuento: CLUB_DESCUENTO_MAXIMO, dias: CLUB_PROMO_DIAS }
  };
}

function clubPanelInstalado_() {
  var config = clubConfig_();
  return clubColumnas_('promos').length > 0 && clubColumnas_('premios').indexOf('Chance en cumpleaños') >= 0 &&
    'Cashback: %' in config;
}
function clubFaltaInstalar_() { return clubError_('instalar', 'Falta un paso de la instalación: ejecutar clubInstalar.'); }

/** Una promo nueva, o las fechas nuevas de una que ya está ("actual" es su nombre). */
function clubPanelPromo_(datos) {
  if (!clubPanelInstalado_()) return clubFaltaInstalar_();
  var hoy = clubHoy_();
  var desde = clubFecha_(datos.desde), hasta = clubFecha_(datos.hasta);
  var vivas = clubPromos_().filter(function (p) { return p.hasta >= hoy; });
  var actual = datos.actual ? vivas.filter(function (p) { return p.nombre === datos.actual; })[0] : null;
  if (datos.actual && !actual) return clubError_('cambio', 'Esa promo ya terminó. Volvé y miralas de nuevo.');

  var nombre = actual ? actual.nombre : clubLimpiar_(datos.nombre, 40);
  if (nombre.length < 3) return clubError_('nombre', 'Ponele un nombre a la promo. Es el título que ven las clientas.');
  if (!clubFechaReal_(desde)) return clubError_('desde', 'Elegí qué día empieza.');
  if (!clubFechaReal_(hasta)) return clubError_('hasta', 'Elegí qué día termina.');
  if (hasta < desde) return clubError_('hasta', 'La promo termina antes de empezar. Revisá las fechas.');
  if (hasta < hoy) return clubError_('hasta', 'Ese día ya pasó. Elegí otro.');
  // Una que ya empezó conserva su primer día.
  if (desde < hoy && !(actual && desde === actual.desde)) return clubError_('desde', 'Ese día ya pasó. Puede empezar hoy o más adelante.');
  if (hasta > clubSumarDias_(desde, CLUB_PROMO_DIAS - 1)) return clubError_('hasta', 'Es muy larga: puede durar hasta ' + CLUB_PROMO_DIAS + ' días.');
  var cruzada = vivas.filter(function (p) { return p !== actual && p.desde <= hasta && p.hasta >= desde; })[0];
  if (cruzada) return clubError_('cruzada', 'En esos días ya está la promo "' + cruzada.nombre + '". Elegí otras fechas.');

  if (actual) {
    clubEscribir_('promos', actual.fila, 'Desde', desde);
    clubEscribir_('promos', actual.fila, 'Hasta', hasta);
  } else {
    clubAgregar_('promos', { 'Promo': clubNombrePromo_(nombre), 'Desde': desde, 'Hasta': hasta, 'Estado': 'Activa' });
  }
  SpreadsheetApp.flush();
  return clubPanel_('promo');
}

/**
 * El giro es uno por persona y por nombre de promo. Si el nombre ya se usó, se le
 * suma un número: así quien giró el año pasado puede girar otra vez.
 */
function clubNombrePromo_(nombre) {
  var usados = {};
  clubFilas_('promos').forEach(function (f) { usados[f['Promo'].toLowerCase()] = true; });
  clubFilas_('cupones').forEach(function (c) {
    if (c['Origen'].indexOf('Promo ') === 0) usados[c['Origen'].slice(6).toLowerCase()] = true;
  });
  var libre = nombre;
  for (var i = 2; usados[libre.toLowerCase()]; i++) libre = nombre + ' ' + i;
  return libre;
}

function clubPanelPromoFin_(datos) {
  if (!clubPanelInstalado_()) return clubFaltaInstalar_();
  clubPromos_().forEach(function (p) {
    if (p.nombre === datos.nombre) clubEscribir_('promos', p.fila, 'Estado', 'Terminada');
  });
  SpreadsheetApp.flush();
  return clubPanel_('promo_fin');
}

/** Guarda una ruleta entera. Las chances llegan sobre 100 y tienen que sumar justo 100. */
function clubPanelRuleta_(datos) {
  if (!clubPanelInstalado_()) return clubFaltaInstalar_();
  var ruleta = Object.prototype.hasOwnProperty.call(CLUB_RULETAS, datos.ruleta) ? CLUB_RULETAS[datos.ruleta] : null;
  var lista = Array.isArray(datos.premios) ? datos.premios : [];
  var filas = clubPremiosActivos_();
  if (!ruleta) return clubError_('cambio', 'No encontré esa ruleta. Volvé y entrá de nuevo.');

  var suma = 0, validas = true;
  var chances = filas.map(function (f) {
    var p = lista.filter(function (x) { return x && x.nombre === f['Premio']; })[0];
    var n = p ? p.chance : NaN;
    if (!(typeof n === 'number' && n % 1 === 0 && n >= 0 && n <= 100)) validas = false;
    suma += n;
    return n;
  });
  // Lo guardado tiene que ser la misma lista que se vio en la pantalla.
  if (!validas || lista.length !== filas.length) return clubError_('cambio', 'La lista de regalos cambió. Volvé y entrá de nuevo.');
  if (suma !== 100) return clubError_('suma', 'Los porcentajes tienen que sumar 100. Ahora suman ' + suma + '.');

  filas.forEach(function (f, i) { clubEscribir_('premios', f, ruleta.columna, String(chances[i])); });
  SpreadsheetApp.flush();
  return clubPanel_('ruleta');
}

/** Un premio nuevo es siempre un descuento, y entra con 0: no sale en ninguna ruleta hasta que Dorys le dé un porcentaje. */
function clubPanelRegalo_(datos) {
  if (!clubPanelInstalado_()) return clubFaltaInstalar_();
  if (datos.tipo === 'regalo') return clubError_('nombre', 'Los premios ahora son descuentos, de hasta ' + CLUB_DESCUENTO_MAXIMO + '%. Elegí "Un descuento".');
  if (!clubEnteroEntre_(datos.porcentaje, 1, CLUB_DESCUENTO_MAXIMO)) return clubError_('porcentaje', 'El descuento puede ser de 1% a ' + CLUB_DESCUENTO_MAXIMO + '%.');
  var nombre = datos.porcentaje + '% de descuento';
  var igual = clubPremiosDeLista_().filter(function (f) { return f['Premio'].toLowerCase() === nombre.toLowerCase(); })[0];
  if (igual && clubSi_(igual['Activo'])) return clubError_('repetido', '"' + igual['Premio'] + '" ya está en la lista.');
  if (igual) {
    Object.keys(CLUB_RULETAS).forEach(function (clave) { clubEscribir_('premios', igual, CLUB_RULETAS[clave].columna, '0'); });
    clubEscribir_('premios', igual, 'Activo', 'SI');
  } else {
    clubAgregar_('premios', { 'Premio': nombre, 'Chance': '0', 'Chance en bienvenida': '0', 'Chance en cumpleaños': '0', 'Activo': 'SI' });
  }
  SpreadsheetApp.flush();
  return clubPanel_('regalo');
}

/** Saca un regalo de la lista. Los cupones ya ganados siguen valiendo. */
function clubPanelRegaloBorrar_(datos) {
  if (!clubPanelInstalado_()) return clubFaltaInstalar_();
  var fila = clubPremiosActivos_().filter(function (f) { return f['Premio'] === datos.nombre; })[0];
  if (fila) {
    var donde = Object.keys(CLUB_RULETAS).filter(function (clave) { return clubPeso_(fila, CLUB_RULETAS[clave].columna) > 0; })[0];
    if (donde) return clubError_('en_uso', 'Todavía sale en la ruleta "' + CLUB_RULETAS[donde].titulo + '". Primero dejalo en 0% ahí y guardá.');
    clubEscribir_('premios', fila, 'Activo', 'NO');
    SpreadsheetApp.flush();
  }
  return clubPanel_('regalo_borrar');
}

/** Valen desde el próximo cobro. */
function clubPanelPorcentajes_(datos) {
  if (!clubPanelInstalado_()) return clubFaltaInstalar_();
  var cashback = datos.cashback;
  if (!clubEnteroEntre_(cashback, 1, CLUB_CASHBACK_MAXIMO)) return clubError_('cashback', 'El cashback puede ser de 1% a ' + CLUB_CASHBACK_MAXIMO + '%.');
  clubGuardarConfig_('Cashback: %', String(cashback));
  SpreadsheetApp.flush();
  return clubPanel_('porcentajes');
}
function clubEnteroEntre_(n, min, max) { return typeof n === 'number' && n % 1 === 0 && n >= min && n <= max; }

/** Los dos premios de una de las seis tarjetas. Los cupones ya ganados no cambian. */
function clubPanelCarta_(datos) {
  if (!clubPanelInstalado_()) return clubFaltaInstalar_();
  if (!clubEnteroEntre_(datos.numero, 1, CLUB_CARTAS.length)) return clubError_('numero', 'Volvé y elegí la tarjeta de nuevo.');
  var validos = ['mitad', 'porcentaje', 'grandes'].every(function (c) { return clubEnteroEntre_(datos[c], 5, CLUB_DESCUENTO_MAXIMO); });
  if (!validos) return clubError_('porcentaje', 'Cada descuento puede ser de 5% a ' + CLUB_DESCUENTO_MAXIMO + '%.');
  if (datos.grandes > datos.porcentaje) return clubError_('grandes', 'El de micropigmentación y Powder Brows no puede ser mayor que el de los demás servicios.');
  var dato = 'Tarjeta ' + datos.numero + ': sello ', que = 'Premio de la tarjeta de sellos, en %. Se cambia desde el panel de Dorys.';
  clubGuardarConfig_(dato + CLUB_SELLO_MITAD, String(datos.mitad), que);
  clubGuardarConfig_(dato + CLUB_SELLOS, String(datos.porcentaje), que);
  clubGuardarConfig_(dato + CLUB_SELLOS + CLUB_DATO_GRANDES, String(datos.grandes), que);
  SpreadsheetApp.flush();
  return clubPanel_('carta');
}

/** Qué días cada visita suma dos sellos. */
function clubPanelDobles_(datos) {
  if (!clubPanelInstalado_()) return clubFaltaInstalar_();
  var dias = datos.dias;
  if (!Array.isArray(dias) || !dias.every(function (d) { return CLUB_DIAS.indexOf(d) >= 0; })) return clubError_('dias', 'Volvé y elegí los días de nuevo.');
  clubGuardarConfig_('Sello doble: días', dias.join(', '));
  SpreadsheetApp.flush();
  return clubPanel_('dobles');
}

/** Pasa las chances a porcentajes enteros que suman 100, aunque en la hoja haya otra cosa. */
function clubSobreCien_(pesos) {
  var total = pesos.reduce(function (s, p) { return s + p; }, 0);
  if (!total) return pesos.map(function () { return 0; });
  var exactos = pesos.map(function (p) { return p * 100 / total; });
  var enteros = exactos.map(Math.floor);
  var faltan = 100 - enteros.reduce(function (s, n) { return s + n; }, 0);
  exactos.map(function (x, i) { return { i: i, resto: x - enteros[i] }; })
    .sort(function (a, b) { return b.resto - a.resto; }).slice(0, faltan)
    .forEach(function (x) { enteros[x.i]++; });
  return enteros;
}

/* ------------------------------------------------------------------
   Correos a las clientas: uno de bienvenida, una sola vez, y uno de cumpleaños
   por año. El envío diario sale de la cuenta que lo activa, así que
   clubActivarCorreos se ejecuta una sola vez, con la cuenta de Dorys.
------------------------------------------------------------------ */
function clubActivarCorreos() {
  var cuenta = Session.getEffectiveUser().getEmail();
  var dorys = typeof CALENDAR_ID === 'string' ? CALENDAR_ID : '';
  if (dorys && cuenta.toLowerCase() !== dorys.toLowerCase()) {
    throw new Error('Esta función se ejecuta con la cuenta de Dorys (' + dorys + ') y ahora estás en ' + cuenta + '. No se activó nada.');
  }
  clubInstalar();
  // Si se ejecuta de nuevo, no queda un segundo envío por día.
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'clubCorreoDiario') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('clubCorreoDiario').timeBased().everyDays(1).atHour(CLUB_CORREO_HORA).inTimezone(CLUB_ZONA).create();
  console.log('Listo: los correos del club quedaron activados. El envío diario sale solo, todos los días a las ' + CLUB_CORREO_HORA + '.');
  clubProbarCorreo();
}

/** Manda un ejemplo de cada correo. No usa el giro de nadie ni anota nada. */
function clubProbarCorreo() {
  clubOlvidar_();
  var config = clubConfig_();
  var para = config['Correo de prueba'] || Session.getEffectiveUser().getEmail();
  var ana = { 'Nombre': 'Ana Prueba', 'Email': para };
  var premio = { 'Origen': 'Bienvenida', 'Premio': '5% de descuento', 'Vence': clubFinMesSiguiente_(clubHoy_()) };
  [clubCorreoBienvenida_(ana, config, 'prueba', premio), clubCorreoCumple_(ana, config, 'prueba')].forEach(function (correo) {
    correo.subject = '[Prueba] ' + correo.subject;
    MailApp.sendEmail(correo);
  });
  console.log('Se mandaron dos correos de prueba a ' + para + '.');
}

/* Cada correo: en qué columna se anota, qué se anota, a quién le falta y cómo se arma. */
var CLUB_CORREO_CUMPLE = {
  columna: 'Correo de cumpleaños',
  marca: function () { return clubHoy_().slice(0, 4); },
  falta: function (cliente, config) {
    return clubGiros_(cliente, config).some(function (g) { return g.clave === 'cumple'; });
  },
  armar: function (cliente, config, codigoBaja) { return clubCorreoCumple_(cliente, config, codigoBaja); }
};
var CLUB_CORREO_BIENVENIDA = {
  columna: 'Correo de bienvenida',
  marca: function () { return clubHoy_(); },
  falta: function (cliente, config) {
    return !!clubPremioBienvenida_(cliente) || !!clubGiroBienvenida_(cliente, config);
  },
  armar: function (cliente, config, codigoBaja) {
    return clubCorreoBienvenida_(cliente, config, codigoBaja, clubPremioBienvenida_(cliente), clubGiroBienvenida_(cliente, config));
  }
};

function clubPremioBienvenida_(cliente) {
  return clubCuponesDe_(cliente).filter(function (c) { return c['Origen'] === 'Bienvenida' && clubVigente_(c); })[0];
}

function clubGiroBienvenida_(cliente, config) {
  return clubGiros_(cliente, config).filter(function (g) { return g.clave === 'bienvenida'; })[0];
}

/**
 * La ejecuta Google todos los días. Cumpleaños: a quien tiene disponible el giro
 * y todavía no recibió el correo de este año; como mira todo el mes, lo que no
 * salió un día sale al siguiente. Bienvenida: a quien se anotó otro día y no la
 * recibió, porque no giró o porque falló el envío.
 */
function clubCorreoDiario() {
  var limite = Date.now() + CLUB_CORREO_MINUTOS * 60 * 1000;
  clubOlvidar_();
  var config = clubConfig_();
  if (!clubAbierto_(config)) return;
  clubConCandado_(clubCambiarPremioAnterior_);
  var hoy = clubHoy_();
  var desde = Utilities.formatDate(
    new Date(clubReloj_().getTime() - CLUB_BIENVENIDA_DIAS * 24 * 60 * 60 * 1000), CLUB_ZONA, 'yyyy-MM-dd');

  var pendientes = [];
  [CLUB_CORREO_CUMPLE, CLUB_CORREO_BIENVENIDA].forEach(function (tipo) {
    // Sin la columna no se podría anotar a quién ya se le mandó, y se repetiría.
    if (clubColumnas_('clientes').indexOf(tipo.columna) < 0) throw new Error('Falta ejecutar clubInstalar.');
    clubFilas_('clientes').forEach(function (c) {
      var alta = clubFecha_(c['Fecha']);
      if (tipo === CLUB_CORREO_BIENVENIDA && !(alta < hoy && alta >= desde)) return;
      if (clubFaltaCorreo_(c, tipo, config)) pendientes.push({ token: c['Token'], tipo: tipo });
    });
  });

  var enviados = 0;
  for (var i = 0; i < pendientes.length; i++) {
    if (Date.now() > limite || MailApp.getRemainingDailyQuota() <= CLUB_CORREOS_RESERVADOS) break;
    var cliente = null;
    clubConCandado_(function () { cliente = clubAnotarCorreo_(pendientes[i].token, pendientes[i].tipo, config); });
    // El candado ya se soltó: mandar no hace esperar a las reservas.
    if (cliente && clubEnviarCorreo_(cliente, pendientes[i].tipo, config)) enviados++;
  }
  console.log('Correos del club: ' + enviados + ' enviados de ' + pendientes.length + ' pendientes.');
}

function clubFaltaCorreo_(cliente, tipo, config) {
  var anotado = cliente[tipo.columna];
  var yaSalio = tipo === CLUB_CORREO_BIENVENIDA ? !!anotado : anotado === tipo.marca();
  return !!cliente['Email'] && !/^no$/i.test(cliente['Recibe correos'] || '') && !yaSalio && tipo.falta(cliente, config);
}

/**
 * Primero se anota, con el candado tomado, y después se manda: así un corte
 * nunca repite un correo. Devuelve la clienta, o null si no hay que escribirle.
 */
function clubAnotarCorreo_(token, tipo, config) {
  var cliente = clubPorToken_(token);
  if (!cliente || clubColumnas_('clientes').indexOf(tipo.columna) < 0 || !clubFaltaCorreo_(cliente, tipo, config)) return null;
  clubEscribir_('clientes', cliente, tipo.columna, tipo.marca());
  SpreadsheetApp.flush();
  return cliente;
}

/** Se llama sin el candado. Si el envío da error, borra la anotación y se intenta otro día. */
function clubEnviarCorreo_(cliente, tipo, config) {
  try {
    MailApp.sendEmail(tipo.armar(cliente, config, clubCodigoBaja_(cliente)));
    return true;
  } catch (err) {
    console.error('Club, correo a la fila ' + cliente._fila + ': ' + (err && err.message || err));
    clubConCandado_(function () {
      var c = clubPorToken_(cliente['Token']);
      if (c) clubEscribir_('clientes', c, tipo.columna, '');
      SpreadsheetApp.flush();
    });
    return false;
  }
}

/** Solo letras: el nombre lo escribe quien se anota y no tiene que poder meter un link en el correo. */
function clubPrimerNombre_(cliente) {
  return clubLimpiar_(cliente['Nombre'], 60).split(' ')[0].replace(/[^\p{L}'-]/gu, '');
}

/**
 * Un solo botón: agendar si ya tiene el premio, o girar si todavía no giró.
 * El link a la tarjeta va siempre, más chico.
 */
function clubCorreoBienvenida_(cliente, config, codigoBaja, premio, giro) {
  var pagina = config['Página del club'] || CLUB_PAGINA_INICIAL;
  var link = pagina + '#entrar';
  var baja = pagina + '#baja-' + codigoBaja;
  var nombre = clubPrimerNombre_(cliente);
  var hasta = clubFechaLarga_(clubFecha_(premio ? premio['Vence'] : giro.vence));
  var claro = 'color:#c9c9c9;line-height:1.6;font-size:15px;margin:0 0 16px;';
  var titulo = premio ? premio['Premio'] : 'Un giro en la ruleta';
  var plazo = premio ? 'Podés usarlo hasta el ' + hasta + (clubNoVale_(premio) ? '. No vale en ' + clubNoVale_(premio) : '') : 'Tenés tiempo de girar y usar el premio hasta el ' + hasta;
  var pasos = premio
    ? 'Para usarlo, agendá tu cita. Ese día mostrale a Dorys el QR de tu tarjeta antes de pagar. Vale en los servicios que te hace Dorys, uñas incluidas.'
    : 'Siempre ganás. Después agendás tu cita y ese día usás el premio, en los servicios que te hace Dorys, uñas incluidas.';
  var boton = premio ? { texto: 'Agendar mi cita', link: CLUB_PAGINA_AGENDA } : { texto: 'Girar la ruleta', link: link };

  return {
    to: cliente['Email'],
    name: 'Club Dorys Latin',
    subject: nombre + (premio ? ', tu premio del club: ' + premio['Premio'] : ', te queda un giro de regalo en la ruleta'),
    body:
      '¡Hola, ' + nombre + '! Ya estás en el Club Dorys Latin.\n\n' +
      (premio ? 'Tu premio de bienvenida: ' : 'Tu regalo de bienvenida: ') + titulo + '\n' + plazo + '.\n\n' +
      pasos + '\n\n' +
      boton.texto + ': ' + boton.link + '\n\n' +
      'Ver mi tarjeta, con mi QR, mis premios, sellos y saldo: ' + link + '\n' +
      'Entrás con tu WhatsApp y la fecha de tu cumpleaños.\n\n' +
      '¿Dudas? Escribinos por WhatsApp al +598 95 449 893.\n\n' +
      'Te escribimos porque te anotaste en el Club Dorys Latin. Si no querés recibir más correos del club: ' + baja,
    htmlBody:
      '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;background:#0a0a0a;color:#ffffff;padding:32px 28px;border-radius:4px;">' +
        '<p style="color:#ff2d7a;font-size:12px;letter-spacing:.15em;text-transform:uppercase;margin:0 0 12px;">Club Dorys Latin</p>' +
        '<h2 style="margin:0 0 20px;font-size:24px;color:#ffffff;">¡Hola, ' + clubHtml_(nombre) + '! Ya estás en el club</h2>' +
        '<div style="background:#1a1a1a;border:1px solid #4a1a2c;border-radius:4px;padding:20px;margin:20px 0;text-align:center;">' +
          '<p style="margin:0 0 8px;font-size:14px;color:#ff2d7a;"><strong>' + (premio ? 'Tu premio de bienvenida' : 'Tu regalo de bienvenida') + '</strong></p>' +
          '<p style="margin:0 0 8px;font-size:24px;font-weight:bold;color:#ffffff;">' + clubHtml_(titulo) + '</p>' +
          '<p style="margin:0;font-size:14px;color:#c9c9c9;">' + plazo + '.</p>' +
        '</div>' +
        '<p style="' + claro + '">' + pasos + '</p>' +
        '<p style="margin:28px 0;text-align:center;"><a href="' + clubHtml_(boton.link) + '" style="display:inline-block;background:#e31463;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;padding:15px 32px;border-radius:4px;">' + boton.texto + '</a></p>' +
        clubLinkTarjeta_(link) +
        clubPieCorreo_(baja) +
      '</div>'
  };
}

function clubLinkTarjeta_(link) {
  return '<p style="color:#a0a0a0;line-height:1.6;font-size:14px;margin:0 0 8px;text-align:center;"><a href="' + clubHtml_(link) + '" style="color:#ff6ba8;font-weight:bold;">Ver mi tarjeta</a><br>Ahí están tu QR, tus premios, tus sellos y tu saldo. Entrás con tu WhatsApp y la fecha de tu cumpleaños.</p>';
}

function clubPieCorreo_(baja) {
  return '<p style="color:#a0a0a0;font-size:13px;line-height:1.6;margin:24px 0 0;">¿Dudas? Escribinos por WhatsApp al +598 95 449 893.</p>' +
    '<p style="color:#8a8a8a;font-size:12px;line-height:1.6;margin:20px 0 0;border-top:1px solid #2a2a2a;padding-top:16px;">Te escribimos porque te anotaste en el Club Dorys Latin. <a href="' + clubHtml_(baja) + '" style="color:#b0b0b0;">No quiero recibir más correos</a></p>';
}

function clubCorreoCumple_(cliente, config, codigoBaja) {
  var hoy = clubHoy_();
  var pagina = config['Página del club'] || CLUB_PAGINA_INICIAL;
  var link = pagina + '#entrar';
  var baja = pagina + '#baja-' + codigoBaja;
  var nombre = clubPrimerNombre_(cliente);
  var p = hoy.split('-').map(Number);
  var hasta = clubFechaLarga_(new Date(Date.UTC(p[0], p[1], 0)).toISOString().slice(0, 10));
  var vence = clubFechaLarga_(clubFinMesSiguiente_(hoy));
  var premios = clubNombres_(clubPremios_('Chance en cumpleaños'));
  var claro = 'color:#c9c9c9;line-height:1.6;font-size:15px;margin:0 0 16px;';

  return {
    to: cliente['Email'],
    name: 'Club Dorys Latin',
    subject: nombre + ', tenés un giro de regalo por tu cumpleaños',
    body:
      '¡Feliz mes de cumpleaños, ' + nombre + '!\n\n' +
      'En el Club Dorys Latin tenés un giro de regalo en la ruleta. Siempre ganás.\n\n' +
      'Podés ganar:\n' + premios.map(function (x) { return '- ' + x; }).join('\n') + '\n\n' +
      'Girá la ruleta acá: ' + link + '\n' +
      'Entrás con tu WhatsApp y la fecha de tu cumpleaños.\n\n' +
      'Tenés tiempo de girar hasta el ' + hasta + '. El premio que te toque lo podés usar hasta el ' + vence + '.\n\n' +
      'Para usar el premio, agendá tu cita: ' + CLUB_PAGINA_AGENDA + '\n\n' +
      'Tu tarjeta del club, con tus premios, sellos y saldo: ' + link + '\n\n' +
      '¿Dudas? Escribinos por WhatsApp al +598 95 449 893.\n\n' +
      'Te escribimos porque te anotaste en el Club Dorys Latin. Si no querés recibir más correos del club: ' + baja,
    htmlBody:
      '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;background:#0a0a0a;color:#ffffff;padding:32px 28px;border-radius:4px;">' +
        '<p style="color:#ff2d7a;font-size:12px;letter-spacing:.15em;text-transform:uppercase;margin:0 0 12px;">Club Dorys Latin</p>' +
        '<h2 style="margin:0 0 20px;font-size:24px;color:#ffffff;">¡Feliz mes de cumpleaños, ' + clubHtml_(nombre) + '!</h2>' +
        '<p style="' + claro + '">Tenés <strong style="color:#ffffff;">un giro de regalo en la ruleta</strong>. Siempre ganás.</p>' +
        '<div style="background:#1a1a1a;border:1px solid #4a1a2c;border-radius:4px;padding:20px;margin:20px 0;">' +
          '<p style="margin:0 0 10px;font-size:14px;color:#ff2d7a;"><strong>Podés ganar</strong></p>' +
          premios.map(function (x) { return '<p style="margin:0 0 6px;font-size:15px;color:#ffffff;">' + clubHtml_(x) + '</p>'; }).join('') +
        '</div>' +
        '<p style="margin:28px 0;text-align:center;"><a href="' + clubHtml_(link) + '" style="display:inline-block;background:#e31463;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;padding:15px 32px;border-radius:4px;">Girar la ruleta</a></p>' +
        '<p style="' + claro + '">Tenés tiempo de girar hasta el <strong style="color:#ffffff;">' + hasta + '</strong>. El premio que te toque lo podés usar hasta el <strong style="color:#ffffff;">' + vence + '</strong>.</p>' +
        '<p style="' + claro + '">Para usar el premio, <a href="' + CLUB_PAGINA_AGENDA + '" style="color:#ff6ba8;font-weight:bold;">agendá tu cita</a>. Ese día, mostrale tu QR a Dorys antes de pagar.</p>' +
        clubLinkTarjeta_(link) +
        clubPieCorreo_(baja) +
      '</div>'
  };
}

/** El link del final del correo. No hace falta entrar a la tarjeta. */
function clubBaja_(datos) {
  var codigo = String(datos.codigo || '').toLowerCase();
  if (codigo === 'prueba') return { ok: true };
  var cliente = codigo.length === 12 && clubFilas_('clientes').filter(function (c) { return clubCodigoBaja_(c) === codigo; })[0];
  if (!cliente) return clubError_('no_existe', 'Este link no es válido. Escribile a Dorys por WhatsApp y lo resuelve.');
  if (clubColumnas_('clientes').indexOf('Recibe correos') < 0) throw new Error('Falta ejecutar clubInstalar.');
  clubEscribir_('clientes', cliente, 'Recibe correos', 'NO');
  SpreadsheetApp.flush();
  return { ok: true };
}

/** El final del token: alcanza para dejar de recibir correos, no para entrar a la tarjeta. */
function clubCodigoBaja_(cliente) { return cliente['Token'].slice(-12).toLowerCase(); }

function clubFechaLarga_(fecha) {
  var p = fecha.split('-').map(Number);
  return p[2] + ' de ' + CLUB_MESES[p[1] - 1];
}

function clubHtml_(texto) {
  return String(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* ------------------------------------------------------------------
   Reglas
------------------------------------------------------------------ */
function clubAbierto_(config) {
  return clubSi_(config['Club abierto']) && clubPremios_('Chance en bienvenida').length > 0;
}

/**
 * Giros que la persona tiene ahora, uno de cada uno:
 * - bienvenida: giro y cupón vencen juntos, a los 30 días del registro.
 * - cumpleaños: durante todo el mes del cumpleaños, una vez por año.
 * - promo: entre las fechas de la promo.
 * Cada giro usa los premios que tienen chance en su columna.
 */
function clubGiros_(cliente, config) {
  var hoy = clubHoy_();
  var alta = clubFecha_(cliente['Fecha']);
  var giros = [];

  var finBienvenida = clubSumarDias_(alta, clubEntero_(config['Bienvenida: días de validez'], 30));
  if (hoy <= finBienvenida) {
    giros.push({ clave: 'bienvenida', origen: 'Bienvenida', titulo: 'Tu giro de bienvenida', vence: finBienvenida, premios: clubPremios_('Chance en bienvenida') });
  }

  // Quien se anota en su mes recibe solo el giro de bienvenida; el de cumpleaños
  // le queda para el año siguiente. La página no puede cambiar la fecha guardada.
  var mes = hoy.slice(0, 7);
  if (clubPartesCumple_(cliente['Cumpleaños']).slice(3) === hoy.slice(5, 7) && alta < mes + '-01') {
    giros.push({ clave: 'cumple', origen: 'Cumpleaños ' + hoy.slice(0, 4), titulo: '¡Feliz cumple! Girá la ruleta', premios: clubPremios_('Chance en cumpleaños') });
  }

  // Nunca hay dos promos el mismo día: el panel no deja cruzar fechas.
  var promo = clubPromos_().filter(function (p) { return hoy >= p.desde && hoy <= p.hasta; })[0];
  if (promo) giros.push({ clave: 'promo', origen: 'Promo ' + promo.nombre, titulo: promo.nombre, premios: clubPremios_('Chance') });

  var usados = clubCuponesDe_(cliente).map(function (c) { return c['Origen']; });
  return giros.filter(function (g) { return g.premios.length && usados.indexOf(g.origen) < 0; });
}

/** Las promos con sus fechas bien puestas y sin las que Dorys terminó antes. */
function clubPromos_() {
  return clubFilas_('promos').map(function (f) {
    return { fila: f, nombre: f['Promo'], desde: clubFecha_(f['Desde']), hasta: clubFecha_(f['Hasta']) };
  }).filter(function (p) { return p.nombre && p.desde && p.hasta && !/^terminada$/i.test(p.fila['Estado']); });
}

/** Premios activos, con la chance de la columna pedida. */
function clubPremios_(columna) {
  return clubPremiosActivos_().map(function (f) {
    return { nombre: f['Premio'], peso: clubPeso_(f, columna) };
  }).filter(function (p) { return p.peso > 0; });
}
function clubPremiosActivos_() {
  return clubPremiosDeLista_().filter(function (f) {
    var pct = clubPorcentaje_(f['Premio']);
    return clubSi_(f['Activo']) && pct > 0 && pct <= CLUB_DESCUENTO_MAXIMO;
  });
}

/** Las filas de Club Premios. Si la hoja todavía tiene el servicio gratis, se lee como el premio que lo reemplaza. */
function clubPremiosDeLista_() {
  return clubFilas_('premios').map(function (f) {
    if (f['Premio'] === CLUB_PREMIO_ANTERIOR) f['Premio'] = '30' + CLUB_ELECCION;
    return f;
  });
}
/** Si falta la columna, usa la general. */
function clubPeso_(fila, columna) {
  return Math.max(0, Number(String(columna in fila ? fila[columna] : fila['Chance']).replace(',', '.').replace('%', '')) || 0);
}

function clubNombres_(premios) { return premios.map(function (p) { return p.nombre; }); }

/** Los cupones vencen el último día del mes siguiente. */
function clubFinMesSiguiente_(fecha) {
  var p = fecha.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] + 1, 0)).toISOString().slice(0, 10);
}

/* ---------- Sellos y cashback ---------- */

/** Si en la hoja falta el dato o no es un número razonable, vale el de siempre. */
function clubPorcentajeConfig_(dato, maximo, porDefecto) {
  var n = parseInt(clubConfig_()[dato], 10);
  return n >= 0 && n <= maximo ? n : porDefecto;
}
function clubCashback_() { return clubPorcentajeConfig_('Cashback: %', CLUB_CASHBACK_MAXIMO, CLUB_CASHBACK); }

/** Los premios de una tarjeta, por número: la 7 repite la 4, la 8 la 5, y así. */
function clubCarta_(numero) {
  var fin = CLUB_CARTAS.length;
  var cual = numero <= fin ? numero : fin - CLUB_CARTAS_REPITEN + 1 + (numero - fin - 1) % CLUB_CARTAS_REPITEN;
  var inicial = CLUB_CARTAS[cual - 1], dato = 'Tarjeta ' + cual + ': sello ';
  var elegido = clubPorcentajeConfig_(dato + CLUB_SELLOS, CLUB_DESCUENTO_MAXIMO, inicial.premio) || inicial.premio;
  var grandes = Math.min(elegido, clubPorcentajeConfig_(dato + CLUB_SELLOS + CLUB_DATO_GRANDES, CLUB_DESCUENTO_MAXIMO, inicial.grandes) || inicial.grandes);
  return {
    numero: numero,
    mitad: clubPorcentajeConfig_(dato + CLUB_SELLO_MITAD, CLUB_DESCUENTO_MAXIMO, inicial.mitad) || inicial.mitad,
    premio: elegido + CLUB_ELECCION + (grandes < elegido ? ' (' + grandes + '% en micropigmentación o Powder Brows)' : ''),
    porcentaje: elegido, grandes: grandes,
    nivel: numero % CLUB_TARJETAS_POR_NIVEL ? '' : CLUB_NIVELES[numero / CLUB_TARJETAS_POR_NIVEL - 1] || ''
  };
}
function clubCartas_(desde, hasta) {
  var cartas = [];
  for (var n = desde; n <= hasta; n++) cartas.push(clubCarta_(n));
  return cartas;
}

/** Los días de sello doble, con su nombre y de lunes a domingo. */
function clubDobles_() {
  function simple(t) { return String(t || '').toLowerCase().replace('é', 'e').replace('á', 'a'); }
  var escritos = simple(clubConfig_()['Sello doble: días']).split(/[^a-z]+/);
  return CLUB_DIAS.slice(1).concat(CLUB_DIAS[0]).filter(function (d) { return escritos.indexOf(simple(d)) >= 0; });
}
function clubSellosDeHoy_() {
  var p = clubHoy_().split('-').map(Number);
  return clubDobles_().indexOf(CLUB_DIAS[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()]) >= 0 ? 2 : 1;
}
/** Con sello doble se puede saltar uno: dice si al pasar de "antes" a "ahora" se llegó al que toca. */
function clubPasaPor_(antes, ahora, resto) {
  for (var n = antes + 1; n <= ahora; n++) if (n % CLUB_SELLOS === resto) return n;
  return 0;
}

/** Los cobros que valen de una clienta, del más viejo al más nuevo. */
function clubCobrosDe_(whatsapp) {
  return clubFilas_('cobros').filter(function (c) { return c['WhatsApp'] === whatsapp && c['Estado'] === 'OK'; });
}

/** El último cobro de hoy, si hay. */
function clubCobroDeHoy_(whatsapp) {
  var hoy = clubHoy_();
  return clubCobrosDe_(whatsapp).filter(function (c) { return clubFecha_(c['Fecha']) === hoy; }).pop() || null;
}

/**
 * Repasa los cobros en orden y saca el saldo, los sellos y los movimientos.
 * El saldo vence el último día del mes siguiente al último cobro. Los sellos no vencen.
 */
function clubCuenta_(whatsapp) {
  var cuenta = { saldo: 0, totalSellos: 0, ultima: '', movimientos: [] };
  function vencer(hasta) {
    if (!cuenta.saldo || hasta <= clubFinMesSiguiente_(cuenta.ultima)) return;
    cuenta.movimientos.push({ fecha: clubFinMesSiguiente_(cuenta.ultima), tipo: 'vencio', saldo: -cuenta.saldo });
    cuenta.saldo = 0;
  }
  clubCobrosDe_(whatsapp).forEach(function (c) {
    var fecha = clubFecha_(c['Fecha']), usado = clubNumero_(c['Saldo usado']), cashback = clubNumero_(c['Cashback']), sello = clubNumero_(c['Sello']);
    vencer(fecha);
    cuenta.saldo = Math.max(0, cuenta.saldo - usado) + cashback;
    cuenta.totalSellos += sello;
    cuenta.ultima = fecha;
    if (usado) cuenta.movimientos.push({ fecha: fecha, tipo: 'uso', saldo: -usado });
    cuenta.movimientos.push({ fecha: fecha, tipo: 'visita', saldo: cashback, sello: sello, premio: c['Premio usado'] });
    var antes = cuenta.totalSellos - sello, completa = clubPasaPor_(antes, cuenta.totalSellos, 0);
    if (completa) cuenta.movimientos.push({ fecha: fecha, tipo: 'tarjeta', saldo: 0, numero: completa / CLUB_SELLOS });
    if (clubPasaPor_(antes, cuenta.totalSellos, CLUB_SELLO_MITAD) && c['Premios ganados']) cuenta.movimientos.push({ fecha: fecha, tipo: 'mitad', saldo: 0 });
  });
  vencer(clubHoy_());
  return cuenta;
}

/** Lo que muestran las dos páginas. */
function clubCuentaPublica_(whatsapp) {
  var cuenta = clubCuenta_(whatsapp);
  var tarjeta = Math.floor(cuenta.totalSellos / CLUB_SELLOS) + 1; // no vuelve a 1: después de la 6 viene la 7
  return {
    saldo: cuenta.saldo,
    vence: cuenta.saldo ? clubFinMesSiguiente_(cuenta.ultima) : '',
    sellos: cuenta.totalSellos % CLUB_SELLOS,
    tarjeta: tarjeta,
    cartas: clubCartas_(tarjeta, Math.max(CLUB_CARTAS.length, tarjeta + 2)), // la que va y las que vienen
    dobles: clubDobles_(),
    niveles: CLUB_NIVELES, porNivel: CLUB_TARJETAS_POR_NIVEL,
    porTarjeta: CLUB_SELLOS, selloMitad: CLUB_SELLO_MITAD, cashback: clubCashback_(),
    promo: tarjeta > CLUB_TARJETAS_POR_NIVEL ? clubProximaPromo_() : null // Bronce se entera antes
  };
}

function clubProximaPromo_() {
  var hoy = clubHoy_();
  var p = clubPromos_().filter(function (x) { return x.desde > hoy; }).sort(function (a, b) { return a.desde < b.desde ? -1 : 1; })[0];
  return p ? { nombre: p.nombre, desde: p.desde, hasta: p.hasta } : null;
}

/** Oro tiene un mimo en el mes de su cumpleaños: se lo da Dorys. */
function clubTocaMimo_(cliente, cuenta) {
  return cuenta.tarjeta > CLUB_NIVELES.length * CLUB_TARJETAS_POR_NIVEL &&
    clubPartesCumple_(cliente['Cumpleaños']).slice(3) === clubHoy_().slice(5, 7);
}

/** Días en que vino: marcó la visita con el QR o Dorys le cobró. */
function clubFechasDeVisita_(whatsapp) {
  var fechas = {};
  clubFilas_('visitas').concat(clubCobrosDe_(whatsapp)).forEach(function (v) {
    if (v['WhatsApp'] === whatsapp) fechas[clubFecha_(v['Fecha'])] = true;
  });
  return Object.keys(fechas).sort();
}

function clubEsDeRuleta_(cupon) {
  return !!cupon && [CLUB_ORIGEN_MITAD, CLUB_ORIGEN_TARJETA, CLUB_ORIGEN_MAYOR].every(function (o) { return cupon['Origen'].indexOf(o) !== 0; });
}

/** De "25% en el servicio que elijas (10% en micropigmentación…)", el 10. Si no tiene uno aparte, 0. */
function clubGrandes_(premio) {
  var m = String(premio).match(/ en el servicio que elijas \((\d+)%/);
  return m ? Number(m[1]) : 0;
}
/** En qué no vale el descuento del sello 4. */
/** El del sello 8 vale en todo, con su propio % en los grandes: de ahí que no entre acá. */
function clubNoVale_(cupon) {
  var deRuleta = cupon['Premio'].indexOf(CLUB_ELECCION) > 0 && clubEsDeRuleta_(cupon);
  return deRuleta || cupon['Origen'].indexOf(CLUB_ORIGEN_MITAD) === 0 ? CLUB_SIN_DESCUENTO : '';
}

function clubTope_(precio) { return Math.floor(precio * CLUB_DESCUENTO_MAXIMO / 100); }


function clubPorcentaje_(premio) {
  var m = String(premio).match(/(\d+)\s*%/);
  return m ? Math.min(100, Number(m[1])) : 0;
}

/** El QR de la clienta. Es solo un pedacito de su token: con esto no se puede entrar a su tarjeta. */
function clubCodigoClienta_(cliente) { return 'DC-' + cliente['Token'].slice(0, 8).toUpperCase(); }

/** Cada cobro corre el vencimiento de los cupones vigentes. El de bienvenida es fijo. */
function clubRenovarCupones_(cliente) {
  var hoy = clubHoy_();
  var vence = clubFinMesSiguiente_(hoy);
  var hoja = clubLibro_().getSheetByName(CLUB_HOJAS.cupones.nombre);
  clubCuponesDe_(cliente).filter(clubVigente_).forEach(function (c) {
    if (c['Origen'] === 'Bienvenida' || c['Vence'] === vence) return;
    hoja.getRange(c._fila, clubColumnas_('cupones').indexOf('Vence') + 1).setValue(vence);
    c['Vence'] = vence;
  });
}

function clubVigente_(cupon) {
  return cupon['Estado'] === 'Disponible' && clubFecha_(cupon['Vence']) >= clubHoy_();
}

/** Sorteo por chance: con 50, 40 y 10 salen 50, 40 y 10 de cada 100 veces. */
function clubSortear_(premios) {
  var total = premios.reduce(function (s, p) { return s + p.peso; }, 0);
  var tiro = clubAzar_() * total;
  for (var i = 0; i < premios.length; i++) {
    tiro -= premios[i].peso;
    if (tiro < 0) return i;
  }
  return premios.length - 1;
}

function clubDarCupon_(cliente, giro, premio) {
  var usados = clubFilas_('cupones').map(function (r) { return r['Código']; });
  var codigo;
  do {
    codigo = 'DL-';
    for (var i = 0; i < 5; i++) codigo += '23456789ABCDEFGHJKMNPQRSTUVWXYZ'.charAt(Math.floor(clubAzar_() * 31));
  } while (usados.indexOf(codigo) >= 0);
  var hoy = clubHoy_();
  clubAgregar_('cupones', {
    'Código': codigo, 'Fecha': hoy, 'Nombre': cliente['Nombre'], 'WhatsApp': cliente['WhatsApp'],
    'Origen': giro.origen, 'Premio': premio, 'Vence': giro.vence || clubFinMesSiguiente_(hoy), 'Estado': 'Disponible'
  });
  return codigo;
}

function clubTarjeta_(cliente, config, extra) {
  var respuesta = {
    ok: true,
    token: cliente['Token'],
    nombre: cliente['Nombre'].split(' ')[0],
    qr: clubCodigoClienta_(cliente),
    visitas: clubFechasDeVisita_(cliente['WhatsApp']).length,
    cuenta: clubCuentaPublica_(cliente['WhatsApp']),
    movimientos: clubCuenta_(cliente['WhatsApp']).movimientos.slice(-10).reverse(),
    cupones: clubCuponesDe_(cliente).filter(clubVigente_).map(function (c) {
      return { codigo: c['Código'], premio: c['Premio'], bienvenida: c['Origen'] === 'Bienvenida', ruleta: clubEsDeRuleta_(c), noVale: clubNoVale_(c), vence: clubFecha_(c['Vence']) };
    }),
    giros: clubGiros_(cliente, config).map(function (g) {
      return { clave: g.clave, titulo: g.titulo, ruleta: clubNombres_(g.premios) };
    })
  };
  Object.keys(extra || {}).forEach(function (k) { respuesta[k] = extra[k]; });
  return respuesta;
}

/** Devuelve null si el cumpleaños coincide, o el error. Frena a quien prueba fechas. */
function clubVerificarCumple_(cliente, cumple) {
  var cache = CacheService.getScriptCache();
  var clave = 'club_fallos_' + cliente['WhatsApp'];
  var fallos = Number(cache.get(clave)) || 0;
  if (fallos >= CLUB_MAX_FALLOS) {
    return clubError_('bloqueado', 'Demasiados intentos. Probá más tarde o escribile a Dorys por WhatsApp.');
  }
  if (clubPartesCumple_(cliente['Cumpleaños']) === cumple) return null;
  cache.put(clave, String(fallos + 1), CLUB_BLOQUEO_SEGUNDOS);
  return clubError_('cumple', 'El WhatsApp y el cumpleaños no coinciden.');
}

/* ------------------------------------------------------------------
   Datos: validar y normalizar
------------------------------------------------------------------ */
/**
 * Acepta celulares de cualquier país y los lleva a una sola forma (solo dígitos,
 * con país), para que "099 123 456" y "+598 99 123 456" sean la misma persona.
 * Sin código de país se entienden los de Uruguay, los de Brasil con código de
 * área y los de Venezuela que empiezan con 04. Si no se entiende, devuelve vacío.
 */
function clubWhatsapp_(valor) {
  var texto = String(valor || '').trim();
  var n = texto.replace(/\D/g, '');
  if (/^(\+|00)/.test(texto)) return clubConPais_(n.replace(/^00/, ''));
  var m;
  if ((m = n.match(/^0?(9\d{7})$/))) return clubConPais_('598' + m[1]);
  if (/^0?[1-9]{2}9\d{8}$/.test(n)) return clubConPais_('55' + n);
  // Sin el 9 solo se adivina en las áreas de Rio Grande do Sul, que son las de la
  // frontera. En las otras se confunde con celulares de Colombia o de Venezuela.
  if (/^0?5[1345][7-9]\d{7}$/.test(n)) return clubConPais_('55' + n);
  if ((m = n.match(/^0(4\d{9})$/))) return clubConPais_('58' + m[1]);
  // Puso el código de país y se olvidó del +.
  if (/^(598|5[34578])/.test(n)) return clubConPais_(n);
  return '';
}

/** Recibe los dígitos con código de país. Un mismo WhatsApp sale siempre igual. */
function clubConPais_(n) {
  // El 0 que se marca dentro del país no va después del código.
  n = n.replace(/^(598|59[1357]|5[34578])0/, '$1');
  var m;
  if (/^598/.test(n)) return /^5989\d{7}$/.test(n) ? n : '';
  if (/^55/.test(n)) { // Brasil: con o sin el 9 es el mismo celular
    m = n.match(/^55(1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|[89][1-9])(?:9(\d{8})|([6-9]\d{7}))$/);
    return m ? '55' + m[1] + '9' + (m[2] || m[3]) : '';
  }
  if (/^54/.test(n)) { // Argentina: con o sin el 9, y con el 15 después del área
    m = n.match(/^549?0?(11|[23]\d{2,3}?)15(\d{6,8})$/);
    if (m && (m[1] + m[2]).length === 10) return '549' + m[1] + m[2];
    m = n.match(/^549?(\d{10})$/);
    return m ? '549' + m[1] : '';
  }
  if (/^53/.test(n)) return /^53[56]\d{7}$/.test(n) ? n : '';  // Cuba
  if (/^57/.test(n)) return /^573\d{9}$/.test(n) ? n : '';     // Colombia
  if (/^58/.test(n)) return /^584\d{9}$/.test(n) ? n : '';     // Venezuela
  n = n.replace(/^521(\d{10})$/, '52$1');                      // México: con o sin el 1
  return /^[1-9]\d{8,14}$/.test(n) ? n : '';
}

function clubCumple_(dia, mes) {
  var d = Number(dia), m = Number(mes);
  if (!(d % 1 === 0 && m % 1 === 0 && m >= 1 && m <= 12 && d >= 1)) return '';
  if (d > [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]) return '';
  return clubDos_(d) + '/' + clubDos_(m);
}

function clubPartesCumple_(texto) {
  var p = String(texto).split('/');
  return clubCumple_(p[0], p[1]);
}

/** Saca lo que la hoja podría leer como fórmula. */
function clubLimpiar_(valor, max) {
  return String(valor || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ')
    .replace(/^[\s=+\-@']+/, '').trim().slice(0, max);
}

/** Acepta 2027-03-01 y 01/03/2027. Devuelve siempre 2027-03-01, o vacío. */
function clubFecha_(texto) {
  var m, t = String(texto || '').trim();
  if ((m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/))) return t;
  if ((m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) return m[3] + '-' + clubDos_(m[2]) + '-' + clubDos_(m[1]);
  return '';
}

function clubHora_(texto, porDefecto) {
  var m = String(texto || '').match(/^(\d{1,2})(?::(\d{2}))?/);
  return m ? clubDos_(m[1]) + ':' + (m[2] || '00') : porDefecto;
}

function clubSumarDias_(fecha, dias) {
  var p = fecha.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2] + dias)).toISOString().slice(0, 10);
}

/** Que el día exista: el 31/02 no. */
function clubFechaReal_(fecha) { return !!fecha && clubSumarDias_(fecha, 0) === fecha; }

function clubDos_(n) { return ('0' + Number(n)).slice(-2); }
function clubSi_(v) { return /^s[ií]$/i.test(String(v || '').trim()); }
/** Importes de la hoja, aunque alguien los corrija a mano como "1.500". */
function clubNumero_(v) { return Number(String(v || '').replace(/[^\d,-]/g, '').replace(',', '.')) || 0; }
function clubEntero_(v, porDefecto) { var n = parseInt(v, 10); return n > 0 ? n : porDefecto; }
function clubReloj_() { return new Date(); }
function clubAzar_() { return Math.random(); }
function clubHoy_() { return Utilities.formatDate(clubReloj_(), CLUB_ZONA, 'yyyy-MM-dd'); }

/* ------------------------------------------------------------------
   Hoja
------------------------------------------------------------------ */
/* Leer la hoja es lo que más demora. Cada pestaña se lee una sola vez por
   pedido y lo que se escribe se anota también acá. */
var CLUB_MEMORIA = { libro: null, hojas: {} };
function clubOlvidar_() { CLUB_MEMORIA = { libro: null, hojas: {} }; }

function clubLibro_() {
  if (CLUB_MEMORIA.libro) return CLUB_MEMORIA.libro;
  // La misma hoja de las reservas: SHEET_ID ya está definido en Code.gs.
  var libro = typeof SHEET_ID === 'string' && SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  if (!libro) throw new Error('No encuentro la hoja de las reservas: revisá SHEET_ID en Code.gs.');
  CLUB_MEMORIA.libro = libro;
  return libro;
}

/** Filas de una pestaña del club como objetos, por nombre de columna. */
function clubFilas_(clave) { return clubLeer_(clave).filas; }
function clubColumnas_(clave) { return clubLeer_(clave).columnas; }

function clubLeer_(clave) {
  if (CLUB_MEMORIA.hojas[clave]) return CLUB_MEMORIA.hojas[clave];
  var libro = clubLibro_();
  var hoja = libro.getSheetByName(CLUB_HOJAS[clave].nombre);
  if (!hoja) return { columnas: [], filas: [] };
  var valores = hoja.getDataRange().getValues();
  var filas = valores.slice(1).map(function (fila, i) {
    var obj = { _fila: i + 2 };
    valores[0].forEach(function (col, c) {
      obj[col] = clubCelda_(fila[c], libro.getSpreadsheetTimeZone());
    });
    return obj;
  });
  return (CLUB_MEMORIA.hojas[clave] = { columnas: valores[0], filas: filas });
}

/** Lo que hay en una celda, como texto. */
function clubCelda_(v, zona) {
  return v instanceof Date ? Utilities.formatDate(v, zona, v.getFullYear() < 1950 ? 'HH:mm' : 'dd/MM/yyyy') : String(v).trim();
}

function clubAgregar_(clave, datos) {
  var hoja = clubLibro_().getSheetByName(CLUB_HOJAS[clave].nombre);
  var columnas = clubColumnas_(clave);
  var fila = hoja.getLastRow() + 1;
  if (fila > hoja.getMaxRows()) hoja.insertRowAfter(hoja.getMaxRows());
  var nueva = { _fila: fila };
  columnas.forEach(function (c) { nueva[c] = c in datos ? String(datos[c]) : ''; });
  hoja.getRange(fila, 1, 1, columnas.length).setNumberFormat('@')
    .setValues([columnas.map(function (c) { return nueva[c]; })]);
  SpreadsheetApp.flush(); // que el próximo pedido ya la vea
  clubFilas_(clave).push(nueva);
}

/** Cambia un dato de una fila. Si la hoja no tiene esa columna, no hace nada. */
function clubEscribir_(clave, fila, columna, valor) {
  var c = clubColumnas_(clave).indexOf(columna);
  if (c < 0) return;
  clubLibro_().getSheetByName(CLUB_HOJAS[clave].nombre).getRange(fila._fila, c + 1).setValue(valor);
  fila[columna] = valor;
}

function clubConfig_() {
  var config = {};
  clubFilas_('config').forEach(function (f) { config[f['Dato']] = f['Valor']; });
  return config;
}

function clubGuardarConfig_(dato, valor, que) {
  var fila = clubFilas_('config').filter(function (f) { return f['Dato'] === dato; })[0];
  if (!fila) { // un dato que la hoja todavía no tenía
    var inicial = CLUB_CONFIG_INICIAL.filter(function (c) { return c[0] === dato; })[0];
    clubAgregar_('config', { 'Dato': dato, 'Valor': valor, 'Qué es': que || (inicial ? inicial[2] : '') });
    return;
  }
  var hoja = clubLibro_().getSheetByName(CLUB_HOJAS.config.nombre);
  hoja.getRange(fila._fila, CLUB_HOJAS.config.columnas.indexOf('Valor') + 1).setValue(valor);
  fila['Valor'] = String(valor);
}

function clubBuscarCliente_(columna, valor) {
  return clubFilas_('clientes').filter(function (c) { return c[columna] === valor; })[0] || null;
}
function clubPorToken_(token) { return token ? clubBuscarCliente_('Token', String(token)) : null; }
function clubCuponesDe_(cliente) {
  return clubFilas_('cupones').filter(function (r) { return r['WhatsApp'] === cliente['WhatsApp']; });
}

/* ------------------------------------------------------------------
   Respuestas
------------------------------------------------------------------ */
/** De a un pedido por vez: dos registros juntos no pueden sacar dos giros. */
function clubConCandado_(accion) {
  var candado = LockService.getScriptLock();
  if (!candado.tryLock(15000)) return clubError_('ocupado', 'Hay mucha gente a la vez. Probá de nuevo en unos segundos.');
  // Lo leído antes de esperar el turno puede estar viejo: se vuelve a abrir la hoja.
  clubOlvidar_();
  try { return accion(); } finally { candado.releaseLock(); }
}

function clubError_(codigo, mensaje) { return { ok: false, codigo: codigo, mensaje: mensaje }; }
function clubTokenInvalido_() { return clubError_('token', 'Volvé a entrar con tu WhatsApp y tu cumpleaños.'); }

function clubResponder_(accion) {
  var respuesta;
  clubOlvidar_();
  try {
    respuesta = accion();
  } catch (err) {
    console.error('Club: ' + (err && err.stack || err));
    respuesta = clubError_('error', 'Algo falló de nuestro lado. Probá de nuevo en un ratito.');
  }
  return ContentService.createTextOutput(JSON.stringify(respuesta)).setMimeType(ContentService.MimeType.JSON);
}
