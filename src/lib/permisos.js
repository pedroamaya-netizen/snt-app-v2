/* Roles y permisos de facturación (los mismos seis permisos y cuatro roles de la web). Simulado: en la app real los asigna quien gestiona
 * las personas y accesos de la empresa. Una persona natural factura por sí misma: siempre tiene todos. */
export const PERMISOS = [
  { id: 'VER_FACTURAS', label: 'Ver facturas', descripcion: 'Consultar las facturas emitidas y recibidas' },
  { id: 'CREAR_FACTURAS', label: 'Crear y firmar facturas', descripcion: 'Emitir facturas a nombre de la empresa' },
  { id: 'EMITIR_NOTAS', label: 'Emitir notas de crédito y débito', descripcion: 'Corregir facturas ya emitidas' },
  { id: 'GENERAR_RETENCIONES', label: 'Generar comprobantes de retención', descripcion: 'Retener el IVA a los proveedores' },
  { id: 'ADMINISTRAR_CERTIFICADO', label: 'Administrar el certificado', descripcion: 'Solicitar o revocar el certificado de facturación' },
  { id: 'GESTIONAR_PERSONAS', label: 'Gestionar personas y accesos', descripcion: 'Aprobar y cambiar los permisos de otras personas' },
];
const TODOS = PERMISOS.map(p => p.id);
export const ROLES = [
  { id: 'SOLO_VISUALIZACION', label: 'Solo visualización', descripcion: 'Puede consultar las facturas, sin emitir nada.', permisos: ['VER_FACTURAS'] },
  { id: 'FACTURADOR', label: 'Facturador', descripcion: 'Emite facturas, notas y comprobantes de retención.', permisos: ['VER_FACTURAS', 'CREAR_FACTURAS', 'EMITIR_NOTAS', 'GENERAR_RETENCIONES'] },
  { id: 'ADMINISTRADOR', label: 'Administrador', descripcion: 'Acceso completo, incluido el certificado y las personas.', permisos: TODOS },
  { id: 'PERSONALIZADO', label: 'Personalizado', descripcion: 'Eliges uno por uno los permisos.', permisos: null },
];
export const etiquetaPermiso = id => PERMISOS.find(p => p.id === id)?.label ?? id;
export const etiquetaRol = id => ROLES.find(r => r.id === id)?.label ?? id;
/** Permisos de un rol; en «Personalizado» son los marcados (en el orden de la lista, sin repetir ni inventar). */
export const permisosDeRol = (rol, marcados = []) => { const r = ROLES.find(x => x.id === rol); const l = r ? r.permisos : null; return TODOS.filter(p => (l ?? marcados).includes(p)); };
export const mensajeSin = id => `Tu rol no incluye «${etiquetaPermiso(id)}». Pídeselo a quien gestiona las personas y accesos de la empresa.`;
/** Rol que corresponde a un conjunto de permisos (para mostrar «Personalizado» cuando no coincide con ninguno). */
export const rolDe = permisos => ROLES.find(r => r.permisos && r.permisos.length === permisos.length && r.permisos.every(p => permisos.includes(p)))?.id ?? 'PERSONALIZADO';

/** Permisos exigidos por cada pantalla (como la web: ver lo emitido, crear, notas, retenciones, certificado, personas). */
export const PERMISOS_RUTA = [
  [/^#\/factura\/nueva$/, ['CREAR_FACTURAS']],
  [/^#\/(nc|nd)\//, ['VER_FACTURAS', 'EMITIR_NOTAS']],
  [/^#\/retencion\/nueva$/, ['VER_FACTURAS', 'GENERAR_RETENCIONES']],
  [/^#\/certificado/, ['ADMINISTRAR_CERTIFICADO']],
  [/^#\/perfil\/autorizadas$/, ['GESTIONAR_PERSONAS']],
  [/^#\/(facturar|doc\/|libros|catalogo|despacho|retencion|recibido)/, ['VER_FACTURAS']],
];
export const permisosDeRuta = hash => PERMISOS_RUTA.find(([re]) => re.test(hash))?.[1] ?? [];

const CLAVE = 'snt-app.acceso.v1';
export function crearAcceso(app, storage = globalThis.localStorage) {
  const leer = () => { try { const j = JSON.parse(storage?.getItem(CLAVE) ?? 'null'); return j && typeof j === 'object' ? { rol: 'ADMINISTRADOR', marcados: [], ...j } : { rol: 'ADMINISTRADOR', marcados: [] }; } catch { return { rol: 'ADMINISTRADOR', marcados: [] }; } };
  let e = leer();
  const guardar = () => { try { storage?.setItem(CLAVE, JSON.stringify(e)); } catch { /* sin almacenamiento */ } };
  const empresa = () => /^[JG]/i.test(app.store?.perfil?.rif ?? '');
  const api = {
    rol: () => (empresa() ? e.rol : 'ADMINISTRADOR'),
    permisos: () => (empresa() ? permisosDeRol(e.rol, e.marcados) : TODOS),
    marcados: () => e.marcados,
    tiene: id => api.permisos().includes(id),
    /** Primer permiso que falta para abrir `hash` (o null si puede entrar). */
    faltaPara: hash => permisosDeRuta(hash).find(p => !api.tiene(p)) ?? null,
    simular(rol, marcados = e.marcados) { e = { rol: ROLES.some(r => r.id === rol) ? rol : 'ADMINISTRADOR', marcados: TODOS.filter(p => marcados.includes(p)) }; guardar(); },
    reiniciar() { e = { rol: 'ADMINISTRADOR', marcados: [] }; guardar(); },
  };
  return api;
}
