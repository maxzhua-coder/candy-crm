function openBuySelectOutletModal() {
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
    return `<button type="button" class="btn btn-blue" style="${btnStyle}" onclick="openBuyFormModal('${safeName}')">${o.name}</button>`;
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

function makeBuyRowInline(label, controlHtml, extraClass) {
  return `
    <div class="${extraClass || ''}" style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
      <label style="margin:0; font-size:14px; font-weight:600; color:#334155; white-space:nowrap;">${label}</label>
      <div style="width:170px; flex-shrink:0;">${controlHtml}</div>
    </div>`;
}

function openBuyFormModal(ttName, rec) {
  editingJournalId = rec ? rec.id : null;
  const resolvedTt = rec ? (rec.outlet_to || rec.outlet_from || ttName) : ttName;
  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : today;

  const supOpts = buildSelectOpts(suppliers, "name", "name", rec ? rec.supplier : "");

  const isEditUah = rec && (rec.op_type === "Закупівля (грн)" || rec.is_candy === false);
  const buyVal = rec ? fmtEditNum(rec.amount_buy) : "";
  const kgVal = rec && !isEditUah ? fmtEditNum(rec.weight_kg) : "";
  const sellVal = rec && isEditUah ? fmtEditNum(rec.amount_sell) : "";

  const defResp = rec
    ? (rec.responsible || "Борг")
    : (curUser ? curUser.display_name : "Борг");
  const respList = [...users.map(u => ({ v: u.display_name, l: u.display_name })), { v: "Борг", l: "Борг" }];
  const pOpts = buildSelectOpts(respList, "v", "l", defResp);

  const inpStyle = "width:100%; box-sizing:border-box; margin:0;";

  let rowsHtml = [
    makeBuyRowInline("Дата", `<input id="mDate" type="date" style="${inpStyle}" value="${defDate}">`),
    makeBuyRowInline("Постачальник", `<select id="mSup" style="${inpStyle}">${supOpts}</select>`),
    makeBuyRowInline("Сума закупівлі", `<input id="mBuy" class="num-only" style="${inpStyle}" value="${buyVal}">`)
  ];

  if (!rec) {
    rowsHtml.push(makeBuyRowInline("Кількість (кг)", `<input id="mKg" class="num-only" style="${inpStyle}" value="">`));
    rowsHtml.push(makeBuyRowInline("Сума (грн)", `<input id="mSell" class="num-only" style="${inpStyle}" value="">`));
  } else if (isEditUah) {
    rowsHtml.push(`<input id="mKg" type="hidden" value="">`);
    rowsHtml.push(makeBuyRowInline("Сума (грн)", `<input id="mSell" class="num-only" style="${inpStyle}" value="${sellVal}">`));
  } else {
    rowsHtml.push(makeBuyRowInline("Кількість (кг)", `<input id="mKg" class="num-only" style="${inpStyle}" value="${kgVal}">`));
    rowsHtml.push(`<input id="mSell" type="hidden" value="">`);
  }

  rowsHtml.push(makeBuyRowInline("Відповідальний", `<select id="mResp" style="${inpStyle}">${pOpts}</select>`));
  if (rec) {
    rowsHtml.push(makeBuyRowInline("Коментар", `<input id="mComm" style="${inpStyle}" value="${escAttr(rec.comment || "")}">`));
  }

  const btns = getModalButtonsHtml("buy", rec);
  const title = rec ? `${rec.op_type}: ${resolvedTt} (№${rec.id})` : `Закупівля: ${resolvedTt}`;

  openAppModal({
    title,
    bodyHtml: `
      <input id="mTt" type="hidden" value="${escAttr(resolvedTt)}">
      <input id="mEditOpType" type="hidden" value="${rec ? escAttr(rec.op_type) : ''}">
      ${rowsHtml.join("")}
      ${btns}`,
    onOpen: () => {
      if (!rec) {
        const inp = document.getElementById("mBuy");
        if (inp) inp.focus();
      }
    }
  });
}

async function saveBuyOp(status) {
  const op_date = document.getElementById("mDate").value;
  if (!op_date) { alert("Вкажіть дату операції!"); return; }

  const ttName = document.getElementById("mTt").value;
  const sup = document.getElementById("mSup").value;
  const buy = parseNum(document.getElementById("mBuy").value);
  const kgEl = document.getElementById("mKg");
  const kg = kgEl ? parseNum(kgEl.value) : 0;
  const sellEl = document.getElementById("mSell");
  const sellUah = sellEl ? parseNum(sellEl.value) : 0;

  if (buy <= 0) {
    alert("Введіть суму закупівлі (більшу за 0)!");
    const bInp = document.getElementById("mBuy");
    if (bInp) bInp.focus();
    return;
  }

  if (kg <= 0 && sellUah <= 0) {
    alert("Введіть кількість (кг) або суму продажу (грн)!");
    return;
  }

  const respRaw = document.getElementById("mResp").value;
  const isDebt = !respRaw || respRaw === "Борг";
  const resp = isDebt ? null : respRaw;
  const payStatus = isDebt ? "debt" : "paid";
  const commEl = document.getElementById("mComm");
  const comm = commEl ? commEl.value.trim() : "";

  const price = getOutletPrice(ttName, op_date);
  const sellCandy = +(kg * price).toFixed(2);

  if (editingJournalId) {
    const editOpType = document.getElementById("mEditOpType").value;
    const isUah = editOpType === "Закупівля (грн)" || (kg <= 0 && sellUah > 0);
    const finalOpType = isUah ? "Закупівля (грн)" : "Закупівля (кг)";
    const row = {
      op_date,
      status,
      op_type: finalOpType,
      outlet_from: null,
      outlet_to: ttName,
      responsible: resp,
      seller: null,
      supplier: sup || null,
      expense_category: null,
      is_candy: !isUah,
      weight_kg: isUah ? 0 : kg,
      amount_cash: 0,
      amount_cashless: 0,
      amount_buy: buy,
      amount_sell: isUah ? sellUah : sellCandy,
      amount_sell_to: 0,
      payment_status: payStatus,
      salary_accrued: 0,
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
    outlet_from: null,
    outlet_to: ttName,
    responsible: resp,
    seller: null,
    supplier: sup || null,
    expense_category: null,
    weight_kg: 0,
    amount_cash: 0,
    amount_cashless: 0,
    amount_buy: 0,
    amount_sell: 0,
    amount_sell_to: 0,
    payment_status: payStatus,
    salary_accrued: 0,
    comment: ""
  };

  if (kg > 0 && sellUah > 0) {
    const totalRetail = sellCandy + sellUah;
    const buyCandy = totalRetail > 0 ? +(buy * (sellCandy / totalRetail)).toFixed(2) : +(buy / 2).toFixed(2);
    const buyUah = +(buy - buyCandy).toFixed(2);

    rowsToInsert.push({
      ...baseRow,
      op_type: "Закупівля (кг)",
      is_candy: true,
      weight_kg: kg,
      amount_buy: buyCandy,
      amount_sell: sellCandy
    });
    rowsToInsert.push({
      ...baseRow,
      op_type: "Закупівля (грн)",
      is_candy: false,
      weight_kg: 0,
      amount_buy: buyUah,
      amount_sell: sellUah
    });
  } else if (kg > 0) {
    rowsToInsert.push({
      ...baseRow,
      op_type: "Закупівля (кг)",
      is_candy: true,
      weight_kg: kg,
      amount_buy: buy,
      amount_sell: sellCandy
    });
  } else {
    rowsToInsert.push({
      ...baseRow,
      op_type: "Закупівля (грн)",
      is_candy: false,
      weight_kg: 0,
      amount_buy: buy,
      amount_sell: sellUah
    });
  }

  const { error } = await db.from("journal").insert(rowsToInsert);
  if (error) { alert("Помилка збереження: " + error.message); return; }

  closeAppModal();
  loadAll();
}
