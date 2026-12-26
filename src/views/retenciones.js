/* Comprobantes de retención (IVA e ISLR): lista, flujo de emisión en 4 pasos y comprobante imprimible.
 * Reglas y cálculo: src/lib/retenciones.js. Estado de la pantalla: app.s.ret = { q, filtro, lim, nuevo (borrador), pick (hoja del libro) }. */
import { esc, ico, bsNeg, fechaCorta, nombrePeriodo } from '../ui.js';
import { pedirFirma } from './hoja-firma.js';
import { escanearCampo } from './escaner.js';
import { partirRif } from '../lib/directorio.js';
import * as F from '../lib/fiscal.js';
import * as R from '../lib/retenciones.js';
import { mensajeSin } from '../lib/permisos.js';
import { bajarPdf } from './descargas.js';
import { lineasRetencionIva, lineasRetencionIslr } from '../lib/compras.js';
import { plural, cuenta, sinTildes, TIPO_NOMBRE, TT_NOMBRE } from '../lib/libros.js';

/** Icono del comprobante de retención (para el menú «Más» y la lista). */
export const ICO_RETENCION = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 17l6-6M9.5 11h.01M14.5 17h.01"/></svg>';

const PASOS = ['Datos del comprobante', 'Sujeto retenido', 'Documentos', 'Revisión'];
const POR_PAGINA = 30;
const est = app => (app.s.ret ??= { q: '', filtro: 'TODOS', lim: POR_PAGINA });
const hoyIso = app => R.hoyCaracas(app.hoy());
const nuevo = app => est(app).nuevo;
const bloqueado = (app, d) => d.tipo === 'IVA' && !app.retenciones.puedeIva();
const normRif = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const BADGE = { IVA: 'fac', ISLR: 'nd' };

/** Crea el borrador de un comprobante nuevo (lo usa también «Documentos recibidos»). */
export function comenzarBorrador(app, tipo) {
  est(app).nuevo = R.borradorVacio(tipo, hoyIso(app), app.store.perfil);
  return est(app).nuevo;
}
/** Borrador precargado con un documento recibido (proveedor + líneas). */
export function borradorDesdeDocumento(app, docId, tipo) {
  const doc = app.compras.obtener(docId), d = comenzarBorrador(app, tipo);
  if (!doc) return d;
  aplicarDocumentos(d, [doc]);
  if (tipo === 'ISLR') d.paso = 2;   // concepto, porcentaje y sustraendo a la vista
  return d;
}
function aplicarDocumentos(d, docs) {
  const nuevas = docs.flatMap(x => (d.tipo === 'IVA' ? lineasRetencionIva(x) : lineasRetencionIslr(x)));
  const sinSujeto = !d.sujeto.rifNum && !d.sujeto.nombre.trim();
  if (sinSujeto && docs[0]) {
    const p = R.partirRif(docs[0].rif);
    d.sujeto = { ...d.sujeto, ...p, nombre: docs[0].nombre, persona: d.tipo === 'ISLR' ? (p.rifTipo === 'V' || p.rifTipo === 'E' ? 'PNR' : 'PJD') : d.sujeto.persona };
  }
  const vacia = d.lineas.length === 1 && !d.lineas[0].base && !d.lineas[0].numeroFactura;
  d.lineas = vacia ? nuevas : [...d.lineas, ...nuevas];
  if (!d.lineas.length) d.lineas = [R.lineaVacia(d.tipo)];
  return nuevas.length;
}

/* ================= Lista ================= */
export const retenciones = {
  tab: 'servicios',
  titulo: () => 'Comprobantes de retención',
  atras: () => '#/servicios',
  html(app) {
    const s = est(app), q = sinTildes(s.q.trim()), esp = app.retenciones.puedeIva();
    const todas = app.retenciones.listar(), res = app.retenciones.resumen();
    const lista = todas.filter(d => (s.filtro === 'TODOS' || d.tipo === s.filtro)
      && (!q || [d.numero, d.sujeto.nombre, d.sujeto.rif, ...d.lineas.flatMap(l => [l.numeroFactura, l.numeroControl])].some(x => sinTildes(x).includes(q))));
    const vista = lista.slice(0, s.lim), resto = lista.length - vista.length;
    const b = s.nuevo, gen = app.acceso.tiene('GENERAR_RETENCIONES');
    return `<p class="sub" style="margin:-8px 0 14px">Retención de IVA (Prov. SNAT/2015/0049) y de ISLR (Decreto 1.808).</p>
      <div class="acciones dos">
        <button type="button" class="btn" data-act="nueva" data-v="IVA" ${esp && gen ? '' : 'disabled aria-describedby="rt-solo-esp"'}>${ico('plus')} IVA</button>
        <button type="button" class="btn sec2" data-act="nueva" data-v="ISLR" ${gen ? '' : 'disabled'}>${ico('plus')} ISLR</button></div>
      ${gen ? '' : `<div class="aviso warn" id="rt-sin-permiso">${esc(mensajeSin('GENERAR_RETENCIONES'))}</div>`}
      ${esp ? '' : `<div class="aviso warn" id="rt-solo-esp"><b>La retención de IVA solo la emiten los contribuyentes especiales.</b> Tu perfil es ${esc(F.TIPOS[app.store.perfil.tipo].nombre)}: puedes emitir retenciones de ISLR, o cambiar el tipo de contribuyente en tu perfil para probar la de IVA.
        <div><button type="button" class="lnk" data-ir="#/perfil">Ir a Perfil ${ico('der', 'width="16" height="16"')}</button></div></div>`}
      ${b && (b.sujeto.nombre || b.sujeto.rifNum || b.lineas.some(l => l.base || l.numeroFactura)) ? `<button type="button" class="banner" data-ir="#/retencion/nueva"><span class="banner-ic">${ICO_RETENCION}</span><span class="banner-t">Continuar comprobante sin terminar<small>${esc(R.TIPOS[b.tipo].label)} · paso ${b.paso + 1} de 4</small></span>${ico('der', 'width="18" height="18"')}</button>
        <div style="text-align:right"><button type="button" class="lnk" data-act="descartar">Descartar borrador</button></div>` : ''}
      ${todas.length ? `<p class="sub" style="margin:18px 0 10px"><b>${cuenta(res.total, 'comprobante', 'comprobantes')}</b> · ${res.delMes === 0 ? 'ninguno este mes' : cuenta(res.delMes, 'emitido este mes', 'emitidos este mes')}</p>
        <label class="campo"><input type="search" data-f="rq" data-in="q" value="${esc(s.q)}" placeholder="Buscar por número, proveedor, RIF o factura" aria-label="Buscar comprobantes"></label>
        <div class="chips" style="margin-bottom:6px">${[['TODOS', 'Todos'], ['IVA', 'IVA'], ['ISLR', 'ISLR']].map(([k, t]) => `<button type="button" class="chip" data-act="filtro" data-v="${k}" aria-pressed="${s.filtro === k}">${t}</button>`).join('')}</div>`
        : ''}
      ${vista.length ? vista.map(d => `<button type="button" class="item-doc" data-ir="#/retencion/${esc(d.id)}">
          <span class="t">${esc(d.sujeto.nombre)}</span><span class="m num">Bs. ${F.fmt(d.totales.retenido)}</span>
          <span class="s"><span class="nro">Nº ${esc(d.numero)}</span> · ${fechaCorta(d.fechaEmision)}</span><span class="b"><span class="badge ${BADGE[d.tipo]}">${d.tipo === 'IVA' ? 'IVA' : 'ISLR'}</span></span></button>`).join('')
        : `<div class="card vacio">${todas.length ? 'Ningún comprobante coincide con la búsqueda.' : 'Aún no has emitido comprobantes de retención. Empieza con «IVA» o «ISLR».'}</div>`}
      ${resto > 0 ? `<div style="margin-top:14px"><button type="button" class="btn linea" data-act="mas">Ver más (${resto} ${plural(resto, 'restante', 'restantes')})</button></div>` : ''}`;
  },
  entrada: { q: (app, el) => { const s = est(app); s.q = el.value; s.lim = POR_PAGINA; app.render(); } },
  act: {
    nueva: (app, el) => {
      const tipo = el.dataset.v === 'ISLR' ? 'ISLR' : 'IVA';
      if (tipo === 'IVA' && !app.retenciones.puedeIva()) return app.toast('La retención de IVA solo la emiten los contribuyentes especiales.', true);
      if (est(app).nuevo?.tipo !== tipo) comenzarBorrador(app, tipo);
      app.ir('#/retencion/nueva');
    },
    descartar: app => { delete est(app).nuevo; app.render(); },
    filtro: (app, el) => { const s = est(app); s.filtro = el.dataset.v; s.lim = POR_PAGINA; app.render(); },
    mas: app => { est(app).lim += POR_PAGINA; app.render(); },
  },
};

