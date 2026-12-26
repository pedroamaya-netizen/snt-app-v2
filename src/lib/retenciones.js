/* Comprobantes de retención (IVA e ISLR): reglas puras + almacén local.
 *
 * Mismas reglas que el portal (Retention.proto.js de snt-web); los criterios están por validar con el Equipo Tributario:
 *  - IVA (Prov. SNAT/2015/0049): solo contribuyentes ESPECIALES (agentes de retención). Número de 14 dígitos AAAAMMSSSSSSSS.
 *    Retiene el 75 % o el 100 % del IVA causado; las notas de crédito restan. Se entrega dentro de los 2 primeros días hábiles de
 *    la quincena siguiente (plazo orientativo: no considera feriados).
 *  - ISLR (Decreto 1.808): base sujeta × % − sustraendo. El sustraendo (83,3334 UT × tarifa) solo aplica a persona natural
 *    residente con tarifa del 1 % o 3 %. La UT sale de fiscal.js (CONFIG.UT_BS).
 * La matemática usa céntimos enteros (BigInt): con montos de 12 dígitos la coma flotante ya se equivocaría de céntimo. */
import { CONFIG, parseAmount, fmt, r2, aCents } from './fiscal.js';

export const CLAVE = 'snt-app.retenciones.v1';

/* ---------- Catálogos ---------- */
export const TIPOS = {
  IVA: { label: 'Retención de IVA', corto: 'IVA', base: 'Prov. SNAT/2015/0049', titulo: 'COMPROBANTE DE RETENCIÓN DEL IMPUESTO AL VALOR AGREGADO' },
  ISLR: { label: 'Retención de ISLR', corto: 'ISLR', base: 'Decreto 1.808', titulo: 'COMPROBANTE DE RETENCIÓN DEL IMPUESTO SOBRE LA RENTA' },
};
/** v = valor guardado; bp = alícuota en centésimas de punto (1600 = 16 %). Nunca «31 %»: la etiqueta es «16 % + 15 %». */
export const ALICUOTAS = [{ v: '16', label: '16 %', bp: 1600n }, { v: '8', label: '8 %', bp: 800n }, { v: '31', label: '16 % + 15 %', bp: 3100n }, { v: '0', label: 'Exento', bp: 0n }];
export const TRANSACCIONES = [['01', 'Registro'], ['02', 'Complemento'], ['03', 'Anulación'], ['04', 'Ajuste']];
export const CONCEPTOS = [['053', 'Honorarios profesionales'], ['055', 'Servicios de contratistas'], ['071', 'Fletes'], ['OTRO', 'Otro concepto del Decreto 1.808']];
export const PERSONAS = [['PNR', 'Persona natural residente'], ['PNNR', 'Persona natural no residente'], ['PJD', 'Persona jurídica domiciliada'], ['PJND', 'Persona jurídica no domiciliada']];
export const PCT_ISLR = [1, 2, 3, 5];
/** Porcentajes que admite cada concepto (los mismos del servidor de demostración); «Otro» admite cualquiera. */
export const PCT_POR_CONCEPTO = { '053': [1, 3, 5], '055': [1, 2], '071': [1, 3] };
export const pctDe = concepto => PCT_POR_CONCEPTO[concepto] ?? PCT_ISLR;
export const SIN_MONTO = 'Con este concepto y porcentaje el sustraendo cubre la retención: no hay nada que retener.';
export const PCT_IVA = [75, 100];
export const TIPOS_DOC = [['FAC', 'Factura'], ['ND', 'Nota de débito'], ['NC', 'Nota de crédito']];
export const RIF_LETRAS = ['V', 'E', 'J', 'G', 'P'];
export const SUSTRAENDO_UT = 83.3334;

/* ---------- Utilidades ---------- */
const absC = v => { const c = parseAmount(v); return c < 0n ? -c : c; };
const divR = (a, b) => (a * 2n + b) / (2n * b);                 // división entera, mitad hacia arriba (a ≥ 0)
const aBs = c => Number(c) / 100;
const nz = x => (x === 0 ? 0 : x);                              // evita −0 (rompe las comparaciones estrictas)
const sumaC = (lineas, k) => lineas.reduce((s, x) => s + aCents(x.calc[k] ?? 0), 0n);
export { r2 };

