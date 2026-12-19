/* Núcleo fiscal de snt-app (puro: sin DOM ni almacenamiento, se prueba con `npm test`).
 *
 * Las reglas son las de snt-web (prototipo del portal): bcv.js es el mismo bcvCurrency.ts del portal sin tipos, y las
 * tablas y validaciones de alícuota sugerida, promociones, IGTF y notas de crédito/débito salen de su invoice-rules.js y
 * de su CreditNote.proto.js.
 *
 * Convenciones:
 *  - Todo documento se calcula y se guarda en BOLÍVARES (Bs.). La divisa solo es una leyenda informativa.
 *  - Los cálculos usan céntimos enteros (BigInt, como bcv.js); al guardar se pasan a número con 2 decimales.
 *  - Alícuotas: E = Exento, R = 8 %, G = 16 %, A = 16 % + 15 % adicional (nunca «31 %»; sin marcas (R)/(A)).
 */
import {
  parseAmount, parseQuantity, formatAmount, formatRate, parseRate, summarizeItem, subtotalsByAliquot, vatOf, lineAmount,
  isForeign, rateOf, toBolivares, toForeign, foreignReference, legalLegend, ALIQUOT_LABEL, BCV_RATES, BCV_RATES_DATE,
} from './bcv.js';

export { parseAmount, parseQuantity, formatAmount, formatRate, parseRate, isForeign, rateOf, toBolivares, toForeign, BCV_RATES, BCV_RATES_DATE };

/* ---------- Configuración (se puede sobreescribir desde el almacenamiento) ---------- */
export const CONFIG = {
  UT_BS: 43,                // valor de la Unidad Tributaria en Bs. (parametrizable; ver CUMPLIMIENTO-NOTAS de snt-web)
  IGTF_PORCENTAJE: 3n,      // 3 %
  LEYENDA_FORMAL: 'CONTRIBUYENTE FORMAL · SIN DERECHO A CRÉDITO FISCAL',
  LEYENDA_NORMA: 'Emitido conforme a las Providencias Administrativas SNAT/2011/00071 y SNAT/2024/000102. El número de control lo asigna el Sistema de Facturación Electrónica del SENIAT y da validez fiscal al documento; su autenticidad se verifica con el código QR.',
};

/* ---------- Utilidades de montos ---------- */
export const r2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const aBs = cents => Number(cents) / 100;                       // céntimos (BigInt) → número en Bs.
export const aCents = n => BigInt(Math.round((Number(n) || 0) * 100)); // número en Bs. → céntimos
export const fmt = n => formatAmount(aCents(n));                       // 1234.5 → «1.234,50»
export const fmtC = c => formatAmount(c);                              // céntimos → «1.234,50»
const maxC = (a, b) => (a > b ? a : b);
const minC = (a, b) => (a < b ? a : b);

/* ---------- Tipo de contribuyente ---------- */
export const TIPOS = {
  ORDINARIO: { nombre: 'Ordinario', detalle: 'No percibe IGTF. Si le pagan en divisas, la factura registra lo pagado sin sumar el 3 %.' },
  ESPECIAL: { nombre: 'Especial', detalle: 'Percibe el IGTF: al cobrar en divisas se suma el 3 % solo sobre lo pagado en divisas.' },
  FORMAL: { nombre: 'Formal', detalle: 'Sin derecho a crédito fiscal: la factura no aplica IVA y lleva la leyenda legal obligatoria.' },
};
export const igtfAplica = tipo => tipo === 'ESPECIAL';
export const esFormal = tipo => tipo === 'FORMAL';

/* ---------- Alícuotas ---------- */
export const ALICUOTAS = ['E', 'R', 'G', 'A'];
export const etiquetaAlicuota = a => ALIQUOT_LABEL[a] ?? a;
export const ETIQUETA_CORTA = { E: 'Exento', R: '8 %', G: '16 %', A: '16 % + 15 % adicional' };

