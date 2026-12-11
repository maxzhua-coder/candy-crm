let activeSetTab = "stUsers";

function showSetTab(id, btn) {
  activeSetTab = id;
  editUsersMode = false; editOutletsMode = false; editPricesMode = false;
  editSellersMode = false; editRatesMode = false;
  renderSettings();
}

function renderSettings() {
  document.getElementById("tabSet").innerHTML = `
    <div class="set-layout">
      <div class="set-menu">
        <button class="${activeSetTab==='stUsers'?'active':''}" onclick="showSetTab('stUsers', this)">Користувачі</button>
        <button class="${activeSetTab==='stOutlets'?'active':''}" onclick="showSetTab('stOutlets', this)">Торгові точки</button>
        <button class="${activeSetTab==='stSellers'?'active':''}" onclick="showSetTab('stSellers', this)">Продавці</button>
        <button class="${activeSetTab==='stSuppliers'?'active':''}" onclick="showSetTab('stSuppliers', this)">Постачальники</button>
        <button class="${activeSetTab==='stExpenses'?'active':''}" onclick="showSetTab('stExpenses', this)">Види витрат</button>
      </div>
      <div>
        <div id="stUsers" class="card ${activeSetTab==='stUsers'?'':'hidden'}">${renderUsersTab()}</div>
        <div id="stOutlets" class="card ${activeSetTab==='stOutlets'?'':'hidden'}">${renderOutletsTab()}</div>
        <div id="stSellers" class="card ${activeSetTab==='stSellers'?'':'hidden'}">${renderSellersTab()}</div>
        <div id="stSuppliers" class="card ${activeSetTab==='stSuppliers'?'':'hidden'}">${renderSuppliersTab()}</div>
        <div id="stExpenses" class="card ${activeSetTab==='stExpenses'?'':'hidden'}">${renderExpensesTab()}</div>
      </div>
    </div>`;
}
