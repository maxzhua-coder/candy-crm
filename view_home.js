function renderDashboard() {
  const posted = journal.filter(j => j.status === "posted");
  const drafts = journal.filter(j => j.status === "draft").length;
  document.getElementById("draftBadge").innerText = drafts > 0 ? `(${drafts})` : "";
  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];

  let totalCash = 0, cashHtml = "";
  users.forEach(u => {
    const p = u.display_name;
    let c = 0;
    posted.forEach(j => {
      if (j.responsible === p && ["Каса", "Каса б/г", "Спецціна", "Повернення боргу", "Стартовий залишок грошей"].includes(j.op_type)) c += (+j.amount_cash + +j.amount_cashless);
      if (j.outlet_to === p && j.op_type === "Передача готівки") c += +j.amount_cash;
      if (j.responsible === p && ["Витрата", "Виплата ЗП", "Виведення прибутку", "Аванс під товар", "Оплата постачальнику"].includes(j.op_type)) c -= +j.amount_cash;
      if (j.responsible === p && buyOps.includes(j.op_type)) c -= +j.amount_buy;
      if (j.outlet_from === p && j.op_type === "Передача готівки") c -= +j.amount_cash;
    });
    totalCash += c;
    if (users.length > 1) cashHtml += `<div class="card"><div class="card-title">Гаманець: ${p}</div><div class="card-val">${c.toFixed(2)} грн</div></div>`;
  });
  cashHtml += `<div class="card" style="background:#eff6ff"><div class="card-title">Загальний кеш бізнесу</div><div class="card-val" style="color:#1d4ed8">${totalCash.toFixed(2)} грн</div></div>`;

  let ttHtml = "";
  outlets.forEach(t => {
    let s = 0, b = 0;
    posted.forEach(j => {
      if (j.outlet_to === t.name && [...buyOps, "Стартовий залишок товару"].includes(j.op_type)) { s += +j.amount_sell; b += +j.amount_buy; }
      if (j.outlet_to === t.name && ["Переміщення", "Переміщення (грн)"].includes(j.op_type)) { s += (+j.amount_sell_to || +j.amount_sell); b += +j.amount_buy; }
      if (j.outlet_from === t.name && ["Каса", "Каса б/г"].includes(j.op_type)) { s -= (+j.amount_cash + +j.amount_cashless); b -= +j.amount_buy; }
      if (j.outlet_from === t.name && ["Переміщення", "Переміщення (грн)", "Спецціна", "Списання", "Взяв додому"].includes(j.op_type)) { s -= +j.amount_sell; b -= +j.amount_buy; }
    });
    const m = b > 0 ? ((s / b - 1) * 100).toFixed(1) : "0.0";
    const curPrice = getOutletPrice(t.name);
    ttHtml += `<div class="card"><div class="card-title">${t.name} (${curPrice} грн/кг)</div><div class="card-val">${s.toFixed(0)} грн</div><div class="card-sub">Закупівля: ${b.toFixed(0)} грн | Націнка: ${m}%</div></div>`;
  });

  document.getElementById("tabHome").innerHTML = `
    ${getOpButtonsHtml()}
    <div class="grid">${cashHtml}</div>
    <div class="grid">${ttHtml}</div>`;
}

function renderCalc() {
  const posted = journal.filter(j => j.status === "posted");
  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  let supHtml = "", selHtml = "";
  suppliers.forEach(s => {
    let bal = 0;
    posted.forEach(j => {
      if (j.supplier === s.name && buyOps.includes(j.op_type) && !j.responsible) bal -= +j.amount_buy;
      if (j.supplier === s.name && ["Аванс під товар", "Оплата постачальнику"].includes(j.op_type)) bal += +j.amount_cash;
    });
    supHtml += `<div style="padding:6px 0; border-bottom:1px solid #eee"><b>${s.name}:</b> <span style="color:${bal<0?'red':'green'}">${bal.toFixed(2)} грн</span></div>`;
  });
  sellers.forEach(s => {
    let acc = 0, paid = 0;
    posted.forEach(j => {
      if (j.seller === s.name) acc += +j.salary_accrued;
      if (j.seller === s.name && j.op_type === "Виплата ЗП") paid += +j.amount_cash;
    });
    selHtml += `<div style="padding:6px 0; border-bottom:1px solid #eee"><b>${s.name}:</b> До виплати <b>${(acc - paid).toFixed(2)} грн</b></div>`;
  });
  document.getElementById("tabCalc").innerHTML = `
    <div class="grid">
      <div class="card"><h3>Борги постачальникам</h3>${supHtml || "Немає постачальників"}</div>
      <div class="card"><h3>Зарплата продавців</h3>${selHtml || "Немає продавців"}</div>
    </div>`;
}