// Reglas REFERENCIALES por tipo de bien y umbral de precio en UT (Ley de IVA, alícuota adicional suntuaria).
// Deben validarse con el Equipo Tributario; son las mismas de snt-web.
export const REGLAS = [
  { categoria: 'Relojes', patron: '\\brelo(j|jes)\\b', alicuota: 'A', umbralUT: 100, debajo: 'G', palabras: ['reloj', 'relojes', 'smartwatch'] },
  { categoria: 'Joyas', patron: '\\b(joyas?|anillos?|collar(es)?|zarcillos?|diamantes?|esmeraldas?|perlas?|oro de 18|oro 18)\\b', alicuota: 'A', umbralUT: 100, debajo: 'G', palabras: ['joya', 'anillo', 'collar', 'zarcillo', 'diamante', 'esmeralda', 'perla', 'oro'] },
  { categoria: 'Vehículos', patron: '\\b(veh[ií]culos?|autom[oó]vil(es)?|camionetas?|r[uú]stico)\\b', alicuota: 'A', umbralUT: 3000, debajo: 'G', palabras: ['vehículo', 'carro', 'automóvil', 'camioneta', 'rústico'] },
  { categoria: 'Motocicletas', patron: '\\bmoto(cicleta)?s?\\b', alicuota: 'A', umbralUT: 1000, debajo: 'G', palabras: ['moto', 'motocicleta'] },
  { categoria: 'Embarcaciones y aeronaves', patron: '\\b(yates?|lanchas?|veleros?|embarcaci[oó]n|aeronaves?|avionetas?|helic[oó]pteros?)\\b', alicuota: 'A', palabras: ['yate', 'lancha', 'velero', 'embarcación', 'aeronave', 'avioneta', 'helicóptero'] },
  { categoria: 'Armas', patron: '\\b(armas?|rifles?|pistolas?|escopetas?|rev[oó]lver)\\b', alicuota: 'A', palabras: ['arma', 'rifle', 'pistola', 'escopeta', 'revólver'] },
  { categoria: 'Alimentos de primera necesidad', patron: '\\b(harina|arroz|pasta|leche|huevos?|caraotas|az[uú]car|sal|aceite comestible|pan)\\b', alicuota: 'E', palabras: ['harina', 'arroz', 'pasta', 'leche', 'huevos', 'caraotas', 'azúcar', 'sal', 'aceite', 'pan'] },
  { categoria: 'Medicamentos', patron: '\\b(medicamentos?|medicinas?|f[aá]rmacos?|jarabe|tabletas)\\b', alicuota: 'E', palabras: ['medicamento', 'medicina', 'fármaco', 'jarabe', 'tabletas'] },
  { categoria: 'Libros y publicaciones', patron: '\\b(libros?|revistas?|peri[oó]dicos?)\\b', alicuota: 'E', palabras: ['libro', 'revista', 'periódico'] },
];
const sinTildes = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const num = v => { const c = parseAmount(v); return Number(c) / 100; };

/** Alícuota que corresponde a una categoría según el precio unitario (umbral en UT). */
export function alicuotaDeCategoria(regla, precioUnitario) {
  if (!regla.umbralUT) return { alicuota: regla.alicuota, motivo: `${regla.categoria}.`, umbralBs: null };
  const umbralBs = r2(regla.umbralUT * CONFIG.UT_BS), precio = num(precioUnitario), sobre = precio > umbralBs;
  const ut = regla.umbralUT.toLocaleString('es-VE');
  return {
    alicuota: sobre ? regla.alicuota : regla.debajo ?? 'G', umbralBs, umbralUT: regla.umbralUT,
    motivo: precio > 0
      ? `${regla.categoria}: precio unitario ${sobre ? 'mayor' : 'igual o menor'} a ${ut} UT (Bs. ${fmt(umbralBs)}).`
      : `${regla.categoria}: lleva la alícuota adicional si el precio unitario supera ${ut} UT (Bs. ${fmt(umbralBs)}).`,
  };
}
/** Sugerencia por descripción escrita + precio unitario. null si no reconoce el bien. */
export function sugerirAlicuota(descripcion, precioUnitario) {
  const d = String(descripcion ?? '').normalize('NFC');
  if (d.trim().length < 3) return null;
  for (const r of REGLAS) {
    if (!new RegExp(r.patron, 'iu').test(d)) continue;
    return { ...alicuotaDeCategoria(r, precioUnitario), categoria: r.categoria };
  }
  return null;
}
/** Buscador predictivo de categorías (por prefijo de palabra); hasta `max` resultados. */
export function buscarCategorias(texto, max = 6) {
  const q = sinTildes(texto).trim();
  if (q.length < 2) return [];
  const out = [];
  for (const r of REGLAS) {
    let mejor = null;
    for (const c of [r.categoria, ...(r.palabras ?? [])]) {
      const n = sinTildes(c);
      const idx = n.split(/[^a-z0-9ñ]+/).some(w => w.startsWith(q)) ? n.indexOf(q) : -1;
      if (idx >= 0 || n.includes(q)) { mejor = { clave: c, exacta: n === q, empieza: idx === 0 }; break; }
    }
    if (mejor) out.push({ regla: r, ...mejor });
  }
  return out.sort((a, b) => (b.exacta - a.exacta) || (b.empieza - a.empieza)).slice(0, max);
}

/* ---------- Leyendas ---------- */
// Se cita solo la Providencia 00071 y la 000102; nunca la 93.
export const leyendaNorma = () => CONFIG.LEYENDA_NORMA;
export const leyendaFormal = () => CONFIG.LEYENDA_FORMAL;
export function leyendaDivisas(ref) {
  return ref ? legalLegend(ref)
    : 'Montos expresados en bolívares (Bs.). El equivalente en divisas es solo referencial, a la tasa BCV de la fecha de emisión.';
}

/* ---------- Numeración ---------- */
export const pad8 = n => String(n).padStart(8, '0');
export const formatearNumero = n => pad8(n);          // 1 → 00000001
export const formatearControl = n => `00-${pad8(n)}`; // 1 → 00-00000001 (una serie por emisor)

/* ---------- RIF ---------- */
export const RIF_RE = /^[VEJGPC]-?\d{6,9}-?\d$/;
export const rifValido = r => RIF_RE.test(String(r ?? '').trim().toUpperCase());
/** J501234567 → J-50123456-7 */
export function formatearRif(r) {
  const s = String(r ?? '').trim().toUpperCase().replace(/[\s-]/g, '');
  const m = /^([VEJGPC])(\d{6,9})(\d)$/.exec(s);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : String(r ?? '').trim().toUpperCase();
}
/** Terminal del RIF: último dígito (rige el calendario de obligaciones). */
export function terminalRif(r) { const d = String(r ?? '').replace(/\D/g, ''); return d ? d.slice(-1) : null; }

