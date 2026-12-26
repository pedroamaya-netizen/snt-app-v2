# SeniatApp (snt-app)

Prototipo **móvil** de facturación electrónica con las reglas fiscales de `snt-web`. App estática (HTML + JS modular, sin dependencias ni build).

```
npm start     # http://localhost:5300
npm test      # 28 pruebas de las reglas fiscales y del almacén (node:test, Node >= 22)
npm run bcv   # regenera src/lib/bcv.js desde snt-web (prototype/invoice/react/bcvCurrency.ts)
```

## Qué incluye
- **Marco móvil** (teléfono, cabecera, barra Inicio · Facturar · Emitidas · Libros · Más, hojas inferiores). Tipografía única **Georama** (300–800) con cifras tabulares.
- **Nueva factura / proforma**: montos congelados en Bs.; equivalente en divisas (tasa BCV) solo como leyenda informativa; alícuotas `Exento`, `8 %`, `16 %`, `16 % + 15 % adicional` (nunca «31 %» ni (R)/(A)); recomendador de alícuota por tipo de bien y umbral en UT; promociones/regalos (bien a precio normal con su IVA + línea negativa que baja el total sin reducir el IVA); pago mixto Bs + divisas con **IGTF 3 % solo para Contribuyente Especial y solo sobre la parte en divisas**; Contribuyente Formal sin IVA y con su leyenda legal; numeración desde `00000001`; solo se citan las Providencias 00071 y 000102.
- **Emitidas**: detalle imprimible/compartible, **notas de crédito** (Devolución / Anulación / Error en el precio, descuentos posteriores bloqueados, cantidades exactas, varias parciales hasta agotar el saldo, motivo «Ajuste» por defecto) y **notas de débito** (valor sin IVA por ítem).
- **Inicio / Libros**: Reporte X del mes con el IVA por alícuota (16 %, 15 % adicional, 8 %, exento); Libro de Ventas con pestañas Resumen · Contribuyentes · No contribuyentes (ND suma, NC resta, columnas IVA 16 % e IVA 15 % adicional).
- **Catálogo** (sin control de existencias: lo sincroniza el core), **Perfil** (tipo de contribuyente en tiempo real), **Datos personales y RIF** (credencial del RIF, Copiar → Copiado ✓, comprobante imprimible/compartible, Actualizar RIF en 3 pasos).

## Estructura
| Ruta | Contenido |
|---|---|
| `src/lib/fiscal.js` | Reglas puras: alícuotas/UT, cálculo con céntimos (BigInt), promociones, IGTF, NC/ND, libros, Reporte X, calendario |
| `src/lib/bcv.js` | **Generado** desde snt-web (`scripts/generar-bcv.mjs`); no editar a mano |
| `src/lib/store.js` | Perfil, catálogo y documentos en `localStorage` (`snt-app.v1`) |
| `src/app.js`, `src/ui.js`, `src/styles.css` | Shell móvil, router por hash, hojas, estilos |
| `src/views/*` | Pantallas |
| `test/*` | Pruebas |

