const SUPABASE_URL = "https://" + "ankebhtycohxatxtcsgm" + ".supabase.co";
const SUPABASE_KEY = "sb_publishable_SfCCI_o55Uz4d6Qmfth6mA_JUgw2Ba6";

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let curUser = null, outlets = [], allOutlets = [], outletPrices = [], sellers = [], allSellers = [], suppliers = [], users = [], allUsers = [], rates = [], journal = [];
let pendingJoHighlightOp = null;

function fmtDate(d) {
  if (!d) return "—";
  const p = d.split("-");
  return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : d;
}

function getAppStartBalanceConfig() {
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

function saveAppStartBalanceConfig(cfg) {
  localStorage.setItem("candy_start_balance_v1", JSON.stringify(cfg));
}

function validateOpDateRules(opDate, onProceed) {
  if (!opDate) {
    if (typeof showAlertModal === "function") showAlertModal("Вкажіть дату операції!");
    return;
  }

  const startCfg = getAppStartBalanceConfig();
  const sDate = (startCfg && typeof startCfg.startDate === "string") ? startCfg.startDate.trim() : "";

  if (sDate && /^\d{4}-\d{2}-\d{2}$/.test(sDate) && opDate <= sDate) {
    const parts = sDate.split("-");
    const nextD = new Date(+parts[0], +parts[1] - 1, +parts[2] + 1);
    const minIso = `${nextD.getFullYear()}-${String(nextD.getMonth() + 1).padStart(2, "0")}-${String(nextD.getDate()).padStart(2, "0")}`;
    if (typeof showAlertModal === "function") {
      showAlertModal(`Неможливо внести запис раніше дати старту обліку (${fmtDate(minIso)})!`, "Заборонена дата");
    }
    return;
  }

  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  if (opDate > todayIso) {
    if (typeof openConfirmModal === "function") {
      openConfirmModal({
        title: "Дата у майбутньому",
        message: "Обрана дата, яка ще не настала. Ви впевнені, що потрібно внести запис?",
        okText: "Так, внести",
        cancelText: "Відміна",
        danger: false,
        onConfirm: async () => {
          if (typeof onProceed === "function") await onProceed();
        }
      });
    } else if (typeof onProceed === "function") {
      onProceed();
    }
    return;
  }

  if (typeof onProceed === "function") {
    onProceed();
  }
}

async function forceAppUpdate() {
  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        await reg.update().catch(() => {});
      }
    }
  } catch (e) {}

  const url = new URL(window.location.href);
  url.searchParams.set("_upd", Date.now());
  window.location.replace(url.toString());
}

function getLatestJournalDate() {
  let maxD = "";
  (journal || []).forEach(j => {
    if (j.op_date && j.op_date > maxD) maxD = j.op_date;
  });
  return maxD;
}

function markNewJoEntryAndRedirect(opInfo) {
  pendingJoHighlightOp = opInfo || { ts: Date.now() };
  const tabJournalEl = document.getElementById("tabJournal");
  const isJournalActive = tabJournalEl && !tabJournalEl.classList.contains("hidden");
  if (!isJournalActive) {
    const joBtn = document.getElementById("btnTabJournal") || document.getElementById("btnNavJo");
    if (typeof showTab === "function") {
      showTab("tabJournal", joBtn || null);
    }
  }
}

function renderAll() {
  if (typeof renderDashboard === "function") renderDashboard();
  if (typeof renderJournal === "function") renderJournal();
  if (typeof renderDailyReport === "function") renderDailyReport();
  if (typeof renderDebts === "function") renderDebts();
  if (typeof renderSalary === "function") renderSalary();
  if (typeof renderSettings === "function") renderSettings();
  if (typeof updateExpensesAlertBadges === "function") updateExpensesAlertBadges();
  if (typeof updateDraftAlertsUI === "function") updateDraftAlertsUI();
}

async function loadAll() {
  const prevMaxId = (journal || []).reduce((m, r) => Math.max(m, +r.id || 0), 0);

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

  const newMaxId = journal.reduce((m, r) => Math.max(m, +r.id || 0), 0);
  if (prevMaxId > 0 && newMaxId > prevMaxId && typeof editingJournalId !== "undefined" && !editingJournalId) {
    window.__lastInsertedJournalId = newMaxId;
    window._joHighlightId = newMaxId;
    markNewJoEntryAndRedirect({ id: newMaxId });
  } else if (pendingJoHighlightOp) {
    pendingJoHighlightOp = null;
  }

  if (typeof fullExpensesCache !== "undefined") {
    fullExpensesCache = r8.data || [];
    expenseCategories = fullExpensesCache
      .filter(c => c.is_active !== false)
      .sort((a, b) => (a.group_name || "Інші витрати").localeCompare(b.group_name || "Інші витрати", "uk") || a.name.localeCompare(b.name, "uk"));
  }
  renderAll();
}

function getOutletPrice(ttName, onDate) {
  const tt = allOutlets.find(o => o.name === ttName);
  if (!tt) return 0;
  const d = onDate || new Date().toISOString().slice(0, 10);
  const found = outletPrices.find(p => p.outlet_id === tt.id && p.effective_date <= d);
  return found ? +found.price : (+tt.base_price || 0);
}

