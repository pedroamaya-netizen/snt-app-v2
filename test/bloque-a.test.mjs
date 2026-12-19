import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import * as F from '../src/lib/fiscal.js';
import * as CI from '../src/lib/catalogo-import.js';
import * as L from '../src/lib/libros.js';
import * as X from '../src/lib/libros-export.js';
import { leerZip, escribirZip, crc32 } from '../src/lib/zip.js';
import { leerXlsx, escribirXlsx } from '../src/lib/xlsx.js';
import { Pdf } from '../src/lib/pdf.js';
import { crearAlmacen } from '../src/lib/store.js';
import { crearCierres } from '../src/lib/cierres.js';
import { crearCompras } from '../src/lib/compras.js';
import { crearRetenciones } from '../src/lib/retenciones.js';
import { crearAcceso } from '../src/lib/permisos.js';

const memoria = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const NOW = () => new Date('2026-12-17T15:00:00Z');
const crearApp = () => {
  const store = crearAlmacen(memoria(), NOW); store.reiniciar({ conDatos: true }); store.setTipo('ESPECIAL');
  const app = { store, F, s: {}, hoy: NOW, toast() {}, render() {} };
  app.acceso = crearAcceso(app, memoria());
  app.retenciones = crearRetenciones(app, memoria()); app.compras = crearCompras(app, memoria()); app.cierres = crearCierres(app, memoria());
  return app;
};
const EMISOR = { rif: 'J-50123456-7', nombre: 'Comercial Demo, C.A.', domicilio: 'Caracas' };
const draft = extra => ({ ...F.draftVacio(), receptor: { rif: 'J-30456789-1', nombre: 'Cliente, C.A.', contribuyente: true }, items: [{ key: 1, descripcion: 'Silla', cantidad: '1', precio: '100,00', alicuota: 'G', regalo: false }], ...extra });

/* ---------- A1 · la factura NO lleva «Medio de pago» ni «Banco» (no forman parte del producto) ---------- */
test('factura: solo forma de pago, condición, monto en divisas e IGTF; sin medio de pago ni banco en el borrador, el cálculo ni el documento', () => {
  const base = F.draftVacio().pago;
  assert.ok(!('medioPago' in base) && !('banco' in base));
  assert.ok(!['mediosDe', 'medioPorDefecto', 'medioLlevaBanco', 'MEDIOS_BS', 'MEDIOS_DIVISAS'].some(k => k in F));
  const doc = F.construirDocumento(draft({ pago: { ...base, medioPago: 'Pago móvil', banco: 'Banesco' } }), { tipo: 'ORDINARIO' }, EMISOR, '2026-12-18T10:00:00-04:00');
  assert.ok(!('medioPago' in doc.pago) && !('banco' in doc.pago));
  assert.equal(doc.pago.formaPago, 'BOLIVARES'); assert.equal(doc.pago.condicionPago, 'CONTADO');
  const c = F.calcular(draft({ pago: { ...base, medioPago: 'Efectivo', banco: 'Banesco' } }));
  assert.ok(!('medio' in c) && !('banco' in c));
});
test('las vistas de factura no mencionan medio de pago ni banco (el banco solo vive en el pago de impuestos con planilla)', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['src/views/facturar.js', 'src/views/emitidas.js', 'src/views/notas.js', 'src/lib/fiscal.js', 'src/lib/contrato.js']) {
    const s = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.ok(!/medio de pago|medioPago|paymentMethod|Pago móvil|Punto de venta|Transferencia (bancaria|en divisas)|Efectivo/i.test(s), `${f} menciona el medio de pago`);
  }
  const enFactura = ['src/views/facturar.js', 'src/views/emitidas.js', 'src/views/notas.js'].map(f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')).join('\n');
  assert.ok(!/\bbanco\b|elegir-banco|BANCOS/i.test(enFactura));
});

/* ---------- A2 · importar catálogo ---------- */
test('importar: CSV con «;» o «,», BOM, comillas; IVA 16 / 8 / 31 / E; validación por fila', () => {
  const csv = '\uFEFFnombre;seccion;iva;codigo\r\n"Zapato; deportivo";Calzado;16;NK-B1\r\nHarina;Víveres;E;\r\nMalo;;99;\r\n;Calzado;16;\r\n';
  const filas = CI.filasDeTabla(CI.filasDeCsv(csv));
  assert.equal(filas.length, 4);
  assert.equal(filas[0].nombre, 'Zapato; deportivo');
  assert.deepEqual(filas.map(f => CI.errores(f).length > 0), [false, false, true, true]);
  assert.equal(CI.alicuotaDeIva('16 %'), 'G'); assert.equal(CI.alicuotaDeIva('8'), 'R'); assert.equal(CI.alicuotaDeIva('31'), 'A'); assert.equal(CI.alicuotaDeIva('e'), 'E');
  assert.equal(CI.alicuotaDeIva('12'), undefined);
  const coma = CI.filasDeTabla(CI.filasDeCsv('nombre,seccion,iva,codigo\nA,B,16,C1\n'));
  assert.equal(coma[0].codigo, 'C1');
  assert.equal(CI.filasDeTabla(CI.filasDeCsv('foo;bar\n1;2')), null);   // faltan las columnas de la plantilla
});
test('importar: duplicados (mismo nombre y sección, sin tildes ni mayúsculas), actualizar o agregar, secciones nuevas', () => {
  const cat = [{ id: 'a', nombre: 'Zapato', seccion: 'Calzado', alicuota: 'G', codigo: '', precio: '10,00', moneda: 'BS' }];
  const filas = CI.filasDeTabla(CI.filasDeCsv('nombre;seccion;iva;codigo\nzapato;calzado;8;Z-2\nCamisa;Ropa;16;\nCamisa;ropa;16;\n'));
  const validas = filas.filter(f => !CI.errores(f).length);
  assert.equal(CI.duplicadas(cat, validas).length, 2);   // «zapato» ya existe y la 2.ª «Camisa» repite la 1.ª
  let n = 0; const id = () => `n${++n}`;
  const act = CI.aplicar(cat, [], validas, 'ACTUALIZAR', id);
  assert.equal(act.actualizados, 2); assert.equal(act.creados, 1); assert.deepEqual(act.secciones, ['Calzado', 'Ropa']);
  const zapato = act.catalogo.find(x => x.id === 'a'); assert.equal(zapato.alicuota, 'R'); assert.equal(zapato.codigo, 'Z-2'); assert.equal(zapato.precio, '10,00');   // conserva su precio
  const agr = CI.aplicar(cat, [], validas, 'AGREGAR', id);
  assert.equal(agr.catalogo.length, 4); assert.equal(agr.seccionesNuevas, 1);   // «Calzado» ya existía en un producto
});
test('importar: Excel (.xlsx) con números y porcentajes, y límite de 2.000 filas', async () => {
  const bin = escribirXlsx([{ nombre: 'Catálogo', filas: [['nombre', 'seccion', 'iva', 'codigo'], ['Pan', 'Víveres', 0.16, 'P1'], ['Sal', '', 'E', 12345]] }]);
  const filas = CI.filasDeTabla((await leerXlsx(bin)).map(f => f.map(String)));
  assert.equal(filas[0].iva, '16'); assert.equal(CI.errores(filas[0]).length, 0); assert.equal(filas[1].codigo, '12345');
  assert.equal(CI.MAX_FILAS, 2000);
});
test('xlsx y zip: ida y vuelta, caracteres especiales y entradas comprimidas (deflate) como las guarda Excel', async () => {
  const bin = escribirXlsx([{ nombre: 'Hoja <1>', filas: [['Ñandú & «café»', 'a"b'], [1.5, '']] }]);
  assert.deepEqual(await leerXlsx(bin), [['Ñandú & «café»', 'a"b'], ['1.5']]);
  // ZIP con una entrada deflate creada con zlib (como Excel)
  const datos = Buffer.from('hola hola hola hola'), comp = deflateRawSync(datos), nb = Buffer.from('a.txt'), crc = crc32(datos);
  const loc = Buffer.alloc(30); loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(20, 4); loc.writeUInt16LE(8, 8); loc.writeUInt32LE(crc, 14); loc.writeUInt32LE(comp.length, 18); loc.writeUInt32LE(datos.length, 22); loc.writeUInt16LE(nb.length, 26);
  const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(datos.length, 24); cen.writeUInt16LE(nb.length, 28);
  const fin = Buffer.alloc(22); fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(1, 8); fin.writeUInt16LE(1, 10); fin.writeUInt32LE(46 + nb.length, 12); fin.writeUInt32LE(30 + nb.length + comp.length, 16);
  const z = await leerZip(Buffer.concat([loc, nb, comp, cen, nb, fin]));
  assert.equal(Buffer.from(z['a.txt']).toString(), 'hola hola hola hola');
  assert.equal(Object.keys(await leerZip(escribirZip({ 'x/y.txt': 'ñ' }))).join(), 'x/y.txt');
  await assert.rejects(() => leerZip(new Uint8Array([1, 2, 3, 4])));
});

