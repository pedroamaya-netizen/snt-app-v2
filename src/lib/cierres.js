/* Cierre del período (IVA): al terminar el mes se revisan los libros, se declara y se «cierra». El cierre guarda lo que decían los libros ese
 * día. Si después entra un documento de ese mes (p. ej. una factura de contingencia) y los totales cambian, el período «ya no coincide con
 * lo declarado» y hay que presentar una declaración sustitutiva. Local y de demostración: no hay declaración ni envío. */
import * as L from './libros.js';

export const CLAVE = 'snt-app.cierres.v1';
const r2 = L.r2;
const ivaDe = s => r2(s.iva16 + s.iva8 + s.iva16Ad + s.iva15Ad + s.ivaImp);
const vivos = rs => rs.filter(r => !r.anulado);
export const hoyCaracas = (d = new Date()) => new Date(d.getTime() - 4 * 3600e3).toISOString().slice(0, 10);

/** Lo que dicen los libros del período: débito fiscal − crédito fiscal − IVA retenido por los clientes = saldo a pagar (negativo = a favor). */
export function resumenPeriodo(rsVentas, rsCompras) {
  const v = L.sumar(vivos(rsVentas)), c = L.sumar(vivos(rsCompras));
  const debitoFiscal = ivaDe(v), creditoFiscal = ivaDe(c), retenido = r2(v.retenido);
  return { debitoFiscal, creditoFiscal, retenido, saldoAPagar: r2(debitoFiscal - creditoFiscal - retenido), documentos: vivos(rsVentas).length + vivos(rsCompras).length };
}
const igual = (a, b) => ['debitoFiscal', 'creditoFiscal', 'retenido', 'saldoAPagar'].every(k => Math.abs(a[k] - b[k]) < 0.005);

export function crearCierres(app, storage = globalThis.localStorage) {
  const leer = () => { try { const j = JSON.parse(storage?.getItem(CLAVE) ?? 'null'); return j && typeof j === 'object' ? j : {}; } catch { return {}; } };
  let cierres = leer();
  const persistir = () => { try { storage?.setItem(CLAVE, JSON.stringify(cierres)); } catch { /* sin almacenamiento */ } };
  const hoy = () => hoyCaracas(app?.hoy?.() ?? new Date());
  const libros = periodo => ({ v: L.renglonesVentas(app.store.docs, periodo), c: app.compras.libro(periodo).renglones });
  const rif = () => app.store.perfil?.rif ?? '';

  const api = {
    resumen(periodo) { const { v, c } = libros(periodo); return resumenPeriodo(v, c); },
    /** EN_CURSO · TERMINADO (terminó y sigue abierto) · CERRADO (con `requiereSustitutiva` si ya no coincide). */
    estado(periodo) {
      const actual = api.resumen(periodo), cierre = cierres[`${rif()}|${periodo}`] ?? null;
      if (cierre) {
        const posteriores = app.store.docs.filter(d => d.tipo !== 'PROFORMA' && String(d.fechaEmision).startsWith(periodo) && d.registradoEl && d.registradoEl > cierre.cerradoEl).length
          + app.compras.libro(periodo).renglones.filter(r => r.registradoEl && r.registradoEl > cierre.cerradoEl).length;
        return { estado: 'CERRADO', cierre, actual, posteriores, requiereSustitutiva: posteriores > 0 && !igual(actual, cierre.resumen) };
      }
      return { estado: periodo < hoy().slice(0, 7) ? 'TERMINADO' : 'EN_CURSO', cierre: null, actual, posteriores: 0, requiereSustitutiva: false };
    },
    cerrar(periodo) {
      const e = api.estado(periodo);
      if (e.estado === 'CERRADO') throw new Error('Este período ya está cerrado.');
      if (e.estado === 'EN_CURSO') throw new Error('El período termina el último día del mes: ciérralo cuando declares el IVA.');
      cierres = { ...cierres, [`${rif()}|${periodo}`]: { cerradoEl: new Date().toISOString(), resumen: e.actual } };
      persistir(); return cierres[`${rif()}|${periodo}`];
    },
    resumenModulo: () => ({ cerrados: Object.keys(cierres).length }),
    reiniciar() { cierres = {}; persistir(); },
  };
  return api;
}
