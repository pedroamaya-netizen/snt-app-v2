/* Personalización de los documentos: el logo del contribuyente (PNG, JPEG o WebP, hasta 2 MB) se guarda en este navegador y sale en el PDF,
 * debajo del logo del SENIAT (como la app Dart). Nada se sube a ningún servidor. */
const CLAVE = 'snt-app.logo.v1';
export const TIPOS_LOGO = ['image/png', 'image/jpeg', 'image/webp'];
export const MAX_LOGO = 2 * 1024 * 1024;
export const validarLogo = ({ type, size }) => {
  if (!TIPOS_LOGO.includes(type)) return 'El logo debe ser una imagen PNG, JPEG o WebP.';
  if (!(size > 0)) return 'El archivo está vacío.';
  if (size > MAX_LOGO) return 'El logo pesa más de 2 MB. Elige una imagen más liviana.';
  return null;
};

export function crearPersonalizacion(app, storage = globalThis.localStorage) {
  const leer = () => { try { const j = JSON.parse(storage?.getItem(CLAVE) ?? 'null'); return j?.dataUrl ? j : null; } catch { return null; } };
  let logo = leer();
  const api = {
    logo: () => logo,
    /** Guarda el logo desde un archivo (File). Lanza Error en español si no sirve. */
    async guardarArchivo(file) {
      const mal = validarLogo(file); if (mal) throw new Error(mal);
      const dataUrl = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('No se pudo leer la imagen.')); r.readAsDataURL(file); });
      await new Promise((ok, no) => { const i = new Image(); i.onload = ok; i.onerror = () => no(new Error('La imagen está dañada o no se puede abrir.')); i.src = dataUrl; });
      logo = { dataUrl, tipo: file.type, nombre: String(file.name ?? 'logo').slice(0, 60), bytes: file.size, guardadoEl: new Date().toISOString() };
      try { storage?.setItem(CLAVE, JSON.stringify(logo)); } catch { logo = null; throw new Error('No hay espacio en este navegador para guardar el logo.'); }
      return logo;
    },
    quitar() { logo = null; try { storage?.removeItem(CLAVE); } catch { /* sin almacenamiento */ } },
    /** { bytes, pw, ph } en JPEG sobre fondo blanco (el PDF solo dibuja JPEG), o null si no hay logo. Solo en el navegador. */
    async paraPdf() {
      if (!logo) return null;
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = logo.dataUrl; });
      const k = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight)), pw = Math.max(1, Math.round(img.naturalWidth * k)), ph = Math.max(1, Math.round(img.naturalHeight * k));
      const c = document.createElement('canvas'); c.width = pw; c.height = ph; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, pw, ph); g.drawImage(img, 0, 0, pw, ph);
      const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.92));
      return { bytes: new Uint8Array(await blob.arrayBuffer()), pw, ph };
    },
    resumen: () => ({ logo: !!logo }),
    reiniciar() { api.quitar(); },
  };
  return api;
}
