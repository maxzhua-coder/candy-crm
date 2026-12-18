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
    const s = document.getElementById(`euShort_${u.id}`);
    const c = document.getElementById(`euColor_${u.id}`);
    const l = document.getElementById(`euLogin_${u.id}`);
    const r = document.getElementById(`euRole_${u.id}`);
    if (n) u.display_name = n.value;
    if (s) u.short_name = s.value;
    if (c) u.badge_color = c.value;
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
    if (orig.display_name !== u.display_name.trim()
      || (orig.short_name || "") !== (u.short_name || "").trim()
      || (orig.badge_color || "") !== (u.badge_color || "")
      || orig.username !== u.username.trim()
      || orig.role !== u.role
      || orig.is_active !== u.is_active) return true;
  }
  return false;
}

function openAddUserModal() {
  syncUsersDraftInputs();
  openAppModal({
    title: "Новий користувач",
    bodyHtml: `
      <div class="row2">
        <div class="form-group"><label>Ім'я (повне)</label><input id="muName" autocomplete="off"></div>
        <div class="form-group"><label>Скорочення (для тел.)</label><input id="muShort" maxlength="5" autocomplete="off"></div>
      </div>
      <div class="row2">
        <div class="form-group"><label>Логін для входу</label><input id="muLogin" autocomplete="new-password"></div>
        <div class="form-group"><label>Пароль</label><input id="muPass" type="text" autocomplete="new-password"></div>
      </div>
      <div class="row2">
        <div class="form-group"><label>Права адміністратора</label>
          <select id="muAdmin"><option value="partner">Ні</option><option value="admin">Так</option></select>
        </div>
        <div class="form-group"><label>Колір у ЖО</label>${buildColorSelectHtml("muColor", "")}</div>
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
  const short_name = document.getElementById("muShort").value.trim();
  const username = document.getElementById("muLogin").value.trim();
  const password = document.getElementById("muPass").value.trim();
  const role = document.getElementById("muAdmin").value;
  const badge_color = document.getElementById("muColor").value;
  if (!display_name || !username || !password) { document.getElementById("muErr").innerText = "Заповніть ім'я, логін та пароль!"; return; }
  const dup = draftUsers.some(u => !u._toHardDelete && u.username.trim().toLowerCase() === username.toLowerCase());
  if (dup) { document.getElementById("muErr").innerText = "Такий логін вже є у списку!"; return; }
  draftUsers.push({ id: "new_" + Date.now(), display_name, short_name, badge_color, username, password, role, is_active: true, _isNew: true, _toHardDelete: false });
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
      const colStyle = (u.is_active && u.badge_color) ? `style="background:${u.badge_color}; text-align:center;"` : `style="text-align:center;"`;
      return `<tr ${st}>
        <td><b>${p}${u.display_name}</b></td>
        <td style="text-align:center">${u.short_name || "—"}</td>
        <td ${colStyle}>${u.badge_color ? "●" : "—"}</td>
        <td>${p}${u.username}</td>
        <td style="text-align:center">${u.role === 'admin' ? 'Так' : 'Ні'}</td>
      </tr>`;
    }).join("");
  } else {
    rows = visible.map(u => {
      if (!u.is_active) {
        return `<tr style="color:#94a3b8; background:#f8fafc;">
          <td>UD_${u.display_name}</td>
          <td style="text-align:center">${u.short_name || "—"}</td>
          <td style="text-align:center">—</td>
          <td>UD_${u.username}</td>
          <td style="text-align:center">${u.role === 'admin' ? 'Так' : 'Ні'}</td>
          <td><button class="btn btn-blue" style="padding:4px 8px" onclick="restoreUserDraft('${u.id}')">Відновити</button> <button class="btn btn-red" style="padding:4px 8px" onclick="hardDeleteUserDraft('${u.id}')">Знищити</button></td>
        </tr>`;
      }
      return `<tr>
        <td><input id="euName_${u.id}" value="${u.display_name}"></td>
        <td><input id="euShort_${u.id}" maxlength="5" style="width:55px; text-align:center" value="${u.short_name || ''}"></td>
        <td>${buildColorSelectHtml(`euColor_${u.id}`, u.badge_color, "width:95px; padding:4px;")}</td>
        <td><input id="euLogin_${u.id}" value="${u.username}"></td>
        <td style="text-align:center"><select id="euRole_${u.id}"><option value="admin" ${u.role==='admin'?'selected':''}>Так</option><option value="partner" ${u.role!=='admin'?'selected':''}>Ні</option></select></td>
        <td>${u.id !== curUser.id ? `<button class="btn btn-red" style="padding:4px 8px" onclick="deleteUserDraft('${u.id}')">Вид.</button>` : '<span style="color:#94a3b8; font-size:12px">Поточний</span>'}</td>
      </tr>`;
    }).join("");
  }

  const actions = !isAdmin ? "" : (!editUsersMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="startEditUsers()">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" onclick="openAddUserModal()">+ Додати</button><button class="btn btn-green" onclick="saveAllUsers()">Готово</button><button class="btn btn-gray" onclick="cancelEditUsers()">Відміна</button></div>`);

  return `
    <h3 style="margin-top:0; margin-bottom:8px">Користувачі системи</h3>
    <div style="margin-bottom:10px"><label style="font-size:13px; cursor:pointer"><input type="checkbox" ${showDeletedUsers?'checked':''} onchange="syncUsersDraftInputs(); showDeletedUsers=this.checked; renderSettings();"> Показати видалені записи</label></div>
    ${actions}
    <div style="overflow-x:auto; max-width:100%;">
      <table class="tbl-compact">
        <tr><th>Ім'я</th><th style="text-align:center">Скороч.</th><th style="text-align:center">Колір</th><th>Логін</th><th style="width:80px; text-align:center">Адмін</th>${(editUsersMode && isAdmin)?'<th>Дії</th>':''}</tr>
        ${rows}
      </table>
    </div>`;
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
  openConfirmModal({
    title: hasOps ? "Перенести в архів?" : "Видалення користувача",
    message: hasOps ? `По "${item.display_name}" є операції. Перенести в архів (UD_)?` : `Видалити "${item.display_name}"?`,
    okText: hasOps ? "В архів" : "Видалити",
    cancelText: "Відміна",
    danger: !hasOps,
    onConfirm: () => {
      if (hasOps) item.is_active = false;
      else item._toHardDelete = true;
      renderSettings();
    }
  });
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
    showAlertModal(`Неможливо знищити "${item.display_name}", оскільки в журналі є операції!`, "Помилка");
    return;
  }
  openConfirmModal({
    title: "Знищення запису",
    message: "Знищити запис назавжди?",
    okText: "Знищити",
    cancelText: "Відміна",
    danger: true,
    onConfirm: () => {
      item._toHardDelete = true;
      renderSettings();
    }
  });
}

