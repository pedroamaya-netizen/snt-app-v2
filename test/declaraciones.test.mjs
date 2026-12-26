import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/lib/fiscal.js';
import * as D from '../src/lib/declaraciones.js';
import { crearCompras } from '../src/lib/compras.js';
import { crearRetenciones } from '../src/lib/retenciones.js';
import { crearCierres } from '../src/lib/cierres.js';
import { crearAcceso } from '../src/lib/permisos.js';
import { crearAlmacen } from '../src/lib/store.js';
import libros from '../src/views/libros.js';
import { aporteDpp, renta } from '../src/views/declaraciones.js';

const memoria = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const NOW = () => new Date('2026-12-26T15:00:00Z');
const FIRMA = { metodo: 'PIN', certificado: 'X', fecha: '2026-12-26T11:00:00-04:00' };
function crearApp(tipo = 'ESPECIAL') {
  const store = crearAlmacen(memoria(), NOW); store.reiniciar({ conDatos: true }); store.setTipo(tipo);
  const app = { store, F, s: {}, hoy: NOW, toasts: [], toast(m, mal) { this.toasts.push([m, mal]); }, hoja(h) { this.hojaActual = h; }, refrescarHoja() {}, cerrarHoja() { this.hojaActual = null; }, ir(h) { this.destino = h; }, render() {} };
  app.acceso = crearAcceso(app, memoria());
  app.retenciones = crearRetenciones(app, memoria()); app.compras = crearCompras(app, memoria()); app.cierres = crearCierres(app, memoria());
  app.declaraciones = D.crearDeclaraciones(app, memoria());
  return app;
}

