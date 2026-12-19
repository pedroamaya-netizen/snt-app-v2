import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/lib/fiscal.js';
import { crearAlmacen } from '../src/lib/store.js';
import { crearDespachos, PIN_DEMO } from '../src/lib/despachos.js';
import * as FM from '../src/lib/despachos-form.js';
import { despachos as vLista, despachoDetalle as vDetalle, despachoNuevo as vNuevo } from '../src/views/despachos.js';

const memoria = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), _m: m }; };
let AHORA = new Date('2026-12-17T15:00:00Z');
const hoy = () => new Date(AHORA);
function mundo({ conDatos = true } = {}) {
  AHORA = new Date('2026-12-17T15:00:00Z');
  const store = crearAlmacen(memoria(), hoy);
  if (!conDatos) store.reiniciar({ conDatos: false });
  const app = { store, hoy, s: {}, toast() {}, ir() {}, render() {}, hoja() {}, cerrarHoja() {}, refrescarHoja() {} };
  const storage = memoria();
  app.despachos = crearDespachos(app, storage);
  return { app, store, d: app.despachos, storage };
}
const transporte = { tipoVehiculo: 'CAMIONETA', marca: 'Ford', placa: 'A12BC3D', conductorCedula: 'V-14567890', conductorNombre: 'José Rodríguez' };
const emisor = a => ({ nombre: a.store.perfil.nombre, domicilio: a.store.perfil.domicilio });
const venta = (app, extra = {}) => ({
  tipo: 'GUIA_DESPACHO', motivo: 'VENTA', emisor: emisor(app), conPrecios: true, destinatario: { rif: 'J-30456789-1', nombre: 'Cliente, C.A.' }, direccionDestino: 'Av. Principal, Caracas',
  transporte, lineas: [{ cantidad: 3, unidad: 'UND', descripcion: 'Silla', precioUnitario: 100, pesoUnitarioKg: 5 }], firmaDispositivo: 'app', ...extra,
});

test('datos de ejemplo: 4 a 5 despachos coherentes con las facturas demo y nunca más de lo facturado', () => {
  const { d, store } = mundo();
  const lista = d.listar();
  assert.ok(lista.length >= 4 && lista.length <= 5);
  assert.deepEqual(d.resumen(), { total: lista.length, pendientes: 1, vigentes: lista.length - 1 });
  for (const f of store.docs.filter(x => x.tipo === 'FACTURA')) {
    const e = d.pendientes(f.id);
    for (const l of e.lineas) assert.ok(l.entregado <= l.facturado && l.pendiente >= 0, `${f.id} línea ${l.linea}`);
  }
  const p = d.pendientes('fac-1');
  assert.deepEqual(p.lineas.map(l => [l.facturado, l.entregado, l.pendiente]), [[10, 6, 4], [5, 5, 0]]);
  assert.equal(p.estado, 'PARCIAL');
  assert.equal(d.pendientes('fac-3').estado, 'COMPLETA');
  assert.equal(d.pendientes('no-existe'), null);
  assert.ok(lista.some(x => x.vigencia === 'ANULADA') && lista.some(x => x.facturacion === 'NO_APLICA'));
});

test('sin datos: vacío; reiniciar con datos vuelve a sembrar; todo persiste en localStorage', () => {
  const { app, d, storage } = mundo({ conDatos: false });
  const w = crearDespachos(app, storage);
  assert.deepEqual(w.resumen(), { total: 0, pendientes: 0, vigentes: 0 });
  app.store.reiniciar({ conDatos: true }); d.reiniciar({ conDatos: true });
  assert.ok(d.listar().length >= 4);
  assert.equal(crearDespachos(app, storage).listar().length, d.listar().length);   // se recarga igual
  d.reiniciar({ conDatos: false });
  assert.equal(d.listar().length, 0);
});

