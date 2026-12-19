/* Documentos recibidos (compras): almacén local, cálculo por documento y libro de compras (art. 74 y resumen del art. 75).
 *
 * Un documento recibido guarda sus montos POSITIVOS y por valor; el signo lo pone el tipo (las notas de crédito restan, las de
 * débito suman). Tipos: FAC factura · ND nota de débito · NC nota de crédito · IMP planilla de importación.
 * Los datos de demostración siguen mock/books.mjs de snt-web (proveedores, facturas, NC, importación, transacciones 01-04 e
 * IVA retenido) y se reparten entre el mes actual y el anterior. La retención de IVA de un documento la fija el módulo de
 * retenciones (marcarRetencion) o la siembra de demostración. */
import * as F from './fiscal.js';
import { montosVacios, sumar, resumenCompras } from './libros.js';
import { lineaVacia, hoyCaracas, sumaMesPeriodo } from './retenciones.js';

export const CLAVE = 'snt-app.compras.v1';
export const FILTROS_TIPO = [['TODOS', 'Todos'], ['FAC', 'Facturas'], ['NC', 'Notas de crédito'], ['ND', 'Notas de débito'], ['IMP', 'Importación']];

const C = v => { const c = F.parseAmount(Number(v) || 0); return c < 0n ? -c : c; };
const divR = (a, b) => (a * 2n + b) / (2n * b);
const aBs = c => Number(c) / 100;
const nz = x => (x === 0 ? 0 : x);

/** Montos de un documento con su signo, por columna del libro de compras (art. 74), más IVA causado y estado de retención. */
export function calcularDoc(d) {
  const imp = d.tipo === 'IMP' || !!d.importacion, sg = d.tipo === 'NC' ? -1 : 1;
  const a = Object.fromEntries(Object.keys(montosVacios()).map(k => [k, 0n]));
  let total = 0n;
  for (const l of d.lineas ?? []) {
    const al = Number(l.alic) || 0, b = C(l.base), iva = divR(b * BigInt(Math.round(al * 100)), 10000n);
    total += b + iva;
    if (imp) { a.baseImp += b; a.ivaImp += iva; }
    else if (al === 16) { a.base16 += b; a.iva16 += iva; }
    else if (al === 8) { a.base8 += b; a.iva8 += iva; }
    else if (al === 31) { const g = divR(b * 1600n, 10000n); a.baseAd += b; a.iva16Ad += g; a.iva15Ad += iva - g; }
    else a.exentas += b;
  }
  a.exentas += C(d.exentas); a.sinDerecho += C(d.sinDerecho);
  total += C(d.exentas) + C(d.sinDerecho);
  a.noGravadas = a.exentas + a.sinDerecho; a.total = total; a.retenido = C(d.retencion?.monto);
  const m = Object.fromEntries(Object.entries(a).map(([k, v]) => [k, k === 'retenido' ? aBs(v) : nz(sg * aBs(v))]));
  const ivaCausado = nz(sg * aBs(a.iva16 + a.iva8 + a.iva16Ad + a.iva15Ad));
  const retenible = d.tipo !== 'IMP' && !imp && ivaCausado !== 0;
  return {
    montos: m, total: m.total, ivaCausado, ivaImportacion: m.ivaImp, base: nz(sg * aBs(a.base16 + a.base8 + a.baseAd + a.baseImp)),
    retenible, estadoRet: d.retencion ? 'EMITIDA' : retenible ? 'PENDIENTE' : 'NA',
  };
}

/** Libro de compras de un período (AAAA-MM): orden cronológico (art. 71), columnas del art. 74 y cuadro resumen (art. 75). */
export function construirLibro(docs, periodo) {
  const del = docs.map((d, i) => ({ d, i })).filter(x => String(x.d.fecha).startsWith(periodo))
    .sort((p, q) => String(p.d.fecha).localeCompare(String(q.d.fecha)) || p.i - q.i).map(x => x.d);
  const renglones = del.map((d, i) => ({
    id: d.id, n: i + 1, fecha: d.fecha, tipo: d.tipo, numero: d.numero, control: d.control ?? '', afecta: d.afecta ?? '', rif: d.rif, nombre: d.nombre,
    contribuyente: null, anulado: false, tt: d.tt ?? '01', ret: d.retencion ? { numero: d.retencion.numero, fecha: d.retencion.fecha, monto: d.retencion.monto } : null,
    montos: calcularDoc(d).montos, enlace: `#/recibido/${d.id}`,
  }));
  return { periodo, documentos: renglones.length, renglones, totales: sumar(renglones), resumen: resumenCompras(renglones) };
}

