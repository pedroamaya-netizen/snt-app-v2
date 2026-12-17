// GENERADO por scripts/generar-bcv.mjs desde bcvCurrency.ts de snt-web. No editar a mano.
/**
 * Moneda de referencia opcional (tasas BCV) para la factura electrónica.
 *
 * Reglas:
 *  - La factura SIEMPRE se emite en bolívares (Bs.). La divisa es solo una ayuda para cotizar o cargar precios.
 *  - Por defecto la moneda es Bs.; solo se puede elegir USD, EUR, CNY, TRY o RUB, con su tasa oficial BCV.
 *  - Se trabaja con 4 decimales en las tasas: se guardan como texto y se calculan con enteros (BigInt), sin flotantes.
 *  - Las tasas son las del BCV DEL DÍA (se actualizan cada día; ver BCV_RATES_DATE y window.__ENV__.BCV_TASAS).
 *  - Los montos se manejan en céntimos (enteros) y se muestran al estilo venezolano: 250.000,00.
 *  - Nunca se usa el símbolo de dólar: solo códigos ISO (USD, EUR, CNY, TRY, RUB) y "Bs.".
 *
 * TypeScript "solo tipos" (sin enum ni namespace): Node lo ejecuta directo y el build del prototipo lo
 * convierte a JavaScript con stripTypeScriptTypes.
 */

                                                                    
                                                     
                                            

/** Moneda con la que arranca toda factura nueva. */
export const DEFAULT_CURRENCY                  = 'BS';

/** Fecha (AAAA-MM-DD) de las tasas de BCV_RATES. Hay que cambiarla junto con las tasas cada día. */
export const BCV_RATES_DATE = '2026-12-11';

/** Tasas oficiales BCV del día: 1 unidad de la divisa = X Bs. (4 decimales). */
export const BCV_RATES                                            = {
  EUR: '1014.0371',
  CNY: '140.6446',
  TRY: '18.3834',
  RUB: '11.4028',
  USD: '939.3233',
};

export const CURRENCY_OPTIONS                                                          = [
  { code: 'BS', label: 'Bs. (Por defecto)' },
  { code: 'USD', label: 'USD · Dólar estadounidense' },
  { code: 'EUR', label: 'EUR · Euro' },
  { code: 'CNY', label: 'CNY · Yuan chino' },
  { code: 'TRY', label: 'TRY · Lira turca' },
  { code: 'RUB', label: 'RUB · Rublo ruso' },
];

export function isForeign(code                           )                          {
  return code != null && Object.prototype.hasOwnProperty.call(BCV_RATES, code);
}

/* ------------------------------------------------------------------ */
/* Aritmética exacta                                                   */
/* ------------------------------------------------------------------ */

const RATE_DECIMALS = 4;
const RATE_SCALE = 10_000n; // 4 decimales
const QTY_SCALE = 1_000_000n; // la cantidad admite hasta 6 decimales

/** División entera redondeando la mitad hacia arriba (en valor absoluto). */
function roundDiv(a        , b        )         {
  const neg = (a < 0n) !== (b < 0n);
  const x = a < 0n ? -a : a;
  const y = b < 0n ? -b : b;
  const q = (x * 2n + y) / (2n * y);
  return neg ? -q : q;
}

/** "938.4037" (o 938,4037) → 9384037n, escala 1e4. Si trae más decimales se redondea a 4. */
export function parseRate(rate                 )         {
  const s = typeof rate === 'number' ? rate.toFixed(RATE_DECIMALS + 4) : String(rate).trim().replace(',', '.');
  const m = /^(\d+)(?:\.(\d*))?$/.exec(s);
  if (!m) throw new Error(`Tasa BCV inválida: ${rate}`);
  const dec = (m[2] ?? '').padEnd(RATE_DECIMALS + 1, '0');
  const base = BigInt(m[1]) * RATE_SCALE + BigInt(dec.slice(0, RATE_DECIMALS));
  return base + (Number(dec[RATE_DECIMALS]) >= 5 ? 1n : 0n);
}

/** Tasa de una divisa, con posibles sobreescrituras (p. ej. la publicada ese día por el BCV). */
export function rateOf(code                 , overrides                                           )         {
  return parseRate(overrides?.[code] ?? BCV_RATES[code]);
}

/**
 * Texto de un campo de monto del portal → céntimos.
 * Acepta formato venezolano ("1.234,56", "5.000", "12,5"); más de 2 decimales se redondean.
 */
