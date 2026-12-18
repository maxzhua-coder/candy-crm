let dailyViewState = {
  dateFrom: "",
  dateTo: "",
  sortOrder: "desc",
  expandedDate: null
};

function getDailyOutletNet(ttName, dayOps) {
  let kasa = 0, buyCost = 0, exp = 0, sal = 0, specCash = 0, specSell = 0, writeoffSell = 0;

  dayOps.forEach(j => {
    const op = j.op_type || "";
    if ((op === "Каса" || op === "Каса б/г") && j.outlet_from === ttName) {
      kasa += (+j.amount_cash || 0) + (+j.amount_cashless || 0);
      buyCost += (+j.amount_buy || 0);
      sal += (+j.salary_accrued || 0);
    } else if (op === "Витрата" && j.outlet_from === ttName) {
      exp += (+j.amount_cash || 0);
    } else if (op === "Спецціна" && j.outlet_from === ttName) {
      specCash += (+j.amount_cash || 0);
      specSell += (+j.amount_sell || 0);
      buyCost += (+j.amount_buy || 0);
    } else if ((op === "Списання" || op === "Списання (грн)") && j.outlet_from === ttName) {
      writeoffSell += (+j.amount_sell || 0);
      buyCost += (+j.amount_buy || 0);
    }
  });

  const gross = kasa + specCash - buyCost;
  const net = +(gross - exp - sal).toFixed(2);

  return {
    kasa: +kasa.toFixed(2),
    specCash: +specCash.toFixed(2),
    specSell: +specSell.toFixed(2),
    writeoffSell: +writeoffSell.toFixed(2),
    buyCost: +buyCost.toFixed(2),
    exp: +exp.toFixed(2),
    sal: +sal.toFixed(2),
    net
  };
}

