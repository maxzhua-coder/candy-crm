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
  let type = "spec";
  if (op === "Каса") type = "kasa";
  else if (op === "Закупівля") type = "buy";
  else if (op === "Переміщення") type = "move";
  else if (op === "Витрата") type = "exp";
  else if (op === "Виплата ЗП") type = "salary";
  openModal(type, rec);
}

function fmtEditNum(v) {
  return (v !== null && v !== undefined && +v !== 0) ? String(v).replace(".", ",") : "";
}

function escAttr(s) {
  return s ? String(s).replace(/"/g, "&quot;") : "";
}
function openModal(type, rec) {
  editingJournalId = rec ? rec.id : null;
  const yest = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : (type === "kasa" ? yest : today);

  const showResp = users.length > 1 ? "" : "hidden";
  const defResp = rec ? (rec.responsible || "") : (curUser ? curUser.display_name : "");
  const pOpts = buildSelectOpts(users, "display_name", "display_name", defResp, users.length > 1 ? "— Не вибрано —" : undefined);

  const btns = getModalButtonsHtml(type, rec);
  let title = "";
  let bodyHtml = "";

  if (type === "kasa") {
    title = rec ? `Каса дня (№${rec.id})` : "Каса дня";
    const defTt = rec ? rec.outlet_from : (outlets[0] ? outlets[0].name : "");
    const ttOpts = buildSelectOpts(outlets, "name", "name", defTt);
    const sOpts = buildSelectOpts(sellers, "name", "name", rec ? rec.seller : "");
    bodyHtml = `
      <div class="row2">
        <div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${defDate}"></div>
        <div class="form-group"><label>Точка</label><select id="mTt" onchange="onTtChange(${rec ? 'true' : 'false'})">${ttOpts}</select></div>
      </div>
      <div class="row2">
        <div class="form-group"><label>Готівка (грн)</label><input id="mCash" class="num-only" value="${fmtEditNum(rec ? rec.amount_cash : 0)}"></div>
        <div class="form-group" id="boxCashless"><label>Безготівка (грн)</label><input id="mCashless" class="num-only" value="${fmtEditNum(rec ? rec.amount_cashless : 0)}"></div>
      </div>
      <div class="row2">
        <div class="form-group"><label>Продавець</label><select id="mSeller">${sOpts}</select></div>
        <div class="form-group ${showResp}"><label>Відповідальний</label><select id="mResp">${pOpts}</select></div>
      </div>
      <div class="form-group"><label>Коментар</label><input id="mComm" value="${escAttr(rec ? rec.comment : "")}"></div>
      ${btns}`;
  } else if (type === "buy") {
    title = rec ? `Закупівля (№${rec.id})` : "Закупівля";
    const ttOpts = buildSelectOpts(outlets, "name", "name", rec ? rec.outlet_to : "");
    const supOpts = buildSelectOpts(suppliers, "name", "name", rec ? rec.supplier : "");
    const isCandy = rec ? !!rec.is_candy : true;
    const payVal = rec ? (rec.payment_status || "paid") : "paid";
    bodyHtml = `
      <div class="row2">
        <div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${defDate}"></div>
        <div class="form-group"><label>Точка</label><select id="mTt">${ttOpts}</select></div>
      </div>
      <div class="row2">
        <div class="form-group"><label>Постачальник</label><select id="mSup">${supOpts}</select></div>
        <div class="form-group"><label>Тип товару</label>
          <select id="mCandy" onchange="onBuyCandyChange()">
            <option value="true" ${isCandy ? "selected" : ""}>Цукерки (кг)</option>
            <option value="false" ${!isCandy ? "selected" : ""}>Супутка (грн)</option>
          </select>
        </div>
      </div>
      <div class="row2">
        <div class="form-group" id="boxBuyKg"><label>Вага (кг)</label><input id="mKg" class="num-only" value="${fmtEditNum(rec ? rec.weight_kg : 0)}"></div>
        <div class="form-group"><label>Сума закупівлі (грн)</label><input id="mBuy" class="num-only" value="${fmtEditNum(rec ? rec.amount_buy : 0)}"></div>
      </div>
      <div class="form-group" id="boxBuySell"><label>Сума продажу супутки (грн)</label><input id="mSell" class="num-only" value="${fmtEditNum(rec ? rec.amount_sell : 0)}"></div>
      <div class="row2">
        <div class="form-group"><label>Оплата</label>
          <select id="mPay">
            <option value="paid" ${payVal === "paid" ? "selected" : ""}>Оплачено одразу</option>
            <option value="debt" ${payVal === "debt" ? "selected" : ""}>В борг</option>
            <option value="advance" ${payVal === "advance" ? "selected" : ""}>В рахунок авансу</option>
          </select>
        </div>
        <div class="form-group ${showResp}"><label>Хто оплатив</label><select id="mResp">${pOpts}</select></div>
      </div>
      <div class="form-group"><label>Коментар</label><input id="mComm" value="${escAttr(rec ? rec.comment : "")}"></div>
      ${btns}`;
  }
  else if (type === "move") {
    title = rec ? `Переміщення (№${rec.id})` : "Переміщення";
    const fromOpts = buildSelectOpts(outlets, "name", "name", rec ? rec.outlet_from : (outlets[0] ? outlets[0].name : ""));
    const toOpts = buildSelectOpts(outlets, "name", "name", rec ? rec.outlet_to : (outlets[1] ? outlets[1].name : (outlets[0] ? outlets[0].name : "")));
    const isCandy = rec ? !!rec.is_candy : true;
    const rawVal = rec ? (isCandy ? rec.weight_kg : rec.amount_sell) : 0;
    bodyHtml = `
      <div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${defDate}"></div>
      <div class="row2">
        <div class="form-group"><label>Звідки (ТТ1)</label><select id="mFrom">${fromOpts}</select></div>
        <div class="form-group"><label>Куди (ТТ2)</label><select id="mTo">${toOpts}</select></div>
      </div>
      <div class="row2">
        <div class="form-group"><label>Тип товару</label>
          <select id="mCandy">
            <option value="true" ${isCandy ? "selected" : ""}>Цукерки (кг)</option>
            <option value="false" ${!isCandy ? "selected" : ""}>Супутка (грн)</option>
          </select>
        </div>
        <div class="form-group"><label>Вага (кг) або Сума (грн)</label><input id="mVal" class="num-only" value="${fmtEditNum(rawVal)}"></div>
      </div>
      <div class="form-group ${showResp}"><label>Відповідальний</label><select id="mResp">${pOpts}</select></div>
      <div class="form-group"><label>Коментар</label><input id="mComm" value="${escAttr(rec ? rec.comment : "")}"></div>
      ${btns}`;
  } else if (type === "exp") {
    title = rec ? `Витрата (№${rec.id})` : "Витрата";
    const ttList = [{ name: "Загальні витрати" }, ...outlets];
    const ttOpts = buildSelectOpts(ttList, "name", "name", rec ? (rec.outlet_from || "Загальні витрати") : "Загальні витрати");
    const cats = (typeof expenseCategories !== "undefined" && expenseCategories.length) ? expenseCategories : [];
    const catOpts = buildSelectOpts(cats, "name", "name", rec ? (rec.expense_category || "") : "", "— Не вказано —");
    bodyHtml = `
      <div class="row2">
        <div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${defDate}"></div>
        <div class="form-group"><label>Торгова точка</label><select id="mTarget">${ttOpts}</select></div>
      </div>
      <div class="row2">
        <div class="form-group"><label>Вид витрат</label><select id="mExpCat">${catOpts}</select></div>
        <div class="form-group"><label>Сума (грн)</label><input id="mCash" class="num-only" value="${fmtEditNum(rec ? rec.amount_cash : 0)}"></div>
      </div>
      <div class="form-group ${showResp}"><label>З чийого гаманця</label><select id="mResp">${pOpts}</select></div>
      <div class="form-group"><label>Коментар</label><input id="mComm" value="${escAttr(rec ? rec.comment : "")}"></div>
      ${btns}`;
  } else if (type === "salary") {
    title = rec ? `Виплата ЗП (№${rec.id})` : "Виплата ЗП";
    const sOpts = buildSelectOpts(sellers, "name", "name", rec ? rec.seller : "");
    bodyHtml = `
      <div class="row2">
        <div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${defDate}"></div>
        <div class="form-group"><label>Продавець</label><select id="mSeller">${sOpts}</select></div>
      </div>
      <div class="row2">
        <div class="form-group"><label>Сума виплати (грн)</label><input id="mCash" class="num-only" value="${fmtEditNum(rec ? rec.amount_cash : 0)}"></div>
        <div class="form-group ${showResp}"><label>З чийого гаманця</label><select id="mResp">${pOpts}</select></div>
      </div>
      <div class="form-group"><label>Коментар</label><input id="mComm" value="${escAttr(rec ? rec.comment : "")}"></div>
      ${btns}`;
  } else if (type === "spec") {
    title = rec ? `Спецдії (№${rec.id})` : "Спецдії та Залишки";
    const specTypes = [
      { v: "Спецціна", l: "Продаж за спецціною (кг)" },
      { v: "Списання", l: "Списання товару (брак/просрочка)" },
      { v: "Взяв додому", l: "Взяв партнер додому (товар)" },
      { v: "Передача готівки", l: "Передача готівки між партнерами" },
      { v: "Аванс під товар", l: "Аванс під товар (гроші в борг)" },
      { v: "Виведення прибутку", l: "Виведення прибутку" },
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
      } else if (curSpec === "Аванс під товар") {
        defFrom = rec.responsible || ""; defTo = rec.supplier || ""; val1 = rec.amount_cash || 0;
      } else if (["Виведення прибутку", "Стартовий залишок грошей"].includes(curSpec)) {
        defFrom = rec.responsible || ""; val1 = rec.amount_cash || 0;
      } else if (curSpec === "Стартовий залишок товару") {
        defTo = rec.outlet_to || ""; val1 = rec.amount_buy || 0; val2 = rec.amount_sell || 0;
      }
    }
    bodyHtml = `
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
  }

  openAppModal({
    title,
    bodyHtml,
    onOpen: () => {
      if (type === "kasa") onTtChange(!!rec);
      if (type === "buy") onBuyCandyChange();
    }
  });
}

function onTtChange(keepSeller) {
  const tt = outlets.find(o => o.name === document.getElementById("mTt").value);
  if (!tt) return;
  document.getElementById("boxCashless").style.display = tt.has_cashless ? "block" : "none";
  if (!tt.has_cashless) document.getElementById("mCashless").value = "";
  if (!keepSeller && tt.default_seller) document.getElementById("mSeller").value = tt.default_seller;
}

function onBuyCandyChange() {
  const el = document.getElementById("mCandy");
  if (!el) return;
  const isCandy = el.value === "true";
  const boxKg = document.getElementById("boxBuyKg");
  const boxSell = document.getElementById("boxBuySell");
  if (boxKg) boxKg.style.display = isCandy ? "block" : "none";
  if (boxSell) boxSell.style.display = isCandy ? "none" : "block";
}

function closeModal() {
  closeAppModal();
}

async function saveOp(type, status) {
  const op_date = document.getElementById("mDate").value;
  if (!op_date) { alert("Вкажіть дату операції!"); return; }

  const respEl = document.getElementById("mResp");
  let resp = respEl ? respEl.value : (users[0] ? users[0].display_name : "");

  if (users.length > 1 && respEl && !resp && ["kasa", "buy", "move", "exp", "salary"].includes(type)) {
    if (!confirm("Ввести дані без відповідально?")) return;
  }

  let row = {
    op_date,
    status,
    outlet_from: null,
    outlet_to: null,
    responsible: resp || null,
    seller: null,
    supplier: null,
    expense_category: null,
    is_candy: null,
    weight_kg: 0,
    amount_cash: 0,
    amount_cashless: 0,
    amount_buy: 0,
    amount_sell: 0,
    amount_sell_to: 0,
    payment_status: null,
    salary_accrued: 0,
    comment: document.getElementById("mComm") ? document.getElementById("mComm").value.trim() : ""
  };

  if (type === "kasa") {
    const tt = document.getElementById("mTt").value;
    const cash = parseNum(document.getElementById("mCash").value);
    const cashless = parseNum(document.getElementById("mCashless").value);
    const seller = document.getElementById("mSeller").value;
    const sObj = allSellers.find(s => s.name === seller);
    let zp = 0;
    if (sObj) {
      const sRates = rates.filter(rt => rt.seller_id === sObj.id && rt.effective_date <= op_date)
        .sort((a, b) => b.effective_date.localeCompare(a.effective_date) || b.id - a.id);
      const r = sRates[0];
      if (r) {
        const calc = (+r.fixed_rate || 0) + (cash + cashless) * ((+r.percent_rate || 0) / 100);
        zp = (+r.min_daily || 0) > 0 ? Math.max(calc, +r.min_daily) : calc;
      }
    }
    row = {
      ...row,
      op_type: "Каса",
      outlet_from: tt,
      seller,
      amount_cash: cash,
      amount_cashless: cashless,
      amount_buy: +((cash + cashless) / getCoef(tt)).toFixed(2),
      salary_accrued: +zp.toFixed(2)
    };
  } else if (type === "buy") {
    const ttName = document.getElementById("mTt").value;
    const price = getOutletPrice(ttName, op_date);
    const is_candy = document.getElementById("mCandy").value === "true";
    const kg = is_candy ? parseNum(document.getElementById("mKg").value) : 0;
    const buy = parseNum(document.getElementById("mBuy").value);
    const sell = is_candy ? +(kg * price).toFixed(2) : parseNum(document.getElementById("mSell").value);
    row = {
      ...row,
      op_type: "Закупівля",
      outlet_to: ttName,
      supplier: document.getElementById("mSup").value,
      is_candy,
      weight_kg: kg,
      amount_buy: buy,
      amount_sell: sell,
      payment_status: document.getElementById("mPay").value
    };
  } else if (type === "move") {
    const fName = document.getElementById("mFrom").value;
    const tName = document.getElementById("mTo").value;
    const is_candy = document.getElementById("mCandy").value === "true";
    const val = parseNum(document.getElementById("mVal").value);
    const priceFrom = getOutletPrice(fName, op_date);
    const priceTo = getOutletPrice(tName, op_date);
    const sFrom = is_candy ? +(val * priceFrom).toFixed(2) : val;
    const sTo = is_candy ? +(val * priceTo).toFixed(2) : val;
    row = {
      ...row,
      op_type: "Переміщення",
      outlet_from: fName,
      outlet_to: tName,
      is_candy,
      weight_kg: is_candy ? val : 0,
      amount_sell: sFrom,
      amount_sell_to: sTo,
      amount_buy: +(sFrom / getCoef(fName)).toFixed(2)
    };
  } else if (type === "exp") {
    const trg = document.getElementById("mTarget").value;
    const cat = document.getElementById("mExpCat") ? document.getElementById("mExpCat").value : "";
    row = {
      ...row,
      op_type: "Витрата",
      outlet_from: trg,
      expense_category: cat || null,
      amount_cash: parseNum(document.getElementById("mCash").value)
    };
  } else if (type === "salary") {
    row = {
      ...row,
      op_type: "Виплата ЗП",
      seller: document.getElementById("mSeller").value,
      amount_cash: parseNum(document.getElementById("mCash").value)
    };
  } else if (type === "spec") {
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
    } else if (st === "Аванс під товар") {
      row = { ...row, op_type: st, responsible: f || null, supplier: t, amount_cash: c };
    } else if (st === "Виведення прибутку" || st === "Стартовий залишок грошей") {
      row = { ...row, op_type: st, responsible: f || null, amount_cash: c };
    } else if (st === "Стартовий залишок товару") {
      row = { ...row, op_type: st, outlet_to: t, amount_buy: c, amount_sell: s };
    }
  }

  if (editingJournalId) {
    const { error } = await db.from("journal").update(row).eq("id", editingJournalId);
    if (error) { alert("Помилка оновлення: " + error.message); return; }
  } else {
    const { error } = await db.from("journal").insert(row);
    if (error) { alert("Помилка збереження: " + error.message); return; }
  }

  editingJournalId = null;
  closeAppModal();
  loadAll();
}
