const HOME_WIDGETS_CATALOG = [
  {
    id: "widget_cash_outlets",
    size: "2x2",
    title: "Гроші на точках",
    icon: "🏪",
    desc: "Залишок готівки в касі по кожній активній точці (розмір 2×2)",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_debts_summary",
    size: "2x2",
    title: "Борги та ЗП",
    icon: "📋",
    desc: "Борг постачальникам та невиплачена ЗП продавцям (розмір 2×2)",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_cash_holders",
    size: "4x1",
    title: "Гроші у відповідальних",
    icon: "👛",
    desc: "Залишки коштів у відповідальних, загальна сума та паритет (розмір 4×1)",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_profit_month",
    size: "4x3",
    title: "Заробіток по місяцях",
    icon: "💰",
    desc: "Заробіток за місяць, таблиця по роках і прогноз (розмір 4×3)",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_day_kasa",
    size: "2x2",
    title: "Каси за день",
    icon: "🧾",
    desc: "Каси по точках і заробіток за три дні (розмір 2×2)",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_stock",
    size: "4x2",
    title: "Товарні залишки на точках",
    icon: "🍬",
    desc: "Залишок товару по кожній точці: грн, кг, ціна та націнка (розмір 4×2)",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_pulse",
    size: "4x2",
    title: "Пульс роботи: Вчора та Місяць",
    icon: "📈",
    desc: "Виручка за вчора, каса за місяць та орієнтовний заробіток (розмір 4×2)",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_control",
    size: "4x2",
    title: "Контроль кас та непроведених",
    icon: "🔔",
    desc: "Непроведені документи та контроль здачі кас по точках (розмір 4×2)",
    roles: ["admin", "partner"]
  },
  {
    id: "op_btn_kasa",
    size: "1x1",
    title: "Каса",
    icon: "💵",
    btnBg: "#16a34a",
    desc: "Кнопка 1×1: внести касу торгової точки",
    roles: ["admin", "partner"]
  },
  {
    id: "op_btn_expense",
    size: "1x1",
    title: "Витрата",
    icon: "💸",
    btnBg: "#dc2626",
    desc: "Кнопка 1×1: записати витрату",
    roles: ["admin", "partner"]
  },
  {
    id: "op_btn_move",
    size: "1x1",
    title: "Переміщення",
    icon: "🔄",
    btnBg: "#2563eb",
    desc: "Кнопка 1×1: переміщення товару між точками",
    roles: ["admin", "partner"]
  },
  {
    id: "op_btn_buy",
    size: "1x1",
    title: "Закупівля",
    icon: "📦",
    btnBg: "#0d9488",
    desc: "Кнопка 1×1: прихід товару від постачальника",
    roles: ["admin", "partner"]
  },
  {
    id: "op_btn_salary",
    size: "1x1",
    title: "Виплата ЗП",
    icon: "👷",
    btnBg: "#7c3aed",
    desc: "Кнопка 1×1: виплата зарплати продавцю",
    roles: ["admin", "partner"]
  },
  {
    id: "op_btn_transfer",
    size: "1x1",
    title: "Передача",
    icon: "🤝",
    btnBg: "#0284c7",
    desc: "Кнопка 1×1: передача готівки між партнерами",
    roles: ["admin", "partner"]
  },
  {
    id: "op_btn_advance",
    size: "1x1",
    title: "Опл. пост.",
    icon: "🧾",
    btnBg: "#d97706",
    desc: "Кнопка 1×1: оплата або аванс постачальнику",
    roles: ["admin", "partner"]
  },
  {
    id: "op_btn_withdraw",
    size: "1x1",
    title: "Виведення",
    icon: "🏦",
    btnBg: "#4f46e5",
    desc: "Кнопка 1×1: виведення коштів / прибутку",
    roles: ["admin", "partner"]
  },
  {
    id: "op_btn_specprice",
    size: "1x1",
    title: "Спецціна",
    icon: "🏷️",
    btnBg: "#0f766e",
    desc: "Кнопка 1×1: продаж за спецціною (кг)",
    roles: ["admin", "partner"]
  },
  {
    id: "op_btn_writeoff",
    size: "1x1",
    title: "Списання",
    icon: "🗑️",
    btnBg: "#b91c1c",
    desc: "Кнопка 1×1: списання товару (кг або грн)",
    roles: ["admin", "partner"]
  }
];

