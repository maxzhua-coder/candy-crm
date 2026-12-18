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
  if (dailyViewState.expandedDates[dateStr]) {
    delete dailyViewState.expandedDates[dateStr];
  } else {
    dailyViewState.expandedDates[dateStr] = true;
  }
  renderDailyReport();
}

function getCoefOnDate(ttName, onDate, allPosted) {
  let s = 0, b = 0;
  allPosted.forEach(j => {
    if ((j.op_date || "") > onDate) return;
    if (j.outlet_to === ttName && ["Закупівля", "Стартовий залишок товару"].includes(j.op_type)) {
      s += +j.amount_sell || 0;
      b += +j.amount_buy || 0;
    }
    if (j.outlet_to === ttName && j.op_type === "Переміщення") {
      s += (+j.amount_sell_to || +j.amount_sell || 0);
      b += +j.amount_buy || 0;
    }
  });
  return b > 0 ? (s / b) : 1.4;
}

function calcWalletsTotalOnDate(onDate, allPosted) {
  const walletMap = {};
  (users || []).forEach(u => {
    walletMap[u.display_name] = 0;
  });

  allPosted.forEach(j => {
    if ((j.op_date || "") > onDate) return;
    const op = j.op_type || "";
    const resp = j.responsible;
    const cash = +j.amount_cash || 0;
    const cashless = +j.amount_cashless || 0;

    if (op === "Стартовий залишок грошей") {
      if (resp) walletMap[resp] = (walletMap[resp] || 0) + cash;
    } else if (op === "Каса" || op === "Каса б/г") {
      if (resp) walletMap[resp] = (walletMap[resp] || 0) + cash + cashless;
    } else if (op === "Витрата") {
      if (resp && resp !== "Каса") {
        walletMap[resp] = (walletMap[resp] || 0) - cash;
      }
    } else if (op === "Закупівля") {
      if (resp && resp !== "Борг" && resp !== "Аванс") {
        walletMap[resp] = (walletMap[resp] || 0) - (+j.amount_buy || 0);
      }
    } else if (op === "Опл. пост.") {
      if (resp) walletMap[resp] = (walletMap[resp] || 0) - cash;
    } else if (op === "Виплата ЗП") {
      if (resp) walletMap[resp] = (walletMap[resp] || 0) - cash;
    } else if (op === "Передача коштів") {
      if (j.outlet_from) walletMap[j.outlet_from] = (walletMap[j.outlet_from] || 0) - cash;
      if (j.outlet_to) walletMap[j.outlet_to] = (walletMap[j.outlet_to] || 0) + cash;
    } else if (op === "Виведення коштів") {
      if (resp) walletMap[resp] = (walletMap[resp] || 0) - cash;
    } else if (op === "Спецціна") {
      if (resp) walletMap[resp] = (walletMap[resp] || 0) + cash;
    }
  });

  let total = 0;
  Object.keys(walletMap).forEach(k => {
    total += walletMap[k];
  });
  return +total.toFixed(2);
}

