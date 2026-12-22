let archiveDaily = [];
let archiveDraftRows = [];
let archiveDraftFilesInfo = [];

function normalizeArchiveOutletName(rawName) {
  const s = String(rawName || "").trim();
  if (!s) return "";
  const low = s.toLowerCase().replace(/\s+/g, "");
  if (low === "житний" || low === "житний1" || low === "житній" || low === "житній1" || low === "ж1") {
    return "Житній1";
  }
  if (low === "житн2" || low === "житний2" || low === "житній2" || low === "ж2") {
    return "Житній2";
  }
  if (low === "житн3" || low === "житний3" || low === "житній3" || low === "ж3") {
    return "Житній3";
  }
  if (low === "крошня" || low === "кр") {
    return "Крошня";
  }
  if (typeof allOutlets !== "undefined" && Array.isArray(allOutlets)) {
    const found = allOutlets.find(o => o && o.name && o.name.toLowerCase().replace(/\s+/g, "") === low);
    if (found) return found.name;
  }
  return s;
}

function parseArchiveNum(raw) {
  if (raw === null || raw === undefined) return 0;
  let s = String(raw).trim();
  if (!s || s === "-" || s === "—") return 0;
  s = s.replace(/\u00A0/g, "").replace(/\s+/g, "").replace(",", ".");
  s = s.replace(/[^0-9.\-]/g, "");
  const n = parseFloat(s);
  return isNaN(n) ? 0 : Math.round(n * 100) / 100;
}

function parseArchiveDateToken(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  const fullM = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (fullM) {
    const dd = fullM[1].padStart(2, "0");
    const mm = fullM[2].padStart(2, "0");
    const yyyy = fullM[3];
    return { iso: `${yyyy}-${mm}-${dd}`, short: false, dd: +dd, mm: +mm, yyyy: +yyyy };
  }
  const shortM = s.match(/^(\d{1,2})\.(\d{1,2})$/);
  if (shortM) {
    const dd = shortM[1].padStart(2, "0");
    const mm = shortM[2].padStart(2, "0");
    return { iso: null, short: true, dd: +dd, mm: +mm, yyyy: null };
  }
  const isoM = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoM) {
    return { iso: s, short: false, dd: +isoM[3], mm: +isoM[2], yyyy: +isoM[1] };
  }
  return null;
}

