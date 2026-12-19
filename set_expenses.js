let editExpensesMode = false, showDeletedExpenses = false, fullExpensesCache = null, draftExpenses = null, draftExtraGroups = [], expenseCategories = [];

function getExpenseCalcMode(catObj) {
  if (!catObj) return "once";
  if (catObj.calc_mode === "avg3" || catObj.calc_mode === "last1" || catObj.calc_mode === "once") {
    return catObj.calc_mode;
  }
  const saved = localStorage.getItem("candy_exp_mode_" + catObj.id);
  if (saved === "avg3" || saved === "last1" || saved === "once") return saved;
  return "once";
}

function setExpenseCalcModeLocal(catId, mode) {
  if (!catId) return;
  localStorage.setItem("candy_exp_mode_" + catId, mode);
}

function getExpenseCalcModeLabel(mode) {
  if (mode === "avg3") return "3 міс.";
  if (mode === "last1") return "Ост. міс.";
  return "Разова";
}

async function syncExpensesCache() {
  const { data } = await db.from("expense_categories").select("*").order("id");
  if (data) {
    fullExpensesCache = data;
    expenseCategories = data
      .filter(c => c.is_active !== false)
      .sort((a, b) => (a.group_name || "Інші витрати").localeCompare(b.group_name || "Інші витрати", "uk") || a.name.localeCompare(b.name, "uk"));
  }
  renderSettings();
}

function getUnmappedExpenseItems() {
  if (!Array.isArray(journal)) return [];
  const known = new Set();
  (fullExpensesCache || []).forEach(c => {
    if (c.name && c.name.trim()) known.add(c.name.trim().toLowerCase());
  });

  const map = new Map();
  journal.forEach(j => {
    if (j.op_type !== "Витрата" || j.status === "deleted") return;
    const cat = (j.expense_category || "").trim();
    const comm = (j.comment || "").trim();

    if (cat && known.has(cat.toLowerCase())) return;

    let candidate = cat;
    if (!candidate && comm) {
      candidate = comm.includes(" // ") ? comm.split(" // ")[0].trim() : comm;
    }
    if (!candidate) return;
    if (known.has(candidate.toLowerCase())) return;

    const key = candidate.toLowerCase();
    if (!map.has(key)) {
      map.set(key, { name: candidate, count: 1 });
    } else {
      map.get(key).count++;
    }
  });

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, "uk"));
}

function updateExpensesAlertBadges() {
  const btnNavSet = document.getElementById("btnNavSet");
  if (!btnNavSet) return;
  const isAdmin = curUser && curUser.role === "admin";
  const count = isAdmin ? getUnmappedExpenseItems().length : 0;
  btnNavSet.innerHTML = count > 0
    ? `Довідники <span style="color:#ef4444; font-size:14px; font-weight:900;">●</span>`
    : `Довідники`;
}
function getAllDraftGroups() {
  const set = new Set();
  (draftExpenses || []).forEach(c => {
    if (!c._toHardDelete && (c.is_active !== false || showDeletedExpenses)) {
      const g = (c.group_name || "Інші витрати").trim();
      if (g) set.add(g);
    }
  });
  (draftExtraGroups || []).forEach(g => {
    if (g && g.trim()) set.add(g.trim());
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b, "uk"));
}

function getAllActiveGroups() {
  const set = new Set();
  (fullExpensesCache || []).forEach(c => {
    if (c.is_active !== false) {
      const g = (c.group_name || "Інші витрати").trim();
      if (g) set.add(g);
    }
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b, "uk"));
}

