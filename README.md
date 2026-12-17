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
- **Catálogo** (sin control de existencias: lo sincroniza el core), **Perfil** (tipo de contribuyente en tiempo real), **Tu RIF** (Copiar → Copiado ✓, comprobante imprimible/compartible, calendario de obligaciones por terminal).

## Estructura
| Ruta | Contenido |
|---|---|
| `src/lib/fiscal.js` | Reglas puras: alícuotas/UT, cálculo con céntimos (BigInt), promociones, IGTF, NC/ND, libros, Reporte X, calendario |
| `src/lib/bcv.js` | **Generado** desde snt-web (`scripts/generar-bcv.mjs`); no editar a mano |
| `src/lib/store.js` | Perfil, catálogo y documentos en `localStorage` (`snt-app.v1`) |
| `src/app.js`, `src/ui.js`, `src/styles.css` | Shell móvil, router por hash, hojas, estilos |
| `src/views/*` | Pantallas |
| `test/*` | Pruebas |

## Notas y límites
- Es una **demostración**: sin firma, sin conexión al core; el número de control es local. Los documentos emitidos se guardan por valor: editar el catálogo o cambiar la tasa nunca los modifica.
- Las tasas BCV (`2026-12-11`) y la Unidad Tributaria (Bs. 43) son parametrizables y deben validarse con el equipo tributario. El calendario por terminal es **referencial**.
- IGTF en notas de crédito: sin norma definida; la nota no lo reversa y solo informa el proporcional.
- En Perfil → «Reiniciar vacío» la numeración vuelve a `00000001`. Los datos de ejemplo traen 5 facturas, 1 NC y 1 ND.

## Copia de prueba de diseño (snt-app-prueba)
Duplicado de `snt-app` para experimentar con la interfaz **sin tocar** el original (`:5210`). Corre en **http://localhost:5300**. No tiene remoto de GitHub.
Línea visual (referencias Chime/Mobbin; la paleta azul/amarillo de SENIAT se conserva): fondo blanco, título de página grande, cifra protagonista en Inicio, secciones planas con líneas finas, botones y chips en píldora, filas con círculo + chevron, avisos como banners tenues, interruptores tipo iOS y «Seguimiento» en línea de tiempo en el detalle del documento.
