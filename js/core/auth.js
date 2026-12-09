/**
 * SafeCity Hub — автентифікація (демо) та керування доступом на основі ролей (RBAC, FR-01, NFR-06).
 * Перевірки виконуються і в інтерфейсі, і в сервісному шарі (assert), тому обійти їх
 * простим показом прихованої кнопки неможливо.
 * Автор модуля: Рак Ілля.
 */
window.SC = window.SC || {};
(function (SC) {
  'use strict';

  const SESSION_KEY = 'safecity.session';

  const ROLES = {
    operator: 'Оператор-диспетчер',
    supervisor: 'Керівник зміни',
    analyst: 'Аналітик',
    admin: 'Адміністратор'
  };

  /** Матриця прав (див. Звіт 1, п. 7.3). */
  const PERMS = {
    'incident.create': ['operator', 'supervisor'],
    'incident.assign': ['operator', 'supervisor'],   // оператор — лише P3–P4
    'incident.status': ['operator', 'supervisor'],
    'incident.close': ['supervisor'],                 // закриття, відхилення, повторне відкриття, перепризначення
    'device.simulate': ['operator', 'supervisor', 'admin'],
    'device.edit': ['admin'],
    'analytics.view': ['supervisor', 'analyst', 'admin'],
    'audit.view': ['supervisor', 'admin'],
    'users.manage': ['admin'],
    'data.reset': ['admin']
  };

  /** Вкладки, доступні ролям. */
  const TABS = {
    map: ['operator', 'supervisor', 'analyst', 'admin'],
    incidents: ['operator', 'supervisor', 'analyst', 'admin'],
    devices: ['operator', 'supervisor', 'analyst', 'admin'],
    analytics: PERMS['analytics.view'],
    audit: PERMS['audit.view'],
    users: PERMS['users.manage']
  };

  let override = null; // для тестів: користувач без sessionStorage

  /** @returns {object|null} поточний користувач */
  function current() {
    if (override) return override;
    const id = sessionStorage.getItem(SESSION_KEY);
    const u = id ? SC.store.byId('users', id) : null;
    return u && u.active ? u : null;
  }

  /**
   * Чи має поточний користувач право на дію.
   * @param {string} action ключ дії з PERMS
   * @param {object} [ctx] контекст (напр. інцидент — для обмеження за пріоритетом)
   * @returns {boolean}
   */
  function can(action, ctx) {
    const u = current();
    if (!u || !PERMS[action] || !PERMS[action].includes(u.role)) return false;
    if (action === 'incident.assign' && u.role === 'operator' && ctx && ctx.priority <= 2) return false;
    return true;
  }

  /** Те саме, що can(), але кидає виняток — використовується в сервісах. */
  function assert(action, ctx) {
    if (!can(action, ctx)) throw new Error('Недостатньо прав для цієї дії');
  }

  /** @returns {boolean} чи доступна вкладка поточній ролі */
  function canTab(tab) {
    const u = current();
    return !!u && (TABS[tab] || []).includes(u.role);
  }

  /**
   * Вхід під демо-обліковим записом.
   * @param {string} userId ідентифікатор користувача
   */
  function login(userId) {
    const u = SC.store.byId('users', userId);
    if (!u || !u.active) throw new Error('Обліковий запис заблоковано або не знайдено');
    sessionStorage.setItem(SESSION_KEY, u.id);
    SC.audit.log('LOGIN', 'user', u.id, `Вхід у систему (${ROLES[u.role]})`);
  }

  function logout() {
    const u = current();
    if (u) SC.audit.log('LOGOUT', 'user', u.id, 'Вихід із системи');
    sessionStorage.removeItem(SESSION_KEY);
  }

  /** Тестовий хук: встановити користувача без сесії. */
  function setTestUser(u) { override = u; }

  SC.auth = { ROLES, PERMS, TABS, current, can, assert, canTab, login, logout, setTestUser };
})(window.SC);
