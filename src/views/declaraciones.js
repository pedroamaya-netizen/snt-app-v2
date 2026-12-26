/* Pantallas de las declaraciones (demostración): las tarjetas de Libros (IVA 99030, forma 35, IGTF 99021), «Aporte DPP» y
 * «Renta (ISLR)». Todas se firman con la hoja de firma y muestran estado, número de planilla y fecha. Fórmulas: src/lib/declaraciones.js. */
import { esc, ico, nombrePeriodo, sumaMes, fechaCorta, bsNeg } from '../ui.js';
import * as F from '../lib/fiscal.js';
import * as D from '../lib/declaraciones.js';
import { limpiarMonto } from '../lib/retenciones.js';
import { pedirFirma } from './hoja-firma.js';

const bs = x => `Bs. ${F.fmt(x)}`;
const fila = (k, v, cls = '') => `<div class="fila ${cls}"><span class="k">${k}</span><span class="v num">${v}</span></div>`;
const demo = '<p class="sub dec-demo">Demostración: no se envía al SENIAT. Fórmulas de prueba, sin validar por el equipo tributario.</p>';
const motivo = texto => (texto ? `<div class="aviso dec-motivo"><b>Todavía no se puede presentar</b><div>${esc(texto)}</div></div>` : '');
/** Lo que se ve de una planilla ya presentada: estado, número, fecha, tipo y monto. */
function planilla(dec, etiquetaMonto = 'Total a pagar', tipoNueva = 'Sustitutiva', extra = '') {
  return `<div class="dec-planilla" role="status">
    ${fila('Estado', `<span class="badge ${dec.estado === 'PENDIENTE_PAGO' ? 'dec-pend' : 'ok'}">${D.ESTADO[dec.estado]}</span>`)}
    ${fila('Planilla N.º', `<span class="nro">${esc(dec.numeroPlanilla)}</span>`)}${fila('Presentada', fechaCorta(dec.fecha))}
    ${dec.sustitutiva ? fila('Tipo', tipoNueva) : ''}${extra}${fila(etiquetaMonto, bs(dec.monto), 'total')}</div>`;
}
const quincenas = (act, q) => `<div class="segmento dec-q" role="group" aria-label="Quincena">${[[1, 'Del 1 al 15'], [2, 'Del 16 al fin']].map(([k, t]) => `<button type="button" data-act="${act}" data-q="${k}" aria-pressed="${q === k}">${t}</button>`).join('')}</div>`;

/** Firma y presenta; el error de las reglas se muestra como aviso. */
function firmarYPresentar(app, { titulo, resumen, presentar }) {
  pedirFirma(app, {
    titulo, resumen, intro: 'Para presentar la declaración firma con tu certificado.', final: 'Declaración presentada',
    alFirmar: firma => { try { presentar(firma); app.render(); app.toast('Declaración presentada'); } catch (e) { app.toast(e.message, true); } },
  });
}

