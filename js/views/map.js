/**
 * SafeCity Hub — вкладка «Карта» (Leaflet + OpenStreetMap; FR-02, FR-03, UC-01, UC-05).
 * Ліва панель: зведення, фільтри, список активних подій або пристроїв; праворуч — карта з рядком шарів і легендою.
 * Автор модуля: Єркін Ілля.
 */
window.SC = window.SC || {};
SC.views = SC.views || {};
(function (SC) {
  'use strict';

  const U = SC.util;
  const CENTER = [50.4501, 30.5234];
  const DEV_ORDER = { offline: 0, fault: 1, maintenance: 2, online: 3 };
  const filters = { q: '', priority: '', categoryId: '' };
  let mode = 'incidents';            // що показує список у панелі: incidents | devices
  let map = null;
  let layers = null;
  const markers = {};
  const devMarkers = {};

  function init() {
    if (map) return;
    if (typeof L === 'undefined') {
      document.getElementById('map').innerHTML =
        '<div class="map-fallback">Бібліотека карти (Leaflet) не завантажилась. Перевірте підключення до Інтернету.</div>';
      return;
    }
    map = L.map('map', { zoomControl: true }).setView(CENTER, 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; учасники OpenStreetMap'
    }).addTo(map);
    layers = {
      districts: L.layerGroup().addTo(map),
      incidents: L.layerGroup().addTo(map),
      cameras: L.layerGroup().addTo(map),
      sensors: L.layerGroup().addTo(map)
    };
    map.on('click', (e) => {
      if (!SC.auth.can('incident.create')) {
        SC.ui.toast('Ваша роль не може створювати інциденти', 'warning');
        return;
      }
      stopPick();
      SC.views.incidents.openCreate(e.latlng.lat, e.latlng.lng);
    });
    // BUG-05: кнопка «Новий інцидент» не ставить точку в центр міста — користувач вказує місце на карті
    document.getElementById('new-incident-btn').addEventListener('click', startPick);
  }

  /** Режим вибору місця події: підказка над картою, курсор-приціл; Esc — скасувати. */
  function startPick() {
    if (!map) return;
    document.getElementById('map').classList.add('picking');
    let banner = document.getElementById('pick-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'pick-banner';
      banner.className = 'pick-banner';
      banner.textContent = 'Клікніть на карті місце події · Esc — скасувати';
      document.querySelector('.map-main').appendChild(banner);
    }
    banner.classList.remove('hidden');
  }

  function stopPick() {
    const m = document.getElementById('map');
    if (m) m.classList.remove('picking');
    const banner = document.getElementById('pick-banner');
    if (banner) banner.classList.add('hidden');
  }

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') stopPick(); });

  function popupHtml(i) {
    const cat = SC.store.byId('categories', i.categoryId);
    const dist = SC.store.byId('districts', i.districtId);
    return `<div class="popup">
      <div><span class="mono">${U.esc(i.id)}</span> ${SC.ui.prioBadge(i.priority)} ${SC.ui.statusBadge(i.status)} ${i.auto ? '<span class="badge auto">АВТО</span>' : ''}</div>
      <div class="popup-cat">${U.esc(cat.name)}</div>
      <div>${U.esc(i.description)}</div>
      <div class="muted">${U.esc(i.address || '—')} · ${U.esc(dist.name)}</div>
      <div class="mono muted">${U.fmt(i.createdAt)} · ${U.ago(i.createdAt)}</div>
      <div><button class="btn primary sm" data-open="${U.esc(i.id)}">Відкрити картку</button></div></div>`;
  }

  /** Інциденти, що відповідають фільтрам панелі (для списку — лише активні). */
  function filtered(activeOnly) {
    return SC.incidents.list(Object.assign({ activeOnly }, filters))
      .filter((i) => activeOnly || U.ACTIVE.includes(i.status) || i.status === 'RESOLVED');
  }

  /** Перемальовує панель і шари карти. */
  function refresh() {
    renderSummary();
    renderPanel();
    if (!map) return;
    const st = SC.store.get();
    Object.values(layers).forEach((l) => l.clearLayers());
    Object.keys(markers).forEach((k) => delete markers[k]);
    Object.keys(devMarkers).forEach((k) => delete devMarkers[k]);

    st.districts.forEach((d) => {
      L.circle([d.lat, d.lng], { radius: d.radius, color: '#6b7785', weight: 1, opacity: 0.6, fillOpacity: 0.03, dashArray: '3 4', interactive: false })
        .addTo(layers.districts);
      L.marker([d.lat, d.lng], { interactive: false, icon: L.divIcon({ className: 'district-label', html: U.esc(d.name), iconSize: [120, 16], iconAnchor: [60, 8] }) })
        .addTo(layers.districts);
    });

    filtered(false).forEach((i) => {
      const cls = `inc-marker p${i.priority}${i.status === 'NEW' ? ' new' : ''}${i.status === 'RESOLVED' ? ' resolved' : ''}`;
      const icon = L.divIcon({ className: '', iconSize: [16, 16], iconAnchor: [8, 8], html: `<div class="${cls}">${i.auto ? 'A' : ''}</div>` });
      const m = L.marker([i.lat, i.lng], { icon, zIndexOffset: 1000 - i.priority * 100 }).addTo(layers.incidents);
      m.bindPopup(() => popupHtml(i));
      markers[i.id] = m;
    });

    st.devices.forEach((d) => {
      const icon = L.divIcon({ className: '', iconSize: [14, 14], iconAnchor: [7, 7],
        html: `<div class="dev-marker ${d.type} ${d.status}">${d.type === 'camera' ? 'К' : 'С'}</div>` });
      devMarkers[d.id] = L.marker([d.lat, d.lng], { icon }).addTo(d.type === 'camera' ? layers.cameras : layers.sensors)
        .bindTooltip(`${U.esc(d.id)} · ${U.esc(d.name)} — ${U.esc(SC.devices.STATUS[d.status])}`);
    });
  }

  /** Зведення в панелі: активні, P1, нові без призначення, збої пристроїв. */
  function renderSummary() {
    const box = document.getElementById('map-summary');
    if (!box) return;
    const inc = SC.store.get().incidents.filter((i) => U.ACTIVE.includes(i.status));
    const p1 = inc.filter((i) => i.priority === 1).length;
    const nw = inc.filter((i) => i.status === 'NEW').length;
    const dev = SC.devices.problemCount();
    box.innerHTML = `
      <div title="Активні інциденти"><b>${inc.length}</b>активні</div>
      <div class="${p1 ? 'crit' : ''}" title="Активні інциденти P1"><b>${p1}</b>P1</div>
      <div class="${nw ? 'warn' : ''}" title="Очікують призначення підрозділу"><b>${nw}</b>без призн.</div>
      <div class="${dev ? 'crit' : ''}" title="Пристрої без зв'язку або несправні"><b>${dev}</b>збої пристр.</div>`;
  }

  function renderPanel() {
    const st = SC.store.get();
    document.getElementById('new-incident-btn').classList.toggle('hidden', !SC.auth.can('incident.create'));
    const fBox = document.getElementById('map-filters');
    if (!fBox.dataset.ready) {          // фільтри малюємо один раз, щоб не втрачати фокус у полі пошуку
      fBox.innerHTML = `
        <input type="search" data-mf="q" placeholder="Пошук: номер, опис, адреса">
        <select data-mf="priority"><option value="">Усі пріоритети</option>${[1, 2, 3, 4].map((p) => `<option value="${p}">P${p} · ${U.PRIORITY[p]}</option>`).join('')}</select>
        <select data-mf="categoryId">${SC.ui.options(st.categories, 'id', 'name', '', 'Усі категорії')}</select>`;
      fBox.dataset.ready = '1';
    }
    fBox.classList.toggle('hidden', mode !== 'incidents');
    const items = filtered(true);
    document.getElementById('map-seg').innerHTML = `
      <button data-mode="incidents" class="${mode === 'incidents' ? 'on' : ''}">Активні події<b>${items.length}</b></button>
      <button data-mode="devices" class="${mode === 'devices' ? 'on' : ''}">Пристрої<b>${st.devices.length}</b></button>`;
    document.getElementById('map-feed').innerHTML = mode === 'incidents' ? incidentRows(items) : deviceRows(st.devices);
  }

  function incidentRows(items) {
    if (!items.length) return '<div class="empty">Активних подій за фільтром немає</div>';
    return items.map((i) => {
      const cat = SC.store.byId('categories', i.categoryId);
      return `<div class="li p${i.priority}" data-id="${U.esc(i.id)}">
        <div class="li-top">${SC.ui.prioBadge(i.priority)}<b>${U.esc(cat.name)}</b>${i.auto ? '<span class="badge auto">АВТО</span>' : ''}
          <span class="end mono">${U.esc(i.id)}</span></div>
        <div class="li-bot">${SC.ui.statusBadge(i.status)}<span class="li-desc">${U.esc(i.description)}</span>
          <span class="end mono">${U.ago(i.createdAt)}</span></div>
      </div>`;
    }).join('');
  }

  function deviceRows(devices) {
    return devices.slice().sort((a, b) => DEV_ORDER[a.status] - DEV_ORDER[b.status] || a.id.localeCompare(b.id)).map((d) => `
      <div class="li" data-dev="${U.esc(d.id)}">
        <div class="li-top"><span class="dot ${d.status}"></span><span class="mono">${U.esc(d.id)}</span><span class="li-desc">${U.esc(d.name)}</span></div>
        <div class="li-bot"><span>${U.esc(SC.devices.STATUS[d.status])}</span><span class="end mono">${U.ago(d.lastSeen)}</span></div>
      </div>`).join('');
  }

  /** Центрує карту на інциденті та відкриває його popup. */
  function focus(id) {
    const i = SC.store.byId('incidents', id);
    if (!map || !i) return;
    map.setView([i.lat, i.lng], 15);
    if (markers[id]) markers[id].openPopup();
  }

  function focusDevice(id) {
    const d = SC.store.byId('devices', id);
    if (!map || !d) return;
    map.setView([d.lat, d.lng], 15);
    if (devMarkers[id]) devMarkers[id].openTooltip();
  }

  function show() {
    init();
    refresh();
    if (map) setTimeout(() => map.invalidateSize(), 50);
  }

  document.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open]');
    if (open) { SC.app.go('incidents'); SC.views.incidents.select(open.dataset.open); return; }
    const seg = e.target.closest('#map-seg [data-mode]');
    if (seg) { mode = seg.dataset.mode; renderPanel(); return; }
    const li = e.target.closest('#map-feed .li');
    if (li) { if (li.dataset.id) focus(li.dataset.id); else focusDevice(li.dataset.dev); }
  });
  document.addEventListener('input', (e) => {
    const f = e.target.dataset.mf;
    if (f) { filters[f] = e.target.value; refresh(); }
  });
  document.addEventListener('change', (e) => {
    const l = e.target.dataset.layer;
    if (!l || !map) return;
    if (e.target.checked) layers[l].addTo(map); else map.removeLayer(layers[l]);
  });

  SC.views.map = { show, refresh, focus, startPick, renderSummary };
})(window.SC);
