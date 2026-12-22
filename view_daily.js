let dailyViewState = {
  dateFrom: "",
  dateTo: "",
  sortOrder: "desc",
  expandedDates: {}
};

const DAILY_COLS_DEF = [
  { key: "markup", label: "Націнка, %", title: "Націнка,<br>%" },
  { key: "kasa", label: "Каса", title: "Каса" },
  { key: "zp", label: "ЗП, грн", title: "ЗП,<br>грн" },
  { key: "expenses", label: "Витрати, грн", title: "Витрати,<br>грн" },
  { key: "profit", label: "Заробіток за день", title: "Заробіток<br>за день" },
  { key: "stock", label: "Залишок в прод. цінах", title: "Залишок в<br>прод. цінах" },
  { key: "wallets", label: "Гроші в гаманцях", title: "Гроші в<br>гаманцях" },
  { key: "totalAssets", label: "Залишок + гроші в гаманцях", title: "Залишок +<br>гроші в гаманцях" }
];

const DEFAULT_DAILY_COL_WIDTHS = {
  pc: {
    date: 128,
    markup: 95,
    kasa: 105,
    zp: 100,
    expenses: 105,
    profit: 112,
    stock: 115,
    wallets: 115,
    totalAssets: 125
  },
  mob: {
    date: 116,
    markup: 82,
    kasa: 88,
    zp: 84,
    expenses: 88,
    profit: 92,
    stock: 94,
    wallets: 94,
    totalAssets: 102
  }
};

function getDailyColWidthsForDevice(isMob) {
  const def = isMob ? DEFAULT_DAILY_COL_WIDTHS.mob : DEFAULT_DAILY_COL_WIDTHS.pc;
  const storageKey = isMob ? "candy_daily_widths_mob" : "candy_daily_widths_pc";
  const res = { ...def };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && typeof saved === "object") {
      Object.keys(def).forEach(k => {
        const val = +saved[k];
        if (val >= 40 && val <= 600) res[k] = Math.round(val);
      });
    }
  } catch (e) {}
  return res;
}

function getDailyColsOrder() {
  const defaultKeys = DAILY_COLS_DEF.map(c => c.key);
  try {
    const saved = JSON.parse(localStorage.getItem("candy_daily_cols_order"));
    if (Array.isArray(saved) && saved.length > 0) {
      const valid = saved.filter(k => defaultKeys.includes(k));
      defaultKeys.forEach(k => {
        if (!valid.includes(k)) valid.push(k);
      });
      return valid;
    }
  } catch (e) {}
  return defaultKeys;
}

function getDailyVisibleCols() {
  const defaultKeys = DAILY_COLS_DEF.map(c => c.key);
  try {
    const saved = JSON.parse(localStorage.getItem("candy_daily_cols"));
    if (Array.isArray(saved) && saved.length > 0) {
      const valid = saved.filter(k => defaultKeys.includes(k));
      if (valid.length > 0) return valid;
    }
  } catch (e) {}
  return defaultKeys;
}

function getOrderedDailyActiveCols() {
  const order = getDailyColsOrder();
  const visSet = new Set(getDailyVisibleCols());
  const map = {};
  DAILY_COLS_DEF.forEach(c => { map[c.key] = c; });
  const res = order.filter(k => visSet.has(k) && map[k]).map(k => map[k]);
  if (res.length === 0 && map.profit) return [map.profit];
  return res;
}

let dailySettingsDraftOrder = [];

function renderDailySettingsRows() {
  const listEl = document.getElementById("dailySetColsList");
  if (!listEl) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const curWidths = getDailyColWidthsForDevice(isMob);

  const checkedMap = {};
  const widthMap = {};
  listEl.querySelectorAll(".daily-set-col-cb").forEach(cb => {
    checkedMap[cb.value] = cb.checked;
  });
  listEl.querySelectorAll(".daily-set-col-w").forEach(inp => {
    const v = parseInt(inp.value, 10);
    if (!isNaN(v)) widthMap[inp.dataset.key] = v;
  });

  const defMap = {};
  DAILY_COLS_DEF.forEach(c => { defMap[c.key] = c; });

  const dateW = widthMap.hasOwnProperty("date") ? widthMap.date : (curWidths.date || (isMob ? 116 : 128));
  const fixedDateRow = `
    <div class="tbl-set-row" style="background:#f8fafc;">
      <label class="tbl-set-left" style="color:#334155;">
        <input type="checkbox" checked disabled style="opacity:0.65;">
        <span>Дата</span>
      </label>
      <div class="tbl-set-right">
        <div class="tbl-set-w-wrap">
          <input type="number" class="tbl-set-w-inp daily-set-col-w" data-key="date" min="40" max="600" value="${dateW}">
          <span class="tbl-set-w-unit">px</span>
        </div>
        <span class="tbl-set-spacer"></span>
      </div>
    </div>`;

  const itemsHtml = dailySettingsDraftOrder.map((key, idx) => {
    const col = defMap[key];
    if (!col) return "";
    const isChecked = checkedMap.hasOwnProperty(key) ? checkedMap[key] : true;
    const wVal = widthMap.hasOwnProperty(key) ? widthMap[key] : (curWidths[key] || (isMob ? 88 : 108));
    const isFirst = idx === 0;
    const isLast = idx === dailySettingsDraftOrder.length - 1;
    return `
      <div class="tbl-set-row">
        <label class="tbl-set-left">
          <input type="checkbox" class="daily-set-col-cb" value="${col.key}" ${isChecked ? "checked" : ""}>
          <span>${col.label}</span>
        </label>
        <div class="tbl-set-right">
          <div class="tbl-set-w-wrap">
            <input type="number" class="tbl-set-w-inp daily-set-col-w" data-key="${col.key}" min="40" max="600" value="${wVal}">
            <span class="tbl-set-w-unit">px</span>
          </div>
          <button type="button" class="daily-ord-btn" title="Вище (лівіше)" onclick="moveDailySettingCol(${idx}, -1)" ${isFirst ? "disabled" : ""}>▲</button>
          <button type="button" class="daily-ord-btn" title="Нижче (правіше)" onclick="moveDailySettingCol(${idx}, 1)" ${isLast ? "disabled" : ""}>▼</button>
        </div>
      </div>`;
  }).join("");

  listEl.innerHTML = fixedDateRow + itemsHtml;
}