/* ---------- Factura / proforma: cálculo ---------- */
/* Medio de pago y banco — mismos textos que la web (snt-web). El banco aplica a transferencias, pago móvil y punto de venta. */
export const MEDIOS_BS = ['Transferencia bancaria', 'Pago móvil', 'Punto de venta', 'Efectivo'];
export const MEDIOS_DIVISAS = ['Transferencia en divisas', 'Efectivo en divisas'];
export const mediosDe = forma => forma === 'DIVISAS' ? MEDIOS_DIVISAS : forma === 'MIXTO' ? [...MEDIOS_BS, ...MEDIOS_DIVISAS] : MEDIOS_BS;
export const medioPorDefecto = forma => mediosDe(forma)[0];
export const medioLlevaBanco = m => !/^Efectivo/.test(String(m));
/** Bancos de ejemplo para la demostración (el listado real lo trae el core). */
export const BANCOS = ['Banco de Venezuela', 'Banesco', 'Banco Mercantil', 'BBVA Provincial', 'Banco Nacional de Crédito (BNC)', 'Banco del Tesoro', 'Banco Bicentenario',
  'Banplus', 'Banco Exterior', 'Banco Occidental de Descuento (BOD)', 'Bancaribe', 'Banco Activo', 'Banco Plaza', 'Banco Caroní', 'Sofitasa', 'Bancamiga',
  'Banco Fondo Común (BFC)', '100% Banco', 'Del Sur', 'Banco Venezolano de Crédito', 'Banco Agrícola de Venezuela', 'Mi Banco'];

export const draftVacio = () => ({ receptor: { rif: '', nombre: '', contribuyente: true }, items: [], promociones: [], pago: { divisa: 'USD', monto: '', lineas: [{ divisa: 'USD', monto: '' }], formaPago: 'BOLIVARES', medioPago: 'Transferencia bancaria', banco: '', condicionPago: 'CONTADO', diasCredito: '' }, referencia: 'USD', moneda: 'BS' });
export const itemVacio = key => ({ key, descripcion: '', cantidad: '1', precio: '', alicuota: 'G', regalo: false });

const itemBase = it => ({ key: it.key, descripcion: String(it.descripcion ?? ''), cantidad: String(it.cantidad ?? '0') || '0', precio: String(it.precio ?? ''), alicuota: it.alicuota || 'G' });

/** Tope de una promoción sobre un bien: su monto más su IVA (un formal no tiene IVA). */
export function promoTope(it, tipo = 'ORDINARIO') {
  const monto = lineAmount(it.cantidad || '0', parseAmount(it.precio));
  return esFormal(tipo) ? monto : monto + vatOf(monto, it.alicuota || 'G').total;
}
export function promoError(p, items, tipo) {
  const it = items.find(i => i.key === p.itemKey);
  if (!it) return 'Elige el bien que regalas.';
  if (!String(p.descripcion ?? '').trim()) return 'Describe la promoción.';
  const m = parseAmount(p.monto);
  if (!(m > 0n)) return 'Indica el monto de la promoción.';
  const tope = promoTope(it, tipo);
  if (m > tope) return `No puede superar el precio del bien con su IVA (Bs. ${fmtC(tope)}).`;
  return null;
}

/**
 * Calcula una factura (o proforma) en céntimos.
 * draft: { receptor, items[{key,descripcion,cantidad,precio,alicuota,regalo}], promociones[{itemKey,descripcion,monto}], pago{divisa,monto}, referencia }
 * ctx:   { tipo: 'ORDINARIO'|'ESPECIAL'|'FORMAL', tasas? }
 */
