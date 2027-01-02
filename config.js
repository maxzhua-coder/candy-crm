const SUPABASE_URL = "https://" + "ankebhtycohxatxtcsgm" + ".supabase.co";
const SUPABASE_KEY = "sb_publishable_SfCCI_o55Uz4d6Qmfth6mA_JUgw2Ba6";

// ===== Захист від подвійного збереження =====
// Поки триває запит до бази, екран не приймає натискань і клавішу Enter
let dbBusy = 0, dbBusyTimer = null, dbBusyShield = null;

// кружечок показуємо на натиснутій кнопці, а якщо її вже нема, то маленький угорі
let dbLastBtn = null, dbLastBtnAt = 0, dbSpinBtn = null;

document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("button");
  if (b) { dbLastBtn = b; dbLastBtnAt = Date.now(); }
}, true);

function showDbBusyShield() {
  clearTimeout(dbBusyTimer);
  if (!dbBusyShield) {
    const st = document.createElement("style");
    st.textContent = "@keyframes dbSpin{to{transform:rotate(360deg)}}"
      + ".db-saving{position:relative;color:transparent!important}"
      + ".db-saving>*{visibility:hidden}"
      + ".db-saving::after{content:'';position:absolute;left:50%;top:50%;width:16px;height:16px;margin:-10px 0 0 -10px;border:2px solid rgba(255,255,255,.5);border-top-color:#1e293b;border-radius:50%;animation:dbSpin .8s linear infinite}";
    document.head.appendChild(st);
    dbBusyShield = document.createElement("div");
    dbBusyShield.style.cssText = "position:fixed; inset:0; z-index:2147483647; cursor:wait; display:flex; align-items:flex-start; justify-content:center;";
    dbBusyShield.innerHTML = '<div style="margin-top:12px; width:22px; height:22px; border:3px solid #cbd5e1; border-top-color:#1e293b; border-radius:50%; animation:dbSpin .8s linear infinite;"></div>';
  }
  if (!dbBusyShield.isConnected) document.body.appendChild(dbBusyShield);

  const splash = document.getElementById("splash");
  if (!splash && !dbSpinBtn && dbLastBtn && dbLastBtn.isConnected && dbLastBtn.offsetParent && Date.now() - dbLastBtnAt < 3000) {
    dbSpinBtn = dbLastBtn;
    dbSpinBtn.classList.add("db-saving");
  }
  const onBtn = dbSpinBtn && dbSpinBtn.isConnected && dbSpinBtn.offsetParent;
  dbBusyShield.firstChild.style.visibility = (splash || onBtn) ? "hidden" : "visible";
}

function hideDbBusyShield() {
  // невелика пауза, щоб екран не «відкривався» між двома запитами однієї операції
  clearTimeout(dbBusyTimer);
  dbBusyTimer = setTimeout(() => {
    if (dbSpinBtn) { dbSpinBtn.classList.remove("db-saving"); dbSpinBtn = null; }
    if (dbBusyShield) dbBusyShield.remove();
  }, 300);
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && dbBusyShield && dbBusyShield.isConnected) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}, true);

async function guardedFetch(url, options) {
  // тільки база: вхід і розпізнавання фото не блокуємо
  if (!String(url).includes("/rest/v1/")) return fetch(url, options);
  dbBusy++;
  showDbBusyShield();
  // якщо зв'язок «завис», за 30 секунд повертаємо керування
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    if (--dbBusy === 0) hideDbBusyShield();
  };
  const limit = setTimeout(release, 30000);
  try {
    return await fetch(url, options);
  } finally {
    clearTimeout(limit);
    release();
  }
}

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { global: { fetch: guardedFetch } });
let curUser = null, outlets = [], allOutlets = [], outletPrices = [], sellers = [], allSellers = [], suppliers = [], users = [], allUsers = [], rates = [], journal = [];
let hasLoadedJournalOnce = false;
let lastKnownMaxJournalId = 0;
let newlyAddedJournalIds = new Set();
let editStartBalanceMode = false;
let startBalanceDirty = false;
let cachedStartBalanceCfg = null;

function fmtDate(d) {
  if (!d) return "—";
  const p = d.split("-");
  return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : d;
}

function getDefaultStartBalanceObj() {
  return {
    startDate: "",
    outlets: {},
    wallets: {},
    userParity: {},
    suppliers: {},
    sellerSaldo: {},
    monthlyExpenses: {}
  };
}

function normalizeStartBalanceObj(parsed) {
  const def = getDefaultStartBalanceObj();
  if (!parsed || typeof parsed !== "object") return def;
  return {
    startDate: typeof parsed.startDate === "string" ? parsed.startDate : "",
    outlets: (parsed.outlets && typeof parsed.outlets === "object") ? parsed.outlets : {},
    wallets: (parsed.wallets && typeof parsed.wallets === "object") ? parsed.wallets : {},
    userParity: (parsed.userParity && typeof parsed.userParity === "object") ? parsed.userParity : {},
    suppliers: (parsed.suppliers && typeof parsed.suppliers === "object") ? parsed.suppliers : {},
    sellerSaldo: (parsed.sellerSaldo && typeof parsed.sellerSaldo === "object") ? parsed.sellerSaldo : {},
    monthlyExpenses: (parsed.monthlyExpenses && typeof parsed.monthlyExpenses === "object") ? parsed.monthlyExpenses : {}
  };
}

