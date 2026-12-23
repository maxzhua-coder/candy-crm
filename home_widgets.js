const HOME_WIDGETS_CATALOG = [
  {
    id: "widget_cash_outlets",
    size: "2x2",
    title: "Гроші на точках",
    icon: "🏪",
    desc: "Залишок готівки в касі по кожній активній точці (розмір 2×2)",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_debts_summary",
    size: "2x2",
    title: "Борги та ЗП",
    icon: "📋",
    desc: "Борг постачальникам та невиплачена ЗП продавцям (розмір 2×2)",
    roles: ["admin"]
  },
  {
    id: "widget_cash_holders",
    size: "4x2",
    title: "Гроші у відповідальних та Б/Г",
    icon: "👛",
    desc: "Залишки коштів у відповідальних, безготівка та паритет партнерів (розмір 4×2)",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_stock",
    size: "4x2",
    title: "Товарні залишки на точках",
    icon: "🍬",
    desc: "Залишок товару по кожній точці: грн, кг, ціна та націнка (розмір 4×2)",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_pulse",
    size: "4x2",
    title: "Пульс роботи: Вчора та Місяць",
    icon: "📈",
    desc: "Виручка за вчора, каса за місяць та орієнтовний заробіток (розмір 4×2)",
    roles: ["admin", "partner"]
  },
  {
    id: "widget_control",
    size: "4x2",
    title: "Контроль кас та непроведених",
    icon: "🔔",
    desc: "Непроведені документи та контроль здачі кас по точках (розмір 4×2)",
    roles: ["admin", "partner"]
  },
  {
    id: "op_btn_kasa",
    size: "1x1",
    title: "Каса",
    icon: "💵",
    btnBg: "#16a34a",
    desc: "Кнопка 1×1: внести касу торгової точки",
    roles: ["admin", "partner"],
    actionFn: "openKasaSelectOutletModal"
  },
  {
    id: "op_btn_expense",
    size: "1x1",
    title: "Витрата",
    icon: "💸",
    btnBg: "#dc2626",
    desc: "Кнопка 1×1: записати витрату",
    roles: ["admin", "partner"],
    actionFn: "openExpenseModal"
  },
  {
    id: "op_btn_move",
    size: "1x1",
    title: "Переміщення",
    icon: "🔄",
    btnBg: "#2563eb",
    desc: "Кнопка 1×1: переміщення товару між точками",
    roles: ["admin", "partner"],
    actionFn: "openMoveModal"
  },
  {
    id: "op_btn_buy",
    size: "1x1",
    title: "Закупівля",
    icon: "📦",
    btnBg: "#0d9488",
    desc: "Кнопка 1×1: прихід товару від постачальника",
    roles: ["admin", "partner"],
    actionFn: "openBuyModal"
  },
  {
    id: "op_btn_salary",
    size: "1x1",
    title: "Виплата ЗП",
    icon: "👷",
    btnBg: "#7c3aed",
    desc: "Кнопка 1×1: виплата зарплати продавцю",
    roles: ["admin", "partner"],
    actionFn: "openSalarySelectSellerModal"
  },
  {
    id: "op_btn_transfer",
    size: "1x1",
    title: "Передача",
    icon: "🤝",
    btnBg: "#0284c7",
    desc: "Кнопка 1×1: передача готівки між партнерами",
    roles: ["admin", "partner"],
    actionFn: "openTransferModal"
  },
  {
    id: "op_btn_advance",
    size: "1x1",
    title: "Опл. пост.",
    icon: "🧾",
    btnBg: "#d97706",
    desc: "Кнопка 1×1: оплата або аванс постачальнику",
    roles: ["admin", "partner"],
    actionFn: "openAdvanceSelectSupplierModal"
  },
  {
    id: "op_btn_withdraw",
    size: "1x1",
    title: "Виведення",
    icon: "🏦",
    btnBg: "#4f46e5",
    desc: "Кнопка 1×1: виведення коштів / прибутку",
    roles: ["admin", "partner"],
    actionFn: "openWithdrawModal"
  },
  {
    id: "op_btn_spec",
    size: "1x1",
    title: "Спецдії",
    icon: "⚡",
    btnBg: "#475569",
    desc: "Кнопка 1×1: спецціна, списання, взяв додому",
    roles: ["admin", "partner"],
    actionFn: "openSpecSelectModal"
  }
];

