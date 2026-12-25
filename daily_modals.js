function openDailyNetworkProfitModal(dateStr) {
  const dayObj = lastCalculatedDailyMap[dateStr];
  if (!dayObj) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const rowCss = "display:flex; justify-content:space-between; gap:12px; padding:5px 0; border-bottom:1px dashed #e2e8f0; font-size:14px;";
  const secTitle = "font-weight:700; color:#1e3a8a; margin:10px 0 4px 0; font-size:14px;";

  const ttRowsHtml = (dayObj.perOutlet || []).map(tt => {
    const pCol = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");
    return `<div style="${rowCss}"><span><b>${tt.name}</b> (каса ${formatDailyInt(tt.kasa)} грн)</span><b style="color:${pCol};">${formatDailyInt(tt.profit)} грн</b></div>`;
  }).join("");

  const genRowHtml = dayObj.generalExpenses > 0
    ? `<div style="${rowCss} color:#dc2626;"><span>Загальні разові витрати мережі:</span><b>−${formatDailyInt(dayObj.generalExpenses)} грн</b></div>`
    : "";

  const totCol = Math.round(dayObj.profit) < 0 ? "#dc2626" : (Math.round(dayObj.profit) > 0 ? "#16a34a" : "#0f172a");

  openAppModal({
    title: `Заробіток за день — ${fmtDate(dateStr)} (Уся мережа)`,
    maxWidth: isMob ? "420px" : "460px",
    bodyHtml: `
      <div style="${secTitle} margin-top:0;">Заробіток по торгових точках</div>
      ${ttRowsHtml}
      ${genRowHtml}
      <div style="margin-top:12px; padding:10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px;">
        <div style="display:flex; justify-content:space-between; font-size:14px; margin-bottom:4px;">
          <span>Загальна каса мережі:</span>
          <b>${formatDailyInt(dayObj.kasa)} грн</b>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:14px; margin-bottom:4px;">
          <span>ЗП продавців:</span>
          <b>${formatDailyInt(dayObj.zp)} грн</b>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:14px; margin-bottom:6px;">
          <span>Витрати дня:</span>
          <b>${formatDailyInt(dayObj.expenses)} грн</b>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:15px; border-top:1px solid #cbd5e1; padding-top:6px;">
          <span><b>Чистий заробіток мережі:</b></span>
          <b style="color:${totCol};">${formatDailyInt(dayObj.profit)} грн</b>
        </div>
      </div>`,
    buttons: [
      { text: "Закрити", type: "gray", primary: true, onClick: closeAppModal }
    ]
  });
}

function openDailyOutletDetailsModal(dateStr, ttName) {
  const dayObj = lastCalculatedDailyMap[dateStr];
  if (!dayObj) return;
  const tt = dayObj.perOutlet.find(x => x.name === ttName);
  if (!tt) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const rowCss = "display:flex; justify-content:space-between; gap:12px; padding:4px 0; border-bottom:1px dashed #e2e8f0; font-size:14px;";
  const secTitle = "font-weight:700; color:#1e3a8a; margin:10px 0 4px 0; font-size:14px;";

  const expListHtml = tt.expDetails && tt.expDetails.length > 0
    ? tt.expDetails.map(e => `<div style="${rowCss}"><span>${e.label}</span><b>${formatDailyInt(e.amount)} грн</b></div>`).join("")
    : `<div style="font-size:13px; color:#64748b;">Витрат не було</div>`;

  const moveListHtml = tt.moveDetails && tt.moveDetails.length > 0
    ? tt.moveDetails.map(m => `<div style="${rowCss}"><span>${m.label}</span><b>${m.amountStr}</b></div>`).join("")
    : `<div style="font-size:13px; color:#64748b;">Переміщень та закупівель не було</div>`;

  const profColor = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");
  const stockColor = Math.round(tt.stockSellEnd) < 0 ? "#dc2626" : "#0f172a";
  const pctFormatted = typeof formatDailyPct === "function" ? formatDailyPct(tt.markupPct) : `${(+tt.markupPct || 0).toFixed(1).replace(".", ",")}%`;

  openAppModal({
    title: `Заробіток за день — ${fmtDate(dateStr)} (${ttName})`,
    maxWidth: isMob ? "420px" : "460px",
    bodyHtml: `
      <div style="${secTitle} margin-top:0;">1. Виторг та валовий дохід</div>
      <div style="${rowCss}"><span>Каса (готівка + б/г):</span><b>${formatDailyInt(tt.kasa)} грн</b></div>
      <div style="${rowCss}"><span>Націнка точки на дату:</span><b>${pctFormatted}</b></div>
      <div style="${rowCss}"><span>Валовий дохід із каси:</span><b>${formatDailyInt(tt.grossRegular)} грн</b></div>
      ${tt.specDiff !== 0 ? `<div style="${rowCss}"><span>Дохід зі спеццін (поза касою):</span><b>${formatDailyInt(tt.specDiff)} грн</b></div>` : ""}

      <div style="${secTitle}">2. Рух товару за день</div>
      ${moveListHtml}

      <div style="${secTitle}">3. Витрати та ЗП дня</div>
      <div style="${rowCss}"><span>ЗП продавця:</span><b>${formatDailyInt(tt.zp)} грн</b></div>
      ${expListHtml}
      ${tt.writeoffLoss > 0 ? `<div style="${rowCss} color:#dc2626;"><span>Списання (за собівартістю):</span><b>−${formatDailyInt(tt.writeoffLoss)} грн</b></div>` : ""}

      <div style="margin-top:12px; padding:10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px;">
        <div style="display:flex; justify-content:space-between; font-size:15px; margin-bottom:4px;">
          <span><b>Заробіток точки за день:</b></span>
          <b style="color:${profColor};">${formatDailyInt(tt.profit)} грн</b>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:14px; color:#334155;">
          <span>Залишок товару на кінець дня:</span>
          <b style="color:${stockColor};">${formatDailyInt(tt.stockSellEnd)} грн</b>
        </div>
      </div>`,
    buttons: [
      { text: "Закрити", type: "gray", primary: true, onClick: closeAppModal }
    ]
  });
}

