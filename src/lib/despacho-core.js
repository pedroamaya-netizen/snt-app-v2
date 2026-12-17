// COPIA de snt-web (prototype/dispatch/dispatch-core.mjs) generada por scripts/generar-despacho.mjs. No editar a mano.
// Reglas de negocio de las Órdenes de Entrega y Guías de Despacho: FLUJO ÚNICO, alineado con el contrato del core-facturador
// (rama feature/fe_despacho-flujo-unico) tal como lo simula la demo local de Guillermo (demo-oe-gd-local.zip, 15/12/2026).
// Base normativa (sin verificar contra la Gaceta): Providencia SNAT/2011/0071, arts. 13, 22 y 23.
//
// UN SOLO ARCHIVO, DOS USOS (no duplicar la lógica):
//   · mock/dispatch.mjs lo importa (servidor de demostración, `node server.mjs --demo`).
//   · prototype/build-overrides.mjs lo inserta en el chunk del navegador quitando la palabra `export`
//     (respaldo local cuando el backend no tiene /api/invoicing/dispatches).
// Por eso: sin imports, sin acceso a red ni a disco. Todo lo externo llega en `ctx`:
//   ctx.getFactura(id)      → factura emitida (con items[{linea,descripcion,cantidad,precio,alicuota}]) o null
//   ctx.emisorDe()          → { rif, nombre, domicilio } por defecto (si el cuerpo no trae `emisor`)
//   ctx.firmante            → nombre de quien firma
//   ctx.ahora               → fecha ISO de la operación
//   ctx.nuevoId(tipo)       → id del documento
//   ctx.siguienteControl()  → número de control («00-00000301»)
//   ctx.leyendas            → leyendas fijas del documento (p. ej. «documento de demostración»)
//
// Modelo (tres datos independientes, como el core; el estado de antes se deriva):
//   vigencia    EMITIDA | ANULADA
//   facturacion PENDIENTE (venta por facturar) | FACTURADA | NO_APLICA (traslado sin venta)
//   entregadaEn fecha en que se marcó entregada (null mientras viaja)
// Sin borradores ni «cerrar sin factura».

export const DPC_ETQ = { ORDEN_ENTREGA: 'Orden de entrega', GUIA_DESPACHO: 'Guía de despacho' };
export const DPC_MOTIVOS = {
  VENTA: 'Venta', CONSIGNACION: 'Consignación', TRASLADO_ALMACENES: 'Traslado entre almacenes',
  REPARACION: 'Reparación', DEVOLUCION: 'Devolución', OTRO: 'Otro',
};
export const DPC_UNIDADES = ['UND', 'CAJA', 'BULTO', 'PAQ', 'DOC', 'PAR', 'KG', 'TON', 'LT', 'M3'];
// Unidades que ya son de peso o volumen: las demás (UND, CAJA, BULTO…) exigen declarar el peso.
export const DPC_UNIDADES_MEDIDA = ['KG', 'TON', 'LT', 'M3'];
// Tipos de vehículo y grado de licencia que exige cada uno. Regla recibida el 16/12/2026 (Ley de Transporte Terrestre, art. 67 y su Reglamento;
// CITA SIN VERIFICAR contra la Gaceta): 2.º grado motos; 3.er grado carros, camionetas y vans de uso particular y carga hasta 2.500 kg de peso bruto;
// 4.º grado carga entre 2.500 y 6.000 kg; 5.º grado carga de más de 6.000 kg. Confirmar con Teo / Tributario.
export const DPC_TIPOS_VEHICULO = [
  { valor: 'MOTO', etiqueta: 'Moto', licencia: '2DA' },
  { valor: 'AUTOMOVIL', etiqueta: 'Automóvil', licencia: '3RA' },
  { valor: 'CAMIONETA', etiqueta: 'Camioneta / pick-up (hasta 2.500 kg)', licencia: '3RA' },
  { valor: 'VAN', etiqueta: 'Van / furgoneta (hasta 2.500 kg)', licencia: '3RA' },
  { valor: 'CAMION_LIGERO', etiqueta: 'Camión ligero (2.500 a 6.000 kg)', licencia: '4TA' },
  { valor: 'CAMION', etiqueta: 'Camión pesado (más de 6.000 kg)', licencia: '5TA' },
  { valor: 'GANDOLA', etiqueta: 'Gandola / tractocamión', licencia: '5TA' },
];
export const dpcLicencia = tipo => DPC_TIPOS_VEHICULO.find(t => t.valor === tipo)?.licencia ?? null;
export const DPC_AYUDA_OTRO = 'Si regalas la mercancía (muestras gratuitas), no uses este documento: es un retiro con IVA. Llevarla a una feria y traerla de vuelta sí se ampara aquí.';