/* ---------- Tarjetas de Libros ---------- */
export function tarjetaIva(app, s, deEjemplo) {
  const e = app.declaraciones.estadoIva(s.periodo), c = e.casillas, parte = D.PARTES_99030.find(p => p[0] === (s.parte ?? 'deb'));
  const caja = (n, etiqueta) => (n == null ? '' : `<span class="dec-caja"><small>Casilla ${n}${etiqueta ? ` · ${etiqueta}` : ''}</small><b class="num">${F.fmt(c[n])}</b></span>`);
  return `<div class="card no-imprimir dec" id="dec-iva"><h2>IVA · forma 99030 · ${esc(nombrePeriodo(s.periodo))}</h2>
    <p class="sub">Planilla de solo consulta, calculada con tus libros.${e.conEjemplo ? ' Incluye los datos de ejemplo del libro.' : deEjemplo ? ' Sale de tus documentos, no del ejemplo.' : ''}</p>
    ${fila('Total a pagar (casilla 90)', bs(e.total), 'total')}
    <button type="button" class="btn chico linea" data-act="iva-casillas" aria-expanded="${!!s.casillas}">${s.casillas ? 'Ocultar las casillas' : 'Ver las casillas'}</button>
    ${s.casillas ? `<div class="segmento dec-q" role="group" aria-label="Parte de la planilla">${D.PARTES_99030.map(([k, t]) => `<button type="button" data-act="iva-parte" data-v="${k}" aria-pressed="${parte[0] === k}">${t}</button>`).join('')}</div>
      <div class="dec-lineas">${parte[2].map(([n, concepto, base, monto]) => `<div class="dec-linea ${n === 48 ? 'final' : ''}"><span>${n}. ${esc(concepto)}</span><span class="dec-cajas">${caja(base, 'base')}${caja(monto, base == null ? '' : 'impuesto')}</span></div>`).join('')}</div>` : ''}
    ${e.vigente ? planilla(e.vigente) : ''}${e.vigente ? '' : motivo(e.motivo)}
    ${e.puedePresentar ? '<div class="acciones"><button type="button" class="btn" data-act="iva-presentar">Presentar la declaración</button></div>' : ''}
    ${e.puedeSustituir ? `<div class="aviso warn">Tus libros ahora dan ${bs(e.total)} en la casilla 90.</div><div class="acciones"><button type="button" class="btn" data-act="iva-presentar">Presentar una sustitutiva</button></div>` : ''}
    ${demo}</div>`;
}

export function tarjeta35(app, s) {
  if (!app.retenciones.puedeIva()) return '';   // solo los agentes de retención
  const q = s.q35 ?? 1, e = app.declaraciones.estado35(s.periodo, q);
  return `<div class="card no-imprimir dec" id="dec-35"><h2>Retenciones de IVA · forma 35</h2><p class="sub">Por quincena, con los comprobantes que emitiste.</p>
    ${quincenas('q35', q)}
    ${fila('Comprobantes', e.comprobantes)}${fila('Total retenido', bs(e.total), 'total')}
    ${e.vigente ? planilla(e.vigente, 'Total declarado', 'Sustitutiva', fila('Comprobantes declarados', e.vigente.datos.comprobantes)) : motivo(e.motivo)}
    ${e.puedePresentar ? '<div class="acciones"><button type="button" class="btn" data-act="p35">Presentar la forma 35</button></div>' : ''}
    ${e.puedeSustituir ? '<div class="acciones"><button type="button" class="btn" data-act="p35">Presentar una sustitutiva</button></div>' : ''}
    ${demo}</div>`;
}

export function tarjetaIgtf(app, s) {
  if (!app.declaraciones.percibeIgtf()) return '';   // sin percepción no se muestra
  const q = s.qigtf ?? 1, e = app.declaraciones.estadoIgtf(s.periodo, q);
  return `<div class="card no-imprimir dec" id="dec-igtf"><h2>IGTF · forma 99021</h2><p class="sub">El IGTF de lo que cobraste en divisas, por quincena. Sale de tus facturas emitidas.</p>
    ${quincenas('qigtf', q)}
    ${e.items.map(i => `<div class="dec-linea"><span>${esc(i.descripcion)} · ${i.alicuota} %</span><span class="dec-cajas"><span class="dec-caja"><small>Operaciones</small><b class="num">${i.operaciones}</b></span><span class="dec-caja"><small>Base imponible</small><b class="num">${F.fmt(i.base)}</b></span><span class="dec-caja"><small>Impuesto</small><b class="num">${F.fmt(e.impuesto)}</b></span></span></div>`).join('')}
    ${fila('Impuesto a pagar', bs(e.impuesto), 'total')}
    ${e.vigente ? planilla(e.vigente, 'Impuesto declarado', 'Complementaria') : motivo(e.motivo)}
    ${e.puedePresentar ? '<div class="acciones"><button type="button" class="btn" data-act="pigtf">Presentar la declaración originaria</button></div>' : ''}
    ${e.puedeComplementar ? '<div class="acciones"><button type="button" class="btn" data-act="pigtf">Presentar una complementaria</button></div>' : ''}
    ${demo}</div>`;
}

