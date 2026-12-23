let isMobileDraftsView = false;
let homeEditMode = false;
let homeLongPressTimer = null;
let homeDragState = null;
let homeEventsBound = false;

const HOME_WIDGETS_CATALOG = [
  {
    id: "widget_cash_outlets",
    title: "Гроші на торгових точках",
    icon: "🏪",
    desc: "Залишок готівки в касі по кожній активній точці та загальна сума",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_cash_holders",
    title: "Гроші у відповідальних та Б/Г",
    icon: "👛",
    desc: "Залишки коштів у відповідальних, безготівка та паритет партнерів",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_stock",
    title: "Товарні залишки на точках",
    icon: "🍬",
    desc: "Залишок товару по кожній точці (грн, кг, ціна та націнка)",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_pulse",
    title: "Пульс роботи: Вчора та Місяць",
    icon: "📈",
    desc: "Виручка за вчора, накопичена каса за місяць та орієнтовний прибуток",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_control",
    title: "Контроль кас та непроведених",
    icon: "🔔",
    desc: "Непроведені документи та контроль внесення кас по точках за вчора",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_debts_summary",
    title: "Борги постачальникам та ЗП",
    icon: "📋",
    desc: "Загальний борг перед постачальниками та невиплачена зарплата продавцям",
    roles: ["admin"]
  }
];

function openMobileDrafts() {
  isMobileDraftsView = true;
  if (typeof joFilters !== "undefined" && joFilters) {
    joFilters.dateFrom = "";
    joFilters.dateTo = "";
    joFilters.exactDate = "";
    joFilters.cols = {};
  }
  if (typeof joCurrentStatusFilter !== "undefined") {
    joCurrentStatusFilter = "draft";
  }
  const stEl = document.getElementById("fStatus");
  if (stEl) stEl.value = "draft";

  if (typeof showTab === "function") {
    showTab("tabJournal");
  }
  if (typeof renderJournal === "function") {
    renderJournal();
  }
}

function getCurrentUserRole() {
  return (curUser && curUser.role === "admin") ? "admin" : "partner";
}

function getAllowedHomeWidgetsForUser() {
  const role = getCurrentUserRole();
  return HOME_WIDGETS_CATALOG.filter(w => w.roles.includes(role));
}

function getDefaultHomeWidgetIds() {
  const role = getCurrentUserRole();
  if (role === "admin") {
    return [
      "widget_pulse",
      "widget_cash_holders",
      "widget_cash_outlets",
      "widget_stock",
      "widget_control",
      "widget_debts_summary"
    ];
  }
  return [
    "widget_control",
    "widget_cash_holders",
    "widget_cash_outlets",
    "widget_stock",
    "widget_pulse"
  ];
}

function getHomeWidgetsStorageKey() {
  const uid = (curUser && curUser.id) ? curUser.id : "default";
  return `home_widgets_${uid}`;
}

function getUserHomeWidgetIds() {
  const allowedIds = new Set(getAllowedHomeWidgetsForUser().map(w => w.id));
  const defaults = getDefaultHomeWidgetIds().filter(id => allowedIds.has(id));
  try {
    const raw = localStorage.getItem(getHomeWidgetsStorageKey());
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const clean = [];
        parsed.forEach(id => {
          if (allowedIds.has(id) && !clean.includes(id)) {
            clean.push(id);
          }
        });
        return clean;
      }
    }
  } catch (e) {}
  return defaults;
}

function setUserHomeWidgetIds(ids) {
  const allowedIds = new Set(getAllowedHomeWidgetsForUser().map(w => w.id));
  const clean = [];
  (Array.isArray(ids) ? ids : []).forEach(id => {
    if (allowedIds.has(id) && !clean.includes(id)) {
      clean.push(id);
    }
  });
  try {
    localStorage.setItem(getHomeWidgetsStorageKey(), JSON.stringify(clean));
  } catch (e) {}
  return clean;
}

function fmtHomeMoney(val, decimals) {
  const n = +val || 0;
  const dec = decimals === 2 ? 2 : 0;
  const fixed = Math.abs(n).toFixed(dec);
  const parts = fixed.split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const sign = n < -0.004 ? "-" : "";
  return sign + (dec > 0 ? parts.join(",") : parts[0]) + " грн";
}

