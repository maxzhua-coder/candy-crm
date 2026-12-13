const JO_COLS_DEF = [
  { key: "date", label: "Дата", title: "Дата", filterType: "date" },
  { key: "op", label: "Операція", title: "Операція", filterType: "list" },
  { key: "tt1", label: "ТТ1", title: "ТТ1", filterType: "list" },
  { key: "tt2", label: "ТТ2", title: "ТТ2", filterType: "list" },
  { key: "resp", label: "Відповід.", title: "Відповід.", mobTitle: "Відп", filterType: "list" },
  { key: "sum", label: "Сума (грн)", title: "Сума<br>грн", filterType: "none" },
  { key: "seller", label: "Продавець", title: "Продавець", filterType: "list" },
  { key: "supplier", label: "Постачальник", title: "Постачальник", filterType: "list" },
  { key: "goods", label: "Прихід (кг/грн)", title: "Прихід<br>кг/грн", filterType: "none" },
  { key: "comment", label: "Коментар", title: "Коментар", filterType: "list" }
];

const JO_HATCH_MAP = {
  "Каса": ["tt2", "supplier", "goods"],
  "Закупівля": ["tt2", "seller"],
  "Переміщення": ["sum", "seller", "supplier"],
  "Витрата": ["tt2", "seller", "supplier", "goods"],
  "Виплата ЗП": ["tt1", "tt2", "supplier", "goods"]
};

let joFilters = {
  dateFrom: "",
  dateTo: "",
  exactDate: "",
  cols: {}
};

function getJoEntityInfo(name, type, isMob) {
  if (!name) return { text: "", color: "" };
  if (name === "Борг") return { text: '<b style="color:#dc2626">Борг</b>', color: "" };
  if (name === "Загальні витрати") return { text: name, color: "" };
  if (type === "tt") {
    const obj = allOutlets.find(o => o.name === name);
    if (obj) {
      return {
        text: (isMob && obj.short_name) ? obj.short_name : obj.name,
        color: obj.badge_color || ""
      };
    }
  } else if (type === "user") {
    const obj = allUsers.find(u => u.display_name === name);
    if (obj) {
      return {
        text: (isMob && obj.short_name) ? obj.short_name : obj.display_name,
        color: obj.badge_color || ""
      };
    }
  }
  return { text: name, color: "" };
}
function getJoRawFilterVal(j, key) {
  let v = "";
  if (key === "op") v = j.op_type || "";
  else if (key === "tt1") v = j.outlet_from || j.outlet_to || "";
  else if (key === "tt2") v = j.outlet_to || "";
  else if (key === "resp") v = (j.op_type === "Закупівля") ? (j.responsible || "Борг") : (j.responsible || "");
  else if (key === "seller") v = j.seller || "";
  else if (key === "supplier") v = j.supplier || "";
  else if (key === "comment") v = j.comment || "";
  return v.trim() === "" ? "(Порожньо)" : v.trim();
}