function moveDailySettingCol(idx, dir) {
  const targetIdx = idx + dir;
  if (targetIdx < 0 || targetIdx >= dailySettingsDraftOrder.length) return;
  const tmp = dailySettingsDraftOrder[idx];
  dailySettingsDraftOrder[idx] = dailySettingsDraftOrder[targetIdx];
  dailySettingsDraftOrder[targetIdx] = tmp;
  renderDailySettingsRows();
}

function resetDailySettingsDefaults() {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const defW = isMob ? DEFAULT_DAILY_COL_WIDTHS.mob : DEFAULT_DAILY_COL_WIDTHS.pc;
  dailySettingsDraftOrder = DAILY_COLS_DEF.map(c => c.key);
  const listEl = document.getElementById("dailySetColsList");
  if (listEl) {
    listEl.innerHTML = "";
    renderDailySettingsRows();
    listEl.querySelectorAll(".daily-set-col-cb").forEach(cb => { cb.checked = true; });
    listEl.querySelectorAll(".daily-set-col-w").forEach(inp => {
      const k = inp.dataset.key;
      if (defW[k]) inp.value = defW[k];
    });
  }
  const shCb = document.getElementById("dailySetShortMob");
  if (shCb) shCb.checked = true;
}

function openDailySettingsModal() {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const visCols = getDailyVisibleCols();
  dailySettingsDraftOrder = getDailyColsOrder().slice();

  const shortPrefs = typeof getUserShortNamesPrefs === "function"
    ? getUserShortNamesPrefs()
    : { jo: true, daily: true, debts: true, salary: true };

  const mobShortHtml = isMob
    ? `<div class="uprof-item" style="margin-top:8px; padding-bottom:0; border-bottom:none; border-top:1px solid #e2e8f0;">
         <div class="uprof-row">
           <div class="uprof-label">📱 Скорочення назв</div>
           <div class="uprof-ctrl">
             <input type="checkbox" id="dailySetShortMob" ${shortPrefs.daily ? "checked" : ""}>
           </div>
         </div>
       </div>`
    : "";

  openAppModal({
    title: "Налаштування звіту «По днях»",
    bodyHtml: `
      <div class="tbl-set-toolbar">
        <span style="font-size:13.5px; font-weight:700; color:#334155;">Стовпці та ширина</span>
        <div style="display:inline-flex; gap:6px;">
          <button type="button" class="btn btn-gray jo-icon-btn" title="Вибрати усі" onclick="document.querySelectorAll('.daily-set-col-cb').forEach(cb=>cb.checked=true)">☑</button>
          <button type="button" class="btn btn-gray jo-icon-btn" title="Очистити усі" onclick="document.querySelectorAll('.daily-set-col-cb').forEach(cb=>cb.checked=(cb.value==='profit'))">☐</button>
          <button type="button" class="btn btn-gray jo-icon-btn" title="Скинути за замовчуванням" onclick="resetDailySettingsDefaults()">↺</button>
        </div>
      </div>
      <div id="dailySetColsList" class="tbl-set-list"></div>
      ${mobShortHtml}`,
    buttons: [
      {
        text: "Зберегти",
        type: "green",
        primary: true,
        onClick: async () => {
          const checkedCols = Array.from(document.querySelectorAll(".daily-set-col-cb:checked")).map(cb => cb.value);
          if (checkedCols.length === 0) checkedCols.push("profit");
          localStorage.setItem("candy_daily_cols_order", JSON.stringify(dailySettingsDraftOrder));
          localStorage.setItem("candy_daily_cols", JSON.stringify(checkedCols));

          const curWidths = getDailyColWidthsForDevice(isMob);
          document.querySelectorAll(".daily-set-col-w").forEach(inp => {
            const k = inp.dataset.key;
            const val = parseInt(inp.value, 10);
            if (k && !isNaN(val) && val >= 40 && val <= 600) {
              curWidths[k] = val;
            }
          });
          localStorage.setItem(isMob ? "candy_daily_widths_mob" : "candy_daily_widths_pc", JSON.stringify(curWidths));

          if (isMob && typeof getUserShortNamesPrefs === "function" && typeof setUserShortNamesPrefs === "function") {
            const curPrefs = getUserShortNamesPrefs();
            const shCb = document.getElementById("dailySetShortMob");
            curPrefs.daily = shCb ? !!shCb.checked : curPrefs.daily;
            setUserShortNamesPrefs(curPrefs);
          }

          closeAppModal();
          renderDailyReport();
          if (typeof saveUserPrefsToCloud === "function") {
            await saveUserPrefsToCloud();
          }
        }
      },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      renderDailySettingsRows();
      const listEl = document.getElementById("dailySetColsList");
      if (listEl) {
        listEl.querySelectorAll(".daily-set-col-cb").forEach(cb => {
          cb.checked = visCols.includes(cb.value);
        });
      }
    }
  });
}

