let debtsViewState = {
  supplier: null,
  mode: "history",
  dateFrom: "",
  dateTo: "",
  sortOrder: "desc"
};

function parseBuyPayDateDisplay(rawComm) {
  const m = String(rawComm || "").match(/\|\|\s*(\d{2}\.\d{2}\.\d{4})/);
  return m ? m[1] : "";
}

function buildSupplierDebtReport(supObj) {
  const sName = supObj.name;
  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const payOps = ["Аванс під товар", "Оплата постачальнику"];
  const posted = (journal || []).filter(j => j.status === "posted" && j.supplier === sName);

  const items = [];
  let totalDebt = 0;

  posted.forEach(j => {
    const op = j.op_type || "";
    if (buyOps.includes(op)) {
      const sum = +j.amount_buy || 0;
      if (sum <= 0) return;
      const isDebt = !j.responsible || j.responsible === "Борг" || j.payment_status === "debt";
      const tt = j.outlet_to || j.outlet_from || "—";
      const payDateStr = isDebt ? "" : (parseBuyPayDateDisplay(j.comment) || fmtDate(j.op_date));
      const paidAmt = isDebt ? 0 : sum;
      const saldoAmt = isDebt ? sum : 0;
      if (isDebt) totalDebt += sum;

      items.push({
        id: j.id || 0,
        type: "invoice",
        date: j.op_date,
        tt,
        isDebt,
        resp: j.responsible || "Борг",
        buyAmt: sum,
        paidAmt,
        payDate: payDateStr,
        saldo: saldoAmt
      });
    } else if (payOps.includes(op)) {
      const sum = +j.amount_cash || 0;
      if (sum <= 0) return;
      totalDebt -= sum;
      items.push({
        id: j.id || 0,
        type: "payment",
        date: j.op_date,
        tt: "—",
        isDebt: false,
        resp: j.responsible || "—",
        buyAmt: 0,
        paidAmt: sum,
        payDate: fmtDate(j.op_date),
        saldo: -sum
      });
    }
  });

  const chrono = items.slice().sort((a, b) => {
    const cmp = (a.date || "").localeCompare(b.date || "");
    if (cmp !== 0) return cmp;
    return (a.id || 0) - (b.id || 0);
  });

  const unpaidInvoices = chrono.filter(it => it.type === "invoice" && it.isDebt);

  return {
    supplier: supObj,
    balance: +totalDebt.toFixed(2),
    eventsChrono: chrono,
    unpaidInvoices
  };
}

function openDebtSupplierDetail(name, mode) {
  if (debtsViewState.supplier === name && debtsViewState.mode === mode) {
    debtsViewState.supplier = null;
  } else {
    debtsViewState.supplier = name;
    debtsViewState.mode = mode;
  }
  renderDebtsReport();
}

function toggleDebtsSortOrder() {
  debtsViewState.sortOrder = debtsViewState.sortOrder === "desc" ? "asc" : "desc";
  renderDebtsReport();
}

function resetDebtsDateFilter() {
  debtsViewState.dateFrom = "";
  debtsViewState.dateTo = "";
  renderDebtsReport();
}

function openPayInvoiceFromDebtsModal(journalId) {
  const rec = (journal || []).find(j => j.id === journalId);
  if (!rec) return;

  const today = new Date().toISOString().slice(0, 10);
  const defResp = curUser ? curUser.display_name : (users[0] ? users[0].display_name : "");
  const pOpts = buildSelectOpts(users, "display_name", "display_name", defResp);
  const inpStyle = "width:100%; box-sizing:border-box; margin:0;";

  const ttName = rec.outlet_to || rec.outlet_from || "—";
  const sumStr = formatJoNum(+rec.amount_buy || 0, 2);

  openAppModal({
    title: "Оплата накладної",
    bodyHtml: `
      <div style="margin-bottom:12px; padding:8px 10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px; font-size:13px; color:#334155;">
        <div><b>Постачальник:</b> ${rec.supplier || "—"}</div>
        <div><b>Накладна:</b> ${fmtDate(rec.op_date)} (${ttName}) — <b>${sumStr} грн</b></div>
      </div>
      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
        <label style="margin:0; font-size:14px; font-weight:600; color:#334155; white-space:nowrap;">Хто оплатив</label>
        <div style="width:170px; flex-shrink:0;"><select id="mPayInvResp" style="${inpStyle}">${pOpts}</select></div>
      </div>
      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
        <label style="margin:0; font-size:14px; font-weight:600; color:#334155; white-space:nowrap;">Дата оплати</label>
        <div style="width:170px; flex-shrink:0;"><input id="mPayInvDate" type="date" style="${inpStyle}" value="${today}"></div>
      </div>`,
    buttons: [
      {
        text: "Оплатити",
        type: "green",
        primary: true,
        onClick: () => confirmPayInvoiceFromDebts(journalId)
      },
      {
        text: "Відміна",
        type: "gray",
        onClick: closeAppModal
      }
    ]
  });
}

