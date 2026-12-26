/* Documentos recibidos (compras): lista con búsqueda y filtros, y detalle con el estado de la retención de IVA.
 * Estado de la pantalla: app.s.rec = { q, tipo, ret, lim }. Datos: app.compras (src/lib/compras.js). */
import { esc, ico, bsNeg, fechaCorta, nombrePeriodo, segmentoDocs } from '../ui.js';
import { lineasRetencionIslr } from '../lib/compras.js';
import * as F from '../lib/fiscal.js';
import { FILTROS_TIPO } from '../lib/compras.js';
import { plural, cuenta, sinTildes, rifVisible, TIPO_NOMBRE, TT_NOMBRE } from '../lib/libros.js';
import { borradorDesdeDocumento, ICO_RETENCION } from './retenciones.js';

const POR_PAGINA = 30;
const FILTROS_RET = [['TODAS', 'Todas'], ['PENDIENTE', 'Pendiente'], ['EMITIDA', 'Emitida']];
const est = app => (app.s.rec ??= { q: '', tipo: 'TODOS', ret: 'TODAS', lim: POR_PAGINA });
const BADGE_TIPO = { FAC: 'fac', NC: 'nc', ND: 'nd', IMP: 'prf' };
const TXT_TIPO = { FAC: 'Factura', NC: 'Nota de crédito', ND: 'Nota de débito', IMP: 'Importación' };

/** Insignia de retención de una tarjeta: «pendiente» solo se muestra a contribuyentes especiales (son los únicos que retienen). */
const badgeRet = (d, esp) => (d.calc.estadoRet === 'EMITIDA' ? '<span class="badge ok">Retención emitida</span>'
  : d.calc.estadoRet === 'PENDIENTE' && esp ? '<span class="badge pend">Retención pendiente</span>' : '');

export const recibidos = {
  tab: 'facturar',
  titulo: () => 'Documentos recibidos',
  html(app) {
    const s = est(app), q = sinTildes(s.q.trim()), esp = app.retenciones.puedeIva();
    const todos = app.compras.listar();
    const lista = todos.filter(d => (s.tipo === 'TODOS' || d.tipo === s.tipo) && (s.ret === 'TODAS' || d.calc.estadoRet === s.ret)
      && (!q || [d.numero, d.control, d.nombre, d.rif].some(x => sinTildes(x).includes(q))));
    const vista = lista.slice(0, s.lim), resto = lista.length - vista.length, res = app.compras.resumen();
    return `${segmentoDocs('recibidos')}
      ${todos.length ? `<label class="campo"><input type="search" data-f="rq" data-in="q" value="${esc(s.q)}" placeholder="Número, proveedor o RIF" aria-label="Buscar documentos recibidos"></label>
        <div class="chips" role="group" aria-label="Tipo de documento" style="margin-bottom:8px">${FILTROS_TIPO.map(([k, t]) => `<button type="button" class="chip" data-act="tipo" data-v="${k}" aria-pressed="${s.tipo === k}">${t}</button>`).join('')}</div>
        <div class="rc-fl"><span class="sub">Retención</span><div class="chips" role="group" aria-label="Estado de la retención">${FILTROS_RET.map(([k, t]) => `<button type="button" class="chip" data-act="ret" data-v="${k}" aria-pressed="${s.ret === k}">${t}</button>`).join('')}</div></div>
        <p class="sub" style="margin:4px 0 6px"><b>${cuenta(lista.length, 'documento', 'documentos')}</b>${esp && res.sinRetencion ? ` · ${cuenta(res.sinRetencion, 'con retención pendiente', 'con retención pendiente')}` : ''}</p>` : ''}
      ${vista.length ? vista.map(d => {
        const iva = d.calc.ivaCausado + d.calc.ivaImportacion;
        return `<button type="button" class="item-doc item-rec" data-ir="#/recibido/${esc(d.id)}">
          <span class="t">${esc(d.nombre)}</span><span class="m num">${bsNeg(d.calc.total)}</span>
          <span class="s"><span class="nro">${esc(d.numero)}</span> · ${fechaCorta(d.fecha)}</span>
          <span class="x num">Base ${bsNeg(d.calc.base)} · IVA ${bsNeg(iva)}</span>
          <span class="b"><span class="badge ${BADGE_TIPO[d.tipo]}">${TXT_TIPO[d.tipo]}</span> ${badgeRet(d, esp)}</span></button>`;
      }).join('') : `<div class="card vacio">${todos.length ? 'Ningún documento coincide con la búsqueda o los filtros.' : 'Aún no has recibido documentos de tus proveedores.'}</div>`}
      ${resto > 0 ? `<div style="margin-top:14px"><button type="button" class="btn linea" data-act="mas">Ver más (${resto} ${plural(resto, 'restante', 'restantes')})</button></div>` : ''}`;
  },
  entrada: { q: (app, el) => { const s = est(app); s.q = el.value; s.lim = POR_PAGINA; app.render(); } },
  act: {
    tipo: (app, el) => { const s = est(app); s.tipo = el.dataset.v; s.lim = POR_PAGINA; app.render(); },
    ret: (app, el) => { const s = est(app); s.ret = el.dataset.v; s.lim = POR_PAGINA; app.render(); },
    mas: app => { est(app).lim += POR_PAGINA; app.render(); },
  },
};