function toggleDailyDateDetail(dateStr) {
  dailyViewState.expandedDate = (dailyViewState.expandedDate === dateStr) ? null : dateStr;
  renderDailyReport();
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

function renderDailyReport() {
  const container = document.getElementById("tabDaily");
  if (!container) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const posted = (journal || []).filter(j => j.status === "posted");

  const activeTts = (outlets || []).slice().sort((a, b) => a.id - b.id);
  const relevantOps = ["Каса", "Каса б/г", "Витрата", "Спецціна", "Списання", "Списання (грн)"];

  const datesSet = new Set();
  posted.forEach(j => {
    if (j.op_date && relevantOps.includes(j.op_type)) {
      datesSet.add(j.op_date);
    }
  });

  let allDates = Array.from(datesSet).filter(d => {
    if (dailyViewState.dateFrom && d < dailyViewState.dateFrom) return false;
    if (dailyViewState.dateTo && d > dailyViewState.dateTo) return false;
    return true;
  }).sort((a, b) => dailyViewState.sortOrder === "desc" ? b.localeCompare(a) : a.localeCompare(b));

  const sortBtnText = dailyViewState.sortOrder === "desc" ? "↓ Спочатку нові" : "↑ Спочатку старі";
  const hasDateFilter = !!(dailyViewState.dateFrom || dailyViewState.dateTo);

  const controlsBar = `
    <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:10px;">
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

  const cellPad = isMob ? "padding:7px 6px; font-size:13px;" : "padding:7px 10px;";

  const ttHeaders = activeTts.map(t => {
    const info = typeof getJoEntityInfo === "function" ? getJoEntityInfo(t.name, "tt", isMob) : { text: t.name, color: "" };
    const bg = info.color ? `background:${info.color};` : "background:#f1f5f9;";
    return `<th style="${cellPad} border:1px solid #000; text-align:center; white-space:nowrap; ${bg}">${info.text}<br><span style="font-size:11px; font-weight:400; color:#475569;">зароб.</span></th>`;
  }).join("");

  let totalByTt = {};
  activeTts.forEach(t => { totalByTt[t.name] = 0; });
  let totalGenExp = 0;
  let totalNetAll = 0;

  const rowsHtml = allDates.length === 0
    ? `<tr><td colspan="${activeTts.length + 3}" style="${cellPad} border:1px solid #000; text-align:center; color:#64748b;">Немає проведених даних за обраний період</td></tr>`
    : allDates.map(d => {
        const dayOps = posted.filter(j => j.op_date === d);
        let daySum = 0;

        const ttCells = activeTts.map(t => {
          const stats = getDailyOutletNet(t.name, dayOps);
          totalByTt[t.name] = +(totalByTt[t.name] + stats.net).toFixed(2);
          daySum = +(daySum + stats.net).toFixed(2);
          const hasActivity = stats.kasa > 0 || stats.specCash > 0 || stats.exp > 0 || stats.sal > 0 || stats.writeoffSell > 0;
          const color = stats.net < 0 ? "#dc2626" : (stats.net > 0 ? "#15803d" : "#64748b");
          return `<td style="${cellPad} border:1px solid #000; text-align:right; white-space:nowrap; font-weight:600; color:${color};">${hasActivity ? formatWholeNum(stats.net) : "—"}</td>`;
        }).join("");

        let genExp = 0;
        dayOps.forEach(j => {
          if (j.op_type === "Витрата" && (!j.outlet_from || j.outlet_from === "Загальні")) {
            genExp += (+j.amount_cash || 0);
          }
        });
        genExp = +genExp.toFixed(2);
        totalGenExp = +(totalGenExp + genExp).toFixed(2);

        const dayNet = +(daySum - genExp).toFixed(2);
        totalNetAll = +(totalNetAll + dayNet).toFixed(2);

        const isExp = dailyViewState.expandedDate === d;
        const rowBg = isExp ? "background:#dbeafe;" : "";
        const netColor = dayNet < 0 ? "#dc2626" : (dayNet > 0 ? "#15803d" : "#0f172a");

        return `<tr style="cursor:pointer; ${rowBg}" onclick="toggleDailyDateDetail('${d}')" title="Натисніть для деталізації дня по точках">
          <td style="${cellPad} border:1px solid #000; white-space:nowrap; font-weight:600;">${isExp ? "▼ " : "▶ "}${fmtDate(d)}</td>
          ${ttCells}
          <td style="${cellPad} border:1px solid #000; text-align:right; white-space:nowrap; color:${genExp > 0 ? '#dc2626' : '#64748b'};">${genExp > 0 ? "−" + formatWholeNum(genExp) : "—"}</td>
          <td style="${cellPad} border:1px solid #000; text-align:right; white-space:nowrap; font-weight:700; color:${netColor};">${formatWholeNum(dayNet)}</td>
        </tr>`;
      }).join("");

  const totalTtCells = activeTts.map(t => {
    const val = totalByTt[t.name] || 0;
    const c = val < 0 ? "#dc2626" : (val > 0 ? "#15803d" : "#0f172a");
    return `<td style="${cellPad} border:1px solid #000; text-align:right; white-space:nowrap; color:${c};">${formatWholeNum(val)}</td>`;
  }).join("");

  const totalNetColor = totalNetAll < 0 ? "#dc2626" : (totalNetAll > 0 ? "#15803d" : "#0f172a");
  const totalRowHtml = allDates.length > 0 ? `
    <tr style="background:#f1f5f9; font-weight:700;">
      <td style="${cellPad} border:1px solid #000; white-space:nowrap;">Разом</td>
      ${totalTtCells}
      <td style="${cellPad} border:1px solid #000; text-align:right; white-space:nowrap; color:${totalGenExp > 0 ? '#dc2626' : '#0f172a'};">${totalGenExp > 0 ? "−" + formatWholeNum(totalGenExp) : "0"}</td>
      <td style="${cellPad} border:1px solid #000; text-align:right; white-space:nowrap; color:${totalNetColor};">${formatWholeNum(totalNetAll)}</td>
    </tr>` : "";

  let detailCardHtml = "";
  if (dailyViewState.expandedDate && allDates.includes(dailyViewState.expandedDate)) {
    const d = dailyViewState.expandedDate;
    const dayOps = posted.filter(j => j.op_date === d);

    const detRows = activeTts.map(t => {
      const s = getDailyOutletNet(t.name, dayOps);
      const info = typeof getJoEntityInfo === "function" ? getJoEntityInfo(t.name, "tt", isMob) : { text: t.name, color: "" };
      const bg = info.color ? `background:${info.color};` : "";
      const c = s.net < 0 ? "#dc2626" : (s.net > 0 ? "#15803d" : "#0f172a");
      return `<tr>
        <td style="${cellPad} border:1px solid #000; white-space:nowrap; font-weight:600; ${bg}">${info.text}</td>
        <td style="${cellPad} border:1px solid #000; text-align:right; white-space:nowrap;">${formatWholeNum(s.kasa + s.specCash)}</td>
        <td style="${cellPad} border:1px solid #000; text-align:right; white-space:nowrap; color:#475569;">${formatWholeNum(s.buyCost)}</td>
        <td style="${cellPad} border:1px solid #000; text-align:right; white-space:nowrap; color:#dc2626;">${s.exp > 0 ? formatWholeNum(s.exp) : "—"}</td>
        <td style="${cellPad} border:1px solid #000; text-align:right; white-space:nowrap; color:#dc2626;">${s.sal > 0 ? formatWholeNum(s.sal) : "—"}</td>
        <td style="${cellPad} border:1px solid #000; text-align:right; white-space:nowrap; font-weight:700; color:${c};">${formatWholeNum(s.net)}</td>
      </tr>`;
    }).join("");

    const genOps = dayOps.filter(j => j.op_type === "Витрата" && (!j.outlet_from || j.outlet_from === "Загальні"));
    const genListHtml = genOps.length > 0
      ? `<div style="margin-top:10px; font-size:13px; color:#334155;"><b>Загальні витрати за день:</b> ` + genOps.map(g => `${g.expense_category || "Витрата"} — <b>${formatWholeNum(g.amount_cash)} грн</b>${g.comment ? ' (' + g.comment + ')' : ''}`).join("; ") + `</div>`
      : "";

    detailCardHtml = `
      <div class="card" style="margin-top:14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px;">
          <h3 style="margin:0;">Деталізація за ${fmtDate(d)}</h3>
          <button type="button" class="btn btn-gray" style="padding:5px 10px;" onclick="toggleDailyDateDetail('${d}')">Згорнути</button>
        </div>
        <div style="overflow-x:auto;">
          <table class="tbl-compact" style="${isMob ? 'width:100%;' : 'width:auto; min-width:520px;'} border-collapse:collapse;">
            <tr>
              <th style="${cellPad} border:1px solid #000; text-align:center;">Точка</th>
              <th style="${cellPad} border:1px solid #000; text-align:center;">Виторг</th>
              <th style="${cellPad} border:1px solid #000; text-align:center;">Собів.</th>
              <th style="${cellPad} border:1px solid #000; text-align:center;">Витрати</th>
              <th style="${cellPad} border:1px solid #000; text-align:center;">ЗП</th>
              <th style="${cellPad} border:1px solid #000; text-align:center;">Заробіток</th>
            </tr>
            ${detRows}
          </table>
        </div>
        ${genListHtml}
      </div>`;
  }

  container.innerHTML = `
    <div class="card">
      <h3 style="margin-top:0; margin-bottom:10px;">Зведений звіт по днях</h3>
      ${controlsBar}
      <div style="overflow-x:auto;">
        <table class="tbl-compact" style="${isMob ? 'width:100%;' : 'width:auto; min-width:460px;'} border-collapse:collapse;">
          <tr>
            <th style="${cellPad} border:1px solid #000; text-align:center;">Дата</th>
            ${ttHeaders}
            <th style="${cellPad} border:1px solid #000; text-align:center;">Загальні<br><span style="font-size:11px; font-weight:400; color:#475569;">витрати</span></th>
            <th style="${cellPad} border:1px solid #000; text-align:center;">Разом<br><span style="font-size:11px; font-weight:400; color:#475569;">прибуток</span></th>
          </tr>
          ${rowsHtml}
          ${totalRowHtml}
        </table>
      </div>
    </div>
    ${detailCardHtml}
  `;
}
