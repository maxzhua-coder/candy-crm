const SUPABASE_URL = "https://" + "ankebhtycohxatxtcsgm" + ".supabase.co";
const SUPABASE_KEY = "sb_publishable_SfCCI_o55Uz4d6Qmfth6mA_JUgw2Ba6";

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let curUser = null, outlets = [], allOutlets = [], outletPrices = [], sellers = [], allSellers = [], suppliers = [], users = [], allUsers = [], rates = [], journal = [];

function fmtDate(d) {
  if (!d) return "—";
  const p = d.split("-");
  return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : d;
}

function getStartAccountingConfig() {
  const rec = (journal || []).find(j => j.op_type === "SYS_START_CONFIG" && j.status !== "deleted");
  if (!rec || !rec.comment) return null;
  try {
    return JSON.parse(rec.comment);
  } catch (e) {
    return null;
  }
}

async function saveStartAccountingConfig(cfgObj) {
  const payload = {
    op_date: cfgObj.startDate || new Date().toISOString().slice(0, 10),
    status: "sys",
    op_type: "SYS_START_CONFIG",
    comment: JSON.stringify(cfgObj)
  };
  const existing = (journal || []).find(j => j.op_type === "SYS_START_CONFIG");
  if (existing) {
    return await db.from("journal").update(payload).eq("id", existing.id);
  } else {
    return await db.from("journal").insert(payload);
  }
}

function validateOpDateRules(opDateIso) {
  if (!opDateIso) {
    showAlertModal("Вкажіть дату операції!");
    return Promise.resolve(false);
  }
  const cfg = getStartAccountingConfig();
  if (cfg && cfg.startDate && opDateIso <= cfg.startDate) {
    const parts = cfg.startDate.split("-");
    const nextD = new Date(Date.UTC(+parts[0], +parts[1] - 1, +parts[2] + 1));
    const minIso = nextD.toISOString().slice(0, 10);
    showAlertModal(`Неможливо внести запис раніше дати старту обліку (${fmtDate(minIso)}).`, "Заборона дати");
    return Promise.resolve(false);
  }
  const todayIso = new Date().toISOString().slice(0, 10);
  if (opDateIso > todayIso) {
    return new Promise(resolve => {
      openConfirmModal({
        title: "Дата ще не настала",
        message: "Обрана дата, яка ще не настала. Ви впевнені, що потрібно внести запис?",
        okText: "Так, внести",
        cancelText: "Відміна",
        danger: false,
        onConfirm: () => resolve(true),
        onCancel: () => resolve(false)
      });
    });
  }
  return Promise.resolve(true);
}