function getHomeWidgetDefById(widgetId) {
  return HOME_WIDGETS_CATALOG.find(w => w.id === widgetId) || null;
}

function resolveWidgetSizeForDevice(def, isMob) {
  if (!def) return "4x2";
  if (isMob && def.mobSize) return def.mobSize;
  if (!isMob && def.pcSize) return def.pcSize;
  return def.size || "4x2";
}

function triggerHomeOpWidgetAction(widgetId) {
  if (typeof homeEditMode !== "undefined" && homeEditMode) return;

  const mapById = {
    op_btn_kasa: ["openKasaSelectOutletModal"],
    op_btn_expense: ["openExpenseSelectModal", "openExpSelectCatModal", "openExpModal", "openExpenseModal"],
    op_btn_move: ["openMoveModal", "openMoveSelectOutletModal"],
    op_btn_buy: ["openBuySelectSupplierModal", "openBuyModal"],
    op_btn_salary: ["openSalarySelectSellerModal", "openSalaryFormModal"],
    op_btn_transfer: ["openTransferModal"],
    op_btn_advance: ["openAdvanceSelectSupplierModal", "openAdvanceFormModal"],
    op_btn_withdraw: ["openWithdrawModal"],
    op_btn_spec: ["openSpecSelectModal", "openSpecActionsModal", "openSpecModal"]
  };

  const candidates = [];
  const def = getHomeWidgetDefById(widgetId);
  if (def && def.actionFn) candidates.push(def.actionFn);
  if (mapById[widgetId]) {
    mapById[widgetId].forEach(fn => {
      if (!candidates.includes(fn)) candidates.push(fn);
    });
  }

  for (let i = 0; i < candidates.length; i++) {
    const fn = window[candidates[i]];
    if (typeof fn === "function") {
      fn();
      return;
    }
  }

  // Запасний варіант: пошук кнопки в панелі швидких операцій ЖО за назвою
  if (def && def.title && typeof getOpButtonsHtml === "function") {
    const tmp = document.createElement("div");
    tmp.innerHTML = getOpButtonsHtml("jo");
    const targetTitle = def.title.toLowerCase();
    const btns = Array.from(tmp.querySelectorAll("button"));
    const matched = btns.find(b => (b.textContent || "").toLowerCase().includes(targetTitle));
    if (matched) {
      const code = matched.getAttribute("onclick");
      if (code) {
        try {
          new Function(code)();
          return;
        } catch (e) {}
      }
    }
  }

  if (typeof showAlertModal === "function") {
    showAlertModal("Не вдалося відкрити форму операції. Спробуйте натиснути червону кнопку «Оновити».", "Увага");
  }
}

function fmtHomeMoney(val, decimals) {
  const n = +val || 0;
  const dec = decimals === 2 ? 2 : 0;
  const fixed = Math.abs(n).toFixed(dec);
  const parts = fixed.split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const sign = n < -0.004 ? "-" : "";
  return sign + (dec > 0 ? parts.join(",") : parts[0]) + " грн";
}