function getJoVisibleCols() {
  try {
    const saved = JSON.parse(localStorage.getItem("candy_jo_cols"));
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch (e) {}
  return JO_COLS_DEF.map(c => c.key);
}

function toggleJoCol(key, checked) {
  let cols = getJoVisibleCols();
  if (checked && !cols.includes(key)) cols.push(key);
  if (!checked && cols.length > 1) cols = cols.filter(c => c !== key);
  localStorage.setItem("candy_jo_cols", JSON.stringify(cols));
  renderJournal(true);
}

function selectAllJoCols() {
  const all = JO_COLS_DEF.map(c => c.key);
  localStorage.setItem("candy_jo_cols", JSON.stringify(all));
  renderJournal(true);
}

function clearAllJoCols() {
  localStorage.setItem("candy_jo_cols", JSON.stringify(["date"]));
  renderJournal(true);
}

function toggleJoColsMenu(e) {
  if (e) e.stopPropagation();
  const menu = document.getElementById("joColsDrop");
  if (menu) menu.classList.toggle("hidden");
}

document.addEventListener("click", (e) => {
  const menu = document.getElementById("joColsDrop");
  if (menu && !menu.classList.contains("hidden") && !e.target.closest("#joColsWrap")) {
    menu.classList.add("hidden");
  }
});

function getOpButtonsHtml() {
  return `
    <div class="btn-bar">
      <button class="btn btn-blue" onclick="openModal('kasa')">Каса дня</button>
      <button class="btn btn-blue" onclick="openModal('buy')">Закупівля</button>
      <button class="btn btn-blue" onclick="openModal('move')">Переміщення</button>
      <button class="btn btn-blue" onclick="openModal('exp')">Витрата</button>
      <button class="btn btn-blue" onclick="openModal('salary')">Виплата ЗП</button>
      <button class="btn btn-gray" onclick="openModal('spec')">Спецдії</button>
    </div>`;
}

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
      if (j.responsible === p && j.op_type === "Закупівля") c -= +j.amount_buy;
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
      if (j.outlet_to === t.name && ["Закупівля", "Стартовий залишок товару"].includes(j.op_type)) { s += +j.amount_sell; b += +j.amount_buy; }
      if (j.outlet_to === t.name && j.op_type === "Переміщення") { s += (+j.amount_sell_to || +j.amount_sell); b += +j.amount_buy; }
      if (j.outlet_from === t.name && j.op_type === "Каса") { s -= (+j.amount_cash + +j.amount_cashless); b -= +j.amount_buy; }
      if (j.outlet_from === t.name && ["Переміщення", "Спецціна", "Списання", "Взяв додому"].includes(j.op_type)) { s -= +j.amount_sell; b -= +j.amount_buy; }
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

function formatJoNum(v, dec) {
  if (v === null || v === undefined || v === "" || +v === 0) return "";
  const n = +v;
  return Number.isInteger(n) ? String(n) : n.toFixed(dec);
}

function getJoRowValues(j, isMob) {
  const op = j.op_type || "";
  let sumNum = 0;
  let goodsNum = 0;

  if (op === "Каса" || op === "Спецціна" || op === "Повернення боргу" || op === "Стартовий залишок грошей") {
    sumNum = +j.amount_cash + +j.amount_cashless;
  } else if (["Витрата", "Виплата ЗП", "Виведення прибутку", "Аванс під товар", "Оплата постачальнику"].includes(op)) {
    sumNum = -Math.abs(+j.amount_cash);
  } else if (op === "Закупівля") {
    sumNum = -Math.abs(+j.amount_buy);
  } else if (op === "Передача готівки") {
    sumNum = +j.amount_cash;
  }

  if (op === "Закупівля" || op === "Стартовий залишок товару") {
    goodsNum = +j.weight_kg > 0 ? +j.weight_kg : +j.amount_buy;
  } else if (op === "Переміщення") {
    goodsNum = +j.weight_kg > 0 ? +j.weight_kg : +j.amount_sell;
  } else if (["Спецціна", "Списання", "Взяв додому"].includes(op)) {
    goodsNum = +j.weight_kg > 0 ? -Math.abs(+j.weight_kg) : -Math.abs(+j.amount_sell);
  }

  const rawTt1 = j.outlet_from || j.outlet_to || "";
  const rawTt2 = j.outlet_to || "";
  const rawResp = op === "Закупівля" ? (j.responsible || "Борг") : (j.responsible || "");

  const tt1Info = getJoEntityInfo(rawTt1, op === "Передача готівки" ? "user" : "tt", isMob);
  const tt2Info = getJoEntityInfo(rawTt2, op === "Передача готівки" ? "user" : "tt", isMob);
  const respInfo = getJoEntityInfo(rawResp, "user", isMob);

  return {
    date: fmtDate(j.op_date),
    op: `<b>${op}</b>`,
    tt1: tt1Info.text,
    tt1Color: tt1Info.color,
    tt2: tt2Info.text,
    tt2Color: tt2Info.color,
    resp: respInfo.text,
    respColor: respInfo.color,
    sum: formatJoNum(sumNum, 2),
    sumNum,
    seller: j.seller || "",
    supplier: j.supplier || "",
    goods: formatJoNum(goodsNum, +j.weight_kg > 0 ? 3 : 2),
    goodsNum,
    comment: j.comment || ""
  };
}
function getJoRowErrors(j, vals) {
  const op = j.op_type || "";
  if (!JO_HATCH_MAP[op]) return [];
  const hatched = JO_HATCH_MAP[op];
  const errs = [];
  JO_COLS_DEF.forEach(c => {
    if (c.key === "comment" || hatched.includes(c.key)) return;
    if (c.key === "sum") {
      if (vals.sumNum === 0) errs.push(c.key);
    } else if (c.key === "goods") {
      if (vals.goodsNum === 0) errs.push(c.key);
    } else {
      const raw = String(vals[c.key] || "").replace(/<[^>]*>/g, "").trim();
      if (!raw || raw === "—") errs.push(c.key);
    }
  });
  return errs;
}

function openJoHeaderFilter(key) {
  const col = JO_COLS_DEF.find(c => c.key === key);
  if (!col || col.filterType === "none") return;

  if (col.filterType === "date") {
    openAppModal({
      title: "Фільтр: Дата",
      bodyHtml: `
        <div class="form-group">
          <label>Оберіть конкретну дату</label>
          <input id="jfExactDate" type="date" value="${joFilters.exactDate || ""}">
        </div>`,
      buttons: [
        {
          text: "Застосувати",
          type: "green",
          primary: true,
          onClick: () => {
            joFilters.exactDate = document.getElementById("jfExactDate").value || "";
            closeAppModal();
            renderJournal();
          }
        },
        {
          text: "Скинути",
          type: "red",
          onClick: () => {
            joFilters.exactDate = "";
            closeAppModal();
            renderJournal();
          }
        },
        { text: "Відміна", type: "gray", onClick: closeAppModal }
      ]
    });
    return;
  }

  const stEl = document.getElementById("fStatus");
  const st = stEl ? stEl.value : "all";
  const baseRows = journal.filter(j => {
    if (st === "errors") {
      if (getJoRowErrors(j, getJoRowValues(j, false)).length === 0) return false;
    } else if (st !== "all" && j.status !== st) {
      return false;
    }
    if (joFilters.dateFrom && (j.op_date || "") < joFilters.dateFrom) return false;
    if (joFilters.dateTo && (j.op_date || "") > joFilters.dateTo) return false;
    if (joFilters.exactDate && (j.op_date || "") !== joFilters.exactDate) return false;
    return true;
  });

  const uniqSet = new Set();
  baseRows.forEach(j => uniqSet.add(getJoRawFilterVal(j, key)));
  if (Array.isArray(joFilters.cols[key])) {
    joFilters.cols[key].forEach(v => uniqSet.add(v));
  }
  const uniqVals = Array.from(uniqSet).sort((a, b) => a.localeCompare(b, "uk"));
  const activeArr = Array.isArray(joFilters.cols[key]) ? joFilters.cols[key] : uniqVals;

  const listHtml = uniqVals.map(val => `
    <label style="display:flex; align-items:center; gap:8px; padding:5px 4px; cursor:pointer; font-size:14px;">
      <input type="checkbox" class="jf-item-cb" value="${val.replace(/"/g, "&quot;")}" ${activeArr.includes(val) ? "checked" : ""} onchange="syncJoFilterMasterCbs()">
      <span>${val}</span>
    </label>`).join("");

  const allChecked = uniqVals.length > 0 && uniqVals.every(v => activeArr.includes(v));
  const noneChecked = activeArr.length === 0;

  openAppModal({
    title: `Фільтр: ${col.label}`,
    bodyHtml: `
      <div style="border:1px solid #cbd5e1; border-radius:6px; padding:6px 8px; max-height:280px; overflow-y:auto;">
        <label style="display:flex; align-items:center; gap:8px; padding:4px; cursor:pointer; font-size:14px; font-weight:700;">
          <input type="checkbox" id="jfAllCb" ${allChecked ? "checked" : ""} onchange="toggleAllJoFilterItems(true)">
          <span>Вибрати усі</span>
        </label>
        <label style="display:flex; align-items:center; gap:8px; padding:4px; cursor:pointer; font-size:14px; font-weight:700;">
          <input type="checkbox" id="jfNoneCb" ${noneChecked ? "checked" : ""} onchange="toggleAllJoFilterItems(false)">
          <span>Очистити усі</span>
        </label>
        <hr style="margin:6px 0; border:none; border-top:1px solid #cbd5e1;">
        ${listHtml || '<div style="color:#64748b; padding:6px;">Немає значень</div>'}
      </div>`,
    buttons: [
      {
        text: "Застосувати",
        type: "green",
        primary: true,
        onClick: () => {
          const checked = Array.from(document.querySelectorAll(".jf-item-cb:checked")).map(cb => cb.value);
          if (checked.length === uniqVals.length) {
            delete joFilters.cols[key];
          } else {
            joFilters.cols[key] = checked;
          }
          closeAppModal();
          renderJournal();
        }
      },
      {
        text: "Скинути",
        type: "red",
        onClick: () => {
          delete joFilters.cols[key];
          closeAppModal();
          renderJournal();
        }
      },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ]
  });
}

function toggleAllJoFilterItems(state) {
  document.querySelectorAll(".jf-item-cb").forEach(cb => { cb.checked = state; });
  syncJoFilterMasterCbs();
}

function syncJoFilterMasterCbs() {
  const items = Array.from(document.querySelectorAll(".jf-item-cb"));
  const allCb = document.getElementById("jfAllCb");
  const noneCb = document.getElementById("jfNoneCb");
  if (allCb) allCb.checked = items.length > 0 && items.every(cb => cb.checked);
  if (noneCb) noneCb.checked = items.every(cb => !cb.checked);
}

function resetAllJoFilters() {
  joFilters = { dateFrom: "", dateTo: "", exactDate: "", cols: {} };
  const stEl = document.getElementById("fStatus");
  if (stEl) stEl.value = "all";
  renderJournal();
}

function renderJournal(keepDropOpen) {
  const stEl = document.getElementById("fStatus");
  const st = stEl ? stEl.value : "all";
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;

  const rows = journal
    .filter(j => {
      if (st === "errors") {
        if (getJoRowErrors(j, getJoRowValues(j, false)).length === 0) return false;
      } else if (st !== "all" && j.status !== st) {
        return false;
      }
      if (joFilters.dateFrom && (j.op_date || "") < joFilters.dateFrom) return false;
      if (joFilters.dateTo && (j.op_date || "") > joFilters.dateTo) return false;
      if (joFilters.exactDate && (j.op_date || "") !== joFilters.exactDate) return false;
      for (const key of Object.keys(joFilters.cols)) {
        const allowed = joFilters.cols[key];
        if (Array.isArray(allowed) && !allowed.includes(getJoRawFilterVal(j, key))) return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => (a.op_date || "").localeCompare(b.op_date || "") || (a.id - b.id));

  const visCols = getJoVisibleCols();
  const isAdmin = curUser && curUser.role === "admin";
  const hasActiveFilters = !!(joFilters.dateFrom || joFilters.dateTo || joFilters.exactDate || Object.keys(joFilters.cols).length > 0 || st !== "all");

  const cellBorder = "border:1px solid #000;";
  const activeDefs = JO_COLS_DEF.filter(c => visCols.includes(c.key));
  let ths = activeDefs.map(c => {
    const isFiltered = (c.key === "date" && !!joFilters.exactDate) || Array.isArray(joFilters.cols[c.key]);
    const clickable = c.filterType !== "none";
    const align = (c.key === "sum" || c.key === "goods") ? "text-align:center;" : "";
    const cursor = clickable ? "cursor:pointer; user-select:none;" : "";
    const bg = isFiltered ? "background:#dbeafe; color:#1d4ed8;" : "background:#f1f5f9;";
    const mark = isFiltered ? " ▾" : "";
    const onclick = clickable ? `onclick="openJoHeaderFilter('${c.key}')"` : "";
    const colTitle = (isMob && c.mobTitle) ? c.mobTitle : c.title;
    const widthStyle = c.key === "comment" ? "width:100%;" : "width:1%; white-space:nowrap;";
    return `<th style="position:sticky; top:0; z-index:10; ${cellBorder} ${bg} ${align} ${cursor} ${widthStyle}" ${onclick}>${colTitle}${mark}</th>`;
  }).join("");
  if (isAdmin) ths += `<th style="position:sticky; top:0; z-index:10; ${cellBorder} background:#f1f5f9; text-align:left; width:1%; white-space:nowrap;">Дії</th>`;

  const hatchStyle = "background-image: repeating-linear-gradient(-45deg, rgba(100,116,139,0.16), rgba(100,116,139,0.16) 4px, transparent 4px, transparent 8px);";
  const errCellStyle = "background:#fecaca; box-shadow: inset 0 0 0 1px #ef4444;";

  let trs = `<thead><tr>${ths}</tr></thead><tbody>`;
  rows.forEach(j => {
    const vals = getJoRowValues(j, isMob);
    const hatchedKeys = JO_HATCH_MAP[j.op_type] || [];
    const errKeys = getJoRowErrors(j, vals);

    let tds = activeDefs.map(c => {
      const wStyle = c.key === "comment" ? "" : "white-space:nowrap;";
      if (hatchedKeys.includes(c.key)) {
        return `<td style="${cellBorder} ${wStyle} ${hatchStyle}"></td>`;
      }
      const isErr = errKeys.includes(c.key);
      let badgeBg = "";
      if (!isErr) {
        if (c.key === "tt1" && vals.tt1Color) badgeBg = `background:${vals.tt1Color};`;
        else if (c.key === "tt2" && vals.tt2Color) badgeBg = `background:${vals.tt2Color};`;
        else if (c.key === "resp" && vals.respColor) badgeBg = `background:${vals.respColor};`;
      }
      const cellStyle = isErr ? errCellStyle : badgeBg;
      if (c.key === "sum" || c.key === "goods") {
        const num = c.key === "sum" ? vals.sumNum : vals.goodsNum;
        const color = num < 0 ? "#dc2626" : "#0f172a";
        return `<td style="${cellBorder} ${wStyle} text-align:right; font-weight:500; color:${color}; ${cellStyle}">${vals[c.key]}</td>`;
      }
      return `<td style="${cellBorder} ${wStyle} ${cellStyle}">${vals[c.key]}</td>`;
    }).join("");

    if (isAdmin) {
      let btns = "";
      if (j.status === "draft") {
        btns += `<button class="btn btn-green" style="padding:3px 7px" onclick="event.stopPropagation(); setStatus(${j.id},'posted')">Провести</button> `;
        btns += `<button class="btn btn-red" style="padding:3px 7px" onclick="event.stopPropagation(); setStatus(${j.id},'deleted')">Вид.</button>`;
      } else if (j.status === "posted") {
        btns += `<button class="btn btn-yellow" style="padding:3px 7px" onclick="event.stopPropagation(); setStatus(${j.id},'draft')">Розпровести</button> `;
        btns += `<button class="btn btn-red" style="padding:3px 7px" onclick="event.stopPropagation(); setStatus(${j.id},'deleted')">Вид.</button>`;
      } else if (j.status === "deleted") {
        btns += `<button class="btn btn-blue" style="padding:3px 7px" onclick="event.stopPropagation(); setStatus(${j.id},'draft')">Відновити</button> `;
        btns += `<button class="btn btn-red" style="padding:3px 7px" onclick="event.stopPropagation(); hardDeleteOp(${j.id})">Знищити</button>`;
      }
      tds += `<td style="${cellBorder} white-space:nowrap; text-align:left">${btns}</td>`;
    }

    trs += `<tr class="${j.status}" style="cursor:pointer" onclick="openEditOpModal(${j.id})">${tds}</tr>`;
  });
  trs += `</tbody>`;

  const allSelected = visCols.length === JO_COLS_DEF.length;
  const noneSelected = visCols.length === 1 && visCols[0] === "date";

  const colsChecks = `
    <label style="display:flex; align-items:center; gap:6px; padding:5px 8px; cursor:pointer; font-size:13px; font-weight:700; white-space:nowrap;">
      <input type="checkbox" ${allSelected ? "checked" : ""} onchange="selectAllJoCols()">
      Вибрати усі
    </label>
    <label style="display:flex; align-items:center; gap:6px; padding:5px 8px; cursor:pointer; font-size:13px; font-weight:700; white-space:nowrap;">
      <input type="checkbox" ${noneSelected ? "checked" : ""} onchange="clearAllJoCols()">
      Очистити усі
    </label>
    <hr style="margin:4px 0; border:none; border-top:1px solid #cbd5e1;">
    ${JO_COLS_DEF.map(c => `
      <label style="display:flex; align-items:center; gap:6px; padding:4px 8px; cursor:pointer; font-size:13px; white-space:nowrap;">
        <input type="checkbox" ${visCols.includes(c.key) ? "checked" : ""} onchange="toggleJoCol('${c.key}', this.checked)">
        ${c.label}
      </label>`).join("")}`;

  document.getElementById("tabJournal").innerHTML = `
    ${getOpButtonsHtml()}
    <div style="margin-bottom:10px; display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
      <div style="display:flex; align-items:center; gap:4px;">
        <span style="font-size:13px; color:#475569;">З</span>
        <input type="date" id="fDateFrom" value="${joFilters.dateFrom}" onchange="joFilters.dateFrom=this.value; renderJournal();" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1;">
      </div>
      <div style="display:flex; align-items:center; gap:4px;">
        <span style="font-size:13px; color:#475569;">По</span>
        <input type="date" id="fDateTo" value="${joFilters.dateTo}" onchange="joFilters.dateTo=this.value; renderJournal();" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1;">
      </div>
      <select id="fStatus" onchange="renderJournal()" style="padding:6px 10px; border-radius:6px; border:1px solid #cbd5e1;">
        <option value="all" ${st==='all'?'selected':''}>Усі статуси</option>
        <option value="posted" ${st==='posted'?'selected':''}>Проведені (Зелені)</option>
        <option value="draft" ${st==='draft'?'selected':''}>Записані (Жовті)</option>
        <option value="deleted" ${st==='deleted'?'selected':''}>Видалені (Червоні)</option>
        <option value="errors" ${st==='errors'?'selected':''}>З помилками</option>
      </select>
      <div id="joColsWrap" style="position:relative; display:inline-block;">
        <button type="button" class="btn btn-gray" style="padding:6px 10px; font-size:13px;" onclick="toggleJoColsMenu(event)">Стовпці ▾</button>
        <div id="joColsDrop" class="${keepDropOpen ? '' : 'hidden'}" style="position:absolute; top:100%; left:0; margin-top:4px; background:#fff; border:1px solid #cbd5e1; border-radius:8px; padding:6px 4px; box-shadow:0 4px 12px rgba(0,0,0,0.12); z-index:50; min-width:185px;">
          ${colsChecks}
        </div>
      </div>
      ${hasActiveFilters ? `<button type="button" class="btn btn-red" style="padding:6px 10px; font-size:13px;" onclick="resetAllJoFilters()">Скинути фільтри</button>` : ""}
    </div>
    <div style="overflow:auto; max-height:calc(100vh - 220px); border:1px solid #000; border-radius:8px;">
      <table class="tbl-compact" style="width:100%; margin:0; border-collapse:collapse;">${trs}</table>
    </div>`;
}

async function setStatus(id, status) {
  await db.from("journal").update({ status }).eq("id", id);
  loadAll();
}

async function hardDeleteOp(id) {
  if (!confirm("Видалити цей запис назавжди з бази даних?")) return;
  await db.from("journal").delete().eq("id", id);
  loadAll();
}

function renderCalc() {
  const posted = journal.filter(j => j.status === "posted");
  let supHtml = "", selHtml = "";
  suppliers.forEach(s => {
    let bal = 0;
    posted.forEach(j => {
      if (j.supplier === s.name && j.op_type === "Закупівля" && !j.responsible) bal -= +j.amount_buy;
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
