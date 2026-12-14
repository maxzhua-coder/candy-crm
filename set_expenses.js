let editExpensesMode = false, showDeletedExpenses = false, fullExpensesCache = null, draftExpenses = null, expenseCategories = [];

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

function getUniqueExpenseGroups(list) {
  const set = new Set();
  (list || []).forEach(c => {
    if (!c._toHardDelete && c.group_name && c.group_name.trim()) {
      set.add(c.group_name.trim());
    }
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
  renderSettings();
}

function cancelEditExpenses() {
  editExpensesMode = false;
  draftExpenses = null;
  renderSettings();
}

function syncExpensesDraftInputs() {
  if (!draftExpenses) return;
  draftExpenses.forEach(c => {
    const gInp = document.getElementById(`eecGroup_${c.id}`);
    const nInp = document.getElementById(`eecName_${c.id}`);
    if (gInp) c.group_name = gInp.value;
    if (nInp) c.name = nInp.value;
  });
}

function hasExpensesChanges() {
  if (!draftExpenses) return false;
  syncExpensesDraftInputs();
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

function openAddExpenseModal() {
  syncExpensesDraftInputs();
  const groups = getUniqueExpenseGroups(draftExpenses);
  const groupOpts = groups.map(g => `<option value="${g.replace(/"/g, '&quot;')}">${g}</option>`).join("");
  const selectHtml = groups.length > 0
    ? `<select id="mecGroupSel" onchange="onAddExpGroupSelectChange()" style="margin-bottom:6px;">
         ${groupOpts}
         <option value="__new__">+ Нова група...</option>
       </select>
       <input id="mecGroupNew" class="hidden" placeholder="Введіть назву нової групи" autocomplete="off">`
    : `<input id="mecGroupNew" placeholder="Наприклад: Безготівковий рахунок" autocomplete="off">`;

  openAppModal({
    title: "Нова стаття витрат",
    bodyHtml: `
      <div class="form-group">
        <label>Група витрат</label>
        ${selectHtml}
      </div>
      <div class="form-group">
        <label>Назва статті витрат</label>
        <input id="mecName" autocomplete="off">
      </div>
      <div id="mecErr" style="color:red; font-size:13px; margin-top:6px"></div>`,
    buttons: [
      { text: "Зберегти", type: "green", primary: true, onClick: addExpenseToDraft },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      const inp = document.getElementById(groups.length > 0 ? "mecName" : "mecGroupNew");
      if (inp) inp.focus();
    }
  });
}

function onAddExpGroupSelectChange() {
  const sel = document.getElementById("mecGroupSel");
  const newInp = document.getElementById("mecGroupNew");
  if (!sel || !newInp) return;
  if (sel.value === "__new__") {
    newInp.classList.remove("hidden");
    newInp.focus();
  } else {
    newInp.classList.add("hidden");
  }
}

function addExpenseToDraft() {
  const sel = document.getElementById("mecGroupSel");
  const newInp = document.getElementById("mecGroupNew");
  let group_name = "";
  if (sel && sel.value !== "__new__") {
    group_name = sel.value.trim();
  } else if (newInp) {
    group_name = newInp.value.trim();
  }
  const name = document.getElementById("mecName").value.trim();

  if (!group_name) { document.getElementById("mecErr").innerText = "Вкажіть групу витрат!"; return; }
  if (!name) { document.getElementById("mecErr").innerText = "Введіть назву статті витрат!"; return; }

  const exists = (draftExpenses || []).some(c => !c._toHardDelete && c.name.trim().toLowerCase() === name.toLowerCase());
  if (exists) { document.getElementById("mecErr").innerText = "Така стаття витрат вже є у списку!"; return; }

  draftExpenses.push({ id: "new_" + Date.now(), group_name, name, is_active: true, _isNew: true, _toHardDelete: false });
  closeAppModal();
  renderSettings();
}
function renderExpensesTab() {
  if (fullExpensesCache === null) {
    fullExpensesCache = [];
    syncExpensesCache();
  }

  const isAdmin = curUser && curUser.role === "admin";
  const source = (editExpensesMode && isAdmin && draftExpenses) ? draftExpenses : fullExpensesCache;
  const visible = source
    .filter(c => !c._toHardDelete && (c.is_active !== false || showDeletedExpenses))
    .sort((a, b) => {
      const aAct = a.is_active !== false, bAct = b.is_active !== false;
      if (aAct !== bAct) return aAct ? -1 : 1;
      const gA = (a.group_name || "Інші витрати").trim();
      const gB = (b.group_name || "Інші витрати").trim();
      if (gA !== gB) return gA.localeCompare(gB, "uk");
      return a.name.localeCompare(b.name, "uk");
    });

  let rows = "";
  if (!editExpensesMode || !isAdmin) {
    let lastGroup = null;
    rows = visible.map(c => {
      const active = c.is_active !== false;
      const grp = active ? (c.group_name || "Інші витрати").trim() : "Архів (видалені)";
      let groupHeader = "";
      if (grp !== lastGroup) {
        lastGroup = grp;
        groupHeader = `<tr style="background:#e2e8f0;"><td style="font-weight:700; color:#1e293b; font-size:13px; padding:5px 8px;">📁 ${grp}</td></tr>`;
      }
      const p = active ? "" : "UD_";
      const st = active ? "" : "style='color:#94a3b8; background:#f8fafc;'";
      return `${groupHeader}<tr ${st}><td style="padding-left:20px;"><b>${p}${c.name}</b></td></tr>`;
    }).join("");
  } else {
    const groups = getUniqueExpenseGroups(draftExpenses);
    const datalistHtml = `<datalist id="expGroupsList">${groups.map(g => `<option value="${g.replace(/"/g, '&quot;')}">`).join("")}</datalist>`;

    rows = datalistHtml + visible.map(c => {
      const active = c.is_active !== false;
      const grpVal = (c.group_name || "Інші витрати").replace(/"/g, '&quot;');
      const nameVal = c.name.replace(/"/g, '&quot;');
      if (!active) {
        return `<tr style="color:#94a3b8; background:#f8fafc;">
          <td>${grpVal}</td>
          <td>UD_${c.name}</td>
          <td><button class="btn btn-blue" style="padding:4px 8px" onclick="restoreExpenseDraft('${c.id}')">Відновити</button> <button class="btn btn-red" style="padding:4px 8px" onclick="hardDeleteExpenseDraft('${c.id}')">Знищити</button></td>
        </tr>`;
      }
      return `<tr>
        <td><input id="eecGroup_${c.id}" list="expGroupsList" value="${grpVal}" style="min-width:140px;"></td>
        <td><input id="eecName_${c.id}" value="${nameVal}" style="min-width:160px;"></td>
        <td><button class="btn btn-red" style="padding:4px 8px" onclick="deleteExpenseDraft('${c.id}')">Вид.</button></td>
      </tr>`;
    }).join("");
  }

  const actions = !isAdmin ? "" : (!editExpensesMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="startEditExpenses()">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" onclick="openAddExpenseModal()">+ Додати</button><button class="btn btn-green" onclick="saveAllExpenses()">Готово</button><button class="btn btn-gray" onclick="cancelEditExpenses()">Відміна</button></div>`);

  const tableHead = (!editExpensesMode || !isAdmin)
    ? `<tr><th>Група / Стаття витрат</th></tr>`
    : `<tr><th>Група витрат</th><th>Стаття витрат</th><th>Дії</th></tr>`;

  return `
    <h3 style="margin-top:0; margin-bottom:8px">Види витрат</h3>
    <div style="margin-bottom:10px"><label style="font-size:13px; cursor:pointer"><input type="checkbox" ${showDeletedExpenses?'checked':''} onchange="syncExpensesDraftInputs(); showDeletedExpenses=this.checked; renderSettings();"> Показати видалені записи</label></div>
    ${actions}
    <table class="tbl-compact">
      ${tableHead}
      ${rows}
    </table>`;
}

function deleteExpenseDraft(id) {
  syncExpensesDraftInputs();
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
  syncExpensesDraftInputs();
  const item = draftExpenses.find(c => String(c.id) === String(id));
  if (item) {
    item.is_active = true;
    renderSettings();
  }
}

function hardDeleteExpenseDraft(id) {
  syncExpensesDraftInputs();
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
  syncExpensesDraftInputs();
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
  fullExpensesCache = null;
  loadAll();
}
