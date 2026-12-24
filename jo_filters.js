let joFilters = { dateFrom: "", dateTo: "", exactDate: "", sortOrder: "desc", cols: {} };

const DEFAULT_JO_COL_WIDTHS = {
  pc: {
    date: 94,
    op: 135,
    tt1: 90,
    tt2: 90,
    resp: 90,
    sum: 95,
    seller: 90,
    supplier: 90,
    goods: 95,
    comment: 220,
    actions: 108
  },
  mob: {
    date: 90,
    op: 120,
    tt1: 80,
    tt2: 80,
    resp: 80,
    sum: 95,
    seller: 80,
    supplier: 80,
    goods: 95,
    comment: 180,
    actions: 108
  }
};

function getJoColWidthsForDevice(isMob) {
  const def = isMob ? DEFAULT_JO_COL_WIDTHS.mob : DEFAULT_JO_COL_WIDTHS.pc;
  const storageKey = isMob ? "candy_jo_widths_mob" : "candy_jo_widths_pc";
  const res = { ...def };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && typeof saved === "object") {
      Object.keys(def).forEach(k => {
        const val = +saved[k];
        if (val >= 40 && val <= 600) res[k] = Math.round(val);
      });
    }
  } catch (e) {}
  if (res.actions < 108) res.actions = 108;
  return res;
}

function getJoColsOrder() {
  const allKeys = JO_COLS_DEF.map(c => c.key);
  const movableKeys = allKeys.filter(k => k !== "date");
  try {
    const saved = JSON.parse(localStorage.getItem("candy_jo_cols_order"));
    if (Array.isArray(saved) && saved.length > 0) {
      const valid = saved.filter(k => movableKeys.includes(k));
      movableKeys.forEach(k => {
        if (!valid.includes(k)) valid.push(k);
      });
      return ["date", ...valid];
    }
  } catch (e) {}
  return ["date", ...movableKeys];
}

function getJoVisibleCols() {
  const order = getJoColsOrder();
  let visSet = new Set(order);
  try {
    const saved = JSON.parse(localStorage.getItem("candy_jo_cols"));
    if (Array.isArray(saved) && saved.length > 0) {
      visSet = new Set(saved);
      visSet.add("date");
    }
  } catch (e) {}
  return order.filter(k => visSet.has(k));
}

function toggleJoSortOrder() {
  joFilters.sortOrder = joFilters.sortOrder === "desc" ? "asc" : "desc";
  renderJournal();
}

/* Швидкий календар в 1 тап на смартфоні (фіксовані 6 рядків тижнів, щоб не скакав при перемиканні) */
const MOB_DP_MONTHS = [
  "Січень", "Лютий", "Березень", "Квітень", "Травень", "Червень",
  "Липень", "Серпень", "Вересень", "Жовтень", "Листопад", "Грудень"
];
let mobDpState = null;

function closeMobileOneTapDatePicker() {
  const el = document.getElementById("mobOneTapDatePicker");
  if (el) el.remove();
  mobDpState = null;
}

function renderMobileOneTapDatePicker() {
  if (!mobDpState) return;
  let root = document.getElementById("mobOneTapDatePicker");
  if (!root) {
    root = document.createElement("div");
    root.id = "mobOneTapDatePicker";
    root.className = "mob-dp-backdrop";
    root.onclick = (e) => {
      if (e.target === root) closeMobileOneTapDatePicker();
    };
    document.body.appendChild(root);
  }

  const { year, month, selectedIso, todayIso } = mobDpState;
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  let cellsHtml = "";
  for (let i = 0; i < startOffset; i++) {
    cellsHtml += `<div class="mob-dp-empty"></div>`;
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const cls = [
      "mob-dp-day",
      iso === todayIso ? "is-today" : "",
      iso === selectedIso ? "is-selected" : ""
    ].filter(Boolean).join(" ");
    cellsHtml += `<button type="button" class="${cls}" onclick="pickMobileOneTapDate('${iso}')">${d}</button>`;
  }
  const totalRendered = startOffset + daysInMonth;
  for (let k = totalRendered; k < 42; k++) {
    cellsHtml += `<div class="mob-dp-empty"></div>`;
  }

  root.innerHTML = `
    <div class="mob-dp-card" onclick="event.stopPropagation()">
      <div class="mob-dp-head">
        <div class="mob-dp-title">${MOB_DP_MONTHS[month]} ${year} р.</div>
        <div class="mob-dp-nav">
          <button type="button" class="mob-dp-nav-btn" onclick="shiftMobileOneTapMonth(-1)">‹</button>
          <button type="button" class="mob-dp-nav-btn" onclick="shiftMobileOneTapMonth(1)">›</button>
        </div>
      </div>
      <div class="mob-dp-weekdays">
        <div>ПН</div><div>ВТ</div><div>СР</div><div>ЧТ</div><div>ПТ</div><div>СБ</div><div>НД</div>
      </div>
      <div class="mob-dp-days">${cellsHtml}</div>
      <div class="mob-dp-foot">
        <button type="button" class="btn btn-gray" style="padding:8px 14px; font-size:13.5px;" onclick="pickMobileOneTapDate('')">Скинути</button>
        <button type="button" class="btn btn-gray" style="padding:8px 14px; font-size:13.5px;" onclick="closeMobileOneTapDatePicker()">Закрити</button>
      </div>
    </div>`;
}

