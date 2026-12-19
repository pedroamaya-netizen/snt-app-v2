import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/lib/fiscal.js';
import * as R from '../src/lib/retenciones.js';
import { crearRetenciones } from '../src/lib/retenciones.js';
import { crearAcceso } from '../src/lib/permisos.js';
import { crearCompras } from '../src/lib/compras.js';
import { crearAlmacen } from '../src/lib/store.js';
import { retenciones, retencionNueva, retencionDetalle, borradorDesdeDocumento } from '../src/views/retenciones.js';

const memoria = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const NOW = () => new Date('2026-12-17T15:00:00Z');
function crearApp(tipo = 'ESPECIAL') {
  const store = crearAlmacen(memoria(), NOW); store.reiniciar({ conDatos: true }); store.setTipo(tipo);
  const app = { store, F, s: {}, hoy: NOW, toasts: [], toast(m, mal) { this.toasts.push([m, mal]); }, hoja(h) { this.hojaActual = h; }, refrescarHoja() {}, cerrarHoja() { this.hojaActual = null; }, ir(h) { this.destino = h; }, render() {} };
  app.acceso = crearAcceso(app, memoria());
  app.retenciones = crearRetenciones(app, memoria()); app.compras = crearCompras(app, memoria());
  return app;
}
const lineaIva = (x = {}) => ({ ...R.lineaVacia('IVA'), fecha: '2026-12-03', numeroFactura: 'A-1', numeroControl: '00-1', base: '1.000,00', ...x });
const borrador = (app, extra = {}) => ({ tipo: 'IVA', fecha: '2026-12-17', periodo: '2026-12', pct: 75, agDom: 'Caracas', sujeto: { rifTipo: 'J', rifNum: '299998881', nombre: 'Papelería Central, C.A.', persona: 'PJD' }, lineas: [lineaIva()], ...extra });

/* ---------- Matemática ---------- */
test('IVA: 75 % y 100 % del IVA causado', () => {
  assert.deepEqual(R.calcularIva(lineaIva(), 75), { base: 1000, sinDerecho: 0, iva: 160, total: 1160, retenido: 120 });
  assert.equal(R.calcularIva(lineaIva(), 100).retenido, 160);
});
test('IVA: «16 % + 15 %» (nunca 31 %) retiene sobre 31 % de la base', () => {
  const c = R.calcularIva(lineaIva({ base: '600,00', alicuota: '31' }), 75);
  assert.equal(c.iva, 186); assert.equal(c.retenido, 139.5);
  assert.equal(R.ALICUOTAS.find(a => a.v === '31').label, '16 % + 15 %');
  assert.ok(R.ALICUOTAS.every(a => !/^31/.test(a.label)));
});
test('IVA: las notas de crédito restan y el sin derecho a crédito suma al total', () => {
  const nc = R.calcularIva(lineaIva({ tipoDoc: 'NC', base: '100,00' }), 75);
  assert.deepEqual([nc.base, nc.iva, nc.retenido], [-100, -16, -12]);
  assert.equal(R.calcularIva(lineaIva({ sinDerecho: '50,00' }), 75).total, 1210);
  const t = R.totalizar('IVA', [{ calc: R.calcularIva(lineaIva(), 75) }, { calc: nc }]);
  assert.equal(t.retenido, 108); assert.equal(t.base, 900);
  assert.equal(R.calcularIva(lineaIva({ base: '' }), 75).retenido, 0);          // sin −0
  assert.ok(Object.is(R.calcularIva(lineaIva({ tipoDoc: 'NC', base: '' }), 75).iva, 0));
});
test('IVA: montos de 12 dígitos exactos al céntimo', () => {
  const c = R.calcularIva(lineaIva({ base: '999.999.999.999,99' }), 100);
  assert.equal(c.iva, 160000000000); assert.equal(F.fmt(c.iva), '160.000.000.000,00');
  assert.equal(R.limpiarMonto('1.234.567.890.123.456,789'), '1234567890123,78');
});
test('ISLR: base × % − sustraendo, solo persona natural residente al 1 % o 3 % (UT de fiscal.js)', () => {
  const l = (base, pct) => ({ base, pct });
  assert.equal(F.CONFIG.UT_BS, 43);
  const a = R.calcularIslr(l('10.000,00', 1), 'PNR');
  assert.deepEqual([a.bruto, a.sustraendo, a.retenido], [100, 35.83, 64.17]);
  const b = R.calcularIslr(l('100.000,00', 3), 'PNR');
  assert.deepEqual([b.bruto, b.sustraendo, b.retenido], [3000, 107.5, 2892.5]);
  assert.equal(R.calcularIslr(l('10.000,00', 1), 'PJD').sustraendo, 0);
  assert.equal(R.calcularIslr(l('10.000,00', 2), 'PNR').sustraendo, 0);
  assert.equal(R.calcularIslr(l('10.000,00', 5), 'PNR').retenido, 500);
  assert.equal(R.calcularIslr(l('1.000,00', 1), 'PNR').retenido, 0);               // el sustraendo no deja retención negativa
  assert.equal(R.calcularIslr(l('10.000,00', 1), 'PNR', 100).sustraendo, 83.33);   // parametrizable
});
test('plazo del comprobante de IVA: 2 días hábiles después de la quincena', () => {
  assert.equal(R.plazoIva('2026-12-10'), '2026-12-17');   // quincena termina el 15 (mar) → mié 16 y jue 17
  assert.equal(R.plazoIva('2026-12-20'), '2027-01-04');   // termina el 31 (jue) → vie 1 y lun 4 (fin de semana en medio)
  assert.equal(R.plazoIva('no es fecha'), null);
});
test('número: IVA de 14 dígitos AAAAMMSSSSSSSS e ISLR AAAAMM-SSSSSS, correlativo por tipo', () => {
  const lista = [];
  const n1 = R.numeroSiguiente('IVA', '2026-12-17', lista); assert.match(n1, /^\d{14}$/); assert.equal(n1, '20261200000001');
  lista.push({ tipo: 'IVA', numero: n1 });
  assert.equal(R.numeroSiguiente('IVA', '2027-01-05', lista), '20270100000002');
  assert.equal(R.numeroSiguiente('ISLR', '2026-12-17', lista), '202612-000001');
  lista.push({ tipo: 'ISLR', numero: '202612-000001' });
  assert.equal(R.numeroSiguiente('ISLR', '2026-12-18', lista), '202612-000002');   // el correlativo de ISLR no se confunde con 12 dígitos
});
test('RIF del sujeto: letra + número', () => {
  assert.equal(R.armarRif('J', '301234567'), 'J-30123456-7');
  assert.equal(R.armarRif('V', '12345678'), 'V-12345678');
  assert.deepEqual(R.partirRif('J-29999888-1'), { rifTipo: 'J', rifNum: '299998881' });
  assert.ok(R.rifSujetoValido('E', '1234567') && !R.rifSujetoValido('X', '1234567') && !R.rifSujetoValido('J', '123'));
});

