let dailyViewState = {
  dateFrom: "",
  dateTo: "",
  initializedDates: false,
  sortOrder: "",
  expandedDates: {}
};

const DAILY_COLS_DEF = [
  { key: "markup", title: "Націнка,<br>%", label: "Націнка, %" },
  { key: "kasa", title: "Каса", label: "Каса" },
  { key: "zp", title: "ЗП,<br>грн", label: "ЗП, грн" },
  { key: "expenses", title: "Витрати,<br>грн", label: "Витрати, грн" },
  { key: "profit", title: "Заробіток<br>за день", label: "Заробіток за день" },
  { key: "stock", title: "Залишок в<br>прод. цінах", label: "Залишок в прод. цінах" },
  { key: "wallets", title: "Гроші в<br>гаманцях", label: "Гроші в гаманцях" },
  { key: "totalAssets", title: "Залишок +<br>гроші в гаманцях", label: "Залишок + гроші в гаманцях" }
];

function getDailyVisibleCols() {
  try {
    const saved = JSON.parse(localStorage.getItem("candy_daily_cols"));
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch (e) {}
  return DAILY_COLS_DEF.map(c => c.key);
}

function toggleDailyCol(key, checked) {
  let cols = getDailyVisibleCols();
  if (checked && !cols.includes(key)) cols.push(key);
  if (!checked && cols.length > 1) cols = cols.filter(c => c !== key);
  localStorage.setItem("candy_daily_cols", JSON.stringify(cols));
  renderDailyReport();
}

function selectAllDailyCols() {
  localStorage.setItem("candy_daily_cols", JSON.stringify(DAILY_COLS_DEF.map(c => c.key)));
  renderDailyReport();
}

function openDailySettingsModal() {
  const visCols = getDailyVisibleCols();
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const shortEnabled = typeof shouldUseMobileShort === "function" ? shouldUseMobileShort("daily", true) : true;

  const colsHtml = DAILY_COLS_DEF.map(c => `
    <label style="display:flex; align-items:center; gap:8px; padding:5px 4px; cursor:pointer; font-size:14px;">
      <input type="checkbox" class="daily-col-cb" value="${c.key}" ${visCols.includes(c.key) ? "checked" : ""} onchange="toggleDailyCol('${c.key}', this.checked); syncDailyColsMasterCb();">
      <span>${c.label}</span>
    </label>`).join("");

  const allChecked = DAILY_COLS_DEF.every(c => visCols.includes(c.key));

  const mobShortSection = isMob ? `
    <div style="margin-bottom:12px; padding:8px 10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px;">
      <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:14px; font-weight:600; color:#1e293b;">
        <input type="checkbox" ${shortEnabled ? "checked" : ""} onchange="if(typeof setUserMobileShort==='function') setUserMobileShort('daily', this.checked); renderDailyReport();">
        <span>Скорочувати назви точок на телефоні</span>
      </label>
    </div>` : "";

  openAppModal({
    title: "Налаштування таблиці «По днях»",
    bodyHtml: `
      ${mobShortSection}
      <div style="font-size:13px; font-weight:700; color:#475569; margin-bottom:6px;">Видимі стовпці:</div>
      <div style="border:1px solid #cbd5e1; border-radius:6px; padding:6px 8px; max-height:280px; overflow-y:auto;">
        <label style="display:flex; align-items:center; gap:8px; padding:4px; cursor:pointer; font-size:14px; font-weight:700;">
          <input type="checkbox" id="dailyAllColsCb" ${allChecked ? "checked" : ""} onchange="if(this.checked){selectAllDailyCols(); document.querySelectorAll('.daily-col-cb').forEach(cb=>cb.checked=true);}">
          <span>Показати усі стовпці</span>
        </label>
        <hr style="margin:6px 0; border:none; border-top:1px solid #cbd5e1;">
        ${colsHtml}
      </div>`,
    buttons: [
      { text: "Готово", type: "green", primary: true, onClick: closeAppModal }
    ]
  });
}

function syncDailyColsMasterCb() {
  const cbs = Array.from(document.querySelectorAll(".daily-col-cb"));
  const master = document.getElementById("dailyAllColsCb");
  if (master) master.checked = cbs.length > 0 && cbs.every(cb => cb.checked);
}

function toggleDailySortOrder() {
  const cur = dailyViewState.sortOrder || (typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc");
  dailyViewState.sortOrder = cur === "desc" ? "asc" : "desc";
  renderDailyReport();
}

function resetDailyDateFilter() {
  dailyViewState.dateFrom = "";
  dailyViewState.dateTo = "";
  dailyViewState.initializedDates = true;
  renderDailyReport();
}

function toggleDailyExpand(dateStr) {
  if (!dateStr) return;
  dailyViewState.expandedDates[dateStr] = !dailyViewState.expandedDates[dateStr];
  renderDailyReport();
}

function formatDailyInt(val) {
  if (val === null || val === undefined || isNaN(val)) return "0";
  const rounded = Math.round(+val);
  const sign = rounded < 0 ? "-" : "";
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return sign + digits;
}

function daysInMonthIso(ym) {
  const parts = ym.split("-");
  if (parts.length < 2) return 30;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  return new Date(y, m, 0).getDate();
}

function prevMonthIso(ym, offset) {
  const parts = ym.split("-");
  let y = parseInt(parts[0], 10);
  let m = parseInt(parts[1], 10) - offset;
  while (m <= 0) {
    m += 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, "0")}`;
}

let lastCalculatedDaysMap = {};

function openDailyOutletDetailsModal(dateStr, ttName) {
  const dayObj = lastCalculatedDaysMap[dateStr];
  if (!dayObj) return;
  const tt = dayObj.perOutlet.find(x => x.name === ttName);
  if (!tt) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const rowSt = "display:flex; justify-content:space-between; gap:12px; padding:6px 0; border-bottom:1px solid #e2e8f0; font-size:14px;";
  const profColor = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");

  const expListHtml = tt.expDetails && tt.expDetails.length > 0
    ? tt.expDetails.map(e => `<div style="display:flex; justify-content:space-between; font-size:13px; color:#475569; padding:3px 0 3px 10px;"><span>• ${e.label}</span><span>${formatDailyInt(e.amount)} грн</span></div>`).join("")
    : `<div style="font-size:13px; color:#94a3b8; padding-left:10px;">Немає витрат</div>`;

  const moveLines = [];
  if (tt.buySell > 0) moveLines.push(`Закупівля: +${formatDailyInt(tt.buySell)} грн`);
  if (tt.moveInSell > 0) moveLines.push(`Переміщення (прихід): +${formatDailyInt(tt.moveInSell)} грн`);
  if (tt.moveOutSell > 0) moveLines.push(`Переміщення (розхід): -${formatDailyInt(tt.moveOutSell)} грн`);
  if (tt.specCount > 0) moveLines.push(`Спецціна (${tt.specCount} оп.): отримано ${formatDailyInt(tt.specCash)} грн (роздріб ${formatDailyInt(tt.specRetail)} грн)`);
  if (tt.writeoffSell > 0) moveLines.push(`Списання: -${formatDailyInt(tt.writeoffSell)} грн (собівартість ${formatDailyInt(tt.writeoffLoss)} грн)`);

  const moveHtml = moveLines.length > 0
    ? moveLines.map(l => `<div style="font-size:13px; color:#334155; padding:2px 0 2px 10px;">• ${l}</div>`).join("")
    : `<div style="font-size:13px; color:#94a3b8; padding-left:10px;">Руху товару не було</div>`;

  openAppModal({
    title: `${tt.name} — ${fmtDate(dateStr)}`,
    maxWidth: isMob ? "420px" : "460px",
    bodyHtml: `
      <div style="${rowSt}"><span>Націнка точки (від закупівлі):</span><b>${tt.hasStock ? String(tt.markupPct).replace(".", ",") + "%" : "0%"}</b></div>
      <div style="${rowSt}"><span>Каса за день (всього):</span><b>${formatDailyInt(tt.kasa)} грн</b></div>
      <div style="font-size:12px; color:#64748b; padding:3px 0 6px 10px; border-bottom:1px solid #e2e8f0;">
        Готівка: ${formatDailyInt(tt.kasaCash)} грн | Безготівка: ${formatDailyInt(tt.kasaCashless)} грн
      </div>
      <div style="${rowSt}"><span>Валовий дохід із продажів:</span><b style="color:#16a34a;">+${formatDailyInt(tt.grossIncome)} грн</b></div>
      <div style="padding:6px 0; border-bottom:1px solid #e2e8f0;">
        <div style="font-size:14px; font-weight:600; color:#334155; margin-bottom:4px;">Рух товару за день:</div>
        ${moveHtml}
      </div>
      <div style="${rowSt}"><span>ЗП продавця:</span><b style="color:#dc2626;">-${formatDailyInt(tt.zp)} грн</b></div>
      <div style="padding:6px 0; border-bottom:1px solid #e2e8f0;">
        <div style="display:flex; justify-content:space-between; font-size:14px; margin-bottom:4px;">
          <span>Витрати точки (разом):</span><b style="color:#dc2626;">-${formatDailyInt(tt.expenses)} грн</b>
        </div>
        ${expListHtml}
      </div>
      <div style="${rowSt}"><span>Залишок товару на кінець дня:</span><b>${formatDailyInt(tt.stockSellEnd)} грн</b></div>
      <div style="display:flex; justify-content:space-between; padding-top:10px; font-size:16px; font-weight:700;">
        <span>Чистий заробіток точки:</span>
        <span style="color:${profColor};">${formatDailyInt(tt.profit)} грн</span>
      </div>`,
    buttons: [
      { text: "Закрити", type: "gray", primary: true, onClick: closeAppModal }
    ]
  });
}

function renderDailyReport() {
  const container = document.getElementById("tabDaily");
  if (!container) return;

  if (!dailyViewState.initializedDates) {
    dailyViewState.initializedDates = true;
    if (typeof getUserDefaultDateRange === "function") {
      const defRange = getUserDefaultDateRange();
      dailyViewState.dateFrom = defRange.dateFrom || "";
      dailyViewState.dateTo = defRange.dateTo || "";
    }
  }

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const useShortMob = typeof shouldUseMobileShort === "function" ? shouldUseMobileShort("daily", true) : isMob;
  const sortOrder = dailyViewState.sortOrder || (typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc");
  const visibleCols = getDailyVisibleCols();

  const posted = (journal || []).filter(j => j.status === "posted");
  const startCfg = typeof getStartBalanceConfig === "function" ? getStartBalanceConfig() : null;
  const expCatsList = (typeof fullExpensesCache !== "undefined" && Array.isArray(fullExpensesCache)) ? fullExpensesCache : [];

  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const payOps = ["Аванс під товар", "Оплата постачальнику", "Опл. пост."];
  const moveOps = ["Переміщення", "Переміщення (грн)"];
  const transferOps = ["Передача готівки", "Передача коштів"];
  const withdrawOps = ["Виведення коштів", "Виведення прибутку"];

  const activeOutletsList = (outlets || []).slice().sort((a, b) => a.id - b.id);
  const activeUsersList = (users || []).slice().sort((a, b) => a.id - b.id);
  const outletsCount = Math.max(1, activeOutletsList.length);

  const ttStock = {};
  activeOutletsList.forEach(o => {
    const stInit = (startCfg && startCfg.outlets && startCfg.outlets[o.name]) ? startCfg.outlets[o.name] : null;
    ttStock[o.name] = {
      sell: stInit ? (+stInit.sell || 0) : 0,
      buy: stInit ? (+stInit.buy || 0) : 0
    };
  });

  const userCash = {};
  activeUsersList.forEach(u => {
    const wInit = (startCfg && startCfg.wallets && startCfg.wallets[u.display_name] !== undefined) ? +startCfg.wallets[u.display_name] : 0;
    userCash[u.display_name] = wInit || 0;
  });

  const catModeMap = {};
  expCatsList.forEach(c => {
    if (c.name) catModeMap[c.name.trim().toLowerCase()] = c.calc_mode || "single";
  });

  function getExpCalcMode(j) {
    const cat = (j.expense_category || "").trim().toLowerCase();
    if (cat && catModeMap[cat]) return catModeMap[cat];
    const comm = (j.comment || "").trim();
    const left = comm.includes(" // ") ? comm.split(" // ")[0].trim().toLowerCase() : comm.toLowerCase();
    if (left && catModeMap[left]) return catModeMap[left];
    return "single";
  }

  // Збираємо фактичні місячні витрати для статей із режимами avg3 / last1
  const monthlyFactMap = {}; // key: `${catKey}__${targetKey}__${ym}` -> sum
  posted.forEach(j => {
    if (j.op_type !== "Витрата" || !j.op_date) return;
    const mode = getExpCalcMode(j);
    if (mode === "single") return;
    const catLabel = (j.expense_category || (j.comment || "").split(" // ")[0] || "Витрата").trim();
    const catKey = catLabel.toLowerCase();
    const trg = (j.outlet_from && activeOutletsList.some(o => o.name === j.outlet_from)) ? j.outlet_from : "Загальні";
    const ym = j.op_date.slice(0, 7);
    const k = `${catKey}__${trg}__${ym}`;
    monthlyFactMap[k] = (monthlyFactMap[k] || 0) + (+j.amount_cash || 0);
  });

  const todayIso = new Date().toISOString().slice(0, 10);
  const currentYm = todayIso.slice(0, 7);

  function getMonthlyExpAmountForMonth(catLabel, trg, ym) {
    const catKey = catLabel.toLowerCase();
    const mode = catModeMap[catKey] || "single";
    const exactFact = monthlyFactMap[`${catKey}__${trg}__${ym}`] || 0;

    // Якщо місяць уже закритий (менший за поточний) — беремо факт цього місяця
    if (ym < currentYm) {
      if (exactFact > 0) return exactFact;
    }

    const startAvg = (startCfg && startCfg.monthlyExpenses && startCfg.monthlyExpenses[catLabel] !== undefined)
      ? (+startCfg.monthlyExpenses[catLabel] || 0)
      : 0;
    const startPerTarget = trg === "Загальні" ? startAvg : 0;

    if (mode === "last1") {
      for (let off = 1; off <= 6; off++) {
        const pYm = prevMonthIso(ym, off);
        const val = monthlyFactMap[`${catKey}__${trg}__${pYm}`];
        if (val !== undefined && val > 0) return val;
      }
      if (exactFact > 0) return exactFact;
      return startPerTarget;
    }

    // Режим avg3: середнє за останні 3 завершені місяці з підстановкою стартової бази
    const vals = [];
    for (let off = 1; off <= 3; off++) {
      const pYm = prevMonthIso(ym, off);
      const val = monthlyFactMap[`${catKey}__${trg}__${pYm}`];
      if (val !== undefined && val > 0) vals.push(val);
      else if (startPerTarget > 0) vals.push(startPerTarget);
    }
    if (vals.length > 0) {
      return vals.reduce((a, b) => a + b, 0) / vals.length;
    }
    if (exactFact > 0) return exactFact;
    return startPerTarget;
  }

  // Перелік усіх регулярних статей (із довідника + стартових залишків)
  const recurringCatsSet = new Set();
  expCatsList.forEach(c => {
    if (c.is_active !== false && (c.calc_mode === "avg3" || c.calc_mode === "last1")) {
      recurringCatsSet.add(c.name.trim());
    }
  });
  if (startCfg && startCfg.monthlyExpenses) {
    Object.keys(startCfg.monthlyExpenses).forEach(k => {
      if (+startCfg.monthlyExpenses[k] > 0) recurringCatsSet.add(k.trim());
    });
  }

  const allDatesSet = new Set();
  posted.forEach(j => {
    if (j.op_date) allDatesSet.add(j.op_date);
  });

  const sortedDatesAsc = Array.from(allDatesSet).sort((a, b) => a.localeCompare(b));
  const dayRowsData = [];
  lastCalculatedDaysMap = {};

  sortedDatesAsc.forEach(dStr => {
    const dayOps = posted.filter(j => j.op_date === dStr);
    const ym = dStr.slice(0, 7);
    const dInMonth = daysInMonthIso(ym);

    const perOutlet = {};
    activeOutletsList.forEach(o => {
      perOutlet[o.name] = {
        name: o.name,
        hasStock: false,
        markupPct: 0,
        kasa: 0,
        kasaCash: 0,
        kasaCashless: 0,
        zp: 0,
        expenses: 0,
        expDetails: [],
        buySell: 0,
        moveInSell: 0,
        moveOutSell: 0,
        specCount: 0,
        specCash: 0,
        specRetail: 0,
        specDiff: 0,
        writeoffSell: 0,
        writeoffLoss: 0,
        grossIncome: 0,
        profit: 0,
        stockSellEnd: 0
      };
    });

    // 1. Оновлюємо залишки товару від закупівель та переміщень
    dayOps.forEach(j => {
      const op = j.op_type || "";
      if ([...buyOps, "Стартовий залишок товару"].includes(op) && j.outlet_to && ttStock[j.outlet_to]) {
        ttStock[j.outlet_to].sell += (+j.amount_sell || 0);
        ttStock[j.outlet_to].buy += (+j.amount_buy || 0);
        if (perOutlet[j.outlet_to]) perOutlet[j.outlet_to].buySell += (+j.amount_sell || 0);
      }
      if (moveOps.includes(op)) {
        if (j.outlet_from && ttStock[j.outlet_from]) {
          ttStock[j.outlet_from].sell -= (+j.amount_sell || 0);
          ttStock[j.outlet_from].buy -= (+j.amount_buy || 0);
          if (perOutlet[j.outlet_from]) perOutlet[j.outlet_from].moveOutSell += (+j.amount_sell || 0);
        }
        if (j.outlet_to && ttStock[j.outlet_to]) {
          const sTo = (+j.amount_sell_to || +j.amount_sell || 0);
          ttStock[j.outlet_to].sell += sTo;
          ttStock[j.outlet_to].buy += (+j.amount_buy || 0);
          if (perOutlet[j.outlet_to]) perOutlet[j.outlet_to].moveInSell += sTo;
        }
      }
    });

    // 2. Поточна середньозважена націнка кожної точки на цей день (0%, якщо товару на точці не було)
    const ttMarkupCoef = {};
    activeOutletsList.forEach(o => {
      const st = ttStock[o.name];
      if (st && st.buy > 0.01 && st.sell > 0.01) {
        const coef = st.sell / st.buy;
        ttMarkupCoef[o.name] = coef;
        perOutlet[o.name].hasStock = true;
        perOutlet[o.name].markupPct = +((coef - 1) * 100).toFixed(1);
      } else {
        ttMarkupCoef[o.name] = 1;
        perOutlet[o.name].hasStock = false;
        perOutlet[o.name].markupPct = 0;
      }
    });

    let generalSingleExpenses = 0;
    const shiftsMap = new Map();
    let specSeparateCash = 0;

    // 3. Обробляємо продажі, разові витрати, спецціни та списання
    dayOps.forEach(j => {
      const op = j.op_type || "";
      const ttFrom = j.outlet_from || "";

      if (op === "Каса" || op === "Каса б/г") {
        const cCash = +j.amount_cash || 0;
        const cLess = +j.amount_cashless || 0;
        const rev = cCash + cLess;
        if (ttFrom && perOutlet[ttFrom]) {
          perOutlet[ttFrom].kasa += rev;
          perOutlet[ttFrom].kasaCash += cCash;
          perOutlet[ttFrom].kasaCashless += cLess;
        }
        if (ttFrom && ttStock[ttFrom]) {
          const coef = ttMarkupCoef[ttFrom] || 1;
          ttStock[ttFrom].sell -= rev;
          ttStock[ttFrom].buy -= (coef > 0 ? rev / coef : 0);
        }
        if (j.seller && ttFrom) {
          const sKey = `${ttFrom}__${j.seller}`;
          if (!shiftsMap.has(sKey)) {
            shiftsMap.set(sKey, { tt: ttFrom, seller: j.seller, rev: 0, storedZp: 0 });
          }
          const sh = shiftsMap.get(sKey);
          sh.rev += rev;
          sh.storedZp += (+j.salary_accrued || 0);
        }
      } else if (op === "Витрата") {
        const mode = getExpCalcMode(j);
        if (mode === "single") {
          const expAmt = +j.amount_cash || 0;
          const expLbl = j.expense_category || j.comment || "Витрата";
          if (ttFrom && perOutlet[ttFrom]) {
            perOutlet[ttFrom].expenses += expAmt;
            perOutlet[ttFrom].expDetails.push({ label: expLbl, amount: expAmt });
          } else {
            generalSingleExpenses += expAmt;
          }
        }
      } else if (op === "Спецціна") {
        const cashGot = (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        const retailVal = +j.amount_sell || 0;
        const coef = (ttFrom && ttMarkupCoef[ttFrom]) ? ttMarkupCoef[ttFrom] : 1;
        const buyVal = coef > 0 ? (retailVal / coef) : (+j.amount_buy || 0);
        const isInKasa = String(j.comment || "").includes("[В касі]");

        if (ttFrom && perOutlet[ttFrom]) {
          perOutlet[ttFrom].specCount += 1;
          perOutlet[ttFrom].specCash += cashGot;
          perOutlet[ttFrom].specRetail += retailVal;
          if (!isInKasa) {
            perOutlet[ttFrom].kasa += cashGot;
            perOutlet[ttFrom].kasaCash += cashGot;
            perOutlet[ttFrom].specDiff += (cashGot - buyVal);
            specSeparateCash += cashGot;
          }
        }
        if (ttFrom && ttStock[ttFrom]) {
          ttStock[ttFrom].sell -= retailVal;
          ttStock[ttFrom].buy -= buyVal;
        }
      } else if (op === "Списання" || op === "Списання (грн)" || op === "Взяв додому") {
        const retailVal = +j.amount_sell || 0;
        const coef = (ttFrom && ttMarkupCoef[ttFrom]) ? ttMarkupCoef[ttFrom] : 1;
        const buyVal = coef > 0 ? (retailVal / coef) : (+j.amount_buy || 0);
        if (ttFrom && perOutlet[ttFrom]) {
          perOutlet[ttFrom].writeoffSell += retailVal;
          perOutlet[ttFrom].writeoffLoss += buyVal;
        }
        if (ttFrom && ttStock[ttFrom]) {
          ttStock[ttFrom].sell -= retailVal;
          ttStock[ttFrom].buy -= buyVal;
        }
      }
    });

    // 4. Щомісячні регулярні витрати (розподіляються на кожен день місяця)
    recurringCatsSet.forEach(catLabel => {
      // По конкретних точках
      activeOutletsList.forEach(o => {
        const mSum = getMonthlyExpAmountForMonth(catLabel, o.name, ym);
        if (mSum > 0) {
          const dailyPart = mSum / dInMonth;
          perOutlet[o.name].expenses += dailyPart;
          perOutlet[o.name].expDetails.push({ label: `${catLabel} (міс. норма)`, amount: dailyPart });
        }
      });
      // Загальні щомісячні витрати — ділимо порівну між усіма активними точками
      const genMonthSum = getMonthlyExpAmountForMonth(catLabel, "Загальні", ym);
      if (genMonthSum > 0) {
        const dailyPerTt = (genMonthSum / outletsCount) / dInMonth;
        activeOutletsList.forEach(o => {
          perOutlet[o.name].expenses += dailyPerTt;
          perOutlet[o.name].expDetails.push({ label: `${catLabel} (заг. частка)`, amount: dailyPerTt });
        });
      }
    });

    // 5. Нарахування ЗП за зміни
    shiftsMap.forEach(sh => {
      if (!perOutlet[sh.tt]) return;
      let zpVal = sh.storedZp;
      if (zpVal <= 0 && typeof allSellers !== "undefined" && typeof getSellerRateOnDate === "function" && typeof calcShiftSalaryFromRate === "function") {
        const sObj = allSellers.find(s => s.name === sh.seller);
        if (sObj) {
          const rObj = getSellerRateOnDate(sObj.id, dStr);
          zpVal = calcShiftSalaryFromRate(rObj, sh.rev);
        }
      }
      perOutlet[sh.tt].zp += zpVal;
    });

    // 6. Оновлюємо гроші в гаманцях партнерів
    dayOps.forEach(j => {
      const op = j.op_type || "";
      const p = j.responsible || "";
      if (p && userCash.hasOwnProperty(p)) {
        if (["Каса", "Каса б/г", "Повернення боргу", "Стартовий залишок грошей"].includes(op)) {
          userCash[p] += (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        }
        if (op === "Спецціна" && !String(j.comment || "").includes("[В касі]")) {
          userCash[p] += (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        }
        if (["Витрата", "Виплата ЗП", ...withdrawOps, ...payOps].includes(op)) {
          userCash[p] -= (+j.amount_cash || 0);
        }
        if (buyOps.includes(op) && p !== "Борг" && p !== "Аванс") {
          userCash[p] -= (+j.amount_buy || 0);
        }
        if (transferOps.includes(op)) {
          userCash[p] -= (+j.amount_cash || 0);
        }
      }
      if (transferOps.includes(op) && j.outlet_to && userCash.hasOwnProperty(j.outlet_to)) {
        userCash[j.outlet_to] += (+j.amount_cash || 0);
      }
    });

    // 7. Підсумки дня по точках і загалом
    let totalKasa = 0;
    let totalZp = 0;
    let totalExp = generalSingleExpenses;
    let totalProfit = 0;
    let totalStockSell = 0;
    let totalStockBuy = 0;

    activeOutletsList.forEach(o => {
      const item = perOutlet[o.name];
      const coef = ttMarkupCoef[o.name] || 1;
      const regularKasa = Math.max(0, item.kasa - item.specCash);
      const grossRegular = coef > 1 ? (regularKasa - (regularKasa / coef)) : 0;

      item.grossIncome = grossRegular + item.specDiff;
      item.profit = item.grossIncome - item.zp - item.expenses - item.writeoffLoss;
      item.stockSellEnd = Math.max(0, ttStock[o.name].sell);

      totalKasa += item.kasa;
      totalZp += item.zp;
      totalExp += item.expenses;
      totalProfit += item.profit;

      totalStockSell += Math.max(0, ttStock[o.name].sell);
      totalStockBuy += Math.max(0, ttStock[o.name].buy);
    });

    totalProfit -= generalSingleExpenses;

    const avgMarkupPct = totalStockBuy > 0.01 && totalStockSell > 0.01
      ? +(((totalStockSell / totalStockBuy) - 1) * 100).toFixed(1)
      : 0;

    let totalWalletsEnd = 0;
    Object.values(userCash).forEach(v => { totalWalletsEnd += v; });

    const dayRecord = {
      date: dStr,
      markupPct: avgMarkupPct,
      kasa: totalKasa,
      zp: totalZp,
      expenses: totalExp,
      generalSingleExpenses,
      profit: totalProfit,
      stockSellEnd: totalStockSell,
      walletsEnd: totalWalletsEnd,
      totalAssetsEnd: totalStockSell + totalWalletsEnd,
      perOutlet: activeOutletsList.map(o => perOutlet[o.name])
    };

    dayRowsData.push(dayRecord);
    lastCalculatedDaysMap[dStr] = dayRecord;
  });

  // Фільтр за датами та сортування
  let filteredDays = dayRowsData.filter(d => {
    if (dailyViewState.dateFrom && d.date < dailyViewState.dateFrom) return false;
    if (dailyViewState.dateTo && d.date > dailyViewState.dateTo) return false;
    return true;
  });

  if (sortOrder === "desc") {
    filteredDays = filteredDays.slice().reverse();
  }

  let periodKasa = 0, periodZp = 0, periodExp = 0, periodProfit = 0;
  filteredDays.forEach(d => {
    periodKasa += d.kasa;
    periodZp += d.zp;
    periodExp += d.expenses;
    periodProfit += d.profit;
  });

  const sortBtnIcon = sortOrder === "desc" ? "↓" : "↑";
  const sortBtnTitle = sortOrder === "desc" ? "Спочатку нові" : "Спочатку старі";
  const hasDateFilter = !!(dailyViewState.dateFrom || dailyViewState.dateTo);

  const cellBorder = "border:1px solid #000;";
  const thPad = isMob ? "padding:7px 6px;" : "padding:6px 7px;";
  const tdPad = isMob ? "padding:7px 6px;" : "padding:5px 7px;";

  const thStickyLeft = `position:sticky; top:0; left:0; z-index:20; text-align:center; ${thPad} ${cellBorder} background:#f1f5f9; font-weight:600;`;
  const thStyle = `position:sticky; top:0; z-index:10; text-align:center; ${thPad} ${cellBorder} background:#f1f5f9; font-weight:600;`;
  const tdBase = `${tdPad} ${cellBorder} white-space:nowrap;`;
  const tdNum = `${tdBase} text-align:right;`;

  const dateColW = isMob ? 98 : 118;
  const numColW = isMob ? 76 : 90;
  const activeColsList = DAILY_COLS_DEF.filter(c => visibleCols.includes(c.key));
  const totalTableW = dateColW + activeColsList.length * numColW;

  const colGroupHtml = `
    <colgroup>
      <col style="width:${dateColW}px;">
      ${activeColsList.map(() => `<col style="width:${numColW}px;">`).join("")}
    </colgroup>`;

  const theadColsHtml = activeColsList.map(c => `<th style="${thStyle}">${c.title}</th>`).join("");

  let tbodyHtml = "";
  if (filteredDays.length === 0) {
    tbodyHtml = `<tr><td colspan="${1 + activeColsList.length}" style="${tdBase} text-align:center; color:#64748b; padding:14px;">Немає операцій за обраний період</td></tr>`;
  } else {
    filteredDays.forEach(day => {
      const isExp = !!dailyViewState.expandedDates[day.date];
      const arrow = isExp ? "▼" : "▶";
      const hasGenRow = isExp && day.generalSingleExpenses > 0;
      const rowSpanCount = isExp ? (1 + day.perOutlet.length + (hasGenRow ? 1 : 0)) : 1;

      const profitColor = Math.round(day.profit) < 0 ? "#dc2626" : (Math.round(day.profit) > 0 ? "#16a34a" : "#0f172a");
      const mainRowBg = isExp ? "#eff6ff" : "#ffffff";

      const mainCellsHtml = activeColsList.map(c => {
        if (c.key === "markup") return `<td style="${tdNum}">${String(day.markupPct).replace(".", ",")}%</td>`;
        if (c.key === "kasa") return `<td style="${tdNum}">${formatDailyInt(day.kasa)}</td>`;
        if (c.key === "zp") return `<td style="${tdNum}">${formatDailyInt(day.zp)}</td>`;
        if (c.key === "expenses") return `<td style="${tdNum}">${formatDailyInt(day.expenses)}</td>`;
        if (c.key === "profit") return `<td style="${tdNum} font-weight:600; color:${profitColor};">${formatDailyInt(day.profit)}</td>`;
        if (c.key === "stock") return `<td style="${tdNum}">${formatDailyInt(day.stockSellEnd)}</td>`;
        if (c.key === "wallets") return `<td rowspan="${rowSpanCount}" style="${tdNum} vertical-align:middle; background:#ffffff;">${formatDailyInt(day.walletsEnd)}</td>`;
        if (c.key === "totalAssets") return `<td rowspan="${rowSpanCount}" style="${tdNum} vertical-align:middle; background:#ffffff; font-weight:600;">${formatDailyInt(day.totalAssetsEnd)}</td>`;
        return `<td style="${tdNum}">—</td>`;
      }).join("");

      tbodyHtml += `
        <tr style="background:${mainRowBg}; cursor:pointer;" onclick="toggleDailyExpand('${day.date}')">
          <td style="${tdBase} position:sticky; left:0; z-index:5; background:${mainRowBg}; font-weight:600; color:#1e293b;">${arrow} ${fmtDate(day.date)}</td>
          ${mainCellsHtml}
        </tr>`;

      if (isExp) {
        day.perOutlet.forEach(tt => {
          const ttInfo = typeof getJoEntityInfo === "function" ? getJoEntityInfo(tt.name, "tt", useShortMob) : { text: tt.name, color: "" };
          const ttBgHex = ttInfo.color || "#f8fafc";
          const ttProfColor = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");
          const safeTtName = tt.name.replace(/'/g, "\'");

          const ttCellsHtml = activeColsList.map(c => {
            if (c.key === "wallets" || c.key === "totalAssets") return "";
            if (c.key === "markup") return `<td style="${tdNum}">${tt.hasStock ? String(tt.markupPct).replace(".", ",") + "%" : "0%"}</td>`;
            if (c.key === "kasa") return `<td style="${tdNum}">${formatDailyInt(tt.kasa)}</td>`;
            if (c.key === "zp") return `<td style="${tdNum}">${formatDailyInt(tt.zp)}</td>`;
            if (c.key === "expenses") return `<td style="${tdNum}">${formatDailyInt(tt.expenses)}</td>`;
            if (c.key === "profit") return `<td style="${tdNum} color:${ttProfColor};">${formatDailyInt(tt.profit)}</td>`;
            if (c.key === "stock") return `<td style="${tdNum}">${formatDailyInt(tt.stockSellEnd)}</td>`;
            return `<td style="${tdNum}">—</td>`;
          }).join("");

          tbodyHtml += `
            <tr style="background:#f8fafc; cursor:pointer;" onclick="openDailyOutletDetailsModal('${day.date}', '${safeTtName}')" title="Натисніть для детального розпису точки за день">
              <td style="${tdBase} position:sticky; left:0; z-index:5; background:${ttBgHex}; padding-left:${isMob ? '14px' : '18px'}; font-weight:500;">${ttInfo.text}</td>
              ${ttCellsHtml}
            </tr>`;
        });

        if (hasGenRow) {
          const genCellsHtml = activeColsList.map(c => {
            if (c.key === "wallets" || c.key === "totalAssets") return "";
            if (c.key === "expenses") return `<td style="${tdNum} color:#dc2626;">${formatDailyInt(day.generalSingleExpenses)}</td>`;
            if (c.key === "profit") return `<td style="${tdNum} color:#dc2626;">${formatDailyInt(-day.generalSingleExpenses)}</td>`;
            return `<td style="${tdNum} color:#94a3b8;">—</td>`;
          }).join("");

          tbodyHtml += `
            <tr style="background:#fef2f2;">
              <td style="${tdBase} position:sticky; left:0; z-index:5; background:#fef2f2; padding-left:${isMob ? '14px' : '18px'}; color:#991b1b;">${useShortMob ? 'Заг.' : 'Загальні'}</td>
              ${genCellsHtml}
            </tr>`;
        }
      }
    });

    const periodProfitColor = Math.round(periodProfit) < 0 ? "#dc2626" : (Math.round(periodProfit) > 0 ? "#16a34a" : "#0f172a");
    const totalRowCells = activeColsList.map(c => {
      if (c.key === "kasa") return `<td style="${tdNum}">${formatDailyInt(periodKasa)}</td>`;
      if (c.key === "zp") return `<td style="${tdNum}">${formatDailyInt(periodZp)}</td>`;
      if (c.key === "expenses") return `<td style="${tdNum}">${formatDailyInt(periodExp)}</td>`;
      if (c.key === "profit") return `<td style="${tdNum} color:${periodProfitColor};">${formatDailyInt(periodProfit)}</td>`;
      return `<td style="${tdNum}">—</td>`;
    }).join("");

    tbodyHtml += `
      <tr style="background:#f1f5f9; font-weight:700;">
        <td style="${tdBase} position:sticky; left:0; z-index:5; background:#f1f5f9;">Разом:</td>
        ${totalRowCells}
      </tr>`;
  }

  const iconBtnStyle = "width:34px; height:34px; padding:0; display:inline-flex; align-items:center; justify-content:center; font-size:15px;";
  const outerWrapStyle = isMob
    ? "overflow:auto; max-height:calc(100vh - 210px); border:1px solid #000; border-radius:8px; width:100%;"
    : "overflow-x:auto; overflow-y:auto; max-height:calc(100vh - 210px); border:1px solid #000; border-radius:8px; width:max-content; max-width:100%; margin:0 auto;";

  container.innerHTML = `
    <div style="margin-bottom:10px; display:flex; gap:6px; align-items:center; flex-wrap:wrap; ${isMob ? '' : 'justify-content:center;'}">
      <div style="display:flex; align-items:center; gap:4px;">
        <span style="font-size:13px; color:#475569;">З</span>
        <input type="date" value="${dailyViewState.dateFrom}" onchange="dailyViewState.dateFrom=this.value; renderDailyReport();" style="padding:5px 7px; height:34px; border-radius:6px; border:1px solid #cbd5e1; box-sizing:border-box;">
      </div>
      <div style="display:flex; align-items:center; gap:4px;">
        <span style="font-size:13px; color:#475569;">По</span>
        <input type="date" value="${dailyViewState.dateTo}" onchange="dailyViewState.dateTo=this.value; renderDailyReport();" style="padding:5px 7px; height:34px; border-radius:6px; border:1px solid #cbd5e1; box-sizing:border-box;">
      </div>
      ${hasDateFilter ? `<button type="button" class="btn btn-gray" style="${iconBtnStyle}" onclick="resetDailyDateFilter()" title="Скинути дати">✕</button>` : ""}
      <button type="button" class="btn btn-gray" style="${iconBtnStyle}" onclick="toggleDailySortOrder()" title="${sortBtnTitle}">${sortBtnIcon}</button>
      <button type="button" class="btn btn-gray" style="${iconBtnStyle}" onclick="openDailySettingsModal()" title="Налаштування таблиці">⚙</button>
    </div>
    <div style="${outerWrapStyle}">
      <table style="width:${totalTableW}px; min-width:${totalTableW}px; margin:0; border-collapse:collapse; table-layout:fixed;">
        ${colGroupHtml}
        <thead>
          <tr>
            <th style="${thStickyLeft}">Дата</th>
            ${theadColsHtml}
          </tr>
        </thead>
        <tbody>
          ${tbodyHtml}
        </tbody>
      </table>
    </div>`;
}
