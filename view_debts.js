let debtsViewState = {
  supplier: null,
  mode: "history",
  dateFrom: "",
  dateTo: "",
  sortOrder: null,
  selectedIds: []
};

function parseBuyPayDateDisplay(rawComm) {
  const m = String(rawComm || "").match(/\|\|\s*(\d{2}\.\d{2}\.\d{4})/);
  return m ? m[1] : "";
}

function getStartSupplierBalance(sName) {
  const sb = typeof getStartBalanceConfig === "function" ? getStartBalanceConfig() : null;
  if (sb && sb.suppliers && sb.suppliers[sName] !== undefined) {
    return +sb.suppliers[sName] || 0;
  }
  return 0;
}

function getSupplierFreeAdvance(sName) {
  const sb = typeof getStartBalanceConfig === "function" ? getStartBalanceConfig() : null;
  const startDateStr = (sb && typeof sb.startDate === "string") ? sb.startDate.trim() : "";
  const startBal = getStartSupplierBalance(sName);
  const startAdv = startBal < 0 ? Math.abs(startBal) : 0;

  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const payOps = ["Опл. пост.", "Аванс під товар", "Оплата постачальнику"];
  const posted = (journal || []).filter(j => {
    if (j.status !== "posted" || j.supplier !== sName) return false;
    if (startDateStr && j.op_date && j.op_date <= startDateStr) return false;
    return true;
  });

  let paidAdvancesSum = startAdv;
  let usedAdvancesSum = 0;

  posted.forEach(j => {
    const op = j.op_type || "";
    if (payOps.includes(op)) {
      paidAdvancesSum += (+j.amount_cash || 0);
    } else if (buyOps.includes(op) && j.responsible === "Аванс") {
      usedAdvancesSum += (+j.amount_buy || 0);
    }
  });

  return +Math.max(0, paidAdvancesSum - usedAdvancesSum).toFixed(2);
}

