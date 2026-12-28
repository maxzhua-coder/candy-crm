let activeSetTab = "stUsers";

function isAnySettingsEditing() {
  return (typeof editUsersMode !== "undefined" && editUsersMode)
    || (typeof editOutletsMode !== "undefined" && editOutletsMode)
    || (typeof editPricesMode !== "undefined" && editPricesMode)
    || (typeof editSellersMode !== "undefined" && editSellersMode)
    || (typeof editRatesMode !== "undefined" && editRatesMode)
    || (typeof editSuppliersMode !== "undefined" && editSuppliersMode)
    || (typeof editExpensesMode !== "undefined" && editExpensesMode)
    || (typeof editProductsMode !== "undefined" && editProductsMode)
    || (typeof startBalanceDirty !== "undefined" && startBalanceDirty);
}

function hasAnySettingsChanges() {
  if (typeof editUsersMode !== "undefined" && editUsersMode && typeof hasUsersChanges === "function" && hasUsersChanges()) return true;
  if (typeof editOutletsMode !== "undefined" && editOutletsMode && typeof hasOutletsChanges === "function" && hasOutletsChanges()) return true;
  if (typeof editPricesMode !== "undefined" && editPricesMode && typeof hasPricesChanges === "function" && hasPricesChanges()) return true;
  if (typeof editSellersMode !== "undefined" && editSellersMode && typeof hasSellersChanges === "function" && hasSellersChanges()) return true;
  if (typeof editRatesMode !== "undefined" && editRatesMode && typeof hasRatesChanges === "function" && hasRatesChanges()) return true;
  if (typeof editSuppliersMode !== "undefined" && editSuppliersMode && typeof hasSuppliersChanges === "function" && hasSuppliersChanges()) return true;
  if (typeof editExpensesMode !== "undefined" && editExpensesMode && typeof hasExpensesChanges === "function" && hasExpensesChanges()) return true;
  if (typeof editProductsMode !== "undefined" && editProductsMode && typeof hasProductsChanges === "function" && hasProductsChanges()) return true;
  if (typeof startBalanceDirty !== "undefined" && startBalanceDirty) return true;
  return false;
}

function resetAllSettingsEditModes() {
  if (typeof editUsersMode !== "undefined") { editUsersMode = false; if (typeof draftUsers !== "undefined") draftUsers = null; }
  if (typeof editOutletsMode !== "undefined") { editOutletsMode = false; if (typeof draftOutlets !== "undefined") draftOutlets = null; }
  if (typeof editPricesMode !== "undefined") { editPricesMode = false; if (typeof draftPrices !== "undefined") draftPrices = null; }
  if (typeof editSellersMode !== "undefined") { editSellersMode = false; if (typeof draftSellers !== "undefined") draftSellers = null; }
  if (typeof editRatesMode !== "undefined") { editRatesMode = false; if (typeof draftRates !== "undefined") draftRates = null; }
  if (typeof editSuppliersMode !== "undefined") { editSuppliersMode = false; if (typeof draftSuppliers !== "undefined") draftSuppliers = null; }
  if (typeof editExpensesMode !== "undefined") { editExpensesMode = false; if (typeof draftExpenses !== "undefined") draftExpenses = null; }
  if (typeof editProductsMode !== "undefined") { editProductsMode = false; if (typeof draftProducts !== "undefined") draftProducts = null; }
  if (typeof startBalanceDirty !== "undefined") { startBalanceDirty = false; }
}

async function saveActiveSettingsEdits() {
  if (typeof editUsersMode !== "undefined" && editUsersMode && typeof saveAllUsers === "function") await saveAllUsers();
  if (typeof editOutletsMode !== "undefined" && editOutletsMode && typeof saveAllOutlets === "function") await saveAllOutlets();
  if (typeof editPricesMode !== "undefined" && editPricesMode && typeof saveAllPrices === "function") await saveAllPrices();
  if (typeof editSellersMode !== "undefined" && editSellersMode && typeof saveAllSellers === "function") await saveAllSellers();
  if (typeof editRatesMode !== "undefined" && editRatesMode && typeof saveAllRates === "function") await saveAllRates();
  if (typeof editSuppliersMode !== "undefined" && editSuppliersMode && typeof saveAllSuppliers === "function") await saveAllSuppliers();
  if (typeof editExpensesMode !== "undefined" && editExpensesMode && typeof saveAllExpenses === "function") await saveAllExpenses();
  if (typeof editProductsMode !== "undefined" && editProductsMode && typeof saveAllProducts === "function") await saveAllProducts();
  if (typeof startBalanceDirty !== "undefined" && startBalanceDirty && typeof saveStartBalanceFromPage === "function") {
    saveStartBalanceFromPage(true);
  }
}

