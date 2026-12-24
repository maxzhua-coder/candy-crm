let archiveDailyCache = [];
let archiveDailyLoaded = false;
let archiveImportPreviewRows = [];
let archiveImportFileName = "";

function normalizeArchiveOutletName(rawName) {
  const s = String(rawName || "").trim().toLowerCase();
  if (!s) return "";
  if (s === "житний" || s === "житній" || s === "житний 1" || s === "житній 1" || s === "житний1" || s === "житній1" || s === "ж1") {
    return "Житній1";
  }
  if (s === "житний2" || s === "житній2" || s === "житний 2" || s === "житній 2" || s === "житн 2" || s === "житн2" || s === "ж2") {
    return "Житній2";
  }
  if (s === "житний3" || s === "житній3" || s === "житний 3" || s === "житній 3" || s === "житн 3" || s === "житн3" || s === "ж3") {
    return "Житній3";
  }
  if (s === "крошня" || s === "кр") {
    return "Крошня";
  }
  if (typeof outlets !== "undefined" && Array.isArray(outlets)) {
    const found = outlets.find(o => o.name && o.name.trim().toLowerCase() === s);
    if (found) return found.name;
  }
  return "";
}

function parseArchiveNum(val) {
  if (val === null || val === undefined) return 0;
  if (typeof val === "number") return isNaN(val) ? 0 : val;
  let str = String(val).replace(/\u00A0/g, "").replace(/\s+/g, "").replace(",", ".").trim();
  if (!str || str === "-" || str === "—") return 0;
  str = str.replace(/[^0-9.\-]/g, "");
  const n = parseFloat(str);
  return isNaN(n) ? 0 : n;
}

function parseArchiveNullableNum(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === "number") return isNaN(val) ? null : val;
  let str = String(val).replace(/\u00A0/g, "").replace(/\s+/g, "").replace(",", ".").trim();
  if (!str || str === "-" || str === "—") return null;
  str = str.replace(/[^0-9.\-]/g, "");
  if (!str || str === "-" || str === ".") return null;
  const n = parseFloat(str);
  return isNaN(n) ? null : n;
}

function formatArchiveDateIso(dStr, fallbackYear) {
  const s = String(dStr || "").trim();
  if (!s) return "";
  const mFull = s.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (mFull) {
    return `${mFull[3]}-${mFull[2]}-${mFull[1]}`;
  }
  const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (mIso) {
    return `${mIso[1]}-${mIso[2]}-${mIso[3]}`;
  }
  const mShort = s.match(/^(\d{2})\.(\d{2})$/);
  if (mShort && fallbackYear) {
    return `${fallbackYear}-${mShort[2]}-${mShort[1]}`;
  }
  return "";
}

function detectCsvDelimiter(lines) {
  for (let i = 0; i < Math.min(lines.length, 25); i++) {
    const line = lines[i] || "";
    const sc = (line.match(/;/g) || []).length;
    const cm = (line.match(/,/g) || []).length;
    if (sc > 3 || cm > 3) {
      return sc >= cm ? ";" : ",";
    }
  }
  return ";";
}

function splitCsvLine(line, delim) {
  const res = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delim && !inQuotes) {
      res.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  res.push(cur.trim());
  return res;
}