/** Acciones de las tarjetas, para la pantalla de Libros. `s` = app.s.libro. */
export const accionesLibros = {
  'iva-casillas': app => { const s = app.s.libro; s.casillas = !s.casillas; app.render(); },
  'iva-parte': (app, el) => { app.s.libro.parte = el.dataset.v; app.render(); },
  'iva-presentar': app => {
    const p = app.s.libro.periodo, e = app.declaraciones.estadoIva(p);
    firmarYPresentar(app, {
      titulo: e.vigente ? 'Firmar la sustitutiva' : 'Firmar la declaración',
      resumen: [['Declaración', 'IVA · forma 99030'], ['Período', nombrePeriodo(p)], ['Tipo', e.vigente ? 'Sustitutiva' : 'Original'], ['Total a pagar', bs(e.total)]],
      presentar: firma => app.declaraciones.presentarIva(p, firma),
    });
  },
  q35: (app, el) => { app.s.libro.q35 = Number(el.dataset.q); app.render(); },
  p35: app => {
    const s = app.s.libro, q = s.q35 ?? 1, e = app.declaraciones.estado35(s.periodo, q);
    firmarYPresentar(app, {
      titulo: 'Firmar la forma 35',
      resumen: [['Declaración', 'Retenciones de IVA · forma 35'], ['Quincena', `${q === 1 ? 'Primera' : 'Segunda'} de ${nombrePeriodo(s.periodo)}`], ['Comprobantes', e.comprobantes], ['Total retenido', bs(e.total)]],
      presentar: firma => app.declaraciones.presentar35(s.periodo, q, firma),
    });
  },
  qigtf: (app, el) => { app.s.libro.qigtf = Number(el.dataset.q); app.render(); },
  pigtf: app => {
    const s = app.s.libro, q = s.qigtf ?? 1, e = app.declaraciones.estadoIgtf(s.periodo, q);
    firmarYPresentar(app, {
      titulo: 'Firmar la declaración del IGTF',
      resumen: [['Declaración', 'IGTF · forma 99021'], ['Quincena', `${q === 1 ? 'Primera' : 'Segunda'} de ${nombrePeriodo(s.periodo)}`], ['Tipo', e.vigente ? 'Complementaria' : 'Originaria'], ['Operaciones', e.operaciones], ['Impuesto a pagar', bs(e.impuesto)]],
      presentar: firma => app.declaraciones.presentarIgtf(s.periodo, q, firma),
    });
  },
};

