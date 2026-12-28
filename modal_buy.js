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
        <button type="button" class="btn" style="${btnStyle} background:#7c3aed; color:#fff;" onclick="openInvoiceModal()">📷 Фото накладної</button>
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

let buyItems = null; // позиції накладної для відкритої закупівлі

async function loadBuyItems(rec) {
  const { data } = await db.from("purchase_items").select("*, products(kind)").eq("journal_id", rec.id);
  if (editingJournalId === rec.id && data && data.length) buyItems = data;
}

function openBuyFormModal(ttName, rec) {
  editingJournalId = rec ? rec.id : null;
  buyItems = null;

  const resolvedTt = rec ? (rec.outlet_to || rec.outlet_from || ttName) : ttName;
  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : today;
  const isAdmin = curUser && curUser.role === "admin";

  const supOpts = buildSelectOpts(suppliers, "name", "name", rec ? rec.supplier : "", "— вибери —");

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

  openAppModal({
    title,
    bodyHtml: `
      <input id="mTt" type="hidden" value="${escAttr(resolvedTt)}">
      ${rowsHtml}
      <button type="button" id="buyNomBtn" class="btn" style="width:100%; background:#7c3aed; color:#fff;">Номенклатура</button>
      ${btns}`,
    onOpen: () => {
      const nom = document.getElementById("buyNomBtn");
      nom.onclick = () => openInvoiceModal(null, 0, rec || null, resolvedTt);
      if (rec) loadBuyItems(rec);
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
    showAlertModal("Вкажіть дату операції!");
    return;
  }

  const ttName = document.getElementById("mTt").value;
  const sup = document.getElementById("mSup").value;
  const buy = parseNum(document.getElementById("mBuy").value);
  const kg = parseNum(document.getElementById("mKg").value);
  const sellUah = parseNum(document.getElementById("mSell").value);

  if (!sup) {
    showAlertModal("Постачальника не обрано!", "Увага");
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

    editingJournalId = null;
    closeAppModal();
    loadAll();
  };

  const proceed = async () => {
    if (typeof validateOpDateRules === "function") validateOpDateRules(op_date, doSave);
    else await doSave();
  };

  if (editingJournalId && buyItems) {
    const isSide = x => /^шт/i.test(x.unit || "") || (x.products && x.products.kind === "side");
    const sum = f => buyItems.reduce((a, x) => a + f(x), 0);
    const differs = Math.abs(sum(x => +x.buy_sum) - buy) > 0.05
      || Math.abs(sum(x => isSide(x) ? 0 : +x.weight_kg) - kg) > 0.005
      || Math.abs(sum(x => isSide(x) ? +x.sell_sum : 0) - sellUah) > 0.05;
    if (differs) { invMsg("Закупівля не співпадає з накладною. Продовжити?", "Увага", proceed); return; }
  }
  await proceed();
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

// ===== Накладна з фото =====
let inv = null; // усе, що зараз у вікні накладної

const invEsc = v => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const invNorm = v => String(v || "").toLowerCase().replace(/[\s.\-№"'«»]/g, "");
const invAmount = r => r.weight > 0 ? r.weight : r.qty;
const invPrice = r => r.side ? r.sell : getOutletPrice(inv.tt, inv.date);
const invSum = r => +(invPrice(r) * (r.side ? invAmount(r) : r.weight)).toFixed(2);
const invBuyPrice = r => invAmount(r) > 0 ? r.buySum / invAmount(r) : 0;

// широке вікно; прокручується тільки таблиця
function invWide() {
  const m = document.getElementById("modalBody"), bg = document.getElementById("modalBg");
  const props = { "max-width": "1100px", width: "100%", "max-height": "88vh" };
  Object.entries(props).forEach(([k, v]) => m.style.setProperty(k, v, "important"));
  window.addEventListener("resize", invFit);
  const obs = new MutationObserver(() => {
    if (bg.classList.contains("open") && m.querySelector(".inv-wide")) return;
    Object.keys(props).forEach(k => m.style.removeProperty(k));
    window.removeEventListener("resize", invFit);
    obs.disconnect();
  });
  obs.observe(bg, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
}

function invFit() {
  const m = document.getElementById("modalBody"), box = document.getElementById("ivTable");
  if (!box || !m.querySelector(".inv-wide")) return;
  box.style.maxHeight = "none";
  const over = m.scrollHeight - m.clientHeight;
  if (over > 0) box.style.maxHeight = Math.max(150, box.offsetHeight - over) + "px";
}

// попередження поверх таблиці (вона не зникає)
function invMsg(text, title = "Не можу записати", onOk) {
  const d = document.createElement("div");
  d.style.cssText = "position:fixed; inset:0; z-index:1100; background:rgba(0,0,0,.45); display:flex; align-items:center; justify-content:center; padding:20px;";
  d.innerHTML = `<div style="background:#fff; border-radius:10px; padding:18px; max-width:360px; width:100%;">
    <div style="font-weight:700; color:#dc2626; margin-bottom:8px;">${title}</div>
    <div style="margin-bottom:14px;">${invEsc(text)}</div>
    ${onOk ? `<button type="button" class="btn btn-green" data-ok="1">Продовжити</button> ` : ""}<button type="button" class="btn btn-gray" data-no="1">${onOk ? "Відміна" : "Гаразд"}</button></div>`;
  d.querySelector("[data-no]").onclick = () => d.remove();
  if (onOk) d.querySelector("[data-ok]").onclick = () => { d.remove(); onOk(); };
  document.body.appendChild(d);
}

// Enter у таблиці тільки підтверджує введення
window.addEventListener("keydown", e => {
  if (e.key !== "Enter" || !e.target.closest || !e.target.closest(".inv-wide") || e.target.tagName === "BUTTON") return;
  e.preventDefault();
  e.stopImmediatePropagation();
  e.target.blur();
}, true);

function openInvoiceModal(queue, idx, rec, ttName) {
  editingJournalId = null;
  inv = { date: new Date().toISOString().slice(0, 10), supplier: "", tt: "", resp: "Борг", rows: [], products: [], queue: queue || null, idx: idx || 0, notes: [], saving: false, rec: rec || null };
  const resp = [{ v: "Борг", l: "— Борг —" }, { v: "Аванс", l: "— Аванс —" }, ...users.map(u => ({ v: u.display_name, l: u.display_name }))];
  const isAdmin = curUser && curUser.role === "admin";
  openAppModal({
    title: rec ? `Номенклатура (№${rec.id})` : "Накладна з фото",
    bodyHtml: `
      <style>
        #ivTable { overflow:auto; }
        #ivTable th:nth-child(n+2):nth-child(-n+5), #ivTable th:nth-child(7), #ivTable th:nth-child(8) { width:80px; min-width:80px; max-width:80px; }
        #ivTable th:first-child { width:100%; }
        #ivTable th:nth-child(6) { width:54px; min-width:54px; max-width:54px; }
        #ivTable th:nth-child(9) { width:28px; min-width:28px; }
        #ivTable td:nth-child(n+2):nth-child(-n+5) input, #ivTable td:nth-child(7) input { width:72px !important; min-width:0 !important; }
        #ivTable td:nth-child(1), #ivTable td:nth-child(1) input { text-align:left !important; }
        #ivTable td:nth-child(2), #ivTable td:nth-child(2) input, #ivTable td:nth-child(3), #ivTable td:nth-child(3) input,
        #ivTable td:nth-child(6), #ivTable td:nth-child(9) { text-align:center !important; }
        #ivTable td:nth-child(4), #ivTable td:nth-child(4) input, #ivTable td:nth-child(5), #ivTable td:nth-child(5) input,
        #ivTable td:nth-child(7), #ivTable td:nth-child(7) input, #ivTable td:nth-child(8) { text-align:right !important; white-space:nowrap; }
        #ivTable th { position:sticky; top:0; background:#f8fafc; z-index:1; }
        .inv-head { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:8px; }
        .inv-head input, .inv-head select { width:100%; box-sizing:border-box; padding:8px; border:1px solid #cbd5e1; border-radius:6px; font-size:14px; }
        #ivTable table { border-collapse:collapse; width:100%; min-width:860px; font-size:13px; }
        #ivTable td, #ivTable th { border:1px solid #000; padding:3px; text-align:center; }
        #ivTable td input:not([type=checkbox]) { width:100%; min-width:64px; margin:0; box-sizing:border-box; background:transparent; border:0; border-radius:0; padding:6px 4px; text-align:center; }
        #ivTable td input.inv-bad:not([type=checkbox]) { border:2px solid #dc2626; }
      </style>
      <div class="inv-wide">
        <div class="inv-head">
          <div><label>Дата</label><input id="ivDate" type="date" value="${rec ? rec.op_date : inv.date}" onchange="inv.date=this.value; invRender()"></div>
          <div><label>Постачальник</label><select id="ivSup" onchange="invSetSupplier(this.value)">${buildSelectOpts(suppliers, "name", "name", "", "— вибери —")}</select></div>
          <div><label>Торгова точка</label><select id="ivTt" onchange="inv.tt=this.value; invRender()">${buildSelectOpts(outlets, "name", "name", "", "— вибери —")}</select></div>
          <div><label>Відповідальний</label><select onchange="inv.resp=this.value">${buildSelectOpts(resp, "v", "l", rec ? (rec.responsible || "Борг") : "Борг")}</select></div>
        </div>
        <button type="button" id="ivPhotoBtn" class="btn" style="width:100%; margin:10px 0 6px; background:#7c3aed; color:#fff;" onclick="document.getElementById('ivFile').click()">📷 Вибрати фото</button>
        <input id="ivFile" type="file" accept="image/*" style="display:none;" onchange="invPhoto(this)">
        <div id="ivStatus" style="font-size:13px;"></div>
        <div id="ivTable"></div>
        <div style="display:flex; flex-wrap:wrap-reverse; align-items:flex-start; gap:8px; margin-top:8px;">
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${isAdmin ? `<button type="button" class="btn btn-green" id="ivPost" onclick="invSave('posted')">Провести</button>` : ""}
          ${rec && rec.status !== "draft" && !isAdmin ? "" : `<button type="button" class="btn btn-yellow" onclick="invSave('draft')">Записати</button>`}
          <button type="button" class="btn btn-gray" onclick="closeAppModal()">Відміна</button>
        </div>
        <div id="ivTotals" style="margin-left:auto; font-size:13px; line-height:1.4;"></div>
        </div>
      </div>`,
    onOpen: () => {
      invWide();
      if (inv.rec) {
        document.getElementById("ivPhotoBtn").style.display = "none";
        invLoad();
      } else {
        if (ttName) {
          inv.tt = ttName;
          document.getElementById("ivTt").value = ttName;
        }
        if (inv.queue) invFill();
      }
    }
  });
}

async function invPhoto(input) {
  const file = input.files && input.files[0];
  input.value = "";
  if (!file) return;
  const state = inv;
  const status = document.getElementById("ivStatus");
  const btn = document.getElementById("ivPhotoBtn");
  status.textContent = "⏳ Читаю накладну… це може тривати до 2 хвилин";
  btn.disabled = true;
  try {
    const image = await buyScanResize(file);
    const { data, error } = await db.functions.invoke("scan-invoice", { body: { image, mime: "image/jpeg" } });
    if (inv !== state || !status.getClientRects().length) return; // вікно вже закрили
    if (error) throw new Error(error.message);
    if (data && data.error) throw new Error(data.error);
    const list = ((data && data.invoices) || []).filter(x => x.items && x.items.length);
    if (!list.length) throw new Error("Нічого не прочитано. Сфотографуй рівно і при хорошому світлі.");
    inv.queue = list;
    inv.idx = 0;
    await invFill();
  } catch (e) {
    status.textContent = "❌ " + e.message;
  }
  btn.disabled = false;
}

// переносимо розпізнане у вікно
async function invFill() {
  const data = inv.queue[inv.idx];
  const find = (list, n) => list.find(x => invNorm(x.name) === invNorm(n));
  const tt = find(outlets, data.outlet);
  const sup = find(suppliers, data.supplier);
  inv.tt = tt ? tt.name : inv.tt;
  inv.date = data.date || inv.date;
  inv.total = +data.total_to_pay || 0;
  inv.notes = [...(data.warnings || [])];
  if (!sup) inv.notes.unshift(`Постачальника не визначено. На папері: «${data.supplier_on_paper || "?"}»`);
  inv.rows = data.items.map(it => invBox({
    raw: it.name, name: it.name, unit: it.unit, qty: +it.qty || 0,
    // якщо в накладній кг або штуки, беремо саме цю кількість
    weight: (/^(кг|шт)/i.test(it.unit || "") && +it.qty > 0) ? +it.qty : (+it.weight_kg || 0),
    buySum: +it.buy_sum || 0, handSell: +it.sell_price || 0, sell: +it.sell_price || 0,
    side: false, promo: !!it.is_promo, doubtful: !!it.doubtful, isNew: true, productId: null
  }, +it.weight_kg || 0));
  // для вже записаної закупівлі лишаємо її точку, дату й постачальника
  let supName = sup ? sup.name : "";
  if (inv.rec) {
    inv.tt = inv.rec.outlet_to || inv.tt;
    inv.date = inv.rec.op_date;
    supName = inv.rec.supplier || supName;
  }
  document.getElementById("ivDate").value = inv.date;
  document.getElementById("ivTt").value = inv.tt;
  document.getElementById("ivSup").value = supName;
  document.getElementById("ivStatus").textContent = inv.queue.length > 1 ? `Накладна ${inv.idx + 1} з ${inv.queue.length}` : "";
  await invSetSupplier(supName);
}

// шукаємо знайомі товари цього постачальника
async function invSetSupplier(name) {
  const state = inv;
  state.supplier = name;
  const sup = suppliers.find(s => s.name === name);
  const p = await db.from("products").select("*");
  const a = sup ? await db.from("product_aliases").select("*").eq("supplier_id", sup.id) : { data: [] };
  if (inv !== state || state.supplier !== name) return;
  if (p.error || a.error) { showAlertModal("Помилка довідника: " + (p.error || a.error).message); return; }
  inv.products = p.data || [];
  inv.rows.forEach(r => {
    const al = (a.data || []).find(x => invNorm(x.invoice_name) === invNorm(r.raw));
    const prod = al && inv.products.find(x => x.id === al.product_id);
    r.isNew = !prod;
    r.productId = prod ? prod.id : null;
    r.name = prod ? prod.name : r.raw;
    // штучний товар завжди сопутка
    r.side = /^шт/i.test(r.unit || "") || (!!prod && prod.kind === "side");
    r.sell = r.side ? (+(prod && prod.sell_price) || r.handSell) : r.handSell;
    if (al && +al.box_weight && /^кг/i.test(r.unit || "")) {
      r.box = +al.box_weight;
      r.count = +(r.weight / r.box).toFixed(3);
    }
  });
  invRender();
}

// вага ящика і кількість ящиків
function invBox(r) {
  r.piece = /^шт/i.test(r.unit || "");
  if (r.piece) { r.box = 0; r.count = r.weight; return r; }
  const m = String(r.raw).match(/(\d+(?:[.,]\d+)?)\s*кг/i);
  if (/^кг/i.test(r.unit || "")) {
    r.box = m ? parseNum(m[1]) : r.weight;
    r.count = r.box > 0 ? +(r.weight / r.box).toFixed(3) : 0;
  } else {
    r.count = r.qty;
    r.box = r.qty > 0 ? +(r.weight / r.qty).toFixed(3) : 0;
  }
  return r;
}

// відкриваємо збережену накладну з ЖО
async function invLoad() {
  const state = inv, rec = inv.rec;
  const [it, p] = await Promise.all([
    db.from("purchase_items").select("*").eq("journal_id", rec.id).order("id"),
    db.from("products").select("*")
  ]);
  if (inv !== state) return;
  if (it.error || p.error) { invMsg((it.error || p.error).message, "Помилка"); return; }
  inv.date = rec.op_date;
  inv.tt = rec.outlet_to || "";
  inv.supplier = rec.supplier || "";
  inv.resp = rec.responsible || "Борг";
  inv.products = p.data;
  if (!it.data.length) {
    inv.oldIds = [];
    document.getElementById("ivTt").value = inv.tt;
    document.getElementById("ivSup").value = inv.supplier;
    if (rec.status === "draft" || (curUser && curUser.role === "admin")) document.getElementById("ivPhotoBtn").style.display = "";
    return;
  }
  inv.oldIds = it.data.map(x => x.id);
  document.getElementById("ivTt").value = inv.tt;
  document.getElementById("ivSup").value = inv.supplier;
  inv.rows = it.data.map(x => {
    const prod = p.data.find(y => y.id === x.product_id);
    return invBox({
      raw: x.invoice_name, name: prod ? prod.name : x.invoice_name, unit: x.unit, qty: +x.qty, weight: +x.weight_kg,
      buySum: +x.buy_sum, sell: +x.sell_price || 0, side: /^шт/i.test(x.unit || "") || (!!prod && prod.kind === "side"),
      promo: x.is_promo, isNew: false, productId: x.product_id
    });
  });
  invRender();
}

const invMoney = (v, digits = 2) => (+v || 0).toLocaleString("uk-UA", { minimumFractionDigits: digits, maximumFractionDigits: digits });

function invRender() {
  const box = document.getElementById("ivTable");
  if (!box || !inv.rows.length) return;
  const focus = box.contains(document.activeElement) ? document.activeElement.dataset.n : null;
  const rows = inv.rows.map((r, i) => {
    const buy = invBuyPrice(r), price = invPrice(r);
    const low = !r.promo && buy > 0 && price > 0 && price / buy - 1 < 0.3;
    const noWeight = !r.side && r.weight <= 0;
    const noPrice = r.side && r.sell <= 0;
    const num = (key, val, bad, off) => {
      const isMoney = key === "buy" || key === "buySum" || key === "sell";
      const show = !val ? "" : (isMoney ? invMoney(val) : fmtEditNum(+val.toFixed(3)));
      // ціна закупки: при натисканні видно до тисячних
      let focus = "";
      if (key === "buy" && val) {
        const full = invMoney(val, 3);
        focus = ` onfocus="this.value='${full}'" onblur="if(this.value==='${full}')this.value='${show}'"`;
      }
      return `<input data-n="${i}-${key}" class="num-only${bad ? " inv-bad" : ""}" value="${show}" ${off ? "disabled" : ""} onchange="invEdit(${i},'${key}',this.value)"${focus}>`;
    };
    const notes = [
      noWeight && "Немає ваги: впиши вагу або познач як сопутку.",
      noPrice && "Впиши продажну ціну.",
      low && "Націнка менше 30%.",
      r.isNew && "Новий товар, його ще нема в довіднику.",
      r.doubtful && "Нерозбірливо на фото, перевір цифри."
    ].filter(Boolean);
    const info = notes.length ? `${notes.join(" ")} На накладній: ${r.raw}` : "";
    return `<tr style="background:${low ? "#fef08a" : (r.isNew ? "#dbeafe" : "#fff")}">
      <td style="min-width:200px;"><input data-n="${i}-name" value="${invEsc(r.name)}" onchange="inv.rows[${i}].name=this.value.trim()"></td>
      <td>${r.piece ? "—" : num("box", r.box, noWeight)}</td>
      <td>${num("count", r.count, noWeight)}</td>
      <td>${num("buy", buy)}</td>
      <td>${num("buySum", r.buySum)}</td>
      <td><input data-n="${i}-side" type="checkbox" style="width:auto;" ${r.side ? "checked" : ""} onchange="invEdit(${i},'side',this.checked)"></td>
      <td>${num("sell", price, noPrice, !r.side)}</td>
      <td>${invMoney(invSum(r))}</td>
      <td><span style="display:inline-block; width:22px; font-size:16px; cursor:pointer; visibility:${info ? "visible" : "hidden"};" title="${invEsc(info)}" onclick="invMsg(this.title, 'Зауваження')">⚠️</span></td></tr>`;
  }).join("");
  const top = box.scrollTop, left = box.scrollLeft;
  box.innerHTML = `${inv.notes.map(n => `<div style="font-size:12px; color:#b45309;">• ${invEsc(n)}</div>`).join("")}
    <table><tr><th>Номенклатура</th><th>Вага ящика</th><th>К-сть ящиків / шт</th><th>Ціна кг/шт</th><th>Сума закупівлі</th><th>Сопутка</th><th>Продажна ціна</th><th>Сума продажу</th><th></th></tr>${rows}</table>`;
  const t = invTotals();
  const money = v => v.toLocaleString("uk-UA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const line = (label, value, style = "") => `<tr style="${style}"><td style="border:0; background:none; vertical-align:middle; white-space:nowrap; text-align:right; padding:2px 14px 2px 0;">${label}:</td><td style="border:0; background:none; vertical-align:middle; white-space:nowrap; text-align:right; padding:2px 0;">${value}</td></tr>`;
  const sell = inv.rows.reduce((a, r) => a + invSum(r), 0);
  const diff = t.buy - (inv.total || 0);
  document.getElementById("ivTotals").innerHTML = `<table style="border-collapse:collapse; border:0; width:auto;">
    ${line("Сума закупівлі", money(t.buy), "font-weight:700;")}
    ${inv.total ? line("Сума на фото", money(inv.total)) + line("Різниця", `<span style="color:${Math.abs(diff) >= 0.01 ? "#dc2626" : "inherit"};">${diff >= 0.01 ? "+" : ""}${money(Math.abs(diff) < 0.01 ? 0 : diff)}</span>`) : ""}
    ${line("Прихід", money(sell), "font-weight:700; font-style:italic; height:30px;")}
    ${line("в т.ч основний товар (кг)", money(t.kg), "font-style:italic;")}
    ${line("в т.ч сопутка (грн)", money(t.side), "font-style:italic;")}
  </table>`;
  invFit();
  box.scrollTop = top;
  box.scrollLeft = left;
  if (focus) {
    const el = box.querySelector(`[data-n="${focus}"]`);
    if (el) el.focus();
  }
}

function invEdit(i, key, value) {
  const r = inv.rows[i];
  if (key !== "side") value = String(value).replace(/\s/g, ""); // прибираємо пробіли між розрядами
  if (key === "side") r.side = value;
  else if (key === "buy") r.buySum = +(parseNum(value) * invAmount(r)).toFixed(2);
  else {
    const price = invBuyPrice(r);
    r[key] = parseNum(value);
    if (key === "box" || key === "count") r.weight = r.piece ? r.count : +(r.box * r.count).toFixed(3);
    if ((key === "box" || key === "count") && price > 0) r.buySum = +(price * invAmount(r)).toFixed(2);
  }
  // перемальовуємо після того, як курсор перейшов далі (Tab або клік)
  setTimeout(invRender, 0);
}

function invTotals() {
  const add = (f) => +inv.rows.reduce((a, r) => a + f(r), 0).toFixed(3);
  return { buy: add(r => r.buySum), kg: add(r => r.side ? 0 : r.weight), side: add(r => r.side ? invSum(r) : 0) };
}

function invSave(status) {
  if (inv.saving) return;
  // дату могли змінити кнопками «Вчора»/«Позавчора»
  inv.date = document.getElementById("ivDate").value;
  invRender();
  let err = "";
  if (!inv.rows.length) err = "Спочатку вибери фото накладної!";
  else if (!inv.date) err = "Вкажіть дату операції!";
  else if (!inv.supplier) err = "Постачальника не обрано!";
  else if (!inv.tt) err = "Торгову точку не обрано!";
  else if (inv.rows.some(r => !r.name)) err = "Є товар без назви!";
  else if (inv.rows.some(r => r.side && r.sell <= 0)) err = "Впиши продажну ціну для всієї сопутки!";
  else if (inv.rows.some(r => !r.side && r.weight <= 0)) err = "Є основний товар без ваги: впиши вагу або познач як сопутку.";
  else if (invTotals().buy <= 0) err = "Сума закупівлі має бути більшою за 0!";
  if (err) { invMsg(err); return; }
  const doSave = () => invWrite(status);
  if (typeof validateOpDateRules === "function") validateOpDateRules(inv.date, doSave);
  else doSave();
}

async function invWrite(status) {
  const s = inv;
  s.saving = true;
  const btn = document.getElementById(status === "posted" ? "ivPost" : "ivDraft");
  const oldLabel = btn.innerHTML;
  const buttons = [...btn.parentElement.querySelectorAll("button")];
  buttons.forEach(b => b.disabled = true);
  btn.innerHTML = SAVING_LABEL;
  let journalId = null;
  try {
    const check = res => { if (res.error) throw new Error(res.error.message); return res.data; };
    const supId = suppliers.find(x => x.name === s.supplier).id;
    const findProd = r => s.products.find(x => invNorm(x.name) === invNorm(r.name)) || s.products.find(x => x.id === r.productId);

    // нові товари одним запитом
    const fresh = new Map();
    s.rows.filter(r => !findProd(r)).forEach(r => fresh.set(invNorm(r.name), {
      name: r.name, kind: r.side ? "side" : "main",
      unit: /^шт/i.test(r.unit || "") ? "шт" : "кг", sell_price: r.side ? r.sell : null
    }));
    if (fresh.size) s.products.push(...check(await db.from("products").insert([...fresh.values()]).select()));

    // змінені товари одночасно
    const updates = [];
    s.rows.forEach(r => {
      const prod = findProd(r);
      r.productId = prod.id;
      const f = { name: r.name, kind: r.side ? "side" : "main" };
      if (r.side) f.sell_price = r.sell;
      if (Object.keys(f).some(k => String(prod[k]) !== String(f[k]))) {
        Object.assign(prod, f);
        updates.push(db.from("products").update(f).eq("id", prod.id).then(check));
      }
    });
    await Promise.all(updates);

    const aliases = new Map();
    const items = s.rows.map(r => {
      aliases.set(r.raw, {
        supplier_id: supId, invoice_name: r.raw, product_id: r.productId,
        box_weight: r.piece || !r.box ? null : r.box,
        last_buy_price: +invBuyPrice(r).toFixed(3)
      });
      return {
        product_id: r.productId, invoice_name: r.raw, qty: r.qty, unit: r.unit || null, weight_kg: r.weight,
        buy_price: +invBuyPrice(r).toFixed(3), buy_sum: r.buySum, sell_price: invPrice(r), sell_sum: invSum(r), is_promo: r.promo
      };
    });
    check(await db.from("product_aliases").upsert([...aliases.values()], { onConflict: "supplier_id,invoice_name" }));

    const t = invTotals();
    const isDebt = s.resp === "Борг";
    const price = getOutletPrice(s.tt, s.date);
    const totalSell = +(+(t.kg * price).toFixed(2) + t.side).toFixed(2);
    const buy = +t.buy.toFixed(2);
    const old = s.rec;
    const payDate = isDebt ? "" : ((old && extractBuyPayDateIso(old.comment)) || s.date);
    const row = {
      op_date: s.date, status, op_type: "Закупівля", outlet_from: null, outlet_to: s.tt,
      responsible: isDebt ? null : s.resp, seller: null, supplier: s.supplier, expense_category: null,
      is_candy: t.kg > 0, weight_kg: t.kg, amount_cash: 0, amount_cashless: 0,
      amount_buy: buy, amount_sell: totalSell, amount_sell_to: 0,
      payment_status: isDebt ? "debt" : "paid", salary_accrued: 0, link_group: null,
      comment: buildBuyFullComment(totalSell, buy, payDate, old ? stripAutoMarkupComment(old.comment) : "")
    };
    if (old) {
      // спершу нові рядки, потім прибираємо старі
      check(await db.from("purchase_items").insert(items.map(x => ({ ...x, journal_id: old.id }))));
      if (s.oldIds.length) check(await db.from("purchase_items").delete().in("id", s.oldIds));
      check(await db.from("journal").update(row).eq("id", old.id));
    } else {
      journalId = check(await db.from("journal").insert(row).select("id").single()).id;
      check(await db.from("purchase_items").insert(items.map(x => ({ ...x, journal_id: journalId }))));
    }

    closeAppModal();
    loadAll();
    if (s.queue && s.idx + 1 < s.queue.length) openInvoiceModal(s.queue, s.idx + 1);
  } catch (e) {
    if (journalId) await db.from("journal").delete().eq("id", journalId);
    s.saving = false;
    btn.innerHTML = oldLabel;
    buttons.forEach(b => b.disabled = false);
    invMsg(e.message);
  }
}