function getYesterdayIsoLocal() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getTodayIsoLocal() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function computeHomeMetrics() {
  const sb = typeof getStartBalanceConfig === "function"
    ? getStartBalanceConfig()
    : { startDate: "", outlets: {}, wallets: {}, userParity: {}, suppliers: {}, monthlyExpenses: {} };
  const startDateStr = (sb && typeof sb.startDate === "string") ? sb.startDate.trim() : "";

  const posted = (journal || []).filter(j => {
    if (j.status !== "posted") return false;
    if (startDateStr && j.op_date && j.op_date <= startDateStr) return false;
    return true;
  });

  const draftsCount = (journal || []).filter(j => j.status === "draft").length;
  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const payOps = ["Опл. пост.", "Аванс під товар", "Оплата постачальнику"];
  const transferOps = ["Передача готівки", "Передача коштів"];
  const withdrawOps = ["Виведення коштів", "Виведення прибутку"];

  const activeOutletsList = (outlets || []).slice().sort((a, b) => a.id - b.id);
  const activeUsersList = (users || []).slice().sort((a, b) => a.id - b.id);

  // 1. Залишки коштів по відповідальних та Б/Г
  const userBalances = [];
  let totalHoldersCash = 0;
  let totalCashlessFlow = 0;

  activeUsersList.forEach(u => {
    const p = u.display_name;
    let c = (sb && sb.wallets && sb.wallets[p] !== undefined) ? (+sb.wallets[p] || 0) : 0;
    posted.forEach(j => {
      if (j.responsible === p && ["Каса", "Каса б/г", "Спецціна", "Повернення боргу", "Стартовий залишок грошей"].includes(j.op_type)) {
        c += (+j.amount_cash || 0) + (+j.amount_cashless || 0);
      }
      if (j.outlet_to === p && transferOps.includes(j.op_type)) {
        c += (+j.amount_cash || 0);
      }
      if (j.responsible === p && ["Витрата", "Виплата ЗП", ...withdrawOps, ...payOps].includes(j.op_type)) {
        c -= (+j.amount_cash || 0);
      }
      if (j.responsible === p && buyOps.includes(j.op_type) && j.responsible !== "Борг" && j.responsible !== "Аванс") {
        c -= (+j.amount_buy || 0);
      }
      if (j.outlet_from === p && transferOps.includes(j.op_type)) {
        c -= (+j.amount_cash || 0);
      }
    });
    totalHoldersCash += c;
    userBalances.push({
      name: p,
      color: u.badge_color || "#2563eb",
      amount: +c.toFixed(2)
    });
  });

  posted.forEach(j => {
    if ((+j.amount_cashless || 0) > 0) {
      totalCashlessFlow += (+j.amount_cashless || 0);
    }
  });

  // Паритет партнерів
  let parityRows = [];
  if (activeUsersList.length > 1) {
    const parityMap = (sb && sb.userParity) ? sb.userParity : {};
    const wMap = activeUsersList.map(u => {
      const p = u.display_name;
      const sumW = posted
        .filter(j => j.responsible === p && withdrawOps.includes(j.op_type))
        .reduce((acc, j) => acc + (+j.amount_cash || 0), 0);
      const startParity = +parityMap[p] || 0;
      const effective = +(sumW - startParity).toFixed(2);
      return { name: p, sum: +sumW.toFixed(2), startParity, effective };
    });
    const maxEff = Math.max(...wMap.map(x => x.effective));
    const hasParityAct = wMap.some(x => Math.round(x.sum) !== 0 || Math.round(x.startParity) !== 0);
    if (hasParityAct) {
      parityRows = wMap.map(x => ({
        name: x.name,
        sum: x.sum,
        diff: +(maxEff - x.effective).toFixed(2)
      }));
    }
  }

  // 2. Гроші в касах торгових точок + контроль останньої зданої каси
  const todayIso = getTodayIsoLocal();
  const yesterdayIso = getYesterdayIsoLocal();

  const outletCashRows = [];
  let totalOutletsCash = 0;
  const kasaControlRows = [];

  activeOutletsList.forEach(o => {
    let ttCash = 0;
    let lastKasaDate = "";
    let lastKasaSum = 0;

    posted.forEach(j => {
      const op = j.op_type || "";
      if (j.outlet_from === o.name && (op === "Каса" || op === "Каса б/г")) {
        const rev = (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        if (j.op_date) {
          if (j.op_date > lastKasaDate) {
            lastKasaDate = j.op_date;
            lastKasaSum = rev;
          } else if (j.op_date === lastKasaDate) {
            lastKasaSum += rev;
          }
        }
        if (!j.responsible) {
          ttCash += (+j.amount_cash || 0);
        }
      }
      if (j.outlet_to === o.name && op === "Каса в точці") {
        ttCash += (+j.amount_cash || 0);
      }
      if (j.outlet_from === o.name && op === "Інкасація") {
        ttCash -= (+j.amount_cash || 0);
      }
    });

    totalOutletsCash += ttCash;
    outletCashRows.push({
      name: o.name,
      color: o.badge_color || "#16a34a",
      amount: +ttCash.toFixed(2)
    });

    const isFresh = lastKasaDate && lastKasaDate >= yesterdayIso;
    kasaControlRows.push({
      name: o.name,
      color: o.badge_color || "#16a34a",
      lastDate: lastKasaDate,
      lastSum: +lastKasaSum.toFixed(2),
      isFresh: !!isFresh,
      isToday: lastKasaDate === todayIso
    });
  });

  // 3. Товарні залишки на точках
  const stockRows = [];
  let totalStockSell = 0;
  let totalStockBuy = 0;

  activeOutletsList.forEach(t => {
    const startTt = (sb && sb.outlets && sb.outlets[t.name]) ? sb.outlets[t.name] : { sell: 0, buy: 0 };
    let s = +startTt.sell || 0;
    let b = +startTt.buy || 0;

    posted.forEach(j => {
      if (j.outlet_to === t.name && [...buyOps, "Стартовий залишок товару"].includes(j.op_type)) {
        s += (+j.amount_sell || 0);
        b += (+j.amount_buy || 0);
      }
      if (j.outlet_to === t.name && ["Переміщення", "Переміщення (грн)"].includes(j.op_type)) {
        s += (+j.amount_sell_to || +j.amount_sell || 0);
        b += (+j.amount_buy || 0);
      }
      if (j.outlet_from === t.name && ["Каса", "Каса б/г"].includes(j.op_type)) {
        s -= ((+j.amount_cash || 0) + (+j.amount_cashless || 0));
        b -= (+j.amount_buy || 0);
      }
      if (j.outlet_from === t.name && ["Переміщення", "Переміщення (грн)", "Спецціна", "Списання", "Списання (грн)", "Взяв додому"].includes(j.op_type)) {
        s -= (+j.amount_sell || 0);
        b -= (+j.amount_buy || 0);
      }
    });

    const safeSell = Math.max(0, s);
    const safeBuy = Math.max(0, b);
    const curPrice = typeof getOutletPrice === "function" ? (+getOutletPrice(t.name) || 0) : 0;
    const estKg = curPrice > 0 ? +(safeSell / curPrice).toFixed(1) : 0;
    const markupPct = safeBuy > 0.004 ? (((safeSell / safeBuy) - 1) * 100).toFixed(1) : "0.0";

    totalStockSell += safeSell;
    totalStockBuy += safeBuy;

    stockRows.push({
      name: t.name,
      color: t.badge_color || "#2563eb",
      sell: +safeSell.toFixed(0),
      buy: +safeBuy.toFixed(0),
      price: curPrice,
      estKg,
      markupPct
    });
  });

  // 4. Пульс роботи: Вчора та Місяць (використовуємо розрахунок зі звіту «По днях»)
  const curYm = todayIso.slice(0, 7);
  let yestKasa = 0;
  let yestProfit = 0;
  let monthKasa = 0;
  let monthProfit = 0;
  let hasDailyMapData = false;

  if (typeof lastCalculatedDailyMap !== "undefined" && lastCalculatedDailyMap && Object.keys(lastCalculatedDailyMap).length > 0) {
    hasDailyMapData = true;
    const yRec = lastCalculatedDailyMap[yesterdayIso];
    if (yRec) {
      yestKasa = +yRec.kasa || 0;
      yestProfit = +yRec.profit || 0;
    }
    Object.values(lastCalculatedDailyMap).forEach(rec => {
      if (rec && rec.date && rec.date.startsWith(curYm)) {
        monthKasa += (+rec.kasa || 0);
        monthProfit += (+rec.profit || 0);
      }
    });
  } else {
    // Запасний швидкий розрахунок виручки, якщо звіт «По днях» ще не будувався
    posted.forEach(j => {
      if (j.op_type === "Каса" || j.op_type === "Каса б/г") {
        const rev = (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        if (j.op_date === yesterdayIso) yestKasa += rev;
        if (j.op_date && j.op_date.startsWith(curYm)) monthKasa += rev;
      }
    });
  }

  // 5. Борги постачальникам та ЗП продавцям (тільки для admin)
  let totalSuppliersDebt = 0;
  let totalSuppliersAdvance = 0;
  if (typeof buildSupplierDebtReport === "function" && Array.isArray(suppliers)) {
    suppliers.forEach(s => {
      const rep = buildSupplierDebtReport(s);
      if (rep.balance > 0) totalSuppliersDebt += rep.balance;
      else if (rep.balance < 0) totalSuppliersAdvance += Math.abs(rep.balance);
    });
  }

  let totalUnpaidSalary = 0;
  if (typeof buildSellerSalaryReport === "function" && Array.isArray(sellers)) {
    sellers.forEach(s => {
      const rep = buildSellerSalaryReport(s);
      if (rep.balance > 0) totalUnpaidSalary += rep.balance;
    });
  }

  return {
    draftsCount,
    todayIso,
    yesterdayIso,
    userBalances,
    totalHoldersCash: +totalHoldersCash.toFixed(2),
    totalCashlessFlow: +totalCashlessFlow.toFixed(2),
    parityRows,
    outletCashRows,
    totalOutletsCash: +totalOutletsCash.toFixed(2),
    kasaControlRows,
    stockRows,
    totalStockSell: +totalStockSell.toFixed(0),
    totalStockBuy: +totalStockBuy.toFixed(0),
    hasDailyMapData,
    yestKasa: +yestKasa.toFixed(0),
    yestProfit: +yestProfit.toFixed(0),
    monthKasa: +monthKasa.toFixed(0),
    monthProfit: +monthProfit.toFixed(0),
    totalSuppliersDebt: +totalSuppliersDebt.toFixed(0),
    totalSuppliersAdvance: +totalSuppliersAdvance.toFixed(0),
    totalUnpaidSalary: +totalUnpaidSalary.toFixed(0)
  };
}

function buildSingleWidgetInnerHtml(widgetId, m) {
  const role = getCurrentUserRole();
  const isAdmin = role === "admin";
  const curName = curUser ? curUser.display_name : "";

  if (widgetId === "widget_cash_outlets") {
    const rows = m.outletCashRows.length === 0
      ? `<div class="hw-sub-note">Активних торгових точок немає</div>`
      : m.outletCashRows.map(r => `
          <div class="hw-row">
            <div class="hw-row-left">
              <span class="hw-dot" style="background:${r.color};"></span>
              <span>${r.name}</span>
            </div>
            <div class="hw-row-val">${fmtHomeMoney(r.amount, 0)}</div>
          </div>`).join("");

    return `
      <div>
        <div class="hw-header">
          <div class="hw-title">🏪 Гроші на торгових точках</div>
          <span class="hw-badge">Каси</span>
        </div>
        <div class="hw-body">${rows}</div>
      </div>
      <div class="hw-footer-total">
        <span>Разом у касах точок:</span>
        <span style="color:#15803d;">${fmtHomeMoney(m.totalOutletsCash, 0)}</span>
      </div>`;
  }

  if (widgetId === "widget_cash_holders") {
    if (!isAdmin) {
      const myRow = m.userBalances.find(u => u.name === curName) || { name: curName, amount: 0, color: "#2563eb" };
      const valColor = myRow.amount < 0 ? "#dc2626" : "#1d4ed8";
      return `
        <div>
          <div class="hw-header">
            <div class="hw-title">👛 Мої кошти на руках</div>
            <span class="hw-badge">${myRow.name}</span>
          </div>
          <div class="hw-body" style="justify-content:center; padding:8px 0;">
            <div style="font-size:24px; font-weight:800; color:${valColor};">${fmtHomeMoney(myRow.amount, 2)}</div>
            <div class="hw-sub-note">Залишок готівки та Б/Г за проведеними операціями</div>
          </div>
        </div>`;
    }

    const holderRows = m.userBalances.map(u => {
      const c = u.amount < 0 ? "#dc2626" : "#0f172a";
      return `
        <div class="hw-row">
          <div class="hw-row-left">
            <span class="hw-dot" style="background:${u.color};"></span>
            <span>${u.name}</span>
          </div>
          <div class="hw-row-val" style="color:${c};">${fmtHomeMoney(u.amount, 2)}</div>
        </div>`;
    }).join("");

    const parityBlock = m.parityRows.length > 0
      ? `<div style="margin-top:6px; padding:6px 8px; background:#fefce8; border:1px solid #fde047; border-radius:7px; font-size:12px;">
           <div style="font-weight:700; color:#854d0e; margin-bottom:3px;">Паритет виведення:</div>
           ${m.parityRows.map(pr => {
             const tag = Math.round(pr.diff) > 0
               ? `<span style="color:#16a34a; font-weight:700;">+${pr.diff.toFixed(0)} грн</span>`
               : `<span style="color:#64748b;">макс.</span>`;
             return `<div style="display:flex; justify-content:space-between;"><span>${pr.name} (${pr.sum.toFixed(0)})</span><span>${tag}</span></div>`;
           }).join("")}
         </div>`
      : "";

    const totalNetworkCash = m.totalHoldersCash + m.totalOutletsCash;

    return `
      <div>
        <div class="hw-header">
          <div class="hw-title">👛 Гроші у відповідальних та Б/Г</div>
          <span class="hw-badge">Баланс</span>
        </div>
        <div class="hw-body">
          ${holderRows}
          <div class="hw-row" style="margin-top:2px; padding-top:4px; border-top:1px solid #f1f5f9;">
            <span class="hw-sub-note">Обіг безготівки (Б/Г) після старту:</span>
            <span style="font-size:12.5px; font-weight:600; color:#475569;">${fmtHomeMoney(m.totalCashlessFlow, 0)}</span>
          </div>
          ${parityBlock}
        </div>
      </div>
      <div class="hw-footer-total">
        <span>Загальний кеш мережі:</span>
        <span style="color:#1d4ed8;">${fmtHomeMoney(totalNetworkCash, 2)}</span>
      </div>`;
  }

  if (widgetId === "widget_stock") {
    const rows = m.stockRows.length === 0
      ? `<div class="hw-sub-note">Активних торгових точок немає</div>`
      : m.stockRows.map(t => {
          const subLine = isAdmin
            ? `Зак.: ${fmtHomeMoney(t.buy, 0)} • Націнка: ${t.markupPct}% • ~${t.estKg} кг`
            : `Ціна: ${t.price} грн/кг • Орієнтовно ~${t.estKg} кг`;
          return `
            <div style="padding:4px 0; border-bottom:1px solid #f8fafc;">
              <div class="hw-row">
                <div class="hw-row-left">
                  <span class="hw-dot" style="background:${t.color};"></span>
                  <b>${t.name}</b>
                </div>
                <div class="hw-row-val">${fmtHomeMoney(t.sell, 0)}</div>
              </div>
              <div class="hw-sub-note" style="padding-left:14px;">${subLine}</div>
            </div>`;
        }).join("");

    const footerSub = isAdmin
      ? `<div class="hw-sub-note" style="margin-top:2px;">У закупівлі: <b>${fmtHomeMoney(m.totalStockBuy, 0)}</b></div>`
      : "";

    return `
      <div>
        <div class="hw-header">
          <div class="hw-title">🍬 Товарні залишки на точках</div>
          <span class="hw-badge">Прод. ціни</span>
        </div>
        <div class="hw-body">${rows}</div>
      </div>
      <div style="margin-top:8px; padding-top:8px; border-top:1px dashed #cbd5e1;">
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:14px; font-weight:700;">
          <span>Всього товару:</span>
          <span style="color:#0f172a;">${fmtHomeMoney(m.totalStockSell, 0)}</span>
        </div>
        ${footerSub}
      </div>`;
  }

  if (widgetId === "widget_pulse") {
    const yestDateDisp = typeof fmtDate === "function" ? fmtDate(m.yesterdayIso) : m.yesterdayIso;
    const yProfColor = m.yestProfit < 0 ? "#dc2626" : "#16a34a";
    const mProfColor = m.monthProfit < 0 ? "#dc2626" : "#16a34a";

    const adminProfitBlock = isAdmin
      ? `
        <div class="hw-row" style="margin-top:4px; padding-top:6px; border-top:1px solid #f1f5f9;">
          <span>Заробіток за вчора:</span>
          <span class="hw-row-val" style="color:${yProfColor};">${fmtHomeMoney(m.yestProfit, 0)}</span>
        </div>
        <div class="hw-row">
          <span>Заробіток з початку місяця:</span>
          <span class="hw-row-val" style="color:${mProfColor};">${fmtHomeMoney(m.monthProfit, 0)}</span>
        </div>
        <div class="hw-sub-note">* Орієнтовно з урахуванням щомісячних витрат</div>`
      : "";

    return `
      <div>
        <div class="hw-header">
          <div class="hw-title">📈 Пульс роботи: Вчора та Місяць</div>
          <span class="hw-badge">${yestDateDisp}</span>
        </div>
        <div class="hw-body hw-clickable-block" onclick="showTab('tabDaily')" title="Відкрити звіт «По днях»">
          <div class="hw-row">
            <span>Каса за вчора (${yestDateDisp}):</span>
            <span class="hw-row-val" style="font-size:15px; color:#1d4ed8;">${fmtHomeMoney(m.yestKasa, 0)}</span>
          </div>
          <div class="hw-row">
            <span>Каса з початку місяця:</span>
            <span class="hw-row-val" style="font-size:15px; color:#0f172a;">${fmtHomeMoney(m.monthKasa, 0)}</span>
          </div>
          ${adminProfitBlock}
        </div>
      </div>
      <div class="hw-footer-total" style="font-size:12.5px; color:#2563eb; cursor:pointer;" onclick="showTab('tabDaily')">
        <span>Детальний звіт «По днях»</span>
        <span>Відкрити →</span>
      </div>`;
  }

  if (widgetId === "widget_control") {
    const draftBadge = m.draftsCount > 0
      ? `<span class="hw-pill-draft">⏳ ${m.draftsCount} шт. (натисніть)</span>`
      : `<span class="hw-pill-ok">✓ Усі проведені</span>`;

    const kasaRows = m.kasaControlRows.length === 0
      ? `<div class="hw-sub-note">Активних точок немає</div>`
      : m.kasaControlRows.map(k => {
          const dLabel = k.lastDate ? (typeof fmtDate === "function" ? fmtDate(k.lastDate) : k.lastDate) : "Немає кас";
          const statusPill = k.isFresh
            ? `<span class="hw-pill-ok">${dLabel} (${fmtHomeMoney(k.lastSum, 0)})</span>`
            : `<span class="hw-pill-warn">⚠ ${dLabel}</span>`;
          return `
            <div class="hw-row">
              <div class="hw-row-left">
                <span class="hw-dot" style="background:${k.color};"></span>
                <span>${k.name}</span>
              </div>
              <div>${statusPill}</div>
            </div>`;
        }).join("");

    return `
      <div>
        <div class="hw-header">
          <div class="hw-title">🔔 Контроль кас та непроведених</div>
          <span class="hw-badge">Перевірка</span>
        </div>
        <div class="hw-body">
          <div class="hw-row hw-clickable-block" style="background:#f8fafc; border:1px solid #e2e8f0;" onclick="openMobileDrafts()" title="Переглянути непроведені документи">
            <span><b>Непроведені («жовті»):</b></span>
            <div>${draftBadge}</div>
          </div>
          <div style="font-size:12px; font-weight:600; color:#64748b; margin-top:4px;">Остання здана каса по точках:</div>
          ${kasaRows}
        </div>
      </div>`;
  }

  if (widgetId === "widget_debts_summary") {
    const supDebtColor = m.totalSuppliersDebt > 0 ? "#dc2626" : "#15803d";
    const zpDebtColor = m.totalUnpaidSalary > 0 ? "#dc2626" : "#15803d";
    const advLine = m.totalSuppliersAdvance > 0
      ? `<div class="hw-sub-note" style="color:#15803d;">Вільні аванси постачальникам: <b>${fmtHomeMoney(m.totalSuppliersAdvance, 0)}</b></div>`
      : "";

    return `
      <div>
        <div class="hw-header">
          <div class="hw-title">📋 Борги постачальникам та ЗП</div>
          <span class="hw-badge">Зобов'язання</span>
        </div>
        <div class="hw-body">
          <div class="hw-row hw-clickable-block" style="border:1px solid #f1f5f9;" onclick="showTab('tabDebts')" title="Перейти у розділ «Борги»">
            <span><b>Борг постачальникам:</b></span>
            <span class="hw-row-val" style="font-size:15px; color:${supDebtColor};">${fmtHomeMoney(m.totalSuppliersDebt, 0)}</span>
          </div>
          ${advLine}
          <div class="hw-row hw-clickable-block" style="border:1px solid #f1f5f9;" onclick="showTab('tabSalary')" title="Перейти у розділ «ЗП»">
            <span><b>Невиплачена ЗП продавцям:</b></span>
            <span class="hw-row-val" style="font-size:15px; color:${zpDebtColor};">${fmtHomeMoney(m.totalUnpaidSalary, 0)}</span>
          </div>
        </div>
      </div>
      <div class="hw-footer-total">
        <span>Разом поточних боргів:</span>
        <span style="color:#dc2626;">${fmtHomeMoney(m.totalSuppliersDebt + m.totalUnpaidSalary, 0)}</span>
      </div>`;
  }

  return "";
}

function enterHomeEditMode() {
  if (homeEditMode) return;
  homeEditMode = true;
  if (navigator.vibrate) {
    try { navigator.vibrate(35); } catch (e) {}
  }
  renderDashboard();
}

async function exitHomeEditModeAndSave() {
  homeEditMode = false;
  homeDragState = null;
  renderDashboard();
  if (typeof saveUserPrefsToCloud === "function") {
    await saveUserPrefsToCloud();
  }
}

function removeHomeWidget(widgetId, ev) {
  if (ev) {
    ev.preventDefault();
    ev.stopPropagation();
  }
  const curIds = getUserHomeWidgetIds();
  const nextIds = curIds.filter(id => id !== widgetId);
  setUserHomeWidgetIds(nextIds);
  renderDashboard();
}

function addHomeWidgetById(widgetId) {
  const curIds = getUserHomeWidgetIds();
  if (!curIds.includes(widgetId)) {
    curIds.push(widgetId);
    setUserHomeWidgetIds(curIds);
  }
  if (typeof closeAppModal === "function") {
    closeAppModal();
  }
  renderDashboard();
}

function openAddHomeWidgetModal() {
  const allowed = getAllowedHomeWidgetsForUser();
  const activeSet = new Set(getUserHomeWidgetIds());
  const available = allowed.filter(w => !activeSet.has(w.id));

  if (available.length === 0) {
    if (typeof showAlertModal === "function") {
      showAlertModal("Усі доступні для вашої ролі віджети вже додані на Головний екран.", "Немає прихованих віджетів");
    }
    return;
  }

  const listHtml = available.map(w => `
    <button type="button" class="hw-add-item" onclick="addHomeWidgetById('${w.id}')">
      <div>
        <div style="font-size:14px; font-weight:700; color:#0f172a;">${w.icon} ${w.title}</div>
        <div style="font-size:12px; color:#64748b; margin-top:2px;">${w.desc}</div>
      </div>
      <span style="font-size:20px; font-weight:700; color:#16a34a; flex-shrink:0;">+</span>
    </button>`).join("");

  if (typeof openAppModal === "function") {
    openAppModal({
      title: "Додати віджет на Головну",
      maxWidth: "460px",
      bodyHtml: `<div class="hw-add-list">${listHtml}</div>`,
      buttons: [
        { text: "Закрити", type: "gray", onClick: closeAppModal }
      ]
    });
  }
}

function persistOrderFromDomGrid() {
  const grid = document.getElementById("homeWidgetsGrid");
  if (!grid) return;
  const cards = Array.from(grid.querySelectorAll(".home-widget-card[data-widget-id]"));
  const newOrder = cards.map(c => c.getAttribute("data-widget-id")).filter(Boolean);
  if (newOrder.length > 0) {
    setUserHomeWidgetIds(newOrder);
  }
}

function handleHomePointerDown(e) {
  const tabHome = document.getElementById("tabHome");
  if (!tabHome || tabHome.classList.contains("hidden")) return;
  if (e.button !== undefined && e.button !== 0) return;
  if (e.target.closest(".hw-remove-btn")) return;

  const card = e.target.closest(".home-widget-card[data-widget-id]");
  if (!card) return;

  // Якщо ще не в режимі редагування — запускаємо таймер довгого натискання (~600 мс)
  if (!homeEditMode) {
    if (homeLongPressTimer) {
      clearTimeout(homeLongPressTimer);
      homeLongPressTimer = null;
    }
    const startX = e.clientX;
    const startY = e.clientY;
    homeLongPressTimer = setTimeout(() => {
      homeLongPressTimer = null;
      enterHomeEditMode();
    }, 600);

    const cancelLp = (mvEv) => {
      if (mvEv.type === "pointermove") {
        const dx = Math.abs(mvEv.clientX - startX);
        const dy = Math.abs(mvEv.clientY - startY);
        if (dx < 10 && dy < 10) return;
      }
      if (homeLongPressTimer) {
        clearTimeout(homeLongPressTimer);
        homeLongPressTimer = null;
      }
      window.removeEventListener("pointermove", cancelLp);
      window.removeEventListener("pointerup", cancelLp);
      window.removeEventListener("pointercancel", cancelLp);
    };

    window.addEventListener("pointermove", cancelLp, { passive: true });
    window.addEventListener("pointerup", cancelLp, { passive: true });
    window.addEventListener("pointercancel", cancelLp, { passive: true });
    return;
  }

  // У режимі редагування — починаємо перетягування картки
  e.preventDefault();
  homeDragState = {
    card,
    pointerId: e.pointerId
  };
  card.classList.add("is-dragging");
  try {
    card.setPointerCapture(e.pointerId);
  } catch (err) {}
}

function handleHomePointerMove(e) {
  if (!homeEditMode || !homeDragState || !homeDragState.card) return;
  if (homeDragState.pointerId !== e.pointerId) return;

  e.preventDefault();
  const grid = document.getElementById("homeWidgetsGrid");
  if (!grid) return;

  const draggingCard = homeDragState.card;
  const x = e.clientX;
  const y = e.clientY;

  const siblings = Array.from(grid.querySelectorAll(".home-widget-card[data-widget-id]")).filter(c => c !== draggingCard);
  for (let i = 0; i < siblings.length; i++) {
    const target = siblings[i];
    const rect = target.getBoundingClientRect();
    const insideX = x >= rect.left && x <= rect.right;
    const insideY = y >= rect.top && y <= rect.bottom;
    if (insideX && insideY) {
      const allCards = Array.from(grid.children);
      const dragIdx = allCards.indexOf(draggingCard);
      const targetIdx = allCards.indexOf(target);
      if (dragIdx < targetIdx) {
        grid.insertBefore(draggingCard, target.nextSibling);
      } else {
        grid.insertBefore(draggingCard, target);
      }
      break;
    }
  }
}

function handleHomePointerUp(e) {
  if (!homeDragState) return;
  if (homeDragState.pointerId !== e.pointerId) return;

  const card = homeDragState.card;
  if (card) {
    card.classList.remove("is-dragging");
    try {
      card.releasePointerCapture(e.pointerId);
    } catch (err) {}
  }
  homeDragState = null;
  persistOrderFromDomGrid();
}

function bindHomeInteractiveEventsOnce() {
  if (homeEventsBound) return;
  homeEventsBound = true;
  document.addEventListener("pointerdown", handleHomePointerDown);
  document.addEventListener("pointermove", handleHomePointerMove, { passive: false });
  document.addEventListener("pointerup", handleHomePointerUp);
  document.addEventListener("pointercancel", handleHomePointerUp);
}

function renderDashboard() {
  bindHomeInteractiveEventsOnce();

  const drafts = (journal || []).filter(j => j.status === "draft").length;
  const badgeEl = document.getElementById("draftBadge");
  if (badgeEl) {
    badgeEl.innerHTML = drafts > 0 ? `<span class="draft-dot-pc" title="Є непроведені документи (${drafts})"></span>` : "";
  }

  const mobBanner = document.getElementById("mobDraftBanner");
  if (mobBanner) {
    mobBanner.innerText = "Є непроведені документи";
    mobBanner.classList.toggle("hidden", drafts === 0);
  }

  const tabHome = document.getElementById("tabHome");
  if (!tabHome) return;

  const allowedWidgets = getAllowedHomeWidgetsForUser();
  const activeIds = getUserHomeWidgetIds();
  const hiddenCount = allowedWidgets.filter(w => !activeIds.includes(w.id)).length;
  const metrics = computeHomeMetrics();

  let headerBarHtml = "";
  if (homeEditMode) {
    headerBarHtml = `
      <div class="home-dash-header">
        <div class="home-edit-toolbar">
          <button type="button" class="home-edit-add-btn" onclick="openAddHomeWidgetModal()" ${hiddenCount === 0 ? "disabled" : ""}>+ Додати${hiddenCount > 0 ? ` (${hiddenCount})` : ""}</button>
          <span class="home-edit-toolbar-title">Перетягуйте картки або натисніть «−»</span>
          <button type="button" class="home-edit-done-btn" onclick="exitHomeEditModeAndSave()">Готово</button>
        </div>
      </div>`;
  } else {
    headerBarHtml = `
      <div class="home-dash-header">
        <span class="home-dash-hint">Утримуйте картку, щоб змінити порядок</span>
        <button type="button" class="home-edit-gear-btn" onclick="enterHomeEditMode()">⚙ Налаштувати</button>
      </div>`;
  }

  let cardsHtml = "";
  if (activeIds.length === 0) {
    cardsHtml = `
      <div class="card" style="text-align:center; padding:24px 16px;">
        <div style="font-size:15px; font-weight:700; color:#334155; margin-bottom:6px;">На Головній сторінці зараз немає віджетів</div>
        <div style="font-size:13px; color:#64748b; margin-bottom:12px;">Натисніть кнопку нижче, щоб обрати потрібні показники.</div>
        <button type="button" class="btn btn-blue" onclick="enterHomeEditMode(); openAddHomeWidgetModal();">+ Додати віджети</button>
      </div>`;
  } else {
    const items = activeIds.map(id => {
      const inner = buildSingleWidgetInnerHtml(id, metrics);
      if (!inner) return "";
      const removeBtn = homeEditMode
        ? `<button type="button" class="hw-remove-btn" title="Прибрати віджет" onclick="removeHomeWidget('${id}', event)">−</button>`
        : "";
      return `
        <div class="home-widget-card" data-widget-id="${id}">
          ${removeBtn}
          ${inner}
        </div>`;
    }).join("");

    cardsHtml = `<div id="homeWidgetsGrid" class="home-widgets-grid${homeEditMode ? " is-edit-mode" : ""}">${items}</div>`;
  }

  tabHome.innerHTML = `
    ${typeof getOpButtonsHtml === "function" ? getOpButtonsHtml("home") : ""}
    ${headerBarHtml}
    ${cardsHtml}`;
}