/* ---------- Aporte DPP (99019) ---------- */
const mesPrevio = app => sumaMes(app.declaraciones.hoy().slice(0, 7), -1);
const estDpp = app => (app.s.dpp ??= { periodo: mesPrevio(app), empleados: '', sueldos: '' });
export const aporteDpp = {
  tab: 'facturar',
  titulo: () => 'Aporte DPP',
  subtitulo: () => 'Forma 99019 · Protección de las pensiones',
  atras: () => '#/facturar',
  html(app) {
    const s = estDpp(app), e = app.declaraciones.estadoDpp(s.periodo), c = D.calcularDpp(s);
    const meses = Array.from({ length: 12 }, (_, i) => sumaMes(app.declaraciones.hoy().slice(0, 7), -i));
    const hecha = e.vigente, datos = hecha ? hecha.datos : c, error = app.declaraciones.validarDpp(s.periodo, s);
    return `<label class="campo"><span>Mes</span><select data-f="dpp-mes" data-in="periodo">${meses.map(m => `<option value="${m}" ${m === s.periodo ? 'selected' : ''}>${esc(nombrePeriodo(m))}</option>`).join('')}</select></label>
      ${hecha ? '' : `<label class="campo"><span>Número de empleados</span><input type="text" inputmode="numeric" maxlength="6" data-f="dpp-emp" data-in="empleados" value="${esc(s.empleados)}" placeholder="0"></label>
      <label class="campo"><span>Sueldos y bonificaciones del mes (Bs.)</span><input type="text" inputmode="decimal" class="num-in" data-f="dpp-sue" data-in="sueldos" value="${esc(s.sueldos)}" placeholder="0,00"></label>`}
      <div class="card dec"><h2>Cálculo</h2>
        ${fila('Empleados', hecha ? datos.empleados : (datos.empleados > 0 ? datos.empleados : '—'))}${fila('Sueldos declarados', bs(datos.sueldos))}
        ${fila(`Base mínima (USD ${D.DPP.SALARIO_MINIMO_USD} × ${F.fmt(D.DPP.TASA)} por empleado)`, bs(datos.minima))}${fila('Base imponible (la mayor)', bs(datos.base))}
        ${fila('Alícuota', `${D.DPP.ALICUOTA} %`)}${fila('Aporte a pagar', bs(datos.impuesto), 'total')}
        ${e.extemporanea && !hecha && !e.motivo ? '<div class="aviso warn">La declaración es extemporánea: el plazo venció el día 15 del mes siguiente.</div>' : ''}
        ${hecha ? planilla(hecha, 'Aporte declarado') : motivo(e.motivo)}
        ${hecha || e.motivo ? '' : `<div class="acciones"><button type="button" class="btn" data-act="presentar" ${error ? 'disabled' : ''}>Firmar y presentar</button></div>${error ? `<p class="sub">${esc(error)}</p>` : ''}`}
        ${demo}</div>`;
  },
  entrada: {
    periodo: (app, el) => { const s = estDpp(app); if (s.periodo === el.value) return; s.periodo = el.value; app.render(); },
    empleados: (app, el) => { estDpp(app).empleados = el.value.replace(/\D/g, '').slice(0, 6); app.render(); },
    sueldos: (app, el) => { estDpp(app).sueldos = limpiarMonto(el.value); app.render(); },
  },
  act: {
    presentar: app => {
      const s = estDpp(app), c = D.calcularDpp(s), error = app.declaraciones.validarDpp(s.periodo, s);
      if (error) return app.toast(error, true);
      firmarYPresentar(app, {
        titulo: 'Firmar el aporte DPP',
        resumen: [['Declaración', 'DPP · forma 99019'], ['Mes', nombrePeriodo(s.periodo)], ['Empleados', c.empleados], ['Aporte a pagar', bs(c.impuesto)]],
        presentar: firma => app.declaraciones.presentarDpp(s.periodo, s, firma),
      });
    },
  },
};