export function parseAmount(input                                    )         {
  if (typeof input === 'number') return Number.isFinite(input) ? BigInt(Math.round(input * 100)) : 0n;
  const s = String(input ?? '').trim().replace(/\s/g, '');
  if (!s) return 0n;
  const neg = s.startsWith('-');
  const clean = s.replace(/^-/, '').replace(/\./g, '');
  const m = /^(\d*)(?:,(\d*))?$/.exec(clean);
  if (!m || (m[1] === '' && !m[2])) return 0n;
  const dec = (m[2] ?? '').padEnd(3, '0');
  // Céntimos + redondeo por el tercer decimal (mitad hacia arriba).
  const cents = BigInt(m[1] || '0') * 100n + BigInt(dec.slice(0, 2)) + (Number(dec[2]) >= 5 ? 1n : 0n);
  return neg ? -cents : cents;
}

/** Cantidad ("2", "1,5") → millonésimas. */
export function parseQuantity(input                                    )         {
  const s = typeof input === 'number' ? String(input) : String(input ?? '').trim().replace(',', '.');
  const m = /^(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || (m[1] === '' && !m[2])) return 0n;
  return BigInt(m[1] || '0') * QTY_SCALE + BigInt((m[2] ?? '').slice(0, 6).padEnd(6, '0') || '0');
}

/** Céntimos en divisa → céntimos en Bs. a la tasa BCV. */
export function toBolivares(foreignCents        , rateScaled        )         {
  return roundDiv(foreignCents * rateScaled, RATE_SCALE);
}

/** Céntimos en Bs. → céntimos en divisa (solo referencial). */
export function toForeign(bsCents        , rateScaled        )         {
  return rateScaled === 0n ? 0n : roundDiv(bsCents * RATE_SCALE, rateScaled);
}

/** Monto de la línea: cantidad × precio unitario, en céntimos. */
export function lineAmount(quantity                 , unitPriceCents        )         {
  return roundDiv(parseQuantity(quantity) * unitPriceCents, QTY_SCALE);
}

/* ------------------------------------------------------------------ */
/* Formato venezolano                                                  */
/* ------------------------------------------------------------------ */

