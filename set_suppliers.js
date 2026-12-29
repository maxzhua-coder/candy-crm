let suppliersSaving = false;
let editSuppliersMode = false, showDeletedSuppliers = false, fullSuppliersCache = null, draftSuppliers = null;

async function syncSuppliersCache() {
  const { data } = await db.from("suppliers").select("*").order("id");
  if (data) {
    fullSuppliersCache = data;
    suppliers = data.filter(s => s.is_active !== false).sort((a, b) => a.name.localeCompare(b.name, "uk"));
  }
  renderSettings();
}

function startEditSuppliers() {
  editSuppliersMode = true;
  draftSuppliers = (fullSuppliersCache || []).map(s => ({ ...s, _isNew: false, _toDelete: false, _toHardDelete: false }));
  renderSettings();
}

function cancelEditSuppliers() {
  editSuppliersMode = false;
  draftSuppliers = null;
  renderSettings();
}

const SUPPLIER_RULES_HINT = "За чим упізнати постачальника та особливості накладної. Напр.: у шапці СКЛАД, є долари й гривні — брати гривні.";

function escSupplierText(t) {
  return String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}

// Чи змінився постачальник порівняно з базою
function isSupplierChanged(orig, s) {
  return orig.name !== s.name.trim()
    || (orig.is_active !== false) !== (s.is_active !== false)
    || (orig.ocr_rules || "") !== (s.ocr_rules || "").trim();
}

function syncDraftInputs() {
  if (!draftSuppliers) return;
  draftSuppliers.forEach(s => {
    const inp = document.getElementById(`esName_${s.id}`);
    if (inp) s.name = inp.value;
  });
}

function hasSuppliersChanges() {
  if (!draftSuppliers) return false;
  syncDraftInputs();
  const base = fullSuppliersCache || [];
  if (draftSuppliers.length !== base.length) return true;
  for (const s of draftSuppliers) {
    if (s._isNew || s._toHardDelete) return true;
    const orig = base.find(o => o.id === s.id);
    if (!orig) return true;
    if (isSupplierChanged(orig, s)) return true;
  }
  return false;
}

// Окреме вікно для правил одного постачальника
function openSupplierRulesModal(id) {
  syncDraftInputs();
  const item = draftSuppliers.find(s => String(s.id) === String(id));
  if (!item) return;
  openAppModal({
    title: `Правила: ${escSupplierText(item.name)}`,
    bodyHtml: `
      <div class="form-group"><textarea id="msRules" rows="6" style="width:100%; box-sizing:border-box; font-size:14px;" placeholder="${SUPPLIER_RULES_HINT}">${escSupplierText(item.ocr_rules)}</textarea></div>`,
    buttons: [
      { text: "Гаразд", type: "green", primary: true, onClick: () => {
        item.ocr_rules = document.getElementById("msRules").value.trim();
        closeAppModal();
        renderSettings();
      } },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ]
  });
}

function openAddSupplierModal() {
  syncDraftInputs();
  openAppModal({
    title: "Новий постачальник",
    bodyHtml: `
      <div class="form-group"><label>Назва постачальника</label><input id="msName" autocomplete="off"></div>
      <div class="form-group"><label>Правила розпізнавання накладних</label><textarea id="msRules" rows="4" style="width:100%; box-sizing:border-box;" placeholder="${SUPPLIER_RULES_HINT}"></textarea></div>
      <div id="msErr" style="color:red; font-size:13px; margin-top:6px"></div>`,
    buttons: [
      { text: "Зберегти", type: "green", primary: true, onClick: addSupplierToDraft },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      const inp = document.getElementById("msName");
      if (inp) inp.focus();
    }
  });
}

function addSupplierToDraft() {
  const name = document.getElementById("msName").value.trim();
  if (!name) { document.getElementById("msErr").innerText = "Введіть назву постачальника!"; return; }
  const exists = (draftSuppliers || []).some(s => !s._toHardDelete && s.name.trim().toLowerCase() === name.toLowerCase());
  if (exists) { document.getElementById("msErr").innerText = "Такий постачальник вже є у списку!"; return; }
  const ocr_rules = document.getElementById("msRules").value.trim();
  draftSuppliers.push({ id: "new_" + Date.now(), name, ocr_rules, is_active: true, _isNew: true, _toDelete: false, _toHardDelete: false });
  closeAppModal();
  renderSettings();
}

