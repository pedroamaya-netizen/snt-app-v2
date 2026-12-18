import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/lib/fiscal.js';

const EMISOR = { rif: 'J-50123456-7', nombre: 'Comercial Demo, C.A.', domicilio: 'Caracas' };
const cliente = { rif: 'J-30456789-1', nombre: 'Cliente, C.A.', contribuyente: true };
const item = (key, over = {}) => ({ key, descripcion: 'Silla', cantidad: '1', precio: '100,00', alicuota: 'G', regalo: false, ...over });
const draft = (items, extra = {}) => ({ ...F.draftVacio(), receptor: cliente, items, ...extra });
const factura = (d, ctx = { tipo: 'ORDINARIO' }, n = 1) => ({ ...F.construirDocumento(d, ctx, EMISOR, `2026-12-1${n}T10:00:00-04:00`), tipo: 'FACTURA', id: `f${n}`, numero: F.formatearNumero(n), numeroControl: F.formatearControl(n) });

test('alícuotas: solo Exento, 8 %, 16 % y 16 % + 15 % adicional; nunca «31 %» ni (R)/(A)', () => {
  for (const a of F.ALICUOTAS) {
    const e = F.etiquetaAlicuota(a);
    assert.doesNotMatch(e, /31|\(R\)|\(A\)/);
  }
  assert.deepEqual(F.ALICUOTAS.map(F.etiquetaAlicuota), ['Exento', '8 %', '16 %', '16 % + 15 % adicional']);
});

test('IVA 16 % y alícuota adicional se desglosan en 16 % + 15 %', () => {
  const c = F.calcular(draft([item(1, { cantidad: '2' }), item(2, { descripcion: 'Reloj', precio: '1.000,00', alicuota: 'A' })]));
  assert.equal(F.fmtC(c.base), '1.200,00');
  const g = Object.fromEntries(c.groups.map(x => [x.aliquot, x]));
  assert.equal(F.fmtC(g.G.vat), '32,00');                 // 16 % de 200
  assert.equal(F.fmtC(g.A.vat), '160,00');                // 16 % de 1000
  assert.equal(F.fmtC(g.A.additional), '150,00');         // 15 % adicional de 1000
  assert.equal(F.fmtC(c.iva), '342,00');
  assert.equal(F.fmtC(c.totalPagar), '1.542,00');
});

test('todos los montos se guardan en bolívares; el equivalente en divisas queda congelado en el documento', () => {
  const d = factura(draft([item(1)]));
  assert.equal(d.totales.totalPagar, 116);
  assert.equal(d.monedaReferencia.codigo, 'USD');
  assert.ok(d.monedaReferencia.totalDivisa > 0 && d.monedaReferencia.totalDivisa < 1);   // 116 Bs. ≈ 0,12 USD
  assert.match(F.leyendaDivisasDoc(d), /Monto referencial en USD/);
  assert.doesNotMatch(F.leyendaDivisasDoc(d), /\$/);
});

test('promoción / regalo: se factura a su precio con IVA y una línea negativa rebaja el total a 0,00 sin bajar el IVA', () => {
  const c = F.calcular(draft([item(1, { regalo: true })]));
  assert.equal(F.fmtC(c.base), '100,00');
  assert.equal(F.fmtC(c.iva), '16,00');                   // el IVA se declara normal
  assert.equal(c.promos.length, 1);
  assert.equal(F.fmtC(c.promos[0].montoC), '116,00');     // bien + IVA
  assert.equal(F.fmtC(c.neto), '0,00');
  assert.equal(F.fmtC(c.totalPagar), '0,00');
  const doc = F.construirDocumento(draft([item(1, { regalo: true })]), {}, EMISOR);
  assert.equal(doc.totales.ivaTotal, 16);
  assert.equal(doc.promociones[0].monto, 116);
});

test('promoción manual: no puede superar el bien con su IVA', () => {
  const items = [item(1)];
  assert.equal(F.promoError({ itemKey: 1, descripcion: 'Regalo', monto: '116,00' }, items, 'ORDINARIO'), null);
  assert.match(F.promoError({ itemKey: 1, descripcion: 'Regalo', monto: '116,01' }, items, 'ORDINARIO'), /No puede superar/);
  assert.match(F.calcular(draft(items, { promociones: [{ itemKey: 1, descripcion: 'x', monto: '500,00' }] })).errores.join(' '), /No puede superar/);
  const c = F.calcular(draft(items, { promociones: [{ itemKey: 1, descripcion: 'Descuento', monto: '16,00' }] }));
  assert.equal(F.fmtC(c.totalPagar), '100,00');
});