function detectCsvDelimiter(lines) {
  let semi = 0;
  let comma = 0;
  const lim = Math.min(lines.length, 15);
  for (let i = 0; i < lim; i++) {
    semi += (lines[i].match(/;/g) || []).length;
    comma += (lines[i].match(/,/g) || []).length;
  }
  return semi >= comma ? ";" : ",";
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

function parseSingleArchiveCsvText(text, fileName) {
  const cleanText = String(text || "").replace(/^\uFEFF/, "");
  const rawLines = cleanText.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (rawLines.length === 0) return [];

  const delim = detectCsvDelimiter(rawLines);
  const rows = rawLines.map(l => splitCsvLine(l, delim));
  const firstRowLow = rows[0].map(c => c.toLowerCase());

  // 1) Якщо це вже зведений архівний файл (archive_2022_2026.csv)
  if (firstRowLow.includes("op_date") && firstRowLow.includes("outlet_name")) {
    const idx = {};
    firstRowLow.forEach((h, i) => { idx[h] = i; });
    const parsed = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const dt = parseArchiveDateToken(r[idx.op_date]);
      const tt = normalizeArchiveOutletName(r[idx.outlet_name]);
      if (!dt || !dt.iso || !tt) continue;
      parsed.push({
        op_date: dt.iso,
        outlet_name: tt,
        amount_cash: parseArchiveNum(r[idx.amount_cash]),
        sell_price: parseArchiveNum(r[idx.sell_price]),
        markup_pct: parseArchiveNum(r[idx.markup_pct]),
        salary_amount: parseArchiveNum(r[idx.salary_amount]),
        expenses_amount: parseArchiveNum(r[idx.expenses_amount]),
        profit_amount: parseArchiveNum(r[idx.profit_amount]),
        stock_sell_end: parseArchiveNum(r[idx.stock_sell_end]),
        source_note: r[idx.source_note] || fileName || "Зведений CSV"
      });
    }
    return parsed;
  }

  // 2) Перевіряємо, чи це 5-рядковий блок 2022–2023 років (Лист 1: Житній1)
  const isBlockFormat = rows.slice(0, 12).some(r =>
    (r[1] || "").toLowerCase() === "закупка" || (r[1] || "").toLowerCase() === "касса"
  );

  if (isBlockFormat) {
    const parsed = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const dt = parseArchiveDateToken(r[0]);
      if (!dt || !dt.iso) continue;

      let kasaRow = null;
      let expRow = null;
      for (let j = i + 1; j <= Math.min(i + 5, rows.length - 1); j++) {
        const subType = (rows[j][1] || "").toLowerCase();
        if (subType === "касса") kasaRow = rows[j];
        if (subType === "затраты") expRow = rows[j];
      }
      if (!kasaRow) continue;

      const kasaVal = parseArchiveNum(kasaRow[2]);
      const sellPrice = parseArchiveNum(kasaRow[3]);
      const profitVal = parseArchiveNum(r[7]);
      const stockBuyEnd = parseArchiveNum(r[10]);
      const stockSellEnd = parseArchiveNum(r[11]);
      const expVal = expRow ? parseArchiveNum(expRow[2]) : 0;

      // Пропускаємо порожній стартовий шаблон 24.12.2022 з касою 0 і заробітком 0
      if (kasaVal === 0 && profitVal === 0 && expVal === 0) continue;

      let markupPct = 0;
      if (expRow && parseArchiveNum(expRow[5]) > 0) {
        markupPct = parseArchiveNum(expRow[5]);
      } else if (stockBuyEnd > 0 && stockSellEnd > 0) {
        markupPct = Math.round(((stockSellEnd / stockBuyEnd) - 1) * 1000) / 10;
      }

      parsed.push({
        op_date: dt.iso,
        outlet_name: "Житній1",
        amount_cash: kasaVal,
        sell_price: sellPrice,
        markup_pct: markupPct,
        salary_amount: 0,
        expenses_amount: expVal,
        profit_amount: profitVal,
        stock_sell_end: stockSellEnd,
        source_note: fileName || "Лист 1 (2022-2023)"
      });
    }
    return parsed;
  }

  // 3) Табличний формат з колонками Дата | Киоск | ... (Листи 2, 3, 4)
  let headerIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const low = rows[i].map(c => c.toLowerCase());
    if (low.includes("дата") && low.includes("киоск")) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx === -1) return [];

  const hdr = rows[headerIdx].map(c => c.toLowerCase());
  const colDate = hdr.indexOf("дата");
  const colKiosk = hdr.indexOf("киоск");
  const colMarkup = hdr.findIndex(h => h.includes("наценк"));
  const colKasa = hdr.findIndex(h => h === "касса");
  const colZp = hdr.findIndex(h => h.includes("зп"));
  const colExp = hdr.findIndex(h => h.includes("место") || h === "затраты");
  const colPrice = hdr.findIndex(h => h.includes("цена продажи"));
  const colProfit = hdr.findIndex(h => h.includes("заработок"));
  const colStockEndQty = hdr.findIndex(h => h.includes("остаток") && h.includes("конец"));
  const colStockSellSum = hdr.findIndex(h => h.includes("сумма прод ценах"));

  // Визначаємо стартовий рік для коротких дат (типу "15.04" у 2-му листі — це 2023 рік)
  let inferredYear = 2023;
  const fnYearMatch = String(fileName || "").match(/20\d{2}/);
  if (fnYearMatch) {
    inferredYear = +fnYearMatch[0];
  }
  let prevMonth = null;
  let currentDateIso = "";
  const parsed = [];

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const rawDate = (r[colDate] || "").trim();
    const rawKiosk = (r[colKiosk] || "").trim();
    if (!rawKiosk || rawKiosk.toLowerCase() === "итого") continue;

    const dt = parseArchiveDateToken(rawDate);
    if (dt) {
      if (dt.iso) {
        currentDateIso = dt.iso;
        inferredYear = dt.yyyy;
        prevMonth = dt.mm;
      } else if (dt.short) {
        if (prevMonth !== null && dt.mm < prevMonth) {
          inferredYear += 1;
        }
        prevMonth = dt.mm;
        currentDateIso = `${inferredYear}-${String(dt.mm).padStart(2, "0")}-${String(dt.dd).padStart(2, "0")}`;
      }
    }
    if (!currentDateIso) continue;

    const outletName = normalizeArchiveOutletName(rawKiosk);
    if (!outletName) continue;

    const kasaVal = colKasa >= 0 ? parseArchiveNum(r[colKasa]) : 0;
    const zpVal = colZp >= 0 ? parseArchiveNum(r[colZp]) : 0;
    const rawExpVal = colExp >= 0 ? parseArchiveNum(r[colExp]) : 0;
    const priceVal = colPrice >= 0 ? parseArchiveNum(r[colPrice]) : 0;
    const markupVal = colMarkup >= 0 ? parseArchiveNum(r[colMarkup]) : 0;
    const profitVal = colProfit >= 0 ? parseArchiveNum(r[colProfit]) : 0;

    // Відсіюємо порожні заготовки в кінці листів (де каса 0, ЗП 0, витрати 0)
    if (kasaVal === 0 && zpVal === 0 && rawExpVal === 0 && profitVal === 0) continue;

    // У 3-му і 4-му листах у колонку "Затраты" іноді вписували великі оплати постачальникам,
    // які НЕ віднімалися з прибутку дня. Відокремлюємо операційні витрати точки.
    let opExpVal = rawExpVal;
    const grossEst = markupVal > 0 ? (kasaVal - (kasaVal / (1 + markupVal / 100))) : 0;
    const impliedOther = grossEst - zpVal - profitVal;
    if (Math.abs(rawExpVal - impliedOther) > 1500 && Math.abs(rawExpVal) > 2000) {
      opExpVal = Math.max(0, Math.round(impliedOther));
    }

    let stockSellEnd = 0;
    if (colStockSellSum >= 0 && parseArchiveNum(r[colStockSellSum]) !== 0) {
      stockSellEnd = Math.max(0, parseArchiveNum(r[colStockSellSum]));
    } else if (colStockEndQty >= 0 && priceVal > 0) {
      stockSellEnd = Math.max(0, Math.round(parseArchiveNum(r[colStockEndQty]) * priceVal));
    }

    parsed.push({
      op_date: currentDateIso,
      outlet_name: outletName,
      amount_cash: kasaVal,
      sell_price: priceVal,
      markup_pct: markupVal,
      salary_amount: zpVal,
      expenses_amount: opExpVal,
      profit_amount: profitVal,
      stock_sell_end: stockSellEnd,
      source_note: fileName || "Архів Excel"
    });
  }

  return parsed;
}