/* ---------- Renta (ISLR) ---------- */
const clave = o => `${o.ejercicio}-${o.forma}`;
const estRenta = app => {
  const s = (app.s.renta ??= { opcion: clave(app.declaraciones.opcionesRenta()[0]), casillas: {}, calculo: null });
  return s;
};
const opcionDe = app => app.declaraciones.opcionesRenta().find(o => clave(o) === estRenta(app).opcion) ?? app.declaraciones.opcionesRenta()[0];
export const renta = {
  tab: 'facturar',
  titulo: () => 'Renta (ISLR)',
  subtitulo: () => 'Declaración definitiva y estimada',
  atras: () => '#/facturar',
  html(app) {
    const s = estRenta(app), o = opcionDe(app), juridica = D.esJuridica(app.store.perfil.rif);
    const hecha = app.declaraciones.rentaVigente(o.ejercicio, o.forma), calculo = hecha ? hecha.datos : s.calculo;
    const casilla = ([n, etiqueta, ayuda]) => {
      const escribe = !hecha && D.EDITABLES.includes(n) && !(juridica && n === 103);
      const valor = calculo ? F.fmt(calculo.casillas[n]) : '';
      return `<div class="dec-casilla"><label for="c${n}"><small>Casilla ${n}</small>${esc(etiqueta)}${ayuda ? `<em>${esc(ayuda)}</em>` : ''}</label>
        ${escribe ? `<input id="c${n}" type="text" inputmode="decimal" class="num-in" data-f="c${n}" data-in="casilla" data-k="${n}" value="${esc(s.casillas[n] ?? '')}" placeholder="0,00">`
          : `<output id="c${n}" class="num">${valor || '—'}</output>`}</div>`;
    };
    return `<div class="dec-opciones" role="group" aria-label="Ejercicio y forma">${app.declaraciones.opcionesRenta().map(x => `<button type="button" class="radio-card" data-act="opcion" data-v="${clave(x)}" aria-pressed="${clave(x) === s.opcion}" ${x.motivo ? 'disabled' : ''}>
        <b>${x.forma === 'ESTIMADA' ? 'Estimada' : 'Definitiva'} ${x.ejercicio}</b><span class="sub">${x.motivo ? esc(x.motivo) : `Forma ${x.forma === 'ESTIMADA' ? '99026' : '99025'}${x.extemporanea ? ' · extemporánea' : ''}`}</span></button>`).join('')}</div>
      <p class="sub">${juridica ? 'Persona jurídica: Tarifa N.º 2 simplificada (34 %).' : 'Persona natural: Tarifa N.º 1.'} U.T. Bs. ${F.fmt(F.CONFIG.UT_BS)}.</p>
      ${hecha ? planilla(hecha) : ''}
      ${D.apartadosRenta(o.forma, juridica).map(([titulo, lineas]) => `<div class="card dec"><h2>${titulo}</h2>${lineas.map(casilla).join('')}</div>`).join('')}
      ${calculo ? `<div class="card dec">${fila('Total a pagar', bs(calculo.totalAPagar), 'total')}${calculo.credito > 0 ? fila('Crédito a tu favor', bs(calculo.credito)) : ''}</div>` : ''}
      ${hecha ? '' : `<div class="acciones"><button type="button" class="btn sec2" data-act="calcular">Calcular</button><button type="button" class="btn" data-act="presentar" ${s.calculo?.casillas[101] > 0 ? '' : 'disabled'}>Firmar y presentar</button></div>`}
      ${demo}`;
  },
  entrada: {
    casilla: (app, el) => { const s = estRenta(app), v = limpiarMonto(el.value); if ((s.casillas[el.dataset.k] ?? '') === v) return; s.casillas[el.dataset.k] = v; s.calculo = null; app.render(); },
  },
  act: {
    opcion: (app, el) => { Object.assign(estRenta(app), { opcion: el.dataset.v, casillas: {}, calculo: null }); app.render(); },
    calcular: app => {
      const s = estRenta(app);
      s.calculo = D.calcularRenta(s.casillas, D.esJuridica(app.store.perfil.rif));
      app.render();
      if (!(s.calculo.casillas[101] > 0)) app.toast('Escribe el enriquecimiento de la casilla 101 y calcula.', true);
    },
    presentar: app => {
      const s = estRenta(app), o = opcionDe(app);
      if (!s.calculo) return app.toast('Calcula antes de presentar.', true);
      firmarYPresentar(app, {
        titulo: 'Firmar la declaración de renta',
        resumen: [['Declaración', `ISLR ${o.forma === 'ESTIMADA' ? 'estimada' : 'definitiva'} · forma ${o.forma === 'ESTIMADA' ? '99026' : '99025'}`], ['Ejercicio', o.ejercicio], ['Total a pagar', bs(s.calculo.totalAPagar)]],
        presentar: firma => app.declaraciones.presentarRenta(o.ejercicio, o.forma, s.casillas, firma),
      });
    },
  },
};
