/* Se corre con: node --test */
const test = require('node:test');
const assert = require('node:assert/strict');
const { crearEntorno } = require('./entorno.js');

const ANA = { action: 'club_registro', nombre: 'Ana Prueba', whatsapp: '099 123 456', dia: '20', mes: '3', email: 'ana@ejemplo.com' };

test('las reservas siguen igual: el club ignora lo que no es suyo', () => {
  const e = crearEntorno().abrir();
  const antes = JSON.stringify(['Club Clientes', 'Club Cupones', 'Club Visitas'].map(e.filas));
  assert.equal(e.crudo({ action: 'reserva', nombre: 'Eva', whatsapp: '098111222' }), 'POST de reservas');
  assert.equal(JSON.stringify(e.filas('reservas')), '[["hoy","Eva","098111222"]]');
  assert.equal(e.ctx.doGet({ parameter: { action: 'disponibilidad' } }), 'GET de reservas');
  assert.equal(e.ctx.doGet({ parameter: {} }), 'GET de reservas');
  assert.equal(e.ctx.clubPost({ postData: { contents: 'esto no es json' } }), null);
  assert.equal(e.ctx.clubPost({}), null);
  assert.equal(JSON.stringify(['Club Clientes', 'Club Cupones', 'Club Visitas'].map(e.filas)), antes);
});

const MAYOR = '30% en el servicio que elijas'; // el premio más alto de las ruletas
const CARTAS = [
  [10, 25, 10, ''],
  [10, 30, 10, 'Bronce'],
  [15, 35, 15, ''],
  [15, 40, 15, 'Plata'],
  [20, 45, 20, ''],
  [20, 50, 25, 'Oro'],
].map(([mitad, porcentaje, grandes, nivel], i) => ({
  numero: i + 1, mitad, premio: `${porcentaje}% en el servicio que elijas (${grandes}% en micropigmentación o Powder Brows)`, porcentaje, grandes, nivel,
}));

test('una reserva funciona aunque el club no esté instalado', () => {
  const e = crearEntorno();
  assert.equal(e.crudo({ action: 'reserva', nombre: 'Eva', whatsapp: '1' }), 'POST de reservas');
  assert.deepEqual(JSON.parse(e.ctx.doGet({ parameter: { action: 'club_estado' } }).texto), { ok: true, club: true, abierto: false, version: e.ctx.CLUB_VERSION, cashback: 5, cartas: CARTAS, dobles: [] });
});

test('instalar agrega pestañas al final y repetirlo no pisa nada', () => {
  const e = crearEntorno().abrir();
  assert.deepEqual(e.hojas.map(h => h.nombre).slice(0, 2), ['reservas', 'Reseñas']);
  const clave = e.config('Clave del QR');
  const foto = JSON.stringify(e.hojas);
  e.ctx.clubInstalar();
  assert.equal(JSON.stringify(e.hojas), foto);
  assert.ok(clave.length >= 16);
  assert.ok(e.config('Link del QR').endsWith('?k=' + clave));
  assert.equal(decodeURIComponent(e.config('Cartel para imprimir').split('#')[1]), e.config('Link del QR'));
});

test('cerrado hasta que Dorys diga SI', () => {
  const e = crearEntorno();
  e.ctx.clubInstalar();
  assert.equal(e.post(ANA).codigo, 'cerrado');
  e.config('Club abierto', 'SI');
  assert.equal(e.post(ANA).ok, true);
});

test('un solo giro de bienvenida por WhatsApp, lo escriban como lo escriban', () => {
  const e = crearEntorno().abrir();
  const primera = e.post(ANA);
  assert.equal(primera.nueva, true);
  assert.deepEqual(primera.giros.map(g => g.clave), ['bienvenida']);
  assert.equal(e.post({ action: 'club_girar', token: primera.token, giro: 'bienvenida' }).cupones.length, 1);
  for (const whatsapp of ['099123456', '99123456', '+598 99 123 456', '00598 99-123-456', '598099123456', ' (099) 123.456 ']) {
    const r = e.post({ ...ANA, nombre: 'Otra', whatsapp });
    assert.equal(r.yaEstaba, true, whatsapp);
    assert.equal(r.token, primera.token);
    assert.deepEqual(r.giros, []);
  }
  const otra = e.post({ ...ANA, whatsapp: '+59899123456', dia: '1', mes: '1' });
  assert.equal(otra.codigo, 'ya_registrada');
  assert.equal(otra.token, undefined);
  assert.equal(e.filas('Club Clientes').length, 1);
  assert.equal(e.filas('Club Cupones').length, 1);
});

test('dos pedidos a la vez: se escribe solo con el candado tomado', () => {
  const e = crearEntorno().abrir();
  const real = e.ctx.clubAgregar_;
  e.ctx.clubAgregar_ = (...a) => { assert.equal(e.candado.tomado, true); return real(...a); };
  const r = e.post(ANA);
  e.post({ action: 'club_checkin', k: e.config('Clave del QR'), token: r.token });
  e.post({ action: 'club_girar', token: r.token, giro: 'bienvenida' });
  assert.equal(e.candado.veces, 3);
  assert.equal(e.candado.tomado, false);
  e.candado.ocupado = true;
  assert.equal(e.post({ ...ANA, whatsapp: '098765432' }).codigo, 'ocupado');
  assert.equal(e.filas('Club Clientes').length, 1);
});

test('celulares de cualquier país, siempre en una sola forma', () => {
  const { ctx } = crearEntorno();
  const formas = {
    '59899123456': ['099 123 456', '99123456', '+598 99 123 456', '00598 99123456', '598 099 123 456', '+598 099 123 456'],
    '5555999991234': ['55 99999-1234', '55 9999-1234', '055 99999 1234', '+55 55 99999-1234', '+55 (55) 9999-1234', '5555999991234', '555599991234', '0055 55 99999 1234', '+55 055 99999 1234'],
    '5511943215678': ['11 94321-5678', '+55 11 94321 5678'],
    '5353123456': ['+53 5 3123456', '53 53123456', '0053 53123456'],
    '5363123456': ['+53 63123456', '53 63123456'],
    '584141234567': ['+58 414 1234567', '+58 0414-1234567', '0414-1234567', '58 414 1234567'],
    '584169123456': ['+58 416 9123456', '0416 9123456'],
    '573169123456': ['+57 316 9123456', '57 316 9123456', '0057 316 912 3456'],
    '5491112345678': ['+54 9 11 1234 5678', '+54 11 1234 5678', '+54 11 15 1234 5678', '+54 011 15 1234 5678', '5491112345678'],
    '5493415123456': ['+54 9 341 512 3456', '+54 341 15 512 3456', '+54 0341 15 512 3456'],
    '525512345678': ['+52 1 55 1234 5678', '+52 55 1234 5678'],
    '595981123456': ['+595 981 123456', '+595 0981 123456'],
    '13059876543': ['+1 305 987 6543'], '34612345678': ['+34 612 345 678'], '56912345678': ['+56 9 1234 5678'],
    // Sin código de país podrían ser de varios lugares: se pide el código.
    '': ['', '123', 'hola', '4622 1234', '59832456226', '316 912 3456', '416 9123456', '305 987 6543', '53123456', '+55 20 99999 1234', '+53 123'],
  };
  for (const [salida, entradas] of Object.entries(formas)) {
    for (const entrada of entradas) assert.equal(ctx.clubWhatsapp_(entrada), salida, entrada);
  }
});

test('personas de afuera se anotan una sola vez, aunque escriban distinto', () => {
  const e = crearEntorno().abrir();
  const pares = [['+53 53123456', '53 5312 3456'], ['+58 414 1234567', '0414-1234567'], ['+57 316 9123456', '57 3169123456'], ['55 99999-1234', '+55 55 9999-1234']];
  for (const [una, otra] of pares) {
    assert.equal(e.post({ ...ANA, whatsapp: una }).nueva, true, una);
    assert.equal(e.post({ ...ANA, whatsapp: otra }).yaEstaba, true, otra);
  }
  assert.equal(e.filas('Club Clientes').length, pares.length);
  const r = e.post({ ...ANA, whatsapp: '316 912 3456' });
  assert.equal(r.codigo, 'whatsapp');
  assert.match(r.mensaje, /código de país/);
});

test('datos inválidos no crean nada', () => {
  const e = crearEntorno().abrir();
  assert.equal(e.post({ ...ANA, nombre: ' ' }).codigo, 'nombre');
  assert.equal(e.post({ ...ANA, whatsapp: '12' }).codigo, 'whatsapp');
  assert.equal(e.post({ ...ANA, dia: '31', mes: '2' }).codigo, 'cumple');
  assert.equal(e.post({ ...ANA, dia: '' }).codigo, 'cumple');
  assert.equal(e.post({ ...ANA, email: 'ana@' }).codigo, 'email');
  assert.equal(e.post({ ...ANA, email: ' ' }).codigo, 'email');
  for (const nombre of ['Ana', 'Ana P', 'Ana 22', 'Ana .']) assert.equal(e.post({ ...ANA, nombre }).codigo, 'nombre', nombre);
  assert.equal(e.filas('Club Clientes').length, 0);
  e.post({ ...ANA, nombre: '=HYPERLINK("xx") Pérez' });
  assert.equal(e.filas('Club Clientes')[0][1], 'HYPERLINK("xx") Pérez');
});

test('quien se anotó sin apellido ni correo sigue entrando a su tarjeta', () => {
  const e = crearEntorno().abrir();
  const { token } = e.post(ANA);
  e.filas('Club Clientes')[0][1] = 'Ana';
  e.filas('Club Clientes')[0][3] = '';
  assert.ok(e.post({ action: 'club_tarjeta', token }).ok);
  assert.ok(e.post({ ...ANA, action: 'club_recuperar' }).ok);
  assert.ok(e.post({ ...ANA, nombre: 'Ana', email: '' }).yaEstaba);
  assert.equal(e.filas('Club Clientes').length, 1);
});