/** Texto de un campo de monto → solo dígitos y una coma; hasta 13 enteros y 2 decimales (cabe en céntimos exactos). */
export function limpiarMonto(s) {
  const t = String(s ?? '').replace(/[^\d,]/g, '').replace(/,(?=.*,)/g, '');
  const [ent, dec] = t.split(',');
  const e = ent.slice(0, 13);
  return dec === undefined ? e : `${e},${dec.slice(0, 2)}`;
}
export const montoNum = v => aBs(absC(v));
export const hoyCaracas = (d = new Date()) => new Date(d.getTime() - 4 * 3600e3).toISOString().slice(0, 10);
export const sumaMesPeriodo = (p, d) => { const [y, m] = p.split('-').map(Number); const f = new Date(Date.UTC(y, m - 1 + d, 1)); return `${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, '0')}`; };
/** Últimos `n` períodos (AAAA-MM), del más reciente al más antiguo. */
export const ultimosPeriodos = (hoyIso, n = 6) => Array.from({ length: n }, (_, i) => sumaMesPeriodo(hoyIso.slice(0, 7), -i));

/** «J-30123456-7» → { rifTipo: 'J', rifNum: '301234567' } */
export function partirRif(rif) {
  const s = String(rif ?? '').trim().toUpperCase().replace(/[\s-]/g, '');
  const m = /^([A-Z])(\d+)$/.exec(s);
  return m ? { rifTipo: RIF_LETRAS.includes(m[1]) ? m[1] : 'J', rifNum: m[2].slice(0, 10) } : { rifTipo: 'J', rifNum: '' };
}
/** Letra + dígitos → RIF con guiones. Con 9 o más dígitos el último es el dígito verificador; con menos es una cédula. */
export function armarRif(tipo, num) {
  const d = String(num ?? '').replace(/\D/g, '');
  if (!d) return '';
  return d.length >= 9 ? `${tipo}-${d.slice(0, -1)}-${d.slice(-1)}` : `${tipo}-${d}`;
}
export const rifSujetoValido = (tipo, num) => RIF_LETRAS.includes(tipo) && /^\d{6,10}$/.test(String(num ?? ''));

/* ---------- Cálculo ---------- */
/** IVA de una línea. Notas de crédito restan. Devuelve números en Bs. (2 decimales): { base, sinDerecho, iva, total, retenido }. */
export function calcularIva(l, pct) {
  const sg = l.tipoDoc === 'NC' ? -1 : 1;
  const base = absC(l.base), sin = absC(l.sinDerecho);
  const bp = (ALICUOTAS.find(a => a.v === String(l.alicuota)) ?? ALICUOTAS[3]).bp;
  const iva = divR(base * bp, 10000n);
  const ret = divR(iva * BigInt(Math.round(Number(pct) || 0)), 100n);
  return { base: nz(sg * aBs(base)), sinDerecho: nz(sg * aBs(sin)), iva: nz(sg * aBs(iva)), total: nz(sg * aBs(base + iva + sin)), retenido: nz(sg * aBs(ret)) };
}
/** ISLR de una línea: base × % − sustraendo. El sustraendo solo es para persona natural residente al 1 % o 3 %. */
export function calcularIslr(l, persona, ut = CONFIG.UT_BS) {
  const base = absC(l.base), pct = Math.round(Number(l.pct) || 0);
  const bruto = divR(base * BigInt(pct), 100n);
  const utC = parseAmount(ut);
  const sust = persona === 'PNR' && (pct === 1 || pct === 3) ? divR(utC * 833334n * BigInt(pct), 1_000_000n) : 0n;
  const ret = bruto > sust ? bruto - sust : 0n;
  return { base: aBs(base), pct, bruto: aBs(bruto), sustraendo: aBs(sust), retenido: aBs(ret) };
}
export function totalizar(tipo, lineas) {
  const s = k => nz(aBs(sumaC(lineas, k)));
  return tipo === 'IVA'
    ? { total: s('total'), sinDerecho: s('sinDerecho'), base: s('base'), iva: s('iva'), retenido: s('retenido') }
    : { base: s('base'), bruto: s('bruto'), sustraendo: s('sustraendo'), retenido: s('retenido') };
}
/** Calcula todas las líneas de un borrador/comprobante y sus totales. */
export function calcular(c, ut = CONFIG.UT_BS) {
  const lineas = (c.lineas ?? []).map(l => ({ ...l, calc: c.tipo === 'IVA' ? calcularIva(l, c.pct) : calcularIslr(l, c.sujeto?.persona, ut) }));
  return { lineas, totales: totalizar(c.tipo, lineas) };
}