function getStartBalanceConfig() {
  if (cachedStartBalanceCfg && typeof cachedStartBalanceCfg === "object") {
    return cachedStartBalanceCfg;
  }
  try {
    const raw = localStorage.getItem("candy_start_balance_v1");
    if (raw) {
      cachedStartBalanceCfg = normalizeStartBalanceObj(JSON.parse(raw));
      return cachedStartBalanceCfg;
    }
  } catch (e) {}
  cachedStartBalanceCfg = getDefaultStartBalanceObj();
  return cachedStartBalanceCfg;
}

async function saveStartBalanceConfig(cfg) {
  const normalized = normalizeStartBalanceObj(cfg);
  cachedStartBalanceCfg = normalized;
  try {
    localStorage.setItem("candy_start_balance_v1", JSON.stringify(normalized));
  } catch (e) {}

  try {
    const { error } = await db.from("app_settings").upsert(
      { key: "candy_start_balance_v1", value: normalized },
      { onConflict: "key" }
    );
    if (error && typeof showAlertModal === "function") {
      showAlertModal("Помилка збереження в базу даних: " + error.message, "Помилка синхронізації");
      return false;
    }
    return true;
  } catch (e) {
    if (typeof showAlertModal === "function") {
      showAlertModal("Не вдалося зберегти налаштування в базу даних.", "Помилка мережі");
    }
    return false;
  }
}

function validateOpDateRules(opDate, onSuccess) {
  if (!opDate) {
    if (typeof showAlertModal === "function") showAlertModal("Вкажіть дату операції!");
    return;
  }

  let sb = null;
  try {
    sb = getStartBalanceConfig();
  } catch (e) {
    sb = null;
  }

  const startDateStr = (sb && typeof sb.startDate === "string") ? sb.startDate.trim() : "";

  if (startDateStr && /^\d{4}-\d{2}-\d{2}$/.test(startDateStr) && opDate < startDateStr) {
    if (typeof showAlertModal === "function") {
      showAlertModal(`Неможливо внести запис раніше дати старту обліку (${fmtDate(startDateStr)})!`, "Заборонена дата");
    }
    return;
  }

  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  if (opDate > todayIso && typeof openConfirmModal === "function") {
    openConfirmModal({
      title: "Дата у майбутньому",
      message: "Обрана дата, яка ще не настала. Ви впевнені, що потрібно внести запис?",
      okText: "Так, внести",
      cancelText: "Скасувати",
      danger: false,
      onConfirm: async () => {
        if (typeof onSuccess === "function") await onSuccess();
      }
    });
    return;
  }

  if (typeof onSuccess === "function") {
    return onSuccess();
  }
}

function resolveCatCalcMode(c) {
  if (!c) return "once";
  if (typeof getExpenseCalcMode === "function") {
    return getExpenseCalcMode(c);
  }
  if (c.calc_mode === "avg3" || c.calc_mode === "last1" || c.calc_mode === "once") {
    return c.calc_mode;
  }
  if (c.id) {
    const saved = localStorage.getItem("candy_exp_mode_" + c.id);
    if (saved === "avg3" || saved === "last1" || saved === "once") return saved;
  }
  return "once";
}

function getMonthlyExpenseCatsList() {
  const sourceList = (typeof fullExpensesCache !== "undefined" && Array.isArray(fullExpensesCache) && fullExpensesCache.length > 0)
    ? fullExpensesCache
    : ((typeof expenseCategories !== "undefined" && Array.isArray(expenseCategories)) ? expenseCategories : []);

  return sourceList
    .filter(c => {
      if (!c || c.is_active === false) return false;
      const mode = resolveCatCalcMode(c);
      return mode === "avg3" || mode === "last1";
    })
    .slice()
    .sort((a, b) => (a.group_name || "Інші витрати").localeCompare(b.group_name || "Інші витрати", "uk") || (a.name || "").localeCompare(b.name || "", "uk"));
}

function startEditStartBalance() {
  editStartBalanceMode = true;
  startBalanceDirty = false;
  if (typeof renderSettings === "function") renderSettings();
}

function cancelEditStartBalance() {
  editStartBalanceMode = false;
  startBalanceDirty = false;
  if (typeof renderSettings === "function") renderSettings();
}

function formatSbViewMoney(val) {
  const n = +val || 0;
  return typeof invMoney === "function" ? invMoney(n) : String(n).replace(".", ",");
}

// «Старт обліку»: прокручується тільки блок із таблицями, а не вся сторінка
function fitStartBalance() {
  const box = document.getElementById("sbScroll");
  if (!box || !box.getClientRects().length) return;
  box.style.maxHeight = "none";
  const rect = box.getBoundingClientRect();
  const top = rect.top + window.scrollY;
  const below = Math.max(0, document.documentElement.scrollHeight - (rect.bottom + window.scrollY));
  box.style.maxHeight = Math.max(200, window.innerHeight - top - Math.min(below, 40)) + "px";
}

window.addEventListener("resize", fitStartBalance);

const SB_SPLIT = ["buyMain", "sellMain", "buySide", "sellSide"];

function sbMoneySum(a, b) {
  return Math.round(((+a || 0) + (+b || 0)) * 100) / 100;
}

// перераховує «Разом» у рядку під час введення
function sbSumRow(inp) {
  const row = inp.closest("tr");
  const get = f => parseNum(row.querySelector(`[data-f="${f}"]`).value);
  row.querySelector(".sb-sum-buy").innerHTML = "<b>" + formatSbViewMoney(sbMoneySum(get("buyMain"), get("buySide"))) + "</b>";
  row.querySelector(".sb-sum-sell").innerHTML = "<b>" + formatSbViewMoney(sbMoneySum(get("sellMain"), get("sellSide"))) + "</b>";
}