function renderSuppliersTab() {
  if (fullSuppliersCache === null) {
    fullSuppliersCache = (suppliers || []).slice();
    syncSuppliersCache();
  }

  const isAdmin = curUser && curUser.role === "admin";
  const source = (editSuppliersMode && isAdmin && draftSuppliers) ? draftSuppliers : fullSuppliersCache;
  const visible = source
    .filter(s => !s._toHardDelete && (s.is_active !== false || showDeletedSuppliers))
    .sort((a, b) => {
      const aAct = a.is_active !== false, bAct = b.is_active !== false;
      if (aAct !== bAct) return aAct ? -1 : 1;
      return a.name.localeCompare(b.name, "uk");
    });

  let rows = "";
  if (!editSuppliersMode || !isAdmin) {
    rows = visible.map(s => {
      const active = s.is_active !== false;
      const p = active ? "" : "UD_";
      const st = active ? "" : "style='color:#94a3b8; background:#f8fafc;'";
      return `<tr ${st}><td><b>${p}${s.name}</b></td><td style="text-align:center">${s.ocr_rules ? "✓" : ""}</td></tr>`;
    }).join("");
  } else {
    rows = visible.map(s => {
      const active = s.is_active !== false;
      const safeName = s.name.replace(/'/g, "\'");
      if (!active) {
        return `<tr style="color:#94a3b8; background:#f8fafc;"><td>UD_${s.name}</td><td style="text-align:center">${s.ocr_rules ? "✓" : ""}</td>
          <td><button class="btn btn-blue" style="padding:4px 8px" onclick="restoreSupplierDraft('${s.id}')">Відновити</button> <button class="btn btn-red" style="padding:4px 8px" onclick="hardDeleteSupplierDraft('${s.id}', '${safeName}')">Знищити</button></td></tr>`;
      }
      // відмітка про правила тепер в окремій колонці
      return `<tr><td><input id="esName_${s.id}" value="${s.name.replace(/"/g, '&quot;')}"></td>
        <td style="text-align:center">${s.ocr_rules ? "✓" : ""}</td>
        <td style="white-space:nowrap;"><button class="btn btn-gray" style="padding:4px 8px" onclick="openSupplierRulesModal('${s.id}')">Правила</button> <button class="btn btn-red" style="padding:4px 8px" onclick="deleteSupplierDraft('${s.id}', '${safeName}')">Вид.</button></td></tr>`;
    }).join("");
  }

  const actions = !isAdmin ? "" : (!editSuppliersMode
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="startEditSuppliers()">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-blue" ${suppliersSaving ? "disabled" : ""} onclick="openAddSupplierModal()">+ Додати</button><button class="btn btn-green" ${suppliersSaving ? "disabled" : ""} onclick="saveAllSuppliers()">${suppliersSaving ? SAVING_LABEL : "Готово"}</button><button class="btn btn-gray" ${suppliersSaving ? "disabled" : ""} onclick="cancelEditSuppliers()">Відміна</button></div>`);

  return `
    <h3 style="margin-top:0; margin-bottom:8px">Постачальники</h3>
    <div style="margin-bottom:10px"><label style="font-size:13px; cursor:pointer"><input type="checkbox" ${showDeletedSuppliers?'checked':''} onchange="syncDraftInputs(); showDeletedSuppliers=this.checked; renderSettings();"> Показати видалені записи</label></div>
    ${actions}
    <div style="overflow-x:auto; max-width:100%;">
      <table class="tbl-compact">
        <tr><th>Назва</th><th>Правила</th>${(editSuppliersMode && isAdmin)?'<th>Дії</th>':''}</tr>
        ${rows}
      </table>
    </div>`;
}

function deleteSupplierDraft(id, name) {
  syncDraftInputs();
  const item = draftSuppliers.find(s => String(s.id) === String(id));
  if (!item) return;
  if (item._isNew) {
    draftSuppliers = draftSuppliers.filter(s => String(s.id) !== String(id));
    renderSettings();
    return;
  }
  const hasOps = journal.some(j => j.supplier === item.name);
  openConfirmModal({
    title: hasOps ? "Перенести в архів?" : "Видалення постачальника",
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

function restoreSupplierDraft(id) {
  syncDraftInputs();
  const item = draftSuppliers.find(s => String(s.id) === String(id));
  if (item) {
    item.is_active = true;
    renderSettings();
  }
}

function hardDeleteSupplierDraft(id, name) {
  syncDraftInputs();
  const item = draftSuppliers.find(s => String(s.id) === String(id));
  if (!item) return;
  if (journal.some(j => j.supplier === item.name)) {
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

const SAVING_LABEL = `<svg width="14" height="14" viewBox="0 0 24 24" style="vertical-align:-2px; margin-right:6px;"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="40 20"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.8s" repeatCount="indefinite"/></circle></svg>Зберігаю`;

// Показує «Зберігаю», поки триває запис у базу
async function saveAllSuppliers() {
  if (suppliersSaving) return;
  syncDraftInputs();
  for (const s of draftSuppliers) {
    if (!s._toHardDelete && !s.name.trim()) {
      showAlertModal("Назва постачальника не може бути порожньою!");
      return;
    }
  }

  suppliersSaving = true;
  renderSettings();
  try {
    if (!(await writeSuppliersDraft())) return;
    await loadAll();
    editSuppliersMode = false;
    draftSuppliers = null;
    suppliersSaving = false;
    await syncSuppliersCache();
  } catch (e) {
    showAlertModal("Не вдалося зберегти: " + e.message, "Помилка");
  } finally {
    if (suppliersSaving) {
      suppliersSaving = false;
      renderSettings();
    }
  }
}

async function writeSuppliersDraft() {
  for (const s of draftSuppliers) {
    if (s._isNew) {
      if (!s._toHardDelete) {
        const { error } = await db.from("suppliers").insert({ name: s.name.trim(), is_active: true, ocr_rules: (s.ocr_rules || "").trim() || null });
        if (error) { showAlertModal(`Помилка для "${s.name}": така назва вже існує!`); return false; }
      }
      continue;
    }

    const orig = (fullSuppliersCache || []).find(o => o.id === s.id);
    if (s._toHardDelete) {
      await db.from("suppliers").delete().eq("id", s.id);
      continue;
    }

    const newName = s.name.trim();
    const newActive = s.is_active !== false;
    if (orig && isSupplierChanged(orig, s)) {
      const { error } = await db.from("suppliers").update({ name: newName, is_active: newActive, ocr_rules: (s.ocr_rules || "").trim() || null }).eq("id", s.id);
      if (error) { showAlertModal(`Помилка для "${newName}": така назва вже існує!`); return false; }
      if (orig.name !== newName && journal.some(j => j.supplier === orig.name)) {
        await db.from("journal").update({ supplier: newName }).eq("supplier", orig.name);
      }
    }
  }
  return true;
}
