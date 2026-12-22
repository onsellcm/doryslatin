/* Se corre con: node --test */
const test = require('node:test');
const assert = require('node:assert/strict');
const { crearEntorno } = require('./entorno.js');

const ANA = { action: 'club_registro', nombre: 'Ana Prueba', whatsapp: '099 123 456', dia: '20', mes: '3', email: 'ana@ejemplo.com' };

test('las reservas siguen igual: el club ignora lo que no es suyo', () => {
  const e = crearEntorno().abrir();
  const antes = JSON.stringify(['Club Clientes', 'Club Regalos', 'Club Visitas'].map(e.filas));
  assert.equal(e.crudo({ action: 'reserva', nombre: 'Eva', whatsapp: '098111222' }), 'POST de reservas');
  assert.equal(JSON.stringify(e.filas('reservas')), '[["hoy","Eva","098111222"]]');
  assert.equal(e.ctx.doGet({ parameter: { action: 'disponibilidad' } }), 'GET de reservas');
  assert.equal(e.ctx.doGet({ parameter: {} }), 'GET de reservas');
  assert.equal(e.ctx.clubPost({ postData: { contents: 'esto no es json' } }), null);
  assert.equal(e.ctx.clubPost({}), null);
  assert.equal(JSON.stringify(['Club Clientes', 'Club Regalos', 'Club Visitas'].map(e.filas)), antes);
});