test('emitir: filtros de lista, numeración por tipo, control en la serie única del emisor, sin leyendas de demostración', () => {
  const { app, d, store } = mundo({ conDatos: false });
  const a = d.emitir(venta(app)), b = d.emitir(venta(app, { tipo: 'ORDEN_ENTREGA' })), c = d.emitir(venta(app));
  assert.deepEqual([a.numero, b.numero, c.numero], ['000001', '000001', '000002']);
  assert.deepEqual([a.numeroControl, b.numeroControl, c.numeroControl], ['00-00000001', '00-00000002', '00-00000003']);
  const f = store.emitirFactura({ ...F.draftVacio(), receptor: { rif: 'J-30456789-1', nombre: 'X, C.A.', contribuyente: true }, items: [{ key: 1, descripcion: 'Silla', cantidad: '1', precio: '100,00', alicuota: 'G', regalo: false }] });
  assert.equal(f.numeroControl, '00-00000004');                         // la factura continúa la misma serie
  assert.equal(d.listar({ tipo: 'ORDEN_ENTREGA' }).length, 1);
  assert.equal(d.listar({ facturacion: 'PENDIENTE' }).length, 3);
  assert.equal(a.facturacion, 'PENDIENTE'); assert.equal(a.vigencia, 'EMITIDA');
  assert.ok(!a.leyendas.some(l => /demostraci/i.test(l)));
  assert.equal(d.resumen().pendientes, 3);
  assert.match(d.xml(a.id), /<DocumentoDespacho[\s\S]*<TipoVehiculo>CAMIONETA<\/TipoVehiculo>[\s\S]*<Placa>A12BC3D<\/Placa>/);
});

test('reglas del core en el formulario: peso obligatorio si la unidad no es de medida, venta con precio, motivo Otro, traslado sin precios', () => {
  const { app, d } = mundo({ conDatos: false });
  const sinPeso = venta(app, { lineas: [{ cantidad: 1, unidad: 'UND', descripcion: 'Silla', precioUnitario: 10 }] });
  assert.throws(() => d.emitir(sinPeso), /Indique el peso de la línea 1: la unidad UND no es de medida/);
  assert.doesNotThrow(() => d.emitir(venta(app, { lineas: [{ cantidad: 1, unidad: 'KG', descripcion: 'Harina', precioUnitario: 10 }] })));   // KG es de medida
  assert.throws(() => d.emitir(venta(app, { conPrecios: false })), /Una venta lleva el precio/);
  assert.throws(() => d.emitir(venta(app, { motivo: 'OTRO' })), /Describa el motivo/);
  assert.throws(() => d.emitir(venta(app, { motivo: 'TRASLADO_ALMACENES', conPrecios: true })), /no lleva precios/);
  const t = d.emitir(venta(app, { motivo: 'TRASLADO_ALMACENES', conPrecios: false, destinatario: undefined, lineas: [{ cantidad: 2, unidad: 'CAJA', descripcion: 'Resmas', pesoTotalKg: 30 }] }));
  assert.equal(t.facturacion, 'NO_APLICA'); assert.equal(t.destinatario.rif, app.store.perfil.rif);   // sin destinatario: eres tú mismo
  assert.throws(() => d.emitir(venta(app, { direccionDestino: '' })), /dirección de destino/);
  assert.throws(() => d.emitir(venta(app, { transporte: { ...transporte, contacto: '12ab' } })), /teléfono/);
  const lic = d.emitir(venta(app, { transporte: { ...transporte, tipoVehiculo: 'CAMION' } }));
  assert.equal(lic.transporte.licencia, '5TA');
});

