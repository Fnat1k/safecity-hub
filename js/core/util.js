/**
 * SafeCity Hub — спільні утиліти (форматування, безпека виводу, геометрія, CSV).
 * Автор модуля: Рак Ілля. Рецензент: Єркін Ілля.
 */
window.SC = window.SC || {};
(function (SC) {
  'use strict';

  /** Назви пріоритетів інцидентів. */
  const PRIORITY = { 1: 'P1 – критичний', 2: 'P2 – високий', 3: 'P3 – середній', 4: 'P4 – низький' };

  /** Назви статусів інцидентів (див. діаграму станів, FR-09). */
  const STATUS = {
    NEW: 'Новий', ASSIGNED: 'Призначено', IN_PROGRESS: 'В роботі',
    RESOLVED: 'Вирішено', CLOSED: 'Закрито', REJECTED: 'Відхилено'
  };

  /** Статуси, у яких інцидент вважається активним. */
  const ACTIVE = ['NEW', 'ASSIGNED', 'IN_PROGRESS'];

  /**
   * Екранує рядок для безпечної вставки в HTML (захист від XSS, NFR-07).
   * @param {*} v будь-яке значення
   * @returns {string} екранований рядок
   */
  function esc(v) {
    return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /**
   * Форматує ISO-дату у вигляді ДД.ММ.РРРР ГГ:ХХ.
   * @param {string} iso дата ISO 8601
   * @returns {string}
   */
  function fmt(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  /**
   * Людський опис «скільки часу минуло».
   * @param {string} iso дата події
   * @param {number} [now] поточний час, мс
   * @returns {string}
   */
  function ago(iso, now) {
    const m = Math.round(((now || Date.now()) - Date.parse(iso)) / 60000);
    if (m < 1) return 'щойно';
    if (m < 60) return `${m} хв тому`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} год ${m % 60} хв тому`;
    return `${Math.floor(h / 24)} дн тому`;
  }

  /** Кількість хвилин між двома ISO-датами. */
  function minutesBetween(a, b) {
    return (Date.parse(b) - Date.parse(a)) / 60000;
  }

  /**
   * Відстань між двома точками (формула гаверсинуса), метри.
   */
  function distanceM(lat1, lng1, lat2, lng2) {
    const R = 6371000, r = Math.PI / 180;
    const dLat = (lat2 - lat1) * r, dLng = (lng2 - lng1) * r;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  /**
   * Маскує персональні дані заявника у списках (NFR-12).
   * @param {string} s ПІБ / телефон
   * @returns {string}
   */
  function mask(s) {
    if (!s) return '';
    const t = String(s);
    if (t.length <= 4) return '***';
    return t.slice(0, 3) + '***' + t.slice(-2);
  }

  /**
   * Формує CSV (роздільник «;», BOM для коректної кирилиці в Excel) і завантажує файл.
   * @param {string} filename ім'я файлу
   * @param {Array<Array<*>>} rows рядки, перший — заголовок
   */
  function downloadCsv(filename, rows) {
    const blob = new Blob(['﻿' + toCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  /**
   * Формує текст CSV (роздільник «;» для Excel з українською локаллю).
   * Значення, що починаються з = + - @, отримують префікс «'» (захист від CSV/Formula injection).
   * @param {Array<Array<*>>} rows рядки таблиці
   * @returns {string}
   */
  function toCsv(rows) {
    return rows.map((r) => r.map((c) => {
      let s = String(c === null || c === undefined ? '' : c);
      if (/^[=+\-@]/.test(s)) s = "'" + s;
      return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(';')).join('\r\n');
  }

  SC.util = { PRIORITY, STATUS, ACTIVE, esc, fmt, ago, minutesBetween, distanceM, mask, toCsv, downloadCsv };
})(window.SC);