async function saveAllUsers() {
  syncUsersDraftInputs();
  for (const u of draftUsers) {
    if (!u._toHardDelete && (!u.display_name.trim() || !u.username.trim())) {
      showAlertModal("Ім'я та логін користувача не можуть бути порожніми!");
      return;
    }
  }

  for (const u of draftUsers) {
    if (u._isNew) {
      if (!u._toHardDelete) {
        const { error } = await db.from("users").insert({
          display_name: u.display_name.trim(),
          short_name: (u.short_name || "").trim() || null,
          badge_color: u.badge_color || null,
          username: u.username.trim(),
          password: u.password,
          role: u.role,
          is_active: true
        });
        if (error) { showAlertModal(`Помилка для ${u.display_name}: такий логін вже існує!`); return; }
      }
      continue;
    }
    if (u._toHardDelete) {
      await db.from("users").delete().eq("id", u.id);
      continue;
    }
    const orig = allUsers.find(o => o.id === u.id);
    const newName = u.display_name.trim(), newLogin = u.username.trim();
    const newShort = (u.short_name || "").trim() || null;
    const newColor = u.badge_color || null;
    if (orig && (orig.display_name !== newName || (orig.short_name || null) !== newShort || (orig.badge_color || null) !== newColor || orig.username !== newLogin || orig.role !== u.role || orig.is_active !== u.is_active)) {
      const { error } = await db.from("users").update({
        display_name: newName,
        short_name: newShort,
        badge_color: newColor,
        username: newLogin,
        role: u.role,
        is_active: u.is_active
      }).eq("id", u.id);
      if (error) { showAlertModal(`Помилка для ${newName}: логін зайнятий!`); return; }
    }
  }

  editUsersMode = false;
  draftUsers = null;
  loadAll();
}
