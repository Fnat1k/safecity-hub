/**
 * SafeCity Hub — вкладка «Пристрої»: реєстр камер і сенсорів, симуляція тривог (FR-11…FR-13; UC-02, UC-05).
 * Автор модуля: Рак Ілля.
 */
window.SC = window.SC || {};
SC.views = SC.views || {};
(function (SC) {
  'use strict';

  const U = SC.util;
  const filters = { type: '', status: '', districtId: '' };
  const TYPE = { camera: 'Камера', sensor: 'Сенсор' };

  function root() { return document.getElementById('view-devices'); }

  function render() {
    const st = SC.store.get();
    const items = SC.devices.list(filters);
    const isAdmin = SC.auth.can('device.edit');
    const canSim = SC.auth.can('device.simulate');
    const cnt = (s) => st.devices.filter((d) => d.status === s).length;
    root().innerHTML = `
      <div class="metrics">
        <div class="metric"><b>${st.devices.length}</b>усього пристроїв</div>
        <div class="metric ok"><b>${cnt('online')}</b>на зв'язку</div>
        <div class="metric ${cnt('offline') ? 'crit' : ''}"><b>${cnt('offline')}</b>немає зв'язку</div>
        <div class="metric ${cnt('fault') ? 'crit' : ''}"><b>${cnt('fault')}</b>несправні</div>
        <div class="metric"><b>${cnt('maintenance')}</b>на обслуговуванні</div>
      </div>
      <div class="toolbar">
        <select data-f="type"><option value="">Усі типи</option><option value="camera" ${filters.type === 'camera' ? 'selected' : ''}>Камери</option><option value="sensor" ${filters.type === 'sensor' ? 'selected' : ''}>Сенсори</option></select>
        <select data-f="status"><option value="">Усі статуси</option>${Object.entries(SC.devices.STATUS).map(([k, v]) => `<option value="${k}" ${filters.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <select data-f="districtId">${SC.ui.options(st.districts, 'id', 'name', filters.districtId, 'Усі райони')}</select>
        <span class="count">знайдено: <span class="mono">${items.length}</span></span>
      </div>
      <table class="table"><thead><tr><th>ID</th><th>Тип</th><th>Назва</th><th>Район</th><th>Статус</th><th class="num">Останній зв'язок</th><th class="num">Дії</th></tr></thead><tbody>
      ${items.map((d) => `<tr>
        <td class="mono">${U.esc(d.id)}</td><td>${TYPE[d.type]} <span class="muted">· ${d.type === 'sensor' ? U.esc(SC.seed.SENSOR_LABEL[d.subtype]) : U.esc(d.subtype)}</span></td>
        <td>${U.esc(d.name)}</td><td>${U.esc(SC.store.byId('districts', d.districtId).name)}</td>
        <td class="mono"><span class="dot ${d.status}"></span>${U.esc(SC.devices.STATUS[d.status])}</td>
        <td class="mono num" title="${U.fmt(d.lastSeen)}">${U.ago(d.lastSeen)}</td>
        <td><div class="row-actions">
          ${canSim && d.type === 'sensor' && d.status === 'online' ? `<button class="btn danger sm" data-alert="${d.id}">Симулювати тривогу</button>` : ''}
          ${canSim && d.status === 'online' ? `<button class="btn sm" data-loss="${d.id}">Втрата зв'язку</button>` : ''}
          ${isAdmin ? `<select class="sm" data-setstatus="${d.id}">${Object.entries(SC.devices.STATUS).map(([k, v]) => `<option value="${k}" ${d.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>` : ''}
        </div></td></tr>`).join('')}
      </tbody></table>`;
  }

  function bind() {
    const r = root();
    r.addEventListener('change', (e) => {
      if (e.target.dataset.f) { filters[e.target.dataset.f] = e.target.value; render(); return; }
      if (e.target.dataset.setstatus) {
        try {
          SC.devices.setStatus(e.target.dataset.setstatus, e.target.value);
          SC.ui.toast('Статус пристрою змінено', 'success');
          SC.app.refresh();
        } catch (err) { SC.ui.toast(err.message, 'error'); }
      }
    });
    r.addEventListener('click', (e) => {
      const a = e.target.closest('[data-alert]');
      const l = e.target.closest('[data-loss]');
      try {
        if (a) {
          const res = SC.devices.simulateAlert(a.dataset.alert);
          SC.ui.toast(res.merged
            ? `Тривогу ${res.alert.id} приєднано до активного інциденту ${res.incident.id}`
            : `ТРИВОГА! Створено автоінцидент ${res.incident.id} (P${res.incident.priority})`, res.merged ? 'info' : 'warning');
          SC.app.refresh();
        } else if (l) {
          SC.devices.simulateLinkLoss(l.dataset.loss);
          SC.ui.toast(`Пристрій ${l.dataset.loss} не виходить на зв'язок > ${SC.devices.OFFLINE_AFTER_MIN} хв — позначено offline`, 'warning');
          SC.app.refresh();
        }
      } catch (err) { SC.ui.toast(err.message, 'error'); }
    });
  }

  let bound = false;
  function show() {
    if (!bound) { bind(); bound = true; }
    render();
  }

  SC.views.devices = { show, refresh: render };
})(window.SC);