const SB_CSS = `<style>
  #sbScroll { overflow-y:auto; overflow-x:hidden; overscroll-behavior:contain; }
  #sbScroll .dir-box { margin-bottom:16px; }
  #sbScroll .dir-box table { width:auto !important; table-layout:auto; min-width:0; }
  #sbScroll .dir-box th, #sbScroll .dir-box td { overflow-wrap:normal !important; }
  #sbScroll .dir-box td { min-width:90px; text-align:center; }
  #sbScroll .dir-box td:first-child { text-align:left; }
  #sbScroll .dir-box input { text-align:center; }
  #sbScroll .dir-box th.sb-sticky-col { left:0; z-index:5; }
  #sbScroll .dir-box .sb-sticky-col { box-shadow:inset -2px 0 0 #94a3b8, 0 1px 0 #e2e8f0; }
  #sbScroll .sb-mode-sub { display:none; }
  @media (max-width:700px) {
    #sbScroll .sb-mode-col { display:none !important; }
    #sbScroll .sb-mode-sub { display:block; font-size:11px; }
  }
  #sbScroll .dir-box table.sb-date { max-width:340px; }
  #sbScroll .dir-box table.sb-date th, #sbScroll .dir-box table.sb-date td { text-align:center; }
</style>`;

function renderStartBalanceTab() {
  if (!curUser || curUser.role !== "admin") {
    return `<p style="color:#dc2626; font-weight:600;">Доступ дозволено лише адміністратору!</p>`;
  }

  if (typeof fullExpensesCache !== "undefined" && fullExpensesCache === null && typeof syncExpensesCache === "function") {
    syncExpensesCache();
  }

  const cfg = getStartBalanceConfig();
  const isEdit = !!editStartBalanceMode;
  const activeOutletsList = (outlets || []).slice().sort((a, b) => a.id - b.id);
  const subTitleStyle = "margin:14px 0 6px 0; font-size:14px; font-weight:700; color:#1e293b;";
  const numCellStyle = "text-align:center;";

  const actionsHtml = !isEdit
    ? `<div class="sub-actions"><button type="button" class="btn btn-blue" onclick="startEditStartBalance()">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button type="button" class="btn btn-green" onclick="saveStartBalanceFromPage(false)">Готово</button><button type="button" class="btn btn-gray" onclick="cancelEditStartBalance()">Відміна</button></div>`;

  const dateCellHtml = isEdit
    ? `<input id="sbStartDate" type="date" onchange="startBalanceDirty=true; this.style.borderColor='';" style="width:150px;" value="${cfg.startDate || ""}">`
    : `<b>${cfg.startDate ? fmtDate(cfg.startDate) : "Не вказано"}</b>`;

  const outletRows = (allOutlets || []).map(o => {
    const cur = (cfg.outlets && cfg.outlets[o.name]) || { buy: 0, sell: 0 };
    // старі записи без поділу показуємо як основний товар
    const v = {
      buyMain: cur.buyMain ?? cur.buy ?? 0, sellMain: cur.sellMain ?? cur.sell ?? 0,
      buySide: cur.buySide ?? 0, sellSide: cur.sellSide ?? 0
    };
    const cells = SB_SPLIT.map(k => isEdit
      ? `<td><input class="num-only sb-tt" data-tt="${escAttr(o.name)}" data-f="${k}" style="text-align:center; width:95px;" oninput="startBalanceDirty=true; sbSumRow(this)" value="${fmtEditNum(v[k])}"></td>`
      : `<td style="${numCellStyle}">${formatSbViewMoney(v[k])}</td>`).join("");
    return `<tr>
      <td class="sb-sticky-col"><b>${o.name}</b></td>
      ${cells}
      <td class="sb-sum-buy" style="${numCellStyle}"><b>${formatSbViewMoney(cur.buy || 0)}</b></td>
      <td class="sb-sum-sell" style="${numCellStyle}"><b>${formatSbViewMoney(cur.sell || 0)}</b></td>
    </tr>`;
  }).join("");

  const walletRows = (allUsers || []).map(u => {
    const val = (cfg.wallets && cfg.wallets[u.display_name]) || 0;
    if (!isEdit) {
      return `<tr>
        <td><b>${u.display_name}</b></td>
        <td style="${numCellStyle}">${formatSbViewMoney(val)}</td>
      </tr>`;
    }
    return `<tr>
      <td><b>${u.display_name}</b></td>
      <td><input class="num-only sb-wallet" data-user="${escAttr(u.display_name)}" style="text-align:center;" oninput="startBalanceDirty=true" value="${fmtEditNum(val)}"></td>
    </tr>`;
  }).join("");

  const parityRows = (allUsers || []).map(u => {
    const val = (cfg.userParity && cfg.userParity[u.display_name]) || 0;
    if (!isEdit) {
      return `<tr>
        <td><b>${u.display_name}</b></td>
        <td style="${numCellStyle}">${formatSbViewMoney(val)}</td>
      </tr>`;
    }
    return `<tr>
      <td><b>${u.display_name}</b></td>
      <td><input class="num-only sb-parity" data-user="${escAttr(u.display_name)}" data-allow-negative="1" style="text-align:center;" oninput="startBalanceDirty=true" value="${fmtEditNum(val)}"></td>
    </tr>`;
  }).join("");

  const supRows = (suppliers || []).map(s => {
    const val = (cfg.suppliers && cfg.suppliers[s.name]) || 0;
    if (!isEdit) {
      return `<tr>
        <td><b>${s.name}</b></td>
        <td style="${numCellStyle}">${formatSbViewMoney(val)}</td>
      </tr>`;
    }
    return `<tr>
      <td><b>${s.name}</b></td>
      <td><input class="num-only sb-sup" data-sup="${escAttr(s.name)}" data-allow-negative="1" style="text-align:center;" oninput="startBalanceDirty=true" value="${fmtEditNum(val)}"></td>
    </tr>`;
  }).join("");

  const sellerRows = (sellers || []).slice().sort((a, b) => a.name.localeCompare(b.name, "uk")).map(s => {
    const val = (cfg.sellerSaldo && cfg.sellerSaldo[s.name]) || 0;
    if (!isEdit) {
      return `<tr>
        <td><b>${s.name}</b></td>
        <td style="${numCellStyle}">${formatSbViewMoney(val)}</td>
      </tr>`;
    }
    return `<tr>
      <td><b>${s.name}</b></td>
      <td><input class="num-only sb-seller" data-seller="${escAttr(s.name)}" data-allow-negative="1" style="text-align:center;" oninput="startBalanceDirty=true" value="${fmtEditNum(val)}"></td>
    </tr>`;
  }).join("");

  const monthlyCats = getMonthlyExpenseCatsList();
  let expSectionHtml = "";

  if (monthlyCats.length === 0) {
    expSectionHtml = `
      <h4 style="${subTitleStyle}">6. Щомісячні витрати на старті обліку</h4>
      <p style="font-size:13px; color:#64748b; margin:0 0 10px 0;"><i>Щомісячних статей витрат у довіднику ще не позначено.</i></p>`;
  } else {
    const outletColsTh = activeOutletsList.map(o => `<th>${o.name}, грн</th>`).join("");
    const expRowsHtml = monthlyCats.map(cat => {
      const cleanName = (cat.name || "").trim();
      const mode = resolveCatCalcMode(cat);
      const modeTxt = mode === "last1" ? "Ост. міс." : "3 міс.";
      const modeColor = mode === "last1" ? "#1d4ed8" : "#15803d";

      const outletCells = activeOutletsList.map(o => {
        const key = `${cleanName}__${o.name}`;
        const val = (cfg.monthlyExpenses && cfg.monthlyExpenses[key]) || 0;
        if (!isEdit) {
          return `<td style="${numCellStyle}">${formatSbViewMoney(val)}</td>`;
        }
        return `<td><input class="num-only sb-mexp" data-cat="${escAttr(cleanName)}" data-trg="${escAttr(o.name)}" data-key="${escAttr(key)}" style="text-align:center; width:95px;" oninput="startBalanceDirty=true" value="${fmtEditNum(val)}"></td>`;
      }).join("");

      const genKey = `${cleanName}__Загальні`;
      const genVal = (cfg.monthlyExpenses && cfg.monthlyExpenses[genKey]) || 0;
      const genCell = !isEdit
        ? `<td style="${numCellStyle}">${formatSbViewMoney(genVal)}</td>`
        : `<td><input class="num-only sb-mexp" data-cat="${escAttr(cleanName)}" data-trg="Загальні" data-key="${escAttr(genKey)}" style="text-align:center; width:95px;" oninput="startBalanceDirty=true" value="${fmtEditNum(genVal)}"></td>`;

      return `<tr>
        <td class="sb-sticky-col"><b>${cleanName}</b><span class="sb-mode-sub" style="color:${modeColor};">${modeTxt}</span></td>
        <td class="sb-mode-col" style="text-align:center; font-size:12px; font-weight:600; color:${modeColor};">${modeTxt}</td>
        ${outletCells}
        ${genCell}
      </tr>`;
    }).join("");

    expSectionHtml = `
      <h4 style="${subTitleStyle}">6. Щомісячні витрати на старті обліку (грн/міс)</h4>
      <div class="dir-box">
        <table class="tbl-compact">
          <tr>
            <th class="sb-sticky-col">Стаття витрат</th>
            <th class="sb-mode-col" style="text-align:center;">Режим</th>
            ${outletColsTh}
            <th>Загальні, грн</th>
          </tr>
          ${expRowsHtml}
        </table>
      </div>`;
  }

  // одразу після появи на сторінці підганяємо висоту; прокрутку зберігаємо
  const oldScroll = document.getElementById("sbScroll");
  const scrollPos = oldScroll ? oldScroll.scrollTop : 0;
  queueMicrotask(() => {
    const box = document.getElementById("sbScroll");
    if (!box) return;
    const apply = () => { fitStartBalance(); box.scrollTop = scrollPos; };
    if (box.getClientRects().length) { apply(); return; }
    const watch = new ResizeObserver(() => {
      if (!box.getClientRects().length) return;
      watch.disconnect();
      apply();
    });
    watch.observe(box);
  });

  return `
    ${SB_CSS}
    <h3 style="margin-top:0; margin-bottom:8px">Старт обліку</h3>
    ${actionsHtml}
    <div id="sbScroll">

    <div class="dir-box">
      <table class="tbl-compact sb-date">
        <tr><th>Перший день обліку (залишки на вечір напередодні) <span style="color:#dc2626;">*</span></th></tr>
        <tr><td>${dateCellHtml}</td></tr>
      </table>
    </div>

    <h4 style="${subTitleStyle}">1. Залишки товару на точках</h4>
    <div class="dir-box" style="overflow-x:auto;">
      <table class="tbl-compact">
        <tr>
          <th rowspan="2" class="sb-sticky-col">Точка</th>
          <th colspan="2">Основний, грн</th>
          <th colspan="2">Супутка, грн</th>
          <th colspan="2">Разом, грн</th>
        </tr>
        <tr>
          <th>Закупівля</th><th>Продаж</th>
          <th>Закупівля</th><th>Продаж</th>
          <th>Закупівля</th><th>Продаж</th>
        </tr>
        ${outletRows}
      </table>
    </div>

    <h4 style="${subTitleStyle}">2. Гроші в гаманцях партнерів</h4>
    <div class="dir-box">
      <table class="tbl-compact">
        <tr>
          <th>Користувач</th>
          <th style="${numCellStyle}">Залишок, грн</th>
        </tr>
        ${walletRows}
      </table>
    </div>

    <h4 style="${subTitleStyle}">3. Початкове сальдо користувачів (для паритету)</h4>
    <div class="dir-box">
      <table class="tbl-compact">
        <tr>
          <th>Користувач</th>
          <th style="${numCellStyle}">Сальдо, грн<br>(+ до виведення / − аванс)</th>
        </tr>
        ${parityRows}
      </table>
    </div>

    <h4 style="${subTitleStyle}">4. Сальдо постачальників (+ борг / − аванс)</h4>
    <div class="dir-box">
      <table class="tbl-compact">
        <tr>
          <th>Постачальник</th>
          <th style="${numCellStyle}">Сальдо, грн</th>
        </tr>
        ${supRows}
      </table>
    </div>

    <h4 style="${subTitleStyle}">5. Сальдо продавців (+ ми винні / − винен продавець)</h4>
    <div class="dir-box">
      <table class="tbl-compact">
        <tr>
          <th>Продавець</th>
          <th>Сальдо, грн</th>
        </tr>
        ${sellerRows}
      </table>
    </div>

    ${expSectionHtml}
    </div>
  `;
}

