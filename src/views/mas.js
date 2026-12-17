/* Más: acceso a Catálogo, Perfil y Tu RIF. */
import { esc, ico } from '../ui.js';
import * as F from '../lib/fiscal.js';

const fila = (h, i, t, s) => `<button type="button" class="menu-fila" data-ir="${h}"><span class="ic">${ico(i)}</span><span><b>${t}</b><span class="sub">${s}</span></span>${ico('der', 'class="chev" width="18" height="18"')}</button>`;
export default {
  tab: 'mas',
  titulo: () => 'Más',
  html(app) {
    const p = app.store.perfil;
    return `${fila('#/rif', 'rif', 'Tu RIF', `${esc(F.formatearRif(p.rif))} · comprobante y calendario`)}
      ${fila('#/catalogo', 'catalogo', 'Catálogo', `${app.store.catalogo.length} ítems con su alícuota`)}
      ${fila('#/perfil', 'perfil', 'Perfil', `Contribuyente ${esc(F.TIPOS[p.tipo].nombre)}`)}
      <p class="sub" style="text-align:center;margin-top:18px">SeniatApp · prototipo móvil de demostración<br>Reglas fiscales de snt-web · tasas BCV del ${esc(F.BCV_RATES_DATE.split('-').reverse().join('/'))}</p>`;
  },
};