/* ---------- A3 · libros: Excel, PDF, cierre, TXT forma 35 ---------- */
test('libros: el Excel trae los mismos montos que el CSV y el PDF es un PDF válido con sus columnas', async () => {
  const app = crearApp(), rs = L.renglonesVentas(app.store.docs, '2026-12'), p = app.store.perfil, args = { libro: 'VENTAS', renglones: rs, titular: p.nombre, rif: p.rif, periodo: '2026-12' };
  const filas = await leerXlsx(X.xlsxLibro(args));
  assert.match(filas[0][0], /Libro de Ventas · Período diciembre 2026/);
  const tot = filas.find(f => f[0] === 'Totales del período'), t = L.sumar(rs);
  assert.equal(Number(tot[10]), t.total);   // «Total con IVA» es la 11.ª columna (10 de texto)
  const pdf = X.pdfLibro(args), cab = new TextDecoder('latin1').decode(pdf.slice(0, 8)), cola = new TextDecoder('latin1').decode(pdf.slice(-6));
  assert.equal(cab, '%PDF-1.4'); assert.match(cola, /%%EOF/);
  const compras = X.pdfLibro({ ...args, libro: 'COMPRAS', renglones: app.compras.libro('2026-12').renglones });
  assert.ok(compras.length > 1000);
  assert.ok(new Pdf().salida().length > 300);
});
test('cierre del período: no se cierra el mes en curso; cerrado coincide; una factura de contingencia posterior exige sustitutiva', async () => {
  const app = crearApp();
  assert.equal(app.cierres.estado('2026-12').estado, 'EN_CURSO');
  assert.throws(() => app.cierres.cerrar('2026-12'), /último día del mes/);
  assert.equal(app.cierres.estado('2026-11').estado, 'TERMINADO');
  // se avanza el reloj al mes siguiente
  app.hoy = () => new Date('2027-01-05T15:00:00Z');
  const e0 = app.cierres.estado('2026-12'); assert.equal(e0.estado, 'TERMINADO');
  app.cierres.cerrar('2026-12');
  let e = app.cierres.estado('2026-12'); assert.equal(e.estado, 'CERRADO'); assert.equal(e.requiereSustitutiva, false); assert.equal(e.cierre.resumen.saldoAPagar, e0.actual.saldoAPagar);
  await new Promise(r => setTimeout(r, 5));
  app.store.emitirFactura(draft({ receptor: { rif: 'V-12345678-9', nombre: 'María Pérez', contribuyente: false } }), { fecha: '2026-12-14T10:00:00-04:00' });
  e = app.cierres.estado('2026-12');
  assert.equal(e.posteriores, 1); assert.equal(e.requiereSustitutiva, true);
  assert.ok(e.actual.debitoFiscal > e.cierre.resumen.debitoFiscal);
  assert.throws(() => app.cierres.cerrar('2026-12'), /ya está cerrado/);
});
test('TXT de retenciones de IVA (forma 35): una línea por documento, campos con tabulador, por período y quincena', () => {
  const app = crearApp(), lista = app.retenciones.listar(), ivas = lista.filter(d => d.tipo === 'IVA');
  assert.ok(ivas.length > 0);
  const periodo = ivas[0].periodo, r = X.txtForma35({ retenciones: lista, periodo });
  assert.ok(r.lineas >= 1);
  const lineas = r.texto.trim().split('\r\n'); assert.equal(lineas.length, r.lineas);
  const campos = lineas[0].split('\t'); assert.equal(campos.length, 16);
  assert.equal(campos[0], app.store.perfil.rif.replace(/-/g, '')); assert.equal(campos[1], periodo.replace('-', '')); assert.equal(campos[3], 'C'); assert.match(campos[2], /^\d{4}-\d{2}-\d{2}$/); assert.match(campos[8], /^\d+\.\d{2}$/);
  const q1 = X.txtForma35({ retenciones: lista, periodo, quincena: 1 }), q2 = X.txtForma35({ retenciones: lista, periodo, quincena: 2 });
  assert.equal(q1.lineas + q2.lineas, r.lineas);
  assert.equal(X.nombreTxt('2026-12', 2), 'retenciones-202612-q2.txt'); assert.equal(X.nombreTxt('2026-12', 0), 'retenciones-202612.txt');
  assert.equal(X.txtForma35({ retenciones: lista, periodo: '2020-01' }).lineas, 0);
});

