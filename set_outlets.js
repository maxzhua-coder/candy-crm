let editOutletsMode = false, showDeletedOutlets = false, editPricesMode = false, draftOutlets = null, draftPrices = null;

function startEditOutlets() {
  editOutletsMode = true;
  draftOutlets = allOutlets.map(o => ({ ...o, _isNew: false, _toHardDelete: false }));
  renderSettings();
}

function cancelEditOutlets() {
  editOutletsMode = false;
  draftOutlets = null;
  renderSettings();
}

function syncOutletsDraftInputs() {
  if (!draftOutlets) return;
  draftOutlets.forEach(o => {
    const n = document.getElementById(`eoName_${o.id}`);
    const sh = document.getElementById(`eoShort_${o.id}`);
    const col = document.getElementById(`eoColor_${o.id}`);
    const pct = document.getElementById(`eoPct_${o.id}`);
    const tr = document.getElementById(`eoTermResp_${o.id}`);
    const s = document.getElementById(`eoSel_${o.id}`);
    const f = document.getElementById(`eoFee_${o.id}`);
    if (n) o.name = n.value;
    if (sh) o.short_name = sh.value;
    if (col) o.badge_color = col.value;
    if (pct) {
      o.cashless_fee_pct = parseNum(pct.value);
      o.has_cashless = o.cashless_fee_pct > 0;
    }
    if (tr) o.terminal_responsible = tr.value || null;
    if (s) o.default_seller = s.value || null;
    if (f) o.daily_fee = parseNum(f.value);
  });
}

function hasOutletsChanges() {
  if (!draftOutlets) return false;
  syncOutletsDraftInputs();
  if (draftOutlets.length !== allOutlets.length) return true;
  for (const o of draftOutlets) {
    if (o._isNew || o._toHardDelete) return true;
    const orig = allOutlets.find(x => x.id === o.id);
    if (!orig) return true;
    if (orig.name !== o.name.trim()
      || (orig.short_name || "") !== (o.short_name || "").trim()
      || (orig.badge_color || "") !== (o.badge_color || "")
      || (+orig.cashless_fee_pct || 0) !== (+o.cashless_fee_pct || 0)
      || (orig.terminal_responsible || null) !== (o.terminal_responsible || null)
      || (orig.default_seller || null) !== (o.default_seller || null)
      || (+orig.daily_fee || 0) !== (+o.daily_fee || 0)
      || orig.is_active !== o.is_active) return true;
  }
  return false;
}

function startEditPrices() {
  editPricesMode = true;
  draftPrices = outletPrices.map(p => ({ ...p, _isNew: false, _toHardDelete: false }));
  renderSettings();
}

function cancelEditPrices() {
  editPricesMode = false;
  draftPrices = null;
  renderSettings();
}

function syncPricesDraftInputs() {
  if (!draftPrices) return;
  draftPrices.forEach(p => {
    const d = document.getElementById(`epDate_${p.id}`);
    const t = document.getElementById(`epTt_${p.id}`);
    const pr = document.getElementById(`epPrice_${p.id}`);
    if (d) p.effective_date = d.value;
    if (t) p.outlet_id = +t.value;
    if (pr) p.price = parseNum(pr.value);
  });
}

function hasPricesChanges() {
  if (!draftPrices) return false;
  syncPricesDraftInputs();
  if (draftPrices.length !== outletPrices.length) return true;
  for (const p of draftPrices) {
    if (p._isNew || p._toHardDelete) return true;
    const orig = outletPrices.find(x => x.id === p.id);
    if (!orig) return true;
    if (orig.effective_date !== p.effective_date || +orig.outlet_id !== +p.outlet_id || +orig.price !== +p.price) return true;
  }
  return false;
}
function openAddOutletModal() {
  syncOutletsDraftInputs();
  const sOpts = `<option value="">— Не вибрано —</option>` + sellers.map(s => `<option value="${s.name}">${s.name}</option>`).join("");
  const uOpts = `<option value="">— Не вибрано —</option>` + users.map(u => `<option value="${u.display_name}">${u.display_name}</option>`).join("");
  openAppModal({
    title: "Нова торгова точка (ТТ)",
    bodyHtml: `
      <div class="row2">
        <div class="form-group"><label>Назва ТТ (повна)</label><input id="moName" autocomplete="off"></div>
        <div class="form-group"><label>Скорочення (для тел.)</label><input id="moShort" maxlength="5" autocomplete="off"></div>
      </div>
      <div class="row2">
        <div class="form-group"><label>Комісія терміналу (%)</label><input id="moPct" class="num-only" value=""></div>
        <div class="form-group"><label>Відповід. за термінал</label><select id="moTermResp">${uOpts}</select></div>
      </div>
      <div class="row2">
        <div class="form-group"><label>Колір у ЖО</label>${buildColorSelectHtml("moColor", "")}</div>
        <div class="form-group"><label>Місце (грн/день)</label><input id="moFee" class="num-only" value=""></div>
      </div>
      <div class="form-group"><label>Продавець</label><select id="moSeller">${sOpts}</select></div>
      <div id="moErr" style="color:red; font-size:13px; margin-top:6px"></div>`,
    buttons: [
      { text: "Зберегти", type: "green", primary: true, onClick: addOutletToDraft },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      const inp = document.getElementById("moName");
      if (inp) inp.focus();
    }
  });
}