test('IGTF 3 %: solo contribuyente especial y solo sobre lo pagado en divisas (pago mixto)', () => {
  const pago = { divisa: 'USD', monto: '0,10' };      // 0,10 USD × 939,3233 = 93,93 Bs.
  const base = draft([item(1, { cantidad: '2' })], { pago });   // neto 232,00
  const esp = F.calcular(base, { tipo: 'ESPECIAL' });
  assert.equal(F.fmtC(esp.divisaBs), '93,93');
  assert.equal(F.fmtC(esp.igtf), '2,82');             // 3 % de 93,93
  assert.equal(F.fmtC(esp.totalPagar), '234,82');
  assert.equal(F.fmtC(esp.bsPagar), '138,07');        // 232,00 − 93,93
  const ord = F.calcular(base, { tipo: 'ORDINARIO' });
  assert.equal(ord.igtf, 0n);                          // el ordinario no percibe IGTF…
  assert.equal(F.fmtC(ord.divisaBs), '93,93');         // …pero lo pagado en divisas se registra
  assert.equal(F.fmtC(ord.totalPagar), '232,00');
  const sinDivisas = F.calcular(draft([item(1)]), { tipo: 'ESPECIAL' });
  assert.equal(sinDivisas.igtf, 0n);
  assert.match(F.calcular(draft([item(1)], { pago: { divisa: 'USD', monto: '5' } }), { tipo: 'ESPECIAL' }).errores.join(' '), /supera el total/);
});

test('contribuyente formal: no aplica IVA y lleva su leyenda legal obligatoria', () => {
  const d = factura(draft([item(1, { cantidad: '2' }), item(2, { alicuota: 'A', precio: '1.000,00' })]), { tipo: 'FORMAL' });
  assert.equal(d.totales.ivaTotal, 0);
  assert.equal(d.totales.totalPagar, d.totales.subtotal);
  assert.ok(d.leyendas.includes('CONTRIBUYENTE FORMAL · SIN DERECHO A CRÉDITO FISCAL'));
  assert.equal(F.calcular(draft([item(1, { regalo: true })]), { tipo: 'FORMAL' }).promos[0].montoC, 10000n);
});

test('leyendas: solo las Providencias 00071 y 000102; nunca la 93', () => {
  const l = F.leyendaNorma();
  assert.match(l, /00071/); assert.match(l, /000102/); assert.doesNotMatch(l, /\b0*93\b/);
  assert.ok(factura(draft([item(1)])).leyendas.every(x => !/0*93\b/.test(x)));
});

test('correlativo y control: reinicia en 00000001 y 00-00000001', () => {
  assert.equal(F.formatearNumero(1), '00000001');
  assert.equal(F.formatearControl(1), '00-00000001');
  assert.equal(F.formatearControl(123), '00-00000123');
});

test('alícuota sugerida: tipo de bien + umbral en UT (100 UT × 43 = Bs. 4.300)', () => {
  assert.equal(F.sugerirAlicuota('Reloj de lujo', '5.000,00').alicuota, 'A');
  assert.equal(F.sugerirAlicuota('Reloj de lujo', '4.300,00').alicuota, 'G');   // igual al umbral: no lo supera
  assert.equal(F.sugerirAlicuota('Reloj de lujo', '4.000,00').alicuota, 'G');
  assert.equal(F.sugerirAlicuota('Reloj de lujo', '').alicuota, 'G');
  assert.match(F.sugerirAlicuota('Reloj de lujo', '5.000,00').motivo, /100 UT/);
  assert.equal(F.sugerirAlicuota('Arroz 1 kg', '3,00').alicuota, 'E');
  assert.equal(F.sugerirAlicuota('Camioneta 4x4', '200.000,00').alicuota, 'A');   // 3.000 UT = 129.000
  assert.equal(F.sugerirAlicuota('Camioneta 4x4', '100.000,00').alicuota, 'G');
  assert.equal(F.sugerirAlicuota('Servicio de diseño', '100,00'), null);
  assert.equal(F.buscarCategorias('reloj')[0].regla.categoria, 'Relojes');
  assert.equal(F.buscarCategorias('MEDI')[0].regla.categoria, 'Medicamentos');
});