/** Plazo orientativo del comprobante de IVA: 2 días hábiles después de terminar la quincena en que se practicó la retención. */
export function plazoIva(fechaIso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(fechaIso ?? ''));
  if (!m) return null;
  const y = +m[1], mo = +m[2] - 1, d = +m[3];
  const fin = new Date(Date.UTC(y, d <= 15 ? mo : mo + 1, d <= 15 ? 15 : 0));
  for (let n = 0; n < 2;) { fin.setUTCDate(fin.getUTCDate() + 1); const w = fin.getUTCDay(); if (w !== 0 && w !== 6) n++; }
  return fin.toISOString().slice(0, 10);
}
const secuencia = numero => Number(String(numero ?? '').replace(/\D/g, '').slice(6)) || 0;
/** IVA: AAAAMM + 8 dígitos correlativos (14). ISLR: AAAAMM-000000. El correlativo continúa por tipo. */
export function numeroSiguiente(tipo, fechaIso, lista) {
  const seq = lista.filter(d => d.tipo === tipo).reduce((mx, d) => Math.max(mx, secuencia(d.numero)), 0) + 1;
  const [yy, mm] = String(fechaIso).split('-');
  return tipo === 'IVA' ? `${yy}${mm}${String(seq).padStart(8, '0')}` : `${yy}${mm}-${String(seq).padStart(6, '0')}`;
}

/* ---------- Borradores y validación ---------- */
export const lineaVacia = tipo => (tipo === 'IVA'
  ? { fecha: '', numeroFactura: '', numeroControl: '', tipoDoc: 'FAC', tipoTrans: '01', afecta: '', base: '', sinDerecho: '', alicuota: '16', origen: '' }
  : { fecha: '', numeroFactura: '', numeroControl: '', concepto: '', base: '', pct: '', origen: '' });
export function borradorVacio(tipo, hoyIso, agente = {}) {
  return {
    tipo, paso: 0, fecha: hoyIso, periodo: hoyIso.slice(0, 7), periodoManual: false, pct: 75, agDom: agente.domicilio ?? '',
    sujeto: { rifTipo: 'J', rifNum: '', nombre: '', domicilio: '', persona: 'PJD' }, lineas: [lineaVacia(tipo)], intento: false, confirmo: false,
  };
}
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Errores por campo (vacío = válido). Claves: fecha, agDom, rif, nombre, lineas, y por línea f/n/c/b/k/p + índice. */
export function validar(c) {
  const e = {}, iva = c.tipo === 'IVA';
  if (!FECHA_RE.test(String(c.fecha ?? ''))) e.fecha = 'Indica la fecha de emisión.';
  if (!String(c.agente?.domicilio ?? c.agDom ?? '').trim()) e.agDom = 'Escribe tu domicilio fiscal.';
  const sj = c.sujeto ?? {};
  const rifOk = sj.rifNum != null ? rifSujetoValido(sj.rifTipo, sj.rifNum) : /^[VEJGPC]-?\d{6,9}(-?\d)?$/i.test(String(sj.rif ?? '').trim());
  if (!rifOk) e.rif = `Escribe el RIF del ${iva ? 'proveedor' : 'beneficiario'} (ej.: J-30123456-7).`;
  if (!String(sj.nombre ?? '').trim()) e.nombre = 'Escribe el nombre o la razón social.';
  const ls = c.lineas ?? [];
  if (!ls.length) e.lineas = 'Agrega al menos un documento.';
  ls.forEach((x, i) => {
    if (!FECHA_RE.test(String(x.fecha ?? ''))) e[`f${i}`] = 'Indica la fecha del documento.';
    if (!String(x.numeroFactura ?? '').trim()) e[`n${i}`] = 'Indica el número.';
    if (!String(x.numeroControl ?? '').trim()) e[`c${i}`] = 'Indica el número de control.';
    if (!(absC(x.base) > 0n)) e[`b${i}`] = 'Indica la base (mayor que 0).';
    if (!iva && !x.concepto) e[`k${i}`] = 'Elige el concepto.';
    if (!iva && !(Number(x.pct) > 0)) e[`p${i}`] = 'Elige el porcentaje.';
    else if (!iva && x.concepto && !pctDe(x.concepto).includes(Number(x.pct))) e[`p${i}`] = 'Ese porcentaje no corresponde al concepto.';
  });
  return e;
}
/** Qué claves de error corresponden a cada paso del flujo (0 datos · 1 sujeto · 2 documentos). */
export const ERRORES_PASO = [k => k === 'agDom' || k === 'fecha', k => k === 'rif' || k === 'nombre', k => k === 'lineas' || /^[fncbkp]\d+$/.test(k)];

