let editSuppliersMode = false, showDeletedSuppliers = false, fullSuppliersCache = null;

async function syncSuppliersCache() {
  const { data } = await db.from("suppliers").select("*").order("id");
  if (data) {
    fullSuppliersCache = data;
    suppliers = data.filter(s => s.is_active !== false);
  }
  renderSettings();
}

function openAddSupplierModal() {
  openAppModal({
    title: "Новий постачальник",
    bodyHtml: `
      <div class="form-group"><label>Назва постачальника</label><input id="msName" autocomplete="off"></div>
      <div id="msErr" style="color:red; font-size:13px; margin-top:6px"></div>`,
    buttons: [
      { text: "Зберегти", type: "green", primary: true, onClick: saveNewSupplier },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      const inp = document.getElementById("msName");
      if (inp) inp.focus();
    }
  });
}

function renderSuppliersTab() {
  if (fullSuppliersCache === null) {
    fullSuppliersCache = (suppliers || []).slice();
    syncSuppliersCache();
  }

  const isAdmin = curUser && curUser.role === "admin";
  const visible = fullSuppliersCache
    .filter(s => s.is_active !== false || showDeletedSuppliers)
    .sort((a, b) => ((a.is_active !== false) === (b.is_active !== false)) ? (a.id - b.id) : (a.is_active !== false ? -1 : 1));

  let rows = "";
  if (!editSuppliersMode || !isAdmin) {
    rows = visible.map(s => {
      const active = s.is_active !== false;
      const p = active ? "" : "UD_";
      const st = active ? "" : "style='color:#94a3b8; background:#f8fafc;'";
      return `<tr ${st}><td><b>${p}${s.name}</b></td></tr>`;
    }).join("");
  } else {
    rows = visible.map(s => {
      const active = s.is_active !== false;
      if (!active) {
        return `<tr style="color:#94a3b8; background:#f8fafc;"><td>UD_${s.name}</td>
          <td><button class="btn btn-blue" style="padding:4px 8px" onclick="restoreSupplier(${s.id})">Відновити</button> <button class="btn btn-red" style="padding:4px 8px" onclick="hardDeleteSupplier(${s.id}, '${s.name.replace(/'/g, "\\'")}')">Знищити</button></td></tr>`;
      }
      return `<tr><td><input id="esName_${s.id}" value="${s.name.replace(/"/g, '&quot;')}"></td>
        <td><button class="btn btn-red" style="padding:4px 8px" onclick="deleteSupplier(${s.id}, '${s.name.replace(/'/g, "\\'")}')">Вид.</button></td></tr>`;
    }).join("");
  }

  const actions = !isAdmin ? "" : (!editSuppliersMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="editSuppliersMode=true; renderSettings();">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" onclick="openAddSupplierModal()">+ Додати</button><button class="btn btn-green" onclick="saveAllSuppliers()">Готово</button><button class="btn btn-gray" onclick="editSuppliersMode=false; renderSettings();">Відміна</button></div>`);

  return `
    <h3 style="margin-top:0; margin-bottom:8px">Постачальники</h3>
    <div style="margin-bottom:10px"><label style="font-size:13px; cursor:pointer"><input type="checkbox" ${showDeletedSuppliers?'checked':''} onchange="showDeletedSuppliers=this.checked; renderSettings();"> Показати видалені записи</label></div>
    ${actions}
    <table class="tbl-compact">
      <tr><th>Назва</th>${(editSuppliersMode && isAdmin)?'<th>Дії</th>':''}</tr>
      ${rows}
    </table>`;
}

async function saveNewSupplier() {
  const name = document.getElementById("msName").value.trim();
  if (!name) { document.getElementById("msErr").innerText = "Введіть назву постачальника!"; return; }
  const { error } = await db.from("suppliers").insert({ name, is_active: true });
  if (error) { document.getElementById("msErr").innerText = "Помилка: такий постачальник вже існує!"; return; }
  closeAppModal();
  await syncSuppliersCache();
}

async function saveAllSuppliers() {
  for (const s of (fullSuppliersCache || []).filter(s => s.is_active !== false)) {
    const n = document.getElementById(`esName_${s.id}`);
    if (n && n.value.trim()) {
      const newName = n.value.trim();
      if (newName !== s.name) {
        const { error } = await db.from("suppliers").update({ name: newName }).eq("id", s.id);
        if (error) { alert(`Помилка для ${newName}: така назва вже існує!`); return; }
        if (journal.some(j => j.supplier === s.name)) {
          await db.from("journal").update({ supplier: newName }).eq("supplier", s.name);
        }
      }
    }
  }
  editSuppliersMode = false;
  fullSuppliersCache = null;
  loadAll();
}

async function deleteSupplier(id, name) {
  const hasOps = journal.some(j => j.supplier === name);
  if (hasOps) {
    if (confirm(`По "${name}" є операції. Перенести в архів (UD_)?`)) {
      await db.from("suppliers").update({ is_active: false }).eq("id", id);
      await syncSuppliersCache();
    }
  } else if (confirm(`Видалити "${name}" назавжди?`)) {
    await db.from("suppliers").delete().eq("id", id);
    await syncSuppliersCache();
  }
}

async function restoreSupplier(id) {
  await db.from("suppliers").update({ is_active: true }).eq("id", id);
  await syncSuppliersCache();
}

async function hardDeleteSupplier(id, name) {
  if (journal.some(j => j.supplier === name)) {
    alert(`Неможливо знищити "${name}", оскільки в журналі є операції!`);
    return;
  }
  if (confirm("Знищити запис назавжди?")) {
    await db.from("suppliers").delete().eq("id", id);
    await syncSuppliersCache();
  }
}
