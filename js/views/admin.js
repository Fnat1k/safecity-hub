/**
 * SafeCity Hub — вкладки «Аудит» (FR-16, UC-08) та «Користувачі» (FR-17, FR-18, UC-07).
 * Автор модуля: Рак Ілля.
 */
window.SC = window.SC || {};
SC.views = SC.views || {};
(function (SC) {
  'use strict';

  const U = SC.util;
  const auditFilter = { userId: '', action: '' };

  // ---------------------------- Аудит ----------------------------
  function renderAudit() {
    const st = SC.store.get();
    const items = SC.audit.list().filter((a) => (!auditFilter.userId || a.userId === auditFilter.userId) &&
      (!auditFilter.action || a.action === auditFilter.action));
    document.getElementById('view-audit').innerHTML = `
      <div class="toolbar">
        <select data-af="userId">${SC.ui.options(st.users, 'id', 'fullName', auditFilter.userId, 'Усі користувачі')}</select>
        <select data-af="action"><option value="">Усі дії</option>${Object.entries(SC.audit.ACTIONS).map(([k, v]) => `<option value="${k}" ${auditFilter.action === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <span class="count">записів: <span class="mono">${items.length}</span> · лише читання</span>
        <span class="spacer"></span><button class="btn" data-audit-csv>Експорт CSV</button>
      </div>
      <table class="table"><thead><tr><th>Час</th><th>Користувач</th><th>Роль</th><th>Дія</th><th>Об'єкт</th><th>Деталі</th></tr></thead><tbody>
      ${items.slice(0, 300).map((a) => `<tr><td class="mono">${U.fmt(a.ts)}</td><td>${U.esc(a.userName)}</td><td class="muted">${U.esc(SC.auth.ROLES[a.role] || 'Система')}</td>
        <td>${U.esc(SC.audit.ACTIONS[a.action] || a.action)}</td><td class="mono">${U.esc(a.entityId)}</td><td>${U.esc(a.details)}</td></tr>`).join('')}
      </tbody></table>`;
  }

  // -------------------------- Користувачі --------------------------
  function renderUsers() {
    const st = SC.store.get();
    const me = SC.auth.current();
    document.getElementById('view-users').innerHTML = `
      <div class="toolbar"><span class="count">користувачів: <span class="mono">${st.users.length}</span></span><span class="spacer"></span>
        <button class="btn danger" data-reset>Скинути демо-дані</button>
        <button class="btn primary" data-user-new>Новий користувач</button></div>
      <table class="table"><thead><tr><th>ID</th><th>ПІБ</th><th>Логін</th><th>Роль</th><th>Стан</th><th class="num">Дії</th></tr></thead><tbody>
      ${st.users.map((u) => `<tr><td class="mono">${U.esc(u.id)}</td><td>${U.esc(u.fullName)}</td><td class="mono">${U.esc(u.login)}</td>
        <td><select class="sm" data-role="${u.id}" ${u.id === me.id ? 'disabled' : ''}>${Object.entries(SC.auth.ROLES).map(([k, v]) => `<option value="${k}" ${u.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
        <td class="mono">${u.active ? '<span class="dot online"></span>активний' : '<span class="dot offline"></span>заблоковано'}</td>
        <td><div class="row-actions">${u.id === me.id ? '<span class="dim">поточний сеанс</span>' : `<button class="btn sm" data-toggle="${u.id}">${u.active ? 'Заблокувати' : 'Розблокувати'}</button>`}</div></td></tr>`).join('')}
      </tbody></table>`;
  }

  function updateUser(id, patch, details) {
    SC.auth.assert('users.manage');
    if (id === SC.auth.current().id) throw new Error('Не можна змінювати власний обліковий запис');
    const u = SC.store.byId('users', id);
    Object.assign(u, patch);
    SC.audit.log('USER_UPDATE', 'user', id, details);
  }

  function bind() {
    const a = document.getElementById('view-audit');
    a.addEventListener('change', (e) => { if (e.target.dataset.af) { auditFilter[e.target.dataset.af] = e.target.value; renderAudit(); } });
    a.addEventListener('click', (e) => {
      if (!e.target.closest('[data-audit-csv]')) return;
      const rows = [['Час', 'Користувач', 'Роль', 'Дія', "Об'єкт", 'Деталі']];
      SC.audit.list().forEach((x) => rows.push([U.fmt(x.ts), x.userName, SC.auth.ROLES[x.role] || 'Система', SC.audit.ACTIONS[x.action] || x.action, x.entityId, x.details]));
      U.downloadCsv(`audit_${new Date().toISOString().slice(0, 10)}.csv`, rows);
      SC.audit.log('EXPORT', 'audit', '', 'Експорт журналу аудиту');
    });

    const v = document.getElementById('view-users');
    v.addEventListener('change', (e) => {
      if (!e.target.dataset.role) return;
      try {
        updateUser(e.target.dataset.role, { role: e.target.value }, `Нова роль: ${SC.auth.ROLES[e.target.value]}`);
        SC.ui.toast('Роль змінено', 'success');
      } catch (err) { SC.ui.toast(err.message, 'error'); }
      renderUsers();
    });
    v.addEventListener('click', (e) => {
      try {
        const t = e.target.closest('[data-toggle]');
        if (t) {
          const u = SC.store.byId('users', t.dataset.toggle);
          updateUser(u.id, { active: !u.active }, u.active ? 'Заблоковано' : 'Розблоковано');
          renderUsers();
        } else if (e.target.closest('[data-reset]')) {
          SC.auth.assert('data.reset');
          if (!confirm('Скинути всі дані до початкового демо-стану? Створені інциденти буде втрачено.')) return;
          const me = SC.auth.current();
          SC.store.reset();
          if (!SC.store.byId('users', me.id)) { SC.app.logout(); return; }
          SC.audit.log('RESET', 'system', '', 'Скидання даних до початкового стану');
          SC.ui.toast('Дані скинуто до початкового стану', 'success');
          SC.app.refresh();
        } else if (e.target.closest('[data-user-new]')) {
          SC.ui.modal({
            title: 'Новий користувач',
            body: `<label>ПІБ *<input name="fullName" maxlength="100"></label>
              <label>Логін *<input name="login" maxlength="30" pattern="[a-z0-9_.]+"></label>
              <label>Роль<select name="role">${Object.entries(SC.auth.ROLES).map(([k, r]) => `<option value="${k}">${r}</option>`).join('')}</select></label>`,
            onSubmit: (f) => {
              SC.auth.assert('users.manage');
              const fullName = f.fullName.value.trim(); const login = f.login.value.trim().toLowerCase();
              if (fullName.length < 3) throw new Error('Вкажіть ПІБ');
              if (!/^[a-z0-9_.]{3,30}$/.test(login)) throw new Error('Логін: 3–30 символів a-z, 0-9, _ або .');
              if (SC.store.get().users.some((u) => u.login === login)) throw new Error('Такий логін уже існує');
              const u = { id: SC.store.nextId('USR'), login, fullName, role: f.role.value, active: true };
              SC.store.get().users.push(u);
              SC.audit.log('USER_CREATE', 'user', u.id, `${fullName} (${SC.auth.ROLES[u.role]})`);
              SC.ui.toast('Користувача створено', 'success');
              renderUsers();
            }
          });
        }
      } catch (err) { SC.ui.toast(err.message, 'error'); }
    });
  }

  let bound = false;
  function ensure() { if (!bound) { bind(); bound = true; } }

  SC.views.audit = { show() { ensure(); renderAudit(); }, refresh: renderAudit };
  SC.views.users = { show() { ensure(); renderUsers(); }, refresh: renderUsers };
})(window.SC);
