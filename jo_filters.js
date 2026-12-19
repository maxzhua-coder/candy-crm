let joFilters = { dateFrom: "", dateTo: "", exactDate: "", sortOrder: "desc", cols: {}, _inited: false };

function ensureJoDefaultDates() {
  if (joFilters._inited) return;
  joFilters._inited = true;
  if (typeof getUserDateSortOrder === "function") {
    joFilters.sortOrder = getUserDateSortOrder();
  }
  if (typeof getUserDefaultDateRange === "function") {
    const r = getUserDefaultDateRange();
    if (r) {
      joFilters.dateFrom = r.dateFrom || "";
      joFilters.dateTo = r.dateTo || "";
    }
  }
}

function toggleJoSortOrder() {
  joFilters.sortOrder = joFilters.sortOrder === "desc" ? "asc" : "desc";
  renderJournal();
}

function getJoRawFilterVal(j, key) {
  let v = "";
  if (key === "op") {
    v = (j.op_type === "Аванс під товар" || j.op_type === "Оплата постачальнику") ? "Опл. пост." : (j.op_type || "");
  } else if (key === "tt1") {
    v = ["Передача готівки", "Передача коштів", "Опл. пост.", "Аванс під товар", "Оплата постачальнику", "Виведення коштів", "Виведення прибутку", "Виплата ЗП"].includes(j.op_type)
      ? ""
      : (j.outlet_from || j.outlet_to || "");
  } else if (key === "tt2") {
    v = (j.op_type === "Переміщення" || j.op_type === "Переміщення (грн)") ? (j.outlet_to || "") : "";
  } else if (key === "resp") {
    v = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"].includes(j.op_type) ? (j.responsible || "Борг") : (j.responsible || j.outlet_from || "");
  } else if (key === "seller") {
    v = j.seller || "";
  } else if (key === "supplier") {
    v = j.supplier || "";
  } else if (key === "comment") {
    v = j.comment || "";
  }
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

function toggleMobileMoreOps(e, prefix) {
  if (e) e.stopPropagation();
  const p = prefix || "home";
  const box = document.getElementById(`opMoreMob_${p}`);
  const btn = document.getElementById(`btnMoreMob_${p}`);
  if (!box) return;
  const willOpen = box.classList.contains("hidden");
  box.classList.toggle("hidden", !willOpen);
  if (btn) {
    btn.classList.toggle("is-open", willOpen);
    btn.innerText = willOpen ? "Ще ▴" : "Ще ▾";
  }
}

function getOpButtonsHtml(prefix) {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  if (!isMob) {
    return `
      <div class="btn-bar">
        <button class="btn btn-blue" onclick="openModal('kasa')">Каса дня</button>
        <button class="btn btn-blue" onclick="openModal('buy')">Закупівля</button>
        <button class="btn btn-blue" onclick="openModal('move')">Переміщення</button>
        <button class="btn btn-blue" onclick="openModal('exp')">Витрата</button>
        <button class="btn btn-blue" onclick="openModal('salary')">Виплата ЗП</button>
        <button class="btn btn-blue" onclick="openModal('transfer')">Передача коштів</button>
        <button class="btn btn-blue" onclick="openModal('advance')">Платіж постачальнику</button>
        <button class="btn btn-blue" onclick="openModal('withdraw')">Виведення коштів</button>
        <button class="btn btn-blue" onclick="openModal('specprice')">Спецціна</button>
        <button class="btn btn-blue" onclick="openModal('writeoff')">Списання</button>
      </div>`;
  }

  const p = prefix || "home";
  const isBottom = typeof getUserMobOpsPos === "function" && getUserMobOpsPos() === "bottom";
  const barCls = isBottom ? "op-bar-mob op-bar-bottom" : "op-bar-mob";

  const mainRowHtml = `
    <div class="op-row-main">
      <button type="button" class="btn btn-blue" onclick="openModal('kasa')">Каса</button>
      <button type="button" class="btn btn-blue" onclick="openModal('move')">Переміщення</button>
      <button type="button" class="btn btn-blue" onclick="openModal('exp')">Витрати</button>
      <button type="button" id="btnMoreMob_${p}" class="btn btn-blue" onclick="toggleMobileMoreOps(event, '${p}')">Ще ▾</button>
    </div>`;

  const moreGridHtml = `
    <div id="opMoreMob_${p}" class="op-more-grid hidden">
      <button type="button" class="btn btn-blue" onclick="openModal('buy')">Закупівля</button>
      <button type="button" class="btn btn-blue" onclick="openModal('salary')">Виплата ЗП</button>
      <button type="button" class="btn btn-blue" onclick="openModal('transfer')">Передача коштів</button>
      <button type="button" class="btn btn-blue" onclick="openModal('advance')">Опл. пост.</button>
      <button type="button" class="btn btn-blue" onclick="openModal('specprice')">Спецціна</button>
      <button type="button" class="btn btn-blue" onclick="openModal('writeoff')">Списання</button>
      <button type="button" class="btn btn-blue op-span-2" onclick="openModal('withdraw')">Виведення коштів</button>
    </div>`;

  return isBottom
    ? `<div class="${barCls}">${moreGridHtml}${mainRowHtml}</div>`
    : `<div class="${barCls}">${mainRowHtml}${moreGridHtml}</div>`;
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
  const prevSort = joFilters.sortOrder || "desc";
  joFilters = { dateFrom: "", dateTo: "", exactDate: "", sortOrder: prevSort, cols: {}, _inited: true };
  const stEl = document.getElementById("fStatus");
  if (stEl) stEl.value = "all";
  renderJournal();
}
