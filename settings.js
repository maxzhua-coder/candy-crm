let activeSetTab = "stUsers";
let editUsersMode = false, showDeletedUsers = false;
let editOutletsMode = false, showDeletedOutlets = false, editPricesMode = false;
let editSellersMode = false, showDeletedSellers = false, editRatesMode = false;

function showSetTab(id, btn) {
  activeSetTab = id;
  editUsersMode = false; editOutletsMode = false; editPricesMode = false;
  editSellersMode = false; editRatesMode = false;
  ["stUsers", "stOutlets", "stSellers", "stSuppliers", "stExpenses"].forEach(t => {
    document.getElementById(t).classList.add("hidden");
  });
  document.getElementById(id).classList.remove("hidden");
  document.querySelectorAll(".set-menu button").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
}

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

function openAddOutletModal() {
  const sOpts = `<option value="">— Не вибрано —</option>` + sellers.map(s => `<option value="${s.name}">${s.name}</option>`).join("");
  document.getElementById("modalBody").innerHTML = `
    <h3 style="margin-top:0">Нова торгова точка (ТТ)</h3>
    <div class="form-group"><label>Назва ТТ</label><input id="moName" autocomplete="off" placeholder="Напр. Житній1"></div>
    <div class="form-group"><label>Безготівка (Термінал)</label>
      <select id="moCashless"><option value="true">Так</option><option value="false">Ні</option></select>
    </div>
    <div class="form-group"><label>Продавець за замовчуванням</label><select id="moSeller">${sOpts}</select></div>
    <div class="form-group"><label>Місце (щоденний збір, грн)</label><input id="moFee" type="number" value="0"></div>
    <div id="moErr" style="color:red; font-size:13px; margin-top:6px"></div>
    <div style="margin-top:14px; display:flex; gap:6px">
      <button class="btn btn-green" onclick="saveNewOutlet()">Зберегти</button>
      <button class="btn btn-gray" onclick="closeModal()">Відміна</button>
    </div>`;
  document.getElementById("modalBg").style.display = "flex";
}

function openAddPriceModal() {
  if (!outlets.length) return alert("Спочатку додайте хоча б одну торгову точку!");
  const ttOpts = outlets.map(o => `<option value="${o.id}">${o.name}</option>`).join("");
  const today = new Date().toISOString().slice(0, 10);
  document.getElementById("modalBody").innerHTML = `
    <h3 style="margin-top:0">Нова основна ціна</h3>
    <div class="form-group"><label>Дата початку дії</label><input id="mpDate" type="date" value="${today}"></div>
    <div class="form-group"><label>Торгова точка (ТТ)</label><select id="mpTt">${ttOpts}</select></div>
    <div class="form-group"><label>Ціна за 1 кг (грн)</label><input id="mpPrice" type="number" step="1" placeholder="Напр. 189"></div>
    <div id="mpErr" style="color:red; font-size:13px; margin-top:6px"></div>
    <div style="margin-top:14px; display:flex; gap:6px">
      <button class="btn btn-green" onclick="saveNewPrice()">Зберегти</button>
      <button class="btn btn-gray" onclick="closeModal()">Відміна</button>
    </div>`;
  document.getElementById("modalBg").style.display = "flex";
}