function buildSupplierDebtReport(supObj) {
  const sName = supObj.name;
  const sb = typeof getStartBalanceConfig === "function" ? getStartBalanceConfig() : null;
  const startDateStr = (sb && typeof sb.startDate === "string") ? sb.startDate.trim() : "";
  const startBal = getStartSupplierBalance(sName);

  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const payOps = ["Опл. пост.", "Аванс під товар", "Оплата постачальнику"];
  const posted = (journal || []).filter(j => {
    if (j.status !== "posted" || j.supplier !== sName) return false;
    if (startDateStr && j.op_date && j.op_date <= startDateStr) return false;
    return true;
  });

  const items = [];
  let unpaidInvoicesSum = startBal > 0 ? startBal : 0;
  let advanceInvoicesSum = 0;
  let paymentsSum = startBal < 0 ? Math.abs(startBal) : 0;

  if (Math.round(startBal) !== 0) {
    items.push({
      id: -1,
      type: startBal > 0 ? "start_debt" : "start_adv",
      date: startDateStr || "",
      tt: "Старт обліку",
      isDebt: startBal > 0,
      resp: "—",
      buyAmt: startBal > 0 ? startBal : 0,
      paidAmt: startBal < 0 ? Math.abs(startBal) : 0,
      payDate: startBal < 0 && startDateStr ? fmtDate(startDateStr) : "",
      saldo: startBal
    });
  }

  posted.forEach(j => {
    const op = j.op_type || "";
    if (buyOps.includes(op)) {
      const sum = +j.amount_buy || 0;
      if (sum <= 0) return;
      const isDebt = !j.responsible || j.responsible === "Борг" || j.payment_status === "debt";
      const isAdvCovered = j.responsible === "Аванс";
      const tt = j.outlet_to || j.outlet_from || "—";
      const payDateStr = isDebt ? "" : (parseBuyPayDateDisplay(j.comment) || fmtDate(j.op_date));
      const paidAmt = isDebt ? 0 : sum;
      const saldoAmt = isDebt ? sum : 0;

      if (isDebt) unpaidInvoicesSum += sum;
      else if (isAdvCovered) advanceInvoicesSum += sum;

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
      paymentsSum += sum;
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

  const freeAdv = +Math.max(0, paymentsSum - advanceInvoicesSum).toFixed(2);
  const totalDebt = +(unpaidInvoicesSum - freeAdv).toFixed(2);

  const chrono = items.slice().sort((a, b) => {
    const cmp = (a.date || "").localeCompare(b.date || "");
    if (cmp !== 0) return cmp;
    return (a.id || 0) - (b.id || 0);
  });

  const unpaidInvoices = chrono.filter(it => it.type === "invoice" && it.isDebt);

  return {
    supplier: supObj,
    startBalance: startBal,
    balance: totalDebt,
    freeAdvance: freeAdv,
    eventsChrono: chrono,
    unpaidInvoices
  };
}

function openDebtSupplierDetail(name, mode) {
  if (debtsViewState.supplier === name && debtsViewState.mode === mode) {
    debtsViewState.supplier = null;
    debtsViewState.selectedIds = [];
  } else {
    if (debtsViewState.supplier !== name) {
      debtsViewState.selectedIds = [];
    }
    debtsViewState.supplier = name;
    debtsViewState.mode = mode;
  }
  renderDebtsReport();
}

function toggleDebtsSortOrder() {
  const cur = debtsViewState.sortOrder || (typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc");
  debtsViewState.sortOrder = cur === "desc" ? "asc" : "desc";
  renderDebtsReport();
}

function resetDebtsDateFilter() {
  debtsViewState.dateFrom = "";
  debtsViewState.dateTo = "";
  renderDebtsReport();
}

function toggleDebtInvoiceCheck(id, checked) {
  const numId = +id;
  if (checked) {
    if (!debtsViewState.selectedIds.includes(numId)) {
      debtsViewState.selectedIds.push(numId);
    }
  } else {
    debtsViewState.selectedIds = debtsViewState.selectedIds.filter(x => x !== numId);
  }
  renderDebtsReport();
}

function toggleAllDebtInvoicesCheck(checked, visibleIds) {
  if (checked) {
    visibleIds.forEach(id => {
      if (!debtsViewState.selectedIds.includes(+id)) {
        debtsViewState.selectedIds.push(+id);
      }
    });
  } else {
    const set = new Set(visibleIds.map(Number));
    debtsViewState.selectedIds = debtsViewState.selectedIds.filter(x => !set.has(x));
  }
  renderDebtsReport();
}

function openPaySelectedDebtsModal() {
  const ids = debtsViewState.selectedIds || [];
  if (!ids.length) {
    showAlertModal("Спочатку відмітьте галочками одну або кілька накладних для оплати.", "Накладні не обрані");
    return;
  }

  const targetRecs = (journal || [])
    .filter(j => ids.includes(j.id))
    .slice()
    .sort((a, b) => (a.op_date || "").localeCompare(b.op_date || "") || (a.id - b.id));
  if (!targetRecs.length) return;

  const sName = debtsViewState.supplier || "";
  const freeAdv = getSupplierFreeAdvance(sName);
  const totalSum = +targetRecs.reduce((acc, r) => acc + (+r.amount_buy || 0), 0).toFixed(2);
  const advApplied = +Math.min(totalSum, freeAdv).toFixed(2);
  const cashToPay = +Math.max(0, totalSum - advApplied).toFixed(2);

  const sumStr = formatJoNum(totalSum, 2);
  const advStr = formatJoNum(advApplied, 2);
  const cashStr = formatJoNum(cashToPay, 2);
  const today = new Date().toISOString().slice(0, 10);
  const isAdmin = curUser && curUser.role === "admin";
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;

  const advLineHtml = advApplied > 0
    ? `<div><b>Враховано аванс:</b> <span style="color:#15803d; font-weight:700;">−${advStr} грн</span></div>
       <div><b>До сплати з гаманця:</b> <span style="color:#dc2626; font-weight:700;">${cashStr || "0,00"} грн</span></div>`
    : "";

  const infoBoxHtml = `
    <div style="margin-bottom:12px; padding:8px 10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px; font-size:13px; color:#334155; line-height:1.5;">
      <div><b>Постачальник:</b> ${sName || "—"}</div>
      <div><b>Обрано накладних:</b> ${targetRecs.length} шт. на суму <b>${sumStr} грн</b></div>
      ${advLineHtml}
    </div>`;

  const dateRowHtml = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:12px;">
      <label style="margin:0; font-size:14px; font-weight:600; color:#334155; white-space:nowrap;">Дата оплати</label>
      <div style="width:170px; flex-shrink:0;"><input id="mBulkPayDate" type="date" style="width:100%; box-sizing:border-box; margin:0;" value="${today}"></div>
    </div>`;

  if (cashToPay <= 0) {
    openAppModal({
      title: "Закриття за рахунок авансу",
      bodyHtml: `
        ${infoBoxHtml}
        ${dateRowHtml}
        <div style="font-size:13px; color:#15803d;">Накладні будуть повністю закриті за рахунок наявного авансу (зі статусом <b>Аванс</b>).</div>`,
      buttons: [
        {
          text: "Підтвердити",
          type: "green",
          primary: true,
          onClick: () => confirmPaySelectedDebts("Аванс", 0, advApplied)
        },
        {
          text: "Відміна",
          type: "gray",
          onClick: closeAppModal
        }
      ]
    });
    return;
  }

  if (isAdmin && users.length > 1) {
    const btnStyle = isMob
      ? "width:100%; padding:14px 16px; font-size:16px; font-weight:600; text-align:center;"
      : "width:100%; padding:9px 12px; font-size:14px; font-weight:600; text-align:center;";

    const userBtns = users.map(u => {
      const safeUser = u.display_name.replace(/'/g, "\\'");
      return `<button type="button" class="btn btn-blue" style="${btnStyle}" onclick="confirmPaySelectedDebts('${safeUser}', ${cashToPay}, ${advApplied})">${u.display_name}</button>`;
    }).join("");

    openAppModal({
      title: advApplied > 0 ? "З чийого гаманця доплата?" : "З чийого гаманця оплата?",
      bodyHtml: `
        ${infoBoxHtml}
        ${dateRowHtml}
        <div style="display:flex; flex-direction:column; gap:${isMob ? '10px' : '8px'};">
          ${userBtns}
          <button type="button" class="btn btn-gray" style="${btnStyle} margin-top:4px;" onclick="closeAppModal()">Відміна</button>
        </div>`
    });
  } else {
    const payerName = curUser ? curUser.display_name : (users[0] ? users[0].display_name : "");
    openAppModal({
      title: "Підтвердження оплати",
      bodyHtml: `
        ${infoBoxHtml}
        ${dateRowHtml}
        <div style="font-size:13px; color:#475569;">Сума <b>${cashStr} грн</b> буде списана з гаманця: <b>${payerName}</b></div>`,
      buttons: [
        {
          text: "Оплатити",
          type: "green",
          primary: true,
          onClick: () => confirmPaySelectedDebts(payerName, cashToPay, advApplied)
        },
        {
          text: "Відміна",
          type: "gray",
          onClick: closeAppModal
        }
      ]
    });
  }
}

async function confirmPaySelectedDebts(payerName, cashToPay, advApplied) {
  const payDateEl = document.getElementById("mBulkPayDate");
  const payDateIso = payDateEl ? payDateEl.value : new Date().toISOString().slice(0, 10);
  if (!payDateIso) { showAlertModal("Вкажіть дату оплати!"); return; }
  if (!payerName) { showAlertModal("Не визначено відповідального за оплату!"); return; }

  const ids = debtsViewState.selectedIds || [];
  const targetRecs = (journal || [])
    .filter(j => ids.includes(j.id))
    .slice()
    .sort((a, b) => (a.op_date || "").localeCompare(b.op_date || "") || (a.id - b.id));

  const sName = debtsViewState.supplier || "";
  const useAdvanceMode = (+advApplied || 0) > 0;

  if (useAdvanceMode && (+cashToPay || 0) > 0) {
    const payRow = {
      op_date: payDateIso,
      status: "posted",
      op_type: "Опл. пост.",
      outlet_from: null,
      outlet_to: null,
      responsible: payerName,
      seller: null,
      supplier: sName || null,
      expense_category: null,
      is_candy: null,
      weight_kg: 0,
      amount_cash: +(+cashToPay).toFixed(2),
      amount_cashless: 0,
      amount_buy: 0,
      amount_sell: 0,
      amount_sell_to: 0,
      payment_status: null,
      salary_accrued: 0,
      link_group: null,
      comment: "Доплата по накладних"
    };
    const { error: payErr } = await db.from("journal").insert(payRow);
    if (payErr) {
      showAlertModal("Помилка створення платежу: " + payErr.message);
      return;
    }
  }

  for (const rec of targetRecs) {
    const invSum = +(+rec.amount_buy || 0).toFixed(2);
    const totalSell = +rec.amount_sell || 0;
    const invResp = useAdvanceMode ? "Аванс" : payerName;

    const userComm = stripAutoMarkupComment(rec.comment);
    const newComment = buildBuyFullComment(totalSell, invSum, payDateIso, userComm);

    const { error } = await db.from("journal").update({
      responsible: invResp,
      payment_status: "paid",
      link_group: null,
      comment: newComment
    }).eq("id", rec.id);

    if (error) {
      showAlertModal("Помилка оплати: " + error.message);
      return;
    }
  }

  debtsViewState.selectedIds = [];
  closeAppModal();
  loadAll();
}

function buildPartnerParityBlockHtml(isMob, cellPad, tblStyle) {
  const sb = typeof getStartBalanceConfig === "function" ? getStartBalanceConfig() : null;
  const startDateStr = (sb && typeof sb.startDate === "string") ? sb.startDate.trim() : "";
  const parityMap = (sb && sb.userParity) ? sb.userParity : {};

  const activePartners = (users || []).slice().sort((a, b) => a.id - b.id);
  if (activePartners.length === 0) return "";

  const withdrawOps = ["Виведення коштів", "Виведення прибутку"];
  const posted = (journal || []).filter(j => {
    if (j.status !== "posted") return false;
    if (startDateStr && j.op_date && j.op_date <= startDateStr) return false;
    return true;
  });

  const withdrawnByUser = {};
  activePartners.forEach(u => { withdrawnByUser[u.display_name] = 0; });

  posted.forEach(j => {
    if (withdrawOps.includes(j.op_type) && j.responsible && withdrawnByUser.hasOwnProperty(j.responsible)) {
      withdrawnByUser[j.responsible] += (+j.amount_cash || 0);
    }
  });

  // Вирівнюємо на основі стартового сальдо паритету та вже виведених коштів після старту
  const netItems = activePartners.map(u => {
    const name = u.display_name;
    const startSaldo = +parityMap[name] || 0;
    const withdrawn = withdrawnByUser[name] || 0;
    const currentSaldo = +(startSaldo - withdrawn).toFixed(2);
    return {
      name,
      startSaldo,
      withdrawn,
      currentSaldo
    };
  });

  const minSaldo = Math.min(...netItems.map(x => x.currentSaldo));
  const rows = netItems.map(item => {
    const toWithdraw = +(item.currentSaldo - minSaldo).toFixed(2);
    const curRound = Math.round(item.currentSaldo);
    const curColor = curRound > 0 ? "#16a34a" : (curRound < 0 ? "#dc2626" : "#0f172a");
    const toWColor = Math.round(toWithdraw) > 0 ? "#16a34a" : "#64748b";

    return `<tr>
      <td style="${cellPad} border:1px solid #000;"><b>${item.name}</b></td>
      <td style="${cellPad} border:1px solid #000; text-align:right; color:${curColor};">${formatWholeNum(item.currentSaldo)}</td>
      <td style="${cellPad} border:1px solid #000; text-align:right; font-weight:700; color:${toWColor};">${toWithdraw > 0 ? formatWholeNum(toWithdraw) : "0"}</td>
    </tr>`;
  }).join("");

  return `
    <div class="card" style="margin-top:14px;">
      <h3 style="margin-top:0; margin-bottom:10px;">Паритет виведення коштів (партнери)</h3>
      <div style="overflow-x:auto;">
        <table class="tbl-compact" style="${tblStyle} border-collapse:collapse;">
          <tr>
            <th style="${cellPad} border:1px solid #000; text-align:center;">Партнер</th>
            <th style="${cellPad} border:1px solid #000; text-align:center;">Поточне сальдо (грн)</th>
            <th style="${cellPad} border:1px solid #000; text-align:center;">До вирівнювання (грн)</th>
          </tr>
          ${rows}
        </table>
      </div>
    </div>`;
}

function renderDebtsReport() {
  const container = document.getElementById("tabDebts");
  if (!container) return;

  if (!debtsViewState.sortOrder) {
    debtsViewState.sortOrder = typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc";
  }

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const useShortMob = typeof shouldUseShortNamesOnMobile === "function" ? shouldUseShortNamesOnMobile("debts") : isMob;
  const activeSuppliers = (suppliers || []).slice().sort((a, b) => a.name.localeCompare(b.name, "uk"));

  const cellPad = isMob ? "padding:9px 10px; font-size:15px;" : "padding:7px 14px;";
  const tblStyle = isMob ? "width:100%;" : "width:auto; min-width:300px;";
  const detTblStyle = isMob ? "width:100%;" : "width:max-content; min-width:340px;";

  const parityHtml = buildPartnerParityBlockHtml(isMob, cellPad, tblStyle);

  const allReports = activeSuppliers.map(s => buildSupplierDebtReport(s));
  const reports = allReports.filter(r => Math.round(r.balance) !== 0);

  if (!reports.length) {
    container.innerHTML = `
      <div class="card">
        <h3 style="margin-top:0; margin-bottom:8px;">Борги постачальникам</h3>
        <p style="color:#64748b; margin-bottom:0;">Активних боргів чи авансів немає.</p>
      </div>
      ${parityHtml}`;
    return;
  }

  if (debtsViewState.supplier && !reports.some(r => r.supplier.name === debtsViewState.supplier)) {
    debtsViewState.supplier = null;
    debtsViewState.selectedIds = [];
  }

  let sumBal = 0;
  reports.forEach(r => { sumBal += r.balance; });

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

        const hResp = useShortMob ? "Відп" : "Відповід.";
        const hBuy = useShortMob ? "Зак." : "Закупівля<br>грн";
        const hPaid = useShortMob ? "Опл." : "Оплачено<br>грн";
        const hPayDate = useShortMob ? "Дата опл." : "Дата оплати";
        const hSaldo = useShortMob ? "Сальдо" : "Сальдо<br>грн";

        const detRows = list.length === 0
          ? `<tr><td colspan="7" style="${detCellPad} border:1px solid #000; text-align:center; color:#64748b;">Немає записів за обраний період</td></tr>`
          : list.map(ev => {
              const ttInfo = (ev.tt !== "—" && ev.tt !== "Старт обліку") ? getJoEntityInfo(ev.tt, "tt", useShortMob) : { text: ev.tt, color: "" };
              const ttBg = ttInfo.color ? `background:${ttInfo.color};` : "";
              const respInfo = (ev.resp && ev.resp !== "—") ? getJoEntityInfo(ev.resp, "user", useShortMob) : { text: "—", color: "" };
              const respBg = respInfo.color ? `background:${respInfo.color};` : "";
              const isPay = ev.type === "payment" || ev.type === "start_adv";
              const isStart = ev.type === "start_debt" || ev.type === "start_adv";
              const rowStyle = isStart ? "background:#eff6ff;" : (isPay ? "background:#fef9c3;" : "");
              const saldoColor = ev.saldo > 0 ? "#dc2626" : (ev.saldo < 0 ? "#16a34a" : "#0f172a");
              return `<tr style="${rowStyle}">
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap;">${fmtDate(ev.date)}</td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap; ${ttBg}">${ttInfo.text}</td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap; ${respBg}">${respInfo.text}</td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap; text-align:right; font-weight:600;">${ev.buyAmt > 0 ? formatJoNum(ev.buyAmt, 2) : "—"}</td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap; text-align:right; font-weight:600; color:#15803d;">${ev.paidAmt > 0 ? formatJoNum(ev.paidAmt, 2) : "—"}</td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap; text-align:center;">${ev.payDate || "—"}</td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap; text-align:right; font-weight:700; color:${saldoColor};">${formatJoNum(ev.saldo, 2) || "0,00"}</td>
              </tr>`;
            }).join("")
            + `<tr style="background:#f1f5f9; font-weight:700;">
                <td colspan="3" style="${detCellPad} border:1px solid #000; white-space:nowrap;">Разом</td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap; text-align:right;">${sumBuy > 0 ? formatJoNum(sumBuy, 2) : "0,00"}</td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap; text-align:right; color:#15803d;">${sumPaid > 0 ? formatJoNum(sumPaid, 2) : "0,00"}</td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap; text-align:center;">—</td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap; text-align:right; color:${pSaldoColor};">${formatJoNum(sumSaldo, 2) || "0,00"}</td>
              </tr>`;

        detailsHtml = `
          <div class="card" style="margin-top:14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px;">
              <h3 style="margin:0;">Деталізація: ${rep.supplier.name}</h3>
              <button type="button" class="btn btn-gray" style="padding:5px 10px;" onclick="openDebtSupplierDetail('${safeName}', 'history')">Згорнути</button>
            </div>
            ${controlsBar}
            <div style="overflow-x:auto;">
              <table class="tbl-compact" style="${detTblStyle} border-collapse:collapse;">
                <tr>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">Дата</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">Точка</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hResp}</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hBuy}</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hPaid}</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hPayDate}</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hSaldo}</th>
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

        const visibleIds = uList.map(inv => inv.id);
        const validSet = new Set(rep.unpaidInvoices.map(inv => inv.id));
        debtsViewState.selectedIds = debtsViewState.selectedIds.filter(id => validSet.has(id));

        const allChecked = uList.length > 0 && visibleIds.every(id => debtsViewState.selectedIds.includes(id));
        const chkSize = isMob ? "width:20px; height:20px; cursor:pointer;" : "width:16px; height:16px; cursor:pointer;";
        const hBuy = useShortMob ? "Зак." : "Закупівля<br>грн";

        let sumUnpaidFiltered = 0;
        let sumSelected = 0;
        uList.forEach(inv => {
          sumUnpaidFiltered += inv.buyAmt;
          if (debtsViewState.selectedIds.includes(inv.id)) {
            sumSelected += inv.buyAmt;
          }
        });

        const freeAdv = rep.freeAdvance || 0;
        const netToPay = +Math.max(0, sumSelected - freeAdv).toFixed(2);

        const advBannerHtml = freeAdv > 0
          ? `<div style="margin-bottom:10px; padding:7px 10px; background:#f0fdf4; border:1px solid #86efac; border-radius:6px; font-size:13px; color:#15803d; font-weight:600; width:${isMob ? '100%' : 'max-content'}; min-width:${isMob ? '0' : '340px'};">
               Вільний аванс постачальника: ${formatJoNum(freeAdv, 2)} грн (буде враховано при оплаті)
             </div>`
          : "";

        let selectedTopHtml = "";
        if (sumSelected > 0) {
          if (freeAdv > 0) {
            selectedTopHtml = `<div style="font-size:13px; line-height:1.4;">
              <div style="color:#334155;">Обрано: <b>${formatJoNum(sumSelected, 2)}</b> | Аванс: <b style="color:#15803d;">−${formatJoNum(Math.min(sumSelected, freeAdv), 2)}</b></div>
              <div style="color:#15803d; font-weight:700;">До сплати з гаманця: ${formatJoNum(netToPay, 2) || "0,00"} грн</div>
            </div>`;
          } else {
            selectedTopHtml = `<span style="font-size:13px; font-weight:700; color:#15803d;">Введено до оплати: ${formatJoNum(sumSelected, 2)}</span>`;
          }
        }

        const payActionBar = uList.length > 0
          ? `<div style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; width:${isMob ? '100%' : 'max-content'}; min-width:${isMob ? '0' : '340px'};">
               <div>${selectedTopHtml}</div>
               <button type="button" class="btn btn-green" style="padding:7px 14px; font-weight:600;" onclick="openPaySelectedDebtsModal()">Оплатити${debtsViewState.selectedIds.length > 0 ? ' (' + debtsViewState.selectedIds.length + ')' : ''}</button>
             </div>`
          : "";

        const startDebtNoticeHtml = rep.startBalance > 0
          ? `<div style="margin-bottom:10px; padding:7px 10px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:6px; font-size:13px; color:#1e3a8a; font-weight:600; width:${isMob ? '100%' : 'max-content'}; min-width:${isMob ? '0' : '340px'};">
               Стартовий борг на початок обліку: ${formatJoNum(rep.startBalance, 2)} грн
             </div>`
          : "";

        const uRows = uList.length === 0
          ? `<tr><td colspan="4" style="${detCellPad} border:1px solid #000; text-align:center; color:#16a34a; font-weight:600;">Неоплачених накладних немає</td></tr>`
          : uList.map(inv => {
              const ttInfo = inv.tt !== "—" ? getJoEntityInfo(inv.tt, "tt", useShortMob) : { text: "—", color: "" };
              const ttBg = ttInfo.color ? `background:${ttInfo.color};` : "";
              const isChecked = debtsViewState.selectedIds.includes(inv.id);
              const rowBg = isChecked ? "background:#f0fdf4;" : "";
              return `<tr style="${rowBg}">
                <td style="${detCellPad} border:1px solid #000; text-align:center; width:1%;"><input type="checkbox" style="${chkSize}" ${isChecked ? "checked" : ""} onchange="toggleDebtInvoiceCheck(${inv.id}, this.checked)"></td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap;">${fmtDate(inv.date)}</td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap; ${ttBg}">${ttInfo.text}</td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap; text-align:right; font-weight:700; color:#dc2626; cursor:pointer;" onclick="toggleDebtInvoiceCheck(${inv.id}, ${!isChecked})" title="Натисніть, щоб обрати або зняти вибір">${formatJoNum(inv.buyAmt, 2)}</td>
              </tr>`;
            }).join("")
            + `<tr style="background:#fef2f2; font-weight:700;">
                <td colspan="3" style="${detCellPad} border:1px solid #000; white-space:nowrap;">Разом по накладних</td>
                <td style="${detCellPad} border:1px solid #000; white-space:nowrap; text-align:right; color:#dc2626;">${formatJoNum(sumUnpaidFiltered, 2) || "0,00"}</td>
              </tr>`;

        detailsHtml = `
          <div class="card" style="margin-top:14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px;">
              <h3 style="margin:0; color:#dc2626;">Неоплачені накладні: ${rep.supplier.name}</h3>
              <button type="button" class="btn btn-gray" style="padding:5px 10px;" onclick="openDebtSupplierDetail('${safeName}', 'unpaid')">Згорнути</button>
            </div>
            ${controlsBar}
            ${startDebtNoticeHtml}
            ${advBannerHtml}
            ${payActionBar}
            <div style="overflow-x:auto;">
              <table class="tbl-compact" style="${detTblStyle} border-collapse:collapse;">
                <tr>
                  <th style="${detCellPad} border:1px solid #000; text-align:center; width:1%;"><input type="checkbox" style="${chkSize}" ${allChecked ? "checked" : ""} onchange="toggleAllDebtInvoicesCheck(this.checked, [${visibleIds.join(',')}])"></th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">Дата</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">Точка</th>
                  <th style="${detCellPad} border:1px solid #000; text-align:center;">${hBuy}</th>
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
    ${parityHtml}
  `;
}
