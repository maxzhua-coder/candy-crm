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
    const safeName = o.name.replace(/'/g, "\'");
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

// ===== Фото накладної =====
let buyScan = null;      // що розпізнано: { list, idx }
let buyScanRows = [];    // рядки поточної накладної

function buyScanEsc(v) {
  return String(v === null || v === undefined ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function buyScanFind(list, name) {
  const norm = v => String(v || "").toLowerCase().replace(/[\s.\-№]/g, "");
  return name ? list.find(x => norm(x.name) === norm(name)) : null;
}

// зменшуємо фото, щоб швидше відправлялось
function buyScanResize(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 2000 / Math.max(img.width, img.height));
      const cv = document.createElement("canvas");
      cv.width = Math.round(img.width * k);
      cv.height = Math.round(img.height * k);
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      resolve(cv.toDataURL("image/jpeg", 0.85).split(",")[1]);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Не вдалося відкрити фото")); };
    img.src = url;
  });
}

async function onBuyPhoto(input) {
  const file = input.files && input.files[0];
  input.value = "";
  if (!file) return;

  const status = document.getElementById("buyScanStatus");
  const photoBtn = document.getElementById("buyPhotoBtn");
  const ttName = document.getElementById("mTt").value;
  status.textContent = "⏳ Читаю накладну… це може тривати до 2 хвилин";
  photoBtn.disabled = true;

  // чи вікно ще відкрите (не натиснули «Відміна»)
  const isOpen = () => document.body.contains(status) && status.getClientRects().length > 0;

  try {
    const image = await buyScanResize(file);
    const { data, error } = await db.functions.invoke("scan-invoice", { body: { image, mime: "image/jpeg" } });
    if (!isOpen()) return;
    if (error) throw new Error(error.message);
    if (data && data.error) throw new Error(data.error);
    const list = ((data && data.invoices) || []).filter(inv => inv.items && inv.items.length);
    if (!list.length) throw new Error("Нічого не прочитано. Сфотографуй рівно (не боком) і при хорошому світлі.");
    openBuyFormModal(ttName, null, { list, idx: 0 });
  } catch (e) {
    if (!isOpen()) return;
    status.textContent = "❌ " + e.message;
    photoBtn.disabled = false;
  }
}

function buyScanPanelHtml() {
  const inv = buyScan.list[buyScan.idx];
  const notes = [...(inv.warnings || [])];

  if (!buyScanFind(suppliers, inv.supplier)) {
    notes.unshift(`Постачальника не визначено, вибери сам. На папері: «${inv.supplier_on_paper || "?"}»`);
  }
  if (!buyScanFind(outlets, inv.outlet)) notes.unshift("Точку на накладній не знайдено, перевір назву вікна.");
  if (!inv.date) notes.unshift("Дату не прочитано, стоїть сьогоднішня.");

  const rows = buyScanRows.map((r, i) => `
    <div style="border-top:1px solid #e2e8f0; padding:6px 0; ${r.doubtful ? "background:#fef9c3;" : ""}">
      <div style="font-size:13px; font-weight:600;">${r.doubtful ? "⚠️ " : ""}${buyScanEsc(r.name)}${r.is_promo ? " (акція)" : ""}</div>
      <div style="font-size:12px; color:#475569;">${buyScanEsc(r.qty)} ${buyScanEsc(r.unit)} · ${buyScanEsc(r.weight_kg)} кг · закупка ${buyScanEsc(r.buy_sum)} грн</div>
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:4px;">
        <label style="margin:0; font-size:13px;"><input type="checkbox" style="width:auto;" ${r.sop ? "checked" : ""} onchange="onBuyScanSop(${i}, this.checked)"> сопутка</label>
        ${r.sop ? `<input class="num-only" style="width:120px; margin:0;" placeholder="продаж, грн" value="${fmtEditNum(r.sellSum)}" oninput="onBuyScanSum(${i}, this.value)">` : ""}
      </div>
    </div>`).join("");

  const count = buyScan.list.length > 1 ? `Накладна ${buyScan.idx + 1} з ${buyScan.list.length}. ` : "";
  const handTotal = inv.sell_total ? ` Сума продажу від руки: ${buyScanEsc(inv.sell_total)} грн.` : "";

  return `
    <div style="font-size:13px; font-weight:600; margin-bottom:6px;">${count}Перевір цифри перед збереженням.${handTotal}</div>
    ${notes.map(n => `<div style="font-size:12px; color:#b45309; margin-bottom:3px;">• ${buyScanEsc(n)}</div>`).join("")}
    <div style="max-height:220px; overflow-y:auto; margin-bottom:10px;">${rows}</div>`;
}

// кг = усе, що не сопутка; «Сума (грн)» = продаж сопутки
function buyScanTotals() {
  const kg = buyScanRows.filter(r => !r.sop).reduce((a, r) => a + (+r.weight_kg || 0), 0);
  const uah = buyScanRows.filter(r => r.sop).reduce((a, r) => a + (+r.sellSum || 0), 0);
  document.getElementById("mKg").value = fmtEditNum(+kg.toFixed(3));
  document.getElementById("mSell").value = fmtEditNum(+uah.toFixed(2));
}