test('validación de cliente, ítems y totales', () => {
  assert.ok(F.calcular(F.draftVacio()).errores.length >= 3);
  assert.equal(F.calcular(draft([item(1)])).errores.length, 0);
  assert.match(F.calcular(draft([item(1, { precio: '' })])).errores.join(' '), /precio mayor que 0/);
  assert.equal(F.rifValido('J-30456789-1'), true);
  assert.equal(F.rifValido('J304567891'), true);
  assert.equal(F.rifValido('XX123'), false);
  assert.equal(F.formatearRif('j304567891'), 'J-30456789-1');
  assert.equal(F.terminalRif('J-50123456-7'), '7');
});

/* ---------- Notas de crédito y de débito ---------- */
const base2 = () => factura(draft([item(1, { cantidad: '4', precio: '50,00' }), item(2, { descripcion: 'Mesa', precio: '300,00' })]));   // base 500

test('nota de crédito: motivo por defecto «Ajuste» y descuentos posteriores bloqueados', () => {
  assert.equal(F.NC_MOTIVO_DEFECTO, 'Ajuste');
  const f = base2();
  const ok = F.armarNotaCredito({ factura: f, docs: [], caso: 'DEVOLUCION', motivo: F.NC_MOTIVO_DEFECTO, sel: { 1: { sel: true, cant: '1' } } });
  assert.equal(ok.error, null);
  for (const m of ['Descuento por pronto pago', 'rebaja', 'Bonificación']) {
    assert.match(F.armarNotaCredito({ factura: f, docs: [], caso: 'DEVOLUCION', motivo: m, sel: { 1: { sel: true, cant: '1' } } }).error, /descuentos posteriores/);
  }
  assert.deepEqual(F.NC_CASOS.map(c => c.label), ['Devolución de bienes o servicios', 'Anulación de factura', 'Error en el precio']);
});

test('nota de crédito: exige la cantidad exacta devuelta y no admite más de lo facturado', () => {
  const f = base2();
  const r = (cant) => F.armarNotaCredito({ factura: f, docs: [], caso: 'DEVOLUCION', motivo: 'Ajuste', sel: { 1: { sel: true, cant } } });
  assert.match(r('').error, /cuántas unidades/);
  assert.match(r('5').error, /Solo quedan 4/);
  assert.match(r('1,2345').error, /3 decimales/);
  const ok = r('3');
  assert.equal(ok.error, null);
  assert.equal(ok.doc.items[0].cantidad, 3);
  assert.equal(ok.doc.totales.subtotal, 150);
  assert.equal(ok.doc.totales.ivaTotal, 24);
});

test('varias notas de crédito parciales hasta agotar el saldo de la base imponible', () => {
  const f = base2(), docs = [];
  const emitir = (cant, n) => { const r = F.armarNotaCredito({ factura: f, docs, caso: 'DEVOLUCION', motivo: 'Ajuste', sel: { 1: { sel: true, cant } } }); assert.equal(r.error, null, r.error); docs.push({ ...r.doc, id: `nc${n}`, numero: F.formatearNumero(n), fechaEmision: `2026-12-1${n}T10:00:00-04:00` }); return r; };
  assert.equal(F.consumoNC(f, docs).saldo, 500);
  const a = emitir('1', 1); assert.equal(a.saldoRestante, 450);
  const b = emitir('2', 2); assert.equal(b.saldoRestante, 350);
  assert.equal(F.consumoNC(f, docs).lineas.get(1).cant, 1);                      // quedan 1 de 4
  assert.match(F.armarNotaCredito({ factura: f, docs, caso: 'DEVOLUCION', motivo: 'Ajuste', sel: { 1: { sel: true, cant: '2' } } }).error, /Solo quedan 1/);
  const an = F.armarNotaCredito({ factura: f, docs, caso: 'ANULACION', motivo: 'Ajuste', sel: {} });   // acredita todo el saldo
  assert.equal(an.error, null); assert.equal(an.doc.totales.subtotal, 350); assert.equal(an.saldoRestante, 0);
  docs.push({ ...an.doc, id: 'nc3', numero: '00000003', fechaEmision: '2026-12-13T10:00:00-04:00' });
  assert.match(F.armarNotaCredito({ factura: f, docs, caso: 'DEVOLUCION', motivo: 'Ajuste', sel: { 2: { sel: true, cant: '1' } } }).error, /ya no tiene saldo/);
});