test('probar cumpleaños ajenos se bloquea', () => {
  const e = crearEntorno().abrir();
  e.post(ANA);
  const intento = dia => e.post({ action: 'club_recuperar', whatsapp: ANA.whatsapp, dia, mes: 1 });
  for (let d = 1; d <= 5; d++) assert.equal(intento(d).codigo, 'cumple');
  assert.equal(intento(6).codigo, 'bloqueado');
  assert.equal(e.post({ action: 'club_recuperar', whatsapp: ANA.whatsapp, dia: 20, mes: 3 }).codigo, 'bloqueado');
});

test('la ruleta la decide el servidor y la bienvenida se gira una vez', () => {
  const e = crearEntorno().abrir();
  const { token, giros } = e.post(ANA);
  assert.deepEqual(giros[0].ruleta, ['5% de descuento', '10% de descuento', MAYOR]);
  e.azar = () => 0;
  const r = e.post({ action: 'club_girar', token, giro: 'bienvenida', indice: 1, premio: 'Un auto' });
  assert.equal(r.premio, '5% de descuento');
  assert.equal(r.indice, 0);
  assert.equal(r.cupones.length, 1);
  assert.equal(r.cupones[0].bienvenida, true);
  assert.deepEqual(r.giros, []);
  assert.equal(e.post({ action: 'club_girar', token, giro: 'bienvenida' }).codigo, 'sin_giro');
  assert.equal(e.post({ action: 'club_girar', token, giro: 'cumple' }).codigo, 'sin_giro');
  assert.equal(e.post({ action: 'club_girar', token: 'x', giro: 'bienvenida' }).codigo, 'token');
  assert.equal(e.filas('Club Cupones').length, 1);
});

test('chances: cada giro usa las de su columna', () => {
  const e = crearEntorno().abrir();
  const contar = columna => {
    const premios = e.ctx.clubPremios_(columna), n = {};
    for (let i = 0; i < 9000; i++) {
      e.azar = () => (i + 0.5) / 9000;
      const p = premios[e.ctx.clubSortear_(premios)].nombre;
      n[p] = (n[p] || 0) + 1;
    }
    return n;
  };
  const base = { '5% de descuento': 4500, '10% de descuento': 3600, [MAYOR]: 900 };
  assert.deepEqual(contar('Chance'), base);
  assert.deepEqual(contar('Chance en bienvenida'), base);
  assert.deepEqual(contar('Chance en cumpleaños'), { '10% de descuento': 4500, '15% de descuento': 2700, '20% de descuento': 900, [MAYOR]: 900 });
  e.filas('Club Premios')[0][4] = 'NO';
  e.filas('Club Premios')[4][2] = '0';
  e.ctx.clubOlvidar_();
  assert.deepEqual(contar('Chance en bienvenida'), { '10% de descuento': 9000 });
});

test('actualizar un club ya instalado: agrega lo nuevo una vez y respeta lo cargado', () => {
  const e = crearEntorno({ ahora: '2027-01-05T15:00:00Z' }).abrir();
  const { token } = e.post(ANA);
  e.post({ action: 'club_girar', token, giro: 'bienvenida' });
  const viejos = [
    ['Premio', 'Chance', 'Chance en bienvenida', 'Activo'],
    ['5% de descuento', '60', '55', 'SI'],   // chances cambiadas a mano
    ['10% de descuento', '40', '40', 'NO'],  // apagado a mano
    ['Servicio chico gratis', '10', '0', 'SI'],
    ['Esmaltado', '7', '3', 'SI'],           // premio propio sin %: nada puede ser gratis, no sale
  ];
  e.hoja('Club Premios').filas = viejos.map(f => [...f]);
  const resto = () => JSON.stringify(e.hojas.filter(h => h.nombre !== 'Club Premios'));
  const antes = resto();

  // Publicado antes de actualizar la hoja: el cumpleaños sigue con las chances generales.
  e.ahora = new Date('2027-03-05T15:00:00Z');
  assert.deepEqual(e.post({ action: 'club_tarjeta', token }).giros[0].ruleta, ['5% de descuento', MAYOR]);

  e.ctx.clubInstalar();
  assert.equal(resto(), antes);
  assert.deepEqual(e.hoja('Club Premios').filas.map(f => [...f]), [
    ['Premio', 'Chance', 'Chance en bienvenida', 'Chance en cumpleaños', 'Activo'],
    ['5% de descuento', '60', '55', '0', 'SI'],
    ['10% de descuento', '40', '40', '50', 'NO'],
    [MAYOR, '10', '10', '10', 'SI'],
    ['Esmaltado', '7', '3', '7', 'SI'],
    ['15% de descuento', '0', '0', '30', 'SI'],
    ['20% de descuento', '0', '0', '10', 'SI'],
  ]);
  assert.deepEqual(e.post({ action: 'club_tarjeta', token }).giros[0].ruleta, [MAYOR, '15% de descuento', '20% de descuento']);

  // Repetirlo no pisa lo que se cambie después.
  e.filas('Club Premios')[2][2] = '0';
  e.hoja('Club Premios').filas.pop();
  const foto = JSON.stringify(e.hojas);
  e.ctx.clubInstalar();
  assert.equal(JSON.stringify(e.hojas), foto);
});

test('bienvenida: giro y cupón vencen a los 30 días del registro, aunque haya visitas', () => {
  const e = crearEntorno().abrir();
  const k = e.config('Clave del QR');
  const { token } = e.post(ANA);                                                  // 10/03
  const sinGirar = e.post({ ...ANA, whatsapp: '098111222', mes: 7 }).token;
  e.ahora = new Date('2027-03-25T15:00:00Z');
  const r = e.post({ action: 'club_girar', token, giro: 'bienvenida' });
  assert.equal(r.cupones[0].vence, '2027-04-09');
  e.ahora = new Date('2027-04-09T15:00:00Z');
  assert.equal(e.post({ action: 'club_checkin', token, k }).cupones[0].vence, '2027-04-09');
  assert.equal(e.post({ action: 'club_tarjeta', token: sinGirar }).giros.length, 1);
  e.ahora = new Date('2027-04-10T15:00:00Z');
  assert.equal(e.post({ action: 'club_tarjeta', token }).cupones.length, 0);
  assert.equal(e.post({ action: 'club_tarjeta', token: sinGirar }).giros.length, 0);
});

test('cumpleaños: un giro en todo el mes, una vez por año', () => {
  const e = crearEntorno({ ahora: '2027-01-05T15:00:00Z' }).abrir();
  const { token } = e.post(ANA);
  const giros = fecha => { e.ahora = new Date(fecha); return e.post({ action: 'club_tarjeta', token }).giros.map(g => g.clave); };
  assert.deepEqual(giros('2027-03-01T02:59:00Z'), []);          // 28/02 a las 23:59 en Uruguay
  assert.deepEqual(giros('2027-03-01T03:01:00Z'), ['cumple']);  // 01/03 a las 00:01
  assert.deepEqual(giros('2027-04-01T02:59:00Z'), ['cumple']);
  assert.deepEqual(giros('2027-04-01T03:01:00Z'), []);
  e.ahora = new Date('2027-03-21T15:00:00Z');
  e.azar = () => 0.95;
  assert.equal(e.post({ action: 'club_girar', token, giro: 'cumple' }).premio, MAYOR);
  assert.equal(e.post({ action: 'club_girar', token, giro: 'cumple' }).codigo, 'sin_giro');
  assert.deepEqual(giros('2028-03-20T15:00:00Z'), ['cumple']);
});

test('cumpleaños: quien se anota en su mes recibe la bienvenida, y el de cumpleaños al año siguiente', () => {
  const e = crearEntorno().abrir();
  const { token, giros } = e.post(ANA);
  assert.deepEqual(giros.map(g => g.clave), ['bienvenida']);
  assert.equal(e.post({ action: 'club_girar', token, giro: 'cumple' }).codigo, 'sin_giro');
  e.ahora = new Date('2028-03-01T15:00:00Z');
  assert.deepEqual(e.post({ action: 'club_tarjeta', token }).giros.map(g => g.clave), ['cumple']);
});

test('con el mismo WhatsApp no hay otro giro de cumpleaños cambiando la fecha', () => {
  const e = crearEntorno({ ahora: '2027-01-05T15:00:00Z' }).abrir();
  const { token } = e.post(ANA);
  e.post({ action: 'club_girar', token, giro: 'bienvenida' });
  e.ahora = new Date('2027-03-10T15:00:00Z');
  assert.equal(e.post({ action: 'club_girar', token, giro: 'cumple' }).ok, true);
  e.ahora = new Date('2027-04-10T15:00:00Z');
  for (const action of ['club_registro', 'club_recuperar', 'club_tarjeta', 'club_girar']) {
    e.post({ ...ANA, action, token, giro: 'cumple', mes: '4', 'Cumpleaños': '20/04', cumple: '20/04' });
  }
  assert.equal(e.filas('Club Clientes')[0][4], '20/03');
  assert.equal(e.filas('Club Cupones').length, 2);
  // Aunque Dorys corrija la fecha en la hoja, sigue siendo uno por año.
  e.filas('Club Clientes')[0][4] = '20/04';
  assert.equal(e.post({ action: 'club_girar', token, giro: 'cumple' }).codigo, 'sin_giro');
  // Y si se borra a la persona y se anota de nuevo, los giros usados siguen usados.
  e.hoja('Club Clientes').filas.pop();
  assert.deepEqual(e.post({ ...ANA, mes: '4' }).giros, []);
});

test('promo: un giro por persona, solo entre sus fechas', () => {
  const e = crearEntorno().abrir();
  const { token } = e.post(ANA);
  e.promo('Semana de la mujer', '11/03/2027', '12/03/2027');
  const tiene = () => e.post({ action: 'club_tarjeta', token }).giros.some(g => g.clave === 'promo');
  assert.equal(tiene(), false);
  e.ahora = new Date('2027-03-11T15:00:00Z');
  assert.equal(tiene(), true);
  e.post({ action: 'club_girar', token, giro: 'promo' });
  assert.equal(tiene(), false);
  e.filas('Club Promos')[0][0] = 'Otra promo';
  assert.equal(tiene(), true);
  e.ahora = new Date('2027-03-13T15:00:00Z');
  assert.equal(tiene(), false);
});