/** Filas de desglose por alícuota (solo las que tienen monto). */
function desglose(d) {
  const m = d.calc.montos, f = (k, v) => (v ? `<div class="fila"><span class="k">${k}</span><span class="v num">${bsNeg(v)}</span></div>` : '');
  return [f('Base 16 %', m.base16), f('IVA 16 %', m.iva16), f('Base 8 %', m.base8), f('IVA 8 %', m.iva8), f('Base 16 % + 15 %', m.baseAd), f('IVA 16 %', m.iva16Ad), f('IVA 15 % adicional', m.iva15Ad),
    f('Base de importación', m.baseImp), f('IVA de importación', m.ivaImp), f('Exento', m.exentas), f('Sin derecho a crédito fiscal', m.sinDerecho)].join('');
}
function bloqueRetencion(app, d) {
  const esp = app.retenciones.puedeIva(), c = d.calc, r = d.retencion, comp = r ? app.retenciones.obtener(r.id) : null;
  if (c.estadoRet === 'EMITIDA') {
    return `<div class="card"><h2>Retención de IVA emitida</h2>
      <div class="fila"><span class="k">Comprobante N.º</span><span class="v nro">${esc(r.numero)}</span></div>
      <div class="fila"><span class="k">Fecha</span><span class="v num">${fechaCorta(r.fecha)}</span></div>
      <div class="fila total"><span class="k">IVA retenido</span><span class="v num">Bs. ${F.fmt(r.monto)}</span></div>
      <div class="acciones" style="margin-top:12px">${comp ? `<button type="button" class="btn sec2" data-ir="#/retencion/${esc(comp.id)}">${ICO_RETENCION} Ver comprobante</button>` : '<p class="sub">El comprobante ya no está guardado en este dispositivo.</p>'}</div></div>`;
  }
  if (c.estadoRet === 'PENDIENTE') {
    const ret75 = F.r2(Math.abs(c.ivaCausado) * 0.75);
    return `<div class="card"><h2>Retención de IVA</h2>
      ${esp ? `<div class="aviso warn"><b>Retención pendiente.</b> IVA causado Bs. ${F.fmt(Math.abs(c.ivaCausado))}${c.ivaCausado < 0 ? ' (nota de crédito: resta)' : ''}. Con el 75 % retendrías Bs. ${F.fmt(ret75)}; con el 100 %, Bs. ${F.fmt(Math.abs(c.ivaCausado))}.</div>
        <div class="acciones"><button type="button" class="btn" data-act="crear" data-v="IVA">${ICO_RETENCION} Crear comprobante de retención</button></div>`
        : `<div class="aviso warn"><b>Solo los contribuyentes especiales retienen IVA.</b> Tu perfil es ${esc(F.TIPOS[app.store.perfil.tipo].nombre)}; cámbialo en tu perfil para emitir este comprobante.
          <div><button type="button" class="lnk" data-ir="#/perfil">Ir a Perfil ${ico('der', 'width="16" height="16"')}</button></div></div>
          <div class="acciones"><button type="button" class="btn" disabled>${ICO_RETENCION} Crear comprobante de retención</button></div>`}</div>`;
  }
  return `<div class="card"><h2>Retención</h2><p class="sub" style="margin:0 0 10px">${d.tipo === 'IMP' ? 'Las importaciones no generan comprobante de retención de IVA.' : 'Este documento no tiene IVA, por lo que no hay IVA que retener.'}</p></div>`;
}