export function calcular(draft, ctx = {}) {
  const tipo = ctx.tipo ?? 'ORDINARIO', formal = esFormal(tipo), items = draft.items ?? [];
  const sinIva = v => ({ ...v, vat: 0n, additional: 0n, total: 0n });
  const lines = items.map(it => { const s = summarizeItem(itemBase(it), 'BS'); return formal ? { ...s, vat: sinIva(s.vat) } : s; });
  const groups = subtotalsByAliquot(lines).map(g => (formal ? { ...g, vat: 0n, additional: 0n } : g));
  const base = groups.reduce((s, g) => s + g.base, 0n);
  const iva = groups.reduce((s, g) => s + g.vat + g.additional, 0n);

  // Promociones: los ítems marcados «Promoción / Regalo» rebajan todo su monto con IVA; además se admiten promociones manuales.
  const regalos = items.filter(i => i.regalo && promoTope(i, tipo) > 0n)
    .map(i => ({ itemKey: i.key, descripcion: `Promoción / Regalo: ${String(i.descripcion).trim() || 'bien'}`, montoC: promoTope(i, tipo), auto: true }));
  const manuales = (draft.promociones ?? []).map(p => ({ ...p, montoC: parseAmount(p.monto) }));
  const promos = [...regalos, ...manuales];
  const bruto = base + iva;
  const promosTotal = minC(promos.reduce((s, p) => s + p.montoC, 0n), bruto);
  const neto = bruto - promosTotal;

  // Pago mixto: lo pagado en divisas se convierte a Bs. a la tasa BCV. El IGTF (3 %) solo para contribuyentes especiales y solo sobre eso.
  // Varias divisas (USD, EUR…): cada una se convierte a Bs. con su tasa BCV y se suman. Con una sola, se conserva su código y monto exactos;
  // con varias, la factura lleva un único monto equivalente en USD (así el contrato con el backend no cambia).
  const pago = draft.pago ?? {};
  const lineasPago = Array.isArray(pago.lineas) ? pago.lineas : [{ divisa: pago.divisa, monto: pago.monto }];
  // Forma de pago (como la web): BOLIVARES (nada en divisas) · DIVISAS (todo en una divisa, el monto sale del total) · MIXTO (lo escrito en divisas, el resto en Bs.).
  // Los borradores anteriores no la traen: con montos en divisas son MIXTO.
  const forma = ['BOLIVARES', 'DIVISAS', 'MIXTO'].includes(pago.formaPago) ? pago.formaPago : (lineasPago.some(l => parseAmount(l.monto) > 0n) ? 'MIXTO' : 'BOLIVARES');
  const condicion = pago.condicionPago === 'CREDITO' ? 'CREDITO' : 'CONTADO';
  const medio = mediosDe(forma).includes(pago.medioPago) ? pago.medioPago : medioPorDefecto(forma);
  const banco = medioLlevaBanco(medio) && BANCOS.includes(pago.banco) ? pago.banco : '';
  const dias = Number(String(pago.diasCredito ?? '').replace(/\D/g, '')) || 0;
  const pagos = [];
  if (forma === 'MIXTO') {
    for (const l of lineasPago) {
      const cod = isForeign(l.divisa) ? l.divisa : 'USD', m = parseAmount(l.monto);
      if (m > 0n) pagos.push({ divisa: cod, montoC: m, bs: toBolivares(m, rateOf(cod, ctx.tasas)) });
    }
  } else if (forma === 'DIVISAS' && neto > 0n) {
    const cod = isForeign(lineasPago[0]?.divisa) ? lineasPago[0].divisa : 'USD';
    pagos.push({ divisa: cod, montoC: toForeign(neto, rateOf(cod, ctx.tasas)), bs: neto });   // todo el neto; el IGTF, si aplica, se suma aparte
  }
  const divisaBs = pagos.reduce((x, p) => x + p.bs, 0n);
  const unica = pagos.length === 1 || new Set(pagos.map(p => p.divisa)).size === 1 && pagos.length > 0;
  const divisa = unica ? pagos[0].divisa : 'USD';
  const tasa = rateOf(divisa, ctx.tasas);
  const divisaC = divisaBs > 0n ? (unica ? pagos.reduce((x, p) => x + p.montoC, 0n) : toForeign(divisaBs, tasa)) : 0n;
  const igtfBase = minC(divisaBs, neto);
  const igtf = igtfAplica(tipo) ? (igtfBase * CONFIG.IGTF_PORCENTAJE * 2n + 100n) / 200n : 0n;
  const totalPagar = neto + igtf;
  const bsPagar = neto - igtfBase;           // parte que se paga en bolívares
  const divisasPagarBs = igtfBase + igtf;     // parte que se paga en divisas (con su IGTF), en Bs.

  const refCodigo = isForeign(draft.referencia) ? draft.referencia : 'USD';
  const referencia = foreignReference(totalPagar, refCodigo, ctx.tasas);

  const errores = [];
  const r = draft.receptor ?? {};
  if (!rifValido(r.rif)) errores.push('Indica un RIF o cédula válido del cliente (ej.: J-12345678-9).');
  if (!String(r.nombre ?? '').trim()) errores.push('Indica el nombre o razón social del cliente.');
  if (items.length === 0) errores.push('Agrega al menos un ítem.');
  items.forEach((it, i) => {
    if (!String(it.descripcion ?? '').trim()) errores.push(`El ítem ${i + 1} necesita descripción.`);
    if (!(parseQuantity(it.cantidad) > 0n)) errores.push(`El ítem ${i + 1} necesita una cantidad mayor que 0.`);
    if (!(parseAmount(it.precio) > 0n)) errores.push(`El ítem ${i + 1} necesita un precio mayor que 0.`);
  });
  manuales.forEach(p => { const e = promoError(p, items, tipo); if (e) errores.push(e); });
  if (divisaBs > neto && neto >= 0n) errores.push('Lo pagado en divisas supera el total de la factura.');
  if (forma === 'MIXTO' && pagos.length === 0) errores.push('Escribe cuánto paga en divisas.');
  if (condicion === 'CREDITO' && !(dias > 0)) errores.push('Indica cuántos días de crédito das.');

  return { tipo, lines, groups, base, iva, promos, promosTotal, neto, igtf, igtfBase, totalPagar, bsPagar, divisasPagarBs, divisa, divisaC, divisaBs, tasa, pagos, referencia, errores, forma, condicion, dias, medio, banco };
}

