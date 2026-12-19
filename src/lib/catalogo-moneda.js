/* Moneda del precio de un ítem del catálogo: bolívares, dólares o euros. El precio se guarda tal como lo escribió la persona y
 * se convierte a bolívares a la tasa BCV al agregarlo a una factura (la factura siempre se calcula en Bs.). */
export const MONEDAS_CAT = [
  { code: 'BS', simbolo: 'Bs.', nombre: 'Bolívares' },
  { code: 'USD', simbolo: 'US$', nombre: 'Dólares' },
  { code: 'EUR', simbolo: '€', nombre: 'Euros' },
];
export const monedaDe = x => MONEDAS_CAT.find(m => m.code === x?.moneda) ?? MONEDAS_CAT[0];
export const precioEtq = x => (x.precio ? `${monedaDe(x).simbolo} ${x.precio}` : 'Sin precio');
