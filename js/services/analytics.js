/**
 * SafeCity Hub — AnalyticsService: розрахунок KPI та агрегатів (UC-06; FR-14, FR-15).
 * Чиста функція без доступу до DOM — легко тестується.
 * Автор модуля: Рак Ілля.
 */
window.SC = window.SC || {};
(function (SC) {
  'use strict';

  /**
   * Розраховує KPI за період.
   * @param {object} state стан сховища
   * @param {number} sinceMs початок періоду (мс), 0 — за весь час
   * @returns {object} KPI та агрегати
   */
  function compute(state, sinceMs) {
    const inc = state.incidents.filter((i) => Date.parse(i.createdAt) >= (sinceMs || 0));
    const firstAssign = {};
    state.assignments.forEach((a) => {
      const t = Date.parse(a.assignedAt);
      if (!firstAssign[a.incidentId] || t < firstAssign[a.incidentId]) firstAssign[a.incidentId] = t;
    });
    const cat = Object.fromEntries(state.categories.map((c) => [c.id, c]));
    const assignTimes = [];
    let inSla = 0;
    inc.forEach((i) => {
      if (firstAssign[i.id]) {
        const m = (firstAssign[i.id] - Date.parse(i.createdAt)) / 60000;
        assignTimes.push(m);
        if (m <= cat[i.categoryId].slaMinutes) inSla++;
      }
    });
    const avg = assignTimes.length ? assignTimes.reduce((s, x) => s + x, 0) / assignTimes.length : null;
    const count = (keyFn, keys) => {
      const m = Object.fromEntries(keys.map((k) => [k, 0]));
      inc.forEach((i) => { const k = keyFn(i); if (k in m) m[k]++; });
      return m;
    };
    const byCat = count((i) => i.categoryId, state.categories.map((c) => c.id));
    const byDist = count((i) => i.districtId, state.districts.map((d) => d.id));
    const byHour = new Array(24).fill(0);
    inc.forEach((i) => { byHour[new Date(i.createdAt).getHours()]++; });
    return {
      total: inc.length,
      active: inc.filter((i) => SC.util.ACTIVE.includes(i.status)).length,
      closed: inc.filter((i) => i.status === 'CLOSED').length,
      rejected: inc.filter((i) => i.status === 'REJECTED').length,
      p1Active: inc.filter((i) => i.priority === 1 && SC.util.ACTIVE.includes(i.status)).length,
      avgAssignMin: avg,
      slaPct: assignTimes.length ? Math.round((inSla / assignTimes.length) * 100) : null,
      byCategory: state.categories.map((c) => ({ label: c.name, value: byCat[c.id] })),
      byDistrict: state.districts.map((d) => ({ label: d.name, value: byDist[d.id] })),
      byHour
    };
  }

  SC.analytics = { compute };
})(window.SC);
