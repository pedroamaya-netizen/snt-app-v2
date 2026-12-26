/* Declaraciones (DEMOSTRACIÓN): IVA 99030, retenciones de IVA (forma 35), IGTF 99021, aporte DPP 99019 e ISLR definitiva/estimada.
 * Las fórmulas son las del servidor de demostración (seniatapp-demo/servidor/facturador.mjs); NO están validadas por el equipo tributario.
 * Nada se envía al SENIAT: la planilla, su número y su estado solo existen en este navegador. */
import * as F from './fiscal.js';
import * as L from './libros.js';
import { librosEjemplo } from './libros-ejemplo.js';
import { hoyCaracas, sumaMesPeriodo, montoNum } from './retenciones.js';

export const CLAVE = 'snt-app.declaraciones.v1';
const r2 = F.r2, max0 = n => Math.max(0, r2(n)), suma = (...x) => r2(x.reduce((a, b) => a + b, 0));

export const ESTADO = { PENDIENTE_PAGO: 'Pendiente de pago', SIN_PAGO: 'Sin monto a pagar', ANULADA: 'Reemplazada' };

/* ---------- IVA · forma 99030 ---------- */
/** Conceptos de la planilla en sus tres partes: [n.º, concepto, casilla de base, casilla de monto]. */
export const PARTES_99030 = [
  ['deb', 'Débitos', [
    [1, 'Ventas internas no gravadas', 40], [2, 'Ventas de exportación', 41], [3, 'Ventas internas gravadas por alícuota general', 42, 43],
    [4, 'Ventas internas gravadas por alícuota general más alícuota adicional', 442, 452], [5, 'Ventas internas gravadas por alícuota reducida', 443, 453],
    [6, 'Total ventas y débitos fiscales para efectos de determinación', 46, 47], [7, 'Ajustes a los débitos fiscales de períodos anteriores', null, 48],
    [8, 'Certificados de débitos fiscales exonerados registrados en el período', null, 80], [9, 'Total débitos fiscales', null, 49]]],
  ['cre', 'Créditos', [
    [10, 'Compras no gravadas y/o sin derecho a crédito fiscal', 30], [11, 'Importaciones gravadas por alícuota general', 31, 32],
    [12, 'Importaciones gravadas por alícuota general más alícuota adicional', 312, 322], [13, 'Importaciones gravadas por alícuota reducida', 313, 323],
    [14, 'Compras internas gravadas por alícuota general', 33, 34], [15, 'Compras internas gravadas por alícuota general más alícuota adicional', 332, 342],
    [16, 'Compras internas gravadas por alícuota reducida', 333, 343], [17, 'Total compras y créditos fiscales del período', 35, 36],
    [18, 'Créditos fiscales totalmente deducibles', null, 70], [19, 'Créditos fiscales por la aplicación del porcentaje de la prorrata', null, 37],
    [20, 'Total créditos fiscales deducibles (casillas 70 + 37)', null, 71], [21, 'Excedente de créditos fiscales del mes anterior', null, 20],
    [22, 'Reintegro solicitado (solo exportadores)', null, 21], [23, 'Reintegro solicitado por suministros a entes exonerados', null, 81],
    [24, 'Ajustes a los créditos fiscales de períodos anteriores', null, 38], [25, 'Certificados de débitos fiscales exonerados emitidos por entes exonerados', null, 82],
    [26, 'Total créditos fiscales', null, 39]]],
  ['pag', 'Total a pagar', [
    [27, 'Total cuota tributaria del período', null, 53], [28, 'Excedente de crédito fiscal para el mes siguiente', null, 60],
    [29, 'Impuesto pagado en declaraciones sustituidas', null, 22], [30, 'Retenciones descontadas en declaraciones sustituidas', null, 51],
    [31, 'Percepciones descontadas en declaraciones sustituidas', null, 24], [32, 'Subtotal impuesto a pagar', null, 78],
    [33, 'Retenciones acumuladas por descontar', null, 54], [34, 'Retenciones del período', null, 66],
    [35, 'Créditos adquiridos por cesión de retenciones', null, 72], [36, 'Recuperación de retenciones solicitada', null, 73],
    [37, 'Total retenciones', null, 74], [38, 'Retenciones soportadas y descontadas en esta declaración', null, 55],
    [39, 'Saldo de retenciones de IVA no aplicado', null, 67], [40, 'Subtotal impuesto a pagar', null, 56],
    [41, 'Percepciones acumuladas en importaciones por descontar', null, 57], [42, 'Percepciones del período', null, 68],
    [43, 'Créditos adquiridos por cesión de percepciones', null, 75], [44, 'Recuperación de percepciones solicitada', null, 76],
    [45, 'Total percepciones', null, 77], [46, 'Percepciones en aduanas descontadas en esta declaración', null, 58],
    [47, 'Saldo de percepciones en aduanas no aplicado', null, 69], [48, 'Total a pagar', null, 90]]],
];