/* ---------- De un documento recibido a líneas de comprobante de retención ---------- */
/** Líneas de retención de IVA de un documento: una por alícuota gravada; lo exento y lo «sin derecho» va en la primera. [] si no hay IVA. */
export function lineasRetencionIva(d) {
  if (d.tipo === 'IMP' || d.importacion) return [];
  const por = new Map(); let sin = C(d.exentas) + C(d.sinDerecho);
  for (const l of d.lineas ?? []) {
    const al = Number(l.alic) || 0, b = C(l.base);
    if (al > 0) por.set(al, (por.get(al) ?? 0n) + b); else sin += b;
  }
  return [...por].filter(([, b]) => b > 0n).map(([al, b], i) => ({
    ...lineaVacia('IVA'), fecha: d.fecha, tipoDoc: d.tipo === 'NC' || d.tipo === 'ND' ? d.tipo : 'FAC', numeroFactura: d.numero, numeroControl: d.control ?? '',
    tipoTrans: d.tt ?? '01', afecta: d.afecta ?? '', base: F.fmt(aBs(b)), sinDerecho: i === 0 && sin > 0n ? F.fmt(aBs(sin)) : '', alicuota: String(al), origen: d.id,
  }));
}
/** Línea de retención de ISLR: base = valor del servicio sin IVA (bases + exentas + sin derecho). [] si no hay base. */
export function lineasRetencionIslr(d) {
  if (d.tipo === 'IMP' || d.importacion) return [];
  const b = (d.lineas ?? []).reduce((s, l) => s + C(l.base), 0n) + C(d.exentas) + C(d.sinDerecho);
  return b > 0n ? [{ ...lineaVacia('ISLR'), fecha: d.fecha, numeroFactura: d.numero, numeroControl: d.control ?? '', base: F.fmt(aBs(b)), origen: d.id }] : [];
}

/* ---------- Datos de demostración ---------- */
const sumaDias = (iso, n) => { const f = new Date(`${iso}T00:00:00Z`); f.setUTCDate(f.getUTCDate() + n); return f.toISOString().slice(0, 10); };
/** Documentos de demostración. El mes actual reparte los días de mock/books.mjs hasta «hoy»; el anterior va completo. `_ret` marca los que ya tienen comprobante. */
export function semilla(hoyIso) {
  const per = hoyIso.slice(0, 7), ant = sumaMesPeriodo(per, -1), dh = Number(hoyIso.slice(8, 10)) || 1;
  const esc = d => Math.max(1, Math.min(dh, Math.round(d * dh / 30)));
  const dd = n => String(n).padStart(2, '0');
  const doc = (id, mes, dia, tipo, numero, control, rif, nombre, x = {}) => ({
    id, fecha: `${mes}-${dd(mes === per ? esc(dia) : Math.min(dia, 28))}`, tipo, numero, control, afecta: '', tt: '01', rif, nombre,
    exentas: 0, sinDerecho: 0, lineas: [], retencion: null, ...x,
  });
  return [
    doc('rc-a1', ant, 8, 'FAC', 'A-000101', '00-00012101', 'J-29999888-1', 'Papelería Central, C.A.', { lineas: [{ alic: 16, base: 180 }], _ret: 2 }),
    doc('rc-a2', ant, 15, 'FAC', 'B-000031', '00-00067411', 'J-31234567-8', 'Electro Hogar, C.A.', { lineas: [{ alic: 16, base: 420 }] }),
    doc('rc-a3', ant, 19, 'IMP', 'C-2026-00391', '', 'G-20000303-0', 'Aduana Principal de La Guaira', { importacion: true, lineas: [{ alic: 16, base: 1200 }] }),
    doc('rc-a4', ant, 26, 'FAC', 'F-000220', '00-00001040', 'J-40777888-9', 'Licores del Este, C.A.', { lineas: [{ alic: 31, base: 300 }], _ret: 1 }),
    doc('rc-1', per, 2, 'FAC', 'A-000123', '00-00012345', 'J-29999888-1', 'Papelería Central, C.A.', { lineas: [{ alic: 16, base: 250 }], _ret: 2 }),
    doc('rc-2', per, 6, 'IMP', 'C-2026-00456', '', 'G-20000303-0', 'Aduana Principal de La Guaira', { importacion: true, lineas: [{ alic: 16, base: 3000 }] }),
    doc('rc-3', per, 9, 'FAC', 'B-000045', '00-00067890', 'J-31234567-8', 'Electro Hogar, C.A.', { exentas: 120, lineas: [{ alic: 16, base: 800 }] }),
    doc('rc-4', per, 14, 'NC', 'NC-000010', '00-00067901', 'J-31234567-8', 'Electro Hogar, C.A.', { afecta: 'B-000045', tt: '04', lineas: [{ alic: 16, base: 100 }] }),
    doc('rc-9', per, 16, 'FAC', 'H-000031', '00-00045512', 'V-09876543-2', 'Arq. Luisa Fernández', { descripcion: 'Honorarios profesionales: proyecto de remodelación', lineas: [{ alic: 16, base: 1000 }] }),
    doc('rc-5', per, 18, 'FAC', '000789', '00-00000789', 'V-15555666-0', 'Taller Mecánico Rodríguez', { sinDerecho: 450, descripcion: 'Mantenimiento de la camioneta de reparto' }),
    doc('rc-6', per, 22, 'ND', 'ND-000003', '00-00012399', 'J-29999888-1', 'Papelería Central, C.A.', { afecta: 'A-000123', lineas: [{ alic: 16, base: 50 }] }),
    doc('rc-8', per, 24, 'FAC', 'D-004517', '00-00098231', 'J-50111222-3', 'Servicios Integrales Delta, C.A.', { exentas: 20, lineas: [{ alic: 16, base: 400 }, { alic: 8, base: 100 }] }),
    doc('rc-7', per, 27, 'FAC', '0001122', '00-00001122', 'J-40777888-9', 'Licores del Este, C.A.', { lineas: [{ alic: 31, base: 600 }], _ret: 1 }),
  ];
}

