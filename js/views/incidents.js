/**
 * SafeCity Hub — вкладка «Інциденти»: стрічка, фільтри, картка, призначення, статуси
 * (FR-04…FR-10, FR-19; UC-01, UC-03, UC-04).
 * Автор модуля: Єркін Ілля.
 */
window.SC = window.SC || {};
SC.views = SC.views || {};
(function (SC) {
  'use strict';

  const U = SC.util;
  const filters = { status: '', priority: '', categoryId: '', districtId: '', q: '', activeOnly: true };
  let selectedId = null;

  const ACTION_LABELS = {
    IN_PROGRESS: 'Підрозділ прибув → «В роботі»',
    RESOLVED: 'Загрозу усунуто → «Вирішено»',
    CLOSED: 'Закрити інцидент',
    REJECTED: 'Відхилити (хибний / дублікат)'
  };

  function root() { return document.getElementById('view-incidents'); }

  /** Відкриває форму створення інциденту (UC-01). */
  function openCreate(lat, lng) {
    const st = SC.store.get();
    const district = SC.incidents.detectDistrict(lat, lng);
    SC.ui.modal({
      title: 'Новий інцидент',
      submitLabel: 'Зареєструвати',
      body: `
        <div class="grid2">
          <label>Категорія *<select name="categoryId" required>${SC.ui.options(st.categories, 'id', 'name', '', '— оберіть —')}</select></label>
          <label>Пріоритет<select name="priority"><option value="">за категорією</option>
            ${[1, 2, 3, 4].map((p) => `<option value="${p}">${U.PRIORITY[p]}</option>`).join('')}</select></label>
        </div>
        <label>Опис події *<textarea name="description" rows="3" maxlength="1000" placeholder="Що сталося, є постраждалі?"></textarea></label>
        <div class="grid2">
          <label>Адреса / орієнтир<input name="address" maxlength="200"></label>
          <label>Джерело<select name="source">${['Дзвінок 102/112', 'Камера відеоспостереження', 'Патруль', 'Звернення 1551'].map((s) => `<option>${s}</option>`).join('')}</select></label>
        </div>
        <div class="grid2">
          <label>Заявник (необов'язково)<input name="reporter" maxlength="100" placeholder="ПІБ або телефон"></label>
          <label>Координати / район<input name="coords" value="${lat.toFixed(5)}, ${lng.toFixed(5)} · ${U.esc(district.name)}" disabled></label>
        </div>
        <div class="hint" data-hint></div>
        <div class="alert-warn hidden" data-dup></div>`,
      onOpen: (form) => {
        form.categoryId.addEventListener('change', () => {
          const c = SC.store.byId('categories', form.categoryId.value);
          form.querySelector('[data-hint]').textContent = c
            ? `Пріоритет за категорією: P${c.defaultPriority}; норматив призначення: ${c.slaMinutes} хв` : '';
          const dups = c ? SC.incidents.findDuplicates({ categoryId: c.id, lat, lng }) : [];
          const box = form.querySelector('[data-dup]');
          box.classList.toggle('hidden', !dups.length);
          box.textContent = dups.length ? `Увага: поруч уже є активний інцидент цієї категорії (${dups.map((d) => d.id).join(', ')}). Можливий дублікат.` : '';
        });
      },
      onSubmit: (form) => {
        const inc = SC.incidents.create({
          categoryId: form.categoryId.value,
          priority: form.priority.value ? Number(form.priority.value) : undefined,
          description: form.description.value,
          address: form.address.value,
          source: form.source.value,
          reporter: form.reporter.value,
          lat, lng
        });
        SC.ui.toast(`Зареєстровано ${inc.id} (P${inc.priority})`, 'success');
        if (inc.priority <= 2) SC.ui.toast(`Інцидент ${inc.id} P${inc.priority} очікує призначення підрозділу`, 'warning');
        SC.app.refresh();
      }
    });
  }

  function renderFilters(count) {
    const st = SC.store.get();
    return `<div class="toolbar">
      <input type="search" data-f="q" placeholder="Пошук: номер, опис, адреса" value="${U.esc(filters.q)}">
      <select data-f="status"><option value="">Усі статуси</option>${Object.entries(U.STATUS).map(([k, v]) => `<option value="${k}" ${filters.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <select data-f="priority"><option value="">Усі пріоритети</option>${[1, 2, 3, 4].map((p) => `<option value="${p}" ${String(filters.priority) === String(p) ? 'selected' : ''}>P${p}</option>`).join('')}</select>
      <select data-f="categoryId">${SC.ui.options(st.categories, 'id', 'name', filters.categoryId, 'Усі категорії')}</select>
      <select data-f="districtId">${SC.ui.options(st.districts, 'id', 'name', filters.districtId, 'Усі райони')}</select>
      <label class="check"><input type="checkbox" data-f="activeOnly" ${filters.activeOnly ? 'checked' : ''}> лише активні</label>
      <span class="count">знайдено: <span class="mono" data-count>${count}</span></span>
      <span class="spacer"></span>
      ${SC.auth.can('analytics.view') ? '<button class="btn" data-act="csv">Експорт CSV</button>' : ''}
      ${SC.auth.can('incident.create') ? '<button class="btn primary" data-act="new">Новий інцидент</button>' : ''}
    </div>`;
  }

  function renderList(items) {
    if (!items.length) return '<div class="empty">Інцидентів за фільтром не знайдено</div>';
    return `<table class="table"><thead><tr><th>Номер</th><th>Пр.</th><th>Категорія</th><th>Район</th><th>Статус</th><th class="num">Створено</th></tr></thead><tbody>
      ${items.map((i) => `<tr data-id="${U.esc(i.id)}" class="${i.id === selectedId ? 'sel' : ''}">
        <td class="mono">${U.esc(i.id)}${i.auto ? ' <span class="badge auto">АВТО</span>' : ''}</td><td>${SC.ui.prioBadge(i.priority)}</td>
        <td>${U.esc(SC.store.byId('categories', i.categoryId).name)}</td>
        <td>${U.esc(SC.store.byId('districts', i.districtId).name)}</td>
        <td>${SC.ui.statusBadge(i.status)}</td><td class="mono num" title="${U.fmt(i.createdAt)}">${U.ago(i.createdAt)}</td></tr>`).join('')}
      </tbody></table>`;
  }

  function renderDetail() {
    const i = selectedId && SC.store.byId('incidents', selectedId);
    if (!i) return '<div class="empty">Оберіть інцидент у списку</div>';
    const cat = SC.store.byId('categories', i.categoryId);
    const dist = SC.store.byId('districts', i.districtId);
    const creator = SC.store.byId('users', i.createdBy);
    const asg = SC.store.get().assignments.filter((a) => a.incidentId === i.id);
    const ageMin = Math.round((Date.now() - Date.parse(i.createdAt)) / 60000);
    const slaBreach = i.status === 'NEW' && ageMin > cat.slaMinutes;
    const nextStatuses = (SC.incidents.TRANSITIONS[i.status] || []).filter((s) => s !== 'ASSIGNED');
    const canAssign = ['NEW', 'ASSIGNED', 'IN_PROGRESS'].includes(i.status) && SC.auth.can('incident.assign', i) &&
      (i.status !== 'IN_PROGRESS' || SC.auth.can('incident.close'));
    const units = canAssign ? SC.incidents.availableUnits(i) : [];
    const actions = nextStatuses.filter((s) => SC.auth.can(SC.incidents.SUPERVISOR_ONLY.includes(`${i.status}>${s}`) ? 'incident.close' : 'incident.status', i));
    return `<div class="detail">
      <div class="detail-head">
        <h3><span class="mono">${U.esc(i.id)}</span>${U.esc(cat.name)}</h3>
        <div class="tags">${SC.ui.prioBadge(i.priority)} ${SC.ui.statusBadge(i.status)} ${i.auto ? '<span class="badge auto">АВТО</span>' : ''}
        ${slaBreach ? `<span class="badge sla">норматив ${cat.slaMinutes} хв перевищено</span>` : ''}</div>
      </div>
      <p class="desc">${U.esc(i.description)}</p>
      <dl class="props">
        <dt>Адреса</dt><dd>${U.esc(i.address || '—')}</dd>
        <dt>Район</dt><dd>${U.esc(dist.name)}</dd>
        <dt>Координати</dt><dd><span class="mono">${i.lat.toFixed(5)}, ${i.lng.toFixed(5)}</span> · <a href="#" data-act="show-map">на карті</a></dd>
        <dt>Джерело</dt><dd>${U.esc(i.source)}${i.deviceId ? ' · <span class="mono">' + U.esc(i.deviceId) + '</span>' : ''}</dd>
        <dt>Заявник</dt><dd>${i.reporter ? `<span class="mono">${U.esc(U.mask(i.reporter))}</span>` : '—'}</dd>
        <dt>Зареєстрував</dt><dd>${U.esc(creator ? creator.fullName : 'Система')} · <span class="mono">${U.fmt(i.createdAt)}</span></dd>
        ${i.closedAt ? `<dt>Закрито</dt><dd class="mono">${U.fmt(i.closedAt)}</dd>` : ''}
      </dl>
      <div class="sect"><div class="sect-title">Підрозділи</div>
      ${asg.length ? `<ul class="units">${asg.map((a) => {
        const un = SC.store.byId('units', a.unitId);
        return `<li><b>${U.esc(un.name)}</b> <span class="muted">· ${SC.seed.UNIT_TYPES[un.type]}</span><br>
          <span class="mono muted">призн. ${U.fmt(a.assignedAt)}${a.arrivedAt ? ' · прибув ' + U.fmt(a.arrivedAt) : ''}${a.releasedAt ? ' · звільнено' : ''}</span></li>`;
      }).join('')}</ul>` : '<div class="dim">Не призначено</div>'}
      ${canAssign ? `<div class="assign-row">
          <select data-unit>${units.length ? units.map((u) => `<option value="${u.id}">${U.esc(u.name)} · ${SC.seed.UNIT_TYPES[u.type]} · ${U.esc(SC.store.byId('districts', u.districtId).name)}</option>`).join('') : '<option value="">Немає вільних підрозділів</option>'}</select>
          <button class="btn primary" data-act="assign" ${units.length ? '' : 'disabled'}>Призначити</button></div>`
        : (['NEW', 'ASSIGNED'].includes(i.status) && SC.auth.current().role === 'operator' && i.priority <= 2
          ? '<div class="hint">Призначення на P1/P2 виконує керівник зміни</div>' : '')}
      </div>
      ${actions.length ? `<div class="sect"><div class="sect-title">Дії</div><div class="actions">${actions.map((s) => `<button class="btn ${s === 'REJECTED' ? 'danger' : ''}" data-status="${s}">${i.status === 'RESOLVED' && s === 'IN_PROGRESS' ? 'Повторно відкрити' : ACTION_LABELS[s]}</button>`).join('')}</div></div>` : ''}
      <div class="sect"><div class="sect-title">Історія</div>
      <ol class="timeline">${SC.incidents.history(i.id).map((e) => {
        const u = SC.store.byId('users', e.userId);
        return `<li><span class="mono muted">${U.fmt(e.ts)}</span><span>${e.fromStatus ? SC.ui.statusBadge(e.fromStatus) + ' → ' : ''}${SC.ui.statusBadge(e.toStatus)}
          <span class="muted">· ${U.esc(u ? u.fullName : 'Система')}</span></span>${e.comment ? `<div class="c">${U.esc(e.comment)}</div>` : ''}</li>`;
      }).join('')}</ol></div>
    </div>`;
  }

  function render() {
    const items = SC.incidents.list(filters);
    root().innerHTML = `${renderFilters(items.length)}<div class="split"><div class="list-pane">${renderList(items)}</div><div class="detail-pane">${renderDetail()}</div></div>`;
  }

  function changeStatus(to) {
    const needComment = SC.incidents.COMMENT_REQUIRED.includes(`${SC.store.byId('incidents', selectedId).status}>${to}`);
    SC.ui.modal({
      title: `Зміна статусу: ${U.STATUS[to]}`,
      submitLabel: 'Підтвердити',
      body: `<label>Коментар${needComment ? ' *' : ''}<textarea name="comment" rows="3" maxlength="500"></textarea></label>`,
      onSubmit: (form) => {
        SC.incidents.changeStatus(selectedId, to, form.comment.value);
        SC.ui.toast(`${selectedId}: статус «${U.STATUS[to]}»`, 'success');
        if (to === 'IN_PROGRESS' && !SC.incidents.activeAssignments(selectedId).length) {
          SC.ui.toast('Попередні підрозділи зайняті — призначте інший підрозділ', 'warning');
        }
        SC.app.refresh();
      }
    });
  }

  function exportCsv() {
    const rows = [['Номер', 'Категорія', 'Пріоритет', 'Статус', 'Район', 'Адреса', 'Опис', 'Джерело', 'Створено', 'Закрито']];
    SC.incidents.list(filters).forEach((i) => rows.push([i.id, SC.store.byId('categories', i.categoryId).name, 'P' + i.priority,
      U.STATUS[i.status], SC.store.byId('districts', i.districtId).name, i.address, i.description, i.source, U.fmt(i.createdAt), U.fmt(i.closedAt)]));
    U.downloadCsv(`incidents_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    SC.audit.log('EXPORT', 'incident', '', `Експорт ${rows.length - 1} інцидентів у CSV`);
  }

  function bind() {
    const r = root();
    r.addEventListener('input', (e) => {
      const f = e.target.dataset.f;
      if (!f) return;
      filters[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (f === 'q') {               // пошук: оновлюємо лише список, щоб не втрачати фокус
        const items = SC.incidents.list(filters);
        r.querySelector('.list-pane').innerHTML = renderList(items);
        r.querySelector('[data-count]').textContent = items.length;
      } else render();
    });
    r.addEventListener('click', (e) => {
      const row = e.target.closest('tr[data-id]');
      if (row) { select(row.dataset.id); return; }
      const st = e.target.closest('[data-status]');
      if (st) { changeStatus(st.dataset.status); return; }
      const act = e.target.closest('[data-act]');
      if (!act) return;
      e.preventDefault();
      try {
        if (act.dataset.act === 'new') {
          SC.app.go('map');            // BUG-05: місце події вказується на карті
          SC.views.map.startPick();
        } else if (act.dataset.act === 'csv') {
          exportCsv();
        } else if (act.dataset.act === 'assign') {
          const unitId = r.querySelector('[data-unit]').value;
          SC.incidents.assign(selectedId, unitId);
          SC.ui.toast(`${selectedId}: підрозділ призначено`, 'success');
          SC.app.refresh();
        } else if (act.dataset.act === 'show-map') {
          SC.app.go('map');
          SC.views.map.focus(selectedId);
        }
      } catch (err) {
        SC.ui.toast(err.message, 'error');
      }
    });
  }

  /** Обирає інцидент і показує його картку. */
  function select(id) {
    selectedId = id;
    const i = SC.store.byId('incidents', id);
    if (i && !SC.util.ACTIVE.includes(i.status) && filters.activeOnly) filters.activeOnly = false;
    render();
  }

  let bound = false;
  function show() {
    if (!bound) { bind(); bound = true; }
    render();
  }

  SC.views.incidents = { show, refresh: render, select, openCreate };
})(window.SC);
