if (typeof dailyViewState === "undefined") {
  var dailyViewState = {
    dateFrom: "",
    dateTo: "",
    expandedDates: {}
  };
}

let lastCalculatedDailyMap = {};

function toggleDailyExpand(dateStr) {
  if (!dateStr) return;
  const scroller = document.querySelector("#tabDaily .daily-scroll-wrap");
  const prevTop = scroller ? scroller.scrollTop : 0;
  const prevLeft = scroller ? scroller.scrollLeft : 0;

  if (dailyViewState.expandedDates[dateStr]) {
    delete dailyViewState.expandedDates[dateStr];
  } else {
    dailyViewState.expandedDates[dateStr] = true;
  }
  renderDailyReport();

  const nextScroller = document.querySelector("#tabDaily .daily-scroll-wrap");
  if (nextScroller) {
    nextScroller.scrollTop = prevTop;
    nextScroller.scrollLeft = prevLeft;
  }
}

function formatDailyInt(val) {
  const num = Math.round(Number(val) || 0);
  if (num === 0) return "0";
  const sign = num < 0 ? "-" : "";
  const absStr = Math.abs(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return sign + absStr;
}

function formatDailyPct(val) {
  if (val === null || val === undefined || isNaN(val)) return "0%";
  const rounded = Math.round(Number(val) * 10) / 10;
  return String(rounded).replace(".", ",") + "%";
}

function shiftIsoDateStr(isoDate, deltaDays) {
  const parts = isoDate.split("-");
  const d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function getAllDatesBetween(startIso, endIso) {
  const list = [];
  if (!startIso || !endIso || startIso > endIso) return list;
  let cur = startIso;
  let guard = 0;
  while (cur <= endIso && guard < 4000) {
    list.push(cur);
    cur = shiftIsoDateStr(cur, 1);
    guard++;
  }
  return list;
}

function setDailyQuickPeriod(mode) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const yesterdayIso = shiftIsoDateStr(todayIso, -1);
  if (mode === "yesterday") {
    dailyViewState.dateFrom = yesterdayIso;
    dailyViewState.dateTo = yesterdayIso;
  } else if (mode === "7d") {
    dailyViewState.dateFrom = shiftIsoDateStr(todayIso, -6);
    dailyViewState.dateTo = todayIso;
  } else if (mode === "month") {
    dailyViewState.dateFrom = todayIso.slice(0, 8) + "01";
    dailyViewState.dateTo = todayIso;
  } else if (mode === "prevMonth") {
    const y = Number(todayIso.slice(0, 4));
    const m = Number(todayIso.slice(5, 7));
    const prevY = m === 1 ? y - 1 : y;
    const prevM = m === 1 ? 12 : m - 1;
    const prevMStr = String(prevM).padStart(2, "0");
    const lastDay = new Date(Date.UTC(prevY, prevM, 0)).getUTCDate();
    dailyViewState.dateFrom = `${prevY}-${prevMStr}-01`;
    dailyViewState.dateTo = `${prevY}-${prevMStr}-${String(lastDay).padStart(2, "0")}`;
  } else if (mode === "all") {
    dailyViewState.dateFrom = "";
    dailyViewState.dateTo = "";
  }
  renderDailyReport();
}

function buildDailyReportData(sortedOutlets) {
  const sb = getStartBalanceConfig();
  const startDate = sb.startDate || "";
  const todayIso = new Date().toISOString().slice(0, 10);

  const outletNames = sortedOutlets.map(o => o.name);
  const activePosted = journal.filter(j => {
    if (j.status !== "posted") return false;
    if (startDate && j.op_date < startDate) return false;
    return true;
  });

  const archiveList = typeof archiveDailyCache !== "undefined" && Array.isArray(archiveDailyCache)
    ? archiveDailyCache.filter(r => (!startDate || r.op_date < startDate))
    : [];

  let minDate = startDate || todayIso;
  if (!startDate && activePosted.length > 0) {
    minDate = activePosted.reduce((min, j) => (j.op_date < min ? j.op_date : min), activePosted[0].op_date);
  }
  let maxDate = todayIso;
  activePosted.forEach(j => {
    if (j.op_date > maxDate) maxDate = j.op_date;
  });

  const allDates = getAllDatesBetween(minDate, maxDate);

  const stockBuy = {};
  const stockSell = {};
  outletNames.forEach(name => {
    stockBuy[name] = 0;
    stockSell[name] = 0;
    if (sb.goods && sb.goods[name]) {
      stockBuy[name] += Number(sb.goods[name].buy) || 0;
      stockSell[name] += Number(sb.goods[name].sell) || 0;
    }
  });

  let walletsBalance = 0;
  if (sb.money) {
    Object.values(sb.money).forEach(v => {
      walletsBalance += Number(v) || 0;
    });
  }

  const byDate = {};
  activePosted.forEach(j => {
    if (!byDate[j.op_date]) byDate[j.op_date] = [];
    byDate[j.op_date].push(j);
  });

  const resultMap = {};

  archiveList.forEach(r => {
    const d = r.op_date;
    if (!d) return;
    if (!resultMap[d]) {
      resultMap[d] = {
        date: d,
        isArchive: true,
        kasa: 0,
        zp: 0,
        expenses: 0,
        generalExpenses: 0,
        profit: 0,
        markupPct: 0,
        stockSellEnd: 0,
        walletsEnd: null,
        totalAssetsEnd: null,
        perOutletMap: {},
        perOutlet: []
      };
    }
    const dayObj = resultMap[d];
    const ttName = r.outlet_name;
    const cash = Number(r.amount_cash) || 0;
    const cashless = Number(r.amount_cashless) || 0;
    const kasaTt = cash + cashless;
    const zpTt = Number(r.salary_amount) || 0;
    const expTt = Number(r.expenses_amount) || 0;
    const profTt = Number(r.profit_amount) || 0;
    const mkTt = Number(r.markup_pct) || 0;
    const stockEndKg = Number(r.stock_end_kg) || 0;
    const sellPrice = Number(r.sell_price) || 0;
    const avgBuy = Number(r.avg_buy_price) || 0;

    const explicitStockSell = (r.stock_sell_amount !== null && r.stock_sell_amount !== undefined)
      ? Number(r.stock_sell_amount)
      : null;
    const stockSellTt = explicitStockSell !== null
      ? explicitStockSell
      : Math.max(0, stockEndKg * sellPrice);
    const stockBuyTt = Math.max(0, stockEndKg * avgBuy);

    if (r.wallets_amount !== null && r.wallets_amount !== undefined) {
      dayObj.walletsEnd = Number(r.wallets_amount);
    }
    if (r.total_assets_amount !== null && r.total_assets_amount !== undefined) {
      dayObj.totalAssetsEnd = Number(r.total_assets_amount);
    }

    dayObj.kasa += kasaTt;
    dayObj.zp += zpTt;
    dayObj.expenses += expTt;
    dayObj.profit += profTt;
    dayObj.stockSellEnd += stockSellTt;

    dayObj.perOutletMap[ttName] = {
      name: ttName,
      isArchive: true,
      kasa: kasaTt,
      zp: zpTt,
      expenses: expTt,
      profit: profTt,
      markupPct: mkTt,
      stockSellEnd: stockSellTt,
      stockBuyEnd: stockBuyTt,
      soldKg: Number(r.sold_kg) || 0,
      stockEndKg: stockEndKg,
      sourceNote: r.source_note || "Архів Excel"
    };
  });

  Object.values(resultMap).forEach(dayObj => {
    if (!dayObj.isArchive) return;

    if (dayObj.totalAssetsEnd !== null && dayObj.walletsEnd !== null) {
      dayObj.stockSellEnd = +(dayObj.totalAssetsEnd - dayObj.walletsEnd).toFixed(2);
    } else if (dayObj.totalAssetsEnd === null && dayObj.walletsEnd !== null) {
      dayObj.totalAssetsEnd = +(dayObj.stockSellEnd + dayObj.walletsEnd).toFixed(2);
    }

    const orderedList = [];
    let weightedMkSum = 0;
    let weightBase = 0;
    let simpleMkSum = 0;
    let simpleMkCnt = 0;

    outletNames.forEach(name => {
      if (dayObj.perOutletMap[name]) {
        const item = dayObj.perOutletMap[name];
        orderedList.push(item);
        if (item.kasa > 0 && item.markupPct !== 0) {
          weightedMkSum += item.kasa * item.markupPct;
          weightBase += item.kasa;
        }
        if (item.markupPct !== 0) {
          simpleMkSum += item.markupPct;
          simpleMkCnt += 1;
        }
      }
    });
    Object.keys(dayObj.perOutletMap).forEach(name => {
      if (!outletNames.includes(name)) {
        const item = dayObj.perOutletMap[name];
        orderedList.push(item);
        if (item.kasa > 0 && item.markupPct !== 0) {
          weightedMkSum += item.kasa * item.markupPct;
          weightBase += item.kasa;
        }
        if (item.markupPct !== 0) {
          simpleMkSum += item.markupPct;
          simpleMkCnt += 1;
        }
      }
    });

    dayObj.perOutlet = orderedList;
    dayObj.markupPct = weightBase > 0
      ? +(weightedMkSum / weightBase).toFixed(2)
      : (simpleMkCnt > 0 ? +(simpleMkSum / simpleMkCnt).toFixed(2) : 0);
  });

  allDates.forEach(d => {
    const dayOps = byDate[d] || [];

    const ttStats = {};
    outletNames.forEach(name => {
      ttStats[name] = {
        name,
        kasa: 0,
        zp: 0,
        expenses: 0,
        grossRegular: 0,
        specDiff: 0,
        writeoffLoss: 0,
        profit: 0,
        markupPct: 0,
        stockSellEnd: 0,
        expDetails: [],
        moveDetails: []
      };
    });

    let generalExpenses = 0;

    dayOps.forEach(j => {
      const op = j.op_type || "";
      const cash = Number(j.amount_cash) || 0;
      const cashless = Number(j.amount_cashless) || 0;
      const buy = Number(j.amount_buy) || 0;
      const sell = Number(j.amount_sell) || 0;
      const sellTo = Number(j.amount_sell_to) || sell;
      const zp = Number(j.salary_accrued) || 0;
      const from = j.outlet_from || "";
      const to = j.outlet_to || "";

      if (op === "Закупівля" || op === "Закупівля (кг)" || op === "Закупівля (грн)") {
        if (ttStats[to]) {
          stockBuy[to] += buy;
          stockSell[to] += sell;
          ttStats[to].moveDetails.push({
            label: `Закупівля${j.supplier ? " (" + j.supplier + ")" : ""}`,
            amountStr: `+${formatDailyInt(sell)} грн (собіварт. ${formatDailyInt(buy)} грн)`
          });
        }
      } else if (op === "Переміщення" || op === "Переміщення (грн)") {
        if (ttStats[from]) {
          stockBuy[from] -= buy;
          stockSell[from] -= sell;
          ttStats[from].moveDetails.push({
            label: `Переміщення на ${to || "іншу ТТ"}`,
            amountStr: `−${formatDailyInt(sell)} грн`
          });
        }
        if (ttStats[to]) {
          stockBuy[to] += buy;
          stockSell[to] += sellTo;
          ttStats[to].moveDetails.push({
            label: `Переміщення з ${from || "іншої ТТ"}`,
            amountStr: `+${formatDailyInt(sellTo)} грн`
          });
        }
      } else if (op === "Списання" || op === "Списання (грн)") {
        if (ttStats[from]) {
          stockBuy[from] -= buy;
          stockSell[from] -= sell;
          ttStats[from].writeoffLoss += buy;
          ttStats[from].moveDetails.push({
            label: `Списання${j.comment ? " (" + j.comment + ")" : ""}`,
            amountStr: `−${formatDailyInt(sell)} грн (втрата ${formatDailyInt(buy)} грн)`
          });
        }
      } else if (op === "Спецціна") {
        if (ttStats[from]) {
          stockBuy[from] -= buy;
          stockSell[from] -= sell;
          ttStats[from].specDiff += (cash - buy);
          ttStats[from].moveDetails.push({
            label: `Спецціна${j.responsible ? " (" + j.responsible + ")" : ""}`,
            amountStr: `виторг ${formatDailyInt(cash)} грн (собіварт. ${formatDailyInt(buy)} грн)`
          });
        }
      }
    });

    outletNames.forEach(name => {
      const b = stockBuy[name];
      const s = stockSell[name];
      ttStats[name].markupPct = b > 0 ? ((s / b) - 1) * 100 : 0;
    });

    dayOps.forEach(j => {
      const op = j.op_type || "";
      const cash = Number(j.amount_cash) || 0;
      const cashless = Number(j.amount_cashless) || 0;
      const zp = Number(j.salary_accrued) || 0;
      const from = j.outlet_from || "";

      if (op === "Каса" || op === "Каса б/г") {
        const totKasa = cash + cashless;
        if (ttStats[from]) {
          ttStats[from].kasa += totKasa;
          ttStats[from].zp += zp;
          const b = stockBuy[from];
          const s = stockSell[from];
          const marginShare = s > 0 ? (s - b) / s : 0;
          const gross = totKasa * marginShare;
          ttStats[from].grossRegular += gross;

          stockSell[from] -= totKasa;
          stockBuy[from] -= (totKasa - gross);
        }
        walletsBalance += cash;
      } else if (op === "Витрата") {
        if (ttStats[from]) {
          ttStats[from].expenses += cash;
          ttStats[from].expDetails.push({
            label: j.expense_category || j.comment || "Витрата точки",
            amount: cash
          });
        } else {
          generalExpenses += cash;
        }
        walletsBalance -= cash;
      } else if (op === "Виплата ЗП") {
        walletsBalance -= cash;
      } else if (op === "Опл. пост." || op === "Аванс під товар" || op === "Оплата постачальнику") {
        walletsBalance -= cash;
      } else if (op === "Виведення коштів" || op === "Виведення прибутку") {
        walletsBalance -= cash;
      }
    });

    let totalKasa = 0;
    let totalZp = 0;
    let totalExpenses = generalExpenses;
    let totalProfit = -generalExpenses;
    let totalStockSell = 0;
    let totalStockBuy = 0;

    outletNames.forEach(name => {
      const st = ttStats[name];
      st.profit = st.grossRegular + st.specDiff - st.zp - st.expenses - st.writeoffLoss;
      st.stockSellEnd = Math.max(0, stockSell[name]);
      const curBuyEnd = Math.max(0, stockBuy[name]);

      totalKasa += st.kasa;
      totalZp += st.zp;
      totalExpenses += st.expenses;
      totalProfit += st.profit;
      totalStockSell += st.stockSellEnd;
      totalStockBuy += curBuyEnd;
    });

    const totalMarkupPct = totalStockBuy > 0 ? ((totalStockSell / totalStockBuy) - 1) * 100 : 0;

    resultMap[d] = {
      date: d,
      isArchive: false,
      kasa: totalKasa,
      zp: totalZp,
      expenses: totalExpenses,
      generalExpenses,
      profit: totalProfit,
      markupPct: totalMarkupPct,
      stockSellEnd: totalStockSell,
      walletsEnd: walletsBalance,
      totalAssetsEnd: totalStockSell + walletsBalance,
      perOutlet: outletNames.map(name => ttStats[name])
    };
  });

  lastCalculatedDailyMap = resultMap;
  return resultMap;
}

function renderDailyReport() {
  const el = document.getElementById("tabDaily");
  if (!el) return;

  if (typeof archiveDailyLoaded !== "undefined" && !archiveDailyLoaded && typeof ensureArchiveDailyLoaded === "function") {
    ensureArchiveDailyLoaded(false).then(() => {
      if (document.getElementById("tabDaily") && !document.getElementById("tabDaily").classList.contains("hidden")) {
        renderDailyReport();
      }
    });
  }

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const sortedOutlets = getSortedOutletsForDaily();
  const visibleCols = getVisibleDailyCols();
  const colWidths = getDailyColWidths();
  const totalTableW = visibleCols.reduce((sum, c) => sum + (colWidths[c.key] || c.w), 0);

  const dailyMap = buildDailyReportData(sortedOutlets);
  let datesDesc = Object.keys(dailyMap).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));

  if (dailyViewState.dateFrom) {
    datesDesc = datesDesc.filter(d => d >= dailyViewState.dateFrom);
  }
  if (dailyViewState.dateTo) {
    datesDesc = datesDesc.filter(d => d <= dailyViewState.dateTo);
  }

  const colgroupHtml = `<colgroup>${visibleCols.map(c => `<col style="width:${colWidths[c.key] || c.w}px;">`).join("")}</colgroup>`;

  const theadHtml = `
    <thead>
      <tr>
        ${visibleCols.map((c, idx) => {
          const isFirst = idx === 0;
          const stickyCls = isFirst ? ' class="sb-sticky-col"' : "";
          const alignCss = isFirst ? "text-align:center;" : "text-align:right;";
          return `<th${stickyCls} style="${alignCss} border:1px solid #000; background:#f8fafc; font-weight:700; position:sticky; top:0; z-index:${isFirst ? 5 : 4}; white-space:normal; line-height:1.2; padding:6px 6px;">${c.label}</th>`;
        }).join("")}
      </tr>
    </thead>`;

  let tbodyRowsHtml = "";
  if (datesDesc.length === 0) {
    tbodyRowsHtml = `<tr><td colspan="${visibleCols.length}" style="text-align:center; padding:18px; color:#64748b; border:1px solid #000;">Немає даних за вибраний період</td></tr>`;
  } else {
    datesDesc.forEach(d => {
      const dayObj = dailyMap[d];
      const isExp = !!dailyViewState.expandedDates[d];
      const arrow = isExp ? "&#9650;" : "&#9660;";
      const subRows = dayObj.perOutlet || [];
      const rowSpanCnt = subRows.length + 1;
      const isArch = !!dayObj.isArchive;

      const summaryRowCls = `daily-summary-row${isExp ? " is-expanded" : ""}${isArch ? " daily-archive-row" : ""}`;

      tbodyRowsHtml += `<tr class="${summaryRowCls}">`;
      visibleCols.forEach((c, idx) => {
        const isFirst = idx === 0;
        const isSpanCol = (c.key === "walletsEnd" || c.key === "totalAssetsEnd");
        const safeLbl = String(c.label || "").replace(/'/g, "");

        if (isFirst) {
          tbodyRowsHtml += `
            <td class="sb-sticky-col daily-date-cell" onclick="toggleDailyExpand('${d}')" style="text-align:center; border:1px solid #000; cursor:pointer; user-select:none; white-space:nowrap; padding:6px 5px;" title="Натисніть, щоб розгорнути по торгових точках">
              <span style="display:inline-block; width:12px; font-size:10px; color:${isArch ? "#64748b" : "#2563eb"}; margin-right:2px;">${arrow}</span>${fmtDate(d)}
            </td>`;
        } else if (isSpanCol) {
          const valStr = dayObj[c.key] === null ? "—" : formatDailyInt(dayObj[c.key]);
          const spanAttr = isExp && rowSpanCnt > 1 ? ` rowspan="${rowSpanCnt}"` : "";
          const spanCls = isExp && rowSpanCnt > 1 ? ' class="daily-span-cell"' : "";
          tbodyRowsHtml += `<td${spanAttr}${spanCls} style="text-align:right; border:1px solid #000; vertical-align:middle; padding:6px 6px;">${valStr}</td>`;
        } else {
          let valStr = "";
          let extraColor = "";
          if (c.key === "markupPct") {
            valStr = formatDailyPct(dayObj.markupPct);
          } else if (c.key === "profit") {
            valStr = formatDailyInt(dayObj.profit);
            if (!isArch) {
              if (Math.round(dayObj.profit) < 0) extraColor = "color:#dc2626;";
              else if (Math.round(dayObj.profit) > 0) extraColor = "color:#16a34a;";
            }
          } else {
            valStr = formatDailyInt(dayObj[c.key]);
          }
          tbodyRowsHtml += `<td class="daily-cell-clickable" onclick="handleDailySummaryCellClick(event, '${d}', '${c.key}', '${safeLbl}')" style="text-align:right; border:1px solid #000; padding:6px 6px; ${extraColor}" title="Натисніть для деталізації">${valStr}</td>`;
        }
      });
      tbodyRowsHtml += `</tr>`;

      if (isExp) {
        subRows.forEach(tt => {
          const subRowCls = isArch ? ' class="daily-archive-subrow"' : "";
          const safeTtName = String(tt.name || "").replace(/'/g, "");
          tbodyRowsHtml += `<tr${subRowCls} style="${isArch ? "" : "background:#f8fafc;"} font-size:13px;">`;
          visibleCols.forEach((c, idx) => {
            if (c.key === "walletsEnd" || c.key === "totalAssetsEnd") return;
            const isFirst = idx === 0;
            const safeLbl = String(c.label || "").replace(/'/g, "");
            if (isFirst) {
              tbodyRowsHtml += `<td class="sb-sticky-col" style="text-align:left; border:1px solid #000; padding:5px 8px 5px 18px; background:${isArch ? "#f8fafc" : "#f1f5f9"}; color:${isArch ? "#475569" : "#334155"}; font-weight:600; white-space:nowrap;">${tt.name}</td>`;
            } else {
              let valStr = "";
              let extraColor = isArch ? "color:#64748b;" : "color:#1e293b;";
              if (c.key === "markupPct") {
                valStr = formatDailyPct(tt.markupPct);
              } else if (c.key === "profit") {
                valStr = formatDailyInt(tt.profit);
                if (!isArch) {
                  if (Math.round(tt.profit) < 0) extraColor = "color:#dc2626; font-weight:600;";
                  else if (Math.round(tt.profit) > 0) extraColor = "color:#16a34a; font-weight:600;";
                }
              } else {
                valStr = formatDailyInt(tt[c.key]);
              }
              tbodyRowsHtml += `<td class="daily-cell-clickable" onclick="openDailyCellDetails('${d}', '${safeTtName}', '${c.key}', '${safeLbl}')" style="text-align:right; border:1px solid #000; padding:5px 6px; ${extraColor}" title="Натисніть для деталізації по точці">${valStr}</td>`;
            }
          });
          tbodyRowsHtml += `</tr>`;
        });
      }
    });
  }

  const tableHtml = `
    <div style="${isMob ? "" : "text-align:center;"}">
      <div class="daily-scroll-wrap" style="${isMob ? "width:100%; overflow-x:auto; max-height:66vh;" : "display:inline-block; max-width:100%; overflow-x:hidden; overflow-y:auto; max-height:70vh; text-align:left;"} -webkit-overflow-scrolling:touch; border:1px solid #000; border-radius:4px;">
        <table class="tbl-compact" style="width:${totalTableW}px; max-width:none; border-collapse:collapse; table-layout:fixed; margin:0; border:none;">
          ${colgroupHtml}
          ${theadHtml}
          <tbody>
            ${tbodyRowsHtml}
          </tbody>
        </table>
      </div>
    </div>`;

  const todayIso = new Date().toISOString().slice(0, 10);
  const yesterdayIso = shiftIsoDateStr(todayIso, -1);
  const isYesterday = dailyViewState.dateFrom === yesterdayIso && dailyViewState.dateTo === yesterdayIso;
  const isAll = !dailyViewState.dateFrom && !dailyViewState.dateTo;

  const filterBarHtml = isMob
    ? `
      <div class="card" style="padding:10px; margin-bottom:10px;">
        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin-bottom:8px;">
          <span style="font-size:13px; font-weight:600;">З</span>
          <input type="date" id="dailyDateFrom" value="${dailyViewState.dateFrom}" onchange="handleSafeDateFilterInput(this, function(v){ dailyViewState.dateFrom=v; renderDailyReport(); })" style="padding:5px 6px; border:1px solid #cbd5e1; border-radius:5px; font-size:13px; flex:1; min-width:115px;">
          <span style="font-size:13px; font-weight:600;">По</span>
          <input type="date" id="dailyDateTo" value="${dailyViewState.dateTo}" onchange="handleSafeDateFilterInput(this, function(v){ dailyViewState.dateTo=v; renderDailyReport(); })" style="padding:5px 6px; border:1px solid #cbd5e1; border-radius:5px; font-size:13px; flex:1; min-width:115px;">
          <button type="button" class="btn btn-gray jo-icon-btn" onclick="openDailySettingsModal()" title="Налаштування стовпців">&#9881;</button>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn ${isYesterday ? "btn-blue" : "btn-gray"}" style="padding:6px 10px; font-size:12.5px;" onclick="setDailyQuickPeriod('yesterday')">Вчора</button>
          <button type="button" class="btn btn-gray" style="padding:6px 10px; font-size:12.5px;" onclick="setDailyQuickPeriod('7d')">7 днів</button>
          <button type="button" class="btn btn-gray" style="padding:6px 10px; font-size:12.5px;" onclick="setDailyQuickPeriod('month')">Місяць</button>
          <button type="button" class="btn btn-gray" style="padding:6px 10px; font-size:12.5px;" onclick="setDailyQuickPeriod('prevMonth')">Мин. міс.</button>
          <button type="button" class="btn ${isAll ? "btn-blue" : "btn-gray"}" style="padding:6px 10px; font-size:12.5px;" onclick="setDailyQuickPeriod('all')">Весь час</button>
        </div>
      </div>`
    : `
      <div class="card" style="padding:10px 14px; margin-bottom:10px; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <span style="font-size:13px; font-weight:600;">З:</span>
          <input type="date" id="dailyDateFrom" value="${dailyViewState.dateFrom}" onchange="handleSafeDateFilterInput(this, function(v){ dailyViewState.dateFrom=v; renderDailyReport(); })" style="padding:5px 8px; border:1px solid #cbd5e1; border-radius:5px; font-size:13px;">
          <span style="font-size:13px; font-weight:600;">По:</span>
          <input type="date" id="dailyDateTo" value="${dailyViewState.dateTo}" onchange="handleSafeDateFilterInput(this, function(v){ dailyViewState.dateTo=v; renderDailyReport(); })" style="padding:5px 8px; border:1px solid #cbd5e1; border-radius:5px; font-size:13px;">
          <button type="button" class="btn ${isYesterday ? "btn-blue" : "btn-gray"}" style="padding:6px 10px; font-size:12.5px;" onclick="setDailyQuickPeriod('yesterday')">Вчора</button>
          <button type="button" class="btn btn-gray" style="padding:6px 10px; font-size:12.5px;" onclick="setDailyQuickPeriod('7d')">7 днів</button>
          <button type="button" class="btn btn-gray" style="padding:6px 10px; font-size:12.5px;" onclick="setDailyQuickPeriod('month')">Поточний місяць</button>
          <button type="button" class="btn btn-gray" style="padding:6px 10px; font-size:12.5px;" onclick="setDailyQuickPeriod('prevMonth')">Минулий місяць</button>
          <button type="button" class="btn ${isAll ? "btn-blue" : "btn-gray"}" style="padding:6px 10px; font-size:12.5px;" onclick="setDailyQuickPeriod('all')">Весь час</button>
        </div>
        <button type="button" class="btn btn-gray jo-icon-btn" onclick="openDailySettingsModal()" title="Налаштування стовпців">&#9881;</button>
      </div>`;

  el.innerHTML = `
    ${filterBarHtml}
    ${tableHtml}
  `;
}
