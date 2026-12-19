/* Datos de la cuenta que no son fiscales (contacto, direcciones, preferencias, sesiones, biometría). Solo en este navegador. */
const CLAVE = 'snt-app.cuenta.v2';
const VENTANA_H = 48;   // cada dato de contacto se puede cambiar una vez cada 48 h (regla de la app oficial)

const base = () => ({
  correo: 'contabilidad@comercialdemo.example', tel: '0412-0000000', tel2: '',
  direcciones: [{ id: 'd1', tipo: 'Almacén', texto: 'Zona Industrial La Yaguara, galpón 4, Caracas' }],
  prefs: { vencimientos: true, seguridad: true, oficiales: true, campanas: true, facturacion: true, despachos: true, documentos: true, retenciones: true },
  biometria: false,
  sesiones: [
    { id: 's1', equipo: 'Este teléfono', donde: 'Caracas', actual: true },
    { id: 's2', equipo: 'Navegador en Windows', donde: 'Valencia', hace: 'hace 2 días', aviso: true },
  ],
  cambios: {},
  empresas: [
    { id: 'e0', nombre: 'Comercializadora Horizonte, C.A.', rif: 'J-00000001-1', rol: 'Accionista', estado: 'Activa' },
    { id: 'e1', nombre: 'Inversiones Costa Verde, C.A.', rif: 'J-31234567-0', rol: 'Representante legal', estado: 'Activa' },
  ],
  /* Invitaciones que otras empresas le hicieron a esta cuenta (esperan respuesta) y acceso recién aprobado (aviso del inicio, hasta que se abre). */
  invitaciones: [{ id: 'i1', nombre: 'Inversiones Orinoco Digital, C.A.', rif: 'J-00000022-0', rol: 'Autorizado', fecha: '2026-10-16' }],
  aprobada: 'e0',
  reportes: [],
  autorizadas: [
    { id: 'a1', nombre: 'Mariana Salas', ci: 'V-12345678', rol: 'Representante legal', rolFact: 'ADMINISTRADOR', estado: 'Activa' },
    { id: 'a2', nombre: 'Carlos Pérez', ci: 'V-87654321', rol: 'Autorizado', rolFact: 'FACTURADOR', estado: 'Activa' },
  ],
});

export function crearCuenta(app, storage = globalThis.localStorage) {
  const leer = () => { try { return { ...base(), ...JSON.parse(storage?.getItem(CLAVE)) }; } catch { return base(); } };
  let e = leer();
  const guardar = () => { try { storage?.setItem(CLAVE, JSON.stringify(e)); } catch { /* sin almacenamiento */ } };
  const api = {
    obtener: () => e,
    set(patch) { e = { ...e, ...patch }; guardar(); },
    /** Horas que faltan para poder volver a cambiar un dato de contacto (0 = ya se puede). */
    esperaH(campo) { const t = e.cambios[campo]; return t ? Math.max(0, Math.ceil(VENTANA_H - (app.hoy().getTime() - t) / 3600e3)) : 0; },
    cambiarContacto(campo, valor) { api.set({ [campo]: valor, cambios: { ...e.cambios, [campo]: app.hoy().getTime() } }); },
    pref: k => e.prefs[k] !== false,
    setPref(k, v) { api.set({ prefs: { ...e.prefs, [k]: v } }); },
    cerrarSesion(id) { api.set({ sesiones: e.sesiones.filter(s => s.id !== id) }); },
    confirmarAviso(id) { api.set({ sesiones: e.sesiones.map(s => (s.id === id ? { ...s, aviso: false } : s)) }); },
    guardarDireccion(d) { const id = d.id ?? `d${Date.now()}`; const nueva = { ...d, id }; api.set({ direcciones: e.direcciones.some(x => x.id === id) ? e.direcciones.map(x => (x.id === id ? nueva : x)) : [...e.direcciones, nueva] }); },
    borrarDireccion(id) { api.set({ direcciones: e.direcciones.filter(x => x.id !== id) }); },
    vincularEmpresa(rif, rol, nombre = 'Solicitud de acceso') { api.set({ empresas: [...e.empresas, { id: `e${Date.now()}`, nombre, rif, rol, estado: 'Pendiente' }] }); },
    /** Responde una invitación: al aceptar, la empresa queda activa; al rechazar, solo se quita. */
    responderInvitacion(id, acepta) {
      const inv = e.invitaciones.find(x => x.id === id); if (!inv) return;
      api.set({ invitaciones: e.invitaciones.filter(x => x.id !== id), ...(acepta ? { empresas: [...e.empresas, { id: `e${Date.now()}`, nombre: inv.nombre, rif: inv.rif, rol: inv.rol, estado: 'Activa' }] } : {}) });
    },
    /** El aviso «tu acceso fue aprobado» desaparece al abrirlo. */
    verAprobada() { if (e.aprobada) api.set({ aprobada: null }); },
    enviarReporte(motivo, texto) { api.set({ reportes: [...e.reportes, { id: `r${Date.now()}`, motivo, texto, fecha: app.hoy().toISOString() }] }); },
    salirEmpresa(id) { api.set({ empresas: e.empresas.filter(x => x.id !== id) }); },
    invitar(ci, rol, rolFact = 'SOLO_VISUALIZACION', permisos = []) { api.set({ autorizadas: [...e.autorizadas, { id: `a${Date.now()}`, nombre: 'Invitación enviada', ci, rol, rolFact, permisos, estado: 'Pendiente' }] }); },
    /** Cambia el rol de facturación de una persona (en «Personalizado», con los permisos marcados). */
    setPermisos(id, rolFact, permisos = []) { api.set({ autorizadas: e.autorizadas.map(x => (x.id === id ? { ...x, rolFact, permisos } : x)) }); },
    revocar(id) { api.set({ autorizadas: e.autorizadas.filter(x => x.id !== id) }); },
    resumen: () => ({ direcciones: e.direcciones.length, sesiones: e.sesiones.length }),
    reiniciar() { e = base(); guardar(); },
  };
  return api;
}
