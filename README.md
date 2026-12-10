# Censo 2022 · Tablero interactivo de Argentina

Página web con **12 tableros y más de 15 gráficos** construidos con los datos del
Censo Nacional de Población, Hogares y Viviendas 2022 de Argentina.

**Demo en Vercel:** https://analisis-censo.vercel.app/
**Demo en GitHub Pages:** https://lilicastellanos2023-hue.github.io/censo-2022-tablero/

Trabajo educativo del **Curso IA Generativa para Todos · Clase 08 · Paso 38**
("Tablero: gráficos y números"). No es una publicación oficial del INDEC.

---

## Qué incluye

| # | Tablero | Visualizaciones |
|---|---|---|
| 01 | Argentina en números | 6 KPI con contador animado, 3 velocímetros y barras de progreso comparadas con Catamarca |
| 02 | Las 24 jurisdicciones | Barras de población, barras horizontales de crecimiento, burbujas (superficie × densidad × población) y tabla ordenable con búsqueda y exportación CSV |
| 03 | ¿Con qué cocinamos? | Barras apiladas por provincia, en porcentaje o en hogares |
| 04 | Servicios en los hogares | Mapa de calor de 5 servicios × 24 jurisdicciones, ordenable por columna |
| 05 | Catamarca vs. el país | Gráfico de radar y detalle de brechas en puntos porcentuales |
| 06 | Densidad e internet | Dispersión con escala logarítmica o lineal |
| 07 | Cómo crecimos | Línea/área de los 11 censos (1869–2022) y dos líneas de población de 65 años y más |
| 08 | Salud y sexo | Dona de cobertura de salud y área polar por sexo, con selector Argentina/Catamarca |
| 09 | Hasta dónde llegamos | Embudo educativo nacional en 5 etapas |
| 10 | Máximo nivel alcanzado | Barras apiladas completo/incompleto y tabla de niveles |
| 11 | La pirámide de población | Pirámide por grupo quinquenal y sexo, en personas o porcentaje |
| 12 | Los departamentos | Barras comparadas 2010/2022, indicadores destacados y tabla de los 16 departamentos de Catamarca |

Extras: tema oscuro/claro persistente, navegación con sección activa, animaciones al
hacer scroll, diseño responsive, tablas exportables a CSV y respeto por
`prefers-reduced-motion`.

## Estructura

```
Clase08_Paso38/
├── index.html                  Página única con los 12 tableros
├── assets/
│   ├── css/styles.css          Estilos, temas y responsive
│   ├── js/data.js              Datos extraídos de la planilla (window.CENSO)
│   ├── js/app.js               Gráficos, tablas e interacciones
│   ├── vendor/chart.umd.min.js Chart.js 4.6.3 (incluido, sin CDN)
│   └── favicon.svg
├── datos/
│   ├── datos_censo_2022.xlsx   Planilla de origen
│   └── censo_2022.json         Los mismos datos en JSON
├── README.md
└── HISTORIAL.md
```

No requiere build ni dependencias externas: se abre `index.html` y funciona sin
conexión. Para publicarlo en GitHub Pages alcanza con subir el contenido a la rama
`main` (la página se sirve desde la raíz).

## Cómo se armó

1. Se copió la planilla `datos_censo_2022.xlsx` desde Descargas, sin modificar el
   original, y se guardó una copia en `datos/`.
2. Un script de Node.js (`xlsx`) leyó las 13 hojas, detectó la fila de encabezado de
   cada una y volcó los datos a `assets/js/data.js` y `datos/censo_2022.json`. No se
   recalcularon valores: se transcribieron los de la planilla.
3. La página se construyó con HTML, CSS y JavaScript sin frameworks. Chart.js se
   incluye localmente para que el tablero funcione offline.
4. Se verificó el resultado con Chromium headless (Playwright): 16 gráficos
   renderizados, sin errores de consola, sin desborde horizontal en escritorio ni en
   móvil, y todas las interacciones probadas.

## Despliegue

- **Vercel:** <https://analisis-censo.vercel.app/> — proyecto `analisis-censo`, deploy
  de producción desde el CLI. El repositorio está conectado, así que cada push a
  `main` genera un deploy nuevo.
- **GitHub Pages:** <https://lilicastellanos2023-hue.github.io/censo-2022-tablero/> —
  rama `main`, raíz del repositorio, con `.nojekyll`.
- Los dos sitios sirven exactamente los mismos archivos estáticos, sin build.

## Verificación de datos

| Control | Resultado |
|---|---|
| Jurisdicciones | 24 (23 provincias + CABA) |
| Suma de población provincial 2022 | 45.892.285 ✔ coincide con el total país |
| Departamentos de Catamarca | 16 |
| Suma de departamentos 2022 | 429.562 ✔ coincide con el total provincial |
| Grupos de edad | 21 (0-4 a 100 y más) |
| Censos históricos | 11 (1869–2022) |
| Filas del mapa de calor | 24 |

Nota: la suma de la pirámide por edad (45.886.580) difiere en 5.705 personas del total
censal porque el cuadro de edades no incluye a las personas con edad desconocida. Se
mantienen los valores publicados en la planilla, sin ajustes.

## Fuente

- INDEC, Censo Nacional de Población, Hogares y Viviendas 2022. Resultados definitivos:
  <https://censo.gob.ar/index.php/datos_definitivos/>
- Censos históricos 1869–2010, publicados por la DGEC de Entre Ríos:
  <https://www.entrerios.gov.ar/dgec/censos-historicos/>

Los datos son agregados y no contienen información personal. La planilla de origen es
el recorte didáctico entregado en el curso.

## Aviso

Este repositorio es un ejercicio de visualización de datos con fines educativos.
Los contenidos no constituyen una publicación oficial del INDEC ni de ningún organismo
público. Ante cualquier diferencia, vale la fuente oficial.