const TASAS = { G: 0.16, R: 0.08, A: 0.31, E: 0 };
const r2 = x => Math.round((Number(x) + Number.EPSILON) * 100) / 100;
const r3 = x => Math.round((Number(x) + Number.EPSILON) * 1000) / 1000;
const decimales = v => { const s = String(v); const i = s.indexOf('.'); return i < 0 ? 0 : s.length - i - 1; };
const vacio = v => v === undefined || v === null || String(v).trim() === '';
const texto = v => (vacio(v) ? null : String(v).trim().replace(/\s+/g, ' '));
// Como el core: la dirección, la unidad y la descripción no admiten saltos de línea ni tabuladores; el RIF, el formato de la lista de facturación.
const textoMalo = v => /[\u0000-\u001f\u007f-\u009f]/.test(String(v ?? ''));   // como Character.isISOControl: saltos de línea, tabuladores y demás caracteres de control
const DPC_MAX_TEXTO = 250;
const largoMalo = (v, max = DPC_MAX_TEXTO) => String(v ?? '').trim().length > max;
// Como el core: la unidad se guarda sin espacios y en mayúsculas (« caja » → CAJA).
const unidadDe = v => (vacio(v) ? v : String(v).replace(/\s+/g, '').toUpperCase());
const RIF_RE = /^[VEJGPC]-?\d{6,9}-?\d$/;
export const DPC_MAX_LINEAS = 500;
const num = v => (v === null || v === undefined || v === '' ? null : Number(v));

export const dpcFalla = (status, detail, codigo, campos) => Object.assign(new Error(detail), { status, codigo: codigo ?? null, campos: campos ?? null });
const regla = (codigo, detail, campos) => dpcFalla(422, detail, codigo, campos);
const conflicto = (codigo, detail) => dpcFalla(409, detail, codigo);
export const dpcRef = f => ({ id: f.id, numero: f.numero, numeroControl: f.numeroControl, fechaEmision: f.fechaEmision });
const refCita = d => ({ id: d.id, numero: d.numero, numeroControl: d.numeroControl, fechaEmision: d.fechaEmision, tipo: d.tipo });
const hoyCaracas = iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Caracas' });

// Hora de Caracas (UTC-4, sin horario de verano) en ISO con desfase, como la devuelve el core: 2026-12-15T19:02:13-04:00.
export const dpcCaracasIso = d => new Date(new Date(d).getTime() - 4 * 3600e3).toISOString().replace(/\.\d{3}Z$/, '-04:00');

/* ---------- firma con PIN (como el core: 5 intentos y bloqueo de 15 min) ---------- */
// `cert` = { serie, titular, pin, intentosFallidos, bloqueadoHasta } y lo aporta `ctx.certificado` (solo el servidor de demostración;
// el respaldo del navegador no lo trae y firma siempre con `firmaDispositivo`). Un PIN incorrecto no consume número de documento.
export const DPC_PIN_MAX_INTENTOS = 5;
export const DPC_PIN_BLOQUEO_MS = 15 * 60e3;
export function dpcVerificarPin(cert, pin, ahoraIso) {
  const ahora = new Date(ahoraIso).getTime();
  const bloqueado = () => cert.bloqueadoHasta && new Date(cert.bloqueadoHasta).getTime() > ahora;
  if (bloqueado()) throw dpcFalla(423, `La firma está bloqueada por intentos fallidos hasta ${cert.bloqueadoHasta}.`, 'PIN_BLOQUEADO', { bloqueadoHasta: cert.bloqueadoHasta });
  if (typeof pin === 'string' && pin.length > 0 && pin.length <= 64 && pin === cert.pin) { cert.intentosFallidos = 0; cert.bloqueadoHasta = null; return; }
  cert.intentosFallidos += 1;
  if (cert.intentosFallidos >= DPC_PIN_MAX_INTENTOS) {
    cert.intentosFallidos = 0;
    cert.bloqueadoHasta = dpcCaracasIso(ahora + DPC_PIN_BLOQUEO_MS);
    throw dpcFalla(423, `Demasiados intentos fallidos. La firma queda bloqueada hasta ${cert.bloqueadoHasta}.`, 'PIN_BLOQUEADO', { bloqueadoHasta: cert.bloqueadoHasta });
  }
  const quedan = DPC_PIN_MAX_INTENTOS - cert.intentosFallidos;
  throw regla('PIN_INVALIDO', `El PIN no es correcto. Le ${quedan === 1 ? 'queda 1 intento' : `quedan ${quedan} intentos`}.`, { intentosRestantes: quedan });
}