function collectStartBalanceFormValues() {
  const dateInp = document.getElementById("sbStartDate");
  const newCfg = {
    startDate: dateInp ? (dateInp.value || "").trim() : "",
    outlets: {},
    wallets: {},
    userParity: {},
    suppliers: {},
    sellerSaldo: {},
    monthlyExpenses: {}
  };

  document.querySelectorAll(".sb-tt").forEach(inp => {
    const tt = inp.dataset.tt;
    if (!newCfg.outlets[tt]) newCfg.outlets[tt] = {};
    newCfg.outlets[tt][inp.dataset.f] = parseNum(inp.value);
  });
  // «Разом» бере вся програма: залишки, звіти, головна
  Object.values(newCfg.outlets).forEach(t => {
    t.buy = sbMoneySum(t.buyMain, t.buySide);
    t.sell = sbMoneySum(t.sellMain, t.sellSide);
  });
  document.querySelectorAll(".sb-wallet").forEach(inp => {
    newCfg.wallets[inp.dataset.user] = parseNum(inp.value);
  });
  document.querySelectorAll(".sb-parity").forEach(inp => {
    newCfg.userParity[inp.dataset.user] = parseNum(inp.value);
  });
  document.querySelectorAll(".sb-sup").forEach(inp => {
    newCfg.suppliers[inp.dataset.sup] = parseNum(inp.value);
  });
  document.querySelectorAll(".sb-seller").forEach(inp => {
    newCfg.sellerSaldo[inp.dataset.seller] = parseNum(inp.value);
  });
  document.querySelectorAll(".sb-mexp").forEach(inp => {
    newCfg.monthlyExpenses[inp.dataset.key] = parseNum(inp.value);
  });

  // залишки вимкнених точок, людей і постачальників, яких нема в таблиці, не стираємо
  const oldCfg = getStartBalanceConfig();
  ["outlets", "wallets", "userParity", "suppliers", "sellerSaldo"].forEach(group => {
    Object.entries(oldCfg[group] || {}).forEach(([key, val]) => {
      const filled = group === "outlets" ? (+val.buy || +val.sell) : +val;
      if (!(key in newCfg[group]) && filled) newCfg[group][key] = val;
    });
  });

  // суми по статтях, яких зараз нема в таблиці, не стираємо
  const oldMonthly = getStartBalanceConfig().monthlyExpenses || {};
  Object.keys(oldMonthly).forEach(key => {
    if (!(key in newCfg.monthlyExpenses) && +oldMonthly[key]) newCfg.monthlyExpenses[key] = oldMonthly[key];
  });

  return newCfg;
}

