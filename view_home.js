function renderDashboard() {
  const isMob = typeof shouldUseMobileShort === "function"
    ? shouldUseMobileShort("home")
    : (typeof isMobileDevice === "function" ? isMobileDevice() : false);

  const posted = journal.filter(j => j.status === "posted");
  const draftCount = journal.filter(j => j.status === "draft").length;

  const badge = document.getElementById("draftBadge");
  if (badge) {
    if (draftCount > 0) {
      badge.className = "jo-desktop-dot";
      badge.innerText = "●";
      badge.title = `Непроведених документів: ${draftCount}`;
      badge.classList.remove("hidden");
    } else {
      badge.className = "hidden";
      badge.innerText = "";
    }
  }

  const mobAlert = document.getElementById("mobDraftAlert");
  if (mobAlert) {
    if (draftCount > 0) {
      mobAlert.classList.remove("hidden");
    } else {
      mobAlert.classList.add("hidden");
    }
  }

  let cashMap = {};
  users.forEach(u => cashMap[u.display_name] = 0);

  let startData = null;
  if (typeof getStartBalanceData === "function") {
    startData = getStartBalanceData();
    if (startData && startData.wallets) {
      Object.keys(startData.wallets).forEach(uName => {
        if (cashMap.hasOwnProperty(uName)) {
          cashMap[uName] += (+startData.wallets[uName] || 0);
        }
      });
    }
  }

  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const payOps = ["Аванс під товар", "Оплата постачальнику", "Опл. пост."];
  const transferOps = ["Передача готівки", "Передача коштів"];
  const withdrawOps = ["Виведення коштів", "Виведення прибутку"];

  posted.forEach(j => {
    const p = j.responsible;
    const op = j.op_type || "";
    const isSpecInKasa = op === "Спецціна" && String(j.comment || "").includes("[В касі]");

    if (p && cashMap.hasOwnProperty(p)) {
      if (["Каса", "Каса б/г", "Повернення боргу", "Стартовий залишок грошей"].includes(op) || (op === "Спецціна" && !isSpecInKasa)) {
        cashMap[p] += +j.amount_cash + +j.amount_cashless;
      }
      if (["Витрата", "Виплата ЗП", ...withdrawOps, ...payOps].includes(op)) {
        cashMap[p] -= +j.amount_cash;
      }
      if (buyOps.includes(op) && p !== "Борг" && p !== "Аванс") {
        cashMap[p] -= +j.amount_buy;
      }
      if (transferOps.includes(op)) {
        cashMap[p] -= +j.amount_cash;
      }
    }
    if (transferOps.includes(op) && j.outlet_to && cashMap.hasOwnProperty(j.outlet_to)) {
      cashMap[j.outlet_to] += +j.amount_cash;
    }
  });

  let stockSell = {}, stockBuy = {};
  outlets.forEach(o => {
    stockSell[o.name] = 0;
    stockBuy[o.name] = 0;
  });

  if (startData && startData.outlets) {
    Object.keys(startData.outlets).forEach(ttName => {
      if (stockSell.hasOwnProperty(ttName)) {
        stockSell[ttName] += (+startData.outlets[ttName].sell || 0);
        stockBuy[ttName] += (+startData.outlets[ttName].buy || 0);
      }
    });
  }

  posted.forEach(j => {
    const op = j.op_type || "";
    if ([...buyOps, "Стартовий залишок товару"].includes(op) && j.outlet_to && stockSell.hasOwnProperty(j.outlet_to)) {
      stockSell[j.outlet_to] += +j.amount_sell;
      stockBuy[j.outlet_to] += +j.amount_buy;
    }
    if ((op === "Переміщення" || op === "Переміщення (грн)")) {
      if (j.outlet_from && stockSell.hasOwnProperty(j.outlet_from)) {
        stockSell[j.outlet_from] -= +j.amount_sell;
        stockBuy[j.outlet_from] -= +j.amount_buy;
      }
      if (j.outlet_to && stockSell.hasOwnProperty(j.outlet_to)) {
        stockSell[j.outlet_to] += (+j.amount_sell_to || +j.amount_sell);
        stockBuy[j.outlet_to] += +j.amount_buy;
      }
    }
    if ((op === "Каса" || op === "Каса б/г") && j.outlet_from && stockSell.hasOwnProperty(j.outlet_from)) {
      stockSell[j.outlet_from] -= (+j.amount_cash + +j.amount_cashless);
      stockBuy[j.outlet_from] -= +j.amount_buy;
    }
    if (["Спецціна", "Списання", "Списання (грн)", "Взяв додому"].includes(op) && j.outlet_from && stockSell.hasOwnProperty(j.outlet_from)) {
      stockSell[j.outlet_from] -= +j.amount_sell;
      stockBuy[j.outlet_from] -= +j.amount_buy;
    }
  });

  const opButtonsHtml = typeof getOpButtonsHtml === "function" ? getOpButtonsHtml("home") : "";

  const cashCards = Object.entries(cashMap).map(([name, val]) => `
    <div class="card">
      <div class="card-title">Гаманець: ${name}</div>
      <div class="card-val">${val.toFixed(0)} грн</div>
    </div>`).join("");

  const stockCards = outlets.map(o => {
    const pr = getOutletPrice(o.name);
    const s = Math.max(0, stockSell[o.name]);
    const kg = pr > 0 ? (s / pr).toFixed(1) : 0;
    return `
      <div class="card">
        <div class="card-title">Залишок: ${o.name}</div>
        <div class="card-val">${s.toFixed(0)} грн</div>
        <div class="card-sub">≈ ${kg} кг (ціна ${pr} грн/кг)</div>
      </div>`;
  }).join("");

  const homeDashEl = document.getElementById("homeDash");
  if (homeDashEl) {
    homeDashEl.innerHTML = `
      ${opButtonsHtml}
      <div class="grid">${cashCards}${stockCards}</div>`;
  }
}

function openDraftsFromMobAlert() {
  if (typeof showTab === "function") {
    const btnJo = document.getElementById("btnNavJo");
    showTab("tabJournal", btnJo);
  }
  if (typeof joFilters !== "undefined") {
    joFilters.dateFrom = "";
    joFilters.dateTo = "";
    joFilters.exactDate = "";
    joFilters.cols = {};
  }
  const stEl = document.getElementById("fStatus");
  if (stEl) {
    stEl.value = "draft";
  }
  if (typeof renderJournal === "function") {
    renderJournal();
  }
}