const ARCHIVE_EXPENSE_ADJUSTMENTS = {
  "2023-05-03__Житній1": -38621.26,
  "2023-05-08__Житній1": -34245.0,
  "2023-05-14__Житній1": -53834.0,
  "2023-05-26__Житній1": -42640.0,
  "2023-06-23__Житній1": -54035.08,
  "2023-07-31__Житній1": -75600.0,
  "2023-08-07__Житній1": -37600.0,
  "2023-09-30__Житній1": -76700.0,
  "2023-11-08__Крошня": -54500.0,
  "2023-12-17__Житній1": -30500.0,
  "2024-03-17__Житній1": -78000.0,
  "2024-03-22__Житній1": -50000.0,
  "2024-04-12__Житній1": -61547.20,
  "2024-05-08__Житній1": -44406.80,
  "2024-05-20__Житній1": -50000.0,
  "2024-05-22__Житній1": -340000.0,
  "2024-07-18__Житній1": -83880.0,
  "2024-07-19__Житній1": -12630.0,
  "2024-09-16__Крошня": -91960.0,
  "2024-10-28__Житній1": -55000.0,
  "2024-11-08__Житній1": -85000.0,
  "2024-11-17__Житній1": -15000.0,
  "2025-01-08__Житній1": -39000.0,
  "2025-01-27__Житній1": -15611.0,
  "2025-01-29__Житній1": -27365.0,
  "2025-02-09__Житній1": -14500.0,
  "2025-02-10__Житній1": -26000.0,
  "2025-02-17__Житній1": -37150.0,
  "2025-03-28__Житній1": -10000.0,
  "2025-04-28__Житній1": -373602.0,
  "2025-06-19__Житній1": -48000.0,
  "2025-10-20__Житній1": -200000.0,
  "2025-10-23__Житній1": -12000.0,
  "2025-10-26__Житній1": -15000.0,
  "2025-11-15__Житній1": -20000.0,
  "2025-12-18__Житній1": -80000.0,
  "2026-01-05__Житній1": -85000.0,
  "2026-01-26__Житній1": -95000.0,
  "2026-02-14__Житній1": -15000.0,
  "2026-04-19__Житній1": -753000.0,
  "2026-05-14__Житній1": -17000.0,
  "2026-09-09__Житній1": -21000.0,
  "2026-09-10__Житній1": -20000.0,
  "2026-09-29__Житній1": -64000.0,
  "2026-10-01__Житній1": -31000.0,
  "2026-10-17__Житній1": -12000.0,
  "2026-11-03__Житній1": -42000.0,
  "2026-11-08__Житній1": -46000.0
};

