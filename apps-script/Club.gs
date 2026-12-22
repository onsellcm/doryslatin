/**
 * CLUB DORYS LATIN: registro, regalo de bienvenida, ruleta y check-in por QR.
 *
 * Este archivo va en el MISMO proyecto de Apps Script que las reservas, como un
 * archivo nuevo. No toca las pestañas "reservas" ni "Reseñas". Todo lo que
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
var CLUB_MAX_FALLOS = 5;            // intentos de cumpleaños errado por WhatsApp
var CLUB_BLOQUEO_SEGUNDOS = 6 * 60 * 60;
var CLUB_PAGINA_INICIAL = 'https://onsellcm.github.io/doryslatin/club.html';
var CLUB_CARTEL = 'https://onsellcm.github.io/doryslatin/cartel-qr.html';

var CLUB_HOJAS = {
  config: { nombre: 'Club Config', columnas: ['Dato', 'Valor', 'Qué es'] },
  ruleta: { nombre: 'Club Ruleta', columnas: ['Premio', 'Peso', 'Da regalo', 'Días de validez', 'Activo'] },
  clientes: { nombre: 'Club Clientes', columnas: ['Fecha', 'Nombre', 'WhatsApp', 'Email', 'Cumpleaños', 'Token'] },
  regalos: { nombre: 'Club Regalos', columnas: ['Código', 'Fecha', 'Nombre', 'WhatsApp', 'Origen', 'Regalo', 'Vence', 'Estado'] },
  visitas: { nombre: 'Club Visitas', columnas: ['Fecha', 'Hora', 'Nombre', 'WhatsApp'] }
};

var CLUB_CONFIG_INICIAL = [
  ['Club abierto', 'NO', 'Poné SI cuando el regalo y los premios estén definidos. Con NO la página dice "Muy pronto".'],
  ['Regalo de bienvenida', '', 'Lo que recibe cada persona al anotarse. Uno por WhatsApp. Si está vacío, el club no abre.'],
  ['Bienvenida: días de validez', '30', 'Cuántos días tiene para usar el regalo de bienvenida.'],
  ['Cumpleaños: días para girar', '7', 'Cuántos días tiene para girar la ruleta, contando el día del cumpleaños.'],
  ['Promo: nombre', '', 'Para habilitar un giro por promo. Un giro por persona y por nombre de promo. Vacío = sin promo.'],
  ['Promo: desde', '', 'Primer día de la promo, por ejemplo 01/03/2027.'],
  ['Promo: hasta', '', 'Último día de la promo, por ejemplo 08/03/2027.'],
  ['Check-in: desde', '08:00', 'Antes de esta hora el QR no marca visitas.'],
  ['Check-in: hasta', '21:00', 'Después de esta hora el QR no marca visitas.'],
  ['Página del club', CLUB_PAGINA_INICIAL, 'Dirección de la página del club. Si la cambiás, corré clubInstalar otra vez y reimprimí el QR.'],
  ['Clave del QR', '', 'Se crea sola. Si la borrás y corrés clubInstalar, se crea otra y el cartel viejo deja de servir.'],
  ['Link del QR', '', 'Se completa solo. Es lo que abre el QR del salón.'],
  ['Cartel para imprimir', '', 'Se completa solo. Abrilo y tocá Imprimir.']
];

/* ------------------------------------------------------------------
   Instalación: se corre una vez a mano desde el editor. Se puede repetir:
   crea lo que falta y nunca pisa lo que ya está escrito.
------------------------------------------------------------------ */
function clubInstalar() {
  var libro = clubLibro_();
  Object.keys(CLUB_HOJAS).forEach(function (clave) {
    var def = CLUB_HOJAS[clave];
    if (libro.getSheetByName(def.nombre)) return;
    // Al final, para no cambiar el orden de las pestañas que ya existen.
    var hoja = libro.insertSheet(def.nombre, libro.getSheets().length);
    // Texto plano: así la hoja no convierte teléfonos ni fechas por su cuenta.
    hoja.getRange(1, 1, hoja.getMaxRows(), def.columnas.length).setNumberFormat('@');
    hoja.getRange(1, 1, 1, def.columnas.length).setValues([def.columnas]).setFontWeight('bold');
    hoja.setFrozenRows(1);
    if (clave === 'regalos') {
      hoja.getRange(2, def.columnas.indexOf('Estado') + 1, hoja.getMaxRows() - 1, 1).setDataValidation(
        SpreadsheetApp.newDataValidation().requireValueInList(['Disponible', 'Usado', 'Sin premio'], true).build());
    }
  });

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
}