function openResolveUnmappedExpModal(rawName) {
  const groups = getAllActiveGroups();
  const groupOpts = groups.map(g => `<option value="${escAttr(g)}">${g}</option>`).join("");
  const selectHtml = groups.length > 0
    ? `<select id="mruGroupSel" onchange="onResolveExpGroupChange()" style="margin-bottom:6px;">
         ${groupOpts}
         <option value="__new__">+ Нова група...</option>
       </select>
       <input id="mruGroupNew" class="hidden" placeholder="Введіть назву нової групи" autocomplete="off">`
    : `<input id="mruGroupNew" placeholder="Наприклад: Господарські" autocomplete="off">`;

  openAppModal({
    title: "Рознести статтю витрат",
    bodyHtml: `
      <div class="form-group">
        <label>Назва статті витрат</label>
        <input id="mruName" value="${escAttr(rawName)}" autocomplete="off">
      </div>
      <div class="form-group">
        <label>Група витрат</label>
        ${selectHtml}
      </div>
      <div id="mruErr" style="color:red; font-size:13px; margin-top:6px"></div>`,
    buttons: [
      { text: "Зберегти", type: "green", primary: true, onClick: () => confirmResolveUnmappedExp(rawName) },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      const inp = document.getElementById(groups.length > 0 ? "mruGroupSel" : "mruGroupNew");
      if (inp) inp.focus();
    }
  });
}

function onResolveExpGroupChange() {
  const sel = document.getElementById("mruGroupSel");
  const newInp = document.getElementById("mruGroupNew");
  if (!sel || !newInp) return;
  if (sel.value === "__new__") {
    newInp.classList.remove("hidden");
    newInp.focus();
  } else {
    newInp.classList.add("hidden");
  }
}

async function confirmResolveUnmappedExp(rawName) {
  const name = document.getElementById("mruName").value.trim();
  const sel = document.getElementById("mruGroupSel");
  const newInp = document.getElementById("mruGroupNew");
  let group_name = "";
  if (sel && sel.value !== "__new__") group_name = sel.value.trim();
  else if (newInp) group_name = newInp.value.trim();

  if (!name) { document.getElementById("mruErr").innerText = "Введіть назву статті!"; return; }
  if (!group_name) { document.getElementById("mruErr").innerText = "Вкажіть групу витрат!"; return; }

  const exists = (fullExpensesCache || []).some(c => c.name.trim().toLowerCase() === name.toLowerCase());
  if (!exists) {
    const { error } = await db.from("expense_categories").insert({ group_name, name, is_active: true, is_frequent: false, is_cashless_fee: false });
    if (error) { document.getElementById("mruErr").innerText = "Помилка збереження: " + error.message; return; }
  }

  const targetLow = rawName.trim().toLowerCase();
  const matchingOps = journal.filter(j => {
    if (j.op_type !== "Витрата" || j.status === "deleted") return false;
    const cat = (j.expense_category || "").trim();
    const comm = (j.comment || "").trim();
    if (cat && cat.toLowerCase() === targetLow) return true;
    if (!cat && comm) {
      const left = comm.includes(" // ") ? comm.split(" // ")[0].trim() : comm;
      if (left.toLowerCase() === targetLow) return true;
    }
    return false;
  });

  for (const op of matchingOps) {
    const comm = (op.comment || "").trim();
    let newComm = name;
    if (comm.includes(" // ")) {
      const right = comm.slice(comm.indexOf(" // ") + 4).trim();
      newComm = (right && right.toLowerCase() !== name.toLowerCase()) ? `${name} // ${right}` : name;
    }
    await db.from("journal").update({ expense_category: name, comment: newComm }).eq("id", op.id);
  }

  closeAppModal();
  loadAll();
}
function startEditExpenses() {
  editExpensesMode = true;
  draftExpenses = (fullExpensesCache || []).map(c => ({
    ...c,
    group_name: c.group_name || "Інші витрати",
    is_frequent: !!c.is_frequent,
    is_cashless_fee: !!c.is_cashless_fee,
    calc_mode: getExpenseCalcMode(c),
    _isNew: false,
    _toHardDelete: false
  }));
  draftExtraGroups = [];
  renderSettings();
}

function cancelEditExpenses() {
  editExpensesMode = false;
  draftExpenses = null;
  draftExtraGroups = [];
  renderSettings();
}

function toggleDraftExpFrequent(id, checked) {
  const item = (draftExpenses || []).find(c => String(c.id) === String(id));
  if (item) item.is_frequent = checked;
}

function selectDraftExpCashlessFee(id) {
  (draftExpenses || []).forEach(c => {
    c.is_cashless_fee = (String(c.id) === String(id));
  });
  renderSettings();
}

