/* Importar el catálogo desde Excel o CSV — asistente de tres pasos como en la web:
 * 1) Descarga la plantilla · 2) Sube tu archivo · 3) Revisa antes de importar. Todo ocurre en el teléfono (demostración, sin red). */
import { esc, ico } from '../ui.js';
import { descargar } from '../lib/descarga.js';
import { escribirXlsx } from '../lib/xlsx.js';
import * as CI from '../lib/catalogo-import.js';

const PASOS = ['Descarga la plantilla', 'Sube tu archivo', 'Revisa antes de importar'];
const MAX_VISIBLES = 25;

export function importar(app) {
  const f = { paso: 0, archivo: '', filas: [], error: '', duplicados: 'ACTUALIZAR', leyendo: false };
  const vivas = () => f.filas.filter(x => !x.omitida);
  const malas = () => vivas().filter(x => CI.errores(x).length);
  const buenas = () => vivas().filter(x => !CI.errores(x).length);

  const progreso = () => `<ol class="imp-pasos" aria-label="Pasos">${PASOS.map((p, i) => `<li ${i === f.paso ? 'aria-current="step"' : ''} class="${i < f.paso ? 'hecho' : ''}"><i>${i + 1}</i><span>${esc(p)}</span></li>`).join('')}</ol>`;

  const paso0 = () => `<p class="sub" style="margin:0 0 8px">La plantilla trae las columnas <b>nombre</b>, <b>seccion</b>, <b>iva</b> y <b>codigo</b>, con dos filas de ejemplo.</p>
    <p class="sub" style="margin:0 0 12px">En <b>iva</b> escribe 16, 8, 31 o E (exento). La llenas en Excel y la guardas como CSV, o la subes como Excel (.xlsx). Hasta ${CI.MAX_FILAS.toLocaleString('es-VE')} filas.</p>
    <p class="sub" style="margin:0 0 12px">Columnas opcionales del catálogo móvil: <b>precio</b> y <b>moneda</b> (VES, USD o EUR).</p>
    <div class="acciones dos"><button type="button" class="btn linea" data-act="plantilla-csv">${ico('bajar')} Plantilla CSV</button><button type="button" class="btn linea" data-act="plantilla-xlsx">${ico('bajar')} Plantilla Excel</button></div>
    <div class="acciones" style="margin-top:12px"><button type="button" class="btn" data-act="ya-tengo">Ya tengo mi archivo</button></div>`;

  const paso1 = () => `<label class="imp-archivo"><input type="file" data-in="archivo" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="Elige tu archivo CSV o Excel">
      <span class="btn linea">${ico('subir')} ${f.leyendo ? 'Leyendo…' : 'Elegir archivo (.csv o .xlsx)'}</span></label>
    <p class="sub" style="margin:10px 0 0">Separado por «;» o «,». Las filas se revisan en el teléfono; nada se envía a ningún lado.</p>
    ${f.error ? `<div class="err" role="alert" style="margin-top:10px">${esc(f.error)}</div>` : ''}
    <div class="acciones" style="margin-top:12px"><button type="button" class="btn sec2" data-act="atras-imp">Atrás</button></div>`;

  const fila = x => {
    const es = CI.errores(x);
    const campo = (k, rot, ph) => `<label class="campo imp-c"><span>${rot}</span><input type="text" data-f="r${x.fila}${k}" data-in="celda" data-fila="${x.fila}" data-k="${k}" value="${esc(x[k])}" placeholder="${ph}" autocomplete="off"></label>`;
    return `<div class="imp-fila mal"><div class="imp-cab"><b>Fila ${x.fila}</b><button type="button" class="btn chico linea" data-act="omitir" data-fila="${x.fila}">Omitir</button></div>
      <ul class="imp-errs">${es.map(e => `<li>${esc(e)}</li>`).join('')}</ul>
      ${campo('nombre', 'Nombre', '')}${campo('seccion', 'Sección', '')}<div class="dos-cols">${campo('iva', 'IVA', '16, 8, 31 o E')}${campo('codigo', 'Código', '')}</div></div>`;
  };

  const paso2 = () => {
    const m = malas(), b = buenas(), dup = CI.duplicadas(app.store.catalogo, b), omitidas = f.filas.length - vivas().length;
    const nuevas = []; for (const x of b) { const s = x.seccion.trim(); if (s && !app.store.secciones.some(e => CI.norm(e) === CI.norm(s)) && !nuevas.some(e => CI.norm(e) === CI.norm(s))) nuevas.push(s); }
    const demasiadas = b.length > CI.MAX_FILAS;
    return `<div class="aviso ${m.length ? 'warn' : 'ok'}" role="status"><b>${b.length} ${b.length === 1 ? 'producto listo' : 'productos listos'}</b> de ${f.filas.length} filas${omitidas ? ` · ${omitidas} omitidas` : ''}${m.length ? ` · <b>${m.length} con errores</b>: corrígelas o ómitelas` : ''}.${f.archivo ? ` <span class="sub">${esc(f.archivo)}</span>` : ''}</div>
      ${demasiadas ? `<div class="err" role="alert">El archivo trae ${b.length.toLocaleString('es-VE')} filas válidas: el máximo es ${CI.MAX_FILAS.toLocaleString('es-VE')}. Divídelo en partes.</div>` : ''}
      ${nuevas.length ? `<div class="sub" style="margin:8px 0">Se crearán ${nuevas.length === 1 ? 'la sección' : 'las secciones'}: <b>${esc(nuevas.slice(0, 6).join(', '))}${nuevas.length > 6 ? '…' : ''}</b></div>` : ''}
      ${dup.length ? `<fieldset class="imp-dup"><legend>${dup.length} ${dup.length === 1 ? 'ya está' : 'ya están'} en tu catálogo (mismo nombre y sección)</legend>
        <label class="imp-op"><input type="radio" name="dup" data-in="dup" value="ACTUALIZAR" ${f.duplicados === 'ACTUALIZAR' ? 'checked' : ''}><span>Actualizar los existentes: se cambian el IVA y el código por los del archivo</span></label>
        <label class="imp-op"><input type="radio" name="dup" data-in="dup" value="AGREGAR" ${f.duplicados === 'AGREGAR' ? 'checked' : ''}><span>Agregar como nuevos: quedan repetidos en la misma sección</span></label></fieldset>` : ''}
      ${m.slice(0, MAX_VISIBLES).map(fila).join('')}${m.length > MAX_VISIBLES ? `<p class="sub">Y ${m.length - MAX_VISIBLES} filas más con errores: corrige estas primero.</p>` : ''}
      ${!m.length && b.length ? `<div class="imp-previa">${b.slice(0, 5).map(x => `<div class="fila"><span class="k">${esc(x.nombre)}<small>${esc([x.seccion || 'Sin sección', x.codigo].filter(Boolean).join(' · '))}</small></span><span class="v">${esc(x.iva.trim().toUpperCase())}${/^\d/.test(x.iva) ? ' %' : ''}</span></div>`).join('')}${b.length > 5 ? `<div class="sub">… y ${b.length - 5} más</div>` : ''}</div>` : ''}
      <div class="acciones" style="margin-top:14px"><button type="button" class="btn" data-act="importar-ok" ${m.length || !b.length || demasiadas ? 'disabled' : ''}>Importar ${b.length} ${b.length === 1 ? 'producto' : 'productos'}</button>
        <button type="button" class="btn sec2" data-act="otro-archivo">Elegir otro archivo</button></div>`;
  };

  const leer = async file => {
    f.leyendo = true; f.error = ''; app.refrescarHoja();
    try {
      const filas = await CI.leerArchivo(file);
      f.filas = filas.map(x => ({ ...x, omitida: false })); f.archivo = file.name; f.paso = 2;
    } catch (e) { f.error = e.message || 'No pudimos leer el archivo.'; }
    f.leyendo = false; app.refrescarHoja();
  };

  app.hoja({
    titulo: 'Importar desde Excel',
    html: () => `${progreso()}${f.paso === 0 ? paso0() : f.paso === 1 ? paso1() : paso2()}`,
    entrada: {
      archivo: (a, el) => { const file = el.files?.[0]; if (file) leer(file); },
      celda: (a, el) => { const x = f.filas.find(r => r.fila === Number(el.dataset.fila)); if (x) { x[el.dataset.k] = el.value; a.refrescarHoja(); } },
      dup: (a, el) => { if (el.checked) f.duplicados = el.value; },
    },
    act: {
      'plantilla-csv': a => { descargar('plantilla-mi-catalogo.csv', CI.plantillaCsv(), 'text/csv;charset=utf-8'); a.toast('Plantilla descargada'); },
      'plantilla-xlsx': a => { descargar('plantilla-mi-catalogo.xlsx', escribirXlsx([{ nombre: 'Catálogo', filas: CI.plantillaFilas(), negrita: 1, anchos: [34, 18, 8, 14] }]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); a.toast('Plantilla descargada'); },
      'ya-tengo': a => { f.paso = 1; a.refrescarHoja(); },
      'atras-imp': a => { f.paso = 0; f.error = ''; a.refrescarHoja(); },
      'otro-archivo': a => { f.paso = 1; f.filas = []; f.error = ''; a.refrescarHoja(); },
      omitir: (a, el) => { const x = f.filas.find(r => r.fila === Number(el.dataset.fila)); if (x) x.omitida = true; a.refrescarHoja(); },
      'importar-ok': a => {
        const r = a.store.importarCatalogo(buenas(), f.duplicados);
        a.cerrarHoja(); a.render();
        a.toast(`Importaste ${r.creados + r.actualizados} ${r.creados + r.actualizados === 1 ? 'producto' : 'productos'}${r.seccionesNuevas ? ` y ${r.seccionesNuevas} ${r.seccionesNuevas === 1 ? 'sección' : 'secciones'}` : ''}`);
      },
    },
  });
}
