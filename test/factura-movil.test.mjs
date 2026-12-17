import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/lib/fiscal.js';
import { rifPartes, consultarRif, partirRif } from '../src/lib/directorio.js';
import { crearAlmacen } from '../src/lib/store.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const base = pago => ({ ...F.draftVacio(), receptor: { rif: 'J-40123456-7', nombre: 'Cliente', contribuyente: true }, items: [{ key: 1, descripcion: 'Resma', cantidad: '1', precio: '1.000,00', alicuota: 'G', regalo: false }], pago });

test('pago en una sola divisa conserva su código y monto exactos', () => {
  const c = F.calcular(base({ divisa: 'EUR', monto: '', lineas: [{ divisa: 'EUR', monto: '0,50' }] }), { tipo: 'ORDINARIO' });
  assert.equal(c.divisa, 'EUR'); assert.equal(F.fmtC(c.divisaC), '0,50'); assert.equal(c.pagos.length, 1);
});
test('pago mixto con varias divisas suma a Bs. con la tasa de cada una y lleva un único monto en USD', () => {
  const c = F.calcular(base({ lineas: [{ divisa: 'USD', monto: '0,20' }, { divisa: 'EUR', monto: '0,10' }] }), { tipo: 'ORDINARIO' });
  assert.equal(c.pagos.length, 2);
  assert.equal(c.divisa, 'USD');
  assert.equal(c.divisaBs, c.pagos[0].bs + c.pagos[1].bs);
  assert.equal(c.igtf, 0n, 'un ordinario no paga IGTF');
});
test('el IGTF de un especial se calcula solo sobre lo pagado en divisas (varias divisas)', () => {
  const c = F.calcular(base({ lineas: [{ divisa: 'USD', monto: '0,50' }, { divisa: 'EUR', monto: '0,10' }] }), { tipo: 'ESPECIAL' });
  assert.ok(c.igtf > 0n);
  assert.equal(c.igtf, (c.igtfBase * 3n * 2n + 100n) / 200n);
});
test('lo pagado en divisas no puede superar el total', () => {
  const c = F.calcular(base({ lineas: [{ divisa: 'USD', monto: '100,00' }] }), { tipo: 'ORDINARIO' });
  assert.ok(c.errores.some(e => /supera/.test(e)));
});
test('la factura emitida guarda el detalle de cada divisa', () => {
  const s = crearAlmacen(mem()); s.reiniciar({ conDatos: false });
  const d = s.emitirFactura(base({ lineas: [{ divisa: 'USD', monto: '0,20' }, { divisa: 'EUR', monto: '0,10' }] }), { extra: { firma: { metodo: 'PIN' } } });
  assert.equal(d.pago.lineas.length, 2); assert.equal(d.firma.metodo, 'PIN');
});
test('cliente: V/E piden cédula; J/G/P exigen el dígito verificador', () => {
  assert.equal(rifPartes('V', '12345678').rif, 'V-12345678');
  assert.equal(rifPartes('J', '40123456-7').rif, 'J-40123456-7');
  assert.equal(rifPartes('J', '4012').ok, false);
  assert.equal(rifPartes('V', '12').ok, false);
  assert.equal(consultarRif('J', '40123456-7').nombre, 'DISTRIBUIDORA ÁVILA, C.A.');
  assert.equal(consultarRif('V', '99999999'), null);
  assert.deepEqual(partirRif('J-40123456-7'), ['J', '40123456-7']);
});
test('conjuntos de datos de prueba: extremo, uno y mil', () => {
  const s = crearAlmacen(mem());
  s.reiniciar({ conDatos: 'uno' }); assert.equal(s.docs.length, 1);
  s.reiniciar({ conDatos: 'mil' }); assert.equal(s.docs.length, 1000);
  s.reiniciar({ conDatos: 'extremo' }); assert.ok(s.docs.some(d => d.receptor.nombre.length > 100));
  s.reiniciar({ conDatos: false }); assert.equal(s.docs.length, 0);
});
