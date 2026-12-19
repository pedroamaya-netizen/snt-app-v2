import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/lib/fiscal.js';
import * as L from '../src/lib/libros.js';
import { crearCompras, calcularDoc, construirLibro, lineasRetencionIva, lineasRetencionIslr, semilla } from '../src/lib/compras.js';
import { crearCierres } from '../src/lib/cierres.js';
import { crearRetenciones } from '../src/lib/retenciones.js';
import { crearAcceso } from '../src/lib/permisos.js';
import { crearAlmacen } from '../src/lib/store.js';
import { recibidos, recibidoDetalle } from '../src/views/recibidos.js';
import libros from '../src/views/libros.js';

const memoria = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const NOW = () => new Date('2026-12-17T15:00:00Z');
function crearApp(tipo = 'ESPECIAL') {
  const store = crearAlmacen(memoria(), NOW); store.reiniciar({ conDatos: true }); store.setTipo(tipo);
  const app = { store, F, s: {}, hoy: NOW, toasts: [], toast(m, mal) { this.toasts.push([m, mal]); }, hoja(h) { this.hojaActual = h; }, refrescarHoja() {}, cerrarHoja() { this.hojaActual = null; }, ir(h) { this.destino = h; }, render() {} };
  app.acceso = crearAcceso(app, memoria());
  app.retenciones = crearRetenciones(app, memoria()); app.compras = crearCompras(app, memoria()); app.cierres = crearCierres(app, memoria());
  return app;
}
const cuenta = (h, re) => (h.match(re) ?? []).length;

