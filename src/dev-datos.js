/* SOLO DESARROLLO (localhost o ?dev=1): selector «Demo / Extremo / Vacío / Uno / 1.000» para ver cada pantalla con datos de prueba distintos.
 * Cambiar de conjunto REINICIA los datos locales con ese conjunto (la selección vive en la URL: ?datos=extremo). No es parte del diseño. */
const MODOS = [['demo', 'Demo'], ['extremo', 'Peor caso'], ['vacio', 'Vacío'], ['uno', 'Uno'], ['mil', '1.000']];
const CLAVE = 'snt-app.dev.modo';
const aplica = (app, modo) => app.reiniciarTodo({ conDatos: modo === 'vacio' ? false : modo === 'demo' ? true : modo });

export function montarSelectorDatos(app) {
  const url = new URL(location.href), pedido = url.searchParams.get('datos');
  if (pedido && MODOS.some(m => m[0] === pedido) && localStorage.getItem(CLAVE) !== pedido) { aplica(app, pedido); localStorage.setItem(CLAVE, pedido); app.render(); }
  const actual = () => localStorage.getItem(CLAVE) ?? 'demo';
  const barra = document.createElement('div');
  barra.className = 'dev-datos'; barra.setAttribute('role', 'group'); barra.setAttribute('aria-label', 'Datos de prueba (solo desarrollo)');
  const pintar = () => { barra.innerHTML = MODOS.map(([k, t]) => `<button type="button" data-modo="${k}" aria-pressed="${actual() === k}">${t}</button>`).join(''); };
  barra.addEventListener('click', ev => {
    const b = ev.target.closest('[data-modo]'); if (!b) return;
    localStorage.setItem(CLAVE, b.dataset.modo); aplica(app, b.dataset.modo);
    const u = new URL(location.href); u.searchParams.set('datos', b.dataset.modo); history.replaceState(null, '', u);
    pintar(); app.render(); app.toast(`Datos: ${b.textContent}`);
  });
  pintar(); document.body.append(barra);
}
