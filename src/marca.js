/* Trazo de la «S» triple del logo SENIAT (lienzo de 616×460). Lo usan la credencial del RIF, los anuncios del inicio y las cabeceras de los asistentes. */
export const S_MARCA = "M159.72 33.88 L387.2 0 C290.4 60.5 205.7 121 229.9 174.24 C249.26 217.8 338.8 229.9 333.96 302.5 C329.12 363 271.04 406.56 227.48 430.76 L0 459.8 C72.6 399.3 150.04 338.8 145.2 285.56 C140.36 237.16 48.4 222.64 53.24 150.04 C58.08 91.96 111.32 58.08 159.72 33.88 Z";
const COLORES = [['#2C3679', 0], ['#3A4590', 114], ['#4E5BA3', 229]];
/** <svg> con las tres «S». `clase` y `ancho` ajustan dónde y de qué tamaño se pinta. */
export const marcasS = (clase = '', ancho = 330) => `<svg class="${clase}" viewBox="0 0 616 460" width="${ancho}" aria-hidden="true">${COLORES.map(([c, x]) => `<path fill="${c}" transform="translate(${x} 0)" d="${S_MARCA}"/>`).join('')}</svg>`;