function onBuyScanSop(i, checked) {
  buyScanRows[i].sop = checked;
  document.getElementById("buyScanPanel").innerHTML = buyScanPanelHtml();
  buyScanTotals();
}

function onBuyScanSum(i, value) {
  buyScanRows[i].sellSum = parseNum(value);
  buyScanTotals();
}

function openBuyFormModal(ttName, rec, scan) {
  editingJournalId = rec ? rec.id : null;

  buyScan = scan || null;
  const inv = buyScan ? buyScan.list[buyScan.idx] : null;
  buyScanRows = inv ? inv.items.map(it => {
    const sop = !(+it.weight_kg > 0);
    const sellSum = +((+it.sell_price || 0) * (+it.qty || 0)).toFixed(2);
    return { ...it, sop, sellSum };
  }) : [];
  const scanTt = inv ? buyScanFind(outlets, inv.outlet) : null;
  const scanSup = inv ? buyScanFind(suppliers, inv.supplier) : null;

  const resolvedTt = rec ? (rec.outlet_to || rec.outlet_from || ttName) : (scanTt ? scanTt.name : ttName);
  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : ((inv && inv.date) || today);
  const isAdmin = curUser && curUser.role === "admin";

  const supOpts = buildSelectOpts(suppliers, "name", "name", rec ? rec.supplier : (scanSup ? scanSup.name : ""), "— вибери —");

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
  } else if (inv) {
    const rowsSum = buyScanRows.reduce((a, r) => a + (+r.buy_sum || 0), 0);
    buyVal = fmtEditNum(+(+inv.total_to_pay || rowsSum).toFixed(2));
  }

  const defResp = rec
    ? (rec.responsible || "Борг")
    : "Борг";

  const respList = [
    { v: "Борг", l: "— Борг —" },
    { v: "Аванс", l: "— Аванс —" },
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

  const scanHtml = rec ? "" : `
    <button type="button" id="buyPhotoBtn" class="btn btn-blue" style="width:100%; margin-bottom:6px;" onclick="document.getElementById('buyPhotoInput').click()">📷 Фото накладної</button>
    <input id="buyPhotoInput" type="file" accept="image/*" style="display:none;" onchange="onBuyPhoto(this)">
    <div id="buyScanStatus" style="font-size:13px; margin-bottom:8px;"></div>
    <div id="buyScanPanel">${inv ? buyScanPanelHtml() : ""}</div>`;

  openAppModal({
    title,
    bodyHtml: `
      ${scanHtml}
      <input id="mTt" type="hidden" value="${escAttr(resolvedTt)}">
      ${rowsHtml}
      ${btns}`,
    onOpen: () => {
      if (showPayDateRow) onBuyRespChange();
      if (inv) {
        buyScanTotals();
      } else if (!rec) {
        const inp = document.getElementById("mBuy");
        if (inp) inp.focus();
      }
    }
  });
}

async function saveBuyOp(status) {
  const op_date = document.getElementById("mDate").value;
  if (!op_date) {
    showAlertModal("Вкажіть дату операції!");
    return;
  }

  const ttName = document.getElementById("mTt").value;
  const sup = document.getElementById("mSup").value;
  const buy = parseNum(document.getElementById("mBuy").value);
  const kg = parseNum(document.getElementById("mKg").value);
  const sellUah = parseNum(document.getElementById("mSell").value);

  if (!sup) {
    showAlertModal("Постачальника не обрано!", "Увага", () => {
      const sInp = document.getElementById("mSup");
      if (sInp) sInp.focus();
    });
    return;
  }

  if (buy <= 0) {
    showAlertModal("Введіть суму закупівлі (більшу за 0)!", "Увага", () => {
      const bInp = document.getElementById("mBuy");
      if (bInp) bInp.focus();
    });
    return;
  }

  if (kg <= 0 && sellUah <= 0) {
    showAlertModal("Введіть кількість (кг) або суму супутнього товару (грн)!");
    return;
  }

  const doSave = async () => {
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
      if (error) { showAlertModal("Помилка оновлення: " + error.message); return; }
    } else {
      const { error } = await db.from("journal").insert(row);
      if (error) { showAlertModal("Помилка збереження: " + error.message); return; }
    }

    const queue = buyScan;
    buyScan = null;
    editingJournalId = null;
    closeAppModal();
    loadAll();

    // якщо на фото було кілька накладних, відкриваємо наступну
    if (queue && queue.idx + 1 < queue.list.length) {
      openBuyFormModal(ttName, null, { list: queue.list, idx: queue.idx + 1 });
    }
  };

  if (typeof validateOpDateRules === "function") {
    validateOpDateRules(op_date, doSave);
  } else {
    await doSave();
  }
}
