/* ==========================================================================
   Censo 2022 · Tablero interactivo
   Lógica de gráficos, tablas e interacciones
   ========================================================================== */

(() => {
  'use strict';

  const C = window.CENSO;
  if (!C || !window.Chart) {
    console.error('Faltan los datos o Chart.js.');
    return;
  }

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const nf = new Intl.NumberFormat('es-AR');
  const nf1 = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const chartBuilders = new Map();
  const chartInstances = new Map();

  const COLORS = {
    accent: '#53c3f5',
    gold: '#f5c96a',
    green: '#6ee7b7',
    coral: '#fb8a8a',
    violet: '#b79bf7',
    slate: '#8aa0b8'
  };

  const COOKING_COLORS = ['#3aa8dc', '#2e8f76', '#c99a2e', '#d97a4f', '#8b6bc9', '#7b8ea6'];

  /* ------------------------------------------------------------------------
     Utilidades
     ------------------------------------------------------------------------ */

  const v = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  function alpha(hex, a) {
    const h = hex.replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const n = parseInt(full, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }

  function shortNumber(value) {
    const abs = Math.abs(value);
    if (abs >= 1e6) return nf1.format(value / 1e6) + ' M';
    if (abs >= 1e3) return nf.format(value / 1e3) + ' k';
    return nf1.format(value);
  }

  function shortProvince(name) {
    if (name === 'Ciudad Autónoma de Buenos Aires') return 'CABA';
    return name;
  }

  function slug(text) {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  }

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const n = parseInt(full, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function mixColor(from, to, t) {
    const a = hexToRgb(from);
    const b = hexToRgb(to);
    const c = a.map((channel, i) => Math.round(channel + (b[i] - channel) * t));
    return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
  }

  function luminance(rgb) {
    const values = rgb.match(/\d+/g).map(Number).map((channel) => {
      const s = channel / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2];
  }

  function formatSigned(value, decimals = 1) {
    const fmt = decimals === 0 ? nf : decimals === 2 ? nf2 : nf1;
    return (value > 0 ? '+' : value < 0 ? '−' : '') + fmt.format(Math.abs(value));
  }

  function downloadCSV(filename, rows) {
    const csv = rows.map((row) => row.map((cell) => {
      const text = String(cell ?? '').replace(/"/g, '""');
      return `"${text}"`;
    }).join(';')).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  /* ------------------------------------------------------------------------
     Tema
     ------------------------------------------------------------------------ */

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('censo-theme', theme);
    const toggle = $('#theme-toggle');
    if (toggle) {
      const next = theme === 'dark' ? 'claro' : 'oscuro';
      toggle.setAttribute('aria-label', `Cambiar a tema ${next}`);
      toggle.title = `Cambiar a tema ${next}`;
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#060c16' : '#f2f6fb');
  }

  function initTheme() {
    let stored = null;
    try { stored = localStorage.getItem('censo-theme'); } catch (error) { /* sin almacenamiento */ }
    setTheme(stored === 'light' ? 'light' : 'dark');
    $('#theme-toggle').addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      setTheme(next);
      applyChartDefaults();
      renderAllCharts();
      renderHeatmap();
    });
  }

  /* ------------------------------------------------------------------------
     Chart.js helpers
     ------------------------------------------------------------------------ */

  function applyChartDefaults() {
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.font.size = 11;
    Chart.defaults.color = v('--muted');
    Chart.defaults.borderColor = v('--chart-grid');
    Chart.defaults.maintainAspectRatio = false;
    Chart.defaults.animation.duration = reduceMotion ? 0 : 750;
    Chart.defaults.animation.easing = 'easeOutQuart';
  }

  function tooltipOptions(callbacks = {}, extra = {}) {
    return {
      backgroundColor: v('--surface-2'),
      titleColor: v('--text'),
      bodyColor: v('--text-soft'),
      borderColor: v('--border-strong'),
      borderWidth: 1,
      padding: 11,
      cornerRadius: 10,
      boxPadding: 4,
      usePointStyle: true,
      titleFont: { weight: '700', size: 11.5 },
      bodyFont: { size: 11.5 },
      callbacks,
      ...extra
    };
  }

  function legendOptions(extra = {}) {
    return {
      position: 'bottom',
      align: 'center',
      labels: {
        color: v('--muted'),
        usePointStyle: true,
        pointStyle: 'circle',
        boxWidth: 8,
        boxHeight: 8,
        padding: 16,
        font: { size: 11 }
      },
      ...extra
    };
  }

  function gridOptions(extra = {}) {
    return {
      color: v('--chart-grid'),
      drawTicks: false,
      ...extra
    };
  }

  function registerChart(id, builder) {
    chartBuilders.set(id, builder);
    chartInstances.set(id, builder());
  }

  function refreshChart(id) {
    const builder = chartBuilders.get(id);
    if (!builder) return;
    const current = chartInstances.get(id);
    if (current) current.destroy();
    chartInstances.set(id, builder());
  }

  function renderAllCharts() {
    chartBuilders.forEach((builder, id) => {
      const current = chartInstances.get(id);
      if (current) current.destroy();
      chartInstances.set(id, builder());
    });
  }

  /* ------------------------------------------------------------------------
     KPI + gauges + progress
     ------------------------------------------------------------------------ */

  const ICONS = {
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M9 22V12h6v10"/>',
    building: '<path d="M4 22V4a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v18"/><path d="M15 9h4a1 1 0 0 1 1 1v12M8 7h3M8 11h3M8 15h3M8 19h3M2 22h20"/>',
    map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Z"/><path d="M9 3v15M15 6v15"/>',
    density: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>'
  };

  const KPI_META = [
    { indicador: 'Población total', label: 'Población total', icon: 'users', unit: 'hab.', decimals: 0 },
    { indicador: 'Hogares', label: 'Hogares', icon: 'home', unit: 'hogares', decimals: 0 },
    { indicador: 'Viviendas particulares ocupadas', label: 'Viviendas ocupadas', icon: 'building', unit: 'viviendas', decimals: 0 },
    { indicador: 'Superficie (km²)', label: 'Superficie', icon: 'map', unit: 'km²', decimals: 0 },
    { indicador: 'Densidad (habitantes por km²)', label: 'Densidad', icon: 'density', unit: 'hab/km²', decimals: 1 },
    { indicador: 'Edad mediana (años)', label: 'Edad mediana', icon: 'calendar', unit: 'años', decimals: 0 }
  ];

  function renderKPIs() {
    const grid = $('#kpi-grid');
    grid.innerHTML = KPI_META.map((meta) => {
      const row = C.totales.find((item) => item.indicador === meta.indicador);
      if (!row) return '';
      const fmt = meta.decimals === 1 ? nf1 : nf;
      return `
        <article class="kpi">
          <div class="kpi-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[meta.icon]}</svg>
          </div>
          <p class="kpi-label">${meta.label}</p>
          <p class="kpi-value">
            <span data-counter data-target="${row.argentina}" data-decimals="${meta.decimals}">${fmt.format(0)}</span>
            <span class="unit">${meta.unit}</span>
          </p>
          <p class="kpi-sub"><span>Catamarca</span><b>${fmt.format(row.catamarca)}</b></p>
        </article>`;
    }).join('');
  }

  function animateCounter(el) {
    const target = Number(el.dataset.target);
    const decimals = Number(el.dataset.decimals || 0);
    const fmt = new Intl.NumberFormat('es-AR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    if (reduceMotion) {
      el.textContent = fmt.format(target);
      return;
    }
    const start = performance.now();
    const duration = 1500;
    const tick = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = fmt.format(target * eased);
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function initCounters() {
    const elements = $$('[data-counter]');
    if (!('IntersectionObserver' in window)) {
      elements.forEach(animateCounter);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          animateCounter(entry.target);
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.35 });
    elements.forEach((el) => observer.observe(el));
  }

  const centerTextPlugin = {
    id: 'centerText',
    afterDraw(chart, _args, options) {
      if (!options || !options.value) return;
      const { ctx, chartArea } = chart;
      if (!chartArea) return;
      const x = (chartArea.left + chartArea.right) / 2;
      const semi = Boolean(options.semi);
      const y = semi ? chartArea.bottom : (chartArea.top + chartArea.bottom) / 2;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = options.color || v('--text');
      const size = Math.max(18, Math.min(30, chart.height * (semi ? 0.19 : 0.14)));
      ctx.font = `700 ${size}px ${getComputedStyle(document.body).fontFamily}`;
      ctx.fillText(options.value, x, y - (semi ? 34 : 6));
      ctx.fillStyle = v('--muted');
      ctx.font = `600 9.5px ${getComputedStyle(document.body).fontFamily}`;
      ctx.fillText(options.label || 'ARGENTINA', x, y + (semi ? -12 : 16));
      ctx.restore();
    }
  };

  const GAUGES = [
    { indicador: 'Hogares con agua de red (%)', label: 'Agua de red', desc: 'Hogares conectados a la red pública' },
    { indicador: 'Hogares con cloaca (%)', label: 'Cloacas', desc: 'Hogares conectados a la red cloacal' },
    { indicador: 'Hogares con internet en la vivienda (%)', label: 'Internet', desc: 'Hogares con acceso a internet' }
  ];

  function renderGauges() {
    const wrap = $('#gauges');
    wrap.innerHTML = GAUGES.map((gauge) => {
      const row = C.totales.find((item) => item.indicador === gauge.indicador);
      const delta = row.catamarca - row.argentina;
      const deltaClass = delta >= 0 ? 'up' : 'down';
      return `
        <article class="card gauge">
          <div class="card-head">
            <div>
              <h3>${gauge.label}</h3>
              <p>${gauge.desc}</p>
            </div>
          </div>
          <div class="chart-box">
            <canvas id="gauge-${slug(gauge.label)}" role="img" aria-label="Velocímetro: ${gauge.label} en Argentina"></canvas>
          </div>
          <div class="gauge-foot">
            <span>Catamarca</span>
            <span><b>${nf1.format(row.catamarca)}%</b>
              <span class="delta ${deltaClass}">${formatSigned(delta)} pp</span>
            </span>
          </div>
        </article>`;
    }).join('');

    GAUGES.forEach((gauge) => {
      const row = C.totales.find((item) => item.indicador === gauge.indicador);
      const canvas = $('#gauge-' + slug(gauge.label));
      registerChart(canvas.id, () => new Chart(canvas, {
        type: 'doughnut',
        data: {
          datasets: [{
            data: [row.argentina, 100 - row.argentina],
            backgroundColor: [v('--accent'), v('--surface-3')],
            hoverBackgroundColor: [v('--accent-strong'), v('--surface-3')],
            borderWidth: 0,
            circumference: 180,
            rotation: 270
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '76%',
          layout: { padding: { top: 4, bottom: 18 } },
          plugins: {
            legend: { display: false },
            tooltip: { enabled: false },
            centerText: {
              value: nf1.format(row.argentina) + '%',
              label: 'ARGENTINA',
              color: v('--text'),
              semi: true
            }
          }
        },
        plugins: [centerTextPlugin]
      }));
    });
  }

  const PROGRESS_ITEMS = [
    { label: 'Agua de red', indicador: 'Hogares con agua de red (%)' },
    { label: 'Cloaca', indicador: 'Hogares con cloaca (%)' },
    { label: 'Internet en la vivienda', indicador: 'Hogares con internet en la vivienda (%)' },
    { label: 'Computadora o tablet', indicador: 'Hogares con computadora o tablet (%)' }
  ];

  function renderProgress() {
    const wrap = $('#progress-bars');
    const gas = C.catamarcaVsPais.find((row) => row.indicador === 'Gas de red para cocinar');
    const items = PROGRESS_ITEMS.map((item) => {
      const row = C.totales.find((entry) => entry.indicador === item.indicador);
      return { label: item.label, argentina: row.argentina, catamarca: row.catamarca };
    });
    items.splice(2, 0, { label: 'Gas de red para cocinar', argentina: gas.argentina, catamarca: gas.catamarca });

    wrap.innerHTML = items.map((item) => `
      <div class="progress-item">
        <div class="progress-top">
          <strong>${item.label}</strong>
          <span>${nf1.format(item.argentina)}% · ${nf1.format(item.catamarca)}%</span>
        </div>
        <div class="progress-row">
          <span class="tag">País</span>
          <div class="progress-track"><div class="progress-fill" data-width="${item.argentina}"></div></div>
        </div>
        <div class="progress-row cat">
          <span class="tag">Cat.</span>
          <div class="progress-track"><div class="progress-fill" data-width="${item.catamarca}"></div></div>
        </div>
      </div>`).join('');

    const fills = $$('#progress-bars .progress-fill');
    const animate = () => fills.forEach((fill) => { fill.style.width = fill.dataset.width + '%'; });
    if (reduceMotion || !('IntersectionObserver' in window)) {
      animate();
    } else {
      const observer = new IntersectionObserver((entries, obs) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          requestAnimationFrame(animate);
          obs.disconnect();
        }
      }, { threshold: 0.2 });
      observer.observe(wrap);
    }
  }

  /* ------------------------------------------------------------------------
     Provincias: gráficos
     ------------------------------------------------------------------------ */

  function initProvinceCharts() {
    const populationCanvas = $('#chart-prov-poblacion');
    registerChart('prov-poblacion', () => {
      const rows = [...C.provincias].sort((a, b) => b.pob2022 - a.pob2022);
      const accent = v('--accent');
      const gold = v('--gold');
      return new Chart(populationCanvas, {
        type: 'bar',
        data: {
          labels: rows.map((row) => shortProvince(row.provincia)),
          datasets: [{
            data: rows.map((row) => row.pob2022),
            backgroundColor: rows.map((row) => row.provincia === 'Catamarca' ? gold : alpha(accent, .82)),
            hoverBackgroundColor: rows.map((row) => row.provincia === 'Catamarca' ? gold : accent),
            borderRadius: 5,
            borderSkipped: false,
            maxBarThickness: 36
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { top: 8 } },
          plugins: {
            legend: { display: false },
            tooltip: tooltipOptions({
              title: (items) => rows[items[0].dataIndex].provincia,
              label: (item) => ` ${nf.format(item.raw)} habitantes`
            })
          },
          scales: {
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: {
                color: v('--muted'),
                maxRotation: 60,
                minRotation: 45,
                font: { size: 10 },
                autoSkip: false
              }
            },
            y: {
              beginAtZero: true,
              grid: gridOptions(),
              border: { display: false },
              ticks: { color: v('--faint'), callback: (value) => shortNumber(value) }
            }
          }
        }
      });
    });

    const growthCanvas = $('#chart-prov-crecimiento');
    registerChart('prov-crecimiento', () => {
      const rows = [...C.provincias].sort((a, b) => b.crecimiento - a.crecimiento);
      const accent = v('--accent');
      const gold = v('--gold');
      return new Chart(growthCanvas, {
        type: 'bar',
        data: {
          labels: rows.map((row) => shortProvince(row.provincia)),
          datasets: [{
            data: rows.map((row) => row.crecimiento),
            backgroundColor: rows.map((row) => row.provincia === 'Catamarca' ? gold : alpha(accent, .8)),
            hoverBackgroundColor: rows.map((row) => row.provincia === 'Catamarca' ? gold : accent),
            borderRadius: 4,
            borderSkipped: false,
            maxBarThickness: 15
          }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: tooltipOptions({
              title: (items) => rows[items[0].dataIndex].provincia,
              label: (item) => ` Crecimiento: ${nf1.format(item.raw)}%`
            })
          },
          scales: {
            x: {
              beginAtZero: true,
              grid: gridOptions(),
              border: { display: false },
              ticks: { color: v('--faint'), callback: (value) => nf1.format(value) + '%' }
            },
            y: {
              grid: { display: false },
              border: { display: false },
              ticks: { color: v('--muted'), font: { size: 10 } }
            }
          }
        }
      });
    });

    const bubbleCanvas = $('#chart-prov-burbujas');
    registerChart('prov-burbujas', () => {
      const accent = v('--accent');
      const gold = v('--gold');
      const rows = C.provincias.map((row) => ({
        x: row.superficie,
        y: row.densidad,
        r: 4 + Math.sqrt(row.pob2022) / 210,
        provincia: row.provincia,
        poblacion: row.pob2022
      }));
      return new Chart(bubbleCanvas, {
        type: 'bubble',
        data: {
          datasets: [{
            data: rows,
            backgroundColor: rows.map((row) => row.provincia === 'Catamarca' ? alpha(gold, .8) : alpha(accent, .45)),
            borderColor: rows.map((row) => row.provincia === 'Catamarca' ? gold : alpha(accent, .9)),
            borderWidth: 1.5,
            hoverBackgroundColor: rows.map((row) => row.provincia === 'Catamarca' ? gold : alpha(accent, .75))
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: tooltipOptions({
              title: (items) => items[0].raw.provincia,
              label: (item) => [
                ` Población: ${nf.format(item.raw.poblacion)}`,
                ` Superficie: ${nf.format(item.raw.x)} km²`,
                ` Densidad: ${nf1.format(item.raw.y)} hab/km²`
              ]
            })
          },
          scales: {
            x: {
              type: 'logarithmic',
              title: { display: true, text: 'Superficie (km², escala log)', color: v('--faint'), font: { size: 10 } },
              grid: gridOptions(),
              border: { display: false },
              ticks: { color: v('--faint'), callback: (value) => shortNumber(value) }
            },
            y: {
              type: 'logarithmic',
              title: { display: true, text: 'Densidad (hab/km², escala log)', color: v('--faint'), font: { size: 10 } },
              grid: gridOptions(),
              border: { display: false },
              ticks: { color: v('--faint'), callback: (value) => shortNumber(value) }
            }
          }
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     Tabla de provincias
     ------------------------------------------------------------------------ */

  const provinceTable = { sortKey: 'pob2022', sortDir: -1, search: '' };

  const PROVINCE_COLUMNS = [
    { key: 'provincia', label: 'Provincia', numeric: false },
    { key: 'pob2010', label: '2010', numeric: true },
    { key: 'pob2022', label: '2022', numeric: true },
    { key: 'crecimiento', label: 'Crec. %', numeric: true },
    { key: 'superficie', label: 'Superficie km²', numeric: true },
    { key: 'densidad', label: 'Densidad', numeric: true }
  ];

  function renderProvinceTable() {
    const wrap = $('#tabla-provincias');
    const search = provinceTable.search.toLowerCase();
    const rows = C.provincias
      .filter((row) => row.provincia.toLowerCase().includes(search))
      .sort((a, b) => {
        const key = provinceTable.sortKey;
        let comparison;
        if (key === 'provincia') comparison = a.provincia.localeCompare(b.provincia, 'es');
        else comparison = a[key] - b[key];
        return comparison * provinceTable.sortDir;
      });

    const headers = PROVINCE_COLUMNS.map((column) => {
      const active = provinceTable.sortKey === column.key;
      const indicator = active ? (provinceTable.sortDir === 1 ? '▲' : '▼') : '↕';
      return `<th class="${column.numeric ? 'num' : ''}" scope="col">
        <button type="button" data-key="${column.key}" aria-label="Ordenar por ${column.label}">
          ${column.label} <span class="sort-ind">${indicator}</span>
        </button>
      </th>`;
    }).join('');

    const body = rows.map((row) => `
      <tr class="${row.provincia === 'Catamarca' ? 'is-highlight' : ''}">
        <td><span class="row-name">${row.provincia}${row.provincia === 'Catamarca' ? '<span class="badge-cat">Foco</span>' : ''}</span></td>
        <td class="num">${nf.format(row.pob2010)}</td>
        <td class="num">${nf.format(row.pob2022)}</td>
        <td class="num ${row.crecimiento >= 0 ? 'pill-pos' : 'pill-neg'}">${formatSigned(row.crecimiento)}</td>
        <td class="num">${nf1.format(row.superficie)}</td>
        <td class="num">${nf1.format(row.densidad)}</td>
      </tr>`).join('');

    wrap.innerHTML = `<table>
      <thead><tr>${headers}</tr></thead>
      <tbody>${body || '<tr><td colspan="6">No se encontraron provincias.</td></tr>'}</tbody>
    </table>`;
  }

  function initProvinceTable() {
    renderProvinceTable();
    $('#tabla-provincias').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-key]');
      if (!button) return;
      const key = button.dataset.key;
      if (provinceTable.sortKey === key) provinceTable.sortDir *= -1;
      else {
        provinceTable.sortKey = key;
        provinceTable.sortDir = key === 'provincia' ? 1 : -1;
      }
      renderProvinceTable();
    });
    $('#prov-search').addEventListener('input', (event) => {
      provinceTable.search = event.target.value;
      renderProvinceTable();
    });
    $('#prov-csv').addEventListener('click', () => {
      const rows = [['Provincia', 'Población 2010', 'Población 2022', 'Crecimiento 2010-2022 (%)', 'Mujeres 2022', 'Varones 2022', 'Superficie (km²)', 'Densidad 2022 (hab/km²)']];
      C.provincias.forEach((row) => rows.push([
        row.provincia, row.pob2010, row.pob2022, row.crecimiento, row.mujeres, row.varones, row.superficie, row.densidad
      ]));
      downloadCSV('censo-2022-provincias.csv', rows);
    });
  }

  /* ------------------------------------------------------------------------
     Cocina: barras apiladas
     ------------------------------------------------------------------------ */

  const cocinaState = { mode: 'pct' };

  function initCocina() {
    const canvas = $('#chart-cocina');
    registerChart('cocina', () => {
      const rows = C.cocina;
      const pctMode = cocinaState.mode === 'pct';
      const datasets = [
        { key: 'electricidad', label: 'Electricidad' },
        { key: 'gasRed', label: 'Gas de red' },
        { key: 'gasTubo', label: 'Gas en tubo o a granel' },
        { key: 'garrafa', label: 'Gas en garrafa' },
        { key: 'lena', label: 'Leña o carbón' },
        { key: 'otro', label: 'Otro' }
      ].map((item, index) => ({
        label: item.label,
        data: rows.map((row) => pctMode ? (row[item.key] / row.total) * 100 : row[item.key]),
        backgroundColor: COOKING_COLORS[index],
        borderRadius: index === 5 ? { topRight: 4, bottomRight: 4 } : 0,
        borderSkipped: false,
        stack: 'cocina',
        maxBarThickness: 22
      }));

      return new Chart(canvas, {
        type: 'bar',
        data: { labels: rows.map((row) => row.provincia), datasets },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: legendOptions(),
            tooltip: tooltipOptions({
              title: (items) => items[0].label,
              label: (item) => {
                const row = rows[item.dataIndex];
                const value = row[datasetKey(item.datasetIndex)];
                const pct = (value / row.total) * 100;
                return ` ${item.dataset.label}: ${nf.format(value)} (${nf1.format(pct)}%)`;
              }
            })
          },
          scales: {
            x: {
              stacked: true,
              beginAtZero: true,
              grid: gridOptions(),
              border: { display: false },
              ticks: {
                color: v('--faint'),
                callback: (value) => pctMode ? nf1.format(value) + '%' : shortNumber(value)
              }
            },
            y: {
              stacked: true,
              grid: { display: false },
              border: { display: false },
              ticks: { color: v('--muted'), font: { size: 10 } }
            }
          }
        }
      });
    });

    $('#cocina-mode').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-mode]');
      if (!button) return;
      cocinaState.mode = button.dataset.mode;
      $$('#cocina-mode button').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      refreshChart('cocina');
    });
  }

  function datasetKey(index) {
    return ['electricidad', 'gasRed', 'gasTubo', 'garrafa', 'lena', 'otro'][index];
  }

  /* ------------------------------------------------------------------------
     Mapa de calor
     ------------------------------------------------------------------------ */

  const HEAT_COLUMNS = [
    { key: 'agua', label: 'Agua de red' },
    { key: 'cloaca', label: 'Cloaca' },
    { key: 'gasRed', label: 'Gas de red' },
    { key: 'internet', label: 'Internet' },
    { key: 'computadora', label: 'Computadora' }
  ];

  const heatState = { sortKey: 'provincia', sortDir: 1 };

  function renderHeatmap() {
    const wrap = $('#heatmap');
    if (!wrap) return;
    const low = v('--heat-low');
    const high = v('--heat-high');
    const rows = [...C.servicios].sort((a, b) => {
      if (heatState.sortKey === 'provincia') {
        return a.provincia.localeCompare(b.provincia, 'es') * heatState.sortDir;
      }
      return (a[heatState.sortKey] - b[heatState.sortKey]) * heatState.sortDir;
    });

    const head = HEAT_COLUMNS.map((column) => {
      const active = heatState.sortKey === column.key;
      const indicator = active ? (heatState.sortDir === 1 ? '▲' : '▼') : '';
      return `<th scope="col"><button type="button" data-key="${column.key}">${column.label} ${indicator}</button></th>`;
    }).join('');

    const body = rows.map((row) => {
      const cells = HEAT_COLUMNS.map((column) => {
        const value = row[column.key];
        const color = mixColor(low, high, value / 100);
        const textColor = luminance(color) > 0.55 ? '#06202f' : v('--text');
        return `<td style="background:${color};color:${textColor}" title="${row.provincia}: ${column.label} ${nf1.format(value)}%">${nf1.format(value)}</td>`;
      }).join('');
      return `<tr><th scope="row">${row.provincia}</th>${cells}</tr>`;
    }).join('');

    wrap.innerHTML = `<table class="heatmap">
      <thead><tr><th scope="col">Provincia</th>${head}</tr></thead>
      <tbody>${body}</tbody>
    </table>`;

    wrap.querySelectorAll('button[data-key]').forEach((button) => {
      button.addEventListener('click', () => {
        const key = button.dataset.key;
        if (heatState.sortKey === key) heatState.sortDir *= -1;
        else {
          heatState.sortKey = key;
          heatState.sortDir = key === 'provincia' ? 1 : -1;
        }
        renderHeatmap();
      });
    });
  }

  /* ------------------------------------------------------------------------
     Radar Catamarca vs país
     ------------------------------------------------------------------------ */

  const RADAR_LABELS = {
    'Agua de red': 'Agua de red',
    'Cloaca': 'Cloaca',
    'Gas de red para cocinar': 'Gas de red',
    'Internet en la vivienda': 'Internet',
    'Computadora o tablet': 'Computadora',
    'Obra social o prepaga (% de personas)': 'Obra social'
  };

  function initRadar() {
    const canvas = $('#chart-radar');
    registerChart('radar', () => {
      const rows = C.catamarcaVsPais;
      const accent = v('--accent');
      const gold = v('--gold');
      return new Chart(canvas, {
        type: 'radar',
        data: {
          labels: rows.map((row) => RADAR_LABELS[row.indicador] || row.indicador),
          datasets: [
            {
              label: 'Argentina',
              data: rows.map((row) => row.argentina),
              borderColor: accent,
              backgroundColor: alpha(accent, .16),
              pointBackgroundColor: accent,
              pointBorderColor: v('--surface'),
              pointRadius: 3.5,
              borderWidth: 2
            },
            {
              label: 'Catamarca',
              data: rows.map((row) => row.catamarca),
              borderColor: gold,
              backgroundColor: alpha(gold, .14),
              pointBackgroundColor: gold,
              pointBorderColor: v('--surface'),
              pointRadius: 3.5,
              borderWidth: 2
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: legendOptions({ position: 'bottom' }),
            tooltip: tooltipOptions({
              label: (item) => ` ${item.dataset.label}: ${nf1.format(item.raw)}%`
            })
          },
          scales: {
            r: {
              min: 0,
              max: 100,
              beginAtZero: true,
              angleLines: { color: v('--chart-grid') },
              grid: { color: v('--chart-grid') },
              pointLabels: { color: v('--text-soft'), font: { size: 11 } },
              ticks: {
                color: v('--faint'),
                backdropColor: 'transparent',
                stepSize: 20,
                callback: (value) => value + '%'
              }
            }
          }
        }
      });
    });
  }

  function renderCatamarcaFocus() {
    const wrap = $('#focus-catamarca');
    if (!wrap) return;
    wrap.innerHTML = C.catamarcaVsPais.map((row) => {
      const delta = row.catamarca - row.argentina;
      const cls = delta >= 0 ? 'up' : 'down';
      const label = RADAR_LABELS[row.indicador] || row.indicador;
      return `
        <div class="focus-item">
          <div class="focus-name">${label}<small>Argentina ${nf1.format(row.argentina)}%</small></div>
          <div class="focus-value">${nf1.format(row.catamarca)}%
            <small class="${cls === 'up' ? 'pill-pos' : 'pill-neg'}">${formatSigned(delta)} pp</small>
          </div>
        </div>`;
    }).join('');
  }

  /* ------------------------------------------------------------------------
     Dispersión: densidad e internet
     ------------------------------------------------------------------------ */

  const scatterState = { scale: 'log' };

  const scatterLabelsPlugin = {
    id: 'scatterLabels',
    afterDatasetsDraw(chart) {
      const meta = chart.getDatasetMeta(0);
      const { ctx } = chart;
      meta.data.forEach((point, index) => {
        const row = chart.data.datasets[0].data[index];
        if (!['Ciudad Autónoma de Buenos Aires', 'Catamarca', 'Tierra del Fuego'].includes(row.provincia)) return;
        const text = shortProvince(row.provincia);
        ctx.save();
        ctx.font = `600 10px ${getComputedStyle(document.body).fontFamily}`;
        ctx.fillStyle = v('--text-soft');
        ctx.textAlign = 'center';
        const offset = row.provincia === 'Ciudad Autónoma de Buenos Aires' ? -20 : 16;
        ctx.fillText(text, point.x, point.y + offset);
        ctx.restore();
      });
    }
  };

  function initScatter() {
    const canvas = $('#chart-scatter');
    registerChart('scatter', () => {
      const rows = C.densidadInternet;
      const accent = v('--accent');
      const gold = v('--gold');
      const coral = v('--coral');
      const log = scatterState.scale === 'log';
      return new Chart(canvas, {
        type: 'scatter',
        data: {
          datasets: [{
            data: rows.map((row) => ({
              x: row.densidad,
              y: row.internet,
              provincia: row.provincia
            })),
            backgroundColor: rows.map((row) => row.provincia === 'Catamarca' ? gold : row.provincia === 'Ciudad Autónoma de Buenos Aires' ? coral : alpha(accent, .7)),
            borderColor: rows.map((row) => row.provincia === 'Catamarca' ? gold : row.provincia === 'Ciudad Autónoma de Buenos Aires' ? coral : accent),
            borderWidth: 1.5,
            pointRadius: 6,
            pointHoverRadius: 9
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: tooltipOptions({
              title: (items) => items[0].raw.provincia,
              label: (item) => [
                ` Densidad: ${nf1.format(item.raw.x)} hab/km²`,
                ` Hogares con internet: ${nf1.format(item.raw.y)}%`
              ]
            })
          },
          scales: {
            x: {
              type: log ? 'logarithmic' : 'linear',
              min: log ? 0.15 : 0,
              title: { display: true, text: 'Densidad (hab/km²)', color: v('--faint'), font: { size: 10 } },
              grid: gridOptions(),
              border: { display: false },
              ticks: {
                color: v('--faint'),
                callback: (value) => shortNumber(value),
                maxRotation: 0
              }
            },
            y: {
              min: 40,
              max: 95,
              title: { display: true, text: 'Hogares con internet (%)', color: v('--faint'), font: { size: 10 } },
              grid: gridOptions(),
              border: { display: false },
              ticks: { color: v('--faint'), callback: (value) => value + '%' }
            }
          }
        },
        plugins: [scatterLabelsPlugin]
      });
    });

    $('#scatter-scale').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-scale]');
      if (!button) return;
      scatterState.scale = button.dataset.scale;
      $$('#scatter-scale button').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      refreshChart('scatter');
    });
  }

  /* ------------------------------------------------------------------------
     Historia y 65+
     ------------------------------------------------------------------------ */

  const historiaState = { mode: 'line' };

  function initHistoria() {
    const canvas = $('#chart-censos');
    registerChart('censos', () => {
      const rows = C.censos;
      const accent = v('--accent');
      const areaMode = historiaState.mode === 'area';
      return new Chart(canvas, {
        type: 'line',
        data: {
          labels: rows.map((row) => String(row.anio)),
          datasets: [{
            data: rows.map((row) => row.poblacion),
            borderColor: accent,
            backgroundColor: (context) => {
              const { chart } = context;
              const { ctx, chartArea } = chart;
              if (!chartArea) return alpha(accent, .15);
              const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
              gradient.addColorStop(0, alpha(accent, .45));
              gradient.addColorStop(1, alpha(accent, 0));
              return gradient;
            },
            fill: areaMode ? 'origin' : false,
            tension: .32,
            borderWidth: 2.5,
            pointRadius: 3.5,
            pointHoverRadius: 6,
            pointBackgroundColor: accent,
            pointBorderColor: v('--surface'),
            pointBorderWidth: 1.5
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: tooltipOptions({
              title: (items) => `Censo ${items[0].label}`,
              label: (item) => ` Población: ${nf.format(item.raw)}`
            })
          },
          scales: {
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: { color: v('--muted'), font: { size: 10 } }
            },
            y: {
              beginAtZero: true,
              grid: gridOptions(),
              border: { display: false },
              ticks: { color: v('--faint'), callback: (value) => shortNumber(value) }
            }
          }
        }
      });
    });

    $('#historia-mode').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-mode]');
      if (!button) return;
      historiaState.mode = button.dataset.mode;
      $$('#historia-mode button').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      refreshChart('censos');
    });

    const mayoresCanvas = $('#chart-mayores');
    registerChart('mayores', () => {
      const accent = v('--accent');
      const gold = v('--gold');
      const rows = C.mayores65;
      return new Chart(mayoresCanvas, {
        type: 'line',
        data: {
          labels: rows.map((row) => String(row.anio)),
          datasets: [
            {
              label: 'Argentina',
              data: rows.map((row) => row.argentina),
              borderColor: accent,
              backgroundColor: accent,
              tension: .3,
              borderWidth: 2.5,
              pointRadius: 3,
              pointHoverRadius: 5
            },
            {
              label: 'Catamarca',
              data: rows.map((row) => row.catamarca),
              borderColor: gold,
              backgroundColor: gold,
              tension: .3,
              borderWidth: 2.5,
              pointRadius: 3,
              pointHoverRadius: 5
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: legendOptions({ position: 'bottom' }),
            tooltip: tooltipOptions({
              title: (items) => `Censo ${items[0].label}`,
              label: (item) => ` ${item.dataset.label}: ${nf1.format(item.raw)}%`
            })
          },
          scales: {
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: { color: v('--muted'), font: { size: 10 } }
            },
            y: {
              min: 0,
              max: 14,
              grid: gridOptions(),
              border: { display: false },
              ticks: { color: v('--faint'), callback: (value) => value + '%' }
            }
          }
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     Salud y sexo
     ------------------------------------------------------------------------ */

  const saludState = { place: 'argentina' };

  function healthRows(place) {
    return C.saludSexo
      .filter((row) => row.categoria.startsWith('Cobertura de salud:'))
      .map((row) => ({
        label: row.categoria.replace('Cobertura de salud: ', ''),
        value: row[place]
      }));
  }

  function sexRows(place) {
    return C.saludSexo
      .filter((row) => row.categoria.startsWith('Sexo registrado al nacer:'))
      .map((row) => ({
        label: row.categoria.replace('Sexo registrado al nacer: ', ''),
        value: row[place]
      }));
  }

  function shortHealthLabel(label) {
    if (label.includes('obra social')) return 'Obra social o prepaga';
    if (label.includes('programas')) return 'Programas estatales';
    if (label.includes('no tiene')) return 'No tiene';
    return label;
  }

  function capitalize(text) {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function initSalud() {
    const healthCanvas = $('#chart-salud');
    const sexCanvas = $('#chart-sexo');

    registerChart('salud', () => {
      const place = saludState.place;
      const rows = healthRows(place);
      const total = rows.reduce((sum, row) => sum + row.value, 0);
      const palette = [v('--accent'), v('--gold'), v('--coral')];
      return new Chart(healthCanvas, {
        type: 'doughnut',
        data: {
          labels: rows.map((row) => shortHealthLabel(row.label)),
          datasets: [{
            data: rows.map((row) => row.value),
            backgroundColor: palette,
            borderColor: v('--surface'),
            borderWidth: 2,
            hoverOffset: 5
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '64%',
          plugins: {
            legend: legendOptions({ position: 'bottom' }),
            tooltip: tooltipOptions({
              label: (item) => ` ${nf.format(item.raw)} (${nf1.format((item.raw / total) * 100)}%)`
            }),
            centerText: {
              value: shortNumber(total),
              label: 'PERSONAS',
              color: v('--text')
            }
          },
          scales: {}
        },
        plugins: [centerTextPlugin]
      });
    });

    registerChart('sexo', () => {
      const place = saludState.place;
      const rows = sexRows(place);
      const palette = ['#e879a6', v('--accent')];
      return new Chart(sexCanvas, {
        type: 'polarArea',
        data: {
          labels: rows.map((row) => capitalize(row.label)),
          datasets: [{
            data: rows.map((row) => row.value),
            backgroundColor: palette.map((color) => alpha(color, .78)),
            borderColor: v('--surface'),
            borderWidth: 2
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: legendOptions({ position: 'bottom' }),
            tooltip: tooltipOptions({
              label: (item) => ` ${nf.format(item.raw)} personas`
            })
          },
          scales: {
            r: {
              grid: { color: v('--chart-grid') },
              angleLines: { color: v('--chart-grid') },
              ticks: { display: false },
              pointLabels: { display: false }
            }
          }
        }
      });
    });

    const placeName = () => saludState.place === 'argentina' ? 'Argentina' : 'Catamarca';

    function updateCaption() {
      $('#salud-caption').textContent = `${placeName()} · Censo 2022`;
      const healthTotal = healthRows(saludState.place).reduce((sum, row) => sum + row.value, 0);
      const sexTotal = sexRows(saludState.place).reduce((sum, row) => sum + row.value, 0);
      $('#salud-note').textContent = `Cobertura de salud: ${nf.format(healthTotal)} personas en viviendas particulares (la suma puede diferir del total censal). Sexo registrado al nacer: ${nf.format(sexTotal)} personas.`;
    }

    updateCaption();

    $('#salud-place').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-place]');
      if (!button) return;
      saludState.place = button.dataset.place;
      $$('#salud-place button').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      updateCaption();
      refreshChart('salud');
      refreshChart('sexo');
    });
  }

  /* ------------------------------------------------------------------------
     Embudo educativo
     ------------------------------------------------------------------------ */

  function renderFunnel() {
    const wrap = $('#funnel');
    const rows = C.educacion;
    const first = rows[0].personas;
    wrap.innerHTML = rows.map((row, index) => {
      const share = (row.personas / first) * 100;
      const drop = index === 0 ? null : ((row.personas / rows[index - 1].personas) - 1) * 100;
      const width = Math.max(share, 24);
      return `<div class="funnel-step" style="width:max(${share}%, 220px);"
        title="${row.etapa}: ${nf.format(row.personas)} personas (${nf1.format(share)}% de la primera etapa)">
        <span class="f-label">${row.etapa}: <span class="f-value">${nf.format(row.personas)}</span></span>
        <span class="f-drop">${drop === null ? '100%' : formatSigned(drop) + '%'}</span>
      </div>`;
    }).join('');
  }

  /* ------------------------------------------------------------------------
     Nivel educativo
     ------------------------------------------------------------------------ */

  const nivelState = { mode: 'pct' };

  function initNiveles() {
    const canvas = $('#chart-nivel');
    registerChart('nivel', () => {
      const rows = C.nivelEducativo.filter((row) => row.incompleto !== null);
      const pctMode = nivelState.mode === 'pct';
      const accent = v('--accent');
      const gold = v('--gold');
      const totals = rows.map((row) => row.completo + row.incompleto);
      return new Chart(canvas, {
        type: 'bar',
        data: {
          labels: rows.map((row) => row.nivel),
          datasets: [
            {
              label: 'Completo',
              data: rows.map((row) => pctMode ? (row.completo / (row.completo + row.incompleto)) * 100 : row.completo),
              backgroundColor: alpha(accent, .85),
              borderRadius: { topLeft: 4, bottomLeft: 4 },
              borderSkipped: false,
              stack: 'nivel',
              maxBarThickness: 22
            },
            {
              label: 'Incompleto',
              data: rows.map((row) => pctMode ? (row.incompleto / (row.completo + row.incompleto)) * 100 : row.incompleto),
              backgroundColor: alpha(gold, .8),
              borderRadius: { topRight: 4, bottomRight: 4 },
              borderSkipped: false,
              stack: 'nivel',
              maxBarThickness: 22
            }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: legendOptions({ position: 'bottom' }),
            tooltip: tooltipOptions({
              title: (items) => items[0].label,
              label: (item) => {
                const row = rows[item.dataIndex];
                const total = row.completo + row.incompleto;
                const value = item.datasetIndex === 0 ? row.completo : row.incompleto;
                return ` ${item.dataset.label}: ${nf.format(value)} (${nf1.format((value / total) * 100)}%)`;
              }
            })
          },
          scales: {
            x: {
              stacked: true,
              beginAtZero: true,
              grid: gridOptions(),
              border: { display: false },
              ticks: {
                color: v('--faint'),
                callback: (value) => pctMode ? nf1.format(value) + '%' : shortNumber(value)
              }
            },
            y: {
              stacked: true,
              grid: { display: false },
              border: { display: false },
              ticks: { color: v('--muted'), font: { size: 10.5 } }
            }
          }
        }
      });
    });

    $('#nivel-mode').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-mode]');
      if (!button) return;
      nivelState.mode = button.dataset.mode;
      $$('#nivel-mode button').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      refreshChart('nivel');
    });

    const wrap = $('#tabla-niveles');
    const rows = C.nivelEducativo;
    wrap.innerHTML = `<table>
      <thead><tr>
        <th scope="col">Nivel</th>
        <th scope="col" class="num">Total</th>
        <th scope="col" class="num">Completo</th>
        <th scope="col" class="num">Incompleto</th>
      </tr></thead>
      <tbody>${rows.map((row) => `
        <tr>
          <td>${row.nivel}</td>
          <td class="num">${nf.format(row.total)}</td>
          <td class="num">${row.completo === null ? '—' : nf.format(row.completo)}</td>
          <td class="num">${row.incompleto === null ? '—' : nf.format(row.incompleto)}</td>
        </tr>`).join('')}</tbody>
    </table>`;
  }

  /* ------------------------------------------------------------------------
     Pirámide de población
     ------------------------------------------------------------------------ */

  const piramideState = { mode: 'abs' };

  function initPiramide() {
    const canvas = $('#chart-edades');
    registerChart('edades', () => {
      const rows = C.edades;
      const pctMode = piramideState.mode === 'pct';
      const totalWomen = rows.reduce((sum, row) => sum + row.mujeres, 0);
      const totalMen = rows.reduce((sum, row) => sum + row.varones, 0);
      const total = totalWomen + totalMen;
      const womenColor = '#e879a6';
      const menColor = v('--accent');
      return new Chart(canvas, {
        type: 'bar',
        data: {
          labels: rows.map((row) => row.edad),
          datasets: [
            {
              label: 'Mujeres',
              data: rows.map((row) => pctMode ? (row.mujeres / total) * 100 : row.mujeres),
              backgroundColor: alpha(womenColor, .82),
              hoverBackgroundColor: womenColor,
              borderRadius: 3,
              borderSkipped: false,
              maxBarThickness: 16
            },
            {
              label: 'Varones',
              data: rows.map((row) => pctMode ? -(row.varones / total) * 100 : -row.varones),
              backgroundColor: alpha(menColor, .82),
              hoverBackgroundColor: menColor,
              borderRadius: 3,
              borderSkipped: false,
              maxBarThickness: 16
            }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: legendOptions({ position: 'bottom' }),
            tooltip: tooltipOptions({
              title: (items) => `${items[0].label} años`,
              label: (item) => {
                const row = rows[item.dataIndex];
                const value = item.datasetIndex === 0 ? row.mujeres : row.varones;
                const share = pctMode ? ` (${nf1.format((value / total) * 100)}%)` : '';
                return ` ${item.dataset.label}: ${nf.format(value)}${share}`;
              }
            })
          },
          scales: {
            x: {
              grid: gridOptions(),
              border: { display: false },
              ticks: {
                color: v('--faint'),
                callback: (value) => pctMode ? nf1.format(Math.abs(value)) + '%' : shortNumber(Math.abs(value))
              }
            },
            y: {
              stacked: false,
              grid: { display: false },
              border: { display: false },
              ticks: { color: v('--muted'), font: { size: 10 } }
            }
          }
        }
      });
    });

    $('#piramide-mode').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-mode]');
      if (!button) return;
      piramideState.mode = button.dataset.mode;
      $$('#piramide-mode button').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      refreshChart('edades');
    });
  }

  /* ------------------------------------------------------------------------
     Departamentos de Catamarca
     ------------------------------------------------------------------------ */

  const deptoTable = { sortKey: 'pob2022', sortDir: -1, search: '' };

  const DEPTO_COLUMNS = [
    { key: 'departamento', label: 'Departamento', numeric: false },
    { key: 'pob2010', label: '2010', numeric: true },
    { key: 'pob2022', label: '2022', numeric: true },
    { key: 'varAbs', label: 'Var. absoluta', numeric: true },
    { key: 'varPct', label: 'Var. %', numeric: true }
  ];

  function initDeptos() {
    const canvas = $('#chart-deptos');
    registerChart('deptos', () => {
      const rows = [...C.deptos].sort((a, b) => b.pob2022 - a.pob2022);
      const accent = v('--accent');
      const slate = v('--slate');
      return new Chart(canvas, {
        type: 'bar',
        data: {
          labels: rows.map((row) => row.departamento),
          datasets: [
            {
              label: '2010',
              data: rows.map((row) => row.pob2010),
              backgroundColor: alpha(slate, .55),
              borderRadius: 3,
              borderSkipped: false,
              maxBarThickness: 11
            },
            {
              label: '2022',
              data: rows.map((row) => row.pob2022),
              backgroundColor: alpha(accent, .85),
              borderRadius: 3,
              borderSkipped: false,
              maxBarThickness: 11
            }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: legendOptions({ position: 'bottom' }),
            tooltip: tooltipOptions({
              title: (items) => items[0].label,
              label: (item) => ` ${item.dataset.label}: ${nf.format(item.raw)} habitantes`
            })
          },
          scales: {
            x: {
              beginAtZero: true,
              grid: gridOptions(),
              border: { display: false },
              ticks: { color: v('--faint'), callback: (value) => shortNumber(value) }
            },
            y: {
              grid: { display: false },
              border: { display: false },
              ticks: { color: v('--muted'), font: { size: 10.5 } }
            }
          }
        }
      });
    });

    const mostPopulous = [...C.deptos].sort((a, b) => b.pob2022 - a.pob2022)[0];
    const fastest = [...C.deptos].sort((a, b) => b.varPct - a.varPct)[0];
    const biggestIncrease = [...C.deptos].sort((a, b) => b.varAbs - a.varAbs)[0];
    $('#depto-chips').innerHTML = `
      <span class="chip-card"><strong>${C.deptos.length}</strong> departamentos</span>
      <span class="chip-card"><strong>${mostPopulous.departamento}</strong> ${nf.format(mostPopulous.pob2022)} hab.</span>
      <span class="chip-card">Mayor crecimiento <strong>${fastest.departamento}</strong> <span class="up">+${nf1.format(fastest.varPct)}%</span></span>
      <span class="chip-card">Mayor aumento <strong>${biggestIncrease.departamento}</strong> +${nf.format(biggestIncrease.varAbs)} hab.</span>`;

    renderDeptoTable();

    $('#tabla-deptos').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-key]');
      if (!button) return;
      const key = button.dataset.key;
      if (deptoTable.sortKey === key) deptoTable.sortDir *= -1;
      else {
        deptoTable.sortKey = key;
        deptoTable.sortDir = key === 'departamento' ? 1 : -1;
      }
      renderDeptoTable();
    });

    $('#depto-search').addEventListener('input', (event) => {
      deptoTable.search = event.target.value;
      renderDeptoTable();
    });

    $('#depto-csv').addEventListener('click', () => {
      const rows = [['Departamento', 'Población 2010', 'Población 2022', 'Variación absoluta', 'Variación (%)']];
      C.deptos.forEach((row) => rows.push([row.departamento, row.pob2010, row.pob2022, row.varAbs, row.varPct]));
      downloadCSV('censo-2022-departamentos-catamarca.csv', rows);
    });
  }

  function renderDeptoTable() {
    const wrap = $('#tabla-deptos');
    const search = deptoTable.search.toLowerCase();
    const rows = C.deptos
      .filter((row) => row.departamento.toLowerCase().includes(search))
      .sort((a, b) => {
        const key = deptoTable.sortKey;
        let comparison;
        if (key === 'departamento') comparison = a.departamento.localeCompare(b.departamento, 'es');
        else comparison = a[key] - b[key];
        return comparison * deptoTable.sortDir;
      });

    const headers = DEPTO_COLUMNS.map((column) => {
      const active = deptoTable.sortKey === column.key;
      const indicator = active ? (deptoTable.sortDir === 1 ? '▲' : '▼') : '↕';
      return `<th class="${column.numeric ? 'num' : ''}" scope="col">
        <button type="button" data-key="${column.key}" aria-label="Ordenar por ${column.label}">
          ${column.label} <span class="sort-ind">${indicator}</span>
        </button>
      </th>`;
    }).join('');

    const body = rows.map((row) => `
      <tr>
        <td>${row.departamento}</td>
        <td class="num">${nf.format(row.pob2010)}</td>
        <td class="num">${nf.format(row.pob2022)}</td>
        <td class="num ${row.varAbs >= 0 ? 'pill-pos' : 'pill-neg'}">${formatSigned(row.varAbs, 0)}</td>
        <td class="num ${row.varPct >= 0 ? 'pill-pos' : 'pill-neg'}">${formatSigned(row.varPct)}</td>
      </tr>`).join('');

    wrap.innerHTML = `<table>
      <thead><tr>${headers}</tr></thead>
      <tbody>${body || '<tr><td colspan="5">No se encontraron departamentos.</td></tr>'}</tbody>
    </table>`;
  }

  /* ------------------------------------------------------------------------
     Navegación, reveal
     ------------------------------------------------------------------------ */

  function initReveal() {
    const elements = $$('.reveal');
    if (reduceMotion || !('IntersectionObserver' in window)) {
      elements.forEach((el) => el.classList.add('in'));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
    elements.forEach((el) => observer.observe(el));
  }

  function initNav() {
    const links = $$('#nav a');
    const sections = links.map((link) => $(link.getAttribute('href'))).filter(Boolean);
    if (!('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        links.forEach((link) => {
          const active = link.getAttribute('href') === '#' + entry.target.id;
          if (active) link.setAttribute('aria-current', 'true');
          else link.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-40% 0px -52% 0px', threshold: 0 });
    sections.forEach((section) => observer.observe(section));
  }

  /* ------------------------------------------------------------------------
     Inicio
     ------------------------------------------------------------------------ */

  function init() {
    initTheme();
    applyChartDefaults();

    renderKPIs();
    initCounters();
    renderGauges();
    renderProgress();

    initProvinceCharts();
    initProvinceTable();
    initCocina();
    renderHeatmap();
    initRadar();
    renderCatamarcaFocus();
    initScatter();
    initHistoria();
    initSalud();
    renderFunnel();
    initNiveles();
    initPiramide();
    initDeptos();

    initReveal();
    initNav();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