function addOutletToDraft() {
  const name = document.getElementById("moName").value.trim();
  const short_name = document.getElementById("moShort").value.trim();
  const badge_color = document.getElementById("moColor").value;
  const cashless_fee_pct = parseNum(document.getElementById("moPct").value);
  const has_cashless = cashless_fee_pct > 0;
  const terminal_responsible = document.getElementById("moTermResp").value || null;
  const default_seller = document.getElementById("moSeller").value || null;
  const daily_fee = parseNum(document.getElementById("moFee").value);
  if (!name) { document.getElementById("moErr").innerText = "Введіть назву ТТ!"; return; }
  if (draftOutlets.some(o => !o._toHardDelete && o.name.trim().toLowerCase() === name.toLowerCase())) {
    document.getElementById("moErr").innerText = "Така точка вже є у списку!"; return;
  }
  if (default_seller) {
    draftOutlets.forEach(o => { if (o.default_seller === default_seller) o.default_seller = null; });
  }
  draftOutlets.push({ id: "new_" + Date.now(), name, short_name, badge_color, cashless_fee_pct, has_cashless, terminal_responsible, default_seller, daily_fee, is_active: true, _isNew: true, _toHardDelete: false });
  closeAppModal();
  renderSettings();
}

function openAddPriceModal() {
  syncPricesDraftInputs();
  if (!outlets.length) {
    showAlertModal("Спочатку додайте хоча б одну торгову точку!", "Немає торгових точок");
    return;
  }
  const ttOpts = outlets.map(o => `<option value="${o.id}">${o.name}</option>`).join("");
  const today = new Date().toISOString().slice(0, 10);
  openAppModal({
    title: "Нова основна ціна",
    bodyHtml: `
      <div class="form-group"><label>Дата початку дії</label><input id="mpDate" type="date" value="${today}"></div>
      <div class="form-group"><label>Торгова точка (ТТ)</label><select id="mpTt">${ttOpts}</select></div>
      <div class="form-group"><label>Ціна за 1 кг (грн)</label><input id="mpPrice" type="number" step="1"></div>
      <div id="mpErr" style="color:red; font-size:13px; margin-top:6px"></div>`,
    buttons: [
      { text: "Зберегти", type: "green", primary: true, onClick: addPriceToDraft },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      const inp = document.getElementById("mpPrice");
      if (inp) inp.focus();
    }
  });
}

