let salaryViewState = {
  seller: null,
  mode: "history",
  dateFrom: "",
  dateTo: "",
  sortOrder: null
};

function getSellerRateOnDate(sellerId, opDate) {
  const sRates = (rates || [])
    .filter(rt => rt.seller_id === sellerId && rt.effective_date <= opDate)
    .sort((a, b) => b.effective_date.localeCompare(a.effective_date) || b.id - a.id);
  return sRates[0] || null;
}

function calcShiftSalaryFromRate(rateObj, dayRevenue) {
  if (!rateObj) return 0;
  const fix = +rateObj.fixed_rate || 0;
  const pct = +rateObj.percent_rate || 0;
  const minD = +rateObj.min_daily || 0;
  const raw = fix + dayRevenue * (pct / 100);
  const res = minD > 0 ? Math.max(raw, minD) : raw;
  return +res.toFixed(2);
}

function formatWholeNum(v) {
  const n = Math.round(+v || 0);
  const sign = n < 0 ? "-" : "";
  const str = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return sign + str;
}

function buildSellerSalaryReport(sellerObj) {
  const sName = sellerObj.name;
  const posted = (journal || []).filter(j => j.status === "posted" && j.seller === sName);

  const shiftsMap = new Map();
  const payouts = [];

  posted.forEach(j => {
    const op = j.op_type || "";
    if (op === "Каса" || op === "Каса б/г") {
      const tt = j.outlet_from || "—";
      const key = `${j.op_date}__${tt}`;
      const rev = (+j.amount_cash || 0) + (+j.amount_cashless || 0);
      if (!shiftsMap.has(key)) {
        shiftsMap.set(key, {
          date: j.op_date,
          tt,
          revenue: 0
        });
      }
      shiftsMap.get(key).revenue += rev;
    } else if (op === "Виплата ЗП") {
      payouts.push({
        id: j.id || 0,
        type: "payout",
        date: j.op_date,
        tt: "—",
        revenue: 0,
        accrued: 0,
        paid: +j.amount_cash || 0,
        resp: j.responsible || "—",
        comment: j.comment || ""
      });
    }
  });

  const shifts = [];
  let totalAccrued = 0;
  shiftsMap.forEach(sh => {
    const rateObj = getSellerRateOnDate(sellerObj.id, sh.date);
    const accrued = calcShiftSalaryFromRate(rateObj, sh.revenue);
    totalAccrued += accrued;
    shifts.push({
      id: 0,
      type: "shift",
      date: sh.date,
      tt: sh.tt,
      revenue: +sh.revenue.toFixed(2),
      accrued,
      paid: 0,
      resp: "—",
      comment: ""
    });
  });

  let totalPaid = 0;
  payouts.forEach(p => { totalPaid += p.paid; });

  // Сальдо продавця зі «Старту обліку»: + ми винні, − винен продавець
  const sb = getStartBalanceConfig();
  const opening = +((sb.sellerSaldo || {})[sName]) || 0;
  const startEvents = opening ? [{
    id: 0, type: "start", date: sb.startDate || "", tt: "—", revenue: 0,
    accrued: 0, paid: 0, opening, resp: "—", comment: ""
  }] : [];

  const rest = [...shifts, ...payouts].sort((a, b) => {
    const cmp = (a.date || "").localeCompare(b.date || "");
    if (cmp !== 0) return cmp;
    if (a.type !== b.type) return a.type === "shift" ? -1 : 1;
    return (a.id || 0) - (b.id || 0);
  });

  const chrono = [...startEvents, ...rest];

  let runningSaldo = 0;
  chrono.forEach(ev => {
    runningSaldo = +(runningSaldo + (ev.opening || 0) + ev.accrued - ev.paid).toFixed(2);
    ev.saldo = runningSaldo;
  });

  const sortedShiftsAsc = shifts.slice().sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  // борг продавця враховується як уже видані гроші
  let remainingPaid = +(totalPaid + Math.max(0, -opening)).toFixed(2);
  const unpaidShifts = [];

  // наш борг на старті виплати гасять першим
  if (opening > 0) {
    const left = +(opening - Math.min(remainingPaid, opening)).toFixed(2);
    remainingPaid = +Math.max(0, remainingPaid - opening).toFixed(2);
    if (left > 0) unpaidShifts.push({ date: sb.startDate || "", tt: "—", revenue: 0, accrued: opening, unpaid: left });
  }

  sortedShiftsAsc.forEach(sh => {
    if (sh.accrued <= 0) return;
    if (remainingPaid >= sh.accrued) {
      remainingPaid = +(remainingPaid - sh.accrued).toFixed(2);
    } else {
      const unpaidPart = +(sh.accrued - remainingPaid).toFixed(2);
      remainingPaid = 0;
      unpaidShifts.push({
        date: sh.date,
        tt: sh.tt,
        revenue: sh.revenue,
        accrued: sh.accrued,
        unpaid: unpaidPart
      });
    }
  });

  return {
    seller: sellerObj,
    totalAccrued: +totalAccrued.toFixed(2),
    totalPaid: +totalPaid.toFixed(2),
    balance: +(opening + totalAccrued - totalPaid).toFixed(2),
    eventsChrono: chrono,
    unpaidShifts
  };
}

