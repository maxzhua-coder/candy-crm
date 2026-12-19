const SUPABASE_URL = "https://" + "ankebhtycohxatxtcsgm" + ".supabase.co";
const SUPABASE_KEY = "sb_publishable_SfCCI_o55Uz4d6Qmfth6mA_JUgw2Ba6";

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let curUser = null, outlets = [], allOutlets = [], outletPrices = [], sellers = [], allSellers = [], suppliers = [], users = [], allUsers = [], rates = [], journal = [];
let hasLoadedJournalOnce = false;
let lastKnownMaxJournalId = 0;
let newlyAddedJournalIds = new Set();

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

function openStartBalanceModal() {
  if (!curUser || curUser.role !== "admin") {
    showAlertModal("Доступ дозволено лише адміністратору!", "Немає доступу");
    return;
  }

  const cfg = getStartBalanceConfig();
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const inpStyle = "width:100%; box-sizing:border-box; padding:6px 8px; margin:0;";

  const outletRows = (allOutlets || []).map(o => {
    const cur = (cfg.outlets && cfg.outlets[o.name]) || { buy: 0, sell: 0 };
    return `
      <tr>
        <td style="padding:6px; border:1px solid #cbd5e1; font-weight:600;">${o.name}</td>
        <td style="padding:4px; border:1px solid #cbd5e1;"><input class="num-only sb-tt-buy" data-tt="${escAttr(o.name)}" style="${inpStyle}" value="${fmtEditNum(cur.buy)}"></td>
        <td style="padding:4px; border:1px solid #cbd5e1;"><input class="num-only sb-tt-sell" data-tt="${escAttr(o.name)}" style="${inpStyle}" value="${fmtEditNum(cur.sell)}"></td>
      </tr>`;
  }).join("");

  const walletRows = (allUsers || []).map(u => {
    const val = (cfg.wallets && cfg.wallets[u.display_name]) || 0;
    return `
      <tr>
        <td style="padding:6px; border:1px solid #cbd5e1; font-weight:600;">${u.display_name}</td>
        <td style="padding:4px; border:1px solid #cbd5e1;"><input class="num-only sb-wallet" data-user="${escAttr(u.display_name)}" style="${inpStyle}" value="${fmtEditNum(val)}"></td>
      </tr>`;
  }).join("");

  const supRows = (suppliers || []).map(s => {
    const val = (cfg.suppliers && cfg.suppliers[s.name]) || 0;
    return `
      <tr>
        <td style="padding:6px; border:1px solid #cbd5e1; font-weight:600;">${s.name}</td>
        <td style="padding:4px; border:1px solid #cbd5e1;"><input class="num-only sb-sup" data-sup="${escAttr(s.name)}" data-allow-negative="1" style="${inpStyle}" value="${fmtEditNum(val)}"></td>
      </tr>`;
  }).join("");

  const monthlyCats = (typeof fullExpensesCache !== "undefined" && Array.isArray(fullExpensesCache))
    ? fullExpensesCache.filter(c => c.is_active !== false && (c.calc_mode === "avg3" || c.calc_mode === "last1"))
    : [];

  const targetsList = ["Загальні", ...(outlets || []).map(o => o.name)];
  let expRows = "";
  monthlyCats.forEach(cat => {
    targetsList.forEach(trg => {
      const key = `${cat.name}__${trg}`;
      const val = (cfg.monthlyExpenses && cfg.monthlyExpenses[key]) || 0;
      expRows += `
        <tr>
          <td style="padding:6px; border:1px solid #cbd5e1;"><b>${cat.name}</b> <span style="font-size:12px; color:#64748b;">(${trg})</span></td>
          <td style="padding:4px; border:1px solid #cbd5e1;"><input class="num-only sb-mexp" data-key="${escAttr(key)}" style="${inpStyle}" value="${fmtEditNum(val)}"></td>
        </tr>`;
    });
  });

  const expSectionHtml = monthlyCats.length > 0
    ? `<h4 style="margin:14px 0 6px 0; color:#1e293b;">4. Середні щомісячні витрати до старту (грн/міс)</h4>
       <p style="font-size:12px; color:#64748b; margin:0 0 8px 0;">Заповніть для статей, позначених у довіднику як щомісячні. Вони плавно заміняться реальними витратами з ЖО за 3 місяці.</p>
       <table style="width:100%; border-collapse:collapse; margin-bottom:10px;">
         <tr style="background:#f1f5f9;"><th style="padding:6px; border:1px solid #cbd5e1; text-align:left;">Стаття (Точка)</th><th style="padding:6px; border:1px solid #cbd5e1; width:130px;">Сума/міс</th></tr>
         ${expRows}
       </table>`
    : `<p style="font-size:12px; color:#64748b; margin-top:12px;"><i>Щомісячних статей витрат у довіднику ще не позначено.</i></p>`;

  openAppModal({
    title: "Старт обліку (Початкові залишки)",
    maxWidth: isMob ? "440px" : "580px",
    bodyHtml: `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:12px; background:#eff6ff; padding:10px; border-radius:8px; border:1px solid #bfdbfe;">
        <label style="margin:0; font-weight:700; color:#1e3a8a;">Дата старту (на кінець дня):</label>
        <div style="width:165px;"><input id="sbStartDate" type="date" style="${inpStyle}" value="${cfg.startDate || ""}"></div>
      </div>

      <h4 style="margin:10px 0 6px 0; color:#1e293b;">1. Залишки товару на точках (грн)</h4>
      <table style="width:100%; border-collapse:collapse; margin-bottom:10px;">
        <tr style="background:#f1f5f9;">
          <th style="padding:6px; border:1px solid #cbd5e1; text-align:left;">Точка</th>
          <th style="padding:6px; border:1px solid #cbd5e1; width:125px;">Закупівля</th>
          <th style="padding:6px; border:1px solid #cbd5e1; width:125px;">Прод. ціни</th>
        </tr>
        ${outletRows}
      </table>

      <h4 style="margin:12px 0 6px 0; color:#1e293b;">2. Гроші в гаманцях партнерів (грн)</h4>
      <table style="width:100%; border-collapse:collapse; margin-bottom:10px;">
        <tr style="background:#f1f5f9;">
          <th style="padding:6px; border:1px solid #cbd5e1; text-align:left;">Користувач</th>
          <th style="padding:6px; border:1px solid #cbd5e1; width:140px;">Залишок, грн</th>
        </tr>
        ${walletRows}
      </table>

      <h4 style="margin:12px 0 6px 0; color:#1e293b;">3. Сальдо постачальників (+ борг / − аванс)</h4>
      <table style="width:100%; border-collapse:collapse; margin-bottom:10px;">
        <tr style="background:#f1f5f9;">
          <th style="padding:6px; border:1px solid #cbd5e1; text-align:left;">Постачальник</th>
          <th style="padding:6px; border:1px solid #cbd5e1; width:140px;">Сальдо, грн</th>
        </tr>
        ${supRows}
      </table>

      ${expSectionHtml}
    `,
    buttons: [
      {
        text: "Зберегти старт",
        type: "green",
        primary: true,
        onClick: () => {
          const newCfg = {
            startDate: document.getElementById("sbStartDate").value || "",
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
          closeAppModal();
          renderDashboard();
          renderCalc();
        }
      },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ]
  });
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