## Qué es simulado
Esta app **siempre trabaja con datos de demostración, sin red**: no se envía nada a ningún servidor. Cada conexión real se reemplaza por una simulación fiel y se avisa en pantalla con «demostración».
- **Cierre del período (Libros):** se guarda lo que decían los libros el día del cierre; cerrar no presenta nada (la declaración se firma aparte, en la planilla). Un reloj de demostración (Perfil → Herramientas de demostración) permite ver un mes terminado.
- **Libros de ejemplo:** un período sin documentos muestra unos 300 en ventas y en compras (inventados en el teléfono y marcados «Datos de ejemplo»). Las exportaciones del ejemplo salen con esa marca.
- **Declaraciones (IVA 99030, retenciones de IVA forma 35, IGTF 99021, aporte DPP 99019, ISLR definitiva y estimada):** se calculan y «presentan» en el teléfono; el número de planilla, el estado y la fecha son de demostración y nada llega al SENIAT. Las fórmulas son las del servidor de demostración (`seniatapp-demo/servidor/facturador.mjs`) y **no están validadas por el equipo tributario**. Salario mínimo (USD 130), tasa (62,41) y alícuota (9 %) del DPP, y la tarifa del ISLR, también son de prueba. La planilla de IVA se calcula sobre lo que muestra el libro, incluido el ejemplo. Diferencia con ese servidor, que las deja en cero: las casillas de alícuota general más adicional (442/452 y 332/342), importaciones (31/32) y exportaciones (41) se suman de los libros. El libro tiene una sola columna de importaciones, así que todas van a la casilla de alícuota general.
- **IGTF de ejemplo:** si en Perfil eliges contribuyente Especial, la venta de María Pérez pagada en parte en divisas lleva su 3 %, para que haya algo que declarar.
- **Retención de ISLR:** se emite desde la factura recibida y se firma (simulado).
- **Avisos de facturación:** «Factura recibida», «Nota de crédito recibida», «Nota de débito recibida» y «Retención de IVA recibida» salen de los datos de ejemplo (la retención de Joyería Caracas es inventada); nadie envía nada.
- **Exportar libros:** Excel (.xlsx), PDF y CSV se generan en el navegador (sin librerías); el PDF lleva la nota «Demostración: sin validez fiscal».
- **TXT de retenciones de IVA (forma 35):** se arma en el teléfono con campos separados por tabulador; el formato debe validarse con el equipo antes de usarlo en una declaración real.
- **Roles y permisos de facturación:** el rol propio se simula en Perfil; las demás personas son de ejemplo. En la app real los asigna quien gestiona las personas y accesos de la empresa.
- **Importar catálogo:** el archivo se lee en el dispositivo; no se sube a ningún lado.
- **Certificado de facturación:** el ente certificador se maneja con botones de demostración (Aprobar, Rechazar, Hacer que venza). La clave de firma sigue las 7 reglas del core y se guarda solo como huella (no reversible); sin certificado activo no se puede firmar. Servicios → «Certificado de facturación».
- **Firma:** PIN (5 intentos y bloqueo de 15 min) y rostro simulado; no hay biometría real.
- **PDF de documentos** (factura, notas, proforma, despacho, retención, RIF, planilla de pago): se generan en el navegador, sin librerías, y llevan la nota «Demostración: sin validez fiscal» y un QR de verificación simulado. El QR es de generación propia (probado con un decodificador interno, **no con un lector real**).
- **XML «firmado»:** simulado; lleva `demostracion="true"` y una `SignatureValue` ficticia. No es un documento fiscal.
- **Logo del contribuyente:** PNG, JPEG o WebP de hasta 2 MB, guardado solo en este navegador (Perfil → «Personalización de documentos»); sale debajo del logo del SENIAT en los PDF.
- **Combos del catálogo:** de 2 a 50 productos; al facturar se expanden en una línea por producto.
- **Cobrar, Con QR y Mi código:** «Mi código» arma `SENIAT:RIF:<RIF>` (formato de la app Dart); no hay cámara, así que «Con QR» simula la lectura (o acepta escribir el código). «Cobrar» prepara una factura de un solo concepto y deja en el paso de pago y firma.
- **Marcar entregada:** con 15 s para deshacer; lo entregado ya no se anula.
- **Acceso con clave:** imagen de verificación (captcha) generada en el teléfono; recuperar clave/usuario y activar cuenta usan un código de 6 dígitos que **se muestra en pantalla** (no se envía correo).
- **Pago con planilla:** no mueve dinero ni contacta bancos; registra el pago en este navegador (cartelera, calendario y estado de cuenta quedan coherentes) y lo deja «no conciliado» 2 días.
- **Notificaciones push:** ningún servidor las envía; la app genera el aviso emergente cuando pasa algo o con «Simular una notificación push».
- **Mi empresa** (expediente, sucursales, accionistas, actividad económica): datos de demostración de solo lectura, siempre iguales para el mismo RIF.
- **Contrato de datos:** `src/lib/contrato.js` documenta lo que viajaría al backend (ver la diferencia con la app Dart en `docs/paridad.json`, fila «contrato-catalogo»).