function getHomeWidgetDefById(widgetId) {
  return HOME_WIDGETS_CATALOG.find(w => w.id === widgetId) || null;
}

function resolveWidgetSizeForDevice(def, isMob) {
  if (!def) return "4x2";
  if (isMob && def.mobSize) return def.mobSize;
  if (!isMob && def.pcSize) return def.pcSize;
  return def.size || "4x2";
}

function triggerHomeOpWidgetAction(widgetId) {
  if (typeof homeEditMode !== "undefined" && homeEditMode) return;
  if (typeof openModal !== "function") return;

  const modalTypeById = {
    op_btn_kasa: "kasa",
    op_btn_expense: "exp",
    op_btn_move: "move",
    op_btn_buy: "buy",
    op_btn_salary: "salary",
    op_btn_transfer: "transfer",
    op_btn_advance: "advance",
    op_btn_withdraw: "withdraw",
    op_btn_specprice: "specprice",
    op_btn_writeoff: "writeoff"
  };

  const mType = modalTypeById[widgetId];
  if (mType) {
    openModal(mType);
  }
}

function fmtHomeIntNum(val) {
  const rounded = Math.round(+val || 0);
  const sign = rounded < 0 ? "-" : "";
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return sign + digits;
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
    if (startDateStr && j.op_date && j.op_date < startDateStr) return false;
    return true;
  });

  const draftsCount = (journal || []).filter(j => j.status === "draft").length;
  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const payOps = ["Опл. пост.", "Аванс під товар", "Оплата постачальнику"];
  const transferOps = ["Передача готівки", "Передача коштів"];
  const withdrawOps = ["Виведення коштів", "Виведення прибутку"];

  const activeOutletsList = (outlets || []).slice().sort((a, b) => a.id - b.id);
  const activeUsersList = (users || []).slice().sort((a, b) => a.id - b.id);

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
      shortName: o.short_name || o.name,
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

    const curPrice = typeof getOutletPrice === "function" ? (+getOutletPrice(t.name) || 0) : 0;
    const estKg = curPrice > 0 ? +(s / curPrice).toFixed(1) : 0;
    const markupPct = (Math.abs(b) > 0.004 && (s / b) > 0) ? (((s / b) - 1) * 100).toFixed(1) : "0.0";

    totalStockSell += s;
    totalStockBuy += b;

    stockRows.push({
      name: t.name,
      color: t.badge_color || "#2563eb",
      sell: +s.toFixed(0),
      buy: +b.toFixed(0),
      price: curPrice,
      estKg,
      markupPct
    });
  });

  const curYm = todayIso.slice(0, 7);
  let yestKasa = 0;
  let yestProfit = 0;
  let monthKasa = 0;
  let monthProfit = 0;

  if (typeof lastCalculatedDailyMap !== "undefined" && lastCalculatedDailyMap && Object.keys(lastCalculatedDailyMap).length > 0) {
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
    posted.forEach(j => {
      if (j.op_type === "Каса" || j.op_type === "Каса б/г") {
        const rev = (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        if (j.op_date === yesterdayIso) yestKasa += rev;
        if (j.op_date && j.op_date.startsWith(curYm)) monthKasa += rev;
      }
    });
  }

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
    yestKasa: +yestKasa.toFixed(0),
    yestProfit: +yestProfit.toFixed(0),
    monthKasa: +monthKasa.toFixed(0),
    monthProfit: +monthProfit.toFixed(0),
    totalSuppliersDebt: +totalSuppliersDebt.toFixed(0),
    totalSuppliersAdvance: +totalSuppliersAdvance.toFixed(0),
    totalUnpaidSalary: +totalUnpaidSalary.toFixed(0)
  };
}

