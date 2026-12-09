/**
 * SafeCity Hub — точка входу: вхід, навігація вкладками, панель стану, періодичні перевірки.
 * Автори: Єркін Ілля (навігація, панель стану), Рак Ілля (вхід, перевірки).
 */
window.SC = window.SC || {};
(function (SC) {
  'use strict';

  const U = SC.util;
  const TAB_TITLES = { map: 'Карта', incidents: 'Інциденти', devices: 'Пристрої', analytics: 'Аналітика', audit: 'Аудит', users: 'Користувачі' };
  const VERSION = '1.0.0';
  let currentTab = 'map';
  let timer = null;
  const notified = new Set();

  // ------------------------------ Вхід ------------------------------
  function renderLogin() {
    const users = SC.store.get().users;
    document.getElementById('app').classList.add('hidden');
    const box = document.getElementById('login-screen');
    box.classList.remove('hidden');
    box.innerHTML = `<div class="login-card">
      <div class="brand big"><span class="logo">◆</span> SafeCity Hub</div>
      <p class="muted">Диспетчерський портал ситуаційного центру безпеки міста · v${VERSION}</p>
      <p>Оберіть демо-обліковий запис:</p>
      <div class="login-list">${users.map((u) => `<button class="login-user" data-login="${U.esc(u.id)}" ${u.active ? '' : 'disabled'}>
        <b>${U.esc(u.fullName)}</b><span>${U.esc(SC.auth.ROLES[u.role])}${u.active ? '' : ' · заблоковано'}</span></button>`).join('')}</div>
      <p class="muted small">Навчальний прототип. Дані вигадані та зберігаються лише у вашому браузері.</p></div>`;
  }

  function start() {
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    const u = SC.auth.current();
    document.getElementById('user-info').innerHTML = `<b>${U.esc(u.fullName)}</b><span>${U.esc(SC.auth.ROLES[u.role])}</span>`;
    renderTabs();
    // посилання виду #incidents/INC-0041 відкривають потрібну вкладку й картку
    const [hTab, hId] = location.hash.replace('#', '').split('/');
    if (hTab && TAB_TITLES[hTab] && SC.auth.canTab(hTab)) currentTab = hTab;
    go(SC.auth.canTab(currentTab) ? currentTab : 'map');
    if (currentTab === 'incidents' && hId && SC.store.byId('incidents', hId)) SC.views.incidents.select(hId);
    // #map/new — одразу режим вибору місця нового інциденту (зручно для ярлика на робочому місці)
    if (currentTab === 'map' && hId === 'new' && SC.auth.can('incident.create')) SC.views.map.startPick();
    tick();
    clearInterval(timer);
    timer = setInterval(tick, 30000);
  }

  function logout() {
    SC.auth.logout();
    clearInterval(timer);
    notified.clear();
    renderLogin();
  }

  // ---------------------------- Навігація ----------------------------
  function renderTabs() {
    document.getElementById('tabs').innerHTML = Object.keys(TAB_TITLES).filter(SC.auth.canTab)
      .map((t) => `<button class="tab" data-tab="${t}">${TAB_TITLES[t]}</button>`).join('');
  }

  /**
   * Перехід на вкладку з перевіркою прав.
   * @param {string} tab ключ вкладки
   */
  function go(tab) {
    if (!ensureSession()) return;
    if (!SC.auth.canTab(tab)) { SC.ui.toast('Немає доступу до цього розділу', 'error'); return; }
    currentTab = tab;
    history.replaceState(null, '', `#${tab}`);
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${tab}`));
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    SC.views[tab].show();
    renderStatus();
  }

  /** Оновлює поточну вкладку та панель стану після зміни даних. */
  function refresh() {
    SC.store.save();
    if (!ensureSession()) return;
    SC.views[currentTab].refresh();
    renderStatus();
  }

  // --------------------------- Панель стану ---------------------------
  function renderStatus() {
    const inc = SC.store.get().incidents.filter((i) => U.ACTIVE.includes(i.status));
    const p1 = inc.filter((i) => i.priority === 1).length;
    const nw = inc.filter((i) => i.status === 'NEW').length;
    const dev = SC.devices.problemCount();
    document.getElementById('statusbar').innerHTML = `
      <span class="stat" title="Активні інциденти">Активні <b>${inc.length}</b></span>
      <span class="stat ${p1 ? 'bad' : ''}" title="Активні P1">P1 <b>${p1}</b></span>
      <span class="stat ${nw ? 'warn' : ''}" title="Очікують призначення">Нові <b>${nw}</b></span>
      <span class="stat ${dev ? 'bad' : ''}" title="Пристрої offline / несправні">Пристрої ⚠ <b>${dev}</b></span>`;
  }

  /**
   * BUG-09: якщо обліковий запис заблоковано (у т. ч. з іншої вкладки), сесія завершується,
   * а не падає інтерфейс на зверненні до current().role.
   * @returns {boolean} чи сесія ще дійсна
   */
  function ensureSession() {
    if (document.getElementById('app').classList.contains('hidden')) return false;
    if (SC.auth.current()) return true;
    SC.ui.toast('Сесію завершено: обліковий запис заблоковано або змінено', 'error');
    logout();
    return false;
  }

  SC.store.onExternalChange(() => {
    if (!ensureSession()) { if (!document.getElementById('login-screen').classList.contains('hidden')) renderLogin(); return; }
    if (!document.querySelector('.modal')) SC.views[currentTab].refresh();
    renderStatus();
  });

  /** Періодична перевірка: heartbeat пристроїв і ескалація P1/P2 без призначення (FR-13, FR-20). */
  function tick() {
    if (!ensureSession()) return;
    const changed = SC.devices.heartbeat();
    if (changed) SC.ui.toast(`${changed} пристр. перейшли в стан «Немає зв'язку»`, 'warning');
    const u = SC.auth.current();
    if (u && u.role === 'supervisor') {
      SC.incidents.overdue().forEach((i) => {
        if (notified.has(i.id)) return;
        notified.add(i.id);
        SC.ui.toast(`Ескалація: ${i.id} (P${i.priority}) без призначення понад ${SC.incidents.ESCALATION_MIN} хв`, 'warning');
      });
    }
    const d = new Date();
    document.getElementById('clock').textContent = U.fmt(d.toISOString());
    const typing = document.activeElement && document.activeElement.matches('input, textarea, select');
    if (['map', 'incidents'].includes(currentTab) && !document.querySelector('.modal') && !typing) SC.views[currentTab].refresh();
    renderStatus();
  }

  // ------------------------------ Події ------------------------------
  document.addEventListener('click', (e) => {
    const l = e.target.closest('[data-login]');
    if (l) {
      try { SC.auth.login(l.dataset.login); start(); } catch (err) { SC.ui.toast(err.message, 'error'); }
      return;
    }
    const t = e.target.closest('[data-tab]');
    if (t) go(t.dataset.tab);
    if (e.target.closest('#logout-btn')) logout();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') document.getElementById('modal-root').innerHTML = '';
  });

  document.addEventListener('DOMContentLoaded', () => {
    SC.store.load();
    if (SC.auth.current()) start(); else renderLogin();
  });

  SC.app = { go, refresh, logout, VERSION };
})(window.SC);