function openDailyArchiveDayModal(dateStr, outletName, colTitle) {
  const dayObj = lastCalculatedDailyMap[dateStr];
  if (!dayObj) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const rowCss = "display:flex; justify-content:space-between; gap:12px; padding:5px 0; border-bottom:1px dashed #e2e8f0; font-size:14px;";
  const secTitle = "font-weight:700; color:#475569; margin:10px 0 4px 0; font-size:14px;";

  if (outletName) {
    const tt = (dayObj.perOutlet || []).find(x => x.name === outletName);
    if (!tt) return;
    const profColor = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");
    const soldKgStr = tt.soldKg ? `${String(tt.soldKg).replace(".", ",")} кг` : "—";
    const stockKgStr = tt.stockEndKg ? `${String(tt.stockEndKg).replace(".", ",")} кг` : "—";
    const pctFormatted = typeof formatDailyPct === "function" ? formatDailyPct(tt.markupPct) : `${(+tt.markupPct || 0).toFixed(1).replace(".", ",")}%`;

    openAppModal({
      title: `Архів: ${fmtDate(dateStr)} — ${outletName}`,
      maxWidth: isMob ? "420px" : "460px",
      bodyHtml: `
        <div style="padding:8px 10px; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:6px; font-size:12.5px; color:#475569; margin-bottom:10px;">
          📁 Історичні дані завантажено з архіву Excel (${tt.sourceNote || "архів 2022–2026"}).
        </div>
        <div style="${rowCss}"><span>Каса за день:</span><b>${formatDailyInt(tt.kasa)} грн</b></div>
        <div style="${rowCss}"><span>Продано вага:</span><b>${soldKgStr}</b></div>
        <div style="${rowCss}"><span>Націнка:</span><b>${pctFormatted}</b></div>
        <div style="${rowCss}"><span>ЗП продавця:</span><b>${formatDailyInt(tt.zp)} грн</b></div>
        <div style="${rowCss}"><span>Витрати дня:</span><b>${formatDailyInt(tt.expenses)} грн</b></div>
        <div style="${rowCss}"><span>Залишок в прод. цінах:</span><b>${formatDailyInt(tt.stockSellEnd)} грн (${stockKgStr})</b></div>
        <div style="margin-top:10px; padding:10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; display:flex; justify-content:space-between; font-size:15px;">
          <span><b>Заробіток за день:</b></span>
          <b style="color:${profColor};">${formatDailyInt(tt.profit)} грн</b>
        </div>`,
      buttons: [{ text: "Закрити", type: "gray", primary: true, onClick: closeAppModal }]
    });
    return;
  }

  const ttRowsHtml = (dayObj.perOutlet || []).map(tt => {
    const pCol = Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a");
    return `<div style="${rowCss}"><span><b>${tt.name}</b> (каса ${formatDailyInt(tt.kasa)} грн)</span><b style="color:${pCol};">${formatDailyInt(tt.profit)} грн</b></div>`;
  }).join("");

  const totCol = Math.round(dayObj.profit) < 0 ? "#dc2626" : (Math.round(dayObj.profit) > 0 ? "#16a34a" : "#0f172a");
  const walletsRowHtml = dayObj.walletsEnd !== null && dayObj.walletsEnd !== undefined
    ? `<div style="display:flex; justify-content:space-between; font-size:14px; margin-bottom:4px;">
         <span>Гроші в гаманцях:</span>
         <b>${formatDailyInt(dayObj.walletsEnd)} грн</b>
       </div>`
    : "";
  const totalAssetsRowHtml = dayObj.totalAssetsEnd !== null && dayObj.totalAssetsEnd !== undefined
    ? `<div style="display:flex; justify-content:space-between; font-size:14px; margin-bottom:6px;">
         <span>Залишок + гроші в гаманцях:</span>
         <b>${formatDailyInt(dayObj.totalAssetsEnd)} грн</b>
       </div>`
    : "";

  openAppModal({
    title: `Архів за ${fmtDate(dateStr)} — ${colTitle}`,
    maxWidth: isMob ? "420px" : "460px",
    bodyHtml: `
      <div style="padding:8px 10px; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:6px; font-size:12.5px; color:#475569; margin-bottom:10px;">
        📁 Історичні дані завантажено з архіву Excel. Ці суми не змінюють поточний Журнал операцій та залишки.
      </div>
      <div style="${secTitle} margin-top:0;">Показники по торгових точках</div>
      ${ttRowsHtml}
      <div style="margin-top:12px; padding:10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px;">
        <div style="display:flex; justify-content:space-between; font-size:14px; margin-bottom:4px;">
          <span>Загальна каса мережі:</span>
          <b>${formatDailyInt(dayObj.kasa)} грн</b>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:14px; margin-bottom:4px;">
          <span>ЗП продавців:</span>
          <b>${formatDailyInt(dayObj.zp)} грн</b>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:14px; margin-bottom:4px;">
          <span>Витрати дня:</span>
          <b>${formatDailyInt(dayObj.expenses)} грн</b>
        </div>
        <div style="display:flex; justify-content:space-between; font-size:14px; margin-bottom:4px;">
          <span>Залишок в прод. цінах:</span>
          <b>${formatDailyInt(dayObj.stockSellEnd)} грн</b>
        </div>
        ${walletsRowHtml}
        ${totalAssetsRowHtml}
        <div style="display:flex; justify-content:space-between; font-size:15px; border-top:1px solid #cbd5e1; padding-top:6px;">
          <span><b>Заробіток за день (мережа):</b></span>
          <b style="color:${totCol};">${formatDailyInt(dayObj.profit)} грн</b>
        </div>
      </div>`,
    buttons: [{ text: "Закрити", type: "gray", primary: true, onClick: closeAppModal }]
  });
}