function toggleDailySortOrder() {
  dailyViewState.sortOrder = dailyViewState.sortOrder === "desc" ? "asc" : "desc";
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

function toggleAllDailyExpand(expandAll) {
  const dates = Object.keys(lastCalculatedDailyMap || {});
  if (expandAll) {
    dates.forEach(d => { dailyViewState.expandedDates[d] = true; });
  } else {
    dailyViewState.expandedDates = {};
  }
  renderDailyReport();
}

function formatDailyInt(val) {
  if (val === null || val === undefined || isNaN(val)) return "0";
  const rounded = Math.round(+val);
  const sign = rounded < 0 ? "-" : "";
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return sign + digits;
}

function getDaysInMonthIso(ymStr) {
  const parts = ymStr.split("-");
  const y = +parts[0] || 2026;
  const m = +parts[1] || 1;
  return new Date(y, m, 0).getDate();
}

function getPrevMonthsList(ymStr, count) {
  const parts = ymStr.split("-");
  let y = +parts[0] || 2026;
  let m = +parts[1] || 1;
  const res = [];
  for (let i = 0; i < count; i++) {
    m -= 1;
    if (m <= 0) {
      m = 12;
      y -= 1;
    }
    res.push(`${y}-${String(m).padStart(2, "0")}`);
  }
  return res;
}

function isSpecPriceInKasa(j) {
  if (!j) return false;
  if (j.in_kasa === true || j.is_in_kasa === true) return true;
  const comm = String(j.comment || "");
  return comm.includes("[В касі]");
}

function getDailyCatMode(c) {
  if (!c) return "once";
  if (typeof resolveCatCalcMode === "function") return resolveCatCalcMode(c);
  if (typeof getExpenseCalcMode === "function") return getExpenseCalcMode(c);
  if (c.calc_mode === "avg3" || c.calc_mode === "last1" || c.calc_mode === "once") return c.calc_mode;
  if (c.id) {
    const saved = localStorage.getItem("candy_exp_mode_" + c.id);
    if (saved === "avg3" || saved === "last1" || saved === "once") return saved;
  }
  return "once";
}

let lastCalculatedDailyMap = {};

function openDailyNetworkProfitModal(dateStr) {
  const dayObj = lastCalculatedDailyMap[dateStr];
  if (!dayObj) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const rowCss = "display:flex; justify-content:space-between; gap:12px; padding:5px 0; border-bottom:1px dashed #e2e8f0; font-size:14px;";
  const secTitle = "font-weight:700; color:#1e3a8a; margin:10px 0 4px 0; font-size:14px;";

  const ttRowsHtml = (dayObj.perOutlet || []).map(tt => {
    const pCol = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");
    return `<div style="${rowCss}"><span><b>${tt.name}</b> (каса ${formatDailyInt(tt.kasa)} грн)</span><b style="color:${pCol};">${formatDailyInt(tt.profit)} грн</b></div>`;
  }).join("");

  const genRowHtml = dayObj.generalExpenses > 0
    ? `<div style="${rowCss} color:#dc2626;"><span>Загальні разові витрати мережі:</span><b>−${formatDailyInt(dayObj.generalExpenses)} грн</b></div>`
    : "";

  const totCol = Math.round(dayObj.profit) < 0 ? "#dc2626" : (Math.round(dayObj.profit) > 0 ? "#16a34a" : "#0f172a");

  openAppModal({
    title: `Заробіток за день — ${fmtDate(dateStr)} (Уся мережа)`,
    maxWidth: isMob ? "420px" : "460px",
    bodyHtml: `
      <div style="${secTitle} margin-top:0;">Заробіток по торгових точках</div>
      ${ttRowsHtml}
      ${genRowHtml}
      <div style="margin-top:12px; padding:10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px;">
        <div style="display:flex; justify-content:space-between; font-size:14px; margin-bottom:4px;">
          <span>Загальна каса мережі:</span>
          <b>${formatDailyInt(dayObj.kasa)} грн</b>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:14px; margin-bottom:4px;">
          <span>ЗП продавців:</span>
          <b>${formatDailyInt(dayObj.zp)} грн</b>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:14px; margin-bottom:6px;">
          <span>Витрати дня:</span>
          <b>${formatDailyInt(dayObj.expenses)} грн</b>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:15px; border-top:1px solid #cbd5e1; padding-top:6px;">
          <span><b>Чистий заробіток мережі:</b></span>
          <b style="color:${totCol};">${formatDailyInt(dayObj.profit)} грн</b>
        </div>
      </div>`,
    buttons: [
      { text: "Закрити", type: "gray", primary: true, onClick: closeAppModal }
    ]
  });
}

function openDailyOutletDetailsModal(dateStr, ttName) {
  const dayObj = lastCalculatedDailyMap[dateStr];
  if (!dayObj) return;
  const tt = dayObj.perOutlet.find(x => x.name === ttName);
  if (!tt) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const rowCss = "display:flex; justify-content:space-between; gap:12px; padding:4px 0; border-bottom:1px dashed #e2e8f0; font-size:14px;";
  const secTitle = "font-weight:700; color:#1e3a8a; margin:10px 0 4px 0; font-size:14px;";

  const expListHtml = tt.expDetails && tt.expDetails.length > 0
    ? tt.expDetails.map(e => `<div style="${rowCss}"><span>${e.label}</span><b>${formatDailyInt(e.amount)} грн</b></div>`).join("")
    : `<div style="font-size:13px; color:#64748b;">Витрат не було</div>`;

  const moveListHtml = tt.moveDetails && tt.moveDetails.length > 0
    ? tt.moveDetails.map(m => `<div style="${rowCss}"><span>${m.label}</span><b>${m.amountStr}</b></div>`).join("")
    : `<div style="font-size:13px; color:#64748b;">Переміщень та закупівель не було</div>`;

  const profColor = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");

  openAppModal({
    title: `Заробіток за день — ${fmtDate(dateStr)} (${ttName})`,
    maxWidth: isMob ? "420px" : "460px",
    bodyHtml: `
      <div style="${secTitle} margin-top:0;">1. Виторг та валовий дохід</div>
      <div style="${rowCss}"><span>Каса (готівка + б/г):</span><b>${formatDailyInt(tt.kasa)} грн</b></div>
      <div style="${rowCss}"><span>Націнка точки на дату:</span><b>${String(tt.markupPct).replace(".", ",")}%</b></div>
      <div style="${rowCss}"><span>Валовий дохід із каси:</span><b>${formatDailyInt(tt.grossRegular)} грн</b></div>
      ${tt.specDiff !== 0 ? `<div style="${rowCss}"><span>Дохід зі спеццін (поза касою):</span><b>${formatDailyInt(tt.specDiff)} грн</b></div>` : ""}

      <div style="${secTitle}">2. Рух товару за день</div>
      ${moveListHtml}

      <div style="${secTitle}">3. Витрати та ЗП дня</div>
      <div style="${rowCss}"><span>ЗП продавця:</span><b>${formatDailyInt(tt.zp)} грн</b></div>
      ${expListHtml}
      ${tt.writeoffLoss > 0 ? `<div style="${rowCss} color:#dc2626;"><span>Списання (за собівартістю):</span><b>−${formatDailyInt(tt.writeoffLoss)} грн</b></div>` : ""}

      <div style="margin-top:12px; padding:10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px;">
        <div style="display:flex; justify-content:space-between; font-size:15px; margin-bottom:4px;">
          <span><b>Заробіток точки за день:</b></span>
          <b style="color:${profColor};">${formatDailyInt(tt.profit)} грн</b>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:14px; color:#334155;">
          <span>Залишок товару на кінець дня:</span>
          <b>${formatDailyInt(tt.stockSellEnd)} грн</b>
        </div>
      </div>`,
    buttons: [
      { text: "Закрити", type: "gray", primary: true, onClick: closeAppModal }
    ]
  });
}

function openDailyCellDetails(dateStr, outletName, colKey, colTitle) {
  if (colKey === "profit") {
    if (!outletName) {
      openDailyNetworkProfitModal(dateStr);
    } else {
      openDailyOutletDetailsModal(dateStr, outletName);
    }
    return;
  }

  const placeTitle = outletName ? outletName : "Уся мережа";
  const dateFormatted = fmtDate(dateStr);

  openAppModal({
    title: `${colTitle} — ${dateFormatted} (${placeTitle})`,
    bodyHtml: `
      <div style="padding:10px 4px; font-size:14px; color:#334155; line-height:1.5;">
        Детальна розшифровка показника <b>"${colTitle}"</b> за <b>${dateFormatted}</b> (${placeTitle}) буде додана на наступному етапі.
      </div>`,
    buttons: [
      { text: "Закрити", type: "gray", primary: true, onClick: closeAppModal }
    ]
  });
}

function handleDailySummaryCellClick(event, dateStr, colKey, colTitle) {
  const isExp = !!dailyViewState.expandedDates[dateStr];
  if (!isExp) {
    if (event) event.stopPropagation();
    toggleDailyExpand(dateStr);
    return;
  }
  if (event) event.stopPropagation();
  openDailyCellDetails(dateStr, "", colKey, colTitle);
}

function renderDailyReport() {
  const container = document.getElementById("tabDaily");
  if (!container) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const useShortMob = typeof shouldUseShortNamesOnMobile === "function" ? shouldUseShortNamesOnMobile("daily") : isMob;
  const posted = (journal || []).filter(j => j.status === "posted");
  const sb = typeof getStartBalanceConfig === "function" ? getStartBalanceConfig() : { startDate: "", outlets: {}, wallets: {}, monthlyExpenses: {} };

  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const payOps = ["Аванс під товар", "Оплата постачальнику", "Опл. пост."];
  const moveOps = ["Переміщення", "Переміщення (грн)"];
  const transferOps = ["Передача готівки", "Передача коштів"];
  const withdrawOps = ["Виведення коштів", "Виведення прибутку"];

  const allCats = (typeof fullExpensesCache !== "undefined" && Array.isArray(fullExpensesCache) && fullExpensesCache.length > 0)
    ? fullExpensesCache
    : ((typeof expenseCategories !== "undefined" && Array.isArray(expenseCategories)) ? expenseCategories : []);

  const catModeMap = {};
  allCats.forEach(c => {
    if (c && c.name) catModeMap[c.name.trim()] = getDailyCatMode(c);
  });

  const activeOutletsList = (outlets || []).slice().sort((a, b) => a.id - b.id);
  const activeUsersList = (users || []).slice().sort((a, b) => a.id - b.id);
  const outletsCount = activeOutletsList.length || 1;

  const startDateStr = (sb && typeof sb.startDate === "string") ? sb.startDate.trim() : "";
  const startYm = (startDateStr && startDateStr.length >= 7) ? startDateStr.slice(0, 7) : "";

  const monthlyFactByYm = {};
  const onceExpOpsByDate = {};

  posted.forEach(j => {
    if (j.op_type !== "Витрата" || !j.op_date) return;
    if (startDateStr && j.op_date <= startDateStr) return;

    const catName = (j.expense_category || "").trim();
    const mode = catModeMap[catName] || "once";
    const amt = +j.amount_cash || 0;
    const trg = (j.outlet_from && activeOutletsList.some(o => o.name === j.outlet_from)) ? j.outlet_from : "Загальні";

    if (mode === "avg3" || mode === "last1") {
      const ym = j.op_date.slice(0, 7);
      const key = `${catName}__${trg}`;
      if (!monthlyFactByYm[ym]) monthlyFactByYm[ym] = {};
      monthlyFactByYm[ym][key] = (monthlyFactByYm[ym][key] || 0) + amt;
    } else {
      if (!onceExpOpsByDate[j.op_date]) onceExpOpsByDate[j.op_date] = [];
      onceExpOpsByDate[j.op_date].push({
        target: trg,
        label: catName || j.comment || "Витрата",
        amount: amt
      });
    }
  });

  const now = new Date();
  const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const allDatesSet = new Set();
  posted.forEach(j => {
    if (j.op_date && (!startDateStr || j.op_date > startDateStr)) {
      allDatesSet.add(j.op_date);
    }
  });

  const sortedDatesAsc = Array.from(allDatesSet).sort((a, b) => a.localeCompare(b));

  const ttStock = {};
  activeOutletsList.forEach(o => {
    const initTt = (sb.outlets && sb.outlets[o.name]) || { sell: 0, buy: 0 };
    ttStock[o.name] = { sell: +initTt.sell || 0, buy: +initTt.buy || 0 };
  });

  const userCash = {};
  activeUsersList.forEach(u => {
    const initW = (sb.wallets && sb.wallets[u.display_name]) || 0;
    userCash[u.display_name] = +initW || 0;
  });

  const dayRowsData = [];
  lastCalculatedDailyMap = {};

  sortedDatesAsc.forEach(dStr => {
    const dayOps = posted.filter(j => j.op_date === dStr);
    const ym = dStr.slice(0, 7);
    const daysInMonth = getDaysInMonthIso(ym);
    const isClosedMonth = ym < curYm;

    const moveDetailsByTt = {};
    activeOutletsList.forEach(o => { moveDetailsByTt[o.name] = []; });

    dayOps.forEach(j => {
      const op = j.op_type || "";
      if ([...buyOps, "Стартовий залишок товару"].includes(op) && j.outlet_to && ttStock[j.outlet_to]) {
        const sVal = +j.amount_sell || 0;
        const bVal = +j.amount_buy || 0;
        ttStock[j.outlet_to].sell += sVal;
        ttStock[j.outlet_to].buy += bVal;
        moveDetailsByTt[j.outlet_to].push({
          label: `Закупівля (${j.supplier || "—"})`,
          amountStr: `+${formatDailyInt(sVal)} грн (зак. ${formatDailyInt(bVal)})`
        });
      }
      if (moveOps.includes(op)) {
        const sFrom = +j.amount_sell || 0;
        const sTo = +j.amount_sell_to || sFrom;
        const bVal = +j.amount_buy || 0;
        if (j.outlet_from && ttStock[j.outlet_from]) {
          ttStock[j.outlet_from].sell -= sFrom;
          ttStock[j.outlet_from].buy -= bVal;
          moveDetailsByTt[j.outlet_from].push({
            label: `Переміщення → ${j.outlet_to || "—"}`,
            amountStr: `−${formatDailyInt(sFrom)} грн`
          });
        }
        if (j.outlet_to && ttStock[j.outlet_to]) {
          ttStock[j.outlet_to].sell += sTo;
          ttStock[j.outlet_to].buy += bVal;
          moveDetailsByTt[j.outlet_to].push({
            label: `Переміщення ← ${j.outlet_from || "—"}`,
            amountStr: `+${formatDailyInt(sTo)} грн`
          });
        }
      }
    });

    const ttMarkupPct = {};
    const ttMarkupCoef = {};
    activeOutletsList.forEach(o => {
      const st = ttStock[o.name];
      if (st && st.buy > 0.004 && st.sell > 0.004) {
        const coef = st.sell / st.buy;
        ttMarkupCoef[o.name] = coef;
        ttMarkupPct[o.name] = +((coef - 1) * 100).toFixed(1);
      } else {
        ttMarkupCoef[o.name] = 1;
        ttMarkupPct[o.name] = 0;
      }
    });

    const perOutlet = {};
    activeOutletsList.forEach(o => {
      perOutlet[o.name] = {
        name: o.name,
        markupPct: ttMarkupPct[o.name],
        kasa: 0,
        zp: 0,
        expenses: 0,
        specDiff: 0,
        writeoffLoss: 0,
        grossRegular: 0,
        profit: 0,
        stockSellEnd: 0,
        expDetails: [],
        moveDetails: moveDetailsByTt[o.name] || []
      };
    });

    let generalOnceExpenses = 0;

    (onceExpOpsByDate[dStr] || []).forEach(e => {
      if (e.target && perOutlet[e.target]) {
        perOutlet[e.target].expenses += e.amount;
        perOutlet[e.target].expDetails.push({ label: e.label, amount: e.amount });
      } else {
        generalOnceExpenses += e.amount;
      }
    });

    const getMonthTotalForCatAndTarget = (targetYm, cleanCatName, trg) => {
      const key = `${cleanCatName}__${trg}`;
      const startVal = (sb.monthlyExpenses && sb.monthlyExpenses[key] !== undefined)
        ? (+sb.monthlyExpenses[key] || 0)
        : 0;

      if (startYm && targetYm < startYm) {
        return startVal;
      }

      return (monthlyFactByYm[targetYm] && monthlyFactByYm[targetYm][key])
        ? (+monthlyFactByYm[targetYm][key] || 0)
        : 0;
    };

    allCats.forEach(cat => {
      const mode = getDailyCatMode(cat);
      if (cat.is_active === false || (mode !== "avg3" && mode !== "last1")) return;

      const cleanCatName = (cat.name || "").trim();
      const genKey = `${cleanCatName}__Загальні`;

      activeOutletsList.forEach(o => {
        let monthNormTt = 0;
        let monthNormGen = 0;

        if (isClosedMonth) {
          const ttKey = `${cleanCatName}__${o.name}`;
          monthNormTt = (monthlyFactByYm[ym] && monthlyFactByYm[ym][ttKey]) ? (+monthlyFactByYm[ym][ttKey] || 0) : 0;
          monthNormGen = (monthlyFactByYm[ym] && monthlyFactByYm[ym][genKey]) ? (+monthlyFactByYm[ym][genKey] || 0) : 0;
        } else {
          if (mode === "last1") {
            const prev1 = getPrevMonthsList(ym, 1)[0];
            monthNormTt = getMonthTotalForCatAndTarget(prev1, cleanCatName, o.name);
            monthNormGen = getMonthTotalForCatAndTarget(prev1, cleanCatName, "Загальні");
          } else {
            const prev3 = getPrevMonthsList(ym, 3);
            const sumTt = prev3.reduce((acc, pm) => acc + getMonthTotalForCatAndTarget(pm, cleanCatName, o.name), 0);
            const sumGen = prev3.reduce((acc, pm) => acc + getMonthTotalForCatAndTarget(pm, cleanCatName, "Загальні"), 0);
            monthNormTt = sumTt / 3;
            monthNormGen = sumGen / 3;
          }
        }

        const totalMonthForOutlet = monthNormTt + (monthNormGen / outletsCount);
        if (totalMonthForOutlet > 0) {
          const dailyShare = totalMonthForOutlet / daysInMonth;
          perOutlet[o.name].expenses += dailyShare;
          const modeLabel = isClosedMonth
            ? "факт міс."
            : (mode === "last1" ? "ост. міс." : "3 міс.");
          perOutlet[o.name].expDetails.push({
            label: `${cleanCatName} (${modeLabel})`,
            amount: dailyShare
          });
        }
      });
    });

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
          ttStock[ttFrom].sell -= rev;
          ttStock[ttFrom].buy -= (+j.amount_buy || 0);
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
      } else if (op === "Спецціна") {
        const cashGot = (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        const retailVal = +j.amount_sell || 0;
        const buyVal = +j.amount_buy || 0;
        const inKasa = isSpecPriceInKasa(j);

        if (ttFrom && perOutlet[ttFrom]) {
          if (!inKasa) {
            perOutlet[ttFrom].specDiff += (cashGot - buyVal);
          }
          perOutlet[ttFrom].moveDetails.push({
            label: `Спецціна (${j.weight_kg || 0} кг${inKasa ? ", у касі" : ""})`,
            amountStr: `${formatDailyInt(cashGot)} грн (база ${formatDailyInt(retailVal)})`
          });
        }
        if (ttFrom && ttStock[ttFrom]) {
          ttStock[ttFrom].sell -= retailVal;
          ttStock[ttFrom].buy -= buyVal;
        }
      } else if (op === "Списання" || op === "Списання (грн)" || op === "Взяв додому") {
        const retailVal = +j.amount_sell || 0;
        const buyVal = +j.amount_buy || 0;
        if (ttFrom && perOutlet[ttFrom]) {
          perOutlet[ttFrom].writeoffLoss += buyVal;
          perOutlet[ttFrom].moveDetails.push({
            label: op,
            amountStr: `−${formatDailyInt(retailVal)} грн (собів. ${formatDailyInt(buyVal)})`
          });
        }
        if (ttFrom && ttStock[ttFrom]) {
          ttStock[ttFrom].sell -= retailVal;
          ttStock[ttFrom].buy -= buyVal;
        }
      }
    });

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

    dayOps.forEach(j => {
      const op = j.op_type || "";
      const p = j.responsible || "";
      if (p && userCash.hasOwnProperty(p)) {
        if (["Каса", "Каса б/г", "Повернення боргу", "Стартовий залишок грошей"].includes(op)) {
          userCash[p] += (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        }
        if (op === "Спецціна" && !isSpecPriceInKasa(j)) {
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

    let totalKasa = 0;
    let totalZp = 0;
    let totalExp = generalOnceExpenses;
    let totalProfit = 0;
    let totalStockSell = 0;
    let totalStockBuy = 0;

    activeOutletsList.forEach(o => {
      const item = perOutlet[o.name];
      const coef = ttMarkupCoef[o.name] || 1;
      const grossRegular = coef > 1 ? (item.kasa - (item.kasa / coef)) : 0;
      item.grossRegular = grossRegular;

      item.profit = grossRegular + item.specDiff - item.zp - item.expenses - item.writeoffLoss;
      item.stockSellEnd = Math.max(0, ttStock[o.name].sell);

      totalKasa += item.kasa;
      totalZp += item.zp;
      totalExp += item.expenses;
      totalProfit += item.profit;

      totalStockSell += Math.max(0, ttStock[o.name].sell);
      totalStockBuy += Math.max(0, ttStock[o.name].buy);
    });

    totalProfit -= generalOnceExpenses;

    const avgMarkupPct = totalStockBuy > 0.004 && totalStockSell > 0.004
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
      generalExpenses: generalOnceExpenses,
      profit: totalProfit,
      stockSellEnd: totalStockSell,
      walletsEnd: totalWalletsEnd,
      totalAssetsEnd: totalStockSell + totalWalletsEnd,
      perOutlet: activeOutletsList.map(o => perOutlet[o.name])
    };
    dayRowsData.push(dayRecord);
    lastCalculatedDailyMap[dStr] = dayRecord;
  });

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

  const activeNumDefs = getOrderedDailyActiveCols();
  const totalColsCount = 1 + activeNumDefs.length;

  const allExpanded = filteredDays.length > 0 && filteredDays.every(d => !!dailyViewState.expandedDates[d.date]);
  const expandAllIcon = allExpanded ? "⊟" : "⊞";
  const expandAllTitle = allExpanded ? "Згорнути всі дні" : "Розгорнути всі дні";

  const sortIcon = dailyViewState.sortOrder === "desc" ? "↓" : "↑";
  const sortTitle = dailyViewState.sortOrder === "desc" ? "Спочатку нові (натисніть для зміни)" : "Спочатку старі (натисніть для зміни)";
  const hasDateFilter = !!(dailyViewState.dateFrom || dailyViewState.dateTo);

  const cellBorder = "border:1px solid #000;";
  const thPad = isMob ? "padding:6px 5px;" : "padding:6px 7px;";
  const tdPad = isMob ? "padding:5px 5px;" : "padding:5px 7px;";

  const stickyLeftTh = isMob ? "left:0; z-index:20;" : "";
  const stickyLeftTd = isMob ? "position:sticky; left:0; z-index:6;" : "";
  const stickyLeftFoot = isMob ? "left:0; z-index:15;" : "";

  const thStyle = `position:sticky; top:0; z-index:10; text-align:center; ${thPad} ${cellBorder} background:#f1f5f9; font-weight:600;`;
  const thDateStyle = `position:sticky; top:0; ${stickyLeftTh} z-index:${isMob ? 20 : 10}; text-align:center; ${thPad} ${cellBorder} background:#f1f5f9; font-weight:600;`;
  const tdBase = `${tdPad} ${cellBorder} white-space:nowrap;`;
  const tdNum = `${tdBase} text-align:right;`;

  const wProfile = getDailyColWidthsForDevice(isMob);
  const dateColW = wProfile.date || (isMob ? 116 : 128);
  let tableTotalW = dateColW;
  const colTagsHtml = activeNumDefs.map(c => {
    const cw = wProfile[c.key] || (isMob ? 88 : 108);
    tableTotalW += cw;
    return `<col style="width:${cw}px;">`;
  }).join("");

  const colGroupHtml = `
    <colgroup>
      <col style="width:${dateColW}px;">
      ${colTagsHtml}
    </colgroup>`;

  const getCellValForDay = (day, key) => {
    if (key === "markup") return `${String(day.markupPct).replace(".", ",")}%`;
    if (key === "kasa") return formatDailyInt(day.kasa);
    if (key === "zp") return formatDailyInt(day.zp);
    if (key === "expenses") return formatDailyInt(day.expenses);
    if (key === "profit") return formatDailyInt(day.profit);
    if (key === "stock") return formatDailyInt(day.stockSellEnd);
    if (key === "wallets") return formatDailyInt(day.walletsEnd);
    if (key === "totalAssets") return formatDailyInt(day.totalAssetsEnd);
    return "";
  };

  const getCellValForTt = (tt, key) => {
    if (key === "markup") return `${String(tt.markupPct).replace(".", ",")}%`;
    if (key === "kasa") return formatDailyInt(tt.kasa);
    if (key === "zp") return formatDailyInt(tt.zp);
    if (key === "expenses") return formatDailyInt(tt.expenses);
    if (key === "profit") return formatDailyInt(tt.profit);
    if (key === "stock") return formatDailyInt(tt.stockSellEnd);
    return "—";
  };

  let tbodyHtml = "";
  let tfootHtml = "";

  if (filteredDays.length === 0) {
    tbodyHtml = `<tr><td colspan="${totalColsCount}" style="${tdBase} text-align:center; color:#64748b; padding:14px;">Немає операцій за обраний період</td></tr>`;
  } else {
    filteredDays.forEach(day => {
      const isExp = !!dailyViewState.expandedDates[day.date];
      const arrow = isExp ? "▴" : "▾";
      const hasGenExpRow = isExp && day.generalExpenses > 0;
      const rowSpanCount = isExp ? (1 + day.perOutlet.length + (hasGenExpRow ? 1 : 0)) : 1;

      const rowCls = `daily-summary-row${isExp ? " is-expanded" : ""}`;
      const clickCls = isExp ? " daily-cell-clickable" : "";

      const mainCells = activeNumDefs.map(c => {
        const safeColTitle = c.label.replace(/'/g, "\'");
        const clickAttr = `onclick="handleDailySummaryCellClick(event, '${day.date}', '${c.key}', '${safeColTitle}')"`;
        const hintTitle = isExp ? `title="Натисніть для деталізації: ${c.label}"` : `title="Натисніть, щоб розгорнути день"`;

        if (c.key === "wallets" || c.key === "totalAssets") {
          const spanCls = isExp ? " daily-span-cell" : "";
          return `<td rowspan="${rowSpanCount}" class="${spanCls}${clickCls}" style="${tdNum} vertical-align:middle;" ${clickAttr} ${hintTitle}>${getCellValForDay(day, c.key)}</td>`;
        }
        if (c.key === "profit") {
          const pColor = Math.round(day.profit) < 0 ? "#dc2626" : (Math.round(day.profit) > 0 ? "#16a34a" : "#0f172a");
          return `<td class="${clickCls}" style="${tdNum} color:${pColor};" ${clickAttr} ${hintTitle}>${getCellValForDay(day, c.key)}</td>`;
        }
        return `<td class="${clickCls}" style="${tdNum}" ${clickAttr} ${hintTitle}>${getCellValForDay(day, c.key)}</td>`;
      }).join("");

      const dateHint = isExp ? "Натисніть на дату, щоб згорнути день" : "Натисніть, щоб розгорнути день";

      tbodyHtml += `
        <tr class="${rowCls}">
          <td class="daily-date-cell" style="${tdBase} ${stickyLeftTd} cursor:pointer; color:#1d4ed8;" onclick="toggleDailyExpand('${day.date}')" title="${dateHint}">${arrow} ${fmtDate(day.date)}</td>
          ${mainCells}
        </tr>`;

      if (isExp) {
        day.perOutlet.forEach(tt => {
          const ttInfo = typeof getJoEntityInfo === "function" ? getJoEntityInfo(tt.name, "tt", useShortMob) : { text: tt.name, color: "" };
          const ttBg = ttInfo.color ? `background:${ttInfo.color};` : "background:#f8fafc;";
          const safeTt = tt.name.replace(/'/g, "\'");

          const ttCells = activeNumDefs
            .filter(c => c.key !== "wallets" && c.key !== "totalAssets")
            .map(c => {
              const safeColTitle = c.label.replace(/'/g, "\'");
              const cellClick = `onclick="openDailyCellDetails('${day.date}', '${safeTt}', '${c.key}', '${safeColTitle}')"`;
              const cellTitle = `title="${tt.name}: ${c.label}"`;
              if (c.key === "profit") {
                const ttProfColor = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");
                return `<td class="daily-cell-clickable" style="${tdNum} background:#f8fafc; color:${ttProfColor};" ${cellClick} ${cellTitle}>${getCellValForTt(tt, c.key)}</td>`;
              }
              return `<td class="daily-cell-clickable" style="${tdNum} background:#f8fafc;" ${cellClick} ${cellTitle}>${getCellValForTt(tt, c.key)}</td>`;
            }).join("");

          tbodyHtml += `
            <tr style="background:#f8fafc;">
              <td style="${tdBase} ${stickyLeftTd} ${ttBg} padding-left:${isMob ? 12 : 18}px; font-weight:500;">${ttInfo.text}</td>
              ${ttCells}
            </tr>`;
        });

        if (hasGenExpRow) {
          const genCells = activeNumDefs
            .filter(c => c.key !== "wallets" && c.key !== "totalAssets")
            .map(c => {
              const safeColTitle = c.label.replace(/'/g, "\'");
              if (c.key === "expenses") {
                return `<td class="daily-cell-clickable" style="${tdNum} background:#fef2f2; color:#dc2626;" onclick="openDailyCellDetails('${day.date}', 'Загальні', 'expenses', '${safeColTitle}')">${formatDailyInt(day.generalExpenses)}</td>`;
              }
              if (c.key === "profit") {
                return `<td class="daily-cell-clickable" style="${tdNum} background:#fef2f2; color:#dc2626;" onclick="openDailyCellDetails('${day.date}', 'Загальні', 'profit', '${safeColTitle}')">${formatDailyInt(-day.generalExpenses)}</td>`;
              }
              return `<td style="${tdNum} background:#fef2f2; color:#94a3b8;">—</td>`;
            }).join("");

          tbodyHtml += `
            <tr style="background:#fef2f2;">
              <td style="${tdBase} ${stickyLeftTd} background:#fef2f2; padding-left:${isMob ? 12 : 18}px; color:#991b1b;">Загальні</td>
              ${genCells}
            </tr>`;
        }
      }
    });

    const stickFoot = "position:sticky; bottom:0; z-index:9; background:#f1f5f9; font-weight:700;";
    const totalCells = activeNumDefs.map(c => {
      if (c.key === "kasa") return `<td style="${tdNum} ${stickFoot}">${formatDailyInt(periodKasa)}</td>`;
      if (c.key === "zp") return `<td style="${tdNum} ${stickFoot}">${formatDailyInt(periodZp)}</td>`;
      if (c.key === "expenses") return `<td style="${tdNum} ${stickFoot}">${formatDailyInt(periodExp)}</td>`;
      if (c.key === "profit") {
        const pColor = Math.round(periodProfit) < 0 ? "#dc2626" : (Math.round(periodProfit) > 0 ? "#16a34a" : "#0f172a");
        return `<td style="${tdNum} ${stickFoot} color:${pColor};">${formatDailyInt(periodProfit)}</td>`;
      }
      return `<td style="${tdNum} ${stickFoot}">—</td>`;
    }).join("");

    tfootHtml = `
      <tfoot>
        <tr>
          <td style="${tdBase} ${stickFoot} ${stickyLeftFoot} z-index:${isMob ? 15 : 9};">Разом:</td>
          ${totalCells}
        </tr>
      </tfoot>`;
  }

  const outerAlign = isMob ? "" : "display:flex; flex-direction:column; align-items:center;";
  const controlsStyle = isMob
    ? "margin-bottom:10px; display:flex; gap:6px; align-items:center; flex-wrap:wrap; width:100%;"
    : "margin-bottom:10px; display:flex; gap:6px; align-items:center; flex-wrap:wrap; justify-content:center;";

  const wrapStyle = isMob
    ? "overflow:auto; max-height:calc(100vh - 200px); border:1px solid #000; border-radius:8px; width:100%;"
    : "display:inline-block; max-width:100%; overflow:auto; max-height:calc(100vh - 200px); border:1px solid #000; border-radius:8px;";

  const tableStyle = isMob
    ? `width:${tableTotalW}px; min-width:${tableTotalW}px; margin:0; border-collapse:collapse; table-layout:fixed;`
    : `width:${tableTotalW}px !important; table-layout:fixed !important; margin:0; border-collapse:collapse;`;

  container.innerHTML = `
    <div style="${outerAlign}">
      <div style="${controlsStyle}">
        <div style="display:flex; align-items:center; gap:4px;">
          <span style="font-size:13px; color:#475569;">З</span>
          <input type="date" value="${dailyViewState.dateFrom}" onchange="dailyViewState.dateFrom=this.value; renderDailyReport();" style="padding:5px 7px; border-radius:6px; border:1px solid #cbd5e1; height:30px;">
        </div>
        <div style="display:flex; align-items:center; gap:4px;">
          <span style="font-size:13px; color:#475569;">По</span>
          <input type="date" value="${dailyViewState.dateTo}" onchange="dailyViewState.dateTo=this.value; renderDailyReport();" style="padding:5px 7px; border-radius:6px; border:1px solid #cbd5e1; height:30px;">
        </div>
        ${hasDateFilter ? `<button type="button" class="btn btn-gray jo-icon-btn" title="Скинути дати" onclick="resetDailyDateFilter()">✕</button>` : ""}
        <button type="button" class="btn btn-gray jo-icon-btn" title="${sortTitle}" onclick="toggleDailySortOrder()">${sortIcon}</button>
        <button type="button" class="btn btn-gray jo-icon-btn" title="${expandAllTitle}" onclick="toggleAllDailyExpand(${!allExpanded})">${expandAllIcon}</button>
        <button type="button" class="btn btn-gray jo-icon-btn" title="Налаштування звіту «По днях»" onclick="openDailySettingsModal()">⚙</button>
      </div>
      <div style="${wrapStyle}">
        <table style="${tableStyle}">
          ${colGroupHtml}
          <thead>
            <tr>
              <th style="${thDateStyle}">Дата</th>
              ${activeNumDefs.map(c => `<th style="${thStyle}">${c.title}</th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${tbodyHtml}
          </tbody>
          ${tfootHtml}
        </table>
      </div>
    </div>`;
}