function changeDraftExpCalcMode(id, mode) {
  const item = (draftExpenses || []).find(c => String(c.id) === String(id));
  if (item) item.calc_mode = mode;
}

function hasExpensesChanges() {
  if (!draftExpenses) return false;
  const base = fullExpensesCache || [];
  if (draftExpenses.length !== base.length) return true;
  for (const c of draftExpenses) {
    if (c._isNew || c._toHardDelete) return true;
    const orig = base.find(o => o.id === c.id);
    if (!orig) return true;
    const origGroup = (orig.group_name || "Інші витрати").trim();
    const curGroup = (c.group_name || "Інші витрати").trim();
    if (orig.name !== c.name.trim()
      || origGroup !== curGroup
      || !!orig.is_frequent !== !!c.is_frequent
      || !!orig.is_cashless_fee !== !!c.is_cashless_fee
      || getExpenseCalcMode(orig) !== (c.calc_mode || "once")
      || (orig.is_active !== false) !== (c.is_active !== false)) return true;
  }
  return false;
}

function openAddExpGroupModal() {
  openAppModal({
    title: "Нова група витрат",
    bodyHtml: `
      <div class="form-group">
        <label>Назва групи витрат</label>
        <input id="megName" autocomplete="off">
      </div>
      <div id="megErr" style="color:red; font-size:13px; margin-top:6px"></div>`,
    buttons: [
      { text: "Зберегти", type: "green", primary: true, onClick: confirmAddExpGroup },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      const inp = document.getElementById("megName");
      if (inp) inp.focus();
    }
  });
}

function confirmAddExpGroup() {
  const gName = document.getElementById("megName").value.trim();
  if (!gName) { document.getElementById("megErr").innerText = "Введіть назву групи!"; return; }
  const existing = getAllDraftGroups();
  if (existing.some(g => g.toLowerCase() === gName.toLowerCase())) {
    document.getElementById("megErr").innerText = "Така група вже існує!";
    return;
  }
  draftExtraGroups.push(gName);
  closeAppModal();
  renderSettings();
}

function openEditExpGroupModal(oldGroupName) {
  openAppModal({
    title: "Редагувати групу",
    bodyHtml: `
      <div class="form-group">
        <label>Назва групи витрат</label>
        <input id="megEditName" value="${escAttr(oldGroupName)}" autocomplete="off">
      </div>
      <div id="megEditErr" style="color:red; font-size:13px; margin-top:6px"></div>`,
    buttons: [
      { text: "Зберегти", type: "green", primary: true, onClick: () => confirmEditExpGroup(oldGroupName) },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      const inp = document.getElementById("megEditName");
      if (inp) { inp.focus(); inp.select(); }
    }
  });
}

function confirmEditExpGroup(oldGroupName) {
  const newName = document.getElementById("megEditName").value.trim();
  if (!newName) { document.getElementById("megEditErr").innerText = "Назва не може бути порожньою!"; return; }
  if (newName !== oldGroupName) {
    const existing = getAllDraftGroups();
    if (existing.some(g => g.toLowerCase() === newName.toLowerCase())) {
      document.getElementById("megEditErr").innerText = "Група з такою назвою вже існує!";
      return;
    }
    draftExpenses.forEach(c => {
      if ((c.group_name || "Інші витрати").trim() === oldGroupName) {
        c.group_name = newName;
      }
    });
    draftExtraGroups = draftExtraGroups.map(g => g === oldGroupName ? newName : g);
  }
  closeAppModal();
  renderSettings();
}
function openAddExpItemModal(groupName) {
  openAppModal({
    title: `Нова стаття (${groupName})`,
    bodyHtml: `
      <div class="form-group">
        <label>Назва статті витрат</label>
        <input id="meiName" autocomplete="off">
      </div>
      <div id="meiErr" style="color:red; font-size:13px; margin-top:6px"></div>`,
    buttons: [
      { text: "Зберегти", type: "green", primary: true, onClick: () => confirmAddExpItem(groupName) },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      const inp = document.getElementById("meiName");
      if (inp) inp.focus();
    }
  });
}

