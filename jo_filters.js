let joFilters = { dateFrom: "", dateTo: "", exactDate: "", cols: {} };
let joMoreOpsOpen = false;

function getJoRawFilterVal(j, key) {
  let v = "";
  if (key === "op") v = j.op_type || "";
  else if (key === "tt1") v = (j.op_type === "Передача готівки" || j.op_type === "Передача коштів") ? "" : (j.outlet_from || j.outlet_to || "");
  else if (key === "tt2") v = (j.op_type === "Передача готівки" || j.op_type === "Передача коштів") ? "" : (j.outlet_to || "");
  else if (key === "resp") v = (j.op_type === "Закупівля") ? (j.responsible || "Борг") : (j.responsible || j.outlet_from || "");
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
  localStorage.setItem("candy_jo_cols", JSON.stringify(JO_COLS_DEF.map(c => c.key)));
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

function toggleMobileMoreOps(btn) {
  joMoreOpsOpen = !joMoreOpsOpen;
  document.querySelectorAll(".op-more-grid").forEach(el => {
    el.classList.toggle("hidden", !joMoreOpsOpen);
  });
  document.querySelectorAll(".op-btn-more").forEach(b => {
    b.innerText = joMoreOpsOpen ? "Ще ▴" : "Ще ▾";
    b.classList.toggle("is-open", joMoreOpsOpen);
  });
}

function getOpButtonsHtml() {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  if (!isMob) {
    return `
      <div class="btn-bar">
        <button class="btn btn-blue" onclick="openModal('kasa')">Каса дня</button>
        <button class="btn btn-blue" onclick="openModal('buy')">Закупівля</button>
        <button class="btn btn-blue" onclick="openModal('exp')">Витрата</button>
        <button class="btn btn-blue" onclick="openModal('move')">Переміщення</button>
        <button class="btn btn-blue" onclick="openModal('salary')">Виплата ЗП</button>
        <button class="btn btn-blue" onclick="openModal('transfer')">Передача коштів</button>
        <button class="btn btn-blue" onclick="openModal('advance')">Платіж постачальнику</button>
        <button class="btn btn-blue" onclick="openModal('withdraw')">Виведення коштів</button>
      </div>`;
  }

  const moveLabel = window.innerWidth < 365 ? "Переміщ." : "Переміщення";
  const moreCls = joMoreOpsOpen ? "btn btn-blue op-btn-more is-open" : "btn btn-blue op-btn-more";
  return `
    <div class="op-bar-mob">
      <div class="op-row-main">
        <button type="button" class="btn btn-blue op-btn-main" onclick="openModal('kasa')">Каса</button>
        <button type="button" class="btn btn-blue op-btn-main" onclick="openModal('move')">${moveLabel}</button>
        <button type="button" class="btn btn-blue op-btn-main" onclick="openModal('exp')">Витрати</button>
        <button type="button" class="${moreCls}" onclick="toggleMobileMoreOps(this)">${joMoreOpsOpen ? "Ще ▴" : "Ще ▾"}</button>
      </div>
      <div class="op-more-grid ${joMoreOpsOpen ? "" : "hidden"}">
        <button type="button" class="btn btn-blue" onclick="openModal('buy')">Закупівля</button>
        <button type="button" class="btn btn-blue" onclick="openModal('salary')">Виплата ЗП</button>
        <button type="button" class="btn btn-blue" onclick="openModal('transfer')">Передача коштів</button>
        <button type="button" class="btn btn-blue" onclick="openModal('advance')">Опл. пост.</button>
        <button type="button" class="btn btn-blue" onclick="openModal('withdraw')">Виведення коштів</button>
      </div>
    </div>`;
}

function openJoHeaderFilter(key) {
  const col = JO_COLS_DEF.find(c => c.key === key);
  if (!col || col.filterType === "none") return;

  if (col.filterType === "date") {
    openAppModal({
      title: "Фільтр: Дата",
      bodyHtml: `<div class="form-group"><label>Оберіть конкретну дату</label><input id="jfExactDate" type="date" value="${joFilters.exactDate || ""}"></div>`,
      buttons: [
        { text: "Застосувати", type: "green", primary: true, onClick: () => { joFilters.exactDate = document.getElementById("jfExactDate").value || ""; closeAppModal(); renderJournal(); } },
        { text: "Скинути", type: "red", onClick: () => { joFilters.exactDate = ""; closeAppModal(); renderJournal(); } },
        { text: "Відміна", type: "gray", onClick: closeAppModal }
      ]
    });
    return;
  }

  const stEl = document.getElementById("fStatus");
  const st = stEl ? stEl.value : "all";
  const baseRows = journal.filter(j => {
    if (st === "errors") { if (getJoRowErrors(j, getJoRowValues(j, false)).length === 0) return false; }
    else if (st !== "all" && j.status !== st) return false;
    if (joFilters.dateFrom && (j.op_date || "") < joFilters.dateFrom) return false;
    if (joFilters.dateTo && (j.op_date || "") > joFilters.dateTo) return false;
    if (joFilters.exactDate && (j.op_date || "") !== joFilters.exactDate) return false;
    return true;
  });

  const uniqSet = new Set();
  baseRows.forEach(j => uniqSet.add(getJoRawFilterVal(j, key)));
  if (Array.isArray(joFilters.cols[key])) joFilters.cols[key].forEach(v => uniqSet.add(v));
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
        <label style="display:flex; align-items:center; gap:8px; padding:4px; cursor:pointer; font-size:14px; font-weight:700;"><input type="checkbox" id="jfAllCb" ${allChecked ? "checked" : ""} onchange="toggleAllJoFilterItems(true)"><span>Вибрати усі</span></label>
        <label style="display:flex; align-items:center; gap:8px; padding:4px; cursor:pointer; font-size:14px; font-weight:700;"><input type="checkbox" id="jfNoneCb" ${noneChecked ? "checked" : ""} onchange="toggleAllJoFilterItems(false)"><span>Очистити усі</span></label>
        <hr style="margin:6px 0; border:none; border-top:1px solid #cbd5e1;">
        ${listHtml || '<div style="color:#64748b; padding:6px;">Немає значень</div>'}
      </div>`,
    buttons: [
      { text: "Застосувати", type: "green", primary: true, onClick: () => { const checked = Array.from(document.querySelectorAll(".jf-item-cb:checked")).map(cb => cb.value); if (checked.length === uniqVals.length) delete joFilters.cols[key]; else joFilters.cols[key] = checked; closeAppModal(); renderJournal(); } },
      { text: "Скинути", type: "red", onClick: () => { delete joFilters.cols[key]; closeAppModal(); renderJournal(); } },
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