function mergeAndCleanArchiveRows(allRawRows) {
  const sb = typeof getStartBalanceConfig === "function" ? getStartBalanceConfig() : { startDate: "" };
  const startDateStr = (sb && typeof sb.startDate === "string") ? sb.startDate.trim() : "";

  // Сортуємо так, щоб пізніші/повніші листи перекривали стики дат без дублів
  const byKey = new Map();
  let skippedAfterStart = 0;

  allRawRows.forEach(item => {
    if (!item || !item.op_date || !item.outlet_name) return;
    if (startDateStr && /^\d{4}-\d{2}-\d{2}$/.test(startDateStr) && item.op_date >= startDateStr) {
      skippedAfterStart++;
      return;
    }
    const key = `${item.op_date}__${item.outlet_name}`;
    byKey.set(key, item);
  });

  const merged = Array.from(byKey.values()).sort((a, b) =>
    a.op_date.localeCompare(b.op_date) || a.outlet_name.localeCompare(b.outlet_name, "uk")
  );

  return { rows: merged, skippedAfterStart };
}

async function handleArchiveFilesSelect(inputEl) {
  if (!inputEl || !inputEl.files || inputEl.files.length === 0) return;

  const files = Array.from(inputEl.files).sort((a, b) => a.name.localeCompare(b.name, "uk"));
  const allRaw = [];
  const infoList = [];

  for (const file of files) {
    const text = await file.text();
    const rows = parseSingleArchiveCsvText(text, file.name);
    infoList.push({ name: file.name, count: rows.length });
    allRaw.push(...rows);
  }

  const { rows: cleanRows, skippedAfterStart } = mergeAndCleanArchiveRows(allRaw);
  archiveDraftRows = cleanRows;
  archiveDraftFilesInfo = infoList;

  if (skippedAfterStart > 0 && typeof showAlertModal === "function") {
    showAlertModal(
      `Відфільтровано ${skippedAfterStart} записів, які припадають на дату «Старту обліку» або пізніше (щоб не дублювати живі дані ЖО).`,
      "Перевірка дат"
    );
  }

  if (typeof renderSettings === "function") renderSettings();
}