test('desde una factura: precio copiado sin IVA, pendiente por línea, no pasa de lo facturado, destinatario es el cliente', () => {
  const { app, d } = mundo();
  const body = { tipo: 'ORDEN_ENTREGA', facturaId: 'fac-1', direccionDestino: 'Valencia', transporte, firmaDispositivo: 'app' };
  assert.throws(() => d.emitir({ ...body, lineas: [{ lineaFactura: 1, cantidad: 5, unidad: 'UND', pesoUnitarioKg: 2 }] }), /quedan 4 por entregar/);
  const r = d.emitir({ ...body, lineas: [{ lineaFactura: 1, cantidad: 4, unidad: 'UND', pesoUnitarioKg: 2 }] });
  assert.equal(r.destinatario.rif, 'J-40123456-7'); assert.equal(r.facturacion, 'FACTURADA'); assert.equal(r.lineas[0].precioUnitario, 25); assert.equal(r.lineas[0].descripcion, 'Resma de papel carta');
  assert.equal(d.pendientes('fac-1').estado, 'COMPLETA');
  assert.throws(() => d.emitir({ ...body, lineas: [{ lineaFactura: 1, cantidad: 1, unidad: 'UND', pesoUnitarioKg: 2 }] }), /quedan 0 por entregar/);
  assert.equal(d.facturasDisponibles().length, 5);
  assert.equal(d.facturasDisponibles()[0].id, 'fac-5');                  // la más reciente primero
  assert.equal(d.factura('fac-2').items[0].precio, 300);
});

test('firma: PIN de demostración, 5 fallos bloquean 15 min (la firma desde la app sigue disponible) y un PIN malo no gasta número', () => {
  const { app, d } = mundo({ conDatos: false });
  assert.throws(() => d.emitir(venta(app, { firmaDispositivo: undefined, pin: 'mal' })), e => e.codigo === 'PIN_INVALIDO' && /Le quedan 4 intentos/.test(e.message));
  assert.throws(() => d.emitir(venta(app, { firmaDispositivo: undefined })), /Le quedan 3 intentos/);
  assert.equal(d.listar().length, 0);                                   // nada se emitió ni se numeró
  for (let i = 0; i < 2; i++) assert.throws(() => d.emitir(venta(app, { firmaDispositivo: undefined, pin: 'mal' })));
  assert.throws(() => d.emitir(venta(app, { firmaDispositivo: undefined, pin: 'mal' })), e => e.codigo === 'PIN_BLOQUEADO' && /bloqueada hasta/.test(e.message) && !!e.campos.bloqueadoHasta);
  assert.ok(d.estadoFirma().bloqueadoHasta);
  assert.throws(() => d.emitir(venta(app, { firmaDispositivo: undefined, pin: PIN_DEMO })), e => e.codigo === 'PIN_BLOQUEADO');   // aun con el PIN bueno
  assert.equal(d.emitir(venta(app)).numero, '000001');                  // firma desde la app
  AHORA = new Date(AHORA.getTime() + 16 * 60e3);                        // pasan los 15 minutos
  const ok = d.emitir(venta(app, { firmaDispositivo: undefined, pin: PIN_DEMO }));
  assert.equal(ok.numero, '000002'); assert.equal(ok.firma.metodo, 'PIN');
  assert.equal(d.estadoFirma().intentosFallidos, 0);
});

test('la clave de idempotencia evita duplicar al tocar dos veces', () => {
  const { app, d } = mundo({ conDatos: false });
  const a = d.emitir(venta(app, { clave: 'k1' })), b = d.emitir(venta(app, { clave: 'k1' }));
  assert.equal(a.id, b.id); assert.equal(d.listar().length, 1);
});

