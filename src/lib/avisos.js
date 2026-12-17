/* Anuncios del inicio («De interés»): hasta cuatro tarjetas que dicen qué requiere atención ahora.
 * 1 la próxima obligación (o «estás al día») · 2 un acceso a empresa aprobado · 3 invitaciones por responder · 4 un documento por vencer.
 * Cada anuncio: { id, tipo: vence|vencida|logro|info, etiqueta, titulo, texto, boton, ruta, alAbrir? }. */
import { fechaCorta, plural } from '../ui.js';

const LICENCIA_DIAS = 13;   // demostración: la licencia de actividad económica siempre vence en 13 días
const ROL = { Autorizado: 'persona autorizada', 'Representante legal': 'representante legal', Accionista: 'accionista' };

export function crearAvisos(app) {
  return {
    lista() {
      const out = [], c = app.cuenta.obtener(), sig = app.cartelera.resumen().proxima;
      if (sig && sig.estado === 'VENCIDA') out.push({ id: 'obligacion', tipo: 'vencida', etiqueta: 'Vencida', titulo: `Tu ${sig.titulo} venció el ${fechaCorta(sig.fecha)}`, texto: sig.dias === -1 ? 'Venció ayer. Regularízala cuanto antes.' : `Venció hace ${-sig.dias} días. Regularízala cuanto antes.`, boton: 'Resolver', ruta: '#/cartelera' });
      else if (sig) out.push({ id: 'obligacion', tipo: 'vence', etiqueta: 'Por vencer', titulo: `Tu ${sig.titulo} vence el ${fechaCorta(sig.fecha)}`, texto: sig.dias <= 0 ? 'Vence hoy. La fecha es referencial: confírmala en el calendario oficial.' : `Faltan ${plural(sig.dias, 'día', 'días')}. La fecha es referencial: confírmala en el calendario oficial.`, boton: 'Resolver', ruta: '#/cartelera' });
      else out.push({ id: 'obligacion', tipo: 'logro', etiqueta: 'Todo en orden', titulo: 'Estás al día', texto: 'No tienes pagos pendientes en los próximos 30 días.', boton: 'Ver cartelera', ruta: '#/cartelera' });
      const natural = !/^[JG]/i.test(app.store.perfil.rif ?? '');   // solo las personas se vinculan a empresas
      const ap = natural && c.aprobada && c.empresas.find(x => x.id === c.aprobada);
      if (ap) out.push({ id: 'aprobada', tipo: 'logro', etiqueta: 'Buenas noticias', titulo: 'Tu acceso a la empresa fue aprobado', texto: `${ap.nombre} Ya puedes entrar a la empresa.`, boton: 'Ir a la empresa', ruta: '#/perfil/empresas', alAbrir: a => a.cuenta.verAprobada() });
      if (natural && c.invitaciones.length) { const i = c.invitaciones[0], n = c.invitaciones.length; out.push({ id: 'invitacion', tipo: 'info', etiqueta: 'Para tu información', titulo: n === 1 ? 'Una invitación por responder' : `${n} invitaciones por responder`, texto: n === 1 ? `${i.nombre} te invitó como ${ROL[i.rol] ?? i.rol.toLowerCase()}.` : `${i.nombre} y ${plural(n - 1, 'empresa más', 'empresas más')} te invitaron.`, boton: 'Ver invitación', ruta: '#/perfil/empresas', alAbrir: a => { (a.s.emp ??= {}).seg = 'solicitudes'; } }); }
      out.push({ id: 'licencia', tipo: 'vence', etiqueta: 'Por vencer', titulo: 'Un documento por actualizar', texto: `La licencia de actividad económica vence en ${LICENCIA_DIAS} días.`, boton: 'Ver en el calendario', ruta: '#/cartelera/calendario' });
      return out;
    },
  };
}