/* ---------- reglas que también usa la pantalla ---------- */
// Cómo se trata el precio según el origen: copiado (de la factura, no se edita), fijo (venta: obligatorio),
// oculto (traslado entre almacenes: no lleva precios) o libre (los demás motivos: opcional).
export function dpcModoPrecio(motivo, conFactura) {
  if (conFactura) return 'copiado';
  if (motivo === 'VENTA') return 'fijo';
  if (motivo === 'TRASLADO_ALMACENES') return 'oculto';
  return 'libre';
}
export const dpcPesoRequerido = unidad => !DPC_UNIDADES_MEDIDA.includes(String(unidad ?? '').trim().toUpperCase().replace(/\s/g, ''));
// Precio unitario neto, sin IVA, de una línea de factura (lo que se copia al despacho).
export function dpcPrecioNeto(fac, it) {
  // Como el core: neto tras el descuento del ítem, sin IVA, por unidad y a 2 decimales.
  const tasa = TASAS[it.alicuota] ?? 0;
  let neto = r2(it.cantidad * it.precio) - (Number(it.descuento) || 0);
  if (fac.preciosIncluyenIva && tasa > 0) neto = neto / (1 + tasa);
  return r2(neto / it.cantidad);
}
// Peso de la línea: el total escrito a mano manda; si no, cantidad × peso unitario.
export function dpcPesoLinea(it) {
  if (it.pesoKg != null) return it.pesoKg;
  const t = num(it.pesoTotalKg);
  if (t !== null && t > 0) return r3(t);
  const u = num(it.pesoUnitarioKg);
  return u !== null && u > 0 ? r3(u * (Number(it.cantidad) || 0)) : 0;
}
export const dpcSubtotal = it => (num(it.precioUnitario) ? r2((Number(it.cantidad) || 0) * Number(it.precioUnitario)) : 0);
export function dpcTotales(doc) {
  const ls = doc.lineas ?? [];
  return {
    unidades: r3(ls.reduce((s, it) => s + (Number(it.cantidad) || 0), 0)),
    pesoKg: r3(ls.reduce((s, it) => s + dpcPesoLinea(it), 0)),
    total: doc.conPrecios ? r2(ls.reduce((s, it) => s + dpcSubtotal(it), 0)) : null,
  };
}
// El estado de antes (compatibilidad), derivado de los tres datos.
export const dpcEstado = d => (d.vigencia === 'ANULADA' ? 'ANULADA' : d.entregadaEn ? 'ENTREGADA' : d.facturacion === 'PENDIENTE' ? 'PENDIENTE_FACTURAR' : 'FACTURADA');
export const dpcFacturaVigente = (d, ctx) => !!d.factura && ctx.getFactura(d.factura.id)?.estado !== 'ANULADO';
// ¿Se puede facturar desde este documento? (venta pendiente y vigente; la consignación no se factura desde aquí)
export const dpcPuedeFacturar = d => d.vigencia !== 'ANULADA' && d.facturacion === 'PENDIENTE' && d.motivo !== 'CONSIGNACION';
export const dpcPuedeEntregar = d => d.vigencia !== 'ANULADA' && !d.entregadaEn;
// ¿Por qué no se anula? (null = se puede): ya anulado, ya entregado o venta facturada después con su factura vigente.
export function dpcNoSeAnula(d, ctx) {
  if (d.vigencia === 'ANULADA') return 'DESPACHO_ANULADO';
  if (d.entregadaEn) return 'DESPACHO_ENTREGADO';
  if (!d.origenFactura && d.facturacion === 'FACTURADA' && dpcFacturaVigente(d, ctx)) return 'DESPACHO_FACTURADO';
  return null;
}
// La factura debe emitirse en el período en que salió la mercancía: ¿ya pasó ese mes?
export const dpcPeriodoCerrado = (d, ahoraIso) => hoyCaracas(d.fechaEmision).slice(0, 7) < hoyCaracas(ahoraIso ?? new Date().toISOString()).slice(0, 7);
export const dpcTitulo = d => `${DPC_ETQ[d.tipo]} Nº ${d.numero}`;

/* ---------- entregas de una factura ---------- */
// Lo entregado por línea de una factura: suma las órdenes y guías vigentes que nacieron de ella (más las citadas 1:1).
export function dpcEntregado(store, facturaId) {
  const m = new Map();
  for (const d of store) {
    if (d.vigencia === 'ANULADA') continue;
    if (d.origenFactura === facturaId) for (const l of d.lineas) m.set(l.lineaFactura, r3((m.get(l.lineaFactura) ?? 0) + l.cantidad));
    else if (!d.origenFactura && d.factura?.id === facturaId) d.lineas.forEach((l, i) => m.set(i + 1, r3((m.get(i + 1) ?? 0) + l.cantidad)));
  }
  return m;
}
// Pendiente por entregar de cada línea de la factura (la usa la pantalla con la lista que devuelve la API).
export function dpcPendientes(factura, store) {
  const ya = dpcEntregado(store, factura.id);
  return new Map((factura.items ?? []).map(it => {
    const e = r3(ya.get(it.linea) ?? 0);
    return [it.linea, { facturado: it.cantidad, entregado: e, pendiente: r3(Math.max(0, it.cantidad - e)) }];
  }));
}
function entregasDeFactura(store, ctx, id) {
  const fac = ctx.getFactura(id);
  if (!fac || fac.tipo !== 'FACTURA') throw dpcFalla(404, 'La factura no existe.', 'NO_ENCONTRADO');
  const pend = dpcPendientes(fac, store);
  const lineas = (fac.items ?? []).map(it => ({ linea: it.linea, descripcion: it.descripcion, ...pend.get(it.linea) }));
  const ordenes = store.filter(d => d.origenFactura === id || d.factura?.id === id).sort((a, b) => Date.parse(b.fechaEmision) - Date.parse(a.fechaEmision)).map(dpcVista);
  const totalE = lineas.reduce((s, l) => s + l.entregado, 0);
  const estado = totalE === 0 ? 'SIN_ENTREGAS' : lineas.every(l => l.pendiente === 0) ? 'COMPLETA' : 'PARCIAL';
  return { facturaId: fac.id, numero: fac.numero, numeroControl: fac.numeroControl, estado, lineas, ordenes };
}

/* ---------- la respuesta tal como la devuelve el core ---------- */
export function dpcVista(d) {
  const conPeso = d.lineas.some(l => l.pesoKg !== null);
  return {
    ...d, estado: dpcEstado(d),
    totalReferencial: d.conPrecios ? r2(d.lineas.reduce((s, l) => s + (l.subtotal ?? 0), 0)) : null,
    pesoTotalKg: conPeso ? r3(d.lineas.reduce((s, l) => s + (l.pesoKg ?? 0), 0)) : null,
  };
}