/* ---------- A4 · roles y permisos de facturación ---------- */
import * as P from '../src/lib/permisos.js';
import * as K from '../src/lib/contrato.js';
import { dpcEmitir } from '../src/lib/despacho-core.js';
test('roles: los cuatro roles de la web y sus permisos; «Personalizado» solo deja los marcados válidos', () => {
  assert.equal(P.PERMISOS.length, 6); assert.equal(P.ROLES.length, 4);
  assert.deepEqual(P.permisosDeRol('SOLO_VISUALIZACION'), ['VER_FACTURAS']);
  assert.deepEqual(P.permisosDeRol('FACTURADOR'), ['VER_FACTURAS', 'CREAR_FACTURAS', 'EMITIR_NOTAS', 'GENERAR_RETENCIONES']);
  assert.equal(P.permisosDeRol('ADMINISTRADOR').length, 6);
  assert.deepEqual(P.permisosDeRol('PERSONALIZADO', ['EMITIR_NOTAS', 'INVENTADO', 'VER_FACTURAS']), ['VER_FACTURAS', 'EMITIR_NOTAS']);
  assert.equal(P.rolDe(['VER_FACTURAS']), 'SOLO_VISUALIZACION'); assert.equal(P.rolDe(['VER_FACTURAS', 'EMITIR_NOTAS']), 'PERSONALIZADO');
  assert.match(P.mensajeSin('CREAR_FACTURAS'), /Tu rol no incluye «Crear y firmar facturas»/);
});
test('acceso: cada pantalla pide su permiso; una persona natural siempre puede todo; solo la empresa se limita', () => {
  const app = crearApp();   // el perfil de demostración es una empresa (J-…)
  assert.equal(app.acceso.faltaPara('#/factura/nueva'), null);   // administrador por defecto
  app.acceso.simular('SOLO_VISUALIZACION');
  assert.equal(app.acceso.faltaPara('#/factura/nueva'), 'CREAR_FACTURAS');
  assert.equal(app.acceso.faltaPara('#/nc/doc1'), 'EMITIR_NOTAS'); assert.equal(app.acceso.faltaPara('#/nd/doc1'), 'EMITIR_NOTAS');
  assert.equal(app.acceso.faltaPara('#/retencion/nueva'), 'GENERAR_RETENCIONES');
  assert.equal(app.acceso.faltaPara('#/perfil/autorizadas'), 'GESTIONAR_PERSONAS');
  assert.equal(app.acceso.faltaPara('#/certificado'), 'ADMINISTRAR_CERTIFICADO');
  for (const h of ['#/facturar', '#/doc/x', '#/libros', '#/despachos', '#/recibidos', '#/inicio', '#/perfil']) assert.equal(app.acceso.faltaPara(h), null, h);
  app.acceso.simular('FACTURADOR');
  assert.equal(app.acceso.faltaPara('#/factura/nueva'), null); assert.equal(app.acceso.faltaPara('#/retencion/nueva'), null); assert.equal(app.acceso.faltaPara('#/perfil/autorizadas'), 'GESTIONAR_PERSONAS');
  app.acceso.simular('PERSONALIZADO', ['VER_FACTURAS', 'EMITIR_NOTAS']);
  assert.equal(app.acceso.faltaPara('#/nc/doc1'), null); assert.equal(app.acceso.faltaPara('#/factura/nueva'), 'CREAR_FACTURAS');
  // persona natural: factura por sí misma
  app.store.setPerfil({ rif: 'V-12345678-3', nombre: 'Mariana Salas' });
  assert.equal(app.acceso.rol(), 'ADMINISTRADOR'); assert.equal(app.acceso.faltaPara('#/factura/nueva'), null); assert.equal(app.acceso.permisos().length, 6);
});
test('acceso: la elección se guarda y sobrevive a recargar; reiniciar vuelve a Administrador', () => {
  const m = memoria(), app = crearApp(); app.acceso = crearAcceso(app, m);
  app.acceso.simular('FACTURADOR'); assert.equal(crearAcceso(app, m).rol(), 'FACTURADOR');
  app.acceso.reiniciar(); assert.equal(crearAcceso(app, m).rol(), 'ADMINISTRADOR');
  m.setItem('snt-app.acceso.v1', '{roto'); assert.equal(crearAcceso(app, m).rol(), 'ADMINISTRADOR');
});

/* ---------- Contrato con la app Dart ---------- */
test('contrato del catálogo: cuerpo de la app Dart {nombre, alicuota, seccionId, codigo} + precio (2 decimales) y moneda VES|USD|EUR', () => {
  const secs = ['Calzado', 'Víveres'];
  const a = K.productoContrato({ nombre: ' Zapato ', alicuota: 'G', seccion: 'víveres', codigo: ' Z-1 ', precio: '1.234,5', moneda: 'BS' }, secs);
  assert.deepEqual(a, { nombre: 'Zapato', alicuota: 'G', seccionId: 'sec-viveres', codigo: 'Z-1', precio: 1234.5, moneda: 'VES' });
  assert.equal(K.precio2('1.234,5'), '1234.50'); assert.equal(K.precio2('0,005'), '0.01'); assert.equal(K.precio2(''), null); assert.equal(K.precio2('abc'), null);
  const b = K.productoContrato({ nombre: 'Sin precio', alicuota: 'E' }, secs);
  assert.deepEqual(b, { nombre: 'Sin precio', alicuota: 'E', seccionId: null, codigo: null });   // sin precio no viaja ni precio ni moneda
  for (const [m, v] of [['USD', 'USD'], ['EUR', 'EUR'], ['BS', 'VES'], ['VES', 'VES'], [undefined, 'VES']]) assert.equal(K.monedaContrato(m), v);
  assert.deepEqual(K.seccionesContrato(secs).map(s => s.orden), [1, 2]);
});
test('contrato del despacho: el transporte lleva los campos de la app Dart y las extensiones marca/modelo/nº de transporte/licencia/contacto', () => {
  const lista = [], ctx = { getFactura: () => null, emisorDe: () => EMISOR, firmante: 'Pedro', certificado: null, ahora: '2026-12-17T11:00:00-04:00', nuevoId: () => 'gd-1', siguienteControl: () => '00-00000001', leyendas: [] };
  let doc; try { doc = dpcEmitir(lista, { tipo: 'GUIA_DESPACHO', motivo: 'TRASLADO_ALMACENES', emisor: { nombre: EMISOR.nombre, domicilio: EMISOR.domicilio }, direccionDestino: 'Galpón 2, Valencia', fechaTraslado: '2026-12-17',
    transporte: { tipoVehiculo: 'CAMION', marca: 'Iveco', modelo: 'Stralis', numeroTransporte: 'T-77', placa: 'a1-2bc3d', conductorCedula: 'V-14567890', conductorNombre: 'José Rodríguez', contacto: '0414-123 4567' },
    lineas: [{ cantidad: 1, unidad: 'UND', descripcion: 'Resma', pesoUnitarioKg: 2.5 }], firmaDispositivo: 'app' }, ctx); } catch (e) { throw new Error("dpcEmitir falló: " + e.message); }
  const t = doc.transporte;
  for (const k of ['placa', 'vehiculo', 'conductorCedula', 'conductorNombre', 'marca', 'modelo', 'numeroTransporte', 'licencia', 'contacto']) assert.ok(k in t, k);
  assert.equal(t.placa, 'A12BC3D'); assert.equal(t.licencia, '5TA'); assert.equal(t.contacto, '04141234567');
});