function openDailyCellDetails(dateStr, outletName, colKey, colTitle) {
  const dayObj = lastCalculatedDailyMap[dateStr];
  if (dayObj && dayObj.isArchive) {
    openDailyArchiveDayModal(dateStr, outletName, colTitle);
    return;
  }

  if (colKey === "profit") {
    if (!outletName) {
      openDailyNetworkProfitModal(dateStr);
    } else {
      openDailyOutletDetailsModal(dateStr, outletName);
    }
    return;
  }

  const placeTitle = outletName ? outletName : "Уся мережа";
  const dateFormatted = fmtDate(dateStr);

  openAppModal({
    title: `${colTitle} — ${dateFormatted} (${placeTitle})`,
    bodyHtml: `
      <div style="padding:10px 4px; font-size:14px; color:#334155; line-height:1.5;">
        Детальна розшифровка показника <b>"${colTitle}"</b> за <b>${dateFormatted}</b> (${placeTitle}) буде додана на наступному етапі.
      </div>`,
    buttons: [
      { text: "Закрити", type: "gray", primary: true, onClick: closeAppModal }
    ]
  });
}

function handleDailySummaryCellClick(event, dateStr, colKey, colTitle) {
  const isExp = !!dailyViewState.expandedDates[dateStr];
  if (!isExp) {
    if (event) event.stopPropagation();
    toggleDailyExpand(dateStr);
    return;
  }
  if (event) event.stopPropagation();
  openDailyCellDetails(dateStr, "", colKey, colTitle);
}