test('anular: motivo obligatorio y ≤ 250, no se anula una venta facturada con factura vigente; si la factura se anula, vuelve a pendiente', () => {
  const { app, d, store } = mundo();
  const v = d.listar({ facturacion: 'PENDIENTE' })[0];
  assert.throws(() => d.anular(v.id, ''), /motivo de la anulación/);
  assert.throws(() => d.anular(v.id, 'x'.repeat(251)), e => e.campos?.motivo === 'hasta 250 caracteres');
  // la factura cita la venta y la vincula al emitirse
  const f = store.emitirFactura({ ...F.draftVacio(), receptor: { rif: 'J-40123456-7', nombre: 'Distribuidora Ávila, C.A.', contribuyente: true },
    items: [{ key: 1, descripcion: 'Resma de papel carta', cantidad: '20', precio: '25,00', alicuota: 'G', regalo: false }, { key: 2, descripcion: 'Libro técnico impreso', cantidad: '10', precio: '40,00', alicuota: 'E', regalo: false }] });
  const ref = d.citar({ despachoReferido: v.id, items: f.items });
  assert.equal(ref.id, v.id);
  assert.throws(() => d.citar({ despachoReferido: v.id, items: [{ descripcion: 'Otra cosa', cantidad: 1 }] }), /debe tener las mismas líneas/);
  assert.equal(d.alFacturar(v.id, f).facturacion, 'FACTURADA');
  assert.equal(d.obtener(v.id).factura.numero, f.numero);
  assert.equal(d.noSeAnula(v.id), 'DESPACHO_FACTURADO');
  assert.throws(() => d.anular(v.id, 'Ya no'), /ya está facturado con la factura/);
  assert.equal(d.resumen().pendientes, 0);
  store.emitirNotaCredito({ facturaId: f.id, caso: 'ANULACION', motivo: 'Ajuste', sel: {} });   // se anula la factura
  assert.equal(d.obtener(v.id).facturacion, 'PENDIENTE');               // el despacho vuelve a pendiente
  assert.equal(d.resumen().pendientes, 1);
  assert.equal(d.anular(v.id, 'Cliente canceló').vigencia, 'ANULADA');
  assert.throws(() => d.anular(v.id, 'otra vez'), /ya está anulado/);
  assert.throws(() => d.citar({ despachoReferido: v.id, items: f.items }), /no se puede facturar|anulado/);
});

test('anular con «Deshacer»: 15 s, el documento sigue vigente mientras corre y «Deshacer» lo cancela', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  try {
    const { d } = mundo();
    const id = d.listar({ facturacion: 'NO_APLICA' }).find(x => x.vigencia === 'EMITIDA').id, eventos = [];
    d.suscribir(e => eventos.push(e.tipo));
    assert.throws(() => d.programarAnulacion(id, ''), /motivo/);
    const p = d.programarAnulacion(id, 'Error de captura');
    assert.equal(p.ms, 15000);
    assert.throws(() => d.programarAnulacion(id, 'otra'), /ya hay una anulación en curso/i);
    mock.timers.tick(14000);
    assert.equal(d.obtener(id).vigencia, 'EMITIDA');                    // sigue vigente
    assert.ok(d.deshacerAnulacion());
    mock.timers.tick(5000);
    assert.equal(d.obtener(id).vigencia, 'EMITIDA'); assert.equal(d.anulacionPendiente(), null);
    d.programarAnulacion(id, 'Ahora sí');
    mock.timers.tick(15000);
    assert.equal(d.obtener(id).vigencia, 'ANULADA'); assert.equal(d.obtener(id).motivoAnulacion, 'Ahora sí');
    assert.deepEqual(eventos.filter(x => ['programada', 'deshecha', 'confirmada'].includes(x)), ['programada', 'deshecha', 'programada', 'confirmada']);
    // salir de la pantalla (pagehide) confirma de una vez
    const id2 = d.listar().find(x => x.vigencia === 'EMITIDA' && x.facturacion === 'NO_APLICA')?.id ?? d.listar().find(x => x.vigencia === 'EMITIDA' && !d.noSeAnula(x.id)).id;
    d.programarAnulacion(id2, 'Cierre'); d.confirmarAnulacion();
    assert.equal(d.obtener(id2).vigencia, 'ANULADA');
  } finally { mock.timers.reset(); }
});

test('«Consultar»: directorio demo local (clientes de las facturas y unas personas); no encontrado devuelve null', () => {
  const { d } = mundo();
  assert.equal(d.consultar('J-40123456-7').nombre, 'Distribuidora Ávila, C.A.');
  assert.equal(d.consultar('J401234567').nombre, 'Distribuidora Ávila, C.A.');
  assert.equal(d.consultar('V-14567890').nombre, 'José Rodríguez');
  assert.equal(d.consultar('V-12345678').nombre, 'María Pérez');         // la cédula coincide con el RIF sin dígito verificador
  assert.equal(d.consultar('V-1234'), null); assert.equal(d.consultar('J-99999999-9'), null);
});

