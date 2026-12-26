/* Notificaciones: se derivan del estado de la app (pagos, despachos, proformas, compras). Lo leído se guarda solo en este navegador. */
import * as F from './fiscal.js';

const CLAVE = 'snt-app.notif.v1';

export function crearNotificaciones(app, storage = globalThis.localStorage) {
  const leer = () => { try { return new Set(JSON.parse(storage?.getItem(CLAVE)) ?? []); } catch { return new Set(); } };
  let leidas = leer();
  const guardar = () => { try { storage?.setItem(CLAVE, JSON.stringify([...leidas])); } catch { /* sin almacenamiento */ } };
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const cuando = e => (e.dias === 0 ? 'vence hoy' : e.dias === 1 ? 'vence mañana' : e.dias > 1 ? `vence en ${e.dias} días` : e.dias === -1 ? 'venció ayer' : `venció hace ${-e.dias} días`);
  /* Avisos de facturación (demostración): lo último que te llegó de cada tipo, tomado de Recibidos y de tus Emitidos. */
  const RECIBIDO = [['FAC', 'Factura recibida', 'factura'], ['NC', 'Nota de crédito recibida', 'nota'], ['ND', 'Nota de débito recibida', 'nota']];
  const aviso = (id, titulo, icono, emisor, numero, monto, ir, pantalla) => ({ id, tono: 'info', icono, titulo, texto: `${emisor} · N.º ${numero} · Bs.\u00a0${F.fmt(Math.abs(monto))}`, ir, pantalla });
  const facturacion = () => {
    const out = [], recibidos = app.compras?.listar?.() ?? [];
    for (const [tipo, titulo, icono] of RECIBIDO) {
      const d = recibidos.find(x => x.tipo === tipo);   // vienen de la más reciente a la más antigua
      if (d) out.push(aviso(`rec-${d.id}`, titulo, icono, d.nombre, d.numero, d.calc.total, '#/recibidos', 'Recibidos'));
    }
    const conRet = (app.store.docs ?? []).filter(d => d.retencionRecibida).sort((a, b) => String(b.retencionRecibida.fecha).localeCompare(String(a.retencionRecibida.fecha)))[0];
    if (conRet) out.push(aviso(`retrec-${conRet.id}`, 'Retención de IVA recibida', 'rif', conRet.receptor.nombre, conRet.retencionRecibida.numero, conRet.retencionRecibida.monto, '#/facturar', 'Emitidos'));
    return out;
  };
  const api = {
    lista() {
      const out = (app.push?.historial() ?? []).slice(0, 15).map(p => ({ id: p.id, tono: p.tono === 'ok' ? 'info' : p.tono, icono: p.icono ?? 'campana', titulo: p.titulo, texto: p.texto, ir: p.ir, push: true }));
      if (app.cuenta?.pref('documentos') !== false) out.push(...facturacion());
      for (const e of app.cuenta?.pref('vencimientos') === false ? [] : (app.cartelera?.obtener().porPagar ?? [])) {
        if (e.estado === 'VENCIDA') out.push({ id: `venc-${e.id}`, tono: 'mal', icono: 'calendario', titulo: `${e.titulo} · ${cuando(e)}`, texto: 'Ponte al día cuanto antes para evitar sanciones.', ir: '#/cartelera' });
        else if (e.dias <= 15) out.push({ id: `prox-${e.id}`, tono: e.dias <= 7 ? 'aviso' : 'info', icono: 'calendario', titulo: `${e.titulo} ${cuando(e)}`, texto: `${e.detalle}. Fecha referencial.`, ir: '#/cartelera' });
      }
      const dp = app.despachos?.resumen?.().pendientes ?? 0;
      if (dp && app.cuenta?.pref('despachos') !== false) out.push({ id: `desp-${dp}`, tono: 'info', icono: 'camion', titulo: `${plural(dp, 'despacho por facturar', 'despachos por facturar')}`, texto: 'La factura debe emitirse en el período en que salió la mercancía.', ir: '#/despachos' });
      const pf = app.store.docs.filter(d => d.tipo === 'PROFORMA' && d.estado !== 'CONVERTIDA').length;
      if (pf && app.cuenta?.pref('documentos') !== false) out.push({ id: `prof-${pf}`, tono: 'info', icono: 'nota', titulo: plural(pf, 'proforma por convertir', 'proformas por convertir'), texto: 'Conviértelas en factura cuando el cliente confirme.', ir: '#/facturar' });
      const cp = app.compras?.resumen?.().sinRetencion ?? 0;
      if (cp && app.cuenta?.pref('retenciones') !== false && app.retenciones?.puedeIva?.()) out.push({ id: `ret-${cp}`, tono: 'aviso', icono: 'rif', titulo: plural(cp, 'compra sin comprobante de retención', 'compras sin comprobante de retención'), texto: 'Como agente de retención, emite el comprobante.', ir: '#/recibidos' });
      return out.map(n => ({ ...n, leida: leidas.has(n.id) }));
    },
    noLeidas: () => api.lista().filter(n => !n.leida).length,
    marcar(id) { leidas.add(id); guardar(); },
    marcarTodas() { api.lista().forEach(n => leidas.add(n.id)); guardar(); },
    reiniciar() { leidas = new Set(); guardar(); },
  };
  return api;
}
