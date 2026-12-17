/* Lógica pura del formulario de Órdenes de Entrega y Guías de Despacho (sin DOM ni almacenamiento: se prueba con `npm test`).
 * Reproduce, para el móvil, lo que hace Dispatch.proto.js de snt-web: estado del formulario, filas de ítems con peso unitario/total,
 * validación con los mismos mensajes del core y armado del cuerpo que recibe `despachos.emitir()`.
 * Las reglas de negocio NO se duplican: salen de despacho-core.js (dpc*). */
import {
  DPC_TIPOS_VEHICULO, DPC_MAX_LINEAS, dpcModoPrecio, dpcPesoRequerido, dpcLicencia, dpcPrecioNeto, dpcPesoLinea, dpcTotales, dpcPendientes,
} from './despacho-core.js';

export const UNIDAD_ETQ = { UND: 'Unidad', CAJA: 'Caja', BULTO: 'Bulto', PAQ: 'Paquete', DOC: 'Docena', PAR: 'Par', KG: 'Kilogramo', TON: 'Tonelada', LT: 'Litro', M3: 'Metro cúbico' };
export const PESO_BASE = { KG: 1, TON: 1000 };
export const TIPOS_DOC = ['V', 'E', 'J', 'G', 'P'];      // RIF o cédula del destinatario
export const TIPOS_CED = ['V', 'E', 'P'];                // cédula o pasaporte del conductor
export const MAX_LINEAS = DPC_MAX_LINEAS;
const PLACA_RE = /^[A-Z0-9]{5,8}$/;

/* ---------- números (coma decimal, punto de miles) ---------- */
export function parseNum(s) {
  const x = String(s ?? '').trim().replace(/\s/g, '');
  if (!x) return NaN;
  const norm = x.includes(',') ? x.replace(/\./g, '').replace(',', '.') : x;
  return /^\d+(\.\d+)?$/.test(norm) ? Number(norm) : NaN;
}
export const okNum = s => { const v = parseNum(s); return Number.isFinite(v) && v > 0 ? v : 0; };
const decimalesDe = s => { const t = String(s ?? '').trim(); const i = t.indexOf(','); return i < 0 ? 0 : t.length - i - 1; };
export const numStr = v => String(Math.round(v * 1e6) / 1e6).replace('.', ',');
// Texto para un campo (sin separador de miles): 2 a 3 decimales por defecto.
export const decStr = (q, dec) => (Number(q) || 0).toLocaleString('de-DE', { minimumFractionDigits: dec ?? 2, maximumFractionDigits: dec ?? 3, useGrouping: false });
export const soloNumero = v => String(v ?? '').replace(/[^\d.,]/g, '');
export const soloDigitos = v => String(v ?? '').replace(/\D/g, '');

/* ---------- filas de ítems ---------- */
export const filaVacia = () => ({ descripcion: '', cant: '', unidad: 'UND', precio: '', pesoU: '', pesoT: '', pesoManual: false });
// Mantiene coherentes cantidad, peso unitario y peso total:
//  · peso unitario o cantidad → peso total = cantidad × unitario;
//  · peso total escrito a mano (lote pesado en báscula) → manda, se limpia el unitario y la cantidad ya no lo recalcula.
export function filaCambia(f, campo, valor) {
  const x = { ...f, [campo]: valor };
  if (campo === 'pesoT') { x.pesoManual = valor !== ''; if (x.pesoManual) x.pesoU = ''; }
  else if (campo === 'pesoU') x.pesoManual = false;
  else if (campo === 'unidad' && !okNum(x.pesoU) && PESO_BASE[valor] && !x.pesoManual) x.pesoU = decStr(PESO_BASE[valor]);
  if (campo !== 'pesoT' && !x.pesoManual) { const u = okNum(x.pesoU), q = okNum(x.cant); x.pesoT = u && q ? decStr(u * q) : ''; }
  return x;
}

/* ---------- RIF / cédula ---------- */
/** tipo + dígitos → «J-50123456-7» (RIF) o «V-12345678» (cédula). */
export function armarRif(tipo, num) {
  const d = soloDigitos(num);
  if (!d) return '';
  const tieneDv = tipo === 'J' || tipo === 'G' || d.length >= 9;
  return tieneDv && d.length >= 7 ? `${tipo}-${d.slice(0, -1)}-${d.slice(-1)}` : `${tipo}-${d}`;
}
export const armarCedula = (tipo, num) => (soloDigitos(num) ? `${tipo}-${soloDigitos(num)}` : '');
/** «J-50123456-7» → { tipo:'J', num:'501234567' } (para rellenar el formulario desde un RIF ya armado). */
export function partirRif(rif, tipos = TIPOS_DOC) {
  const m = /^([A-Z])-?([\d-]*)$/i.exec(String(rif ?? '').trim());
  return m && tipos.includes(m[1].toUpperCase()) ? { tipo: m[1].toUpperCase(), num: soloDigitos(m[2]) } : { tipo: tipos[0], num: '' };
}

