/* Notificaciones tipo push (simuladas): un aviso emergente arriba del teléfono, como el que enviaría el SENIAT a tu celular.
 * En la demostración nadie las envía: la app las genera ella misma cuando algo pasa (pago registrado, entrega confirmada, certificado resuelto…)
 * o cuando las pides con «Simular notificación». Respetan tus preferencias de «Mis notificaciones»; quedan en la bandeja. Solo en este navegador. */
const CLAVE = 'snt-app.push.v1';
export const MAX_LOG = 40;
/** Categoría → clave de preferencia de la cuenta (las de seguridad llegan siempre). */
export const CATEGORIAS = { vencimientos: 'vencimientos', despachos: 'despachos', facturacion: 'facturacion', retenciones: 'retenciones', seguridad: null };

export function crearPush(app, storage = globalThis.localStorage) {
  const leer = () => { try { const j = JSON.parse(storage?.getItem(CLAVE)); return { activa: j?.activa !== false, log: Array.isArray(j?.log) ? j.log : [] }; } catch { return { activa: true, log: [] }; } };
  let e = leer(), n = 0; const oyentes = new Set();
  const guardar = () => { try { storage?.setItem(CLAVE, JSON.stringify(e)); } catch { /* sin almacenamiento */ } };
  const api = {
    activa: () => e.activa,
    setActiva(v) { e.activa = !!v; guardar(); },
    historial: () => e.log.slice(),
    suscribir(f) { oyentes.add(f); return () => oyentes.delete(f); },
    /** Envía un push. Devuelve la notificación, o null si el apagado general o la preferencia de esa categoría lo impiden. */
    enviar({ categoria = 'vencimientos', titulo, texto = '', ir = '#/notificaciones', tono = 'info', icono = 'campana' }) {
      if (!e.activa) return null;
      const clave = CATEGORIAS[categoria]; if (clave && app.cuenta && app.cuenta.pref(clave) === false) return null;
      const reloj = app.hoy ? app.hoy().getTime() : Date.now();
      const p = { id: `push-${reloj}-${++n}-${Math.floor(Math.random() * 1e4)}`, categoria, titulo: String(titulo), texto: String(texto), ir, tono, icono, ts: new Date(reloj).toISOString() };
      e.log = [p, ...e.log].slice(0, MAX_LOG); guardar(); oyentes.forEach(f => f(p)); return p;
    },
    reiniciar() { e = { activa: true, log: [] }; guardar(); },
  };
  return api;
}