function buildStartBalanceWarningsHtml(newCfg) {
  const blocks = [];

  const ttKeys = Object.keys(newCfg.outlets || {});
  if (ttKeys.length > 0) {
    let anyFilled = false;
    const missingItems = [];
    ttKeys.forEach(tt => {
      const b = Math.abs(+newCfg.outlets[tt].buy || 0);
      const s = Math.abs(+newCfg.outlets[tt].sell || 0);
      if (b > 0 || s > 0) anyFilled = true;
      const missingCols = [];
      if (b === 0) missingCols.push("закупівля");
      if (s === 0) missingCols.push("продажні ціни");
      if (missingCols.length > 0) {
        missingItems.push(`${tt} — ${missingCols.join(" та ")}`);
      }
    });
    if (!anyFilled) {
      blocks.push(`<div style="margin-bottom:8px;"><b>1. Залишки товару на точках:</b><br><span style="color:#b45309;">Група не заповнена</span></div>`);
    } else if (missingItems.length > 0) {
      blocks.push(`<div style="margin-bottom:8px;"><b>1. Залишки товару на точках (не всі дані заповнено):</b><ul style="margin:4px 0 0 18px; padding:0;">${missingItems.map(x => `<li>${x}</li>`).join("")}</ul></div>`);
    }
  }

  const walletKeys = Object.keys(newCfg.wallets || {});
  if (walletKeys.length > 0) {
    let anyFilled = false;
    const missingUsers = [];
    walletKeys.forEach(u => {
      const v = Math.abs(+newCfg.wallets[u] || 0);
      if (v > 0) anyFilled = true;
      else missingUsers.push(u);
    });
    if (!anyFilled) {
      blocks.push(`<div style="margin-bottom:8px;"><b>2. Гроші в гаманцях партнерів:</b><br><span style="color:#b45309;">Група не заповнена</span></div>`);
    } else if (missingUsers.length > 0) {
      blocks.push(`<div style="margin-bottom:8px;"><b>2. Гроші в гаманцях партнерів (не заповнено):</b><br>${missingUsers.join(", ")}</div>`);
    }
  }

  const parityKeys = Object.keys(newCfg.userParity || {});
  if (parityKeys.length > 0) {
    let anyFilled = false;
    const missingParity = [];
    parityKeys.forEach(u => {
      const v = Math.abs(+newCfg.userParity[u] || 0);
      if (v > 0) anyFilled = true;
      else missingParity.push(u);
    });
    if (!anyFilled) {
      blocks.push(`<div style="margin-bottom:8px;"><b>3. Початкове сальдо користувачів (паритет):</b><br><span style="color:#b45309;">Група не заповнена</span></div>`);
    } else if (missingParity.length > 0) {
      blocks.push(`<div style="margin-bottom:8px;"><b>3. Початкове сальдо користувачів (не заповнено):</b><br>${missingParity.join(", ")}</div>`);
    }
  }

  const supKeys = Object.keys(newCfg.suppliers || {});
  if (supKeys.length > 0) {
    let anyFilled = false;
    const missingSups = [];
    supKeys.forEach(s => {
      const v = Math.abs(+newCfg.suppliers[s] || 0);
      if (v > 0) anyFilled = true;
      else missingSups.push(s);
    });
    if (!anyFilled) {
      blocks.push(`<div style="margin-bottom:8px;"><b>4. Сальдо постачальників:</b><br><span style="color:#b45309;">Група не заповнена</span></div>`);
    } else if (missingSups.length > 0) {
      blocks.push(`<div style="margin-bottom:8px;"><b>4. Сальдо постачальників (не заповнено):</b><br>${missingSups.join(", ")}</div>`);
    }
  }

  const sellerKeys = Object.keys(newCfg.sellerSaldo || {});
  if (sellerKeys.length > 0) {
    const missing = sellerKeys.filter(n => !(+newCfg.sellerSaldo[n]));
    if (missing.length === sellerKeys.length) {
      blocks.push(`<div style="margin-bottom:8px;"><b>5. Сальдо продавців:</b><br><span style="color:#b45309;">Група не заповнена</span></div>`);
    } else if (missing.length > 0) {
      blocks.push(`<div style="margin-bottom:8px;"><b>5. Сальдо продавців (не заповнено):</b><br>${missing.join(", ")}</div>`);
    }
  }

  const mexpKeys = Object.keys(newCfg.monthlyExpenses || {});
  if (mexpKeys.length > 0) {
    let anyFilled = false;
    const byCat = {};
    mexpKeys.forEach(k => {
      const v = Math.abs(+newCfg.monthlyExpenses[k] || 0);
      if (v > 0) anyFilled = true;
      const parts = k.split("__");
      const catName = parts[0] || k;
      const trgName = parts[1] || "";
      if (!byCat[catName]) byCat[catName] = [];
      if (v === 0 && trgName) byCat[catName].push(trgName);
    });
    if (!anyFilled) {
      blocks.push(`<div style="margin-bottom:4px;"><b>6. Щомісячні витрати на старті обліку:</b><br><span style="color:#b45309;">Група не заповнена</span></div>`);
    } else {
      const missingExpLines = [];
      Object.keys(byCat).forEach(catName => {
        if (byCat[catName].length > 0) {
          missingExpLines.push(`${catName} — ${byCat[catName].join(", ")}`);
        }
      });
      if (missingExpLines.length > 0) {
        blocks.push(`<div style="margin-bottom:4px;"><b>6. Щомісячні витрати (не всі колонки заповнено):</b><ul style="margin:4px 0 0 18px; padding:0;">${missingExpLines.map(x => `<li>${x}</li>`).join("")}</ul></div>`);
      }
    }
  }

  return blocks.join("");
}