/* ---------- estado inicial ---------- */
export function estadoInicial({ tipo = 'GUIA_DESPACHO', facturaId = null, domicilio = '' } = {}) {
  return {
    paso: 0, tipo, facturaId, busq: '', motivo: 'VENTA', motivoDetalle: '', conPrecios: false,
    domicilio, destTipo: 'J', destNum: '', destNombre: '', direccion: '',
    veh: { tipoVehiculo: '', marca: '', modelo: '', placa: '', numeroTransporte: '' },
    cond: { tipo: 'V', num: '', nombre: '', contacto: '' },
    entregas: {}, libres: [filaVacia()], consulta: {}, intento: {}, tocado: {}, confirmado: false, emitiendo: false,
  };
}

/* Pasos del formulario y qué errores pertenecen a cada uno. */
export const PASOS = [
  { clave: 'doc', corto: 'Documento', titulo: 'Documento y motivo' },
  { clave: 'dest', corto: 'Destinatario', titulo: 'Destinatario' },
  { clave: 'traslado', corto: 'Traslado', titulo: 'Vehículo y conductor' },
  { clave: 'items', corto: 'Ítems', titulo: 'Ítems a trasladar' },
  { clave: 'revision', corto: 'Revisión', titulo: 'Revisión y firma' },
];
export const pasoDeError = k => (k === 'factura' || k === 'motivo' ? 0 : ['domicilio', 'rif', 'nombre', 'direccion'].includes(k) ? 1
  : ['tipoVehiculo', 'placa', 'conductorCedula', 'conductorNombre', 'contacto'].includes(k) ? 2 : 3);
export const ETIQUETA_ERROR = {
  factura: 'la factura', motivo: 'la descripción del motivo', domicilio: 'el domicilio fiscal', rif: 'el RIF o la cédula', nombre: 'el nombre del destinatario',
  direccion: 'la dirección de destino', tipoVehiculo: 'el tipo de vehículo', placa: 'la placa', conductorCedula: 'la cédula del conductor',
  conductorNombre: 'el nombre del conductor', contacto: 'el número de contacto', items: 'al menos un ítem',
};
export const etiquetaDeError = k => ETIQUETA_ERROR[k] ?? (/^w/.test(k) ? 'el peso' : /^p/.test(k) ? 'el precio' : /^[lf]/.test(k) ? 'una línea' : k);

/* ---------- validación y armado ---------- */
/** @param st estado del formulario
 *  @param c { factura: factura adaptada|null, pend: Map|null, emisor: {rif,nombre,domicilio}, ahoraIso }
 *  @returns { errs, solicitud, preview, lineas, modo, conPrecios, totales, conFac, sinPendiente } */