test('el peso unitario se recuerda por descripción', () => {
  const { app, d } = mundo({ conDatos: false });
  d.emitir(venta(app, { lineas: [{ cantidad: 1, unidad: 'UND', descripcion: 'Taladro Ñandú', precioUnitario: 10, pesoUnitarioKg: 1.75 }] }));
  assert.equal(d.pesoRecordado('  taladro nandú '), 1.75);
  assert.equal(d.pesoRecordado('nada'), 0);
});

/* ---------- formulario (lógica pura) ---------- */
test('formulario: números con coma, pesos coherentes (unitario ↔ total) y RIF/cédula armados', () => {
  assert.equal(FM.parseNum('1.234,5'), 1234.5); assert.ok(Number.isNaN(FM.parseNum('abc')));
  let f = FM.filaCambia(FM.filaVacia(), 'cant', '4'); f = FM.filaCambia(f, 'pesoU', '2,5');
  assert.equal(f.pesoT, '10,00');
  f = FM.filaCambia(f, 'cant', '6'); assert.equal(f.pesoT, '15,00');
  f = FM.filaCambia(f, 'pesoT', '14,8');                                 // báscula: manda el total y la cantidad ya no lo recalcula
  assert.equal(f.pesoU, ''); f = FM.filaCambia(f, 'cant', '7'); assert.equal(f.pesoT, '14,8');
  assert.equal(FM.filaCambia(FM.filaVacia(), 'unidad', 'KG').pesoU, '1,00');
  assert.equal(FM.armarRif('J', '501234567'), 'J-50123456-7'); assert.equal(FM.armarRif('V', '12345678'), 'V-12345678'); assert.equal(FM.armarCedula('E', '81234567'), 'E-81234567');
});