function getCoef(ttName) {
  const startCfg = getAppStartBalanceConfig();
  const stOutlet = (startCfg.outlets && startCfg.outlets[ttName]) ? startCfg.outlets[ttName] : null;
  let s = stOutlet ? (+stOutlet.sell || 0) : 0;
  let b = stOutlet ? (+stOutlet.buy || 0) : 0;

  const posted = journal.filter(j => j.status === "posted");
  posted.forEach(j => {
    if (j.outlet_to === ttName && ["Закупівля", "Закупівля (кг)", "Закупівля (грн)", "Стартовий залишок товару"].includes(j.op_type)) {
      s += +j.amount_sell;
      b += +j.amount_buy;
    }
    if (j.outlet_to === ttName && (j.op_type === "Переміщення" || j.op_type === "Переміщення (грн)")) {
      s += (+j.amount_sell_to || +j.amount_sell);
      b += +j.amount_buy;
    }
  });
  return b > 0 ? (s / b) : 1.4;
}

function openStartBalanceModal() {
  if (!curUser || curUser.role !== "admin") return;
  const cfg = getAppStartBalanceConfig();
  const defStartDate = cfg.startDate || new Date().toISOString().slice(0, 10);

  const outletRows = (allOutlets || []).filter(o => o.is_active).map(o => {
    const st = (cfg.outlets && cfg.outlets[o.name]) ? cfg.outlets[o.name] : { buy: "", sell: "" };
    const buyVal = st.buy ? String(st.buy).replace(".", ",") : "";
    const sellVal = st.sell ? String(st.sell).replace(".", ",") : "";
    return `
      <tr>
        <td style="padding:6px 8px; border:1px solid #cbd5e1; font-weight:600;">${o.name}</td>
        <td style="padding:4px; border:1px solid #cbd5e1;"><input class="num-only sb-tt-buy" data-tt="${o.name.replace(/"/g, '&quot;')}" value="${buyVal}" style="width:100%; margin:0; padding:5px;"></td>
        <td style="padding:4px; border:1px solid #cbd5e1;"><input class="num-only sb-tt-sell" data-tt="${o.name.replace(/"/g, '&quot;')}" value="${sellVal}" style="width:100%; margin:0; padding:5px;"></td>
      </tr>`;
  }).join("");

  const walletRows = (allUsers || []).filter(u => u.is_active).map(u => {
    const wVal = (cfg.wallets && cfg.wallets[u.display_name] !== undefined && cfg.wallets[u.display_name] !== "")
      ? String(cfg.wallets[u.display_name]).replace(".", ",")
      : "";
    return `
      <tr>
        <td style="padding:6px 8px; border:1px solid #cbd5e1; font-weight:600;">${u.display_name}</td>
        <td style="padding:4px; border:1px solid #cbd5e1;"><input class="num-only sb-wallet" data-user="${u.display_name.replace(/"/g, '&quot;')}" value="${wVal}" style="width:100%; margin:0; padding:5px;"></td>
      </tr>`;
  }).join("");

  const supRows = (suppliers || []).map(s => {
    const sVal = (cfg.suppliers && cfg.suppliers[s.name] !== undefined && cfg.suppliers[s.name] !== "")
      ? String(cfg.suppliers[s.name]).replace(".", ",")
      : "";
    return `
      <tr>
        <td style="padding:6px 8px; border:1px solid #cbd5e1; font-weight:600;">${s.name}</td>
        <td style="padding:4px; border:1px solid #cbd5e1;"><input class="num-only sb-sup" data-allow-negative="1" data-sup="${s.name.replace(/"/g, '&quot;')}" value="${sVal}" style="width:100%; margin:0; padding:5px;"></td>
      </tr>`;
  }).join("");

  const activeCats = (typeof fullExpensesCache !== "undefined" && Array.isArray(fullExpensesCache))
    ? fullExpensesCache.filter(c => c.is_active !== false)
    : [];
  const monthlyCats = activeCats.filter(c => c.calc_mode === "monthly_avg3" || c.calc_mode === "monthly_last" || c.calc_mode === "avg3" || c.calc_mode === "last1");

  let expSectionHtml = "";
  if (monthlyCats.length > 0) {
    const targets = ["Загальні", ...(allOutlets || []).filter(o => o.is_active).map(o => o.name)];
    const expRows = monthlyCats.map(c => {
      const savedObj = (cfg.monthlyExpenses && cfg.monthlyExpenses[c.name]) ? cfg.monthlyExpenses[c.name] : {};
      const inputsHtml = targets.map(t => {
        const v = (savedObj[t] !== undefined && savedObj[t] !== "") ? String(savedObj[t]).replace(".", ",") : "";
        return `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:4px;">
            <span style="font-size:12px; color:#475569;">${t}:</span>
            <input class="num-only sb-mexp" data-cat="${c.name.replace(/"/g, '&quot;')}" data-target="${t.replace(/"/g, '&quot;')}" value="${v}" style="width:95px; margin:0; padding:4px 6px; font-size:13px;">
          </div>`;
      }).join("");
      return `
        <tr>
          <td style="padding:6px 8px; border:1px solid #cbd5e1; font-weight:600; vertical-align:top;">${c.name}</td>
          <td style="padding:6px 8px; border:1px solid #cbd5e1;">${inputsHtml}</td>
        </tr>`;
    }).join("");

    expSectionHtml = `
      <div style="margin-top:14px;">
        <div style="font-weight:700; font-size:14px; color:#1e293b; margin-bottom:6px;">4. Середні щомісячні витрати до старту (грн/міс)</div>
        <table style="width:100%; border-collapse:collapse; font-size:13px;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="padding:6px 8px; border:1px solid #cbd5e1;">Стаття</th>
              <th style="padding:6px 8px; border:1px solid #cbd5e1;">Сума в місяць по точках</th>
            </tr>
          </thead>
          <tbody>${expRows}</tbody>
        </table>
      </div>`;
  }

  openAppModal({
    title: "🔒 Старт обліку (Початкові залишки)",
    maxWidth: "560px",
    bodyHtml: `
      <div class="form-group" style="background:#eff6ff; padding:10px; border-radius:8px; border:1px solid #bfdbfe;">
        <label style="font-weight:700; color:#1e3a8a;">Дата фіксації залишків (кінець дня)</label>
        <input id="sbStartDate" type="date" value="${defStartDate}" style="margin-top:4px;">
        <div style="font-size:12px; color:#475569; margin-top:4px;">Операції в ЖО можна буде вносити починаючи з наступного дня після цієї дати.</div>
      </div>

      <div style="margin-top:12px;">
        <div style="font-weight:700; font-size:14px; color:#1e293b; margin-bottom:6px;">1. Залишки товару на торгових точках (грн)</div>
        <table style="width:100%; border-collapse:collapse; font-size:13px;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="padding:6px 8px; border:1px solid #cbd5e1;">Точка</th>
              <th style="padding:6px 8px; border:1px solid #cbd5e1;">У закупці</th>
              <th style="padding:6px 8px; border:1px solid #cbd5e1;">У прод. цінах</th>
            </tr>
          </thead>
          <tbody>${outletRows}</tbody>
        </table>
      </div>

      <div style="margin-top:14px;">
        <div style="font-weight:700; font-size:14px; color:#1e293b; margin-bottom:6px;">2. Готівка на руках у користувачів (грн)</div>
        <table style="width:100%; border-collapse:collapse; font-size:13px;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="padding:6px 8px; border:1px solid #cbd5e1;">Користувач</th>
              <th style="padding:6px 8px; border:1px solid #cbd5e1;">Сума в гаманці</th>
            </tr>
          </thead>
          <tbody>${walletRows}</tbody>
        </table>
      </div>

      <div style="margin-top:14px;">
        <div style="font-weight:700; font-size:14px; color:#1e293b; margin-bottom:6px;">3. Сальдо з постачальниками (+ наш борг / − наш аванс)</div>
        <table style="width:100%; border-collapse:collapse; font-size:13px;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="padding:6px 8px; border:1px solid #cbd5e1;">Постачальник</th>
              <th style="padding:6px 8px; border:1px solid #cbd5e1;">Сума (грн)</th>
            </tr>
          </thead>
          <tbody>${supRows}</tbody>
        </table>
      </div>

      ${expSectionHtml}
    `,
    buttons: [
      {
        text: "Зберегти старт",
        type: "green",
        primary: true,
        onClick: () => {
          const sDate = document.getElementById("sbStartDate").value;
          const nextCfg = {
            startDate: sDate || "",
            outlets: {},
            wallets: {},
            suppliers: {},
            monthlyExpenses: {}
          };

          document.querySelectorAll(".sb-tt-buy").forEach(inp => {
            const tt = inp.dataset.tt;
            if (!nextCfg.outlets[tt]) nextCfg.outlets[tt] = { buy: 0, sell: 0 };
            nextCfg.outlets[tt].buy = parseNum(inp.value);
          });
          document.querySelectorAll(".sb-tt-sell").forEach(inp => {
            const tt = inp.dataset.tt;
            if (!nextCfg.outlets[tt]) nextCfg.outlets[tt] = { buy: 0, sell: 0 };
            nextCfg.outlets[tt].sell = parseNum(inp.value);
          });
          document.querySelectorAll(".sb-wallet").forEach(inp => {
            nextCfg.wallets[inp.dataset.user] = parseNum(inp.value);
          });
          document.querySelectorAll(".sb-sup").forEach(inp => {
            nextCfg.suppliers[inp.dataset.sup] = parseNum(inp.value);
          });
          document.querySelectorAll(".sb-mexp").forEach(inp => {
            const cat = inp.dataset.cat;
            const trg = inp.dataset.target;
            if (!nextCfg.monthlyExpenses[cat]) nextCfg.monthlyExpenses[cat] = {};
            nextCfg.monthlyExpenses[cat][trg] = parseNum(inp.value);
          });

          saveAppStartBalanceConfig(nextCfg);
          closeAppModal();
          renderAll();
        }
      },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ]
  });
}