function shiftMobileOneTapMonth(delta) {
  if (!mobDpState) return;
  let m = mobDpState.month + delta;
  let y = mobDpState.year;
  if (m < 0) { m = 11; y -= 1; }
  else if (m > 11) { m = 0; y += 1; }
  mobDpState.month = m;
  mobDpState.year = y;
  renderMobileOneTapDatePicker();
}

function pickMobileOneTapDate(isoVal) {
  if (!mobDpState) return;
  const { setterFn, renderFn } = mobDpState;
  closeMobileOneTapDatePicker();
  if (typeof setterFn === "function") setterFn(isoVal || "");
  if (typeof renderFn === "function") renderFn();
}

function openMobileOneTapDatePicker(inp, setterFn, renderFn) {
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const curVal = (inp && inp.value) ? inp.value : "";
  const baseIso = /^\d{4}-\d{2}-\d{2}$/.test(curVal) ? curVal : todayIso;
  const parts = baseIso.split("-");
  mobDpState = {
    year: +parts[0] || now.getFullYear(),
    month: Math.max(0, Math.min(11, (+parts[1] || (now.getMonth() + 1)) - 1)),
    selectedIso: curVal,
    todayIso,
    setterFn,
    renderFn
  };
  renderMobileOneTapDatePicker();
}

function bindMobileOneTapDateInputs() {
  const isMob = typeof isMobileDevice === "function"
    ? isMobileDevice()
    : (window.innerWidth <= 768 || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || ""));
  if (!isMob) return;

  document.querySelectorAll('input[type="date"][onchange*="handleSafeDateFilterInput"]').forEach(inp => {
    if (inp.dataset.oneTapBound === "1") return;
    inp.dataset.oneTapBound = "1";
    const handlerCode = inp.getAttribute("onchange") || "";
    inp.addEventListener("touchstart", (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        const fn = new Function("handleSafeDateFilterInput", handlerCode);
        fn((_el, setterFn, renderFn) => {
          openMobileOneTapDatePicker(inp, setterFn, renderFn);
        });
      } catch (err) {}
    }, { passive: false });
    inp.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
  });
}

if (typeof document !== "undefined" && !window._mobDateTapObserver) {
  window._mobDateTapObserver = new MutationObserver(() => {
    bindMobileOneTapDateInputs();
  });
  if (document.body) {
    window._mobDateTapObserver.observe(document.body, { childList: true, subtree: true });
  } else {
    document.addEventListener("DOMContentLoaded", () => {
      bindMobileOneTapDateInputs();
      window._mobDateTapObserver.observe(document.body, { childList: true, subtree: true });
    });
  }
}