/** Documento listo para guardar (números en Bs. con 2 decimales). El número y el control los asigna el almacén. */
export function construirDocumento(draft, ctx, emisor, ahoraIso = new Date().toISOString()) {
  const c = calcular(draft, ctx);
  const items = c.lines.map((l, i) => ({
    linea: i + 1, descripcion: l.descripcion, cantidad: Number(parseQuantity(l.cantidad)) / 1e6,
    precio: aBs(parseAmount(draft.items[i].precio)), alicuota: l.aliquot, monto: aBs(l.amountBs), regalo: !!draft.items[i].regalo,
  }));
  const grupos = c.groups.map(g => ({ alicuota: g.aliquot, etiqueta: g.label, base: aBs(g.base), iva: aBs(g.vat), adicional: aBs(g.additional) }));
  const doc = {
    emisor: { rif: emisor.rif, nombre: emisor.nombre, domicilio: emisor.domicilio, tipo: c.tipo },
    receptor: { rif: formatearRif(draft.receptor.rif), nombre: draft.receptor.nombre.trim(), contribuyente: draft.receptor.contribuyente !== false },
    fechaEmision: ahoraIso, items, promociones: c.promos.map(p => ({ descripcion: p.descripcion, monto: aBs(p.montoC), lineaRegalo: draft.items.findIndex(i => i.key === p.itemKey) + 1 })),
    totales: {
      subtotal: aBs(c.base), ivaTotal: aBs(c.iva), porAlicuota: grupos, promociones: aBs(c.promosTotal), totalNeto: aBs(c.neto),
      igtf: aBs(c.igtf), totalPagar: aBs(c.totalPagar),
    },
    pago: { formaPago: c.forma, medioPago: c.medio, banco: c.banco || null, condicionPago: c.condicion, diasCredito: c.condicion === 'CREDITO' ? c.dias : null, bs: aBs(c.bsPagar), divisa: c.divisa, divisaMonto: aBs(c.divisaC), divisaBs: aBs(c.igtfBase), tasa: formatRate(c.tasa).replace('.', '').replace(',', '.'),
      lineas: c.pagos.map(p => ({ divisa: p.divisa, monto: aBs(p.montoC), tasa: formatRate(rateOf(p.divisa, ctx.tasas)), bs: aBs(p.bs) })) },
    // El equivalente en divisas queda guardado en la factura: aunque cambie la tasa, no se recalcula.
    monedaReferencia: { codigo: c.referencia.codigo, tasa: c.referencia.tasa, totalDivisa: aBs(c.referencia.totalDivisa), fechaTasa: BCV_RATES_DATE },
    leyendas: leyendasDe(c.tipo),
    estado: 'EMITIDO',
  };
  return doc;
}
export function leyendasDe(tipo) {
  const ls = [];
  if (esFormal(tipo)) ls.push(leyendaFormal());
  ls.push(leyendaNorma());
  return ls;
}
/** Leyenda de divisas de un documento ya emitido (usa lo guardado, no la tasa de hoy). */
export function leyendaDivisasDoc(doc) {
  const r = doc.monedaReferencia;
  return r ? leyendaDivisas({ codigo: r.codigo, tasa: r.tasa, totalDivisa: aCents(r.totalDivisa) }) : leyendaDivisas(null);
}

/* ---------- Notas de crédito y de débito ---------- */
export const NC_CASOS = [
  { value: 'DEVOLUCION', label: 'Devolución de bienes o servicios', help: 'Indica cuántas unidades devuelve tu cliente en cada ítem. Se acredita esa cantidad al precio unitario de la factura.' },
  { value: 'ANULACION', label: 'Anulación de factura', help: 'Se acredita todo lo que queda por acreditar de la factura: todas las líneas, con sus cantidades pendientes.' },
  { value: 'ERROR_PRECIO', label: 'Error en el precio', help: 'Indica cuántas unidades tienen el precio errado y cuánto se cobró de más por unidad, sin IVA.' },
];
export const NC_MOTIVO_DEFECTO = 'Ajuste';
export const NC_MOTIVO_MAX = 250;
// Los descuentos posteriores a la venta NO se documentan con nota de crédito.
export const NC_PROHIBIDO = /descuento|rebaja|bonificaci[oó]n/i;
export const ND_MOTIVOS = [
  { value: 'ERROR_PRECIO', label: 'Error en el precio (facturé de menos)' },
  { value: 'SERVICIOS_NO_INCLUIDOS', label: 'Servicios o ítems no incluidos' },
  { value: 'INTERESES_CARGOS', label: 'Intereses o cargos adicionales' },
];
const r3 = x => Math.round((Number(x) || 0) * 1000) / 1000;
const parseNum = v => { const s = String(v ?? '').trim(); return s ? Number(s.replace(/\./g, '').replace(',', '.')) || 0 : 0; };
const vigente = d => d.estado !== 'ANULADO';

/** Notas de crédito vigentes sobre la factura y lo que ya acreditaron: por línea y en total (saldo de base imponible). */
export function consumoNC(factura, docs) {
  const notas = (docs ?? []).filter(d => d.tipo === 'NOTA_CREDITO' && vigente(d) && d.referencia?.id === factura.id)
    .sort((a, b) => String(a.fechaEmision).localeCompare(String(b.fechaEmision)));
  const porLinea = new Map(factura.items.map(i => [i.linea, { cant: 0, base: 0 }]));
  let base = 0;
  for (const nc of notas) {
    base += Number(nc.totales?.subtotal) || 0;
    for (const it of nc.items ?? []) {
      const c = porLinea.get(it.lineaFactura);
      if (!c) continue;
      c.base += Number(it.monto) || 0;
      // Solo devoluciones y anulaciones consumen unidades; un error de precio no «devuelve» unidades.
      if (nc.tipoAjuste === 'DEVOLUCION' || nc.tipoAjuste === 'ANULACION') c.cant += Number(it.cantidad) || 0;
    }
  }
  const lineas = new Map(factura.items.map(i => {
    const c = porLinea.get(i.linea);
    return [i.linea, { cant: r3(Math.max(0, i.cantidad - c.cant)), base: r2(Math.max(0, i.monto - c.base)), devuelto: r3(c.cant), acreditado: r2(c.base) }];
  }));
  const baseFactura = r2(factura.totales.subtotal);
  return { notas, lineas, baseFactura, acreditado: r2(base), saldo: r2(Math.max(0, baseFactura - base)) };
}