function parseArchiveCsvContent(text, fileName) {
  const cleanText = String(text || "").replace(/^\uFEFF/, "");
  const lines = cleanText.split(/\r?\n/);
  const delim = detectCsvDelimiter(lines);
  const grid = lines.map(l => splitCsvLine(l, delim));

  let headerIdx = -1;
  let formatType = "unknown";
  let cleanColMap = {};

  for (let i = 0; i < Math.min(grid.length, 30); i++) {
    const r = grid[i];
    const c0 = (r[0] || "").toLowerCase();
    const c1 = (r[1] || "").toLowerCase();

    if (c0 === "op_date" && c1 === "outlet_name") {
      headerIdx = i;
      formatType = "clean_std";
      r.forEach((colName, idx) => {
        const key = String(colName || "").trim().toLowerCase();
        if (key) cleanColMap[key] = idx;
      });
      break;
    }

    if (c0 === "дата" && c1 === "киоск") {
      headerIdx = i;
      const joined = r.join("|").toLowerCase();
      if (joined.includes("оплата закупки") && joined.includes("другие затраты")) {
        formatType = "fmt2023";
      } else if (joined.includes("закупка штучка")) {
        formatType = "fmt2025";
      } else {
        formatType = "fmt2024";
      }
      break;
    }
    if (c0 === "дата" && (r[7] || "").toLowerCase().includes("заработок")) {
      headerIdx = i;
      formatType = "fmt2022";
      break;
    }
  }

  const outRows = [];
  const noteLabel = fileName || "Архів Excel";

  if (formatType === "clean_std") {
    const getVal = (row, colKey) => {
      const idx = cleanColMap[colKey];
      return idx !== undefined ? row[idx] : "";
    };

    for (let i = headerIdx + 1; i < grid.length; i++) {
      const r = grid[i];
      if (!r || r.length < 3) continue;
      const dIso = formatArchiveDateIso(getVal(r, "op_date"));
      if (!dIso) continue;
      const outletName = normalizeArchiveOutletName(getVal(r, "outlet_name"));
      if (!outletName) continue;

      const amountCash = parseArchiveNum(getVal(r, "amount_cash"));
      const amountCashless = parseArchiveNum(getVal(r, "amount_cashless"));
      const soldKg = parseArchiveNum(getVal(r, "sold_kg"));
      const sellPrice = parseArchiveNum(getVal(r, "sell_price"));
      const avgBuyPrice = parseArchiveNum(getVal(r, "avg_buy_price"));
      let markupPct = parseArchiveNum(getVal(r, "markup_pct"));
      const expensesAmount = parseArchiveNum(getVal(r, "expenses_amount"));
      const salaryAmount = parseArchiveNum(getVal(r, "salary_amount"));
      const profitAmount = parseArchiveNum(getVal(r, "profit_amount"));
      const stockEndKg = parseArchiveNum(getVal(r, "stock_end_kg"));
      const stockSellAmount = parseArchiveNullableNum(getVal(r, "stock_sell_amount"));
      const walletsAmount = parseArchiveNullableNum(getVal(r, "wallets_amount"));
      const totalAssetsAmount = parseArchiveNullableNum(getVal(r, "total_assets_amount"));
      const srcNote = String(getVal(r, "source_note") || "").trim() || noteLabel;

      if (markupPct === 0 && avgBuyPrice > 0 && sellPrice > 0) {
        markupPct = +(((sellPrice / avgBuyPrice) - 1) * 100).toFixed(2);
      }

      outRows.push({
        op_date: dIso,
        outlet_name: outletName,
        amount_cash: amountCash,
        amount_cashless: amountCashless,
        sold_kg: soldKg,
        sell_price: sellPrice,
        avg_buy_price: avgBuyPrice,
        markup_pct: markupPct,
        expenses_amount: expensesAmount,
        salary_amount: salaryAmount,
        profit_amount: profitAmount,
        stock_end_kg: stockEndKg,
        stock_sell_amount: stockSellAmount,
        wallets_amount: walletsAmount,
        total_assets_amount: totalAssetsAmount,
        source_note: srcNote
      });
    }
    return outRows;
  }

  if (formatType === "fmt2022") {
    for (let i = headerIdx + 1; i < grid.length; i++) {
      const r = grid[i];
      if (!r || r.length < 8) continue;
      const dIso = formatArchiveDateIso(r[0]);
      if (!dIso) continue;

      const rBuy = grid[i + 1] || [];
      const rKasa = grid[i + 3] || [];
      const rExp = grid[i + 4] || [];

      const kasa = parseArchiveNum(rKasa[2]);
      const sellPrice = parseArchiveNum(rKasa[3]) || 145;
      const soldKg = parseArchiveNum(rKasa[4]);
      const stockEndKg = parseArchiveNum(rKasa[5]);
      const avgBuyPrice = parseArchiveNum(rBuy[6]);
      const rawExp = parseArchiveNum(rExp[2]);
      const profit = parseArchiveNum(r[7]);
      const stockSellVal = parseArchiveNullableNum(r[11]);
      const walletsVal = parseArchiveNullableNum(rExp[8]);
      const totalAssetsVal = parseArchiveNullableNum(rExp[10]);

      if (kasa === 0 && profit === 0 && rawExp === 0) continue;

      let salaryAmt = 0;
      let expAmt = 0;
      if (kasa > 0 && rawExp > 0) {
        const calcZp = Math.max(300, Math.round(kasa * 0.06));
        if (rawExp >= calcZp) {
          salaryAmt = calcZp;
          expAmt = +(rawExp - calcZp).toFixed(2);
        } else {
          salaryAmt = rawExp;
          expAmt = 0;
        }
      } else {
        expAmt = rawExp;
      }

      if (dIso === "2023-01-24") expAmt = +(expAmt + 4016.24).toFixed(2);
      if (dIso === "2023-04-13") expAmt = +(expAmt + 9300.0).toFixed(2);

      let markupPct = parseArchiveNum(rExp[6]);
      if (markupPct === 0 && avgBuyPrice > 0) {
        markupPct = +(((sellPrice / avgBuyPrice) - 1) * 100).toFixed(2);
      }

      const finalStockSell = stockSellVal !== null ? stockSellVal : Math.max(0, +(stockEndKg * sellPrice).toFixed(2));
      const finalTotalAssets = totalAssetsVal !== null
        ? totalAssetsVal
        : (walletsVal !== null ? +(finalStockSell + walletsVal).toFixed(2) : null);

      outRows.push({
        op_date: dIso,
        outlet_name: "Житній1",
        amount_cash: kasa,
        amount_cashless: 0,
        sold_kg: soldKg,
        sell_price: sellPrice,
        avg_buy_price: avgBuyPrice,
        markup_pct: markupPct,
        expenses_amount: expAmt,
        salary_amount: salaryAmt,
        profit_amount: profit,
        stock_end_kg: stockEndKg,
        stock_sell_amount: finalStockSell,
        wallets_amount: walletsVal,
        total_assets_amount: finalTotalAssets,
        source_note: noteLabel
      });
    }
    return outRows;
  }

  let curDateIso = "";
  let inferredYear = 2023;
  let lastMonthNum = 0;
  let curDayBuyPrice = 0;
  let dayRowsBuffer = [];
  let dayWalletsVal = null;
  let dayTotalStockSellVal = null;
  let dayTotalAssetsVal = null;

  const flushDayBuffer = () => {
    if (!dayRowsBuffer.length) return;
    const sumOutletsStock = dayRowsBuffer.reduce((s, x) => s + (+x.stock_sell_amount || 0), 0);
    const networkStock = dayTotalStockSellVal !== null ? dayTotalStockSellVal : sumOutletsStock;
    const stockDiff = +(networkStock - sumOutletsStock).toFixed(2);

    dayRowsBuffer.forEach((item, idx) => {
      if (idx === 0) {
        item.wallets_amount = dayWalletsVal;
        if (Math.abs(stockDiff) > 0.5 && sumOutletsStock > 0) {
          item.stock_sell_amount = +((+item.stock_sell_amount || 0) + stockDiff).toFixed(2);
        }
        if (dayTotalAssetsVal !== null) {
          item.total_assets_amount = dayTotalAssetsVal;
        } else if (dayWalletsVal !== null) {
          item.total_assets_amount = +(networkStock + dayWalletsVal).toFixed(2);
        } else {
          item.total_assets_amount = null;
        }
      } else {
        item.wallets_amount = null;
        item.total_assets_amount = null;
      }
      outRows.push(item);
    });

    dayRowsBuffer = [];
    dayWalletsVal = null;
    dayTotalStockSellVal = null;
    dayTotalAssetsVal = null;
  };

  for (let i = headerIdx + 1; i < grid.length; i++) {
    const r = grid[i];
    if (!r || r.length < 10) continue;

    const col0 = (r[0] || "").trim();
    const col1 = (r[1] || "").trim();

    if (/^\d{2}\.\d{2}\.\d{4}$/.test(col0)) {
      flushDayBuffer();
      curDateIso = formatArchiveDateIso(col0);
      curDayBuyPrice = 0;
    } else if (/^\d{2}\.\d{2}$/.test(col0)) {
      flushDayBuffer();
      const mNum = parseInt(col0.slice(3, 5), 10);
      if (lastMonthNum === 12 && mNum === 1) {
        inferredYear += 1;
      }
      lastMonthNum = mNum;
      curDateIso = formatArchiveDateIso(col0, inferredYear);
      curDayBuyPrice = 0;
    }

    if (!curDateIso) continue;

    if (col1.toLowerCase() === "итого") {
      if (formatType === "fmt2023") {
        const w = parseArchiveNullableNum(r[19]);
        if (w !== null) dayWalletsVal = w;
        const st = parseArchiveNullableNum(r[21]);
        if (st !== null) dayTotalStockSellVal = st;
      } else if (formatType === "fmt2024") {
        const w = parseArchiveNullableNum(r[16]);
        if (w !== null) dayWalletsVal = w;
        const st = parseArchiveNullableNum(r[18]);
        if (st !== null) dayTotalStockSellVal = st;
      } else if (formatType === "fmt2025") {
        const w = parseArchiveNullableNum(r[16]);
        if (w !== null) dayWalletsVal = w;
        const st = parseArchiveNullableNum(r[20]);
        if (st !== null) dayTotalStockSellVal = st;
        const totAst = parseArchiveNullableNum(r[21]);
        if (totAst !== null) dayTotalAssetsVal = totAst;
      }
      flushDayBuffer();
      continue;
    }

    const outletName = normalizeArchiveOutletName(col1);
    if (!outletName) continue;

    let avgBuyPrice = 0;
    let markupPct = 0;
    let kasa = 0;
    let salaryAmt = 0;
    let expAmt = 0;
    let sellPrice = 0;
    let soldKg = 0;
    let stockEndKg = 0;
    let profit = 0;
    let stockSellVal = null;

    if (formatType === "fmt2023") {
      avgBuyPrice = parseArchiveNum(r[7]);
      markupPct = parseArchiveNum(r[8]);
      kasa = parseArchiveNum(r[10]);
      salaryAmt = parseArchiveNum(r[11]);
      const placeExp = parseArchiveNum(r[12]);
      sellPrice = parseArchiveNum(r[14]);
      soldKg = parseArchiveNum(r[15]);
      stockEndKg = parseArchiveNum(r[16]);
      profit = parseArchiveNum(r[17]);
      const otherExp = parseArchiveNum(r[18]);
      const wRow = parseArchiveNullableNum(r[19]);
      if (wRow !== null && dayWalletsVal === null) dayWalletsVal = wRow;
      stockSellVal = parseArchiveNullableNum(r[21]);

      let fixedNorm = 0;
      if (outletName === "Житній1") fixedNorm = curDateIso >= "2023-11-13" ? 220.56 : 150.0;
      else if (outletName === "Житній2") fixedNorm = curDateIso >= "2023-11-13" ? 198.88 : 173.33;
      else if (outletName === "Крошня") fixedNorm = curDateIso >= "2023-11-13" ? 335.55 : 216.22;

      expAmt = +(placeExp + otherExp + fixedNorm).toFixed(2);
    } else if (formatType === "fmt2024") {
      avgBuyPrice = parseArchiveNum(r[6]);
      markupPct = parseArchiveNum(r[7]);
      kasa = parseArchiveNum(r[9]);
      salaryAmt = parseArchiveNum(r[10]);
      expAmt = parseArchiveNum(r[11]);
      sellPrice = parseArchiveNum(r[12]);
      soldKg = parseArchiveNum(r[13]);
      stockEndKg = parseArchiveNum(r[14]);
      profit = parseArchiveNum(r[15]);
      const wRow = parseArchiveNullableNum(r[16]);
      if (wRow !== null && dayWalletsVal === null) dayWalletsVal = wRow;
      stockSellVal = parseArchiveNullableNum(r[18]);
    } else if (formatType === "fmt2025") {
      avgBuyPrice = parseArchiveNum(r[5]);
      markupPct = parseArchiveNum(r[6]);
      kasa = parseArchiveNum(r[10]);
      salaryAmt = parseArchiveNum(r[11]);
      expAmt = parseArchiveNum(r[12]);
      sellPrice = parseArchiveNum(r[13]);
      soldKg = parseArchiveNum(r[14]);
      profit = parseArchiveNum(r[15]);
      const wRow = parseArchiveNullableNum(r[16]);
      if (wRow !== null && dayWalletsVal === null) dayWalletsVal = wRow;
      stockEndKg = parseArchiveNum(r[17]);
      stockSellVal = parseArchiveNullableNum(r[20]);
      const totRow = parseArchiveNullableNum(r[21]);
      if (totRow !== null && dayTotalAssetsVal === null) dayTotalAssetsVal = totRow;
    }

    if (avgBuyPrice > 0) {
      curDayBuyPrice = avgBuyPrice;
    } else if (curDayBuyPrice > 0) {
      avgBuyPrice = curDayBuyPrice;
      if (sellPrice > 0 && markupPct === 0) {
        markupPct = +(((sellPrice / avgBuyPrice) - 1) * 100).toFixed(2);
      }
    }

    const adjKey = `${curDateIso}__${outletName}`;
    if (ARCHIVE_EXPENSE_ADJUSTMENTS[adjKey] !== undefined) {
      expAmt = +(expAmt + ARCHIVE_EXPENSE_ADJUSTMENTS[adjKey]).toFixed(2);
      if (expAmt < 0) expAmt = 0;
    }

    const finalStockSell = stockSellVal !== null
      ? stockSellVal
      : Math.max(0, +(stockEndKg * sellPrice).toFixed(2));

    dayRowsBuffer.push({
      op_date: curDateIso,
      outlet_name: outletName,
      amount_cash: kasa,
      amount_cashless: 0,
      sold_kg: soldKg,
      sell_price: sellPrice,
      avg_buy_price: avgBuyPrice,
      markup_pct: markupPct,
      expenses_amount: expAmt,
      salary_amount: salaryAmt,
      profit_amount: profit,
      stock_end_kg: stockEndKg,
      stock_sell_amount: finalStockSell,
      wallets_amount: null,
      total_assets_amount: null,
      source_note: noteLabel
    });
  }

  flushDayBuffer();
  return outRows;
}