function downloadMergedArchiveCsv() {
  const source = (archiveDraftRows && archiveDraftRows.length > 0) ? archiveDraftRows : (archiveDaily || []);
  if (!source || source.length === 0) {
    if (typeof showAlertModal === "function") showAlertModal("Немає даних для вивантаження у CSV!");
    return;
  }

  const headers = [
    "op_date",
    "outlet_name",
    "amount_cash",
    "sell_price",
    "markup_pct",
    "salary_amount",
    "expenses_amount",
    "profit_amount",
    "stock_sell_end",
    "source_note"
  ];

  const lines = [headers.join(";")];
  source.forEach(r => {
    const vals = [
      r.op_date || "",
      r.outlet_name || "",
      String(+r.amount_cash || 0).replace(".", ","),
      String(+r.sell_price || 0).replace(".", ","),
      String(+r.markup_pct || 0).replace(".", ","),
      String(+r.salary_amount || 0).replace(".", ","),
      String(+r.expenses_amount || 0).replace(".", ","),
      String(+r.profit_amount || 0).replace(".", ","),
      String(+r.stock_sell_end || 0).replace(".", ","),
      String(r.source_note || "").replace(/;/g, ",")
    ];
    lines.push(vals.join(";"));
  });

  const csvContent = "\uFEFF" + lines.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "archive_2022_2026.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function uploadArchiveDraftToDb() {
  if (!curUser || curUser.role !== "admin") {
    showAlertModal("Доступ дозволено лише адміністратору!", "Немає доступу");
    return;
  }
  if (!archiveDraftRows || archiveDraftRows.length === 0) {
    showAlertModal("Спочатку оберіть файли для імпорту!");
    return;
  }

  const sb = typeof getStartBalanceConfig === "function" ? getStartBalanceConfig() : { startDate: "" };
  const startDateStr = (sb && typeof sb.startDate === "string") ? sb.startDate.trim() : "";
  if (startDateStr && archiveDraftRows.some(r => r.op_date >= startDateStr)) {
    showAlertModal("Виявлено дати, які перетинаються з датою «Старту обліку»! Імпорт заблоковано.", "Помилка дат");
    return;
  }

  const statusEl = document.getElementById("archiveUploadStatus");
  if (statusEl) {
    statusEl.innerHTML = `<span style="color:#1d4ed8; font-weight:700;">Завантаження у базу даних... Зачекайте кілька секунд.</span>`;
  }

  try {
    const batchSize = 500;
    for (let i = 0; i < archiveDraftRows.length; i += batchSize) {
      const chunk = archiveDraftRows.slice(i, i + batchSize).map(r => ({
        op_date: r.op_date,
        outlet_name: r.outlet_name,
        amount_cash: +r.amount_cash || 0,
        sell_price: +r.sell_price || 0,
        markup_pct: +r.markup_pct || 0,
        salary_amount: +r.salary_amount || 0,
        expenses_amount: +r.expenses_amount || 0,
        profit_amount: +r.profit_amount || 0,
        stock_sell_end: +r.stock_sell_end || 0,
        source_note: r.source_note || ""
      }));
      const { error } = await db.from("archive_daily").insert(chunk);
      if (error) {
        if (statusEl) statusEl.innerHTML = "";
        showAlertModal("Помилка запису в Supabase (перевірте, чи створена таблиця archive_daily): " + error.message, "Помилка БД");
        return;
      }
    }

    const uploadedCount = archiveDraftRows.length;
    archiveDraftRows = [];
    archiveDraftFilesInfo = [];
    if (typeof loadArchiveDaily === "function") {
      await loadArchiveDaily();
    }
    if (typeof renderSettings === "function") renderSettings();
    if (typeof renderDailyReport === "function") renderDailyReport();

    showAlertModal(`Успішно завантажено в архів: ${uploadedCount} записів! Тепер вони відображаються сірим кольором у звіті «По днях».`, "Імпорт завершено");
  } catch (e) {
    if (statusEl) statusEl.innerHTML = "";
    showAlertModal("Помилка мережі при завантаженні архіву.", "Помилка");
  }
}

