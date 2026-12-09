/**
 * SafeCity Hub — початкові демонстраційні дані (seed).
 * Усі дані вигадані й не містять персональних даних реальних осіб (NFR-12).
 * Дані формуються відносно поточного часу, тож демо завжди виглядає «живим».
 * Автор модуля: Рак Ілля.
 */
window.SC = window.SC || {};
(function (SC) {
  'use strict';

  const SCHEMA = 1;

  const DISTRICTS = [
    { id: 'D01', name: 'Шевченківський', lat: 50.4547, lng: 30.4900, radius: 2600 },
    { id: 'D02', name: 'Печерський', lat: 50.4280, lng: 30.5450, radius: 2400 },
    { id: 'D03', name: 'Подільський', lat: 50.4800, lng: 30.4700, radius: 2500 },
    { id: 'D04', name: 'Оболонський', lat: 50.5100, lng: 30.4950, radius: 2800 },
    { id: 'D05', name: 'Деснянський', lat: 50.5150, lng: 30.6100, radius: 2900 },
    { id: 'D06', name: 'Дніпровський', lat: 50.4550, lng: 30.6100, radius: 2700 },
    { id: 'D07', name: 'Дарницький', lat: 50.4050, lng: 30.6400, radius: 3000 },
    { id: 'D08', name: 'Голосіївський', lat: 50.3800, lng: 30.5050, radius: 3000 },
    { id: 'D09', name: "Солом'янський", lat: 50.4300, lng: 30.4400, radius: 2700 },
    { id: 'D10', name: 'Святошинський', lat: 50.4600, lng: 30.3700, radius: 3000 }
  ];

  /** Категорії: пріоритет за замовчуванням і нормативний час до призначення (SLA, хв). */
  const CATEGORIES = [
    { id: 'C01', name: 'Пожежа', defaultPriority: 1, slaMinutes: 3, unitType: 'fire' },
    { id: 'C02', name: 'ДТП з постраждалими', defaultPriority: 1, slaMinutes: 3, unitType: 'police' },
    { id: 'C03', name: 'Медичний виклик', defaultPriority: 1, slaMinutes: 3, unitType: 'ems' },
    { id: 'C04', name: 'Правопорушення', defaultPriority: 2, slaMinutes: 5, unitType: 'police' },
    { id: 'C05', name: 'Витік газу', defaultPriority: 1, slaMinutes: 3, unitType: 'utility' },
    { id: 'C06', name: 'Підтоплення', defaultPriority: 2, slaMinutes: 10, unitType: 'utility' },
    { id: 'C07', name: 'Аварія комунальних мереж', defaultPriority: 3, slaMinutes: 20, unitType: 'utility' },
    { id: 'C08', name: 'Порушення громадського порядку / шум', defaultPriority: 4, slaMinutes: 30, unitType: 'police' }
  ];

  const UNIT_TYPES = { police: 'Поліція', fire: 'ДСНС', ems: 'ЕМД', utility: 'Комунальна служба' };

  const UNITS = [
    ['U01', 'Екіпаж «Сокіл-11»', 'police', 'D01'], ['U02', 'Екіпаж «Сокіл-24»', 'police', 'D04'],
    ['U03', 'Екіпаж «Сокіл-37»', 'police', 'D07'], ['U04', 'Екіпаж «Сокіл-42»', 'police', 'D09'],
    ['U05', 'Пожежно-рятувальна частина №1', 'fire', 'D01'], ['U06', 'Пожежно-рятувальна частина №8', 'fire', 'D05'],
    ['U07', 'Пожежно-рятувальна частина №15', 'fire', 'D08'], ['U08', 'Бригада ЕМД №3', 'ems', 'D02'],
    ['U09', 'Бригада ЕМД №12', 'ems', 'D06'], ['U10', 'Бригада ЕМД №21', 'ems', 'D10'],
    ['U11', 'Аварійна бригада водоканалу №1', 'utility', 'D03'], ['U12', 'Аварійна газова служба №2', 'utility', 'D07']
  ].map(([id, name, type, districtId]) => ({ id, name, type, districtId, status: 'available' }));

  /** Відповідність типу сенсора категорії інциденту (UC-02). */
  const SENSOR_CATEGORY = { smoke: 'C01', gas: 'C05', water: 'C06', noise: 'C08' };
  const SENSOR_LABEL = { smoke: 'Датчик диму', gas: 'Датчик газу', water: 'Датчик рівня води', noise: 'Датчик шуму' };

  const USERS = [
    { id: 'USR-1', login: 'operator1', fullName: 'Олена Коваль', role: 'operator', active: true },
    { id: 'USR-2', login: 'operator2', fullName: 'Дмитро Савчук', role: 'operator', active: true },
    { id: 'USR-3', login: 'supervisor', fullName: 'Андрій Мельник', role: 'supervisor', active: true },
    { id: 'USR-4', login: 'analyst', fullName: 'Марина Шевчук', role: 'analyst', active: true },
    { id: 'USR-5', login: 'admin', fullName: 'Тарас Бондар', role: 'admin', active: true }
  ];

  const DESCRIPTIONS = {
    C01: ['Задимлення на сходовій клітці житлового будинку', 'Горіння сміттєвого контейнера біля під\'їзду', 'Загоряння автомобіля на парковці'],
    C02: ['Зіткнення двох легкових авто, є травмований водій', 'Наїзд на пішохода на нерегульованому переході'],
    C03: ['Людині стало зле на зупинці громадського транспорту', 'Падіння літньої людини, травма ноги'],
    C04: ['Пошкодження вітрини магазину невідомими', 'Крадіжка велосипеда з парковки', 'Бійка біля нічного закладу'],
    C05: ['Запах газу в під\'їзді багатоповерхівки', 'Пошкодження газової труби під час земляних робіт'],
    C06: ['Підтоплення підземного переходу після зливи', 'Вода на проїжджій частині, забиті зливостоки'],
    C07: ['Прорив труби водопостачання, вода б\'є з-під асфальту', 'Відсутнє вуличне освітлення на кварталі', 'Аварія на тепломережі'],
    C08: ['Гучна музика після 22:00', 'Скупчення людей, порушення тиші у дворі']
  };
  const STREETS = ['вул. Хрещатик', 'просп. Перемоги', 'вул. Велика Васильківська', 'просп. Оболонський', 'вул. Сагайдачного',
    'просп. Броварський', 'вул. Здолбунівська', 'вул. Антоновича', 'просп. Лісовий', 'вул. Героїв Севастополя',
    'вул. Січових Стрільців', 'бульв. Лесі Українки', 'вул. Ревуцького', 'просп. Голосіївський', 'вул. Шулявська'];
  const SOURCES = ['Дзвінок 102/112', 'Камера відеоспостереження', 'Патруль', 'Звернення 1551'];

  /** Детермінований генератор псевдовипадкових чисел (mulberry32), щоб демо було відтворюваним. */
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Будує повний початковий стан системи.
   * @param {number} now поточний час, мс
   * @returns {object} стан сховища
   */
  function build(now) {
    const r = rng(25);
    const pick = (arr) => arr[Math.floor(r() * arr.length)];
    const iso = (ms) => new Date(ms).toISOString();
    const MIN = 60000;
    const state = {
      meta: { schema: SCHEMA, seededAt: iso(now), counters: {} },
      districts: DISTRICTS.map((d) => ({ ...d })),
      categories: CATEGORIES.map((c) => ({ ...c })),
      units: UNITS.map((u) => ({ ...u })),
      users: USERS.map((u) => ({ ...u })),
      devices: [], incidents: [], events: [], assignments: [], alerts: [], audit: []
    };
    const next = (p) => {
      state.meta.counters[p] = (state.meta.counters[p] || 0) + 1;
      return `${p}-${String(state.meta.counters[p]).padStart(4, '0')}`;
    };
    const near = (d, k) => ({ lat: d.lat + (r() - 0.5) * k, lng: d.lng + (r() - 0.5) * k * 1.5 });

    // ---- Пристрої: 12 камер і 8 сенсорів ----
    DISTRICTS.forEach((d, i) => {
      const p = near(d, 0.02);
      state.devices.push({ id: `CAM-${String(i + 1).padStart(2, '0')}`, type: 'camera', subtype: i % 3 === 0 ? 'PTZ' : 'Фіксована',
        name: `Камера ${d.name} ${i + 1}`, districtId: d.id, lat: p.lat, lng: p.lng,
        status: i === 3 ? 'offline' : (i === 7 ? 'fault' : 'online'), lastSeen: iso(now - (i === 3 ? 47 : 1) * MIN) });
    });
    [DISTRICTS[1], DISTRICTS[5]].forEach((d, i) => {
      const p = near(d, 0.02);
      state.devices.push({ id: `CAM-${11 + i}`, type: 'camera', subtype: 'Фіксована', name: `Камера ${d.name} ${11 + i}`,
        districtId: d.id, lat: p.lat, lng: p.lng, status: 'online', lastSeen: iso(now - MIN) });
    });
    [['smoke', 0], ['gas', 6], ['water', 2], ['noise', 3], ['smoke', 4], ['water', 7], ['gas', 8], ['noise', 1]].forEach(([t, di], i) => {
      const d = DISTRICTS[di]; const p = near(d, 0.02);
      state.devices.push({ id: `SEN-${String(i + 1).padStart(2, '0')}`, type: 'sensor', subtype: t,
        name: `${SENSOR_LABEL[t]} ${d.name}`, districtId: d.id, lat: p.lat, lng: p.lng,
        status: i === 5 ? 'maintenance' : 'online', lastSeen: iso(now - (i === 5 ? 180 : 2) * MIN) });
    });

    const supervisor = 'USR-3';
    const busy = new Set();
    const freeUnit = (type, districtId) => {
      const list = state.units.filter((u) => u.type === type && !busy.has(u.id));
      return list.find((u) => u.districtId === districtId) || list[0];
    };
    const event = (inc, from, to, userId, ts, comment) => state.events.push(
      { id: next('EV'), incidentId: inc.id, userId, fromStatus: from, toStatus: to, comment: comment || '', ts: iso(ts) });

    /**
     * Створює інцидент разом з історією до вказаного статусу.
     */
    function addIncident(catId, ageMin, finalStatus, opts) {
      const cat = CATEGORIES.find((c) => c.id === catId);
      const d = opts && opts.district ? DISTRICTS.find((x) => x.id === opts.district) : pick(DISTRICTS);
      const p = near(d, 0.03);
      const created = now - ageMin * MIN;
      const inc = {
        id: next('INC'), categoryId: cat.id, districtId: d.id, priority: cat.defaultPriority, status: 'NEW',
        lat: p.lat, lng: p.lng, address: `${pick(STREETS)}, ${1 + Math.floor(r() * 120)}`,
        description: pick(DESCRIPTIONS[cat.id]), source: pick(SOURCES),
        reporter: r() > 0.5 ? `+38067${String(1000000 + Math.floor(r() * 8999999))}` : '',
        createdBy: r() > 0.5 ? 'USR-1' : 'USR-2', createdAt: iso(created), updatedAt: iso(created),
        closedAt: null, deviceId: null, auto: false
      };
      state.incidents.push(inc);
      event(inc, null, 'NEW', inc.createdBy, created, 'Інцидент зареєстровано');
      if (finalStatus === 'NEW') return inc;
      if (finalStatus === 'REJECTED') {
        inc.status = 'REJECTED'; inc.closedAt = iso(created + 4 * MIN);
        event(inc, 'NEW', 'REJECTED', supervisor, created + 4 * MIN, 'Хибний виклик, підтверджено камерою');
        return inc;
      }
      const unit = freeUnit(cat.unitType, d.id);
      if (!unit) return inc;
      const active = ['ASSIGNED', 'IN_PROGRESS'].includes(finalStatus);
      if (active) busy.add(unit.id);
      const tAssign = created + (0.6 + r() * cat.slaMinutes * 1.5) * MIN;
      const tArrive = tAssign + (6 + r() * 14) * MIN;
      const tResolve = tArrive + (10 + r() * 50) * MIN;
      const tClose = tResolve + (3 + r() * 20) * MIN;
      state.assignments.push({ id: next('ASG'), incidentId: inc.id, unitId: unit.id, assignedBy: supervisor,
        assignedAt: iso(tAssign), arrivedAt: finalStatus === 'ASSIGNED' ? null : iso(tArrive),
        releasedAt: active ? null : iso(tResolve) });
      inc.status = 'ASSIGNED'; event(inc, 'NEW', 'ASSIGNED', supervisor, tAssign, `Призначено: ${unit.name}`);
      if (finalStatus === 'ASSIGNED') { unit.status = 'busy'; inc.updatedAt = iso(tAssign); return inc; }
      inc.status = 'IN_PROGRESS'; event(inc, 'ASSIGNED', 'IN_PROGRESS', inc.createdBy, tArrive, 'Підрозділ прибув на місце');
      if (finalStatus === 'IN_PROGRESS') { unit.status = 'busy'; inc.updatedAt = iso(tArrive); return inc; }
      inc.status = 'RESOLVED'; event(inc, 'IN_PROGRESS', 'RESOLVED', inc.createdBy, tResolve, 'Загрозу усунуто');
      if (finalStatus === 'RESOLVED') { inc.updatedAt = iso(tResolve); return inc; }
      inc.status = 'CLOSED'; inc.closedAt = iso(tClose); inc.updatedAt = iso(tClose);
      event(inc, 'RESOLVED', 'CLOSED', supervisor, tClose, 'Перевірено керівником зміни');
      return inc;
    }

    // ---- Історичні інциденти за 7 діб (переважно закриті) ----
    const weights = ['C01', 'C02', 'C03', 'C03', 'C04', 'C04', 'C04', 'C05', 'C06', 'C07', 'C07', 'C08', 'C08'];
    const hist = [];
    for (let i = 0; i < 34; i++) {
      // більше інцидентів увечері: зсув годин доби
      const day = Math.floor(r() * 7);
      const hour = Math.floor(Math.pow(r(), 0.6) * 24);
      hist.push(day * 1440 + ((24 + 18 - hour) % 24) * 60 + Math.floor(r() * 60) + 180);
    }
    hist.sort((a, b) => b - a).forEach((age, i) => addIncident(pick(weights), age, i % 11 === 5 ? 'REJECTED' : 'CLOSED'));

    // ---- Поточна зміна: активні інциденти для демонстрації ----
    addIncident('C07', 150, 'RESOLVED', { district: 'D03' });
    addIncident('C03', 64, 'IN_PROGRESS', { district: 'D06' });
    addIncident('C04', 41, 'IN_PROGRESS', { district: 'D01' });
    addIncident('C06', 25, 'ASSIGNED', { district: 'D08' });
    addIncident('C08', 18, 'NEW', { district: 'D04' });
    addIncident('C07', 9, 'NEW', { district: 'D09' });
    addIncident('C02', 4, 'NEW', { district: 'D02' });

    state.audit.push({ id: next('AUD'), ts: iso(now), userId: null, userName: 'Система', role: 'system',
      action: 'SEED', entity: 'system', entityId: '', details: 'Завантажено початкові демо-дані' });
    return state;
  }

  SC.seed = { SCHEMA, build, UNIT_TYPES, SENSOR_CATEGORY, SENSOR_LABEL };
})(window.SC);
