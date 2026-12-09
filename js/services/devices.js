/**
 * SafeCity Hub — DeviceService: реєстр камер і сенсорів, симуляція тривог (UC-02, UC-05; FR-11…FR-13).
 * Автор модуля: Рак Ілля.
 */
window.SC = window.SC || {};
(function (SC) {
  'use strict';

  const STATUS = { online: 'На зв\'язку', offline: 'Немає зв\'язку', fault: 'Несправний', maintenance: 'Обслуговування' };
  const OFFLINE_AFTER_MIN = 15;

  /**
   * Список пристроїв з фільтрами.
   * @param {object} [f] {type, status, districtId}
   */
  function list(f) {
    const flt = f || {};
    return SC.store.get().devices.filter((d) =>
      (!flt.type || d.type === flt.type) &&
      (!flt.status || d.status === flt.status) &&
      (!flt.districtId || d.districtId === flt.districtId));
  }

  /** Кількість пристроїв, що потребують уваги (offline / fault), FR-13. */
  function problemCount() {
    return SC.store.get().devices.filter((d) => d.status === 'offline' || d.status === 'fault').length;
  }

  /**
   * «Серцебиття»: пристрої online оновлюють lastSeen; online без зв'язку > 15 хв стають offline.
   * У прототипі імітує надходження heartbeat-повідомлень від обладнання.
   */
  function heartbeat(now) {
    const t = now || Date.now();
    let changed = 0;
    SC.store.get().devices.forEach((d) => {
      if (d.status === 'online') {
        if (d.silent) {
          if ((t - Date.parse(d.lastSeen)) / 60000 > OFFLINE_AFTER_MIN) { d.status = 'offline'; changed++; }
        } else {
          d.lastSeen = new Date(t).toISOString();
        }
      }
    });
    SC.store.save();
    return changed;
  }

  /**
   * Змінює статус пристрою (адміністратор).
   * @param {string} id пристрій
   * @param {string} status новий статус
   */
  function setStatus(id, status) {
    SC.auth.assert('device.edit');
    const d = SC.store.byId('devices', id);
    if (!d) throw new Error('Пристрій не знайдено');
    if (!STATUS[status]) throw new Error('Некоректний статус');
    const old = d.status;
    d.status = status;
    d.silent = false;
    if (status === 'online') d.lastSeen = new Date().toISOString();
    SC.audit.log('DEVICE_STATUS', 'device', d.id, `${STATUS[old]} → ${STATUS[status]}`);
    return d;
  }

  /**
   * Симулює тривогу сенсора та створює (або доповнює) інцидент (UC-02, FR-12).
   * @param {string} id сенсор
   * @param {number} [value] виміряне значення
   * @returns {{alert: object, incident: object, merged: boolean}}
   */
  function simulateAlert(id, value) {
    SC.auth.assert('device.simulate');
    const st = SC.store.get();
    const d = SC.store.byId('devices', id);
    if (!d) throw new Error('Пристрій не знайдено');
    if (d.type !== 'sensor') throw new Error('Тривогу можна симулювати лише для сенсора');
    if (d.status !== 'online') throw new Error('Сенсор не на зв\'язку — тривога не може надійти');
    const now = new Date().toISOString();
    const alert = { id: SC.store.nextId('ALR'), deviceId: d.id, alertType: d.subtype,
      value: value !== undefined ? value : defaultValue(d.subtype), createdAt: now, incidentId: null };
    st.alerts.push(alert);
    d.lastSeen = now;
    // 3а: якщо по цьому сенсору вже є активний інцидент — тривога приєднується до нього
    let incident = st.incidents.find((i) => i.deviceId === d.id && SC.util.ACTIVE.includes(i.status));
    const merged = !!incident;
    if (!incident) {
      incident = SC.incidents.create({
        categoryId: SC.seed.SENSOR_CATEGORY[d.subtype],
        description: `Автоматична тривога: ${d.name}. Показник: ${alert.value}`,
        lat: d.lat, lng: d.lng, address: `Поблизу пристрою ${d.id}`,
        source: 'Сенсор', deviceId: d.id, auto: true
      }, { system: true });
    }
    alert.incidentId = incident.id;
    SC.audit.log('SENSOR_ALERT', 'device', d.id, `Тривога ${alert.id} → ${incident.id}${merged ? ' (приєднано)' : ''}`);
    return { alert, incident, merged };
  }

  /**
   * Симулює втрату зв'язку з пристроєм: heartbeat перестає надходити,
   * і при наступній перевірці пристрій стає offline (FR-13).
   * @param {string} id пристрій
   */
  function simulateLinkLoss(id) {
    SC.auth.assert('device.simulate');
    const d = SC.store.byId('devices', id);
    if (!d) throw new Error('Пристрій не знайдено');
    if (d.status !== 'online') throw new Error('Пристрій уже не на зв\'язку');
    d.silent = true;
    d.lastSeen = new Date(Date.now() - (OFFLINE_AFTER_MIN + 1) * 60000).toISOString();
    SC.audit.log('DEVICE_STATUS', 'device', d.id, 'Симуляція втрати зв\'язку');
    return heartbeat();
  }

  function defaultValue(subtype) {
    return { smoke: 'задимлення 0,32 дБ/м', gas: 'CH₄ 18 % НКМП', water: 'рівень 41 см', noise: '86 дБ' }[subtype] || '—';
  }

  SC.devices = { STATUS, OFFLINE_AFTER_MIN, list, problemCount, heartbeat, setStatus, simulateAlert, simulateLinkLoss };
})(window.SC);