/* ---------- validación y armado ---------- */
function pesoDe(l, campos, i) {
  const unit = l.pesoUnitarioKg ?? null, total = l.pesoTotalKg ?? null;
  for (const [k, v] of [['pesoUnitarioKg', vacio(unit) ? null : unit], ['pesoTotalKg', vacio(total) ? null : total]]) {
    if (v !== null && !(Number(v) > 0 && decimales(v) <= 3)) campos[`lineas[${i}].${k}`] = 'debe ser mayor que 0, con hasta 3 decimales';
  }
  return { pesoUnitarioKg: vacio(unit) ? null : Number(unit), pesoTotalKg: vacio(total) ? null : Number(total) };
}

function armar(store, ctx, body) {
  const tipo = body?.tipo;
  if (!DPC_ETQ[tipo]) throw regla('TIPO_DESPACHO_REQUERIDO', 'Indique si es una orden de entrega o una guía de despacho.');
  const tr = body.transporte ?? {};
  if (vacio(tr.placa) || vacio(tr.conductorCedula) || vacio(tr.conductorNombre)) throw regla('TRANSPORTE_REQUERIDO', 'Indique la placa del vehículo y la cédula y el nombre del conductor.');
  if (!vacio(tr.tipoVehiculo) && !dpcLicencia(tr.tipoVehiculo)) throw regla('TIPO_VEHICULO_INVALIDO', 'El tipo de vehículo no es válido.');
  if (!vacio(tr.contacto) && !/^\d{7,15}$/.test(String(tr.contacto).replace(/[\s-]/g, ''))) throw regla('CONTACTO_INVALIDO', 'El contacto es un número de teléfono (solo dígitos).');
  if (vacio(body.direccionDestino)) throw regla('DIRECCION_DESTINO_REQUERIDA', 'Indique la dirección de destino.');
  if (body.fechaTraslado && body.fechaTraslado < hoyCaracas(ctx.ahora)) throw regla('FECHA_TRASLADO_INVALIDA', 'La fecha del traslado no puede ser anterior a hoy.');
  if (!Array.isArray(body.lineas) || body.lineas.length === 0) throw regla('SIN_LINEAS', 'El despacho debe tener al menos una línea.');
  if (body.lineas.length > DPC_MAX_LINEAS) throw dpcFalla(400, 'Revise los campos indicados.', 'SOLICITUD_INVALIDA', { lineas: `hasta ${DPC_MAX_LINEAS} líneas` });
  const noAdmite = campo => regla('DESPACHO_TEXTO_INVALIDO', `El campo ${campo} no admite saltos de línea ni caracteres de control.`);
  const muyLargo = (campo, max = DPC_MAX_TEXTO) => regla('DESPACHO_TEXTO_INVALIDO', `El campo ${campo} admite como máximo ${max} caracteres.`);
  if (textoMalo(body.direccionDestino)) throw noAdmite('direccionDestino');
  if (largoMalo(body.direccionDestino)) throw muyLargo('direccionDestino');
  if (textoMalo(body.motivoDescripcion)) throw noAdmite('motivoDescripcion');
  if (largoMalo(body.motivoDescripcion)) throw muyLargo('motivoDescripcion');
  body = { ...body, lineas: body.lineas.map(l => ({ ...l, unidad: unidadDe(l?.unidad) })) };
  body.lineas.forEach((l, i) => {
    if (textoMalo(l.unidad)) throw noAdmite('lineas.unidad');
    if (!body.facturaId && textoMalo(l.descripcion)) throw noAdmite('lineas.descripcion');
    if (!body.facturaId && largoMalo(l.descripcion)) throw muyLargo('lineas.descripcion');
  });

  let fac = null, motivo = body.motivo ?? null, emisor, destinatario, conPrecios = false, lineas;
  const campos = {};
  if (body.facturaId) {
    fac = ctx.getFactura(body.facturaId);
    if (!fac) throw dpcFalla(404, 'La factura no existe.', 'NO_ENCONTRADO');
    if (fac.tipo !== 'FACTURA') throw regla('REFERENCIA_NO_ES_FACTURA', 'El documento indicado no es una factura.');
    if (fac.estado === 'ANULADO') throw regla('FACTURA_ANULADA', `La factura Nº ${fac.numero} está anulada con una nota de crédito: no ampara despachos.`);
    if (motivo && motivo !== 'VENTA') throw regla('MOTIVO_DESPACHO_INVALIDO', 'El despacho de una factura es siempre una venta.');
    motivo = 'VENTA';
    emisor = { rif: fac.emisor.rif, nombre: fac.emisor.nombre, domicilio: fac.emisor.domicilio ?? null };
    destinatario = { rif: fac.receptor.rif, nombre: fac.receptor.nombre };
    conPrecios = true;
    const ya = dpcEntregado(store, fac.id), vistas = new Set();
    lineas = body.lineas.map((l, i) => {
      if (vacio(l.lineaFactura)) throw regla('LINEA_FACTURA_REQUERIDA', `La línea ${i + 1} debe indicar la línea de la factura que entrega.`);
      const it = fac.items.find(x => x.linea === Number(l.lineaFactura));
      if (!it) throw regla('LINEA_FACTURA_INEXISTENTE', `La factura no tiene la línea ${l.lineaFactura}.`);
      if (vistas.has(it.linea)) throw regla('LINEA_FACTURA_REPETIDA', `La línea ${it.linea} de la factura está repetida.`);
      vistas.add(it.linea);
      const cantidad = Number(l.cantidad);
      if (!(cantidad > 0) || decimales(l.cantidad) > 6) throw regla('CANTIDAD_INVALIDA', `La cantidad de la línea ${i + 1} debe ser mayor que 0.`);
      const pendiente = r3(it.cantidad - (ya.get(it.linea) ?? 0));
      if (cantidad > pendiente) throw regla('ENTREGA_EXCEDE_PENDIENTE', `De «${it.descripcion}» quedan ${pendiente} por entregar.`);
      if (!DPC_UNIDADES.includes(l.unidad)) throw regla('UNIDAD_INVALIDA', `La unidad de la línea ${i + 1} no es de la lista.`);
      return { linea: i + 1, lineaFactura: it.linea, cantidad, unidad: l.unidad, descripcion: it.descripcion, precioUnitario: dpcPrecioNeto(fac, it), ...pesoDe(l, campos, i) };
    });
  } else {
    if (!DPC_MOTIVOS[motivo]) throw regla(motivo ? 'MOTIVO_DESPACHO_INVALIDO' : 'MOTIVO_DESPACHO_REQUERIDO', 'Indique el motivo del traslado.');
    if (motivo === 'OTRO' && vacio(body.motivoDescripcion)) throw regla('MOTIVO_DESCRIPCION_REQUERIDA', 'Describa el motivo del traslado.');
    // Como el core: nombre y domicilio fiscal del emisor los manda el cliente (salen de su RIF); no se rellenan por defecto.
    const yo = ctx.emisorDe();
    if (vacio(body.emisor?.nombre)) throw regla('EMISOR_REQUERIDO', 'Indique el nombre del emisor.');
    if (vacio(body.emisor?.domicilio)) throw regla('DOMICILIO_EMISOR_REQUERIDO', 'Indique el domicilio fiscal del emisor.');
    emisor = { rif: yo?.rif ?? '', nombre: texto(body.emisor.nombre), domicilio: texto(body.emisor.domicilio) };
    if (motivo === 'TRASLADO_ALMACENES' && vacio(body.destinatario?.rif)) destinatario = { rif: emisor.rif, nombre: emisor.nombre };
    else if (vacio(body.destinatario?.rif) || vacio(body.destinatario?.nombre)) throw regla('DESTINATARIO_REQUERIDO', 'Indique el RIF y el nombre del destinatario.');
    else {
      const rif = texto(body.destinatario.rif).toUpperCase();
      if (!RIF_RE.test(rif)) throw regla('RIF_INVALIDO', `El RIF "${rif}" no tiene un formato válido.`);
      destinatario = { rif, nombre: texto(body.destinatario.nombre) };
    }
    conPrecios = body.conPrecios === true;
    if (motivo === 'VENTA' && !conPrecios) throw regla('PRECIO_REQUERIDO', 'Una venta lleva el precio de cada línea.');
    if (motivo === 'TRASLADO_ALMACENES' && conPrecios) throw regla('PRECIO_NO_APLICA', 'El traslado entre almacenes no lleva precios.');
    const conPrecio = body.lineas.filter(l => !vacio(l.precioUnitario)).length;
    if (!conPrecios && conPrecio > 0) throw regla('PRECIO_NO_APLICA', 'Sin «Incluir precios» las líneas no llevan precio.');
    if (conPrecios && conPrecio < body.lineas.length) throw regla('PRECIO_INCOMPLETO', 'Con precios, todas las líneas llevan el suyo.');
    lineas = body.lineas.map((l, i) => {
      const cantidad = Number(l.cantidad);
      if (!(cantidad > 0) || decimales(l.cantidad) > 6) throw regla('CANTIDAD_INVALIDA', `La cantidad de la línea ${i + 1} debe ser mayor que 0.`);
      if (vacio(l.unidad)) throw regla('UNIDAD_REQUERIDA', `Indique la unidad de la línea ${i + 1}.`);
      if (!DPC_UNIDADES.includes(l.unidad)) throw regla('UNIDAD_INVALIDA', `La unidad de la línea ${i + 1} no es de la lista.`);
      if (vacio(l.descripcion)) throw regla('DESCRIPCION_REQUERIDA', `Describa la mercancía de la línea ${i + 1}.`);
      if (conPrecios && !(Number(l.precioUnitario) > 0 && decimales(l.precioUnitario) <= 2)) throw regla('PRECIO_INVALIDO', `El precio de la línea ${i + 1} debe ser mayor que 0, con hasta 2 decimales.`);
      return { linea: i + 1, lineaFactura: null, cantidad, unidad: l.unidad, descripcion: texto(l.descripcion), precioUnitario: conPrecios ? Number(l.precioUnitario) : null, ...pesoDe(l, campos, i) };
    });
  }
  if (Object.keys(campos).length) throw regla('PESO_INVALIDO', 'El peso debe ser mayor que 0, con hasta 3 decimales.', campos);
  lineas = lineas.map((l, i) => {
    const pesoKg = l.pesoTotalKg ?? (l.pesoUnitarioKg !== null ? r3(l.cantidad * l.pesoUnitarioKg) : null);
    if (pesoKg === null && dpcPesoRequerido(l.unidad)) throw regla('PESO_REQUERIDO', `Indique el peso de la línea ${i + 1}: la unidad ${l.unidad} no es de medida.`);
    return { ...l, subtotal: l.precioUnitario === null ? null : r2(l.cantidad * l.precioUnitario), pesoKg };
  });
  return {
    tipo, fac, motivo, emisor, destinatario, conPrecios, lineas,
    facturacion: fac ? 'FACTURADA' : motivo === 'VENTA' ? 'PENDIENTE' : 'NO_APLICA',
    direccionDestino: texto(body.direccionDestino), motivoDescripcion: motivo === 'OTRO' ? texto(body.motivoDescripcion) : null, fechaTraslado: body.fechaTraslado ?? null,
    transporte: {
      placa: String(tr.placa).trim().toUpperCase().replace(/[\s-]/g, ''),
      tipoVehiculo: vacio(tr.tipoVehiculo) ? null : tr.tipoVehiculo, marca: texto(tr.marca), modelo: texto(tr.modelo), numeroTransporte: texto(tr.numeroTransporte),
      // Texto compuesto (compatible con el contrato de Guillermo, que solo tiene «vehiculo»).
      vehiculo: texto(tr.vehiculo) ?? texto([DPC_TIPOS_VEHICULO.find(t => t.valor === tr.tipoVehiculo)?.etiqueta, tr.marca, tr.modelo].filter(x => !vacio(x)).join(' ')),
      licencia: dpcLicencia(tr.tipoVehiculo), contacto: vacio(tr.contacto) ? null : String(tr.contacto).replace(/[\s-]/g, ''),
      conductorCedula: texto(tr.conductorCedula), conductorNombre: texto(tr.conductorNombre),
    },
  };
}

