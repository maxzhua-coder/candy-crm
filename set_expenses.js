let editExpensesMode = false, showDeletedExpenses = false, fullExpensesCache = null, draftExpenses = null, draftExtraGroups = [], expenseCategories = [];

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

function startEditExpenses() {
  editExpensesMode = true;
  draftExpenses = (fullExpensesCache || []).map(c => ({
    ...c,
    group_name: c.group_name || "Інші витрати",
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
    if (orig.name !== c.name.trim() || origGroup !== curGroup || (orig.is_active !== false) !== (c.is_active !== false)) return true;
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
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;

  const visible = source.filter(c => !c._toHardDelete && (c.is_active !== false || showDeletedExpenses));
  const groupNamesSet = new Set();
  visible.forEach(c => groupNamesSet.add((c.group_name || "Інші витрати").trim()));
  if (isEdit) {
    draftExtraGroups.forEach(g => groupNamesSet.add(g.trim()));
  }
  const sortedGroups = Array.from(groupNamesSet).sort((a, b) => a.localeCompare(b, "uk"));

  const iconBtnStyle = isMob
    ? "width:38px; height:38px; padding:0; font-size:20px; font-weight:700; display:inline-flex; align-items:center; justify-content:center;"
    : "width:28px; height:26px; padding:0; font-size:15px; font-weight:700; display:inline-flex; align-items:center; justify-content:center;";
  const actCellStyle = isMob
    ? "white-space:nowrap; text-align:right; padding:6px 8px; width:1%;"
    : "white-space:nowrap; text-align:right; padding:4px 8px; width:1%;";
  const btnGap = isMob ? "8px" : "4px";
  const textPad = isMob ? "padding:10px 10px; font-size:16px;" : "padding:6px 10px;";
  const subTextPad = isMob ? "padding:10px 10px 10px 22px; font-size:16px;" : "padding:6px 10px 6px 22px;";

  let rows = "";
  sortedGroups.forEach(grp => {
    const grpItems = visible
      .filter(c => (c.group_name || "Інші витрати").trim() === grp)
      .sort((a, b) => {
        const aAct = a.is_active !== false, bAct = b.is_active !== false;
        if (aAct !== bAct) return aAct ? -1 : 1;
        return a.name.localeCompare(b.name, "uk");
      });

    const safeGrp = grp.replace(/'/g, "\\'");
    if (!isEdit) {
      rows += `<tr style="background:#e2e8f0;"><td style="font-weight:700; color:#1e293b; ${textPad}">📁 ${grp}</td></tr>`;
    } else {
      rows += `<tr style="background:#e2e8f0;">
        <td style="font-weight:700; color:#1e293b; cursor:pointer; ${textPad}" onclick="openEditExpGroupModal('${safeGrp}')" title="Натисніть, щоб змінити назву групи">📁 ${grp}</td>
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
      if (!isEdit) {
        const p = active ? "" : "UD_";
        const st = active ? "" : "style='color:#94a3b8; background:#f8fafc;'";
        rows += `<tr ${st}><td style="${subTextPad}"><b>${p}${c.name}</b></td></tr>`;
      } else if (!active) {
        rows += `<tr style="color:#94a3b8; background:#f8fafc;">
          <td style="${subTextPad}">UD_${c.name}</td>
          <td style="${actCellStyle}">
            <button type="button" class="btn btn-blue" style="padding:4px 8px; font-size:13px;" onclick="restoreExpenseDraft('${c.id}')">Відновити</button>
            <button type="button" class="btn btn-red" style="padding:4px 8px; font-size:13px;" onclick="hardDeleteExpenseDraft('${c.id}')">Знищити</button>
          </td>
        </tr>`;
      } else {
        rows += `<tr>
          <td style="${subTextPad} cursor:pointer;" onclick="openEditExpItemModal('${c.id}')" title="Натисніть, щоб редагувати"><b>${c.name}</b></td>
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
    ? `<tr><th style="${textPad}">Група / Стаття витрат</th></tr>`
    : `<tr>
         <th style="${textPad}">Група / Стаття витрат</th>
         <th style="${actCellStyle}">
           <button type="button" class="btn btn-blue" style="${iconBtnStyle}" onclick="openAddExpGroupModal()" title="Додати нову групу">+</button>
         </th>
       </tr>`;

  const tblStyle = isMob
    ? "width:100%;"
    : "width:auto; min-width:300px;";

  return `
    <h3 style="margin-top:0; margin-bottom:8px">Види витрат</h3>
    <div style="margin-bottom:10px"><label style="font-size:13px; cursor:pointer"><input type="checkbox" ${showDeletedExpenses?'checked':''} onchange="showDeletedExpenses=this.checked; renderSettings();"> Показати видалені записи</label></div>
    ${actions}
    <table class="tbl-compact" style="${tblStyle}">
      ${tableHead}
      ${rows}
    </table>`;
}

function deleteExpGroupDraft(groupName) {
  const grpItems = (draftExpenses || []).filter(c => !c._toHardDelete && (c.group_name || "Інші витрати").trim() === groupName);
  if (grpItems.length === 0) {
    draftExtraGroups = draftExtraGroups.filter(g => g !== groupName);
    renderSettings();
    return;
  }

  let hasOps = false;
  grpItems.forEach(item => {
    if (!item._isNew) {
      const orig = (fullExpensesCache || []).find(o => o.id === item.id) || item;
      if (journal.some(j => j.expense_category === orig.name)) hasOps = true;
    }
  });

  if (hasOps) {
    if (!confirm(`По статтях групи "${groupName}" є операції в журналі. Перенести всю групу в архів (UD_)?`)) return;
  } else {
    if (!confirm(`Видалити групу "${groupName}" разом з усіма статтями (${grpItems.length} шт.)?`)) return;
  }

  grpItems.forEach(item => {
    if (item._isNew) {
      item._toHardDelete = true;
    } else {
      const orig = (fullExpensesCache || []).find(o => o.id === item.id) || item;
      if (journal.some(j => j.expense_category === orig.name)) {
        item.is_active = false;
      } else {
        item._toHardDelete = true;
      }
    }
  });
  draftExpenses = draftExpenses.filter(c => !(c._isNew && c._toHardDelete));
  draftExtraGroups = draftExtraGroups.filter(g => g !== groupName);
  renderSettings();
}

function deleteExpenseDraft(id) {
  const item = draftExpenses.find(c => String(c.id) === String(id));
  if (!item) return;
  if (item._isNew) {
    draftExpenses = draftExpenses.filter(c => String(c.id) !== String(id));
    renderSettings();
    return;
  }
  const orig = (fullExpensesCache || []).find(o => o.id === item.id) || item;
  const hasOps = journal.some(j => j.expense_category === orig.name);
  if (hasOps) {
    if (confirm(`По "${item.name}" є операції. Перенести в архів (UD_)?`)) {
      item.is_active = false;
      renderSettings();
    }
  } else if (confirm(`Видалити "${item.name}"?`)) {
    item._toHardDelete = true;
    renderSettings();
  }
}

function restoreExpenseDraft(id) {
  const item = draftExpenses.find(c => String(c.id) === String(id));
  if (item) {
    item.is_active = true;
    renderSettings();
  }
}

function hardDeleteExpenseDraft(id) {
  const item = draftExpenses.find(c => String(c.id) === String(id));
  if (!item) return;
  const orig = (fullExpensesCache || []).find(o => o.id === item.id) || item;
  if (journal.some(j => j.expense_category === orig.name)) {
    alert(`Неможливо знищити "${item.name}", оскільки в журналі є операції!`);
    return;
  }
  if (confirm("Знищити запис назавжди?")) {
    item._toHardDelete = true;
    renderSettings();
  }
}

async function saveAllExpenses() {
  for (const c of draftExpenses) {
    if (!c._toHardDelete) {
      if (!(c.group_name || "").trim()) {
        alert("Назва групи витрат не може бути порожньою!");
        return;
      }
      if (!c.name.trim()) {
        alert("Назва статті витрат не може бути порожньою!");
        return;
      }
    }
  }

  for (const c of draftExpenses) {
    const newGroup = (c.group_name || "Інші витрати").trim();
    const newName = c.name.trim();
    if (c._isNew) {
      if (!c._toHardDelete) {
        const { error } = await db.from("expense_categories").insert({ group_name: newGroup, name: newName, is_active: true });
        if (error) { alert(`Помилка для "${newName}": така назва вже існує!`); return; }
      }
      continue;
    }

    const orig = (fullExpensesCache || []).find(o => o.id === c.id);
    if (c._toHardDelete) {
      await db.from("expense_categories").delete().eq("id", c.id);
      continue;
    }

    const origGroup = (orig && orig.group_name ? orig.group_name : "Інші витрати").trim();
    const newActive = c.is_active !== false;
    if (orig && (orig.name !== newName || origGroup !== newGroup || (orig.is_active !== false) !== newActive)) {
      const { error } = await db.from("expense_categories").update({ group_name: newGroup, name: newName, is_active: newActive }).eq("id", c.id);
      if (error) { alert(`Помилка для "${newName}": така назва вже існує!`); return; }
      if (orig.name !== newName && journal.some(j => j.expense_category === orig.name)) {
        await db.from("journal").update({ expense_category: newName }).eq("expense_category", orig.name);
      }
    }
  }

  editExpensesMode = false;
  draftExpenses = null;
  draftExtraGroups = [];
  fullExpensesCache = null;
  loadAll();
}