/** Casillas de la 99030 a partir de los renglones de ambos libros y del arrastre del mes anterior. */
export function casillas99030(ventas, compras, arrastre = {}) {
  const tv = L.sumar(ventas), tc = L.sumar(compras), c = {};
  // Aquí se aparta del servidor de demostración, que las deja en 0: 41, 442/452, 31/32 y 332/342 se suman de los libros.
  c[40] = tv.noGravadas; c[41] = tv.exportacion; c[42] = tv.base16; c[43] = tv.iva16;
  c[442] = tv.baseAd; c[452] = suma(tv.iva16Ad, tv.iva15Ad); c[443] = tv.base8; c[453] = tv.iva8;
  c[46] = suma(c[40], c[41], c[42], c[442], c[443]); c[47] = suma(c[43], c[452], c[453]); c[48] = 0; c[80] = 0; c[49] = suma(c[47], c[48], -c[80]);
  c[30] = tc.noGravadas; c[31] = tc.baseImp; c[32] = tc.ivaImp; c[312] = c[322] = c[313] = c[323] = 0;
  c[33] = tc.base16; c[34] = tc.iva16; c[332] = tc.baseAd; c[342] = suma(tc.iva16Ad, tc.iva15Ad); c[333] = tc.base8; c[343] = tc.iva8;
  c[35] = suma(c[30], c[31], c[312], c[313], c[33], c[332], c[333]); c[36] = suma(c[32], c[322], c[323], c[34], c[342], c[343]);
  c[70] = c[36]; c[37] = 0; c[71] = suma(c[70], c[37]); c[20] = r2(arrastre.credito || 0); c[21] = c[81] = c[38] = c[82] = 0;
  c[39] = suma(c[71], c[20], -c[21], -c[81], c[38], -c[82]);
  c[53] = max0(c[49] - c[39]); c[60] = max0(c[39] - c[49]); c[22] = c[51] = c[24] = 0; c[78] = max0(c[53] - (c[22] + c[51] + c[24]));
  c[54] = r2(arrastre.retenciones || 0); c[66] = tv.retenido; c[72] = c[73] = 0; c[74] = suma(c[54], c[66], c[72], -c[73], -c[51]);
  c[55] = Math.min(max0(c[74]), c[78]); c[67] = max0(c[74] - c[55]); c[56] = max0(c[78] - c[55]);
  c[57] = c[68] = c[75] = c[76] = c[77] = c[58] = c[69] = 0; c[90] = max0(c[56] - c[58]);
  return c;
}

/* ---------- Aporte DPP · 99019 ---------- */
export const DPP = { SALARIO_MINIMO_USD: 130, TASA: 62.41, ALICUOTA: 9 };
export function calcularDpp({ empleados, sueldos }) {
  const n = Number(String(empleados ?? '').trim()), declarados = montoNum(sueldos);
  const minima = r2(DPP.SALARIO_MINIMO_USD * DPP.TASA * (Number.isInteger(n) && n > 0 ? n : 0));
  const base = Math.max(minima, declarados);
  return { empleados: n, sueldos: declarados, minima, base, impuesto: r2(base * DPP.ALICUOTA / 100) };
}

