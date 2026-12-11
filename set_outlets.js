let editOutletsMode = false, showDeletedOutlets = false, editPricesMode = false;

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

function renderOutletsTab() {
  const isAdmin = curUser && curUser.role === "admin";
  const visible = allOutlets
    .filter(o => o.is_active || showDeletedOutlets)
    .sort((a, b) => (a.is_active === b.is_active) ? (a.id - b.id) : (a.is_active ? -1 : 1));

  let ttRows = "";
  if (!editOutletsMode || !isAdmin) {
    ttRows = visible.map(o => {
      const p = o.is_active ? "" : "UD_";
      const st = o.is_active ? "" : "style='color:#94a3b8; background:#f8fafc;'";
      return `<tr ${st}><td><b>${p}${o.name}</b></td><td style="text-align:center">${o.has_cashless ? 'Так' : 'Ні'}</td><td>${o.default_seller || '—'}</td><td>${o.daily_fee || 0} грн</td></tr>`;
    }).join("");
  } else {
    ttRows = visible.map(o => {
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
      return `<tr><td>${fmtDate(p.effective_date)}</td><td><b>${ttName}</b></td><td>${p.price} грн</td></tr>`;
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

  return `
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
    </table>`;
}

async function saveNewOutlet() {
  const name = document.getElementById("moName").value.trim();
  const has_cashless = document.getElementById("moCashless").value === "true";
  const default_seller = document.getElementById("moSeller").value || null;
  const daily_fee = +document.getElementById("moFee").value || 0;
  if (!name) { document.getElementById("moErr").innerText = "Введіть назву ТТ!"; return; }
  if (default_seller) await db.from("outlets").update({ default_seller: null }).eq("default_seller", default_seller);
  const { error } = await db.from("outlets").insert({ name, has_cashless, default_seller, daily_fee });
  if (error) { document.getElementById("moErr").innerText = "Така точка вже існує!"; return; }
  closeModal(); loadAll();
}

async function saveAllOutlets() {
  for (const o of allOutlets.filter(o => o.is_active)) {
    const n = document.getElementById(`eoName_${o.id}`), c = document.getElementById(`eoCash_${o.id}`), s = document.getElementById(`eoSel_${o.id}`), f = document.getElementById(`eoFee_${o.id}`);
    if (n && c && s && f && n.value.trim()) {
      const selName = s.value || null;
      if (selName) await db.from("outlets").update({ default_seller: null }).eq("default_seller", selName).neq("id", o.id);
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
  const effective_date = document.getElementById("mpDate").value, outlet_id = +document.getElementById("mpTt").value, price = +document.getElementById("mpPrice").value;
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
