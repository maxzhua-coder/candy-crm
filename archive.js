let archiveDailyCache = [];
let archiveDailyLoaded = false;

const ARCHIVE_HEADERS = [
  "op_date", "outlet_name", "amount_cash", "amount_cashless", "sold_kg", "sell_price",
  "avg_buy_price", "markup_pct", "expenses_amount", "salary_amount", "profit_amount",
  "stock_end_kg", "stock_sell_amount", "wallets_amount", "total_assets_amount", "source_note"
];

// Шукає точку з довідника; незнайому назву залишає як у файлі
function normalizeArchiveOutletName(rawName) {
  const s = String(rawName || "").trim();
  const list = typeof allOutlets !== "undefined" && Array.isArray(allOutlets) ? allOutlets : [];
  const found = list.find(o => o.name && o.name.trim().toLowerCase() === s.toLowerCase());
  return found ? found.name : s;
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

function parseArchiveCsvContent(text, fileName) {
  const lines = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return null;
  const delim = detectCsvDelimiter(lines);
  const head = splitCsvLine(lines[0], delim).map(h => h.toLowerCase());
  if (!head.includes("op_date") || !head.includes("outlet_name")) return null;

  const map = new Map();
  lines.slice(1).forEach(line => {
    const cells = splitCsvLine(line, delim);
    const get = key => {
      const i = head.indexOf(key);
      return i >= 0 ? cells[i] : "";
    };
    const op_date = formatArchiveDateIso(get("op_date"));
    const outlet_name = normalizeArchiveOutletName(get("outlet_name"));
    if (!op_date || !outlet_name) return;

    const row = { op_date, outlet_name };
    ARCHIVE_HEADERS.slice(2, 12).forEach(k => { row[k] = parseArchiveNum(get(k)); });
    ["stock_sell_amount", "wallets_amount", "total_assets_amount"].forEach(k => {
      row[k] = parseArchiveNullableNum(get(k));
    });
    if (!row.markup_pct && row.avg_buy_price > 0 && row.sell_price > 0) {
      row.markup_pct = +(((row.sell_price / row.avg_buy_price) - 1) * 100).toFixed(2);
    }
    row.source_note = String(get("source_note") || "").trim() || fileName || "";
    map.set(op_date + "__" + outlet_name, row);
  });
  return Array.from(map.values());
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

// Підвантажує архів при відкритті вкладки
async function loadArchiveStats() {
  if (archiveDailyLoaded) return;
  await ensureArchiveDailyLoaded(true);
  if (archiveDailyLoaded && activeSetTab === "stArchiveImport") renderSettings();
}

function getDefaultArchiveCutoffDate() {
  const sb = typeof getStartBalanceConfig === "function" ? getStartBalanceConfig() : null;
  return sb && sb.startDate ? String(sb.startDate).trim() : "";
}

function renderArchiveImportTab() {
  const count = archiveDailyCache.length;
  const info = !archiveDailyLoaded ? "Завантаження…"
    : count ? `${count} записів · ${fmtDate(archiveDailyCache[0].op_date)} – ${fmtDate(archiveDailyCache[count - 1].op_date)}`
    : "Архів порожній";
  const link = "background:none; border:0; padding:4px 0; cursor:pointer; font-size:13px; text-decoration:underline;";

  return `
    <h3 style="margin-top:0; margin-bottom:6px;">Архів</h3>
    <div style="color:#475569; font-size:14px; margin-bottom:14px;">${info}</div>
    <div style="display:flex; gap:8px; flex-wrap:wrap;">
      <button type="button" class="btn btn-blue" onclick="document.getElementById('archiveCsvFileInput').click()">Імпорт</button>
      ${count ? `<button type="button" class="btn btn-gray" onclick="exportCleanArchiveCsv()">Експорт</button>` : ""}
    </div>
    <input type="file" id="archiveCsvFileInput" accept=".csv,.txt" style="display:none" onchange="handleArchiveFileSelect(this)">
    <div style="display:flex; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-top:18px; border-top:1px solid #e2e8f0; padding-top:8px;">
      <button type="button" style="${link} color:#334155;" onclick="downloadArchiveTemplate()">Шаблон файлу</button>
      ${count ? `<button type="button" style="${link} color:#dc2626;" onclick="confirmClearArchiveDaily()">Очистити архів</button>` : ""}
    </div>`;
}

function handleArchiveFileSelect(inputEl) {
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = e => {
    let text = String(e.target.result || "");
    const reading = text.includes("\uFFFD");
    // Excel часто зберігає CSV у кодуванні Windows-1251
    if (reading && !inputEl.dataset.retry) {
      inputEl.dataset.retry = "1";
      reader.readAsText(file, "windows-1251");
      return;
    }
    inputEl.value = "";
    delete inputEl.dataset.retry;
    previewArchiveImport(parseArchiveCsvContent(text, file.name));
  };
  reader.readAsText(file, "UTF-8");
}

function previewArchiveImport(parsed) {
  if (!parsed) {
    showAlertModal("Це не файл архіву. Візьміть «Шаблон файлу» як зразок.", "Увага");
    return;
  }
  const cutoff = getDefaultArchiveCutoffDate();
  const rows = cutoff ? parsed.filter(r => r.op_date < cutoff) : parsed;
  if (!rows.length) {
    showAlertModal("У файлі немає записів для імпорту" + (cutoff ? " до " + fmtDate(cutoff) : "") + ".", "Увага");
    return;
  }

  const dates = rows.map(r => r.op_date).sort();
  const known = new Set((allOutlets || []).map(o => o.name));
  const unknown = Array.from(new Set(rows.map(r => r.outlet_name).filter(n => !known.has(n))));
  const skipped = parsed.length - rows.length;
  let html = `<p style="margin:0 0 8px 0;"><b>${rows.length}</b> записів<br>${fmtDate(dates[0])} – ${fmtDate(dates[dates.length - 1])}</p>`;
  if (skipped) html += `<p style="margin:0 0 8px 0;">Пропущено ${skipped} записів з ${fmtDate(cutoff)} і пізніше (там уже ЖО).</p>`;
  if (!cutoff) html += `<p style="margin:0 0 8px 0; color:#dc2626;">«Старт обліку» не задано: імпортуються всі дати.</p>`;
  if (unknown.length) {
    const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    html += `<p style="margin:0; color:#dc2626;">Немає в «Торгових точках»: ${unknown.map(esc).join(", ")}</p>`;
  }

  openAppModal({
    title: "Імпортувати?",
    bodyHtml: html,
    buttons: [
      { text: "Імпортувати", type: "green", primary: true, onClick: () => { closeAppModal(); uploadParsedArchiveRows(rows); } },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ]
  });
}

async function uploadParsedArchiveRows(rows) {
  try {
    for (let i = 0; i < rows.length; i += 250) {
      const { error } = await db.from("archive_daily").upsert(rows.slice(i, i + 250), { onConflict: "op_date,outlet_name" });
      if (error) throw error;
    }
    await ensureArchiveDailyLoaded(true);
    renderSettings();
    showAlertModal(`Завантажено ${rows.length} записів.`, "Готово");
  } catch (err) {
    showAlertModal("Не вдалося зберегти дані: " + (err.message || err), "Помилка");
  }
}

function confirmClearArchiveDaily() {
  openAppModal({
    title: "Очистити архів?",
    bodyHtml: `<p style="margin:0;">Усі архівні записи буде видалено. ЖО не зміниться. Спочатку зробіть експорт.</p>`,
    buttons: [
      { text: "Експорт", type: "blue", primary: true, onClick: exportCleanArchiveCsv },
      { text: "Очистити", type: "red", onClick: async () => {
        closeAppModal();
        const { error } = await db.from("archive_daily").delete().neq("id", 0);
        if (error) { showAlertModal("Не вдалося очистити архів: " + error.message, "Помилка"); return; }
        archiveDailyCache = [];
        archiveDailyLoaded = true;
        renderSettings();
        showAlertModal("Архів очищено.", "Очищено");
      } },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ]
  });
}

function downloadArchiveCsv(lines, name) {
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportCleanArchiveCsv() {
  if (!archiveDailyCache.length) { showAlertModal("Архів порожній.", "Увага"); return; }
  const lines = archiveDailyCache.map(r => ARCHIVE_HEADERS.map(h => String(r[h] ?? "").replace(/[;\r\n]/g, " ")).join(";"));
  downloadArchiveCsv([ARCHIVE_HEADERS.join(";"), ...lines], "archive_" + new Date().toISOString().slice(0, 10) + ".csv");
}

function downloadArchiveTemplate() {
  downloadArchiveCsv([ARCHIVE_HEADERS.join(";")], "archive_template.csv");
}