function addPriceToDraft() {
  const effective_date = document.getElementById("mpDate").value;
  const outlet_id = +document.getElementById("mpTt").value;
  const price = parseNum(document.getElementById("mpPrice").value);
  if (!effective_date || !outlet_id || price <= 0) { document.getElementById("mpErr").innerText = "Заповніть усі поля коректно!"; return; }
  draftPrices.unshift({ id: "new_" + Date.now(), outlet_id, effective_date, price, _isNew: true, _toHardDelete: false });
  closeAppModal();
  renderSettings();
}
function renderOutletsTab() {
  const isAdmin = curUser && curUser.role === "admin";
  const sourceTt = (editOutletsMode && isAdmin && draftOutlets) ? draftOutlets : allOutlets;
  const visible = sourceTt
    .filter(o => !o._toHardDelete && (o.is_active || showDeletedOutlets))
    .sort((a, b) => (a.is_active === b.is_active) ? String(a.id).localeCompare(String(b.id), undefined, { numeric: true }) : (a.is_active ? -1 : 1));

  let ttRows = "";
  if (!editOutletsMode || !isAdmin) {
    ttRows = visible.map(o => {
      const p = o.is_active ? "" : "UD_";
      const st = o.is_active ? "" : "style='color:#94a3b8; background:#f8fafc;'";
      const colStyle = (o.is_active && o.badge_color) ? `style="background:${o.badge_color}; text-align:center;"` : `style="text-align:center;"`;
      const pctVal = +o.cashless_fee_pct || 0;
      return `<tr ${st}>
        <td><b>${p}${o.name}</b></td>
        <td style="text-align:center">${o.short_name || "—"}</td>
        <td ${colStyle}>${o.badge_color ? "●" : "—"}</td>
        <td style="text-align:right">${pctVal}</td>
        <td>${o.terminal_responsible || "—"}</td>
        <td>${o.default_seller || '—'}</td>
        <td style="text-align:right">${o.daily_fee || 0}</td>
      </tr>`;
    }).join("");
  } else {
    ttRows = visible.map(o => {
      const pctVal = +o.cashless_fee_pct || 0;
      if (!o.is_active) {
        return `<tr style="color:#94a3b8; background:#f8fafc;">
          <td>UD_${o.name}</td>
          <td style="text-align:center">${o.short_name || "—"}</td>
          <td style="text-align:center">—</td>
          <td style="text-align:right">${pctVal}</td>
          <td>${o.terminal_responsible || "—"}</td>
          <td>${o.default_seller || '—'}</td>
          <td style="text-align:right">${o.daily_fee || 0}</td>
          <td><button class="btn btn-blue" style="padding:4px 8px" onclick="restoreOutletDraft('${o.id}')">Відновити</button> <button class="btn btn-red" style="padding:4px 8px" onclick="hardDeleteOutletDraft('${o.id}')">Знищити</button></td>
        </tr>`;
      }
      const sOpts = `<option value="">—</option>` + sellers.map(s => `<option value="${s.name}" ${o.default_seller===s.name?'selected':''}>${s.name}</option>`).join("");
      const uOpts = `<option value="">—</option>` + users.map(u => `<option value="${u.display_name}" ${o.terminal_responsible===u.display_name?'selected':''}>${u.display_name}</option>`).join("");
      return `<tr>
        <td><input id="eoName_${o.id}" value="${o.name}"></td>
        <td><input id="eoShort_${o.id}" maxlength="5" style="width:55px; text-align:center" value="${o.short_name || ''}"></td>
        <td>${buildColorSelectHtml(`eoColor_${o.id}`, o.badge_color, "width:95px; padding:4px;")}</td>
        <td><input id="eoPct_${o.id}" type="number" step="0.1" style="width:60px" value="${pctVal}"></td>
        <td><select id="eoTermResp_${o.id}">${uOpts}</select></td>
        <td><select id="eoSel_${o.id}" onchange="onDraftOutletSellerChange('${o.id}', this.value)">${sOpts}</select></td>
        <td><input id="eoFee_${o.id}" type="number" style="width:65px" value="${o.daily_fee || 0}"></td>
        <td><button class="btn btn-red" style="padding:4px 8px" onclick="deleteOutletDraft('${o.id}')">Вид.</button></td>
      </tr>`;
    }).join("");
  }

  const ttActions = !isAdmin ? "" : (!editOutletsMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="startEditOutlets()">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" onclick="openAddOutletModal()">+ Додати</button><button class="btn btn-green" onclick="saveAllOutlets()">Готово</button><button class="btn btn-gray" onclick="cancelEditOutlets()">Відміна</button></div>`);

  const sourcePr = (editPricesMode && isAdmin && draftPrices) ? draftPrices : outletPrices;
  const visiblePr = sourcePr.filter(p => !p._toHardDelete);

  let prRows = "";
  if (!editPricesMode || !isAdmin) {
    prRows = visiblePr.map(p => {
      const tt = allOutlets.find(o => o.id === p.outlet_id);
      const ttName = tt ? (tt.is_active ? tt.name : `UD_${tt.name}`) : "—";
      return `<tr><td>${fmtDate(p.effective_date)}</td><td><b>${ttName}</b></td><td style="text-align:right">${p.price}</td></tr>`;
    }).join("");
  } else {
    prRows = visiblePr.map(p => {
      const ttOpts = allOutlets.map(o => `<option value="${o.id}" ${p.outlet_id===o.id?'selected':''}>${o.name}</option>`).join("");
      return `<tr><td><input id="epDate_${p.id}" type="date" style="width:auto" value="${p.effective_date}"></td>
        <td><select id="epTt_${p.id}">${ttOpts}</select></td>
        <td><input id="epPrice_${p.id}" type="number" style="width:80px" value="${p.price}"></td>
        <td><button class="btn btn-red" style="padding:4px 8px" onclick="deletePriceDraft('${p.id}')">Вид.</button></td></tr>`;
    }).join("");
  }

  const prActions = !isAdmin ? "" : (!editPricesMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="startEditPrices()">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" onclick="openAddPriceModal()">+ Додати</button><button class="btn btn-green" onclick="saveAllPrices()">Готово</button><button class="btn btn-gray" onclick="cancelEditPrices()">Відміна</button></div>`);

  return `
    <h3 style="margin-top:0; margin-bottom:8px">Торгові точки (ТТ)</h3>
    <div style="margin-bottom:10px"><label style="font-size:13px; cursor:pointer"><input type="checkbox" ${showDeletedOutlets?'checked':''} onchange="syncOutletsDraftInputs(); showDeletedOutlets=this.checked; renderSettings();"> Показати видалені записи</label></div>
    ${ttActions}
    <div style="overflow-x:auto; max-width:100%;">
      <table class="tbl-compact">
        <tr><th>ТТ</th><th style="text-align:center">Скороч.</th><th style="text-align:center">Колір</th><th style="text-align:center">Терм.<br>%</th><th>Відп. терм.</th><th>Продавець</th><th style="text-align:center">Місце<br>грн</th>${(editOutletsMode && isAdmin)?'<th>Дії</th>':''}</tr>
        ${ttRows}
      </table>
    </div>
    <hr style="margin:18px 0">
    <h3 style="margin-top:0; margin-bottom:8px">Зміни основної ціни (1 кг)</h3>
    ${prActions}
    <div style="overflow-x:auto; max-width:100%;">
      <table class="tbl-compact">
        <tr><th>Дата</th><th>ТТ</th><th style="text-align:center">Ціна<br>грн</th>${(editPricesMode && isAdmin)?'<th>Дії</th>':''}</tr>
        ${prRows}
      </table>
    </div>`;
}

function onDraftOutletSellerChange(id, selName) {
  syncOutletsDraftInputs();
  if (selName) {
    draftOutlets.forEach(o => {
      if (String(o.id) !== String(id) && o.default_seller === selName) o.default_seller = null;
    });
    renderSettings();
  }
}

function deleteOutletDraft(id) {
  syncOutletsDraftInputs();
  const item = draftOutlets.find(o => String(o.id) === String(id));
  if (!item) return;
  if (item._isNew) {
    draftOutlets = draftOutlets.filter(o => String(o.id) !== String(id));
    renderSettings();
    return;
  }
  const orig = allOutlets.find(x => x.id === item.id) || item;
  const hasOps = journal.some(j => j.outlet_from === orig.name || j.outlet_to === orig.name);
  openConfirmModal({
    title: hasOps ? "Перенести в архів?" : "Видалення точки",
    message: hasOps ? `По точці "${item.name}" є операції. Перенести в архів (UD_)?` : `Видалити точку "${item.name}"?`,
    okText: hasOps ? "В архів" : "Видалити",
    cancelText: "Відміна",
    danger: !hasOps,
    onConfirm: () => {
      if (hasOps) {
        item.is_active = false;
        item.default_seller = null;
      } else {
        item._toHardDelete = true;
      }
      renderSettings();
    }
  });
}

function restoreOutletDraft(id) {
  syncOutletsDraftInputs();
  const item = draftOutlets.find(o => String(o.id) === String(id));
  if (item) { item.is_active = true; renderSettings(); }
}

function hardDeleteOutletDraft(id) {
  syncOutletsDraftInputs();
  const item = draftOutlets.find(o => String(o.id) === String(id));
  if (!item) return;
  const orig = allOutlets.find(x => x.id === item.id) || item;
  if (journal.some(j => j.outlet_from === orig.name || j.outlet_to === orig.name)) {
    showAlertModal(`Неможливо знищити "${item.name}", оскільки в журналі є операції!`, "Помилка");
    return;
  }
  openConfirmModal({
    title: "Знищення точки",
    message: "Знищити точку назавжди?",
    okText: "Знищити",
    cancelText: "Відміна",
    danger: true,
    onConfirm: () => {
      item._toHardDelete = true;
      renderSettings();
    }
  });
}

async function saveAllOutlets() {
  syncOutletsDraftInputs();
  for (const o of draftOutlets) {
    if (!o._toHardDelete && !o.name.trim()) {
      showAlertModal("Назва торгової точки не може бути порожньою!");
      return;
    }
  }

  for (const o of draftOutlets) {
    const pct = +o.cashless_fee_pct || 0;
    const hasCl = pct > 0;
    const termResp = o.terminal_responsible || null;
    if (o._isNew) {
      if (!o._toHardDelete) {
        if (o.default_seller) await db.from("outlets").update({ default_seller: null }).eq("default_seller", o.default_seller);
        const { error } = await db.from("outlets").insert({
          name: o.name.trim(),
          short_name: (o.short_name || "").trim() || null,
          badge_color: o.badge_color || null,
          cashless_fee_pct: pct,
          has_cashless: hasCl,
          terminal_responsible: termResp,
          default_seller: o.default_seller || null,
          daily_fee: +o.daily_fee || 0,
          is_active: true
        });
        if (error) { showAlertModal(`Помилка для "${o.name}": така точка вже існує!`); return; }
      }
      continue;
    }
    if (o._toHardDelete) {
      await db.from("outlets").delete().eq("id", o.id);
      continue;
    }
    const orig = allOutlets.find(x => x.id === o.id);
    const newName = o.name.trim();
    const newShort = (o.short_name || "").trim() || null;
    const newColor = o.badge_color || null;
    const selName = o.is_active ? (o.default_seller || null) : null;
    if (orig && (orig.name !== newName || (orig.short_name || null) !== newShort || (orig.badge_color || null) !== newColor || (+orig.cashless_fee_pct || 0) !== pct || (orig.terminal_responsible || null) !== termResp || (orig.default_seller || null) !== selName || (+orig.daily_fee || 0) !== (+o.daily_fee || 0) || orig.is_active !== o.is_active)) {
      if (selName) await db.from("outlets").update({ default_seller: null }).eq("default_seller", selName).neq("id", o.id);
      const { error } = await db.from("outlets").update({
        name: newName,
        short_name: newShort,
        badge_color: newColor,
        cashless_fee_pct: pct,
        has_cashless: hasCl,
        terminal_responsible: termResp,
        default_seller: selName,
        daily_fee: +o.daily_fee || 0,
        is_active: o.is_active
      }).eq("id", o.id);
      if (error) { showAlertModal(`Помилка для "${newName}": така назва вже існує!`); return; }
    }
  }

  editOutletsMode = false;
  draftOutlets = null;
  loadAll();
}

function deletePriceDraft(id) {
  syncPricesDraftInputs();
  const item = draftPrices.find(p => String(p.id) === String(id));
  if (!item) return;
  openConfirmModal({
    title: "Видалення ціни",
    message: "Видалити цей запис ціни?",
    okText: "Видалити",
    cancelText: "Відміна",
    danger: true,
    onConfirm: () => {
      if (item._isNew) draftPrices = draftPrices.filter(p => String(p.id) !== String(id));
      else item._toHardDelete = true;
      renderSettings();
    }
  });
}

async function saveAllPrices() {
  syncPricesDraftInputs();
  for (const p of draftPrices) {
    if (!p._toHardDelete && (!p.effective_date || +p.price <= 0)) {
      showAlertModal("Перевірте дату та ціну (вона має бути більшою за 0)!");
      return;
    }
  }

  for (const p of draftPrices) {
    if (p._isNew) {
      if (!p._toHardDelete) {
        await db.from("outlet_prices").insert({ outlet_id: +p.outlet_id, effective_date: p.effective_date, price: +p.price });
      }
      continue;
    }
    if (p._toHardDelete) {
      await db.from("outlet_prices").delete().eq("id", p.id);
      continue;
    }
    const orig = outletPrices.find(x => x.id === p.id);
    if (orig && (orig.effective_date !== p.effective_date || +orig.outlet_id !== +p.outlet_id || +orig.price !== +p.price)) {
      await db.from("outlet_prices").update({ effective_date: p.effective_date, outlet_id: +p.outlet_id, price: +p.price }).eq("id", p.id);
    }
  }

  editPricesMode = false;
  draftPrices = null;
  loadAll();
}
