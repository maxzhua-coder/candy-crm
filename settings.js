let activeSetTab = "stUsers";
let editUsersMode = false;
let showDeletedUsers = false;

function showSetTab(id, btn) {
  activeSetTab = id;
  editUsersMode = false;
  ["stUsers", "stOutlets", "stSellers", "stSuppliers", "stExpenses"].forEach(t => {
    document.getElementById(t).classList.add("hidden");
  });
  document.getElementById(id).classList.remove("hidden");
  document.querySelectorAll(".set-menu button").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
}

function toggleShowDeletedUsers(checked) {
  showDeletedUsers = checked;
  renderSettings();
}

function startEditUsers() {
  editUsersMode = true;
  renderSettings();
}

function cancelEditUsers() {
  editUsersMode = false;
  renderSettings();
}

function openAddUserModal() {
  document.getElementById("modalBody").innerHTML = `
    <h3 style="margin-top:0">Новий користувач</h3>
    <div class="form-group"><label>Ім'я (для звітів та гаманця)</label><input id="muName" autocomplete="off" placeholder="Напр. Олександр"></div>
    <div class="form-group"><label>Логін для входу</label><input id="muLogin" autocomplete="new-password" placeholder="Напр. alex"></div>
    <div class="form-group"><label>Пароль</label><input id="muPass" type="text" autocomplete="new-password" placeholder="Введіть пароль"></div>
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

function renderSettings() {
  const isAdmin = curUser && curUser.role === "admin";
  const visibleUsers = allUsers
    .filter(u => u.is_active || showDeletedUsers)
    .sort((a, b) => (a.is_active === b.is_active) ? (a.id - b.id) : (a.is_active ? -1 : 1));

  let uRows = "";
  if (!editUsersMode || !isAdmin) {
    uRows = visibleUsers.map(u => {
      const prefix = u.is_active ? "" : "UD_";
      const rowStyle = u.is_active ? "" : "style='color:#94a3b8; background:#f8fafc;'";
      return `<tr ${rowStyle}>
        <td><b>${prefix}${u.display_name}</b></td>
        <td>${prefix}${u.username}</td>
        <td style="text-align:center">${u.role === 'admin' ? 'Так' : 'Ні'}</td>
      </tr>`;
    }).join("");
  } else {
    uRows = visibleUsers.map(u => {
      if (!u.is_active) {
        return `<tr style="color:#94a3b8; background:#f8fafc;">
          <td>UD_${u.display_name}</td>
          <td>UD_${u.username}</td>
          <td style="text-align:center">${u.role === 'admin' ? 'Так' : 'Ні'}</td>
          <td>
            <button class="btn btn-blue" style="padding:4px 8px" onclick="restoreUser(${u.id})">Відновити</button>
            <button class="btn btn-red" style="padding:4px 8px" onclick="hardDeleteUser(${u.id})">Знищити</button>
          </td>
        </tr>`;
      }
      return `<tr>
        <td><input id="euName_${u.id}" value="${u.display_name}"></td>
        <td><input id="euLogin_${u.id}" value="${u.username}"></td>
        <td style="text-align:center"><select id="euRole_${u.id}">
          <option value="admin" ${u.role==='admin'?'selected':''}>Так</option>
          <option value="partner" ${u.role!=='admin'?'selected':''}>Ні</option>
        </select></td>
        <td>
          ${u.id !== curUser.id ? `<button class="btn btn-red" style="padding:4px 8px" onclick="deleteUser(${u.id}, '${u.display_name}')">Вид.</button>` : '<span style="color:#94a3b8; font-size:12px">Поточний</span>'}
        </td>
      </tr>`;
    }).join("");
  }

  let uActions = "";
  if (isAdmin) {
    uActions = !editUsersMode
      ? `<div class="sub-actions"><button class="btn btn-blue" onclick="startEditUsers()">Редагувати таблицю</button></div>`
      : `<div class="sub-actions">
           <button class="btn btn-blue" onclick="openAddUserModal()">+ Додати</button>
           <button class="btn btn-green" onclick="saveAllUsers()">Готово</button>
           <button class="btn btn-gray" onclick="cancelEditUsers()">Відміна</button>
         </div>`;
  }

  const ttRows = outlets.map(o => `<tr><td><b>${o.name}</b></td><td>${o.base_price} грн</td><td>${o.has_cashless?'Так':'Ні'}</td><td>${o.default_seller||'-'}</td></tr>`).join("");
  const selRows = sellers.map(s => {
    const r = rates.find(rt => rt.seller_id === s.id);
    const rateTxt = r ? `${r.fixed_rate} грн + ${r.percent_rate}% (з ${r.effective_date})` : "Не задано";
    return `<tr><td><b>${s.name}</b></td><td>${rateTxt}</td></tr>`;
  }).join("");
  const supRows = suppliers.map(s => `<tr><td>${s.name}</td></tr>`).join("");

  document.getElementById("tabSet").innerHTML = `
    <div class="set-layout">
      <div class="set-menu">
        <button class="${activeSetTab==='stUsers'?'active':''}" onclick="showSetTab('stUsers', this)">Користувачі</button>
        <button class="${activeSetTab==='stOutlets'?'active':''}" onclick="showSetTab('stOutlets', this)">Торгові точки</button>
        <button class="${activeSetTab==='stSellers'?'active':''}" onclick="showSetTab('stSellers', this)">Продавці</button>
        <button class="${activeSetTab==='stSuppliers'?'active':''}" onclick="showSetTab('stSuppliers', this)">Постачальники</button>
        <button class="${activeSetTab==='stExpenses'?'active':''}" onclick="showSetTab('stExpenses', this)">Види витрат</button>
      </div>
      <div>
        <div id="stUsers" class="card ${activeSetTab==='stUsers'?'':'hidden'}">
          <h3 style="margin-top:0; margin-bottom:8px">Користувачі системи</h3>
          <div style="margin-bottom:10px">
            <label style="font-size:13px; cursor:pointer; display:inline-flex; align-items:center; gap:6px">
              <input type="checkbox" ${showDeletedUsers?'checked':''} onchange="toggleShowDeletedUsers(this.checked)">
              Показати видалені записи
            </label>
          </div>
          ${uActions}
          <table class="tbl-compact">
            <tr><th>Ім'я</th><th>Логін</th><th style="width:110px; text-align:center">Адмін</th>${(editUsersMode && isAdmin)?'<th>Дії</th>':''}</tr>
            ${uRows}
          </table>
        </div>
        <div id="stOutlets" class="card ${activeSetTab==='stOutlets'?'':'hidden'}">
          <h3>Торгові точки</h3>
          <table><tr><th>Назва</th><th>Ціна/кг</th><th>Безготівка</th><th>Продавець за зам.</th></tr>${ttRows}</table><hr>
          <div class="row2"><input id="newTtName" placeholder="Назва ТТ"><input id="newTtPrice" type="number" value="189" placeholder="Ціна кг"></div>
          <div class="row2" style="margin-top:8px"><select id="newTtCashless"><option value="true">Є безготівка</option><option value="false">Без безготівки</option></select><input id="newTtSeller" placeholder="Продавець за зам. (необов.)"></div>
          <button class="btn btn-blue" style="margin-top:8px" onclick="addOutlet()">+ Додати точку</button>
        </div>

        <div id="stSellers" class="card ${activeSetTab==='stSellers'?'':'hidden'}">
          <h3>Продавці та мотивація</h3>
          <table><tr><th>Ім'я</th><th>Актуальна ставка</th></tr>${selRows}</table><hr>
          <div class="row2"><input id="newSeller" placeholder="Ім'я нового продавця"><button class="btn btn-blue" onclick="addSimple('sellers','newSeller')">+ Додати продавця</button></div><hr>
          <h4>Задати / змінити ставку ЗП</h4>
          <div class="row2"><select id="rateSeller">${sellers.map(s=>`<option value="${s.id}">${s.name}</option>`).join("")}</select><input id="rateDate" type="date" value="${new Date().toISOString().slice(0,10)}"></div>
          <div class="row2" style="margin-top:8px"><input id="rateFixed" type="number" placeholder="Ставка за вихід (грн)"><input id="ratePct" type="number" placeholder="% від каси"></div>
          <button class="btn btn-green" style="margin-top:8px" onclick="addRate()">Зберегти ставку</button>
        </div>

        <div id="stSuppliers" class="card ${activeSetTab==='stSuppliers'?'':'hidden'}">
          <h3>Постачальники</h3>
          <table><tr><th>Назва постачальника</th></tr>${supRows}</table><hr>
          <div class="row2"><input id="newSup" placeholder="Назва постачальника"><button class="btn btn-blue" onclick="addSimple('suppliers','newSup')">+ Додати постачальника</button></div>
        </div>

        <div id="stExpenses" class="card ${activeSetTab==='stExpenses'?'':'hidden'}">
          <h3>Види витрат та постійні місячні тарифи</h3>
          <p style="font-size:12px; color:#64748b">Тут додаються категорії поточних витрат (пакети, бензин) та фіксована оренда з датою початку дії.</p>
          <div class="row2"><input id="newCat" placeholder="Нова категорія витрат"><button class="btn btn-blue" onclick="addSimple('expense_categories','newCat')">+ Категорія</button></div><hr>
          <h4>Фіксована місячна витрата (Оренда / Податок)</h4>
          <div class="row2"><select id="fixTt"><option value="">Загальні (на всі ТТ)</option>${outlets.map(o=>`<option value="${o.id}">${o.name}</option>`).join("")}</select><input id="fixCat" value="Оренда" placeholder="Назва"></div>
          <div class="row2" style="margin-top:8px"><input id="fixSum" type="number" placeholder="Сума на місяць (грн)"><input id="fixDate" type="date" value="${new Date().toISOString().slice(0,8)}01"></div>
          <button class="btn btn-green" style="margin-top:8px" onclick="addFixedExp()">Зберегти місячний тариф</button>
        </div>
      </div>
    </div>`;
}

async function saveNewUser() {
  const display_name = document.getElementById("muName").value.trim();
  const username = document.getElementById("muLogin").value.trim();
  const password = document.getElementById("muPass").value.trim();
  const role = document.getElementById("muAdmin").value;
  if (!display_name || !username || !password) {
    document.getElementById("muErr").innerText = "Заповніть усі поля!";
    return;
  }
  const { error } = await db.from("users").insert({ display_name, username, password, role });
  if (error) {
    document.getElementById("muErr").innerText = "Помилка: такий логін вже існує!";
    return;
  }
  closeModal(); loadAll();
}

async function saveAllUsers() {
  const activeUsers = allUsers.filter(u => u.is_active);
  for (const u of activeUsers) {
    const nameEl = document.getElementById(`euName_${u.id}`);
    const loginEl = document.getElementById(`euLogin_${u.id}`);
    const roleEl = document.getElementById(`euRole_${u.id}`);
    if (nameEl && loginEl && roleEl) {
      const display_name = nameEl.value.trim();
      const username = loginEl.value.trim();
      const role = roleEl.value;
      if (display_name && username) {
        const { error } = await db.from("users").update({ display_name, username, role }).eq("id", u.id);
        if (error) { alert(`Помилка для ${display_name}: такий логін вже зайнятий!`); return; }
      }
    }
  }
  editUsersMode = false;
  loadAll();
}

async function deleteUser(id, dispName) {
  const hasOps = journal.some(j => j.responsible === dispName || j.outlet_from === dispName || j.outlet_to === dispName);
  if (hasOps) {
    if (confirm(`По користувачу "${dispName}" вже є операції в журналі. Перенести його в архів (UD_), щоб не зламати звіти?`)) {
      await db.from("users").update({ is_active: false }).eq("id", id);
      loadAll();
    }
  } else {
    if (confirm(`Видалити користувача "${dispName}" з бази назавжди?`)) {
      await db.from("users").delete().eq("id", id);
      loadAll();
    }
  }
}

async function restoreUser(id) {
  await db.from("users").update({ is_active: true }).eq("id", id);
  loadAll();
}

async function hardDeleteUser(id) {
  if (confirm("Знищити запис з бази назавжди?")) {
    await db.from("users").delete().eq("id", id);
    loadAll();
  }
}

async function addOutlet() {
  const name = document.getElementById("newTtName").value.trim(), base_price = +document.getElementById("newTtPrice").value, has_cashless = document.getElementById("newTtCashless").value === "true", default_seller = document.getElementById("newTtSeller").value.trim() || null;
  if (name) { await db.from("outlets").insert({ name, base_price, has_cashless, default_seller }); loadAll(); }
}

async function addSimple(table, inpId) {
  const name = document.getElementById(inpId).value.trim();
  if (name) { await db.from(table).insert({ name }); loadAll(); }
}

async function addRate() {
  const seller_id = +document.getElementById("rateSeller").value, effective_date = document.getElementById("rateDate").value, fixed_rate = +document.getElementById("rateFixed").value, percent_rate = +document.getElementById("ratePct").value;
  if (seller_id) { await db.from("salary_rates").insert({ seller_id, effective_date, fixed_rate, percent_rate }); loadAll(); }
}

async function addFixedExp() {
  const oVal = document.getElementById("fixTt").value, outlet_id = oVal ? +oVal : null, category_name = document.getElementById("fixCat").value.trim(), monthly_amount = +document.getElementById("fixSum").value, effective_date = document.getElementById("fixDate").value;
  if (category_name && monthly_amount > 0) { await db.from("fixed_expenses").insert({ outlet_id, category_name, monthly_amount, effective_date }); alert("Місячний тариф збережено!"); loadAll(); }
}
