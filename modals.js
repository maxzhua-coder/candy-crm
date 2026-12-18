let editingJournalId = null;

function buildSelectOpts(list, valField, labelField, selectedVal, emptyLabel) {
  let html = emptyLabel !== undefined ? `<option value="">${emptyLabel}</option>` : "";
  const items = list.slice();
  if (selectedVal && !items.some(x => String(x[valField]) === String(selectedVal))) {
    html += `<option value="${selectedVal}" selected>${selectedVal}</option>`;
  }
  html += items.map(x => {
    const v = x[valField];
    const lbl = x[labelField];
    const sel = String(v) === String(selectedVal) ? "selected" : "";
    return `<option value="${v}" ${sel}>${lbl}</option>`;
  }).join("");
  return html;
}

function getModalButtonsHtml(type, rec) {
  const isAdmin = curUser && curUser.role === "admin";
  if (!rec || isAdmin) {
    return `
      <div style="margin-top:14px; display:flex; gap:6px; flex-wrap:wrap;">
        ${isAdmin ? `<button type="button" class="btn btn-green" data-primary="1" onclick="saveOp('${type}','posted')">Провести</button>` : ""}
        <button type="button" class="btn btn-yellow" ${!isAdmin ? 'data-primary="1"' : ''} onclick="saveOp('${type}','draft')">Записати</button>
        <button type="button" class="btn btn-gray" onclick="closeAppModal()">Відміна</button>
      </div>`;
  }
  if (rec.status === "draft") {
    return `
      <div style="margin-top:14px; display:flex; gap:6px; flex-wrap:wrap;">
        <button type="button" class="btn btn-yellow" data-primary="1" onclick="saveOp('${type}','draft')">Зберегти</button>
        <button type="button" class="btn btn-gray" onclick="closeAppModal()">Відміна</button>
      </div>`;
  }
  return `
    <div style="margin-top:14px; display:flex; gap:6px; flex-wrap:wrap;">
      <button type="button" class="btn btn-gray" data-primary="1" onclick="closeAppModal()">Закрити</button>
    </div>`;
}

function openEditOpModal(id) {
  const rec = journal.find(j => j.id === id);
  if (!rec) return;
  const op = rec.op_type || "";
  if (op === "Каса" || op === "Каса б/г") {
    openKasaFormModal(rec.outlet_from || "", rec);
    return;
  }
  if (op === "Витрата") {
    openExpFormModal(rec.outlet_from || "Загальні", rec);
    return;
  }
  if (op === "Переміщення" || op === "Переміщення (грн)") {
    openMoveModal(rec);
    return;
  }
  if (["Закупівля", "Закупівля (кг)", "Закупівля (грн)"].includes(op)) {
    openBuyFormModal(rec.outlet_to || rec.outlet_from || "", rec);
    return;
  }
  if (op === "Виплата ЗП") {
    openSalaryFormModal(rec.seller || "", rec);
    return;
  }
  if (op === "Передача готівки" || op === "Передача коштів") {
    openTransferModal(rec);
    return;
  }
  if (op === "Опл. пост." || op === "Аванс під товар" || op === "Оплата постачальнику") {
    openAdvanceFormModal(rec.supplier || "", rec);
    return;
  }
  if (op === "Виведення коштів" || op === "Виведення прибутку") {
    openWithdrawModal(rec);
    return;
  }
  if (op === "Спецціна") {
    openSpecPriceFormModal(rec.outlet_from || "", rec);
    return;
  }
  if (op === "Списання" || op === "Списання (грн)") {
    openWriteoffFormModal(rec.outlet_from || "", rec);
    return;
  }
  openModal("spec", rec);
}

function fmtEditNum(v) {
  return (v !== null && v !== undefined && +v !== 0) ? String(v).replace(".", ",") : "";
}