const siguienteNumero = (store, tipo) => String(store.filter(x => x.tipo === tipo).reduce((mx, x) => Math.max(mx, Number(x.numero) || 0), 0) + 1).padStart(6, '0');
const buscar = (store, id) => { const d = store.find(x => x.id === id); if (!d) throw dpcFalla(404, 'El despacho no existe.', 'NO_ENCONTRADO'); return d; };

/* ---------- operaciones (mutan `store`) ---------- */
export function dpcEmitir(store, body, ctx) {
  const a = armar(store, ctx, body);
  const cert = ctx.certificado ?? null;
  if (cert && !body.firmaDispositivo) dpcVerificarPin(cert, body.pin, ctx.ahora);   // antes de numerar: un PIN malo no gasta número
  const numeroControl = ctx.siguienteControl();
  const d = {
    id: ctx.nuevoId(a.tipo), tipo: a.tipo, tipoEtiqueta: DPC_ETQ[a.tipo], numero: siguienteNumero(store, a.tipo), numeroControl,
    leyendaControl: `Nº de Control ${numeroControl}`, rangoControl: null, vigencia: 'EMITIDA', facturacion: a.facturacion, anuladaEn: null, motivoAnulacion: null,
    fechaEmision: ctx.ahora, fechaTraslado: a.fechaTraslado, emisor: a.emisor, destinatario: a.destinatario, direccionDestino: a.direccionDestino,
    motivo: a.motivo, motivoEtiqueta: DPC_MOTIVOS[a.motivo], motivoDescripcion: a.motivoDescripcion, transporte: a.transporte, lineas: a.lineas, conPrecios: a.conPrecios,
    factura: a.fac ? dpcRef(a.fac) : null, facturadaEn: a.fac ? ctx.ahora : null, entregadaEn: null, origenFactura: a.fac?.id ?? null,
    firma: { certificado: cert?.serie ?? 'CERTIFICADO DE DEMOSTRACIÓN', firmante: cert?.titular ?? ctx.firmante, metodo: body.firmaDispositivo ? 'BIOMETRIA_APP' : 'PIN', fecha: ctx.ahora },
    huella: null, leyendas: ['Sin derecho a crédito fiscal', ...(ctx.leyendas ?? [])],
  };
  const js = JSON.stringify(d); d.huella = [1, 2, 3, 4, 5, 6, 7, 8].map(k => Array.from(js).reduce((x, ch) => (Math.imul(x, 31 + k) + ch.charCodeAt(0)) >>> 0, 7 * k).toString(16).toUpperCase().padStart(8, '0')).join('');
  store.unshift(d);
  return d;
}

