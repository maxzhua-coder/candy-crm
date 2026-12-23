let dailyViewState = {
  dateFrom: "",
  dateTo: "",
  sortOrder: "desc",
  expandedDates: {}
};

let lastCalculatedDailyMap = {};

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
    date: 138,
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
    date: 124,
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

  const dateW = widthMap.hasOwnProperty("date") ? widthMap.date : (curWidths.date || (isMob ? 124 : 138));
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
