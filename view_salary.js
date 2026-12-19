let salaryViewState = {
  dateFrom: "",
  dateTo: "",
  sortOrder: "",
  selectedSeller: ""
};

function toggleSalarySortOrder() {
  const cur = salaryViewState.sortOrder || (typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc");
  salaryViewState.sortOrder = cur === "desc" ? "asc" : "desc";
  renderCalc();
}

function resetSalaryDateFilter() {
  salaryViewState.dateFrom = "";
  salaryViewState.dateTo = "";
  renderCalc();
}

function getSellerRateOnDate(sellerId, onDate) {
  if (!sellerId || !Array.isArray(rates)) return null;
  const d = onDate || new Date().toISOString().slice(0, 10);
  const found = rates
    .filter(r => r.seller_id === sellerId && r.effective_date <= d)
    .sort((a, b) => b.effective_date.localeCompare(a.effective_date) || b.id - a.id);
  return found[0] || null;
}

function calcShiftSalaryFromRate(rateObj, revenue) {
  if (!rateObj) return 0;
  const fix = +rateObj.fixed_rate || 0;
  const pct = +rateObj.percent_rate || 0;
  const minD = +rateObj.min_daily || 0;
  const raw = fix + (revenue * pct / 100);
  const res = minD > 0 ? Math.max(raw, minD) : raw;
  return +res.toFixed(2);
}

function formatSalaryNum(val) {
  if (val === null || val === undefined || isNaN(val)) return "0,00";
  const n = +val;
  const sign = n < 0 ? "-" : "";
  const fixed = Math.abs(n).toFixed(2);
  const parts = fixed.split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return sign + parts.join(",");
}

function renderCalc() {
  const container = document.getElementById("tabCalc");
  if (!container) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const useShort = typeof shouldUseMobileShort === "function" ? shouldUseMobileShort("salary") : isMob;
  const isAdmin = curUser && curUser.role === "admin";
  const posted = (journal || []).filter(j => j.status === "posted");

  const activeSellersList = (allSellers || []).slice().sort((a, b) => {
    const aAct = a.is_active !== false, bAct = b.is_active !== false;
    if (aAct !== bAct) return aAct ? -1 : 1;
    return a.name.localeCompare(b.name, "uk");
  });

  const sellerStats = {};
  activeSellersList.forEach(s => {
    sellerStats[s.name] = {
      id: s.id,
      name: s.name,
      isActive: s.is_active !== false,
      accrued: 0,
      paid: 0,
      shiftsCount: 0
    };
  });

  // Групуємо продажі по (Дата + ТТ + Продавець), щоб коректно врахувати денну мінімалку
  const dailyShifts = new Map();
  posted.forEach(j => {
    const op = j.op_type || "";
    if ((op === "Каса" || op === "Каса б/г") && j.seller) {
      const key = `${j.op_date}__${j.outlet_from || ""}__${j.seller}`;
      if (!dailyShifts.has(key)) {
        dailyShifts.set(key, {
          date: j.op_date,
          tt: j.outlet_from || "",
          seller: j.seller,
          rev: 0,
          storedZp: 0
        });
      }
      const sh = dailyShifts.get(key);
      sh.rev += (+j.amount_cash || 0) + (+j.amount_cashless || 0);
      sh.storedZp += (+j.salary_accrued || 0);
    } else if (op === "Виплата ЗП" && j.seller) {
      if (!sellerStats[j.seller]) {
        sellerStats[j.seller] = { id: null, name: j.seller, isActive: true, accrued: 0, paid: 0, shiftsCount: 0 };
      }
      sellerStats[j.seller].paid += (+j.amount_cash || 0);
    }
  });

  const historyEvents = [];

  dailyShifts.forEach(sh => {
    if (!sellerStats[sh.seller]) {
      sellerStats[sh.seller] = { id: null, name: sh.seller, isActive: true, accrued: 0, paid: 0, shiftsCount: 0 };
    }
    const st = sellerStats[sh.seller];
    let zp = sh.storedZp;
    if (zp <= 0 && st.id) {
      const rObj = getSellerRateOnDate(st.id, sh.date);
      zp = calcShiftSalaryFromRate(rObj, sh.rev);
    }
    st.accrued += zp;
    st.shiftsCount += 1;

    historyEvents.push({
      date: sh.date,
      type: "accrual",
      seller: sh.seller,
      tt: sh.tt,
      rev: sh.rev,
      amount: zp,
      resp: "",
      comment: `Зміна (${sh.tt})`
    });
  });

  posted.forEach(j => {
    if (j.op_type === "Виплата ЗП" && j.seller) {
      historyEvents.push({
        date: j.op_date,
        type: "payout",
        seller: j.seller,
        tt: "",
        rev: 0,
        amount: -Math.abs(+j.amount_cash || 0),
        resp: j.responsible || "",
        comment: j.comment || "Виплата ЗП"
      });
    }
  });

  const summaryRows = Object.values(sellerStats)
    .filter(s => s.isActive || s.accrued !== 0 || s.paid !== 0)
    .map(s => {
      const debt = +(s.accrued - s.paid).toFixed(2);
      const debtColor = debt > 0.01 ? "#dc2626" : (debt < -0.01 ? "#2563eb" : "#16a34a");
      const safeName = s.name.replace(/'/g, "\\'");
      const selMark = salaryViewState.selectedSeller === s.name ? "background:#eff6ff;" : "";
      const payBtn = (isAdmin && debt > 0.01)
        ? `<button type="button" class="btn btn-green" style="padding:4px 8px; font-size:12px;" onclick="event.stopPropagation(); openSalaryFormModal('${safeName}', null, ${Math.round(debt)})">Виплатити</button>`
        : "";
      return `
        <tr style="cursor:pointer; ${selMark}" onclick="salaryViewState.selectedSeller = (salaryViewState.selectedSeller === '${safeName}' ? '' : '${safeName}'); renderCalc();">
          <td style="border:1px solid #000; padding:6px 10px; font-weight:600;">${s.name}</td>
          <td style="border:1px solid #000; padding:6px 10px; text-align:center;">${s.shiftsCount}</td>
          <td style="border:1px solid #000; padding:6px 10px; text-align:right;">${formatSalaryNum(s.accrued)}</td>
          <td style="border:1px solid #000; padding:6px 10px; text-align:right;">${formatSalaryNum(s.paid)}</td>
          <td style="border:1px solid #000; padding:6px 10px; text-align:right; font-weight:700; color:${debtColor};">${formatSalaryNum(debt)}</td>
          ${isAdmin ? `<td style="border:1px solid #000; padding:4px 8px; text-align:center;">${payBtn}</td>` : ""}
        </tr>`;
    }).join("");

  const curSort = salaryViewState.sortOrder || (typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc");
  let filteredHist = historyEvents.filter(ev => {
    if (salaryViewState.selectedSeller && ev.seller !== salaryViewState.selectedSeller) return false;
    if (salaryViewState.dateFrom && ev.date < salaryViewState.dateFrom) return false;
    if (salaryViewState.dateTo && ev.date > salaryViewState.dateTo) return false;
    return true;
  });

  filteredHist.sort((a, b) => {
    const cmp = a.date.localeCompare(b.date);
    return curSort === "desc" ? -cmp : cmp;
  });

  const histRows = filteredHist.map(ev => {
    const isPay = ev.type === "payout";
    const rowBg = isPay ? "background:#fef9c3;" : "background:#dcfce7;";
    const ttInfo = ev.tt && typeof getJoEntityInfo === "function"
      ? getJoEntityInfo(ev.tt, "tt", useShort)
      : { text: ev.tt || "—", color: "" };
    const respInfo = ev.resp && typeof getJoEntityInfo === "function"
      ? getJoEntityInfo(ev.resp, "user", useShort)
      : { text: ev.resp || "—", color: "" };
    const amtColor = isPay ? "#b45309" : "#15803d";

    return `
      <tr style="${rowBg}">
        <td style="border:1px solid #000; padding:5px 8px; white-space:nowrap;">${fmtDate(ev.date)}</td>
        <td style="border:1px solid #000; padding:5px 8px; font-weight:600;">${ev.seller}</td>
        <td style="border:1px solid #000; padding:5px 8px; ${ttInfo.color ? 'background:' + ttInfo.color + ';' : ''}">${ttInfo.text}</td>
        <td style="border:1px solid #000; padding:5px 8px; text-align:right;">${ev.rev > 0 ? formatSalaryNum(ev.rev) : "—"}</td>
        <td style="border:1px solid #000; padding:5px 8px; text-align:right; font-weight:700; color:${amtColor};">${formatSalaryNum(ev.amount)}</td>
        <td style="border:1px solid #000; padding:5px 8px; ${respInfo.color ? 'background:' + respInfo.color + ';' : ''}">${respInfo.text}</td>
        <td style="border:1px solid #000; padding:5px 8px;">${ev.comment}</td>
      </tr>`;
  }).join("");

  const sortBtnText = curSort === "desc" ? "↓" : "↑";
  const sortBtnTitle = curSort === "desc" ? "Спочатку нові" : "Спочатку старі";
  const hasFilter = !!(salaryViewState.dateFrom || salaryViewState.dateTo || salaryViewState.selectedSeller);

  container.innerHTML = `
    <div style="margin-bottom:16px;">
      <h3 style="margin:0 0 8px 0;">Баланс по продавцях</h3>
      <div style="display:inline-block; max-width:100%; overflow-x:auto; border:1px solid #000; border-radius:8px; background:#fff;">
        <table style="width:auto !important; table-layout:auto !important; margin:0; border-collapse:collapse;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="border:1px solid #000; padding:7px 10px;">Продавець</th>
              <th style="border:1px solid #000; padding:7px 10px; text-align:center;">Змін</th>
              <th style="border:1px solid #000; padding:7px 10px; text-align:right;">Нараховано</th>
              <th style="border:1px solid #000; padding:7px 10px; text-align:right;">Виплачено</th>
              <th style="border:1px solid #000; padding:7px 10px; text-align:right;">Борг (до виплати)</th>
              ${isAdmin ? `<th style="border:1px solid #000; padding:7px 10px; text-align:center;">Дія</th>` : ""}
            </tr>
          </thead>
          <tbody>
            ${summaryRows || `<tr><td colspan="${isAdmin ? 6 : 5}" style="padding:12px; text-align:center; color:#64748b;">Немає даних по продавцях</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>

    <div>
      <h3 style="margin:0 0 8px 0;">Історія нарахувань та виплат ${salaryViewState.selectedSeller ? `(${salaryViewState.selectedSeller})` : ""}</h3>
      <div style="margin-bottom:10px; display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
        <div style="display:flex; align-items:center; gap:4px;">
          <span style="font-size:13px; color:#475569;">З</span>
          <input type="date" value="${salaryViewState.dateFrom}" onchange="salaryViewState.dateFrom=this.value; renderCalc();" style="padding:5px 7px; border-radius:6px; border:1px solid #cbd5e1;">
        </div>
        <div style="display:flex; align-items:center; gap:4px;">
          <span style="font-size:13px; color:#475569;">По</span>
          <input type="date" value="${salaryViewState.dateTo}" onchange="salaryViewState.dateTo=this.value; renderCalc();" style="padding:5px 7px; border-radius:6px; border:1px solid #cbd5e1;">
        </div>
        ${hasFilter ? `<button type="button" class="btn btn-gray" style="padding:5px 9px; font-size:13px; font-weight:700;" onclick="salaryViewState.selectedSeller=''; resetSalaryDateFilter();" title="Скинути фільтри">✕</button>` : ""}
        <button type="button" class="btn btn-gray" style="padding:5px 10px; font-size:14px; font-weight:700;" onclick="toggleSalarySortOrder()" title="${sortBtnTitle}">${sortBtnText}</button>
      </div>
      <div style="overflow-x:auto; max-height:calc(100vh - 340px); border:1px solid #000; border-radius:8px; background:#fff;">
        <table style="width:100%; margin:0; border-collapse:collapse;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="border:1px solid #000; padding:6px 8px;">Дата</th>
              <th style="border:1px solid #000; padding:6px 8px;">Продавець</th>
              <th style="border:1px solid #000; padding:6px 8px;">Точка</th>
              <th style="border:1px solid #000; padding:6px 8px; text-align:right;">Каса зміни</th>
              <th style="border:1px solid #000; padding:6px 8px; text-align:right;">Сума, грн</th>
              <th style="border:1px solid #000; padding:6px 8px;">Гаманець</th>
              <th style="border:1px solid #000; padding:6px 8px;">Коментар</th>
            </tr>
          </thead>
          <tbody>
            ${histRows || `<tr><td colspan="7" style="padding:12px; text-align:center; color:#64748b;">Немає записів за обраний період</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>`;
}
