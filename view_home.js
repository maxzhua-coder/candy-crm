function renderDashboard() {
  const posted = journal.filter(j => j.status === "posted");
  const drafts = journal.filter(j => j.status === "draft").length;
  document.getElementById("draftBadge").innerText = drafts > 0 ? `(${drafts})` : "";
  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const payOps = ["Аванс під товар", "Оплата постачальнику"];

  const advGroups = new Map();
  posted.forEach(j => {
    if (j.link_group && payOps.includes(j.op_type)) {
      const cur = advGroups.get(j.link_group) || { advTotal: 0, invoices: [] };
      cur.advTotal += (+j.amount_cash || 0);
      advGroups.set(j.link_group, cur);
    }
  });
  posted.forEach(j => {
    if (j.link_group && advGroups.has(j.link_group) && buyOps.includes(j.op_type)) {
      advGroups.get(j.link_group).invoices.push(j);
    }
  });

  const invAdvCovered = new Map();
  advGroups.forEach(grp => {
    let pool = +grp.advTotal.toFixed(2);
    const sortedInvs = grp.invoices.slice().sort((a, b) => (a.op_date || "").localeCompare(b.op_date || "") || (a.id - b.id));
    sortedInvs.forEach(inv => {
      const amt = +(+inv.amount_buy || 0).toFixed(2);
      const cov = +Math.min(amt, pool).toFixed(2);
      pool = +(pool - cov).toFixed(2);
      invAdvCovered.set(inv.id, cov);
    });
  });

  let totalCash = 0, cashHtml = "";
  users.forEach(u => {
    const p = u.display_name;
    let c = 0;
    posted.forEach(j => {
      if (j.responsible === p && ["Каса", "Каса б/г", "Спецціна", "Повернення боргу", "Стартовий залишок грошей"].includes(j.op_type)) {
        c += (+j.amount_cash + +j.amount_cashless);
      }
      if (j.outlet_to === p && j.op_type === "Передача готівки") {
        c += +j.amount_cash;
      }
      if (j.responsible === p && ["Витрата", "Виплата ЗП", "Виведення прибутку", "Виведення коштів", "Аванс під товар", "Оплата постачальнику"].includes(j.op_type)) {
        c -= +j.amount_cash;
      }
      if (j.responsible === p && buyOps.includes(j.op_type)) {
        const covered = invAdvCovered.get(j.id) || 0;
        const netPaid = Math.max(0, (+j.amount_buy || 0) - covered);
        c -= netPaid;
      }
      if (j.outlet_from === p && j.op_type === "Передача готівки") {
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
    const wMap = users.map(u => {
      const p = u.display_name;
      const sumW = posted
        .filter(j => j.responsible === p && ["Виведення коштів", "Виведення прибутку"].includes(j.op_type))
        .reduce((acc, j) => acc + (+j.amount_cash || 0), 0);
      return { name: p, sum: +sumW.toFixed(2) };
    });
    const maxW = Math.max(...wMap.map(x => x.sum), 0);
    const totalW = wMap.reduce((acc, x) => acc + x.sum, 0);
    if (totalW > 0) {
      const rowsW = wMap.map(x => {
        const diff = +(maxW - x.sum).toFixed(2);
        const badge = diff > 0
          ? `<span style="color:#16a34a; font-weight:700;"> (довивести: +${diff.toFixed(0)} грн)</span>`
          : `<span style="color:#64748b;"> (макс.)</span>`;
        return `<div style="display:flex; justify-content:space-between; font-size:13px; margin-top:4px;"><span><b>${x.name}:</b> ${x.sum.toFixed(0)} грн</span><span>${badge}</span></div>`;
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