test('los cupones vencen a fin del mes siguiente y cada cobro los corre; el check-in no', () => {
  const e = crearEntorno({ ahora: '2027-01-05T15:00:00Z' }).abrir();
  const cobrar = cobrador(e);
  const k = e.config('Clave del QR');
  const { token } = e.post(ANA);
  e.ahora = new Date('2027-03-20T15:00:00Z');
  assert.equal(e.post({ action: 'club_girar', token, giro: 'cumple' }).cupones[0].vence, '2027-04-30');
  e.ahora = new Date('2027-04-30T15:00:00Z');
  assert.equal(e.post({ action: 'club_checkin', token, k }).cupones[0].vence, '2027-04-30');
  cobrar(1000);
  assert.equal(e.post({ action: 'club_tarjeta', token }).cupones[0].vence, '2027-05-31');
  e.ahora = new Date('2027-06-01T15:00:00Z');
  cobrar(1000);
  assert.equal(e.post({ action: 'club_tarjeta', token }).cupones.length, 0); // vencido no revive
  for (const [dia, fin] of [['2027-12-31', '2028-01-31'], ['2028-01-31', '2028-02-29'], ['2027-11-30', '2027-12-31']]) {
    assert.equal(e.ctx.clubFinMesSiguiente_(dia), fin);
  }
});

test('check-in: pide la clave del QR y cuenta una visita por día', () => {
  const e = crearEntorno().abrir();
  const { token } = e.post(ANA);
  const k = e.config('Clave del QR');
  assert.equal(e.post({ action: 'club_checkin', token }).codigo, 'qr');
  assert.equal(e.post({ action: 'club_checkin', token, k: 'otra' }).codigo, 'qr');
  const r = e.post({ action: 'club_checkin', token, k });
  assert.equal(r.yaMarcada, false);
  assert.equal(r.visitas, 1);
  assert.equal(e.post({ action: 'club_checkin', token, k }).yaMarcada, true);
  assert.equal(e.post({ action: 'club_checkin', whatsapp: '+598 99123456', k }).yaMarcada, true);
  assert.equal(e.filas('Club Visitas').length, 1);
  e.ahora = new Date('2027-03-11T15:00:00Z');
  const solo = e.post({ action: 'club_checkin', whatsapp: '099123456', k });
  assert.deepEqual(solo, { ok: true, yaMarcada: false }); // sin token no se muestran datos
  assert.equal(e.filas('Club Visitas').length, 2);
  assert.equal(e.post({ action: 'club_checkin', whatsapp: '098000111', k }).codigo, 'no_registrada');
  e.ahora = new Date('2027-03-12T05:00:00Z'); // 02:00 en Uruguay
  assert.equal(e.post({ action: 'club_checkin', token, k }).codigo, 'horario');
});

test('un cupón usado deja de aparecer', () => {
  const e = crearEntorno().abrir();
  const { token } = e.post(ANA);
  assert.equal(e.post({ action: 'club_girar', token, giro: 'bienvenida' }).cupones.length, 1);
  e.filas('Club Cupones')[0][7] = 'Usado';
  assert.equal(e.post({ action: 'club_tarjeta', token }).cupones.length, 0);
});

test('si algo falla se avisa sin romper, y queda anotado', () => {
  const e = crearEntorno().abrir();
  e.ctx.clubAgregar_ = () => { throw new Error('hoja caída'); };
  assert.equal(e.post(ANA).codigo, 'error');
  assert.equal(e.candado.tomado, false);
  assert.match(e.errores[0], /hoja caída/);
});

/* ---------- Pantalla de Dorys ---------- */
function conPremio(opciones) {
  const e = crearEntorno(opciones).abrir();
  const { token } = e.post(ANA);
  e.post({ action: 'club_girar', token, giro: 'bienvenida' });
  const clave = e.config('Clave de Dorys');
  const dorys = (accion, datos) => e.post({ action: 'club_dorys_' + accion, clave, ...datos });
  return { e, token, dorys, codigo: e.filas('Club Cupones')[0][0] };
}

test('Dorys: sin la clave de su link no se ve ni se cambia nada', () => {
  const { e, codigo } = conPremio();
  const antes = JSON.stringify(e.hojas);
  for (const accion of ['hoy', 'buscar', 'usar', 'deshacer']) {
    for (const clave of [undefined, '', 'otra', e.config('Clave del QR')]) {
      const r = e.post({ action: 'club_dorys_' + accion, clave, texto: codigo, codigo });
      assert.deepEqual(Object.keys(r), ['ok', 'codigo', 'mensaje']);
      assert.equal(r.codigo, 'clave');
    }
  }
  assert.equal(JSON.stringify(e.hojas), antes);
  e.config('Clave de Dorys', '');
  assert.equal(e.post({ action: 'club_dorys_hoy', clave: '' }).codigo, 'clave');
  e.ctx.clubInstalar();
  assert.equal(e.config('Link de Dorys'), 'https://doryslatin.systeme.io/dorys#dorys-' + e.config('Clave de Dorys'));
  assert.equal(e.config('Clave de Dorys').length, 32);
});

test('Dorys: encuentra el premio lo escriba como lo escriba, y también por WhatsApp', () => {
  const { dorys, codigo } = conPremio();
  const corto = codigo.slice(3);
  for (const texto of [codigo, codigo.toLowerCase(), corto, ' dl ' + corto, 'DL' + corto]) {
    const r = dorys('buscar', { texto });
    assert.equal(r.clienta.nombre, 'Ana Prueba', texto);
    assert.equal(r.clienta.cumple, '20/03');
    assert.equal(r.premio.estado, 'vale');
  }
  const porTel = dorys('buscar', { texto: '099 123 456' });
  assert.equal(porTel.premio, null);
  assert.equal(porTel.premios.length, 1);
  for (const texto of ['', 'DL-22222', '098 000 111', '=1+1']) assert.equal(dorys('buscar', { texto }).codigo, 'no_existe');
});

test('Dorys: usa un premio una sola vez, y puede deshacerlo el mismo día', () => {
  const { e, token, dorys, codigo } = conPremio();
  assert.equal(dorys('usar', { codigo }).recienUsado, true);
  assert.deepEqual(e.filas('Club Cupones')[0].slice(7), ['Usado', '2027-03-10']);
  assert.equal(e.post({ action: 'club_tarjeta', token }).cupones.length, 0);
  const otra = dorys('usar', { codigo });
  assert.equal(otra.recienUsado, undefined);
  assert.equal(otra.premio.estado, 'usado');
  assert.equal(dorys('deshacer', { codigo }).premio.estado, 'vale');
  assert.equal(e.post({ action: 'club_tarjeta', token }).cupones.length, 1);
  dorys('usar', { codigo });
  e.ahora = new Date('2027-03-11T15:00:00Z');
  assert.equal(dorys('deshacer', { codigo }).codigo, 'tarde');
  // El giro usado no vuelve aunque se haya deshecho.
  assert.deepEqual(e.post({ action: 'club_tarjeta', token }).giros, []);
});

test('Dorys: un premio vencido no se puede usar', () => {
  const { e, dorys, codigo } = conPremio();
  e.ahora = new Date('2027-04-10T15:00:00Z');
  const r = dorys('usar', { codigo });
  assert.equal(r.recienUsado, undefined);
  assert.equal(r.premio.estado, 'vencido');
  assert.equal(e.filas('Club Cupones')[0][7], 'Disponible');
});

test('Dorys: un solo descuento por día para cada clienta', () => {
  const { e, token, dorys, codigo } = conPremio();
  e.promo('Verano', '01/03/2027', '30/03/2027');
  e.post({ action: 'club_girar', token, giro: 'promo' });
  const segundo = e.filas('Club Cupones')[1][0];
  dorys('usar', { codigo });
  const r = dorys('usar', { codigo: segundo });
  assert.equal(r.recienUsado, undefined);
  assert.equal(r.usadoHoy.codigo, codigo);
  assert.equal(e.filas('Club Cupones')[1][7], 'Disponible');
  e.ahora = new Date('2027-03-11T15:00:00Z');
  assert.equal(dorys('usar', { codigo: segundo }).recienUsado, true);
});

test('Dorys: ve a las que vinieron hoy, aunque el club esté cerrado', () => {
  const { e, token, dorys } = conPremio();
  assert.deepEqual(dorys('hoy').clientas, []);
  e.post({ action: 'club_checkin', token, k: e.config('Clave del QR') });
  e.config('Club abierto', 'NO');
  assert.deepEqual(dorys('hoy').clientas, [{ nombre: 'Ana Prueba', whatsapp: '59899123456', premios: 1, cobrada: false }]);
  e.ahora = new Date('2027-03-11T15:00:00Z');
  assert.deepEqual(dorys('hoy').clientas, []);
});

test('actualizar: una hoja ya instalada suma "Usado el" sin perder cupones', () => {
  const { e, codigo } = conPremio();
  const hoja = e.hoja('Club Cupones');
  hoja.filas.forEach(f => f.length = 8);
  const filaVieja = [...hoja.filas[1]];
  const config = e.hoja('Club Config');
  config.filas = config.filas.filter(f => !/Dorys/.test(f[0]));
  const qr = e.config('Clave del QR');
  e.ctx.clubInstalar();
  assert.equal(hoja.filas[0][8], 'Usado el');
  assert.deepEqual(hoja.filas[1].slice(0, 8), filaVieja);
  assert.equal(e.config('Clave del QR'), qr);
  assert.equal(e.post({ action: 'club_dorys_usar', clave: e.config('Clave de Dorys'), codigo }).recienUsado, true);
});

