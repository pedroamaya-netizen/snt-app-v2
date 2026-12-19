/* Utilidades de interfaz: escape, formatos, íconos y mini-render. */
import * as F from './lib/fiscal.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const bs = n => `Bs. ${F.fmt(n)}`;
export const bsNeg = n => (n < 0 ? `<span class="neg">− Bs. ${F.fmt(Math.abs(n))}</span>` : `Bs. ${F.fmt(n)}`);
export const fechaCorta = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso)); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
export const hora = iso => { const m = /T(\d{2}):(\d{2}):?(\d{2})?/.exec(String(iso)); if (!m) return ''; const h = Number(m[1]); return `${String((h + 11) % 12 + 1).padStart(2, '0')}:${m[2]}:${m[3] ?? '00'} ${h < 12 ? 'a. m.' : 'p. m.'}`; };
export const periodoDe = iso => String(iso).slice(0, 7);
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const nombrePeriodo = p => { const [y, m] = p.split('-').map(Number); return `${MESES[m - 1][0].toUpperCase()}${MESES[m - 1].slice(1)} ${y}`; };
export const sumaMes = (p, d) => { const [y, m] = p.split('-').map(Number); const f = new Date(Date.UTC(y, m - 1 + d, 1)); return `${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, '0')}`; };

const P = {
  inicio: '<path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  factura: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5M12 9v0"/>',
  nueva: '<path d="M6 3h9l4 4v14H6z"/><path d="M12.5 11v6M9.5 14h6"/>',
  lista: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  libro: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>',
  mas: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  atras: '<path d="M15 5l-7 7 7 7"/>',
  candado: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  dispositivo: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  huella: '<path d="M12 10a2 2 0 0 0-2 2c0 1.020-.1 2.510-.260 4"/><path d="M14 13.120c0 2.380 0 6.380-1 8.880"/><path d="M17.290 21.020c.120-.6.430-2.300.5-3.020"/><path d="M2 12a10 10 0 0 1 18-6"/><path d="M2 16h.01"/><path d="M21.800 16c.2-2 .131-5.354 0-6"/><path d="M5 19.500C5.500 18 6 15 6 12a6 6 0 0 1 .34-2"/><path d="M8.650 22c.21-.66.45-1.320.57-2"/><path d="M9 6.800a6 6 0 0 1 9 5.200v2"/>',
  ubicacion: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>',
  ayuda: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.400-1 .9-1 1.700M12 17h.01"/>',
  auricular: '<path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h2.500v5H5a1 1 0 0 1-1-1zM20 14h-2.500v5H19a1 1 0 0 0 1-1z"/>',
  salir: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9"/>',
  lapiz: '<path d="M4 20l1-4L16.500 4.500a2 2 0 0 1 3 3L8 19zM14.500 6.500l3 3"/>',
  telefono: '<path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  ruta: '<path d="M21 3L3 10.500l7.500 2.500L13 21z"/>',
  escanear: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M8 12h8"/>',
  campana: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4"/>',
  cartelera: '<path d="M4 5h16v11H4z"/><path d="M8 20h8M12 16v4M8 9h8M8 12h5"/>',
  servicios: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  camion: '<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7M7 19.5a1.5 1.5 0 1 0 0-.01M17 19.5a1.5 1.5 0 1 0 0-.01"/>',
  der: '<path d="M9 5l7 7-7 7"/>',
  abajo: '<path d="M5 9l7 7 7-7"/>',
  cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  subir: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>',
  imagen: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M21 16l-5-5-8 8"/>',
  bajar: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',
  basura: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  regalo: '<path d="M4 9h16v4H4zM6 13v7h12v-7M12 9v11M12 9S9 9 8.5 7A2 2 0 0 1 12 6a2 2 0 0 1 3.5 1C15 9 12 9 12 9z"/>',
  copiar: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  check: '<path d="M5 13l4 4L19 7"/>',
  catalogo: '<path d="M4 7l8-4 8 4v10l-8 4-8-4z"/><path d="M4 7l8 4 8-4M12 11v10"/>',
  perfil: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  rif: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.5-2 1.7-3 3-3s2.5 1 3 3M14 10h4M14 14h3"/>',
  nota: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 14h6"/>',
  imprimir: '<path d="M7 9V3h10v6M7 17H5a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-2"/><rect x="7" y="14" width="10" height="7"/>',
  compartir: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  reporte: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  reiniciar: '<path d="M4 4v6h6M20 20v-6h-6"/><path d="M20 10A8 8 0 0 0 6 6L4 10M4 14a8 8 0 0 0 14 4l2-4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
  alertac: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16v.01"/>',
  alerta: '<path d="M12 3.5 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.01"/>',
  play: '<path d="M8 5.2v13.6a.6.6 0 0 0 .9.5l10.8-6.8a.6.6 0 0 0 0-1L8.9 4.7a.6.6 0 0 0-.9.5z" fill="currentColor"/>',
  pausa: '<rect x="6.5" y="5" width="3.6" height="14" rx="1.2" fill="currentColor"/><rect x="13.9" y="5" width="3.6" height="14" rx="1.2" fill="currentColor"/>',
  repetir: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
  volumen: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.7 7.7 0 0 1 0 11"/>',
  silencio: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  sobre: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7.5 8.5 6 8.5-6"/>',
  cambio: '<path d="M8 4 4 8l4 4M4 8h16M16 20l4-4-4-4M20 16H4"/>',
  escudo: '<path d="M12 3 5 6v5.5c0 4.3 3 7.6 7 9.5 4-1.9 7-5.2 7-9.5V6z"/>',
  llave: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3"/>',
  buscar: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/>',
  mas2: '<path d="M5 12h14M12 5v14"/>',
  billetera: '<path d="M19 7V5.5A1.5 1.5 0 0 0 17.5 4H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h12a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2H5.5"/><path d="M16 13.5h.01" stroke-width="2.6"/>',
  rostro: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M9 9v1.6M15 9v1.6M12 9v4.2h-1M8.6 16.2c2 1.9 4.8 1.9 6.8 0"/>',
  movil: '<rect x="7" y="2.5" width="10" height="19" rx="2.4"/><path d="M10.6 18.4h2.8"/>',
  edificio: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7.5h2M13 7.5h2M9 11.5h2M13 11.5h2M10 21v-4h4v4"/>',
};
export const ico = (n, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${P[n] ?? ''}</svg>`;

export const BADGES = {
  FACTURA: '<span class="badge fac">Factura</span>', NOTA_CREDITO: '<span class="badge nc">Nota de crédito</span>',
  NOTA_DEBITO: '<span class="badge nd">Nota de débito</span>', PROFORMA: '<span class="badge prf">Proforma</span>',
};
export const estadoBadge = d => (d.estado === 'ANULADO' ? '<span class="badge anulado">Anulada</span>' : d.estado === 'CONVERTIDA' ? '<span class="badge prf">Convertida</span>' : '');
export const TITULO_DOC = { FACTURA: 'Factura', NOTA_CREDITO: 'Nota de crédito', NOTA_DEBITO: 'Nota de débito', PROFORMA: 'Proforma' };

/** Texto de alícuota para pantalla: sin «31 %» ni marcas (R)/(A). */
export const alic = a => F.etiquetaAlicuota(a);

/** Selector Emitidos | Recibidos que comparten las dos listas de documentos. */
export const segmentoDocs = activo => `<div class="segmento seg-docs" role="group" aria-label="Documentos">
  <button type="button" data-ir="#/facturar" aria-pressed="${activo === 'emitidos'}">Emitidos</button>
  <button type="button" data-ir="#/recibidos" aria-pressed="${activo === 'recibidos'}">Recibidos</button></div>`;

/** «1 factura» / «3 facturas». */
export const plural = (n, uno, otros) => `${n === 1 ? '1' : new Intl.NumberFormat('es-VE').format(n)} ${n === 1 ? uno : otros}`;

/** Iniciales de la razón social o del nombre, sin «C.A.», «S.A.», «de»… */
export const iniciales = n => { const p = String(n ?? '').split(/[\s,]+/).filter(w => w && !/^(c\.?a\.?|s\.?a\.?|s\.?r\.?l\.?|de|del|la|el|los|las|y|e)$/i.test(w)); return (Array.from(p[0] ?? '?')[0] + (p[1] ? Array.from(p[1])[0] : '')).toUpperCase(); };
