let editExpensesMode = false, showDeletedExpenses = false, fullExpensesCache = null, draftExpenses = null, expenseCategories = [];

async function syncExpensesCache() {
  const { data } = await db.from("expense_categories").select("*").order("id");
  if (data) {
    fullExpensesCache = data;
    expenseCategories = data.filter(c => c.is_active !== false).sort((a, b) => a.name.localeCompare(b.name, "uk"));
  }
  renderSettings();
}

function startEditExpenses() {
  editExpensesMode = true;
  draftExpenses = (fullExpensesCache || []).map(c => ({ ...c, _isNew: false, _toHardDelete: false }));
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
    const inp = document.getElementById(`eecName_${c.id}`);
    if (inp) c.name = inp.value;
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
    if (orig.name !== c.name.trim() || (orig.is_active !== false) !== (c.is_active !== false)) return true;
  }
  return false;
}

function openAddExpenseModal() {
  syncExpensesDraftInputs();
  openAppModal({
    title: "Новий вид витрат",
    bodyHtml: `
      <div class="form-group"><label>Назва виду витрат</label><input id="mecName" autocomplete="off"></div>
      <div id="mecErr" style="color:red; font-size:13px; margin-top:6px"></div>`,
    buttons: [
      { text: "Зберегти", type: "green", primary: true, onClick: addExpenseToDraft },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      const inp = document.getElementById("mecName");
      if (inp) inp.focus();
    }
  });
}

function addExpenseToDraft() {
  const name = document.getElementById("mecName").value.trim();
  if (!name) { document.getElementById("mecErr").innerText = "Введіть назву виду витрат!"; return; }
  const exists = (draftExpenses || []).some(c => !c._toHardDelete && c.name.trim().toLowerCase() === name.toLowerCase());
  if (exists) { document.getElementById("mecErr").innerText = "Такий вид витрат вже є у списку!"; return; }
  draftExpenses.push({ id: "new_" + Date.now(), name, is_active: true, _isNew: true, _toHardDelete: false });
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
      return a.name.localeCompare(b.name, "uk");
    });

  let rows = "";
  if (!editExpensesMode || !isAdmin) {
    rows = visible.map(c => {
      const active = c.is_active !== false;
      const p = active ? "" : "UD_";
      const st = active ? "" : "style='color:#94a3b8; background:#f8fafc;'";
      return `<tr ${st}><td><b>${p}${c.name}</b></td></tr>`;
    }).join("");
  } else {
    rows = visible.map(c => {
      const active = c.is_active !== false;
      if (!active) {
        return `<tr style="color:#94a3b8; background:#f8fafc;"><td>UD_${c.name}</td>
          <td><button class="btn btn-blue" style="padding:4px 8px" onclick="restoreExpenseDraft('${c.id}')">Відновити</button> <button class="btn btn-red" style="padding:4px 8px" onclick="hardDeleteExpenseDraft('${c.id}')">Знищити</button></td></tr>`;
      }
      return `<tr><td><input id="eecName_${c.id}" value="${c.name.replace(/"/g, '&quot;')}"></td>
        <td><button class="btn btn-red" style="padding:4px 8px" onclick="deleteExpenseDraft('${c.id}')">Вид.</button></td></tr>`;
    }).join("");
  }

  const actions = !isAdmin ? "" : (!editExpensesMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="startEditExpenses()">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" onclick="openAddExpenseModal()">+ Додати</button><button class="btn btn-green" onclick="saveAllExpenses()">Готово</button><button class="btn btn-gray" onclick="cancelEditExpenses()">Відміна</button></div>`);

  return `
    <h3 style="margin-top:0; margin-bottom:8px">Види витрат</h3>
    <div style="margin-bottom:10px"><label style="font-size:13px; cursor:pointer"><input type="checkbox" ${showDeletedExpenses?'checked':''} onchange="syncExpensesDraftInputs(); showDeletedExpenses=this.checked; renderSettings();"> Показати видалені записи</label></div>
    ${actions}
    <table class="tbl-compact">
      <tr><th>Назва</th>${(editExpensesMode && isAdmin)?'<th>Дії</th>':''}</tr>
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
    if (!c._toHardDelete && !c.name.trim()) {
      alert("Назва виду витрат не може бути порожньою!");
      return;
    }
  }

  for (const c of draftExpenses) {
    if (c._isNew) {
      if (!c._toHardDelete) {
        const { error } = await db.from("expense_categories").insert({ name: c.name.trim(), is_active: true });
        if (error) { alert(`Помилка для "${c.name}": така назва вже існує!`); return; }
      }
      continue;
    }

    const orig = (fullExpensesCache || []).find(o => o.id === c.id);
    if (c._toHardDelete) {
      await db.from("expense_categories").delete().eq("id", c.id);
      continue;
    }

    const newName = c.name.trim();
    const newActive = c.is_active !== false;
    if (orig && (orig.name !== newName || (orig.is_active !== false) !== newActive)) {
      const { error } = await db.from("expense_categories").update({ name: newName, is_active: newActive }).eq("id", c.id);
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