/* ---------- Cálculo por documento y libro de compras ---------- */
test('documento: columnas del art. 74 con signo; 16 % + 15 % se parte en IVA 16 % e IVA 15 % adicional', () => {
  const ad = calcularDoc({ tipo: 'FAC', lineas: [{ alic: 31, base: 600 }] });
  assert.deepEqual([ad.montos.baseAd, ad.montos.iva16Ad, ad.montos.iva15Ad, ad.montos.total], [600, 96, 90, 786]);
  const nc = calcularDoc({ tipo: 'NC', lineas: [{ alic: 16, base: 100 }] });
  assert.deepEqual([nc.montos.base16, nc.montos.iva16, nc.total], [-100, -16, -116]);
  const imp = calcularDoc({ tipo: 'IMP', importacion: true, lineas: [{ alic: 16, base: 3000 }] });
  assert.deepEqual([imp.montos.baseImp, imp.montos.ivaImp, imp.montos.base16, imp.estadoRet], [3000, 480, 0, 'NA']);
  const sd = calcularDoc({ tipo: 'FAC', sinDerecho: 450, lineas: [] });
  assert.deepEqual([sd.montos.noGravadas, sd.total, sd.estadoRet], [450, 450, 'NA']);
  const multi = calcularDoc({ tipo: 'FAC', exentas: 20, lineas: [{ alic: 16, base: 400 }, { alic: 8, base: 100 }] });
  assert.deepEqual([multi.montos.iva16, multi.montos.iva8, multi.total, multi.montos.noGravadas], [64, 8, 592, 20]);
  assert.equal(calcularDoc({ tipo: 'FAC', lineas: [{ alic: 16, base: 10 }], retencion: { monto: 1.2 } }).estadoRet, 'EMITIDA');
});
test('libro de compras: orden cronológico, número de operación, totales y resumen del art. 75', () => {
  const app = crearApp(), lb = app.compras.libro('2026-12');
  assert.equal(lb.documentos, 9);
  assert.deepEqual(lb.renglones.map(r => r.n), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.ok(lb.renglones.every((r, i, a) => !i || a[i - 1].fecha <= r.fecha), 'orden cronológico (art. 71)');
  assert.equal(lb.totales.total, 7748);
  assert.deepEqual([lb.totales.base16, lb.totales.iva16, lb.totales.baseImp, lb.totales.ivaImp, lb.totales.noGravadas, lb.totales.retenido], [2400, 384, 3000, 480, 590, 169.5]);
  const res = Object.fromEntries(lb.resumen.map(l => [l.label, l]));
  assert.equal(res['Total crédito fiscal deducible'].iva, 1058);
  assert.equal(res['Ajustes del período · notas de crédito recibidas (restan)'].iva, -16);
  assert.equal(res['Ajustes del período · notas de débito recibidas (suman)'].iva, 8);
  assert.equal(res['IVA retenido a proveedores'].iva, 169.5);
  assert.equal(res['Compras sin derecho a crédito fiscal'].base, 450);
  const nc = lb.renglones.find(r => r.tipo === 'NC');
  assert.equal(nc.tt, '04'); assert.equal(nc.afecta, 'B-000045'); assert.ok(nc.montos.total < 0);
  assert.ok(lb.renglones.some(r => r.tipo === 'IMP') && lb.renglones.some(r => r.ret?.numero));
  assert.equal(app.compras.libro('2026-11').documentos, 4);
  assert.equal(app.compras.libro('2026-10').documentos, 0);
});
test('datos coherentes: retenciones de demostración y estados', () => {
  const app = crearApp();
  assert.equal(app.retenciones.listar().length, 4);
  for (const d of app.compras.listar().filter(x => x.retencion)) {
    const c = app.retenciones.obtener(d.retencion.id);
    assert.ok(c && c.numero === d.retencion.numero && c.totales.retenido === d.retencion.monto);
  }
  assert.equal(app.compras.obtener('rc-1').calc.estadoRet, 'EMITIDA');
  assert.equal(app.compras.obtener('rc-1').retencion.monto, 30);
  assert.equal(app.compras.obtener('rc-7').retencion.monto, 139.5);
  assert.equal(app.compras.obtener('rc-2').calc.estadoRet, 'NA');
  assert.deepEqual(app.compras.resumen(), { total: 13, sinRetencion: 6 });
  app.compras.reiniciar({ conDatos: false }); assert.deepEqual(app.compras.resumen(), { total: 0, sinRetencion: 0 });
  assert.equal(app.compras.libro('2026-12').renglones.length, 0);
  app.compras.reiniciar({ conDatos: true }); assert.equal(app.compras.resumen().total, 13);
});
test('de un documento recibido a líneas de retención', () => {
  const delta = semilla('2026-12-17').find(d => d.id === 'rc-8');
  const ls = lineasRetencionIva(delta);
  assert.deepEqual(ls.map(l => [l.alicuota, l.base, l.sinDerecho]), [['16', '400,00', '20,00'], ['8', '100,00', '']]);
  assert.ok(ls.every(l => l.origen === 'rc-8' && l.numeroControl === '00-00098231'));
  assert.deepEqual(lineasRetencionIva(semilla('2026-12-17').find(d => d.tipo === 'IMP')), []);
  assert.deepEqual(lineasRetencionIva({ tipo: 'FAC', sinDerecho: 450, lineas: [] }), []);
  assert.equal(lineasRetencionIslr({ tipo: 'FAC', sinDerecho: 450, lineas: [], numero: 'N', fecha: '2026-12-01' })[0].base, '450,00');
  assert.equal(lineasRetencionIva({ tipo: 'NC', numero: 'N', fecha: '2026-12-01', lineas: [{ alic: 16, base: 10 }] })[0].tipoDoc, 'NC');
});

/* ---------- Libro de ventas y CSV ---------- */
test('libro de ventas: columnas del art. 72, NC resta, ND suma, anulados no suman', () => {
  const app = crearApp(), rs = L.renglonesVentas(app.store.docs, '2026-12');
  assert.equal(rs.length, 7);
  assert.deepEqual(rs.map(r => r.n), [1, 2, 3, 4, 5, 6, 7]);
  const nc = rs.find(r => r.tipo === 'NC'), nd = rs.find(r => r.tipo === 'ND');
  assert.ok(nc.montos.total < 0 && nc.montos.base16 < 0 && nd.montos.total > 0);
  assert.ok(rs.every(r => r.montos.exportacion === 0 && r.control));
  const joya = rs.find(r => r.nombre.startsWith('Joyería'));
  assert.deepEqual([joya.montos.baseAd, joya.montos.iva16Ad, joya.montos.iva15Ad], [5000, 800, 750]);
  const sum = L.sumar(rs), res = L.resumenVentas(rs);
  assert.equal(res.find(l => l.label === 'Total débito fiscal').iva, F.reporteX(app.store.docs, '2026-12').ivaTotal);
  const anul = rs.map((r, i) => (i === 0 ? { ...r, anulado: true } : r));
  assert.equal(L.sumar(anul).total, F.r2(sum.total - rs[0].montos.total));
  const pc = L.porComprador(rs); assert.ok(pc.c.iva > 0 && pc.n.iva > 0);
});
test('CSV: BOM, «;», columnas legales, subtotales y sin inyección de fórmulas', () => {
  const app = crearApp(), p = app.store.perfil;
  const rs = L.renglonesVentas(app.store.docs, '2026-12'); rs[0] = { ...rs[0], nombre: '=HYPERLINK("http://x";"a")' };
  const csv = L.csvLibro({ libro: 'VENTAS', renglones: rs, titular: p.nombre, rif: p.rif, periodo: '2026-12' });
  assert.ok(csv.startsWith('﻿') && csv.includes('Libro de Ventas · Período 12/2026') && csv.includes('Reglamento General de la Ley del IVA, arts. 72 y 73'));
  assert.ok(csv.includes('N.º de comprobante de retención') && csv.includes('Fecha del comprobante de retención') && csv.includes('Ventas de exportación'));
  assert.ok(csv.includes('Subtotal · Operaciones con contribuyentes') && csv.includes('Totales del período') && csv.includes('Por tipo de comprador'));
  assert.ok(csv.includes('\'=HYPERLINK') && !/;=HYPERLINK/.test(csv) && !csv.includes(';"=HYP'));
  assert.ok(csv.includes('-') && /;-\d+,\d{2}/.test(csv), 'las NC salen en negativo con coma decimal');
  const cc = L.csvLibro({ libro: 'COMPRAS', renglones: app.compras.libro('2026-12').renglones, titular: p.nombre, rif: p.rif, periodo: '2026-12' });
  assert.ok(cc.includes('Tipo de transacción') && cc.includes('04-Ajuste') && cc.includes('Planilla de importación') && cc.includes('arts. 74 y 75') && cc.includes('IVA retenido al vendedor'));
  assert.equal(L.nombreArchivo('VENTAS', 'J-50123456-7', '2026-12'), 'libro-ventas-J501234567-2026-12.csv');
});
test('plurales: «1 documento» / «2 documentos» con Intl.PluralRules', () => {
  assert.equal(L.cuenta(1, 'documento', 'documentos'), '1 documento');
  assert.equal(L.cuenta(0, 'documento', 'documentos'), '0 documentos');
  assert.equal(L.cuenta(12, 'documento', 'documentos'), '12 documentos');
});

/* ---------- Pantallas ---------- */
test('recibidos: lista, búsqueda, filtros por tipo y por estado de retención', () => {
  const app = crearApp();
  let h = recibidos.html(app);
  assert.ok(h.includes('Emitidos') && h.includes('aria-pressed="true">Recibidos'));
  assert.equal(cuenta(h, /class="item-doc item-rec"/g), 13);
  assert.ok(h.includes('Retención pendiente') && h.includes('Retención emitida') && h.includes('13 documentos'));
  recibidos.act.tipo(app, { dataset: { v: 'NC' } }); h = recibidos.html(app);
  assert.equal(cuenta(h, /class="item-doc item-rec"/g), 1);
  assert.ok(h.includes('Nota de crédito') && h.includes('− Bs. 116,00') && h.includes('1 documento') && !h.includes('1 documentos'));
  recibidos.act.tipo(app, { dataset: { v: 'TODOS' } }); recibidos.act.ret(app, { dataset: { v: 'PENDIENTE' } });
  assert.equal(cuenta(recibidos.html(app), /class="item-doc item-rec"/g), 6);
  recibidos.act.ret(app, { dataset: { v: 'TODAS' } }); recibidos.entrada.q(app, { value: '00-00098231' });
  assert.equal(cuenta(recibidos.html(app), /class="item-doc item-rec"/g), 1);
  recibidos.entrada.q(app, { value: 'luisa fernandez' });   // sin tildes ni mayúsculas
  assert.equal(cuenta(recibidos.html(app), /class="item-doc item-rec"/g), 1);
  recibidos.entrada.q(app, { value: 'zzz' }); assert.ok(recibidos.html(app).includes('Ningún documento coincide'));
  // perfil no especial: la insignia «pendiente» no se muestra
  const ord = crearApp('ORDINARIO'); assert.ok(!recibidos.html(ord).includes('Retención pendiente') && recibidos.html(ord).includes('Retención emitida'));
});
test('recibido: detalle con retención pendiente, emitida y sin IVA; crear comprobante precarga el documento', () => {
  const app = crearApp();
  let h = recibidoDetalle.html(app, ['rc-3']);
  assert.ok(h.includes('Retención pendiente') && h.includes('data-act="crear" data-v="IVA"') && h.includes('Ver en el libro de compras'));
  recibidoDetalle.act.crear(app, { dataset: { v: 'IVA' } }, null, ['rc-3']);
  assert.equal(app.destino, '#/retencion/nueva');
  const d = app.s.ret.nuevo; assert.equal(d.tipo, 'IVA'); assert.equal(d.lineas[0].numeroFactura, 'B-000045'); assert.equal(d.sujeto.nombre, 'Electro Hogar, C.A.');
  h = recibidoDetalle.html(app, ['rc-1']); assert.ok(h.includes('Retención de IVA emitida') && h.includes('Ver comprobante'));
  h = recibidoDetalle.html(app, ['rc-2']); assert.ok(h.includes('no generan comprobante') && !h.includes('data-act="crear" data-v="IVA"'));
  h = recibidoDetalle.html(app, ['rc-5']); assert.ok(h.includes('no tiene IVA') && h.includes('data-v="ISLR"'));
  recibidoDetalle.act.libro(app, {}, null, ['rc-3']); assert.deepEqual([app.s.libro.libro, app.s.libro.tab, app.s.libro.periodo, app.destino], ['compras', 'L', '2026-12', '#/libros']);
  const ord = crearApp('ORDINARIO'); h = recibidoDetalle.html(ord, ['rc-3']);
  assert.ok(h.includes('Solo los contribuyentes especiales retienen IVA') && /<button type="button" class="btn" disabled>/.test(h));
  recibidoDetalle.act.crear(ord, { dataset: { v: 'IVA' } }, null, ['rc-3']); assert.ok(ord.toasts.at(-1)[1] && !ord.destino);
  assert.ok(recibidoDetalle.html(app, ['nada']).includes('No se encontró'));
});
test('libros: Ventas y Compras, vistas, filas tocables y hoja con todas las columnas legales', () => {
  const app = crearApp();
  let h = libros.html(app);
  assert.ok(h.includes('Resumen del período · art. 73') && h.includes('Reporte X') && h.includes('Por tipo de comprador'));
  libros.act.tab(app, { dataset: { v: 'C' } }); h = libros.html(app);
  assert.ok(h.includes('data-act="fila"') && h.includes('Factura') && h.includes('Nota de crédito') && !h.includes('<table'));
  libros.act.tabla(app); h = libros.html(app); assert.ok(h.includes('class="libro lb-tabla"') && h.includes('scroll-x') && h.includes('N.º de operación') === false && h.includes('N.º oper.'));
  libros.act.tabla(app); h = libros.html(app);
  const id = h.match(/data-act="fila" data-id="([^"]+)"/)[1];
  libros.act.fila(app, { dataset: { id } });
  const hoja = app.hojaActual.html();
  for (const t of ['N.º de operación', 'Fecha del documento', 'Tipo de documento', 'N.º de documento', 'N.º de control', 'N.º de documento afectado', 'RIF', 'Nombre o razón social', 'N.º de comprobante', 'Fecha del comprobante',
    'Total ventas incluyendo IVA', 'Ventas internas no gravadas', 'Ventas de exportación', 'Base imponible alícuota general 16 %', 'Débito fiscal 16 %', 'Base imponible alícuota reducida 8 %', 'Débito fiscal 8 %',
    'Base imponible alícuota general + adicional', 'Débito fiscal 15 % adicional', 'IVA retenido por el comprador']) assert.ok(hoja.includes(t), t);
  libros.act.libro(app, { dataset: { v: 'compras' } }); h = libros.html(app);
  assert.equal(libros.titulo(app), 'Libro de compras');
  assert.equal(app.s.libro.tab, 'L'); assert.ok(h.includes('Totales del período') && h.includes('IVA retenido'));
  libros.act.fila(app, { dataset: { id: 'rc-4' } });
  const hc = app.hojaActual.html();
  for (const t of ['Tipo de transacción', '04 · Ajuste', 'B-000045', 'Total compras incluyendo IVA', 'Base imponible importaciones', 'Crédito fiscal 15 % adicional', 'IVA retenido al vendedor', 'la nota de crédito resta', '#/recibido/rc-4']) assert.ok(hc.includes(t), t);
  libros.act.tab(app, { dataset: { v: 'X' } }); h = libros.html(app); assert.ok(h.includes('Resumen del período · art. 75') && h.includes('Crédito fiscal'));
  // abrir directo en compras
  const app2 = crearApp(); app2.s.libro = { libro: 'compras' }; assert.equal(libros.titulo(app2), 'Libro de compras'); assert.ok(libros.html(app2).includes('Resumen del período · art. 75'));
  libros.act.tab(app2, { dataset: { v: 'L' } }); assert.ok(libros.html(app2).includes('data-act="fila"'));
  libros.act.mes(app2, { dataset: { d: '-1' } }); assert.ok(libros.html(app2).includes('Noviembre 2026'));
  libros.act.mes(app2, { dataset: { d: '-1' } }); assert.ok(libros.html(app2).includes('No hay documentos en Octubre 2026'));
  assert.match(libros.html(app2), /data-act="csv" disabled/);
});
test('libros: impresión solo mientras se imprime', () => {
  const app = crearApp(); est(app);
  function est(a) { a.s.libro = { libro: 'ventas', tab: 'C' }; }
  assert.ok(!libros.html(app).includes('lb-imprimir'));
  const g = globalThis.window; globalThis.window = { print() { app.durante = libros.html(app); } };
  try { libros.act.imprimir(app); } finally { globalThis.window = g; }
  assert.ok(app.durante.includes('class="lb-imprimir"') && app.durante.includes('Subtotal · Operaciones con contribuyentes') && app.durante.includes('Resumen del período · art. 73'));
  assert.ok(!libros.html(app).includes('lb-imprimir'));
});