/* ---------- Almacén ---------- */
export function crearCompras(app, storage = globalThis.localStorage) {
  let docs = null;
  const cache = new WeakMap();
  const hoy = () => hoyCaracas(app?.hoy?.() ?? new Date());
  const leer = () => { try { const j = JSON.parse(storage?.getItem(CLAVE) ?? 'null'); return Array.isArray(j) ? j : null; } catch { return null; } };
  const persistir = () => { try { storage?.setItem(CLAVE, JSON.stringify(docs)); } catch { /* sin almacenamiento */ } };
  const ver = d => { let v = cache.get(d); if (!v) { v = { ...d, calc: calcularDoc(d) }; cache.set(d, v); } return v; };
  const porFecha = (a, b) => String(b.fecha).localeCompare(String(a.fecha));

  const api = {
    /** Más recientes primero, con `calc` (montos con signo, IVA causado y estadoRet: NA | PENDIENTE | EMITIDA). */
    listar: () => [...docs.map((d, i) => ({ d, i }))].sort((p, q) => porFecha(p.d, q.d) || q.i - p.i).map(x => ver(x.d)),
    obtener: id => { const d = docs.find(x => x.id === id); return d ? ver(d) : null; },
    /** Documentos de un período en orden cronológico. */
    delPeriodo: periodo => docs.map((d, i) => ({ d, i })).filter(x => String(x.d.fecha).startsWith(periodo)).sort((p, q) => -porFecha(p.d, q.d) || p.i - q.i).map(x => ver(x.d)),
    libro: periodo => construirLibro(docs, periodo),
    resumen: () => ({ total: docs.length, sinRetencion: docs.filter(d => ver(d).calc.estadoRet === 'PENDIENTE').length }),
    agregar(d) { const n = { exentas: 0, sinDerecho: 0, lineas: [], retencion: null, tt: '01', afecta: '', registradoEl: new Date().toISOString(), ...d, id: d.id ?? `rc-${Date.now().toString(36)}-${docs.length}` }; docs = [...docs, n]; persistir(); return ver(n); },
    /** La llama el módulo de retenciones: porDoc = { [idDocumento]: montoRetenido } */
    marcarRetencion(porDoc, comp) {
      docs = docs.map(d => (porDoc[d.id] != null ? { ...d, retencion: { id: comp.id, numero: comp.numero, fecha: comp.fecha, monto: porDoc[d.id] } } : d));
      persistir();
    },
    quitarRetencion(id) { docs = docs.map(d => (d.retencion?.id === id ? { ...d, retencion: null } : d)); persistir(); },
    reiniciar({ conDatos = false } = {}) {
      docs = [];
      if (conDatos) {
        const hoyIso = hoy(), perfil = app?.store?.perfil ?? {};
        docs = semilla(hoyIso).map(({ _ret, ...d }, i, todos) => {
          if (_ret == null || !app?.retenciones?.guardar) return d;
          let fecha = sumaDias(d.fecha, _ret); if (fecha > hoyIso) fecha = hoyIso;
          const c = app.retenciones.guardar({
            tipo: 'IVA', fecha, periodo: fecha.slice(0, 7), pct: 75, agente: { nombre: perfil.nombre ?? '', rif: perfil.rif ?? '', domicilio: perfil.domicilio ?? 'Caracas' },
            sujeto: { rif: d.rif, nombre: d.nombre, persona: 'PJD' }, lineas: lineasRetencionIva(d),
          }, { demo: true });
          return { ...d, retencion: { id: c.id, numero: c.numero, fecha, monto: c.totales.retenido } };
        });
      }
      persistir();
    },
  };
  docs = leer();
  if (!docs) api.reiniciar({ conDatos: true });
  return api;
}
