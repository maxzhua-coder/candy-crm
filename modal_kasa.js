function openKasaSelectOutletModal() {
  if (!outlets.length) {
    alert("Спочатку додайте хоча б одну торгову точку в Довідниках!");
    return;
  }
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const btnStyle = isMob
    ? "width:100%; padding:14px 16px; font-size:16px; font-weight:600; text-align:center;"
    : "width:100%; padding:9px 12px; font-size:14px; font-weight:600; text-align:center;";

  const ttBtns = outlets.map(o => {
    const safeName = o.name.replace(/'/g, "\\'");
    return `<button type="button" class="btn btn-blue" style="${btnStyle}" onclick="openKasaFormModal('${safeName}')">${o.name}</button>`;
  }).join("");

  openAppModal({
    title: "Оберіть торгову точку",
    bodyHtml: `
      <div style="display:flex; flex-direction:column; gap:${isMob ? '10px' : '8px'};">
        ${ttBtns}
        <button type="button" class="btn btn-gray" style="${btnStyle} margin-top:4px;" onclick="closeAppModal()">Відміна</button>
      </div>`
  });
}

function calcSellerShiftZp(sellerName, opDate, totalRevenue) {
  const sObj = allSellers.find(s => s.name === sellerName);
  if (!sObj) return 0;
  const sRates = rates
    .filter(rt => rt.seller_id === sObj.id && rt.effective_date <= opDate)
    .sort((a, b) => b.effective_date.localeCompare(a.effective_date) || b.id - a.id);
  const r = sRates[0];
  if (!r) return 0;
  const calc = (+r.fixed_rate || 0) + totalRevenue * ((+r.percent_rate || 0) / 100);
  const zp = (+r.min_daily || 0) > 0 ? Math.max(calc, +r.min_daily) : calc;
  return +zp.toFixed(2);
}

function openKasaFormModal(ttName, rec) {
  editingJournalId = rec ? rec.id : null;
  const ttObj = allOutlets.find(o => o.name === ttName) || {};
  const hasCashless = rec ? (+rec.amount_cashless > 0 || !!ttObj.has_cashless) : !!ttObj.has_cashless;

  const yest = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : yest;
  const defSeller = rec ? (rec.seller || "") : (ttObj.default_seller || "");
  const defResp = rec ? (rec.responsible || "") : (curUser ? curUser.display_name : "");

  const showResp = users.length > 1 ? "" : "hidden";
  const sOpts = buildSelectOpts(sellers, "name", "name", defSeller);
  const pOpts = buildSelectOpts(users, "display_name", "display_name", defResp, users.length > 1 ? "— Не вибрано —" : undefined);

  const cashVal = rec ? fmtEditNum(rec.amount_cash) : "";
  const cashlessVal = rec ? fmtEditNum(rec.amount_cashless) : "";
  const feeVal = !rec && (+ttObj.daily_fee > 0) ? String(ttObj.daily_fee).replace(".", ",") : "";
  const commVal = rec ? escAttr(rec.comment || "") : "";

  const cashlessHtml = hasCashless
    ? `<div class="form-group"><label>Безготівка (грн)</label><input id="mCashless" class="num-only" value="${cashlessVal}"></div>`
    : `<input id="mCashless" type="hidden" value="">`;

  const feeHtml = !rec
    ? `<div class="form-group"><label>Плата за місце (грн)</label><input id="mFee" class="num-only" value="${feeVal}"></div>`
    : "";

  const btns = getModalButtonsHtml("kasa", rec);

  openAppModal({
    title: rec ? `Каса ${ttName} (№${rec.id})` : `Каса ${ttName}`,
    bodyHtml: `
      <input id="mTt" type="hidden" value="${escAttr(ttName)}">
      <div class="row2">
        <div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${defDate}"></div>
        <div class="form-group"><label>Продавець</label><select id="mSeller">${sOpts}</select></div>
      </div>
      <div class="row2">
        <div class="form-group"><label>Готівка (грн)</label><input id="mCash" class="num-only" value="${cashVal}"></div>
        ${cashlessHtml}
      </div>
      <div class="row2">
        ${feeHtml}
        <div class="form-group ${showResp}"><label>Відповідальний</label><select id="mResp">${pOpts}</select></div>
      </div>
      <div class="form-group"><label>Коментар</label><input id="mComm" value="${commVal}"></div>
      ${btns}`,
    onOpen: () => {
      const inp = document.getElementById("mCash");
      if (inp) inp.focus();
    }
  });
}

async function saveKasaOp(status) {
  const op_date = document.getElementById("mDate").value;
  if (!op_date) { alert("Вкажіть дату операції!"); return; }

  const tt = document.getElementById("mTt").value;
  const cash = parseNum(document.getElementById("mCash").value);
  const cashlessEl = document.getElementById("mCashless");
  const cashless = cashlessEl ? parseNum(cashlessEl.value) : 0;
  const feeEl = document.getElementById("mFee");
  const fee = feeEl ? parseNum(feeEl.value) : 0;
  const seller = document.getElementById("mSeller").value;
  const respEl = document.getElementById("mResp");
  const resp = respEl ? respEl.value : (users[0] ? users[0].display_name : "");
  const comm = document.getElementById("mComm").value.trim();

  if (users.length > 1 && respEl && !resp) {
    if (!confirm("Ввести дані без відповідально?")) return;
  }

  const totalRev = cash + cashless;
  const zp = calcSellerShiftZp(seller, op_date, totalRev);
  const coef = getCoef(tt);

  if (editingJournalId) {
    const row = {
      op_date,
      status,
      op_type: "Каса",
      outlet_from: tt,
      outlet_to: null,
      responsible: resp || null,
      seller: seller || null,
      supplier: null,
      expense_category: null,
      is_candy: null,
      weight_kg: 0,
      amount_cash: cash,
      amount_cashless: cashless,
      amount_buy: +(totalRev / coef).toFixed(2),
      amount_sell: 0,
      amount_sell_to: 0,
      payment_status: null,
      salary_accrued: zp,
      comment: comm
    };
    const { error } = await db.from("journal").update(row).eq("id", editingJournalId);
    if (error) { alert("Помилка оновлення: " + error.message); return; }
    editingJournalId = null;
    closeAppModal();
    loadAll();
    return;
  }

  const rowsToInsert = [];
  const baseRow = {
    op_date,
    status,
    outlet_from: tt,
    outlet_to: null,
    responsible: resp || null,
    seller: seller || null,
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
    comment: ""
  };

  if (cash > 0 || cashless === 0) {
    rowsToInsert.push({
      ...baseRow,
      op_type: "Каса",
      amount_cash: cash,
      amount_buy: +(cash / coef).toFixed(2),
      salary_accrued: zp,
      comment: comm
    });
  }

  if (cashless > 0) {
    rowsToInsert.push({
      ...baseRow,
      op_type: "Каса",
      amount_cashless: cashless,
      amount_buy: +(cashless / coef).toFixed(2),
      salary_accrued: cash > 0 ? 0 : zp,
      comment: comm ? `Безготівка (${comm})` : "Безготівка"
    });
  }

  if (fee > 0) {
    const hasPlaceCat = Array.isArray(expenseCategories) && expenseCategories.some(c => c.name === "Місце");
    rowsToInsert.push({
      ...baseRow,
      op_type: "Витрата",
      seller: null,
      expense_category: hasPlaceCat ? "Місце" : null,
      amount_cash: fee,
      comment: "Місце"
    });
  }

  const { error } = await db.from("journal").insert(rowsToInsert);
  if (error) { alert("Помилка збереження: " + error.message); return; }

  closeAppModal();
  loadAll();
}
