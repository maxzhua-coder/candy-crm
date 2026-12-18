let editSellersMode = false, showDeletedSellers = false, editRatesMode = false, draftSellers = null, draftRates = null;

function startEditSellers() {
  editSellersMode = true;
  draftSellers = allSellers.map(s => {
    const linkedTt = outlets.find(o => o.default_seller === s.name);
    return { ...s, _linkedTtId: linkedTt ? linkedTt.id : null, _origLinkedTtId: linkedTt ? linkedTt.id : null, _isNew: false, _toHardDelete: false };
  });
  renderSettings();
}

function cancelEditSellers() {
  editSellersMode = false;
  draftSellers = null;
  renderSettings();
}

function syncSellersDraftInputs() {
  if (!draftSellers) return;
  draftSellers.forEach(s => {
    const n = document.getElementById(`esName_${s.id}`);
    const tt = document.getElementById(`esTt_${s.id}`);
    if (n) s.name = n.value;
    if (tt) s._linkedTtId = tt.value ? +tt.value : null;
  });
}

function hasSellersChanges() {
  if (!draftSellers) return false;
  syncSellersDraftInputs();
  if (draftSellers.length !== allSellers.length) return true;
  for (const s of draftSellers) {
    if (s._isNew || s._toHardDelete) return true;
    const orig = allSellers.find(x => x.id === s.id);
    if (!orig) return true;
    if (orig.name !== s.name.trim() || orig.is_active !== s.is_active || (s._origLinkedTtId || null) !== (s._linkedTtId || null)) return true;
  }
  return false;
}

function startEditRates() {
  editRatesMode = true;
  draftRates = rates.map(r => ({ ...r, _isNew: false, _toHardDelete: false }));
  renderSettings();
}

function cancelEditRates() {
  editRatesMode = false;
  draftRates = null;
  renderSettings();
}

function syncRatesDraftInputs() {
  if (!draftRates) return;
  draftRates.forEach(r => {
    const d = document.getElementById(`erDate_${r.id}`);
    const s = document.getElementById(`erSel_${r.id}`);
    const f = document.getElementById(`erFix_${r.id}`);
    const p = document.getElementById(`erPct_${r.id}`);
    const m = document.getElementById(`erMin_${r.id}`);
    if (d) r.effective_date = d.value;
    if (s) r.seller_id = +s.value;
    if (f) r.fixed_rate = parseNum(f.value);
    if (p) r.percent_rate = parseNum(p.value);
    if (m) r.min_daily = parseNum(m.value);
  });
}

function hasRatesChanges() {
  if (!draftRates) return false;
  syncRatesDraftInputs();
  if (draftRates.length !== rates.length) return true;
  for (const r of draftRates) {
    if (r._isNew || r._toHardDelete) return true;
    const orig = rates.find(x => x.id === r.id);
    if (!orig) return true;
    if (orig.effective_date !== r.effective_date || +orig.seller_id !== +r.seller_id || (+orig.fixed_rate || 0) !== (+r.fixed_rate || 0) || (+orig.percent_rate || 0) !== (+r.percent_rate || 0) || (+orig.min_daily || 0) !== (+r.min_daily || 0)) return true;
  }
  return false;
}

function openAddSellerModal() {
  syncSellersDraftInputs();
  const ttOpts = `<option value="">— Не закріплено —</option>` + outlets.map(o => `<option value="${o.id}">${o.name}</option>`).join("");
  openAppModal({
    title: "Новий продавець",
    bodyHtml: `
      <div class="form-group"><label>Ім'я продавця</label><input id="msName" autocomplete="off"></div>
      <div class="form-group"><label>Закріплена ТТ (необов'язково)</label><select id="msTt">${ttOpts}</select></div>
      <div id="msErr" style="color:red; font-size:13px; margin-top:6px"></div>`,
    buttons: [
      { text: "Зберегти", type: "green", primary: true, onClick: addSellerToDraft },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      const inp = document.getElementById("msName");
      if (inp) inp.focus();
    }
  });
}

function addSellerToDraft() {
  const name = document.getElementById("msName").value.trim();
  const ttId = document.getElementById("msTt").value ? +document.getElementById("msTt").value : null;
  if (!name) { document.getElementById("msErr").innerText = "Введіть ім'я продавця!"; return; }
  if (draftSellers.some(s => !s._toHardDelete && s.name.trim().toLowerCase() === name.toLowerCase())) {
    document.getElementById("msErr").innerText = "Такий продавець вже є у списку!"; return; }
  if (ttId) {
    draftSellers.forEach(s => { if (s._linkedTtId === ttId) s._linkedTtId = null; });
  }
  draftSellers.push({ id: "new_" + Date.now(), name, is_active: true, _linkedTtId: ttId, _origLinkedTtId: null, _isNew: true, _toHardDelete: false });
  closeAppModal();
  renderSettings();
}

