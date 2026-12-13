let editUsersMode = false, showDeletedUsers = false, draftUsers = null;

function startEditUsers() {
  editUsersMode = true;
  draftUsers = allUsers.map(u => ({ ...u, _isNew: false, _toHardDelete: false }));
  renderSettings();
}

function cancelEditUsers() {
  editUsersMode = false;
  draftUsers = null;
  renderSettings();
}

function syncUsersDraftInputs() {
  if (!draftUsers) return;
  draftUsers.forEach(u => {
    const n = document.getElementById(`euName_${u.id}`);
    const l = document.getElementById(`euLogin_${u.id}`);
    const r = document.getElementById(`euRole_${u.id}`);
    if (n) u.display_name = n.value;
    if (l) u.username = l.value;
    if (r) u.role = r.value;
  });
}

function hasUsersChanges() {
  if (!draftUsers) return false;
  syncUsersDraftInputs();
  if (draftUsers.length !== allUsers.length) return true;
  for (const u of draftUsers) {
    if (u._isNew || u._toHardDelete) return true;
    const orig = allUsers.find(o => o.id === u.id);
    if (!orig) return true;
    if (orig.display_name !== u.display_name.trim() || orig.username !== u.username.trim() || orig.role !== u.role || orig.is_active !== u.is_active) return true;
  }
  return false;
}

function openAddUserModal() {
  syncUsersDraftInputs();
  openAppModal({
    title: "Новий користувач",
    bodyHtml: `
      <div class="form-group"><label>Ім'я (для звітів та гаманця)</label><input id="muName" autocomplete="off"></div>
      <div class="form-group"><label>Логін для входу</label><input id="muLogin" autocomplete="new-password"></div>
      <div class="form-group"><label>Пароль</label><input id="muPass" type="text" autocomplete="new-password"></div>
      <div class="form-group"><label>Права адміністратора</label>
        <select id="muAdmin"><option value="partner">Ні</option><option value="admin">Так</option></select>
      </div>
      <div id="muErr" style="color:red; font-size:13px; margin-top:6px"></div>`,
    buttons: [
      { text: "Зберегти", type: "green", primary: true, onClick: addUserToDraft },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      const inp = document.getElementById("muName");
      if (inp) inp.focus();
    }
  });
}

function addUserToDraft() {
  const display_name = document.getElementById("muName").value.trim();
  const username = document.getElementById("muLogin").value.trim();
  const password = document.getElementById("muPass").value.trim();
  const role = document.getElementById("muAdmin").value;
  if (!display_name || !username || !password) { document.getElementById("muErr").innerText = "Заповніть усі поля!"; return; }
  const dup = draftUsers.some(u => !u._toHardDelete && u.username.trim().toLowerCase() === username.toLowerCase());
  if (dup) { document.getElementById("muErr").innerText = "Такий логін вже є у списку!"; return; }
  draftUsers.push({ id: "new_" + Date.now(), display_name, username, password, role, is_active: true, _isNew: true, _toHardDelete: false });
  closeAppModal();
  renderSettings();
}

