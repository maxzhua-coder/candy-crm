let dailyFilters = {
  dateFrom: "",
  dateTo: "",
  sortOrder: "desc",
  expandedDates: {}
};

function toggleDailySortOrder() {
  dailyFilters.sortOrder = dailyFilters.sortOrder === "desc" ? "asc" : "desc";
  renderDailyReport();
}

function toggleDailyExpand(dateIso) {
  if (dailyFilters.expandedDates[dateIso]) {
    delete dailyFilters.expandedDates[dateIso];
  } else {
    dailyFilters.expandedDates[dateIso] = true;
  }
  renderDailyReport();
}

function fmtDailyInt(v) {
  const n = Math.round(+v || 0);
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function fmtDailyPct(coef) {
  const pct = ((+coef || 1.4) - 1) * 100;
  const rounded = Math.round(pct * 10) / 10;
  return (Number.isInteger(rounded) ? rounded.toString() : rounded.toFixed(1).replace(".", ",")) + "%";
}

function renderDailyReport() {
  const el = document.getElementById("tabDaily");
  if (!el) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : (window.innerWidth <= 768);
  const posted = (journal || [])
    .filter(j => j.status === "posted")
    .sort((a, b) => a.op_date.localeCompare(b.op_date) || (a.id - b.id));

  const ttList = (allOutlets || []).filter(o => o.is_active !== false);
  const activeTtNames = ttList.map(o => o.name);

  let ttStockSell = {};
  let ttCoefBuy = {};
  let ttCoefSell = {};
  let userBalances = {};

  (allOutlets || []).forEach(o => {
    ttStockSell[o.name] = 0;
    ttCoefBuy[o.name] = 0;
    ttCoefSell[o.name] = 0;
  });
  (allUsers || []).forEach(u => {
    userBalances[u.display_name] = 0;
  });

  const byDate = {};
  posted.forEach(j => {
    if (!byDate[j.op_date]) byDate[j.op_date] = [];
    byDate[j.op_date].push(j);
  });

  const allDatesAsc = Object.keys(byDate).sort();
  const dailyRows = [];

  allDatesAsc.forEach(d => {
    const ops = byDate[d];
    let dayData = {
      date: d,
      tt: {},
      genExp: 0,
      totalCash: 0,
      totalSalary: 0,
      totalExp: 0,
      totalProfit: 0,
      totalStockEnd: 0,
      totalWalletsEnd: 0,
      totalCombined: 0,
      avgCoef: 1.4
    };

    ttList.forEach(o => {
      const c = ttCoefBuy[o.name] > 0 ? (ttCoefSell[o.name] / ttCoefBuy[o.name]) : 1.4;
      dayData.tt[o.name] = {
        name: o.name,
        color: o.color || "#f8fafc",
        coef: c,
        cash: 0,
        salary: 0,
        exp: 0,
        loss: 0,
        profit: 0,
        stockEnd: 0
      };
    });

    ops.forEach(j => {
      if (j.op_type === "Закупівля" || j.op_type === "Стартовий залишок товару") {
        const to = j.outlet_to;
        if (to) {
          ttStockSell[to] = (ttStockSell[to] || 0) + (+j.amount_sell || 0);
          ttCoefSell[to] = (ttCoefSell[to] || 0) + (+j.amount_sell || 0);
          ttCoefBuy[to] = (ttCoefBuy[to] || 0) + (+j.amount_buy || 0);
        }
        if (j.op_type === "Закупівля" && j.responsible && j.responsible !== "Борг" && j.responsible !== "Аванс") {
          userBalances[j.responsible] = (userBalances[j.responsible] || 0) - (+j.amount_buy || 0);
        }
      } else if (j.op_type === "Переміщення") {
        const from = j.outlet_from;
        const to = j.outlet_to;
        const sellFrom = +j.amount_sell || 0;
        const sellTo = +j.amount_sell_to || sellFrom;
        if (from) ttStockSell[from] = (ttStockSell[from] || 0) - sellFrom;
        if (to) {
          ttStockSell[to] = (ttStockSell[to] || 0) + sellTo;
          ttCoefSell[to] = (ttCoefSell[to] || 0) + sellTo;
          ttCoefBuy[to] = (ttCoefBuy[to] || 0) + (+j.amount_buy || 0);
        }
      } else if (j.op_type === "Каса дня") {
        const from = j.outlet_from;
        const cash = +j.amount_cash || 0;
        const cashless = +j.amount_cashless || 0;
        const rev = cash + cashless;
        const sal = +j.salary_accrued || 0;
        if (from) {
          ttStockSell[from] = (ttStockSell[from] || 0) - rev;
          if (dayData.tt[from]) {
            dayData.tt[from].cash += rev;
            dayData.tt[from].salary += sal;
          }
        }
        if (j.responsible) {
          userBalances[j.responsible] = (userBalances[j.responsible] || 0) + cash;
        }
        const adminU = (allUsers || []).find(u => u.role === "admin");
        if (adminU && cashless > 0) {
          userBalances[adminU.display_name] = (userBalances[adminU.display_name] || 0) + cashless;
        }
      } else if (j.op_type === "Спецціна") {
        const from = j.outlet_from;
        const got = +j.amount_cash || 0;
        const retail = +j.amount_sell || 0;
        if (from) {
          ttStockSell[from] = (ttStockSell[from] || 0) - retail;
          if (dayData.tt[from]) {
            const c = ttCoefBuy[from] > 0 ? (ttCoefSell[from] / ttCoefBuy[from]) : 1.4;
            const cost = retail / c;
            dayData.tt[from].cash += got;
            dayData.tt[from].loss += (cost - got);
          }
        }
        if (j.responsible) {
          userBalances[j.responsible] = (userBalances[j.responsible] || 0) + got;
        }
      } else if (j.op_type === "Списання" || j.op_type === "Списання (грн)") {
        const from = j.outlet_from;
        const retail = +j.amount_sell || 0;
        if (from) {
          ttStockSell[from] = (ttStockSell[from] || 0) - retail;
          if (dayData.tt[from]) {
            const c = ttCoefBuy[from] > 0 ? (ttCoefSell[from] / ttCoefBuy[from]) : 1.4;
            dayData.tt[from].loss += (retail / c);
          }
        }
      } else if (j.op_type === "Витрата") {
        const from = j.outlet_from;
        const amt = +j.amount_cash || 0;
        if (from && dayData.tt[from]) {
          dayData.tt[from].exp += amt;
        } else {
          dayData.genExp += amt;
        }
        if (j.responsible) {
          userBalances[j.responsible] = (userBalances[j.responsible] || 0) - amt;
        }
      } else if (j.op_type === "Виплата ЗП") {
        if (j.responsible) {
          userBalances[j.responsible] = (userBalances[j.responsible] || 0) - (+j.amount_cash || 0);
        }
      } else if (j.op_type === "Опл. пост." || j.op_type === "Аванс під товар") {
        if (j.responsible) {
          userBalances[j.responsible] = (userBalances[j.responsible] || 0) - (+j.amount_buy || 0);
        }
      } else if (j.op_type === "Передача коштів") {
        const amt = +j.amount_cash || 0;
        if (j.responsible) userBalances[j.responsible] = (userBalances[j.responsible] || 0) - amt;
        if (j.seller) userBalances[j.seller] = (userBalances[j.seller] || 0) + amt;
      } else if (j.op_type === "Виведення коштів") {
        if (j.responsible) {
          userBalances[j.responsible] = (userBalances[j.responsible] || 0) - (+j.amount_cash || 0);
        }
      } else if (j.op_type === "Стартовий залишок коштів") {
        if (j.responsible) {
          userBalances[j.responsible] = (userBalances[j.responsible] || 0) + (+j.amount_cash || 0);
        }
      }
    });

    let sumCoef = 0;
    let countCoef = 0;

    activeTtNames.forEach(name => {
      const t = dayData.tt[name];
      const curCoef = ttCoefBuy[name] > 0 ? (ttCoefSell[name] / ttCoefBuy[name]) : 1.4;
      t.coef = curCoef;
      const grossProfit = t.cash - (t.cash / curCoef);
      t.profit = grossProfit - t.salary - t.exp - t.loss;
      t.stockEnd = ttStockSell[name] || 0;

      dayData.totalCash += t.cash;
      dayData.totalSalary += t.salary;
      dayData.totalExp += t.exp;
      dayData.totalProfit += t.profit;
      dayData.totalStockEnd += t.stockEnd;

      sumCoef += curCoef;
      countCoef += 1;
    });

    dayData.totalExp += dayData.genExp;
    dayData.totalProfit -= dayData.genExp;
    dayData.avgCoef = countCoef > 0 ? (sumCoef / countCoef) : 1.4;

    Object.keys(userBalances).forEach(k => {
      dayData.totalWalletsEnd += (userBalances[k] || 0);
    });
    dayData.totalCombined = dayData.totalStockEnd + dayData.totalWalletsEnd;

    dailyRows.push(dayData);
  });

  const filtered = dailyRows.filter(r => {
    if (dailyFilters.dateFrom && r.date < dailyFilters.dateFrom) return false;
    if (dailyFilters.dateTo && r.date > dailyFilters.dateTo) return false;
    return true;
  });

  if (dailyFilters.sortOrder === "desc") {
    filtered.sort((a, b) => b.date.localeCompare(a.date));
  } else {
    filtered.sort((a, b) => a.date.localeCompare(b.date));
  }

  let periodCash = 0, periodSal = 0, periodExp = 0, periodProf = 0;
  filtered.forEach(r => {
    periodCash += r.totalCash;
    periodSal += r.totalSalary;
    periodExp += r.totalExp;
    periodProf += r.totalProfit;
  });

  const sortBtnLabel = dailyFilters.sortOrder === "desc" ? "↓ Спочатку нові" : "↑ Спочатку старі";
  const fontSz = isMob ? "13px" : "13px";
  const padCell = isMob ? "9px 6px" : "8px 8px";
  const bdMain = "1px solid #94a3b8";
  const bdGroup = "2px solid #475569";

  const colgroupHtml = `
    <colgroup>
      <col style="width:${isMob ? '106px' : '116px'};">
      <col style="width:${isMob ? '96px' : '125px'};">
      <col style="width:${isMob ? '86px' : '105px'};">
      <col style="width:${isMob ? '86px' : '105px'};">
      <col style="width:${isMob ? '86px' : '105px'};">
      <col style="width:${isMob ? '86px' : '105px'};">
      <col style="width:${isMob ? '86px' : '105px'};">
      <col style="width:${isMob ? '86px' : '105px'};">
      <col style="width:${isMob ? '86px' : '105px'};">
    </colgroup>`;

  const rowsHtml = filtered.map(r => {
    const isExp = !!dailyFilters.expandedDates[r.date];
    const arrow = isExp ? "▼" : "▶";
    const profColor = r.totalProfit > 0 ? "#16a34a" : (r.totalProfit < 0 ? "#dc2626" : "#1e293b");
    const rowSpanCount = isExp ? (1 + activeTtNames.length + (r.genExp !== 0 ? 1 : 0)) : 1;
    const bottomRowBorder = isExp ? bdMain : bdGroup;

    let blockHtml = `
      <tr onclick="toggleDailyExpand('${r.date}')" style="cursor:pointer; background:#f8fafc; font-weight:700;">
        <td rowspan="${rowSpanCount}" style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; vertical-align:middle; text-align:center; white-space:nowrap; background:#fff; color:#1e293b;">${arrow} ${fmtDate(r.date)}</td>
        <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bottomRowBorder}; color:#2563eb; white-space:nowrap;">Усі точки</td>
        <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bottomRowBorder}; text-align:right;">${fmtDailyPct(r.avgCoef)}</td>
        <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bottomRowBorder}; text-align:right;">${fmtDailyInt(r.totalCash)}</td>
        <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bottomRowBorder}; text-align:right;">${fmtDailyInt(r.totalSalary)}</td>
        <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bottomRowBorder}; text-align:right;">${fmtDailyInt(r.totalExp)}</td>
        <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bottomRowBorder}; text-align:right; color:${profColor};">${fmtDailyInt(r.totalProfit)}</td>
        <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bottomRowBorder}; text-align:right;">${fmtDailyInt(r.totalStockEnd)}</td>
        <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bottomRowBorder}; text-align:right;">${fmtDailyInt(r.totalCombined)}</td>
      </tr>`;

    if (isExp) {
      activeTtNames.forEach((name, idx) => {
        const t = r.tt[name];
        const isLastRow = (idx === activeTtNames.length - 1) && (r.genExp === 0);
        const bBot = isLastRow ? bdGroup : bdMain;
        const pCol = t.profit > 0 ? "#16a34a" : (t.profit < 0 ? "#dc2626" : "#64748b");
        blockHtml += `
          <tr style="background:#ffffff;">
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bBot}; background:${t.color}; font-weight:600; white-space:nowrap;">${t.name}</td>
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bBot}; text-align:right;">${fmtDailyPct(t.coef)}</td>
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bBot}; text-align:right;">${fmtDailyInt(t.cash)}</td>
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bBot}; text-align:right;">${fmtDailyInt(t.salary)}</td>
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bBot}; text-align:right;">${fmtDailyInt(t.exp)}</td>
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bBot}; text-align:right; font-weight:600; color:${pCol};">${fmtDailyInt(t.profit)}</td>
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bBot}; text-align:right;">${fmtDailyInt(t.stockEnd)}</td>
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bBot}; text-align:right; color:#94a3b8;">—</td>
          </tr>`;
      });

      if (r.genExp !== 0) {
        blockHtml += `
          <tr style="background:#fff7ed;">
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; font-weight:600; color:#9a3412; white-space:nowrap;">Загальні</td>
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:right; color:#94a3b8;">—</td>
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:right; color:#94a3b8;">—</td>
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:right; color:#94a3b8;">—</td>
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:right; color:#c2410c;">${fmtDailyInt(r.genExp)}</td>
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:right; font-weight:600; color:#dc2626;">${fmtDailyInt(-r.genExp)}</td>
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:right; color:#94a3b8;">—</td>
            <td style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:right; color:#94a3b8;">—</td>
          </tr>`;
      }
    }
    return blockHtml;
  }).join("");

  const periodProfColor = periodProf > 0 ? "#16a34a" : (periodProf < 0 ? "#dc2626" : "#1e293b");

  el.innerHTML = `
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
        <h3 style="margin:0;">Зведений звіт по днях</h3>
      </div>

      <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin-bottom:12px;">
        <div style="display:flex; align-items:center; gap:4px;">
          <span style="font-size:12px; color:#64748b; font-weight:600;">З</span>
          <input type="date" style="width:${isMob ? '130px' : '142px'}; margin:0; padding:6px 8px;" value="${dailyFilters.dateFrom}" onchange="dailyFilters.dateFrom=this.value; renderDailyReport()">
        </div>
        <div style="display:flex; align-items:center; gap:4px;">
          <span style="font-size:12px; color:#64748b; font-weight:600;">По</span>
          <input type="date" style="width:${isMob ? '130px' : '142px'}; margin:0; padding:6px 8px;" value="${dailyFilters.dateTo}" onchange="dailyFilters.dateTo=this.value; renderDailyReport()">
        </div>
        <button type="button" class="btn btn-gray" style="padding:7px 10px; font-size:12px; white-space:nowrap;" onclick="toggleDailySortOrder()">${sortBtnLabel}</button>
        ${(dailyFilters.dateFrom || dailyFilters.dateTo) ? `<button type="button" class="btn btn-gray" style="padding:7px 10px; font-size:12px;" onclick="dailyFilters.dateFrom=''; dailyFilters.dateTo=''; renderDailyReport()">Скинути</button>` : ""}
      </div>

      <div style="overflow-x:auto; border:1px solid #64748b; border-radius:10px; background:#fff;">
        <table style="width:100%; min-width:${isMob ? '790px' : '956px'}; table-layout:fixed; border-collapse:collapse; font-size:${fontSz};">
          ${colgroupHtml}
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:center;">Дата</th>
              <th style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:center;">Точка</th>
              <th style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:center;">Націнка,<br>%</th>
              <th style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:center;">Каса</th>
              <th style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:center;">ЗП,<br>грн</th>
              <th style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:center;">Витрати,<br>грн</th>
              <th style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:center;">Заробіток<br>за день</th>
              <th style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:center;">Залишок в<br>прод. цінах</th>
              <th style="padding:${padCell}; border:${bdMain}; border-bottom:${bdGroup}; text-align:center;">Залишок +<br>гроші в гаманцях</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || `<tr><td colspan="9" style="text-align:center; padding:16px; color:#64748b;">Немає проведених операцій за обраний період</td></tr>`}
          </tbody>
          ${filtered.length ? `
          <tfoot>
            <tr style="background:#e2e8f0; font-weight:700;">
              <td colspan="3" style="padding:${padCell}; border:${bdMain}; border-top:${bdGroup};">Разом за період</td>
              <td style="padding:${padCell}; border:${bdMain}; border-top:${bdGroup}; text-align:right;">${fmtDailyInt(periodCash)}</td>
              <td style="padding:${padCell}; border:${bdMain}; border-top:${bdGroup}; text-align:right;">${fmtDailyInt(periodSal)}</td>
              <td style="padding:${padCell}; border:${bdMain}; border-top:${bdGroup}; text-align:right;">${fmtDailyInt(periodExp)}</td>
              <td style="padding:${padCell}; border:${bdMain}; border-top:${bdGroup}; text-align:right; color:${periodProfColor};">${fmtDailyInt(periodProf)}</td>
              <td style="padding:${padCell}; border:${bdMain}; border-top:${bdGroup}; text-align:right; color:#64748b;">—</td>
              <td style="padding:${padCell}; border:${bdMain}; border-top:${bdGroup}; text-align:right; color:#64748b;">—</td>
            </tr>
          </tfoot>` : ""}
        </table>
      </div>
    </div>`;
}