/* ---------- Renta (ISLR) ---------- */
export const TARIFA1 = [[1000, 0.06, 0], [1500, 0.09, 30], [2000, 0.12, 75], [2500, 0.16, 155], [3000, 0.2, 255], [4000, 0.24, 375], [6000, 0.29, 575], [Infinity, 0.34, 875]];
export const EDITABLES = [101, 102, 103, 203, 301, 302];
export const esJuridica = rif => /^[JGC]/i.test(String(rif ?? '').trim());
export function calcularRenta(entrada, juridica) {
  const v = k => montoNum(entrada[k]), ut = F.CONFIG.UT_BS, c = {};
  c[101] = v(101); c[102] = v(102); c[103] = juridica ? 0 : v(103); c[104] = max0(c[101] - c[102] - c[103]);
  const enUt = c[104] / ut, tramo = TARIFA1.find(t => enUt <= t[0]);
  c[201] = juridica ? r2(c[104] * 0.34) : max0((enUt * tramo[1] - tramo[2]) * ut);
  c[202] = !juridica && c[104] > 0 ? r2(10 * ut) : 0; c[203] = v(203); c[204] = max0(c[201] - c[202] - c[203]);
  c[301] = v(301); c[302] = v(302); c[303] = suma(c[301], c[302]);
  return { casillas: c, totalAPagar: max0(c[204] - c[303]), credito: max0(c[303] - c[204]) };
}
export const apartadosRenta = (forma, juridica) => [
  ['A. Enriquecimiento', [[101, `Enriquecimiento ${forma === 'ESTIMADA' ? 'estimado' : 'neto'} territorial`], [102, 'Pérdidas de años anteriores'], [103, 'Desgravámenes', 'Solo personas naturales residentes.'], [104, 'Enriquecimiento gravable']]],
  ['B. Impuesto', [[201, `Impuesto según Tarifa N.º ${juridica ? '2' : '1'}`], [202, 'Rebaja personal (10 U.T.)'], [203, 'Otras rebajas (cargas familiares y otras)'], [204, 'Impuesto liquidable del ejercicio']]],
  ['C. Retenciones y anticipos', [[301, 'Retenciones de ISLR que te hicieron'], [302, 'Anticipos pagados (incluye estimada)'], [303, 'Total retenciones y anticipos']]],
];