async function finalizeSaveStartBalance(newCfg, silent) {
  const ok = await saveStartBalanceConfig(newCfg);
  if (!ok) return;

  editStartBalanceMode = false;
  startBalanceDirty = false;
  applyStockCosts();

  if (typeof renderSettings === "function") renderSettings();
  if (typeof renderDashboard === "function") renderDashboard();
  if (typeof renderCalc === "function") renderCalc();

  if (!silent && typeof showAlertModal === "function") {
    showAlertModal("Початкові залишки та налаштування старту обліку збережено в базу даних", "Збережено");
  }
}

async function saveStartBalanceFromPage(silent) {
  if (!curUser || curUser.role !== "admin") {
    if (!silent && typeof showAlertModal === "function") {
      showAlertModal("Доступ дозволено лише адміністратору!", "Немає доступу");
    }
    return;
  }

  const dateInp = document.getElementById("sbStartDate");
  if (!dateInp) return;

  const newCfg = collectStartBalanceFormValues();

  if (!newCfg.startDate) {
    dateInp.style.borderColor = "#dc2626";
    if (typeof showAlertModal === "function") {
      showAlertModal("Обов'язково вкажіть дату початку обліку!", "Не вказано дату");
    }
    dateInp.focus();
    return;
  }

  if (silent) {
    await finalizeSaveStartBalance(newCfg, true);
    return;
  }

  const warningsHtml = buildStartBalanceWarningsHtml(newCfg);
  if (warningsHtml && typeof openAppModal === "function") {
    openAppModal({
      title: "Перевірте заповнення старту обліку",
      maxWidth: "520px",
      bodyHtml: `
        <div style="font-size:13.5px; line-height:1.45; color:#1e293b;">
          ${warningsHtml}
          <div style="margin-top:10px; padding-top:8px; border-top:1px solid #e2e8f0; font-weight:600;">
            Зберегти дані у поточному вигляді?
          </div>
        </div>`,
      buttons: [
        {
          text: "Так, зберегти",
          type: "green",
          primary: true,
          onClick: async () => {
            closeAppModal();
            await finalizeSaveStartBalance(newCfg, false);
          }
        },
        {
          text: "Повернутись",
          type: "gray",
          onClick: closeAppModal
        }
      ]
    });
    return;
  }

  await finalizeSaveStartBalance(newCfg, false);
}