function showSetTab(id, btn) {
  if (id === activeSetTab) return;

  if (isAnySettingsEditing() && hasAnySettingsChanges()) {
    openAppModal({
      title: "Зберегти зміни?",
      bodyHtml: `<p style="margin:0; font-size:14px;">Ви внесли зміни на сторінці. Зберегти їх перед переходом?</p>`,
      buttons: [
        {
          text: "Так",
          type: "green",
          primary: true,
          onClick: async () => {
            closeAppModal();
            await saveActiveSettingsEdits();
            if (!isAnySettingsEditing()) {
              activeSetTab = id;
              renderSettings();
            }
          }
        },
        {
          text: "Ні",
          type: "red",
          onClick: () => {
            closeAppModal();
            resetAllSettingsEditModes();
            activeSetTab = id;
            renderSettings();
          }
        },
        {
          text: "Відміна",
          type: "gray",
          onClick: () => {
            closeAppModal();
          }
        }
      ]
    });
    return;
  }

  resetAllSettingsEditModes();
  activeSetTab = id;
  renderSettings();
}

function renderSettings() {
  const tabSetEl = document.getElementById("tabSet");
  if (!tabSetEl) return;

  const oldMenu = tabSetEl.querySelector(".set-menu");
  const prevScrollLeft = oldMenu ? oldMenu.scrollLeft : 0;

  const isAdmin = curUser && curUser.role === "admin";
  if (!isAdmin && (activeSetTab === "stStartBalance" || activeSetTab === "stArchiveImport")) {
    activeSetTab = "stUsers";
  }

  const unmappedCount = (isAdmin && typeof getUnmappedExpenseItems === "function") ? getUnmappedExpenseItems().length : 0;
  const redDot = unmappedCount > 0 ? ` <span style="color:#ef4444; font-size:14px; font-weight:900;">●</span>` : "";

  const startBalBtn = isAdmin
    ? `<button type="button" class="${activeSetTab==='stStartBalance'?'active':''}" style="border-top:1px solid #cbd5e1; margin-top:4px; padding-top:10px; ${activeSetTab==='stStartBalance'?'':'color:#1e3a8a;'}" onclick="showSetTab('stStartBalance', this)">🔒 Старт обліку</button>`
    : "";

  const archiveBtn = isAdmin
    ? `<button type="button" class="${activeSetTab==='stArchiveImport'?'active':''}" style="${activeSetTab==='stArchiveImport'?'':'color:#334155;'}" onclick="showSetTab('stArchiveImport', this)">📦 Архів</button>`
    : "";

  const startBalCard = isAdmin
    ? `<div id="stStartBalance" class="card ${activeSetTab==='stStartBalance'?'':'hidden'}">${typeof renderStartBalanceTab === 'function' ? renderStartBalanceTab() : ''}</div>`
    : "";

  const archiveCard = isAdmin
    ? `<div id="stArchiveImport" class="card ${activeSetTab==='stArchiveImport'?'':'hidden'}">${typeof renderArchiveImportTab === 'function' ? renderArchiveImportTab() : ''}</div>`
    : "";

  tabSetEl.innerHTML = `
    <div class="set-layout">
      <div class="set-menu">
        <button class="${activeSetTab==='stUsers'?'active':''}" onclick="showSetTab('stUsers', this)">Користувачі</button>
        <button class="${activeSetTab==='stOutlets'?'active':''}" onclick="showSetTab('stOutlets', this)">Торгові точки</button>
        <button class="${activeSetTab==='stSellers'?'active':''}" onclick="showSetTab('stSellers', this)">Продавці</button>
        <button class="${activeSetTab==='stSuppliers'?'active':''}" onclick="showSetTab('stSuppliers', this)">Постачальники</button>
        <button class="${activeSetTab==='stProducts'?'active':''}" onclick="showSetTab('stProducts', this)">Номенклатура</button>
        <button class="${activeSetTab==='stExpenses'?'active':''}" onclick="showSetTab('stExpenses', this)">Види витрат${redDot}</button>
        ${startBalBtn}
        ${archiveBtn}
      </div>
      <div style="min-width:0;">
        <div id="stUsers" class="card ${activeSetTab==='stUsers'?'':'hidden'}">${renderUsersTab()}</div>
        <div id="stOutlets" class="card ${activeSetTab==='stOutlets'?'':'hidden'}">${renderOutletsTab()}</div>
        <div id="stSellers" class="card ${activeSetTab==='stSellers'?'':'hidden'}">${renderSellersTab()}</div>
        <div id="stSuppliers" class="card ${activeSetTab==='stSuppliers'?'':'hidden'}">${renderSuppliersTab()}</div>
        <div id="stProducts" class="card ${activeSetTab==='stProducts'?'':'hidden'}">${typeof renderProductsTab === 'function' ? renderProductsTab() : ''}</div>
        <div id="stExpenses" class="card ${activeSetTab==='stExpenses'?'':'hidden'}">${renderExpensesTab()}</div>
        ${startBalCard}
        ${archiveCard}
      </div>
    </div>`;

  const newMenu = tabSetEl.querySelector(".set-menu");
  if (newMenu) {
    newMenu.scrollLeft = prevScrollLeft;
    const activeBtn = newMenu.querySelector("button.active");
    if (activeBtn && typeof activeBtn.scrollIntoView === "function") {
      activeBtn.scrollIntoView({ behavior: "auto", block: "nearest", inline: "nearest" });
    }
  }

  if (activeSetTab === "stArchiveImport" && typeof loadArchiveStats === "function") {
    loadArchiveStats();
  }

  if (typeof updateExpensesAlertBadges === "function") {
    updateExpensesAlertBadges();
  }
}