/** ISLR: acceso directo con esta factura ya cargada. Un comprobante por documento; las notas no llevan. */
function bloqueIslr(app, d) {
  const hecho = app.retenciones.porOrigen(d.id).find(x => x.tipo === 'ISLR');
  if (hecho) {
    return `<div class="card"><h2>Retención de ISLR emitida</h2>
      <div class="fila"><span class="k">Comprobante N.º</span><span class="v nro">${esc(hecho.numero)}</span></div>
      <div class="fila"><span class="k">Fecha</span><span class="v num">${fechaCorta(hecho.fechaEmision)}</span></div>
      <div class="fila total"><span class="k">Impuesto retenido</span><span class="v num">Bs. ${F.fmt(hecho.totales.retenido)}</span></div>
      <div class="acciones" style="margin-top:12px"><button type="button" class="btn sec2" data-ir="#/retencion/${esc(hecho.id)}">${ICO_RETENCION} Ver comprobante de ISLR</button></div></div>`;
  }
  if (d.tipo !== 'FAC' || !lineasRetencionIslr(d).length) return '';
  return `<div class="card"><h2>Retención de ISLR</h2><p class="sub" style="margin:0 0 10px">Se abre con esta factura cargada: eliges concepto y porcentaje, ves el sustraendo y firmas.</p>
    <div class="acciones"><button type="button" class="btn sec2" data-act="crear" data-v="ISLR">${ico('plus')} Crear retención de ISLR</button></div></div>`;
}

export const recibidoDetalle = {
  tab: 'facturar',
  atrasPrevia: true,
  titulo: (app, [id]) => { const d = app.compras.obtener(id); return d ? TIPO_NOMBRE[d.tipo] : 'Documento recibido'; },
  subtitulo: (app, [id]) => { const d = app.compras.obtener(id); return d ? `Nº ${d.numero}` : ''; },
  atras: () => '#/recibidos',
  html(app, [id]) {
    const d = app.compras.obtener(id);
    if (!d) return '<div class="card vacio">No se encontró el documento.</div><button type="button" class="btn linea" data-ir="#/recibidos">Volver a la lista</button>';
    const c = d.calc, esp = app.retenciones.puedeIva();
    return `<div class="doc-papel">
        <div class="enc"><div><span class="badge ${BADGE_TIPO[d.tipo]}">${TXT_TIPO[d.tipo]}</span> ${badgeRet(d, esp)}<h2 style="margin-top:8px">${esc(d.nombre)}</h2>
          <div class="sub">RIF <span class="rif">${esc(rifVisible(d.rif))}</span></div></div></div>
        <hr class="sep">
        <div class="fila"><span class="k">${d.tipo === 'IMP' ? 'Planilla N.º' : 'Documento N.º'}</span><span class="v nro">${esc(d.numero)}</span></div>
        ${d.control ? `<div class="fila"><span class="k">N.º de control</span><span class="v nro">${esc(d.control)}</span></div>` : ''}
        <div class="fila"><span class="k">Fecha</span><span class="v num">${fechaCorta(d.fecha)}</span></div>
        <div class="fila"><span class="k">Tipo de transacción</span><span class="v">${esc(d.tt ?? '01')} · ${esc(TT_NOMBRE[d.tt ?? '01'] ?? '')}</span></div>
        ${d.afecta ? `<div class="fila"><span class="k">Documento afectado</span><span class="v nro">${esc(d.afecta)}</span></div>` : ''}
        ${d.descripcion ? `<p class="sub" style="margin:8px 0 0">${esc(d.descripcion)}</p>` : ''}
        <hr class="sep">${desglose(d)}
        <div class="fila"><span class="k">IVA total</span><span class="v num">${bsNeg(c.ivaCausado + c.ivaImportacion)}</span></div>
        <div class="fila total"><span class="k">Total</span><span class="v num">${bsNeg(c.total)}</span></div>
        ${d.tipo === 'NC' ? '<p class="sub">La nota de crédito resta de tus compras y de tu crédito fiscal.</p>' : d.tipo === 'ND' ? '<p class="sub">La nota de débito suma a tus compras y a tu crédito fiscal.</p>' : ''}
      </div>
      ${bloqueRetencion(app, d)}
      ${bloqueIslr(app, d)}
      <div class="acciones" style="margin-top:12px"><button type="button" class="btn linea" data-act="libro">${ico('libro')} Ver en el libro de compras · ${esc(nombrePeriodo(d.fecha.slice(0, 7)))}</button></div>`;
  },
  act: {
    crear: (app, el, ev, [id]) => {
      const tipo = el.dataset.v === 'ISLR' ? 'ISLR' : 'IVA';
      if (tipo === 'IVA' && !app.retenciones.puedeIva()) return app.toast('La retención de IVA solo la emiten los contribuyentes especiales.', true);
      borradorDesdeDocumento(app, id, tipo);
      app.ir('#/retencion/nueva');
    },
    libro: (app, el, ev, [id]) => {
      const d = app.compras.obtener(id);
      Object.assign(app.s.libro ??= {}, { libro: 'compras', periodo: d.fecha.slice(0, 7), q: '', tipo: 'todos', pag: 1, ejemplo: false });
      app.ir('#/libros');
    },
  },
};