export function validar(st, c) {
  const factura = c.factura ?? null, conFac = !!factura;
  const pend = factura ? (c.pend ?? dpcPendientes(factura, [])) : null;
  const modo = dpcModoPrecio(st.motivo, conFac);
  const conPrecios = modo === 'copiado' || modo === 'fijo' || (modo === 'libre' && !!st.conPrecios);
  const sinPendiente = !!pend && [...pend.values()].every(x => x.pendiente <= 0);
  const errs = {}, lineas = [];
  const errPeso = (fila, k) => {
    if (fila.pesoU && (!okNum(fila.pesoU) || decimalesDe(fila.pesoU) > 3)) errs[k] = 'Peso mayor que cero, hasta 3 decimales.';
    else if (fila.pesoT && (!okNum(fila.pesoT) || decimalesDe(fila.pesoT) > 3)) errs[k] = 'Peso mayor que cero, hasta 3 decimales.';
    else if (!okNum(fila.pesoU) && !okNum(fila.pesoT) && dpcPesoRequerido(fila.unidad)) errs[k] = `Indica el peso: ${fila.unidad} no es de peso ni de volumen.`;
  };
  const pesos = f => ({ ...(okNum(f.pesoU) ? { pesoUnitarioKg: okNum(f.pesoU) } : {}), ...(okNum(f.pesoT) ? { pesoTotalKg: okNum(f.pesoT) } : {}) });
  const msgCant = 'Cantidad mayor que cero, hasta 6 decimales.';

  if (conFac) {
    for (const it of factura.items) {
      const e = st.entregas[it.linea]; if (!e || !String(e.cant).trim()) continue;
      const pp = pend.get(it.linea), q = parseNum(e.cant);
      if (!(q > 0) || decimalesDe(e.cant) > 6) errs[`l${it.linea}`] = msgCant;
      else if (q > pp.pendiente + 1e-9) errs[`l${it.linea}`] = pp.pendiente > 0 ? `Pasa de lo pendiente por despachar (${numStr(pp.pendiente)}).` : 'Ya se despachó todo lo facturado en esta línea.';
      else lineas.push({ lineaFactura: it.linea, cantidad: q, unidad: e.unidad || 'UND', descripcion: it.descripcion, precioUnitario: dpcPrecioNeto(factura, it), ...pesos(e) });
      errPeso(e, `wl${it.linea}`);
    }
    if (!lineas.length && !Object.keys(errs).some(k => /^l\d/.test(k))) errs.items = sinPendiente ? 'Esta factura no tiene mercancía pendiente por despachar.' : 'Indica la cantidad de al menos una línea de la factura.';
  } else {
    st.libres.forEach((it, ix) => {
      const vacia = !it.descripcion.trim() && !it.cant;
      if (vacia && st.libres.length > 1) return;
      const q = parseNum(it.cant);
      if (!it.descripcion.trim()) errs[`f${ix}`] = 'Describe el ítem.';
      else if (!(q > 0) || decimalesDe(it.cant) > 6) errs[`f${ix}`] = msgCant;
      else lineas.push({ cantidad: q, unidad: it.unidad || 'UND', descripcion: it.descripcion.trim(), ...(conPrecios ? { precioUnitario: okNum(it.precio) } : {}), ...pesos(it) });
      if (conPrecios && (!okNum(it.precio) || decimalesDe(it.precio) > 2)) errs[`p${ix}`] = modo === 'fijo' ? 'En una venta, indica el precio unitario (hasta 2 decimales).' : 'Indica el precio (hasta 2 decimales) o apaga «Incluir precios».';
      errPeso(it, `wf${ix}`);
    });
    if (!lineas.length && !Object.keys(errs).some(k => /^f\d/.test(k))) errs.items = 'Indica al menos un ítem a trasladar con su cantidad.';
    if (st.libres.length > MAX_LINEAS) errs.items = `Un despacho admite hasta ${MAX_LINEAS} líneas.`;
    if (!st.domicilio.trim()) errs.domicilio = 'Falta tu domicilio fiscal: sin él no se emite el despacho.';
    const destOpcional = st.motivo === 'TRASLADO_ALMACENES', hayDest = !!(soloDigitos(st.destNum) || st.destNombre.trim());
    if (!destOpcional || hayDest) {
      const d = soloDigitos(st.destNum);
      if (!d) errs.rif = 'Escribe el RIF o la cédula del destinatario.';
      else if (!/^\d{7,10}$/.test(d)) errs.rif = 'RIF no válido (ejemplo: J-41234567-8).';
      if (!st.destNombre.trim()) errs.nombre = 'Escribe el nombre o razón social de quien recibe.';
    }
    if (st.motivo === 'OTRO' && !st.motivoDetalle.trim()) errs.motivo = 'Describe el motivo del traslado.';
  }
  if (st.facturaId && !factura) errs.factura = 'Elige la factura que se entrega.';
  if (!st.direccion.trim()) errs.direccion = 'Escribe la dirección de destino.';
  const v = st.veh, cd = st.cond, placa = placaLimpia(v.placa), ced = armarCedula(cd.tipo, cd.num), contacto = soloDigitos(cd.contacto);
  if (!v.tipoVehiculo) errs.tipoVehiculo = 'Elige el tipo de vehículo.';
  if (!PLACA_RE.test(placa)) errs.placa = 'Placa inválida (5 a 8 letras o números).';
  if (!cd.nombre.trim()) errs.conductorNombre = 'Escribe el nombre del conductor.';
  if (!/^[VEP]-\d{6,9}$/.test(ced)) errs.conductorCedula = 'Documento inválido: de 6 a 9 dígitos (p. ej. V-12345678).';
  if (contacto && !/^\d{7,15}$/.test(contacto)) errs.contacto = 'Solo números, de 7 a 15 dígitos (teléfono de contacto).';

  const transporte = {
    placa, tipoVehiculo: v.tipoVehiculo,
    ...(v.marca.trim() ? { marca: v.marca.trim() } : {}), ...(v.modelo.trim() ? { modelo: v.modelo.trim() } : {}),
    ...(v.numeroTransporte.trim() ? { numeroTransporte: v.numeroTransporte.trim() } : {}), ...(contacto ? { contacto } : {}),
    conductorCedula: ced, conductorNombre: cd.nombre.trim(),
  };
  const rifDest = armarRif(st.destTipo, st.destNum);
  const solicitud = {
    tipo: st.tipo,
    ...(conFac ? { facturaId: factura.id } : {
      emisor: { nombre: c.emisor.nombre, domicilio: st.domicilio.trim() }, motivo: st.motivo, conPrecios,
      ...(st.motivo === 'OTRO' ? { motivoDescripcion: st.motivoDetalle.trim() } : {}),
      ...(rifDest || st.destNombre.trim() ? { destinatario: { rif: rifDest, nombre: st.destNombre.trim() } } : {}),
    }),
    direccionDestino: st.direccion.trim(), transporte,
    lineas: lineas.map(({ descripcion, precioUnitario, ...r }) => (conFac ? r : { ...r, descripcion, ...(precioUnitario !== undefined ? { precioUnitario } : {}) })),
  };
  // Vista previa del documento (sin número ni firma), con los mismos cálculos del core.
  const preview = {
    tipo: st.tipo, numero: null, numeroControl: null, fechaEmision: c.ahoraIso, firma: null, vigencia: 'EMITIDA', entregadaEn: null,
    facturacion: conFac ? 'FACTURADA' : st.motivo === 'VENTA' ? 'PENDIENTE' : 'NO_APLICA', origenFactura: conFac ? factura.id : null,
    motivo: conFac ? 'VENTA' : st.motivo, motivoDescripcion: st.motivo === 'OTRO' && !conFac ? st.motivoDetalle.trim() : null, conPrecios,
    emisor: conFac ? factura.emisor : { nombre: c.emisor.nombre, rif: c.emisor.rif, domicilio: st.domicilio.trim() || '' },
    destinatario: conFac ? { rif: factura.receptor.rif, nombre: factura.receptor.nombre }
      : st.motivo === 'TRASLADO_ALMACENES' && !rifDest ? { rif: c.emisor.rif, nombre: c.emisor.nombre } : { rif: rifDest, nombre: st.destNombre.trim() },
    direccionDestino: st.direccion.trim(),
    transporte: { placa, tipoVehiculo: v.tipoVehiculo || null, marca: v.marca.trim() || null, modelo: v.modelo.trim() || null, numeroTransporte: v.numeroTransporte.trim() || null, licencia: dpcLicencia(v.tipoVehiculo), contacto: contacto || null, conductorCedula: ced, conductorNombre: cd.nombre.trim() },
    factura: conFac ? { id: factura.id, numero: factura.numero, numeroControl: factura.numeroControl, fechaEmision: factura.fechaEmision } : null,
    lineas: lineas.map((l, ix) => ({ ...l, linea: ix + 1, pesoKg: dpcPesoLinea(l) || null })), leyendas: [],
  };
  return { errs, solicitud, preview, lineas, modo, conPrecios, totales: dpcTotales(preview), conFac, sinPendiente };
}

/** Precio unitario neto (sin IVA) de una línea de factura: lo que se copia al despacho. */
export const precioFactura = (factura, it) => (factura && it ? dpcPrecioNeto(factura, it) : 0);
export const placaLimpia = s => String(s ?? '').toUpperCase().replace(/[\s-]/g, '');
export const LICENCIA_ETQ = { '2DA': '2.º grado', '3RA': '3.er grado', '4TA': '4.º grado', '5TA': '5.º grado' };
export const licenciaTexto = tipo => { const l = dpcLicencia(tipo); return l ? `${l} · ${LICENCIA_ETQ[l] ?? ''}`.replace(/ · $/, '') : ''; };
export const tipoVehiculoEtq = tipo => DPC_TIPOS_VEHICULO.find(t => t.valor === tipo)?.etiqueta ?? null;

/** Errores de un paso y lista legible de lo que falta. */
export function erroresDelPaso(errs, paso) { return Object.keys(errs).filter(k => pasoDeError(k) === paso); }
export function faltan(errs, paso) {
  const ks = erroresDelPaso(errs, paso), vistos = new Set();
  for (const k of ks) vistos.add(etiquetaDeError(k));
  return [...vistos];
}