function confirmClearArchiveDb() {
  if (!curUser || curUser.role !== "admin") return;
  openConfirmModal({
    title: "Очистити архів (2022–2026)?",
    message: "Усі історичні записи з таблиці archive_daily будуть видалені безповоротно. Живий облік (ЖО) не постраждає. Продовжити?",
    okText: "Так, очистити архів",
    cancelText: "Відміна",
    danger: true,
    onConfirm: async () => {
      try {
        const { error } = await db.from("archive_daily").delete().gte("id", 0);
        if (error) {
          showAlertModal("Помилка очищення архіву: " + error.message, "Помилка БД");
          return;
        }
        archiveDaily = [];
        if (typeof renderSettings === "function") renderSettings();
        if (typeof renderDailyReport === "function") renderDailyReport();
        showAlertModal("Архів успішно очищено.", "Готово");
      } catch (e) {
        showAlertModal("Не вдалося очистити архів.", "Помилка");
      }
    }
  });
}

function renderArchiveImportTab() {
  if (!curUser || curUser.role !== "admin") {
    return `<p style="color:#dc2626; font-weight:600;">Доступ дозволено лише адміністратору!</p>`;
  }

  const dbRows = Array.isArray(archiveDaily) ? archiveDaily : [];
  const dbCount = dbRows.length;
  let dbRangeText = "Архів ще порожній";
  if (dbCount > 0) {
    const sorted = dbRows.slice().sort((a, b) => a.op_date.localeCompare(b.op_date));
    const minD = sorted[0].op_date;
    const maxD = sorted[sorted.length - 1].op_date;
    const uniqueDays = new Set(sorted.map(x => x.op_date)).size;
    dbRangeText = `<b>${dbCount}</b> записів по точках (<b>${uniqueDays}</b> днів) за період з <b>${fmtDate(minD)}</b> по <b>${fmtDate(maxD)}</b>`;
  }

  const sb = typeof getStartBalanceConfig === "function" ? getStartBalanceConfig() : { startDate: "" };
  const startDateInfo = sb && sb.startDate
    ? `Дата «Старту обліку»: <b>${fmtDate(sb.startDate)}</b> (усі дати до цього дня дозволені для архіву).`
    : `<span style="color:#b45309;">Увага: дата «Старту обліку» ще не задана у вкладці «🔒 Старт обліку».</span>`;

  let previewHtml = "";
  if (archiveDraftRows && archiveDraftRows.length > 0) {
    const dMin = archiveDraftRows[0].op_date;
    const dMax = archiveDraftRows[archiveDraftRows.length - 1].op_date;
    const uDays = new Set(archiveDraftRows.map(x => x.op_date)).size;
    const filesSummary = archiveDraftFilesInfo.map(f => `${f.name} (${f.count} зап.)`).join(", ");

    const sampleRowsHtml = archiveDraftRows.slice(0, 10).map(r => `
      <tr>
        <td>${fmtDate(r.op_date)}</td>
        <td><b>${r.outlet_name}</b></td>
        <td style="text-align:right;">${formatDailyInt(r.amount_cash)}</td>
        <td style="text-align:right;">${formatDailyInt(r.salary_amount)}</td>
        <td style="text-align:right;">${formatDailyInt(r.expenses_amount)}</td>
        <td style="text-align:right; font-weight:700;">${formatDailyInt(r.profit_amount)}</td>
        <td style="text-align:right;">${formatDailyInt(r.stock_sell_end)}</td>
      </tr>`).join("");

    previewHtml = `
      <div style="margin-top:14px; padding:12px; background:#f0fdf4; border:1px solid #86efac; border-radius:8px;">
        <div style="font-weight:700; color:#166534; margin-bottom:4px;">Готово до імпорту: ${archiveDraftRows.length} записів (${uDays} днів)</div>
        <div style="font-size:13px; color:#1e293b; margin-bottom:4px;">Період: з <b>${fmtDate(dMin)}</b> по <b>${fmtDate(dMax)}</b></div>
        <div style="font-size:12px; color:#475569; margin-bottom:10px;">Оброблені файли: ${filesSummary}</div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
          <button type="button" class="btn btn-green" onclick="uploadArchiveDraftToDb()">Завантажити в архів</button>
          <button type="button" class="btn btn-blue" onclick="downloadMergedArchiveCsv()">💾 Завантажити зведений CSV</button>
          <button type="button" class="btn btn-gray" onclick="archiveDraftRows=[]; archiveDraftFilesInfo=[]; renderSettings();">Скасувати вибір</button>
        </div>
        <div id="archiveUploadStatus" style="margin-bottom:8px;"></div>
        <div style="font-size:12.5px; font-weight:700; margin-bottom:4px; color:#334155;">Попередній перегляд (перші 10 записів):</div>
        <div style="overflow-x:auto; max-width:100%;">
          <table class="tbl-compact">
            <tr>
              <th>Дата</th>
              <th>Точка</th>
              <th style="text-align:right;">Каса</th>
              <th style="text-align:right;">ЗП</th>
              <th style="text-align:right;">Витрати</th>
              <th style="text-align:right;">Заробіток</th>
              <th style="text-align:right;">Залишок (прод.)</th>
            </tr>
            ${sampleRowsHtml}
          </table>
        </div>
      </div>`;
  }

  return `
    <h3 style="margin-top:0; margin-bottom:8px;">📥 Імпорт архіву (2022–2026)</h3>
    <div style="padding:10px 12px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; margin-bottom:12px; font-size:13.5px; line-height:1.5;">
      <div><b>Стан архіву в базі даних:</b> ${dbRangeText}</div>
      <div style="margin-top:4px; font-size:13px; color:#475569;">${startDateInfo}</div>
    </div>

    <div style="margin-bottom:12px;">
      <label style="display:inline-block; margin-bottom:6px; font-weight:700; font-size:13.5px;">Оберіть 1 або одразу всі 4 CSV-файли з Excel:</label><br>
      <input type="file" accept=".csv" multiple onchange="handleArchiveFilesSelect(this)" style="padding:6px; border:1px solid #cbd5e1; border-radius:6px; background:#fff; max-width:100%;">
    </div>

    <div style="display:flex; gap:8px; flex-wrap:wrap;">
      ${dbCount > 0 ? `<button type="button" class="btn btn-blue" onclick="downloadMergedArchiveCsv()">💾 Завантажити зведений CSV з бази</button>` : ""}
      ${dbCount > 0 ? `<button type="button" class="btn btn-red" onclick="confirmClearArchiveDb()">Очистити архів</button>` : ""}
    </div>

    ${previewHtml}
  `;
}