async function ensureArchiveDailyLoaded(forceReload) {
  if (archiveDailyLoaded && !forceReload) return archiveDailyCache;
  if (typeof db === "undefined" || !db) return [];

  let all = [];
  let from = 0;
  const step = 1000;
  while (true) {
    const { data, error } = await db
      .from("archive_daily")
      .select("*")
      .order("op_date", { ascending: true })
      .range(from, from + step - 1);

    if (error) {
      console.warn("Помилка завантаження archive_daily:", error.message);
      break;
    }
    if (!data || data.length === 0) break;
    all = all.concat(data);
    if (data.length < step) break;
    from += step;
  }

  archiveDailyCache = all;
  archiveDailyLoaded = true;
  return archiveDailyCache;
}

function getDefaultArchiveCutoffDate() {
  const sb = typeof getStartBalanceConfig === "function" ? getStartBalanceConfig() : null;
  if (sb && sb.startDate && String(sb.startDate).trim()) {
    return String(sb.startDate).trim();
  }
  return "2026-12-22";
}

function renderArchiveImportTab() {
  const count = archiveDailyCache.length;
  let minDate = "—";
  let maxDate = "—";
  if (count > 0) {
    minDate = fmtDate(archiveDailyCache[0].op_date);
    maxDate = fmtDate(archiveDailyCache[count - 1].op_date);
  }

  const cutoffDate = getDefaultArchiveCutoffDate();

  const previewHtml = archiveImportPreviewRows.length > 0
    ? `
      <div style="margin-top:14px;">
        <div style="font-weight:700; margin-bottom:6px; color:#1e3a8a;">
          Попередній перегляд: ${archiveImportFileName} (знайдено ${archiveImportPreviewRows.length} записів)
        </div>
        <div style="overflow-x:auto; border:1px solid #cbd5e1; border-radius:6px; max-height:280px;">
          <table class="tbl-compact" style="width:100%; font-size:12.5px;">
            <thead>
              <tr>
                <th>Дата</th>
                <th>Точка</th>
                <th style="text-align:right;">Каса</th>
                <th style="text-align:right;">Націнка %</th>
                <th style="text-align:right;">ЗП</th>
                <th style="text-align:right;">Витрати</th>
                <th style="text-align:right;">Заробіток</th>
                <th style="text-align:right;">Залишок (прод.)</th>
                <th style="text-align:right;">Гроші в гаманцях</th>
              </tr>
            </thead>
            <tbody>
              ${archiveImportPreviewRows.slice(0, 12).map(r => `
                <tr>
                  <td>${fmtDate(r.op_date)}</td>
                  <td>${r.outlet_name}</td>
                  <td style="text-align:right;">${formatDailyInt(r.amount_cash)}</td>
                  <td style="text-align:right;">${String(r.markup_pct).replace(".", ",")}%</td>
                  <td style="text-align:right;">${formatDailyInt(r.salary_amount)}</td>
                  <td style="text-align:right;">${formatDailyInt(r.expenses_amount)}</td>
                  <td style="text-align:right; font-weight:700;">${formatDailyInt(r.profit_amount)}</td>
                  <td style="text-align:right;">${r.stock_sell_amount !== null && r.stock_sell_amount !== undefined ? formatDailyInt(r.stock_sell_amount) : "—"}</td>
                  <td style="text-align:right;">${r.wallets_amount !== null && r.wallets_amount !== undefined ? formatDailyInt(r.wallets_amount) : "—"}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
        <div style="margin-top:10px; display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-green" onclick="uploadParsedArchiveRows()">Завантажити в архів (${archiveImportPreviewRows.length} рядків)</button>
          <button type="button" class="btn btn-gray" onclick="archiveImportPreviewRows=[]; archiveImportFileName=''; renderSettings();">Скасувати</button>
        </div>
      </div>`
    : "";

  const cheatSheetHtml = `
    <details style="margin-top:16px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:10px 12px;">
      <summary style="cursor:pointer; font-weight:700; color:#1e3a8a; font-size:13.5px;">
        📋 Шпаргалка по стовпцях чистого файлу (.csv) для редагування в Excel
      </summary>
      <div style="margin-top:10px; font-size:12.5px; color:#334155; line-height:1.45;">
        <p style="margin:0 0 8px 0;">Ви можете завантажити чистий архів кнопкою <b>«Експортувати чистий архів (.csv)»</b>, відредагувати потрібні цифри в Excel (зберігши у форматі <b>CSV UTF-8 з роздільником крапка з комою «;»</b>) і завантажити назад — дані оновляться без повторного віднімання виведених коштів.</p>
        <div style="overflow-x:auto; border:1px solid #e2e8f0; border-radius:6px; background:#fff;">
          <table class="tbl-compact" style="width:100%; font-size:12px;">
            <thead>
              <tr>
                <th>Стовпець</th>
                <th>Назва у файлі</th>
                <th>За що відповідає</th>
              </tr>
            </thead>
            <tbody>
              <tr><td><b>A</b></td><td><code>op_date</code></td><td>Дата робочого дня у форматі <b>РРРР-ММ-ДД</b> (напр. <code>2024-06-18</code>)</td></tr>
              <tr><td><b>B</b></td><td><code>outlet_name</code></td><td>Назва торгової точки (<code>Житній1</code>, <code>Житній2</code>, <code>Житній3</code> або <code>Крошня</code>)</td></tr>
              <tr><td><b>C</b></td><td><code>amount_cash</code></td><td>Каса готівкою за день, грн</td></tr>
              <tr><td><b>D</b></td><td><code>amount_cashless</code></td><td>Каса безготівкою (термінал/картка) за день, грн</td></tr>
              <tr><td><b>E</b></td><td><code>sold_kg</code></td><td>Продано товару за день, кг</td></tr>
              <tr><td><b>F</b></td><td><code>sell_price</code></td><td>Роздрібна ціна продажу за 1 кг на цей день, грн</td></tr>
              <tr><td><b>G</b></td><td><code>avg_buy_price</code></td><td>Середня закупівельна ціна (собівартість) за 1 кг, грн</td></tr>
              <tr><td><b>H</b></td><td><code>markup_pct</code></td><td>Відсоток націнки (<code>%</code>)</td></tr>
              <tr><td><b>I</b></td><td><code>expenses_amount</code></td><td>Очищені витрати точки за день (без виведення коштів та оплат постачальникам), грн</td></tr>
              <tr><td><b>J</b></td><td><code>salary_amount</code></td><td>Нарахована зарплата продавця за день, грн</td></tr>
              <tr><td><b>K</b></td><td><code>profit_amount</code></td><td>Чистий заробіток точки за день, грн</td></tr>
              <tr><td><b>L</b></td><td><code>stock_end_kg</code></td><td>Залишок вагового товару на точці на кінець дня, кг</td></tr>
              <tr><td><b>M</b></td><td><code>stock_sell_amount</code></td><td>Загальний залишок товару (разом зі штучним) у продажних цінах, грн</td></tr>
              <tr><td><b>N</b></td><td><code>wallets_amount</code></td><td>Гроші в гаманцях на кінець дня (заповнюється в першому рядку дня), грн</td></tr>
              <tr><td><b>O</b></td><td><code>total_assets_amount</code></td><td>Залишок товару + гроші в гаманцях на кінець дня, грн</td></tr>
              <tr><td><b>P</b></td><td><code>source_note</code></td><td>Примітка (назва вихідного файлу)</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </details>
  `;

  return `
    <h3 style="margin-top:0; margin-bottom:8px;">📥 Імпорт історичного архіву (2022–2026)</h3>
    <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:12px; margin-bottom:14px; font-size:13.5px; line-height:1.5;">
      <div>У базі <b>archive_daily</b> зараз збережено: <b>${count}</b> записів.</div>
      <div>Період архіву в базі: <b>${minDate}</b> — <b>${maxDate}</b>.</div>
      <div style="color:#475569; margin-top:4px; font-size:12.5px;">Підтримуються як 4 вихідні файли Excel (із автоматичним очищенням), так і відредагований чистий файл <code>archive_clean_2022_2026.csv</code>.</div>
    </div>

    <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end; margin-bottom:12px;">
      <div>
        <label style="display:block; font-size:12px; font-weight:600; margin-bottom:4px;">Оберіть файл (.csv або .txt):</label>
        <input type="file" id="archiveCsvFileInput" accept=".csv,.txt" onchange="handleArchiveFileSelect(this)" style="padding:6px; border:1px solid #cbd5e1; border-radius:6px; background:#fff;">
      </div>
      <div>
        <label style="display:block; font-size:12px; font-weight:600; margin-bottom:4px;">Імпортувати дати строго ДО:</label>
        <input type="date" id="archiveCutoffDateInput" value="${cutoffDate}" style="padding:6px 8px; border:1px solid #cbd5e1; border-radius:6px; height:34px;">
      </div>
      ${count > 0 ? `<button type="button" class="btn btn-blue" onclick="exportCleanArchiveCsv()">📤 Експортувати чистий архів (.csv)</button>` : ""}
      ${count > 0 ? `<button type="button" class="btn btn-red" onclick="confirmClearArchiveDaily()">Очистити архів</button>` : ""}
    </div>

    ${previewHtml}
    ${cheatSheetHtml}
  `;
}

function handleArchiveFileSelect(inputEl) {
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file) return;

  const cutoffEl = document.getElementById("archiveCutoffDateInput");
  const cutoffDate = (cutoffEl && cutoffEl.value) ? cutoffEl.value.trim() : getDefaultArchiveCutoffDate();

  const reader = new FileReader();
  reader.onload = function(e) {
    const rawText = e.target.result || "";
    const parsed = parseArchiveCsvContent(rawText, file.name);

    const byDateHasActivity = {};
    parsed.forEach(r => {
      if (Math.abs(r.amount_cash) > 0 || Math.abs(r.amount_cashless) > 0 || Math.abs(r.profit_amount) > 0 || Math.abs(r.expenses_amount) > 0) {
        byDateHasActivity[r.op_date] = true;
      }
    });

    const filtered = parsed.filter(r => {
      if (cutoffDate && r.op_date >= cutoffDate) return false;
      if (!byDateHasActivity[r.op_date] && r.op_date > "2026-12-21") return false;
      return true;
    });

    const dedupMap = new Map();
    filtered.forEach(r => {
      dedupMap.set(`${r.op_date}__${r.outlet_name}`, r);
    });

    archiveImportPreviewRows = Array.from(dedupMap.values());
    archiveImportFileName = file.name;

    if (archiveImportPreviewRows.length === 0) {
      showAlertModal("Увага", "У вибраному файлі не знайдено підходящих записів до вказаної дати.");
    }
    renderSettings();
  };
  reader.readAsText(file, "UTF-8");
}

async function uploadParsedArchiveRows() {
  if (!archiveImportPreviewRows || archiveImportPreviewRows.length === 0) return;

  const rowsToSave = archiveImportPreviewRows.slice();
  const batchSize = 250;

  try {
    for (let i = 0; i < rowsToSave.length; i += batchSize) {
      const chunk = rowsToSave.slice(i, i + batchSize);
      const { error } = await db
        .from("archive_daily")
        .upsert(chunk, { onConflict: "op_date,outlet_name" });

      if (error) {
        showAlertModal("Помилка імпорту", "Не вдалося зберегти частину даних: " + error.message);
        return;
      }
    }

    archiveImportPreviewRows = [];
    archiveImportFileName = "";
    await ensureArchiveDailyLoaded(true);
    renderSettings();
    showAlertModal("Готово", `Успішно завантажено та оновлено ${rowsToSave.length} записів в архіві!`);
  } catch (err) {
    showAlertModal("Помилка", String(err && err.message ? err.message : err));
  }
}

function confirmClearArchiveDaily() {
  openConfirmModal({
    title: "Очистити весь архів?",
    message: "Усі історичні записи (2022–2026) будуть видалені з таблиці archive_daily. Робочий Журнал операцій (ЖО) не постраждає.",
    confirmText: "Так, очистити",
    danger: true,
    onConfirm: async () => {
      const { error } = await db.from("archive_daily").delete().neq("id", 0);
      if (error) {
        showAlertModal("Помилка", "Не вдалося очистити архів: " + error.message);
        return;
      }
      archiveDailyCache = [];
      archiveDailyLoaded = true;
      renderSettings();
      showAlertModal("Очищено", "Архівну таблицю повністю очищено.");
    }
  });
}

function exportCleanArchiveCsv() {
  if (!archiveDailyCache || archiveDailyCache.length === 0) {
    showAlertModal("Увага", "Архів порожній — нічого експортувати.");
    return;
  }

  const headers = [
    "op_date",
    "outlet_name",
    "amount_cash",
    "amount_cashless",
    "sold_kg",
    "sell_price",
    "avg_buy_price",
    "markup_pct",
    "expenses_amount",
    "salary_amount",
    "profit_amount",
    "stock_end_kg",
    "stock_sell_amount",
    "wallets_amount",
    "total_assets_amount",
    "source_note"
  ];

  const csvLines = [headers.join(";")];
  archiveDailyCache.forEach(r => {
    const line = headers.map(h => {
      const val = r[h] !== null && r[h] !== undefined ? r[h] : "";
      return String(val).replace(/;/g, ",");
    }).join(";");
    csvLines.push(line);
  });

  const blob = new Blob(["\uFEFF" + csvLines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "archive_clean_2022_2026.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