function renderWidgetCashOutlets(m) {
  const rows = m.outletCashRows.length === 0
    ? `<div class="hw-sub-note">Точок немає</div>`
    : m.outletCashRows.map(r => `
        <div class="hw-mini-row">
          <div class="hw-row-left">
            <span class="hw-dot" style="background:${r.color};"></span>
            <span class="hw-mini-lbl">${r.shortName || r.name}</span>
          </div>
          <div class="hw-mini-val">${Math.round(r.amount)}</div>
        </div>`).join("");

  return `
    <div class="hw-top-part">
      <div class="hw-header hw-header-mini">
        <div class="hw-title">🏪 На точках</div>
      </div>
      <div class="hw-body">${rows}</div>
    </div>
    <div class="hw-footer-total hw-footer-mini">
      <span>Разом:</span>
      <span style="color:#15803d;">${fmtHomeMoney(m.totalOutletsCash, 0)}</span>
    </div>`;
}


function renderWidgetCashHolders(m) {
  // На руках: гроші у відповідальних + не забрані з точок. Вільні: мінус борги постачальникам та ЗП
  const onHand = m.totalHoldersCash + m.totalOutletsCash;
  const freeCash = onHand - m.totalSuppliersDebt - m.totalUnpaidSalary;
  const numHtml = (title, val, line) => `
    <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; min-width:0;${line ? " border-left:1px solid #e2e8f0;" : ""}">
      <div style="font-size:12px; font-weight:600; color:#64748b; white-space:nowrap;">${title}</div>
      <div class="hw-split-total-num" style="font-size:clamp(17px, 5.2vw, 24px); color:${Math.round(val) < 0 ? "#dc2626" : "#1d4ed8"};">${fmtHomeIntNum(val)}</div>
    </div>`;

  const usersHtml = m.userBalances.map(u => `
    <div class="hw-split-user-row">
      <div class="hw-split-user-left">
        <span class="hw-split-user-name">${u.name}</span>
      </div>
      <div class="hw-split-user-val" style="color:${Math.round(u.amount) < 0 ? "#dc2626" : "#0f172a"};">${fmtHomeIntNum(u.amount)}</div>
    </div>`).join("");

  const parity = (m.parityRows || []).filter(pr => Math.round(pr.diff) > 0)
    .map(pr => `${pr.name} +${fmtHomeIntNum(pr.diff)}`).join(", ");

  return `
    <div style="display:grid; grid-template-columns:4fr 6fr; width:100%; height:100%;">
      <div class="hw-split-left">${usersHtml}</div>
      <div style="display:flex; flex-direction:column; min-width:0;">
        <div style="flex:1; display:grid; grid-template-columns:1fr 1fr;">
          ${numHtml("На руках", onHand)}
          ${numHtml("Вільні", freeCash, true)}
        </div>
        ${parity ? `<div class="hw-split-parity">${parity}</div>` : ""}
      </div>
    </div>`;
}

// ===== Віджет «Заробіток по місяцях» =====
const PROFIT_MONTHS = ["Січень", "Лютий", "Березень", "Квітень", "Травень", "Червень", "Липень", "Серпень", "Вересень", "Жовтень", "Листопад", "Грудень"];
let profitCalcSource = null;
let profitCalcBusy = false;
let dayProfitAll = {};

// Перераховує звіт «По днях», коли з'явилися нові дані
function ensureProfitData() {
  if (profitCalcBusy || profitCalcSource === journal || typeof renderDailyReport !== "function") return;
  profitCalcBusy = true;
  const source = journal;
  setTimeout(async () => {
    try {
      // спершу з непроведеними (для «Кас за день»), потім звичайний звіт
      await renderDailyReport(true);
      dayProfitAll = Object.assign({}, lastCalculatedDailyMap);
      await renderDailyReport();
      profitCalcSource = source;
      renderDashboard();
    } catch (e) {
      console.error("Не вдалося порахувати заробіток:", e);
    }
    profitCalcBusy = false;
  }, 0);
}