/* ---------- Almacén ---------- */
test('solo los contribuyentes especiales emiten retención de IVA', () => {
  const app = crearApp('ORDINARIO');
  assert.equal(app.retenciones.puedeIva(), false);
  assert.throws(() => app.retenciones.guardar(borrador(app)), /contribuyentes especiales/);
  assert.equal(app.retenciones.guardar({ ...borrador(app), tipo: 'ISLR', lineas: [{ ...R.lineaVacia('ISLR'), fecha: '2026-12-03', numeroFactura: 'F1', numeroControl: 'C1', base: '1.000,00', concepto: '053', pct: '3' }] }).tipo, 'ISLR');
  assert.equal(crearApp('FORMAL').retenciones.puedeIva(), false);
  assert.equal(crearApp('ESPECIAL').retenciones.puedeIva(), true);
});
test('guardar: valida, numera, persiste y expone resumen / obtener / borrar', () => {
  const app = crearApp(), m = memoria();
  const r = crearRetenciones(app, m);
  assert.throws(() => r.guardar(borrador(app, { sujeto: { rifTipo: 'J', rifNum: '12', nombre: 'X' } })), /RIF/);
  assert.throws(() => r.guardar(borrador(app, { lineas: [lineaIva({ numeroControl: '' })] })), /control/);
  const doc = r.guardar(borrador(app));
  assert.equal(doc.numero, '20261200000001'); assert.equal(doc.totales.retenido, 120); assert.equal(doc.sujeto.rif, 'J-29999888-1');
  assert.equal(r.guardar(borrador(app)).numero, '20261200000002');
  assert.equal(r.listar()[0].numero, '20261200000002');                  // más reciente primero
  assert.deepEqual(r.resumen(), { total: 2, delMes: 2 });
  assert.equal(crearRetenciones(app, m).listar().length, 2);             // persistido
  assert.equal(r.siguienteNumero('IVA', '2026-12-17'), '20261200000003');
  r.borrar(doc.id); assert.equal(r.obtener(doc.id), null); assert.equal(r.resumen().total, 1);
  r.reiniciar(); assert.deepEqual(r.resumen(), { total: 0, delMes: 0 });
});
test('el comprobante marca el documento recibido como retenido y borrarlo lo libera', () => {
  const app = crearApp();
  const pend = app.compras.listar().find(d => d.calc.estadoRet === 'PENDIENTE' && d.tipo === 'FAC' && d.id === 'rc-3');
  assert.ok(pend);
  const sinAntes = app.compras.resumen().sinRetencion;
  const b = borradorDesdeDocumento(app, pend.id, 'IVA');
  const doc = app.retenciones.guardar({ ...b, tipo: 'IVA', agente: undefined, sujeto: { ...b.sujeto } });
  assert.equal(app.compras.obtener(pend.id).calc.estadoRet, 'EMITIDA');
  assert.equal(app.compras.obtener(pend.id).retencion.numero, doc.numero);
  assert.equal(app.compras.resumen().sinRetencion, sinAntes - 1);
  assert.equal(app.retenciones.porOrigen(pend.id).length, 1);
  app.retenciones.borrar(doc.id);
  assert.equal(app.compras.obtener(pend.id).calc.estadoRet, 'PENDIENTE');
});

