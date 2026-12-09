/**
 * SafeCity Hub — вкладка «Аналітика»: KPI та графіки Chart.js (FR-14, FR-15, FR-19; UC-06).
 * Автор модуля: Рак Ілля.
 */
window.SC = window.SC || {};
SC.views = SC.views || {};
(function (SC) {
  'use strict';

  const U = SC.util;
  const PERIODS = { '1': 'Останні 24 год', '7': 'Останні 7 діб', '30': 'Останні 30 діб', '0': 'За весь час' };
  let period = '7';
  let charts = [];

  function root() { return document.getElementById('view-analytics'); }

  function fmtNum(x, digits) { return x === null ? '—' : x.toFixed(digits).replace('.', ','); }

  function render() {
    const since = period === '0' ? 0 : Date.now() - Number(period) * 86400000;
    const k = SC.analytics.compute(SC.store.get(), since);
    charts.forEach((c) => c.destroy());
    charts = [];
    root().innerHTML = `
      <div class="toolbar">
        <select data-period>${Object.entries(PERIODS).map(([v, t]) => `<option value="${v}" ${v === period ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <span class="spacer"></span>
        <button class="btn ghost" data-csv>Експорт KPI у CSV</button>
      </div>
      <div class="kpis">
        <div class="kpi"><span>${k.total}</span>інцидентів за період</div>
        <div class="kpi warn"><span>${k.active}</span>активних</div>
        <div class="kpi bad"><span>${k.p1Active}</span>активних P1</div>
        <div class="kpi"><span>${fmtNum(k.avgAssignMin, 1)} хв</span>середній час до призначення (ціль ≤ 3)</div>
        <div class="kpi ok"><span>${k.slaPct === null ? '—' : k.slaPct + ' %'}</span>призначено в межах нормативу</div>
        <div class="kpi"><span>${k.closed} / ${k.rejected}</span>закрито / відхилено</div>
      </div>
      ${k.total ? `<div class="charts">
        <div class="chart-box"><h4>За категоріями</h4><canvas id="ch-cat"></canvas></div>
        <div class="chart-box"><h4>За районами</h4><canvas id="ch-dist"></canvas></div>
        <div class="chart-box wide"><h4>За годинами доби</h4><canvas id="ch-hour"></canvas></div>
      </div>` : '<div class="empty">Немає даних за обраний період</div>'}`;
    if (!k.total) return;
    if (typeof Chart === 'undefined') {
      root().querySelector('.charts').innerHTML = '<div class="empty">Бібліотека графіків (Chart.js) не завантажилась</div>';
      return;
    }
    Chart.defaults.color = '#c9d1d9';
    Chart.defaults.borderColor = 'rgba(240,246,252,0.1)';
    const opts = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } };
    // BUG-07: короткі підписи на осі, повна назва категорії — у підказці
    const short = (s) => (s.length > 14 ? s.slice(0, 13) + '…' : s);
    charts.push(new Chart(document.getElementById('ch-cat'), { type: 'bar',
      data: { labels: k.byCategory.map((x) => x.label), datasets: [{ data: k.byCategory.map((x) => x.value), backgroundColor: '#2f81f7' }] },
      options: { ...opts,
        scales: { ...opts.scales, x: { ticks: { autoSkip: false, maxRotation: 0, font: { size: 11 },
          callback(v) { return short(this.getLabelForValue(v)); } } } } } }));
    charts.push(new Chart(document.getElementById('ch-dist'), { type: 'bar',
      data: { labels: k.byDistrict.map((x) => x.label), datasets: [{ data: k.byDistrict.map((x) => x.value), backgroundColor: '#3fb950' }] },
      options: { ...opts, indexAxis: 'y', scales: { x: { beginAtZero: true, ticks: { precision: 0 } } } } }));
    charts.push(new Chart(document.getElementById('ch-hour'), { type: 'line',
      data: { labels: k.byHour.map((_, h) => `${String(h).padStart(2, '0')}:00`), datasets: [{ data: k.byHour, borderColor: '#f0883e', backgroundColor: 'rgba(240,136,62,0.2)', fill: true, tension: 0.3 }] },
      options: opts }));
    root().querySelector('[data-csv]').addEventListener('click', () => {
      const rows = [['Показник', 'Значення'], ['Період', PERIODS[period]], ['Інцидентів', k.total], ['Активних', k.active],
        ['Середній час до призначення, хв', fmtNum(k.avgAssignMin, 1)], ['% у межах нормативу', k.slaPct],
        ...k.byCategory.map((x) => ['Категорія: ' + x.label, x.value]), ...k.byDistrict.map((x) => ['Район: ' + x.label, x.value])];
      U.downloadCsv(`kpi_${new Date().toISOString().slice(0, 10)}.csv`, rows);
      SC.audit.log('EXPORT', 'analytics', '', `Експорт KPI (${PERIODS[period]})`);
    });
  }

  let bound = false;
  function show() {
    if (!bound) {
      root().addEventListener('change', (e) => { if (e.target.dataset.period !== undefined) { period = e.target.value; render(); } });
      bound = true;
    }
    render();
  }

  SC.views.analytics = { show, refresh: render };
})(window.SC);
