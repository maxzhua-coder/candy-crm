let editSellersMode = false, showDeletedSellers = false, editRatesMode = false;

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

function renderSellersTab() {
  const isAdmin = curUser && curUser.role === "admin";
  const visible = allSellers
    .filter(s => s.is_active || showDeletedSellers)
    .sort((a, b) => (a.is_active === b.is_active) ? (a.id - b.id) : (a.is_active ? -1 : 1));

  let selRows = "";
  if (!editSellersMode || !isAdmin) {
    selRows = visible.map(s => {
      const p = s.is_active ? "" : "UD_";
      const st = s.is_active ? "" : "style='color:#94a3b8; background:#f8fafc;'";
      const linkedTt = outlets.find(o => o.default_seller === s.name);
      return `<tr ${st}><td><b>${p}${s.name}</b></td><td>${linkedTt ? linkedTt.name : '—'}</td></tr>`;
    }).join("");
  } else {
    selRows = visible.map(s => {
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

  return `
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
    </table>`;
}
async function saveNewSeller() {
  const name = document.getElementById("msName").value.trim();
  const ttId = document.getElementById("msTt").value;
  if (!name) { document.getElementById("msErr").innerText = "Введіть ім'я продавця!"; return; }
  const { error } = await db.from("sellers").insert({ name });
  if (error) { document.getElementById("msErr").innerText = "Такий продавець вже існує!"; return; }
  if (ttId) await db.from("outlets").update({ default_seller: name }).eq("id", +ttId);
  closeModal(); loadAll();
}

async function saveAllSellers() {
  for (const s of allSellers.filter(s => s.is_active)) {
    const nEl = document.getElementById(`esName_${s.id}`), ttEl = document.getElementById(`esTt_${s.id}`);
    if (nEl && ttEl && nEl.value.trim()) {
      const newName = nEl.value.trim(), newTtId = ttEl.value ? +ttEl.value : null;
      await db.from("sellers").update({ name: newName }).eq("id", s.id);
      await db.from("outlets").update({ default_seller: null }).eq("default_seller", s.name);
      if (newTtId) await db.from("outlets").update({ default_seller: newName }).eq("id", newTtId);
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
    const fEl = document.getElementById(`erFix_${s.id}`), pEl = document.getElementById(`erPct_${s.id}`), mEl = document.getElementById(`erMin_${s.id}`);
    if (fEl && pEl && mEl) {
      const fixed_rate = +fEl.value || 0, percent_rate = +pEl.value || 0, min_daily = +mEl.value || 0;
      const existing = rates.find(rt => rt.seller_id === s.id);
      if (existing) await db.from("salary_rates").update({ fixed_rate, percent_rate, min_daily }).eq("id", existing.id);
      else await db.from("salary_rates").insert({ seller_id: s.id, effective_date: "2020-01-01", fixed_rate, percent_rate, min_daily });
    }
  }
  editRatesMode = false; loadAll();
}
