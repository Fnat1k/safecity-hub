/**
 * SafeCity Hub — вкладка «Карта» (Leaflet + OpenStreetMap; FR-02, FR-03, UC-01, UC-05).
 * Автор модуля: Єркін Ілля.
 */
window.SC = window.SC || {};
SC.views = SC.views || {};
(function (SC) {
  'use strict';

  const U = SC.util;
  const CENTER = [50.4501, 30.5234];
  let map = null;
  let layers = null;
  const markers = {};

  function init() {
    if (map) return;
    if (typeof L === 'undefined') {
      document.getElementById('map').innerHTML =
        '<div class="map-fallback">Бібліотека карти (Leaflet) не завантажилась. Перевірте підключення до Інтернету.</div>';
      return;
    }
    map = L.map('map', { zoomControl: true, preferCanvas: false }).setView(CENTER, 11);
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
    L.control.layers(null, {
      'Райони': layers.districts, 'Інциденти': layers.incidents,
      'Камери': layers.cameras, 'Сенсори': layers.sensors
    }, { collapsed: false }).addTo(map);
    map.on('click', (e) => {
      if (!SC.auth.can('incident.create')) {
        SC.ui.toast('Ваша роль не може створювати інциденти', 'warning');
        return;
      }
      stopPick();
      SC.views.incidents.openCreate(e.latlng.lat, e.latlng.lng);
    });
    // BUG-05: кнопка «+ Новий» більше не ставить точку в центр міста — користувач вказує місце на карті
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
      document.getElementById('view-map').appendChild(banner);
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
      <div><b>${U.esc(i.id)}</b> ${SC.ui.prioBadge(i.priority)} ${SC.ui.statusBadge(i.status)} ${i.auto ? '<span class="badge auto">АВТО</span>' : ''}</div>
      <div class="popup-cat">${U.esc(cat.name)}</div>
      <div>${U.esc(i.description)}</div>
      <div class="muted">${U.esc(i.address)} · ${U.esc(dist.name)}</div>
      <div class="muted">${U.fmt(i.createdAt)} (${U.ago(i.createdAt)})</div>
      <button class="btn primary sm" data-open="${U.esc(i.id)}">Відкрити картку</button></div>`;
  }

  /** Перемальовує всі шари карти та бокову стрічку. */
  function refresh() {
    renderFeed();
    if (!map) return;
    const st = SC.store.get();
    Object.values(layers).forEach((l) => l.clearLayers());
    Object.keys(markers).forEach((k) => delete markers[k]);

    st.districts.forEach((d) => {
      L.circle([d.lat, d.lng], { radius: d.radius, color: '#58a6ff', weight: 1, opacity: 0.5, fillOpacity: 0.04, dashArray: '4 4', interactive: false })
        .addTo(layers.districts);
      L.marker([d.lat, d.lng], { interactive: false, icon: L.divIcon({ className: 'district-label', html: U.esc(d.name), iconSize: [120, 16], iconAnchor: [60, 8] }) })
        .addTo(layers.districts);
    });

    st.incidents.filter((i) => U.ACTIVE.includes(i.status) || i.status === 'RESOLVED').forEach((i) => {
      const icon = L.divIcon({
        className: '', iconSize: [22, 22], iconAnchor: [11, 11],
        html: `<div class="inc-marker p${i.priority} ${i.status === 'NEW' ? 'pulse' : ''} ${i.status === 'RESOLVED' ? 'resolved' : ''}">${i.auto ? 'A' : ''}</div>`
      });
      const m = L.marker([i.lat, i.lng], { icon, zIndexOffset: 1000 - i.priority * 100 }).addTo(layers.incidents);
      m.bindPopup(() => popupHtml(i));
      markers[i.id] = m;
    });

    st.devices.forEach((d) => {
      const icon = L.divIcon({
        className: '', iconSize: [18, 18], iconAnchor: [9, 9],
        html: `<div class="dev-marker ${d.type} ${d.status}">${d.type === 'camera' ? 'К' : 'С'}</div>`
      });
      L.marker([d.lat, d.lng], { icon }).addTo(d.type === 'camera' ? layers.cameras : layers.sensors)
        .bindTooltip(`${U.esc(d.name)} — ${U.esc(SC.devices.STATUS[d.status])}`);
    });
  }

  function renderFeed() {
    const box = document.getElementById('map-feed');
    const items = SC.incidents.list({ activeOnly: true });
    document.getElementById('new-incident-btn').classList.toggle('hidden', !SC.auth.can('incident.create'));
    box.innerHTML = items.length ? items.map((i) => {
      const cat = SC.store.byId('categories', i.categoryId);
      return `<div class="feed-item p${i.priority}" data-id="${U.esc(i.id)}">
        <div class="feed-top">${SC.ui.prioBadge(i.priority)} <b>${U.esc(cat.name)}</b> ${i.auto ? '<span class="badge auto">АВТО</span>' : ''}</div>
        <div class="feed-desc">${U.esc(i.description)}</div>
        <div class="feed-meta">${SC.ui.statusBadge(i.status)} <span>${U.esc(i.id)} · ${U.ago(i.createdAt)}</span></div>
      </div>`;
    }).join('') : '<div class="empty">Активних інцидентів немає</div>';
  }

  /** Центрує карту на інциденті та відкриває його popup. */
  function focus(id) {
    const i = SC.store.byId('incidents', id);
    if (!map || !i) return;
    map.setView([i.lat, i.lng], 15);
    if (markers[id]) markers[id].openPopup();
  }

  function show() {
    init();
    refresh();
    if (map) setTimeout(() => map.invalidateSize(), 50);
  }

  document.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open]');
    if (open) { SC.app.go('incidents'); SC.views.incidents.select(open.dataset.open); return; }
    const fi = e.target.closest('#map-feed .feed-item');
    if (fi) focus(fi.dataset.id);
  });

  SC.views.map = { show, refresh, focus, startPick };
})(window.SC);
