# Plan del Bloque C — declaraciones (solo plan, sin implementar)

Alcance pedido el 18/12: cálculo local de las declaraciones **99016, IGTF 99021, DPP 99019 y envite 99022**, y asistentes con datos de ejemplo para **IVA 99030** (alimentado por Libros) e **ISLR**. Todo marcado «demostración» y sin red. **Sin autoliquidación aduanera.**

> Las fórmulas, alícuotas, casillas y calendarios de cada forma **no están en este repositorio**. Antes de la Fase 1 hace falta que el equipo tributario entregue, por forma: casillas, fórmulas, redondeos, fechas límite y casos de ejemplo con el resultado esperado. Sin eso no se construye nada fiscal (regla ya usada con la forma 35 y el calendario por terminal).

## Reglas comunes (valen para todas las fases)
1. **Demostración**: banda fija «Demostración: no se presenta ante el SENIAT» en cada pantalla y en cada PDF. «Presentar» solo guarda el borrador/constancia en este navegador (como el cierre de Libros y el pago con planilla).
2. **Motor puro y probado**: `src/lib/declaraciones/<forma>.js` con funciones sin DOM ni red (como `fiscal.js` y `despacho-core.js`), con pruebas de casos del equipo tributario como fixtures. Dinero en BigInt a 6 decimales (`parseQuantity`), nunca `Number`.
3. **Mismas fuentes de datos que ya existen**: Libros de compra/venta (`libros`, `cierres`), retenciones, notas, catálogo y tasa BCV de demostración. Ninguna fuente nueva.
4. **Una pantalla por paso**, con el mismo patrón de asistente de «Facturar» (cabecera «Paso n de N», barras, atrás por acción) y resumen final antes de «Presentar».
5. **Paridad**: cada ruta nueva con su `muestra` en `docs/paridad.json`, prueba de rutas y filas en README «Qué es simulado».
6. **Vínculo con Cartelera**: al presentar (simulado), la obligación pasa a «Por pagar» con el monto de la declaración y se paga con la planilla ya existente (Bloque B).

## Fase 0 — Insumos y cimientos (1 semana)
- Recibir del equipo tributario: casillas/fórmulas/casos de las 6 formas + calendario aplicable.
- Crear `src/lib/declaraciones/base.js`: períodos (mes/trimestre/año), estados del borrador (`BORRADOR → CALCULADA → PRESENTADA_DEMO`), persistencia local `snt-app.declaraciones.v1`, rectificativas (solo marcadas).
- Entrada «Declaraciones» en Servicios (lista por período con estado, como el Estado de cuenta) y pantalla vacía común.
- Criterio de salida: lista de declaraciones navegable con datos de ejemplo; pruebas del módulo base.

## Fase 1 — Cálculo local simple: 99016 y 99019 (DPP) (2 semanas)
- Formularios cortos (una pantalla de datos + resumen) con **cálculo en vivo** y desglose por casilla.
- Entradas: lo que se pueda traer de Libros/retenciones (botón «Traer de mis libros»); el resto manual con validación.
- Salidas: monto a pagar, constancia PDF de demostración (reutiliza `pdf-documentos.js`), «Pagar con planilla».
- Pruebas: todos los casos del equipo + bordes (cero, negativos, topes, redondeo a 2 decimales al presentar).

## Fase 2 — IGTF 99021 y envite 99022 (2 semanas)
- **IGTF 99021**: base = pagos en divisas ya registrados en facturas (ya guardamos medio de pago, moneda y el IGTF por línea de pago en Facturar). Resumen por mes, conciliación contra facturas emitidas y notas (el criterio de notas queda según la norma pendiente que ya documenta el README).
- **Envite 99022**: cálculo local con entradas manuales y datos de ejemplo; sin integración con ningún sistema de juegos.
- Ambas con pestaña «Detalle» (qué facturas/pagos suman) para poder auditar el número.
- Pruebas: reconciliación (suma del detalle = casilla), casos con IGTF mixto multi-divisa.

## Fase 3 — Asistente de IVA 99030 (3 semanas)
Asistente por pasos, con datos de ejemplo precargados:
1. Período y verificación de que los Libros del mes están **cerrados** (si no, enlace al cierre de Libros).
2. Débitos fiscales (ventas del Libro de ventas, por alícuota; ajustes por notas).
3. Créditos fiscales (Libro de compras, proporcionalidad si aplica) y retenciones de IVA sufridas (comprobantes recibidos).
4. Excedentes de períodos anteriores y compensaciones.
5. Resumen con casillas, monto a pagar o excedente, y «Presentar (demostración)».
- Solo lectura sobre Libros; cualquier diferencia se corrige en el origen, no en la declaración.
- Pruebas: Libros de demostración (`?datos=demo|extremo|mil`) → casilla por casilla.

## Fase 4 — Asistente de ISLR (3 semanas)
Pasos: ingresos brutos (de Libro de ventas y facturas) → costos y deducciones (Libro de compras + entradas manuales) → rebajas/retenciones (comprobantes ISLR) → anticipos y estimada → resultado y porciones (la cartelera ya trae «ISLR estimada, tercera porción»).
- Datos de ejemplo precargados; todo editable solo en esta demostración.
- Enlazar con las porciones de la Cartelera para que declarar y pagar queden coherentes.

## Fase 5 — Cierre (1 semana)
- Pasada de coherencia: Cartelera, Calendario, Estado de cuenta, notificaciones push simuladas («Tu declaración de IVA vence en 3 días») y Mi empresa.
- README «Qué es simulado», `docs/paridad.json`, `break-ui` con `?datos=extremo|mil`, revisión de accesibilidad.
- Demostración al equipo tributario con sus propios casos para validar cifras.

## Fuera de alcance (confirmado)
- Cualquier proceso aduanero o autoliquidación.
- Presentación real, firma electrónica de la declaración, conexión a la banca o al SENIAT.
- Declaraciones definitivas de ISLR con anexos (balances, inventarios, ajuste por inflación): solo el asistente simplificado.

## Riesgos y preguntas abiertas
| # | Tema | Pregunta |
|---|------|----------|
| 1 | Normativa | ¿Quién entrega fórmulas y casos de ejemplo de cada forma? Es el bloqueo principal. |
| 2 | 99016 | Confirmar a qué obligación corresponde exactamente y su periodicidad. |
| 3 | IGTF y notas | La norma de notas de crédito sigue sin definirse; ¿se reversa o solo se informa? |
| 4 | Libros cerrados | ¿Se permite declarar con Libros sin cerrar (borrador) o se bloquea? Se propone bloquear. |
| 5 | Rectificativas | ¿Entran en la demostración o se dejan fuera? Se propone fuera. |
| 6 | Alcance de ISLR | ¿Solo personas jurídicas o también naturales con actividad económica? |
| 7 | Calendario | Hoy es referencial (por terminal); las fechas límite de declaración deben validarse igual. |

## Estimación total
Aprox. **12 semanas-persona** con los insumos del equipo tributario en la semana 0. Sin los insumos, solo las Fases 0 y el esqueleto de pantallas se pueden avanzar.