function buildDailyReportData() {
  const posted = (journal || [])
    .filter(j => j.status === "posted" && j.op_date)
    .slice()
    .sort((a, b) => (a.op_date || "").localeCompare(b.op_date || "") || (a.id || 0) - (b.id || 0));

  const datesSet = new Set();
  posted.forEach(j => datesSet.add(j.op_date));
  const allDatesAsc = Array.from(datesSet).sort((a, b) => a.localeCompare(b));

  const ttNames = (allOutlets || []).map(o => o.name);
  const runningStock = {};
  ttNames.forEach(name => { runningStock[name] = 0; });

  const byDateOps = {};
  posted.forEach(j => {
    if (!byDateOps[j.op_date]) byDateOps[j.op_date] = [];
    byDateOps[j.op_date].push(j);
  });

  const dailyRows = [];

  allDatesAsc.forEach(dateStr => {
    const ops = byDateOps[dateStr] || [];
    const ttStats = {};
    ttNames.forEach(name => {
      const coef = getCoefOnDate(name, dateStr, posted);
      ttStats[name] = {
        tt: name,
        coef,
        markupPct: +((coef - 1) * 100).toFixed(1),
        revenue: 0,
        salary: 0,
        expenses: 0,
        specDiff: 0,
        writeoffCost: 0,
        profit: 0,
        stockEnd: 0,
        hasActivity: false
      };
    });

    let commonExpenses = 0;
    const shiftsByTtSeller = {};

    ops.forEach(j => {
      const op = j.op_type || "";
      const fromTt = j.outlet_from || "";
      const toTt = j.outlet_to || "";

      if (op === "Стартовий залишок товару" || op === "Закупівля") {
        if (toTt && runningStock[toTt] !== undefined) {
          runningStock[toTt] = +(runningStock[toTt] + (+j.amount_sell || 0)).toFixed(2);
          if (ttStats[toTt]) ttStats[toTt].hasActivity = true;
        }
      } else if (op === "Переміщення") {
        const sellFrom = +j.amount_sell || 0;
        const sellTo = +j.amount_sell_to || sellFrom;
        if (fromTt && runningStock[fromTt] !== undefined) {
          runningStock[fromTt] = +(runningStock[fromTt] - sellFrom).toFixed(2);
          if (ttStats[fromTt]) ttStats[fromTt].hasActivity = true;
        }
        if (toTt && runningStock[toTt] !== undefined) {
          runningStock[toTt] = +(runningStock[toTt] + sellTo).toFixed(2);
          if (ttStats[toTt]) ttStats[toTt].hasActivity = true;
        }
      } else if (op === "Каса" || op === "Каса б/г") {
        const rev = (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        if (fromTt && runningStock[fromTt] !== undefined) {
          runningStock[fromTt] = +(runningStock[fromTt] - rev).toFixed(2);
        }
        if (fromTt && ttStats[fromTt]) {
          ttStats[fromTt].revenue = +(ttStats[fromTt].revenue + rev).toFixed(2);
          ttStats[fromTt].hasActivity = true;
          if (j.seller) {
            const sKey = `${fromTt}__${j.seller}`;
            shiftsByTtSeller[sKey] = (shiftsByTtSeller[sKey] || 0) + rev;
          }
        }
      } else if (op === "Витрата") {
        const expAmt = +j.amount_cash || 0;
        if (fromTt && ttStats[fromTt]) {
          ttStats[fromTt].expenses = +(ttStats[fromTt].expenses + expAmt).toFixed(2);
          ttStats[fromTt].hasActivity = true;
        } else {
          commonExpenses = +(commonExpenses + expAmt).toFixed(2);
        }
      } else if (op === "Спецціна") {
        const sellVal = +j.amount_sell || 0;
        const cashGot = +j.amount_cash || 0;
        if (fromTt && runningStock[fromTt] !== undefined) {
          runningStock[fromTt] = +(runningStock[fromTt] - sellVal).toFixed(2);
        }
        if (fromTt && ttStats[fromTt]) {
          const coef = ttStats[fromTt].coef || 1.4;
          const costVal = +(sellVal / coef).toFixed(2);
          ttStats[fromTt].specDiff = +(ttStats[fromTt].specDiff + (cashGot - costVal)).toFixed(2);
          ttStats[fromTt].hasActivity = true;
        }
      } else if (op === "Списання" || op === "Списання (грн)") {
        const sellVal = +j.amount_sell || 0;
        if (fromTt && runningStock[fromTt] !== undefined) {
          runningStock[fromTt] = +(runningStock[fromTt] - sellVal).toFixed(2);
        }
        if (fromTt && ttStats[fromTt]) {
          const coef = ttStats[fromTt].coef || 1.4;
          const costVal = +(sellVal / coef).toFixed(2);
          ttStats[fromTt].writeoffCost = +(ttStats[fromTt].writeoffCost + costVal).toFixed(2);
          ttStats[fromTt].hasActivity = true;
        }
      }
    });

    Object.keys(shiftsByTtSeller).forEach(sKey => {
      const [ttName, sellerName] = sKey.split("__");
      const rev = shiftsByTtSeller[sKey];
      const sellerObj = (allSellers || []).find(s => s.name === sellerName);
      if (sellerObj && ttStats[ttName] && typeof getSellerRateOnDate === "function" && typeof calcShiftSalaryFromRate === "function") {
        const rateObj = getSellerRateOnDate(sellerObj.id, dateStr);
        const sal = calcShiftSalaryFromRate(rateObj, rev);
        ttStats[ttName].salary = +(ttStats[ttName].salary + sal).toFixed(2);
      }
    });

    let dayRev = 0, daySal = 0, dayExp = commonExpenses, dayProfit = -commonExpenses, dayStockEnd = 0;
    let weightedCoefSum = 0, activeTtCount = 0;

    const ttRows = [];
    ttNames.forEach(name => {
      const st = ttStats[name];
      st.stockEnd = +(runningStock[name] || 0).toFixed(2);

      const grossMargin = st.revenue - (st.revenue / (st.coef || 1.4));
      st.profit = +(grossMargin - st.salary - st.expenses + st.specDiff - st.writeoffCost).toFixed(2);

      dayRev = +(dayRev + st.revenue).toFixed(2);
      daySal = +(daySal + st.salary).toFixed(2);
      dayExp = +(dayExp + st.expenses).toFixed(2);
      dayProfit = +(dayProfit + st.profit).toFixed(2);
      dayStockEnd = +(dayStockEnd + st.stockEnd).toFixed(2);

      const isActiveTt = (outlets || []).some(o => o.name === name);
      if (isActiveTt || st.hasActivity || Math.abs(st.stockEnd) > 0.01) {
        weightedCoefSum += st.markupPct;
        activeTtCount++;
        ttRows.push(st);
      }
    });

    const avgMarkup = activeTtCount > 0 ? +(weightedCoefSum / activeTtCount).toFixed(1) : 0;
    const walletsEnd = calcWalletsTotalOnDate(dateStr, posted);
    const totalAssetsEnd = +(dayStockEnd + walletsEnd).toFixed(2);

    dailyRows.push({
      date: dateStr,
      avgMarkup,
      revenue: dayRev,
      salary: daySal,
      expenses: dayExp,
      commonExpenses,
      profit: dayProfit,
      stockEnd: dayStockEnd,
      walletsEnd,
      totalAssetsEnd,
      ttRows
    });
  });

  return dailyRows;
}

function renderDailyReport() {
  const container = document.getElementById("tabDaily");
  if (!container) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const allDays = buildDailyReportData();

  let filtered = allDays.filter(d => {
    if (dailyViewState.dateFrom && d.date < dailyViewState.dateFrom) return false;
    if (dailyViewState.dateTo && d.date > dailyViewState.dateTo) return false;
    return true;
  });

  if (dailyViewState.sortOrder === "desc") {
    filtered = filtered.slice().reverse();
  }

  const sortBtnText = dailyViewState.sortOrder === "desc" ? "↓ Спочатку нові" : "↑ Спочатку старі";
  const hasDateFilter = !!(dailyViewState.dateFrom || dailyViewState.dateTo);

  const controlsHtml = `
    <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:12px;">
      <div style="display:flex; align-items:center; gap:4px;">
        <span style="font-size:13px; color:#475569;">З</span>
        <input type="date" value="${dailyViewState.dateFrom}" onchange="dailyViewState.dateFrom=this.value; renderDailyReport();" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1;">
      </div>
      <div style="display:flex; align-items:center; gap:4px;">
        <span style="font-size:13px; color:#475569;">По</span>
        <input type="date" value="${dailyViewState.dateTo}" onchange="dailyViewState.dateTo=this.value; renderDailyReport();" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1;">
      </div>
      <button type="button" class="btn btn-gray" style="padding:5px 10px; font-size:13px;" onclick="toggleDailySortOrder()">${sortBtnText}</button>
      ${hasDateFilter ? `<button type="button" class="btn btn-red" style="padding:5px 10px; font-size:13px;" onclick="resetDailyDateFilter()">Скинути дати</button>` : ""}
    </div>`;

  const pad = isMob ? "padding:7px 5px; font-size:12px;" : "padding:7px 8px; font-size:13px;";
  const numFmt = v => {
    const n = Math.round(+v || 0);
    return n === 0 ? "0" : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  };

  let sumRev = 0, sumSal = 0, sumExp = 0, sumProfit = 0;
  filtered.forEach(d => {
    sumRev += d.revenue;
    sumSal += d.salary;
    sumExp += d.expenses;
    sumProfit += d.profit;
  });

  const rowsHtml = filtered.length === 0
    ? `<tr><td colspan="9" style="${pad} border:1px solid #000; text-align:center; color:#64748b;">Немає проведених операцій за обраний період</td></tr>`
    : filtered.map(d => {
        const isExp = !!dailyViewState.expandedDates[d.date];
        const arrow = isExp ? "▼" : "▶";
        const profColor = Math.round(d.profit) > 0 ? "#15803d" : (Math.round(d.profit) < 0 ? "#dc2626" : "#0f172a");
        const mainBg = isExp ? "background:#eff6ff;" : "background:#ffffff;";

        let block = `<tr style="${mainBg} font-weight:600; cursor:pointer;" onclick="toggleDailyExpand('${d.date}')">
          <td style="${pad} border:1px solid #000; white-space:nowrap;">${arrow} ${fmtDate(d.date)}</td>
          <td style="${pad} border:1px solid #000; white-space:nowrap; color:#1e40af;">${isMob ? "Всі ТТ" : "Усі точки"}</td>
          <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap;">${String(d.avgMarkup).replace(".", ",")}%</td>
          <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap;">${numFmt(d.revenue)}</td>
          <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap;">${numFmt(d.salary)}</td>
          <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap;">${numFmt(d.expenses)}</td>
          <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap; font-weight:700; color:${profColor};">${numFmt(d.profit)}</td>
          <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap;">${numFmt(d.stockEnd)}</td>
          <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap; font-weight:700;">${numFmt(d.totalAssetsEnd)}</td>
        </tr>`;

        if (isExp) {
          d.ttRows.forEach(t => {
            const ttInfo = getJoEntityInfo(t.tt, "tt", isMob);
            const ttBg = ttInfo.color ? `background:${ttInfo.color};` : "";
            const tProfColor = Math.round(t.profit) > 0 ? "#15803d" : (Math.round(t.profit) < 0 ? "#dc2626" : "#0f172a");
            block += `<tr style="background:#f8fafc;">
              <td style="${pad} border:1px solid #000; background:#f1f5f9;"></td>
              <td style="${pad} border:1px solid #000; white-space:nowrap; ${ttBg}">${ttInfo.text}</td>
              <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap;">${String(t.markupPct).replace(".", ",")}%</td>
              <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap;">${numFmt(t.revenue)}</td>
              <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap;">${numFmt(t.salary)}</td>
              <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap;">${numFmt(t.expenses)}</td>
              <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap; font-weight:600; color:${tProfColor};">${numFmt(t.profit)}</td>
              <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap;">${numFmt(t.stockEnd)}</td>
              <td style="${pad} border:1px solid #000; background:#f1f5f9; text-align:center; color:#94a3b8;">—</td>
            </tr>`;
          });

          if (Math.abs(d.commonExpenses) > 0.01) {
            block += `<tr style="background:#fffbeb;">
              <td style="${pad} border:1px solid #000; background:#f1f5f9;"></td>
              <td style="${pad} border:1px solid #000; white-space:nowrap; font-style:italic; color:#92400e;">Загальні витрати</td>
              <td style="${pad} border:1px solid #000; text-align:center; color:#94a3b8;">—</td>
              <td style="${pad} border:1px solid #000; text-align:center; color:#94a3b8;">—</td>
              <td style="${pad} border:1px solid #000; text-align:center; color:#94a3b8;">—</td>
              <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap; color:#dc2626;">${numFmt(d.commonExpenses)}</td>
              <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap; font-weight:600; color:#dc2626;">-${numFmt(d.commonExpenses)}</td>
              <td style="${pad} border:1px solid #000; text-align:center; color:#94a3b8;">—</td>
              <td style="${pad} border:1px solid #000; background:#f1f5f9; text-align:center; color:#94a3b8;">—</td>
            </tr>`;
          }
        }

        return block;
      }).join("");

  const totalProfColor = Math.round(sumProfit) > 0 ? "#15803d" : (Math.round(sumProfit) < 0 ? "#dc2626" : "#0f172a");
  const totalRowHtml = filtered.length > 0
    ? `<tr style="background:#e2e8f0; font-weight:700;">
        <td colspan="3" style="${pad} border:1px solid #000;">Разом за період</td>
        <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap;">${numFmt(sumRev)}</td>
        <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap;">${numFmt(sumSal)}</td>
        <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap;">${numFmt(sumExp)}</td>
        <td style="${pad} border:1px solid #000; text-align:right; white-space:nowrap; color:${totalProfColor};">${numFmt(sumProfit)}</td>
        <td style="${pad} border:1px solid #000; text-align:center; color:#64748b;">—</td>
        <td style="${pad} border:1px solid #000; text-align:center; color:#64748b;">—</td>
      </tr>`
    : "";

  const hMarkup = isMob ? "Нац.%" : "Націнка,<br>%";
  const hSalary = isMob ? "ЗП" : "ЗП,<br>грн";
  const hExp = isMob ? "Витр." : "Витрати,<br>грн";
  const hProfit = isMob ? "Зароб." : "Заробіток<br>за день";
  const hStock = isMob ? "Залиш." : "Залишок в<br>прод. цінах";
  const hTotal = isMob ? "Тов+Гроші" : "Залишок +<br>гроші в гаманцях";

  container.innerHTML = `
    <div class="card">
      <h3 style="margin-top:0; margin-bottom:10px;">Зведений звіт по днях</h3>
      ${controlsHtml}
      <div style="overflow-x:auto;">
        <table style="width:100%; border-collapse:collapse;">
          <tr style="background:#f1f5f9;">
            <th style="${pad} border:1px solid #000; text-align:center;">Дата</th>
            <th style="${pad} border:1px solid #000; text-align:center;">Точка</th>
            <th style="${pad} border:1px solid #000; text-align:center;">${hMarkup}</th>
            <th style="${pad} border:1px solid #000; text-align:center;">Каса</th>
            <th style="${pad} border:1px solid #000; text-align:center;">${hSalary}</th>
            <th style="${pad} border:1px solid #000; text-align:center;">${hExp}</th>
            <th style="${pad} border:1px solid #000; text-align:center;">${hProfit}</th>
            <th style="${pad} border:1px solid #000; text-align:center;">${hStock}</th>
            <th style="${pad} border:1px solid #000; text-align:center;">${hTotal}</th>
          </tr>
          ${rowsHtml}
          ${totalRowHtml}
        </table>
      </div>
    </div>
  `;
}