function openStartBalanceModal() {
  if (!curUser || curUser.role !== "admin") return;
  const cfg = getStartAccountingConfig() || {
    startDate: new Date().toISOString().slice(0, 10),
    outlets: {},
    wallets: {},
    suppliers: {},
    expenses: {}
  };

  const monthlyCats = (expenseCategories || []).filter(c => {
    const mode = getExpenseCalcMode(c);
    return mode === "avg3" || mode === "last1";
  });

  const outletRows = (outlets || []).map(o => {
    const oData = (cfg.outlets && cfg.outlets[o.name]) || { buy: "", sell: "" };
    return `<tr>
      <td style="padding:5px 6px; border:1px solid #cbd5e1; font-weight:600;">${o.name}</td>
      <td style="padding:4px; border:1px solid #cbd5e1;"><input class="num-only sb-tt-buy" data-tt="${escAttr(o.name)}" value="${oData.buy || ""}" style="width:95px; margin:0;"></td>
      <td style="padding:4px; border:1px solid #cbd5e1;"><input class="num-only sb-tt-sell" data-tt="${escAttr(o.name)}" value="${oData.sell || ""}" style="width:95px; margin:0;"></td>
    </tr>`;
  }).join("");

  const walletRows = (users || []).map(u => {
    const val = (cfg.wallets && cfg.wallets[u.display_name]) || "";
    return `<tr>
      <td style="padding:5px 6px; border:1px solid #cbd5e1; font-weight:600;">${u.display_name}</td>
      <td style="padding:4px; border:1px solid #cbd5e1;"><input class="num-only sb-wallet" data-user="${escAttr(u.display_name)}" value="${val}" style="width:110px; margin:0;"></td>
    </tr>`;
  }).join("");

  const supRows = (suppliers || []).map(s => {
    const val = (cfg.suppliers && cfg.suppliers[s.name]) || "";
    return `<tr>
      <td style="padding:5px 6px; border:1px solid #cbd5e1; font-weight:600;">${s.name}</td>
      <td style="padding:4px; border:1px solid #cbd5e1;"><input class="num-only sb-sup" data-allow-negative="1" data-sup="${escAttr(s.name)}" value="${val}" style="width:110px; margin:0;"></td>
    </tr>`;
  }).join("");

  let expSectionHtml = "";
  if (monthlyCats.length > 0) {
    const targets = ["Загальні", ...(outlets || []).map(o => o.name)];
    const expRows = monthlyCats.map(c => {
      const cExp = (cfg.expenses && cfg.expenses[c.name]) || {};
      const cells = targets.map(t => {
        const v = cExp[t] || "";
        return `<td style="padding:4px; border:1px solid #cbd5e1;"><input class="num-only sb-exp" data-cat="${escAttr(c.name)}" data-tt="${escAttr(t)}" value="${v}" style="width:80px; margin:0;"></td>`;
      }).join("");
      return `<tr><td style="padding:5px 6px; border:1px solid #cbd5e1; font-weight:600; white-space:nowrap;">${c.name}</td>${cells}</tr>`;
    }).join("");
    const thTargets = targets.map(t => `<th style="padding:5px 6px; border:1px solid #cbd5e1; background:#f1f5f9; font-size:12px;">${t}</th>`).join("");
    expSectionHtml = `
      <div style="margin-top:14px;">
        <div style="font-weight:700; font-size:14px; margin-bottom:6px; color:#1e293b;">4. Середні щомісячні витрати до старту (грн/міс)</div>
        <div style="font-size:12px; color:#64748b; margin-bottom:6px;">Вкажіть суму за останні 3 місяці (як базу для старту розрахунку).</div>
        <div style="overflow-x:auto;">
          <table style="border-collapse:collapse; width:100%; font-size:13px;">
            <tr><th style="padding:5px 6px; border:1px solid #cbd5e1; background:#f1f5f9;">Стаття витрат</th>${thTargets}</tr>
            ${expRows}
          </table>
        </div>
      </div>`;
  }

  const bodyHtml = `
    <div style="font-size:12px; color:#475569; margin-bottom:10px; line-height:1.4;">
      Зафіксуйте фактичні залишки на кінець стартового дня. Внесення операцій у ЖО буде дозволено <b>з наступного дня</b>.
    </div>
    <div class="form-group">
      <label>Дата стартових залишків (на кінець дня)</label>
      <input id="sbStartDate" type="date" value="${cfg.startDate || ""}">
    </div>
    <div style="margin-top:12px;">
      <div style="font-weight:700; font-size:14px; margin-bottom:6px; color:#1e293b;">1. Залишки товару на точках (грн)</div>
      <div style="overflow-x:auto;">
        <table style="border-collapse:collapse; width:100%; font-size:13px;">
          <tr>
            <th style="padding:5px 6px; border:1px solid #cbd5e1; background:#f1f5f9;">Точка</th>
            <th style="padding:5px 6px; border:1px solid #cbd5e1; background:#f1f5f9;">Закупівля</th>
            <th style="padding:5px 6px; border:1px solid #cbd5e1; background:#f1f5f9;">Продаж</th>
          </tr>
          ${outletRows}
        </table>
      </div>
    </div>
    <div style="margin-top:12px;">
      <div style="font-weight:700; font-size:14px; margin-bottom:6px; color:#1e293b;">2. Гроші в гаманцях користувачів (грн)</div>
      <div style="overflow-x:auto;">
        <table style="border-collapse:collapse; width:100%; font-size:13px;">
          <tr>
            <th style="padding:5px 6px; border:1px solid #cbd5e1; background:#f1f5f9;">Користувач</th>
            <th style="padding:5px 6px; border:1px solid #cbd5e1; background:#f1f5f9;">Сума на руках</th>
          </tr>
          ${walletRows}
        </table>
      </div>
    </div>
    <div style="margin-top:12px;">
      <div style="font-weight:700; font-size:14px; margin-bottom:6px; color:#1e293b;">3. Початкове сальдо по постачальниках (грн)</div>
      <div style="font-size:12px; color:#64748b; margin-bottom:4px;">З плюсом — наш борг, з мінусом — наш аванс.</div>
      <div style="overflow-x:auto;">
        <table style="border-collapse:collapse; width:100%; font-size:13px;">
          <tr>
            <th style="padding:5px 6px; border:1px solid #cbd5e1; background:#f1f5f9;">Постачальник</th>
            <th style="padding:5px 6px; border:1px solid #cbd5e1; background:#f1f5f9;">Сальдо</th>
          </tr>
          ${supRows}
        </table>
      </div>
    </div>
    ${expSectionHtml}
  `;

  openAppModal({
    title: "Старт обліку (Початкові залишки)",
    maxWidth: "560px",
    bodyHtml,
    buttons: [
      {
        text: "Зберегти старт",
        type: "green",
        primary: true,
        onClick: async () => {
          const sd = document.getElementById("sbStartDate").value;
          if (!sd) { showAlertModal("Вкажіть дату старту!"); return; }
          const newCfg = { startDate: sd, outlets: {}, wallets: {}, suppliers: {}, expenses: {} };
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
          document.querySelectorAll(".sb-exp").forEach(inp => {
            const cat = inp.dataset.cat, tt = inp.dataset.tt;
            if (!newCfg.expenses[cat]) newCfg.expenses[cat] = {};
            newCfg.expenses[cat][tt] = parseNum(inp.value);
          });
          const { error } = await saveStartAccountingConfig(newCfg);
          if (error) { showAlertModal("Помилка збереження: " + error.message); return; }
          closeAppModal();
          loadAll();
        }
      },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ]
  });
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
  if (typeof fullExpensesCache !== "undefined") {
    fullExpensesCache = r8.data || [];
    expenseCategories = fullExpensesCache
      .filter(c => c.is_active !== false)
      .sort((a, b) => (a.group_name || "Інші витрати").localeCompare(b.group_name || "Інші витрати", "uk") || a.name.localeCompare(b.name, "uk"));
  }
  renderDashboard(); renderJournal(); renderCalc(); renderSettings();
  if (typeof updateExpensesAlertBadges === "function") updateExpensesAlertBadges();
}

function getOutletPrice(ttName, onDate) {
  const tt = allOutlets.find(o => o.name === ttName);
  if (!tt) return 0;
  const d = onDate || new Date().toISOString().slice(0, 10);
  const found = outletPrices.find(p => p.outlet_id === tt.id && p.effective_date <= d);
  return found ? +found.price : (+tt.base_price || 0);
}

function getCoef(ttName) {
  const cfg = getStartAccountingConfig();
  const stOut = (cfg && cfg.outlets && cfg.outlets[ttName]) || { buy: 0, sell: 0 };
  let s = +stOut.sell || 0, b = +stOut.buy || 0;
  const posted = journal.filter(j => j.status === "posted");
  posted.forEach(j => {
    if (j.outlet_to === ttName && ["Закупівля", "Стартовий залишок товару"].includes(j.op_type)) { s += +j.amount_sell; b += +j.amount_buy; }
    if (j.outlet_to === ttName && j.op_type === "Переміщення") { s += (+j.amount_sell_to || +j.amount_sell); b += +j.amount_buy; }
  });
  return b > 0 ? (s / b) : 1.4;
}
