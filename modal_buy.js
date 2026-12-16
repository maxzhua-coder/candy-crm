let editingLinkedBuyIds = [];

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

function makeBuyRowInline(label, controlHtml, extraClass, rowId) {
  const idAttr = rowId ? `id="${rowId}"` : "";
  return `
    <div ${idAttr} class="${extraClass || ''}" style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
      <label style="margin:0; font-size:14px; font-weight:600; color:#334155; white-space:nowrap;">${label}</label>
      <div style="width:170px; flex-shrink:0;">${controlHtml}</div>
    </div>`;
}

function extractBuyPayDateIso(rawComm) {
  const m = String(rawComm || "").match(/\|\|\s*(\d{2})\.(\d{2})\.(\d{4})/);
  if (!m) return "";
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function stripAutoMarkupComment(rawComm) {
  let s = (rawComm || "").trim();
  if (/^↳(\s*до накладної)?$/i.test(s)) return "";
  s = s.replace(/^(Націнка|Н):\s*[-0-9.,]+%\s*/i, "").trim();
  s = s.replace(/^\|\|\s*\d{2}\.\d{2}\.\d{4}\s*/i, "").trim();
  s = s.replace(/^\/\/\s*/, "").trim();
  return s;
}

function buildBuyFullComment(totalSell, totalBuy, payDateIso, userComment) {
  let leftPart = "";
  if (totalBuy > 0 && totalSell > 0) {
    const pct = ((totalSell / totalBuy - 1) * 100).toFixed(1).replace(".", ",");
    leftPart = `Н: ${pct}%`;
  }
  const payDateStr = payDateIso ? fmtDate(payDateIso) : "";
  if (payDateStr && payDateStr !== "—") {
    leftPart = leftPart ? `${leftPart} || ${payDateStr}` : `|| ${payDateStr}`;
  }
  const cleanComm = (userComment || "").trim();
  if (leftPart && cleanComm) return `${leftPart} // ${cleanComm}`;
  return leftPart || cleanComm;
}

function onBuyRespChange() {
  const respEl = document.getElementById("mResp");
  const rowPayDate = document.getElementById("rowBuyPayDate");
  const payDateInp = document.getElementById("mPayDate");
  if (!respEl || !rowPayDate) return;

  const isDebt = !respEl.value || respEl.value === "Борг";
  if (isDebt) {
    rowPayDate.style.display = "none";
  } else {
    rowPayDate.style.display = "flex";
    if (payDateInp && !payDateInp.value) {
      payDateInp.value = new Date().toISOString().slice(0, 10);
    }
  }
}

function openBuyFormModal(ttName, rec) {
  editingJournalId = rec ? rec.id : null;
  editingLinkedBuyIds = [];

  let mainRec = rec || null;
  let subRec = null;

  if (rec && rec.link_group) {
    const pair = journal.filter(j => j.link_group === rec.link_group);
    if (pair.length > 0) {
      editingLinkedBuyIds = pair.map(j => j.id);
      mainRec = pair.find(j => j.op_type === "Закупівля (кг)" || +j.weight_kg > 0) || pair[0];
      subRec = pair.find(j => j.id !== mainRec.id) || null;
    }
  } else if (rec) {
    editingLinkedBuyIds = [rec.id];
  }

  const baseRec = mainRec || rec;
  const resolvedTt = baseRec ? (baseRec.outlet_to || baseRec.outlet_from || ttName) : ttName;
  const today = new Date().toISOString().slice(0, 10);
  const defDate = baseRec ? baseRec.op_date : today;
  const isAdmin = curUser && curUser.role === "admin";

  const supOpts = buildSelectOpts(suppliers, "name", "name", baseRec ? baseRec.supplier : "");

  let buyVal = "", kgVal = "", sellVal = "", commVal = "", savedPayDate = "";
  if (baseRec) {
    savedPayDate = extractBuyPayDateIso(baseRec.comment);
    if (subRec) {
      buyVal = fmtEditNum(+mainRec.amount_buy + +subRec.amount_buy);
      kgVal = fmtEditNum(mainRec.weight_kg);
      sellVal = fmtEditNum(subRec.amount_sell);
      commVal = stripAutoMarkupComment(mainRec.comment);
    } else {
      const isSingleUah = baseRec.op_type === "Закупівля (грн)" || baseRec.is_candy === false;
      buyVal = fmtEditNum(baseRec.amount_buy);
      kgVal = isSingleUah ? "" : fmtEditNum(baseRec.weight_kg);
      sellVal = isSingleUah ? fmtEditNum(baseRec.amount_sell) : "";
      commVal = stripAutoMarkupComment(baseRec.comment);
    }
  }

  const defResp = baseRec
    ? (baseRec.responsible || "Борг")
    : (curUser ? curUser.display_name : "Борг");
  const respList = [...users.map(u => ({ v: u.display_name, l: u.display_name })), { v: "Борг", l: "Борг" }];
  const pOpts = buildSelectOpts(respList, "v", "l", defResp);

  const defPayDate = savedPayDate || (defResp !== "Борг" ? (baseRec ? baseRec.op_date : today) : "");
  const showPayDateRow = !!(baseRec && isAdmin);

  const inpStyle = "width:100%; box-sizing:border-box; margin:0;";

  const rowsHtml = [
    makeBuyRowInline("Дата", `<input id="mDate" type="date" style="${inpStyle}" value="${defDate}">`),
    makeBuyRowInline("Постачальник", `<select id="mSup" style="${inpStyle}">${supOpts}</select>`),
    makeBuyRowInline("Сума закупівлі", `<input id="mBuy" class="num-only" style="${inpStyle}" value="${buyVal}">`),
    makeBuyRowInline("Кількість (кг)", `<input id="mKg" class="num-only" style="${inpStyle}" value="${kgVal}">`),
    makeBuyRowInline("Сума (грн)", `<input id="mSell" class="num-only" style="${inpStyle}" value="${sellVal}">`),
    makeBuyRowInline("Відповідальний", `<select id="mResp" style="${inpStyle}" onchange="onBuyRespChange()">${pOpts}</select>`),
    showPayDateRow ? makeBuyRowInline("Дата оплати", `<input id="mPayDate" type="date" style="${inpStyle}" value="${defPayDate}">`, "", "rowBuyPayDate") : "",
    baseRec ? makeBuyRowInline("Коментар", `<input id="mComm" style="${inpStyle}" value="${escAttr(commVal)}">`) : ""
  ].join("");

  const btns = getModalButtonsHtml("buy", baseRec);
  const title = baseRec
    ? (subRec ? `Закупівля (зв'язка): ${resolvedTt}` : `${baseRec.op_type}: ${resolvedTt} (№${baseRec.id})`)
    : `Закупівля: ${resolvedTt}`;

  openAppModal({
    title,
    bodyHtml: `
      <input id="mTt" type="hidden" value="${escAttr(resolvedTt)}">
      ${rowsHtml}
      ${btns}`,
    onOpen: () => {
      if (showPayDateRow) onBuyRespChange();
      if (!baseRec) {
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
  const kg = parseNum(document.getElementById("mKg").value);
  const sellUah = parseNum(document.getElementById("mSell").value);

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
  const userComm = commEl ? commEl.value.trim() : "";

  const payDateEl = document.getElementById("mPayDate");
  let payDateIso = "";
  if (!isDebt) {
    if (payDateEl && payDateEl.value) payDateIso = payDateEl.value;
    else if (!editingJournalId) payDateIso = op_date;
    else payDateIso = new Date().toISOString().slice(0, 10);
  }

  const price = getOutletPrice(ttName, op_date);
  const sellCandy = +(kg * price).toFixed(2);
  const totalSell = sellCandy + sellUah;
  const mainComment = buildBuyFullComment(totalSell, buy, payDateIso, userComm);
  const curUserName = curUser ? curUser.display_name : null;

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
    link_group: null,
    comment: ""
  };

  const rowsToSave = [];
  if (kg > 0 && sellUah > 0) {
    const linkCode = "buy_" + Date.now();
    rowsToSave.push({
      ...baseRow,
      op_type: "Закупівля (кг)",
      is_candy: true,
      weight_kg: kg,
      amount_buy: buy,
      amount_sell: sellCandy,
      link_group: linkCode,
      comment: mainComment
    });
    rowsToSave.push({
      ...baseRow,
      op_type: "Закупівля (грн)",
      responsible: curUserName,
      is_candy: false,
      weight_kg: 0,
      amount_buy: 0,
      amount_sell: sellUah,
      payment_status: "paid",
      link_group: linkCode,
      comment: "↳"
    });
  } else if (kg > 0) {
    rowsToSave.push({
      ...baseRow,
      op_type: "Закупівля (кг)",
      is_candy: true,
      weight_kg: kg,
      amount_buy: buy,
      amount_sell: sellCandy,
      link_group: null,
      comment: mainComment
    });
  } else {
    rowsToSave.push({
      ...baseRow,
      op_type: "Закупівля (грн)",
      is_candy: false,
      weight_kg: 0,
      amount_buy: buy,
      amount_sell: sellUah,
      link_group: null,
      comment: mainComment
    });
  }

  if (editingJournalId && editingLinkedBuyIds.length > 0) {
    const existingIds = editingLinkedBuyIds.slice().sort((a, b) => a - b);
    for (let i = 0; i < rowsToSave.length; i++) {
      if (existingIds[i]) {
        const { error } = await db.from("journal").update(rowsToSave[i]).eq("id", existingIds[i]);
        if (error) { alert("Помилка оновлення: " + error.message); return; }
      } else {
        const { error } = await db.from("journal").insert(rowsToSave[i]);
        if (error) { alert("Помилка збереження: " + error.message); return; }
      }
    }
    if (existingIds.length > rowsToSave.length) {
      const extraIds = existingIds.slice(rowsToSave.length);
      await db.from("journal").delete().in("id", extraIds);
    }
  } else {
    const { error } = await db.from("journal").insert(rowsToSave);
    if (error) { alert("Помилка збереження: " + error.message); return; }
  }

  editingJournalId = null;
  editingLinkedBuyIds = [];
  closeAppModal();
  loadAll();
}
