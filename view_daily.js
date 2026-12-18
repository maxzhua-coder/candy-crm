let dailyViewState = {
  dateFrom: "",
  dateTo: "",
  sortOrder: "desc",
  expandedDates: {}
};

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

function formatDailyInt(val) {
  if (val === null || val === undefined || isNaN(val)) return "0";
  const rounded = Math.round(+val);
  const sign = rounded < 0 ? "-" : "";
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return sign + digits;
}

function renderDailyReport() {
  const container = document.getElementById("tabDaily");
  if (!container) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const posted = (journal || []).filter(j => j.status === "posted");

  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const payOps = ["Аванс під товар", "Оплата постачальнику", "Опл. пост."];
  const moveOps = ["Переміщення", "Переміщення (грн)"];
  const transferOps = ["Передача готівки", "Передача коштів"];
  const withdrawOps = ["Виведення коштів", "Виведення прибутку"];

  const allDatesSet = new Set();
  posted.forEach(j => {
    if (j.op_date) allDatesSet.add(j.op_date);
  });

  const sortedDatesAsc = Array.from(allDatesSet).sort((a, b) => a.localeCompare(b));
  const activeOutletsList = (outlets || []).slice().sort((a, b) => a.id - b.id);
  const activeUsersList = (users || []).slice().sort((a, b) => a.id - b.id);

  // Стани залишків товару на кінець кожного дня по ТТ
  const ttStock = {};
  activeOutletsList.forEach(o => {
    ttStock[o.name] = { sell: 0, buy: 0 };
  });

  // Баланси гаманців партнерів на кінець кожного дня
  const userCash = {};
  activeUsersList.forEach(u => {
    userCash[u.display_name] = 0;
  });

  const dayRowsData = [];

  sortedDatesAsc.forEach(dStr => {
    const dayOps = posted.filter(j => j.op_date === dStr);

    // 1. Оновлюємо залишки товару (надходження на початку/протягом дня перед розрахунком націнки)
    dayOps.forEach(j => {
      const op = j.op_type || "";
      if ([...buyOps, "Стартовий залишок товару"].includes(op) && j.outlet_to && ttStock[j.outlet_to]) {
        ttStock[j.outlet_to].sell += (+j.amount_sell || 0);
        ttStock[j.outlet_to].buy += (+j.amount_buy || 0);
      }
      if (moveOps.includes(op)) {
        if (j.outlet_from && ttStock[j.outlet_from]) {
          ttStock[j.outlet_from].sell -= (+j.amount_sell || 0);
          ttStock[j.outlet_from].buy -= (+j.amount_buy || 0);
        }
        if (j.outlet_to && ttStock[j.outlet_to]) {
          ttStock[j.outlet_to].sell += (+j.amount_sell_to || +j.amount_sell || 0);
          ttStock[j.outlet_to].buy += (+j.amount_buy || 0);
        }
      }
    });

    // Фіксуємо поточну націнку (%) кожної точки на цей день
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
        zp: 0,
        expenses: 0,
        specDiff: 0,
        writeoffLoss: 0,
        profit: 0,
        stockSellEnd: 0
      };
    });

    let generalExpenses = 0;

    // Групуємо зміни продавців по (ТТ + продавець) для точного розрахунку ЗП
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
      } else if (op === "Витрата") {
        const expAmt = +j.amount_cash || 0;
        if (ttFrom && perOutlet[ttFrom]) {
          perOutlet[ttFrom].expenses += expAmt;
        } else {
          generalExpenses += expAmt;
        }
      } else if (op === "Спецціна") {
        const cashGot = (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        const retailVal = +j.amount_sell || 0;
        const buyVal = +j.amount_buy || 0;
        if (ttFrom && perOutlet[ttFrom]) {
          perOutlet[ttFrom].kasa += cashGot;
          // Валовий прибуток зі спецціни = отримана сума мінус собівартість
          perOutlet[ttFrom].specDiff += (cashGot - buyVal);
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
        }
        if (ttFrom && ttStock[ttFrom]) {
          ttStock[ttFrom].sell -= retailVal;
          ttStock[ttFrom].buy -= buyVal;
        }
      }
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
      if (p && userCash.hasOwnProperty(p)) {
        if (["Каса", "Каса б/г", "Спецціна", "Повернення боргу", "Стартовий залишок грошей"].includes(op)) {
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
    let totalExp = generalExpenses;
    let totalProfit = 0;
    let totalStockSell = 0;
    let totalStockBuy = 0;

    activeOutletsList.forEach(o => {
      const item = perOutlet[o.name];
      const coef = ttMarkupCoef[o.name] || 1.4;
      // Валовий прибуток від звичайної каси (без спецціни, бо спецціна врахована в specDiff)
      const specCash = dayOps
        .filter(j => j.op_type === "Спецціна" && j.outlet_from === o.name)
        .reduce((acc, j) => acc + (+j.amount_cash || 0) + (+j.amount_cashless || 0), 0);
      const regularKasa = Math.max(0, item.kasa - specCash);
      const grossRegular = regularKasa - (regularKasa / coef);

      item.profit = grossRegular + item.specDiff - item.zp - item.expenses - item.writeoffLoss;
      item.stockSellEnd = Math.max(0, ttStock[o.name].sell);

      totalKasa += item.kasa;
      totalZp += item.zp;
      totalExp += item.expenses;
      totalProfit += item.profit;

      totalStockSell += Math.max(0, ttStock[o.name].sell);
      totalStockBuy += Math.max(0, ttStock[o.name].buy);
    });

    // Віднімаємо загальні витрати дня від загального прибутку дня
    totalProfit -= generalExpenses;

    const avgMarkupPct = totalStockBuy > 0 && totalStockSell > 0
      ? +(((totalStockSell / totalStockBuy) - 1) * 100).toFixed(1)
      : 0;

    let totalWalletsEnd = 0;
    Object.values(userCash).forEach(v => { totalWalletsEnd += v; });

    dayRowsData.push({
      date: dStr,
      markupPct: avgMarkupPct,
      kasa: totalKasa,
      zp: totalZp,
      expenses: totalExp,
      generalExpenses,
      profit: totalProfit,
      stockSellEnd: totalStockSell,
      totalAssetsEnd: totalStockSell + totalWalletsEnd,
      perOutlet: activeOutletsList.map(o => perOutlet[o.name])
    });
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

  const sortBtnText = dailyViewState.sortOrder === "desc" ? "↓ Спочатку нові" : "↑ Спочатку старі";
  const hasDateFilter = !!(dailyViewState.dateFrom || dailyViewState.dateTo);

  const tblCfg = typeof getResponsiveTableConfig === "function"
    ? getResponsiveTableConfig(isMob)
    : {
        wrapStyle: "overflow-x:auto; overflow-y:auto; max-height:calc(100vh - 220px); border:1px solid #000; border-radius:8px;",
        tableStyle: "width:100%; margin:0; border-collapse:collapse;",
        thPadding: "padding:6px 7px;",
        tdPadding: "padding:5px 7px;"
      };

  const cellBorder = "border:1px solid #000;";
  const thStyle = `position:sticky; top:0; z-index:10; text-align:center; ${tblCfg.thPadding} ${cellBorder} background:#f1f5f9; font-weight:600;`;
  const tdBase = `${tblCfg.tdPadding} ${cellBorder} white-space:nowrap;`;
  const tdNum = `${tdBase} text-align:right;`;

  // Рівні ширини для всіх 7 числових колонок
  const colGroupHtml = `
    <colgroup>
      <col style="width:110px;">
      <col style="width:125px;">
      <col style="width:11%;">
      <col style="width:11%;">
      <col style="width:11%;">
      <col style="width:11%;">
      <col style="width:11%;">
      <col style="width:11%;">
      <col style="width:11%;">
    </colgroup>`;

  let tbodyHtml = "";
  if (filteredDays.length === 0) {
    tbodyHtml = `<tr><td colspan="9" style="${tdBase} text-align:center; color:#64748b; padding:14px;">Немає операцій за обраний період</td></tr>`;
  } else {
    filteredDays.forEach(day => {
      const isExp = !!dailyViewState.expandedDates[day.date];
      const arrow = isExp ? "▼" : "▶";
      const hasGenExpRow = isExp && day.generalExpenses > 0;
      const rowSpanCount = isExp ? (1 + day.perOutlet.length + (hasGenExpRow ? 1 : 0)) : 1;

      const profitColor = Math.round(day.profit) < 0 ? "#dc2626" : (Math.round(day.profit) > 0 ? "#16a34a" : "#0f172a");
      const mainRowBg = isExp ? "background:#eff6ff;" : "background:#fff;";

      tbodyHtml += `
        <tr style="${mainRowBg} cursor:pointer;" onclick="toggleDailyExpand('${day.date}')">
          <td rowspan="${rowSpanCount}" style="${tdBase} text-align:center; vertical-align:middle; background:#fff; font-weight:600;">${arrow} ${fmtDate(day.date)}</td>
          <td style="${tdBase} font-weight:600; color:#1d4ed8;">Усі точки</td>
          <td style="${tdNum}">${String(day.markupPct).replace(".", ",")}%</td>
          <td style="${tdNum}">${formatDailyInt(day.kasa)}</td>
          <td style="${tdNum}">${formatDailyInt(day.zp)}</td>
          <td style="${tdNum}">${formatDailyInt(day.expenses)}</td>
          <td style="${tdNum} font-weight:600; color:${profitColor};">${formatDailyInt(day.profit)}</td>
          <td style="${tdNum}">${formatDailyInt(day.stockSellEnd)}</td>
          <td style="${tdNum} font-weight:600;">${formatDailyInt(day.totalAssetsEnd)}</td>
        </tr>`;

      if (isExp) {
        day.perOutlet.forEach(tt => {
          const ttInfo = typeof getJoEntityInfo === "function" ? getJoEntityInfo(tt.name, "tt", isMob) : { text: tt.name, color: "" };
          const ttBg = ttInfo.color ? `background:${ttInfo.color};` : "background:#f8fafc;";
          const ttProfColor = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");

          tbodyHtml += `
            <tr style="background:#f8fafc;">
              <td style="${tdBase} ${ttBg} font-weight:500;">${ttInfo.text}</td>
              <td style="${tdNum}">${String(tt.markupPct).replace(".", ",")}%</td>
              <td style="${tdNum}">${formatDailyInt(tt.kasa)}</td>
              <td style="${tdNum}">${formatDailyInt(tt.zp)}</td>
              <td style="${tdNum}">${formatDailyInt(tt.expenses)}</td>
              <td style="${tdNum} color:${ttProfColor};">${formatDailyInt(tt.profit)}</td>
              <td style="${tdNum}">${formatDailyInt(tt.stockSellEnd)}</td>
              <td style="${tdNum} color:#94a3b8;">—</td>
            </tr>`;
        });

        if (hasGenExpRow) {
          tbodyHtml += `
            <tr style="background:#fef2f2;">
              <td style="${tdBase} color:#991b1b;">Загальні витрати</td>
              <td style="${tdNum} color:#94a3b8;">—</td>
              <td style="${tdNum} color:#94a3b8;">—</td>
              <td style="${tdNum} color:#94a3b8;">—</td>
              <td style="${tdNum} color:#dc2626;">${formatDailyInt(day.generalExpenses)}</td>
              <td style="${tdNum} color:#dc2626;">${formatDailyInt(-day.generalExpenses)}</td>
              <td style="${tdNum} color:#94a3b8;">—</td>
              <td style="${tdNum} color:#94a3b8;">—</td>
            </tr>`;
        }
      }
    });

    const periodProfitColor = Math.round(periodProfit) < 0 ? "#dc2626" : (Math.round(periodProfit) > 0 ? "#16a34a" : "#0f172a");
    tbodyHtml += `
      <tr style="background:#f1f5f9; font-weight:700;">
        <td colspan="2" style="${tdBase}">Разом за період</td>
        <td style="${tdNum}">—</td>
        <td style="${tdNum}">${formatDailyInt(periodKasa)}</td>
        <td style="${tdNum}">${formatDailyInt(periodZp)}</td>
        <td style="${tdNum}">${formatDailyInt(periodExp)}</td>
        <td style="${tdNum} color:${periodProfitColor};">${formatDailyInt(periodProfit)}</td>
        <td style="${tdNum}">—</td>
        <td style="${tdNum}">—</td>
      </tr>`;
  }

  const wrapStyle = isMob
    ? "overflow:auto; max-height:calc(100vh - 200px); border:1px solid #000; border-radius:8px;"
    : "overflow-x:auto; overflow-y:auto; max-height:calc(100vh - 200px); border:1px solid #000; border-radius:8px;";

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
      ${hasDateFilter ? `<button type="button" class="btn btn-red" style="padding:6px 10px; font-size:13px;" onclick="resetDailyDateFilter()">Скинути дати</button>` : ""}
    </div>
    <div style="${wrapStyle}">
      <table style="width:100%; min-width:860px; margin:0; border-collapse:collapse; table-layout:fixed;">
        ${colGroupHtml}
        <thead>
          <tr>
            <th style="${thStyle}">Дата</th>
            <th style="${thStyle}">Точка</th>
            <th style="${thStyle}">Націнка,<br>%</th>
            <th style="${thStyle}">Каса</th>
            <th style="${thStyle}">ЗП,<br>грн</th>
            <th style="${thStyle}">Витрати,<br>грн</th>
            <th style="${thStyle}">Заробіток<br>за день</th>
            <th style="${thStyle}">Залишок в<br>прод. цінах</th>
            <th style="${thStyle}">Залишок +<br>гроші в гаманцях</th>
          </tr>
        </thead>
        <tbody>
          ${tbodyHtml}
        </tbody>
      </table>
    </div>`;
}
