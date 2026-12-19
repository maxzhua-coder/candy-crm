let dailyViewState = {
  dateFrom: "",
  dateTo: "",
  sortOrder: null,
  expandedDates: {},
  visibleCols: null,
  lastComputedDays: {}
};

const DAILY_COLS_DEF = [
  { key: "date", label: "Дата", title: "Дата", locked: true },
  { key: "tt", label: "Точка", title: "Точка", locked: true },
  { key: "markup", label: "Націнка, %", title: "Націнка,<br>%" },
  { key: "kasa", label: "Каса", title: "Каса" },
  { key: "zp", label: "ЗП, грн", title: "ЗП,<br>грн" },
  { key: "expenses", label: "Витрати, грн", title: "Витрати,<br>грн" },
  { key: "profit", label: "Заробіток за день", title: "Заробіток<br>за день" },
  { key: "stockSell", label: "Залишок в прод. цінах", title: "Залишок в<br>прод. цінах" },
  { key: "wallets", label: "Гроші в гаманцях", title: "Гроші в<br>гаманцях" },
  { key: "totalAssets", label: "Залишок + гроші в гаманцях", title: "Залишок +<br>гроші в гаманцях" }
];

function getDailyVisibleCols() {
  if (Array.isArray(dailyViewState.visibleCols)) return dailyViewState.visibleCols;
  try {
    const uid = (typeof curUser !== "undefined" && curUser && curUser.id) ? curUser.id : "def";
    const saved = JSON.parse(localStorage.getItem("candy_daily_cols_" + uid));
    if (Array.isArray(saved) && saved.length > 0) {
      dailyViewState.visibleCols = saved;
      return saved;
    }
  } catch (e) {}
  dailyViewState.visibleCols = DAILY_COLS_DEF.map(c => c.key);
  return dailyViewState.visibleCols;
}

function saveDailyVisibleCols(cols) {
  dailyViewState.visibleCols = cols;
  try {
    const uid = (typeof curUser !== "undefined" && curUser && curUser.id) ? curUser.id : "def";
    localStorage.setItem("candy_daily_cols_" + uid, JSON.stringify(cols));
  } catch (e) {}
}

function toggleDailyCol(key, checked) {
  const allKeys = DAILY_COLS_DEF.map(c => c.key);
  let cur = getDailyVisibleCols().slice();
  if (checked) {
    if (!cur.includes(key)) cur.push(key);
  } else {
    cur = cur.filter(k => k !== key);
  }
  const ordered = allKeys.filter(k => cur.includes(k));
  saveDailyVisibleCols(ordered);
  renderDailyReport(true);
}

function selectAllDailyCols() {
  saveDailyVisibleCols(DAILY_COLS_DEF.map(c => c.key));
  renderDailyReport(true);
}

function clearAllDailyCols() {
  saveDailyVisibleCols(["date", "tt"]);
  renderDailyReport(true);
}

function toggleDailyColsMenu(ev) {
  if (ev) ev.stopPropagation();
  const drop = document.getElementById("dailyColsDrop");
  if (drop) drop.classList.toggle("hidden");
}

document.addEventListener("click", (e) => {
  const wrap = document.getElementById("dailyColsWrap");
  const drop = document.getElementById("dailyColsDrop");
  if (wrap && drop && !wrap.contains(e.target)) {
    drop.classList.add("hidden");
  }
});

