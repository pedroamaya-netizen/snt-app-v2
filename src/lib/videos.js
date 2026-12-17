/* Videos de ayuda de la app oficial: título, duración y número de pasos. Aquí solo hay catálogo y un reproductor de demostración: el archivo de video real se conecta cuando haya servicio. */
export const CATEGORIAS = [{ id: 'cuenta', nombre: 'Tu cuenta' }, { id: 'rif', nombre: 'RIF y obligaciones' }, { id: 'empresas', nombre: 'Empresas' }];
const V = (id, cat, titulo, seg, pasos, icono) => ({ id, cat, titulo, seg, pasos, icono });
export const VIDEOS = [
  V('usuario', 'cuenta', 'Usa tu usuario del SENIAT', 26, 5, 'perfil'),
  V('activar', 'cuenta', 'Activa tu cuenta', 34, 7, 'check'),
  V('reactivar', 'cuenta', 'Reactiva tu cuenta', 34, 7, 'reiniciar'),
  V('clave-olvido', 'cuenta', 'Recupera tu contraseña', 30, 6, 'llave'),
  V('datos-olvido', 'cuenta', 'Recupera tus datos', 33, 7, 'escudo'),
  V('biometria', 'cuenta', 'Activa tu rostro o tu huella', 23, 4, 'huella'),
  V('biometria-entrar', 'cuenta', 'Ingresa con tu rostro o tu huella', 22, 4, 'huella'),
  V('solo-clave', 'cuenta', 'Entra solo con tu contraseña', 29, 6, 'candado'),
  V('desvincular', 'cuenta', 'Desvincula este teléfono', 22, 4, 'dispositivo'),
  V('avisos', 'cuenta', 'Entiende los avisos de tu inicio', 28, 6, 'campana'),
  V('clave-cambio', 'cuenta', 'Cambia tu contraseña', 30, 6, 'candado'),
  V('contacto', 'cuenta', 'Cambia tu correo o tu teléfono', 26, 5, 'sobre'),
  V('soporte', 'cuenta', 'Contacta al SENIAT', 23, 4, 'auricular'),
  V('descarga-rif', 'rif', 'Descarga tu RIF', 19, 3, 'nota'),
  V('rif-publico', 'rif', 'Mira tu RIF sin iniciar sesión', 28, 6, 'escanear'),
  V('rif-datos', 'rif', 'Actualiza los datos de tu RIF', 28, 5, 'lapiz'),
  V('domicilio', 'rif', 'Cambia tu domicilio fiscal', 33, 7, 'ubicacion'),
  V('cartelera', 'rif', 'Consulta tu cartelera fiscal', 22, 4, 'cartelera'),
  V('compromisos', 'rif', 'Revisa tus compromisos', 22, 4, 'calendario'),
  V('pagos', 'rif', 'Consulta tus pagos', 25, 5, 'reporte'),
  V('cambia-empresa', 'empresas', 'Cambia a tu empresa', 20, 3, 'cambio'),
  V('pide-acceso', 'empresas', 'Pide acceso a una empresa', 30, 6, 'edificio'),
  V('acepta-invitacion', 'empresas', 'Acepta una invitación', 26, 5, 'sobre'),
  V('da-acceso', 'empresas', 'Da acceso a otra persona', 33, 7, 'perfil'),
  V('aprueba-solicitud', 'empresas', 'Aprueba una solicitud de acceso', 27, 5, 'check'),
];
/** Los que se muestran en «Aprende en un minuto» (Perfil). */
export const DESTACADOS = ['usuario', 'activar', 'clave-olvido', 'datos-olvido', 'biometria', 'descarga-rif', 'cambia-empresa'];
export const video = id => VIDEOS.find(v => v.id === id) ?? null;
export const duracion = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