function confirmAddExpItem(groupName) {
  const name = document.getElementById("meiName").value.trim();
  if (!name) { document.getElementById("meiErr").innerText = "Введіть назву статті!"; return; }
  const exists = (draftExpenses || []).some(c => !c._toHardDelete && c.name.trim().toLowerCase() === name.toLowerCase());
  if (exists) { document.getElementById("meiErr").innerText = "Така стаття витрат вже існує!"; return; }

  draftExpenses.push({
    id: "new_" + Date.now(),
    group_name: groupName,
    name,
    is_active: true,
    is_frequent: false,
    is_cashless_fee: false,
    calc_mode: "once",
    _isNew: true,
    _toHardDelete: false
  });
  draftExtraGroups = draftExtraGroups.filter(g => g !== groupName);
  closeAppModal();
  renderSettings();
}

function openEditExpItemModal(id) {
  const item = (draftExpenses || []).find(c => String(c.id) === String(id));
  if (!item) return;
  const groups = getAllDraftGroups();
  const curGrp = (item.group_name || "Інші витрати").trim();
  const groupOpts = groups.map(g => `<option value="${escAttr(g)}" ${g === curGrp ? "selected" : ""}>${g}</option>`).join("");

  openAppModal({
    title: "Редагувати статтю",
    bodyHtml: `
      <div class="form-group">
        <label>Група витрат</label>
        <select id="meiEditGroup">${groupOpts}</select>
      </div>
      <div class="form-group">
        <label>Назва статті витрат</label>
        <input id="meiEditName" value="${escAttr(item.name)}" autocomplete="off">
      </div>
      <div id="meiEditErr" style="color:red; font-size:13px; margin-top:6px"></div>`,
    buttons: [
      { text: "Зберегти", type: "green", primary: true, onClick: () => confirmEditExpItem(id) },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      const inp = document.getElementById("meiEditName");
      if (inp) { inp.focus(); inp.select(); }
    }
  });
}