function openStartBalanceModal() {
  if (!curUser || curUser.role !== "admin") {
    showAlertModal("Доступ дозволено лише адміністратору!", "Немає доступу");
    return;
  }
  if (typeof showTab === "function") showTab("tabSet");
  if (typeof showSetTab === "function") showSetTab("stStartBalance");
}

async function forceAppUpdate() {
  const newVer = String(Date.now());
  try {
    localStorage.setItem("candy_app_build_v", newVer);
  } catch (e) {}
  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.unregister()));
    }
  } catch (e) {}
  const baseUrl = window.location.href.split("?")[0].split("#")[0];
  window.location.replace(baseUrl + "?upd=" + newVer);
}

// Сьогоднішня дата за часом телефона чи комп'ютера, а не за UTC
function todayLocalIso() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Supabase віддає не більше 1000 рядків за раз, тому читаємо журнал порціями
async function fetchAllJournal() {
  const step = 1000;
  let all = [];
  for (let from = 0; ; ) {
    const { data, error } = await db.from("journal").select("*")
      .order("op_date", { ascending: false }).order("id", { ascending: false })
      .range(from, from + step - 1);
    if (error) return { data: null, error };
    all = all.concat(data || []);
    if (!data || !data.length) break;
    from += data.length;
  }
  // якщо під час читання додали запис, не рахуємо рядок двічі
  return { data: Array.from(new Map(all.map(j => [j.id, j])).values()), error: null };
}

async function loadAll() {
  const [r1, r2, r3, r4, r5, r6, r7, r8, r9] = await Promise.all([
    db.from("outlets").select("*").order("id"),
    db.from("outlet_prices").select("*").order("effective_date", { ascending: false }).order("id", { ascending: false }),
    db.from("sellers").select("*").order("id"),
    db.from("suppliers").select("*").eq("is_active", true).order("id"),
    db.from("users").select("*").order("id"),
    db.from("salary_rates").select("*").order("effective_date", { ascending: false }).order("id", { ascending: false }),
    fetchAllJournal(),
    db.from("expense_categories").select("*").order("id"),
    db.from("app_settings").select("*").eq("key", "candy_start_balance_v1").maybeSingle()
  ]);
  allOutlets = r1.data || [];
  outlets = allOutlets.filter(o => o.is_active);
  outletPrices = r2.data || [];
  allSellers = r3.data || [];
  sellers = allSellers.filter(s => s.is_active);
  suppliers = r4.data || [];
  allUsers = r5.data || [];
  users = allUsers.filter(u => u.is_active);
  rates = r6.data || [];
  if (r7.error) showAlertModal("Не вдалося завантажити журнал: " + r7.error.message + ". Натисніть «Оновити».", "Помилка мережі");
  else journal = r7.data;

  if (r9 && r9.data && r9.data.value) {
    cachedStartBalanceCfg = normalizeStartBalanceObj(r9.data.value);
    try {
      localStorage.setItem("candy_start_balance_v1", JSON.stringify(cachedStartBalanceCfg));
    } catch (e) {}
  } else {
    const localCfg = getStartBalanceConfig();
    if (localCfg && localCfg.startDate) {
      db.from("app_settings").upsert(
        { key: "candy_start_balance_v1", value: localCfg },
        { onConflict: "key" }
      );
    }
  }

  applyStockCosts();

  const curMaxId = journal.reduce((m, j) => (j && j.id > m ? j.id : m), 0);
  let hasNewOps = false;
  if (!hasLoadedJournalOnce) {
    hasLoadedJournalOnce = true;
    lastKnownMaxJournalId = curMaxId;
  } else if (curMaxId > lastKnownMaxJournalId) {
    const added = journal.filter(j => j && j.id > lastKnownMaxJournalId);
    added.forEach(j => newlyAddedJournalIds.add(j.id));
    lastKnownMaxJournalId = curMaxId;
    hasNewOps = added.length > 0;
  }

  if (typeof fullExpensesCache !== "undefined") {
    fullExpensesCache = r8.data || [];
    expenseCategories = fullExpensesCache
      .filter(c => c.is_active !== false)
      .sort((a, b) => (a.group_name || "Інші витрати").localeCompare(b.group_name || "Інші витрати", "uk") || a.name.localeCompare(b.name, "uk"));
  }

  if (hasNewOps) {
    const activeTab = localStorage.getItem("candy_tab") || "tabHome";
    if (activeTab !== "tabDebts" && activeTab !== "tabSalary") {
      if (typeof showTab === "function") {
        showTab("tabJournal");
      }
    }
  }

  renderDashboard(); renderJournal(); renderCalc(); renderSettings();
  if (typeof updateExpensesAlertBadges === "function") updateExpensesAlertBadges();

  if (hasNewOps && newlyAddedJournalIds.size > 0) {
    setTimeout(() => {
      newlyAddedJournalIds.clear();
    }, 2800);
  }
}

