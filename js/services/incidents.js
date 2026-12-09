/**
 * SafeCity Hub — IncidentService: доменна логіка життєвого циклу інциденту
 * (UC-01, UC-03, UC-04; FR-03…FR-10, FR-20).
 * Автор модуля: Єркін Ілля. Рецензент: Рак Ілля.
 */
window.SC = window.SC || {};
(function (SC) {
  'use strict';

  const U = SC.util;

  /**
   * Дозволені переходи статусів (діаграма станів, FR-09).
   * Перехід у ASSIGNED виконується лише через assign().
   * @type {Record<string, string[]>}
   */
  const TRANSITIONS = {
    NEW: ['ASSIGNED', 'REJECTED'],
    ASSIGNED: ['IN_PROGRESS'],
    IN_PROGRESS: ['ASSIGNED', 'RESOLVED'],
    RESOLVED: ['CLOSED', 'IN_PROGRESS'],
    CLOSED: [],
    REJECTED: []
  };

  /** Переходи, що потребують права керівника зміни. */
  const SUPERVISOR_ONLY = ['NEW>REJECTED', 'RESOLVED>CLOSED', 'RESOLVED>IN_PROGRESS', 'IN_PROGRESS>ASSIGNED'];

  /** Переходи з обов'язковим коментарем. */
  const COMMENT_REQUIRED = ['NEW>REJECTED', 'IN_PROGRESS>RESOLVED', 'RESOLVED>IN_PROGRESS'];

  /** Поріг сповіщення про P1/P2 без призначення, хв (FR-20). */
  const ESCALATION_MIN = 3;

  /**
   * Чи дозволено перехід між статусами.
   * @param {string} from поточний статус
   * @param {string} to бажаний статус
   * @returns {boolean}
   */
  function canTransition(from, to) {
    return (TRANSITIONS[from] || []).includes(to);
  }

  /**
   * Визначає район за координатами (найближчий центр району).
   * @returns {object} район
   */
  function detectDistrict(lat, lng) {
    const ds = SC.store.get().districts;
    return ds.reduce((best, d) => {
      const dist = U.distanceM(lat, lng, d.lat, d.lng);
      return dist < best.dist ? { d, dist } : best;
    }, { d: ds[0], dist: Infinity }).d;
  }

  /**
   * Пошук можливих дублікатів: та сама категорія, активний, ≤ 200 м, ≤ 30 хв (UC-01, потік 6б).
   * @returns {object[]}
   */
  function findDuplicates(dto, now) {
    const t = now || Date.now();
    return SC.store.get().incidents.filter((i) => U.ACTIVE.includes(i.status) &&
      i.categoryId === dto.categoryId &&
      (t - Date.parse(i.createdAt)) <= 30 * 60000 &&
      U.distanceM(i.lat, i.lng, dto.lat, dto.lng) <= 200);
  }

  function addEvent(inc, from, to, comment, system) {
    const u = system ? null : SC.auth.current();
    SC.store.get().events.push({
      id: SC.store.nextId('EV'), incidentId: inc.id, userId: u ? u.id : null,
      fromStatus: from, toStatus: to, comment: comment || '', ts: new Date().toISOString()
    });
  }

  /**
   * Валідує дані нового інциденту.
   * @returns {string[]} перелік помилок (порожній — дані коректні)
   */
  function validate(dto) {
    const errors = [];
    if (!SC.store.byId('categories', dto.categoryId)) errors.push('Оберіть категорію');
    if (!dto.description || dto.description.trim().length < 5) errors.push('Опис має містити щонайменше 5 символів');
    if (dto.description && dto.description.length > 1000) errors.push('Опис задовгий (до 1000 символів)');
    if (!Number.isFinite(dto.lat) || !Number.isFinite(dto.lng) ||
        Math.abs(dto.lat) > 90 || Math.abs(dto.lng) > 180) errors.push('Некоректні координати');
    if (dto.priority && ![1, 2, 3, 4].includes(dto.priority)) errors.push('Некоректний пріоритет');
    return errors;
  }

  /**
   * Створює інцидент (UC-01). Пріоритет підставляється з категорії; вручну його можна лише підвищити.
   * @param {object} dto {categoryId, description, lat, lng, address, source, reporter, priority?, deviceId?, auto?}
   * @param {object} [opts] {system: true} — створення системою з тривоги сенсора без перевірки ролі
   * @returns {object} створений інцидент
   */
  function create(dto, opts) {
    if (!(opts && opts.system)) SC.auth.assert('incident.create');
    const errors = validate(dto);
    if (errors.length) throw new Error(errors.join('; '));
    const st = SC.store.get();
    const cat = SC.store.byId('categories', dto.categoryId);
    const district = detectDistrict(dto.lat, dto.lng);
    const now = new Date().toISOString();
    const u = SC.auth.current();
    const inc = {
      id: SC.store.nextId('INC'),
      categoryId: cat.id,
      districtId: district.id,
      priority: Math.min(cat.defaultPriority, dto.priority || cat.defaultPriority),
      status: 'NEW',
      lat: dto.lat, lng: dto.lng,
      address: (dto.address || '').trim(),
      description: dto.description.trim(),
      source: dto.source || 'Дзвінок 102/112',
      reporter: (dto.reporter || '').trim(),
      createdBy: u && !(opts && opts.system) ? u.id : null,
      createdAt: now, updatedAt: now, closedAt: null,
      deviceId: dto.deviceId || null,
      auto: !!dto.auto
    };
    st.incidents.push(inc);
    addEvent(inc, null, 'NEW', inc.auto ? 'Створено автоматично з тривоги сенсора' : 'Інцидент зареєстровано',
      !!(opts && opts.system));
    SC.audit.log('CREATE_INCIDENT', 'incident', inc.id, `${cat.name}, P${inc.priority}, ${district.name}`,
      { system: !!(opts && opts.system) });
    return inc;
  }

  /**
   * Підрозділи, доступні для призначення: спершу профільні з того самого району.
   * @param {object} inc інцидент
   * @returns {object[]}
   */
  function availableUnits(inc) {
    const st = SC.store.get();
    const cat = SC.store.byId('categories', inc.categoryId);
    return st.units.filter((u) => u.status === 'available').sort((a, b) => {
      const score = (x) => (x.type === cat.unitType ? 0 : 2) + (x.districtId === inc.districtId ? 0 : 1);
      return score(a) - score(b);
    });
  }

  /** Активні призначення інциденту. */
  function activeAssignments(incId) {
    return SC.store.get().assignments.filter((a) => a.incidentId === incId && !a.releasedAt);
  }

  /**
   * Призначає підрозділ реагування (UC-03, FR-08).
   * @param {string} incId ідентифікатор інциденту
   * @param {string} unitId ідентифікатор підрозділу
   * @returns {object} призначення
   */
  function assign(incId, unitId) {
    const inc = SC.store.byId('incidents', incId);
    if (!inc) throw new Error('Інцидент не знайдено');
    SC.auth.assert('incident.assign', inc);
    if (!['NEW', 'ASSIGNED', 'IN_PROGRESS'].includes(inc.status)) throw new Error('Інцидент не потребує призначення');
    if (inc.status === 'IN_PROGRESS') SC.auth.assert('incident.close');   // перепризначення — керівник
    const unit = SC.store.byId('units', unitId);
    if (!unit) throw new Error('Підрозділ не знайдено');
    if (unit.status !== 'available') throw new Error('Підрозділ уже зайнятий');
    const u = SC.auth.current();
    const now = new Date().toISOString();
    const asg = { id: SC.store.nextId('ASG'), incidentId: inc.id, unitId: unit.id, assignedBy: u ? u.id : null,
      assignedAt: now, arrivedAt: null, releasedAt: null };
    SC.store.get().assignments.push(asg);
    unit.status = 'busy';
    const from = inc.status;
    inc.status = 'ASSIGNED';
    inc.updatedAt = now;
    addEvent(inc, from, 'ASSIGNED', `Призначено: ${unit.name}`);
    SC.audit.log('ASSIGN_UNIT', 'incident', inc.id, `${unit.name} (${SC.seed.UNIT_TYPES[unit.type]})`);
    return asg;
  }

  /**
   * Змінює статус інциденту згідно з правилами переходів (UC-04, FR-09, FR-10).
   * @param {string} incId ідентифікатор
   * @param {string} to новий статус
   * @param {string} [comment] коментар
   * @returns {object} інцидент
   */
  function changeStatus(incId, to, comment) {
    const inc = SC.store.byId('incidents', incId);
    if (!inc) throw new Error('Інцидент не знайдено');
    const from = inc.status;
    if (to === 'ASSIGNED') throw new Error('Для призначення використовуйте дію «Призначити підрозділ»');
    if (!canTransition(from, to)) throw new Error(`Перехід «${U.STATUS[from]}» → «${U.STATUS[to]}» заборонено`);
    const key = `${from}>${to}`;
    SC.auth.assert(SUPERVISOR_ONLY.includes(key) ? 'incident.close' : 'incident.status', inc);
    if (COMMENT_REQUIRED.includes(key) && !(comment && comment.trim())) throw new Error('Для цієї дії потрібен коментар');
    const now = new Date().toISOString();
    if (to === 'IN_PROGRESS' && from === 'ASSIGNED') {
      activeAssignments(inc.id).forEach((a) => { if (!a.arrivedAt) a.arrivedAt = now; });
    }
    if (['RESOLVED', 'CLOSED', 'REJECTED'].includes(to)) {
      activeAssignments(inc.id).forEach((a) => {
        a.releasedAt = now;
        const unit = SC.store.byId('units', a.unitId);
        if (unit) unit.status = 'available';
      });
    }
    if (key === 'RESOLVED>IN_PROGRESS') {
      // BUG-10: при повторному відкритті повертаємо підрозділи, звільнені під час «Вирішено», якщо вони ще вільні
      const released = SC.store.get().assignments.filter((a) => a.incidentId === inc.id && a.releasedAt);
      const lastRelease = released.reduce((m, a) => (a.releasedAt > m ? a.releasedAt : m), '');
      released.filter((a) => a.releasedAt === lastRelease).forEach((a) => {
        const unit = SC.store.byId('units', a.unitId);
        if (unit && unit.status === 'available') { a.releasedAt = null; unit.status = 'busy'; }
      });
    }
    if (['CLOSED', 'REJECTED'].includes(to)) inc.closedAt = now;
    inc.status = to;
    inc.updatedAt = now;
    addEvent(inc, from, to, comment);
    SC.audit.log('CHANGE_STATUS', 'incident', inc.id, `${U.STATUS[from]} → ${U.STATUS[to]}${comment ? ': ' + comment : ''}`);
    return inc;
  }

  /**
   * Список інцидентів з фільтрами (FR-06, FR-07). Сортування: активні → пріоритет → новіші.
   * @param {object} [f] {status, priority, categoryId, districtId, q, activeOnly}
   */
  function list(f) {
    const flt = f || {};
    const q = (flt.q || '').trim().toLowerCase();
    return SC.store.get().incidents.filter((i) =>
      (!flt.activeOnly || U.ACTIVE.includes(i.status)) &&
      (!flt.status || i.status === flt.status) &&
      (!flt.priority || i.priority === Number(flt.priority)) &&
      (!flt.categoryId || i.categoryId === flt.categoryId) &&
      (!flt.districtId || i.districtId === flt.districtId) &&
      (!q || [i.id, i.description, i.address].join(' ').toLowerCase().includes(q))
    ).sort((a, b) => {
      const act = (x) => (U.ACTIVE.includes(x.status) ? 0 : 1);
      return act(a) - act(b) || a.priority - b.priority || Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  }

  /** Історія змін статусу інциденту. */
  function history(incId) {
    return SC.store.get().events.filter((e) => e.incidentId === incId)
      .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  }

  /**
   * P1/P2 інциденти без призначення довше за ESCALATION_MIN хв (FR-20).
   * @param {number} [now] мс
   */
  function overdue(now) {
    const t = now || Date.now();
    return SC.store.get().incidents.filter((i) => i.status === 'NEW' && i.priority <= 2 &&
      (t - Date.parse(i.createdAt)) / 60000 > ESCALATION_MIN);
  }

  SC.incidents = { TRANSITIONS, SUPERVISOR_ONLY, COMMENT_REQUIRED, ESCALATION_MIN, canTransition, detectDistrict,
    findDuplicates, validate, create, assign, changeStatus, availableUnits, activeAssignments, list, history, overdue };
})(window.SC);