function validarCon(app, mut, facturaId = null) {
  const st = FM.estadoInicial({ domicilio: app.store.perfil.domicilio });
  mut?.(st);
  const factura = facturaId ? app.despachos.factura(facturaId) : null;
  const info = factura ? app.despachos.pendientes(factura.id) : null;
  return FM.validar(st, { factura, pend: info && new Map(info.lineas.map(l => [l.linea, l])), emisor: app.store.perfil, ahoraIso: '2026-12-17T11:00:00-04:00' });
}
test('formulario: validación con los mensajes del core y cuerpo que emitir() acepta', () => {
  const { app, d } = mundo({ conDatos: false });
  const v0 = validarCon(app);
  for (const k of ['rif', 'nombre', 'direccion', 'tipoVehiculo', 'placa', 'conductorCedula', 'conductorNombre', 'f0']) assert.ok(v0.errs[k], k);
  assert.equal(FM.pasoDeError('rif'), 1); assert.equal(FM.pasoDeError('placa'), 2); assert.equal(FM.pasoDeError('items'), 3); assert.equal(FM.pasoDeError('wf0'), 3);
  assert.deepEqual(FM.faltan(v0.errs, 0), []);
  const v1 = validarCon(app, st => {
    Object.assign(st, { destTipo: 'J', destNum: '304567891', destNombre: 'Cliente, C.A.', direccion: 'Calle 1' });
    Object.assign(st.veh, { tipoVehiculo: 'VAN', placa: 'ab-123cd' }); Object.assign(st.cond, { tipo: 'V', num: '14567890', nombre: 'José', contacto: '04141234567' });
    st.libres = [{ ...FM.filaVacia(), descripcion: 'Silla', cant: '3', precio: '100', pesoU: '5' }];
  });
  assert.deepEqual(v1.errs, {});
  assert.equal(v1.modo, 'fijo'); assert.equal(v1.conPrecios, true); assert.equal(v1.totales.total, 300);
  assert.equal(v1.solicitud.transporte.placa, 'AB123CD'); assert.equal(v1.solicitud.destinatario.rif, 'J-30456789-1');
  const r = d.emitir({ ...v1.solicitud, firmaDispositivo: 'app' });      // el cuerpo armado es válido para el core
  assert.equal(r.transporte.licencia, '3RA'); assert.equal(r.totalReferencial, 300); assert.equal(r.pesoTotalKg, 15);
  // peso obligatorio, precio con 2 decimales, motivo Otro y traslado entre almacenes
  const v2 = validarCon(app, st => { st.libres = [{ ...FM.filaVacia(), descripcion: 'Silla', cant: '3', precio: '10,123' }]; st.motivo = 'OTRO'; st.conPrecios = true; });
  assert.ok(v2.errs.p0 && v2.errs.wf0 && v2.errs.motivo);
  const v3 = validarCon(app, st => { st.motivo = 'TRASLADO_ALMACENES'; });
  assert.equal(v3.errs.rif, undefined); assert.equal(v3.modo, 'oculto'); assert.equal(v3.conPrecios, false);
  assert.equal(validarCon(app, st => { st.libres = Array.from({ length: 501 }, () => FM.filaVacia()); }).errs.items, 'Un despacho admite hasta 500 líneas.');
});
test('formulario con factura: máximo lo pendiente por línea, vacía = no sale ahora', () => {
  const { app } = mundo();
  const v = validarCon(app, st => { st.facturaId = 'fac-1'; st.direccion = 'Valencia'; st.entregas = { 1: { ...FM.filaVacia(), cant: '5', pesoU: '2' } }; }, 'fac-1');
  assert.match(v.errs.l1, /Pasa de lo pendiente por despachar \(4\)/);
  const ok = validarCon(app, st => { st.facturaId = 'fac-1'; st.entregas = { 1: { ...FM.filaVacia(), cant: '4', pesoU: '2' }, 2: FM.filaVacia() }; }, 'fac-1');
  assert.equal(ok.errs.l1, undefined); assert.equal(ok.lineas.length, 1); assert.equal(ok.modo, 'copiado'); assert.equal(ok.lineas[0].precioUnitario, 25);
  const nada = validarCon(app, st => { st.facturaId = 'fac-3'; }, 'fac-3');
  assert.equal(nada.sinPendiente, true);                                  // la guía sembrada ya despachó todo lo de fac-3
  assert.match(nada.errs.items, /no tiene mercancía pendiente/);
});

