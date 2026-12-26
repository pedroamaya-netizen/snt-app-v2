/* Libros de ejemplo (demostración): unos 300 documentos por libro, siempre los mismos para un período. Solo sirven para ver los libros
 * llenos: no entran al almacén, no se declaran y no se envían a ninguna parte. Misma forma de renglón que src/lib/libros.js. */
import { montosVacios, r2 } from './libros.js';

export const TOTAL_EJEMPLO = 300;

const CLIENTES = [['J401234567', 'Distribuidora Ávila, C.A.', true], ['J309876543', 'Joyería Caracas, C.A.', true], ['J501112223', 'Servicios Integrales Delta, C.A.', true],
  ['J298765432', 'Inversiones Nohemí RJ, C.A.', true], ['J312345678', 'Ferretería El Tornillo, C.A.', true], ['V123456789', 'María Pérez', false],
  ['V155556660', 'José Rodríguez', false], ['V201234567', 'Luisa Fernández', false], ['-1', 'Consumidor final', false]];
const PROVEEDORES = [['J299998881', 'Papelería Central, C.A.'], ['J312345670', 'Electro Hogar, C.A.'], ['J407778889', 'Licores del Este, C.A.'],
  ['J501234560', 'Alimentos La Pradera, C.A.'], ['J308765430', 'Transporte Los Andes, C.A.'], ['V155556660', 'Taller Mecánico Rodríguez']];

function azar(semilla) {
  let s = semilla >>> 0 || 1;
  return () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 4294967296; };
}
const ocho = n => String(n).padStart(8, '0');

/** Columnas de dinero de un documento: `lineas` = [[alícuota 16|8|31, base]], con su signo ya aplicado al final. */
function montos(signo, lineas, exentas, sinDerecho) {
  const m = montosVacios();
  for (const [a, base] of lineas) {
    if (a === 16) { m.base16 = r2(m.base16 + base); m.iva16 = r2(m.iva16 + base * 0.16); }
    else if (a === 8) { m.base8 = r2(m.base8 + base); m.iva8 = r2(m.iva8 + base * 0.08); }
    else { m.baseAd = r2(m.baseAd + base); m.iva16Ad = r2(m.iva16Ad + base * 0.16); m.iva15Ad = r2(m.iva15Ad + base * 0.15); }
  }
  m.exentas = exentas; m.sinDerecho = sinDerecho; m.noGravadas = r2(exentas + sinDerecho);
  m.total = r2(m.base16 + m.iva16 + m.base8 + m.iva8 + m.baseAd + m.iva16Ad + m.iva15Ad + m.noGravadas);
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v ? r2(signo * v) : 0]));
}
const ivaDe = m => r2(m.iva16 + m.iva8 + m.iva16Ad + m.iva15Ad);

/** Renglones de ejemplo de un libro y período (AAAA-MM). `hastaDia` evita fechas futuras en el mes en curso. */
export function librosEjemplo(libro, periodo, hastaDia = 28, total = TOTAL_EJEMPLO) {
  const ventas = libro === 'VENTAS', dias = Math.min(28, Math.max(1, hastaDia));
  const rnd = azar(Number(periodo.replace('-', '')) * 7 + (ventas ? 1 : 2));
  const elegir = a => a[Math.floor(rnd() * a.length)];
  const rs = [], facturas = [];
  let nFac = 100, nNc = 100, nNd = 100, ctl = 1000, comp = 100;
  for (let k = 0; k < total; k++) {
    const dia = 1 + Math.floor((k * dias) / total), fecha = `${periodo}-${String(dia).padStart(2, '0')}`, x = rnd();
    const [rif, nombre, contribuyente] = ventas ? elegir(CLIENTES) : [...elegir(PROVEEDORES), null];
    const base = r2(50 + rnd() * 2500), alic = elegir([16, 16, 16, 16, 8, 31]);
    const lineas = rnd() < 0.2 ? [[16, base], [8, r2(base / 3)]] : [[alic, base]];
    const exentas = rnd() < 0.15 ? r2(rnd() * 300) : 0;
    const comun = { id: `ej-${ventas ? 'v' : 'c'}-${k + 1}`, n: k + 1, fecha, control: `00-${ocho(++ctl)}`, afecta: '', rif, nombre, contribuyente,
      anulado: false, tt: ventas ? null : '01', ret: null, enlace: null };
    const numero = (prefijo, n) => (ventas ? ocho(n) : `${prefijo}-${String(n).padStart(6, '0')}`);
    if (x < 0.03) {                                   // anulada: conserva su lugar y su número, en cero
      rs.push({ ...comun, tipo: 'FAC', numero: numero('A', nFac++), anulado: true, tt: ventas ? null : '03', montos: montosVacios() });
    } else if (x < 0.09 && facturas.length) {         // nota de crédito (resta) o de débito (suma) sobre una factura anterior
      const esNc = x < 0.07, f = elegir(facturas);
      rs.push({ ...comun, tipo: esNc ? 'NC' : 'ND', numero: numero(esNc ? 'NC' : 'ND', esNc ? nNc++ : nNd++), afecta: f.numero,
        rif: f.rif, nombre: f.nombre, contribuyente: f.contribuyente, tt: ventas ? null : '04', montos: montos(esNc ? -1 : 1, [[16, r2(base / (esNc ? 4 : 6))]], 0, 0) });
    } else {
      const sinDerecho = !ventas && rnd() < 0.06;
      const m = sinDerecho ? montos(1, [], 0, base) : montos(1, lineas, exentas, 0);
      const r = { ...comun, tipo: 'FAC', numero: numero('A', nFac++), montos: m };
      const retiene = ventas ? contribuyente : true;
      if (retiene && !sinDerecho && rnd() < (ventas ? 0.3 : 0.4)) {
        const monto = r2(ivaDe(m) * 0.75), diaRet = Math.min(dias, dia + 2);
        r.ret = { numero: `${periodo.replace('-', '')}${ocho(++comp)}`, fecha: `${periodo}-${String(diaRet).padStart(2, '0')}`, monto };
        r.montos = { ...m, retenido: monto };
      }
      rs.push(r); facturas.push(r);
    }
  }
  return rs;
}