/** Una línea de una nota de crédito según el caso. d = { cant, precio } escritos por el usuario. */
export function lineaNC(caso, item, disp, d = {}) {
  const precioFact = Number(item.precio) || 0;
  if (caso === 'ANULACION') {
    if (disp.base <= 0) return null;
    const q = disp.cant > 0 ? disp.cant : item.cantidad;
    return { cantidad: q, precio: r2(disp.base / q), monto: disp.base, error: null };
  }
  const q = parseNum(d.cant);
  if (!(q > 0)) return { cantidad: 0, precio: 0, monto: 0, error: caso === 'DEVOLUCION' ? 'Indica cuántas unidades se devuelven.' : 'Indica cuántas unidades tienen el precio errado.' };
  if (r3(q) !== q) return { cantidad: 0, precio: 0, monto: 0, error: 'Usa como máximo 3 decimales.' };
  if (caso === 'DEVOLUCION') {
    // Cantidad EXACTA: no puede exceder lo que queda por devolver.
    if (q > disp.cant) return { cantidad: q, precio: precioFact, monto: 0, error: disp.cant > 0 ? `Solo quedan ${disp.cant} por devolver de ${item.cantidad} facturadas.` : 'Ya se devolvieron todas las unidades de esta línea.' };
    const monto = r2(q * precioFact);
    if (monto > disp.base + 0.005) return { cantidad: q, precio: precioFact, monto, error: `Supera el saldo de esta línea (Bs. ${fmt(disp.base)}).` };
    return { cantidad: q, precio: precioFact, monto, error: null };
  }
  // ERROR_PRECIO
  if (q > item.cantidad) return { cantidad: q, precio: 0, monto: 0, error: `La factura tiene ${item.cantidad} unidades en esta línea.` };
  const dif = parseNum(d.precio);
  if (!(dif > 0)) return { cantidad: q, precio: 0, monto: 0, error: 'Indica cuánto se cobró de más por unidad.' };
  if (dif >= precioFact) return { cantidad: q, precio: dif, monto: 0, error: `La diferencia debe ser menor al precio facturado (Bs. ${fmt(precioFact)}). Si no se debía cobrar nada, usa devolución o anulación.` };
  const monto = r2(q * dif);
  if (monto > disp.base + 0.005) return { cantidad: q, precio: dif, monto, error: `Supera el saldo de esta línea (Bs. ${fmt(disp.base)}).` };
  return { cantidad: q, precio: r2(dif), monto, error: null };
}

/** Totales de una nota a partir de sus líneas {item, cantidad, precio, monto}: IVA por alícuota de cada línea (un formal no aplica IVA). */
function totalesNota(factura, lineas) {
  const formal = esFormal(factura.emisor?.tipo);
  const items = lineas.map((l, i) => ({
    linea: i + 1, lineaFactura: l.item.linea, descripcion: l.item.descripcion, cantidad: l.cantidad, precio: l.precio, alicuota: l.item.alicuota, monto: l.monto,
  }));
  const porAlic = ALICUOTAS.flatMap(a => {
    const ls = items.filter(i => i.alicuota === a);
    if (!ls.length) return [];
    const base = ls.reduce((s, i) => s + aCents(i.monto), 0n);
    const v = formal ? { vat: 0n, additional: 0n } : vatOf(base, a);
    return [{ alicuota: a, etiqueta: ALIQUOT_LABEL[a], base: aBs(base), iva: aBs(v.vat), adicional: aBs(v.additional) }];
  });
  const subtotal = r2(porAlic.reduce((s, g) => s + g.base, 0));
  const ivaTotal = r2(porAlic.reduce((s, g) => s + g.iva + g.adicional, 0));
  return { items, totales: { subtotal, ivaTotal, porAlicuota: porAlic, promociones: 0, totalNeto: r2(subtotal + ivaTotal), igtf: 0, totalPagar: r2(subtotal + ivaTotal) } };
}

/**
 * Valida y arma una nota de crédito. sel = { [linea]: { sel:bool, cant, precio } }.
 * Devuelve { error, doc } (doc sin número, control ni fecha).
 */