function openAddRateModal() {
  syncRatesDraftInputs();
  if (!sellers.length) {
    showAlertModal("Спочатку додайте хоча б одного продавця!", "Немає продавців");
    return;
  }
  const sOpts = sellers.map(s => `<option value="${s.id}">${s.name}</option>`).join("");
  const today = new Date().toISOString().slice(0, 10);
  openAppModal({
    title: "Нова ставка мотивації",
    bodyHtml: `
      <div class="form-group"><label>Дата початку дії</label><input id="mrDate" type="date" value="${today}"></div>
      <div class="form-group"><label>Продавець</label><select id="mrSel">${sOpts}</select></div>
      <div class="row2">
        <div class="form-group"><label>Ставка за вихід (грн)</label><input id="mrFix" type="number" value="0"></div>
        <div class="form-group"><label>Відсоток від каси (+%)</label><input id="mrPct" type="number" step="0.5" value="0"></div>
      </div>
      <div class="form-group"><label>Мінімалка за день (грн)</label><input id="mrMin" type="number" value="0"></div>
      <div id="mrErr" style="color:red; font-size:13px; margin-top:6px"></div>`,
    buttons: [
      { text: "Зберегти", type: "green", primary: true, onClick: addRateToDraft },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      const inp = document.getElementById("mrFix");
      if (inp) inp.focus();
    }
  });
}