/* ---------- Pantallas (HTML) ---------- */
test('pantallas: lista, flujo en 4 pasos y detalle se pintan sin errores y escapan el contenido', () => {
  const app = crearApp();
  const malo = '<img src=x onerror=alert(1)> ' + 'Razón Social Larguísima '.repeat(4);
  const doc = app.retenciones.guardar(borrador(app, { sujeto: { rifTipo: 'J', rifNum: '299998881', nombre: malo, persona: 'PJD' } }));
  const lista = retenciones.html(app);
  assert.ok(lista.includes('Retención de IVA') || lista.includes('data-v="IVA"'));
  assert.ok(!lista.includes('<img src=x'));
  assert.ok(lista.includes('1 comprobante') || /\d+ comprobantes/.test(lista));
  app.s.ret.nuevo = null;
  for (let paso = 0; paso < 4; paso++) {
    const h0 = retencionNueva.html(app);
    app.s.ret.nuevo.paso = paso;
    const h = retencionNueva.html(app);
    assert.equal(retencionNueva.paso(app).eyebrow, `Paso ${paso + 1} de 4`, `paso ${paso}`); assert.ok(h.includes('class="paso-h"')); assert.ok(h0.length > 100);
  }
  const det = retencionDetalle.html(app, [doc.id]);
  assert.ok(det.includes(doc.numero) && !det.includes('<img src=x') && det.includes('&lt;img'));
  assert.ok(det.includes('16 %') && !/31 %/.test(det));
  assert.ok(retencionDetalle.html(app, ['no-existe']).includes('No se encontró'));
});
test('perfil no especial: el botón de IVA sale deshabilitado con explicación y salida a Perfil', () => {
  const app = crearApp('ORDINARIO');
  const h = retenciones.html(app);
  assert.match(h, /data-v="IVA" disabled/);
  assert.ok(h.includes('solo la emiten los contribuyentes especiales') && h.includes('data-ir="#/perfil"'));
  retencionNueva.html(app);
  app.s.ret.nuevo = R.borradorVacio('IVA', '2026-12-17', app.store.perfil);
  const p0 = retencionNueva.html(app);
  assert.ok(p0.includes('Disponible solo para contribuyentes especiales') && /data-act="sig" disabled/.test(p0));
});
test('flujo: el paso 3 exige datos; «Continuar» no avanza con errores y sí con todo lleno', () => {
  const app = crearApp();
  retenciones.act.nueva(app, { dataset: { v: 'IVA' } });
  assert.equal(app.destino, '#/retencion/nueva');
  retencionNueva.html(app);
  retencionNueva.act.sig(app);                      // paso 0 → 1 (domicilio viene del perfil)
  assert.equal(app.s.ret.nuevo.paso, 1);
  retencionNueva.act.sig(app);                      // sin RIF ni nombre: se queda
  assert.equal(app.s.ret.nuevo.paso, 1); assert.ok(app.toasts.at(-1)[1]);
  Object.assign(app.s.ret.nuevo.sujeto, { rifNum: '299998881', nombre: 'Proveedor' });
  retencionNueva.act.sig(app); assert.equal(app.s.ret.nuevo.paso, 2);
  retencionNueva.act.sig(app); assert.equal(app.s.ret.nuevo.paso, 2);   // la línea está vacía
  Object.assign(app.s.ret.nuevo.lineas[0], { fecha: '2026-12-03', numeroFactura: '1', numeroControl: '2', base: '100,00' });
  retencionNueva.act.sig(app); assert.equal(app.s.ret.nuevo.paso, 3);
  retencionNueva.act.sig(app);                      // emitir
  assert.match(app.destino, /^#\/retencion\/rt-/); assert.equal(app.retenciones.listar().length, 5);   // 4 de demostración + el nuevo
  assert.equal(app.s.ret.nuevo, undefined);
});
test('picker: «todas» selecciona los documentos del proveedor y agrega una línea por alícuota', () => {
  const app = crearApp();
  retencionNueva.html(app);
  retencionNueva.act.picker(app);
  const h = app.hojaActual; assert.equal(h.titulo, 'Libro de compras'); assert.ok(h.html().includes('Seleccionar todas'));
  const p = app.s.ret.pick; p.mes = '2026-12';
  h.entrada.pk(app, { dataset: { id: 'rc-8' }, checked: true });          // Servicios Delta: 16 % y 8 %
  assert.ok(p.prov); assert.deepEqual(p.ids, ['rc-8']);
  h.act['pk-ok'](app);
  const d = app.s.ret.nuevo;
  assert.equal(d.lineas.length, 2); assert.deepEqual(d.lineas.map(l => l.alicuota), ['16', '8']);
  assert.equal(d.lineas[0].sinDerecho, '20,00'); assert.equal(d.sujeto.nombre, 'Servicios Integrales Delta, C.A.');
  assert.equal(R.armarRif(d.sujeto.rifTipo, d.sujeto.rifNum), 'J-50111222-3');
});
