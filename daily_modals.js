function formatDailyModalPct(val) {
  if (typeof formatDailyPct === "function") return formatDailyPct(val);
  const num = (+val || 0);
  return `${num.toFixed(1).replace(".", ",")}%`;
}

// розклад вільних грошей (є тільки в днях після старту обліку)
function dailyCashPartsHtml(dayObj) {
  const p = dayObj.cashParts;
  if (!p) return "";
  return `<div style="font-size:12px; color:#64748b; text-align:right; margin-bottom:4px;">У відповідальних: ${formatDailyInt(p.holders)} • На точках: ${formatDailyInt(p.outletCash)} • Борги ЗП: −${formatDailyInt(p.salaryDebt)} • Борги пост.: −${formatDailyInt(p.supplierDebt)}</div>`;
}

function openDailyNetworkDayCard(dateStr) {
  const dayObj = lastCalculatedDailyMap[dateStr];
  if (!dayObj) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const rowCss = "display:flex; justify-content:space-between; align-items:center; gap:10px; padding:4px 0; border-bottom:1px solid #f1f5f9; font-size:13.5px;";
  const secTitle = "font-size:11.5px; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; color:#1e3a8a; background:#eff6ff; border-left:3px solid #2563eb; padding:5px 8px; border-radius:4px; margin:11px 0 6px 0;";

  const ttRowsHtml = (dayObj.perOutlet || []).map(tt => {
    const pCol = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");
    const safeTt = tt.name.replace(/'/g, "\\'");
    return `
      <div onclick="openDailyOutletDayCard('${dateStr}', '${safeTt}', true)" style="${rowCss} cursor:pointer; padding:5px 4px; border-radius:6px;" title="Натисніть для картки точки">
        <span style="font-weight:600; color:#1e293b;">${udName(tt.name, "tt")} ›</span>
        <span style="white-space:nowrap; font-variant-numeric:tabular-nums;">
          <span style="color:#64748b; font-size:12.5px; margin-right:8px;">${formatDailyInt(tt.kasa)}</span>
          <b style="color:${pCol};">${formatDailyInt(tt.profit)}</b>
        </span>
      </div>`;
  }).join("");

  const hasCashSplit = (dayObj.kasaCash > 0 && dayObj.kasaCashless > 0);
  const kasaSplitHtml = hasCashSplit
    ? `<div style="font-size:12px; color:#64748b; text-align:right; margin-top:-2px; margin-bottom:4px;">гот. ${formatDailyInt(dayObj.kasaCash)} / б/г ${formatDailyInt(dayObj.kasaCashless)}</div>`
    : "";

  const zpColor = Math.round(dayObj.zp) > 0 ? "#dc2626" : "#0f172a";
  const expColor = Math.round(dayObj.expenses) > 0 ? "#dc2626" : "#0f172a";

  const genExpHtml = (dayObj.generalExpDetails && dayObj.generalExpDetails.length > 0)
    ? dayObj.generalExpDetails.map(e => {
        const c = Math.round(e.amount) > 0 ? "#dc2626" : "#0f172a";
        return `<div style="${rowCss}"><span>${e.label}</span><b style="color:${c};">${formatDailyInt(e.amount)} грн</b></div>`;
      }).join("")
    : (dayObj.generalExpenses > 0
      ? `<div style="${rowCss}"><span>Загальні витрати</span><b style="color:#dc2626;">${formatDailyInt(dayObj.generalExpenses)} грн</b></div>`
      : "");

  const walletsDetailHtml = (dayObj.walletsBreakdown && dayObj.walletsBreakdown.length > 1)
    ? `<div style="font-size:12px; color:#64748b; text-align:right; margin-top:-2px; margin-bottom:4px;">${dayObj.walletsBreakdown.map(w => `${w.name}: ${formatDailyInt(w.amount)}`).join(" • ")}</div>`
    : "";

  const stockColor = Math.round(dayObj.stockSellEnd) < 0 ? "#dc2626" : "#0f172a";
  const walletsColor = (dayObj.walletsEnd !== null && Math.round(dayObj.walletsEnd) < 0) ? "#dc2626" : "#0f172a";
  const totalAssetsColor = (dayObj.totalAssetsEnd !== null && Math.round(dayObj.totalAssetsEnd) < 0) ? "#dc2626" : "#0f172a";
  const totCol = Math.round(dayObj.profit) < 0 ? "#dc2626" : (Math.round(dayObj.profit) > 0 ? "#16a34a" : "#0f172a");

  openAppModal({
    title: `${fmtDate(dateStr)} — Мережа`,
    maxWidth: isMob ? "400px" : "410px",
    bodyHtml: `
      <div style="${secTitle} margin-top:0;">Точки (каса / заробіток)</div>
      ${ttRowsHtml}

      <div style="${secTitle}">Підсумки дня</div>
      <div style="${rowCss}"><span>Каса мережі (націнка ${formatDailyModalPct(dayObj.markupPct)}):</span><b>${formatDailyInt(dayObj.kasa)} грн</b></div>
      ${kasaSplitHtml}
      <div style="${rowCss}"><span>ЗП продавців:</span><b style="color:${zpColor};">${formatDailyInt(dayObj.zp)} грн</b></div>
      <div style="${rowCss}"><span>Витрати дня:</span><b style="color:${expColor};">${formatDailyInt(dayObj.expenses)} грн</b></div>
      ${genExpHtml}

      <div style="${secTitle}">Активи на кінець дня</div>
      <div style="${rowCss}"><span>Товар (прод. ціни):</span><b style="color:${stockColor};">${formatDailyInt(dayObj.stockSellEnd)} грн</b></div>
      ${dayObj.walletsEnd !== null && dayObj.walletsEnd !== undefined ? `<div style="${rowCss}"><span>Вільні гроші:</span><b style="color:${walletsColor};">${formatDailyInt(dayObj.walletsEnd)} грн</b></div>${walletsDetailHtml}${dailyCashPartsHtml(dayObj)}` : ""}
      ${dayObj.totalAssetsEnd !== null && dayObj.totalAssetsEnd !== undefined ? `<div style="${rowCss}"><span>Товар + вільні гроші:</span><b style="color:${totalAssetsColor};">${formatDailyInt(dayObj.totalAssetsEnd)} грн</b></div>` : ""}

      <div style="margin-top:11px; padding:9px 11px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; display:flex; justify-content:space-between; align-items:center; font-size:15px;">
        <span><b>Заробіток дня:</b></span>
        <b style="color:${totCol};">${formatDailyInt(dayObj.profit)} грн</b>
      </div>`,
    buttons: [
      { text: "Закрити", type: "gray", primary: true, onClick: closeAppModal }
    ]
  });
}

function openDailyOutletDayCard(dateStr, ttName, fromNetwork) {
  const dayObj = lastCalculatedDailyMap[dateStr];
  if (!dayObj) return;
  const tt = (dayObj.perOutlet || []).find(x => x.name === ttName);
  if (!tt) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const rowCss = "display:flex; justify-content:space-between; align-items:center; gap:10px; padding:4px 0; border-bottom:1px solid #f1f5f9; font-size:13.5px;";
  const secTitle = "font-size:11.5px; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; color:#1e3a8a; background:#eff6ff; border-left:3px solid #2563eb; padding:5px 8px; border-radius:4px; margin:11px 0 6px 0;";

  const hasCashSplit = (tt.kasaCash > 0 && tt.kasaCashless > 0);
  const kasaSplitHtml = hasCashSplit
    ? `<div style="font-size:12px; color:#64748b; text-align:right; margin-top:-2px; margin-bottom:4px;">гот. ${formatDailyInt(tt.kasaCash)} / б/г ${formatDailyInt(tt.kasaCashless)}</div>`
    : "";

  const specColor = Math.round(tt.specDiff) < 0 ? "#dc2626" : "#0f172a";
  const zpColor = Math.round(tt.zp) > 0 ? "#dc2626" : "#0f172a";

  const sellersStr = (tt.sellerNames && tt.sellerNames.length > 0) ? ` (${tt.sellerNames.join(", ")})` : "";
  const expListHtml = (tt.expDetails && tt.expDetails.length > 0)
    ? tt.expDetails.map(e => {
        const c = Math.round(e.amount) > 0 ? "#dc2626" : "#0f172a";
        return `<div style="${rowCss}"><span>${e.label}</span><b style="color:${c};">${formatDailyInt(e.amount)} грн</b></div>`;
      }).join("")
    : "";

  const moveBlockHtml = (tt.moveDetails && tt.moveDetails.length > 0)
    ? `<div style="${secTitle}">Рух товару</div>` + tt.moveDetails.map(m => {
        const isOutgoing = String(m.amountStr || "").trim().startsWith("−") || String(m.amountStr || "").trim().startsWith("-");
        const mColor = isOutgoing ? "#dc2626" : "#0f172a";
        return `<div style="${rowCss}"><span>${m.label}</span><b style="text-align:right; color:${mColor};">${m.amountStr}</b></div>`;
      }).join("")
    : "";

  const kgNote = tt.estKgEnd ? ` (~${String(tt.estKgEnd).replace(".", ",")} кг)` : "";
  const stockColor = Math.round(tt.stockSellEnd) < 0 ? "#dc2626" : "#0f172a";
  const profColor = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");

  const btns = [];
  if (fromNetwork) {
    btns.push({
      text: "← Мережа",
      type: "blue",
      onClick: () => openDailyNetworkDayCard(dateStr)
    });
  }
  btns.push({ text: "Закрити", type: "gray", primary: true, onClick: closeAppModal });

  openAppModal({
    title: `${fmtDate(dateStr)} — ${ttName}`,
    maxWidth: isMob ? "400px" : "410px",
    bodyHtml: `
      <div style="${secTitle} margin-top:0;">Виторг і дохід</div>
      <div style="${rowCss}"><span>Каса (націнка ${formatDailyModalPct(tt.markupPct)}):</span><b>${formatDailyInt(tt.kasa)} грн</b></div>
      ${kasaSplitHtml}
      <div style="${rowCss}"><span>Валовий дохід:</span><b>${formatDailyInt(tt.grossRegular)} грн</b></div>
      ${tt.specDiff !== 0 ? `<div style="${rowCss}"><span>Спецціна (поза касою):</span><b style="color:${specColor};">${formatDailyInt(tt.specDiff)} грн</b></div>` : ""}

      <div style="${secTitle}">Витрати та ЗП</div>
      <div style="${rowCss}"><span>ЗП${sellersStr}:</span><b style="color:${zpColor};">${formatDailyInt(tt.zp)} грн</b></div>
      ${expListHtml}
      ${tt.writeoffLoss > 0 ? `<div style="${rowCss}"><span>Списання (собів.):</span><b style="color:#dc2626;">−${formatDailyInt(tt.writeoffLoss)} грн</b></div>` : ""}

      ${moveBlockHtml}

      <div style="margin-top:11px; padding:9px 11px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px;">
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:15px; margin-bottom:4px;">
          <span><b>Заробіток точки:</b></span>
          <b style="color:${profColor};">${formatDailyInt(tt.profit)} грн</b>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:13px; color:#475569;">
          <span>Залишок товару:</span>
          <b style="color:${stockColor};">${formatDailyInt(tt.stockSellEnd)} грн${kgNote}</b>
        </div>
      </div>`,
    buttons: btns
  });
}

function openDailyArchiveDayModal(dateStr, outletName, fromNetwork) {
  const dayObj = lastCalculatedDailyMap[dateStr];
  if (!dayObj) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const rowCss = "display:flex; justify-content:space-between; align-items:center; gap:10px; padding:4px 0; border-bottom:1px solid #f1f5f9; font-size:13.5px;";
  const secTitle = "font-size:11.5px; font-weight:700; text-transform:uppercase; letter-spacing:0.04em; color:#334155; background:#f1f5f9; border-left:3px solid #64748b; padding:5px 8px; border-radius:4px; margin:11px 0 6px 0;";

  if (outletName) {
    const tt = (dayObj.perOutlet || []).find(x => x.name === outletName);
    if (!tt) return;
    const profColor = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");
    const zpColor = Math.round(tt.zp) > 0 ? "#dc2626" : "#0f172a";
    const expColor = Math.round(tt.expenses) > 0 ? "#dc2626" : "#0f172a";
    const stockColor = Math.round(tt.stockSellEnd) < 0 ? "#dc2626" : "#0f172a";
    const soldKgStr = tt.soldKg ? ` (${String(tt.soldKg).replace(".", ",")} кг)` : "";
    const stockKgStr = tt.stockEndKg ? ` (${String(tt.stockEndKg).replace(".", ",")} кг)` : "";
    const btns = [];
    if (fromNetwork) {
      btns.push({
        text: "← Мережа",
        type: "blue",
        onClick: () => openDailyArchiveDayModal(dateStr, "", false)
      });
    }
    btns.push({ text: "Закрити", type: "gray", primary: true, onClick: closeAppModal });

    openAppModal({
      title: `Архів: ${fmtDate(dateStr)} — ${outletName}`,
      maxWidth: isMob ? "400px" : "410px",
      bodyHtml: `
        <div style="${rowCss}"><span>Каса (націнка ${formatDailyModalPct(tt.markupPct)}):</span><b>${formatDailyInt(tt.kasa)} грн${soldKgStr}</b></div>
        <div style="${rowCss}"><span>ЗП продавця:</span><b style="color:${zpColor};">${formatDailyInt(tt.zp)} грн</b></div>
        <div style="${rowCss}"><span>Витрати дня:</span><b style="color:${expColor};">${formatDailyInt(tt.expenses)} грн</b></div>
        <div style="${rowCss}"><span>Залишок товару:</span><b style="color:${stockColor};">${formatDailyInt(tt.stockSellEnd)} грн${stockKgStr}</b></div>
        <div style="margin-top:11px; padding:9px 11px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; display:flex; justify-content:space-between; font-size:15px;">
          <span><b>Заробіток точки:</b></span>
          <b style="color:${profColor};">${formatDailyInt(tt.profit)} грн</b>
        </div>`,
      buttons: btns
    });
    return;
  }

  const ttRowsHtml = (dayObj.perOutlet || []).map(tt => {
    const pCol = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");
    const safeTt = tt.name.replace(/'/g, "\\'");
    return `
      <div onclick="openDailyArchiveDayModal('${dateStr}', '${safeTt}', true)" style="${rowCss} cursor:pointer; padding:5px 4px; border-radius:6px;">
        <span style="font-weight:600; color:#1e293b;">${udName(tt.name, "tt")} ›</span>
        <span style="white-space:nowrap; font-variant-numeric:tabular-nums;">
          <span style="color:#64748b; font-size:12.5px; margin-right:8px;">${formatDailyInt(tt.kasa)}</span>
          <b style="color:${pCol};">${formatDailyInt(tt.profit)}</b>
        </span>
      </div>`;
  }).join("");

  const zpColor = Math.round(dayObj.zp) > 0 ? "#dc2626" : "#0f172a";
  const expColor = Math.round(dayObj.expenses) > 0 ? "#dc2626" : "#0f172a";
  const stockColor = Math.round(dayObj.stockSellEnd) < 0 ? "#dc2626" : "#0f172a";
  const totCol = Math.round(dayObj.profit) < 0 ? "#dc2626" : (Math.round(dayObj.profit) > 0 ? "#16a34a" : "#0f172a");

  openAppModal({
    title: `Архів: ${fmtDate(dateStr)} — Мережа`,
    maxWidth: isMob ? "400px" : "410px",
    bodyHtml: `
      <div style="${secTitle} margin-top:0;">Точки (каса / заробіток)</div>
      ${ttRowsHtml}

      <div style="${secTitle}">Підсумки дня</div>
      <div style="${rowCss}"><span>Каса мережі (націнка ${formatDailyModalPct(dayObj.markupPct)}):</span><b>${formatDailyInt(dayObj.kasa)} грн</b></div>
      <div style="${rowCss}"><span>ЗП продавців:</span><b style="color:${zpColor};">${formatDailyInt(dayObj.zp)} грн</b></div>
      <div style="${rowCss}"><span>Витрати дня:</span><b style="color:${expColor};">${formatDailyInt(dayObj.expenses)} грн</b></div>
      <div style="${rowCss}"><span>Залишок товару:</span><b style="color:${stockColor};">${formatDailyInt(dayObj.stockSellEnd)} грн</b></div>
      ${dayObj.walletsEnd !== null && dayObj.walletsEnd !== undefined ? `<div style="${rowCss}"><span>Вільні гроші:</span><b>${formatDailyInt(dayObj.walletsEnd)} грн</b></div>${dailyCashPartsHtml(dayObj)}` : ""}
      ${dayObj.totalAssetsEnd !== null && dayObj.totalAssetsEnd !== undefined ? `<div style="${rowCss}"><span>Товар + вільні гроші:</span><b>${formatDailyInt(dayObj.totalAssetsEnd)} грн</b></div>` : ""}

      <div style="margin-top:11px; padding:9px 11px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; display:flex; justify-content:space-between; font-size:15px;">
        <span><b>Заробіток дня:</b></span>
        <b style="color:${totCol};">${formatDailyInt(dayObj.profit)} грн</b>
      </div>`,
    buttons: [{ text: "Закрити", type: "gray", primary: true, onClick: closeAppModal }]
  });
}

function openDailyCellDetails(dateStr, outletName) {
  const dayObj = lastCalculatedDailyMap[dateStr];
  if (!dayObj) return;

  if (dayObj.isArchive) {
    openDailyArchiveDayModal(dateStr, outletName, false);
    return;
  }

  if (!outletName) {
    openDailyNetworkDayCard(dateStr);
  } else {
    openDailyOutletDayCard(dateStr, outletName, false);
  }
}

function handleDailySummaryCellClick(event, dateStr) {
  const isExp = !!dailyViewState.expandedDates[dateStr];
  if (!isExp) {
    if (event) event.stopPropagation();
    toggleDailyExpand(dateStr);
    return;
  }
  if (event) event.stopPropagation();
  openDailyCellDetails(dateStr, "");
}