function computeProfitStats() {
  const today = getTodayIsoLocal();
  const days = Object.values(typeof lastCalculatedDailyMap !== "undefined" && lastCalculatedDailyMap ? lastCalculatedDailyMap : {})
    // сьогоднішній день рахуємо тільки після внесення каси
    .filter(d => d && d.date && (d.date < today || (d.date === today && +d.kasa > 0)));

  const byMonth = {};
  days.forEach(d => {
    const ym = d.date.slice(0, 7);
    if (!byMonth[ym]) byMonth[ym] = { sum: 0, worked: 0 };
    byMonth[ym].sum += +d.profit || 0;
    if (+d.kasa > 0) byMonth[ym].worked++;
  });

  const year = +today.slice(0, 4);
  const month = +today.slice(5, 7);
  const ymOf = (y, m) => `${y}-${String(m).padStart(2, "0")}`;
  const cur = byMonth[ymOf(year, month)] || { sum: 0, worked: 0 };
  const prevMonth = month === 1 ? ymOf(year - 1, 12) : ymOf(year, month - 1);
  const forecast = cur.worked ? cur.sum / cur.worked * new Date(year, month, 0).getDate() : null;

  // Рік до року: однакові дати з 1 січня
  const md = today.slice(5);
  const yearSum = y => days
    .filter(d => d.date.startsWith(y + "-") && d.date.slice(5) <= md)
    .reduce((s, d) => s + (+d.profit || 0), 0);

  return {
    year, month, today, byMonth, cur, forecast,
    prev: byMonth[prevMonth], prevName: PROFIT_MONTHS[+prevMonth.slice(5) - 1],
    lastYear: byMonth[ymOf(year - 1, month)],
    yearNow: yearSum(year), yearBefore: yearSum(year - 1)
  };
}

function profitDeltaHtml(now, before) {
  if (now === null || !(before > 0)) return `<b style="color:#94a3b8;">—</b>`;
  const pct = Math.round((now - before) / before * 100);
  return `<b style="color:${pct < 0 ? "#dc2626" : "#15803d"};">${pct < 0 ? "▼" : "▲"} ${Math.abs(pct)}%</b>`;
}

function buildProfitTableHtml(p, months, full) {
  let years = Array.from(new Set(Object.keys(p.byMonth).map(k => k.slice(0, 4))))
    .filter(y => y >= "2023").sort();
  // На віджеті — поточний рік і два минулих
  if (!full) years = [p.year - 2, p.year - 1, p.year].map(String);
  const val = (y, m) => p.byMonth[`${y}-${String(m).padStart(2, "0")}`];
  const pad = full ? "6px 8px" : "0 3px";
  const line = full ? "#94a3b8" : "#e2e8f0";
  const cell = `padding:${pad}; text-align:right; white-space:nowrap; border-bottom:1px solid ${line}; font-size:14px; font-weight:700; color:#0f172a;`;
  // Перша колонка з місяцями закріплена під час гортання
  const label = `padding:${pad}; text-align:left; white-space:nowrap; border-bottom:1px solid ${line}; font-size:13px; font-weight:600; color:#0f172a; position:sticky; left:0; background:#cbd5e1; z-index:1;`;

  const head = `<tr><th style="${label}"></th>${years.map(y => `<th style="${cell} text-align:center; background:#cbd5e1;">${y}</th>`).join("")}</tr>`;
  const body = months.map(m => {
    // найкращий результат цього місяця серед років
    const best = Math.max(...years.map(y => val(y, m) ? val(y, m).sum : -Infinity));
    const cells = years.map(y => {
      const v = val(y, m);
      if (!v) return `<td style="${cell}"></td>`;
      const isCur = +y === p.year && m === p.month;
      return `<td style="${cell}${v.sum < 0 ? " color:#dc2626;" : ""}${v.sum === best ? " background:#dcfce7;" : ""}${isCur ? " color:#1d4ed8;" : ""}">${fmtHomeIntNum(v.sum)}</td>`;
    }).join("");
    return `<tr><td style="${label}">${PROFIT_MONTHS[m - 1]}</td>${cells}</tr>`;
  }).join("");

  const totals = full ? `<tr><td style="${label} font-weight:700;">Разом</td>${years.map(y => {
    const sum = Object.keys(p.byMonth).filter(k => k.startsWith(y + "-")).reduce((s, k) => s + p.byMonth[k].sum, 0);
    return `<td style="${cell} font-weight:800; background:#cbd5e1;">${fmtHomeIntNum(sum)}</td>`;
  }).join("")}</tr>` : "";

  return `<table style="width:100%; border-collapse:separate; border-spacing:0; line-height:1.25; font-variant-numeric:tabular-nums;">${head}${body}${totals}</table>`;
}

