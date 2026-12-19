let debtsViewState = {
  sortOrder: typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc",
  selectedSupplier: "all",
  expandedSuppliers: {}
};

function toggleDebtsSortOrder() {
  debtsViewState.sortOrder = debtsViewState.sortOrder === "desc" ? "asc" : "desc";
  renderDebts();
}

function toggleDebtsSupplierExpand(supName) {
  if (!supName) return;
  debtsViewState.expandedSuppliers[supName] = !debtsViewState.expandedSuppliers[supName];
  renderDebts();
}

function formatDebtsNum(val) {
  if (val === null || val === undefined || isNaN(val)) return "0,00";
  const num = +val;
  const sign = num < 0 ? "-" : "";
  const fixed = Math.abs(num).toFixed(2);
  const parts = fixed.split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return sign + parts.join(",");
}

function renderDebts() {
  const container = document.getElementById("tabDebts") || document.getElementById("tabCalc");
  if (!container) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const useShort = typeof shouldUseMobileShort === "function" ? shouldUseMobileShort("debts") : isMob;
  const posted = (journal || []).filter(j => j.status === "posted");

  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const payOps = ["Опл. пост.", "Аванс під товар", "Оплата постачальнику"];

  const startData = (typeof getAppStartBalanceConfig === "function")
    ? getAppStartBalanceConfig()
    : ((typeof getStartBalanceData === "function") ? getStartBalanceData() : null);
  const startSuppliers = (startData && startData.suppliers) ? startData.suppliers : {};

  const supMap = new Map();
  (suppliers || []).forEach(s => {
    supMap.set(s.name, {
      name: s.name,
      startDebt: +(startSuppliers[s.name] || 0),
      totalBuy: 0,
      totalPaid: 0,
      ops: []
    });
  });

  Object.keys(startSuppliers).forEach(sName => {
    const val = +startSuppliers[sName] || 0;
    if (val !== 0 && !supMap.has(sName)) {
      supMap.set(sName, {
        name: sName,
        startDebt: val,
        totalBuy: 0,
        totalPaid: 0,
        ops: []
      });
    }
  });

  posted.forEach(j => {
    const op = j.op_type || "";
    const sup = (j.supplier || "").trim();
    if (!sup) return;
    if (!buyOps.includes(op) && !payOps.includes(op)) return;

    if (!supMap.has(sup)) {
      supMap.set(sup, {
        name: sup,
        startDebt: 0,
        totalBuy: 0,
        totalPaid: 0,
        ops: []
      });
    }

    const entry = supMap.get(sup);
    if (buyOps.includes(op)) {
      const buySum = +j.amount_buy || 0;
      const isDirectPaid = j.responsible && j.responsible !== "Борг" && j.responsible !== "Аванс";
      entry.totalBuy += buySum;
      if (isDirectPaid) {
        entry.totalPaid += buySum;
      }
      entry.ops.push({
        id: j.id,
        date: j.op_date,
        type: "Закупівля",
        outlet: j.outlet_to || j.outlet_from || "",
        resp: j.responsible || "Борг",
        buy: buySum,
        paid: isDirectPaid ? buySum : 0,
        comment: j.comment || ""
      });
    } else if (payOps.includes(op)) {
      const paySum = +j.amount_cash || 0;
      entry.totalPaid += paySum;
      entry.ops.push({
        id: j.id,
        date: j.op_date,
        type: "Оплата",
        outlet: "",
        resp: j.responsible || "",
        buy: 0,
        paid: paySum,
        comment: j.comment || ""
      });
    }
  });

  let supList = Array.from(supMap.values()).map(s => {
    const debt = +(s.startDebt + s.totalBuy - s.totalPaid).toFixed(2);
    return { ...s, debt };
  });

  if (debtsViewState.selectedSupplier !== "all") {
    supList = supList.filter(s => s.name === debtsViewState.selectedSupplier);
  }

  supList.sort((a, b) => a.name.localeCompare(b.name, "uk"));

  let grandDebt = 0;
  supList.forEach(s => { grandDebt += s.debt; });

  const esc = (str) => String(str || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const allSupNames = Array.from(supMap.keys()).sort((a, b) => a.localeCompare(b, "uk"));
  const supOpts = [`<option value="all" ${debtsViewState.selectedSupplier === "all" ? "selected" : ""}>Усі постачальники</option>`]
    .concat(allSupNames.map(n => `<option value="${esc(n)}" ${debtsViewState.selectedSupplier === n ? "selected" : ""}>${n}</option>`))
    .join("");

  const sortIcon = debtsViewState.sortOrder === "desc" ? "↓" : "↑";
  const sortTitle = debtsViewState.sortOrder === "desc" ? "Спочатку нові" : "Спочатку старі";

  const cellBorder = "border:1px solid #000;";
  const thStyle = `padding:7px 10px; ${cellBorder} background:#f1f5f9; font-weight:600; text-align:center; white-space:nowrap;`;
  const tdBase = `padding:6px 10px; ${cellBorder} white-space:nowrap;`;
  const tdNum = `${tdBase} text-align:right;`;

  let rowsHtml = "";
  if (supList.length === 0) {
    rowsHtml = `<tr><td colspan="5" style="${tdBase} text-align:center; color:#64748b; padding:14px;">Немає даних по постачальниках</td></tr>`;
  } else {
    supList.forEach(sup => {
      const isExp = !!debtsViewState.expandedSuppliers[sup.name];
      const arrow = isExp ? "▼" : "▶";
      const safeSup = sup.name.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
      const debtColor = sup.debt > 0.01 ? "#dc2626" : (sup.debt < -0.01 ? "#16a34a" : "#0f172a");
      const debtLabel = sup.debt < -0.01 ? `${formatDebtsNum(sup.debt)} (аванс)` : formatDebtsNum(sup.debt);

      rowsHtml += `
        <tr style="background:${isExp ? '#eff6ff' : '#fff'}; cursor:pointer;" onclick="toggleDebtsSupplierExpand('${safeSup}')">
          <td style="${tdBase} font-weight:600;">${arrow} ${sup.name}</td>
          <td style="${tdNum}">${formatDebtsNum(sup.startDebt)}</td>
          <td style="${tdNum}">${formatDebtsNum(sup.totalBuy)}</td>
          <td style="${tdNum}">${formatDebtsNum(sup.totalPaid)}</td>
          <td style="${tdNum} font-weight:700; color:${debtColor};">${debtLabel}</td>
        </tr>`;

      if (isExp) {
        const sortedOps = sup.ops.slice().sort((a, b) => {
          const cmp = (a.date || "").localeCompare(b.date || "");
          if (cmp !== 0) return debtsViewState.sortOrder === "desc" ? -cmp : cmp;
          return debtsViewState.sortOrder === "desc" ? (b.id - a.id) : (a.id - b.id);
        });

        if (sortedOps.length === 0) {
          rowsHtml += `
            <tr style="background:#f8fafc;">
              <td colspan="5" style="${tdBase} padding-left:24px; color:#64748b; font-size:13px;">Операцій у журналі немає</td>
            </tr>`;
        } else {
          sortedOps.forEach(op => {
            const ttInfo = (op.outlet && typeof getJoEntityInfo === "function")
              ? getJoEntityInfo(op.outlet, "tt", useShort)
              : { text: op.outlet || "" };
            const respInfo = (op.resp && typeof getJoEntityInfo === "function")
              ? getJoEntityInfo(op.resp, "user", useShort)
              : { text: op.resp || "" };

            const detailParts = [op.type];
            if (ttInfo.text) detailParts.push(ttInfo.text);
            if (respInfo.text) detailParts.push(`(${respInfo.text})`);

            rowsHtml += `
              <tr style="background:#f8fafc; font-size:13px;">
                <td style="${tdBase} padding-left:22px;">${fmtDate(op.date)} — ${detailParts.join(" ")}</td>
                <td style="${tdNum} color:#94a3b8;">—</td>
                <td style="${tdNum}">${op.buy > 0 ? formatDebtsNum(op.buy) : "—"}</td>
                <td style="${tdNum}">${op.paid > 0 ? formatDebtsNum(op.paid) : "—"}</td>
                <td style="${tdBase} color:#475569; max-width:220px; overflow:hidden; text-overflow:ellipsis;" title="${esc(op.comment)}">${op.comment || "—"}</td>
              </tr>`;
          });
        }
      }
    });

    const grandColor = grandDebt > 0.01 ? "#dc2626" : (grandDebt < -0.01 ? "#16a34a" : "#0f172a");
    rowsHtml += `
      <tr style="background:#f1f5f9; font-weight:700;">
        <td colspan="4" style="${tdBase}">Загальний баланс по постачальниках:</td>
        <td style="${tdNum} color:${grandColor};">${formatDebtsNum(grandDebt)}</td>
      </tr>`;
  }

  const wrapStyle = isMob
    ? "overflow-x:auto; max-width:100%;"
    : "display:inline-block; max-width:100%; overflow-x:auto;";
  const tblStyle = isMob
    ? "width:100%; border-collapse:collapse; margin:0;"
    : "width:auto !important; table-layout:auto !important; border-collapse:collapse; margin:0;";

  container.innerHTML = `
    <div style="margin-bottom:10px; display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
      <select onchange="debtsViewState.selectedSupplier=this.value; renderDebts();" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1; font-size:13px;">
        ${supOpts}
      </select>
      <button type="button" class="btn btn-gray" style="width:32px; height:32px; padding:0; font-size:15px; font-weight:700; display:inline-flex; align-items:center; justify-content:center;" onclick="toggleDebtsSortOrder()" title="${sortTitle}">${sortIcon}</button>
    </div>
    <div style="${wrapStyle}">
      <table style="${tblStyle}">
        <thead>
          <tr>
            <th style="${thStyle}">Постачальник</th>
            <th style="${thStyle}">Старт боргу</th>
            <th style="${thStyle}">Закупівлі</th>
            <th style="${thStyle}">Оплачено</th>
            <th style="${thStyle}">Залишок боргу</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>`;
}