function toggleDailySortOrder() {
  const cur = dailyViewState.sortOrder || (typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc");
  dailyViewState.sortOrder = cur === "desc" ? "asc" : "desc";
  renderDailyReport();
}

function resetDailyDateFilter() {
  dailyViewState.dateFrom = "";
  dailyViewState.dateTo = "";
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

function openDailyOutletDetailModal(dateStr, ttName) {
  const day = dailyViewState.lastComputedDays ? dailyViewState.lastComputedDays[dateStr] : null;
  if (!day) return;
  const tt = (day.perOutlet || []).find(x => x.name === ttName);
  if (!tt) return;

  const fmt2 = v => (typeof formatJoNum === "function" ? (formatJoNum(+v || 0, 2) || "0,00") : (+v || 0).toFixed(2));
  const profColor = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");

  const expListHtml = (tt.expItems && tt.expItems.length > 0)
    ? tt.expItems.map(item => `
        <div style="display:flex; justify-content:space-between; gap:8px; font-size:13px; padding:3px 0; border-bottom:1px dashed #e2e8f0;">
          <span style="color:#334155;">${item.label}</span>
          <span style="font-weight:600; color:#dc2626; white-space:nowrap;">−${fmt2(item.amount)} грн</span>
        </div>`).join("")
    : `<div style="font-size:13px; color:#64748b;">Витрат за день немає</div>`;

  const movesHtml = (tt.moveItems && tt.moveItems.length > 0)
    ? tt.moveItems.map(m => `<div style="font-size:13px; color:#334155; padding:2px 0;">• ${m}</div>`).join("")
    : "";

  const bodyHtml = `
    <div style="font-size:13px; line-height:1.5; color:#1e293b;">
      <div style="padding:8px 10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px; margin-bottom:10px;">
        <div style="display:flex; justify-content:space-between;"><span><b>Націнка точки на дату:</b></span><span><b>${String(tt.markupPct).replace(".", ",")}%</b></span></div>
        <div style="display:flex; justify-content:space-between;"><span>Виторг (Каса гот. + б/г):</span><span><b>${fmt2(tt.kasa)} грн</b></span></div>
        <div style="display:flex; justify-content:space-between; color:#15803d;"><span>Валовий дохід із продажів:</span><span><b>+${fmt2(tt.grossProfit)} грн</b></span></div>
        ${tt.specNet !== 0 ? `<div style="display:flex; justify-content:space-between; color:${tt.specNet >= 0 ? '#15803d' : '#dc2626'};"><span>Спецціни (окремо від каси):</span><span><b>${tt.specNet >= 0 ? '+' : ''}${fmt2(tt.specNet)} грн</b></span></div>` : ""}
      </div>

      ${movesHtml ? `
      <div style="margin-bottom:10px;">
        <div style="font-weight:700; color:#334155; margin-bottom:4px;">Рух товару за день:</div>
        <div style="padding:6px 10px; background:#f8fafc; border-radius:6px; border:1px solid #e2e8f0;">${movesHtml}</div>
      </div>` : ""}

      <div style="margin-bottom:10px;">
        <div style="font-weight:700; color:#334155; margin-bottom:4px;">Витрати та нарахування дня:</div>
        <div style="padding:6px 10px; background:#fff; border-radius:6px; border:1px solid #e2e8f0;">
          <div style="display:flex; justify-content:space-between; font-size:13px; padding:3px 0; border-bottom:1px dashed #e2e8f0;">
            <span>Нарахована ЗП продавця:</span>
            <span style="font-weight:600; color:#dc2626;">−${fmt2(tt.zp)} грн</span>
          </div>
          ${tt.writeoffLoss > 0 ? `
          <div style="display:flex; justify-content:space-between; font-size:13px; padding:3px 0; border-bottom:1px dashed #e2e8f0;">
            <span>Списання товару (собівартість):</span>
            <span style="font-weight:600; color:#dc2626;">−${fmt2(tt.writeoffLoss)} грн</span>
          </div>` : ""}
          ${expListHtml}
        </div>
      </div>

      <div style="padding:10px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:6px;">
        <div style="display:flex; justify-content:space-between; font-size:15px;">
          <span><b>Заробіток точки за день:</b></span>
          <span style="font-weight:700; color:${profColor};">${fmt2(tt.profit)} грн</span>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:13px; color:#475569; margin-top:4px;">
          <span>Залишок товару на кінець дня:</span>
          <span><b>${fmt2(tt.stockSellEnd)} грн</b> (собіварт.: ${fmt2(tt.stockBuyEnd)} грн)</span>
        </div>
      </div>
    </div>`;

  if (typeof openAppModal === "function") {
    openAppModal({
      title: `${ttName} — ${fmtDate(dateStr)}`,
      bodyHtml,
      buttons: [{ text: "Закрити", type: "gray", primary: true, onClick: closeAppModal }]
    });
  }
}

function getMonthDaysCount(ymStr) {
  const [y, m] = ymStr.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function shiftYearMonth(ymStr, deltaMonths) {
  const [y, m] = ymStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  return `${ny}-${nm}`;
}

function renderDailyReport(keepDropOpen) {
  const container = document.getElementById("tabDaily");
  if (!container) return;

  if (!dailyViewState.sortOrder) {
    dailyViewState.sortOrder = typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc";
  }

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const posted = (journal || []).filter(j => j.status === "posted");
  const startCfg = typeof getStartAccountingConfig === "function" ? getStartAccountingConfig() : null;

  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const payOps = ["Аванс під товар", "Оплата постачальнику", "Опл. пост."];
  const moveOps = ["Переміщення", "Переміщення (грн)"];
  const transferOps = ["Передача готівки", "Передача коштів"];
  const withdrawOps = ["Виведення коштів", "Виведення прибутку"];

  const activeOutletsList = (outlets || []).slice().sort((a, b) => a.id - b.id);
  const activeUsersList = (users || []).slice().sort((a, b) => a.id - b.id);
  const activeOutletsCount = Math.max(1, activeOutletsList.length);

  // Визначаємо режим витрат для кожної категорії
  const catModeMap = {};
  (typeof fullExpensesCache !== "undefined" && fullExpensesCache ? fullExpensesCache : (typeof expenseCategories !== "undefined" ? expenseCategories : [])).forEach(c => {
    const mode = typeof getExpenseCalcMode === "function" ? getExpenseCalcMode(c) : "once";
    catModeMap[c.name.trim().toLowerCase()] = mode;
  });

  // Фактичні щомісячні витрати по місяцях з ЖО: monthlyFactMap[catLow][target][ym] = sum
  const monthlyFactMap = {};
  posted.forEach(j => {
    if (j.op_type !== "Витрата" || !j.op_date) return;
    const catName = (j.expense_category || "").trim();
    const catLow = catName.toLowerCase();
    const mode = catModeMap[catLow] || "once";
    if (mode === "once") return;
    const ym = j.op_date.slice(0, 7);
    const target = (j.outlet_from && activeOutletsList.some(o => o.name === j.outlet_from)) ? j.outlet_from : "Загальні";
    if (!monthlyFactMap[catLow]) monthlyFactMap[catLow] = {};
    if (!monthlyFactMap[catLow][target]) monthlyFactMap[catLow][target] = {};
    monthlyFactMap[catLow][target][ym] = (monthlyFactMap[catLow][target][ym] || 0) + (+j.amount_cash || 0);
  });

  const currentYm = new Date().toISOString().slice(0, 7);

  // Функція розрахунку денної норми щомісячної статті на конкретну дату dStr для конкретної ТТ
  function getDailyProratedExpensesForOutlet(dStr, ttName) {
    const ym = dStr.slice(0, 7);
    const daysInMonth = getMonthDaysCount(ym);
    const isClosedMonth = ym < currentYm;
    const resList = [];

    const allMonthlyCats = (typeof expenseCategories !== "undefined" ? expenseCategories : []).filter(c => {
      const m = catModeMap[c.name.trim().toLowerCase()] || "once";
      return m === "avg3" || m === "last1";
    });

    allMonthlyCats.forEach(cat => {
      const catName = cat.name.trim();
      const catLow = catName.toLowerCase();
      const mode = catModeMap[catLow];
      const baseStartObj = (startCfg && startCfg.expenses && startCfg.expenses[catName]) ? startCfg.expenses[catName] : {};

      // Перевіряємо витрату по конкретній ТТ і по "Загальні" (які діляться порівну на всі ТТ)
      [ttName, "Загальні"].forEach(target => {
        const shareFactor = target === "Загальні" ? (1 / activeOutletsCount) : 1;
        const startBaseVal = +baseStartObj[target] || 0;
        const factByYm = (monthlyFactMap[catLow] && monthlyFactMap[catLow][target]) ? monthlyFactMap[catLow][target] : {};

        let monthSum = 0;
        if (isClosedMonth) {
          // Закритий місяць — беремо реальний факт із ЖО (або стартову базу, якщо це місяць до старту)
          monthSum = factByYm[ym] !== undefined ? factByYm[ym] : 0;
        } else {
          // Поточний (незавершений) місяць
          if (mode === "last1") {
            const prev1 = shiftYearMonth(ym, -1);
            if (factByYm[prev1] !== undefined) monthSum = factByYm[prev1];
            else if (startBaseVal > 0) monthSum = startBaseVal;
            else if (factByYm[ym] !== undefined) monthSum = factByYm[ym];
          } else {
            // avg3: беремо останні 3 завершені місяці, заповнюючи відсутні стартовою базою
            const prevMonths = [shiftYearMonth(ym, -1), shiftYearMonth(ym, -2), shiftYearMonth(ym, -3)];
            const vals = [];
            prevMonths.forEach(pm => {
              if (factByYm[pm] !== undefined) vals.push(factByYm[pm]);
              else if (startBaseVal > 0) vals.push(startBaseVal);
            });
            if (vals.length > 0) {
              monthSum = vals.reduce((a, b) => a + b, 0) / vals.length;
            } else if (factByYm[ym] !== undefined) {
              monthSum = factByYm[ym];
            }
          }
        }

        const dailyAmt = (monthSum * shareFactor) / daysInMonth;
        if (dailyAmt > 0.0001) {
          const suffix = target === "Загальні" ? ` (заг. 1/${activeOutletsCount}, щоміс.)` : " (щоміс.)";
          resList.push({ label: `${catName}${suffix}`, amount: dailyAmt });
        }
      });
    });

    return resList;
  }

  // Формуємо список дат (якщо є дата старту, не беремо операції до неї)
  const minAllowedDate = (startCfg && startCfg.startDate) ? startCfg.startDate : "";
  const allDatesSet = new Set();
  posted.forEach(j => {
    if (!j.op_date) return;
    if (minAllowedDate && j.op_date <= minAllowedDate) return;
    allDatesSet.add(j.op_date);
  });

  const sortedDatesAsc = Array.from(allDatesSet).sort((a, b) => a.localeCompare(b));

  // Початкові залишки товару по ТТ (зі Старту обліку)
  const ttStock = {};
  activeOutletsList.forEach(o => {
    const stO = (startCfg && startCfg.outlets && startCfg.outlets[o.name]) ? startCfg.outlets[o.name] : { buy: 0, sell: 0 };
    ttStock[o.name] = { sell: +stO.sell || 0, buy: +stO.buy || 0 };
  });

  // Початкові баланси гаманців партнерів (зі Старту обліку)
  const userCash = {};
  activeUsersList.forEach(u => {
    const stW = (startCfg && startCfg.wallets && startCfg.wallets[u.display_name] !== undefined) ? +startCfg.wallets[u.display_name] : 0;
    userCash[u.display_name] = stW;
  });

  const dayRowsData = [];
  dailyViewState.lastComputedDays = {};

  sortedDatesAsc.forEach(dStr => {
    const dayOps = posted.filter(j => j.op_date === dStr);
    const moveLogs = {};
    activeOutletsList.forEach(o => { moveLogs[o.name] = []; });

    // 1. Оновлюємо залишки товару від закупівель та переміщень (середньозважена націнка від закупівлі)
    dayOps.forEach(j => {
      const op = j.op_type || "";
      if ([...buyOps, "Стартовий залишок товару"].includes(op) && j.outlet_to && ttStock[j.outlet_to]) {
        const addSell = +j.amount_sell || 0;
        const addBuy = +j.amount_buy || 0;
        ttStock[j.outlet_to].sell += addSell;
        ttStock[j.outlet_to].buy += addBuy;
        if (moveLogs[j.outlet_to]) {
          moveLogs[j.outlet_to].push(`Закупівля: +${Math.round(addSell)} грн (прод.) / +${Math.round(addBuy)} грн (зак.)`);
        }
      }
      if (moveOps.includes(op)) {
        const sellFrom = +j.amount_sell || 0;
        const sellTo = +j.amount_sell_to || sellFrom;
        let buyMoved = +j.amount_buy || 0;
        if (buyMoved <= 0 && j.outlet_from && ttStock[j.outlet_from] && ttStock[j.outlet_from].sell > 0) {
          const curCoefFrom = ttStock[j.outlet_from].sell / Math.max(1, ttStock[j.outlet_from].buy);
          buyMoved = sellFrom / curCoefFrom;
        }
        if (j.outlet_from && ttStock[j.outlet_from]) {
          ttStock[j.outlet_from].sell -= sellFrom;
          ttStock[j.outlet_from].buy -= buyMoved;
          if (moveLogs[j.outlet_from]) {
            moveLogs[j.outlet_from].push(`Переміщення на ${j.outlet_to || "?"}: −${Math.round(sellFrom)} грн`);
          }
        }
        if (j.outlet_to && ttStock[j.outlet_to]) {
          ttStock[j.outlet_to].sell += sellTo;
          ttStock[j.outlet_to].buy += buyMoved;
          if (moveLogs[j.outlet_to]) {
            moveLogs[j.outlet_to].push(`Переміщення з ${j.outlet_from || "?"}: +${Math.round(sellTo)} грн`);
          }
        }
      }
    });

    // Фіксуємо поточну середньозважену націнку (%) кожної точки на цей день
    const ttMarkupPct = {};
    const ttMarkupCoef = {};
    activeOutletsList.forEach(o => {
      const st = ttStock[o.name];
      if (st && st.buy > 0 && st.sell > 0) {
        const coef = st.sell / st.buy;
        ttMarkupCoef[o.name] = coef;
        ttMarkupPct[o.name] = +((coef - 1) * 100).toFixed(1);
      } else {
        const fallbackCoef = typeof getCoef === "function" ? getCoef(o.name) : 1.4;
        ttMarkupCoef[o.name] = fallbackCoef;
        ttMarkupPct[o.name] = +((fallbackCoef - 1) * 100).toFixed(1);
      }
    });

    // 2. Показники дня по кожній торговій точці
    const perOutlet = {};
    activeOutletsList.forEach(o => {
      perOutlet[o.name] = {
        name: o.name,
        markupPct: ttMarkupPct[o.name],
        kasa: 0,
        grossProfit: 0,
        specNet: 0,
        zp: 0,
        expenses: 0,
        writeoffLoss: 0,
        profit: 0,
        stockSellEnd: 0,
        stockBuyEnd: 0,
        expItems: [],
        moveItems: moveLogs[o.name] || []
      };
    });

    let generalOnceExpenses = 0;
    const generalOnceItems = [];
    const shiftsMap = new Map();

    dayOps.forEach(j => {
      const op = j.op_type || "";
      const ttFrom = j.outlet_from || "";

      if (op === "Каса" || op === "Каса б/г") {
        const rev = (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        if (ttFrom && perOutlet[ttFrom]) {
          perOutlet[ttFrom].kasa += rev;
        }
        if (ttFrom && ttStock[ttFrom]) {
          const coef = ttMarkupCoef[ttFrom] || 1.4;
          const buyUsed = (+j.amount_buy > 0) ? +j.amount_buy : (rev / coef);
          ttStock[ttFrom].sell -= rev;
          ttStock[ttFrom].buy -= buyUsed;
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
        const expAmt = +j.amount_cash || 0;
        const catName = (j.expense_category || j.comment || "Витрата").trim();
        const mode = catModeMap[(j.expense_category || "").trim().toLowerCase()] || "once";
        // Щомісячні статті розподіляються рівномірно по днях (не б'ють в день оплати)
        if (mode === "once") {
          if (ttFrom && perOutlet[ttFrom]) {
            perOutlet[ttFrom].expenses += expAmt;
            perOutlet[ttFrom].expItems.push({ label: catName, amount: expAmt });
          } else {
            generalOnceExpenses += expAmt;
            generalOnceItems.push({ label: catName, amount: expAmt });
          }
        }
      } else if (op === "Спецціна") {
        const cashGot = (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        const retailVal = +j.amount_sell || 0;
        const coef = (ttFrom && ttMarkupCoef[ttFrom]) ? ttMarkupCoef[ttFrom] : 1.4;
        const buyVal = (+j.amount_buy > 0) ? +j.amount_buy : (retailVal / coef);
        const isInKasa = j.payment_status === "in_kasa" || String(j.comment || "").includes("[В касі]");

        if (ttFrom && perOutlet[ttFrom]) {
          if (!isInKasa) {
            perOutlet[ttFrom].specNet += (cashGot - buyVal);
          }
          perOutlet[ttFrom].moveItems.push(`Спецціна: −${Math.round(retailVal)} грн (отримано ${Math.round(cashGot)} грн${isInKasa ? ", в касі" : ""})`);
        }
        if (ttFrom && ttStock[ttFrom]) {
          ttStock[ttFrom].sell -= retailVal;
          ttStock[ttFrom].buy -= buyVal;
        }
      } else if (op === "Списання" || op === "Списання (грн)" || op === "Взяв додому") {
        const retailVal = +j.amount_sell || 0;
        const coef = (ttFrom && ttMarkupCoef[ttFrom]) ? ttMarkupCoef[ttFrom] : 1.4;
        const buyVal = (+j.amount_buy > 0) ? +j.amount_buy : (retailVal / coef);
        if (ttFrom && perOutlet[ttFrom]) {
          perOutlet[ttFrom].writeoffLoss += buyVal;
          perOutlet[ttFrom].moveItems.push(`${op}: −${Math.round(retailVal)} грн (собіварт. −${Math.round(buyVal)} грн)`);
        }
        if (ttFrom && ttStock[ttFrom]) {
          ttStock[ttFrom].sell -= retailVal;
          ttStock[ttFrom].buy -= buyVal;
        }
      }
    });

    // Додаємо розраховані денні норми щомісячних витрат по кожній ТТ
    activeOutletsList.forEach(o => {
      const proratedList = getDailyProratedExpensesForOutlet(dStr, o.name);
      proratedList.forEach(pItem => {
        perOutlet[o.name].expenses += pItem.amount;
        perOutlet[o.name].expItems.push(pItem);
      });
    });

    // Нарахування ЗП за зміни цього дня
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

    // Оновлюємо гроші в гаманцях партнерів на кінець дня
    dayOps.forEach(j => {
      const op = j.op_type || "";
      const p = j.responsible || "";
      const isInKasa = j.payment_status === "in_kasa" || String(j.comment || "").includes("[В касі]");
      if (p && userCash.hasOwnProperty(p)) {
        if (["Каса", "Каса б/г", "Повернення боргу", "Стартовий залишок грошей"].includes(op)) {
          userCash[p] += (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        }
        if (op === "Спецціна" && !isInKasa) {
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

    // Підрахунок заробітку по кожній точці та загалом за день
    let totalKasa = 0;
    let totalZp = 0;
    let totalExp = generalOnceExpenses;
    let totalProfit = 0;
    let totalStockSell = 0;
    let totalStockBuy = 0;

    activeOutletsList.forEach(o => {
      const item = perOutlet[o.name];
      const coef = ttMarkupCoef[o.name] || 1.4;
      const grossRegular = item.kasa - (item.kasa / coef);
      item.grossProfit = grossRegular;

      item.profit = grossRegular + item.specNet - item.zp - item.expenses - item.writeoffLoss;
      item.stockSellEnd = Math.max(0, ttStock[o.name].sell);
      item.stockBuyEnd = Math.max(0, ttStock[o.name].buy);

      totalKasa += item.kasa;
      totalZp += item.zp;
      totalExp += item.expenses;
      totalProfit += item.profit;

      totalStockSell += item.stockSellEnd;
      totalStockBuy += item.stockBuyEnd;
    });

    totalProfit -= generalOnceExpenses;

    const avgMarkupPct = totalStockBuy > 0 && totalStockSell > 0
      ? +(((totalStockSell / totalStockBuy) - 1) * 100).toFixed(1)
      : 0;

    let totalWalletsEnd = 0;
    Object.values(userCash).forEach(v => { totalWalletsEnd += v; });

    const dayObj = {
      date: dStr,
      markupPct: avgMarkupPct,
      kasa: totalKasa,
      zp: totalZp,
      expenses: totalExp,
      generalExpenses: generalOnceExpenses,
      profit: totalProfit,
      stockSellEnd: totalStockSell,
      walletsEnd: totalWalletsEnd,
      totalAssetsEnd: totalStockSell + totalWalletsEnd,
      perOutlet: activeOutletsList.map(o => perOutlet[o.name])
    };
    dayRowsData.push(dayObj);
    dailyViewState.lastComputedDays[dStr] = dayObj;
  });

  // Застосовуємо фільтр дат та сортування
  let filteredDays = dayRowsData.filter(d => {
    if (dailyViewState.dateFrom && d.date < dailyViewState.dateFrom) return false;
    if (dailyViewState.dateTo && d.date > dailyViewState.dateTo) return false;
    return true;
  });

  if (dailyViewState.sortOrder === "desc") {
    filteredDays = filteredDays.slice().reverse();
  }

  let periodKasa = 0, periodZp = 0, periodExp = 0, periodProfit = 0;
  filteredDays.forEach(d => {
    periodKasa += d.kasa;
    periodZp += d.zp;
    periodExp += d.expenses;
    periodProfit += d.profit;
  });

  const visCols = getDailyVisibleCols();
  const activeDefs = DAILY_COLS_DEF.filter(c => visCols.includes(c.key));
  const numColsCount = activeDefs.filter(c => c.key !== "date" && c.key !== "tt").length;
  const numColPct = numColsCount > 0 ? (100 / numColsCount).toFixed(2) : "12";

  const sortBtnText = dailyViewState.sortOrder === "desc" ? "↓ Спочатку нові" : "↑ Спочатку старі";
  const hasDateFilter = !!(dailyViewState.dateFrom || dailyViewState.dateTo);

  const tblCfg = typeof getResponsiveTableConfig === "function"
    ? getResponsiveTableConfig(isMob)
    : {
        thPadding: "padding:6px 7px;",
        tdPadding: "padding:5px 7px;"
      };

  const cellBorder = "border:1px solid #000;";
  const thStyle = `position:sticky; top:0; z-index:10; text-align:center; ${tblCfg.thPadding} ${cellBorder} background:#f1f5f9; font-weight:600;`;
  const tdBase = `${tblCfg.tdPadding} ${cellBorder} white-space:nowrap;`;
  const tdNum = `${tdBase} text-align:right;`;

  const colGroupHtml = `<colgroup>${activeDefs.map(c => {
    if (c.key === "date") return `<col style="width:105px;">`;
    if (c.key === "tt") return `<col style="width:115px;">`;
    return `<col style="width:${numColPct}%;">`;
  }).join("")}</colgroup>`;

  const theadHtml = `<tr>${activeDefs.map(c => `<th style="${thStyle}">${c.title}</th>`).join("")}</tr>`;

  let tbodyHtml = "";
  if (filteredDays.length === 0) {
    tbodyHtml = `<tr><td colspan="${activeDefs.length}" style="${tdBase} text-align:center; color:#64748b; padding:14px;">Немає операцій за обраний період</td></tr>`;
  } else {
    filteredDays.forEach(day => {
      const isExp = !!dailyViewState.expandedDates[day.date];
      const arrow = isExp ? "▼" : "▶";
      const hasGenExpRow = isExp && day.generalExpenses > 0;
      const rowSpanCount = isExp ? (1 + day.perOutlet.length + (hasGenExpRow ? 1 : 0)) : 1;

      const profitColor = Math.round(day.profit) < 0 ? "#dc2626" : (Math.round(day.profit) > 0 ? "#16a34a" : "#0f172a");
      const mainRowBg = isExp ? "background:#eff6ff;" : "background:#fff;";

      const mainCells = activeDefs.map(c => {
        if (c.key === "date") {
          return `<td rowspan="${rowSpanCount}" style="${tdBase} text-align:center; vertical-align:middle; background:#fff; font-weight:600; cursor:pointer;" onclick="toggleDailyExpand('${day.date}')">${arrow} ${fmtDate(day.date)}</td>`;
        }
        if (c.key === "tt") {
          return `<td style="${tdBase} font-weight:700; color:#1d4ed8; cursor:pointer;" onclick="toggleDailyExpand('${day.date}')">Загалом:</td>`;
        }
        if (c.key === "markup") return `<td style="${tdNum}">${String(day.markupPct).replace(".", ",")}%</td>`;
        if (c.key === "kasa") return `<td style="${tdNum}">${formatDailyInt(day.kasa)}</td>`;
        if (c.key === "zp") return `<td style="${tdNum}">${formatDailyInt(day.zp)}</td>`;
        if (c.key === "expenses") return `<td style="${tdNum}">${formatDailyInt(day.expenses)}</td>`;
        if (c.key === "profit") return `<td style="${tdNum} font-weight:600; color:${profitColor};">${formatDailyInt(day.profit)}</td>`;
        if (c.key === "stockSell") return `<td style="${tdNum}">${formatDailyInt(day.stockSellEnd)}</td>`;
        if (c.key === "wallets") {
          return `<td rowspan="${rowSpanCount}" style="${tdNum} vertical-align:middle; background:#fff; font-weight:500;">${formatDailyInt(day.walletsEnd)}</td>`;
        }
        if (c.key === "totalAssets") {
          return `<td rowspan="${rowSpanCount}" style="${tdNum} vertical-align:middle; background:#fff; font-weight:600;">${formatDailyInt(day.totalAssetsEnd)}</td>`;
        }
        return "";
      }).join("");

      tbodyHtml += `<tr style="${mainRowBg} cursor:pointer;" onclick="toggleDailyExpand('${day.date}')">${mainCells}</tr>`;

      if (isExp) {
        day.perOutlet.forEach(tt => {
          const ttInfo = typeof getJoEntityInfo === "function" ? getJoEntityInfo(tt.name, "tt", isMob) : { text: tt.name, color: "" };
          const ttBg = ttInfo.color ? `background:${ttInfo.color};` : "background:#f8fafc;";
          const ttProfColor = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");
          const safeTt = tt.name.replace(/'/g, "\'");

          const subCells = activeDefs.map(c => {
            if (c.key === "date" || c.key === "wallets" || c.key === "totalAssets") return "";
            if (c.key === "tt") return `<td style="${tdBase} ${ttBg} font-weight:600;">${ttInfo.text}</td>`;
            if (c.key === "markup") return `<td style="${tdNum}">${String(tt.markupPct).replace(".", ",")}%</td>`;
            if (c.key === "kasa") return `<td style="${tdNum}">${formatDailyInt(tt.kasa)}</td>`;
            if (c.key === "zp") return `<td style="${tdNum}">${formatDailyInt(tt.zp)}</td>`;
            if (c.key === "expenses") return `<td style="${tdNum}">${formatDailyInt(tt.expenses)}</td>`;
            if (c.key === "profit") return `<td style="${tdNum} color:${ttProfColor};">${formatDailyInt(tt.profit)}</td>`;
            if (c.key === "stockSell") return `<td style="${tdNum}">${formatDailyInt(tt.stockSellEnd)}</td>`;
            return "";
          }).join("");

          tbodyHtml += `<tr style="background:#f8fafc; cursor:pointer;" onclick="openDailyOutletDetailModal('${day.date}', '${safeTt}')" title="Натисніть для детальної статистики дня">${subCells}</tr>`;
        });

        if (hasGenExpRow) {
          const genCells = activeDefs.map(c => {
            if (c.key === "date" || c.key === "wallets" || c.key === "totalAssets") return "";
            if (c.key === "tt") return `<td style="${tdBase} color:#991b1b;">Загальні витрати</td>`;
            if (c.key === "expenses") return `<td style="${tdNum} color:#dc2626;">${formatDailyInt(day.generalExpenses)}</td>`;
            if (c.key === "profit") return `<td style="${tdNum} color:#dc2626;">${formatDailyInt(-day.generalExpenses)}</td>`;
            return `<td style="${tdNum} color:#94a3b8;">—</td>`;
          }).join("");

          tbodyHtml += `<tr style="background:#fef2f2;">${genCells}</tr>`;
        }
      }
    });

    const periodProfitColor = Math.round(periodProfit) < 0 ? "#dc2626" : (Math.round(periodProfit) > 0 ? "#16a34a" : "#0f172a");
    const totalCells = activeDefs.map(c => {
      if (c.key === "date") return `<td style="${tdBase}">Разом за період</td>`;
      if (c.key === "tt") return `<td style="${tdBase}">—</td>`;
      if (c.key === "kasa") return `<td style="${tdNum}">${formatDailyInt(periodKasa)}</td>`;
      if (c.key === "zp") return `<td style="${tdNum}">${formatDailyInt(periodZp)}</td>`;
      if (c.key === "expenses") return `<td style="${tdNum}">${formatDailyInt(periodExp)}</td>`;
      if (c.key === "profit") return `<td style="${tdNum} color:${periodProfitColor};">${formatDailyInt(periodProfit)}</td>`;
      return `<td style="${tdNum}">—</td>`;
    }).join("");

    tbodyHtml += `<tr style="background:#f1f5f9; font-weight:700;">${totalCells}</tr>`;
  }

  const toggleableDefs = DAILY_COLS_DEF.filter(c => !c.locked);
  const allSelected = visCols.length === DAILY_COLS_DEF.length;
  const noneSelected = visCols.length === 2;
  const colsChecks = `
    <label style="display:flex; align-items:center; gap:6px; padding:5px 8px; cursor:pointer; font-size:13px; font-weight:700; white-space:nowrap;"><input type="checkbox" ${allSelected ? "checked" : ""} onchange="selectAllDailyCols()"> Вибрати усі</label>
    <label style="display:flex; align-items:center; gap:6px; padding:5px 8px; cursor:pointer; font-size:13px; font-weight:700; white-space:nowrap;"><input type="checkbox" ${noneSelected ? "checked" : ""} onchange="clearAllDailyCols()"> Очистити усі</label>
    <hr style="margin:4px 0; border:none; border-top:1px solid #cbd5e1;">
    ${toggleableDefs.map(c => `<label style="display:flex; align-items:center; gap:6px; padding:4px 8px; cursor:pointer; font-size:13px; white-space:nowrap;"><input type="checkbox" ${visCols.includes(c.key) ? "checked" : ""} onchange="toggleDailyCol('${c.key}', this.checked)"> ${c.label}</label>`).join("")}`;

  const wrapStyle = "overflow:auto; max-height:calc(100vh - 200px); border:1px solid #000; border-radius:8px;";
  const minTblWidth = Math.max(420, 220 + numColsCount * 85);

  container.innerHTML = `
    <div style="margin-bottom:10px; display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
      <div style="display:flex; align-items:center; gap:4px;">
        <span style="font-size:13px; color:#475569;">З</span>
        <input type="date" value="${dailyViewState.dateFrom}" onchange="dailyViewState.dateFrom=this.value; renderDailyReport();" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1;">
      </div>
      <div style="display:flex; align-items:center; gap:4px;">
        <span style="font-size:13px; color:#475569;">По</span>
        <input type="date" value="${dailyViewState.dateTo}" onchange="dailyViewState.dateTo=this.value; renderDailyReport();" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1;">
      </div>
      <button type="button" class="btn btn-gray" style="padding:6px 10px; font-size:13px;" onclick="toggleDailySortOrder()">${sortBtnText}</button>
      <div id="dailyColsWrap" style="position:relative; display:inline-block;">
        <button type="button" class="btn btn-gray" style="padding:6px 10px; font-size:13px;" onclick="toggleDailyColsMenu(event)">Стовпці ▾</button>
        <div id="dailyColsDrop" class="${keepDropOpen ? '' : 'hidden'}" style="position:absolute; top:100%; left:0; margin-top:4px; background:#fff; border:1px solid #cbd5e1; border-radius:8px; padding:6px 4px; box-shadow:0 4px 12px rgba(0,0,0,0.12); z-index:50; min-width:210px;">${colsChecks}</div>
      </div>
      ${hasDateFilter ? `<button type="button" class="btn btn-red" style="padding:6px 10px; font-size:13px;" onclick="resetDailyDateFilter()">Скинути дати</button>` : ""}
    </div>
    <div style="${wrapStyle}">
      <table style="width:100%; min-width:${minTblWidth}px; margin:0; border-collapse:collapse; table-layout:fixed;">
        ${colGroupHtml}
        <thead>
          ${theadHtml}
        </thead>
        <tbody>
          ${tbodyHtml}
        </tbody>
      </table>
    </div>`;
}