export function dpcEntregar(store, id, ctx) {
  const d = buscar(store, id);
  if (d.vigencia === 'ANULADA') throw regla('DESPACHO_ANULADO', `El despacho ${d.numero} está anulado.`);
  if (d.entregadaEn) throw regla('DESPACHO_YA_ENTREGADO', `El despacho ${d.numero} ya se entregó.`);
  d.entregadaEn = ctx.ahora;
  return d;
}

export function dpcAnular(store, id, body, ctx) {
  const d = buscar(store, id);
  const motivo = texto(body?.motivo);
  if (!motivo) throw regla('MOTIVO_ANULACION_REQUERIDO', 'Indique el motivo de la anulación.');
  if (motivo.length > 250) throw dpcFalla(400, 'Revise los campos indicados.', 'SOLICITUD_INVALIDA', { motivo: 'hasta 250 caracteres' });
  const no = dpcNoSeAnula(d, ctx);
  const textos = { DESPACHO_ANULADO: 'ya está anulado', DESPACHO_ENTREGADO: 'ya se entregó', DESPACHO_FACTURADO: 'ya está facturado' };
  if (no === 'DESPACHO_FACTURADO') throw regla(no, `El despacho ${d.numero} ya está facturado${d.factura ? ` con la factura Nº ${d.factura.numero}` : ''}: anule primero la factura con una nota de crédito.`);
  if (no) throw regla(no, `El despacho ${d.numero} ${textos[no]}: no se puede anular.`);
  Object.assign(d, { vigencia: 'ANULADA', anuladaEn: ctx.ahora, motivoAnulacion: motivo });
  return d;
}

