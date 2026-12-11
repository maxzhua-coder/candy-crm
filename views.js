function renderDashboard() {
  const posted = journal.filter(j => j.status === "posted");
  const drafts = journal.filter(j => j.status === "draft").length;
  document.getElementById("draftBadge").innerText = drafts > 0 ? `(${drafts})` : "";

  let totalCash = 0, cashHtml = "";
  users.forEach(u => {
    const p = u.display_name;
    let c = 0;
    posted.forEach(j => {
      if (j.responsible === p && ["Каса", "Спецціна", "Повернення боргу", "Стартовий залишок грошей"].includes(j.op_type)) c += (+j.amount_cash + +j.amount_cashless);
      if (j.outlet_to === p && j.op_type === "Передача готівки") c += +j.amount_cash;
      if (j.responsible === p && ["Витрата", "Виплата ЗП", "Виведення прибутку", "Аванс під товар", "Оплата постачальнику"].includes(j.op_type)) c -= +j.amount_cash;
      if (j.responsible === p && j.op_type === "Закупівля" && j.payment_status === "paid") c -= +j.amount_buy;
      if (j.outlet_from === p && j.op_type === "Передача готівки") c -= +j.amount_cash;
    });
    totalCash += c;
    if (users.length > 1) cashHtml += `<div class="card"><div class="card-title">Гаманець: ${p}</div><div class="card-val">${c.toFixed(2)} грн</div></div>`;
  });
  cashHtml += `<div class="card" style="background:#eff6ff"><div class="card-title">Загальний кеш бізнесу</div><div class="card-val" style="color:#1d4ed8">${totalCash.toFixed(2)} грн</div></div>`;
  document.getElementById("cashCards").innerHTML = cashHtml;

  let ttHtml = "";
  outlets.forEach(t => {
    let s = 0, b = 0;
    posted.forEach(j => {
      if (j.outlet_to === t.name && ["Закупівля", "Стартовий залишок товару"].includes(j.op_type)) { s += +j.amount_sell; b += +j.amount_buy; }
      if (j.outlet_to === t.name && j.op_type === "Переміщення") { s += (+j.amount_sell_to || +j.amount_sell); b += +j.amount_buy; }
      if (j.outlet_from === t.name && j.op_type === "Каса") { s -= (+j.amount_cash + +j.amount_cashless); b -= +j.amount_buy; }
      if (j.outlet_from === t.name && ["Переміщення", "Спецціна", "Списання", "Взяв додому"].includes(j.op_type)) { s -= +j.amount_sell; b -= +j.amount_buy; }
    });
    const m = b > 0 ? ((s / b - 1) * 100).toFixed(1) : "0.0";
    ttHtml += `<div class="card"><div class="card-title">${t.name} (${t.base_price} грн/кг)</div><div class="card-val">${s.toFixed(0)} грн</div><div class="card-sub">Закупівля: ${b.toFixed(0)} грн | Націнка: ${m}%</div></div>`;
  });
  document.getElementById("ttCards").innerHTML = ttHtml;
}

function renderJournal() {
  const st = document.getElementById("fStatus").value;
  const rows = journal.filter(j => st === "all" || j.status === st);
  let html = `<tr><th>ID</th><th>Дата</th><th>Дія</th><th>Звідки / ТТ</th><th>Куди / Постач.</th><th>Сума</th><th>Відповід.</th><th>Дії</th></tr>`;
  rows.forEach(j => {
    const sum = +j.amount_cash + +j.amount_cashless + (j.op_type === "Закупівля" ? +j.amount_buy : 0);
    let btns = "";
    if (curUser.role === "admin") {
      if (j.status !== "posted") btns += `<button class="btn btn-green" style="padding:3px 7px" onclick="setStatus(${j.id},'posted')">Провести</button> `;
      if (j.status !== "deleted") btns += `<button class="btn btn-red" style="padding:3px 7px" onclick="setStatus(${j.id},'deleted')">Вид.</button>`;
    }
    html += `<tr class="${j.status}"><td>${j.id}</td><td>${j.op_date}</td><td><b>${j.op_type}</b><br><small>${j.comment||""}</small></td><td>${j.outlet_from||""}</td><td>${j.outlet_to||j.supplier||j.seller||""}</td><td>${sum.toFixed(2)}</td><td>${j.responsible||""}</td><td>${btns}</td></tr>`;
  });
  document.getElementById("jTable").innerHTML = html;
}

async function setStatus(id, status) {
  await db.from("journal").update({ status }).eq("id", id);
  loadAll();
}

function renderCalc() {
  const posted = journal.filter(j => j.status === "posted");
  let supHtml = "";
  suppliers.forEach(s => {
    let bal = 0;
    posted.forEach(j => {
      if (j.supplier === s.name && j.op_type === "Закупівля" && j.payment_status === "debt") bal -= +j.amount_buy;
      if (j.supplier === s.name && ["Аванс під товар", "Оплата постачальнику"].includes(j.op_type)) bal += +j.amount_cash;
    });
    supHtml += `<div style="padding:6px 0; border-bottom:1px solid #eee"><b>${s.name}:</b> <span style="color:${bal<0?'red':'green'}">${bal.toFixed(2)} грн</span></div>`;
  });
  document.getElementById("supBalances").innerHTML = supHtml || "Немає постачальників";

  let selHtml = "";
  sellers.forEach(s => {
    let acc = 0, paid = 0;
    posted.forEach(j => {
      if (j.seller === s.name) acc += +j.salary_accrued;
      if (j.seller === s.name && j.op_type === "Виплата ЗП") paid += +j.amount_cash;
    });
    selHtml += `<div style="padding:6px 0; border-bottom:1px solid #eee"><b>${s.name}:</b> До виплати <b>${(acc - paid).toFixed(2)} грн</b></div>`;
  });
  document.getElementById("selBalances").innerHTML = selHtml || "Немає продавців";
}

function renderSettings() {
  document.getElementById("setOutlets").innerHTML = outlets.map(o => `<div>• <b>${o.name}</b> — ${o.base_price} грн/кг</div>`).join("");
  document.getElementById("rateSeller").innerHTML = sellers.map(s => `<option value="${s.id}">${s.name}</option>`).join("");
}

async function addOutlet() {
  const name = document.getElementById("newTtName").value.trim();
  const base_price = +document.getElementById("newTtPrice").value;
  const has_cashless = document.getElementById("newTtCashless").value === "true";
  if (name) { await db.from("outlets").insert({ name, base_price, has_cashless }); loadAll(); }
}

async function addSimple(table, inpId) {
  const name = document.getElementById(inpId).value.trim();
  if (name) { await db.from(table).insert({ name }); document.getElementById(inpId).value = ""; loadAll(); }
}

async function addRate() {
  const seller_id = +document.getElementById("rateSeller").value;
  const fixed_rate = +document.getElementById("rateFixed").value;
  const percent_rate = +document.getElementById("ratePct").value;
  await db.from("salary_rates").insert({ seller_id, effective_date: "2020-01-01", fixed_rate, percent_rate });
  alert("Ставку збережено!"); loadAll();
}