function confirmEditExpItem(id) {
  const item = (draftExpenses || []).find(c => String(c.id) === String(id));
  if (!item) return;
  const newGroup = document.getElementById("meiEditGroup").value.trim();
  const newName = document.getElementById("meiEditName").value.trim();
  if (!newName) { document.getElementById("meiEditErr").innerText = "Введіть назву статті!"; return; }

  const dup = (draftExpenses || []).some(c => String(c.id) !== String(id) && !c._toHardDelete && c.name.trim().toLowerCase() === newName.toLowerCase());
  if (dup) { document.getElementById("meiEditErr").innerText = "Така стаття витрат вже існує!"; return; }

  item.group_name = newGroup;
  item.name = newName;
  draftExtraGroups = draftExtraGroups.filter(g => g !== newGroup);
  closeAppModal();
  renderSettings();
}
function renderExpensesTab() {
  if (fullExpensesCache === null) {
    fullExpensesCache = [];
    syncExpensesCache();
  }

  const isAdmin = curUser && curUser.role === "admin";
  const isEdit = editExpensesMode && isAdmin && draftExpenses;
  const source = isEdit ? draftExpenses : fullExpensesCache;

  const visible = source.filter(c => !c._toHardDelete && (c.is_active !== false || showDeletedExpenses));
  const groupNamesSet = new Set();
  visible.forEach(c => groupNamesSet.add((c.group_name || "Інші витрати").trim()));
  if (isEdit) {
    draftExtraGroups.forEach(g => groupNamesSet.add(g.trim()));
  }
  const sortedGroups = Array.from(groupNamesSet).sort((a, b) => a.localeCompare(b, "uk"));

  const iconBtnStyle = "width:28px; height:26px; padding:0; font-size:15px; font-weight:700; display:inline-flex; align-items:center; justify-content:center;";
  const actCellStyle = "white-space:nowrap; text-align:right;";
  const optCellStyle = "white-space:nowrap; text-align:center;";
  const ctrlSize = "width:16px; height:16px; cursor:pointer;";
  const btnGap = "4px";
  const subTextPad = "padding-left:22px;";
  const scrollWrapStyle = "overflow-x:auto; max-width:100%;";

  let unmappedHtml = "";
  if (isAdmin && !isEdit) {
    const unmapped = getUnmappedExpenseItems();
    if (unmapped.length > 0) {
      const uRows = unmapped.map(u => {
        const safeName = u.name.replace(/'/g, "\'");
        return `<tr style="background:#fef2f2; cursor:pointer;" onclick="openResolveUnmappedExpModal('${safeName}')" title="Натисніть, щоб віднести до групи">
          <td style="color:#b91c1c; border-color:#fca5a5;"><b>${u.name}</b> <span style="font-size:12px; color:#dc2626; opacity:0.85;">(${u.count})</span></td>
        </tr>`;
      }).join("");
      unmappedHtml = `
        <div style="margin-bottom:16px; ${scrollWrapStyle}">
          <table class="tbl-compact" style="border:1px solid #ef4444;">
            <tr><th style="background:#fee2e2; color:#991b1b; border-color:#fca5a5;">Нерознесені статті</th></tr>
            ${uRows}
          </table>
        </div>`;
    }
  }

  let rows = "";
  sortedGroups.forEach(grp => {
    const grpItems = visible
      .filter(c => (c.group_name || "Інші витрати").trim() === grp)
      .sort((a, b) => {
        const aAct = a.is_active !== false, bAct = b.is_active !== false;
        if (aAct !== bAct) return aAct ? -1 : 1;
        return a.name.localeCompare(b.name, "uk");
      });

    const safeGrp = grp.replace(/'/g, "\'");
    if (!isEdit) {
      rows += `<tr style="background:#e2e8f0;"><td colspan="4" style="font-weight:700; color:#1e293b;">📁 ${grp}</td></tr>`;
    } else {
      rows += `<tr style="background:#e2e8f0;">
        <td colspan="4" style="font-weight:700; color:#1e293b; cursor:pointer;" onclick="openEditExpGroupModal('${safeGrp}')" title="Натисніть, щоб змінити назву групи">📁 ${grp}</td>
        <td style="${actCellStyle}">
          <div style="display:inline-flex; gap:${btnGap};">
            <button type="button" class="btn btn-blue" style="${iconBtnStyle}" onclick="openAddExpItemModal('${safeGrp}')" title="Додати статтю в групу">+</button>
            <button type="button" class="btn btn-red" style="${iconBtnStyle}" onclick="deleteExpGroupDraft('${safeGrp}')" title="Видалити групу">−</button>
          </div>
        </td>
      </tr>`;
    }
    grpItems.forEach(c => {
      const active = c.is_active !== false;
      const mode = isEdit ? (c.calc_mode || "once") : getExpenseCalcMode(c);
      const modeColor = mode === "avg3" ? "#15803d" : (mode === "last1" ? "#1d4ed8" : "#64748b");
      if (!isEdit) {
        const p = active ? "" : "UD_";
        const st = active ? "" : "style='color:#94a3b8; background:#f8fafc;'";
        const freqMark = (active && c.is_frequent) ? "★" : "—";
        const feeMark = (active && c.is_cashless_fee) ? "●" : "—";
        const modeTxt = active ? getExpenseCalcModeLabel(mode) : "—";
        rows += `<tr ${st}>
          <td style="${subTextPad}"><b>${p}${c.name}</b></td>
          <td style="${optCellStyle} font-size:12px; font-weight:600; color:${modeColor};">${modeTxt}</td>
          <td style="${optCellStyle} color:#d97706;">${freqMark}</td>
          <td style="${optCellStyle} color:#2563eb;">${feeMark}</td>
        </tr>`;
      } else if (!active) {
        rows += `<tr style="color:#94a3b8; background:#f8fafc;">
          <td style="${subTextPad}">UD_${c.name}</td>
          <td style="${optCellStyle}">—</td>
          <td style="${optCellStyle}">—</td>
          <td style="${optCellStyle}">—</td>
          <td style="${actCellStyle}">
            <button type="button" class="btn btn-blue" style="padding:4px 8px;" onclick="restoreExpenseDraft('${c.id}')">Відновити</button>
            <button type="button" class="btn btn-red" style="padding:4px 8px;" onclick="hardDeleteExpenseDraft('${c.id}')">Знищити</button>
          </td>
        </tr>`;
      } else {
        rows += `<tr>
          <td style="${subTextPad} cursor:pointer;" onclick="openEditExpItemModal('${c.id}')" title="Натисніть, щоб редагувати"><b>${c.name}</b></td>
          <td style="${optCellStyle}">
            <select style="padding:3px 5px; font-size:12px; border-radius:4px; border:1px solid #cbd5e1;" onchange="changeDraftExpCalcMode('${c.id}', this.value)">
              <option value="once" ${mode === "once" ? "selected" : ""}>Разова</option>
              <option value="avg3" ${mode === "avg3" ? "selected" : ""}>Середня 3 міс.</option>
              <option value="last1" ${mode === "last1" ? "selected" : ""}>За ост. міс.</option>
            </select>
          </td>
          <td style="${optCellStyle}"><input type="checkbox" style="${ctrlSize}" ${c.is_frequent ? "checked" : ""} onchange="toggleDraftExpFrequent('${c.id}', this.checked)"></td>
          <td style="${optCellStyle}"><input type="radio" name="expCashlessFeeRadio" style="${ctrlSize}" ${c.is_cashless_fee ? "checked" : ""} onchange="selectDraftExpCashlessFee('${c.id}')"></td>
          <td style="${actCellStyle}">
            <button type="button" class="btn btn-red" style="${iconBtnStyle}" onclick="deleteExpenseDraft('${c.id}')" title="Видалити статтю">−</button>
          </td>
        </tr>`;
      }
    });
  });

  const actions = !isAdmin ? "" : (!editExpensesMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="startEditExpenses()">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-green" onclick="saveAllExpenses()">Готово</button><button class="btn btn-gray" onclick="cancelEditExpenses()">Відміна</button></div>`);

  const tableHead = !isEdit
    ? `<tr>
         <th>Група / Стаття витрат</th>
         <th style="${optCellStyle}">Режим</th>
         <th style="${optCellStyle}">Часті</th>
         <th style="${optCellStyle}">Коміс.<br>б/г</th>
       </tr>`
    : `<tr>
         <th>Група / Стаття витрат</th>
         <th style="${optCellStyle}">Режим</th>
         <th style="${optCellStyle}">Часті</th>
         <th style="${optCellStyle}">Коміс.<br>б/г</th>
         <th style="${actCellStyle}">
           <button type="button" class="btn btn-blue" style="${iconBtnStyle}" onclick="openAddExpGroupModal()" title="Додати нову групу">+</button>
         </th>
       </tr>`;

  return `
    <h3 style="margin-top:0; margin-bottom:8px">Види витрат</h3>
    ${unmappedHtml}
    <div style="margin-bottom:10px"><label style="font-size:13px; cursor:pointer"><input type="checkbox" ${showDeletedExpenses?'checked':''} onchange="showDeletedExpenses=this.checked; renderSettings();"> Показати видалені записи</label></div>
    ${actions}
    <div style="${scrollWrapStyle}">
      <table class="tbl-compact">
        ${tableHead}
        ${rows}
      </table>
    </div>`;
}

function deleteExpGroupDraft(groupName) {
  const grpItems = (draftExpenses || []).filter(c => !c._toHardDelete && (c.group_name || "Інші витрати").trim() === groupName);
  if (grpItems.length === 0) { draftExtraGroups = draftExtraGroups.filter(g => g !== groupName); renderSettings(); return; }
  let hasOps = false;
  grpItems.forEach(item => {
    if (!item._isNew) {
      const orig = (fullExpensesCache || []).find(o => o.id === item.id) || item;
      if (journal.some(j => j.expense_category === orig.name)) hasOps = true;
    }
  });
  openConfirmModal({
    title: hasOps ? "Перенести в архів?" : "Видалення групи",
    message: hasOps
      ? `По статтях групи "${groupName}" є операції в журналі. Перенести всю групу в архів (UD_)?`
      : `Видалити групу "${groupName}" разом з усіма статтями (${grpItems.length} шт.)?`,
    okText: hasOps ? "В архів" : "Видалити",
    cancelText: "Відміна",
    danger: !hasOps,
    onConfirm: () => {
      grpItems.forEach(item => {
        if (item._isNew) { item._toHardDelete = true; }
        else {
          const orig = (fullExpensesCache || []).find(o => o.id === item.id) || item;
          if (journal.some(j => j.expense_category === orig.name)) item.is_active = false;
          else item._toHardDelete = true;
        }
      });
      draftExpenses = draftExpenses.filter(c => !(c._isNew && c._toHardDelete));
      draftExtraGroups = draftExtraGroups.filter(g => g !== groupName);
      renderSettings();
    }
  });
}

function deleteExpenseDraft(id) {
  const item = draftExpenses.find(c => String(c.id) === String(id));
  if (!item) return;
  if (item._isNew) { draftExpenses = draftExpenses.filter(c => String(c.id) !== String(id)); renderSettings(); return; }
  const orig = (fullExpensesCache || []).find(o => o.id === item.id) || item;
  const hasOps = journal.some(j => j.expense_category === orig.name);
  openConfirmModal({
    title: hasOps ? "Перенести в архів?" : "Видалення статті",
    message: hasOps ? `По "${item.name}" є операції. Перенести в архів (UD_)?` : `Видалити "${item.name}"?`,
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

function restoreExpenseDraft(id) {
  const item = draftExpenses.find(c => String(c.id) === String(id));
  if (item) { item.is_active = true; renderSettings(); }
}

function hardDeleteExpenseDraft(id) {
  const item = draftExpenses.find(c => String(c.id) === String(id));
  if (!item) return;
  const orig = (fullExpensesCache || []).find(o => o.id === item.id) || item;
  if (journal.some(j => j.expense_category === orig.name)) {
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

async function saveAllExpenses() {
  for (const c of draftExpenses) {
    if (!c._toHardDelete && (!(c.group_name || "").trim() || !c.name.trim())) {
      showAlertModal("Назва групи та статті не можуть бути порожніми!");
      return;
    }
  }
  for (const c of draftExpenses) {
    const newGroup = (c.group_name || "Інші витрати").trim(), newName = c.name.trim();
    const isFreq = !!c.is_frequent, isFee = !!c.is_cashless_fee;
    const mode = c.calc_mode || "once";
    if (c._isNew) {
      if (!c._toHardDelete) {
        const { data: insData, error } = await db.from("expense_categories").insert({ group_name: newGroup, name: newName, is_active: true, is_frequent: isFreq, is_cashless_fee: isFee }).select();
        if (error) { showAlertModal(`Помилка для "${newName}": така назва вже існує!`); return; }
        if (insData && insData[0]) setExpenseCalcModeLocal(insData[0].id, mode);
      }
      continue;
    }
    const orig = (fullExpensesCache || []).find(o => o.id === c.id);
    if (c._toHardDelete) { await db.from("expense_categories").delete().eq("id", c.id); continue; }
    setExpenseCalcModeLocal(c.id, mode);
    const origGroup = (orig && orig.group_name ? orig.group_name : "Інші витрати").trim(), newActive = c.is_active !== false;
    if (orig && (orig.name !== newName || origGroup !== newGroup || !!orig.is_frequent !== isFreq || !!orig.is_cashless_fee !== isFee || (orig.is_active !== false) !== newActive)) {
      const { error } = await db.from("expense_categories").update({ group_name: newGroup, name: newName, is_active: newActive, is_frequent: isFreq, is_cashless_fee: isFee }).eq("id", c.id);
      if (error) { showAlertModal(`Помилка для "${newName}": така назва вже існує!`); return; }
      if (orig.name !== newName && journal.some(j => j.expense_category === orig.name)) await db.from("journal").update({ expense_category: newName }).eq("expense_category", orig.name);
    }
  }
  editExpensesMode = false; draftExpenses = null; draftExtraGroups = []; fullExpensesCache = null; loadAll();
}