test('error en el precio: la diferencia debe ser menor al precio y respeta el saldo', () => {
  const f = base2();
  const r = (cant, precio) => F.armarNotaCredito({ factura: f, docs: [], caso: 'ERROR_PRECIO', motivo: 'Ajuste', sel: { 1: { sel: true, cant, precio } } });
  assert.match(r('2', '').error, /cuánto se cobró de más/);
  assert.match(r('2', '50').error, /menor al precio facturado/);
  const ok = r('2', '10'); assert.equal(ok.error, null); assert.equal(ok.doc.totales.subtotal, 20);
});

test('IGTF en la nota de crédito: no se reversa; solo se informa el proporcional', () => {
  const f = factura(draft([item(1, { cantidad: '2' })], { pago: { divisa: 'USD', monto: '0,10' } }), { tipo: 'ESPECIAL' });
  assert.ok(f.totales.igtf > 0);
  const r = F.armarNotaCredito({ factura: f, docs: [], caso: 'ANULACION', motivo: 'Ajuste', sel: {} });
  assert.equal(r.doc.totales.igtf, 0);
  assert.ok(r.igtfProporcional > 0);
});

test('nota de débito suma, con valor sin IVA por ítem y confirmación', () => {
  const f = base2();
  const nd = (extra = {}) => F.armarNotaDebito({ factura: f, motivo: 'INTERESES_CARGOS', sel: { 1: { sel: true, valor: '10,00' } }, confirmo: true, ...extra });
  assert.equal(nd().error, null);
  assert.equal(nd().doc.totales.totalPagar, 11.6);
  assert.match(nd({ confirmo: false }).error, /Confirma/);
  assert.match(nd({ sel: { 1: { sel: true, valor: '' } } }).error, /valor sin IVA/);
  assert.match(nd({ motivo: 'x' }).error, /motivo/);
});

/* ---------- Libro de ventas y Reporte X ---------- */
test('libro de ventas: NC resta, ND suma, contribuyentes y no contribuyentes por separado, IVA 16 % y 15 % adicional en columnas aparte', () => {
  const f1 = factura(draft([item(1, { precio: '1.000,00', alicuota: 'A', descripcion: 'Reloj' }), item(2, { precio: '200,00', alicuota: 'E', descripcion: 'Libro' })]), undefined, 1);
  const f2 = factura(draft([item(1, { precio: '500,00' })], { receptor: { rif: 'V-12345678-9', nombre: 'Persona', contribuyente: false } }), undefined, 2);
  const nc = F.armarNotaCredito({ factura: f2, docs: [], caso: 'DEVOLUCION', motivo: 'Ajuste', sel: { 1: { sel: true, cant: '1' } } });
  const ndr = F.armarNotaDebito({ factura: f1, motivo: 'INTERESES_CARGOS', sel: { 1: { sel: true, valor: '100,00' } }, confirmo: true });
  const docs = [f1, f2, { ...nc.doc, id: 'nc1', numero: '00000001', fechaEmision: '2026-12-13T10:00:00-04:00' }, { ...ndr.doc, id: 'nd1', numero: '00000001', fechaEmision: '2026-12-14T10:00:00-04:00' }];
  const L = F.libroVentas(docs, '2026-12');
  assert.equal(L.renglones.length, 4);
  const ncR = L.renglones.find(r => r.tipo === 'NC'), ndR = L.renglones.find(r => r.tipo === 'ND'), f1R = L.renglones.find(r => r.numero === '00000001' && r.tipo === 'FAC');
  assert.equal(ncR.base16, -500); assert.equal(ncR.iva16, -80); assert.equal(ncR.total, -580);   // NC con signo negativo
  assert.equal(ndR.baseAdic, 100); assert.equal(ndR.iva16, 16); assert.equal(ndR.ivaAdicional, 15);   // ND con signo positivo
  assert.equal(f1R.iva16, 160); assert.equal(f1R.ivaAdicional, 150); assert.equal(f1R.exenta, 200);
  // Contribuyentes vs. no contribuyentes
  assert.equal(L.contribuyentes.length, 2); assert.equal(L.noContribuyentes.length, 2);
  assert.equal(L.totales.noContribuyentes.base16, 0);   // 500 − 500
  assert.equal(L.totales.contribuyentes.baseAdic, 1100);
  assert.equal(L.totales.contribuyentes.ivaAdicional, 165);
});