/* ---------- Almacén y reglas de presentación ---------- */
export function crearDeclaraciones(app, storage = globalThis.localStorage) {
  const leer = () => { try { const j = JSON.parse(storage?.getItem(CLAVE) ?? 'null'); return Array.isArray(j) ? j : []; } catch { return []; } };
  let todas = leer();
  const persistir = () => { try { storage?.setItem(CLAVE, JSON.stringify(todas)); } catch { /* sin almacenamiento */ } };
  const hoy = () => hoyCaracas(app?.hoy?.() ?? new Date());
  const rif = () => app.store.perfil?.rif ?? '';
  const mesTerminado = periodo => periodo < hoy().slice(0, 7);
  const quincenaTerminada = (periodo, q) => mesTerminado(periodo) || (periodo === hoy().slice(0, 7) && q === 1 && Number(hoy().slice(8)) > 15);
  const enQuincena = (fecha, periodo, q) => String(fecha).startsWith(periodo) && (Number(String(fecha).slice(8, 10)) <= 15 ? 1 : 2) === q;
  const vigente = (tipo, clave) => todas.find(d => d.rif === rif() && d.tipo === tipo && d.clave === clave && d.estado !== 'ANULADA') ?? null;

  /** Guarda la planilla firmada; si reemplaza a otra, la anterior queda «Reemplazada». */
  function registrar({ tipo, clave, numeroBase, monto, datos, firma, reemplaza }) {
    if (!firma) throw new Error('Firma la declaración para presentarla.');
    const seq = todas.filter(d => d.rif === rif() && d.tipo === tipo).length + 1;
    const nueva = {
      rif: rif(), tipo, clave, numeroPlanilla: `${numeroBase}-${String(seq).padStart(6, '0')}`, fecha: hoy(),
      estado: monto > 0 ? 'PENDIENTE_PAGO' : 'SIN_PAGO', monto, datos, firma, sustitutiva: !!reemplaza,
    };
    todas = [...todas.map(d => (d === reemplaza ? { ...d, estado: 'ANULADA' } : d)), nueva];
    persistir();
    return nueva;
  }
  const reales = p => ({ v: L.renglonesVentas(app.store.docs, p), c: app.compras.libro(p).renglones });
  /** Lo mismo que muestra Libros: un libro sin documentos en el período lleva los datos de ejemplo. */
  const libros = p => {
    const { v, c } = reales(p), mes = hoy().slice(0, 7), hasta = p === mes ? Number(hoy().slice(8)) : 28;
    const de = (rs, libro) => (rs.length || p > mes ? rs : librosEjemplo(libro, p, hasta));
    return { v: de(v, 'VENTAS'), c: de(c, 'COMPRAS'), conEjemplo: p <= mes && (!v.length || !c.length) };
  };
  const tieneDocumentos = p => { const { v, c } = reales(p); return v.length + c.length > 0; };

  const api = {
    hoy, vigente, mesTerminado,
    listar: () => todas.filter(d => d.rif === rif()),

    /* IVA 99030 */
    forma99030(periodo, atras = 0) {
      const previo = sumaMesPeriodo(periodo, -1), declarado = vigente('99030', previo)?.datos;
      let casillas = declarado;
      if (!casillas && atras < 12 && tieneDocumentos(previo)) casillas = api.forma99030(previo, atras + 1);
      const { v, c } = libros(periodo);
      return casillas99030(v, c, { credito: casillas?.[60], retenciones: casillas?.[67] });
    },
    estadoIva(periodo) {
      const casillas = api.forma99030(periodo), hecha = vigente('99030', periodo), terminado = mesTerminado(periodo);
      return {
        casillas, total: casillas[90], vigente: hecha, conEjemplo: libros(periodo).conEjemplo,
        puedePresentar: terminado && !hecha, puedeSustituir: terminado && !!hecha && r2(casillas[90]) !== r2(hecha.monto),
        motivo: terminado ? '' : 'El mes todavía no termina: la declaración de IVA se presenta cuando cierra.',
      };
    },
    presentarIva(periodo, firma) {
      const e = api.estadoIva(periodo);
      if (e.motivo) throw new Error(e.motivo);
      if (e.vigente && !e.puedeSustituir) throw new Error('Los libros no cambiaron desde la declaración presentada.');
      return registrar({ tipo: '99030', clave: periodo, numeroBase: `99030-${periodo.replace('-', '')}`, monto: e.total, datos: e.casillas, firma, reemplaza: e.vigente });
    },

    /* Retenciones de IVA · forma 35 (solo agentes de retención) */
    estado35(periodo, q) {
      const lista = app.retenciones.listar().filter(d => d.tipo === 'IVA' && d.periodo === periodo && (Number(String(d.fechaEmision).slice(8, 10)) <= 15 ? 1 : 2) === q);
      const total = r2(lista.reduce((s, d) => s + d.totales.retenido, 0)), comprobantes = lista.length;
      const clave = `${periodo}-${q}`, hecha = vigente('35', clave), terminada = quincenaTerminada(periodo, q);
      const cambio = !!hecha && (hecha.datos.comprobantes !== comprobantes || r2(hecha.monto) !== total);
      return {
        comprobantes, total, vigente: hecha, puedePresentar: terminada && !hecha && comprobantes > 0, puedeSustituir: terminada && cambio,
        motivo: !terminada ? 'La quincena todavía no termina: la forma 35 se presenta cuando cierra.' : !hecha && !comprobantes ? 'No hay comprobantes de retención en esta quincena.' : '',
      };
    },
    presentar35(periodo, q, firma) {
      const e = api.estado35(periodo, q);
      if (e.motivo) throw new Error(e.motivo);
      if (e.vigente && !e.puedeSustituir) throw new Error('Los comprobantes no cambiaron desde la forma 35 presentada.');
      return registrar({ tipo: '35', clave: `${periodo}-${q}`, numeroBase: `35-${periodo.replace('-', '')}-${q}`, monto: e.total, datos: { comprobantes: e.comprobantes }, firma, reemplaza: e.vigente });
    },

    /* IGTF 99021 */
    percibeIgtf: () => app.store.docs.some(d => d.tipo === 'FACTURA' && d.totales.igtf > 0),
    estadoIgtf(periodo, q) {
      const facturas = app.store.docs.filter(d => d.tipo === 'FACTURA' && d.estado !== 'ANULADO' && d.totales.igtf > 0 && enQuincena(d.fechaEmision, periodo, q));
      const impuesto = r2(facturas.reduce((s, d) => s + d.totales.igtf, 0)), base = r2(facturas.reduce((s, d) => s + d.totales.igtf / 0.03, 0));
      const items = facturas.length ? [{ descripcion: 'Pagos en divisas', alicuota: 3, operaciones: facturas.length, base }] : [];
      const clave = `${periodo}-${q}`, hecha = vigente('99021', clave), terminada = quincenaTerminada(periodo, q);
      const cambio = !!hecha && (hecha.datos.operaciones !== facturas.length || r2(hecha.monto) !== impuesto);
      return {
        operaciones: facturas.length, base, impuesto, items, vigente: hecha, puedePresentar: terminada && !hecha && facturas.length > 0, puedeComplementar: terminada && cambio,
        motivo: !terminada ? 'La quincena todavía no termina: el IGTF se declara cuando cierra.' : !hecha && !facturas.length ? 'No hay operaciones con IGTF en esta quincena.' : '',
      };
    },
    presentarIgtf(periodo, q, firma) {
      const e = api.estadoIgtf(periodo, q);
      if (e.motivo) throw new Error(e.motivo);
      if (e.vigente && !e.puedeComplementar) throw new Error('Las operaciones no cambiaron desde la declaración presentada.');
      return registrar({ tipo: '99021', clave: `${periodo}-${q}`, numeroBase: `99021-${periodo.replace('-', '')}-${q}`, monto: e.impuesto, datos: { operaciones: e.operaciones, base: e.base }, firma, reemplaza: e.vigente });
    },

    /* Aporte DPP 99019: una por mes, sin sustitutiva */
    estadoDpp(periodo) {
      const hecha = vigente('99019', periodo), terminado = mesTerminado(periodo);
      return {
        vigente: hecha, extemporanea: hoy() > `${sumaMesPeriodo(periodo, 1)}-15`,
        motivo: hecha ? 'Ese mes ya tiene la declaración presentada.' : terminado ? '' : 'El mes todavía no termina: el aporte se declara cuando cierra.',
      };
    },
    validarDpp(periodo, entrada) {
      const e = api.estadoDpp(periodo), c = calcularDpp(entrada);
      if (e.motivo) return e.motivo;
      if (!Number.isInteger(c.empleados) || c.empleados <= 0) return 'El número de empleados debe ser mayor que cero.';
      return c.impuesto < 1 ? 'El monto a pagar debe ser al menos Bs. 1 para registrar la declaración.' : '';
    },
    presentarDpp(periodo, entrada, firma) {
      const error = api.validarDpp(periodo, entrada);
      if (error) throw new Error(error);
      const c = calcularDpp(entrada);
      return registrar({ tipo: '99019', clave: periodo, numeroBase: `99019-${periodo.replace('-', '')}`, monto: c.impuesto, datos: c, firma });
    },

    /* Renta (ISLR): definitiva 99025 y estimada 99026 */
    opcionesRenta() {
      const anio = Number(hoy().slice(0, 4));
      return [
        { ejercicio: anio - 1, forma: 'DEFINITIVA', extemporanea: true, motivo: '' },
        { ejercicio: anio, forma: 'ESTIMADA', extemporanea: false, motivo: '' },
        { ejercicio: anio, forma: 'DEFINITIVA', extemporanea: false, motivo: `El ejercicio ${anio} todavía no termina: la definitiva se declara el año siguiente.` },
      ];
    },
    rentaVigente: (ejercicio, forma) => vigente(forma === 'ESTIMADA' ? '99026' : '99025', String(ejercicio)),
    presentarRenta(ejercicio, forma, entrada, firma) {
      const opcion = api.opcionesRenta().find(o => o.ejercicio === Number(ejercicio) && o.forma === forma);
      if (!opcion) throw new Error('Elige el ejercicio y la forma.');
      if (opcion.motivo) throw new Error(opcion.motivo);
      if (api.rentaVigente(ejercicio, forma)) throw new Error('Ese ejercicio ya tiene esta declaración presentada.');
      const calculo = calcularRenta(entrada, esJuridica(rif()));
      if (!(calculo.casillas[101] > 0)) throw new Error('Escribe el enriquecimiento de la casilla 101 y calcula.');
      const tipo = forma === 'ESTIMADA' ? '99026' : '99025';
      return registrar({ tipo, clave: String(ejercicio), numeroBase: `${tipo}-${ejercicio}`, monto: calculo.totalAPagar, datos: calculo, firma });
    },
    reiniciar() { todas = []; persistir(); },
  };
  return api;
}