function getYesterdayIsoLocal() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getTodayIsoLocal() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function computeHomeMetrics() {
  const sb = typeof getStartBalanceConfig === "function"
    ? getStartBalanceConfig()
    : { startDate: "", outlets: {}, wallets: {}, userParity: {}, suppliers: {}, monthlyExpenses: {} };
  const startDateStr = (sb && typeof sb.startDate === "string") ? sb.startDate.trim() : "";

  const posted = (journal || []).filter(j => {
    if (j.status !== "posted") return false;
    if (startDateStr && j.op_date && j.op_date <= startDateStr) return false;
    return true;
  });

  const draftsCount = (journal || []).filter(j => j.status === "draft").length;
  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const payOps = ["Опл. пост.", "Аванс під товар", "Оплата постачальнику"];
  const transferOps = ["Передача готівки", "Передача коштів"];
  const withdrawOps = ["Виведення коштів", "Виведення прибутку"];

  const activeOutletsList = (outlets || []).slice().sort((a, b) => a.id - b.id);
  const activeUsersList = (users || []).slice().sort((a, b) => a.id - b.id);

  const userBalances = [];
  let totalHoldersCash = 0;
  let totalCashlessFlow = 0;

  activeUsersList.forEach(u => {
    const p = u.display_name;
    let c = (sb && sb.wallets && sb.wallets[p] !== undefined) ? (+sb.wallets[p] || 0) : 0;
    posted.forEach(j => {
      if (j.responsible === p && ["Каса", "Каса б/г", "Спецціна", "Повернення боргу", "Стартовий залишок грошей"].includes(j.op_type)) {
        c += (+j.amount_cash || 0) + (+j.amount_cashless || 0);
      }
      if (j.outlet_to === p && transferOps.includes(j.op_type)) {
        c += (+j.amount_cash || 0);
      }
      if (j.responsible === p && ["Витрата", "Виплата ЗП", ...withdrawOps, ...payOps].includes(j.op_type)) {
        c -= (+j.amount_cash || 0);
      }
      if (j.responsible === p && buyOps.includes(j.op_type) && j.responsible !== "Борг" && j.responsible !== "Аванс") {
        c -= (+j.amount_buy || 0);
      }
      if (j.outlet_from === p && transferOps.includes(j.op_type)) {
        c -= (+j.amount_cash || 0);
      }
    });
    totalHoldersCash += c;
    userBalances.push({
      name: p,
      color: u.badge_color || "#2563eb",
      amount: +c.toFixed(2)
    });
  });

  posted.forEach(j => {
    if ((+j.amount_cashless || 0) > 0) {
      totalCashlessFlow += (+j.amount_cashless || 0);
    }
  });

  let parityRows = [];
  if (activeUsersList.length > 1) {
    const parityMap = (sb && sb.userParity) ? sb.userParity : {};
    const wMap = activeUsersList.map(u => {
      const p = u.display_name;
      const sumW = posted
        .filter(j => j.responsible === p && withdrawOps.includes(j.op_type))
        .reduce((acc, j) => acc + (+j.amount_cash || 0), 0);
      const startParity = +parityMap[p] || 0;
      const effective = +(sumW - startParity).toFixed(2);
      return { name: p, sum: +sumW.toFixed(2), startParity, effective };
    });
    const maxEff = Math.max(...wMap.map(x => x.effective));
    const hasParityAct = wMap.some(x => Math.round(x.sum) !== 0 || Math.round(x.startParity) !== 0);
    if (hasParityAct) {
      parityRows = wMap.map(x => ({
        name: x.name,
        sum: x.sum,
        diff: +(maxEff - x.effective).toFixed(2)
      }));
    }
  }

  const todayIso = getTodayIsoLocal();
  const yesterdayIso = getYesterdayIsoLocal();

  const outletCashRows = [];
  let totalOutletsCash = 0;
  const kasaControlRows = [];

  activeOutletsList.forEach(o => {
    let ttCash = 0;
    let lastKasaDate = "";
    let lastKasaSum = 0;

    posted.forEach(j => {
      const op = j.op_type || "";
      if (j.outlet_from === o.name && (op === "Каса" || op === "Каса б/г")) {
        const rev = (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        if (j.op_date) {
          if (j.op_date > lastKasaDate) {
            lastKasaDate = j.op_date;
            lastKasaSum = rev;
          } else if (j.op_date === lastKasaDate) {
            lastKasaSum += rev;
          }
        }
        if (!j.responsible) {
          ttCash += (+j.amount_cash || 0);
        }
      }
      if (j.outlet_to === o.name && op === "Каса в точці") {
        ttCash += (+j.amount_cash || 0);
      }
      if (j.outlet_from === o.name && op === "Інкасація") {
        ttCash -= (+j.amount_cash || 0);
      }
    });

    totalOutletsCash += ttCash;
    outletCashRows.push({
      name: o.name,
      shortName: o.short_name || o.name,
      color: o.badge_color || "#16a34a",
      amount: +ttCash.toFixed(2)
    });

    const isFresh = lastKasaDate && lastKasaDate >= yesterdayIso;
    kasaControlRows.push({
      name: o.name,
      color: o.badge_color || "#16a34a",
      lastDate: lastKasaDate,
      lastSum: +lastKasaSum.toFixed(2),
      isFresh: !!isFresh,
      isToday: lastKasaDate === todayIso
    });
  });

  const stockRows = [];
  let totalStockSell = 0;
  let totalStockBuy = 0;

  activeOutletsList.forEach(t => {
    const startTt = (sb && sb.outlets && sb.outlets[t.name]) ? sb.outlets[t.name] : { sell: 0, buy: 0 };
    let s = +startTt.sell || 0;
    let b = +startTt.buy || 0;

    posted.forEach(j => {
      if (j.outlet_to === t.name && [...buyOps, "Стартовий залишок товару"].includes(j.op_type)) {
        s += (+j.amount_sell || 0);
        b += (+j.amount_buy || 0);
      }
      if (j.outlet_to === t.name && ["Переміщення", "Переміщення (грн)"].includes(j.op_type)) {
        s += (+j.amount_sell_to || +j.amount_sell || 0);
        b += (+j.amount_buy || 0);
      }
      if (j.outlet_from === t.name && ["Каса", "Каса б/г"].includes(j.op_type)) {
        s -= ((+j.amount_cash || 0) + (+j.amount_cashless || 0));
        b -= (+j.amount_buy || 0);
      }
      if (j.outlet_from === t.name && ["Переміщення", "Переміщення (грн)", "Спецціна", "Списання", "Списання (грн)", "Взяв додому"].includes(j.op_type)) {
        s -= (+j.amount_sell || 0);
        b -= (+j.amount_buy || 0);
      }
    });

    const safeSell = Math.max(0, s);
    const safeBuy = Math.max(0, b);
    const curPrice = typeof getOutletPrice === "function" ? (+getOutletPrice(t.name) || 0) : 0;
    const estKg = curPrice > 0 ? +(safeSell / curPrice).toFixed(1) : 0;
    const markupPct = safeBuy > 0.004 ? (((safeSell / safeBuy) - 1) * 100).toFixed(1) : "0.0";

    totalStockSell += safeSell;
    totalStockBuy += safeBuy;

    stockRows.push({
      name: t.name,
      color: t.badge_color || "#2563eb",
      sell: +safeSell.toFixed(0),
      buy: +safeBuy.toFixed(0),
      price: curPrice,
      estKg,
      markupPct
    });
  });

  const curYm = todayIso.slice(0, 7);
  let yestKasa = 0;
  let yestProfit = 0;
  let monthKasa = 0;
  let monthProfit = 0;

  if (typeof lastCalculatedDailyMap !== "undefined" && lastCalculatedDailyMap && Object.keys(lastCalculatedDailyMap).length > 0) {
    const yRec = lastCalculatedDailyMap[yesterdayIso];
    if (yRec) {
      yestKasa = +yRec.kasa || 0;
      yestProfit = +yRec.profit || 0;
    }
    Object.values(lastCalculatedDailyMap).forEach(rec => {
      if (rec && rec.date && rec.date.startsWith(curYm)) {
        monthKasa += (+rec.kasa || 0);
        monthProfit += (+rec.profit || 0);
      }
    });
  } else {
    posted.forEach(j => {
      if (j.op_type === "Каса" || j.op_type === "Каса б/г") {
        const rev = (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        if (j.op_date === yesterdayIso) yestKasa += rev;
        if (j.op_date && j.op_date.startsWith(curYm)) monthKasa += rev;
      }
    });
  }

  let totalSuppliersDebt = 0;
  let totalSuppliersAdvance = 0;
  if (typeof buildSupplierDebtReport === "function" && Array.isArray(suppliers)) {
    suppliers.forEach(s => {
      const rep = buildSupplierDebtReport(s);
      if (rep.balance > 0) totalSuppliersDebt += rep.balance;
      else if (rep.balance < 0) totalSuppliersAdvance += Math.abs(rep.balance);
    });
  }

  let totalUnpaidSalary = 0;
  if (typeof buildSellerSalaryReport === "function" && Array.isArray(sellers)) {
    sellers.forEach(s => {
      const rep = buildSellerSalaryReport(s);
      if (rep.balance > 0) totalUnpaidSalary += rep.balance;
    });
  }

  return {
    draftsCount,
    todayIso,
    yesterdayIso,
    userBalances,
    totalHoldersCash: +totalHoldersCash.toFixed(2),
    totalCashlessFlow: +totalCashlessFlow.toFixed(2),
    parityRows,
    outletCashRows,
    totalOutletsCash: +totalOutletsCash.toFixed(2),
    kasaControlRows,
    stockRows,
    totalStockSell: +totalStockSell.toFixed(0),
    totalStockBuy: +totalStockBuy.toFixed(0),
    yestKasa: +yestKasa.toFixed(0),
    yestProfit: +yestProfit.toFixed(0),
    monthKasa: +monthKasa.toFixed(0),
    monthProfit: +monthProfit.toFixed(0),
    totalSuppliersDebt: +totalSuppliersDebt.toFixed(0),
    totalSuppliersAdvance: +totalSuppliersAdvance.toFixed(0),
    totalUnpaidSalary: +totalUnpaidSalary.toFixed(0)
  };
}

function renderWidgetCashOutlets(m) {
  const rows = m.outletCashRows.length === 0
    ? `<div class="hw-sub-note">Точок немає</div>`
    : m.outletCashRows.map(r => `
        <div class="hw-mini-row">
          <div class="hw-row-left">
            <span class="hw-dot" style="background:${r.color};"></span>
            <span class="hw-mini-lbl">${r.shortName || r.name}</span>
          </div>
          <div class="hw-mini-val">${Math.round(r.amount)}</div>
        </div>`).join("");

  return `
    <div class="hw-top-part">
      <div class="hw-header hw-header-mini">
        <div class="hw-title">🏪 На точках</div>
      </div>
      <div class="hw-body">${rows}</div>
    </div>
    <div class="hw-footer-total hw-footer-mini">
      <span>Разом:</span>
      <span style="color:#15803d;">${fmtHomeMoney(m.totalOutletsCash, 0)}</span>
    </div>`;
}

function renderWidgetDebtsSummary(m) {
  const supDebtColor = m.totalSuppliersDebt > 0 ? "#dc2626" : "#15803d";
  const zpDebtColor = m.totalUnpaidSalary > 0 ? "#dc2626" : "#15803d";

  return `
    <div class="hw-top-part">
      <div class="hw-header hw-header-mini">
        <div class="hw-title">📋 Борги та ЗП</div>
      </div>
      <div class="hw-body">
        <div class="hw-mini-block hw-clickable-block" onclick="showTab('tabDebts')" title="Перейти в Борги">
          <div class="hw-sub-note">Постачальникам:</div>
          <div class="hw-mini-big" style="color:${supDebtColor};">${fmtHomeMoney(m.totalSuppliersDebt, 0)}</div>
        </div>
        <div class="hw-mini-block hw-clickable-block" onclick="showTab('tabSalary')" title="Перейти в ЗП">
          <div class="hw-sub-note">ЗП продавцям:</div>
          <div class="hw-mini-big" style="color:${zpDebtColor};">${fmtHomeMoney(m.totalUnpaidSalary, 0)}</div>
        </div>
      </div>
    </div>
    <div class="hw-footer-total hw-footer-mini">
      <span>Всього:</span>
      <span style="color:#dc2626;">${fmtHomeMoney(m.totalSuppliersDebt + m.totalUnpaidSalary, 0)}</span>
    </div>`;
}

function renderWidgetCashHolders(m, isAdmin, curName) {
  if (!isAdmin) {
    const myRow = m.userBalances.find(u => u.name === curName) || { name: curName, amount: 0, color: "#2563eb" };
    const valColor = myRow.amount < 0 ? "#dc2626" : "#1d4ed8";
    return `
      <div class="hw-top-part">
        <div class="hw-header">
          <div class="hw-title">👛 Мої кошти на руках</div>
          <span class="hw-badge">${myRow.name}</span>
        </div>
        <div class="hw-body" style="justify-content:center; padding:6px 0;">
          <div style="font-size:24px; font-weight:800; color:${valColor};">${fmtHomeMoney(myRow.amount, 2)}</div>
          <div class="hw-sub-note">Залишок готівки та Б/Г за проведеними операціями</div>
        </div>
      </div>`;
  }

  const holderRows = m.userBalances.map(u => {
    const c = u.amount < 0 ? "#dc2626" : "#0f172a";
    return `
      <div class="hw-row">
        <div class="hw-row-left">
          <span class="hw-dot" style="background:${u.color};"></span>
          <span>${u.name}</span>
        </div>
        <div class="hw-row-val" style="color:${c};">${fmtHomeMoney(u.amount, 2)}</div>
      </div>`;
  }).join("");

  const parityBlock = m.parityRows.length > 0
    ? `<div style="margin-top:4px; padding:5px 7px; background:#fefce8; border:1px solid #fde047; border-radius:7px; font-size:11.5px;">
         <div style="font-weight:700; color:#854d0e; margin-bottom:2px;">Паритет виведення:</div>
         ${m.parityRows.map(pr => {
           const tag = Math.round(pr.diff) > 0
             ? `<span style="color:#16a34a; font-weight:700;">+${pr.diff.toFixed(0)} грн</span>`
             : `<span style="color:#64748b;">макс.</span>`;
           return `<div style="display:flex; justify-content:space-between;"><span>${pr.name} (${pr.sum.toFixed(0)})</span><span>${tag}</span></div>`;
         }).join("")}
       </div>`
    : "";

  const totalNetworkCash = m.totalHoldersCash + m.totalOutletsCash;

  return `
    <div class="hw-top-part">
      <div class="hw-header">
        <div class="hw-title">👛 Гроші у відповідальних та Б/Г</div>
        <span class="hw-badge">Баланс</span>
      </div>
      <div class="hw-body">
        ${holderRows}
        <div class="hw-row" style="margin-top:2px; padding-top:3px; border-top:1px solid #f1f5f9;">
          <span class="hw-sub-note">Обіг Б/Г після старту:</span>
          <span style="font-size:12px; font-weight:600; color:#475569;">${fmtHomeMoney(m.totalCashlessFlow, 0)}</span>
        </div>
        ${parityBlock}
      </div>
    </div>
    <div class="hw-footer-total">
      <span>Загальний кеш:</span>
      <span style="color:#1d4ed8;">${fmtHomeMoney(totalNetworkCash, 2)}</span>
    </div>`;
}

function renderWidgetStock(m, isAdmin) {
  const rows = m.stockRows.length === 0
    ? `<div class="hw-sub-note">Активних торгових точок немає</div>`
    : m.stockRows.map(t => {
        const subLine = isAdmin
          ? `Зак.: ${fmtHomeMoney(t.buy, 0)} • Націнка: ${t.markupPct}% • ~${t.estKg} кг`
          : `Ціна: ${t.price} грн/кг • Орієнтовно ~${t.estKg} кг`;
        return `
          <div style="padding:2px 0; border-bottom:1px solid #f8fafc;">
            <div class="hw-row">
              <div class="hw-row-left">
                <span class="hw-dot" style="background:${t.color};"></span>
                <b>${t.name}</b>
              </div>
              <div class="hw-row-val">${fmtHomeMoney(t.sell, 0)}</div>
            </div>
            <div class="hw-sub-note" style="padding-left:14px;">${subLine}</div>
          </div>`;
      }).join("");

  const footerSub = isAdmin
    ? `<div class="hw-sub-note" style="margin-top:1px;">У закупівлі: <b>${fmtHomeMoney(m.totalStockBuy, 0)}</b></div>`
    : "";

  return `
    <div class="hw-top-part">
      <div class="hw-header">
        <div class="hw-title">🍬 Товарні залишки на точках</div>
        <span class="hw-badge">Прод. ціни</span>
      </div>
      <div class="hw-body">${rows}</div>
    </div>
    <div style="margin-top:6px; padding-top:6px; border-top:1px dashed #cbd5e1;">
      <div style="display:flex; justify-content:space-between; align-items:center; font-size:13.5px; font-weight:700;">
        <span>Всього товару:</span>
        <span style="color:#0f172a;">${fmtHomeMoney(m.totalStockSell, 0)}</span>
      </div>
      ${footerSub}
    </div>`;
}

function renderWidgetPulse(m, isAdmin) {
  const yestDateDisp = typeof fmtDate === "function" ? fmtDate(m.yesterdayIso) : m.yesterdayIso;
  const yProfColor = m.yestProfit < 0 ? "#dc2626" : "#16a34a";
  const mProfColor = m.monthProfit < 0 ? "#dc2626" : "#16a34a";

  const adminProfitBlock = isAdmin
    ? `
      <div class="hw-row" style="margin-top:3px; padding-top:5px; border-top:1px solid #f1f5f9;">
        <span>Заробіток за вчора:</span>
        <span class="hw-row-val" style="color:${yProfColor};">${fmtHomeMoney(m.yestProfit, 0)}</span>
      </div>
      <div class="hw-row">
        <span>Заробіток з початку місяця:</span>
        <span class="hw-row-val" style="color:${mProfColor};">${fmtHomeMoney(m.monthProfit, 0)}</span>
      </div>`
    : "";

  return `
    <div class="hw-top-part">
      <div class="hw-header">
        <div class="hw-title">📈 Пульс роботи: Вчора та Місяць</div>
        <span class="hw-badge">${yestDateDisp}</span>
      </div>
      <div class="hw-body hw-clickable-block" onclick="showTab('tabDaily')" title="Відкрити звіт «По днях»">
        <div class="hw-row">
          <span>Каса за вчора (${yestDateDisp}):</span>
          <span class="hw-row-val" style="font-size:14.5px; color:#1d4ed8;">${fmtHomeMoney(m.yestKasa, 0)}</span>
        </div>
        <div class="hw-row">
          <span>Каса з початку місяця:</span>
          <span class="hw-row-val" style="font-size:14.5px; color:#0f172a;">${fmtHomeMoney(m.monthKasa, 0)}</span>
        </div>
        ${adminProfitBlock}
      </div>
    </div>
    <div class="hw-footer-total" style="font-size:12.5px; color:#2563eb; cursor:pointer;" onclick="showTab('tabDaily')">
      <span>Детальний звіт «По днях»</span>
      <span>Відкрити →</span>
    </div>`;
}

function renderWidgetControl(m) {
  const draftBadge = m.draftsCount > 0
    ? `<span class="hw-pill-draft">⏳ ${m.draftsCount} шт. (натисніть)</span>`
    : `<span class="hw-pill-ok">✓ Усі проведені</span>`;

  const kasaRows = m.kasaControlRows.length === 0
    ? `<div class="hw-sub-note">Активних точок немає</div>`
    : m.kasaControlRows.map(k => {
        const dLabel = k.lastDate ? (typeof fmtDate === "function" ? fmtDate(k.lastDate) : k.lastDate) : "Немає кас";
        const statusPill = k.isFresh
          ? `<span class="hw-pill-ok">${dLabel} (${fmtHomeMoney(k.lastSum, 0)})</span>`
          : `<span class="hw-pill-warn">⚠ ${dLabel}</span>`;
        return `
          <div class="hw-row">
            <div class="hw-row-left">
              <span class="hw-dot" style="background:${k.color};"></span>
              <span>${k.name}</span>
            </div>
            <div>${statusPill}</div>
          </div>`;
      }).join("");

  return `
    <div class="hw-top-part">
      <div class="hw-header">
        <div class="hw-title">🔔 Контроль кас та непроведених</div>
        <span class="hw-badge">Перевірка</span>
      </div>
      <div class="hw-body">
        <div class="hw-row hw-clickable-block" style="background:#f8fafc; border:1px solid #e2e8f0;" onclick="openMobileDrafts()" title="Переглянути непроведені документи">
          <span><b>Непроведені («жовті»):</b></span>
          <div>${draftBadge}</div>
        </div>
        <div style="font-size:11.5px; font-weight:600; color:#64748b; margin-top:2px;">Остання здана каса по точках:</div>
        ${kasaRows}
      </div>
    </div>`;
}

function renderWidgetOpBtn1x1(def) {
  const bg = def.btnBg || "#2563eb";
  return `
    <div class="hw-op-btn-inner" style="background:${bg};" onclick="triggerHomeOpWidgetAction('${def.id}')">
      <div class="hw-op-btn-icon">${def.icon}</div>
      <div class="hw-op-btn-label">${def.title}</div>
    </div>`;
}

function buildSingleWidgetInnerHtml(widgetId, m) {
  const isAdmin = (curUser && curUser.role === "admin");
  const curName = curUser ? curUser.display_name : "";

  const def = getHomeWidgetDefById(widgetId);
  if (def && def.size === "1x1") {
    return renderWidgetOpBtn1x1(def);
  }

  if (widgetId === "widget_cash_outlets") return renderWidgetCashOutlets(m);
  if (widgetId === "widget_cash_holders") return renderWidgetCashHolders(m, isAdmin, curName);
  if (widgetId === "widget_stock") return renderWidgetStock(m, isAdmin);
  if (widgetId === "widget_pulse") return renderWidgetPulse(m, isAdmin);
  if (widgetId === "widget_control") return renderWidgetControl(m);
  if (widgetId === "widget_debts_summary") return renderWidgetDebtsSummary(m);
  return "";
}
