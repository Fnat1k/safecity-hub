/**
 * SafeCity Hub — спільні елементи інтерфейсу: сповіщення (toast), модальні вікна, бейджі.
 * Автор модуля: Єркін Ілля.
 */
window.SC = window.SC || {};
(function (SC) {
  'use strict';

  const U = SC.util;

  /**
   * Показує коротке сповіщення.
   * @param {string} msg текст
   * @param {'info'|'success'|'warning'|'error'} [type]
   */
  function toast(msg, type) {
    const root = document.getElementById('toasts');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast ${type || 'info'}`;
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.classList.add('hide'), type === 'warning' || type === 'error' ? 6500 : 3500);
    setTimeout(() => el.remove(), type === 'warning' || type === 'error' ? 7000 : 4000);
  }

  /**
   * Модальне вікно з формою.
   * @param {object} o {title, body (HTML), submitLabel, onSubmit(form) — повертає false, щоб не закривати}
   */
  function modal(o) {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop">
        <form class="modal" novalidate>
          <div class="modal-head"><h3>${U.esc(o.title)}</h3><button type="button" class="btn ghost sm" data-close>✕</button></div>
          <div class="modal-body">${o.body}</div>
          <div class="modal-error hidden"></div>
          <div class="modal-foot">
            <button type="button" class="btn ghost" data-close>Скасувати</button>
            <button type="submit" class="btn primary">${U.esc(o.submitLabel || 'Зберегти')}</button>
          </div>
        </form>
      </div>`;
    const form = root.querySelector('form');
    const errBox = root.querySelector('.modal-error');
    const close = () => { root.innerHTML = ''; };
    root.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      try {
        if (o.onSubmit(form) !== false) close();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      }
    });
    const first = form.querySelector('input, select, textarea');
    if (first) first.focus();
    if (o.onOpen) o.onOpen(form);
    return form;
  }

  /** HTML-бейдж пріоритету. */
  function prioBadge(p) { return `<span class="badge p${p}">P${p}</span>`; }

  /** HTML-бейдж статусу інциденту. */
  function statusBadge(s) { return `<span class="badge st-${s}">${U.esc(U.STATUS[s])}</span>`; }

  /** Опції для <select> з масиву об'єктів. */
  function options(items, valueKey, labelKey, selected, emptyLabel) {
    const head = emptyLabel !== undefined ? `<option value="">${U.esc(emptyLabel)}</option>` : '';
    return head + items.map((it) => `<option value="${U.esc(it[valueKey])}" ${String(it[valueKey]) === String(selected) ? 'selected' : ''}>${U.esc(it[labelKey])}</option>`).join('');
  }

  SC.ui = { toast, modal, prioBadge, statusBadge, options };
})(window.SC);