function renderUsersTab() {
  const isAdmin = curUser && curUser.role === "admin";
  const source = (editUsersMode && isAdmin && draftUsers) ? draftUsers : allUsers;
  const visible = source
    .filter(u => !u._toHardDelete && (u.is_active || showDeletedUsers))
    .sort((a, b) => (a.is_active === b.is_active) ? String(a.id).localeCompare(String(b.id), undefined, { numeric: true }) : (a.is_active ? -1 : 1));

  let rows = "";
  if (!editUsersMode || !isAdmin) {
    rows = visible.map(u => {
      const p = u.is_active ? "" : "UD_";
      const st = u.is_active ? "" : "style='color:#94a3b8; background:#f8fafc;'";
      return `<tr ${st}><td><b>${p}${u.display_name}</b></td><td>${p}${u.username}</td><td style="text-align:center">${u.role === 'admin' ? 'Так' : 'Ні'}</td></tr>`;
    }).join("");
  } else {
    rows = visible.map(u => {
      if (!u.is_active) {
        return `<tr style="color:#94a3b8; background:#f8fafc;"><td>UD_${u.display_name}</td><td>UD_${u.username}</td><td style="text-align:center">${u.role === 'admin' ? 'Так' : 'Ні'}</td>
          <td><button class="btn btn-blue" style="padding:4px 8px" onclick="restoreUserDraft('${u.id}')">Відновити</button> <button class="btn btn-red" style="padding:4px 8px" onclick="hardDeleteUserDraft('${u.id}')">Знищити</button></td></tr>`;
      }
      return `<tr><td><input id="euName_${u.id}" value="${u.display_name}"></td><td><input id="euLogin_${u.id}" value="${u.username}"></td>
        <td style="text-align:center"><select id="euRole_${u.id}"><option value="admin" ${u.role==='admin'?'selected':''}>Так</option><option value="partner" ${u.role!=='admin'?'selected':''}>Ні</option></select></td>
        <td>${u.id !== curUser.id ? `<button class="btn btn-red" style="padding:4px 8px" onclick="deleteUserDraft('${u.id}')">Вид.</button>` : '<span style="color:#94a3b8; font-size:12px">Поточний</span>'}</td></tr>`;
    }).join("");
  }

  const actions = !isAdmin ? "" : (!editUsersMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="startEditUsers()">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" onclick="openAddUserModal()">+ Додати</button><button class="btn btn-green" onclick="saveAllUsers()">Готово</button><button class="btn btn-gray" onclick="cancelEditUsers()">Відміна</button></div>`);

  return `
    <h3 style="margin-top:0; margin-bottom:8px">Користувачі системи</h3>
    <div style="margin-bottom:10px"><label style="font-size:13px; cursor:pointer"><input type="checkbox" ${showDeletedUsers?'checked':''} onchange="syncUsersDraftInputs(); showDeletedUsers=this.checked; renderSettings();"> Показати видалені записи</label></div>
    ${actions}
    <table class="tbl-compact">
      <tr><th>Ім'я</th><th>Логін</th><th style="width:110px; text-align:center">Адмін</th>${(editUsersMode && isAdmin)?'<th>Дії</th>':''}</tr>
      ${rows}
    </table>`;
}

function deleteUserDraft(id) {
  syncUsersDraftInputs();
  const item = draftUsers.find(u => String(u.id) === String(id));
  if (!item) return;
  if (item._isNew) {
    draftUsers = draftUsers.filter(u => String(u.id) !== String(id));
    renderSettings();
    return;
  }
  const orig = allUsers.find(o => o.id === item.id) || item;
  const hasOps = journal.some(j => j.responsible === orig.display_name || j.outlet_from === orig.display_name || j.outlet_to === orig.display_name);
  if (hasOps) {
    if (confirm(`По "${item.display_name}" є операції. Перенести в архів (UD_)?`)) {
      item.is_active = false;
      renderSettings();
    }
  } else if (confirm(`Видалити "${item.display_name}"?`)) {
    item._toHardDelete = true;
    renderSettings();
  }
}

function restoreUserDraft(id) {
  syncUsersDraftInputs();
  const item = draftUsers.find(u => String(u.id) === String(id));
  if (item) { item.is_active = true; renderSettings(); }
}

function hardDeleteUserDraft(id) {
  syncUsersDraftInputs();
  const item = draftUsers.find(u => String(u.id) === String(id));
  if (!item) return;
  const orig = allUsers.find(o => o.id === item.id) || item;
  if (journal.some(j => j.responsible === orig.display_name || j.outlet_from === orig.display_name || j.outlet_to === orig.display_name)) {
    alert(`Неможливо знищити "${item.display_name}", оскільки в журналі є операції!`);
    return;
  }
  if (confirm("Знищити запис назавжди?")) {
    item._toHardDelete = true;
    renderSettings();
  }
}

async function saveAllUsers() {
  syncUsersDraftInputs();
  for (const u of draftUsers) {
    if (!u._toHardDelete && (!u.display_name.trim() || !u.username.trim())) {
      alert("Ім'я та логін користувача не можуть бути порожніми!");
      return;
    }
  }

  for (const u of draftUsers) {
    if (u._isNew) {
      if (!u._toHardDelete) {
        const { error } = await db.from("users").insert({
          display_name: u.display_name.trim(),
          username: u.username.trim(),
          password: u.password,
          role: u.role,
          is_active: true
        });
        if (error) { alert(`Помилка для ${u.display_name}: такий логін вже існує!`); return; }
      }
      continue;
    }
    if (u._toHardDelete) {
      await db.from("users").delete().eq("id", u.id);
      continue;
    }
    const orig = allUsers.find(o => o.id === u.id);
    const newName = u.display_name.trim(), newLogin = u.username.trim();
    if (orig && (orig.display_name !== newName || orig.username !== newLogin || orig.role !== u.role || orig.is_active !== u.is_active)) {
      const { error } = await db.from("users").update({
        display_name: newName,
        username: newLogin,
        role: u.role,
        is_active: u.is_active
      }).eq("id", u.id);
      if (error) { alert(`Помилка для ${newName}: логін зайнятий!`); return; }
    }
  }

  editUsersMode = false;
  draftUsers = null;
  loadAll();
}