/* ---------- Cobros: sellos y cashback ---------- */
let numero = 0;
/** Cobra como la pantalla de Dorys: calcula el total con la ficha y lo manda. */
function cobrador(e, whatsapp = '59899123456') {
  return (precio, { codigo, usarSaldo = false, ...resto } = {}) => {
    const clave = e.config('Clave de Dorys');
    const ficha = e.post({ action: 'club_dorys_buscar', clave, texto: '+' + whatsapp });
    const premio = ficha.premios.find(p => p.codigo === codigo);
    const pct = premio && /(\d+)%/.exec(premio.nombre);
    const neto = precio - (pct ? Math.round(precio * pct[1] / 100) : 0);
    const total = neto - (usarSaldo ? Math.min(ficha.cuenta.saldo, neto) : 0);
    return e.post({ action: 'club_dorys_cobrar', clave, whatsapp, precio, codigo, usarSaldo, total, id: 'c' + ++numero, ...resto });
  };
}
function conClienta(opciones) {
  const e = crearEntorno(opciones).abrir();
  const { token } = e.post(ANA);
  const clave = e.config('Clave de Dorys');
  return {
    e, token, cobrar: cobrador(e),
    dorys: (accion, datos) => e.post({ action: 'club_dorys_' + accion, clave, ...datos }),
    tarjeta: () => e.post({ action: 'club_tarjeta', token }),
    dia: f => { e.ahora = new Date(f + 'T15:00:00Z'); },
  };
}

test('recién registrada: tarjeta 1 con 0 de 8 sellos y saldo 0', () => {
  const { tarjeta } = conClienta();
  const t = tarjeta();
  assert.deepEqual(t.cuenta, { saldo: 0, vence: '', sellos: 0, tarjeta: 1, niveles: ['Bronce', 'Plata', 'Oro'], porNivel: 2, porTarjeta: 8, selloMitad: 4, cashback: 5, promo: null, dobles: [], cartas: CARTAS });
  assert.deepEqual(t.movimientos, []);
});

test('el check-in no suma sello ni saldo; el cobro sí', () => {
  const { e, token, cobrar, tarjeta } = conClienta();
  e.post({ action: 'club_checkin', token, k: e.config('Clave del QR') });
  assert.equal(tarjeta().cuenta.sellos, 0);
  const r = cobrar(1000);
  assert.equal(r.recienCobrado, true);
  assert.equal(r.cobroHoy.cashback, 50);
  const t = tarjeta();
  assert.equal(t.cuenta.saldo, 50);
  assert.equal(t.cuenta.sellos, 1);
  assert.equal(t.cuenta.vence, '2027-04-30');
  assert.equal(t.visitas, 1); // check-in y cobro del mismo día son una visita
});

test('cashback: 5% de lo cobrado, después de descontar el saldo usado', () => {
  const { cobrar, tarjeta, dia } = conClienta();
  cobrar(1000);
  dia('2027-03-20');
  const r = cobrar(1050, { usarSaldo: true });
  assert.equal(r.cobroHoy.cobrado, 1000);
  assert.equal(tarjeta().cuenta.saldo, 50);
  dia('2027-03-21');
  assert.equal(cobrar(30, { usarSaldo: true, total: 15 }).cobroHoy.cobrado, 15); // el saldo paga hasta la mitad
  assert.equal(tarjeta().cuenta.saldo, 36);
  assert.equal(tarjeta().cuenta.sellos, 3);
});

test('con un premio de la ruleta: descuenta, suma sello y también cashback sobre lo pagado', () => {
  const { e, token, cobrar, tarjeta } = conClienta();
  e.azar = () => 0.6;
  const codigo = e.post({ action: 'club_girar', token, giro: 'bienvenida' }).cupones[0].codigo;
  e.azar = Math.random;
  const r = cobrar(1000, { codigo });
  assert.equal(r.cobroHoy.cobrado, 900);
  assert.equal(r.cobroHoy.cashback, 45);
  assert.equal(r.cobroHoy.sello, 1);
  assert.equal(tarjeta().cuenta.saldo, 45);
  assert.equal(cobrar(500).cobroHoy.cashback, 25);
  assert.equal(tarjeta().cuenta.sellos, 1); // un sello por visita
  assert.equal(tarjeta().cupones.length, 0);
  assert.equal(cobrar(500, { codigo, total: 450 }).codigo, 'cambio');
});

test('servicio gratis ganado antes del tope: sigue valiendo, puede salir $0 y ahí no hay sello; si paga algo más, sí', () => {
  const { e, token, cobrar, dorys, tarjeta } = conClienta();
  const codigo = e.post({ action: 'club_girar', token, giro: 'bienvenida' }).cupones[0].codigo;
  e.filas('Club Cupones')[0][5] = 'Servicio chico gratis';
  const r = cobrar(0, { codigo });
  assert.deepEqual([r.cobroHoy.cobrado, r.cobroHoy.sello, r.cobroHoy.cashback], [0, 0, 0]);
  dorys('deshacer_cobro', { id: r.cobroHoy.id });
  assert.equal(tarjeta().cupones.length, 1);
  assert.deepEqual([cobrar(700, { codigo }).cobroHoy.cobrado, tarjeta().cuenta.sellos], [700, 1]);
});

test('los premios suben de la tarjeta 1 a la 6 y después se repiten los de la 4, la 5 y la 6', () => {
  const { cobrar, tarjeta, dia } = conClienta();
  const fecha = n => new Date(Date.UTC(2027, 2, 10 + n)).toISOString().slice(0, 10);
  const ganados = [];
  for (let i = 0; i < 80; i++) {
    dia(fecha(i));
    ganados.push(...cobrar(1000).cobroHoy.ganados.map(g => [i + 1, g]));
  }
  const orden = [1, 2, 3, 4, 5, 6, 4, 5, 6, 4].map(n => CARTAS[n - 1]);
  assert.deepEqual(ganados, orden.flatMap((c, i) => [[i * 8 + 4, c.mitad + '% de descuento'], [i * 8 + 8, c.premio]]));
  const { cuenta } = tarjeta();
  assert.deepEqual([cuenta.sellos, cuenta.tarjeta, cuenta.cartas.map(c => c.numero)], [0, 11, [11, 12, 13]]);
  assert.ok(cuenta.cartas.every(c => c.nivel === ''));
});

test('sello doble: suma 2, no se saltea ningún premio y se deshace entero', () => {
  const { e, cobrar, dorys, tarjeta, dia } = conClienta();
  assert.deepEqual(dorys('dobles', { dias: ['viernes'] }).dobles, ['viernes']);
  assert.equal(dorys('dobles', { dias: ['feriado'] }).codigo, 'dias');
  assert.deepEqual(tarjeta().cuenta.dobles, ['viernes']);
  for (const d of ['2027-03-10', '2027-03-11', '2027-03-13']) { dia(d); assert.equal(cobrar(1000).cobroHoy.sello, 1); }
  dia('2027-03-19'); // viernes: del 3 al 5
  const antes = JSON.stringify(tarjeta());
  const r = cobrar(1000);
  assert.deepEqual([r.cobroHoy.sello, r.cobroHoy.ganados, r.cobroHoy.completo, r.cuenta.sellos], [2, ['10% de descuento'], 0, 5]);
  assert.equal(cobrar(1000).cobroHoy.sello, 0); // el segundo cobro del día no suma
  dorys('deshacer_cobro', { id: dorys('buscar', { texto: '099123456' }).cobroHoy.id });
  dorys('deshacer_cobro', { id: r.cobroHoy.id });
  assert.equal(JSON.stringify(tarjeta()), antes);
  cobrar(1000);
  dia('2027-03-20'); cobrar(1000);
  dia('2027-03-21'); cobrar(1000);
  dia('2027-03-26'); // viernes: del 7 al 9, pasa de tarjeta
  const s = cobrar(1000);
  assert.deepEqual([s.cobroHoy.ganados, s.cobroHoy.completo, s.cuenta.sellos, s.cuenta.tarjeta], [[CARTAS[0].premio], 1, 1, 2]);
  assert.deepEqual(tarjeta().movimientos[0], { fecha: '2027-03-26', tipo: 'tarjeta', saldo: 0, numero: 1 });
  dorys('dobles', { dias: [] });
  assert.deepEqual([tarjeta().cuenta.dobles, tarjeta().cuenta.sellos], [[], 1]);
  assert.equal(e.config('Sello doble: días'), '');
});

test('el premio del sello 8 va en un solo servicio, y en los grandes vale menos', () => {
  const { cobrar, tarjeta, dia, dorys } = conClienta();
  for (let d = 10; d < 18; d++) { dia('2027-03-' + d); cobrar(1000); }
  const [diez, mayor] = ['10% de descuento', CARTAS[0].premio].map(p => tarjeta().cupones.find(c => c.premio === p));
  assert.equal(diez.noVale, 'micropigmentación de labios ni Powder Brows');
  assert.equal(mayor.noVale, '');
  dia('2027-03-20');
  const { premio } = dorys('buscar', { texto: mayor.codigo });
  assert.deepEqual([premio.unSolo, premio.grandes], [true, 10]);
  const pedido = { id: 'x1', whatsapp: '59899123456', codigo: mayor.codigo, precio: 500, otros: 1300 };
  assert.equal(dorys('cobrar', { ...pedido, total: 1675 }).codigo, 'grande'); // falta decir en qué servicio
  assert.equal(dorys('cobrar', { ...pedido, grande: false, total: 1350 }).codigo, 'cambio');
  assert.equal(dorys('cobrar', { ...pedido, grande: false, otros: -100, total: 275 }).codigo, 'precio');
  const r = dorys('cobrar', { ...pedido, grande: false, total: 1675 }); // 25% de 500
  assert.deepEqual([r.cobroHoy.cobrado, r.cobroHoy.cashback], [1675, 84]);
  dorys('deshacer_cobro', { id: r.cobroHoy.id });
  assert.equal(dorys('cobrar', { ...pedido, id: 'x2', precio: 3500, otros: 0, grande: true, total: 3150 }).cobroHoy.cobrado, 3150);
});