/* ---------- pantallas (HTML) ---------- */
const sinBasura = h => { assert.ok(!/undefined|NaN|\[object/.test(h), 'el HTML no debe contener undefined, NaN ni [object]'); return h; };
test('pantallas: lista, detalle y los 5 pasos del formulario se pintan completos', () => {
  const { app, d } = mundo();
  const lista = sinBasura(vLista.html(app));
  assert.match(lista, /5 despachos/); assert.match(lista, /1 documento pendiente por facturar/); assert.match(lista, /Nuevo despacho/);
  const id = d.listar()[0].id;
  const det = sinBasura(vDetalle.html(app, [id]));
  for (const t of ['Emisor', 'Destinatario', 'Vehículo', 'Conductor', 'Ítems trasladados', 'Hora de emisión', 'Fecha de emisión', 'Nº de control', 'Este documento no da derecho a crédito fiscal. Emitido conforme a las Providencias Administrativas SNAT/2011/00071 y SNAT/2024/000102.', 'Descargar XML', 'Imprimir', 'Compartir', 'Seguimiento']) assert.ok(det.includes(t), t);
  assert.ok(det.indexOf('Vehículo') < det.indexOf('Ítems trasladados'));   // el traslado va antes del detalle de ítems
  assert.ok(det.indexOf('>Emisor<') < det.indexOf('>Destinatario<'));
  assert.ok(!/borrador|cerrar sin factura|demostraci/i.test(det + lista));
  assert.match(det, /Marcar entregada/);   // pedido del 18/12: se marca entregada con 15 s para deshacer (antes no existía)
  assert.match(vDetalle.html(app, ['no-hay']), /No se encontró/);
  const st = () => app.s.dpn;
  for (let paso = 0; paso < 5; paso++) {
    app.s.dpn ??= FM.estadoInicial({ domicilio: app.store.perfil.domicilio });
    Object.assign(st(), { paso, destNum: '304567891', destNombre: 'Cliente', direccion: 'Calle 1', libres: [{ ...FM.filaVacia(), descripcion: 'Silla', cant: '2', precio: '10', pesoU: '3' }] });
    const h = sinBasura(vNuevo.html(app));
    const cab = vNuevo.paso(app); assert.equal(cab.eyebrow, `Paso ${paso + 1} de 5`); assert.equal(cab.n, paso + 1); assert.equal(cab.total, 5); assert.match(h, /class="paso-h"/);
  }
  assert.match(vNuevo.html(app), /Firmar y emitir/);
});

test('pantallas: factura elegida, motivo Otro, traslado entre almacenes y detalle con período cerrado', () => {
  const { app, d } = mundo();
  app.s.dpnInicio = { facturaId: 'fac-1' };
  let h = sinBasura(vNuevo.html(app));
  assert.match(h, /Factura Nº <span class="nro">00000001/); assert.ok(!h.includes('Motivo del traslado'));
  app.s.dpn.paso = 3; h = sinBasura(vNuevo.html(app));
  assert.match(h, /Pendiente <b class="num">4/); assert.match(h, /Despachar todo lo pendiente/);
  app.s.dpn = null; app.s.dpn = FM.estadoInicial({ domicilio: 'X' }); Object.assign(app.s.dpn, { motivo: 'OTRO', paso: 0 });
  assert.ok(sinBasura(vNuevo.html(app)).includes('Describe el motivo'));
  Object.assign(app.s.dpn, { motivo: 'TRASLADO_ALMACENES', paso: 3 });
  assert.ok(vNuevo.html(app).includes('no lleva precios'));
  // mes cerrado: la alerta aparece al facturar
  const pendiente = d.listar({ facturacion: 'PENDIENTE' })[0];
  AHORA = new Date('2027-01-05T15:00:00Z');
  const det = sinBasura(vDetalle.html(app, [pendiente.id]));
  assert.match(det, /un mes ya cerrado/); assert.match(det, /Entiendo el riesgo/); assert.match(det, /data-act="facturar" disabled/);
});

test('datos extremos: razón social de 70 caracteres, dirección de 250, URL sin espacios, 1 solo despacho, 100 líneas, montos enormes', () => {
  const { app, d } = mundo({ conDatos: false });
  const largo = 'Corporación Internacional de Distribución y Comercialización de Productos Varios, C.A.'.slice(0, 80);
  const dir = 'Av. '.padEnd(250, 'x'), url = 'https://ejemplo.com/' + 'a'.repeat(120);
  const lineas = Array.from({ length: 100 }, (_, i) => ({ cantidad: 1234567.891 + i, unidad: 'UND', descripcion: `Ítem ${i + 1} ${url}`, precioUnitario: 99999999.99, pesoUnitarioKg: 1234.5 }));
  const r = d.emitir(venta(app, { destinatario: { rif: 'J-30456789-1', nombre: largo }, direccionDestino: dir, lineas }));
  assert.equal(r.lineas.length, 100);
  let h = sinBasura(vLista.html(app));
  assert.match(h, /1 despacho(?!s)/); assert.ok(!/1 despachos/.test(h));
  h = sinBasura(vDetalle.html(app, [r.id]));
  assert.ok(h.includes(largo) && h.includes(dir) && h.includes(url));
  assert.equal((h.match(/class="dp-q"/g) ?? []).length, 100);
  assert.match(h, /Bs\. \d{1,3}(\.\d{3})+,\d{2}/);                       // el monto no se trunca: «Bs. 12.345.678.901,23»
  // 0 despachos
  d.reiniciar({ conDatos: false });
  h = sinBasura(vLista.html(app));
  assert.match(h, /Todavía no has emitido/); assert.ok(!h.includes('type="search"'));
  // plurales
  assert.match(sinBasura(vLista.html(app)), /Nuevo despacho/);
});