function groupThousands(int        )         {
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** 25000000n → "250.000,00" */
export function formatAmount(cents                 )         {
  const c = typeof cents === 'number' ? BigInt(Math.round(cents)) : cents;
  const neg = c < 0n;
  const abs = neg ? -c : c;
  const int = (abs / 100n).toString();
  const dec = (abs % 100n).toString().padStart(2, '0');
  return `${neg ? '-' : ''}${groupThousands(int)},${dec}`;
}

/** 9384037n → "938,4037" (4 decimales) */
export function formatRate(rateScaled        )         {
  const int = (rateScaled / RATE_SCALE).toString();
  const dec = (rateScaled % RATE_SCALE).toString().padStart(RATE_DECIMALS, '0');
  return `${groupThousands(int)},${dec}`;
}

/** "1.234,56 Bs." o "5,33 USD" — nunca con símbolo de dólar. */
export function formatMoney(cents                 , currency                 )         {
  return `${formatAmount(cents)} ${currency === 'BS' ? 'Bs.' : currency}`;
}

/** "Tasa BCV del día: 938,4037 Bs./USD" */
export function rateBadge(code                 , rateScaled        )         {
  return `Tasa BCV del día: ${formatRate(rateScaled)} Bs./${code}`;
}

/* ------------------------------------------------------------------ */
/* IVA por ítem y por alícuota                                         */
/* ------------------------------------------------------------------ */

export const ALIQUOT_LABEL                                    = {
  E: 'Exento',
  R: '8 %',
  G: '16 %',
  A: '16 % + 15 % adicional',
};

/** Orden en que se muestran los subtotales. */
export const ALIQUOT_ORDER                     = ['E', 'R', 'G', 'A'];

                               
               
                                                                                               
              
                                                    
                     
                
 

/** IVA de una base. La adicional se calcula como 31 % y se separa en 16 % + 15 % (igual que el portal). */
export function vatOf(base        , aliquot         )               {
  if (aliquot === 'E') return { base, vat: 0n, additional: 0n, total: 0n };
  if (aliquot === 'R') { const v = roundDiv(base * 8n, 100n); return { base, vat: v, additional: 0n, total: v }; }
  if (aliquot === 'G') { const v = roundDiv(base * 16n, 100n); return { base, vat: v, additional: 0n, total: v }; }
  const total = roundDiv(base * 31n, 100n);
  const vat = roundDiv(base * 16n, 100n);
  return { base, vat, additional: total - vat, total };
}

/* ------------------------------------------------------------------ */
/* Ítems del editor                                                    */
/* ------------------------------------------------------------------ */

/** Ítem del borrador. `precio` es SIEMPRE el precio unitario en Bs. (lo que viaja al backend). */
                            
              
                      
                   
                 
                                                                                                       
                        
                    
 

/**
 * El usuario escribe el precio en la divisa: se guarda lo escrito y el precio en Bs. que irá en la factura
 * (precio en divisa × tasa BCV, redondeado al céntimo). Así cantidad × precio Bs. = monto Bs. del documento.
 */
export function priceFromForeign(input        , code                 , rateScaled        )                                             {
  if (String(input ?? '').trim() === '') return { precio: '', precioDivisa: '' };
  return { precioDivisa: input, precio: formatAmount(toBolivares(parseAmount(input), rateScaled)) };
}

/** Cambio de moneda de referencia: convierte los precios ya cargados. */
export function repriceItems                     (
  items              ,
  to                 ,
  rates                                           ,
)      {
  return items.map(item => {
    if (!isForeign(to)) {
      const { precioDivisa: _omit, ...rest } = item;
      return rest     ;
    }
    if (String(item.precio ?? '').trim() === '') return { ...item, precioDivisa: '' };
    const rate = rateOf(to, rates);
    const foreign = toForeign(parseAmount(item.precio), rate);
    return { ...item, precioDivisa: formatAmount(foreign), precio: formatAmount(toBolivares(foreign, rate)) };
  });
}

                              
              
                      
                   
                   
                       
                                                                  
                   
                                                  
                               
                    
 

export function summarizeItem(item           , currency                 )              {
  const amountBs = lineAmount(item.cantidad, parseAmount(item.precio));
  return {
    key: item.key,
    descripcion: item.descripcion.trim(),
    cantidad: item.cantidad,
    aliquot: item.alicuota,
    aliquotLabel: ALIQUOT_LABEL[item.alicuota],
    amountBs,
    amountForeign: isForeign(currency) ? lineAmount(item.cantidad, parseAmount(item.precioDivisa ?? '')) : null,
    vat: vatOf(amountBs, item.alicuota),
  };
}

                                                                                                                   

/** Subtotales por alícuota: el IVA se calcula sobre la base agrupada (no sumando el IVA de cada línea). */
export function subtotalsByAliquot(items                        )                    {
  return ALIQUOT_ORDER.flatMap(a => {
    const lines = items.filter(i => i.aliquot === a);
    if (!lines.length) return [];
    const base = lines.reduce((s, i) => s + i.amountBs, 0n);
    const v = vatOf(base, a);
    return [{ aliquot: a, label: ALIQUOT_LABEL[a], base, vat: v.vat, additional: v.additional }];
  });
}

/* ------------------------------------------------------------------ */
/* Total y leyenda legal                                               */
/* ------------------------------------------------------------------ */

                                   
                          
                                                                       
               
                                                                 
                      
 

/** Referencia que se guarda con la factura emitida: el total en Bs. ya no cambia aunque cambie la tasa. */
export function foreignReference(totalBsCents        , code                 , rates                                           )                   {
  const rate = rateOf(code, rates);
  return { codigo: code, tasa: formatRateRaw(rate), totalDivisa: toForeign(totalBsCents, rate) };
}

function formatRateRaw(rateScaled        )         {
  return `${rateScaled / RATE_SCALE}.${(rateScaled % RATE_SCALE).toString().padStart(RATE_DECIMALS, '0')}`;
}

/** Leyenda al pie de la factura emitida cuando se usó una divisa de referencia. */
export function legalLegend(ref                  )         {
  const rate = parseRate(ref.tasa);
  return 'Documento emitido en moneda de curso legal (Bolívares - Bs.) de conformidad con el Art. 128 de la Ley del BCV, ' +
    'Art. 25 de la Ley del IVA y las Providencias Administrativas SNAT/2011/00071 y SNAT/2024/000102. ' +
    `Monto referencial en ${ref.codigo}: ${formatAmount(ref.totalDivisa)} a la tasa oficial BCV del día de Bs. ${formatRate(rate)} por ${ref.codigo}.`;
}