function addRateToDraft() {
  const effective_date = document.getElementById("mrDate").value;
  const seller_id = +document.getElementById("mrSel").value;
  const fixed_rate = parseNum(document.getElementById("mrFix").value);
  const percent_rate = parseNum(document.getElementById("mrPct").value);
  const min_daily = parseNum(document.getElementById("mrMin").value);
  if (!effective_date || !seller_id) { document.getElementById("mrErr").innerText = "Заповніть дату та продавця!"; return; }
  draftRates.unshift({ id: "new_" + Date.now(), seller_id, effective_date, fixed_rate, percent_rate, min_daily, _isNew: true, _toHardDelete: false });
  closeAppModal();
  renderSettings();
}
function renderSellersTab() {
  const isAdmin = curUser && curUser.role === "admin";
  const today = new Date().toISOString().slice(0, 10);

  const latestRateIds = new Set();
  allSellers.forEach(s => {
    const sRates = rates
      .filter(r => r.seller_id === s.id)
      .sort((a, b) => b.effective_date.localeCompare(a.effective_date) || b.id - a.id);
    const activeToday = sRates.find(r => r.effective_date <= today) || sRates[0];
    if (activeToday) latestRateIds.add(activeToday.id);
  });

  const sourceSel = (editSellersMode && isAdmin && draftSellers) ? draftSellers : allSellers;
  const visible = sourceSel
    .filter(s => !s._toHardDelete && (s.is_active || showDeletedSellers))
    .sort((a, b) => (a.is_active === b.is_active) ? String(a.id).localeCompare(String(b.id), undefined, { numeric: true }) : (a.is_active ? -1 : 1));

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
          <td><button class="btn btn-blue" style="padding:4px 8px" onclick="restoreSellerDraft('${s.id}')">Відновити</button> <button class="btn btn-red" style="padding:4px 8px" onclick="hardDeleteSellerDraft('${s.id}')">Знищити</button></td></tr>`;
      }
      const ttOpts = `<option value="">—</option>` + outlets.map(o => `<option value="${o.id}" ${s._linkedTtId===o.id?'selected':''}>${o.name}</option>`).join("");
      return `<tr><td><input id="esName_${s.id}" value="${s.name}"></td>
        <td><select id="esTt_${s.id}" onchange="onDraftSellerTtChange('${s.id}', this.value)">${ttOpts}</select></td>
        <td><button class="btn btn-red" style="padding:4px 8px" onclick="deleteSellerDraft('${s.id}')">Вид.</button></td></tr>`;
    }).join("");
  }

  const selActions = !isAdmin ? "" : (!editSellersMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="startEditSellers()">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" onclick="openAddSellerModal()">+ Додати</button><button class="btn btn-green" onclick="saveAllSellers()">Готово</button><button class="btn btn-gray" onclick="cancelEditSellers()">Відміна</button></div>`);

  const sourceRates = (editRatesMode && isAdmin && draftRates) ? draftRates : rates;
  const visibleRates = sourceRates.filter(r => !r._toHardDelete);

  let rateRows = "";
  if (!editRatesMode || !isAdmin) {
    rateRows = visibleRates.map(r => {
      const sel = allSellers.find(s => s.id === r.seller_id);
      const selName = sel ? (sel.is_active ? sel.name : `UD_${sel.name}`) : "—";
      const cls = latestRateIds.has(r.id) ? "class='posted'" : "";
      return `<tr ${cls}><td>${fmtDate(r.effective_date)}</td><td><b>${selName}</b></td><td style="text-align:right">${r.fixed_rate}</td><td style="text-align:right">${r.percent_rate}</td><td style="text-align:right">${r.min_daily || 0}</td></tr>`;
    }).join("");
  } else {
    rateRows = visibleRates.map(r => {
      const sOpts = allSellers.map(s => `<option value="${s.id}" ${r.seller_id===s.id?'selected':''}>${s.name}</option>`).join("");
      return `<tr>
        <td><input id="erDate_${r.id}" type="date" style="width:auto" value="${r.effective_date}"></td>
        <td><select id="erSel_${r.id}">${sOpts}</select></td>
        <td><input id="erFix_${r.id}" type="number" style="width:75px" value="${r.fixed_rate}"></td>
        <td><input id="erPct_${r.id}" type="number" style="width:65px" step="0.5" value="${r.percent_rate}"></td>
        <td><input id="erMin_${r.id}" type="number" style="width:75px" value="${r.min_daily || 0}"></td>
        <td><button class="btn btn-red" style="padding:4px 8px" onclick="deleteRateDraft('${r.id}')">Вид.</button></td>
      </tr>`;
    }).join("");
  }

  const rateActions = !isAdmin ? "" : (!editRatesMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="startEditRates()">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" onclick="openAddRateModal()">+ Додати</button><button class="btn btn-green" onclick="saveAllRates()">Готово</button><button class="btn btn-gray" onclick="cancelEditRates()">Відміна</button></div>`);

  return `
    <h3 style="margin-top:0; margin-bottom:8px">Продавці</h3>
    <div style="margin-bottom:10px"><label style="font-size:13px; cursor:pointer"><input type="checkbox" ${showDeletedSellers?'checked':''} onchange="syncSellersDraftInputs(); showDeletedSellers=this.checked; renderSettings();"> Показати видалені записи</label></div>
    ${selActions}
    <div style="overflow-x:auto; max-width:100%;">
      <table class="tbl-compact">
        <tr><th>Продавець</th><th>Закріплена ТТ</th>${(editSellersMode && isAdmin)?'<th>Дії</th>':''}</tr>
        ${selRows}
      </table>
    </div>
    <hr style="margin:18px 0">
    <h3 style="margin-top:0; margin-bottom:8px">Мотивація продавців</h3>
    ${rateActions}
    <div style="overflow-x:auto; max-width:100%;">
      <table class="tbl-compact">
        <tr><th>Дата</th><th>Продавець</th><th style="text-align:center">Ставка<br>грн</th><th style="text-align:center">+%</th><th style="text-align:center">Мін.<br>за день<br>грн</th>${(editRatesMode && isAdmin)?'<th>Дії</th>':''}</tr>
        ${rateRows}
      </table>
    </div>`;
}
function onDraftSellerTtChange(id, val) {
  syncSellersDraftInputs();
  const ttId = val ? +val : null;
  if (ttId) {
    draftSellers.forEach(s => {
      if (String(s.id) !== String(id) && s._linkedTtId === ttId) s._linkedTtId = null;
    });
    renderSettings();
  }
}

function deleteSellerDraft(id) {
  syncSellersDraftInputs();
  const item = draftSellers.find(s => String(s.id) === String(id));
  if (!item) return;
  if (item._isNew) {
    draftSellers = draftSellers.filter(s => String(s.id) !== String(id));
    renderSettings();
    return;
  }
  const orig = allSellers.find(x => x.id === item.id) || item;
  const hasOps = journal.some(j => j.seller === orig.name);
  openConfirmModal({
    title: hasOps ? "Перенести в архів?" : "Видалення продавця",
    message: hasOps ? `По продавцю "${item.name}" є зміни в журналі. Перенести в архів (UD_)?` : `Видалити продавця "${item.name}"?`,
    okText: hasOps ? "В архів" : "Видалити",
    cancelText: "Відміна",
    danger: !hasOps,
    onConfirm: () => {
      if (hasOps) item.is_active = false;
      else item._toHardDelete = true;
      item._linkedTtId = null;
      renderSettings();
    }
  });
}