/* ------------------------------------------------------------------
   Entrada: se llaman desde doGet y doPost de las reservas.
------------------------------------------------------------------ */
function clubGet(e) {
  if (!e || !e.parameter || e.parameter.action !== 'club_estado') return null;
  return clubResponder_(function () {
    return { ok: true, club: true, abierto: clubAbierto_(clubConfig_()) };
  });
}

function clubPost(e) {
  var datos;
  try { datos = JSON.parse(e.postData.contents); } catch (err) { return null; }
  if (!datos || typeof datos.action !== 'string' || datos.action.indexOf('club_') !== 0) return null;

  return clubResponder_(function () {
    var config = clubConfig_();
    if (!clubAbierto_(config)) return clubError_('cerrado', 'El club todavía no abrió. ¡Muy pronto!');
    switch (datos.action) {
      case 'club_registro': return clubConCandado_(function () { return clubRegistrar_(datos, config); });
      case 'club_checkin': return clubConCandado_(function () { return clubCheckin_(datos, config); });
      case 'club_girar': return clubConCandado_(function () { return clubGirar_(datos, config); });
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

  if (nombre.length < 2) return clubError_('nombre', 'Escribí tu nombre.');
  if (!whatsapp) return clubError_('whatsapp', 'Revisá el WhatsApp. Si no es de Uruguay, escribilo con el código de país.');
  if (!cumple) return clubError_('cumple', 'Elegí el día y el mes de tu cumpleaños.');
  if (email && !/^[a-z0-9][^\s@<>"',;]*@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)) {
    return clubError_('email', 'Revisá el correo, parece que le falta algo.');
  }

  var existente = clubBuscarCliente_('WhatsApp', whatsapp);
  if (existente) {
    // Mismo WhatsApp: nunca hay un segundo regalo. Si el cumpleaños coincide, es
    // la misma persona y se le muestra la tarjeta que ya tenía.
    var fallo = clubVerificarCumple_(existente, cumple);
    if (!fallo) return clubTarjeta_(existente, config, { yaEstaba: true });
    if (fallo.codigo === 'bloqueado') return fallo;
    return clubError_('ya_registrada', 'Ese WhatsApp ya está en el club y ya tuvo su regalo. Si es tuyo, revisá la fecha de cumpleaños.');
  }

  var cliente = {
    'Fecha': clubHoy_(), 'Nombre': nombre, 'WhatsApp': whatsapp,
    'Email': email, 'Cumpleaños': cumple, 'Token': Utilities.getUuid()
  };
  clubAgregar_('clientes', cliente);
  clubDarRegalo_(cliente, 'Bienvenida', config['Regalo de bienvenida'], clubEntero_(config['Bienvenida: días de validez'], 30));
  return clubTarjeta_(cliente, config, { nueva: true });
}

function clubRecuperar_(datos, config) {
  var whatsapp = clubWhatsapp_(datos.whatsapp);
  var cumple = clubCumple_(datos.dia, datos.mes);
  if (!whatsapp) return clubError_('whatsapp', 'Revisá el WhatsApp. Si no es de Uruguay, escribilo con el código de país.');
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
    if (!whatsapp) return clubError_('whatsapp', 'Revisá el WhatsApp. Si no es de Uruguay, escribilo con el código de país.');
    cliente = clubBuscarCliente_('WhatsApp', whatsapp);
    if (!cliente) return clubError_('no_registrada', 'Ese WhatsApp todavía no está en el club. ¡Anotate y llevate tu regalo!');
  }

  var hoy = clubHoy_();
  var yaMarcada = clubFilas_('visitas').some(function (v) {
    return v['WhatsApp'] === cliente['WhatsApp'] && clubFecha_(v['Fecha']) === hoy;
  });
  if (!yaMarcada) {
    clubAgregar_('visitas', { 'Fecha': hoy, 'Hora': hora, 'Nombre': cliente['Nombre'], 'WhatsApp': cliente['WhatsApp'] });
  }
  // Solo con el número no se muestra el nombre ni los regalos de nadie.
  if (!datos.token) return { ok: true, yaMarcada: yaMarcada };
  return clubTarjeta_(cliente, config, { yaMarcada: yaMarcada });
}

function clubGirar_(datos, config) {
  var cliente = clubPorToken_(datos.token);
  if (!cliente) return clubTokenInvalido_();
  var disponible = clubGiros_(cliente, config).filter(function (g) { return g.clave === datos.giro; })[0];
  if (!disponible) return clubError_('sin_giro', 'Ese giro ya se usó o venció.');

  var premios = clubPremios_();
  var indice = clubSortear_(premios);
  var premio = premios[indice];
  clubDarRegalo_(cliente, disponible.origen, premio.nombre, premio.dias, premio.daRegalo ? 'Disponible' : 'Sin premio');
  return clubTarjeta_(cliente, config, { indice: indice, premio: premio.nombre, gano: premio.daRegalo });
}

/* ------------------------------------------------------------------
   Reglas
------------------------------------------------------------------ */
function clubAbierto_(config) {
  return clubSi_(config['Club abierto']) && !!config['Regalo de bienvenida'];
}

/** Giros que la persona tiene ahora: registro, cumpleaños y promo. Uno de cada uno. */
function clubGiros_(cliente, config) {
  if (clubPremios_().length < 2) return [];
  var hoy = clubHoy_();
  var giros = [{ clave: 'registro', origen: 'Ruleta registro', titulo: 'Tu giro por anotarte' }];

  // Se mira también el año pasado, por los cumpleaños de fin de diciembre.
  var anio = Number(hoy.slice(0, 4));
  var dias = clubEntero_(config['Cumpleaños: días para girar'], 7);
  [anio, anio - 1].forEach(function (a) {
    var dia = clubDiaCumple_(cliente['Cumpleaños'], a);
    // Tiene que estar anotada desde antes: si no, cualquiera dice "hoy cumplo".
    if (dia && hoy >= dia && hoy < clubSumarDias_(dia, dias) && clubFecha_(cliente['Fecha']) < dia) {
      giros.push({ clave: 'cumple', origen: 'Ruleta cumpleaños ' + a, titulo: '¡Feliz cumple! Girá la ruleta' });
    }
  });

  var promo = config['Promo: nombre'];
  var desde = clubFecha_(config['Promo: desde']);
  var hasta = clubFecha_(config['Promo: hasta']);
  if (promo && desde && hasta && hoy >= desde && hoy <= hasta) {
    giros.push({ clave: 'promo', origen: 'Ruleta promo ' + promo, titulo: promo });
  }

  var usados = clubRegalosDe_(cliente).map(function (r) { return r['Origen']; });
  return giros.filter(function (g) { return usados.indexOf(g.origen) < 0; });
}

function clubPremios_() {
  return clubFilas_('ruleta').map(function (f) {
    return {
      nombre: f['Premio'],
      peso: Number(f['Peso'].replace(',', '.')) || 0,
      daRegalo: clubSi_(f['Da regalo']),
      dias: clubEntero_(f['Días de validez'], 30),
      activo: clubSi_(f['Activo'])
    };
  }).filter(function (p) { return p.nombre && p.activo && p.peso > 0; });
}

/** Sorteo por peso: un premio con peso 30 sale el triple que uno con peso 10. */
function clubSortear_(premios) {
  var total = premios.reduce(function (s, p) { return s + p.peso; }, 0);
  var tiro = clubAzar_() * total;
  for (var i = 0; i < premios.length; i++) {
    tiro -= premios[i].peso;
    if (tiro < 0) return i;
  }
  return premios.length - 1;
}

function clubDarRegalo_(cliente, origen, regalo, dias, estado) {
  var usados = clubFilas_('regalos').map(function (r) { return r['Código']; });
  var codigo;
  do {
    codigo = 'DL-';
    for (var i = 0; i < 5; i++) codigo += '23456789ABCDEFGHJKMNPQRSTUVWXYZ'.charAt(Math.floor(clubAzar_() * 31));
  } while (usados.indexOf(codigo) >= 0);
  var hoy = clubHoy_();
  clubAgregar_('regalos', {
    'Código': codigo, 'Fecha': hoy, 'Nombre': cliente['Nombre'], 'WhatsApp': cliente['WhatsApp'],
    'Origen': origen, 'Regalo': regalo, 'Vence': clubSumarDias_(hoy, dias), 'Estado': estado || 'Disponible'
  });
}

function clubTarjeta_(cliente, config, extra) {
  var hoy = clubHoy_();
  var respuesta = {
    ok: true,
    token: cliente['Token'],
    nombre: cliente['Nombre'].split(' ')[0],
    visitas: clubFilas_('visitas').filter(function (v) { return v['WhatsApp'] === cliente['WhatsApp']; }).length,
    regalos: clubRegalosDe_(cliente).filter(function (r) {
      return r['Estado'] === 'Disponible' && clubFecha_(r['Vence']) >= hoy;
    }).map(function (r) {
      return { codigo: r['Código'], regalo: r['Regalo'], origen: r['Origen'], vence: clubFecha_(r['Vence']) };
    }),
    giros: clubGiros_(cliente, config).map(function (g) { return { clave: g.clave, titulo: g.titulo }; }),
    ruleta: clubPremios_().map(function (p) { return p.nombre; })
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
 * Lleva el número a una sola forma (solo dígitos, con país), para que
 * "099 123 456" y "+598 99 123 456" sean la misma persona.
 * Sin código de país se toma como celular de Uruguay o de Brasil.
 */
function clubWhatsapp_(valor) {
  var n = String(valor || '').replace(/\D/g, '').replace(/^00/, '');
  var conPais = /^\s*(\+|00)/.test(String(valor || ''));
  var m;
  if ((m = n.match(/^(?:598)?0?(9\d{7})$/))) return '598' + m[1];
  if (/^598/.test(n)) return '';
  // Brasil: DDD + 9 + 8 dígitos. A los números viejos se les agrega el 9.
  if ((!conPais || /^55/.test(n)) && (m = n.match(/^(?:55)?0?([1-9]\d)9?([6-9]\d{7})$/))) return '55' + m[1] + '9' + m[2];
  // Argentina: con o sin el 9 de celular es el mismo WhatsApp.
  if ((m = n.match(/^549?(\d{10})$/))) return '549' + m[1];
  if (conPais && /^[1-9]\d{9,14}$/.test(n)) return n;
  return '';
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

/** Día del cumpleaños en ese año. El 29/02 se festeja el 28 si no es bisiesto. */
function clubDiaCumple_(texto, anio) {
  var c = clubPartesCumple_(texto);
  if (!c) return '';
  if (c === '29/02' && new Date(Date.UTC(anio, 1, 29)).getUTCMonth() !== 1) c = '28/02';
  return anio + '-' + c.slice(3) + '-' + c.slice(0, 2);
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

function clubDos_(n) { return ('0' + Number(n)).slice(-2); }
function clubSi_(v) { return /^s[ií]$/i.test(String(v || '').trim()); }
function clubEntero_(v, porDefecto) { var n = parseInt(v, 10); return n > 0 ? n : porDefecto; }
function clubReloj_() { return new Date(); }
function clubAzar_() { return Math.random(); }
function clubHoy_() { return Utilities.formatDate(clubReloj_(), CLUB_ZONA, 'yyyy-MM-dd'); }

/* ------------------------------------------------------------------
   Hoja
------------------------------------------------------------------ */
function clubLibro_() {
  // Si el script de las reservas no está pegado a la hoja, se guarda el ID de la
  // hoja en Configuración del proyecto > Propiedades del script > CLUB_HOJA_ID.
  var id = PropertiesService.getScriptProperties().getProperty('CLUB_HOJA_ID');
  var libro = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!libro) throw new Error('No encuentro la hoja: guardá su ID en la propiedad del script CLUB_HOJA_ID.');
  return libro;
}

/** Filas de una pestaña del club como objetos, por nombre de columna. */
function clubFilas_(clave) {
  var libro = clubLibro_();
  var hoja = libro.getSheetByName(CLUB_HOJAS[clave].nombre);
  if (!hoja || hoja.getLastRow() < 2) return [];
  var valores = hoja.getRange(1, 1, hoja.getLastRow(), hoja.getLastColumn()).getValues();
  var zona = libro.getSpreadsheetTimeZone();
  return valores.slice(1).map(function (fila, i) {
    var obj = { _fila: i + 2 };
    valores[0].forEach(function (col, c) {
      var v = fila[c];
      obj[col] = v instanceof Date ? Utilities.formatDate(v, zona, v.getFullYear() < 1950 ? 'HH:mm' : 'dd/MM/yyyy') : String(v).trim();
    });
    return obj;
  });
}

function clubAgregar_(clave, datos) {
  var hoja = clubLibro_().getSheetByName(CLUB_HOJAS[clave].nombre);
  var columnas = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0];
  var fila = hoja.getLastRow() + 1;
  if (fila > hoja.getMaxRows()) hoja.insertRowAfter(hoja.getMaxRows());
  hoja.getRange(fila, 1, 1, columnas.length).setNumberFormat('@')
    .setValues([columnas.map(function (c) { return c in datos ? String(datos[c]) : ''; })]);
  SpreadsheetApp.flush(); // que el próximo pedido ya la vea
}

function clubConfig_() {
  var config = {};
  clubFilas_('config').forEach(function (f) { config[f['Dato']] = f['Valor']; });
  return config;
}

function clubGuardarConfig_(dato, valor) {
  var fila = clubFilas_('config').filter(function (f) { return f['Dato'] === dato; })[0];
  var hoja = clubLibro_().getSheetByName(CLUB_HOJAS.config.nombre);
  hoja.getRange(fila._fila, CLUB_HOJAS.config.columnas.indexOf('Valor') + 1).setValue(valor);
}

function clubBuscarCliente_(columna, valor) {
  return clubFilas_('clientes').filter(function (c) { return c[columna] === valor; })[0] || null;
}
function clubPorToken_(token) { return token ? clubBuscarCliente_('Token', String(token)) : null; }
function clubRegalosDe_(cliente) {
  return clubFilas_('regalos').filter(function (r) { return r['WhatsApp'] === cliente['WhatsApp']; });
}

/* ------------------------------------------------------------------
   Respuestas
------------------------------------------------------------------ */
/** De a un pedido por vez: dos registros juntos no pueden sacar dos regalos. */
function clubConCandado_(accion) {
  var candado = LockService.getScriptLock();
  if (!candado.tryLock(15000)) return clubError_('ocupado', 'Hay mucha gente a la vez. Probá de nuevo en unos segundos.');
  try { return accion(); } finally { candado.releaseLock(); }
}

function clubError_(codigo, mensaje) { return { ok: false, codigo: codigo, mensaje: mensaje }; }
function clubTokenInvalido_() { return clubError_('token', 'Volvé a entrar con tu WhatsApp y tu cumpleaños.'); }

function clubResponder_(accion) {
  var respuesta;
  try {
    respuesta = accion();
  } catch (err) {
    console.error('Club: ' + (err && err.stack || err));
    respuesta = clubError_('error', 'Algo falló de nuestro lado. Probá de nuevo en un ratito.');
  }
  return ContentService.createTextOutput(JSON.stringify(respuesta)).setMimeType(ContentService.MimeType.JSON);
}