function openSalarySellerDetail(name, mode) {
  if (salaryViewState.seller === name && salaryViewState.mode === mode) {
    salaryViewState.seller = null;
  } else {
    salaryViewState.seller = name;
    salaryViewState.mode = mode;
  }
  renderSalaryReport();
}

function toggleSalarySortOrder() {
  const cur = salaryViewState.sortOrder || (typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc");
  salaryViewState.sortOrder = cur === "desc" ? "asc" : "desc";
  renderSalaryReport();
}

function resetSalaryDateFilter() {
  salaryViewState.dateFrom = "";
  salaryViewState.dateTo = "";
  renderSalaryReport();
}

function openQuickSalaryPayout(sellerName, balanceAmt) {
  const bal = +balanceAmt || 0;
  const roundedSum = bal > 0 ? Math.ceil(bal / 50) * 50 : 0;
  if (typeof openSalaryFormModal === "function") {
    openSalaryFormModal(sellerName, null, roundedSum);
  }
}

function renderSalaryReport() {
  const container = document.getElementById("tabSalary");
  if (!container) return;

  if (!salaryViewState.sortOrder) {
    salaryViewState.sortOrder = typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc";
  }

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const useShortMob = typeof shouldUseShortNamesOnMobile === "function" ? shouldUseShortNamesOnMobile("salary") : isMob;
  const activeSellers = reportSellers().sort((a, b) => a.name.localeCompare(b.name, "uk"));

  if (!activeSellers.length) {
    container.innerHTML = `<div class="card">Немає активних продавців у довіднику.</div>`;
    return;
  }

  if (salaryViewState.seller && !activeSellers.some(s => s.name === salaryViewState.seller)) {
    salaryViewState.seller = null;
  }

  const reports = activeSellers.map(s => buildSellerSalaryReport(s));
  let sumBal = 0;
  reports.forEach(r => { sumBal += r.balance; });

  const cellPad = isMob ? "padding:9px 8px; font-size:15px;" : "padding:7px 14px;";
  const wrapStyle = isMob ? "overflow-x:auto;" : "display:inline-block; max-width:100%; overflow-x:auto;";
  const tblStyle = isMob ? "width:100%;" : "width:auto !important; table-layout:auto !important;";
  const payBtnStyle = isMob
    ? "padding:6px 10px; font-size:13px; white-space:nowrap;"
    : "padding:4px 10px; font-size:12px; white-space:nowrap;";

  const summaryRows = reports.map(r => {
    const isSel = salaryViewState.seller === r.seller.name;
    const isHist = isSel && salaryViewState.mode === "history";
    const isUnpaid = isSel && salaryViewState.mode === "unpaid";

    const balRound = Math.round(r.balance);
    const balColor = balRound > 0 ? "#dc2626" : (balRound < 0 ? "#16a34a" : "#0f172a");
    const safeName = r.seller.name.replace(/'/g, "\'");

    const nameCellBg = isHist ? "background:#dbeafe;" : "";
    const balCellBg = isUnpaid ? "background:#fee2e2;" : "";
    const nameArrow = isHist ? "▼ " : "▶ ";
    const balArrow = isUnpaid ? "▼ " : "";

    return `<tr>
      <td style="${cellPad} border:1px solid #000; cursor:pointer; white-space:nowrap; ${nameCellBg}" onclick="openSalarySellerDetail('${safeName}', 'history')" title="Натисніть для повної історії"><b>${nameArrow}${udName(r.seller.name, "seller")}</b></td>
      <td style="${cellPad} border:1px solid #000; text-align:right; font-weight:700; cursor:pointer; white-space:nowrap; color:${balColor}; ${balCellBg}" onclick="openSalarySellerDetail('${safeName}', 'unpaid')" title="Натисніть, щоб переглянути невиплачені зміни">${balArrow}${formatWholeNum(r.balance)}</td>
      <td style="${cellPad} border:1px solid #000; text-align:center; white-space:nowrap;"><button type="button" class="btn btn-green" style="${payBtnStyle}" onclick="openQuickSalaryPayout('${safeName}', ${r.balance})">Виплата</button></td>
    </tr>`;
  }).join("");

  const totalBalRound = Math.round(sumBal);
  const totalBalColor = totalBalRound > 0 ? "#dc2626" : (totalBalRound < 0 ? "#16a34a" : "#0f172a");
  const totalRow = `<tr style="background:#f1f5f9; font-weight:700;">
    <td style="${cellPad} border:1px solid #000; white-space:nowrap;">Разом</td>
    <td style="${cellPad} border:1px solid #000; text-align:right; white-space:nowrap; color:${totalBalColor};">${formatWholeNum(sumBal)}</td>
    <td style="${cellPad} border:1px solid #000;"></td>
  </tr>`;

  let detailsHtml = "";
  if (salaryViewState.seller) {
    const rep = reports.find(r => r.seller.name === salaryViewState.seller);
    if (rep) {
      const safeName = rep.seller.name.replace(/'/g, "\'");
      const sortBtnText = salaryViewState.sortOrder === "desc" ? "↓ Спочатку нові" : "↑ Спочатку старі";
      const hasDateFilter = !!(salaryViewState.dateFrom || salaryViewState.dateTo);

      const controlsBar = `
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:10px;">
          <div style="display:flex; align-items:center; gap:4px;">
            <span style="font-size:13px; color:#475569;">З</span>
            <input type="date" value="${salaryViewState.dateFrom}" onchange="handleSafeDateFilterInput(this, v => { salaryViewState.dateFrom = v; }, renderSalaryReport)" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1;">
          </div>
          <div style="display:flex; align-items:center; gap:4px;">
            <span style="font-size:13px; color:#475569;">По</span>
            <input type="date" value="${salaryViewState.dateTo}" onchange="handleSafeDateFilterInput(this, v => { salaryViewState.dateTo = v; }, renderSalaryReport)" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1;">
          </div>
          <button type="button" class="btn btn-gray" style="padding:5px 10px; font-size:13px;" onclick="toggleSalarySortOrder()">${sortBtnText}</button>
          ${hasDateFilter ? `<button type="button" class="btn btn-red" style="padding:5px 10px; font-size:13px;" onclick="resetSalaryDateFilter()">Скинути дати</button>` : ""}
        </div>`;

      const detCellPad = isMob ? "padding:8px 6px; font-size:13px;" : "padding:7px 10px;";
      const detWrapStyle = isMob ? "overflow-x:auto;" : "display:inline-block; max-width:100%; overflow-x:auto;";
      const detTblStyle = isMob ? "width:100%;" : "width:auto !important; table-layout:auto !important;";

      if (salaryViewState.mode === "history") {
        let list = rep.eventsChrono.filter(ev => {
          if (salaryViewState.dateFrom && (ev.date || "") < salaryViewState.dateFrom) return false;
          if (salaryViewState.dateTo && (ev.date || "") > salaryViewState.dateTo) return false;
          return true;
        });
        if (salaryViewState.sortOrder === "desc") {
          list = list.slice().reverse();
        }

        let sumRev = 0, sumAcc = 0, sumPaid = 0;
        let sumOpen = 0;
        list.forEach(ev => {
          sumOpen += ev.opening || 0;
          sumRev += ev.revenue || 0;
          sumAcc += ev.accrued || 0;
          sumPaid += ev.paid || 0;
        });
        const periodSaldo = +(sumOpen + sumAcc - sumPaid).toFixed(2);
        const pSaldoColor = periodSaldo > 0 ? "#dc2626" : (periodSaldo < 0 ? "#16a34a" : "#0f172a");

        const hKasa = useShortMob ? "Каса" : "Каса дня<br>грн";
        const hAcc = useShortMob ? "Нар." : "Нараховано<br>грн";
        const hPaid = useShortMob ? "Випл." : "Виплачено<br>грн";
        const hSaldo = useShortMob ? "Сальдо" : "Сальдо<br>грн";

        const detRows = list.length === 0
          ? `<tr><td colspan="6" style="${detCellPad} border:1px solid #000; text-align:center; color:#64748b;">Немає записів за обраний період</td></tr>`
          : list.map(ev => {
              const ttInfo = ev.tt !== "—" ? getJoEntityInfo(ev.tt, "tt", useShortMob) : { text: "—", color: "" };
              const ttBg = ttInfo.color ? `background:${ttInfo.color};` : "";
              const isPay = ev.type === "payout";
              const rowStyle = isPay ? "background:#fef9c3;" : "";
              const saldoColor = ev.saldo > 0 ? "#dc2626" : (ev.saldo < 0 ? "#16a34a" : "#0f172a");
              return `<tr style="${rowStyle}">
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap;">${fmtDate(ev.date)}</td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap; ${ttBg}">${ev.type === "start" ? "На старт" : ttInfo.text}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; white-space:nowrap;">${ev.revenue > 0 ? formatJoNum(ev.revenue, 2) : "—"}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; white-space:nowrap; font-weight:600; color:#15803d;">${ev.accrued > 0 ? "+" + formatJoNum(ev.accrued, 2) : "—"}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; white-space:nowrap; font-weight:600; color:#dc2626;">${ev.paid > 0 ? "-" + formatJoNum(ev.paid, 2) : "—"}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; white-space:nowrap; font-weight:700; color:${saldoColor};">${formatJoNum(ev.saldo, 2) || "0,00"}</td>
              </tr>`;
            }).join("")
            + `<tr style="background:#f1f5f9; font-weight:700;">
                <td colspan="2" style="${detCellPad} border:1px solid #000;">Разом</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; white-space:nowrap;">${sumRev > 0 ? formatJoNum(sumRev, 2) : "—"}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; white-space:nowrap; color:#15803d;">${sumAcc > 0 ? "+" + formatJoNum(sumAcc, 2) : "0,00"}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; white-space:nowrap; color:#dc2626;">${sumPaid > 0 ? "-" + formatJoNum(sumPaid, 2) : "0,00"}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; white-space:nowrap; color:${pSaldoColor};">${formatJoNum(periodSaldo, 2) || "0,00"}</td>
              </tr>`;

        detailsHtml = `
          <div class="card" style="margin-top:14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px;">
              <h3 style="margin:0;">Деталізація: ${udName(rep.seller.name, "seller")}</h3>
              <button type="button" class="btn btn-gray" style="padding:5px 10px;" onclick="openSalarySellerDetail('${safeName}', 'history')">Згорнути</button>
            </div>
            ${controlsBar}
            <div style="${detWrapStyle}">
              <table style="${detTblStyle} border-collapse:collapse;">
                <tr>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">Дата</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">Кіоск</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hKasa}</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hAcc}</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hPaid}</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hSaldo}</th>
                </tr>
                ${detRows}
              </table>
            </div>
          </div>`;
      } else {
        let uList = rep.unpaidShifts.filter(sh => {
          if (salaryViewState.dateFrom && (sh.date || "") < salaryViewState.dateFrom) return false;
          if (salaryViewState.dateTo && (sh.date || "") > salaryViewState.dateTo) return false;
          return true;
        });
        if (salaryViewState.sortOrder === "desc") {
          uList = uList.slice().reverse();
        }

        const hKasa = useShortMob ? "Каса" : "Каса дня<br>грн";
        const hAcc = useShortMob ? "Нар." : "Нараховано<br>грн";
        const hUnp = useShortMob ? "Борг" : "Не виплачено<br>грн";

        let sumUnpaidFiltered = 0;
        uList.forEach(sh => { sumUnpaidFiltered += sh.unpaid; });

        const uRows = uList.length === 0
          ? `<tr><td colspan="5" style="${detCellPad} border:1px solid #000; text-align:center; color:#16a34a; font-weight:600;">Невиплачених змін немає</td></tr>`
          : uList.map(sh => {
              const ttInfo = sh.tt !== "—" ? getJoEntityInfo(sh.tt, "tt", useShortMob) : { text: "—", color: "" };
              const ttBg = ttInfo.color ? `background:${ttInfo.color};` : "";
              const isPartial = sh.unpaid < sh.accrued;
              return `<tr>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap;">${fmtDate(sh.date)}</td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap; ${ttBg}">${sh.tt === "—" ? "На старт" : ttInfo.text}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; white-space:nowrap;">${sh.revenue > 0 ? formatJoNum(sh.revenue, 2) : "—"}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; white-space:nowrap; color:#475569;">${formatJoNum(sh.accrued, 2)}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; white-space:nowrap; font-weight:700; color:#dc2626;">${formatJoNum(sh.unpaid, 2)}${isPartial ? ' <span style="font-size:11px; color:#64748b;">(частк.)</span>' : ''}</td>
              </tr>`;
            }).join("")
            + `<tr style="background:#fef2f2; font-weight:700;">
                <td colspan="4" style="${detCellPad} border:1px solid #000;">Разом до виплати</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; white-space:nowrap; color:#dc2626;">${formatJoNum(sumUnpaidFiltered, 2) || "0,00"}</td>
              </tr>`;

        detailsHtml = `
          <div class="card" style="margin-top:14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px;">
              <h3 style="margin:0; color:#dc2626;">Невиплачені зміни: ${udName(rep.seller.name, "seller")}</h3>
              <button type="button" class="btn btn-gray" style="padding:5px 10px;" onclick="openSalarySellerDetail('${safeName}', 'unpaid')">Згорнути</button>
            </div>
            ${controlsBar}
            <div style="${detWrapStyle}">
              <table style="${detTblStyle} border-collapse:collapse;">
                <tr>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">Дата</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">Кіоск</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hKasa}</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hAcc}</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hUnp}</th>
                </tr>
                ${uRows}
              </table>
            </div>
          </div>`;
      }
    }
  }

  container.innerHTML = `
    <div class="card">
      <h3 style="margin-top:0; margin-bottom:10px;">Зарплата продавців</h3>
      <div style="${wrapStyle}">
        <table style="${tblStyle} border-collapse:collapse;">
          <tr>
            <th style="${cellPad} border:1px solid #000; text-align:center; white-space:nowrap;">Продавець</th>
            <th style="${cellPad} border:1px solid #000; text-align:center; white-space:nowrap;">Борг (грн)</th>
            <th style="${cellPad} border:1px solid #000; text-align:center; white-space:nowrap;">Дія</th>
          </tr>
          ${summaryRows}
          ${totalRow}
        </table>
      </div>
    </div>
    ${detailsHtml}
  `;
}

function renderCalc() {
  renderSalaryReport();
  if (typeof renderDebtsReport === "function") {
    renderDebtsReport();
  }
  if (typeof renderDailyReport === "function") {
    renderDailyReport();
  }
}