## Notas y límites
- Es una **demostración**: sin firma, sin conexión al core; el número de control es local. Los documentos emitidos se guardan por valor: editar el catálogo o cambiar la tasa nunca los modifica.
- Las tasas BCV (`2026-12-11`) y la Unidad Tributaria (Bs. 43) son parametrizables y deben validarse con el equipo tributario. El calendario por terminal es **referencial**.
- IGTF en notas de crédito: sin norma definida; la nota no lo reversa y solo informa el proporcional.
- En Perfil → «Reiniciar vacío» la numeración vuelve a `00000001`. Los datos de ejemplo traen 5 facturas, 1 NC y 1 ND.

## Copia de prueba de diseño (snt-app-prueba)
Duplicado de `snt-app` para experimentar con la interfaz **sin tocar** el original (`:5210`). Corre en **http://localhost:5300**. No tiene remoto de GitHub.
Línea visual (referencias Chime/Mobbin; la paleta azul/amarillo de SENIAT se conserva): fondo blanco, título de página grande, cifra protagonista en Inicio, secciones planas con líneas finas, botones y chips en píldora, filas con círculo + chevron, avisos como banners tenues, interruptores tipo iOS y «Seguimiento» en línea de tiempo en el detalle del documento.

## Paridad con snt-web (versión móvil)

**Barra:** Inicio · Cartelera · Facturar · Servicios · Perfil. **Cabecera (siempre):** escáner QR · notificaciones · perfil. Los nombres de los menús son los de la web; la web gana en facturación. El registro vivo está en `docs/paridad.json` y `test/paridad.test.mjs` falla si una ruta de la app no está en él (o al revés). Cada cambio en la web se anota allí en el mismo cambio.


Todo lo funcional de snt-web está en esta versión móvil, reorganizado como la app oficial en la barra **Inicio · Cartelera · Facturar · Servicios · Perfil** (la Cartelera fiscal tiene tres segmentos: Por pagar, Calendario y Pagadas; Facturar es el centro de emitidos y recibidos; Servicios agrupa despachos, retenciones, libros y catálogo):

| snt-web | Aquí |
| --- | --- |
| Ingreso (sesión simulada) | `#/` sin sesión: cualquier usuario y clave |
| Inicio, calendario, Contingencia «Próximamente» | Inicio (próximo pago, accesos rápidos, pendientes), Cartelera, Calendario y Servicios |
| Nueva factura / proforma | `#/facturar`, 3 pasos: cliente V/E/J/G/P con consulta, ítems con moneda BCV, pago mixto multi-divisa, borrador, firma por PIN o simulada, factura desde despacho |
| Documentos emitidos, notas de crédito/débito | Documentos → Emitidos |
| Documentos recibidos | Documentos → Recibidos |
| Órdenes de entrega / Guías de despacho | Despachos (formulario de 5 pasos, anulación con «Deshacer» de 15 s, XML, impresión) |
| Retenciones IVA (Prov. 0049) e ISLR (Dec. 1.808) | Más → Comprobantes de retención |
| Libros de compra y venta (Art. 72-75) | Más → Libros (Resumen, Lista, columnas legales, CSV, impresión) |
| Tipo de contribuyente, RIF, catálogo | Perfil, Tu RIF, Catálogo |

Las reglas de despachos viajan en `src/lib/despacho-core.js`, copia exacta de `prototype/dispatch/dispatch-core.mjs` de snt-web (`npm run despacho` la regenera).

### Datos de prueba (solo en localhost)
Un selector fijo abajo (en pantallas anchas) cambia el conjunto de datos y lo guarda en la URL: `?datos=demo|extremo|vacio|uno|mil`. «Extremo» usa razones sociales largas, nombres de una letra, cifras de 10 dígitos y descripciones largas. Despachos, retenciones y compras solo se siembran en «demo».