test('una reserva funciona aunque el club no esté instalado', () => {
  const e = crearEntorno();
  assert.equal(e.crudo({ action: 'reserva', nombre: 'Eva', whatsapp: '1' }), 'POST de reservas');
  assert.deepEqual(JSON.parse(e.ctx.doGet({ parameter: { action: 'club_estado' } }).texto), { ok: true, club: true, abierto: false });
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

test('cerrado hasta que Dorys diga SI y haya regalo', () => {
  const e = crearEntorno();
  e.ctx.clubInstalar();
  assert.equal(e.post(ANA).codigo, 'cerrado');
  e.config('Club abierto', 'SI');
  assert.equal(e.post(ANA).codigo, 'cerrado');
  e.config('Regalo de bienvenida', 'Algo');
  assert.equal(e.post(ANA).ok, true);
});

test('un solo regalo por WhatsApp, lo escriban como lo escriban', () => {
  const e = crearEntorno().abrir();
  const primera = e.post(ANA);
  assert.equal(primera.nueva, true);
  assert.equal(primera.regalos.length, 1);
  for (const whatsapp of ['099123456', '99123456', '+598 99 123 456', '00598 99-123-456', '598099123456', ' (099) 123.456 ']) {
    const r = e.post({ ...ANA, nombre: 'Otra', whatsapp });
    assert.equal(r.yaEstaba, true, whatsapp);
    assert.equal(r.token, primera.token);
  }
  const otra = e.post({ ...ANA, whatsapp: '+59899123456', dia: '1', mes: '1' });
  assert.equal(otra.codigo, 'ya_registrada');
  assert.equal(otra.token, undefined);
  assert.equal(e.filas('Club Clientes').length, 1);
  assert.equal(e.filas('Club Regalos').length, 1);
});

test('dos pedidos a la vez: se escribe solo con el candado tomado', () => {
  const e = crearEntorno().abrir();
  const real = e.ctx.clubAgregar_;
  e.ctx.clubAgregar_ = (...a) => { assert.equal(e.candado.tomado, true); return real(...a); };
  const r = e.post(ANA);
  e.post({ action: 'club_checkin', k: e.config('Clave del QR'), token: r.token });
  e.post({ action: 'club_girar', token: r.token, giro: 'registro' });
  assert.equal(e.candado.veces, 3);
  assert.equal(e.candado.tomado, false);
  e.candado.ocupado = true;
  assert.equal(e.post({ ...ANA, whatsapp: '098765432' }).codigo, 'ocupado');
  assert.equal(e.filas('Club Clientes').length, 1);
});

test('números de Uruguay, Brasil y Argentina', () => {
  const { ctx } = crearEntorno();
  const casos = {
    '099 123 456': '59899123456', '+55 55 99999-1234': '5555999991234', '55 99999-1234': '5555999991234',
    '55 9999-1234': '5555999991234', '+55 (55) 9999-1234': '5555999991234', '+54 9 11 1234 5678': '5491112345678',
    '+54 11 1234 5678': '5491112345678', '+34 612 345 678': '34612345678',
    '': '', '123': '', '4622 1234': '', '59832456226': '', 'hola': '',
  };
  for (const [entrada, salida] of Object.entries(casos)) assert.equal(ctx.clubWhatsapp_(entrada), salida, entrada);
});

test('datos inválidos no crean nada', () => {
  const e = crearEntorno().abrir();
  assert.equal(e.post({ ...ANA, nombre: ' ' }).codigo, 'nombre');
  assert.equal(e.post({ ...ANA, whatsapp: '12' }).codigo, 'whatsapp');
  assert.equal(e.post({ ...ANA, dia: '31', mes: '2' }).codigo, 'cumple');
  assert.equal(e.post({ ...ANA, dia: '' }).codigo, 'cumple');
  assert.equal(e.post({ ...ANA, email: 'ana@' }).codigo, 'email');
  assert.equal(e.filas('Club Clientes').length, 0);
  e.post({ ...ANA, nombre: '=HYPERLINK("x")', email: '' });
  assert.equal(e.filas('Club Clientes')[0][1], 'HYPERLINK("x")');
});

test('probar cumpleaños ajenos se bloquea', () => {
  const e = crearEntorno().abrir();
  e.post(ANA);
  const intento = dia => e.post({ action: 'club_recuperar', whatsapp: ANA.whatsapp, dia, mes: 1 });
  for (let d = 1; d <= 5; d++) assert.equal(intento(d).codigo, 'cumple');
  assert.equal(intento(6).codigo, 'bloqueado');
  assert.equal(e.post({ action: 'club_recuperar', whatsapp: ANA.whatsapp, dia: 20, mes: 3 }).codigo, 'bloqueado');
});

test('la ruleta la decide el servidor y se gira una vez por registro', () => {
  const e = crearEntorno().abrir();
  const { token, giros } = e.post(ANA);
  assert.deepEqual(giros.map(g => g.clave), ['registro']);
  e.azar = () => 0;
  const r = e.post({ action: 'club_girar', token, giro: 'registro', indice: 1, premio: 'Un auto' });
  assert.equal(r.premio, '10% de descuento');
  assert.equal(r.indice, 0);
  assert.equal(r.regalos.length, 2);
  assert.deepEqual(r.giros, []);
  assert.equal(e.post({ action: 'club_girar', token, giro: 'registro' }).codigo, 'sin_giro');
  assert.equal(e.post({ action: 'club_girar', token, giro: 'cumple' }).codigo, 'sin_giro');
  assert.equal(e.post({ action: 'club_girar', token: 'x', giro: 'registro' }).codigo, 'token');
  assert.equal(e.filas('Club Regalos').length, 2);
});

test('"Seguí participando" gasta el giro y no da regalo', () => {
  const e = crearEntorno().abrir();
  const { token } = e.post(ANA);
  e.azar = () => 0.99;
  const r = e.post({ action: 'club_girar', token, giro: 'registro' });
  assert.equal(r.gano, false);
  assert.equal(r.regalos.length, 1);
  assert.deepEqual(r.giros, []);
});

test('los pesos se respetan y los premios inactivos no salen', () => {
  const e = crearEntorno().abrir([['A', '30', 'SI', '', 'SI'], ['B', '10', 'SI', '', 'SI'], ['C', '500', 'SI', '', 'NO']]);
  const premios = e.ctx.clubPremios_();
  assert.deepEqual(Array.from(premios, p => p.nombre), ['A', 'B']);
  const n = [0, 0];
  for (let i = 0; i < 1000; i++) { e.azar = () => i / 1000; n[e.ctx.clubSortear_(premios)]++; }
  assert.deepEqual(n, [750, 250]);
});

test('giro de cumpleaños: solo en su semana, una vez por año', () => {
  const e = crearEntorno().abrir();
  const { token } = e.post(ANA);
  e.post({ action: 'club_girar', token, giro: 'registro' });
  const giros = fecha => { e.ahora = new Date(fecha); return e.post({ action: 'club_tarjeta', token }).giros.map(g => g.clave); };
  assert.deepEqual(giros('2027-03-20T02:59:00Z'), []);          // 19/03 a las 23:59 en Uruguay
  assert.deepEqual(giros('2027-03-20T03:01:00Z'), ['cumple']);  // 20/03 a las 00:01
  assert.deepEqual(giros('2027-03-26T15:00:00Z'), ['cumple']);
  assert.deepEqual(giros('2027-03-27T15:00:00Z'), []);
  e.ahora = new Date('2027-03-21T15:00:00Z');
  assert.equal(e.post({ action: 'club_girar', token, giro: 'cumple' }).ok, true);
  assert.equal(e.post({ action: 'club_girar', token, giro: 'cumple' }).codigo, 'sin_giro');
  assert.deepEqual(giros('2028-03-20T15:00:00Z'), ['cumple']);
});

test('cumpleaños: no vale anotarse ese mismo día; fin de año y 29 de febrero', () => {
  const e = crearEntorno({ ahora: '2027-03-20T15:00:00Z' }).abrir();
  assert.deepEqual(e.post(ANA).giros.map(g => g.clave), ['registro']);
  const dic = e.post({ ...ANA, whatsapp: '098111222', dia: 30, mes: 12 });
  e.ahora = new Date('2028-01-03T15:00:00Z');
  assert.ok(e.post({ action: 'club_tarjeta', token: dic.token }).giros.some(g => g.clave === 'cumple'));
  assert.equal(e.ctx.clubDiaCumple_('29/02', 2027), '2027-02-28');
  assert.equal(e.ctx.clubDiaCumple_('29/02', 2028), '2028-02-29');
});

test('promo: un giro por persona, solo entre sus fechas', () => {
  const e = crearEntorno().abrir();
  const { token } = e.post(ANA);
  e.config('Promo: nombre', 'Semana de la mujer');
  e.config('Promo: desde', '11/03/2027');
  e.config('Promo: hasta', '12/03/2027');
  const tiene = () => e.post({ action: 'club_tarjeta', token }).giros.some(g => g.clave === 'promo');
  assert.equal(tiene(), false);
  e.ahora = new Date('2027-03-11T15:00:00Z');
  assert.equal(tiene(), true);
  e.post({ action: 'club_girar', token, giro: 'promo' });
  assert.equal(tiene(), false);
  e.config('Promo: nombre', 'Otra promo');
  assert.equal(tiene(), true);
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

test('un regalo usado o vencido deja de aparecer', () => {
  const e = crearEntorno().abrir();
  const { token } = e.post(ANA);
  const cuantos = () => e.post({ action: 'club_tarjeta', token }).regalos.length;
  e.ahora = new Date('2027-04-09T15:00:00Z');
  assert.equal(cuantos(), 1);
  e.ahora = new Date('2027-04-10T15:00:00Z');
  assert.equal(cuantos(), 0);
  e.ahora = new Date('2027-03-11T15:00:00Z');
  e.filas('Club Regalos')[0][7] = 'Usado';
  assert.equal(cuantos(), 0);
});

test('si algo falla se avisa sin romper, y queda anotado', () => {
  const e = crearEntorno().abrir();
  e.ctx.clubAgregar_ = () => { throw new Error('hoja caída'); };
  assert.equal(e.post(ANA).codigo, 'error');
  assert.equal(e.candado.tomado, false);
  assert.match(e.errores[0], /hoja caída/);
});