test('tope: entre premio y saldo nunca se descuenta más de la mitad, y el saldo que sobra queda', () => {
  const { e, tarjeta, dia, dorys } = conClienta();
  dorys('dobles', { dias: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] });
  const pagar = (id, datos) => dorys('cobrar', { id, whatsapp: '59899123456', codigo: '', ...datos });
  for (let i = 0; i < 24; i++) { // 48 sellos, con mucho saldo juntado
    dia(new Date(Date.UTC(2027, 2, 10 + i)).toISOString().slice(0, 10));
    assert.equal(pagar('s' + i, { precio: 3500, total: 3500 }).ok, true);
  }
  const saldo = tarjeta().cuenta.saldo, mejor = tarjeta().cupones.find(c => c.premio === CARTAS[5].premio);
  assert.equal(saldo, 24 * 175);
  dia('2027-04-10');
  const pedido = { precio: 501, codigo: mejor.codigo, grande: false, usarSaldo: true };
  assert.equal(pagar('p1', { ...pedido, total: 0 }).codigo, 'cambio');
  assert.equal(pagar('p1', { ...pedido, total: 250 }).codigo, 'cambio');
  let r = pagar('p1', { ...pedido, total: 251 }); // 50% ya es el tope: no entra nada de saldo
  assert.equal(r.cobroHoy.cobrado, 251);
  assert.equal(tarjeta().cuenta.saldo, saldo + 13);
  dorys('deshacer_cobro', { id: 'p1' });
  // En un servicio grande vale 25% y el saldo completa hasta la mitad.
  r = pagar('p2', { ...pedido, precio: 3500, grande: true, total: 1750 });
  assert.equal(r.cobroHoy.cobrado, 1750);
  assert.equal(tarjeta().cuenta.saldo, saldo - 875 + 88);
  dorys('deshacer_cobro', { id: 'p2' });
  // Sin premio, el saldo paga hasta la mitad.
  assert.equal(pagar('p3', { precio: 300, usarSaldo: true, total: 150 }).cobroHoy.cobrado, 150);
  assert.equal(tarjeta().cuenta.saldo, saldo - 150 + 8);
  for (const f of e.filas('Club Cobros')) assert.ok(Number(f[7]) + Number(f[8]) <= Number(f[4]) / 2);
});

test('el servicio gratis de un club ya instalado se lee y queda escrito como el premio nuevo', () => {
  const { e, dorys, panel, ruleta } = conPanel();
  const fila = () => e.filas('Club Premios').find(f => f[0] === MAYOR || f[0] === 'Servicio chico gratis');
  fila()[0] = 'Servicio chico gratis';
  assert.equal(chances(ruleta('cumple', panel()))[MAYOR], 10);
  assert.equal(fila()[0], 'Servicio chico gratis'); // mirar no escribe en la hoja
  e.ctx.clubInstalar();
  assert.equal(fila()[0], MAYOR);
  e.filas('Club Premios')[0][0] = 'Esmaltado gratis';
  e.filas('Club Premios')[1][0] = '80% de descuento';
  assert.deepEqual(ruleta('promo', panel()).map(p => p.nombre), ['15% de descuento', '20% de descuento', MAYOR]);
});

test('mimos: Bronce se entera antes de la promo y a Oro le toca un mimo en su mes', () => {
  const { e, cobrar, dorys, tarjeta, dia } = conClienta();
  const fecha = n => new Date(Date.UTC(2027, 2, 10 + n)).toISOString().slice(0, 10);
  e.promo('Aniversario', '01/09/2027', '03/09/2027');
  for (let i = 0; i < 48; i++) {
    dia(fecha(i));
    cobrar(1000);
    if (i === 14) assert.equal(tarjeta().cuenta.promo, null);
    if (i === 15) assert.deepEqual(tarjeta().cuenta.promo, { nombre: 'Aniversario', desde: '2027-09-01', hasta: '2027-09-03' });
  }
  const ficha = () => dorys('buscar', { texto: '099123456' });
  const mes = e.filas('Club Clientes')[0][4].split('/')[1];
  assert.equal(ficha().mimo, false);
  dia('2028-' + mes + '-15');
  assert.equal(ficha().mimo, true);
});

test('el cuarto sello da un descuento para otro turno, y se deshace con el cobro', () => {
  const { e, cobrar, dorys, tarjeta, dia } = conClienta();
  for (let d = 10; d < 13; d++) { dia('2027-03-' + d); cobrar(1000); }
  dia('2027-03-13');
  const antes = JSON.stringify(tarjeta());
  const r = cobrar(1000);
  assert.deepEqual(r.cobroHoy.ganados, ['10% de descuento']);
  assert.deepEqual([tarjeta().cuenta.sellos, tarjeta().cupones.length, tarjeta().movimientos[0].tipo], [4, 1, 'mitad']);
  assert.equal(tarjeta().cupones[0].ruleta, false);
  dorys('deshacer_cobro', { id: r.cobroHoy.id });
  assert.equal(JSON.stringify(tarjeta()), antes);
  cobrar(1000);
  // Un segundo cobro del mismo día no suma sello ni otro premio.
  assert.deepEqual(cobrar(500).cobroHoy.ganados, []);
  dia('2027-03-14');
  const codigo = tarjeta().cupones[0].codigo;
  const uso = cobrar(1000, { codigo });
  assert.deepEqual([uso.cobroHoy.cobrado, uso.cobroHoy.sello, uso.cobroHoy.cashback], [900, 1, 45]);
  assert.equal(tarjeta().cupones.length, 0);
  assert.equal(e.filas('Club Cupones').filter(f => f[4] === 'Mitad de tarjeta 1' && f[7] === 'Usado').length, 1);
});

test('Dorys cambia los premios de una tarjeta desde el panel, aunque la hoja no los tenga', () => {
  const { e, token, dorys } = conPanel();
  const bien = { numero: 2, mitad: 15, porcentaje: 40, grandes: 20 };
  for (const malo of [{ numero: 7 }, { mitad: 0 }, { mitad: '15' }, { porcentaje: 60 }, { grandes: 45 }, { grandes: null }]) {
    assert.equal(dorys('carta', { ...bien, ...malo }).ok, false);
  }
  assert.equal(e.filas('Club Config').some(f => /^Tarjeta/.test(f[0])), false);
  const [, dos] = dorys('carta', bien).cartas;
  assert.deepEqual([dos.mitad, dos.premio, dos.porcentaje, dos.grandes], [15, '40% en el servicio que elijas (20% en micropigmentación o Powder Brows)', 40, 20]);
  dorys('carta', { ...bien, mitad: 10, grandes: 40 });
  assert.equal(e.filas('Club Config').filter(f => f[0] === 'Tarjeta 2: sello 4').length, 1);
  assert.deepEqual(e.post({ action: 'club_tarjeta', token }).cuenta.cartas.slice(1, 3).map(c => [c.mitad, c.premio]),
    [[10, '40% en el servicio que elijas'], [15, CARTAS[2].premio]]);
});

test('el saldo vence el último día del mes siguiente y los sellos no', () => {
  const { cobrar, tarjeta, dia } = conClienta();
  cobrar(1000); // 10/03
  dia('2027-04-30');
  assert.equal(tarjeta().cuenta.saldo, 50);
  dia('2027-05-01');
  const t = tarjeta();
  assert.deepEqual([t.cuenta.saldo, t.cuenta.sellos], [0, 1]);
  assert.deepEqual(t.movimientos[0], { fecha: '2027-04-30', tipo: 'vencio', saldo: -50 });
  cobrar(2000); // el vencido no vuelve
  assert.equal(tarjeta().cuenta.saldo, 100);
});

test('deshacer un cobro deja todo como estaba, premios ganados incluidos', () => {
  const { e, token, cobrar, dorys, tarjeta, dia } = conClienta();
  for (let d = 10; d < 17; d++) { dia('2027-03-' + d); cobrar(1000); }
  dia('2027-04-05');
  e.promo('Abril', '01/04/2027', '30/04/2027');
  e.azar = () => 0;
  const codigo = e.post({ action: 'club_girar', token, giro: 'promo' }).cupones.find(c => c.ruleta).codigo;
  e.azar = Math.random;
  dia('2027-05-02');
  const antes = JSON.stringify(tarjeta());
  const r = cobrar(1000, { codigo });
  assert.equal(r.cobroHoy.ganados.length, 1);
  assert.ok(tarjeta().cupones.some(c => c.premio === CARTAS[0].premio));
  const u = dorys('deshacer_cobro', { id: r.cobroHoy.id });
  assert.equal(u.cobroHoy, null);
  assert.equal(JSON.stringify(tarjeta()), antes);
  // Con el "deshacer" de la pantalla anterior pasa lo mismo.
  cobrar(1000, { codigo });
  dorys('deshacer', { codigo });
  assert.equal(JSON.stringify(tarjeta()), antes);
  const otro = cobrar(1000);
  dia('2027-05-03');
  assert.equal(dorys('deshacer_cobro', { id: otro.cobroHoy.id }).codigo, 'tarde');
});

test('dos cobros el mismo día: se deshace primero el último', () => {
  const { cobrar, dorys, tarjeta } = conClienta();
  const a = cobrar(1000).cobroHoy.id, b = cobrar(400).cobroHoy.id;
  assert.equal(tarjeta().cuenta.saldo, 70);
  assert.equal(dorys('deshacer_cobro', { id: a }).codigo, 'orden');
  assert.equal(dorys('deshacer_cobro', { id: b }).cobroHoy.id, a);
  assert.equal(tarjeta().cuenta.saldo, 50);
});

test('tocar dos veces o reintentar no cobra dos veces', () => {
  const { e, cobrar, tarjeta } = conClienta();
  cobrar(1000, { id: 'mismo' });
  assert.equal(cobrar(1000, { id: 'mismo' }).recienCobrado, true);
  assert.equal(e.filas('Club Cobros').length, 1);
  assert.equal(tarjeta().cuenta.saldo, 50);
});