function openAddSellerModal() {
  const ttOpts = `<option value="">— Не закріплено —</option>` + outlets.map(o => `<option value="${o.id}">${o.name}</option>`).join("");
  document.getElementById("modalBody").innerHTML = `
    <h3 style="margin-top:0">Новий продавець</h3>
    <div class="form-group"><label>Ім'я продавця</label><input id="msName" autocomplete="off" placeholder="Напр. Лєна"></div>
    <div class="form-group"><label>Закріплена ТТ (необов'язково)</label><select id="msTt">${ttOpts}</select></div>
    <div id="msErr" style="color:red; font-size:13px; margin-top:6px"></div>
    <div style="margin-top:14px; display:flex; gap:6px">
      <button class="btn btn-green" onclick="saveNewSeller()">Зберегти</button>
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
      const st = u.is_active ? "" : "style='color:#94a3b8; background:#f8fafc;'";
      return `<tr ${st}><td><b>${prefix}${u.display_name}</b></td><td>${prefix}${u.username}</td><td style="text-align:center">${u.role === 'admin' ? 'Так' : 'Ні'}</td></tr>`;
    }).join("");
  } else {
    uRows = visibleUsers.map(u => {
      if (!u.is_active) {
        return `<tr style="color:#94a3b8; background:#f8fafc;"><td>UD_${u.display_name}</td><td>UD_${u.username}</td><td style="text-align:center">${u.role === 'admin' ? 'Так' : 'Ні'}</td>
          <td><button class="btn btn-blue" style="padding:4px 8px" onclick="restoreUser(${u.id})">Відновити</button> <button class="btn btn-red" style="padding:4px 8px" onclick="hardDeleteUser(${u.id})">Знищити</button></td></tr>`;
      }
      return `<tr><td><input id="euName_${u.id}" value="${u.display_name}"></td><td><input id="euLogin_${u.id}" value="${u.username}"></td>
        <td style="text-align:center"><select id="euRole_${u.id}"><option value="admin" ${u.role==='admin'?'selected':''}>Так</option><option value="partner" ${u.role!=='admin'?'selected':''}>Ні</option></select></td>
        <td>${u.id !== curUser.id ? `<button class="btn btn-red" style="padding:4px 8px" onclick="deleteUser(${u.id}, '${u.display_name}')">Вид.</button>` : '<span style="color:#94a3b8; font-size:12px">Поточний</span>'}</td></tr>`;
    }).join("");
  }

  const uActions = !isAdmin ? "" : (!editUsersMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="editUsersMode=true; renderSettings();">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" onclick="openAddUserModal()">+ Додати</button><button class="btn btn-green" onclick="saveAllUsers()">Готово</button><button class="btn btn-gray" onclick="editUsersMode=false; renderSettings();">Відміна</button></div>`);

  const visibleOutlets = allOutlets
    .filter(o => o.is_active || showDeletedOutlets)
    .sort((a, b) => (a.is_active === b.is_active) ? (a.id - b.id) : (a.is_active ? -1 : 1));

  let ttRows = "";
  if (!editOutletsMode || !isAdmin) {
    ttRows = visibleOutlets.map(o => {
      const prefix = o.is_active ? "" : "UD_";
      const st = o.is_active ? "" : "style='color:#94a3b8; background:#f8fafc;'";
      return `<tr ${st}><td><b>${prefix}${o.name}</b></td><td style="text-align:center">${o.has_cashless ? 'Так' : 'Ні'}</td><td>${o.default_seller || '—'}</td><td>${o.daily_fee || 0} грн</td></tr>`;
    }).join("");
  } else {
    ttRows = visibleOutlets.map(o => {
      if (!o.is_active) {
        return `<tr style="color:#94a3b8; background:#f8fafc;"><td>UD_${o.name}</td><td style="text-align:center">${o.has_cashless ? 'Так' : 'Ні'}</td><td>${o.default_seller || '—'}</td><td>${o.daily_fee || 0} грн</td>
          <td><button class="btn btn-blue" style="padding:4px 8px" onclick="restoreOutlet(${o.id})">Відновити</button> <button class="btn btn-red" style="padding:4px 8px" onclick="hardDeleteOutlet(${o.id})">Знищити</button></td></tr>`;
      }
      const sOpts = `<option value="">—</option>` + sellers.map(s => `<option value="${s.name}" ${o.default_seller===s.name?'selected':''}>${s.name}</option>`).join("");
      return `<tr><td><input id="eoName_${o.id}" value="${o.name}"></td>
        <td style="text-align:center"><select id="eoCash_${o.id}"><option value="true" ${o.has_cashless?'selected':''}>Так</option><option value="false" ${!o.has_cashless?'selected':''}>Ні</option></select></td>
        <td><select id="eoSel_${o.id}">${sOpts}</select></td>
        <td><input id="eoFee_${o.id}" type="number" style="width:75px" value="${o.daily_fee || 0}"></td>
        <td><button class="btn btn-red" style="padding:4px 8px" onclick="deleteOutlet(${o.id}, '${o.name}')">Вид.</button></td></tr>`;
    }).join("");
  }

  const ttActions = !isAdmin ? "" : (!editOutletsMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="editOutletsMode=true; renderSettings();">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" onclick="openAddOutletModal()">+ Додати</button><button class="btn btn-green" onclick="saveAllOutlets()">Готово</button><button class="btn btn-gray" onclick="editOutletsMode=false; renderSettings();">Відміна</button></div>`);

  let prRows = "";
  if (!editPricesMode || !isAdmin) {
    prRows = outletPrices.map(p => {
      const tt = allOutlets.find(o => o.id === p.outlet_id);
      const ttName = tt ? (tt.is_active ? tt.name : `UD_${tt.name}`) : "—";
      return `<tr><td>${p.effective_date}</td><td><b>${ttName}</b></td><td>${p.price} грн</td></tr>`;
    }).join("");
  } else {
    prRows = outletPrices.map(p => {
      const ttOpts = allOutlets.map(o => `<option value="${o.id}" ${p.outlet_id===o.id?'selected':''}>${o.name}</option>`).join("");
      return `<tr><td><input id="epDate_${p.id}" type="date" style="width:auto" value="${p.effective_date}"></td>
        <td><select id="epTt_${p.id}">${ttOpts}</select></td>
        <td><input id="epPrice_${p.id}" type="number" style="width:80px" value="${p.price}"></td>
        <td><button class="btn btn-red" style="padding:4px 8px" onclick="deletePrice(${p.id})">Вид.</button></td></tr>`;
    }).join("");
  }

  const prActions = !isAdmin ? "" : (!editPricesMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="editPricesMode=true; renderSettings();">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" onclick="openAddPriceModal()">+ Додати</button><button class="btn btn-green" onclick="saveAllPrices()">Готово</button><button class="btn btn-gray" onclick="editPricesMode=false; renderSettings();">Відміна</button></div>`);

  const visibleSellers = allSellers
    .filter(s => s.is_active || showDeletedSellers)
    .sort((a, b) => (a.is_active === b.is_active) ? (a.id - b.id) : (a.is_active ? -1 : 1));

  let selRows = "";
  if (!editSellersMode || !isAdmin) {
    selRows = visibleSellers.map(s => {
      const prefix = s.is_active ? "" : "UD_";
      const st = s.is_active ? "" : "style='color:#94a3b8; background:#f8fafc;'";
      const linkedTt = outlets.find(o => o.default_seller === s.name);
      return `<tr ${st}><td><b>${prefix}${s.name}</b></td><td>${linkedTt ? linkedTt.name : '—'}</td></tr>`;
    }).join("");
  } else {
    selRows = visibleSellers.map(s => {
      if (!s.is_active) {
        return `<tr style="color:#94a3b8; background:#f8fafc;"><td>UD_${s.name}</td><td>—</td>
          <td><button class="btn btn-blue" style="padding:4px 8px" onclick="restoreSeller(${s.id})">Відновити</button> <button class="btn btn-red" style="padding:4px 8px" onclick="hardDeleteSeller(${s.id})">Знищити</button></td></tr>`;
      }
      const linkedTt = outlets.find(o => o.default_seller === s.name);
      const ttOpts = `<option value="">—</option>` + outlets.map(o => `<option value="${o.id}" ${linkedTt && linkedTt.id===o.id?'selected':''}>${o.name}</option>`).join("");
      return `<tr><td><input id="esName_${s.id}" value="${s.name}"></td>
        <td><select id="esTt_${s.id}">${ttOpts}</select></td>
        <td><button class="btn btn-red" style="padding:4px 8px" onclick="deleteSeller(${s.id}, '${s.name}')">Вид.</button></td></tr>`;
    }).join("");
  }

  const selActions = !isAdmin ? "" : (!editSellersMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="editSellersMode=true; renderSettings();">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" onclick="openAddSellerModal()">+ Додати</button><button class="btn btn-green" onclick="saveAllSellers()">Готово</button><button class="btn btn-gray" onclick="editSellersMode=false; renderSettings();">Відміна</button></div>`);

  let rateRows = "";
  if (!editRatesMode || !isAdmin) {
    rateRows = sellers.map(s => {
      const r = rates.find(rt => rt.seller_id === s.id);
      return `<tr><td><b>${s.name}</b></td><td>${r ? r.fixed_rate : 0} грн</td><td>${r ? r.percent_rate : 0}%</td><td>${r ? (r.min_daily || 0) : 0} грн</td></tr>`;
    }).join("");
  } else {
    rateRows = sellers.map(s => {
      const r = rates.find(rt => rt.seller_id === s.id);
      return `<tr><td><b>${s.name}</b></td>
        <td><input id="erFix_${s.id}" type="number" style="width:75px" value="${r ? r.fixed_rate : 0}"></td>
        <td><input id="erPct_${s.id}" type="number" style="width:65px" step="0.5" value="${r ? r.percent_rate : 0}"></td>
        <td><input id="erMin_${s.id}" type="number" style="width:75px" value="${r ? (r.min_daily || 0) : 0}"></td></tr>`;
    }).join("");
  }

  const rateActions = !isAdmin ? "" : (!editRatesMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="editRatesMode=true; renderSettings();">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-green" onclick="saveAllRates()">Готово</button><button class="btn btn-gray" onclick="editRatesMode=false; renderSettings();">Відміна</button></div>`);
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
          <div style="margin-bottom:10px"><label style="font-size:13px; cursor:pointer"><input type="checkbox" ${showDeletedUsers?'checked':''} onchange="showDeletedUsers=this.checked; renderSettings();"> Показати видалені записи</label></div>
          ${uActions}
          <table class="tbl-compact">
            <tr><th>Ім'я</th><th>Логін</th><th style="width:110px; text-align:center">Адмін</th>${(editUsersMode && isAdmin)?'<th>Дії</th>':''}</tr>
            ${uRows}
          </table>
        </div>

        <div id="stOutlets" class="card ${activeSetTab==='stOutlets'?'':'hidden'}">
          <h3 style="margin-top:0; margin-bottom:8px">Торгові точки (ТТ)</h3>
          <div style="margin-bottom:10px"><label style="font-size:13px; cursor:pointer"><input type="checkbox" ${showDeletedOutlets?'checked':''} onchange="showDeletedOutlets=this.checked; renderSettings();"> Показати видалені записи</label></div>
          ${ttActions}
          <table class="tbl-compact">
            <tr><th>ТТ</th><th style="text-align:center">Безготівка</th><th>Продавець</th><th>Місце</th>${(editOutletsMode && isAdmin)?'<th>Дії</th>':''}</tr>
            ${ttRows}
          </table>
          <hr style="margin:18px 0">
          <h3 style="margin-top:0; margin-bottom:8px">Зміни основної ціни (1 кг)</h3>
          ${prActions}
          <table class="tbl-compact">
            <tr><th>Дата</th><th>ТТ</th><th>Ціна</th>${(editPricesMode && isAdmin)?'<th>Дії</th>':''}</tr>
            ${prRows}
          </table>
        </div>

        <div id="stSellers" class="card ${activeSetTab==='stSellers'?'':'hidden'}">
          <h3 style="margin-top:0; margin-bottom:8px">Продавці</h3>
          <div style="margin-bottom:10px"><label style="font-size:13px; cursor:pointer"><input type="checkbox" ${showDeletedSellers?'checked':''} onchange="showDeletedSellers=this.checked; renderSettings();"> Показати видалені записи</label></div>
          ${selActions}
          <table class="tbl-compact">
            <tr><th>Продавець</th><th>Закріплена ТТ</th>${(editSellersMode && isAdmin)?'<th>Дії</th>':''}</tr>
            ${selRows}
          </table>
          <hr style="margin:18px 0">
          <h3 style="margin-top:0; margin-bottom:8px">Мотивація продавців</h3>
          ${rateActions}
          <table class="tbl-compact">
            <tr><th>Продавець</th><th>Ставка</th><th>+%</th><th>Мін. за день</th></tr>
            ${rateRows}
          </table>
        </div>

        <div id="stSuppliers" class="card ${activeSetTab==='stSuppliers'?'':'hidden'}">
          <h3>Постачальники</h3>
          <table class="tbl-compact"><tr><th>Назва постачальника</th></tr>${supRows}</table><hr>
          <div class="row2"><input id="newSup" placeholder="Назва постачальника"><button class="btn btn-blue" onclick="addSimple('suppliers','newSup')">+ Додати постачальника</button></div>
        </div>

        <div id="stExpenses" class="card ${activeSetTab==='stExpenses'?'':'hidden'}">
          <h3>Види витрат та постійні місячні тарифи</h3>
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
async function saveNewOutlet() {
  const name = document.getElementById("moName").value.trim();
  const has_cashless = document.getElementById("moCashless").value === "true";
  const default_seller = document.getElementById("moSeller").value || null;
  const daily_fee = +document.getElementById("moFee").value || 0;
  if (!name) { document.getElementById("moErr").innerText = "Введіть назву ТТ!"; return; }
  if (default_seller) {
    await db.from("outlets").update({ default_seller: null }).eq("default_seller", default_seller);
  }
  const { error } = await db.from("outlets").insert({ name, has_cashless, default_seller, daily_fee });
  if (error) { document.getElementById("moErr").innerText = "Така точка вже існує!"; return; }
  closeModal(); loadAll();
}

async function saveAllOutlets() {
  for (const o of allOutlets.filter(o => o.is_active)) {
    const n = document.getElementById(`eoName_${o.id}`), c = document.getElementById(`eoCash_${o.id}`), s = document.getElementById(`eoSel_${o.id}`), f = document.getElementById(`eoFee_${o.id}`);
    if (n && c && s && f && n.value.trim()) {
      const selName = s.value || null;
      if (selName) {
        await db.from("outlets").update({ default_seller: null }).eq("default_seller", selName).neq("id", o.id);
      }
      await db.from("outlets").update({ name: n.value.trim(), has_cashless: c.value === "true", default_seller: selName, daily_fee: +f.value || 0 }).eq("id", o.id);
    }
  }
  editOutletsMode = false; loadAll();
}

async function deleteOutlet(id, name) {
  const hasOps = journal.some(j => j.outlet_from === name || j.outlet_to === name);
  if (hasOps) {
    if (confirm(`По точці "${name}" є операції. Перенести в архів (UD_)?`)) { await db.from("outlets").update({ is_active: false, default_seller: null }).eq("id", id); loadAll(); }
  } else if (confirm(`Видалити точку "${name}" назавжди?`)) { await db.from("outlets").delete().eq("id", id); loadAll(); }
}

async function restoreOutlet(id) { await db.from("outlets").update({ is_active: true }).eq("id", id); loadAll(); }
async function hardDeleteOutlet(id) { if (confirm("Знищити точку назавжди?")) { await db.from("outlets").delete().eq("id", id); loadAll(); } }

async function saveNewPrice() {
  const effective_date = document.getElementById("mpDate").value;
  const outlet_id = +document.getElementById("mpTt").value;
  const price = +document.getElementById("mpPrice").value;
  if (!effective_date || !outlet_id || price <= 0) { document.getElementById("mpErr").innerText = "Заповніть усі поля коректно!"; return; }
  await db.from("outlet_prices").insert({ outlet_id, effective_date, price });
  closeModal(); loadAll();
}

async function saveAllPrices() {
  for (const p of outletPrices) {
    const d = document.getElementById(`epDate_${p.id}`), t = document.getElementById(`epTt_${p.id}`), pr = document.getElementById(`epPrice_${p.id}`);
    if (d && t && pr && d.value && +pr.value > 0) {
      await db.from("outlet_prices").update({ effective_date: d.value, outlet_id: +t.value, price: +pr.value }).eq("id", p.id);
    }
  }
  editPricesMode = false; loadAll();
}

async function deletePrice(id) { if (confirm("Видалити цей запис ціни?")) { await db.from("outlet_prices").delete().eq("id", id); loadAll(); } }

async function saveNewSeller() {
  const name = document.getElementById("msName").value.trim();
  const ttId = document.getElementById("msTt").value;
  if (!name) { document.getElementById("msErr").innerText = "Введіть ім'я продавця!"; return; }
  const { error } = await db.from("sellers").insert({ name });
  if (error) { document.getElementById("msErr").innerText = "Такий продавець вже існує!"; return; }
  if (ttId) {
    await db.from("outlets").update({ default_seller: name }).eq("id", +ttId);
  }
  closeModal(); loadAll();
}

async function saveAllSellers() {
  for (const s of allSellers.filter(s => s.is_active)) {
    const nEl = document.getElementById(`esName_${s.id}`);
    const ttEl = document.getElementById(`esTt_${s.id}`);
    if (nEl && ttEl && nEl.value.trim()) {
      const newName = nEl.value.trim();
      const newTtId = ttEl.value ? +ttEl.value : null;
      await db.from("sellers").update({ name: newName }).eq("id", s.id);
      await db.from("outlets").update({ default_seller: null }).eq("default_seller", s.name);
      if (newTtId) {
        await db.from("outlets").update({ default_seller: newName }).eq("id", newTtId);
      }
    }
  }
  editSellersMode = false; loadAll();
}

async function deleteSeller(id, name) {
  const hasOps = journal.some(j => j.seller === name);
  await db.from("outlets").update({ default_seller: null }).eq("default_seller", name);
  if (hasOps) {
    if (confirm(`По продавцю "${name}" є зміни в журналі. Перенести в архів (UD_)?`)) { await db.from("sellers").update({ is_active: false }).eq("id", id); loadAll(); }
  } else if (confirm(`Видалити продавця "${name}" назавжди?`)) { await db.from("sellers").delete().eq("id", id); loadAll(); }
}

async function restoreSeller(id) { await db.from("sellers").update({ is_active: true }).eq("id", id); loadAll(); }
async function hardDeleteSeller(id) { if (confirm("Знищити запис назавжди?")) { await db.from("sellers").delete().eq("id", id); loadAll(); } }

async function saveAllRates() {
  for (const s of sellers) {
    const fEl = document.getElementById(`erFix_${s.id}`);
    const pEl = document.getElementById(`erPct_${s.id}`);
    const mEl = document.getElementById(`erMin_${s.id}`);
    if (fEl && pEl && mEl) {
      const fixed_rate = +fEl.value || 0;
      const percent_rate = +pEl.value || 0;
      const min_daily = +mEl.value || 0;
      const existing = rates.find(rt => rt.seller_id === s.id);
      if (existing) {
        await db.from("salary_rates").update({ fixed_rate, percent_rate, min_daily }).eq("id", existing.id);
      } else {
        await db.from("salary_rates").insert({ seller_id: s.id, effective_date: "2020-01-01", fixed_rate, percent_rate, min_daily });
      }
    }
  }
  editRatesMode = false; loadAll();
}

async function addSimple(table, inpId) {
  const name = document.getElementById(inpId).value.trim();
  if (name) { await db.from(table).insert({ name }); loadAll(); }
}

async function addFixedExp() {
  const oVal = document.getElementById("fixTt").value, outlet_id = oVal ? +oVal : null, category_name = document.getElementById("fixCat").value.trim(), monthly_amount = +document.getElementById("fixSum").value, effective_date = document.getElementById("fixDate").value;
  if (category_name && monthly_amount > 0) { await db.from("fixed_expenses").insert({ outlet_id, category_name, monthly_amount, effective_date }); alert("Місячний тариф збережено!"); loadAll(); }
}