function renderWidgetProfitMonth() {
  ensureProfitData();
  const p = computeProfitStats();
  if (!Object.keys(p.byMonth).length) {
    return `<div style="display:flex; align-items:center; justify-content:center; width:100%; height:100%; color:#94a3b8;">⏳</div>`;
  }
  // Чотири місяці (поточний унизу), минулий та поточний рік
  const months = [3, 2, 1, 0].map(i => (p.month - 1 - i + 12) % 12 + 1);
  const years = [p.year - 1, p.year];
  const early = +p.today.slice(8) <= 5;
  const cell = "padding:7px 4px; text-align:right; white-space:nowrap; border-bottom:1px solid #e2e8f0; font-size:14px; font-weight:700; color:#0f172a;";
  const label = "padding:7px 4px; text-align:left; white-space:nowrap; border-bottom:1px solid #e2e8f0; font-size:13px; font-weight:600; color:#475569;";

  const rows = months.map(m => {
    const cells = years.map(y => {
      const v = p.byMonth[`${y}-${String(m).padStart(2, "0")}`];
      if (!v) return `<td style="${cell}"></td>`;
      const isCur = y === p.year && m === p.month;
      const extra = isCur ? ` font-size:19px; font-weight:800; color:${v.sum < 0 ? "#dc2626" : "#1d4ed8"};` : (v.sum < 0 ? " color:#dc2626;" : "");
      return `<td style="${cell}${extra}">${fmtHomeIntNum(v.sum)}</td>`;
    }).join("");
    return `<tr><td style="${label}">${PROFIT_MONTHS[m - 1]}</td>${cells}</tr>`;
  }).join("");

  const compare = (text, before) => `
    <div style="display:flex; justify-content:space-between; gap:8px; font-size:13px; font-weight:600; white-space:nowrap;">
      <span style="color:#64748b; overflow:hidden; text-overflow:ellipsis;">${text}</span>${profitDeltaHtml(p.forecast, before && before.sum)}
    </div>`;
  const forecastColor = early ? "#94a3b8" : (p.forecast < 0 ? "#dc2626" : "#1d4ed8");

  return `
    <div onclick="openProfitTableModal()" style="display:flex; flex-direction:column; justify-content:space-between; width:100%; height:100%; cursor:pointer; overflow:hidden; gap:6px;">
      <table style="width:100%; table-layout:fixed; border-collapse:collapse; font-variant-numeric:tabular-nums;">
        <tr><th style="${label}"></th>${years.map(y => `<th style="${cell} text-align:center; font-size:13px; color:#64748b;">${y}</th>`).join("")}</tr>
        ${rows}
      </table>
      <div style="flex:1; display:grid; grid-template-columns:2fr 1fr; align-items:center; align-content:center;">
        <div style="display:flex; flex-direction:column; gap:6px; padding-right:8px; border-right:1px solid #e2e8f0; min-width:0;">
          ${compare("минулий місяць", p.prev)}
          ${compare(`${PROFIT_MONTHS[p.month - 1].toLowerCase()} ${p.year - 1}`, p.lastYear)}
        </div>
        <div style="text-align:center; min-width:0;">
          <div style="font-size:12px; font-weight:600; color:#64748b;">Прогноз</div>
          <div class="hw-split-total-num" style="color:${forecastColor};">${p.forecast === null ? "—" : fmtHomeIntNum(p.forecast)}</div>
        </div>
      </div>
    </div>`;
}

function openProfitTableModal() {
  if (typeof homeEditMode !== "undefined" && homeEditMode) return;
  const p = computeProfitStats();
  if (!Object.keys(p.byMonth).length) { showAlertModal("Дані ще завантажуються, спробуйте за кілька секунд."); return; }

  openAppModal({
    title: "Заробіток по місяцях",
    bodyHtml: `
      <div style="overflow-x:auto;">${buildProfitTableHtml(p, PROFIT_MONTHS.map((_, i) => i + 1), true)}</div>
      <div style="margin-top:12px;"><button type="button" class="btn btn-gray" onclick="closeAppModal()">Закрити</button></div>`
  });
}

// ===== Віджет «Каси за день» (три останні дні) =====
let dayKasaSlides = [];
let dayKasaIdx = 2;
let dayKasaTimer = null;
let dayKasaStartX = null;