function restoreSellerDraft(id) {
  syncSellersDraftInputs();
  const item = draftSellers.find(s => String(s.id) === String(id));
  if (item) { item.is_active = true; renderSettings(); }
}

function hardDeleteSellerDraft(id) {
  syncSellersDraftInputs();
  const item = draftSellers.find(s => String(s.id) === String(id));
  if (!item) return;
  const orig = allSellers.find(x => x.id === item.id) || item;
  if (journal.some(j => j.seller === orig.name)) {
    showAlertModal(`Неможливо знищити "${item.name}", оскільки в журналі є операції!`, "Помилка");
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

async function saveAllSellers() {
  syncSellersDraftInputs();
  for (const s of draftSellers) {
    if (!s._toHardDelete && !s.name.trim()) {
      showAlertModal("Ім'я продавця не може бути порожнім!");
      return;
    }
  }

  for (const s of draftSellers) {
    if (s._isNew) {
      if (!s._toHardDelete) {
        const newName = s.name.trim();
        const { error } = await db.from("sellers").insert({ name: newName, is_active: true });
        if (error) { showAlertModal(`Помилка для "${newName}": такий продавець вже існує!`); return; }
        if (s._linkedTtId) {
          await db.from("outlets").update({ default_seller: null }).eq("default_seller", newName);
          await db.from("outlets").update({ default_seller: newName }).eq("id", s._linkedTtId);
        }
      }
      continue;
    }
    const orig = allSellers.find(x => x.id === s.id);
    if (s._toHardDelete) {
      if (orig) await db.from("outlets").update({ default_seller: null }).eq("default_seller", orig.name);
      await db.from("sellers").delete().eq("id", s.id);
      continue;
    }
    const newName = s.name.trim();
    const newTtId = s.is_active ? (s._linkedTtId || null) : null;
    if (orig && (orig.name !== newName || orig.is_active !== s.is_active || (s._origLinkedTtId || null) !== newTtId)) {
      const { error } = await db.from("sellers").update({ name: newName, is_active: s.is_active }).eq("id", s.id);
      if (error) { showAlertModal(`Помилка для "${newName}": така назва вже існує!`); return; }
      await db.from("outlets").update({ default_seller: null }).eq("default_seller", orig.name);
      if (newTtId) await db.from("outlets").update({ default_seller: newName }).eq("id", newTtId);
    }
  }

  editSellersMode = false;
  draftSellers = null;
  loadAll();
}

function deleteRateDraft(id) {
  syncRatesDraftInputs();
  const item = draftRates.find(r => String(r.id) === String(id));
  if (!item) return;
  openConfirmModal({
    title: "Видалення мотивації",
    message: "Видалити цей запис мотивації?",
    okText: "Видалити",
    cancelText: "Відміна",
    danger: true,
    onConfirm: () => {
      if (item._isNew) draftRates = draftRates.filter(r => String(r.id) !== String(id));
      else item._toHardDelete = true;
      renderSettings();
    }
  });
}

async function saveAllRates() {
  syncRatesDraftInputs();
  for (const r of draftRates) {
    if (!r._toHardDelete && (!r.effective_date || !r.seller_id)) {
      showAlertModal("Заповніть дату та продавця у всіх рядках мотивації!");
      return;
    }
  }

  for (const r of draftRates) {
    if (r._isNew) {
      if (!r._toHardDelete) {
        await db.from("salary_rates").insert({
          seller_id: +r.seller_id,
          effective_date: r.effective_date,
          fixed_rate: +r.fixed_rate || 0,
          percent_rate: +r.percent_rate || 0,
          min_daily: +r.min_daily || 0
        });
      }
      continue;
    }
    if (r._toHardDelete) {
      await db.from("salary_rates").delete().eq("id", r.id);
      continue;
    }
    const orig = rates.find(x => x.id === r.id);
    if (orig && (orig.effective_date !== r.effective_date || +orig.seller_id !== +r.seller_id || (+orig.fixed_rate || 0) !== (+r.fixed_rate || 0) || (+orig.percent_rate || 0) !== (+r.percent_rate || 0) || (+orig.min_daily || 0) !== (+r.min_daily || 0))) {
      await db.from("salary_rates").update({
        effective_date: r.effective_date,
        seller_id: +r.seller_id,
        fixed_rate: +r.fixed_rate || 0,
        percent_rate: +r.percent_rate || 0,
        min_daily: +r.min_daily || 0
      }).eq("id", r.id);
    }
  }

  editRatesMode = false;
  draftRates = null;
  loadAll();
}
