/**
 * SafeCity Hub — журнал аудиту (FR-16, NFR-08).
 * Записи лише додаються; інтерфейсу редагування чи видалення немає.
 * Автор модуля: Рак Ілля.
 */
window.SC = window.SC || {};
(function (SC) {
  'use strict';

  const ACTIONS = {
    LOGIN: 'Вхід', LOGOUT: 'Вихід', SEED: 'Ініціалізація даних', RESET: 'Скидання даних',
    CREATE_INCIDENT: 'Створення інциденту', ASSIGN_UNIT: 'Призначення підрозділу',
    CHANGE_STATUS: 'Зміна статусу', SENSOR_ALERT: 'Тривога сенсора', DEVICE_STATUS: 'Зміна статусу пристрою',
    USER_CREATE: 'Створення користувача', USER_UPDATE: 'Зміна користувача', EXPORT: 'Експорт даних'
  };

  /**
   * Додає запис у журнал аудиту.
   * @param {string} action код дії (ACTIONS)
   * @param {string} entity тип сутності
   * @param {string} entityId ідентифікатор сутності
   * @param {string} details опис
   * @returns {object} створений запис
   */
  function log(action, entity, entityId, details) {
    const st = SC.store.get();
    const u = SC.auth.current();
    const rec = {
      id: SC.store.nextId('AUD'), ts: new Date().toISOString(),
      userId: u ? u.id : null, userName: u ? u.fullName : 'Система', role: u ? u.role : 'system',
      action, entity, entityId: entityId || '', details: details || ''
    };
    st.audit.push(rec);
    SC.store.save();
    return rec;
  }

  /** @returns {object[]} записи, новіші — першими */
  function list() { return SC.store.get().audit.slice().reverse(); }

  SC.audit = { ACTIONS, log, list };
})(window.SC);