/* ---------- B1 · certificado de facturación ---------- */
import { crearCertificado, reglasClave, claveValida, huella } from '../src/lib/certificado.js';
import { firma } from '../src/lib/firma.js';
test('clave de firma: las siete reglas de la app Dart (largo, mayúscula, minúscula, número, símbolo, sin repeticiones ni secuencias, ASCII)', () => {
  assert.equal(reglasClave('').length, 7);
  for (const bien of ['Fact#2026x', 'Zx.9mKq-4', 'a1B2c3D4.']) assert.equal(claveValida(bien), true, bien);
  const mal = { 'Ab1.': 'largo', 'abcdefg1.': 'mayúscula', 'ABCDEFG1.': 'minúscula', 'Abcdefgh.': 'número', 'Abcdefg12': 'símbolo', 'Aaab1234.x': 'repetición/secuencia', 'Abc1.xyz': 'ok?', 'Contraseña1.': 'ñ', 'Abcd efg1.': 'espacio', 'Qw1.9876': 'secuencia 9876' };
  for (const [k, why] of Object.entries(mal)) if (why !== 'ok?') assert.equal(claveValida(k), false, `${k} (${why})`);
  assert.equal(claveValida('Abc1.xyz'), true);   // «Abc» son tres letras seguidas, no cuatro
  assert.equal(claveValida('Ab1.' + 'x'.repeat(61)), false);   // 65 caracteres
  assert.equal(claveValida('Ab1.' + 'xq'.repeat(30)), true);   // 64 caracteres
  assert.notEqual(huella('Fact#2026x'), huella('Fact#2026y')); assert.match(huella('a'), /^h:[0-9a-f]{16}$/);
});
test('certificado: sin certificado → en revisión → activo; rechazo; revocación; vencimiento; solo activo firma', () => {
  const m = memoria(), app = { hoy: NOW }, c = crearCertificado(app, m);
  assert.equal(c.estado(), 'ACTIVO'); assert.equal(c.puedeFirmar(), true);   // la demostración arranca con certificado activo
  c.revocar('perdí el teléfono'); assert.equal(c.estado(), 'REVOCADO'); assert.equal(c.puedeFirmar(), false); assert.match(c.motivoBloqueo(), /revocado/);
  assert.throws(() => c.revocar(), /activo/);
  const dat = { cedula: '12345678', clave: 'Zx.9mKq-4', clave2: 'Zx.9mKq-4', custodia: 'TELEFONO', acepta: true };
  assert.throws(() => c.solicitar({ ...dat, cedula: '123' }), /cédula/); assert.throws(() => c.solicitar({ ...dat, clave: 'abc', clave2: 'abc' }), /reglas/);
  assert.throws(() => c.solicitar({ ...dat, clave2: 'otra' }), /no coinciden/); assert.throws(() => c.solicitar({ ...dat, acepta: false }), /Acepta/); assert.throws(() => c.solicitar({ ...dat, custodia: 'x' }), /dónde/);
  c.solicitar(dat); assert.equal(c.estado(), 'EN_TRAMITE'); assert.equal(c.puedeFirmar(), false); assert.throws(() => c.solicitar(dat), /en curso/);
  c.resolver(false, 'Cédula ilegible'); assert.equal(c.estado(), 'RECHAZADO'); assert.equal(c.datos().motivo, 'Cédula ilegible');
  c.solicitar(dat); c.resolver(true); assert.equal(c.estado(), 'ACTIVO'); assert.match(c.datos().serie, /^CFE-20261217-5678$/); assert.equal(c.puedeFirmar(), true);
  assert.equal(new Date(c.datos().venceEl).getUTCFullYear(), 2028);
  assert.equal(JSON.stringify(m.getItem('snt-app.certificado.v1')).includes('Zx.9mKq-4'), false);   // la clave no se guarda en claro
  c.vencer(); assert.equal(c.estado(), 'VENCIDO'); assert.match(c.motivoBloqueo(), /venció/);
  assert.equal(crearCertificado(app, m).estado(), 'VENCIDO');   // sobrevive a recargar
  c.reiniciar(); assert.equal(c.estado(), 'ACTIVO');
});
test('certificado nuevo: la factura se firma con SU clave (la del PIN de demostración deja de servir) y el bloqueo de 5 intentos sigue', () => {
  const store = memoriaGlobal(), app = { hoy: NOW }, c = crearCertificado(app, memoria());
  firma.reiniciar();
  c.revocar(); c.solicitar({ cedula: '12345678', clave: 'Zx.9mKq-4', clave2: 'Zx.9mKq-4', custodia: 'SERVIDOR', acepta: true }); c.resolver(true);
  assert.throws(() => firma.verificarPin('Fact#2026x'), /no es correcto/);
  assert.equal(firma.verificarPin('Zx.9mKq-4').metodo, 'PIN'); assert.match(firma.certificado().serie, /^CFE-/);
  for (let i = 0; i < 4; i++) assert.throws(() => firma.verificarPin('mal'), /no es correcto/);
  assert.throws(() => firma.verificarPin('mal'), /bloqueada/); assert.throws(() => firma.verificarPin('Zx.9mKq-4'), /bloqueada/);
  firma.reiniciar(); assert.equal(firma.verificarPin('Fact#2026x').metodo, 'PIN'); store.restaurar();
});
function memoriaGlobal() { const m = memoria(), prev = globalThis.localStorage; globalThis.localStorage = m; return { restaurar() { globalThis.localStorage = prev; } }; }

