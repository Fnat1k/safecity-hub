/**
 * SafeCity Hub — Repository: шар доступу до даних над localStorage.
 * Лише цей модуль знає, де і як зберігаються дані; при переході на REST API/SQL
 * змінюється тільки він (припущення A3, NFR-10).
 * Автор модуля: Рак Ілля.
 */
window.SC = window.SC || {};
(function (SC) {
  'use strict';

  const COLLECTIONS = ['districts', 'categories', 'units', 'users', 'devices', 'incidents',
    'events', 'assignments', 'alerts', 'audit'];
  let KEY = 'safecity.v1';
  let state = null;

  /**
   * Перевіряє, що об'єкт має очікувану структуру (захист від пошкодженого сховища, NFR-05).
   * @param {*} s об'єкт зі сховища
   * @returns {boolean}
   */
  function isValid(s) {
    return !!s && typeof s === 'object' && s.meta && s.meta.schema === SC.seed.SCHEMA &&
      COLLECTIONS.every((c) => Array.isArray(s[c]));
  }

  /**
   * Завантажує стан зі сховища; якщо його немає або він пошкоджений — ініціалізує seed-даними.
   * @returns {object} стан
   */
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (isValid(parsed)) { state = parsed; return state; }
        console.warn('[store] Некоректна структура даних, виконується скидання до seed');
      }
    } catch (e) {
      console.warn('[store] Не вдалося прочитати сховище:', e.message);
    }
    state = SC.seed.build(Date.now());
    save();
    return state;
  }

  /** Зберігає поточний стан у localStorage. */
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.error('[store] Помилка запису:', e.message);
      if (SC.ui) SC.ui.toast('Не вдалося зберегти дані у сховище браузера', 'error');
    }
  }

  /** Скидає дані до початкового демо-стану (FR-18). */
  function reset() {
    localStorage.removeItem(KEY);
    state = SC.seed.build(Date.now());
    save();
    return state;
  }

  /**
   * Генерує наступний ідентифікатор з префіксом, напр. INC-0042.
   * @param {string} prefix префікс
   * @returns {string}
   */
  function nextId(prefix) {
    const c = state.meta.counters;
    c[prefix] = (c[prefix] || 0) + 1;
    return `${prefix}-${String(c[prefix]).padStart(4, '0')}`;
  }

  /** @returns {object} поточний стан (посилання) */
  function get() { return state; }

  /**
   * Пошук запису за id у колекції.
   * @param {string} coll назва колекції
   * @param {string} id ідентифікатор
   */
  function byId(coll, id) { return state[coll].find((x) => x.id === id); }

  /**
   * BUG-09: синхронізація між вкладками браузера. Коли інша вкладка зберігає дані, ця вкладка
   * перечитує стан (інакше вона перезапише чужі зміни застарілою копією) і повідомляє застосунок.
   */
  const listeners = [];
  function onExternalChange(fn) { listeners.push(fn); }
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return;
    try {
      const parsed = JSON.parse(e.newValue);
      if (isValid(parsed)) { state = parsed; listeners.forEach((fn) => fn()); }
    } catch (err) { console.warn('[store] Некоректні дані з іншої вкладки:', err.message); }
  });

  /** Змінює ключ сховища (використовується тестами, щоб не зачіпати робочі дані). */
  function configure(opts) { if (opts && opts.key) KEY = opts.key; }

  SC.store = { load, save, reset, nextId, get, byId, configure, isValid, onExternalChange, get KEY() { return KEY; } };
})(window.SC);
