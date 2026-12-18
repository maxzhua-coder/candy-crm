function openBuySelectOutletModal() {
  if (!outlets.length) {
    openAppModal({
      title: "Немає торгових точок",
      titleColor: "#dc2626",
      bodyHtml: `<p style="margin:0; font-size:15px;">Спочатку додайте хоча б одну торгову точку в Довідниках!</p>`,
      buttons: [{ text: "Зрозуміло", type: "gray", primary: true, onClick: closeAppModal }]
    });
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

  const resolvedTt = rec ? (rec.outlet_to || rec.outlet_from || ttName) : ttName;
  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : today;
  const isAdmin = curUser && curUser.role === "admin";

  const supOpts = buildSelectOpts(suppliers, "name", "name", rec ? rec.supplier : "");

  let buyVal = "", kgVal = "", sellVal = "", commVal = "", savedPayDate = "";
  if (rec) {
    savedPayDate = extractBuyPayDateIso(rec.comment);
    buyVal = fmtEditNum(rec.amount_buy);

    const savedKg = +rec.weight_kg || 0;
    const savedTotalSell = +rec.amount_sell || 0;
    kgVal = savedKg > 0 ? fmtEditNum(savedKg) : "";

    if (savedKg > 0) {
      const priceOnDate = getOutletPrice(resolvedTt, rec.op_date);
      const candyPart = +(savedKg * priceOnDate).toFixed(2);
      const uahPart = +(savedTotalSell - candyPart).toFixed(2);
      sellVal = uahPart > 0 ? fmtEditNum(uahPart) : "";
    } else {
      sellVal = savedTotalSell > 0 ? fmtEditNum(savedTotalSell) : "";
    }

    commVal = stripAutoMarkupComment(rec.comment);
  }

  const defResp = rec
    ? (rec.responsible || "Борг")
    : "Борг";

  const respList = [
    { v: "Борг", l: "Борг" },
    { v: "Аванс", l: "Аванс" },
    ...users.map(u => ({ v: u.display_name, l: u.display_name }))
  ];
  const pOpts = buildSelectOpts(respList, "v", "l", defResp);

  const defPayDate = savedPayDate || (defResp !== "Борг" ? (rec ? rec.op_date : today) : "");
  const showPayDateRow = !!(rec && isAdmin);

  const inpStyle = "width:100%; box-sizing:border-box; margin:0;";

  const rowsHtml = [
    makeBuyRowInline("Дата", `<input id="mDate" type="date" style="${inpStyle}" value="${defDate}">`),
    makeBuyRowInline("Постачальник", `<select id="mSup" style="${inpStyle}">${supOpts}</select>`),
    makeBuyRowInline("Сума закупівлі", `<input id="mBuy" class="num-only" style="${inpStyle}" value="${buyVal}">`),
    makeBuyRowInline("Кількість (кг)", `<input id="mKg" class="num-only" style="${inpStyle}" value="${kgVal}">`),
    makeBuyRowInline("Сума (грн)", `<input id="mSell" class="num-only" style="${inpStyle}" value="${sellVal}">`),
    makeBuyRowInline("Відповідальний", `<select id="mResp" style="${inpStyle}" onchange="onBuyRespChange()">${pOpts}</select>`),
    showPayDateRow ? makeBuyRowInline("Дата оплати", `<input id="mPayDate" type="date" style="${inpStyle}" value="${defPayDate}">`, "", "rowBuyPayDate") : "",
    rec ? makeBuyRowInline("Коментар", `<input id="mComm" style="${inpStyle}" value="${escAttr(commVal)}">`) : ""
  ].join("");

  const btns = getModalButtonsHtml("buy", rec);
  const title = rec
    ? `Закупівля: ${resolvedTt} (№${rec.id})`
    : `Закупівля: ${resolvedTt}`;

  openAppModal({
    title,
    bodyHtml: `
      <input id="mTt" type="hidden" value="${escAttr(resolvedTt)}">
      ${rowsHtml}
      ${btns}`,
    onOpen: () => {
      if (showPayDateRow) onBuyRespChange();
      if (!rec) {
        const inp = document.getElementById("mBuy");
        if (inp) inp.focus();
      }
    }
  });
}

async function saveBuyOp(status) {
  const op_date = document.getElementById("mDate").value;
  if (!op_date) {
    openAppModal({
      title: "Помилка",
      titleColor: "#dc2626",
      bodyHtml: `<p style="margin:0;">Вкажіть дату операції!</p>`,
      buttons: [{ text: "ОК", type: "gray", primary: true, onClick: closeAppModal }]
    });
    return;
  }

  const ttName = document.getElementById("mTt").value;
  const sup = document.getElementById("mSup").value;
  const buy = parseNum(document.getElementById("mBuy").value);
  const kg = parseNum(document.getElementById("mKg").value);
  const sellUah = parseNum(document.getElementById("mSell").value);

  if (buy <= 0) {
    openAppModal({
      title: "Помилка",
      titleColor: "#dc2626",
      bodyHtml: `<p style="margin:0;">Введіть суму закупівлі (більшу за 0)!</p>`,
      buttons: [{
        text: "ОК",
        type: "gray",
        primary: true,
        onClick: () => {
          closeAppModal();
          const bInp = document.getElementById("mBuy");
          if (bInp) bInp.focus();
        }
      }]
    });
    return;
  }

  if (kg <= 0 && sellUah <= 0) {
    openAppModal({
      title: "Помилка",
      titleColor: "#dc2626",
      bodyHtml: `<p style="margin:0;">Введіть кількість (кг) або суму супутнього товару (грн)!</p>`,
      buttons: [{ text: "ОК", type: "gray", primary: true, onClick: closeAppModal }]
    });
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
  const totalSell = +(sellCandy + sellUah).toFixed(2);
  const mainComment = buildBuyFullComment(totalSell, buy, payDateIso, userComm);

  const row = {
    op_date,
    status,
    op_type: "Закупівля",
    outlet_from: null,
    outlet_to: ttName,
    responsible: resp,
    seller: null,
    supplier: sup || null,
    expense_category: null,
    is_candy: kg > 0,
    weight_kg: kg,
    amount_cash: 0,
    amount_cashless: 0,
    amount_buy: buy,
    amount_sell: totalSell,
    amount_sell_to: 0,
    payment_status: payStatus,
    salary_accrued: 0,
    link_group: null,
    comment: mainComment
  };

  if (editingJournalId) {
    const { error } = await db.from("journal").update(row).eq("id", editingJournalId);
    if (error) {
      openAppModal({
        title: "Помилка оновлення",
        titleColor: "#dc2626",
        bodyHtml: `<p style="margin:0;">${error.message}</p>`,
        buttons: [{ text: "ОК", type: "gray", primary: true, onClick: closeAppModal }]
      });
      return;
    }
  } else {
    const { error } = await db.from("journal").insert(row);
    if (error) {
      openAppModal({
        title: "Помилка збереження",
        titleColor: "#dc2626",
        bodyHtml: `<p style="margin:0;">${error.message}</p>`,
        buttons: [{ text: "ОК", type: "gray", primary: true, onClick: closeAppModal }]
      });
      return;
    }
  }

  editingJournalId = null;
  closeAppModal();
  loadAll();
}