function escAttr(s) {
  return s ? String(s).replace(/"/g, "&quot;") : "";
}

function openModal(type, rec) {
  if (type === "kasa") {
    if (rec) openKasaFormModal(rec.outlet_from || "", rec);
    else openKasaSelectOutletModal();
    return;
  }
  if (type === "exp") {
    if (rec) openExpFormModal(rec.outlet_from || "Загальні", rec);
    else openExpSelectOutletModal();
    return;
  }
  if (type === "move") {
    openMoveModal(rec);
    return;
  }
  if (type === "buy") {
    if (rec) openBuyFormModal(rec.outlet_to || rec.outlet_from || "", rec);
    else openBuySelectOutletModal();
    return;
  }
  if (type === "salary") {
    if (rec) openSalaryFormModal(rec.seller || "", rec);
    else openSalarySelectSellerModal();
    return;
  }
  if (type === "transfer") {
    openTransferModal(rec);
    return;
  }
  if (type === "advance") {
    if (rec) openAdvanceFormModal(rec.supplier || "", rec);
    else openAdvanceSelectSupplierModal();
    return;
  }
  if (type === "withdraw") {
    openWithdrawModal(rec);
    return;
  }
  if (type === "specprice") {
    if (rec) openSpecPriceFormModal(rec.outlet_from || "", rec);
    else openSpecSelectOutletModal("specprice");
    return;
  }
  if (type === "writeoff") {
    if (rec) openWriteoffFormModal(rec.outlet_from || "", rec);
    else openSpecSelectOutletModal("writeoff");
    return;
  }

  editingJournalId = rec ? rec.id : null;
  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : today;

  const btns = getModalButtonsHtml(type, rec);
  const title = rec ? `Спецдії (№${rec.id})` : "Спецдії та Залишки";
  const specTypes = [
    { v: "Спецціна", l: "Продаж за спецціною (кг)" },
    { v: "Списання", l: "Списання товару (брак/просрочка)" },
    { v: "Взяв додому", l: "Взяв партнер додому (товар)" },
    { v: "Передача готівки", l: "Передача готівки між партнерами" },
    { v: "Опл. пост.", l: "Платіж постачальнику" },
    { v: "Виведення коштів", l: "Виведення коштів" },
    { v: "Стартовий залишок грошей", l: "Стартовий залишок грошей" },
    { v: "Стартовий залишок товару", l: "Стартовий залишок товару" }
  ];
  const curSpec = rec ? rec.op_type : "Спецціна";
  const specOpts = specTypes.map(x => `<option value="${x.v}" ${x.v === curSpec ? "selected" : ""}>${x.l}</option>`).join("");
  const allFrom = [...outlets.map(o => ({ v: o.name, l: o.name })), ...users.map(u => ({ v: u.display_name, l: u.display_name }))];
  const allTo = [...users.map(u => ({ v: u.display_name, l: u.display_name })), ...outlets.map(o => ({ v: o.name, l: o.name })), ...suppliers.map(s => ({ v: s.name, l: s.name }))];

  let defFrom = "", defTo = "", val1 = 0, val2 = 0;
  if (rec) {
    if (["Спецціна", "Списання", "Взяв додому"].includes(curSpec)) {
      defFrom = rec.outlet_from || ""; defTo = rec.responsible || ""; val1 = rec.weight_kg || 0;
      val2 = (+rec.weight_kg > 0 && +rec.amount_cash > 0) ? +(+rec.amount_cash / +rec.weight_kg).toFixed(2) : 0;
    } else if (curSpec === "Передача готівки") {
      defFrom = rec.outlet_from || ""; defTo = rec.outlet_to || ""; val1 = rec.amount_cash || 0;
    } else if (curSpec === "Опл. пост." || curSpec === "Аванс під товар") {
      defFrom = rec.responsible || ""; defTo = rec.supplier || ""; val1 = rec.amount_cash || 0;
    } else if (["Виведення коштів", "Виведення прибутку", "Стартовий залишок грошей"].includes(curSpec)) {
      defFrom = rec.responsible || ""; val1 = rec.amount_cash || 0;
    } else if (curSpec === "Стартовий залишок товару") {
      defTo = rec.outlet_to || ""; val1 = rec.amount_buy || 0; val2 = rec.amount_sell || 0;
    }
  }
  const bodyHtml = `
    <div class="form-group"><label>Операція</label><select id="mSpecType">${specOpts}</select></div>
    <div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${defDate}"></div>
    <div class="row2">
      <div class="form-group"><label>Хто / Звідки (ТТ або Партнер)</label><select id="mFrom">${buildSelectOpts(allFrom, "v", "l", defFrom)}</select></div>
      <div class="form-group"><label>Кому / Куди (Партнер, ТТ, Постач.)</label><select id="mTo">${buildSelectOpts(allTo, "v", "l", defTo)}</select></div>
    </div>
    <div class="row2">
      <div class="form-group"><label>Вага (кг) або Сума (грн)</label><input id="mCash" class="num-only" value="${fmtEditNum(val1)}"></div>
      <div class="form-group"><label>Спецціна за кг (або продаж старт)</label><input id="mSell" class="num-only" value="${fmtEditNum(val2)}"></div>
    </div>
    <div class="form-group"><label>Коментар</label><input id="mComm" value="${escAttr(rec ? rec.comment : "")}"></div>
    ${btns}`;

  openAppModal({ title, bodyHtml });
}

function closeModal() {
  closeAppModal();
}

async function saveOp(type, status) {
  if (type === "kasa") { await saveKasaOp(status); return; }
  if (type === "exp") { await saveExpOp(status); return; }
  if (type === "move") { await saveMoveOp(status); return; }
  if (type === "buy") { await saveBuyOp(status); return; }
  if (type === "salary") { await saveSalaryOp(status); return; }
  if (type === "transfer") { await saveTransferOp(status); return; }
  if (type === "advance") { await saveAdvanceOp(status); return; }
  if (type === "withdraw") { await saveWithdrawOp(status); return; }
  if (type === "specprice") { await saveSpecPriceOp(status); return; }
  if (type === "writeoff") { await saveWriteoffOp(status); return; }

  const op_date = document.getElementById("mDate").value;
  if (!op_date) { showAlertModal("Вкажіть дату операції!"); return; }

  let row = {
    op_date, status,
    outlet_from: null, outlet_to: null,
    responsible: null,
    seller: null, supplier: null, expense_category: null,
    is_candy: null, weight_kg: 0,
    amount_cash: 0, amount_cashless: 0,
    amount_buy: 0, amount_sell: 0, amount_sell_to: 0,
    payment_status: null, salary_accrued: 0,
    link_group: null,
    comment: document.getElementById("mComm") ? document.getElementById("mComm").value.trim() : ""
  };

  if (type === "spec") {
    const st = document.getElementById("mSpecType").value;
    const f = document.getElementById("mFrom").value;
    const t = document.getElementById("mTo").value;
    const c = parseNum(document.getElementById("mCash").value);
    const s = parseNum(document.getElementById("mSell").value);
    const priceF = getOutletPrice(f, op_date);
    if (st === "Спецціна") {
      const baseS = +(c * priceF).toFixed(2);
      row = { ...row, op_type: st, outlet_from: f, responsible: t || null, weight_kg: c, amount_cash: +(c * s).toFixed(2), amount_sell: baseS, amount_buy: +(baseS / getCoef(f)).toFixed(2) };
    } else if (st === "Списання" || st === "Взяв додому") {
      const baseS = +(c * priceF).toFixed(2);
      row = { ...row, op_type: st, outlet_from: f, responsible: t || null, weight_kg: c, amount_sell: baseS, amount_buy: +(baseS / getCoef(f)).toFixed(2) };
    } else if (st === "Передача готівки") {
      row = { ...row, op_type: st, outlet_from: f, outlet_to: t, amount_cash: c };
    } else if (st === "Опл. пост.") {
      row = { ...row, op_type: st, responsible: f || null, supplier: t, amount_cash: c };
    } else if (["Виведення коштів", "Виведення прибутку", "Стартовий залишок грошей"].includes(st)) {
      row = { ...row, op_type: st, responsible: f || null, amount_cash: c };
    } else if (st === "Стартовий залишок товару") {
      row = { ...row, op_type: st, outlet_to: t, amount_buy: c, amount_sell: s };
    }
  }

  if (editingJournalId) {
    const { error } = await db.from("journal").update(row).eq("id", editingJournalId);
    if (error) { showAlertModal("Помилка оновлення: " + error.message); return; }
  } else {
    const { error } = await db.from("journal").insert(row);
    if (error) { showAlertModal("Помилка збереження: " + error.message); return; }
  }

  editingJournalId = null;
  closeAppModal();
  loadAll();
}
