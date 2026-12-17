import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/lib/fiscal.js';
import { crearAlmacen, caracasIso } from '../src/lib/store.js';

const memoria = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const NOW = () => new Date('2026-12-16T15:00:00Z');
const cli = { rif: 'J-30456789-1', nombre: 'Cliente, C.A.', contribuyente: true };
const draft = (items = [{ key: 1, descripcion: 'Silla', cantidad: '1', precio: '100,00', alicuota: 'G', regalo: false }], extra = {}) => ({ ...F.draftVacio(), receptor: cli, items, ...extra });

test('la numeración arranca en 00000001 y el control en 00-00000001', () => {
  const s = crearAlmacen(memoria(), NOW); s.reiniciar();
  const f = s.emitirFactura(draft());
  assert.equal(f.numero, '00000001'); assert.equal(f.numeroControl, '00-00000001');
  const g = s.emitirFactura(draft());
  assert.equal(g.numero, '00000002'); assert.equal(g.numeroControl, '00-00000002');
  const nc = s.emitirNotaCredito({ facturaId: f.id, caso: 'DEVOLUCION', motivo: 'Ajuste', sel: { 1: { sel: true, cant: '1' } } });
  assert.equal(nc.nota.numero, '00000001');             // una serie de número por tipo de documento
  assert.equal(nc.nota.numeroControl, '00-00000003');   // una sola serie de control por emisor
});

test('editar el catálogo o cambiar la tasa nunca cambia las facturas ya emitidas', () => {
  const s = crearAlmacen(memoria(), NOW); s.reiniciar();
  const it = s.guardarItem({ nombre: 'Silla', precio: '100,00', alicuota: 'G' });
  const f = s.emitirFactura(draft([{ key: 1, descripcion: it.nombre, cantidad: '1', precio: it.precio, alicuota: it.alicuota, regalo: false }]));
  const antes = JSON.stringify(s.doc(f.id));
  s.guardarItem({ ...it, precio: '999,00', alicuota: 'E', nombre: 'Silla cara' });
  assert.equal(JSON.stringify(s.doc(f.id)), antes);
  assert.equal(s.doc(f.id).totales.totalPagar, 116);
  assert.equal(s.doc(f.id).monedaReferencia.tasa, F.BCV_RATES.USD);   // la tasa del día de emisión queda guardada
});

test('el tipo de contribuyente gobierna el IGTF y la leyenda formal en tiempo real', () => {
  const s = crearAlmacen(memoria(), NOW); s.reiniciar();
  const d = draft(undefined, { pago: { divisa: 'USD', monto: '0,05' } });
  s.setTipo('ESPECIAL'); assert.ok(F.calcular(d, s.ctx()).igtf > 0n);
  s.setTipo('ORDINARIO'); assert.equal(F.calcular(d, s.ctx()).igtf, 0n);
  s.setTipo('FORMAL');
  const f = s.emitirFactura(d);
  assert.equal(f.totales.ivaTotal, 0); assert.ok(f.leyendas[0].includes('CONTRIBUYENTE FORMAL')); assert.equal(f.emisor.tipo, 'FORMAL');
});

test('proforma: no gasta número fiscal hasta convertirla en factura', () => {
  const s = crearAlmacen(memoria(), NOW); s.reiniciar();
  const p = s.guardarProforma(draft());
  assert.equal(p.tipo, 'PROFORMA'); assert.equal(p.numeroControl, undefined); assert.equal(s.contadores.control, 0);
  const f = s.convertirProforma(p.id);
  assert.equal(f.numero, '00000001'); assert.equal(s.doc(p.id).estado, 'CONVERTIDA');
  assert.throws(() => s.convertirProforma(p.id), /no se puede convertir/);
});

test('nota de crédito por anulación deja la factura anulada y sin más notas', () => {
  const s = crearAlmacen(memoria(), NOW); s.reiniciar();
  const f = s.emitirFactura(draft());
  s.emitirNotaCredito({ facturaId: f.id, caso: 'ANULACION', motivo: 'Ajuste', sel: {} });
  assert.equal(s.doc(f.id).estado, 'ANULADO');
  assert.throws(() => s.emitirNotaDebito({ facturaId: f.id, motivo: 'INTERESES_CARGOS', sel: { 1: { sel: true, valor: '1' } }, confirmo: true }), /anulada/);
});

test('no emite con datos inválidos', () => {
  const s = crearAlmacen(memoria(), NOW); s.reiniciar();
  assert.throws(() => s.emitirFactura({ ...draft(), receptor: { rif: 'xx', nombre: '' } }), /RIF/);
  assert.throws(() => s.emitirFactura(draft([])), /ítem/);
  assert.equal(s.docs.length, 0);
});

test('datos de demostración: facturas, regalo, nota de crédito y nota de débito', () => {
  const s = crearAlmacen(memoria(), NOW);
  const t = k => s.docs.filter(d => d.tipo === k).length;
  assert.equal(t('FACTURA'), 5); assert.equal(t('NOTA_CREDITO'), 1); assert.equal(t('NOTA_DEBITO'), 1);
  assert.ok(s.docs.some(d => d.promociones.length && d.totales.totalPagar === 58));   // resmas 50 + 8 IVA; el lapicero (5,80) se regala
  assert.equal(s.docs.find(d => d.numero === '00000001').numero, '00000001');
});

test('persistencia: otra instancia lee lo guardado', () => {
  const m = memoria(), s = crearAlmacen(m, NOW); s.reiniciar(); s.emitirFactura(draft());
  const s2 = crearAlmacen(m, NOW);
  assert.equal(s2.docs.length, 1);
  assert.equal(caracasIso(new Date('2026-12-16T15:00:00Z')), '2026-12-16T11:00:00-04:00');
});
