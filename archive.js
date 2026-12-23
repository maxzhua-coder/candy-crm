let archiveDailyCache = null;
let archiveDailyLoaded = false;
let archiveDailyLoadingPromise = null;
let archiveParsedPreviewRows = [];
let archiveLastFileName = "";
let archiveCutoffDate = "2026-12-21";

function parseArchNum(val) {
  if (val === null || val === undefined) return 0;
  let s = String(val).replace(/\u00A0/g, " ").replace(/\s+/g, "").replace(",", ".");
  if (!s || s === "-" || s === "—") return 0;
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

function mapArchiveOutletName(raw) {
  const s = String(raw || "").trim().toLowerCase().replace(/\s+/g, "");
  if (!s) return "";
  if (s === "житний" || s === "житний1" || s === "житній" || s === "житній1" || s === "ж1") return "Житній1";
  if (s === "житний2" || s === "житн2" || s === "житній2" || s === "ж2") return "Житній2";
  if (s === "житний3" || s === "житн3" || s === "житній3" || s === "ж3") return "Житній3";
  if (s === "крошня" || s === "кр") return "Крошня";
  return String(raw || "").trim();
}

function decodeCsvArrayBuffer(buf) {
  try {
    const utf8 = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    return utf8;
  } catch (e) {
    try {
      return new TextDecoder("windows-1251").decode(buf);
    } catch (e2) {
      return new TextDecoder("utf-8").decode(buf);
    }
  }
}

function getDefaultArchiveCutoffDate() {
  const sb = typeof getStartBalanceConfig === "function" ? getStartBalanceConfig() : null;
  if (sb && sb.startDate && /^\d{4}-\d{2}-\d{2}$/.test(sb.startDate.trim())) {
    const parts = sb.startDate.trim().split("-");
    const dt = new Date(Date.UTC(+parts[0], +parts[1] - 1, +parts[2]));
    dt.setUTCDate(dt.getUTCDate() - 1);
    return dt.toISOString().slice(0, 10);
  }
  return "2026-12-21";
}

function parseArchiveCsvText(text, fileName) {
  const lines = String(text || "").split(/\r?\n/).map(l => l.split(";"));
  let format = 0;

  for (let i = 0; i < Math.min(lines.length, 30); i++) {
    const row = lines[i].map(c => c.trim());
    const joined = row.join("|");
    if (joined.includes("Закупка конф") && joined.includes("Штучка в прод")) {
      format = 4;
      break;
    }
    if (joined.includes("Закупка, грн") && joined.includes("На киоск") && !joined.includes("Оплата закупки")) {
      format = 3;
      break;
    }
    if (joined.includes("Оплата закупки") && joined.includes("Место, кульки")) {
      format = 2;
      break;
    }
    if (joined.includes("Заработок за день") && joined.includes("Наличные за день") && joined.includes("Денег в товаре")) {
      format = 1;
      break;
    }
  }

  const records = [];

  if (format === 1) {
    for (let i = 0; i < lines.length; i++) {
      const r = lines[i];
      const dCell = (r[0] || "").trim();
      if (!/^\d{2}\.\d{2}\.\d{4}$/.test(dCell)) continue;
      if (!lines[i + 3] || (lines[i + 3][1] || "").trim() !== "Касса") continue;

      const dp = dCell.split(".");
      const isoDate = `${dp[2]}-${dp[1]}-${dp[0]}`;

      const profit = parseArchNum(r[7]);
      const rBuy = lines[i + 1] || [];
      const avgBuy = parseArchNum(rBuy[6]);

      const rKasa = lines[i + 3] || [];
      const kasa = parseArchNum(rKasa[2]);
      const sellPrice = parseArchNum(rKasa[3]);
      const soldKg = parseArchNum(rKasa[4]);
      const stockEndKg = parseArchNum(rKasa[5]);

      const rExp = lines[i + 4] || [];
      const expPlusZp = parseArchNum(rExp[2]);
      const markupPct = parseArchNum(rExp[5]);

      if (kasa === 0 && expPlusZp === 0 && profit === 0 && soldKg === 0) continue;

      records.push({
        op_date: isoDate,
        outlet_name: "Житній1",
        amount_cash: kasa,
        amount_cashless: 0,
        sold_kg: soldKg,
        sell_price: sellPrice,
        avg_buy_price: avgBuy,
        markup_pct: markupPct,
        expenses_amount: expPlusZp,
        salary_amount: 0,
        profit_amount: profit,
        stock_end_kg: stockEndKg,
        source_note: fileName || "Архів 2022–2023"
      });
      i += 4;
    }
    return { format, records };
  }

  if (format === 2) {
    let curYear = 2023;
    let prevMonth = 4;
    let curDateIso = "";

    for (let i = 0; i < lines.length; i++) {
      const r = lines[i];
      const dCell = (r[0] || "").trim();
      const ttRaw = (r[1] || "").trim();

      if (/^\d{2}\.\d{2}$/.test(dCell)) {
        const dp = dCell.split(".");
        const dd = dp[0];
        const mm = parseInt(dp[1], 10);
        if (mm < prevMonth) curYear += 1;
        prevMonth = mm;
        curDateIso = `${curYear}-${String(mm).padStart(2, "0")}-${dd}`;
      } else if (/^\d{2}\.\d{2}\.\d{4}$/.test(dCell)) {
        const dp = dCell.split(".");
        curDateIso = `${dp[2]}-${dp[1]}-${dp[0]}`;
      }

      if (!curDateIso || !ttRaw) continue;
      if (ttRaw.toLowerCase() === "итого" || ttRaw.toLowerCase() === "киоск") continue;

      const outletName = mapArchiveOutletName(ttRaw);
      const avgBuy = parseArchNum(r[7]);
      const markupPct = parseArchNum(r[8]);
      const kasa = parseArchNum(r[10]);
      const zp = parseArchNum(r[11]);
      const placeBag = parseArchNum(r[12]);
      const sellPrice = parseArchNum(r[14]);
      const soldKg = parseArchNum(r[15]);
      const stockEndKg = parseArchNum(r[16]);
      const profit = parseArchNum(r[17]);
      const otherExp = parseArchNum(r[18]);

      if (kasa === 0 && zp === 0 && placeBag === 0 && otherExp === 0 && soldKg === 0 && profit === 0) continue;

      records.push({
        op_date: curDateIso,
        outlet_name: outletName,
        amount_cash: kasa,
        amount_cashless: 0,
        sold_kg: soldKg,
        sell_price: sellPrice,
        avg_buy_price: avgBuy,
        markup_pct: markupPct,
        expenses_amount: placeBag + otherExp,
        salary_amount: zp,
        profit_amount: profit,
        stock_end_kg: stockEndKg,
        source_note: fileName || "Архів 2023–2024"
      });
    }
    return { format, records };
  }

  if (format === 3) {
    let curDateIso = "";
    for (let i = 0; i < lines.length; i++) {
      const r = lines[i];
      const dCell = (r[0] || "").trim();
      const ttRaw = (r[1] || "").trim();

      if (/^\d{2}\.\d{2}\.\d{4}$/.test(dCell)) {
        const dp = dCell.split(".");
        curDateIso = `${dp[2]}-${dp[1]}-${dp[0]}`;
      } else {
        continue;
      }

      if (!ttRaw || ttRaw.toLowerCase() === "итого" || ttRaw.toLowerCase() === "киоск") continue;

      const outletName = mapArchiveOutletName(ttRaw);
      const avgBuy = parseArchNum(r[6]);
      const markupPct = parseArchNum(r[7]);
      const kasa = parseArchNum(r[9]);
      const zp = parseArchNum(r[10]);
      const expenses = parseArchNum(r[11]);
      const sellPrice = parseArchNum(r[12]);
      const soldKg = parseArchNum(r[13]);
      const stockEndKg = parseArchNum(r[14]);
      const profit = parseArchNum(r[15]);

      if (kasa === 0 && zp === 0 && expenses === 0 && soldKg === 0 && profit === 0) continue;

      records.push({
        op_date: curDateIso,
        outlet_name: outletName,
        amount_cash: kasa,
        amount_cashless: 0,
        sold_kg: soldKg,
        sell_price: sellPrice,
        avg_buy_price: avgBuy,
        markup_pct: markupPct,
        expenses_amount: expenses,
        salary_amount: zp,
        profit_amount: profit,
        stock_end_kg: stockEndKg,
        source_note: fileName || "Архів 2024–2025"
      });
    }
    return { format, records };
  }

  if (format === 4) {
    let curDateIso = "";
    for (let i = 0; i < lines.length; i++) {
      const r = lines[i];
      const dCell = (r[0] || "").trim();
      const ttRaw = (r[1] || "").trim();

      if (/^\d{2}\.\d{2}\.\d{4}$/.test(dCell)) {
        const dp = dCell.split(".");
        curDateIso = `${dp[2]}-${dp[1]}-${dp[0]}`;
      } else {
        continue;
      }

      if (!ttRaw || ttRaw.toLowerCase() === "итого" || ttRaw.toLowerCase() === "киоск") continue;

      const outletName = mapArchiveOutletName(ttRaw);
      const avgBuy = parseArchNum(r[5]);
      const markupPct = parseArchNum(r[6]);
      const kasa = parseArchNum(r[10]);
      const zp = parseArchNum(r[11]);
      const expenses = parseArchNum(r[12]);
      const sellPrice = parseArchNum(r[13]);
      const soldKg = parseArchNum(r[14]);
      const profit = parseArchNum(r[15]);
      const stockEndKg = parseArchNum(r[17]);

      if (kasa === 0 && zp === 0 && expenses === 0 && soldKg === 0) continue;

      records.push({
        op_date: curDateIso,
        outlet_name: outletName,
        amount_cash: kasa,
        amount_cashless: 0,
        sold_kg: soldKg,
        sell_price: sellPrice,
        avg_buy_price: avgBuy,
        markup_pct: markupPct,
        expenses_amount: expenses,
        salary_amount: zp,
        profit_amount: profit,
        stock_end_kg: stockEndKg,
        source_note: fileName || "Архів 2025–2026"
      });
    }
    return { format, records };
  }

  return { format: 0, records: [] };
}

async function ensureArchiveDailyLoaded(forceReload) {
  if (archiveDailyLoaded && !forceReload && Array.isArray(archiveDailyCache)) {
    return archiveDailyCache;
  }
  if (archiveDailyLoadingPromise && !forceReload) {
    return archiveDailyLoadingPromise;
  }

  archiveDailyLoadingPromise = (async () => {
    try {
      if (typeof db === "undefined") {
        archiveDailyCache = [];
        archiveDailyLoaded = true;
        return archiveDailyCache;
      }
      const allRows = [];
      const pageSize = 1000;
      let from = 0;

      while (true) {
        const { data, error } = await db
          .from("archive_daily")
          .select("*")
          .order("op_date", { ascending: true })
          .range(from, from + pageSize - 1);

        if (error) {
          console.warn("archive_daily load error:", error.message);
          break;
        }
        if (!data || data.length === 0) break;
        allRows.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }

      archiveDailyCache = allRows;
      archiveDailyLoaded = true;
      return archiveDailyCache;
    } catch (e) {
      console.warn("archive_daily exception:", e);
      archiveDailyCache = [];
      archiveDailyLoaded = true;
      return archiveDailyCache;
    } finally {
      archiveDailyLoadingPromise = null;
    }
  })();

  return archiveDailyLoadingPromise;
}

function renderArchiveImportTab() {
  if (!archiveCutoffDate) {
    archiveCutoffDate = getDefaultArchiveCutoffDate();
  }
  const sb = typeof getStartBalanceConfig === "function" ? getStartBalanceConfig() : null;
  const startInfo = (sb && sb.startDate)
    ? `Дата «Старту обліку» в налаштуваннях: <b>${fmtDate(sb.startDate)}</b>.`
    : `Дата «Старту обліку» ще не задана — за замовчуванням архів обрізається по <b>21.12.2026</b>.`;

  return `
    <div style="max-width:760px;">
      <h3 style="margin:0 0 8px 0; font-size:17px; color:#0f172a;">📥 Імпорт історичного архіву (2022–2026)</h3>
      <p style="margin:0 0 12px 0; font-size:13.5px; color:#475569; line-height:1.45;">
        Завантажуйте ваші <b>.csv</b> файли по черзі. Архівні дані зберігаються в окремій таблиці, <b>не потрапляють у Журнал операцій</b>, не змінюють поточні залишки та відображаються <b>сірим кольором</b> у звіті «По днях».
      </p>

      <div id="archiveStatsBox" style="padding:10px 12px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; margin-bottom:14px; font-size:13.5px;">
        Завантаження статистики архіву...
      </div>

      <div style="display:flex; flex-wrap:wrap; gap:12px; align-items:flex-end; margin-bottom:14px; padding:12px; background:#fff; border:1px solid #e2e8f0; border-radius:8px;">
        <div style="flex:1; min-width:220px;">
          <label style="display:block; font-size:12px; font-weight:700; color:#334155; margin-bottom:4px;">1. Оберіть підготовлений .csv файл</label>
          <input type="file" id="archiveCsvFileInput" accept=".csv,text/csv" onchange="handleArchiveFileSelected(this)" style="width:100%; padding:6px; border:1px solid #cbd5e1; border-radius:6px; font-size:13px; background:#f8fafc;">
        </div>
        <div>
          <label style="display:block; font-size:12px; font-weight:700; color:#334155; margin-bottom:4px;">2. Завантажувати дати включно по:</label>
          <input type="date" id="archiveCutoffInput" value="${archiveCutoffDate}" onchange="onArchiveCutoffChanged(this.value)" style="padding:6px 8px; border:1px solid #cbd5e1; border-radius:6px; font-size:13.5px; height:34px;">
        </div>
      </div>

      <div style="font-size:12.5px; color:#64748b; margin-bottom:12px;">
        ℹ️ ${startInfo} Якщо при завантаженні наступного файлу дати перетинаються, система автоматично оновить їх без дублів.
      </div>

      <div id="archivePreviewBox"></div>
    </div>
  `;
}

async function loadArchiveStats() {
  const box = document.getElementById("archiveStatsBox");
  if (!box) return;
  box.innerHTML = `<span style="color:#64748b;">Перевірка записів у базі Supabase...</span>`;

  const rows = await ensureArchiveDailyLoaded(true);
  if (!rows || rows.length === 0) {
    box.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <span>В архівній базі поки що <b>0 записів</b>.</span>
      </div>`;
    return;
  }

  const minDate = rows[0].op_date;
  const maxDate = rows[rows.length - 1].op_date;
  const daysSet = new Set(rows.map(r => r.op_date));

  box.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
      <div>
        <div>Завантажено в базу: <b>${rows.length}</b> записів по точках (<b>${daysSet.size}</b> днів)</div>
        <div style="color:#475569; margin-top:2px;">Період архіву: з <b>${fmtDate(minDate)}</b> по <b>${fmtDate(maxDate)}</b></div>
      </div>
      <button type="button" class="btn btn-red" style="padding:6px 12px; font-size:12.5px;" onclick="confirmClearArchiveDaily()">🗑 Очистити архів</button>
    </div>`;
}

let archiveRawParsedAll = [];
let archiveDetectedFormat = 0;

function onArchiveCutoffChanged(newVal) {
  archiveCutoffDate = newVal || "2026-12-21";
  renderArchivePreviewFromRaw();
}

function handleArchiveFileSelected(inputEl) {
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file) return;
  archiveLastFileName = file.name;

  const reader = new FileReader();
  reader.onload = function(e) {
    const buf = e.target.result;
    const text = decodeCsvArrayBuffer(buf);
    const parsed = parseArchiveCsvText(text, file.name);
    archiveDetectedFormat = parsed.format;
    archiveRawParsedAll = parsed.records || [];
    renderArchivePreviewFromRaw();
  };
  reader.readAsArrayBuffer(file);
}

function renderArchivePreviewFromRaw() {
  const prevBox = document.getElementById("archivePreviewBox");
  if (!prevBox) return;

  if (!archiveLastFileName) {
    prevBox.innerHTML = "";
    return;
  }

  if (archiveDetectedFormat === 0 || archiveRawParsedAll.length === 0) {
    prevBox.innerHTML = `
      <div style="padding:12px; background:#fef2f2; border:1px solid #fecaca; border-radius:8px; color:#991b1b; font-size:13.5px;">
        Не вдалося розпізнати структуру файлу <b>${archiveLastFileName}</b>. Перевірте, що це один із підготовлених CSV-файлів обліку.
      </div>`;
    archiveParsedPreviewRows = [];
    return;
  }

  const cutoff = archiveCutoffDate || "2026-12-21";
  const dedupMap = new Map();
  let skippedAfterCutoff = 0;

  archiveRawParsedAll.forEach(r => {
    if (cutoff && r.op_date > cutoff) {
      skippedAfterCutoff++;
      return;
    }
    const key = `${r.op_date}__${r.outlet_name}`;
    dedupMap.set(key, r);
  });

  archiveParsedPreviewRows = Array.from(dedupMap.values()).sort((a, b) => {
    if (a.op_date !== b.op_date) return a.op_date.localeCompare(b.op_date);
    return a.outlet_name.localeCompare(b.outlet_name);
  });

  if (archiveParsedPreviewRows.length === 0) {
    prevBox.innerHTML = `
      <div style="padding:12px; background:#fffbeb; border:1px solid #fde68a; border-radius:8px; color:#92400e; font-size:13.5px;">
        У файлі <b>${archiveLastFileName}</b> немає записів до дати <b>${fmtDate(cutoff)}</b> (відсіяно рядків після дати: ${skippedAfterCutoff}).
      </div>`;
    return;
  }

  const firstDate = archiveParsedPreviewRows[0].op_date;
  const lastDate = archiveParsedPreviewRows[archiveParsedPreviewRows.length - 1].op_date;
  const sample = archiveParsedPreviewRows.slice(0, 10);

  const rowsHtml = sample.map(r => `
    <tr>
      <td>${fmtDate(r.op_date)}</td>
      <td><b>${r.outlet_name}</b></td>
      <td style="text-align:right;">${formatDailyInt(r.amount_cash)}</td>
      <td style="text-align:right;">${formatDailyInt(r.salary_amount)}</td>
      <td style="text-align:right;">${formatDailyInt(r.expenses_amount)}</td>
      <td style="text-align:right; font-weight:700;">${formatDailyInt(r.profit_amount)}</td>
    </tr>
  `).join("");

  prevBox.innerHTML = `
    <div style="padding:12px; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; margin-bottom:12px;">
      <div style="font-weight:700; color:#166534; font-size:14px; margin-bottom:4px;">
        ✅ Файл розпізнано (формат №${archiveDetectedFormat}): готово до імпорту ${archiveParsedPreviewRows.length} рядків
      </div>
      <div style="font-size:13px; color:#15803d;">
        Період у файлі: з <b>${fmtDate(firstDate)}</b> по <b>${fmtDate(lastDate)}</b>.
        ${skippedAfterCutoff > 0 ? `Відсіяно порожніх/майбутніх рядків після ${fmtDate(cutoff)}: <b>${skippedAfterCutoff}</b>.` : ""}
      </div>
      <div style="margin-top:10px;">
        <button type="button" id="btnRunArchiveImport" class="btn btn-green" onclick="executeArchiveImport()">
          ⬆️ Завантажити в архів (${archiveParsedPreviewRows.length} рядків)
        </button>
      </div>
    </div>

    <div style="font-size:12.5px; font-weight:700; color:#475569; margin-bottom:6px;">Попередній перегляд (перші 10 рядків):</div>
    <div style="overflow-x:auto; border:1px solid #cbd5e1; border-radius:6px;">
      <table class="tbl-compact" style="width:100%; margin:0; font-size:12.5px;">
        <thead>
          <tr>
            <th>Дата</th>
            <th>Точка</th>
            <th style="text-align:right;">Каса</th>
            <th style="text-align:right;">ЗП</th>
            <th style="text-align:right;">Витрати</th>
            <th style="text-align:right;">Заробіток</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

async function executeArchiveImport() {
  if (!archiveParsedPreviewRows || archiveParsedPreviewRows.length === 0) return;
  const btn = document.getElementById("btnRunArchiveImport");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳ Завантаження в базу...";
  }

  try {
    const batchSize = 300;
    const total = archiveParsedPreviewRows.length;

    for (let i = 0; i < total; i += batchSize) {
      const chunk = archiveParsedPreviewRows.slice(i, i + batchSize);
      if (btn) {
        btn.textContent = `⏳ Завантажено ${Math.min(i + batchSize, total)} із ${total}...`;
      }
      const { error } = await db
        .from("archive_daily")
        .upsert(chunk, { onConflict: "op_date,outlet_name" });

      if (error) {
        throw new Error(error.message);
      }
    }

    archiveParsedPreviewRows = [];
    archiveRawParsedAll = [];
    archiveLastFileName = "";
    const fileInp = document.getElementById("archiveCsvFileInput");
    if (fileInp) fileInp.value = "";
    const prevBox = document.getElementById("archivePreviewBox");
    if (prevBox) prevBox.innerHTML = "";

    await loadArchiveStats();
    if (typeof renderDailyReport === "function") {
      renderDailyReport();
    }

    openAppModal({
      title: "Імпорт завершено",
      bodyHtml: `<p style="margin:0; font-size:14px;">Успішно завантажено <b>${total}</b> архівних записів у базу даних! Можете обрати наступний CSV-файл або перейти у звіт «По днях».</p>`,
      buttons: [{ text: "Добре", type: "green", primary: true, onClick: closeAppModal }]
    });
  } catch (err) {
    if (btn) {
      btn.disabled = false;
      btn.textContent = `⬆️ Завантажити в архів (${archiveParsedPreviewRows.length} рядків)`;
    }
    openAppModal({
      title: "Помилка імпорту",
      headerRed: true,
      bodyHtml: `<p style="margin:0; font-size:14px;">Не вдалося зберегти дані в Supabase: <b>${err.message}</b></p>`,
      buttons: [{ text: "Закрити", type: "gray", primary: true, onClick: closeAppModal }]
    });
  }
}

function confirmClearArchiveDaily() {
  openConfirmModal({
    title: "Очистити весь архів?",
    headerRed: true,
    bodyHtml: `<p style="margin:0; font-size:14px;">Ви дійсно хочете видалити <b>усі завантажені архівні дані</b> (2022–2026) з бази? Поточний Журнал операцій при цьому не постраждає.</p>`,
    confirmText: "Так, очистити архів",
    confirmType: "red",
    onConfirm: async () => {
      closeAppModal();
      try {
        const { error } = await db.from("archive_daily").delete().gte("id", 0);
        if (error) throw new Error(error.message);
        archiveDailyCache = [];
        archiveDailyLoaded = true;
        await loadArchiveStats();
        if (typeof renderDailyReport === "function") {
          renderDailyReport();
        }
        openAppModal({
          title: "Архів очищено",
          bodyHtml: `<p style="margin:0; font-size:14px;">Усі архівні записи успішно видалено.</p>`,
          buttons: [{ text: "ОК", type: "green", primary: true, onClick: closeAppModal }]
        });
      } catch (err) {
        openAppModal({
          title: "Помилка очищення",
          headerRed: true,
          bodyHtml: `<p style="margin:0; font-size:14px;">Не вдалося очистити архів: <b>${err.message}</b></p>`,
          buttons: [{ text: "Закрити", type: "gray", primary: true, onClick: closeAppModal }]
        });
      }
    }
  });
}
