/**
 * SafeCity Hub — браузерні unit-тести сервісного шару (без фреймворків).
 * Відкрийте tests/tests.html. Тести працюють з окремим ключем сховища і не зачіпають робочі дані.
 * Автори: Єркін Ілля (інциденти), Рак Ілля (ролі, пристрої, сховище, аналітика).
 */
(function (SC) {
  'use strict';

  const results = [];
  const TEST_KEY = 'safecity.test';
  const USERS = { op: 'USR-1', sv: 'USR-3', an: 'USR-4', ad: 'USR-5' };

  function eq(a, b, msg) { if (a !== b) throw new Error(`${msg || 'очікувалось'}: ${JSON.stringify(b)}, отримано ${JSON.stringify(a)}`); }
  function ok(v, msg) { if (!v) throw new Error(msg || 'умова не виконана'); }
  function throws(fn, re) {
    try { fn(); } catch (e) { if (re && !re.test(e.message)) throw new Error('інший виняток: ' + e.message); return; }
    throw new Error('очікувався виняток');
  }
  function as(role) { SC.auth.setTestUser(SC.store.byId('users', USERS[role])); }
  function fresh() { SC.store.configure({ key: TEST_KEY }); SC.store.reset(); as('sv'); }
  function newInc(extra) {
    return SC.incidents.create(Object.assign({ categoryId: 'C04', description: 'Тестовий інцидент', lat: 50.45, lng: 30.49 }, extra || {}));
  }

  /** Реєструє тест: id відповідає тест-кейсу у звіті. */
  function test(id, name, fn) {
    fresh();
    try { fn(); results.push({ id, name, ok: true }); } catch (e) { results.push({ id, name, ok: false, err: e.message }); }
  }

  // ---------------- Інциденти (UC-01, UC-03, UC-04) ----------------
  test('UT-01', 'Створення інциденту: статус «Новий», пріоритет і район підставлено', () => {
    const i = newInc();
    eq(i.status, 'NEW'); eq(i.priority, 2, 'пріоритет категорії'); eq(i.districtId, 'D01', 'район');
    ok(SC.incidents.history(i.id).length === 1, 'подія в історії');
  });
  test('UT-02', 'Пріоритет можна лише підвищити, не знизити', () => {
    eq(newInc({ priority: 1 }).priority, 1, 'підвищення');
    eq(newInc({ priority: 4 }).priority, 2, 'зниження ігнорується');
  });
  test('UT-03', 'Валідація: короткий опис і некоректні координати відхиляються', () => {
    throws(() => newInc({ description: 'аб' }), /5 символів/);
    throws(() => newInc({ lat: NaN }), /координати/);
    throws(() => newInc({ categoryId: 'X' }), /категорію/);
  });
  test('UT-04', 'Заборонений перехід «Новий» → «Закрито»', () => {
    const i = newInc();
    throws(() => SC.incidents.changeStatus(i.id, 'CLOSED'), /заборонено/);
  });
  test('UT-05', 'Повний життєвий цикл: призначення → в роботі → вирішено → закрито', () => {
    const i = newInc();
    const unit = SC.incidents.availableUnits(i)[0];
    SC.incidents.assign(i.id, unit.id);
    eq(SC.store.byId('units', unit.id).status, 'busy', 'підрозділ зайнятий');
    SC.incidents.changeStatus(i.id, 'IN_PROGRESS');
    SC.incidents.changeStatus(i.id, 'RESOLVED', 'усунуто');
    SC.incidents.changeStatus(i.id, 'CLOSED');
    eq(i.status, 'CLOSED'); ok(i.closedAt, 'closedAt'); eq(SC.store.byId('units', unit.id).status, 'available', 'підрозділ звільнено');
    eq(SC.incidents.history(i.id).length, 5, 'кількість подій історії');
  });
  test('UT-06', '«Вирішено» без коментаря заборонено', () => {
    const i = newInc();
    SC.incidents.assign(i.id, SC.incidents.availableUnits(i)[0].id);
    SC.incidents.changeStatus(i.id, 'IN_PROGRESS');
    throws(() => SC.incidents.changeStatus(i.id, 'RESOLVED', ' '), /коментар/);
  });
  test('UT-07', 'Зайнятий підрозділ не можна призначити повторно', () => {
    const a = newInc(); const b = newInc({ lat: 50.40, lng: 30.64 });
    const u = SC.incidents.availableUnits(a)[0];
    SC.incidents.assign(a.id, u.id);
    throws(() => SC.incidents.assign(b.id, u.id), /зайнятий/);
  });
  test('UT-08', 'Попередження про дублікат: та сама категорія, ≤ 200 м, ≤ 30 хв', () => {
    newInc();
    eq(SC.incidents.findDuplicates({ categoryId: 'C04', lat: 50.4505, lng: 30.4905 }).length, 1, 'дублікат поруч');
    eq(SC.incidents.findDuplicates({ categoryId: 'C04', lat: 50.47, lng: 30.49 }).length, 0, 'далеко — не дублікат');
  });
  test('UT-09', 'Ескалація: P1 без призначення > 3 хв потрапляє в overdue()', () => {
    const i = newInc({ priority: 1 });
    eq(SC.incidents.overdue(Date.now()).filter((x) => x.id === i.id).length, 0, 'одразу — ні');
    eq(SC.incidents.overdue(Date.now() + 4 * 60000).filter((x) => x.id === i.id).length, 1, 'через 4 хв — так');
  });

  // ---------------- Ролі (NFR-06) ----------------
  test('UT-10', 'Аналітик не може створити інцидент', () => {
    as('an');
    throws(() => newInc(), /прав/);
  });
  test('UT-11', 'Оператор не може призначати на P1/P2, але може на P3/P4', () => {
    const p1 = newInc({ categoryId: 'C01' }); const p3 = newInc({ categoryId: 'C07', lat: 50.43, lng: 30.44 });
    as('op');
    throws(() => SC.incidents.assign(p1.id, SC.incidents.availableUnits(p1)[0].id), /прав/);
    SC.incidents.assign(p3.id, SC.incidents.availableUnits(p3)[0].id);
    eq(p3.status, 'ASSIGNED');
  });
  test('UT-12', 'Оператор не може закрити інцидент', () => {
    const i = newInc({ categoryId: 'C07' });
    as('op');
    SC.incidents.assign(i.id, SC.incidents.availableUnits(i)[0].id);
    SC.incidents.changeStatus(i.id, 'IN_PROGRESS');
    SC.incidents.changeStatus(i.id, 'RESOLVED', 'готово');
    throws(() => SC.incidents.changeStatus(i.id, 'CLOSED'), /прав/);
  });
  test('UT-13', 'Вкладки за ролями: аналітик не бачить «Аудит», адміністратор бачить «Користувачі»', () => {
    as('an'); ok(!SC.auth.canTab('audit'), 'аудит прихований'); ok(SC.auth.canTab('analytics'), 'аналітика доступна');
    as('ad'); ok(SC.auth.canTab('users'), 'користувачі доступні');
  });

  // ---------------- Пристрої (UC-02, UC-05) ----------------
  test('UT-14', 'Тривога сенсора газу створює автоінцидент P1 «Витік газу»', () => {
    const r = SC.devices.simulateAlert('SEN-02');
    ok(!r.merged, 'новий інцидент'); eq(r.incident.categoryId, 'C05'); eq(r.incident.priority, 1); ok(r.incident.auto, 'позначка АВТО');
    eq(r.alert.incidentId, r.incident.id, 'тривога пов\'язана');
  });
  test('UT-15', 'Повторна тривога приєднується до активного інциденту', () => {
    const a = SC.devices.simulateAlert('SEN-01'); const b = SC.devices.simulateAlert('SEN-01');
    ok(b.merged, 'приєднано'); eq(b.incident.id, a.incident.id);
  });
  test('UT-16', 'Тривога від камери або сенсора на обслуговуванні неможлива', () => {
    throws(() => SC.devices.simulateAlert('CAM-01'), /лише для сенсора/);
    throws(() => SC.devices.simulateAlert('SEN-06'), /не на зв/);
  });
  test('UT-17', 'Втрата зв\'язку: пристрій стає offline', () => {
    SC.devices.simulateLinkLoss('CAM-01');
    eq(SC.store.byId('devices', 'CAM-01').status, 'offline');
  });

  // ---------------- Сховище, аналітика, безпека ----------------
  test('UT-18', 'Пошкоджене сховище не ламає застосунок: виконується скидання до seed', () => {
    localStorage.setItem(TEST_KEY, '{зламаний json');
    const s = SC.store.load();
    ok(SC.store.isValid(s), 'стан валідний'); ok(s.incidents.length > 0, 'seed завантажено');
  });
  test('UT-19', 'KPI: середній час до призначення рахується за першим призначенням', () => {
    const st = { categories: [{ id: 'C', slaMinutes: 3 }], districts: [{ id: 'D' }],
      incidents: [{ id: 'I1', categoryId: 'C', districtId: 'D', priority: 1, status: 'CLOSED', createdAt: '2026-12-01T10:00:00Z' },
        { id: 'I2', categoryId: 'C', districtId: 'D', priority: 1, status: 'NEW', createdAt: '2026-12-01T11:00:00Z' }],
      assignments: [{ incidentId: 'I1', assignedAt: '2026-12-01T10:02:00Z' }, { incidentId: 'I1', assignedAt: '2026-12-01T10:09:00Z' }] };
    const k = SC.analytics.compute(st, 0);
    eq(k.total, 2); eq(k.active, 1); eq(k.avgAssignMin, 2, 'середній час'); eq(k.slaPct, 100, '% у нормативі');
  });
  test('UT-20', 'Екранування HTML (захист від XSS)', () => {
    eq(SC.util.esc('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
    eq(SC.util.mask('+380671234567'), '+38***67');
  });
  test('UT-21', 'Журнал аудиту фіксує створення інциденту', () => {
    const i = newInc();
    const rec = SC.audit.list().find((a) => a.entityId === i.id && a.action === 'CREATE_INCIDENT');
    ok(rec, 'запис аудиту'); eq(rec.userId, USERS.sv);
  });

  // ---------------- Регресія виправлень етапу 3 ----------------
  test('UT-22', 'BUG-06: автоінцидент записується в аудит та історію від імені «Система»', () => {
    const r = SC.devices.simulateAlert('SEN-02');
    const rec = SC.audit.list().find((a) => a.entityId === r.incident.id && a.action === 'CREATE_INCIDENT');
    eq(rec.userName, 'Система'); eq(rec.userId, null); eq(r.incident.createdBy, null);
    eq(SC.incidents.history(r.incident.id)[0].userId, null, 'подія історії');
  });
  test('UT-23', 'BUG-10: повторне відкриття повертає вільний підрозділ, звільнений при «Вирішено»', () => {
    const i = newInc();
    const unit = SC.incidents.availableUnits(i)[0].id;
    SC.incidents.assign(i.id, unit); SC.incidents.changeStatus(i.id, 'IN_PROGRESS');
    SC.incidents.changeStatus(i.id, 'RESOLVED', 'готово');
    eq(SC.store.byId('units', unit).status, 'available', 'звільнено');
    SC.incidents.changeStatus(i.id, 'IN_PROGRESS', 'повторний виклик');
    eq(SC.incidents.activeAssignments(i.id).length, 1, 'призначення повернуто');
    eq(SC.store.byId('units', unit).status, 'busy');
  });
  test('UT-24', 'BUG-10: якщо підрозділ уже зайнятий іншим інцидентом, він не «відбирається»', () => {
    const i = newInc();
    const unit = SC.incidents.availableUnits(i)[0].id;
    SC.incidents.assign(i.id, unit); SC.incidents.changeStatus(i.id, 'IN_PROGRESS');
    SC.incidents.changeStatus(i.id, 'RESOLVED', 'готово');
    const j = newInc({ description: 'Інший інцидент' }); SC.incidents.assign(j.id, unit);
    SC.incidents.changeStatus(i.id, 'IN_PROGRESS', 'повторний виклик');
    eq(SC.incidents.activeAssignments(i.id).length, 0, 'без призначення');
    eq(SC.incidents.activeAssignments(j.id)[0].unitId, unit, 'лишився на іншому інциденті');
  });
  test('UT-25', 'CSV-експорт: роздільник «;», лапки, захист від formula injection', () => {
    eq(SC.util.toCsv([['ID', 'Опис'], ['INC-1', 'a;b "c"'], ['=1+1', null]]),
      'ID;Опис\r\nINC-1;"a;b ""c"""\r\n\'=1+1;');
  });
  test('UT-26', 'Заблокований користувач не вважається поточним (основа BUG-09)', () => {
    SC.auth.setTestUser(null);
    sessionStorage.setItem('safecity.session', USERS.op);
    ok(SC.auth.current(), 'активний');
    SC.store.byId('users', USERS.op).active = false;
    eq(SC.auth.current(), null, 'заблокований');
    sessionStorage.removeItem('safecity.session');
  });

  // ---------------- Звіт ----------------
  SC.auth.setTestUser(null);
  localStorage.removeItem(TEST_KEY);
  const passed = results.filter((r) => r.ok).length;
  const el = document.getElementById('results');
  el.innerHTML = `<h2 class="${passed === results.length ? 'pass' : 'fail'}">Пройдено ${passed} з ${results.length}</h2>
    <table><tr><th>ID</th><th>Тест</th><th>Результат</th></tr>${results.map((r) =>
      `<tr class="${r.ok ? 'pass' : 'fail'}"><td>${r.id}</td><td>${SC.util.esc(r.name)}</td><td>${r.ok ? 'PASS' : 'FAIL: ' + SC.util.esc(r.err)}</td></tr>`).join('')}</table>`;
  window.TEST_RESULTS = results;
})(window.SC);