export function armarNotaCredito({ factura, docs, caso, motivo, sel }) {
  const consumo = consumoNC(factura, docs);
  if (factura.estado === 'ANULADO') return { error: 'La factura está anulada: ya no admite notas.' };
  if (consumo.saldo <= 0) return { error: 'La factura ya no tiene saldo por acreditar: sus notas de crédito suman toda la base imponible.' };
  const m = String(motivo ?? '').trim();
  if (!m) return { error: 'Escribe el motivo de la nota.' };
  if (m.length > NC_MOTIVO_MAX) return { error: `El motivo admite hasta ${NC_MOTIVO_MAX} caracteres.` };
  if (NC_PROHIBIDO.test(m)) return { error: 'Los descuentos posteriores a la venta no se documentan con nota de crédito. Usa devolución, anulación o error en el precio.' };
  const lineas = [];
  for (const item of factura.items) {
    const disp = consumo.lineas.get(item.linea);
    const d = sel?.[item.linea];
    if (caso !== 'ANULACION' && !d?.sel) continue;
    if (caso === 'ANULACION' && disp.base <= 0) continue;
    const l = lineaNC(caso, item, disp, d);
    if (!l) continue;
    if (l.error) return { error: `Línea ${item.linea} («${item.descripcion}»): ${l.error}` };
    lineas.push({ item, ...l });
  }
  if (!lineas.length) return { error: 'Marca al menos un ítem para acreditar.' };
  const t = totalesNota(factura, lineas);
  if (t.totales.subtotal > consumo.saldo + 0.005) return { error: `La base de esta nota (Bs. ${fmt(t.totales.subtotal)}) supera el saldo de la factura (Bs. ${fmt(consumo.saldo)}).` };
  // IGTF en la nota: sin norma definida (pendiente del Equipo Tributario): no se reversa; solo se informa el monto proporcional.
  const igtfFact = Number(factura.totales.igtf) || 0;
  const igtfProporcional = igtfFact > 0 && factura.totales.totalNeto > 0 ? r2(igtfFact * (t.totales.totalPagar / factura.totales.totalNeto)) : 0;
  const nuevoSaldo = r2(consumo.saldo - t.totales.subtotal);
  return {
    error: null, saldoRestante: nuevoSaldo, igtfProporcional,
    doc: {
      tipo: 'NOTA_CREDITO', emisor: factura.emisor, receptor: factura.receptor, items: t.items, promociones: [], totales: t.totales, pago: null,
      monedaReferencia: factura.monedaReferencia ?? null, leyendas: leyendasDe(factura.emisor?.tipo),
      tipoAjuste: caso, motivo: m,
      referencia: { id: factura.id, numero: factura.numero, numeroControl: factura.numeroControl, fecha: factura.fechaEmision, total: factura.totales.totalPagar },
      anulaFactura: caso === 'ANULACION' || nuevoSaldo <= 0 && caso !== 'ERROR_PRECIO', estado: 'EMITIDO',
    },
  };
}

/** Nota de débito: por cada ítem marcado, un «Valor sin IVA». sel = { [linea]: { sel, valor } }. */
export function armarNotaDebito({ factura, motivo, sel, confirmo }) {
  if (factura.estado === 'ANULADO') return { error: 'La factura está anulada: ya no admite notas.' };
  if (!ND_MOTIVOS.some(x => x.value === motivo)) return { error: 'Elige el motivo de la nota de débito.' };
  const lineas = [];
  for (const item of factura.items) {
    const d = sel?.[item.linea];
    if (!d?.sel) continue;
    const valor = parseNum(d.valor);
    if (!(valor > 0)) return { error: `Línea ${item.linea} («${item.descripcion}»): indica el valor sin IVA.` };
    if (Math.round(valor * 100) / 100 !== valor) return { error: `Línea ${item.linea}: usa como máximo 2 decimales.` };
    lineas.push({ item, cantidad: 1, precio: valor, monto: valor });
  }
  if (!lineas.length) return { error: 'Marca al menos un ítem para ajustar.' };
  if (!confirmo) return { error: 'Confirma el motivo y los montos.' };
  const t = totalesNota(factura, lineas);
  return {
    error: null,
    doc: {
      tipo: 'NOTA_DEBITO', emisor: factura.emisor, receptor: factura.receptor, items: t.items, promociones: [], totales: t.totales, pago: null,
      monedaReferencia: factura.monedaReferencia ?? null, leyendas: leyendasDe(factura.emisor?.tipo), motivoCodigo: motivo,
      motivo: ND_MOTIVOS.find(x => x.value === motivo).label,
      referencia: { id: factura.id, numero: factura.numero, numeroControl: factura.numeroControl, fecha: factura.fechaEmision, total: factura.totales.totalPagar },
      estado: 'EMITIDO',
    },
  };
}

/* ---------- Libro de ventas y Reporte X ---------- */
export const TIPO_LIBRO = { FACTURA: 'FAC', NOTA_CREDITO: 'NC', NOTA_DEBITO: 'ND' };
export const SIGNO = { FACTURA: 1, NOTA_DEBITO: 1, NOTA_CREDITO: -1 };   // las ND suman y las NC restan