function buildDayKasaSlide(iso, label) {
  const sb = typeof getStartBalanceConfig === "function" ? getStartBalanceConfig() : null;
  const startDate = sb && sb.startDate ? String(sb.startDate).trim() : "";
  const fromArchive = !!startDate && iso < startDate;
  const list = (outlets || []).slice().sort((a, b) => a.id - b.id);
  let total = 0;

  const rows = list.map(o => {
    let sum = 0, bg = "transparent";
    if (fromArchive) {
      const r = (typeof archiveDailyCache !== "undefined" ? archiveDailyCache : [])
        .find(x => x.op_date === iso && x.outlet_name === o.name);
      sum = r ? (+r.amount_cash || 0) + (+r.amount_cashless || 0) : 0;
      if (sum) bg = "#dcfce7";
    } else {
      const ops = (journal || []).filter(j => j.status !== "deleted" && j.op_date === iso
        && j.outlet_from === o.name && (j.op_type === "Каса" || j.op_type === "Каса б/г"));
      sum = ops.reduce((s, j) => s + (+j.amount_cash || 0) + (+j.amount_cashless || 0), 0);
      // жовтий — є непроведені, зелений — все проведено
      if (ops.length) bg = ops.some(j => j.status === "draft") ? "#fef08a" : "#dcfce7";
    }
    total += sum;
    return `<div style="display:flex; justify-content:space-between; gap:6px; padding:1px 5px; border-radius:5px; background:${bg};">
      <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#475569; font-weight:600;">${o.name}</span><b>${fmtHomeIntNum(sum)}</b></div>`;
  }).join("");

  const rec = dayProfitAll[iso];
  const profit = rec ? +rec.profit || 0 : null;
  return `
    <div style="display:flex; flex-direction:column; justify-content:space-between; height:100%; font-size:13px; line-height:1.3;">
      <div style="text-align:center; font-size:11px; font-weight:700; color:#64748b;">${fmtDate(iso)} · ${label}</div>
      <div style="display:flex; flex-direction:column; gap:2px;">${rows}</div>
      <div style="border-top:1px solid #e2e8f0; padding:2px 5px 0;">
        <div style="display:flex; justify-content:space-between;"><b>Разом</b><b style="color:#1d4ed8;">${fmtHomeIntNum(total)}</b></div>
        <div style="display:flex; justify-content:space-between;"><span style="color:#475569; font-weight:600;">Заробіток</span><b style="color:${profit < 0 ? "#dc2626" : "#15803d"};">${profit === null ? "—" : fmtHomeIntNum(profit)}</b></div>
      </div>
    </div>`;
}

// dir: 1 — наступний день (виїжджає справа), -1 — попередній
function moveDayKasa(dir) {
  if (typeof homeEditMode !== "undefined" && homeEditMode) return;
  dayKasaIdx = (dayKasaIdx + dir + 3) % 3;
  document.querySelectorAll(".day-kasa-slide").forEach(el => {
    el.innerHTML = dayKasaSlides[dayKasaIdx];
    if (el.animate) el.animate([{ transform: `translateX(${dir * 100}%)` }, { transform: "translateX(0)" }], { duration: 350, easing: "ease-out" });
  });
}

function restartDayKasaTimer() {
  clearInterval(dayKasaTimer);
  dayKasaTimer = setInterval(() => {
    if (!document.hidden && document.querySelector(".day-kasa-slide")) moveDayKasa(1);
  }, 5000);
}

function dayKasaPointerUp(e) {
  if (dayKasaStartX === null) return;
  const dx = e.clientX - dayKasaStartX;
  dayKasaStartX = null;
  moveDayKasa(dx > 30 ? -1 : 1);
  restartDayKasaTimer();
}

