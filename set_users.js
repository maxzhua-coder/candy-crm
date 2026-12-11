let editUsersMode = false, showDeletedUsers = false;

function openAddUserModal() {
  document.getElementById("modalBody").innerHTML = `
    <h3 style="margin-top:0">Новий користувач</h3>
    <div class="form-group"><label>Ім'я (для звітів та гаманця)</label><input id="muName" autocomplete="off"></div>
    <div class="form-group"><label>Логін для входу</label><input id="muLogin" autocomplete="new-password"></div>
    <div class="form-group"><label>Пароль</label><input id="muPass" type="text" autocomplete="new-password"></div>
    <div class="form-group"><label>Права адміністратора</label>
      <select id="muAdmin"><option value="partner">Ні</option><option value="admin">Так</option></select>
    </div>
    <div id="muErr" style="color:red; font-size:13px; margin-top:6px"></div>
    <div style="margin-top:14px; display:flex; gap:6px">
      <button class="btn btn-green" onclick="saveNewUser()">Зберегти</button>
      <button class="btn btn-gray" onclick="closeModal()">Відміна</button>
    </div>`;
  document.getElementById("modalBg").style.display = "flex";
}

function renderUsersTab() {
  const isAdmin = curUser && curUser.role === "admin";
  const visible = allUsers
    .filter(u => u.is_active || showDeletedUsers)
    .sort((a, b) => (a.is_active === b.is_active) ? (a.id - b.id) : (a.is_active ? -1 : 1));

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
          <td><button class="btn btn-blue" style="padding:4px 8px" onclick="restoreUser(${u.id})">Відновити</button> <button class="btn btn-red" style="padding:4px 8px" onclick="hardDeleteUser(${u.id})">Знищити</button></td></tr>`;
      }
      return `<tr><td><input id="euName_${u.id}" value="${u.display_name}"></td><td><input id="euLogin_${u.id}" value="${u.username}"></td>
        <td style="text-align:center"><select id="euRole_${u.id}"><option value="admin" ${u.role==='admin'?'selected':''}>Так</option><option value="partner" ${u.role!=='admin'?'selected':''}>Ні</option></select></td>
        <td>${u.id !== curUser.id ? `<button class="btn btn-red" style="padding:4px 8px" onclick="deleteUser(${u.id}, '${u.display_name}')">Вид.</button>` : '<span style="color:#94a3b8; font-size:12px">Поточний</span>'}</td></tr>`;
    }).join("");
  }

  const actions = !isAdmin ? "" : (!editUsersMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="editUsersMode=true; renderSettings();">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" onclick="openAddUserModal()">+ Додати</button><button class="btn btn-green" onclick="saveAllUsers()">Готово</button><button class="btn btn-gray" onclick="editUsersMode=false; renderSettings();">Відміна</button></div>`);

  return `
    <h3 style="margin-top:0; margin-bottom:8px">Користувачі системи</h3>
    <div style="margin-bottom:10px"><label style="font-size:13px; cursor:pointer"><input type="checkbox" ${showDeletedUsers?'checked':''} onchange="showDeletedUsers=this.checked; renderSettings();"> Показати видалені записи</label></div>
    ${actions}
    <table class="tbl-compact">
      <tr><th>Ім'я</th><th>Логін</th><th style="width:110px; text-align:center">Адмін</th>${(editUsersMode && isAdmin)?'<th>Дії</th>':''}</tr>
      ${rows}
    </table>`;
}

async function saveNewUser() {
  const display_name = document.getElementById("muName").value.trim(), username = document.getElementById("muLogin").value.trim(), password = document.getElementById("muPass").value.trim(), role = document.getElementById("muAdmin").value;
  if (!display_name || !username || !password) { document.getElementById("muErr").innerText = "Заповніть усі поля!"; return; }
  const { error } = await db.from("users").insert({ display_name, username, password, role });
  if (error) { document.getElementById("muErr").innerText = "Помилка: такий логін вже існує!"; return; }
  closeModal(); loadAll();
}

async function saveAllUsers() {
  for (const u of allUsers.filter(u => u.is_active)) {
    const n = document.getElementById(`euName_${u.id}`), l = document.getElementById(`euLogin_${u.id}`), r = document.getElementById(`euRole_${u.id}`);
    if (n && l && r && n.value.trim() && l.value.trim()) {
      const { error } = await db.from("users").update({ display_name: n.value.trim(), username: l.value.trim(), role: r.value }).eq("id", u.id);
      if (error) { alert(`Помилка для ${n.value}: логін зайнятий!`); return; }
    }
  }
  editUsersMode = false; loadAll();
}

async function deleteUser(id, name) {
  const hasOps = journal.some(j => j.responsible === name || j.outlet_from === name || j.outlet_to === name);
  if (hasOps) {
    if (confirm(`По "${name}" є операції. Перенести в архів (UD_)?`)) { await db.from("users").update({ is_active: false }).eq("id", id); loadAll(); }
  } else if (confirm(`Видалити "${name}" назавжди?`)) { await db.from("users").delete().eq("id", id); loadAll(); }
}

async function restoreUser(id) { await db.from("users").update({ is_active: true }).eq("id", id); loadAll(); }
async function hardDeleteUser(id) { if (confirm("Знищити запис назавжди?")) { await db.from("users").delete().eq("id", id); loadAll(); } }
