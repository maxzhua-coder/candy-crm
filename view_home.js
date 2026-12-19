function showTab(tabId, btn) {
  const allTabs = ["tabHome", "tabJournal", "tabDaily", "tabDebts", "tabSalary", "tabSet"];
  allTabs.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle("hidden", id !== tabId);
  });

  document.querySelectorAll(".nav button").forEach(b => b.classList.remove("active"));
  if (btn) {
    btn.classList.add("active");
  } else {
    const mapBtn = {
      tabHome: "btnTabHome",
      tabJournal: "btnTabJournal",
      tabDaily: "btnTabDaily",
      tabDebts: "btnTabDebts",
      tabSalary: "btnTabSalary",
      tabSet: "btnTabSet"
    };
    const targetBtn = document.getElementById(mapBtn[tabId]);
    if (targetBtn) targetBtn.classList.add("active");
  }

  if (tabId === "tabHome" && typeof renderDashboard === "function") renderDashboard();
  if (tabId === "tabJournal" && typeof renderJournal === "function") renderJournal();
  if (tabId === "tabDaily" && typeof renderDailyReport === "function") renderDailyReport();
  if (tabId === "tabDebts" && typeof renderDebts === "function") renderDebts();
  if (tabId === "tabSalary" && typeof renderSalary === "function") renderSalary();
  if (tabId === "tabSet" && typeof renderSettings === "function") renderSettings();
}

function updateDraftAlertsUI() {
  const draftCount = Array.isArray(journal) ? journal.filter(j => j.status === "draft").length : 0;

  const pcDot = document.getElementById("pcDraftDot");
  if (pcDot) {
    if (draftCount > 0) {
      pcDot.classList.remove("hidden");
      pcDot.title = `Непроведених документів: ${draftCount}`;
    } else {
      pcDot.classList.add("hidden");
      pcDot.title = "";
    }
  }

  const mobBanner = document.getElementById("mobDraftBanner");
  if (mobBanner) {
    if (draftCount > 0) {
      mobBanner.classList.remove("hidden");
      mobBanner.classList.add("is-visible");
    } else {
      mobBanner.classList.add("hidden");
      mobBanner.classList.remove("is-visible");
    }
  }
}

function openMobDraftsInJo() {
  if (typeof showTab === "function") {
    const btnJo = document.getElementById("btnTabJournal");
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

function renderAll() {
  if (typeof renderDashboard === "function") renderDashboard();
  if (typeof renderJournal === "function") renderJournal();
  if (typeof renderDailyReport === "function") renderDailyReport();
  if (typeof renderDebts === "function") renderDebts();
  if (typeof renderSalary === "function") renderSalary();
  if (typeof renderSettings === "function") renderSettings();
  if (typeof updateDraftAlertsUI === "function") updateDraftAlertsUI();
}

function renderDashboard() {
  const container = document.getElementById("tabHome");
  if (!container) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const posted = Array.isArray(journal) ? journal.filter(j => j.status === "posted") : [];

  updateDraftAlertsUI();

  let cashMap = {};
  (users || []).forEach(u => {
    cashMap[u.display_name] = 0;
  });

  const startData = typeof getAppStartBalanceConfig === "function" ? getAppStartBalanceConfig() : null;
  if (startData && startData.wallets) {
    Object.keys(startData.wallets).forEach(uName => {
      if (cashMap.hasOwnProperty(uName)) {
        cashMap[uName] += (+startData.wallets[uName] || 0);
      }
    });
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
        cashMap[p] += (+j.amount_cash || 0) + (+j.amount_cashless || 0);
      }
      if (["Витрата", "Виплата ЗП", ...withdrawOps, ...payOps].includes(op)) {
        cashMap[p] -= (+j.amount_cash || 0);
      }
      if (buyOps.includes(op) && p !== "Борг" && p !== "Аванс") {
        cashMap[p] -= (+j.amount_buy || 0);
      }
      if (transferOps.includes(op)) {
        cashMap[p] -= (+j.amount_cash || 0);
      }
    }
    if (transferOps.includes(op) && j.outlet_to && cashMap.hasOwnProperty(j.outlet_to)) {
      cashMap[j.outlet_to] += (+j.amount_cash || 0);
    }
  });

  let stockSell = {}, stockBuy = {};
  (outlets || []).forEach(o => {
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
      stockSell[j.outlet_to] += (+j.amount_sell || 0);
      stockBuy[j.outlet_to] += (+j.amount_buy || 0);
    }
    if (op === "Переміщення" || op === "Переміщення (грн)") {
      if (j.outlet_from && stockSell.hasOwnProperty(j.outlet_from)) {
        stockSell[j.outlet_from] -= (+j.amount_sell || 0);
        stockBuy[j.outlet_from] -= (+j.amount_buy || 0);
      }
      if (j.outlet_to && stockSell.hasOwnProperty(j.outlet_to)) {
        stockSell[j.outlet_to] += (+j.amount_sell_to || +j.amount_sell || 0);
        stockBuy[j.outlet_to] += (+j.amount_buy || 0);
      }
    }
    if ((op === "Каса" || op === "Каса б/г") && j.outlet_from && stockSell.hasOwnProperty(j.outlet_from)) {
      stockSell[j.outlet_from] -= ((+j.amount_cash || 0) + (+j.amount_cashless || 0));
      stockBuy[j.outlet_from] -= (+j.amount_buy || 0);
    }
    if (["Спецціна", "Списання", "Списання (грн)", "Взяв додому"].includes(op) && j.outlet_from && stockSell.hasOwnProperty(j.outlet_from)) {
      stockSell[j.outlet_from] -= (+j.amount_sell || 0);
      stockBuy[j.outlet_from] -= (+j.amount_buy || 0);
    }
  });

  const opButtonsHtml = typeof getOpButtonsHtml === "function" ? getOpButtonsHtml("home") : "";
  const mobBottomPad = (isMob && typeof getUserMobOpPosition === "function" && getUserMobOpPosition() === "bottom")
    ? "padding-bottom:76px;"
    : "";

  const cashCards = Object.entries(cashMap).map(([name, val]) => `
    <div class="card">
      <div class="card-title">Гаманець: ${name}</div>
      <div class="card-val">${val.toFixed(0)} грн</div>
    </div>`).join("");

  const stockCards = (outlets || []).map(o => {
    const pr = typeof getOutletPrice === "function" ? getOutletPrice(o.name) : 0;
    const s = Math.max(0, stockSell[o.name]);
    const kg = pr > 0 ? (s / pr).toFixed(1) : 0;
    return `
      <div class="card">
        <div class="card-title">Залишок: ${o.name}</div>
        <div class="card-val">${s.toFixed(0)} грн</div>
        <div class="card-sub">≈ ${kg} кг (ціна ${pr} грн/кг)</div>
      </div>`;
  }).join("");

  container.innerHTML = `
    <div style="${mobBottomPad}">
      ${opButtonsHtml}
      <div class="grid">${cashCards}${stockCards}</div>
    </div>`;
}