/** Renglón de libro de un documento: montos con su signo, desglosados por alícuota (IVA 16 % y 15 % adicional separados). */
export function renglonLibro(d) {
  const s = SIGNO[d.tipo] ?? 1, g = a => d.totales.porAlicuota.find(x => x.alicuota === a) ?? { base: 0, iva: 0, adicional: 0 };
  const E = g('E'), R = g('R'), G = g('G'), A = g('A');
  return {
    id: d.id, fecha: d.fechaEmision, tipo: TIPO_LIBRO[d.tipo], numero: d.numero, control: d.numeroControl, afecta: d.referencia?.numero ?? null,
    rif: d.receptor.rif, nombre: d.receptor.nombre, contribuyente: !!d.receptor.contribuyente, anulado: d.estado === 'ANULADO',
    exenta: r2(s * E.base), base16: r2(s * G.base), baseAdic: r2(s * A.base), base8: r2(s * R.base),
    iva16: r2(s * (G.iva + A.iva)), iva16General: r2(s * G.iva), iva16Adic: r2(s * A.iva), ivaAdicional: r2(s * A.adicional), iva8: r2(s * R.iva),
    total: r2(s * d.totales.totalNeto), igtf: r2(s * (d.totales.igtf || 0)), promociones: r2(s * (d.totales.promociones || 0)),
  };
}
const COLS = ['exenta', 'base16', 'baseAdic', 'base8', 'iva16', 'iva16General', 'iva16Adic', 'ivaAdicional', 'iva8', 'total', 'igtf', 'promociones'];
export function sumarRenglones(rs) {
  const t = Object.fromEntries(COLS.map(c => [c, 0]));
  for (const r of rs) for (const c of COLS) t[c] = r2(t[c] + r[c]);
  return t;
}
/** Libro de ventas de un período (AAAA-MM): separa contribuyentes y no contribuyentes. Las facturas anuladas se listan pero no suman. */
export function libroVentas(docs, periodo) {
  const rs = docs.filter(d => SIGNO[d.tipo] && String(d.fechaEmision).startsWith(periodo))
    .sort((a, b) => String(a.fechaEmision).localeCompare(String(b.fechaEmision)) || a.tipo.localeCompare(b.tipo)).map(renglonLibro);
  const vivos = rs.filter(r => !r.anulado);
  const con = vivos.filter(r => r.contribuyente), sin = vivos.filter(r => !r.contribuyente);
  return { renglones: rs, contribuyentes: rs.filter(r => r.contribuyente), noContribuyentes: rs.filter(r => !r.contribuyente),
    totales: { contribuyentes: sumarRenglones(con), noContribuyentes: sumarRenglones(sin), general: sumarRenglones(vivos) } };
}
/**
 * Resumen estilo Reporte X: el IVA NO se consolida en un solo número, va desglosado por alícuota (16 %, 15 % adicional, 8 %, exento).
 * Es una lectura del período, sin cierre ni reinicio de contadores.
 */
export function reporteX(docs, periodo) {
  const L = libroVentas(docs, periodo), vivos = L.renglones.filter(r => !r.anulado), t = sumarRenglones(vivos);
  const cuenta = tipo => vivos.filter(r => r.tipo === tipo).length;
  return {
    periodo, documentos: { facturas: cuenta('FAC'), notasCredito: cuenta('NC'), notasDebito: cuenta('ND') },
    alicuotas: [
      { clave: 'E', etiqueta: 'Exento', base: t.exenta, iva: 0 },
      { clave: 'R', etiqueta: '8 %', base: t.base8, iva: t.iva8 },
      { clave: 'G', etiqueta: '16 %', base: t.base16, iva: t.iva16General },
      { clave: 'A', etiqueta: '16 % + 15 % adicional', base: t.baseAdic, iva: r2(t.iva16Adic + t.ivaAdicional), detalle: { iva16: t.iva16Adic, adicional15: t.ivaAdicional } },
    ],
    totales: t, ivaTotal: r2(t.iva16 + t.ivaAdicional + t.iva8), baseTotal: r2(t.exenta + t.base16 + t.baseAdic + t.base8),
    contribuyentes: L.totales.contribuyentes, noContribuyentes: L.totales.noContribuyentes,
  };
}

/* ---------- Calendario de obligaciones (REFERENCIAL) ---------- */
// El portal calcula estas fechas como referencia y el calendario oficial por terminal lo publica el SENIAT:
// aquí se usan los mismos supuestos (IVA el 15 de cada mes, o el lunes siguiente si cae en fin de semana).
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function habil(y, m, d) { const f = new Date(y, m, d); if (f.getDay() === 6) f.setDate(d + 2); if (f.getDay() === 0) f.setDate(d + 1); return f; }
export function calendario(anio, terminal = null) {
  const ev = [];
  for (let m = 0; m < 12; m++) ev.push({ fecha: iso(habil(anio, m, 15)), tipo: 'iva', titulo: `IVA de ${MESES[(m + 11) % 12]}`, detalle: 'Declaración y pago' });
  ['Primera', 'Segunda', 'Tercera'].forEach((p, i) => ev.push({ fecha: iso(new Date(anio, 9 + i + 1, 0)), tipo: 'islr', titulo: 'ISLR estimada', detalle: `${p} porción` }));
  ev.push({ fecha: `${anio}-03-31`, tipo: 'islr', titulo: 'ISLR definitiva', detalle: `Ejercicio ${anio - 1}` });
  return ev.map(e => ({ ...e, terminal })).sort((a, b) => a.fecha.localeCompare(b.fecha));
}
export function proximasObligaciones(hoyIso, terminal, n = 5) {
  const y = Number(hoyIso.slice(0, 4));
  return [...calendario(y, terminal), ...calendario(y + 1, terminal)].filter(e => e.fecha >= hoyIso).slice(0, n);
}
export const diasHasta = (hoyIso, fechaIso) => Math.round((Date.parse(fechaIso + 'T00:00:00') - Date.parse(hoyIso + 'T00:00:00')) / 864e5);