test('no se anota nada raro: precio, total, premio ajeno, sin clave o sin la pestaña', () => {
  const { e, token, cobrar } = conClienta();
  for (const precio of [0, -5, 10.5, 9999999, 'mil', null]) assert.equal(cobrar(precio, { total: precio }).codigo, 'precio');
  assert.equal(cobrar(1000, { total: 900 }).codigo, 'cambio');
  e.post({ ...ANA, whatsapp: '098765432' });
  const ajeno = e.post({ action: 'club_girar', token, giro: 'bienvenida' }).cupones[0].codigo;
  assert.equal(cobrador(e, '59898765432')(1000, { codigo: ajeno }).codigo, 'cambio');
  assert.equal(cobrar(1000, { clave: 'otra' }).codigo, 'clave');
  assert.equal(e.post({ action: 'club_cobrar', token, precio: 1000 }).codigo, 'accion');
  assert.equal(e.filas('Club Cobros').length, 0);
  e.hojas.splice(e.hojas.findIndex(h => h.nombre === 'Club Cobros'), 1);
  assert.equal(cobrar(1000).codigo, 'instalar');
  e.ctx.clubInstalar();
  assert.equal(cobrar(1000).ok, true);
});

test('el QR de la clienta abre su ficha a Dorys y no sirve para entrar a la tarjeta', () => {
  const { e, dorys, tarjeta, token } = conClienta();
  const { qr } = tarjeta();
  assert.match(qr, /^DC-[0-9A-F]{8}$/);
  assert.equal(dorys('buscar', { texto: qr }).clienta.nombre, 'Ana Prueba');
  assert.equal(dorys('buscar', { texto: 'DC-00000000' }).codigo, 'no_existe');
  assert.equal(e.post({ action: 'club_tarjeta', token: qr }).codigo, 'token');
  assert.equal(e.post({ action: 'club_tarjeta', token: token.slice(0, 8) }).codigo, 'token');
});

/* ---------- Correo de cumpleaños ---------- */
/** Ana, Bea y Caro cumplen en marzo y se anotaron en febrero. */
function conCumples() {
  const e = crearEntorno({ ahora: '2027-02-10T15:00:00Z' }).abrir();
  const tokens = ['ana', 'bea', 'caro'].map((n, i) =>
    e.post({ ...ANA, nombre: n + ' Prueba', email: n + '@ejemplo.com', whatsapp: '09912345' + i }).token);
  e.filas('Club Clientes').forEach(f => { f[8] = '2027-02-10'; }); // la bienvenida ya les llegó
  const correr = fecha => {
    e.ahora = new Date(fecha + 'T13:10:00Z');
    const antes = e.correos.length;
    e.ctx.clubCorreoDiario();
    return e.correos.slice(antes).map(m => m.to.split('@')[0]);
  };
  return { e, tokens, correr };
}

test('correo: uno por clienta y por año, el día que empieza su mes', () => {
  const { e, correr } = conCumples();
  assert.deepEqual(correr('2027-02-28'), []);
  assert.deepEqual(correr('2027-03-01'), ['ana', 'bea', 'caro']);
  assert.deepEqual(correr('2027-03-02'), []);
  assert.deepEqual(correr('2027-04-01'), []);
  assert.deepEqual(correr('2028-03-01'), ['ana', 'bea', 'caro']);
  const m = e.correos[0];
  assert.match(m.subject, /^ana, tenés un giro/);
  for (const texto of [m.body, m.htmlBody]) {
    assert.ok(texto.includes('31 de marzo') && texto.includes('30 de abril'));
    assert.ok(texto.includes('https://doryslatin.systeme.io/club#entrar'));
    assert.ok(/ver mi tarjeta|tu tarjeta del club/i.test(texto) && texto.includes('https://doryslatin.systeme.io/agenda'));
    assert.ok(texto.includes('20% de descuento') && !texto.includes('>5% de descuento') && !texto.includes('- 5% de'));
    assert.ok(!texto.includes(e.filas('Club Clientes')[0][5]), 'el correo no lleva el token');
  }
});

test('correo: si el script estuvo parado o falló un envío, sale otro día y no se repite', () => {
  const { e, correr } = conCumples();
  e.fallaCorreo = m => m.to.startsWith('bea');
  assert.deepEqual(correr('2027-03-05'), ['ana', 'caro']);
  assert.equal(e.errores.length, 1);
  assert.ok(!e.errores[0].includes('@'), 'el registro no guarda correos');
  e.fallaCorreo = () => false;
  assert.deepEqual(correr('2027-03-06'), ['bea']);
  assert.deepEqual(correr('2027-03-07'), []);
});

test('correo: deja cupo para las reservas y sigue al otro día', () => {
  const { e, correr } = conCumples();
  e.cupo = 42;
  assert.deepEqual(correr('2027-03-01'), ['ana', 'bea']);
  assert.equal(e.cupo, 40);
  e.cupo = 100;
  assert.deepEqual(correr('2027-03-02'), ['caro']);
});

test('correo: no le escribe a quien ya giró, no tiene correo, se anotó este mes o pidió no recibir', () => {
  const { e, tokens, correr } = conCumples();
  e.ahora = new Date('2027-03-01T12:00:00Z');
  e.post({ action: 'club_girar', token: tokens[0], giro: 'cumple' });
  e.filas('Club Clientes')[1][3] = '';
  e.post({ ...ANA, nombre: 'Dani Prueba', whatsapp: '099777777' });
  assert.deepEqual(e.post({ action: 'club_baja', codigo: tokens[2].slice(-12) }), { ok: true });
  assert.deepEqual(correr('2027-03-01'), []);
  assert.equal(e.post({ action: 'club_tarjeta', token: tokens[2] }).giros.some(g => g.clave === 'cumple'), true);
});

test('correo: con el club cerrado o el candado ocupado no manda, y después se pone al día', () => {
  const { e, correr } = conCumples();
  e.config('Club abierto', 'NO');
  assert.deepEqual(correr('2027-03-01'), []);
  e.config('Club abierto', 'SI');
  e.candado.ocupado = true;
  assert.deepEqual(correr('2027-03-02'), []);
  e.candado.ocupado = false;
  assert.deepEqual(correr('2027-03-03'), ['ana', 'bea', 'caro']);
});

test('correo: la baja del correo anda con el club cerrado y no acepta códigos inventados', () => {
  const { e, tokens } = conCumples();
  e.config('Club abierto', 'NO');
  for (const codigo of ['', undefined, 'abc', '000000000000', tokens[0]]) assert.equal(e.post({ action: 'club_baja', codigo }).ok, false);
  assert.equal(e.post({ action: 'club_baja', codigo: 'prueba' }).ok, true);
  assert.ok(e.filas('Club Clientes').every(f => !f[7]));
});

test('activar: solo con la cuenta de Dorys, un solo envío diario y una prueba que no toca nada', () => {
  const { e } = conCumples();
  const hoja = e.hoja('Club Clientes');
  hoja.filas.forEach(f => f.length = 6); // instalada antes de los correos
  assert.throws(() => e.ctx.clubCorreoDiario(), /clubInstalar/);
  e.cuenta = 'otra@ejemplo.com';
  assert.throws(() => e.ctx.clubActivarCorreos(), /cuenta de Dorys/);
  assert.equal(e.activadores.length, 0);
  e.cuenta = 'Dorys@ejemplo.com';
  e.ctx.clubActivarCorreos();
  e.config('Correo de prueba', 'yo@ejemplo.com');
  e.ctx.clubActivarCorreos();
  assert.deepEqual(e.activadores.map(t => [t.funcion, t.cada, t.hora, t.zona]), [['clubCorreoDiario', 1, 10, 'America/Montevideo']]);
  assert.deepEqual(hoja.filas[0].slice(6), ['Correo de cumpleaños', 'Recibe correos', 'Correo de bienvenida']);
  assert.ok(hoja.filas.slice(1).every(f => !f[6] && !f[7]));
  assert.deepEqual(e.correos.map(m => m.to), ['Dorys@ejemplo.com', 'Dorys@ejemplo.com', 'yo@ejemplo.com', 'yo@ejemplo.com']);
  assert.match(e.correos[0].subject, /^\[Prueba\]/);
  assert.equal(e.filas('Club Cupones').length, 0);
});

/* ---------- Correo de bienvenida ---------- */
function conNueva() {
  const e = crearEntorno({ ahora: '2027-06-10T15:00:00Z' }).abrir();
  const token = e.post(ANA).token;
  const girar = () => e.post({ action: 'club_girar', token, giro: 'bienvenida' });
  const diario = fecha => { e.ahora = new Date(fecha + 'T13:10:00Z'); e.ctx.clubCorreoDiario(); return e.correos.length; };
  return { e, token, girar, diario };
}

test('bienvenida: sale al girar, con el premio, y es una sola', () => {
  const { e, token, girar, diario } = conNueva();
  assert.equal(e.correos.length, 0);
  e.azar = () => 0.1;
  assert.ok(girar().ok);
  e.azar = Math.random;
  assert.equal(e.correos.length, 1);
  const m = e.correos[0];
  assert.equal(m.to, 'ana@ejemplo.com');
  assert.equal(m.subject, 'Ana, tu premio del club: 5% de descuento');
  for (const t of [m.body, m.htmlBody]) {
    assert.ok(t.includes('10 de julio') && t.includes('systeme.io/agenda') && t.includes('club#entrar') && t.includes('#baja-'));
    assert.ok(!t.includes(token) && !t.includes('Girar la ruleta'));
  }
  assert.equal(girar().ok, false);
  assert.equal(diario('2027-06-11'), 1);
});

test('bienvenida: si no gira, al otro día le recuerda el giro y después no manda otro', () => {
  const { e, girar, diario } = conNueva();
  assert.equal(diario('2027-06-10'), 0);
  assert.equal(diario('2027-06-11'), 1);
  assert.match(e.correos[0].subject, /giro de regalo/);
  assert.ok(e.correos[0].htmlBody.includes('Girar la ruleta') && !e.correos[0].htmlBody.includes('/agenda'));
  assert.equal(diario('2027-06-12'), 1);
  assert.ok(girar().ok);
  assert.equal(e.correos.length, 1);
});

