let selectedSalarySeller = null;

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

function buildSellerSalaryReport(sellerObj) {
  const sName = sellerObj.name;
  const posted = (journal || []).filter(j => j.status === "posted" && j.seller === sName);

  const shiftsMap = new Map();
  const events = [];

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
      events.push({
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

  let totalAccrued = 0;
  shiftsMap.forEach(sh => {
    const rateObj = getSellerRateOnDate(sellerObj.id, sh.date);
    const accrued = calcShiftSalaryFromRate(rateObj, sh.revenue);
    totalAccrued += accrued;
    events.push({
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
  events.forEach(ev => {
    if (ev.type === "payout") totalPaid += ev.paid;
  });

  events.sort((a, b) => (b.date || "").localeCompare(a.date || "") || (a.type === "payout" ? -1 : 1));

  return {
    seller: sellerObj,
    totalAccrued: +totalAccrued.toFixed(2),
    totalPaid: +totalPaid.toFixed(2),
    balance: +(totalAccrued - totalPaid).toFixed(2),
    events
  };
}

function selectSalarySeller(name) {
  selectedSalarySeller = (selectedSalarySeller === name) ? null : name;
  renderSalaryReport();
}

function renderSalaryReport() {
  const container = document.getElementById("tabSalary");
  if (!container) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const activeSellers = (sellers || []).slice().sort((a, b) => a.name.localeCompare(b.name, "uk"));

  if (!activeSellers.length) {
    container.innerHTML = `<div class="card">Немає активних продавців у довіднику.</div>`;
    return;
  }

  if (selectedSalarySeller && !activeSellers.some(s => s.name === selectedSalarySeller)) {
    selectedSalarySeller = null;
  }

  const reports = activeSellers.map(s => buildSellerSalaryReport(s));

  let sumAcc = 0, sumPaid = 0, sumBal = 0;
  reports.forEach(r => {
    sumAcc += r.totalAccrued;
    sumPaid += r.totalPaid;
    sumBal += r.balance;
  });

  const cellPad = isMob ? "padding:9px 8px; font-size:14px;" : "padding:7px 12px;";
  const tblStyle = isMob ? "width:100%;" : "width:auto; min-width:440px;";

  const summaryRows = reports.map(r => {
    const isSel = selectedSalarySeller === r.seller.name;
    const rowBg = isSel ? "background:#dbeafe;" : "";
    const arrow = isSel ? "▼ " : "▶ ";
    const balColor = r.balance > 0 ? "#dc2626" : (r.balance < 0 ? "#16a34a" : "#0f172a");
    const safeName = r.seller.name.replace(/'/g, "\\'");
    return `<tr style="cursor:pointer; ${rowBg}" onclick="selectSalarySeller('${safeName}')">
      <td style="${cellPad} border:1px solid #000;"><b>${arrow}${r.seller.name}</b></td>
      <td style="${cellPad} border:1px solid #000; text-align:right;">${formatJoNum(r.totalAccrued, 2) || "0,00"}</td>
      <td style="${cellPad} border:1px solid #000; text-align:right;">${formatJoNum(r.totalPaid, 2) || "0,00"}</td>
      <td style="${cellPad} border:1px solid #000; text-align:right; font-weight:700; color:${balColor};">${formatJoNum(r.balance, 2) || "0,00"}</td>
    </tr>`;
  }).join("");

  const totalBalColor = sumBal > 0 ? "#dc2626" : (sumBal < 0 ? "#16a34a" : "#0f172a");
  const totalRow = `<tr style="background:#f1f5f9; font-weight:700;">
    <td style="${cellPad} border:1px solid #000;">Разом</td>
    <td style="${cellPad} border:1px solid #000; text-align:right;">${formatJoNum(sumAcc, 2) || "0,00"}</td>
    <td style="${cellPad} border:1px solid #000; text-align:right;">${formatJoNum(sumPaid, 2) || "0,00"}</td>
    <td style="${cellPad} border:1px solid #000; text-align:right; color:${totalBalColor};">${formatJoNum(sumBal, 2) || "0,00"}</td>
  </tr>`;

  let detailsHtml = "";
  if (selectedSalarySeller) {
    const rep = reports.find(r => r.seller.name === selectedSalarySeller);
    if (rep) {
      const detRows = rep.events.length === 0
        ? `<tr><td colspan="5" style="${cellPad} border:1px solid #000; text-align:center; color:#64748b;">Немає проведених змін або виплат</td></tr>`
        : rep.events.map(ev => {
            const ttInfo = ev.tt !== "—" ? getJoEntityInfo(ev.tt, "tt", isMob) : { text: "—", color: "" };
            const ttBg = ttInfo.color ? `background:${ttInfo.color};` : "";
            const isPay = ev.type === "payout";
            const rowStyle = isPay ? "background:#fef9c3;" : "";
            return `<tr style="${rowStyle}">
              <td style="${cellPad} border:1px solid #000; white-space:nowrap;">${fmtDate(ev.date)}</td>
              <td style="${cellPad} border:1px solid #000; ${ttBg}">${ttInfo.text}</td>
              <td style="${cellPad} border:1px solid #000; text-align:right;">${ev.revenue > 0 ? formatJoNum(ev.revenue, 2) : "—"}</td>
              <td style="${cellPad} border:1px solid #000; text-align:right; font-weight:600; color:#15803d;">${ev.accrued > 0 ? "+" + formatJoNum(ev.accrued, 2) : "—"}</td>
              <td style="${cellPad} border:1px solid #000; text-align:right; font-weight:600; color:#dc2626;">${ev.paid > 0 ? "-" + formatJoNum(ev.paid, 2) : "—"}</td>
            </tr>`;
          }).join("");

      detailsHtml = `
        <div class="card" style="margin-top:14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px;">
            <h3 style="margin:0;">Деталізація: ${rep.seller.name}</h3>
            <button type="button" class="btn btn-gray" style="padding:5px 10px;" onclick="selectSalarySeller('${rep.seller.name.replace(/'/g, "\\'")}')">Згорнути</button>
          </div>
          <div style="overflow-x:auto;">
            <table class="tbl-compact" style="${isMob ? 'width:100%;' : 'width:auto; min-width:520px;'} border-collapse:collapse;">
              <tr>
                <th style="${cellPad} border:1px solid #000; text-align:center;">Дата</th>
                <th style="${cellPad} border:1px solid #000; text-align:center;">Кіоск</th>
                <th style="${cellPad} border:1px solid #000; text-align:center;">Каса дня<br>грн</th>
                <th style="${cellPad} border:1px solid #000; text-align:center;">Нараховано<br>грн</th>
                <th style="${cellPad} border:1px solid #000; text-align:center;">Виплачено<br>грн</th>
              </tr>
              ${detRows}
            </table>
          </div>
        </div>`;
    }
  }

  container.innerHTML = `
    <div class="card">
      <h3 style="margin-top:0; margin-bottom:6px;">Зарплата продавців</h3>
      <div style="font-size:12px; color:#64748b; margin-bottom:10px;">Натисніть на продавця, щоб переглянути розгорнуті нарахування по змінах</div>
      <div style="overflow-x:auto;">
        <table class="tbl-compact" style="${tblStyle} border-collapse:collapse;">
          <tr>
            <th style="${cellPad} border:1px solid #000; text-align:center;">Продавець</th>
            <th style="${cellPad} border:1px solid #000; text-align:center;">Нараховано<br>грн</th>
            <th style="${cellPad} border:1px solid #000; text-align:center;">Виплачено<br>грн</th>
            <th style="${cellPad} border:1px solid #000; text-align:center;">До виплати<br>грн</th>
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
  const debtsEl = document.getElementById("tabDebts");
  if (debtsEl) {
    debtsEl.innerHTML = `<div class="card"><h3 style="margin-top:0;">Борги</h3><p style="color:#64748b; margin-bottom:0;">Розділ у розробці.</p></div>`;
  }
}
