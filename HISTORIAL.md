# Historial · Clase 08 · Paso 38

## Especificaciones

- **Pedido:** armar una página web con diferentes gráficos y tableros (dashboards) a
  partir de los datos del Censo 2022 de la planilla `datos_censo_2022.xlsx`, y dejarla
  guardada en un repositorio público de GitHub.
- **Datos de entrada:** `C:\Users\Anabel\Downloads\datos_censo_2022.xlsx` (13 hojas:
  totales, provincias, cocina, servicios, Catamarca vs. país, densidad e internet,
  censos históricos, mayores de 65, salud y sexo, educación, nivel educativo, edades y
  departamentos de Catamarca).
- **Destino:** `C:\IAGenerativa\Clase08_Paso38` y repositorio público
  `lilicastellanos2023-hue/censo-2022-tablero`.
- **Publicación:** GitHub Pages desde la rama `main`, raíz del repositorio.
- **Fecha:** 9 de diciembre de 2026.

## Tareas

1. Copiar la planilla original a `datos/`, sin tocar el archivo de Descargas.
2. Extraer las 13 hojas a un JSON intermedio y a `assets/js/data.js`.
3. Construir una página única con 12 tableros y 16 gráficos, sin build ni CDN.
4. Agregar interacciones: tema oscuro/claro, filtros, orden de tablas, exportación CSV,
   escala logarítmica/lineal, porcentaje/absoluto y selector Argentina/Catamarca.
5. Verificar cantidades, sumas, renderizado y comportamiento responsive.
6. Crear el repositorio público, subir el contenido y activar GitHub Pages.
7. Documentar en `README.md` y en este historial.

## Trabajos realizados

### Extracción de datos

- Se leyó la planilla con Node.js y la librería `xlsx` (no se encontró el ejecutable de
  Python en esta máquina; los scripts de Python del curso no estaban disponibles).
- Se detectó la fila de encabezado de cada hoja y se generaron:
  - `assets/js/data.js` (objeto `window.CENSO`).
  - `datos/censo_2022.json`.
  - `datos/datos_censo_2022.xlsx` (copia idéntica del original).
- Controles automáticos: 24 jurisdicciones, suma provincial 45.892.285, 16
  departamentos, suma departamental 429.562, 21 grupos de edad y 11 censos.

### Página web

- `index.html`: portada, 12 secciones y pie con fuentes y descargas.
- `assets/css/styles.css`: tema oscuro y claro, grilla responsive, tarjetas, tablas,
  mapa de calor, embudo y animaciones de entrada.
- `assets/js/app.js`: 16 gráficos con Chart.js 4.6.3 (incluido en `assets/vendor/`),
  tablas ordenables, buscador, exportación CSV, contadores animados y velocímetros.
- Se corrigieron dos problemas detectados en la verificación:
  - desborde horizontal en móvil por el ancho mínimo de los canvas dentro de grillas
    (se agregó `min-width: 0` a los ítems de grilla);
  - orden invertido en las barras horizontales de crecimiento y departamentos
    (Chart.js dibuja la primera etiqueta arriba; se ordenó de mayor a menor).

### Publicación

- Repositorio público: <https://github.com/lilicastellanos2023-hue/censo-2022-tablero>
- GitHub Pages: <https://lilicastellanos2023-hue.github.io/censo-2022-tablero/>
- Rama `main`, raíz del repositorio, archivo `.nojekyll` incluido.
- El repositorio se creó y se cargó con la API de GitHub (el `git push` por HTTPS no
  funcionó en este entorno). El commit remoto quedó en `9a8c64d`. El repositorio local
  se sincronizó con ese commit.
- Pages se habilitó desde `main` / `/` y el sitio terminó en estado `built`.

### Verificación

- `GET` a la página y a los assets publicados: HTTP 200 en todos los casos
  (`index.html`, CSS, JS, Chart.js, JSON y XLSX).
- Chromium headless contra la URL publicada: 16 gráficos con instancia de Chart.js,
  6 KPI, 24 filas en el mapa de calor, 24 en la tabla de provincias, 16 en la tabla de
  departamentos y 5 pasos en el embudo. Sin errores de consola ni pedidos fallidos.
- Escritorio (1440 px) y móvil (390 px): sin desborde horizontal.
- Interacciones probadas: cambio de tema, porcentaje/absoluto en cocina y niveles,
  escala log/lineal, Argentina/Catamarca en salud, línea/área, pirámide en personas/%,
  orden del mapa de calor, búsqueda y orden de tablas, y descarga CSV.

### Publicación en Vercel — 9/12/2026

- **Pedido:** publicar la misma página en Vercel.
- Se subió el proyecto al repositorio público
  <https://github.com/lilicastellanos2023-hue/Analisiscenso> (mismos 11 archivos que en
  `censo-2022-tablero`).
- Se instaló Vercel CLI 68.9.0 en la carpeta temporal (no en la entrega) y se inició
  sesión con el flujo de dispositivo (`vercel login`, cuenta
  `lilicastellanos2023-9574`), sin pegar tokens en el proyecto.
- Deploy de producción desde `C:\IAGenerativa\Clase08_Paso38`:
  <https://analisis-censo.vercel.app/> (proyecto `analisis-censo`).
- Se conectó el proyecto de Vercel con el repositorio `Analisiscenso`
  (`vercel git connect`): cada push a `main` genera un deploy nuevo.
- Se agregó `.gitignore` con `.vercel` y `.env*` (el CLI creó un `.env.local` con un
  token OIDC que no se versiona).
- **Verificación:** HTTP 200 en la home y en CSS, JS, Chart.js, JSON y XLSX; Chromium
  headless contra la URL de Vercel: 16 gráficos, 6 KPI, 24 filas en el mapa de calor,
  24 en provincias, 16 en departamentos, 5 pasos en el embudo, sin errores de consola y
  sin desborde horizontal en 1440 px ni 390 px.

## Temas pendientes

- Confirmar con la cátedra si el nombre de carpeta correcto es `Clase08_Paso38` o
  `Clase08_Ejercicio38` (la planilla dice «Clase 08 · Paso 38»).
- Si se actualiza la planilla de origen, volver a correr el extractor y regenerar
  `data.js` y `censo_2022.json`.
- El repositorio queda público con fines educativos; si se prefiere, se puede agregar
  una licencia explícita (por ejemplo, CC BY 4.0) cuando el curso lo indique.