test('bienvenida: si el correo falla o no hay cupo, el giro vale igual y se manda otro día', () => {
  for (const romper of [e => { e.fallaCorreo = () => true; }, e => { e.cupo = 40; }, e => { e.ctx.MailApp.getRemainingDailyQuota = () => { throw new Error('x'); }; }]) {
    const { e, girar, diario } = conNueva();
    const cupo = e.ctx.MailApp.getRemainingDailyQuota;
    romper(e);
    assert.equal(girar().cupones.length, 1);
    assert.equal(e.correos.length, 0);
    e.fallaCorreo = () => false; e.cupo = 100; e.ctx.MailApp.getRemainingDailyQuota = cupo;
    assert.equal(diario('2027-06-11'), 1);
    assert.match(e.correos[0].subject, /tu premio del club/);
    assert.equal(diario('2027-06-12'), 1);
  }
});

test('bienvenida: no escribe a quien se anotó hace mucho, pidió no recibir o la hoja no está actualizada', () => {
  let x = conNueva();
  assert.equal(x.diario('2027-06-20'), 0);
  x = conNueva();
  assert.ok(x.e.post({ action: 'club_baja', codigo: x.token.slice(-12) }).ok);
  assert.ok(x.girar().ok);
  assert.equal(x.e.correos.length, 0);
  x = conNueva();
  x.e.hoja('Club Clientes').filas.forEach(f => f.length = 8);
  assert.ok(x.girar().ok);
  assert.equal(x.e.correos.length, 0);
});

test('bienvenida: el nombre no puede meter un link ni HTML', () => {
  const e = crearEntorno({ ahora: '2027-06-10T15:00:00Z' }).abrir();
  const { token } = e.post({ ...ANA, nombre: 'http://malo.com/<b> Prueba' });
  e.post({ action: 'club_girar', token, giro: 'bienvenida' });
  assert.ok(!/malo\.com/.test(e.correos[0].subject + e.correos[0].body + e.correos[0].htmlBody));
});

/* ---------- Panel de Dorys ---------- */
function conPanel(opciones) {
  const base = conPremio(opciones);
  const ruleta = (clave, r) => r.ruletas.find(x => x.clave === clave).premios;
  return { ...base, ruleta, panel: () => base.dorys('panel') };
}
const chances = lista => Object.fromEntries(lista.map(p => [p.nombre, p.chance]));

test('panel: sin la clave no se ve ni se cambia nada', () => {
  const { e } = conPanel();
  const antes = JSON.stringify(e.hojas);
  for (const accion of ['panel', 'promo', 'promo_fin', 'ruleta', 'regalo', 'regalo_borrar', 'porcentajes', 'carta', 'dobles']) {
    const r = e.post({ action: 'club_dorys_' + accion, clave: 'otra', nombre: 'Trampa', desde: '2027-03-10', hasta: '2027-03-12', cashback: 20, mayor: 50, tipo: 'regalo', ruleta: 'promo', premios: [] });
    assert.equal(r.codigo, 'clave', accion);
  }
  assert.equal(JSON.stringify(e.hojas), antes);
});

test('panel: una promo nueva da un giro solo entre sus fechas, y se puede cambiar o terminar', () => {
  const { e, token, dorys, panel } = conPanel();
  const giros = () => e.post({ action: 'club_tarjeta', token }).giros.map(g => g.titulo);
  assert.deepEqual(panel().promos, []);
  const r = dorys('promo', { nombre: 'Día de la Madre', desde: '2027-03-12', hasta: '2027-03-14' });
  assert.equal(r.guardado, 'promo');
  assert.deepEqual(r.promos, [{ nombre: 'Día de la Madre', desde: '2027-03-12', hasta: '2027-03-14', enCurso: false }]);
  assert.deepEqual(giros(), []);
  e.ahora = new Date('2027-03-12T15:00:00Z');
  assert.deepEqual(giros(), ['Día de la Madre']);
  // En curso: se alarga sin tocar el primer día.
  assert.equal(dorys('promo', { actual: 'Día de la Madre', desde: '2027-03-12', hasta: '2027-03-20' }).promos[0].hasta, '2027-03-20');
  assert.equal(dorys('promo', { actual: 'Día de la Madre', desde: '2027-03-11', hasta: '2027-03-20' }).codigo, 'desde');
  assert.deepEqual(dorys('promo_fin', { nombre: 'Día de la Madre' }).promos, []);
  assert.deepEqual(giros(), []);
  assert.equal(dorys('promo', { actual: 'Día de la Madre', desde: '2027-03-12', hasta: '2027-03-20' }).codigo, 'cambio');
});

test('panel: repetir el nombre de una promo da un giro nuevo', () => {
  const { e, token, dorys } = conPanel();
  dorys('promo', { nombre: 'Aniversario', desde: '2027-03-10', hasta: '2027-03-10' });
  assert.equal(e.post({ action: 'club_girar', token, giro: 'promo' }).ok, true);
  e.ahora = new Date('2028-03-10T15:00:00Z');
  assert.equal(dorys('promo', { nombre: 'aniversario', desde: '2028-03-10', hasta: '2028-03-10' }).promos[0].nombre, 'aniversario 2');
  assert.equal(e.post({ action: 'club_girar', token, giro: 'promo' }).ok, true);
});

test('panel: rechaza promos mal cargadas o cruzadas sin escribir nada', () => {
  const { e, dorys } = conPanel();
  dorys('promo', { nombre: 'Verano', desde: '2027-03-15', hasta: '2027-03-20' });
  const casos = [
    [{ nombre: '', desde: '2027-04-01', hasta: '2027-04-02' }, 'nombre'],
    [{ nombre: 'Otra', desde: '', hasta: '2027-04-02' }, 'desde'],
    [{ nombre: 'Otra', desde: '2027-02-31', hasta: '2027-04-02' }, 'desde'],
    [{ nombre: 'Otra', desde: '2027-04-01', hasta: '' }, 'hasta'],
    [{ nombre: 'Otra', desde: '2027-04-05', hasta: '2027-04-02' }, 'hasta'],
    [{ nombre: 'Otra', desde: '2027-03-09', hasta: '2027-03-11' }, 'desde'],
    [{ nombre: 'Otra', desde: '2027-04-01', hasta: '2027-08-01' }, 'hasta'],
    [{ nombre: 'Otra', desde: '2027-03-20', hasta: '2027-03-25' }, 'cruzada'],
    [{ nombre: 'Otra', desde: '2027-03-10', hasta: '2027-03-30' }, 'cruzada'],
  ];
  for (const [datos, codigo] of casos) assert.equal(dorys('promo', datos).codigo, codigo, JSON.stringify(datos));
  assert.equal(e.filas('Club Promos').length, 1);
  assert.equal(dorys('promo', { nombre: '=HOY()', desde: '2027-04-01', hasta: '2027-04-02' }).promos[1].nombre, 'HOY()');
});

test('panel: cambia una ruleta sin tocar las otras, y solo si suma 100', () => {
  const { e, dorys, panel, ruleta } = conPanel();
  const antes = panel();
  assert.deepEqual(chances(ruleta('cumple', antes)), { '5% de descuento': 0, '10% de descuento': 50, '15% de descuento': 30, '20% de descuento': 10, [MAYOR]: 10 });
  const premios = ruleta('promo', antes).map(p => ({ nombre: p.nombre, chance: { '20% de descuento': 75, [MAYOR]: 25 }[p.nombre] || 0 }));
  const hoja = JSON.stringify(e.filas('Club Premios'));
  const con = (nombre, chance) => premios.map(p => p.nombre === nombre ? { nombre, chance } : p);
  assert.equal(dorys('ruleta', { ruleta: 'promo', premios: con('5% de descuento', 5) }).codigo, 'suma');
  for (const malo of [-5, 2.5, '0', null, 500]) assert.equal(dorys('ruleta', { ruleta: 'promo', premios: con('5% de descuento', malo) }).codigo, 'cambio');
  assert.equal(dorys('ruleta', { ruleta: 'promo', premios: premios.slice(1) }).codigo, 'cambio');
  assert.equal(dorys('ruleta', { ruleta: 'constructor', premios }).codigo, 'cambio');
  assert.equal(JSON.stringify(e.filas('Club Premios')), hoja);

  const r = dorys('ruleta', { ruleta: 'promo', premios });
  assert.deepEqual(ruleta('promo', r).map(p => p.chance), [0, 0, 0, 75, 25]);
  assert.deepEqual(ruleta('cumple', r), ruleta('cumple', antes));
  assert.deepEqual(ruleta('bienvenida', r), ruleta('bienvenida', antes));
  assert.deepEqual(ruleta('promo', r).map(p => p.original), [50, 40, 0, 0, 10]);
  assert.deepEqual(e.ctx.clubNombres_(e.ctx.clubPremios_('Chance')).join(), '20% de descuento,' + MAYOR);
});

test('panel: muestra sobre 100 lo que alguien haya escrito a mano en la hoja', () => {
  const { e, panel, ruleta } = conPanel();
  e.filas('Club Premios').forEach((f, i) => { f[1] = ['1', '1', '1', '', 'x'][i]; });
  assert.deepEqual(ruleta('promo', panel()).map(p => p.chance), [34, 33, 33, 0, 0]);
});