function handleSafeDateFilterInput(inp, setterFn, renderFn) {
  if (!inp) return;
  const val = inp.value || "";
  if (typeof setterFn === "function") setterFn(val);
  if (typeof renderFn === "function") renderFn();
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

function toggleJoColsMenu(e) {
  if (e) e.stopPropagation();
  openJoSettingsModal();
}

let joSettingsDraftOrder = [];

function renderJoSettingsRows() {
  const listEl = document.getElementById("joSetColsList");
  if (!listEl) return;

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const curWidths = getJoColWidthsForDevice(isMob);

  const checkedMap = {};
  const widthMap = {};
  listEl.querySelectorAll(".jo-set-col-cb").forEach(cb => {
    checkedMap[cb.value] = cb.checked;
  });
  listEl.querySelectorAll(".jo-set-col-w").forEach(inp => {
    const v = parseInt(inp.value, 10);
    if (!isNaN(v)) widthMap[inp.dataset.key] = v;
  });

  const defMap = {};
  JO_COLS_DEF.forEach(c => { defMap[c.key] = c; });

  const dateW = widthMap.hasOwnProperty("date") ? widthMap.date : (curWidths.date || 94);
  const fixedDateRow = `
    <div class="tbl-set-row" style="background:#f8fafc;">
      <label class="tbl-set-left" style="color:#334155;">
        <input type="checkbox" checked disabled style="opacity:0.65;">
        <span>Дата</span>
      </label>
      <div class="tbl-set-right">
        <div class="tbl-set-w-wrap">
          <input type="number" class="tbl-set-w-inp jo-set-col-w" data-key="date" min="40" max="600" value="${dateW}">
          <span class="tbl-set-w-unit">px</span>
        </div>
        <span class="tbl-set-spacer"></span>
      </div>
    </div>`;

  const itemsHtml = joSettingsDraftOrder.map((key, idx) => {
    const col = defMap[key];
    if (!col) return "";
    const isChecked = checkedMap.hasOwnProperty(key) ? checkedMap[key] : true;
    const wVal = widthMap.hasOwnProperty(key) ? widthMap[key] : (curWidths[key] || 95);
    const isFirst = idx === 0;
    const isLast = idx === joSettingsDraftOrder.length - 1;
    return `
      <div class="tbl-set-row">
        <label class="tbl-set-left">
          <input type="checkbox" class="jo-set-col-cb" value="${col.key}" ${isChecked ? "checked" : ""}>
          <span>${col.label}</span>
        </label>
        <div class="tbl-set-right">
          <div class="tbl-set-w-wrap">
            <input type="number" class="tbl-set-w-inp jo-set-col-w" data-key="${col.key}" min="40" max="600" value="${wVal}">
            <span class="tbl-set-w-unit">px</span>
          </div>
          <button type="button" class="daily-ord-btn" title="Вище (лівіше)" onclick="moveJoSettingCol(${idx}, -1)" ${isFirst ? "disabled" : ""}>▲</button>
          <button type="button" class="daily-ord-btn" title="Нижче (правіше)" onclick="moveJoSettingCol(${idx}, 1)" ${isLast ? "disabled" : ""}>▼</button>
        </div>
      </div>`;
  }).join("");

  listEl.innerHTML = fixedDateRow + itemsHtml;
}

function moveJoSettingCol(idx, dir) {
  const targetIdx = idx + dir;
  if (targetIdx < 0 || targetIdx >= joSettingsDraftOrder.length) return;
  const tmp = joSettingsDraftOrder[idx];
  joSettingsDraftOrder[idx] = joSettingsDraftOrder[targetIdx];
  joSettingsDraftOrder[targetIdx] = tmp;
  renderJoSettingsRows();
}

function resetJoSettingsDefaults() {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const defW = isMob ? DEFAULT_JO_COL_WIDTHS.mob : DEFAULT_JO_COL_WIDTHS.pc;
  joSettingsDraftOrder = JO_COLS_DEF.map(c => c.key).filter(k => k !== "date");
  const listEl = document.getElementById("joSetColsList");
  if (listEl) {
    listEl.innerHTML = "";
    renderJoSettingsRows();
    listEl.querySelectorAll(".jo-set-col-cb").forEach(cb => { cb.checked = true; });
    listEl.querySelectorAll(".jo-set-col-w").forEach(inp => {
      const k = inp.dataset.key;
      if (defW[k]) inp.value = defW[k];
    });
  }
  const shCb = document.getElementById("joSetShortMob");
  if (shCb) shCb.checked = true;
}

function openJoSettingsModal() {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const visCols = getJoVisibleCols();
  joSettingsDraftOrder = getJoColsOrder().filter(k => k !== "date");

  const shortPrefs = typeof getUserShortNamesPrefs === "function"
    ? getUserShortNamesPrefs()
    : { jo: true, daily: true, debts: true, salary: true };

  const mobShortHtml = isMob
    ? `<div class="uprof-item" style="margin-top:8px; padding-bottom:0; border-bottom:none; border-top:1px solid #e2e8f0;">
         <div class="uprof-row">
           <div class="uprof-label">📱 Скорочення назв</div>
           <div class="uprof-ctrl">
             <input type="checkbox" id="joSetShortMob" ${shortPrefs.jo ? "checked" : ""}>
           </div>
         </div>
       </div>`
    : "";

  openAppModal({
    title: "Налаштування таблиці ЖО",
    bodyHtml: `
      <div class="tbl-set-toolbar">
        <span style="font-size:13.5px; font-weight:700; color:#334155;">Стовпці та ширина</span>
        <div style="display:inline-flex; gap:6px;">
          <button type="button" class="btn btn-gray jo-icon-btn" title="Вибрати усі" onclick="document.querySelectorAll('.jo-set-col-cb').forEach(cb=>cb.checked=true)">☑</button>
          <button type="button" class="btn btn-gray jo-icon-btn" title="Очистити усі" onclick="document.querySelectorAll('.jo-set-col-cb').forEach(cb=>cb.checked=false)">☐</button>
          <button type="button" class="btn btn-gray jo-icon-btn" title="Скинути за замовчуванням" onclick="resetJoSettingsDefaults()">↺</button>
        </div>
      </div>
      <div id="joSetColsList" class="tbl-set-list"></div>
      ${mobShortHtml}`,
    buttons: [
      {
        text: "Зберегти",
        type: "green",
        primary: true,
        onClick: async () => {
          const checkedMovable = Array.from(document.querySelectorAll(".jo-set-col-cb:checked")).map(cb => cb.value);
          const finalOrder = ["date", ...joSettingsDraftOrder];
          const finalVisible = ["date", ...checkedMovable];

          localStorage.setItem("candy_jo_cols_order", JSON.stringify(finalOrder));
          localStorage.setItem("candy_jo_cols", JSON.stringify(finalVisible));

          const curWidths = getJoColWidthsForDevice(isMob);
          document.querySelectorAll(".jo-set-col-w").forEach(inp => {
            const k = inp.dataset.key;
            const val = parseInt(inp.value, 10);
            if (k && !isNaN(val) && val >= 40 && val <= 600) {
              curWidths[k] = val;
            }
          });
          localStorage.setItem(isMob ? "candy_jo_widths_mob" : "candy_jo_widths_pc", JSON.stringify(curWidths));

          if (isMob && typeof getUserShortNamesPrefs === "function" && typeof setUserShortNamesPrefs === "function") {
            const curPrefs = getUserShortNamesPrefs();
            const shCb = document.getElementById("joSetShortMob");
            curPrefs.jo = shCb ? !!shCb.checked : curPrefs.jo;
            setUserShortNamesPrefs(curPrefs);
          }

          closeAppModal();
          renderJournal();
          if (typeof saveUserPrefsToCloud === "function") {
            await saveUserPrefsToCloud();
          }
        }
      },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ],
    onOpen: () => {
      renderJoSettingsRows();
      const listEl = document.getElementById("joSetColsList");
      if (listEl) {
        listEl.querySelectorAll(".jo-set-col-cb").forEach(cb => {
          cb.checked = visCols.includes(cb.value);
        });
      }
    }
  });
}

function toggleMobileMoreOps(e, prefix) {
  if (e) e.stopPropagation();
  const p = prefix || "home";
  const box = document.getElementById(`opMoreMob_${p}`) || document.getElementById("opMoreMob");
  const btn = document.getElementById(`btnMoreMob_${p}`) || document.getElementById("btnMoreMob");
  if (!box) return;
  const willOpen = box.classList.contains("hidden");
  box.classList.toggle("hidden", !willOpen);
  if (btn) {
    btn.classList.toggle("is-open", willOpen);
    btn.innerText = willOpen ? "Ще ▴" : "Ще ▾";
  }
}

function getOpButtonsHtml(prefix) {
  const p = prefix || "home";
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  if (!isMob) {
    if (document.body) document.body.classList.remove("has-bottom-opbar");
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

  const pos = typeof getUserMobOpsPos === "function" ? getUserMobOpsPos() : "top";
  const isBottom = pos === "bottom";
  if (document.body) {
    document.body.classList.toggle("has-bottom-opbar", isBottom);
  }
  const barCls = isBottom ? "op-bar-mob op-bar-fixed-bottom" : "op-bar-mob";

  return `
    <div class="${barCls}">
      <div class="op-row-main">
        <button type="button" class="btn btn-blue" onclick="openModal('kasa')">Каса</button>
        <button type="button" class="btn btn-blue" onclick="openModal('move')">Переміщення</button>
        <button type="button" class="btn btn-blue" onclick="openModal('exp')">Витрати</button>
        <button type="button" id="btnMoreMob_${p}" class="btn btn-blue" onclick="toggleMobileMoreOps(event, '${p}')">Ще ▾</button>
      </div>
      <div id="opMoreMob_${p}" class="op-more-grid hidden">
        <button type="button" class="btn btn-blue" onclick="openModal('buy')">Закупівля</button>
        <button type="button" class="btn btn-blue" onclick="openModal('salary')">Виплата ЗП</button>
        <button type="button" class="btn btn-blue" onclick="openModal('transfer')">Передача коштів</button>
        <button type="button" class="btn btn-blue" onclick="openModal('advance')">Опл. пост.</button>
        <button type="button" class="btn btn-blue" onclick="openModal('specprice')">Спецціна</button>
        <button type="button" class="btn btn-blue" onclick="openModal('writeoff')">Списання</button>
        <button type="button" class="btn btn-blue op-span-2" onclick="openModal('withdraw')">Виведення коштів</button>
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

  const st = (typeof joCurrentStatusFilter !== "undefined" && joCurrentStatusFilter) ? joCurrentStatusFilter : "all";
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

function resetJoDateFilter() {
  joFilters.dateFrom = "";
  joFilters.dateTo = "";
  joFilters.exactDate = "";
  renderJournal();
}

function resetAllJoFilters() {
  const prevSort = joFilters.sortOrder || (typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc");
  joFilters = { dateFrom: "", dateTo: "", exactDate: "", sortOrder: prevSort, cols: {} };
  if (typeof joCurrentStatusFilter !== "undefined") joCurrentStatusFilter = "all";
  renderJournal();
}
