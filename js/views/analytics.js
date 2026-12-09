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
        <button class="btn" data-csv>Експорт KPI у CSV</button>
      </div>
      <div class="metrics">
        <div class="metric"><b>${k.total}</b>інцидентів за період</div>
        <div class="metric"><b>${k.active}</b>активних</div>
        <div class="metric ${k.p1Active ? 'crit' : ''}"><b>${k.p1Active}</b>активних P1</div>
        <div class="metric ${k.avgAssignMin !== null && k.avgAssignMin > 3 ? 'warn' : 'ok'}"><b>${fmtNum(k.avgAssignMin, 1)} хв</b>до призначення <span class="t">· ціль ≤ 3</span></div>
        <div class="metric ${k.slaPct === null ? '' : k.slaPct >= 90 ? 'ok' : 'warn'}"><b>${k.slaPct === null ? '—' : k.slaPct + ' %'}</b>у межах нормативу <span class="t">· ціль ≥ 90</span></div>
        <div class="metric"><b>${k.closed} / ${k.rejected}</b>закрито / відхилено</div>
      </div>
      ${k.total ? `<div class="charts">
        <div class="chart-box"><div class="sect-title">За категоріями</div><canvas id="ch-cat"></canvas></div>
        <div class="chart-box"><div class="sect-title">За районами</div><canvas id="ch-dist"></canvas></div>
        <div class="chart-box wide"><div class="sect-title">За годинами доби</div><canvas id="ch-hour"></canvas></div>
      </div>` : '<div class="empty">Немає даних за обраний період</div>'}`;
    if (!k.total) return;
    if (typeof Chart === 'undefined') {
      root().querySelector('.charts').innerHTML = '<div class="empty">Бібліотека графіків (Chart.js) не завантажилась</div>';
      return;
    }
    Chart.defaults.color = '#c3ccd6';
    Chart.defaults.borderColor = '#2b3440';
    Chart.defaults.font.family = '"Inter", "Segoe UI", system-ui, sans-serif';
    Chart.defaults.font.size = 12;
    // Canvas-текст не отримує ClearType: малюємо з подвійною щільністю, щоб підписи були чіткими й при масштабі 125–150 %.
    Chart.defaults.devicePixelRatio = Math.max(2, Math.ceil(window.devicePixelRatio || 1));
    Chart.defaults.animation = false;
    const opts = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } };
    // BUG-07: горизонтальні смуги — повні назви категорій читаються без нахилу; дуже довгі скорочуються, повна назва в підказці
    const short = (s) => (s.length > 28 ? s.slice(0, 27) + '…' : s);
    charts.push(new Chart(document.getElementById('ch-cat'), { type: 'bar',
      data: { labels: k.byCategory.map((x) => x.label), datasets: [{ data: k.byCategory.map((x) => x.value), backgroundColor: '#6b7785', maxBarThickness: 14 }] },
      options: { ...opts, indexAxis: 'y',
        scales: { x: { beginAtZero: true, ticks: { precision: 0 } },
          y: { ticks: { autoSkip: false, callback(v) { return short(this.getLabelForValue(v)); } } } } } }));
    charts.push(new Chart(document.getElementById('ch-dist'), { type: 'bar',
      data: { labels: k.byDistrict.map((x) => x.label), datasets: [{ data: k.byDistrict.map((x) => x.value), backgroundColor: '#6b7785', maxBarThickness: 14 }] },
      options: { ...opts, indexAxis: 'y', scales: { x: { beginAtZero: true, ticks: { precision: 0 } } } } }));
    charts.push(new Chart(document.getElementById('ch-hour'), { type: 'line',
      data: { labels: k.byHour.map((_, h) => `${String(h).padStart(2, '0')}:00`), datasets: [{ data: k.byHour, borderColor: '#9aa7b6', borderWidth: 1.5, pointRadius: 2, pointBackgroundColor: '#9aa7b6', fill: false, tension: 0 }] },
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
