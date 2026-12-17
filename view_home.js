function resolveTransferParties(j) {
  const sender = (j.responsible || j.outlet_from || "").trim();
  let recipient = (j.outlet_to || "").trim();
  if (!recipient && j.comment) {
    const m = String(j.comment).trim().match(/^→\s*([^/]+?)(?:\s*\/\/|$)/);
    if (m) recipient = m[1].trim();
  }
  return { sender, recipient };
}

function renderDashboard() {
  const posted = journal.filter(j => j.status === "posted");
  const drafts = journal.filter(j => j.status === "draft").length;
  document.getElementById("draftBadge").innerText = drafts > 0 ? `(${drafts})` : "";
  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const transferOps = ["Передача готівки", "Передача коштів"];
  const withdrawOps = ["Виведення коштів", "Виведення прибутку"];

  let totalCash = 0, cashHtml = "";
  users.forEach(u => {
    const p = u.display_name;
    let c = 0;
    posted.forEach(j => {
      if (j.responsible === p && ["Каса", "Каса б/г", "Спецціна", "Повернення боргу", "Стартовий залишок грошей"].includes(j.op_type)) c += (+j.amount_cash + +j.amount_cashless);
      if (j.responsible === p && ["Витрата", "Виплата ЗП", "Аванс під товар", "Оплата постачальнику"].includes(j.op_type)) c -= +j.amount_cash;
      if (j.responsible === p && withdrawOps.includes(j.op_type)) c -= +j.amount_cash;
      if (j.responsible === p && buyOps.includes(j.op_type)) c -= +j.amount_buy;
      if (transferOps.includes(j.op_type)) {
        const { sender, recipient } = resolveTransferParties(j);
        if (sender === p) c -= +j.amount_cash;
        if (recipient === p) c += +j.amount_cash;
      }
    });
    totalCash += c;
    if (users.length > 1) cashHtml += `<div class="card"><div class="card-title">Гаманець: ${p}</div><div class="card-val">${c.toFixed(2)} грн</div></div>`;
  });
  cashHtml += `<div class="card" style="background:#eff6ff"><div class="card-title">Загальний кеш бізнесу</div><div class="card-val" style="color:#1d4ed8">${totalCash.toFixed(2)} грн</div></div>`;

  let withdrawHtml = "";
  if (users.length > 1) {
    const wStats = users.map(u => {
      const p = u.display_name;
      let w = 0;
      posted.forEach(j => {
        if (j.responsible === p && withdrawOps.includes(j.op_type)) w += +j.amount_cash;
      });
      return { name: p, withdrawn: +w.toFixed(2) };
    });
    const maxWithdrawn = Math.max(...wStats.map(x => x.withdrawn));
    const totalWithdrawn = wStats.reduce((acc, x) => acc + x.withdrawn, 0);

    if (totalWithdrawn > 0) {
      const rowsHtml = wStats.map(x => {
        const diff = +(maxWithdrawn - x.withdrawn).toFixed(2);
        const statusTxt = diff > 0
          ? `<span style="color:#16a34a; font-weight:700;">до вирівнювання: +${formatJoNum(diff, 2)} грн</span>`
          : `<span style="color:#64748b;">максимум</span>`;
        return `<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:4px 0; border-bottom:1px solid #f1f5f9; font-size:13px;">
          <span><b>${x.name}:</b> ${formatJoNum(x.withdrawn, 2) || "0,00"} грн</span>
          <span>${statusTxt}</span>
        </div>`;
      }).join("");

      withdrawHtml = `
        <div class="grid">
          <div class="card">
            <div class="card-title">Виведено коштів партнерами (50/50)</div>
            ${rowsHtml}
          </div>
        </div>`;
    }
  }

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
    ${withdrawHtml}
    <div class="grid">${ttHtml}</div>`;
}