function getOutletPrice(ttName, onDate) {
  const tt = allOutlets.find(o => o.name === ttName);
  if (!tt) return 0;
  const d = onDate || todayLocalIso();
  const found = outletPrices.find(p => p.outlet_id === tt.id && p.effective_date <= d);
  return found ? +found.price : (+tt.base_price || 0);
}

// ===== Вимкнені записи: лишаються у звітах з позначкою UD_ =====
function udName(name, kind) {
  const list = { tt: allOutlets, user: allUsers, seller: allSellers, sup: suppliers }[kind] || [];
  const obj = list.find(x => (kind === "user" ? x.display_name : x.name) === name);
  return obj && obj.is_active === false ? `UD_${name}` : name;
}

function reportOutlets() {
  const sb = getStartBalanceConfig();
  return (allOutlets || []).filter(o => {
    const st = (sb.outlets || {})[o.name] || {};
    return o.is_active || +st.buy || +st.sell
      || journal.some(j => j.status !== "deleted" && (j.outlet_from === o.name || j.outlet_to === o.name));
  });
}

function reportUsers() {
  const wallets = getStartBalanceConfig().wallets || {};
  return (allUsers || []).filter(u => u.is_active || +wallets[u.display_name]
    || journal.some(j => j.status !== "deleted" && [j.responsible, j.outlet_from, j.outlet_to].includes(u.display_name)));
}

function reportSellers() {
  const saldo = getStartBalanceConfig().sellerSaldo || {};
  return (allSellers || []).filter(s => s.is_active || +saldo[s.name]
    || journal.some(j => j.status !== "deleted" && j.seller === s.name));
}

// ===== Собівартість: середня націнка товару, який зараз є на точці =====
let outletCoefNow = {};

// Проходить журнал по датах і перераховує собівартість кожного вибуття товару
function applyStockCosts() {
  const sb = getStartBalanceConfig();
  const start = (sb.startDate || "").trim();
  const INCOME = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)", "Стартовий залишок товару"];
  const MOVES = ["Переміщення", "Переміщення (грн)"];
  const OUT = ["Спецціна", "Списання", "Списання (грн)", "Взяв додому"];
  const KASA = ["Каса", "Каса б/г"];
  // за один день: спершу прихід, потім переміщення, спецціна та списання, в кінці каса
  const rank = j => INCOME.includes(j.op_type) ? 0 : MOVES.includes(j.op_type) ? 1 : KASA.includes(j.op_type) ? 3 : 2;
  const round = v => +v.toFixed(2);

  const stock = {}, last = {};
  const get = tt => stock[tt] || (stock[tt] = {
    sell: +((sb.outlets || {})[tt] || {}).sell || 0,
    buy: +((sb.outlets || {})[tt] || {}).buy || 0
  });
  // якщо залишок нульовий чи мінусовий, беремо останню відому націнку
  const coef = tt => {
    const s = get(tt);
    if (s.sell > 0.004 && s.buy > 0.004) last[tt] = s.sell / s.buy;
    return last[tt] || 1.4;
  };
  const change = (tt, sell, buy) => {
    coef(tt);
    get(tt).sell += sell;
    get(tt).buy += buy;
    coef(tt);
  };

  journal
    .filter(j => j.status !== "deleted" && (!start || j.op_date >= start))
    .sort((a, b) => (a.op_date || "").localeCompare(b.op_date || "") || rank(a) - rank(b) || a.id - b.id)
    .forEach(j => {
      const live = j.status === "posted";
      const op = j.op_type, from = j.outlet_from, to = j.outlet_to;
      const sell = +j.amount_sell || 0;
      if (INCOME.includes(op)) {
        if (live && to) change(to, sell, +j.amount_buy || 0);
      } else if (MOVES.includes(op) && from) {
        j.amount_buy = round(sell / coef(from));
        if (live) {
          change(from, -sell, -j.amount_buy);
          if (to) change(to, +j.amount_sell_to || sell, j.amount_buy);
        }
      } else if (OUT.includes(op) && from) {
        j.amount_buy = round(sell / coef(from));
        if (live) change(from, -sell, -j.amount_buy);
      } else if (KASA.includes(op) && from) {
        j._stockSell = (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        j.amount_buy = round(j._stockSell / coef(from));
        if (live) change(from, -j._stockSell, -j.amount_buy);
      }
    });

  outletCoefNow = {};
  (allOutlets || []).forEach(o => { outletCoefNow[o.name] = coef(o.name); });
}

function getCoef(ttName) {
  return outletCoefNow[ttName] || 1.4;
}