/* ================= Comprobante (vista de papel) ================= */
const filaD = (k, v, extra = '') => `<div class="fila"><span class="k">${k}</span><span class="v num ${extra}">${v}</span></div>`;
const parte = (titulo, p, islr) => `<div class="rt-parte"><small>${titulo}</small><b>${esc(p.nombre)}</b>
  <span class="sub">RIF <span class="rif">${esc(p.rif || '—')}</span>${islr && p.persona ? `<br>${esc(R.PERSONAS.find(x => x[0] === p.persona)?.[1] ?? '')}` : ''}<br>${esc(p.domicilio || '—')}</span></div>`;

function lineaMovil(app, doc, x) {
  const iva = doc.tipo === 'IVA', c = x.calc, nc = x.tipoDoc === 'NC';
  const origen = x.origen && app.compras.obtener(x.origen) ? `<button type="button" class="lnk no-imprimir" data-ir="#/recibido/${esc(x.origen)}">Ver documento recibido ${ico('der', 'width="14" height="14"')}</button>` : '';
  if (iva) {
    const al = R.ALICUOTAS.find(a => a.v === String(x.alicuota))?.label ?? '';
    return `<div class="rt-dl"><div class="rt-dl-h"><span class="badge ${x.tipoDoc === 'NC' ? 'nc' : x.tipoDoc === 'ND' ? 'nd' : 'fac'}">${esc(TIPO_NOMBRE[x.tipoDoc])}</span><b class="nro">${esc(x.numeroFactura)}</b><span class="sub num">${fechaCorta(x.fecha)}</span></div>
      <div class="sub">Control <span class="nro">${esc(x.numeroControl)}</span>${x.afecta ? ` · afecta <span class="nro">${esc(x.afecta)}</span>` : ''} · ${esc(x.tipoTrans)}-${esc(TT_NOMBRE[x.tipoTrans] ?? '')}</div>
      ${filaD('Base imponible', bsNeg(c.base))}${filaD(`IVA causado (${esc(al)})`, bsNeg(c.iva))}${c.sinDerecho ? filaD('Sin derecho a crédito', bsNeg(c.sinDerecho)) : ''}
      ${filaD('Total con IVA', bsNeg(c.total))}${filaD(`IVA retenido (${doc.pct} %)`, bsNeg(c.retenido), 'fuerte')}${origen}</div>`;
  }
  const conc = R.CONCEPTOS.find(k => k[0] === x.concepto);
  return `<div class="rt-dl"><div class="rt-dl-h"><span class="badge fac">Factura</span><b class="nro">${esc(x.numeroFactura)}</b><span class="sub num">${fechaCorta(x.fecha)}</span></div>
    <div class="sub">Control <span class="nro">${esc(x.numeroControl)}</span> · Concepto ${esc(conc ? `${conc[0]} · ${conc[1]}` : '—')}</div>
    ${filaD('Base sujeta', bsNeg(c.base))}${filaD(`Retención ${c.pct} %`, bsNeg(c.bruto))}${filaD('Sustraendo', c.sustraendo ? `− Bs. ${F.fmt(c.sustraendo)}` : 'Bs. 0,00')}
    ${filaD('Impuesto retenido', bsNeg(c.retenido), 'fuerte')}${origen}</div>`;
}
function tablaImpresion(doc) {
  const iva = doc.tipo === 'IVA', f = F.fmt;
  const cols = iva ? ['N.º op.', 'Fecha', 'Factura / nota', 'N.º control', 'Tipo', 'Total con IVA', 'Sin derecho a crédito', 'Base imponible', 'Alícuota', 'IVA causado', '% ret.', 'IVA retenido']
    : ['Fecha', 'Factura', 'N.º control', 'Concepto', 'Base sujeta', '% ret.', 'Sustraendo', 'Impuesto retenido'];
  const num = iva ? new Set([5, 6, 7, 9, 11]) : new Set([4, 6, 7]);
  const filas = doc.lineas.map((x, i) => iva
    ? [i + 1, fechaCorta(x.fecha), `${x.tipoDoc === 'FAC' ? '' : `${x.tipoDoc} `}${x.numeroFactura}${x.afecta ? ` (afecta ${x.afecta})` : ''}`, x.numeroControl, `${x.tipoTrans}-${TT_NOMBRE[x.tipoTrans] ?? ''}`,
      f(x.calc.total), f(x.calc.sinDerecho), f(x.calc.base), R.ALICUOTAS.find(a => a.v === String(x.alicuota))?.label ?? '', f(x.calc.iva), `${doc.pct} %`, f(x.calc.retenido)]
    : [fechaCorta(x.fecha), x.numeroFactura, x.numeroControl, R.CONCEPTOS.find(k => k[0] === x.concepto)?.join(' · ') ?? '', f(x.calc.base), `${x.calc.pct} %`, f(x.calc.sustraendo), f(x.calc.retenido)]);
  const t = doc.totales;
  const pie = iva ? ['', '', '', '', 'TOTALES', f(t.total), f(t.sinDerecho), f(t.base), '', f(t.iva), '', f(t.retenido)] : ['', '', '', 'TOTALES', f(t.base), '', f(t.sustraendo), f(t.retenido)];
  return `<div class="scroll-x rt-imp"><table class="tabla"><thead><tr>${cols.map((c, i) => `<th class="${num.has(i) ? 'd' : ''}">${esc(c)}</th>`).join('')}</tr></thead><tbody>
    ${filas.map(r => `<tr>${r.map((v, i) => `<td class="${num.has(i) ? 'd num' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('')}
    <tr>${pie.map((v, i) => `<td class="${num.has(i) ? 'd num' : ''}"><b>${esc(v)}</b></td>`).join('')}</tr></tbody></table></div>`;
}
function documentoHtml(app, doc, preview = false) {
  const T = R.TIPOS[doc.tipo], iva = doc.tipo === 'IVA', t = doc.totales;
  return `<div class="doc-papel rt-doc" id="papel" role="article" aria-label="${esc(T.titulo)}">
    <h2 class="rt-tit">${esc(T.titulo)}</h2><div class="sub">${esc(T.base)}</div>
    <div style="margin-top:10px">${filaD('Comprobante N.º', doc.numero ? `<span class="nro">${esc(doc.numero)}</span>` : 'Se asigna al emitir')}
      ${filaD('Fecha de emisión', fechaCorta(doc.fechaEmision) || '—')}${filaD('Período fiscal', esc(nombrePeriodo(doc.periodo)))}</div>
    <hr class="sep">${parte('Agente de retención', doc.agente)}
    ${parte(iva ? 'Sujeto retenido (proveedor)' : 'Beneficiario (retenido)', doc.sujeto, !iva)}<hr class="sep">
    <div class="rt-subt">${cuenta(doc.lineas.length, 'documento', 'documentos')}</div>
    <div class="rt-dl-m">${doc.lineas.map((x, i) => lineaMovil(app, doc, x)).join('')}</div>${tablaImpresion(doc)}
    <div class="rt-tot">${iva ? `${filaD('Total con IVA', bsNeg(t.total))}${filaD('Sin derecho a crédito', bsNeg(t.sinDerecho))}${filaD('Base imponible', bsNeg(t.base))}${filaD('IVA causado', bsNeg(t.iva))}`
      : `${filaD('Base sujeta', bsNeg(t.base))}${filaD('Retención bruta', bsNeg(t.bruto))}${filaD('Sustraendo', t.sustraendo ? `− Bs. ${F.fmt(t.sustraendo)}` : 'Bs. 0,00')}`}
      <div class="fila total"><span class="k">${iva ? `IVA retenido (${doc.pct} % del IVA causado)` : 'Impuesto retenido'}</span><span class="v num">${bsNeg(t.retenido)}</span></div></div>
    <div class="rt-firma">${doc.firma ? `Firmado ${doc.firma.metodo === 'PIN' ? 'con PIN' : 'con rostro o huella'} el ${fechaCorta(doc.firma.fecha)} · ${esc(doc.firma.certificado)} (demostración)` : 'Firma y sello del agente de retención'}</div>
    <div class="leyenda"><b>${preview && !doc.numero ? 'Vista previa: aún no se ha emitido.' : 'COMPROBANTE DE DEMOSTRACIÓN · SIN VALIDEZ FISCAL'}</b><br>Documento generado según ${esc(T.base)}. Los criterios del prototipo están por validar con el Equipo Tributario.</div></div>`;
}

/* ================= Flujo de emisión ================= */
const progreso = d => `<h1 class="paso-h">${esc(PASOS[d.paso])}</h1>`;
const mal = (E, k) => (E[k] ? ' malo" aria-invalid="true' : '');
const errHtml = (E, k) => (E[k] ? `<div class="err">${esc(E[k])}</div>` : '');
const campoTxt = (E, { f, k, e = k, label, value, ayuda = '', attrs = '', tipo = 'text', cls = '' }) => `<label class="campo"><span>${label}</span>
  <input type="${tipo}" class="${cls}${mal(E, e)}" data-f="${f}" data-in="campo" data-k="${k}" value="${esc(value)}" ${attrs}>${errHtml(E, e)}${ayuda ? `<div class="ayuda">${ayuda}</div>` : ''}</label>`;
const chipsPct = (valores, actual, act, i = '') => `<div class="chips" role="group">${valores.map(v => `<button type="button" class="chip" data-act="${act}" data-v="${v}" ${i !== '' ? `data-i="${i}"` : ''} aria-pressed="${Number(actual) === v}">${v} %</button>`).join('')}</div>`;

function paso0(app, d, E) {
  const p = app.store.perfil;
  const periodos = [...new Set([d.periodo, ...R.ultimosPeriodos(hoyIso(app), 6)])].sort().reverse();
  return `<div class="card"><h2>Tipo de retención</h2>
      ${['IVA', 'ISLR'].map(k => `<button type="button" class="radio-card" data-act="tipo" data-v="${k}" aria-pressed="${d.tipo === k}"><b>${esc(R.TIPOS[k].label)}</b><span class="sub">${esc(R.TIPOS[k].base)}${k === 'IVA' ? ' · solo contribuyentes especiales' : ''}</span></button>`).join('')}
      ${bloqueado(app, d) ? `<div class="aviso warn"><b>Disponible solo para contribuyentes especiales.</b> La retención de IVA la emiten los agentes de retención y tu perfil es ${esc(F.TIPOS[p.tipo].nombre)}.
        <div class="rt-salidas"><button type="button" class="btn chico sec2" data-ir="#/perfil">Cambiar tipo de contribuyente</button><button type="button" class="btn chico linea" data-act="tipo" data-v="ISLR">Hacer una retención de ISLR</button></div></div>` : ''}
</div>
    <div class="card"><h2>Comprobante</h2>
      <div class="dos">${campoTxt(E, { f: 'fecha', k: 'fecha', label: 'Fecha de emisión', value: d.fecha, tipo: 'date', attrs: `max="${hoyIso(app)}"` })}
        <label class="campo"><span>Período fiscal</span><select data-f="periodo" data-in="campo" data-k="periodo">${periodos.map(x => `<option value="${x}" ${x === d.periodo ? 'selected' : ''}>${esc(nombrePeriodo(x))}</option>`).join('')}</select></label></div>
      ${d.tipo === 'IVA' ? `<div class="campo"><span class="etq">Porcentaje de retención del IVA</span>${chipsPct(R.PCT_IVA, d.pct, 'pct')}<div class="ayuda">Retiene el 75 % o el 100 % del IVA causado.</div></div>` : ''}</div>
    <div class="card"><h2>Agente de retención</h2><p class="sub" style="margin:-6px 0 8px">Eres tú: el nombre y el RIF vienen de tu perfil.</p>
      ${filaD('Razón social', esc(p.nombre), 'txt')}${filaD('RIF', `<span class="rif">${esc(p.rif)}</span>`)}
      <div style="margin-top:10px">${campoTxt(E, { f: 'agDom', k: 'agDom', label: 'Domicilio fiscal', value: d.agDom, attrs: 'maxlength="250" autocomplete="street-address"' })}</div></div>`;
}
function paso1(app, d, E) {
  const iva = d.tipo === 'IVA', s = d.sujeto, rif = R.armarRif(s.rifTipo, s.rifNum);
  return `<div class="card"><h2>${iva ? 'Sujeto retenido (proveedor)' : 'Beneficiario (retenido)'}</h2>
      <div class="campo"><span class="etq">RIF o cédula</span>
        <div class="rif-in"><select aria-label="Letra del RIF" data-f="rifTipo" data-in="campo" data-k="rifTipo">${R.RIF_LETRAS.map(l => `<option value="${l}" ${s.rifTipo === l ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <input type="text" inputmode="numeric" autocomplete="off" maxlength="10" placeholder="301234567" aria-label="Número del RIF" class="${mal(E, 'rif').trim()}" data-f="rifNum" data-in="campo" data-k="rifNum" value="${esc(s.rifNum)}"><button type="button" class="btn-qr" data-act="qr-sujeto" aria-label="Escanear el código QR del sujeto retenido">${ico('escanear', 'width="22" height="22"')}</button></div>
        ${errHtml(E, 'rif')}<div class="ayuda">V persona natural venezolana · E extranjera · J jurídica · G gobierno · P pasaporte.${rif ? ` Se registrará como <b class="rif">${esc(rif)}</b>.` : ''}</div></div>
      ${campoTxt(E, { f: 'sNombre', k: 'sNombre', e: 'nombre', label: 'Nombre o razón social', value: s.nombre, attrs: 'maxlength="120" autocomplete="organization"' })}
      ${iva ? '' : `<label class="campo"><span>Tipo de persona</span><select data-f="persona" data-in="campo" data-k="persona">${R.PERSONAS.map(([v, t]) => `<option value="${v}" ${s.persona === v ? 'selected' : ''}>${v} · ${t}</option>`).join('')}</select>
        <div class="ayuda">El sustraendo solo se resta a la persona natural residente (PNR) con retención del 1 % o 3 %.</div></label>`}
      ${campoTxt(E, { f: 'sDom', k: 'sDom', label: 'Domicilio fiscal (opcional)', value: s.domicilio, attrs: 'maxlength="250"' })}</div>
    <div class="card"><h2>Autocompletar desde tus compras</h2><p class="sub" style="margin:-6px 0 12px">Elige una factura de tu libro de compras: se copian el proveedor, el número, el control, la fecha y la base.</p>
      <button type="button" class="btn sec2" data-act="picker">${ico('libro')} Elegir del libro de compras</button></div>`;
}
function lineaIvaHtml(d, x, i, E) {
  const c = x.calc, nota = x.tipoDoc !== 'FAC';
  return `<div class="linea-item rt-linea">
    <div class="rt-linea-h"><b class="nro-linea">Documento ${i + 1}</b>${d.lineas.length > 1 ? `<button type="button" class="quitar" data-act="quitar" data-i="${i}" aria-label="Quitar documento ${i + 1}">${ico('basura', 'width="18" height="18"')}</button>` : ''}</div>
    <div class="segmento" role="group" aria-label="Tipo de documento">${R.TIPOS_DOC.map(([v, t]) => `<button type="button" data-act="ltipo" data-i="${i}" data-v="${v}" aria-pressed="${x.tipoDoc === v}">${t.replace('Nota de ', 'N. ')}</button>`).join('')}</div>
    <div class="dos" style="margin-top:12px">
      <label class="campo"><span>Fecha del documento</span><input type="date" class="${mal(E, 'f' + i).trim()}" max="${esc(d.fecha)}" data-f="l${i}-fecha" data-in="lin" data-i="${i}" data-k="fecha" value="${esc(x.fecha)}">${errHtml(E, 'f' + i)}</label>
      <label class="campo"><span>N.º de ${nota ? 'nota' : 'factura'}</span><input type="text" class="${mal(E, 'n' + i).trim()}" maxlength="30" data-f="l${i}-nro" data-in="lin" data-i="${i}" data-k="numeroFactura" value="${esc(x.numeroFactura)}">${errHtml(E, 'n' + i)}</label></div>
    <label class="campo"><span>N.º de control</span><input type="text" class="${mal(E, 'c' + i).trim()}" maxlength="30" data-f="l${i}-ctl" data-in="lin" data-i="${i}" data-k="numeroControl" value="${esc(x.numeroControl)}">${errHtml(E, 'c' + i)}</label>
    ${nota ? `<label class="campo"><span>Factura afectada (N.º)</span><input type="text" maxlength="30" data-f="l${i}-afe" data-in="lin" data-i="${i}" data-k="afecta" value="${esc(x.afecta)}"></label>` : ''}
    <label class="campo"><span>Tipo de transacción</span><select data-f="l${i}-tt" data-in="lin" data-i="${i}" data-k="tipoTrans">${R.TRANSACCIONES.map(([v, t]) => `<option value="${v}" ${x.tipoTrans === v ? 'selected' : ''}>${v} · ${t}</option>`).join('')}</select></label>
    <label class="campo"><span>Base imponible (Bs.)</span><input type="text" inputmode="decimal" class="num-in ${mal(E, 'b' + i).trim()}" placeholder="0,00" data-f="l${i}-base" data-in="lin" data-i="${i}" data-k="base" value="${esc(x.base)}">${errHtml(E, 'b' + i)}</label>
    <div class="campo"><span class="etq">Alícuota</span><div class="alic" role="group" aria-label="Alícuota">${R.ALICUOTAS.map(a => `<button type="button" data-act="lalic" data-i="${i}" data-v="${a.v}" aria-pressed="${String(x.alicuota) === a.v}">${a.label}</button>`).join('')}</div></div>
    <label class="campo"><span>Sin derecho a crédito (Bs., opcional)</span><input type="text" inputmode="decimal" class="num-in" placeholder="0,00" data-f="l${i}-sin" data-in="lin" data-i="${i}" data-k="sinDerecho" value="${esc(x.sinDerecho)}"></label>
    <div class="rt-calc">${filaD('IVA causado', bsNeg(c.iva))}${filaD(`IVA retenido (${d.pct} %)`, bsNeg(c.retenido), 'fuerte')}</div></div>`;
}
function lineaIslrHtml(d, x, i, E) {
  const c = x.calc;
  return `<div class="linea-item rt-linea">
    <div class="rt-linea-h"><b class="nro-linea">Documento ${i + 1}</b>${d.lineas.length > 1 ? `<button type="button" class="quitar" data-act="quitar" data-i="${i}" aria-label="Quitar documento ${i + 1}">${ico('basura', 'width="18" height="18"')}</button>` : ''}</div>
    <div class="dos">
      <label class="campo"><span>Fecha del documento</span><input type="date" class="${mal(E, 'f' + i).trim()}" max="${esc(d.fecha)}" data-f="l${i}-fecha" data-in="lin" data-i="${i}" data-k="fecha" value="${esc(x.fecha)}">${errHtml(E, 'f' + i)}</label>
      <label class="campo"><span>N.º de factura</span><input type="text" class="${mal(E, 'n' + i).trim()}" maxlength="30" data-f="l${i}-nro" data-in="lin" data-i="${i}" data-k="numeroFactura" value="${esc(x.numeroFactura)}">${errHtml(E, 'n' + i)}</label></div>
    <label class="campo"><span>N.º de control</span><input type="text" class="${mal(E, 'c' + i).trim()}" maxlength="30" data-f="l${i}-ctl" data-in="lin" data-i="${i}" data-k="numeroControl" value="${esc(x.numeroControl)}">${errHtml(E, 'c' + i)}</label>
    <label class="campo"><span>Concepto (Decreto 1.808)</span><select class="${mal(E, 'k' + i).trim()}" data-f="l${i}-con" data-in="lin" data-i="${i}" data-k="concepto"><option value="">Elige un concepto</option>${R.CONCEPTOS.map(([v, t]) => `<option value="${v}" ${x.concepto === v ? 'selected' : ''}>${v} · ${t}</option>`).join('')}</select>${errHtml(E, 'k' + i)}</label>
    <div class="campo"><span class="etq">Porcentaje de retención</span>${chipsPct(R.pctDe(x.concepto), x.pct, 'lpct', i)}${errHtml(E, 'p' + i)}</div>
    <label class="campo"><span>Base sujeta (Bs., servicio sin IVA)</span><input type="text" inputmode="decimal" class="num-in ${mal(E, 'b' + i).trim()}" placeholder="0,00" data-f="l${i}-base" data-in="lin" data-i="${i}" data-k="base" value="${esc(x.base)}">${errHtml(E, 'b' + i)}</label>
    <div class="rt-calc">${filaD('Retención bruta', bsNeg(c.bruto))}${filaD('Sustraendo', c.sustraendo ? `− Bs. ${F.fmt(c.sustraendo)}` : 'Bs. 0,00')}${filaD('Impuesto retenido', bsNeg(c.retenido), 'fuerte')}</div></div>`;
}
function plazoAviso(d) {
  if (d.tipo !== 'IVA') return '';
  const ult = d.lineas.map(x => x.fecha).filter(Boolean).sort().pop(), plazo = ult ? R.plazoIva(ult) : null;
  if (!plazo) return '';
  const fuera = d.fecha > plazo;
  return `<div class="aviso ${fuera ? 'mal' : ''}"><b>Plazo para entregarlo al proveedor: hasta el ${fechaCorta(plazo)}.</b> Son 2 días hábiles después de terminar la quincena de la última factura (orientativo: no considera feriados). ${fuera ? `<b>La fecha de emisión (${fechaCorta(d.fecha)}) está fuera de plazo.</b>` : 'La fecha de emisión está dentro del plazo.'}</div>`;
}
function paso2(app, d, E) {
  const { lineas, totales } = R.calcular({ ...d, lineas: d.lineas }, app.retenciones.ut());
  const iva = d.tipo === 'IVA';
  const persona = R.PERSONAS.find(x => x[0] === d.sujeto.persona)?.[1] ?? '';
  const beneficiario = iva || !d.sujeto.nombre ? '' : `<div class="card rt-benef"><b>${esc(d.sujeto.nombre)}</b><span class="sub"><span class="rif">${esc(R.armarRif(d.sujeto.rifTipo, d.sujeto.rifNum))}</span> · ${esc(persona)}</span><button type="button" class="lnk" data-act="atras">Cambiar</button></div>`;
  const cubierto = !iva && totales.retenido <= 0 && lineas.every(x => x.concepto && Number(x.pct) > 0 && x.calc.base > 0);
  return `${beneficiario}<p class="sub" style="margin:0 0 12px">${iva ? 'Cada factura o nota que incluye el comprobante. Las notas de crédito restan.' : 'Base sujeta a retención: monto del servicio sin IVA.'}</p>
    ${lineas.map((x, i) => (iva ? lineaIvaHtml(d, x, i, E) : lineaIslrHtml(d, x, i, E))).join('')}
    ${E.lineas ? `<div class="err">${esc(E.lineas)}</div>` : ''}
    <div class="acciones" style="margin-top:4px"><button type="button" class="btn sec2" data-act="picker">${ico('libro')} Agregar del libro de compras</button>
      <button type="button" class="btn linea" data-act="agregar">${ico('plus')} Agregar otro documento</button></div>
    ${iva ? '' : `<div class="aviso">Sustraendo (solo persona natural residente al 1 % o 3 %): se calcula con la Unidad Tributaria vigente (Bs. ${F.fmt(app.retenciones.ut())}). Por validar con el Equipo Tributario.</div>`}
    ${cubierto ? `<div class="aviso warn" role="status">${R.SIN_MONTO}</div>` : ''}
    ${plazoAviso(d)}
    <div class="fila total"><span class="k">Total retenido</span><span class="v num">${bsNeg(totales.retenido)}</span></div>`;
}
function vistaPrevia(app, d) {
  const p = app.store.perfil, { lineas, totales } = R.calcular(d, app.retenciones.ut());
  return {
    tipo: d.tipo, numero: '', fechaEmision: d.fecha, periodo: d.periodo, pct: d.pct, agente: { nombre: p.nombre, rif: p.rif, domicilio: d.agDom },
    sujeto: { rif: R.armarRif(d.sujeto.rifTipo, d.sujeto.rifNum), nombre: d.sujeto.nombre, domicilio: d.sujeto.domicilio, persona: d.sujeto.persona }, lineas, totales,
  };
}
function paso3(app, d) {
  return `<div class="aviso warn"><b>Revisa antes de emitir.</b> Una vez emitido, el comprobante no se modifica.</div>
    ${plazoAviso(d)}${documentoHtml(app, vistaPrevia(app, d), true)}
    <label class="casilla card"><input type="checkbox" data-in="confirmo" ${d.confirmo ? 'checked' : ''}><span>Confirmo que los datos del comprobante son correctos</span></label>`;
}
function guardarComprobante(app, d, firma) {
  try {
    const v = vistaPrevia(app, d);
    const doc = app.retenciones.guardar({ tipo: d.tipo, fecha: d.fecha, periodo: d.periodo, pct: d.pct, agente: { ...v.agente, domicilio: d.agDom.trim() }, sujeto: { ...d.sujeto, rif: v.sujeto.rif }, lineas: d.lineas, firma });
    delete est(app).nuevo;
    app.toast(`Comprobante ${doc.numero} emitido`);
    app.ir(`#/retencion/${doc.id}`);
  } catch (e) { app.toast(e.message, true); }
}
/** El comprobante de ISLR se firma con la hoja de firma; el de IVA se emite como hasta ahora. */
function emitir(app, d) {
  if (d.tipo !== 'ISLR') return guardarComprobante(app, d);
  if (vistaPrevia(app, d).totales.retenido <= 0) return app.toast(R.SIN_MONTO, true);
  pedirFirma(app, { titulo: 'Firmar y emitir', intro: 'Para emitir el comprobante de retención de ISLR firma con tu certificado de facturación.', final: 'Comprobante emitido', alFirmar: firma => guardarComprobante(app, d, firma) });
}
const irArriba = () => globalThis.document?.getElementById('vista')?.scrollTo?.({ top: 0 });

export const retencionNueva = {
  tab: 'servicios',
  sinTitulo: true,
  paso(app) { const p = est(app).nuevo?.paso ?? 0; return { eyebrow: `Paso ${p + 1} de 4`, titulo: 'Nuevo comprobante', n: p + 1, total: 4, atras: p > 0 ? 'atras' : '#/retenciones' }; },
  titulo: () => 'Nuevo comprobante',
  atras: () => '#/retenciones',
  html(app) {
    const s = est(app);
    const d = s.nuevo ??= R.borradorVacio(app.retenciones.puedeIva() ? 'IVA' : 'ISLR', hoyIso(app), app.store.perfil);
    const E = d.intento ? R.validar({ ...d, agente: undefined }) : {};
    const cuerpo = [paso0, paso1, paso2, paso3][d.paso](app, d, E);
    const bloq = d.paso === 0 && bloqueado(app, d), sinConfirmar = d.paso === 3 && !d.confirmo;
    return `${progreso(d)}${cuerpo}
      <div class="cta dp-cta"><div class="dp-falta ${bloq || sinConfirmar || d.intento && Object.keys(E).length ? '' : 'ok'}" role="status">${bloq ? 'Con tu perfil actual no puedes emitir este tipo de comprobante.' : sinConfirmar ? 'Marca la confirmación para poder emitir.' : d.intento && Object.keys(E).length ? 'Revisa los campos marcados en rojo.' : d.paso < 3 ? 'Todo listo para continuar.' : 'Todo listo para emitir.'}</div>
        <div class="dp-cta-fila"><button type="button" class="btn" data-act="sig" ${bloq || sinConfirmar ? 'disabled' : ''}>${d.paso === 3 ? (d.tipo === 'ISLR' ? 'Firmar y emitir' : 'Emitir comprobante') : 'Continuar'}</button></div></div>`;
  },
  montar(app) {
    const d = nuevo(app);
    if (!d?.irError) return;
    d.irError = false;
    const el = globalThis.document?.querySelector('#vista .malo');
    el?.scrollIntoView?.({ block: 'center' });
    el?.focus?.({ preventScroll: true });
  },
  entrada: {
    campo(app, el) {
      const d = nuevo(app), k = el.dataset.k, v = el.value;
      if (k === 'fecha') { d.fecha = v || hoyIso(app); if (!d.periodoManual) d.periodo = d.fecha.slice(0, 7); }
      else if (k === 'periodo') { d.periodo = v; d.periodoManual = true; }
      else if (k === 'agDom') d.agDom = v.slice(0, 250);
      else if (k === 'rifTipo') d.sujeto.rifTipo = R.RIF_LETRAS.includes(v) ? v : 'J';
      else if (k === 'rifNum') d.sujeto.rifNum = v.replace(/\D/g, '').slice(0, 10);
      else if (k === 'sNombre') d.sujeto.nombre = v.slice(0, 120);
      else if (k === 'sDom') d.sujeto.domicilio = v.slice(0, 250);
      else if (k === 'persona') d.sujeto.persona = R.PERSONAS.some(x => x[0] === v) ? v : 'PJD';
      app.render();
    },
    lin(app, el) {
      const d = nuevo(app), x = d.lineas[Number(el.dataset.i)], k = el.dataset.k;
      if (!x) return;
      x[k] = k === 'base' || k === 'sinDerecho' ? R.limpiarMonto(el.value) : ['numeroFactura', 'numeroControl', 'afecta'].includes(k) ? el.value.slice(0, 30) : el.value;
      if (k === 'concepto' && x.pct && !R.pctDe(x.concepto).includes(Number(x.pct))) x.pct = '';
      app.render();
    },
    confirmo(app, el) { nuevo(app).confirmo = el.checked; app.render(); },
  },
  act: {
    'qr-sujeto': app => escanearCampo(app, { tipo: 'rif', alLeer: rif => { const d = nuevo(app), [t, n] = partirRif(rif); d.sujeto.rifTipo = R.RIF_LETRAS.includes(t) ? t : 'J'; d.sujeto.rifNum = n.slice(0, 10); app.render(); } }),
    tipo(app, el) {
      const d = nuevo(app), tipo = el.dataset.v === 'ISLR' ? 'ISLR' : 'IVA';
      if (d.tipo !== tipo) { const b = R.borradorVacio(tipo, hoyIso(app), app.store.perfil); est(app).nuevo = { ...b, fecha: d.fecha, periodo: d.periodo, periodoManual: d.periodoManual, agDom: d.agDom, sujeto: { ...d.sujeto, persona: tipo === 'IVA' ? 'PJD' : d.sujeto.persona } }; }
      app.render();
    },
    pct(app, el) { nuevo(app).pct = Number(el.dataset.v) === 100 ? 100 : 75; app.render(); },
    ltipo(app, el) { const x = nuevo(app).lineas[Number(el.dataset.i)]; if (x) { x.tipoDoc = el.dataset.v; if (x.tipoDoc === 'FAC') x.afecta = ''; } app.render(); },
    lalic(app, el) { const x = nuevo(app).lineas[Number(el.dataset.i)]; if (x) x.alicuota = el.dataset.v; app.render(); },
    lpct(app, el) { const x = nuevo(app).lineas[Number(el.dataset.i)]; if (x) x.pct = el.dataset.v; app.render(); },
    agregar(app) { const d = nuevo(app); d.lineas.push(R.lineaVacia(d.tipo)); app.render(); },
    quitar(app, el) { const d = nuevo(app); if (d.lineas.length > 1) d.lineas.splice(Number(el.dataset.i), 1); app.render(); },
    atras(app) { const d = nuevo(app); d.paso = Math.max(0, d.paso - 1); d.intento = false; app.render(); irArriba(); },
    sig(app) {
      const d = nuevo(app);
      if (d.paso === 3) return emitir(app, d);
      if (bloqueado(app, d)) return app.toast('La retención de IVA solo la emiten los contribuyentes especiales.', true);
      d.intento = true;
      const E = R.validar({ ...d, agente: undefined }), claves = Object.keys(E).filter(R.ERRORES_PASO[d.paso]);
      if (claves.length) { d.irError = true; app.render(); return app.toast(E[claves[0]], true); }
      d.paso++; d.intento = false; d.confirmo = false; app.render(); irArriba();
    },
    picker(app) { abrirPicker(app); },
  },
};

/* ---------- Hoja: elegir documentos del libro de compras ---------- */
function candidatos(app, d, mes) {
  return app.compras.delPeriodo(mes).filter(x => ['FAC', 'ND', 'NC'].includes(x.tipo) && (d.tipo === 'IVA' ? lineasRetencionIva(x).length : lineasRetencionIslr(x).length));
}
const rifFijo = d => (d.sujeto.rifNum ? normRif(d.sujeto.rifTipo + d.sujeto.rifNum) : '');
function abrirPicker(app) {
  const d = nuevo(app), s = est(app);
  const ult = d.lineas.map(x => x.fecha).filter(Boolean).sort().pop();
  s.pick = { mes: (ult ?? `${d.periodo}-01`).slice(0, 7), prov: '', auto: false, ids: [] };
  app.hoja({ titulo: 'Libro de compras', html: () => pickerHtml(app), act: pickAct, entrada: pickEntrada });
}
function filasPicker(app) {
  const d = nuevo(app), p = est(app).pick, fijo = rifFijo(d);
  const todos = candidatos(app, d, p.mes), usados = new Set(d.lineas.map(l => l.origen).filter(Boolean));
  const prov = fijo || p.prov, base = fijo ? todos.filter(x => normRif(x.rif) === fijo) : prov && !p.auto ? todos.filter(x => normRif(x.rif) === prov) : todos;
  const filas = base.map(x => ({ x, usado: usados.has(x.id), otro: !!prov && normRif(x.rif) !== prov && !fijo }));
  const prove = [...new Map(todos.map(x => [normRif(x.rif), x.nombre])).entries()];
  return { fijo, prov, todos, filas, prove, selecc: filas.filter(f => !f.usado && !f.otro) };
}
function pickerHtml(app) {
  const d = nuevo(app), p = est(app).pick, { fijo, prov, filas, prove, selecc } = filasPicker(app);
  const marcadas = p.ids.filter(id => selecc.some(f => f.x.id === id)).length;
  const todasOn = selecc.length > 0 && marcadas === selecc.length;
  return `<div class="lb-per"><button type="button" class="btn chico linea" data-act="pk-mes" data-d="-1" aria-label="Mes anterior">‹</button><b>${esc(nombrePeriodo(p.mes))}</b><button type="button" class="btn chico linea" data-act="pk-mes" data-d="1" aria-label="Mes siguiente">›</button></div>
    <p class="sub" style="margin:10px 0">${d.tipo === 'IVA' ? 'Facturas y notas con IVA.' : 'Facturas y notas con base sujeta.'} Un comprobante por proveedor.</p>
    ${fijo ? `<div class="aviso">Solo se muestran las compras del proveedor elegido: <b>${esc(d.sujeto.nombre || armarRifTxt(d))}</b>.</div>`
      : prove.length > 1 ? `<div class="chips pk-prov" role="group" aria-label="Proveedor"><button type="button" class="chip" data-act="pk-prov" data-v="" aria-pressed="${!prov}">Todos</button>${prove.map(([r, n]) => `<button type="button" class="chip" data-act="pk-prov" data-v="${esc(r)}" aria-pressed="${prov === r}">${esc(n)}</button>`).join('')}</div>` : ''}
    ${filas.length ? `<label class="pk-fila pk-todas ${!prov && !fijo ? 'off' : ''}"><input type="checkbox" data-in="pk-todas" ${todasOn ? 'checked' : ''} ${!prov && !fijo || !selecc.length ? 'disabled' : ''}><span class="pk-t"><b>Seleccionar todas</b><span class="sub">${prov || fijo ? `${cuenta(selecc.length, 'documento disponible', 'documentos disponibles')}` : 'Elige un proveedor para seleccionar todas.'}</span></span></label>
      ${filas.map(({ x, usado, otro }) => `<label class="pk-fila ${usado || otro ? 'off' : ''}"><input type="checkbox" data-in="pk" data-id="${esc(x.id)}" ${p.ids.includes(x.id) ? 'checked' : ''} ${usado || otro ? 'disabled' : ''}>
        <span class="pk-t"><b>${esc(x.nombre)}</b><span class="sub">${esc(TIPO_NOMBRE[x.tipo])} <span class="nro">${esc(x.numero)}</span> · ${fechaCorta(x.fecha)}${usado ? ' · ya incluida' : otro ? ' · otro proveedor' : ''}</span></span>
        <span class="pk-m num">${d.tipo === 'IVA' ? `<small>IVA</small> ${bsNeg(x.calc.ivaCausado)}` : bsNeg(x.calc.base)}</span></label>`).join('')}`
      : '<div class="card vacio">No hay documentos para retener en este mes.</div>'}
    <div class="pk-pie"><button type="button" class="btn" data-act="pk-ok" ${marcadas ? '' : 'disabled'}>${marcadas ? `Agregar ${cuenta(marcadas, 'documento', 'documentos')}` : 'Elige al menos un documento'}</button></div>`;
}
const armarRifTxt = d => R.armarRif(d.sujeto.rifTipo, d.sujeto.rifNum);
const pickAct = {
  'pk-mes': (app, el) => { const p = est(app).pick; p.mes = R.sumaMesPeriodo(p.mes, Number(el.dataset.d)); p.ids = []; if (p.auto) { p.prov = ''; p.auto = false; } app.refrescarHoja(); },
  'pk-prov': (app, el) => { const p = est(app).pick; p.prov = el.dataset.v; p.auto = false; p.ids = []; app.refrescarHoja(); },
  'pk-ok': app => {
    const d = nuevo(app), p = est(app).pick;
    const docs = p.ids.map(id => app.compras.obtener(id)).filter(Boolean);
    if (!docs.length) return;
    const n = aplicarDocumentos(d, docs);
    app.cerrarHoja(); app.render();
    app.toast(`${cuenta(docs.length, 'documento agregado', 'documentos agregados')}${n > docs.length ? ` (${n} líneas)` : ''}`);
  },
};
const pickEntrada = {
  pk(app, el) {
    const p = est(app).pick, x = app.compras.obtener(el.dataset.id);
    if (!x) return;
    if (el.checked) { if (!p.ids.includes(x.id)) p.ids.push(x.id); if (!p.prov && !rifFijo(nuevo(app))) { p.prov = normRif(x.rif); p.auto = true; } }
    else { p.ids = p.ids.filter(i => i !== x.id); if (!p.ids.length && p.auto) { p.prov = ''; p.auto = false; } }
    app.refrescarHoja();
  },
  'pk-todas'(app, el) { const p = est(app).pick; p.ids = el.checked ? filasPicker(app).selecc.map(f => f.x.id) : []; app.refrescarHoja(); },
};

/* ================= Detalle ================= */
export const retencionDetalle = {
  tab: 'servicios',
  atrasPrevia: true,
  titulo: (app, [id]) => (app.retenciones.obtener(id) ? 'Retención' : 'Comprobante'),
  subtitulo: (app, [id]) => { const d = app.retenciones.obtener(id); return d ? `Nº ${d.numero}` : ''; },
  atras: () => '#/retenciones',
  html(app, [id]) {
    const d = app.retenciones.obtener(id);
    if (!d) return '<div class="card vacio">No se encontró el comprobante. Se guardan solo en este navegador.</div><button type="button" class="btn linea" data-ir="#/retenciones">Volver a la lista</button>';
    const plazo = d.tipo === 'IVA' ? R.plazoIva(d.lineas.map(x => x.fecha).sort().pop()) : null;
    return `${documentoHtml(app, d)}
      ${plazo ? `<div class="aviso no-imprimir"><b>Entrega al proveedor:</b> plazo orientativo hasta el ${fechaCorta(plazo)}${d.fechaEmision > plazo ? '. <b>Este comprobante se emitió fuera de plazo.</b>' : '.'}</div>` : ''}
      <div class="aviso no-imprimir">Comprobante de demostración guardado solo en este navegador. El PDF se genera en el teléfono.</div>
      <div class="acciones no-imprimir"><div class="acciones dos"><button type="button" class="btn linea" data-act="pdf">${ico('bajar')} PDF</button><button type="button" class="btn linea" data-act="imprimir">${ico('imprimir')} Imprimir</button></div>
        <button type="button" class="btn linea" data-act="compartir">${ico('compartir')} Compartir</button>
        <button type="button" class="btn peligro" data-act="eliminar">${ico('basura')} Eliminar comprobante</button></div>`;
  },
  act: {
    imprimir: () => window.print(),
    pdf: (app, el, ev, [id]) => bajarPdf(app, 'retencion', app.retenciones.obtener(id)),
    compartir: async (app, el, ev, [id]) => {
      const d = app.retenciones.obtener(id), texto = R.resumenTexto(d);
      try { if (navigator.share) await navigator.share({ title: `Retención Nº ${d.numero}`, text: texto }); else { await navigator.clipboard.writeText(texto); app.toast('Resumen copiado'); } } catch { /* cancelado */ }
    },
    eliminar: (app, el, ev, [id]) => {
      const d = app.retenciones.obtener(id);
      app.hoja({
        titulo: '¿Eliminar el comprobante?',
        html: () => `<p>El comprobante <b class="nro">${esc(d?.numero)}</b> se borra de este dispositivo${d?.tipo === 'IVA' ? ' y sus documentos vuelven a quedar con la retención pendiente' : ''}. No se puede deshacer.</p>
          <div class="acciones"><button type="button" class="btn peligro" data-act="si">Sí, eliminar</button><button type="button" class="btn linea" data-act="__cerrar">Cancelar</button></div>`,
        act: { si: a => { a.retenciones.borrar(id); a.cerrarHoja(); a.toast('Comprobante eliminado'); a.ir('#/retenciones'); } },
      });
    },
  },
};
