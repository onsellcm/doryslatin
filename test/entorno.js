/* Imita lo justo de Google Apps Script para correr Club.gs en la computadora,
   sin tocar la hoja real. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

class Hoja {
  constructor(nombre, filas = []) { this.nombre = nombre; this.filas = filas; this.max = 1000; }
  getName() { return this.nombre; }
  getMaxRows() { return this.max; }
  getLastRow() { return this.filas.length; }
  getLastColumn() { return Math.max(0, ...this.filas.map(f => f.length)); }
  insertRowAfter() { this.max++; }
  insertColumnAfter(c) { this.filas.forEach(f => f.splice(c, 0, '')); }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  setFrozenRows() {}
  appendRow(fila) { this.filas.push(fila); }
  getRange(f, c, nf = 1, nc = 1) {
    const hoja = this;
    if (f + nf - 1 > hoja.max) throw new Error('Rango fuera de la hoja');
    const rango = {
      setNumberFormat: () => rango, setFontWeight: () => rango, setDataValidation: () => rango,
      setValue: v => rango.setValues([[v]]),
      setValues(v) {
        if (v.length !== nf || v[0].length !== nc) throw new Error('Tamaño de rango incorrecto');
        v.forEach((fila, i) => {
          while (hoja.filas.length < f + i) hoja.filas.push([]);
          fila.forEach((x, j) => { hoja.filas[f + i - 1][c + j - 1] = x; });
        });
        return rango;
      },
      getValues: () => Array.from({ length: nf }, (_, i) =>
        Array.from({ length: nc }, (_, j) => (hoja.filas[f + i - 1] || [])[c + j - 1] ?? '')),
    };
    return rango;
  }
}

function crearEntorno({ ahora = '2027-03-10T15:00:00Z' } = {}) {
  const hojas = [
    new Hoja('reservas', [['Fecha de solicitud', 'Nombre', 'WhatsApp']]),
    new Hoja('Reseñas', [['Fecha', 'Estrellas']]),
  ];
  const cache = new Map();
  const env = { ahora: new Date(ahora), azar: Math.random, candado: { tomado: false, ocupado: false, veces: 0 }, errores: [], correos: [], cupo: 100, fallaCorreo: () => false, activadores: [], cuenta: 'dorys@ejemplo.com' };
  const libro = {
    getSheetByName: n => hojas.find(h => h.nombre === n) || null,
    getSheets: () => hojas,
    getSpreadsheetTimeZone: () => 'America/Los_Angeles',
    insertSheet(n, i) { const h = new Hoja(n); hojas.splice(i, 0, h); return h; },
  };
  const validacion = { requireValueInList: () => validacion, build: () => ({}) };
  const ctx = vm.createContext({
    console: { error: m => env.errores.push(m), log() {} },
    SHEET_ID: 'hoja-de-reservas',
    CALENDAR_ID: 'dorys@ejemplo.com',
    Session: { getEffectiveUser: () => ({ getEmail: () => env.cuenta }) },
    MailApp: {
      getRemainingDailyQuota: () => env.cupo,
      sendEmail(m) {
        if (env.candado.tomado) throw new Error('Se manda sin el candado');
        if (env.fallaCorreo(m)) throw new Error('Invalid email');
        env.cupo--;
        env.correos.push(m);
      },
    },
    ScriptApp: {
      getProjectTriggers: () => [...env.activadores],
      deleteTrigger: t => { env.activadores = env.activadores.filter(x => x !== t); },
      newTrigger(funcion) {
        const t = { funcion, getHandlerFunction: () => funcion };
        const b = { timeBased: () => b, everyDays: n => (t.cada = n, b), atHour: h => (t.hora = h, b), inTimezone: z => (t.zona = z, b), create: () => (env.activadores.push(t), t) };
        return b;
      },
    },
    SpreadsheetApp: { getActiveSpreadsheet: () => null, openById: id => (id === 'hoja-de-reservas' ? libro : null), flush() {}, newDataValidation: () => validacion },
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
    LockService: { getScriptLock: () => ({
      tryLock() { if (env.candado.ocupado) return false; env.candado.tomado = true; env.candado.veces++; return true; },
      releaseLock() { env.candado.tomado = false; },
    }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      formatDate(d, zona, formato) {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
          timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        }).formatToParts(d).map(x => [x.type, x.value]));
        return formato.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute);
      },
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: texto => ({ texto, setMimeType() { return this; } }),
    },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/Club.gs'), 'utf8'), ctx);
  /* Un doGet y doPost de reservas de mentira, con la línea del club agregada
     igual que en la guía. No es el código real de Dorys. */
  vm.runInContext(`
    function doGet(e) { var club = clubGet(e); if (club) return club; return 'GET de reservas'; }
    function doPost(e) {
      var club = clubPost(e); if (club) return club;
      var d = JSON.parse(e.postData.contents);
      SpreadsheetApp.openById(SHEET_ID).getSheetByName('reservas').appendRow(['hoy', d.nombre, d.whatsapp]);
      return 'POST de reservas';
    }`, ctx);
  ctx.clubReloj_ = () => env.ahora;
  ctx.clubAzar_ = () => env.azar();

  env.ctx = ctx;
  env.hoja = n => hojas.find(h => h.nombre === n);
  env.hojas = hojas;
  env.filas = n => env.hoja(n).filas.slice(1);
  env.config = (dato, valor) => {
    const fila = env.filas('Club Config').find(f => f[0] === dato);
    if (valor !== undefined) fila[1] = valor;
    return fila[1];
  };
  env.promo = (nombre, desde, hasta) => env.hoja('Club Promos').filas.push([nombre, desde, hasta, 'Activa']);
  env.crudo = cuerpo => ctx.doPost({ postData: { contents: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) } });
  env.post = cuerpo => JSON.parse(env.crudo(cuerpo).texto);
  env.abrir = () => {
    ctx.clubInstalar();
    env.config('Club abierto', 'SI');
    return env;
  };
  return env;
}
module.exports = { crearEntorno };