test('panel: un regalo nuevo no sale hasta tener porcentaje, y borrarlo no quita lo ganado', () => {
  const { e, token, dorys, ruleta } = conPanel();
  const nuevo = '25% de descuento';
  for (const malo of [{ tipo: 'regalo', nombre: 'Esmaltado gratis' }, { porcentaje: 51 }, { porcentaje: 0 }, {}]) assert.equal(dorys('regalo', malo).ok, false);
  const r = dorys('regalo', { porcentaje: 25 });
  assert.equal(r.guardado, 'regalo');
  for (const x of r.ruletas) assert.equal(chances(x.premios)[nuevo], 0);
  assert.equal(dorys('regalo', { porcentaje: 25 }).codigo, 'repetido');

  const premios = ruleta('promo', dorys('panel')).map(p => ({ nombre: p.nombre, chance: p.nombre === nuevo ? 100 : 0 }));
  dorys('ruleta', { ruleta: 'promo', premios });
  dorys('promo', { nombre: 'Esmaltes', desde: '2027-03-10', hasta: '2027-03-11' });
  assert.equal(e.post({ action: 'club_girar', token, giro: 'promo' }).premio, nuevo);

  assert.equal(dorys('regalo_borrar', { nombre: nuevo }).codigo, 'en_uso');
  dorys('ruleta', { ruleta: 'promo', premios: premios.map(p => ({ nombre: p.nombre, chance: p.nombre === '5% de descuento' ? 100 : 0 })) });
  assert.equal(chances(ruleta('promo', dorys('regalo_borrar', { nombre: nuevo })))[nuevo], undefined);
  const suyo = e.post({ action: 'club_tarjeta', token }).cupones.find(c => c.premio === nuevo);
  assert.equal(dorys('buscar', { texto: suyo.codigo }).premio.estado, 'vale');
  // Volver a agregarlo recupera la misma fila.
  const filas = e.filas('Club Premios').length;
  assert.equal(dorys('regalo', { porcentaje: 25 }).guardado, 'regalo');
  assert.equal(e.filas('Club Premios').length, filas);
});

test('panel: los porcentajes nuevos valen desde el próximo cobro, no para atrás', () => {
  const { e, token, dorys } = conPanel();
  const cobrar = id => dorys('cobrar', { id, whatsapp: '59899123456', precio: 1000, total: 1000 });
  assert.equal(cobrar('uno').cobroHoy.cashback, 50);
  for (const malo of [{ cashback: 0 }, { cashback: 21 }, { cashback: '5' }]) {
    assert.equal(dorys('porcentajes', malo).ok, false);
  }
  assert.equal(dorys('porcentajes', { cashback: 10 }).guardado, 'porcentajes');
  const t = e.post({ action: 'club_tarjeta', token }).cuenta;
  assert.deepEqual([t.saldo, t.cashback], [50, 10]);
  assert.equal(cobrar('dos').cobroHoy.cashback, 100);
  const estado = JSON.parse(e.ctx.doGet({ parameter: { action: 'club_estado' } }).texto);
  assert.equal(estado.cashback, 10);
});

test('actualizar: la promo de Club Config pasa a Club Promos una sola vez', () => {
  const { e, token, dorys } = conPanel();
  e.hojas.splice(e.hojas.indexOf(e.hoja('Club Promos')), 1);
  const config = e.hoja('Club Config');
  config.filas = config.filas.filter(f => !/^(Cashback|Tres)/.test(f[0]));
  config.filas.push(['Promo: nombre', 'Vieja', ''], ['Promo: desde', '01/03/2027', ''], ['Promo: hasta', '30/03/2027', '']);
  assert.equal(dorys('panel').codigo, 'instalar');
  assert.equal(dorys('hoy').ok, true); // cobrar sigue andando sin ese paso
  assert.equal(e.post({ action: 'club_tarjeta', token }).cuenta.cashback, 5);
  e.ctx.clubInstalar();
  e.ctx.clubInstalar();
  assert.equal(e.filas('Club Promos').length, 1);
  assert.equal(dorys('panel').promos[0].nombre, 'Vieja');
  assert.deepEqual(e.post({ action: 'club_tarjeta', token }).giros.map(g => g.titulo), ['Vieja']);
  assert.match(config.filas.find(f => f[0] === 'Promo: nombre')[2], /Ya no se usa/);
});

/* ---------- Seña de las reservas de la web ---------- */
const reservar = (e, id, fecha, estado = 'Pendiente de pago', whatsapp = 99123456) =>
  // La hoja guarda el celular como número y la fecha como fecha: por eso no van como texto.
  e.hoja('reservas').filas.push(['', 'Ana Prueba', whatsapp, '', 'Limpieza facial profunda', new (require('node:vm').runInContext('Date', e.ctx))(fecha + 'T20:00:00Z'), '16:00', '', estado, '', '', id]);
const comprobante = (e, id, monto = 390) => e.crudo({ action: 'comprobante', idReserva: id, nombre: 'Ana Prueba', whatsapp: '099 123 456', servicio: 'Limpieza facial profunda', monto });
function conSena() {
  const e = crearEntorno({ ahora: '2027-04-10T15:00:00Z' }).abrir();
  e.post(ANA);
  const dorys = (accion, datos) => e.post({ action: 'club_dorys_' + accion, clave: e.config('Clave de Dorys'), ...datos });
  let n = 0;
  return { e, dorys, ficha: () => dorys('buscar', { texto: '099123456' }),
    cobrar: (precio, sena, reserva, otros = {}) => dorys('cobrar', { id: 'sena' + (++n), whatsapp: '59899123456', precio, total: precio, sena, reserva, ...otros }) };
}

test('seña: la detecta sola en el turno de hoy, no se usa dos veces y vuelve al deshacer', () => {
  const { e, ficha, cobrar, dorys } = conSena();
  assert.equal(ficha().sena, null); // agendó por WhatsApp
  assert.equal(comprobante(e, 'r1abc'), 'POST de reservas');
  comprobante(e, 'r1abc'); // lo mandó dos veces
  assert.equal(e.filas('Club Señas').length, 1);
  reservar(e, 'r1abc', '2027-04-10', 'Comprobante recibido - revisar');
  const s = ficha().sena;
  assert.deepEqual(s, { caso: 'pagada', monto: 390, reserva: 'r1abc', turnos: [{ servicio: 'Limpieza facial profunda', fecha: '2027-04-10', horario: '16:00' }] });
  const r = cobrar(1300, 390, 'r1abc');
  // La seña cuenta como plata pagada: el 5% es sobre los $1.300.
  assert.deepEqual([r.cobroHoy.cobrado, r.cobroHoy.sena, r.cobroHoy.cashback, r.cobroHoy.sello, r.sena], [1300, 390, 65, 1, null]);
  assert.equal(dorys('deshacer_cobro', { id: r.cobroHoy.id }).sena.monto, 390);
});

test('seña: reservó y no mandó el comprobante, no hay monto, o es de otro turno', () => {
  const { e, ficha } = conSena();
  reservar(e, 'r1', '2027-04-10');
  assert.deepEqual([ficha().sena.caso, ficha().sena.monto, ficha().sena.reserva], ['sin', 0, '']);
  e.filas('reservas')[0][8] = 'Comprobante recibido - revisar';
  assert.deepEqual([ficha().sena.caso, ficha().sena.monto], ['pagada', 0]);
  e.filas('reservas')[0][8] = 'Cancelada';
  assert.equal(ficha().sena, null);
  reservar(e, 'r2', '2027-04-05', 'Comprobante recibido - revisar', '+598 99 123 456');
  comprobante(e, 'r2');
  assert.deepEqual([ficha().sena.caso, ficha().sena.monto, ficha().sena.turnos[0].fecha], ['otra', 390, '2027-04-05']);
  e.ahora = new Date('2027-07-10T15:00:00Z');
  assert.equal(ficha().sena, null); // ya pasó mucho
});

test('seña: dos turnos hoy se suman y la de otra clienta no aparece', () => {
  const { e, ficha } = conSena();
  [['r1', 390], ['r2', 150]].forEach(([id, m]) => { comprobante(e, id, m); reservar(e, id, '2027-04-10', 'Comprobante recibido - revisar'); });
  comprobante(e, 'r3', 900); reservar(e, 'r3', '2027-04-10', 'Comprobante recibido - revisar', 98111222);
  assert.deepEqual([ficha().sena.monto, ficha().sena.reserva], [540, 'r1 r2']);
});

test('seña: a mano, con saldo y con topes', () => {
  const { cobrar } = conSena();
  assert.equal(cobrar(500, 600).codigo, 'sena');
  assert.equal(cobrar(500, -1).codigo, 'sena');
  assert.equal(cobrar(500, 1.5).codigo, 'sena');
  assert.equal(cobrar(500, 150).cobroHoy.sena, 150); // suma $25 de saldo
  // Con $490 de seña sobre $500 faltan $10: usa solo $10 del saldo.
  const r = cobrar(500, 490, '', { usarSaldo: true, total: 490 });
  assert.deepEqual([r.cobroHoy.saldoUsado, r.cobroHoy.cobrado, r.cuenta.saldo], [10, 490, 40]);
  assert.equal(cobrar(500).cobroHoy.sena, 0); // la pantalla anterior no manda la seña y sigue andando
});

test('seña: si algo falla, ni el comprobante ni el cobro se frenan', () => {
  const { e, ficha, cobrar } = conSena();
  e.candado.ocupado = true;
  assert.equal(comprobante(e, 'r1'), 'POST de reservas');
  e.candado.ocupado = false;
  for (const m of ['mucho', -5, 1e9, null]) assert.equal(comprobante(e, 'r1', m), 'POST de reservas');
  assert.equal(e.crudo({ action: 'comprobante', idReserva: '=IMAGE("x")', monto: 100 }), 'POST de reservas');
  assert.equal(e.filas('Club Señas').length, 0);
  e.hojas.splice(e.hojas.findIndex(h => h.nombre === 'reservas'), 1);
  assert.equal(ficha().sena, null);
  assert.equal(cobrar(500, 100).ok, true);
  assert.equal(comprobante(crearEntorno(), 'r1'), 'POST de reservas'); // sin instalar el club
});

test('seña: una hoja instalada antes se pone al día sola, sin perder cobros', () => {
  const { e, cobrar } = conSena();
  cobrar(500);
  const cobros = e.hoja('Club Cobros');
  cobros.filas.forEach(f => f.splice(15));
  e.hojas.splice(e.hojas.findIndex(h => h.nombre === 'Club Señas'), 1);
  comprobante(e, 'r1');
  assert.equal(e.filas('Club Señas').length, 1);
  assert.equal(cobrar(1000, 300).cobroHoy.sena, 300);
  assert.deepEqual([...cobros.filas[0].slice(14)], ['Id', 'Seña', 'Reserva']);
  assert.equal(cobros.filas[1][4], '500');
});