/* ---------- Datos extremos ---------- */
test('datos extremos: 500 renglones paginados, razón social de 80 caracteres, 12 dígitos, negativos, HTML hostil', () => {
  const app = crearApp();
  const largo = 'Corporación Internacional de Suministros Industriales y Servicios Técnicos Especializados, C.A.';
  assert.ok(largo.length > 80);
  for (let i = 0; i < 500; i++) {
    app.compras.agregar({ id: `x${i}`, fecha: `2026-12-${String(1 + (i % 17)).padStart(2, '0')}`, tipo: i % 50 === 0 ? 'NC' : 'FAC', numero: `N-${i}`, control: `00-${i}`, rif: 'J-12345678-9',
      nombre: i === 3 ? '<script>alert(1)</script>' : i === 4 ? largo : `Proveedor ${i}`, lineas: [{ alic: 16, base: i === 7 ? 999999999999.99 : 1000 + i }] });
  }
  let h = recibidos.html(app);
  assert.equal(cuenta(h, /class="item-doc item-rec"/g), 30); assert.ok(h.includes('Ver más (483 restantes)'));
  for (let k = 0; k < 20; k++) { recibidos.act.mas(app); }
  h = recibidos.html(app); assert.equal(cuenta(h, /class="item-doc item-rec"/g), 513); assert.ok(!h.includes('Ver más'));
  assert.ok(h.includes(largo) && !h.includes('<script>alert') && h.includes('&lt;script&gt;'));
  assert.ok(h.includes('1.159.999.999.999,99') || h.includes('999.999.999.999,99'), 'cifra de 12 dígitos completa');
  recibidos.entrada.q(app, { value: 'N-7' }); assert.ok(/\d+ documentos/.test(recibidos.html(app)));
  app.s.libro = { libro: 'compras', tab: 'L', periodo: '2026-12' };
  h = libros.html(app); assert.equal(cuenta(h, /data-act="fila"/g), 40); assert.ok(h.includes('Ver más (469 restantes)'));
  libros.act.tabla(app); h = libros.html(app); assert.equal(cuenta(h, /<tr class="/g) >= 40, true);
  const lb = app.compras.libro('2026-12'); assert.equal(lb.documentos, 509);
  assert.ok(lb.totales.total > 1e12 && lb.renglones.some(r => r.montos.total < 0));
  libros.act.tabla(app);
  // 0 y 1 renglón: textos distintos
  const vacia = crearApp(); vacia.compras.reiniciar({ conDatos: false });
  assert.ok(recibidos.html(vacia).includes('Aún no has recibido documentos'));
  vacia.s.libro = { libro: 'compras', tab: 'L' }; assert.ok(libros.html(vacia).includes('No hay documentos en Diciembre 2026') && /data-act="csv" disabled/.test(libros.html(vacia)));
  vacia.compras.agregar({ fecha: '2026-12-02', tipo: 'FAC', numero: '1', control: '1', rif: 'J-1', nombre: 'Uno', lineas: [{ alic: 16, base: 100 }] });
  const uno = libros.html(vacia); assert.ok(uno.includes('<b>1 documento</b>') && !uno.includes('1 documentos'));
  vacia.s.libro.tab = 'X'; assert.ok(libros.html(vacia).includes('<b>1 documento</b>'));
});