/* ---------- Almacén ---------- */
export function crearRetenciones(app, storage = globalThis.localStorage) {
  const leer = () => { try { const j = JSON.parse(storage?.getItem(CLAVE) ?? 'null'); return Array.isArray(j) ? j : []; } catch { return []; } };
  const persistir = () => { try { storage?.setItem(CLAVE, JSON.stringify(lista)); } catch { /* sin almacenamiento */ } };
  const hoy = () => hoyCaracas(app?.hoy?.() ?? new Date());
  let lista = leer();

  const api = {
    /** Más recientes primero. */
    listar: () => lista,
    obtener: id => lista.find(d => d.id === id) ?? null,
    /** ¿Puede este contribuyente emitir retenciones de IVA? Solo ESPECIAL. */
    puedeIva: () => app?.store?.perfil?.tipo === 'ESPECIAL',
    ut: () => CONFIG.UT_BS,
    calcularIva,
    calcularIslr: (l, persona, ut) => calcularIslr(l, persona, ut ?? CONFIG.UT_BS),
    siguienteNumero: (tipo = 'IVA', fecha = hoy()) => numeroSiguiente(tipo, fecha, lista),
    resumen() { const mes = hoy().slice(0, 7); return { total: lista.length, delMes: lista.filter(d => String(d.fechaEmision).startsWith(mes)).length }; },
    /** Comprobantes que incluyen un documento recibido. */
    porOrigen: id => lista.filter(d => d.lineas.some(l => l.origen === id)),
    /** Emite y guarda. `c` = { tipo, fechaEmision|fecha, periodo, pct, agente|agDom, sujeto, lineas }. Lanza Error si algo falta. */
    guardar(c, { demo = false } = {}) {
      const tipo = c.tipo === 'ISLR' ? 'ISLR' : 'IVA';
      if (tipo === 'IVA' && !demo && !api.puedeIva()) throw new Error('La retención de IVA solo la emiten los contribuyentes especiales.');
      const perfil = app?.store?.perfil ?? {};
      const fecha = c.fechaEmision ?? c.fecha;
      const sj = c.sujeto ?? {};
      const agente = c.agente ?? { nombre: perfil.nombre ?? '', rif: perfil.rif ?? '', domicilio: String(c.agDom ?? perfil.domicilio ?? '').trim() };
      const primero = Object.values(validar({ ...c, tipo, fecha, agente }))[0];
      if (primero) throw new Error(primero);
      const sujeto = { rif: sj.rif ?? armarRif(sj.rifTipo, sj.rifNum), nombre: String(sj.nombre).trim().slice(0, 200), domicilio: String(sj.domicilio ?? '').trim(), persona: sj.persona ?? 'PJD' };
      const pct = tipo === 'IVA' ? (Number(c.pct) === 100 ? 100 : 75) : undefined;
      const { lineas, totales } = calcular({ tipo, pct, sujeto, lineas: c.lineas.map(l => ({ ...l })) }, CONFIG.UT_BS);
      if (tipo === 'ISLR' && !demo) {
        if (lineas.some(l => l.origen && lista.some(d => d.tipo === 'ISLR' && d.lineas.some(x => x.origen === l.origen)))) throw new Error('Ese documento ya tiene su comprobante de retención de ISLR.');
        if (totales.retenido <= 0) throw new Error(SIN_MONTO);
      }
      const doc = {
        id: `rt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, tipo, numero: numeroSiguiente(tipo, fecha, lista), fechaEmision: fecha,
        periodo: c.periodo ?? fecha.slice(0, 7), pct, agente, sujeto, lineas, totales, emitidoEn: new Date().toISOString(), ...(c.firma ? { firma: c.firma } : {}),
      };
      lista = [doc, ...lista];
      persistir();
      if (tipo === 'IVA' && !demo) {
        const porDoc = {};
        for (const l of lineas) if (l.origen) porDoc[l.origen] = r2((porDoc[l.origen] ?? 0) + Math.abs(l.calc.retenido));
        app?.compras?.marcarRetencion?.(porDoc, { id: doc.id, numero: doc.numero, fecha });
      }
      return doc;
    },
    /** Elimina un comprobante (demostración) y libera los documentos recibidos que cubría. */
    borrar(id) { lista = lista.filter(d => d.id !== id); persistir(); app?.compras?.quitarRetencion?.(id); },
    reiniciar() { lista = []; persistir(); },
  };
  return api;
}

/* ---------- Texto para compartir ---------- */
export const resumenTexto = d => `${TIPOS[d.tipo].label} Nº ${d.numero} · ${d.sujeto.nombre} (${d.sujeto.rif}) · Retenido Bs. ${fmt(d.totales.retenido)}`;