// Vincula la factura emitida con el documento (art. 13: la factura indica número y fecha del documento). Una factura cita un solo documento.
export function dpcFacturar(store, id, body, ctx) {
  const d = buscar(store, id);
  const f = body?.facturaId && ctx.getFactura(body.facturaId);
  if (!f || f.tipo !== 'FACTURA') throw regla('REFERENCIA_NO_ES_FACTURA', 'La factura indicada no existe.');
  if (d.factura?.id === f.id) return d;
  if (f.estado === 'ANULADO') throw regla('FACTURA_ANULADA', `La factura Nº ${f.numero} está anulada con una nota de crédito: no se registra en un despacho.`);
  if (d.vigencia === 'ANULADA') throw regla('DESPACHO_ANULADO', `El despacho ${d.numero} está anulado.`);
  if (d.facturacion !== 'PENDIENTE') throw conflicto('DESPACHO_YA_FACTURADO', `El despacho ${d.numero} ya tiene su factura.`);
  if (store.some(x => !x.origenFactura && x.id !== d.id && x.vigencia !== 'ANULADA' && x.factura?.id === f.id)) throw conflicto('FACTURA_YA_CITA_DESPACHO', `La factura ${f.numero} ya cita otro despacho.`);
  Object.assign(d, { facturacion: 'FACTURADA', factura: dpcRef(f), facturadaEn: ctx.ahora });
  return d;
}