test('IVA 99030: casillas de los libros, arrastre del excedente y cierre de la cuenta', () => {
  const app = crearApp(), e = app.declaraciones.estadoIva('2026-11'), c = e.casillas;
  assert.equal(c[49], F.r2(c[43] + c[452] + c[453]));
  assert.equal(c[39], F.r2(c[36] + c[20]));
  assert.equal(c[60], Math.max(0, F.r2(c[39] - c[49])));
  const dic = app.declaraciones.forma99030('2026-12');
  assert.equal(dic[20], c[60], 'diciembre arrastra el excedente de noviembre');
  assert.equal(dic[442], 5000, 'la alícuota adicional de los libros va a la casilla 442');
  assert.equal(dic[90], Math.max(0, dic[56]));
});
test('casillas 99030: cuota, retenciones descontadas y total a pagar', () => {
  const vacio = () => ({ anulado: false, montos: {} });
  const venta = { ...vacio(), montos: { base16: 1000, iva16: 160, retenido: 120 } }, compra = { ...vacio(), montos: { base16: 500, iva16: 80 } };
  const c = D.casillas99030([venta], [compra], { credito: 30, retenciones: 10 });
  assert.deepEqual([c[49], c[39], c[53], c[74], c[55], c[67], c[90]], [160, 110, 50, 130, 50, 80, 0]);
});
test('casillas 99030: la alícuota adicional y las importaciones entran en los totales', () => {
  const venta = { anulado: false, montos: { baseAd: 1000, iva16Ad: 160, iva15Ad: 150 } };
  const compra = { anulado: false, montos: { baseImp: 500, ivaImp: 80, baseAd: 200, iva16Ad: 32, iva15Ad: 30 } };
  const c = D.casillas99030([venta], [compra]);
  assert.deepEqual([c[442], c[452], c[46], c[47]], [1000, 310, 1000, 310]);
  assert.deepEqual([c[31], c[32], c[332], c[342], c[35], c[36], c[90]], [500, 80, 200, 62, 700, 142, 168]);
});
test('IVA: solo meses terminados; presentar, no repetir, sustituir si cambian los libros', () => {
  const app = crearApp(), dec = app.declaraciones;
  assert.throws(() => dec.presentarIva('2026-12', FIRMA), /todavía no termina/);
  assert.throws(() => dec.presentarIva('2026-11', null), /Firma/);
  const uno = dec.presentarIva('2026-11', FIRMA);
  assert.equal(uno.numeroPlanilla, '99030-202611-000001'); assert.equal(uno.fecha, '2026-12-26'); assert.equal(uno.estado, uno.monto > 0 ? 'PENDIENTE_PAGO' : 'SIN_PAGO');
  assert.throws(() => dec.presentarIva('2026-11', FIRMA), /no cambiaron/);
  app.store.emitirFactura({ ...F.draftVacio(), receptor: { rif: 'V-12345678-9', nombre: 'María Pérez', contribuyente: false }, items: [{ key: 1, descripcion: 'Venta con retraso', cantidad: '1', precio: '10.000,00', alicuota: 'G', regalo: false }] }, { fecha: '2026-11-14T10:00:00-04:00' });
  assert.ok(dec.estadoIva('2026-11').puedeSustituir);
  const dos = dec.presentarIva('2026-11', FIRMA);
  assert.ok(dos.sustitutiva && dec.listar().find(d => d.numeroPlanilla === uno.numeroPlanilla).estado === 'ANULADA');
});
test('forma 35: por quincena, con los comprobantes del agente', () => {
  const app = crearApp(), dec = app.declaraciones;
  assert.match(dec.estado35('2026-12', 2).motivo, /todavía no termina/);
  const e = dec.estado35('2026-12', 1);
  const suma = app.retenciones.listar().filter(d => d.tipo === 'IVA' && d.periodo === '2026-12' && Number(d.fechaEmision.slice(8)) <= 15).reduce((s, d) => s + d.totales.retenido, 0);
  assert.equal(e.total, F.r2(suma));
  if (e.comprobantes) { const p = dec.presentar35('2026-12', 1, FIRMA); assert.match(p.numeroPlanilla, /^35-202612-1-\d{6}$/); assert.throws(() => dec.presentar35('2026-12', 1, FIRMA), /no cambiaron/); }
  else assert.match(e.motivo, /No hay comprobantes/);
});
test('IGTF: conceptos, operaciones, base e impuesto; oculto sin percepción', () => {
  const app = crearApp(), dec = app.declaraciones;
  assert.ok(!dec.percibeIgtf(), 'sin percepción todavía');
  assert.ok(app.store.igtfDeEjemplo());
  assert.ok(dec.percibeIgtf());
  const e = dec.estadoIgtf('2026-12', 1);
  assert.ok(e.operaciones >= 1 && e.items[0].alicuota === 3 && e.base > e.impuesto);
  const p = dec.presentarIgtf('2026-12', 1, FIRMA); assert.match(p.numeroPlanilla, /^99021-202612-1-\d{6}$/);
  app.s.libro = { libro: 'ventas', periodo: '2026-12' }; assert.ok(libros.html(app).includes('IGTF · forma 99021'));
  app.store.reiniciar({ conDatos: false }); assert.ok(!libros.html(app).includes('IGTF · forma 99021'));
});
test('forma 35 solo para agentes de retención', () => {
  const app = crearApp('ORDINARIO'); app.s.libro = { libro: 'compras', periodo: '2026-12' };
  assert.ok(!libros.html(app).includes('Retenciones de IVA · forma 35') && libros.html(app).includes('IVA · forma 99030'));
});
test('DPP: base mínima, 9 %, mes terminado y una por mes', () => {
  assert.deepEqual([D.calcularDpp({ empleados: '2', sueldos: '' }).base, D.calcularDpp({ empleados: '2', sueldos: '' }).impuesto], [16226.6, 1460.39]);
  assert.equal(D.calcularDpp({ empleados: '2', sueldos: '100.000,00' }).impuesto, 9000);
  const app = crearApp(), dec = app.declaraciones;
  assert.match(dec.validarDpp('2026-12', { empleados: '2' }), /todavía no termina/);
  assert.match(dec.validarDpp('2026-11', { empleados: '0' }), /mayor que cero/);
  const p = dec.presentarDpp('2026-11', { empleados: '2', sueldos: '' }, FIRMA);
  assert.equal(p.numeroPlanilla, '99019-202611-000001'); assert.equal(p.estado, 'PENDIENTE_PAGO');
  assert.throws(() => dec.presentarDpp('2026-11', { empleados: '2' }, FIRMA), /ya tiene/);
  assert.ok(aporteDpp.html(app).includes('99019-202611-000001'));
});
test('Renta: Tarifa 1 para natural, 34 % para jurídica, retenciones y crédito', () => {
  const nat = D.calcularRenta({ 101: '86.000,00' }, false);            // 2.000 U.T. → 12 % − 75 U.T.
  assert.deepEqual([nat.casillas[201], nat.casillas[202], nat.casillas[204]], [7095, 430, 6665]);
  const jur = D.calcularRenta({ 101: '100.000,00', 103: '5.000,00', 301: '40.000,00' }, true);
  assert.deepEqual([jur.casillas[103], jur.casillas[201], jur.totalAPagar, jur.credito], [0, 34000, 0, 6000]);
  const app = crearApp(), dec = app.declaraciones;
  assert.equal(dec.opcionesRenta().length, 3);
  assert.throws(() => dec.presentarRenta(2026, 'DEFINITIVA', { 101: '1' }, FIRMA), /todavía no termina/);
  assert.throws(() => dec.presentarRenta(2025, 'DEFINITIVA', {}, FIRMA), /casilla 101/);
  const p = dec.presentarRenta(2025, 'DEFINITIVA', { 101: '100.000,00' }, FIRMA);
  assert.equal(p.numeroPlanilla, '99025-2025-000001');
  assert.ok(renta.html(app).includes('99025-2025-000001') && renta.html(app).includes('A. Enriquecimiento'));
  assert.equal(dec.presentarRenta(2026, 'ESTIMADA', { 101: '50.000,00' }, FIRMA).numeroPlanilla, '99026-2026-000001');
});
