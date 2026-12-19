/* Mi empresa (solo cuentas J/G): expediente, sucursales, accionistas y actividad económica. Solo lectura: datos de demostración. */
import { esc, ico, fechaCorta } from '../ui.js';
import * as F from '../lib/fiscal.js';
import { datosEmpresa, sumaParticipacion } from '../lib/empresa-datos.js';

const SECCIONES = [
  ['expediente', 'Expediente', 'Registro mercantil, capital y objeto', 'edificio'],
  ['sucursales', 'Sucursales', 'Sedes, almacenes y tiendas', 'ubicacion'],
  ['accionistas', 'Accionistas', 'Quiénes son y cuánto participan', 'perfil'],
  ['actividad', 'Actividad económica', 'Códigos de tu actividad', 'catalogo'],
];
const fila = (k, v) => `<div class="fila"><span class="k">${esc(k)}</span><span class="v">${v}</span></div>`;
const NOTA = '<div class="aviso" style="margin-top:14px"><b>Datos de demostración.</b> En la app real salen del expediente del SENIAT. Si algo no coincide, se corrige actualizando el RIF.</div>';

export const esEmpresa = p => /^[JG]/i.test(p?.rif ?? '');
const cuerpo = {
  expediente: d => { const e = d.expediente; return `<div class="card">${fila('Razón social', esc(e.razonSocial))}${fila('RIF', esc(F.formatearRif(e.rif)))}${fila('Forma jurídica', esc(e.forma))}${fila('Estatus', `<span class="chip chip-ok">${esc(e.estatus)}</span>`)}${fila('Inicio de actividades', esc(fechaCorta(e.inicioActividades)))}${fila('Capital social', `<span class="num">Bs. ${F.fmt(e.capital)}</span>`)}</div>
    <div class="sec">Registro mercantil</div><div class="card">${fila('Oficina', esc(e.registro.oficina))}${fila('Tomo', esc(e.registro.tomo))}${fila('Número', esc(e.registro.numero))}${fila('Fecha', esc(fechaCorta(e.registro.fecha)))}</div>
    <div class="sec">Domicilio fiscal</div><div class="card"><p style="margin:0">${esc(e.domicilioFiscal)}</p></div>
    <div class="sec">Objeto social</div><div class="card"><p style="margin:0">${esc(e.objeto)}</p></div>${NOTA}`; },
  sucursales: d => `<p class="sub" style="margin:0 0 10px">${d.sucursales.length} ${d.sucursales.length === 1 ? 'sucursal registrada' : 'sucursales registradas'}.</p><div class="grupo">${d.sucursales.map(s => `<div class="cart-fila"><span class="cart-ic prio-media">${ico('ubicacion', 'width="22" height="22"')}</span><span class="cart-t"><b>${esc(s.nombre)}${s.principal ? ' · principal' : ''}</b><span class="sub">${esc(s.direccion)}</span><span class="sub">${esc(s.estado)} · desde ${esc(fechaCorta(s.apertura))}</span></span><span class="cart-badge prio-ok">${esc(s.estatus)}</span></div>`).join('')}</div>${NOTA}`,
  accionistas: d => { const t = sumaParticipacion(d.accionistas); return `<div class="ec-resumen"><span class="sub">Participación total</span><div class="ec-total"><b class="num">${t} %</b></div><span class="sub">${t === 100 ? 'Completa: suma 100 %' : `Incompleta: faltan ${100 - t} %`}</span></div>
    <div class="grupo">${d.accionistas.map(a => `<div class="cart-fila"><span class="cart-ic prio-media">${ico('perfil', 'width="22" height="22"')}</span><span class="cart-t"><b>${esc(a.nombre)}</b><span class="sub">${esc(a.cargo)} · ${esc(a.cedula)}</span></span><span class="cart-monto num">${a.participacion} %</span></div>`).join('')}</div>${NOTA}`; },
  actividad: d => `<div class="sec" style="margin-top:0">Actividad principal</div><div class="card"><b class="num">${esc(d.actividad.principal.codigo)}</b><p style="margin:4px 0 0">${esc(d.actividad.principal.descripcion)}</p></div>
    <div class="sec">Actividades secundarias</div><div class="grupo">${d.actividad.secundarias.map(a => `<div class="cart-fila"><span class="cart-ic prio-media">${ico('catalogo', 'width="22" height="22"')}</span><span class="cart-t"><b class="num">${esc(a.codigo)}</b><span class="sub">${esc(a.descripcion)}</span></span></div>`).join('')}</div>
    <p class="sub" style="margin-top:10px">Última actualización: ${esc(fechaCorta(d.actividad.actualizado))}.</p>${NOTA}`,
};

export default {
  tab: 'perfil',
  titulo: (app, [sec]) => (SECCIONES.find(s => s[0] === sec)?.[1] ?? 'Mi empresa'),
  atras: (app, [sec]) => (sec ? '#/empresa' : '#/perfil'),
  html(app, [sec]) {
    const p = app.store.perfil;
    if (!esEmpresa(p)) return '<div class="card vacio"><b>Solo para empresas.</b><br>Cambia a una de tus empresas desde el Perfil para ver su expediente.</div>';
    const d = datosEmpresa(p), s = SECCIONES.find(x => x[0] === sec);
    if (s) return cuerpo[s[0]](d);
    return `<p class="sub" style="margin:0 0 12px">${esc(p.nombre)} · RIF ${esc(F.formatearRif(p.rif))}</p><div class="grupo">${SECCIONES.map(([k, t, sub, ic]) => `<button type="button" class="menu-fila" data-ir="#/empresa/${k}"><span class="ic">${ico(ic)}</span><span><b>${esc(t)}</b><span class="sub">${esc(sub)}</span></span>${ico('der', 'class="chev" width="18" height="18"')}</button>`).join('')}</div>${NOTA}`;
  },
};