// La proforma (o la factura) cita un despacho con `despachoReferido` o `guiaReferida` (mismo id). Como el core, se valida al GUARDAR la
// proforma: el despacho debe existir, estar vigente, ser una venta pendiente de facturar y coincidir 1 a 1 con las líneas de la factura
// (descripción y cantidad). Devuelve la referencia que se guarda, o null si no cita ninguno. La vinculación ocurre al emitir (dpcAlFacturar).
export function dpcCitar(store, body) {
  const a = body?.despachoReferido ?? null, b = body?.guiaReferida ?? null;
  if (a && b && a !== b) throw dpcFalla(400, 'guiaReferida y despachoReferido son el mismo campo: si se envían los dos, deben coincidir.', 'SOLICITUD_INVALIDA');
  const id = a ?? b;
  if (!id) return null;
  const d = store.find(x => x.id === id);
  if (!d) throw regla('GUIA_NO_DISPONIBLE', 'La orden o guía que citas no existe.');
  if (d.vigencia === 'ANULADA' || d.motivo !== 'VENTA') throw regla('DESPACHO_NO_FACTURABLE', `El despacho ${d.numero} no se puede facturar: está anulado o no es una venta.`);
  if (d.facturacion !== 'PENDIENTE') throw regla('DESPACHO_YA_FACTURADO', `El despacho ${d.numero} ya tiene su factura.`);
  const items = body.items ?? [], malas = [];
  const norm = s => String(s ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
  if (items.length !== d.lineas.length) malas.push(`la factura tiene ${items.length} líneas y el despacho ${d.lineas.length}`);
  else d.lineas.forEach((l, i) => {
    if (norm(items[i].descripcion) !== norm(l.descripcion) || Number(items[i].cantidad) !== l.cantidad) malas.push(`la línea ${i + 1} debe ser «${l.descripcion}» por ${l.cantidad}`);
  });
  if (malas.length) throw regla('FACTURA_NO_COINCIDE_DESPACHO', `La factura debe tener las mismas líneas que el despacho ${d.numero}: ${malas.join('; ')}.`);
  return refCita(d);
}

// Se llama al emitir la factura (convertir la proforma): vincula el despacho que cita, en la misma operación.
export function dpcAlFacturar(store, despachoId, factura, ahoraIso) {
  const d = despachoId && store.find(x => x.id === despachoId);
  if (d && d.facturacion === 'PENDIENTE' && d.vigencia === 'EMITIDA') Object.assign(d, { facturacion: 'FACTURADA', factura: dpcRef(factura), facturadaEn: ahoraIso });
  return d ?? null;
}

// Si se anuló la factura que citaba un despacho, este vuelve a quedar pendiente de facturar (los que nacieron de la factura se quedan).
function sincronizar(store, ctx) {
  for (const d of store) {
    if (!d.origenFactura && d.facturacion === 'FACTURADA' && d.factura && ctx.getFactura(d.factura.id)?.estado === 'ANULADO') Object.assign(d, { facturacion: 'PENDIENTE', factura: null, facturadaEn: null });
  }
}

// XML del despacho con los elementos de documento-despacho.xsd (según la demo de Guillermo del 15/12; el XSD no está en
// este repo y no se ha verificado contra él). Sin la firma XMLDSig del HSM.
export function dpcXml(d) {
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const n = (tag, v) => (v === null || v === undefined || v === '' ? '' : `<${tag}>${esc(v)}</${tag}>`);
  const conPeso = d.lineas.filter(l => l.pesoKg != null);
  const total = d.conPrecios ? r2(d.lineas.reduce((s, l) => s + (l.subtotal ?? 0), 0)) : null;
  const peso = conPeso.length ? r3(conPeso.reduce((s, l) => s + l.pesoKg, 0)) : null;
  const lineas = d.lineas.map(l => '<LineaDespacho>' + n('Numero', l.linea) + n('LineaFactura', l.lineaFactura) + n('Cantidad', l.cantidad)
    + n('Unidad', l.unidad) + n('Descripcion', l.descripcion)
    + (l.precioUnitario != null ? n('PrecioUnitario', Number(l.precioUnitario).toFixed(2)) + n('Subtotal', Number(l.subtotal ?? 0).toFixed(2)) : '')
    + (l.pesoUnitarioKg != null ? n('PesoUnitarioKg', Number(l.pesoUnitarioKg).toFixed(3)) : '')
    + (l.pesoTotalKg != null ? n('PesoTotalKg', Number(l.pesoTotalKg).toFixed(3)) : '')
    + (l.pesoKg != null ? n('PesoKg', Number(l.pesoKg).toFixed(3)) : '') + '</LineaDespacho>').join('');
  const totales = total !== null || peso !== null
    ? '<Totales>' + (total !== null ? n('TotalReferencial', total.toFixed(2)) : '') + (peso !== null ? n('PesoTotalKg', peso.toFixed(3)) : '') + '</Totales>' : '';
  const ref = d.factura && d.origenFactura
    ? '<Referencia>' + n('Tipo', 'FACTURA') + n('Numero', d.factura.numero) + n('NumeroControl', d.factura.numeroControl) + n('FechaEmision', d.factura.fechaEmision) + '</Referencia>' : '';
  const tr = d.transporte ?? {};
  return '<?xml version="1.0" encoding="UTF-8"?><DocumentoDespacho version="1.0">'
    + '<Encabezado>' + n('Tipo', d.tipo) + n('Numero', d.numero) + n('NumeroControl', d.numeroControl) + n('FechaEmision', d.fechaEmision) + n('FechaTraslado', d.fechaTraslado) + '</Encabezado>'
    + '<Emisor>' + n('RIF', d.emisor.rif) + n('Nombre', d.emisor.nombre) + n('Domicilio', d.emisor.domicilio) + '</Emisor>'
    + '<Destinatario>' + n('RIF', d.destinatario.rif) + n('Nombre', d.destinatario.nombre) + n('Direccion', d.direccionDestino) + '</Destinatario>'
    + '<Motivo>' + n('Codigo', d.motivo) + n('Descripcion', d.motivoDescripcion) + '</Motivo>'
    + '<Transporte>' + n('TipoVehiculo', tr.tipoVehiculo) + n('Vehiculo', tr.vehiculo) + n('Marca', tr.marca) + n('Modelo', tr.modelo) + n('Placa', tr.placa) + n('NumeroTransporte', tr.numeroTransporte)
      + n('ConductorNombre', tr.conductorNombre) + n('ConductorCedula', tr.conductorCedula) + n('Licencia', tr.licencia) + n('Contacto', tr.contacto) + '</Transporte>'
    + ref + '<Detalle>' + lineas + '</Detalle>' + totales
    + '<!-- Demo: sin la firma XMLDSig del HSM --></DocumentoDespacho>';
}

// Enrutador común (mock del servidor y respaldo local). `path` va sin el prefijo /api/invoicing; `query` es un URLSearchParams.
export function dpcOperar(store, method, path, body, ctx, query) {
  sincronizar(store, ctx);
  let m;
  if ((m = path.match(/^\/documents\/([^/]+)\/dispatches$/)) && method === 'GET') return entregasDeFactura(store, ctx, decodeURIComponent(m[1]));
  if (path === '/dispatches') {
    if (method === 'GET') {
      const tipo = query?.get('tipo'), est = query?.get('estado'), fac = query?.get('facturacion');
      return store.filter(d => (!tipo || d.tipo === tipo) && (!fac || d.facturacion === fac) && (!est || dpcEstado(d) === est))
        .sort((a, b) => Date.parse(b.fechaEmision) - Date.parse(a.fechaEmision)).map(dpcVista);
    }
    if (method === 'POST') return dpcVista(dpcEmitir(store, body ?? {}, ctx));
  }
  if (!(m = path.match(/^\/dispatches\/([^/]+)(?:\/(xml|delivery|void|invoice))?$/))) throw dpcFalla(404, `No existe ${method} ${path}.`, 'NO_ENCONTRADO');
  const id = decodeURIComponent(m[1]), sub = m[2];
  if (method === 'GET' && !sub) return dpcVista(buscar(store, id));
  if (method === 'GET' && sub === 'xml') return dpcXml(buscar(store, id));
  if (method === 'POST' && sub === 'delivery') return dpcVista(dpcEntregar(store, id, ctx));
  if (method === 'POST' && sub === 'void') return dpcVista(dpcAnular(store, id, body, ctx));
  if (method === 'POST' && sub === 'invoice') return dpcVista(dpcFacturar(store, id, body, ctx));   // respaldo: el vínculo normal se hace al emitir (dpcAlFacturar)
  throw dpcFalla(404, `No existe ${method} ${path}.`, 'NO_ENCONTRADO');
}
