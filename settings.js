let activeSetTab = "stUsers";

function showSetTab(id, btn) {
  activeSetTab = id;
  ["stUsers", "stOutlets", "stSellers", "stSuppliers", "stExpenses"].forEach(t => {
    document.getElementById(t).classList.add("hidden");
  });
  document.getElementById(id).classList.remove("hidden");
  document.querySelectorAll(".set-menu button").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
}

function renderSettings() {
  const uRows = users.map(u => `<tr><td>${u.display_name}</td><td>${u.username}</td><td>${u.role==='admin'?'Адмін':'Партнер'}</td></tr>`).join("");
  const ttRows = outlets.map(o => `<tr><td><b>${o.name}</b></td><td>${o.base_price} грн</td><td>${o.has_cashless?'Так':'Ні'}</td><td>${o.default_seller||'-'}</td></tr>`).join("");
  const selRows = sellers.map(s => {
    const r = rates.find(rt => rt.seller_id === s.id);
    const rateTxt = r ? `${r.fixed_rate} грн + ${r.percent_rate}% (з ${r.effective_date})` : "Не задано";
    return `<tr><td><b>${s.name}</b></td><td>${rateTxt}</td></tr>`;
  }).join("");
  const supRows = suppliers.map(s => `<tr><td>${s.name}</td></tr>`).join("");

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
        <div id="stUsers" class="card ${activeSetTab==='stUsers'?'':'hidden'}">
          <h3>Користувачі системи</h3>
          <table><tr><th>Ім'я</th><th>Логін</th><th>Роль</th></tr>${uRows}</table><hr>
          <div class="row2"><input id="nuName" placeholder="Ім'я (напр. Олександр)"><input id="nuLogin" placeholder="Логін"></div>
          <div class="row2" style="margin-top:8px"><input id="nuPass" placeholder="Пароль"><select id="nuRole"><option value="partner">Партнер (Чернетки і Звіти)</option><option value="admin">Адміністратор (Повний доступ)</option></select></div>
          <button class="btn btn-blue" style="margin-top:8px" onclick="addUser()">+ Додати користувача</button>
        </div>
        <div id="stOutlets" class="card ${activeSetTab==='stOutlets'?'':'hidden'}">
          <h3>Торгові точки</h3>
          <table><tr><th>Назва</th><th>Ціна/кг</th><th>Безготівка</th><th>Продавець за зам.</th></tr>${ttRows}</table><hr>
          <div class="row2"><input id="newTtName" placeholder="Назва ТТ"><input id="newTtPrice" type="number" value="189" placeholder="Ціна кг"></div>
          <div class="row2" style="margin-top:8px"><select id="newTtCashless"><option value="true">Є безготівка</option><option value="false">Без безготівки</option></select><input id="newTtSeller" placeholder="Продавець за зам. (необов.)"></div>
          <button class="btn btn-blue" style="margin-top:8px" onclick="addOutlet()">+ Додати точку</button>
        </div>

        <div id="stSellers" class="card ${activeSetTab==='stSellers'?'':'hidden'}">
          <h3>Продавці та мотивація</h3>
          <table><tr><th>Ім'я</th><th>Актуальна ставка</th></tr>${selRows}</table><hr>
          <div class="row2"><input id="newSeller" placeholder="Ім'я нового продавця"><button class="btn btn-blue" onclick="addSimple('sellers','newSeller')">+ Додати продавця</button></div><hr>
          <h4>Задати / змінити ставку ЗП</h4>
          <div class="row2"><select id="rateSeller">${sellers.map(s=>`<option value="${s.id}">${s.name}</option>`).join("")}</select><input id="rateDate" type="date" value="${new Date().toISOString().slice(0,10)}"></div>
          <div class="row2" style="margin-top:8px"><input id="rateFixed" type="number" placeholder="Ставка за вихід (грн)"><input id="ratePct" type="number" placeholder="% від каси"></div>
          <button class="btn btn-green" style="margin-top:8px" onclick="addRate()">Зберегти ставку</button>
        </div>

        <div id="stSuppliers" class="card ${activeSetTab==='stSuppliers'?'':'hidden'}">
          <h3>Постачальники</h3>
          <table><tr><th>Назва постачальника</th></tr>${supRows}</table><hr>
          <div class="row2"><input id="newSup" placeholder="Назва постачальника"><button class="btn btn-blue" onclick="addSimple('suppliers','newSup')">+ Додати постачальника</button></div>
        </div>

        <div id="stExpenses" class="card ${activeSetTab==='stExpenses'?'':'hidden'}">
          <h3>Види витрат та постійні місячні тарифи</h3>
          <p style="font-size:12px; color:#64748b">Тут додаються категорії поточних витрат (пакети, бензин) та фіксована оренда з датою початку дії.</p>
          <div class="row2"><input id="newCat" placeholder="Нова категорія витрат"><button class="btn btn-blue" onclick="addSimple('expense_categories','newCat')">+ Категорія</button></div><hr>
          <h4>Фіксована місячна витрата (Оренда / Податок)</h4>
          <div class="row2"><select id="fixTt"><option value="">Загальні (на всі ТТ)</option>${outlets.map(o=>`<option value="${o.id}">${o.name}</option>`).join("")}</select><input id="fixCat" value="Оренда" placeholder="Назва"></div>
          <div class="row2" style="margin-top:8px"><input id="fixSum" type="number" placeholder="Сума на місяць (грн)"><input id="fixDate" type="date" value="${new Date().toISOString().slice(0,8)}01"></div>
          <button class="btn btn-green" style="margin-top:8px" onclick="addFixedExp()">Зберегти місячний тариф</button>
        </div>
      </div>
    </div>`;
}

async function addUser() {
  const display_name = document.getElementById("nuName").value.trim(), username = document.getElementById("nuLogin").value.trim(), password = document.getElementById("nuPass").value.trim(), role = document.getElementById("nuRole").value;
  if (display_name && username && password) { await db.from("users").insert({ display_name, username, password, role }); loadAll(); }
}

async function addOutlet() {
  const name = document.getElementById("newTtName").value.trim(), base_price = +document.getElementById("newTtPrice").value, has_cashless = document.getElementById("newTtCashless").value === "true", default_seller = document.getElementById("newTtSeller").value.trim() || null;
  if (name) { await db.from("outlets").insert({ name, base_price, has_cashless, default_seller }); loadAll(); }
}

async function addSimple(table, inpId) {
  const name = document.getElementById(inpId).value.trim();
  if (name) { await db.from(table).insert({ name }); loadAll(); }
}

async function addRate() {
  const seller_id = +document.getElementById("rateSeller").value, effective_date = document.getElementById("rateDate").value, fixed_rate = +document.getElementById("rateFixed").value, percent_rate = +document.getElementById("ratePct").value;
  if (seller_id) { await db.from("salary_rates").insert({ seller_id, effective_date, fixed_rate, percent_rate }); loadAll(); }
}

async function addFixedExp() {
  const oVal = document.getElementById("fixTt").value, outlet_id = oVal ? +oVal : null, category_name = document.getElementById("fixCat").value.trim(), monthly_amount = +document.getElementById("fixSum").value, effective_date = document.getElementById("fixDate").value;
  if (category_name && monthly_amount > 0) { await db.from("fixed_expenses").insert({ outlet_id, category_name, monthly_amount, effective_date }); alert("Місячний тариф збережено!"); loadAll(); }
}