test('Reporte X: el IVA va desglosado por alícuota, no en un solo número', () => {
  const f1 = factura(draft([item(1, { precio: '1.000,00', alicuota: 'A', descripcion: 'Reloj' }), item(2, { precio: '200,00', alicuota: 'E', descripcion: 'Libro' }), item(3, { precio: '100,00', alicuota: 'R', descripcion: 'Pan' }), item(4, { precio: '100,00', alicuota: 'G' })]));
  const X = F.reporteX([f1], '2026-12');
  const por = Object.fromEntries(X.alicuotas.map(a => [a.clave, a]));
  assert.equal(por.E.base, 200); assert.equal(por.E.iva, 0);
  assert.equal(por.R.base, 100); assert.equal(por.R.iva, 8);
  assert.equal(por.G.base, 100); assert.equal(por.G.iva, 16);
  assert.equal(por.A.base, 1000); assert.equal(por.A.detalle.iva16, 160); assert.equal(por.A.detalle.adicional15, 150);
  assert.equal(X.ivaTotal, 334);
  assert.deepEqual(X.alicuotas.map(a => a.etiqueta), ['Exento', '8 %', '16 %', '16 % + 15 % adicional']);
});

test('calendario: obligaciones por mes, con el terminal del RIF', () => {
  const ev = F.calendario(2026, '7');
  assert.equal(ev.filter(e => e.tipo === 'iva').length, 12);
  assert.ok(ev.every(e => e.terminal === '7'));
  assert.equal(F.proximasObligaciones('2026-12-16', '7', 3)[0].fecha >= '2026-12-16', true);
  assert.equal(F.diasHasta('2026-12-16', '2026-12-18'), 2);
});

test('forma de pago: Bolívares no lleva divisas; Divisas paga todo en una divisa; Mixto exige el monto', () => {
  const base = F.draftVacio();
  const pago = (p, items = [item(1)]) => F.calcular(draft(items, { pago: { ...base.pago, ...p } }), { tipo: 'ORDINARIO' });
  const bs = pago({ formaPago: 'BOLIVARES', lineas: [{ divisa: 'USD', monto: '5,00' }] });
  assert.equal(bs.pagos.length, 0);                       // aunque haya un monto escrito, en Bolívares se ignora
  const dv = pago({ formaPago: 'DIVISAS' });
  assert.equal(dv.pagos.length, 1);
  assert.equal(dv.divisaBs, dv.neto);                     // todo el neto va en divisas
  const mx = pago({ formaPago: 'MIXTO' });
  assert.ok(mx.errores.includes('Escribe cuánto paga en divisas.'));
});

test('condición de pago: el crédito exige los días y quedan en el documento', () => {
  const base = F.draftVacio();
  const d = dias => draft([item(1)], { pago: { ...base.pago, condicionPago: 'CREDITO', diasCredito: dias } });
  assert.ok(F.calcular(d('')).errores.includes('Indica cuántos días de crédito das.'));
  const doc = F.construirDocumento(d('30'), { tipo: 'ORDINARIO' }, EMISOR, '2026-12-18T10:00:00-04:00');
  assert.equal(doc.pago.condicionPago, 'CREDITO');
  assert.equal(doc.pago.diasCredito, 30);
});

test('IGTF solo para Especial: en Divisas se suma el 3 % sobre todo el neto', () => {
  const base = F.draftVacio();
  const c = F.calcular(draft([item(1)], { pago: { ...base.pago, formaPago: 'DIVISAS' } }), { tipo: 'ESPECIAL' });
  assert.ok(c.igtf > 0n);
  assert.equal(c.totalPagar, c.neto + c.igtf);
  assert.equal(F.calcular(draft([item(1)], { pago: { ...base.pago, formaPago: 'DIVISAS' } }), { tipo: 'ORDINARIO' }).igtf, 0n);
});