async function confirmPayInvoiceFromDebts(journalId) {
  const rec = (journal || []).find(j => j.id === journalId);
  if (!rec) return;

  const resp = document.getElementById("mPayInvResp").value;
  const payDateIso = document.getElementById("mPayInvDate").value;
  if (!resp) { alert("Оберіть, хто оплатив!"); return; }
  if (!payDateIso) { alert("Вкажіть дату оплати!"); return; }

  let totalSell = +rec.amount_sell || 0;
  if (rec.link_group) {
    const pair = (journal || []).filter(j => j.link_group === rec.link_group);
    totalSell = pair.reduce((acc, item) => acc + (+item.amount_sell || 0), 0);
  }
  const userComm = stripAutoMarkupComment(rec.comment);
  const newComment = buildBuyFullComment(totalSell, +rec.amount_buy || 0, payDateIso, userComm);

  const { error } = await db.from("journal").update({
    responsible: resp,
    payment_status: "paid",
    comment: newComment
  }).eq("id", journalId);

  if (error) { alert("Помилка оплати: " + error.message); return; }

  closeAppModal();
  loadAll();
}
function renderDebtsReport() {
  const container = document.getElementById("tabDebts");
  if (!container) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const isAdmin = curUser && curUser.role === "admin";
  const activeSuppliers = (suppliers || []).slice().sort((a, b) => a.name.localeCompare(b.name, "uk"));

  const allReports = activeSuppliers.map(s => buildSupplierDebtReport(s));
  const reports = allReports.filter(r => Math.round(r.balance) !== 0);

  if (!reports.length) {
    container.innerHTML = `<div class="card"><h3 style="margin-top:0; margin-bottom:8px;">Борги постачальникам</h3><p style="color:#64748b; margin-bottom:0;">Активних боргів чи авансів немає.</p></div>`;
    return;
  }

  if (debtsViewState.supplier && !reports.some(r => r.supplier.name === debtsViewState.supplier)) {
    debtsViewState.supplier = null;
  }

  let sumBal = 0;
  reports.forEach(r => { sumBal += r.balance; });

  const cellPad = isMob ? "padding:9px 10px; font-size:15px;" : "padding:7px 14px;";
  const tblStyle = isMob ? "width:100%;" : "width:auto; min-width:300px;";

  const summaryRows = reports.map(r => {
    const isSel = debtsViewState.supplier === r.supplier.name;
    const isHist = isSel && debtsViewState.mode === "history";
    const isUnpaid = isSel && debtsViewState.mode === "unpaid";

    const balRound = Math.round(r.balance);
    const balColor = balRound > 0 ? "#dc2626" : (balRound < 0 ? "#16a34a" : "#0f172a");
    const safeName = r.supplier.name.replace(/'/g, "\\'");

    const nameCellBg = isHist ? "background:#dbeafe;" : "";
    const balCellBg = isUnpaid ? "background:#fee2e2;" : "";
    const nameArrow = isHist ? "▼ " : "▶ ";
    const balArrow = isUnpaid ? "▼ " : "";

    return `<tr>
      <td style="${cellPad} border:1px solid #000; cursor:pointer; ${nameCellBg}" onclick="openDebtSupplierDetail('${safeName}', 'history')" title="Натисніть для повної історії"><b>${nameArrow}${r.supplier.name}</b></td>
      <td style="${cellPad} border:1px solid #000; text-align:right; font-weight:700; cursor:pointer; color:${balColor}; ${balCellBg}" onclick="openDebtSupplierDetail('${safeName}', 'unpaid')" title="Натисніть, щоб переглянути неоплачені накладні">${balArrow}${formatWholeNum(r.balance)}</td>
    </tr>`;
  }).join("");

  const totalBalRound = Math.round(sumBal);
  const totalBalColor = totalBalRound > 0 ? "#dc2626" : (totalBalRound < 0 ? "#16a34a" : "#0f172a");
  const totalRow = `<tr style="background:#f1f5f9; font-weight:700;">
    <td style="${cellPad} border:1px solid #000;">Разом</td>
    <td style="${cellPad} border:1px solid #000; text-align:right; color:${totalBalColor};">${formatWholeNum(sumBal)}</td>
  </tr>`;

  let detailsHtml = "";
  if (debtsViewState.supplier) {
    const rep = reports.find(r => r.supplier.name === debtsViewState.supplier);
    if (rep) {
      const safeName = rep.supplier.name.replace(/'/g, "\\'");
      const sortBtnText = debtsViewState.sortOrder === "desc" ? "↓ Спочатку нові" : "↑ Спочатку старі";
      const hasDateFilter = !!(debtsViewState.dateFrom || debtsViewState.dateTo);

      const controlsBar = `
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:10px;">
          <div style="display:flex; align-items:center; gap:4px;">
            <span style="font-size:13px; color:#475569;">З</span>
            <input type="date" value="${debtsViewState.dateFrom}" onchange="debtsViewState.dateFrom=this.value; renderDebtsReport();" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1;">
          </div>
          <div style="display:flex; align-items:center; gap:4px;">
            <span style="font-size:13px; color:#475569;">По</span>
            <input type="date" value="${debtsViewState.dateTo}" onchange="debtsViewState.dateTo=this.value; renderDebtsReport();" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1;">
          </div>
          <button type="button" class="btn btn-gray" style="padding:5px 10px; font-size:13px;" onclick="toggleDebtsSortOrder()">${sortBtnText}</button>
          ${hasDateFilter ? `<button type="button" class="btn btn-red" style="padding:5px 10px; font-size:13px;" onclick="resetDebtsDateFilter()">Скинути дати</button>` : ""}
        </div>`;

      const detCellPad = isMob ? "padding:8px 6px; font-size:13px;" : "padding:7px 10px;";

      if (debtsViewState.mode === "history") {
        let list = rep.eventsChrono.filter(ev => {
          if (debtsViewState.dateFrom && (ev.date || "") < debtsViewState.dateFrom) return false;
          if (debtsViewState.dateTo && (ev.date || "") > debtsViewState.dateTo) return false;
          return true;
        });
        if (debtsViewState.sortOrder === "desc") {
          list = list.slice().reverse();
        }

        let sumBuy = 0, sumPaid = 0, sumSaldo = 0;
        list.forEach(ev => {
          sumBuy += ev.buyAmt || 0;
          sumPaid += ev.paidAmt || 0;
          sumSaldo += ev.saldo || 0;
        });
        const pSaldoColor = sumSaldo > 0 ? "#dc2626" : (sumSaldo < 0 ? "#16a34a" : "#0f172a");

        const hBuy = isMob ? "Зак." : "Закупівля<br>грн";
        const hPaid = isMob ? "Опл." : "Оплачено<br>грн";
        const hPayDate = isMob ? "Дата опл." : "Дата оплати";
        const hSaldo = isMob ? "Сальдо" : "Сальдо<br>грн";
        const actTh = isAdmin ? `<th style="${detCellPad} border:1px solid #000; text-align:center;">Дія</th>` : "";
        const colSpanEmpty = isAdmin ? 7 : 6;

        const detRows = list.length === 0
          ? `<tr><td colspan="${colSpanEmpty}" style="${detCellPad} border:1px solid #000; text-align:center; color:#64748b;">Немає записів за обраний період</td></tr>`
          : list.map(ev => {
              const ttInfo = ev.tt !== "—" ? getJoEntityInfo(ev.tt, "tt", isMob) : { text: "—", color: "" };
              const ttBg = ttInfo.color ? `background:${ttInfo.color};` : "";
              const isPay = ev.type === "payment";
              const rowStyle = isPay ? "background:#fef9c3;" : "";
              const saldoColor = ev.saldo > 0 ? "#dc2626" : (ev.saldo < 0 ? "#16a34a" : "#0f172a");
              const actTd = isAdmin
                ? `<td style="${detCellPad} border:1px solid #000; text-align:center; white-space:nowrap;">${(ev.type === "invoice" && ev.isDebt) ? `<button type="button" class="btn btn-green" style="padding:3px 8px; font-size:12px;" onclick="openPayInvoiceFromDebtsModal(${ev.id})">Оплатити</button>` : "—"}</td>`
                : "";
              return `<tr style="${rowStyle}">
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap;">${fmtDate(ev.date)}</td>
                <td style="${detCellPad} border:1px solid #000; ${ttBg}">${ttInfo.text}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; font-weight:600;">${ev.buyAmt > 0 ? formatJoNum(ev.buyAmt, 2) : "—"}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; font-weight:600; color:#15803d;">${ev.paidAmt > 0 ? formatJoNum(ev.paidAmt, 2) : "—"}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:center; white-space:nowrap;">${ev.payDate || "—"}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; font-weight:700; color:${saldoColor};">${formatJoNum(ev.saldo, 2) || "0,00"}</td>
                ${actTd}
              </tr>`;
            }).join("")
            + `<tr style="background:#f1f5f9; font-weight:700;">
                <td colspan="2" style="${detCellPad} border:1px solid #000;">Разом</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right;">${sumBuy > 0 ? formatJoNum(sumBuy, 2) : "0,00"}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; color:#15803d;">${sumPaid > 0 ? formatJoNum(sumPaid, 2) : "0,00"}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:center;">—</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; color:${pSaldoColor};">${formatJoNum(sumSaldo, 2) || "0,00"}</td>
                ${isAdmin ? `<td style="${detCellPad} border:1px solid #000;"></td>` : ""}
              </tr>`;

        detailsHtml = `
          <div class="card" style="margin-top:14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px;">
              <h3 style="margin:0;">Деталізація: ${rep.supplier.name}</h3>
              <button type="button" class="btn btn-gray" style="padding:5px 10px;" onclick="openDebtSupplierDetail('${safeName}', 'history')">Згорнути</button>
            </div>
            ${controlsBar}
            <div style="overflow-x:auto;">
              <table class="tbl-compact" style="${isMob ? 'width:100%;' : 'width:auto; min-width:600px;'} border-collapse:collapse;">
                <tr>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">Дата</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">Точка</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hBuy}</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hPaid}</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hPayDate}</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hSaldo}</th>
                  ${actTh}
                </tr>
                ${detRows}
              </table>
            </div>
          </div>`;
      } else {
        let uList = rep.unpaidInvoices.filter(inv => {
          if (debtsViewState.dateFrom && (inv.date || "") < debtsViewState.dateFrom) return false;
          if (debtsViewState.dateTo && (inv.date || "") > debtsViewState.dateTo) return false;
          return true;
        });
        if (debtsViewState.sortOrder === "desc") {
          uList = uList.slice().reverse();
        }

        const hBuy = isMob ? "Зак." : "Закупівля<br>грн";
        const actTh = isAdmin ? `<th style="${detCellPad} border:1px solid #000; text-align:center;">Дія</th>` : "";
        const colSpanEmpty = isAdmin ? 4 : 3;

        let sumUnpaidFiltered = 0;
        uList.forEach(inv => { sumUnpaidFiltered += inv.buyAmt; });

        const uRows = uList.length === 0
          ? `<tr><td colspan="${colSpanEmpty}" style="${detCellPad} border:1px solid #000; text-align:center; color:#16a34a; font-weight:600;">Неоплачених накладних немає</td></tr>`
          : uList.map(inv => {
              const ttInfo = inv.tt !== "—" ? getJoEntityInfo(inv.tt, "tt", isMob) : { text: "—", color: "" };
              const ttBg = ttInfo.color ? `background:${ttInfo.color};` : "";
              const actTd = isAdmin
                ? `<td style="${detCellPad} border:1px solid #000; text-align:center; white-space:nowrap;"><button type="button" class="btn btn-green" style="padding:3px 8px; font-size:12px;" onclick="openPayInvoiceFromDebtsModal(${inv.id})">Оплатити</button></td>`
                : "";
              return `<tr>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap;">${fmtDate(inv.date)}</td>
                <td style="${detCellPad} border:1px solid #000; ${ttBg}">${ttInfo.text}</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; font-weight:700; color:#dc2626;">${formatJoNum(inv.buyAmt, 2)}</td>
                ${actTd}
              </tr>`;
            }).join("")
            + `<tr style="background:#fef2f2; font-weight:700;">
                <td colspan="2" style="${detCellPad} border:1px solid #000;">Разом до оплати</td>
                <td style="${detCellPad} border:1px solid #000; text-align:right; color:#dc2626;">${formatJoNum(sumUnpaidFiltered, 2) || "0,00"}</td>
                ${isAdmin ? `<td style="${detCellPad} border:1px solid #000;"></td>` : ""}
              </tr>`;

        detailsHtml = `
          <div class="card" style="margin-top:14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px;">
              <h3 style="margin:0; color:#dc2626;">Неоплачені накладні: ${rep.supplier.name}</h3>
              <button type="button" class="btn btn-gray" style="padding:5px 10px;" onclick="openDebtSupplierDetail('${safeName}', 'unpaid')">Згорнути</button>
            </div>
            ${controlsBar}
            <div style="overflow-x:auto;">
              <table class="tbl-compact" style="${isMob ? 'width:100%;' : 'width:auto; min-width:440px;'} border-collapse:collapse;">
                <tr>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">Дата</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">Точка</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hBuy}</th>
                  ${actTh}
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
      <h3 style="margin-top:0; margin-bottom:10px;">Борги постачальникам</h3>
      <div style="overflow-x:auto;">
        <table class="tbl-compact" style="${tblStyle} border-collapse:collapse;">
          <tr>
            <th style="${cellPad} border:1px solid #000; text-align:center;">Постачальник</th>
            <th style="${cellPad} border:1px solid #000; text-align:center;">Борг (грн)</th>
          </tr>
          ${summaryRows}
          ${totalRow}
        </table>
      </div>
    </div>
    ${detailsHtml}
  `;
}