function renderWidgetDayKasa() {
  ensureProfitData();
  const t = getTodayIsoLocal().split("-").map(Number);
  const labels = ["позавчора", "вчора", "сьогодні"];
  dayKasaSlides = [2, 1, 0].map((back, i) => {
    const d = new Date(Date.UTC(t[0], t[1] - 1, t[2] - back));
    return buildDayKasaSlide(d.toISOString().slice(0, 10), labels[i]);
  });
  restartDayKasaTimer();
  return `
    <div style="width:100%; height:100%; overflow:hidden; cursor:pointer; touch-action:pan-y; user-select:none; -webkit-user-select:none;"
      onpointerdown="dayKasaStartX = event.clientX" onpointerup="dayKasaPointerUp(event)" onpointercancel="dayKasaStartX = null">
      <div class="day-kasa-slide" style="height:100%;">${dayKasaSlides[dayKasaIdx]}</div>
    </div>`;
}

// ===== Віджет «Борги»: ЗП зверху, постачальники знизу =====
function openReportTab(tabId) {
  if (typeof homeEditMode !== "undefined" && homeEditMode) return;
  const btn = document.querySelector(`.nav button[onclick*="${tabId}"]`);
  if (btn) btn.click();
}

function renderWidgetDebtsSummary() {
  // ті самі підсумки, що й у рядках «Разом» звітів
  const zp = (sellers || []).reduce((s, x) => s + buildSellerSalaryReport(x).balance, 0);
  const sup = (suppliers || []).map(x => buildSupplierDebtReport(x).balance)
    .filter(b => Math.round(b) !== 0).reduce((s, b) => s + b, 0);
  const block = (title, val, tab, line) => `
    <div onclick="openReportTab('${tab}')" style="flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; cursor:pointer;${line ? " border-top:1px solid #e2e8f0;" : ""}">
      <div style="font-size:13px; font-weight:600; color:#475569;">${title}</div>
      <div class="hw-split-total-num" style="color:${Math.round(val) > 0 ? "#dc2626" : (Math.round(val) < 0 ? "#16a34a" : "#0f172a")};">${fmtHomeIntNum(val)}</div>
    </div>`;
  return `<div style="display:flex; flex-direction:column; width:100%; height:100%;">
    ${block("Борги по ЗП", zp, "tabSalary")}
    ${block("Борги постачальникам", sup, "tabDebts", true)}
  </div>`;
}

function renderWidgetStock(m, isAdmin) {
  const rows = m.stockRows.length === 0
    ? `<div class="hw-sub-note">Активних торгових точок немає</div>`
    : m.stockRows.map(t => {
        const subLine = isAdmin
          ? `Зак.: ${fmtHomeMoney(t.buy, 0)} • Націнка: ${t.markupPct}% • ~${t.estKg} кг`
          : `Ціна: ${t.price} грн/кг • Орієнтовно ~${t.estKg} кг`;
        const valColor = t.sell < 0 ? "#dc2626" : "#0f172a";
        return `
          <div style="padding:2px 0; border-bottom:1px solid #f8fafc;">
            <div class="hw-row">
              <div class="hw-row-left">
                <span class="hw-dot" style="background:${t.color};"></span>
                <b>${t.name}</b>
              </div>
              <div class="hw-row-val" style="color:${valColor};">${fmtHomeMoney(t.sell, 0)}</div>
            </div>
            <div class="hw-sub-note" style="padding-left:14px;">${subLine}</div>
          </div>`;
      }).join("");

  const totSellColor = m.totalStockSell < 0 ? "#dc2626" : "#0f172a";
  const footerSub = isAdmin
    ? `<div class="hw-sub-note" style="margin-top:1px;">У закупівлі: <b>${fmtHomeMoney(m.totalStockBuy, 0)}</b></div>`
    : "";

  return `
    <div class="hw-top-part">
      <div class="hw-header">
        <div class="hw-title">🍬 Товарні залишки на точках</div>
        <span class="hw-badge">Прод. ціни</span>
      </div>
      <div class="hw-body">${rows}</div>
    </div>
    <div style="margin-top:6px; padding-top:6px; border-top:1px dashed #cbd5e1;">
      <div style="display:flex; justify-content:space-between; align-items:center; font-size:13.5px; font-weight:700;">
        <span>Всього товару:</span>
        <span style="color:${totSellColor};">${fmtHomeMoney(m.totalStockSell, 0)}</span>
      </div>
      ${footerSub}
    </div>`;
}

