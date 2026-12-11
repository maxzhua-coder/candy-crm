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

function openAddRateModal() {
  if (!sellers.length) return alert("Спочатку додайте хоча б одного продавця!");
  const sOpts = sellers.map(s => `<option value="${s.id}">${s.name}</option>`).join("");
  const today = new Date().toISOString().slice(0, 10);
  document.getElementById("modalBody").innerHTML = `
    <h3 style="margin-top:0">Нова ставка мотивації</h3>
    <div class="form-group"><label>Дата початку дії</label><input id="mrDate" type="date" value="${today}"></div>
    <div class="form-group"><label>Продавець</label><select id="mrSel">${sOpts}</select></div>
    <div class="row2">
      <div class="form-group"><label>Ставка за вихід (грн)</label><input id="mrFix" type="number" value="0"></div>
      <div class="form-group"><label>Відсоток від каси (+%)</label><input id="mrPct" type="number" step="0.5" value="0"></div>
    </div>
    <div class="form-group"><label>Мінімалка за день (грн)</label><input id="mrMin" type="number" value="0"></div>
    <div id="mrErr" style="color:red; font-size:13px; margin-top:6px"></div>
    <div style="margin-top:14px; display:flex; gap:6px">
      <button class="btn btn-green" onclick="saveNewRate()">Зберегти</button>
      <button class="btn btn-gray" onclick="closeModal()">Відміна</button>
    </div>`;
  document.getElementById("modalBg").style.display = "flex";
}

function renderSellersTab() {
  const isAdmin = curUser && curUser.role === "admin";
  const today = new Date().toISOString().slice(0, 10);

  // Знаходимо ID найсвіжішої ставки для кожного продавця
  const latestRateIds = new Set();
  allSellers.forEach(s => {
    const sRates = rates
      .filter(r => r.seller_id === s.id)
      .sort((a, b) => b.effective_date.localeCompare(a.effective_date) || b.id - a.id);
    const activeToday = sRates.find(r => r.effective_date <= today) || sRates[0];
    if (activeToday) latestRateIds.add(activeToday.id);
  });

  const visible = allSellers
    .filter(s => s.is_active || showDeletedSellers)
    .sort((a, b) => (a.is_active === b.is_active) ? (a.id - b.id) : (a.is_active ? -1 : 1));

  let selRows = "";
  if (!editSellersMode || !isAdmin) {
    selRows = visible.map(s => {
      const p = s.is_active ? "" : "UD_";
      const sRates = rates.filter(r => r.seller_id === s.id);
      const hasValidRate = sRates.some(r => (+r.fixed_rate > 0 || +r.percent_rate > 0 || +r.min_daily > 0));
      let st = "";
      if (!s.is_active) st = "style='color:#94a3b8; background:#f8fafc;'";
      else if (!hasValidRate) st = "class='deleted'";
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
    rateRows = rates.map(r => {
      const sel = allSellers.find(s => s.id === r.seller_id);
      const selName = sel ? (sel.is_active ? sel.name : `UD_${sel.name}`) : "—";
      const cls = latestRateIds.has(r.id) ? "class='posted'" : "";
      return `<tr ${cls}><td>${r.effective_date}</td><td><b>${selName}</b></td><td>${r.fixed_rate} грн</td><td>${r.percent_rate}%</td><td>${r.min_daily || 0} грн</td></tr>`;
    }).join("");
  } else {
    rateRows = rates.map(r => {
      const sOpts = allSellers.map(s => `<option value="${s.id}" ${r.seller_id===s.id?'selected':''}>${s.name}</option>`).join("");
      return `<tr>
        <td><input id="erDate_${r.id}" type="date" style="width:auto" value="${r.effective_date}"></td>
        <td><select id="erSel_${r.id}">${sOpts}</select></td>
        <td><input id="erFix_${r.id}" type="number" style="width:75px" value="${r.fixed_rate}"></td>
        <td><input id="erPct_${r.id}" type="number" style="width:65px" step="0.5" value="${r.percent_rate}"></td>
        <td><input id="erMin_${r.id}" type="number" style="width:75px" value="${r.min_daily || 0}"></td>
        <td><button class="btn btn-red" style="padding:4px 8px" onclick="deleteRate(${r.id})">Вид.</button></td>
      </tr>`;
    }).join("");
  }

  const rateActions = !isAdmin ? "" : (!editRatesMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="editRatesMode=true; renderSettings();">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" onclick="openAddRateModal()">+ Додати</button><button class="btn btn-green" onclick="saveAllRates()">Готово</button><button class="btn btn-gray" onclick="editRatesMode=false; renderSettings();">Відміна</button></div>`);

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
      <tr><th>Дата</th><th>Продавець</th><th>Ставка</th><th>+%</th><th>Мін. за день</th>${(editRatesMode && isAdmin)?'<th>Дії</th>':''}</tr>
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

async function saveNewRate() {
  const effective_date = document.getElementById("mrDate").value;
  const seller_id = +document.getElementById("mrSel").value;
  const fixed_rate = +document.getElementById("mrFix").value || 0;
  const percent_rate = +document.getElementById("mrPct").value || 0;
  const min_daily = +document.getElementById("mrMin").value || 0;
  if (!effective_date || !seller_id) { document.getElementById("mrErr").innerText = "Заповніть дату та продавця!"; return; }
  await db.from("salary_rates").insert({ seller_id, effective_date, fixed_rate, percent_rate, min_daily });
  closeModal(); loadAll();
}

async function saveAllRates() {
  for (const r of rates) {
    const dEl = document.getElementById(`erDate_${r.id}`), sEl = document.getElementById(`erSel_${r.id}`);
    const fEl = document.getElementById(`erFix_${r.id}`), pEl = document.getElementById(`erPct_${r.id}`), mEl = document.getElementById(`erMin_${r.id}`);
    if (dEl && sEl && fEl && pEl && mEl && dEl.value) {
      await db.from("salary_rates").update({
        effective_date: dEl.value,
        seller_id: +sEl.value,
        fixed_rate: +fEl.value || 0,
        percent_rate: +pEl.value || 0,
        min_daily: +mEl.value || 0
      }).eq("id", r.id);
    }
  }
  editRatesMode = false; loadAll();
}

async function deleteRate(id) {
  if (confirm("Видалити цей запис мотивації?")) { await db.from("salary_rates").delete().eq("id", id); loadAll(); }
}
