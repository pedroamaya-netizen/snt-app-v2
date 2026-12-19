/* Datos de demostración de «Mi empresa» (expediente, sucursales, accionistas, actividad económica). En la app real vienen del registro del
 * SENIAT; aquí se arman a partir del perfil, siempre iguales para el mismo RIF, y no se pueden editar. */
const hash = s => [...String(s)].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7);

export function datosEmpresa(perfil) {
  const h = hash(perfil.rif), tomo = `${10 + (h % 80)}-A`, num = 1 + (h % 60);
  const ci = n => `V-${String(10000000 + ((h * n) % 15000000)).slice(0, 8)}`;
  const nombres = [['María Elena Rodríguez', 'Presidenta', 40], ['Carlos José Pérez', 'Vicepresidente', 35], ['Ana Lucía Gómez', 'Director', 25]];
  return {
    expediente: {
      razonSocial: perfil.nombre, rif: perfil.rif, forma: /,\s*C\.A\.?$/i.test(perfil.nombre) ? 'Compañía anónima' : /S\.R\.L/i.test(perfil.nombre) ? 'Sociedad de responsabilidad limitada' : 'Persona jurídica',
      registro: { oficina: 'Registro Mercantil Primero del Distrito Capital', tomo, numero: String(num), fecha: '2018-03-14' }, inicioActividades: '2018-04-02',
      capital: 500000, domicilioFiscal: perfil.domicilio, estatus: 'Activo', objeto: 'Compra, venta, importación y distribución de artículos de oficina, papelería y servicios afines.',
    },
    sucursales: [
      { id: 's1', nombre: 'Sede principal', direccion: perfil.domicilio, estado: 'Distrito Capital', apertura: '2018-04-02', estatus: 'Activa', principal: true },
      { id: 's2', nombre: 'Almacén Guarenas', direccion: 'Zona industrial Los Mangos, galpón 7, Guarenas', estado: 'Miranda', apertura: '2021-06-15', estatus: 'Activa' },
      { id: 's3', nombre: 'Tienda Valencia', direccion: 'Av. Bolívar Norte, C.C. Metrópolis, local 12, Valencia', estado: 'Carabobo', apertura: '2022-09-01', estatus: 'Activa' },
    ],
    accionistas: nombres.map(([nombre, cargo, pct], i) => ({ id: `a${i + 1}`, nombre, cedula: ci(i + 3), cargo, participacion: pct })),
    actividad: {
      principal: { codigo: '4659', descripcion: 'Venta al por mayor de otros tipos de maquinaria y equipo, y artículos de oficina' },
      secundarias: [{ codigo: '4761', descripcion: 'Venta al por menor de libros, periódicos y artículos de papelería' }, { codigo: '6201', descripcion: 'Actividades de programación y diseño de sistemas informáticos' }],
      actualizado: '2025-11-20',
    },
  };
}
export const sumaParticipacion = ac => ac.reduce((s, a) => s + a.participacion, 0);