function renderWidgetPulse(m, isAdmin) {
  const yestDateDisp = typeof fmtDate === "function" ? fmtDate(m.yesterdayIso) : m.yesterdayIso;
  const yProfColor = m.yestProfit < 0 ? "#dc2626" : "#16a34a";
  const mProfColor = m.monthProfit < 0 ? "#dc2626" : "#16a34a";

  const adminProfitBlock = isAdmin
    ? `
      <div class="hw-row" style="margin-top:3px; padding-top:5px; border-top:1px solid #f1f5f9;">
        <span>Заробіток за вчора:</span>
        <span class="hw-row-val" style="color:${yProfColor};">${fmtHomeMoney(m.yestProfit, 0)}</span>
      </div>
      <div class="hw-row">
        <span>Заробіток з початку місяця:</span>
        <span class="hw-row-val" style="color:${mProfColor};">${fmtHomeMoney(m.monthProfit, 0)}</span>
      </div>`
    : "";

  return `
    <div class="hw-top-part">
      <div class="hw-header">
        <div class="hw-title">📈 Пульс роботи: Вчора та Місяць</div>
        <span class="hw-badge">${yestDateDisp}</span>
      </div>
      <div class="hw-body hw-clickable-block" onclick="showTab('tabDaily')" title="Відкрити звіт «По днях»">
        <div class="hw-row">
          <span>Каса за вчора (${yestDateDisp}):</span>
          <span class="hw-row-val" style="font-size:14.5px; color:#1d4ed8;">${fmtHomeMoney(m.yestKasa, 0)}</span>
        </div>
        <div class="hw-row">
          <span>Каса з початку місяця:</span>
          <span class="hw-row-val" style="font-size:14.5px; color:#0f172a;">${fmtHomeMoney(m.monthKasa, 0)}</span>
        </div>
        ${adminProfitBlock}
      </div>
    </div>
    <div class="hw-footer-total" style="font-size:12.5px; color:#2563eb; cursor:pointer;" onclick="showTab('tabDaily')">
      <span>Детальний звіт «По днях»</span>
      <span>Відкрити →</span>
    </div>`;
}

function renderWidgetControl(m) {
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
    <div class="hw-top-part">
      <div class="hw-header">
        <div class="hw-title">🔔 Контроль кас та непроведених</div>
        <span class="hw-badge">Перевірка</span>
      </div>
      <div class="hw-body">
        <div class="hw-row hw-clickable-block" style="background:#f8fafc; border:1px solid #e2e8f0;" onclick="openMobileDrafts()" title="Переглянути непроведені документи">
          <span><b>Непроведені («жовті»):</b></span>
          <div>${draftBadge}</div>
        </div>
        <div style="font-size:11.5px; font-weight:600; color:#64748b; margin-top:2px;">Остання здана каса по точках:</div>
        ${kasaRows}
      </div>
    </div>`;
}

function renderWidgetOpBtn1x1(def) {
  const bg = def.btnBg || "#2563eb";
  return `
    <div class="hw-op-btn-inner" style="background:${bg};" onclick="triggerHomeOpWidgetAction('${def.id}')">
      <div class="hw-op-btn-icon">${def.icon}</div>
      <div class="hw-op-btn-label">${def.title}</div>
    </div>`;
}

function buildSingleWidgetInnerHtml(widgetId, m) {
  // Усі віджети показують однакові дані адмінам і партнерам
  const isAdmin = true;
  const curName = curUser ? curUser.display_name : "";

  const def = getHomeWidgetDefById(widgetId);
  if (def && def.size === "1x1") {
    return renderWidgetOpBtn1x1(def);
  }

  if (widgetId === "widget_cash_outlets") return renderWidgetCashOutlets(m);
  if (widgetId === "widget_cash_holders") return renderWidgetCashHolders(m);
  if (widgetId === "widget_profit_month") return renderWidgetProfitMonth();
  if (widgetId === "widget_day_kasa") return renderWidgetDayKasa();
  if (widgetId === "widget_stock") return renderWidgetStock(m, isAdmin);
  if (widgetId === "widget_pulse") return renderWidgetPulse(m, isAdmin);
  if (widgetId === "widget_control") return renderWidgetControl(m);
  if (widgetId === "widget_debts_summary") return renderWidgetDebtsSummary();
  return "";
}