/* ---------- QR ---------- */
import { qrMatriz, qrSvg, restoRS, bitsFormato, bitsVersion, esquema, MAX_BYTES } from '../src/lib/qr.js';
const MASC = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
/** Decodificador mínimo (solo para probar): formato → máscara → módulos de datos en zigzag → bloques → corrección → texto. */
function decodificar(m) {
  const n = m.length, v = (n - 17) / 4, { f } = esquema(v);
  let fmt = 0; for (let i = 0; i <= 5; i++) fmt |= (m[i][8] ? 1 : 0) << i; fmt |= (m[8][7] ? 1 : 0) << 8; fmt |= (m[8][8] ? 1 : 0) << 7; fmt |= (m[7][8] ? 1 : 0) << 6; for (let i = 9; i < 15; i++) fmt |= (m[8][14 - i] ? 1 : 0) << i;
  const mascara = [0, 1, 2, 3, 4, 5, 6, 7].find(q => bitsFormato(q) === fmt); assert.notEqual(mascara, undefined, 'bits de formato inválidos');
  let fmt2 = 0; for (let i = 0; i < 8; i++) fmt2 |= (m[8][n - 1 - i] ? 1 : 0) << i; for (let i = 8; i < 15; i++) fmt2 |= (m[n - 15 + i][8] ? 1 : 0) << i; assert.equal(fmt2, fmt, 'las dos copias del formato difieren');
  const bits = [];
  for (let der = n - 1; der >= 1; der -= 2) { if (der === 6) der = 5; for (let j = 0; j < n; j++) for (let c = 0; c < 2; c++) { const x = der - c, y = ((der + 1) & 2) === 0 ? n - 1 - j : j; if (!f[y][x]) bits.push(m[y][x] !== MASC[mascara](x, y) ? 1 : 0); } }
  const cw = []; for (let i = 0; i + 8 <= bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  const TAB = { 1: [10, [[1, 16]]], 2: [16, [[1, 28]]], 3: [26, [[1, 44]]], 4: [18, [[2, 32]]], 5: [24, [[2, 43]]], 6: [16, [[4, 27]]], 7: [18, [[4, 31]]], 8: [22, [[2, 38], [2, 39]]], 9: [22, [[3, 36], [2, 37]]], 10: [26, [[4, 43], [1, 44]]] };
  const [ec, grupos] = TAB[v], tams = grupos.flatMap(([k, d]) => Array(k).fill(d)), nb = tams.length, maxD = Math.max(...tams);
  const dat = tams.map(() => []), er = tams.map(() => []); let p = 0;
  for (let i = 0; i < maxD; i++) for (let b = 0; b < nb; b++) if (i < tams[b]) dat[b].push(cw[p++]);
  for (let i = 0; i < ec; i++) for (let b = 0; b < nb; b++) er[b].push(cw[p++]);
  dat.forEach((d, b) => assert.deepEqual(restoRS(d, ec), er[b], `corrección del bloque ${b}`));
  const flat = dat.flat(), bs = flat.flatMap(c => [...c.toString(2).padStart(8, '0')].map(Number)), tomar = (a, k) => parseInt(bs.slice(a, a + k).join(''), 2);
  assert.equal(tomar(0, 4), 0b0100); const lc = v < 10 ? 8 : 16, len = tomar(4, lc); const out = []; for (let i = 0; i < len; i++) out.push(tomar(4 + lc + i * 8, 8));
  return new TextDecoder().decode(Uint8Array.from(out));
}
test('QR: vectores conocidos (corrección de «HELLO WORLD» 1-M y bits de formato/versión)', () => {
  assert.deepEqual(restoRS([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  assert.equal(bitsFormato(0), 0b101010000010010); assert.equal(bitsFormato(2), 0b101111001111100); assert.equal(bitsFormato(3), 0b101101101001011);   // M-0, M-2 y M-3 de la norma
  assert.equal(bitsVersion(7), 0b000111110010010100); assert.equal(bitsVersion(10), 0b001010010011010011);
});
test('QR: el código se puede leer de vuelta (formato, máscara, bloques, Reed-Solomon y texto) desde 1 hasta 213 bytes, con acentos', () => {
  const casos = ['A', 'https://seniat.gob.ve/verificar?c=00-00000001', 'seniat://rif/J-50123456-7', 'Ñandú · café — €', 'x'.repeat(14), 'x'.repeat(15), 'y'.repeat(60), 'z'.repeat(150), 'w'.repeat(MAX_BYTES)];
  for (const t of casos) { const m = qrMatriz(t); assert.equal(m.length % 4, 1); assert.equal(decodificar(m), t, t.slice(0, 20)); }
  assert.throws(() => qrMatriz('x'.repeat(MAX_BYTES + 1)), /demasiado largo/);
  const m = qrMatriz('seniat://rif/J-50123456-7');   // patrones fijos: buscadores y sincronía
  assert.deepEqual([m[0][0], m[0][6], m[6][0], m[6][6], m[3][3], m[1][1]], [true, true, true, true, true, false]);
  assert.match(qrSvg('hola'), /^<svg[^>]*viewBox="0 0 29 29"/);
});

/* ---------- B3 · PDF de documentos, XML simulado y logo ---------- */
import * as PD from '../src/lib/pdf-documentos.js';
import { validarLogo, MAX_LOGO } from '../src/lib/personalizacion.js';
import { crearDespachos } from '../src/lib/despachos.js';
const textoPdf = bytes => [...new TextDecoder('latin1').decode(bytes).matchAll(/<([0-9a-f]+)> Tj/g)].map(m => String.fromCharCode(...m[1].match(/../g).map(h => parseInt(h, 16)))).join('\n');
const JPEG_1X1 = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='), c => c.charCodeAt(0));
test('PDF de factura: lleva emisor, cliente, líneas, forma y condición de pago, totales, firma y QR; la proforma dice «sin valor fiscal»', () => {
  const app = crearApp(), f = app.store.docs.find(d => d.tipo === 'FACTURA');
  const doc = { ...f, pago: { ...f.pago, medioPago: 'Pago móvil', banco: 'Banesco' }, firma: { metodo: 'PIN', firmante: 'Mariana Salas', fecha: '2026-12-02T10:00:00-04:00', certificado: 'CFE-1' } };
  const bytes = PD.pdfDocumento(doc), t = textoPdf(bytes);
  assert.equal(new TextDecoder('latin1').decode(bytes.slice(0, 8)), '%PDF-1.4');
  for (const s of ['FACTURA', 'Comercial Demo, C.A.', 'Distribuidora Ávila, C.A.'.replace('Á', '\xc1'), 'Forma de pago', 'TOTAL A PAGAR', 'Bs. 490,00', 'CFE-1', 'seniat://verificar?tipo=FACTURA', 'sin validez fiscal']) assert.ok(t.includes(s), `falta «${s}»`);
  assert.ok(!/Medio de pago|Pago m\xf3vil|Banesco/.test(t), 'el PDF no lleva medio de pago ni banco');
  assert.ok(!new TextDecoder('latin1').decode(PD.pdfDocumento(doc)).includes('DCTDecode'));   // sin logo no hay imagen
  assert.ok(new TextDecoder('latin1').decode(PD.pdfDocumento(doc, { logo: { bytes: JPEG_1X1, pw: 1, ph: 1 } })).includes('DCTDecode'));
  const nc = textoPdf(PD.pdfDocumento(app.store.docs.find(d => d.tipo === 'NOTA_CREDITO'))); assert.ok(nc.includes('NOTA DE CR\xc9DITO') && nc.includes('DOCUMENTO QUE SE AJUSTA') && nc.includes('-Bs. 58,00'));
  assert.ok(textoPdf(PD.pdfDocumento({ ...f, tipo: 'PROFORMA', numeroControl: undefined })).includes('sin valor fiscal'));
  assert.ok(textoPdf(PD.pdfDocumento({ ...f, estado: 'ANULADO' })).includes('DOCUMENTO ANULADO'));
});
test('PDF de factura con 120 renglones: se parte en varias páginas y repite la cabecera de la tabla', () => {
  const app = crearApp(), f = app.store.docs[0], items = Array.from({ length: 120 }, (_, i) => ({ linea: i + 1, descripcion: `Artículo ${i + 1}`, cantidad: 1, precio: 10, alicuota: 'G', monto: 10 }));
  const t = textoPdf(PD.pdfDocumento({ ...f, items })), paginas = (t.match(/P\xe1gina \d+/g) ?? []);
  assert.ok(paginas.length >= 3, `solo ${paginas.length} páginas`); assert.ok((t.match(/Descripci\xf3n/g) ?? []).length >= paginas.length - 1); assert.ok(t.includes('Art\xedculo 120'));
});
test('PDF de despacho, retención y RIF; XML simulado con marca de demostración y escapado', () => {
  const app = crearApp(); app.despachos = crearDespachos(app, memoria()); const d = app.despachos.listar()[0];
  const td = textoPdf(PD.pdfDespacho(d)); assert.ok(td.includes(String(d.numero)) && td.includes('TRANSPORTE'.slice(0, 5)) && td.includes('seniat://verificar'));
  const r = app.retenciones.guardar({ tipo: 'ISLR', fecha: '2026-12-10', agente: { nombre: 'Comercial Demo, C.A.', rif: 'J-50123456-7', domicilio: 'Caracas' }, sujeto: { rif: 'J-30456789-1', nombre: 'Proveedor, C.A.', persona: 'PJD' }, lineas: [{ fecha: '2026-12-09', numeroFactura: '123', numeroControl: '00-123', concepto: '001', base: '1000,00', pct: 2 }] }, { demo: true });
  const tr = textoPdf(PD.pdfRetencion(r)); assert.ok(tr.includes('COMPROBANTE DE RETENCI') && tr.includes('Proveedor, C.A.') && tr.includes('Total impuesto retenido'));
  const tf = textoPdf(PD.pdfRif(app.store.perfil, new Date('2026-12-17T15:00:00Z'))); assert.ok(tf.includes('J-501234567') || tf.includes('J-50123456-7') || tf.includes('J501234567'));
  const x = PD.xmlFirmado({ ...app.store.docs[0], receptor: { rif: 'V-1', nombre: 'A & B <x>' } });
  assert.match(x, /^<\?xml/); assert.ok(x.includes('demostracion="true"') && x.includes('SIMULADA-') && x.includes('A &amp; B &lt;x&gt;') && !x.includes('<x>'));
});
test('logo: solo PNG, JPEG o WebP de hasta 2 MB', () => {
  assert.equal(validarLogo({ type: 'image/png', size: 1000 }), null); assert.equal(validarLogo({ type: 'image/webp', size: MAX_LOGO }), null);
  assert.match(validarLogo({ type: 'image/gif', size: 10 }), /PNG, JPEG o WebP/); assert.match(validarLogo({ type: 'image/png', size: MAX_LOGO + 1 }), /2 MB/); assert.match(validarLogo({ type: 'image/png', size: 0 }), /vac/);
  assert.match(validarLogo({ type: 'application/pdf', size: 10 }), /imagen/);
});

/* ---------- B5 · combos del catálogo ---------- */
import { validarCombo, expandir, precioCombo, comboContrato, MIN_COMBO, MAX_COMBO } from '../src/lib/combos.js';
test('combos: de 2 a 50 productos distintos, cantidades > 0 (hasta 6 decimales) y nombre único', () => {
  const app = crearApp(), cat = Array.from({ length: 60 }, (_, i) => ({ id: `p${i}`, nombre: `Producto ${i}`, precio: '10,00', alicuota: 'G' }));
  const comp = n => Array.from({ length: n }, (_, i) => ({ productoId: `p${i}`, cantidad: '1' }));
  assert.equal(MIN_COMBO, 2); assert.equal(MAX_COMBO, 50);
  assert.match(validarCombo({ nombre: 'A', componentes: comp(1) }, cat), /al menos 2/);
  assert.equal(validarCombo({ nombre: 'A', componentes: comp(2) }, cat), null);
  assert.equal(validarCombo({ nombre: 'A', componentes: comp(50) }, cat), null);
  assert.match(validarCombo({ nombre: 'A', componentes: comp(51) }, cat), /hasta 50/);
  assert.match(validarCombo({ nombre: ' ', componentes: comp(2) }, cat), /nombre/);
  assert.match(validarCombo({ nombre: 'A', componentes: [{ productoId: 'p1', cantidad: '1' }, { productoId: 'p1', cantidad: '2' }] }, cat), /repetido/);
  assert.match(validarCombo({ nombre: 'A', componentes: [{ productoId: 'p1', cantidad: '0' }, { productoId: 'p2', cantidad: '1' }] }, cat), /cantidad/);
  assert.match(validarCombo({ nombre: 'A', componentes: [{ productoId: 'zz', cantidad: '1' }, { productoId: 'p2', cantidad: '1' }] }, cat), /ya no está/);
  assert.match(validarCombo({ nombre: 'ámbar', componentes: comp(2) }, cat, [{ id: 'otro', nombre: 'AMBAR' }]), /Ya tienes/);   // sin tildes ni mayúsculas
  assert.equal(validarCombo({ id: 'otro', nombre: 'ámbar', componentes: comp(2) }, cat, [{ id: 'otro', nombre: 'AMBAR' }]), null);        // editarse a sí mismo no choca
  // guardado, edición y bloqueo de borrado de un producto que está en un combo
  const antes = app.store.combos.length, usaC1 = app.store.combosCon('c1').length;
  const k = app.store.guardarCombo({ nombre: 'Kit', seccion: 'Escolar', componentes: [{ productoId: 'c1', cantidad: '1,5' }, { productoId: 'c3', cantidad: '1' }] });
  assert.ok(app.store.secciones.includes('Escolar')); assert.equal(app.store.combosCon('c1').length, usaC1 + 1); assert.equal(app.store.combosCon('c5').length, 0);
  assert.equal(precioCombo(k, app.store.catalogo).texto, '337,50');
  app.store.borrarCombo(k.id); assert.equal(app.store.combos.length, antes);
});
test('combos: se expanden en líneas (cantidad × veces, 6 decimales) y se mapean al contrato de la app Dart', () => {
  const cat = [{ id: 'a', nombre: 'Agua', precio: '2,00', alicuota: 'G' }, { id: 'b', nombre: 'Pan', precio: '1,00', alicuota: 'E' }];
  const k = { id: 'k1', nombre: 'Desayuno', seccion: 'Comida', componentes: [{ productoId: 'a', cantidad: '1,5' }, { productoId: 'b', cantidad: '0,333333' }] };
  const l = expandir(k, cat, '3');
  assert.deepEqual(l.map(x => [x.descripcion, x.cantidad, x.precio, x.alicuota]), [['Agua', '4,5', '2,00', 'G'], ['Pan', '0,999999', '1,00', 'E']]);
  assert.deepEqual(comboContrato(k, ['Comida']), { id: 'k1', nombre: 'Desayuno', seccionId: 'sec-comida', componentes: [{ productoId: 'a', cantidad: 1.5 }, { productoId: 'b', cantidad: 0.333333 }] });
  assert.equal(precioCombo({ componentes: [{ productoId: 'a', cantidad: '1' }, { productoId: 'x', cantidad: '1' }] }, cat), null);
});

/* ---------- B6 · «Mi código para facturas» y «Con QR» ---------- */
import { codigoFactura, rifDeCodigo, rifConGuiones, RECHAZO_CODIGO, CODIGO_PROPIO } from '../src/lib/qr-factura.js';
import { leerCodigoFactura } from '../src/views/escaner.js';
test('código para facturas: mismo formato que la app Dart (SENIAT:RIF: + RIF sin guiones) y solo acepta RIF', () => {
  assert.equal(codigoFactura('j-50123456-7'), 'SENIAT:RIF:J501234567');
  assert.equal(rifDeCodigo('SENIAT:RIF:V123456789'), 'V123456789');
  assert.equal(rifDeCodigo('seniat:rif:j-00000002-2'), 'J000000022');   // el prefijo no distingue mayúsculas
  assert.equal(rifDeCodigo('J-00000002-2'), 'J000000022');              // RIF suelto
  assert.equal(rifDeCodigo('seniat://app/certificado?solicitud=1'), null);   // el QR del certificado no es un código para facturas
  assert.equal(rifDeCodigo('SENIAT:RIF:'), null); assert.equal(rifDeCodigo('hola'), null); assert.equal(rifDeCodigo(''), null); assert.equal(rifDeCodigo(null), null);
  assert.equal(rifConGuiones('J501234567'), 'J-50123456-7');
  assert.ok(qrMatriz(codigoFactura('J-50123456-7')).length >= 21);      // cabe en un QR
});
test('«Con QR»: lee el código de un cliente, rechaza lo ajeno y no deja facturarte a ti mismo', () => {
  const app = crearApp();   // el perfil de la demostración es J-50123456-7
  assert.deepEqual(leerCodigoFactura(app, 'SENIAT:RIF:J401234567'), { rif: 'J-40123456-7' });
  assert.deepEqual(leerCodigoFactura(app, 'V-12345678'), { rif: 'V-12345678' });
  assert.equal(leerCodigoFactura(app, 'https://ejemplo.com').error, RECHAZO_CODIGO);
  assert.equal(leerCodigoFactura(app, codigoFactura('J-50123456-7')).error, CODIGO_PROPIO);
  assert.equal(leerCodigoFactura(app, 'j50123456-7').error, CODIGO_PROPIO);
});

/* ---------- B7 · «Marcar entregada» con 15 s para deshacer ---------- */
test('despachos: marcar entregada con «Deshacer»; al confirmarse ya no se puede anular ni entregar otra vez', async () => {
  const app = crearApp(); app.despachos = crearDespachos(app, memoria());
  const d = app.despachos.listar().find(x => !x.entregadaEn && x.vigencia !== 'ANULADA'); assert.ok(d, 'el ejemplo trae un despacho sin entregar');
  const eventos = []; app.despachos.suscribir(e => eventos.push(e.tipo));
  assert.equal(app.despachos.entregaPendiente(), null);
  app.despachos.programarEntrega(d.id, 5000); assert.equal(app.despachos.entregaPendiente().id, d.id);
  assert.throws(() => app.despachos.programarEntrega(d.id, 5000), /ya hay una entrega en curso/i);
  assert.equal(app.despachos.obtener(d.id).entregadaEn, null);                                     // mientras corre sigue sin entregar
  assert.equal(app.despachos.deshacerEntrega(), true); assert.equal(app.despachos.entregaPendiente(), null);
  assert.equal(app.despachos.obtener(d.id).entregadaEn, null); assert.equal(app.despachos.deshacerEntrega(), false);
  app.despachos.programarEntrega(d.id, 20);                                                         // ahora sí: se confirma sola
  await new Promise(r => setTimeout(r, 80));
  assert.ok(app.despachos.obtener(d.id).entregadaEn); assert.equal(app.despachos.entregaPendiente(), null);
  assert.deepEqual(eventos, ['entrega-programada', 'entrega-deshecha', 'entrega-programada', 'entregado', 'entrega-confirmada']);
  assert.throws(() => app.despachos.programarEntrega(d.id, 20), /ya se entreg/i);                  // el ensayo lanza el mismo error que entregar
  assert.throws(() => app.despachos.programarAnulacion(d.id, 'x'), /entreg/i);                      // lo entregado no se anula
});

/* ---------- B8 · acceso con clave: captcha, recuperación y activación (simulados) ---------- */
import { crearCaptcha, captchaOk, codigoPorCorreo, faltasClaveCuenta, claveCuentaValida, correoValido, identificacionValida, enmascararCorreo } from '../src/lib/login-cuenta.js';
test('captcha: 5 caracteres sin confusiones, no distingue mayúsculas y no se acepta vacío', () => {
  let n = 0; const rand = () => ((n = (n * 7 + 3) % 97) + 0.5) / 97;
  const c = crearCaptcha(rand); assert.match(c.texto, /^[A-HJ-NP-Z2-9]{5}$/); assert.match(c.svg, /^<svg/);
  assert.equal([...c.svg.matchAll(/<text /g)].length, 5);
  assert.ok(captchaOk(c, c.texto)); assert.ok(captchaOk(c, ` ${c.texto.toLowerCase()} `));
  assert.ok(!captchaOk(c, '')); assert.ok(!captchaOk(c, c.texto.slice(1))); assert.ok(!captchaOk(null, 'ABCDE'));
  for (let i = 0; i < 200; i++) assert.ok(!/[O0I1]/.test(crearCaptcha().texto));
  assert.notEqual(crearCaptcha(Math.random).texto + crearCaptcha(Math.random).texto + crearCaptcha(Math.random).texto, c.texto);
});
test('clave nueva, correo, cédula/RIF y código por correo', () => {
  assert.deepEqual(faltasClaveCuenta('abc'), ['8 a 64 caracteres', 'una mayúscula', 'un número']);
  assert.ok(claveCuentaValida('Clave2026x')); assert.ok(!claveCuentaValida('clave2026x')); assert.ok(!claveCuentaValida('CLAVE2026X')); assert.ok(!claveCuentaValida('ClaveClave')); assert.ok(!claveCuentaValida('Ab1'.repeat(30)));
  assert.ok(correoValido('maria.perez@correo.com')); assert.ok(!correoValido('maria@')); assert.ok(!correoValido('maria perez@x.com'));
  assert.ok(identificacionValida('V-12345678')); assert.ok(identificacionValida('j-40123456-7')); assert.ok(identificacionValida('J401234567')); assert.ok(!identificacionValida('12345678')); assert.ok(!identificacionValida('X-123'));
  assert.equal(enmascararCorreo('maria.perez@correo.com'), 'ma*********@correo.com');
  assert.match(codigoPorCorreo(), /^\d{6}$/); assert.equal(codigoPorCorreo(() => 0), '000000'); assert.equal(codigoPorCorreo(() => 0.999999), '999999');
});

/* ---------- B9 · estado de cuenta: pago con planilla, conciliación y coherencia con cartelera y calendario ---------- */
import { crearCartelera, numeroPlanilla, DIAS_CONCILIACION } from '../src/lib/cartelera.js';
import { rangoPeriodo } from '../src/views/estado-cuenta.js';
import { pdfPlanilla } from '../src/lib/pdf-documentos.js';
test('pagar con planilla: sale de «Por pagar» y «Compromisos», queda «no conciliado» y se concilia a los 2 días; el calendario lo marca pagado', () => {
  const app = crearApp(); let reloj = Date.parse('2026-12-18T15:00:00Z'); app.hoy = () => new Date(reloj);
  app.cartelera = crearCartelera(app, memoria()); app.cartelera.reiniciar({ conDatos: true });
  const c0 = app.cartelera.obtener(), x = c0.porPagar[0]; assert.ok(x, 'hay algo por pagar');
  const comp0 = app.cartelera.estadoCuenta().compromisos.find(k => k.id === x.id); assert.ok(comp0);
  assert.equal(comp0.monto, x.montoEstimado);                                                       // la cartelera y el estado de cuenta muestran el mismo monto
  const plan = app.cartelera.planillaPara(x.id); assert.equal(plan.monto, x.montoEstimado); assert.match(plan.numero, /^PL-20261218-0001$/);
  assert.throws(() => app.cartelera.pagar(x.id, { banco: '' }), /banco/i); assert.throws(() => app.cartelera.pagar(x.id, { banco: 'Banco Imaginario' }), /banco/i);
  const r = app.cartelera.pagar(x.id, { banco: 'Banesco' });
  assert.equal(r.numero, 'PL-20261218-0001'); assert.match(r.referencia, /^\d{8}$/); assert.equal(r.fecha, '2026-12-18'); assert.equal(r.conciliaEl, '2026-12-20');
  assert.throws(() => app.cartelera.pagar(x.id, { banco: 'Banesco' }), /ya está pagada/i);
  assert.ok(!app.cartelera.obtener().porPagar.some(k => k.id === x.id)); assert.ok(app.cartelera.obtener().pagadas.some(k => k.id === x.id));
  assert.ok(!app.cartelera.estadoCuenta().compromisos.some(k => k.id === x.id));
  const t = app.cartelera.estadoCuenta().transacciones.find(k => k.id === x.id); assert.equal(t.conciliado, false); assert.equal(t.banco, 'Banesco'); assert.equal(t.planilla, r.numero);
  assert.equal(app.cartelera.calendario(2026).find(k => k.id === x.id).estado, 'PAGADA');
  reloj += DIAS_CONCILIACION * 864e5;                                                               // pasan 2 días: ya está conciliado
  assert.equal(app.cartelera.estadoCuenta().transacciones.find(k => k.id === x.id).conciliado, true);
  assert.equal(app.cartelera.pagoDe(x.id).banco, 'Banesco'); assert.equal(numeroPlanilla('2026-12-18', 12), 'PL-20261218-0012');
  const y = app.cartelera.obtener().porPagar[0]; if (y) assert.match(app.cartelera.planillaPara(y.id).numero, /-0002$/);   // el consecutivo avanza
  const t2 = new TextDecoder('latin1').decode(pdfPlanilla({ ...app.cartelera.pagoDe(x.id), numero: r.numero, vencimiento: x.fecha }, app.store.perfil));
  assert.ok(t2.startsWith('%PDF-1.4'));
});
test('estado de cuenta: períodos (mes, 3 meses, año, año anterior, rango de meses)', () => {
  const hoy = '2026-12-18';
  assert.deepEqual(rangoPeriodo({ per: 'todo' }, hoy), [null, null]);
  assert.deepEqual(rangoPeriodo({ per: 'mes' }, hoy), ['2026-12-01', '2026-12-31']);
  assert.deepEqual(rangoPeriodo({ per: '3m' }, hoy), ['2026-10-01', '2026-12-31']);
  assert.deepEqual(rangoPeriodo({ per: 'anio' }, hoy), ['2026-01-01', '2026-12-31']);
  assert.deepEqual(rangoPeriodo({ per: 'anterior' }, hoy), ['2025-01-01', '2025-12-31']);
  assert.deepEqual(rangoPeriodo({ per: 'rango', desde: '2026-02', hasta: '2026-02' }, hoy), ['2026-02-01', '2026-02-28']);
  assert.deepEqual(rangoPeriodo({ per: 'rango', desde: '', hasta: '2026-06' }, hoy), [null, '2026-06-30']);
  assert.deepEqual(rangoPeriodo({ per: '3m' }, '2026-01-10'), ['2025-11-01', '2026-01-31']);        // cruza el año
});

/* ---------- B10 · push simulado y suite de empresa ---------- */
import { crearPush, MAX_LOG } from '../src/lib/push.js';
import { datosEmpresa, sumaParticipacion } from '../src/lib/empresa-datos.js';
import empresaSuite, { esEmpresa } from '../src/views/empresa-suite.js';
test('push simulado: respeta el apagado general y las preferencias, guarda el registro y no pasa de 40', () => {
  const app = crearApp(), prefs = { vencimientos: true, despachos: false };
  app.cuenta = { pref: k => prefs[k] !== false }; app.push = crearPush(app, memoria());
  const vistos = []; app.push.suscribir(p => vistos.push(p.titulo));
  assert.ok(app.push.enviar({ categoria: 'vencimientos', titulo: 'IVA vence mañana' })); assert.deepEqual(vistos, ['IVA vence mañana']);
  assert.equal(app.push.enviar({ categoria: 'despachos', titulo: 'Entregado' }), null);                 // categoría desactivada en las preferencias
  assert.ok(app.push.enviar({ categoria: 'seguridad', titulo: 'Nuevo inicio de sesión' }));            // seguridad llega siempre
  app.push.setActiva(false); assert.equal(app.push.enviar({ categoria: 'seguridad', titulo: 'x' }), null); assert.equal(app.push.activa(), false);
  app.push.setActiva(true);
  for (let i = 0; i < 60; i++) app.push.enviar({ categoria: 'vencimientos', titulo: `n${i}` });
  assert.equal(app.push.historial().length, MAX_LOG); assert.equal(app.push.historial()[0].titulo, 'n59');
  assert.equal(new Set(app.push.historial().map(p => p.id)).size, MAX_LOG);                           // ids únicos
});
test('Mi empresa: datos estables por RIF, accionistas suman 100 %, solo para J/G', () => {
  const p = { rif: 'J-50123456-7', nombre: 'Comercial Demo, C.A.', domicilio: 'Caracas' };
  const a = datosEmpresa(p), b = datosEmpresa({ ...p });
  assert.deepEqual(a, b); assert.notDeepEqual(a.expediente.registro.tomo + a.accionistas[0].cedula, datosEmpresa({ ...p, rif: 'J-30456789-1' }).expediente.registro.tomo + datosEmpresa({ ...p, rif: 'J-30456789-1' }).accionistas[0].cedula);
  assert.equal(sumaParticipacion(a.accionistas), 100); assert.equal(a.expediente.forma, 'Compañía anónima'); assert.equal(a.sucursales.filter(s => s.principal).length, 1);
  assert.equal(a.sucursales[0].direccion, 'Caracas'); assert.match(a.accionistas[0].cedula, /^V-\d{8}$/);
  assert.ok(esEmpresa({ rif: 'G-20000001-0' })); assert.ok(!esEmpresa({ rif: 'V-12345678' }));
  const app = crearApp();
  for (const s of [undefined, 'expediente', 'sucursales', 'accionistas', 'actividad']) assert.match(empresaSuite.html(app, [s]), /Comercial Demo|Registro mercantil|Sede principal|Participación total|Actividad principal/);
  app.store.setPerfil({ rif: 'V-12345678', nombre: 'Pedro' }); assert.match(empresaSuite.html(app, []), /Solo para empresas/);
});
