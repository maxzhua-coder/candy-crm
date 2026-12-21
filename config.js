const SUPABASE_URL = "https://" + "ankebhtycohxatxtcsgm" + ".supabase.co";
const SUPABASE_KEY = "sb_publishable_SfCCI_o55Uz4d6Qmfth6mA_JUgw2Ba6";

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let curUser = null, outlets = [], allOutlets = [], outletPrices = [], sellers = [], allSellers = [], suppliers = [], users = [], allUsers = [], rates = [], journal = [];
let hasLoadedJournalOnce = false;
let lastKnownMaxJournalId = 0;
let newlyAddedJournalIds = new Set();
let startBalanceDirty = false;

function fmtDate(d) {
  if (!d) return "—";
  const p = d.split("-");
  return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : d;
}

function getStartBalanceConfig() {
  try {
    const raw = localStorage.getItem("candy_start_balance_v1");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch (e) {}
  return {
    startDate: "",
    outlets: {},
    wallets: {},
    suppliers: {},
    monthlyExpenses: {}
  };
}

function saveStartBalanceConfig(cfg) {
  try {
    localStorage.setItem("candy_start_balance_v1", JSON.stringify(cfg));
  } catch (e) {}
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

  if (startDateStr && /^\d{4}-\d{2}-\d{2}$/.test(startDateStr) && opDate <= startDateStr) {
    const parts = startDateStr.split("-");
    const nextDate = new Date(+parts[0], +parts[1] - 1, +parts[2] + 1);
    const pad = (n) => String(n).padStart(2, "0");
    const minAllowedStr = `${pad(nextDate.getDate())}.${pad(nextDate.getMonth() + 1)}.${nextDate.getFullYear()}`;
    if (typeof showAlertModal === "function") {
      showAlertModal(`Неможливо внести запис раніше дати старту обліку (${minAllowedStr})!`, "Заборонена дата");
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

function getMonthlyExpenseCatsList() {
  const sourceList = (typeof fullExpensesCache !== "undefined" && Array.isArray(fullExpensesCache) && fullExpensesCache.length > 0)
    ? fullExpensesCache
    : ((typeof expenseCategories !== "undefined" && Array.isArray(expenseCategories)) ? expenseCategories : []);

  return sourceList
    .filter(c => c && c.is_active !== false && (c.calc_mode === "avg3" || c.calc_mode === "last1"))
    .slice()
    .sort((a, b) => (a.group_name || "Інші витрати").localeCompare(b.group_name || "Інші витрати", "uk") || (a.name || "").localeCompare(b.name || "", "uk"));
}

function renderStartBalanceTab() {
  if (!curUser || curUser.role !== "admin") {
    return `<p style="color:#dc2626; font-weight:600;">Доступ дозволено лише адміністратору!</p>`;
  }

  const cfg = getStartBalanceConfig();
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const activeOutletsList = (outlets || []).slice().sort((a, b) => a.id - b.id);

  const outletRows = (allOutlets || []).map(o => {
    const cur = (cfg.outlets && cfg.outlets[o.name]) || { buy: 0, sell: 0 };
    return `
      <tr>
        <td style="font-weight:600;">${o.name}</td>
        <td style="padding:4px;"><input class="num-only sb-inp sb-tt-buy" data-tt="${escAttr(o.name)}" oninput="startBalanceDirty=true" value="${fmtEditNum(cur.buy)}"></td>
        <td style="padding:4px;"><input class="num-only sb-inp sb-tt-sell" data-tt="${escAttr(o.name)}" oninput="startBalanceDirty=true" value="${fmtEditNum(cur.sell)}"></td>
      </tr>`;
  }).join("");

  const walletRows = (allUsers || []).map(u => {
    const val = (cfg.wallets && cfg.wallets[u.display_name]) || 0;
    return `
      <tr>
        <td style="font-weight:600;">${u.display_name}</td>
        <td style="padding:4px;"><input class="num-only sb-inp sb-wallet" data-user="${escAttr(u.display_name)}" oninput="startBalanceDirty=true" value="${fmtEditNum(val)}"></td>
      </tr>`;
  }).join("");

  const supRows = (suppliers || []).map(s => {
    const val = (cfg.suppliers && cfg.suppliers[s.name]) || 0;
    return `
      <tr>
        <td style="font-weight:600;">${s.name}</td>
        <td style="padding:4px;"><input class="num-only sb-inp sb-sup" data-sup="${escAttr(s.name)}" data-allow-negative="1" oninput="startBalanceDirty=true" value="${fmtEditNum(val)}"></td>
      </tr>`;
  }).join("");

  const monthlyCats = getMonthlyExpenseCatsList();

  let expSectionHtml = "";
  if (monthlyCats.length === 0) {
    expSectionHtml = `
      <div class="sb-section-box" style="margin-bottom:14px;">
        <h4 class="sb-section-title">4. Щомісячні витрати на старті обліку (грн/міс)</h4>
        <p style="font-size:12.5px; color:#64748b; margin:0;"><i>Щомісячних статей витрат у довіднику ще не позначено.</i></p>
      </div>`;
  } else {
    const outletColsTh = activeOutletsList.map(o => `<th style="min-width:110px;">${o.name}</th>`).join("");
    const expRowsHtml = monthlyCats.map(cat => {
      const cleanName = (cat.name || "").trim();
      const modeBadge = cat.calc_mode === "last1"
        ? `<span style="display:inline-block; font-size:11px; background:#e0e7ff; color:#1e40af; padding:1px 5px; border-radius:4px; margin-left:4px;">Ост. міс.</span>`
        : `<span style="display:inline-block; font-size:11px; background:#fef3c7; color:#92400e; padding:1px 5px; border-radius:4px; margin-left:4px;">Сер. 3 міс.</span>`;

      const outletCells = activeOutletsList.map(o => {
        const key = `${cleanName}__${o.name}`;
        const val = (cfg.monthlyExpenses && cfg.monthlyExpenses[key]) || 0;
        return `<td style="padding:4px;"><input class="num-only sb-inp sb-mexp" data-key="${escAttr(key)}" oninput="startBalanceDirty=true" value="${fmtEditNum(val)}"></td>`;
      }).join("");

      const genKey = `${cleanName}__Загальні`;
      const genVal = (cfg.monthlyExpenses && cfg.monthlyExpenses[genKey]) || 0;
      const genCell = `<td style="padding:4px; background:#fefce8;"><input class="num-only sb-inp sb-mexp" data-key="${escAttr(genKey)}" oninput="startBalanceDirty=true" value="${fmtEditNum(genVal)}"></td>`;

      return `
        <tr>
          <td class="sb-mexp-sticky"><b>${cleanName}</b>${modeBadge}</td>
          ${outletCells}
          ${genCell}
        </tr>`;
    }).join("");

    expSectionHtml = `
      <div class="sb-section-box" style="margin-bottom:14px;">
        <h4 class="sb-section-title">4. Щомісячні витрати на старті обліку (грн/міс)</h4>
        <p style="font-size:12.5px; color:#475569; margin:0 0 10px 0;">
          Вкажіть орієнтовну місячну суму до старту обліку для кожної точки (або в колонку «Загальні», якщо витрата ділиться порівну на всі точки). У звіті «По днях» ці суми плавно заміняться реальними проведеними витратами з ЖО.
        </p>
        <div class="sb-mexp-wrap">
          <table class="sb-mexp-table">
            <thead>
              <tr>
                <th class="sb-mexp-sticky">Стаття витрат</th>
                ${outletColsTh}
                <th style="min-width:115px; background:#fef9c3; color:#854d0e;">Загальні</th>
              </tr>
            </thead>
            <tbody>
              ${expRowsHtml}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  return `
    <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px; margin-bottom:14px; border-bottom:1px solid #e2e8f0; padding-bottom:10px;">
      <div>
        <h3 style="margin:0; font-size:17px; color:#1e293b;">🔒 Старт обліку (Початкові залишки)</h3>
        <div style="font-size:12.5px; color:#64748b; margin-top:2px;">Базова точка відліку залишків товару, грошей, боргів та щомісячних витрат</div>
      </div>
      ${isMob ? `<button type="button" class="btn btn-gray" style="padding:6px 10px; font-size:12.5px;" onclick="showSetTab('stUsers')">← До списку довідників</button>` : ""}
    </div>

    <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; margin-bottom:14px; background:#eff6ff; padding:12px; border-radius:8px; border:1px solid #bfdbfe;">
      <div>
        <label for="sbStartDate" style="margin:0; font-weight:700; color:#1e3a8a; font-size:14px;">Дата початку обліку в додатку (на кінець дня):</label>
        <div style="font-size:12px; color:#3b82f6; margin-top:2px;">Операції в ЖО дозволяється вносити починаючи з наступного дня після цієї дати</div>
      </div>
      <div style="width:175px;">
        <input id="sbStartDate" type="date" onchange="startBalanceDirty=true" style="width:100%; box-sizing:border-box; padding:7px 9px; border:1px solid #93c5fd; border-radius:6px; font-size:14px; font-weight:600;" value="${cfg.startDate || ""}">
      </div>
    </div>

    <div class="sb-page-grid">
      <div class="sb-section-box">
        <h4 class="sb-section-title">1. Залишки товару на точках (грн)</h4>
        <table class="sb-table">
          <thead>
            <tr>
              <th>Точка</th>
              <th style="width:115px; text-align:right;">Закупівля</th>
              <th style="width:115px; text-align:right;">Прод. ціни</th>
            </tr>
          </thead>
          <tbody>
            ${outletRows || `<tr><td colspan="3" style="color:#64748b;">Немає точок</td></tr>`}
          </tbody>
        </table>
      </div>

      <div class="sb-section-box">
        <h4 class="sb-section-title">2. Гроші в гаманцях партнерів (грн)</h4>
        <table class="sb-table">
          <thead>
            <tr>
              <th>Користувач</th>
              <th style="width:130px; text-align:right;">Залишок, грн</th>
            </tr>
          </thead>
          <tbody>
            ${walletRows || `<tr><td colspan="2" style="color:#64748b;">Немає користувачів</td></tr>`}
          </tbody>
        </table>
      </div>

      <div class="sb-section-box">
        <h4 class="sb-section-title">3. Сальдо постачальників (+ борг / − аванс)</h4>
        <table class="sb-table">
          <thead>
            <tr>
              <th>Постачальник</th>
              <th style="width:130px; text-align:right;">Сальдо, грн</th>
            </tr>
          </thead>
          <tbody>
            ${supRows || `<tr><td colspan="2" style="color:#64748b;">Немає постачальників</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>

    ${expSectionHtml}

    <div style="display:flex; flex-wrap:wrap; gap:10px; align-items:center; justify-content:flex-start; padding-top:4px;">
      <button type="button" class="btn btn-green" style="padding:10px 18px; font-size:14px;" onclick="saveStartBalanceFromPage(false)">Зберегти старт обліку</button>
    </div>
  `;
}

function saveStartBalanceFromPage(silent) {
  if (!curUser || curUser.role !== "admin") {
    if (!silent && typeof showAlertModal === "function") {
      showAlertModal("Доступ дозволено лише адміністратору!", "Немає доступу");
    }
    return;
  }

  const dateInp = document.getElementById("sbStartDate");
  if (!dateInp) return;

  const newCfg = {
    startDate: dateInp.value || "",
    outlets: {},
    wallets: {},
    suppliers: {},
    monthlyExpenses: {}
  };

  document.querySelectorAll(".sb-tt-buy").forEach(inp => {
    const tt = inp.dataset.tt;
    if (!newCfg.outlets[tt]) newCfg.outlets[tt] = { buy: 0, sell: 0 };
    newCfg.outlets[tt].buy = parseNum(inp.value);
  });
  document.querySelectorAll(".sb-tt-sell").forEach(inp => {
    const tt = inp.dataset.tt;
    if (!newCfg.outlets[tt]) newCfg.outlets[tt] = { buy: 0, sell: 0 };
    newCfg.outlets[tt].sell = parseNum(inp.value);
  });
  document.querySelectorAll(".sb-wallet").forEach(inp => {
    newCfg.wallets[inp.dataset.user] = parseNum(inp.value);
  });
  document.querySelectorAll(".sb-sup").forEach(inp => {
    newCfg.suppliers[inp.dataset.sup] = parseNum(inp.value);
  });
  document.querySelectorAll(".sb-mexp").forEach(inp => {
    newCfg.monthlyExpenses[inp.dataset.key] = parseNum(inp.value);
  });

  saveStartBalanceConfig(newCfg);
  startBalanceDirty = false;

  if (typeof renderDashboard === "function") renderDashboard();
  if (typeof renderCalc === "function") renderCalc();

  if (!silent && typeof showAlertModal === "function") {
    showAlertModal("Початкові залишки та налаштування старту обліку збережено", "Збережено");
  }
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
  window.location.replace(baseUrl + "?upd=" + Date.now());
}

async function loadAll() {
  const [r1, r2, r3, r4, r5, r6, r7, r8] = await Promise.all([
    db.from("outlets").select("*").order("id"),
    db.from("outlet_prices").select("*").order("effective_date", { ascending: false }).order("id", { ascending: false }),
    db.from("sellers").select("*").order("id"),
    db.from("suppliers").select("*").eq("is_active", true).order("id"),
    db.from("users").select("*").order("id"),
    db.from("salary_rates").select("*").order("effective_date", { ascending: false }).order("id", { ascending: false }),
    db.from("journal").select("*").order("op_date", { ascending: false }).order("id", { ascending: false }),
    db.from("expense_categories").select("*").order("id")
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
  journal = r7.data || [];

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
  const d = onDate || new Date().toISOString().slice(0, 10);
  const found = outletPrices.find(p => p.outlet_id === tt.id && p.effective_date <= d);
  return found ? +found.price : (+tt.base_price || 0);
}

function getCoef(ttName) {
  const posted = journal.filter(j => j.status === "posted");
  const sb = getStartBalanceConfig();
  const startTt = (sb && sb.outlets && sb.outlets[ttName]) ? sb.outlets[ttName] : { sell: 0, buy: 0 };
  let s = +startTt.sell || 0, b = +startTt.buy || 0;
  posted.forEach(j => {
    if (j.outlet_to === ttName && ["Закупівля", "Закупівля (кг)", "Закупівля (грн)", "Стартовий залишок товару"].includes(j.op_type)) { s += +j.amount_sell; b += +j.amount_buy; }
    if (j.outlet_to === ttName && ["Переміщення", "Переміщення (грн)"].includes(j.op_type)) { s += (+j.amount_sell_to || +j.amount_sell); b += +j.amount_buy; }
  });
  return b > 0 ? (s / b) : 1.4;
}
