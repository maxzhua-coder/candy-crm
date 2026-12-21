let isMobileDraftsView = false;

function openMobileDrafts() {
  isMobileDraftsView = true;
  if (typeof joFilters !== "undefined" && joFilters) {
    joFilters.dateFrom = "";
    joFilters.dateTo = "";
    joFilters.exactDate = "";
    joFilters.cols = {};
  }
  const stEl = document.getElementById("fStatus");
  if (stEl) stEl.value = "draft";

  if (typeof showTab === "function") {
    showTab("tabJournal");
  }
  if (typeof renderJournal === "function") {
    renderJournal();
    const stAfter = document.getElementById("fStatus");
    if (stAfter && stAfter.value !== "draft") {
      stAfter.value = "draft";
      renderJournal();
    }
  }
}

function renderDashboard() {
  const sb = typeof getStartBalanceConfig === "function"
    ? getStartBalanceConfig()
    : { startDate: "", outlets: {}, wallets: {}, userParity: {}, suppliers: {}, monthlyExpenses: {} };
  const startDateStr = (sb && typeof sb.startDate === "string") ? sb.startDate.trim() : "";

  const posted = journal.filter(j => {
    if (j.status !== "posted") return false;
    if (startDateStr && j.op_date && j.op_date <= startDateStr) return false;
    return true;
  });
  const drafts = journal.filter(j => j.status === "draft").length;

  const badgeEl = document.getElementById("draftBadge");
  if (badgeEl) {
    badgeEl.innerHTML = drafts > 0 ? `<span class="draft-dot-pc" title="Є непроведені документи (${drafts})"></span>` : "";
  }

  const mobBanner = document.getElementById("mobDraftBanner");
  if (mobBanner) {
    mobBanner.innerText = "Є непроведені документи";
    mobBanner.classList.toggle("hidden", drafts === 0);
  }

  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const payOps = ["Опл. пост.", "Аванс під товар", "Оплата постачальнику"];

  let totalCash = 0, cashHtml = "";
  users.forEach(u => {
    const p = u.display_name;
    let c = (sb && sb.wallets && sb.wallets[p] !== undefined) ? (+sb.wallets[p] || 0) : 0;
    posted.forEach(j => {
      if (j.responsible === p && ["Каса", "Каса б/г", "Спецціна", "Повернення боргу", "Стартовий залишок грошей"].includes(j.op_type)) {
        c += (+j.amount_cash + +j.amount_cashless);
      }
      if (j.outlet_to === p && (j.op_type === "Передача готівки" || j.op_type === "Передача коштів")) {
        c += +j.amount_cash;
      }
      if (j.responsible === p && ["Витрата", "Виплата ЗП", "Виведення прибутку", "Виведення коштів", ...payOps].includes(j.op_type)) {
        c -= +j.amount_cash;
      }
      if (j.responsible === p && buyOps.includes(j.op_type) && j.responsible !== "Борг" && j.responsible !== "Аванс") {
        c -= (+j.amount_buy || 0);
      }
      if (j.outlet_from === p && (j.op_type === "Передача готівки" || j.op_type === "Передача коштів")) {
        c -= +j.amount_cash;
      }
    });
    totalCash += c;
    if (users.length > 1) {
      cashHtml += `<div class="card"><div class="card-title">Гаманець: ${p}</div><div class="card-val">${c.toFixed(2)} грн</div></div>`;
    }
  });
  cashHtml += `<div class="card" style="background:#eff6ff"><div class="card-title">Загальний кеш бізнесу</div><div class="card-val" style="color:#1d4ed8">${totalCash.toFixed(2)} грн</div></div>`;

  let withdrawHtml = "";
  if (users.length > 1) {
    const parityMap = (sb && sb.userParity) ? sb.userParity : {};
    const wMap = users.map(u => {
      const p = u.display_name;
      const sumW = posted
        .filter(j => j.responsible === p && ["Виведення коштів", "Виведення прибутку"].includes(j.op_type))
        .reduce((acc, j) => acc + (+j.amount_cash || 0), 0);
      const startParity = +parityMap[p] || 0;
      const effectiveWithdrawn = +(sumW - startParity).toFixed(2);
      return { name: p, sum: +sumW.toFixed(2), startParity, effective: effectiveWithdrawn };
    });
    const maxEff = Math.max(...wMap.map(x => x.effective));
    const hasAnyActivity = wMap.some(x => Math.round(x.sum) !== 0 || Math.round(x.startParity) !== 0);

    if (hasAnyActivity) {
      const rowsW = wMap.map(x => {
        const diff = +(maxEff - x.effective).toFixed(2);
        const badge = Math.round(diff) > 0
          ? `<span style="color:#16a34a; font-weight:700;"> (довивести: +${diff.toFixed(0)} грн)</span>`
          : `<span style="color:#64748b;"> (макс.)</span>`;
        const startNote = Math.round(x.startParity) !== 0
          ? ` <span style="font-size:12px; color:#64748b;">(старт: ${x.startParity > 0 ? "+" : ""}${x.startParity.toFixed(0)} грн)</span>`
          : "";
        return `<div style="display:flex; justify-content:space-between; font-size:13px; margin-top:4px;"><span><b>${x.name}:</b> ${x.sum.toFixed(0)} грн${startNote}</span><span>${badge}</span></div>`;
      }).join("");
      withdrawHtml = `
        <div class="grid">
          <div class="card" style="background:#fefce8; border-color:#fde047;">
            <div class="card-title" style="color:#854d0e;">Виведено коштів партнерами (порівну)</div>
            ${rowsW}
          </div>
        </div>`;
    }
  }

  let ttHtml = "";
  outlets.forEach(t => {
    const startTt = (sb && sb.outlets && sb.outlets[t.name]) ? sb.outlets[t.name] : { sell: 0, buy: 0 };
    let s = +startTt.sell || 0, b = +startTt.buy || 0;
    posted.forEach(j => {
      if (j.outlet_to === t.name && [...buyOps, "Стартовий залишок товару"].includes(j.op_type)) { s += +j.amount_sell; b += +j.amount_buy; }
      if (j.outlet_to === t.name && ["Переміщення", "Переміщення (грн)"].includes(j.op_type)) { s += (+j.amount_sell_to || +j.amount_sell); b += +j.amount_buy; }
      if (j.outlet_from === t.name && ["Каса", "Каса б/г"].includes(j.op_type)) { s -= (+j.amount_cash + +j.amount_cashless); b -= +j.amount_buy; }
      if (j.outlet_from === t.name && ["Переміщення", "Переміщення (грн)", "Спецціна", "Списання", "Списання (грн)", "Взяв додому"].includes(j.op_type)) { s -= +j.amount_sell; b -= +j.amount_buy; }
    });
    const m = b > 0 ? ((s / b - 1) * 100).toFixed(1) : "0.0";
    const curPrice = getOutletPrice(t.name);
    ttHtml += `<div class="card"><div class="card-title">${t.name} (${curPrice} грн/кг)</div><div class="card-val">${s.toFixed(0)} грн</div><div class="card-sub">Закупівля: ${b.toFixed(0)} грн | Націнка: ${m}%</div></div>`;
  });

  document.getElementById("tabHome").innerHTML = `
    ${getOpButtonsHtml('home')}
    <div class="grid">${cashHtml}</div>
    ${withdrawHtml}
    <div class="grid">${ttHtml}</div>`;
}
