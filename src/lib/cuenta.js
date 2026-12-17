/* Datos de la cuenta que no son fiscales (contacto, direcciones, preferencias, sesiones, biometría). Solo en este navegador. */
const CLAVE = 'snt-app.cuenta.v1';
const VENTANA_H = 48;   // cada dato de contacto se puede cambiar una vez cada 48 h (regla de la app oficial)

const base = () => ({
  correo: 'contabilidad@comercialdemo.example', tel: '0412-0000000', tel2: '',
  direcciones: [{ id: 'd1', tipo: 'Almacén', texto: 'Zona Industrial La Yaguara, galpón 4, Caracas' }],
  prefs: { vencimientos: true, despachos: true, documentos: true, retenciones: true },
  biometria: false,
  sesiones: [
    { id: 's1', equipo: 'Este teléfono', donde: 'Caracas', actual: true },
    { id: 's2', equipo: 'Navegador en Windows', donde: 'Valencia', hace: 'hace 2 días', aviso: true },
  ],
  cambios: {},
  empresas: [
    { id: 'e1', nombre: 'Inversiones Costa Verde, C.A.', rif: 'J-31234567-0', rol: 'Representante legal', estado: 'Activa' },
    { id: 'e2', nombre: 'Servicios Orinoco, C.A.', rif: 'J-40987654-3', rol: 'Autorizado', estado: 'Activa' },
  ],
  autorizadas: [
    { id: 'a1', nombre: 'Mariana Salas', ci: 'V-12345678', rol: 'Representante legal', estado: 'Activa' },
    { id: 'a2', nombre: 'Carlos Pérez', ci: 'V-87654321', rol: 'Autorizado', estado: 'Activa' },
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
    vincularEmpresa(rif, rol) { api.set({ empresas: [...e.empresas, { id: `e${Date.now()}`, nombre: "Solicitud de acceso", rif, rol, estado: 'Pendiente' }] }); },
    salirEmpresa(id) { api.set({ empresas: e.empresas.filter(x => x.id !== id) }); },
    invitar(ci, rol) { api.set({ autorizadas: [...e.autorizadas, { id: `a${Date.now()}`, nombre: 'Invitación enviada', ci, rol, estado: 'Pendiente' }] }); },
    revocar(id) { api.set({ autorizadas: e.autorizadas.filter(x => x.id !== id) }); },
    resumen: () => ({ direcciones: e.direcciones.length, sesiones: e.sesiones.length }),
    reiniciar() { e = base(); guardar(); },
  };
  return api;
}
