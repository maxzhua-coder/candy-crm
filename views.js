let joSelectedIds = new Set();
let joLastRenderedIds = [];
let joLongPressTimer = null;
let joLongPressStartX = 0;
let joLongPressStartY = 0;
let joLongPressTriggered = false;

function resetJoSelection() {
  joSelectedIds.clear();
}

function clearBrowserSelectionSafe() {
  try {
    if (window.getSelection) {
      const sel = window.getSelection();
      if (sel && sel.removeAllRanges) sel.removeAllRanges();
    }
  } catch (e) {}
}

function syncJoSelectionCheckboxesUI() {
  const isAdmin = curUser && curUser.role === "admin";
  if (!isAdmin) return;

  const rowChks = document.querySelectorAll(".jo-row-chk");
  rowChks.forEach(cb => {
    const id = Number(cb.dataset.id);
    const checked = joSelectedIds.has(id);
    cb.checked = checked;
    const tr = cb.closest("tr");
    if (tr) tr.classList.toggle("jo-row-selected", checked);
  });

  const masterCb = document.getElementById("joSelectAllChk");
  if (masterCb) {
    const totalVisible = joLastRenderedIds.length;
    const selectedVisible = joLastRenderedIds.filter(id => joSelectedIds.has(id)).length;
    masterCb.checked = totalVisible > 0 && selectedVisible === totalVisible;
    masterCb.indeterminate = selectedVisible > 0 && selectedVisible < totalVisible;
  }
}

function toggleJoRowSelect(id, checked) {
  const numId = Number(id);
  if (checked) joSelectedIds.add(numId);
  else joSelectedIds.delete(numId);
  syncJoSelectionCheckboxesUI();
}

function toggleJoSelectAll(checked) {
  if (checked) {
    joLastRenderedIds.forEach(id => joSelectedIds.add(Number(id)));
  } else {
    joSelectedIds.clear();
  }
  syncJoSelectionCheckboxesUI();
}

function getFilteredJournalRowsForRender() {
  const stEl = document.getElementById("fStatus");
  const st = stEl ? stEl.value : "all";
  const defaultSort = typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc";
  const sortOrder = (joFilters && joFilters.sortOrder) || defaultSort;

  return journal
    .filter(j => {
      if (st === "errors") { if (getJoRowErrors(j, getJoRowValues(j, false)).length === 0) return false; }
      else if (st !== "all" && j.status !== st) return false;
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
    .sort((a, b) => {
      const cmp = (a.op_date || "").localeCompare(b.op_date || "") || (a.id - b.id);
      return sortOrder === "desc" ? -cmp : cmp;
    });
}

function executeJoAction(actionType, clickedId) {
  const isAdmin = curUser && curUser.role === "admin";
  if (!isAdmin) return;

  const visibleSet = new Set(joLastRenderedIds);
  const validSelected = Array.from(joSelectedIds).filter(id => visibleSet.has(id));
  const useBulk = validSelected.length >= 2 || (validSelected.length === 1 && !validSelected.includes(Number(clickedId)));

  if (!useBulk) {
    if (actionType === "post") setStatus(clickedId, "posted");
    else if (actionType === "unpost") setStatus(clickedId, "draft");
    else if (actionType === "delete") setStatus(clickedId, "deleted");
    else if (actionType === "restore") setStatus(clickedId, "draft");
    else if (actionType === "hardDelete") hardDeleteOp(clickedId);
    return;
  }

  const selectedRecords = validSelected
    .map(id => journal.find(j => j.id === id))
    .filter(Boolean);

  let targetRecords = [];
  let confirmTitle = "Підтвердження дії";
  let confirmText = "";
  let okBtnText = "ОК";
  let isDanger = false;

  if (actionType === "post") {
    targetRecords = selectedRecords.filter(j => j.status === "draft");
    confirmTitle = "Проведення записів";
    confirmText = `Провести ${targetRecords.length} елементів?`;
  } else if (actionType === "unpost") {
    targetRecords = selectedRecords.filter(j => j.status === "posted");
    confirmTitle = "Повернення в записані";
    confirmText = `Повернути в записані ${targetRecords.length} елементів?`;
  } else if (actionType === "delete") {
    targetRecords = selectedRecords.filter(j => j.status !== "deleted");
    confirmTitle = "Видалення записів";
    confirmText = `Видалити ${targetRecords.length} елементів?`;
    isDanger = true;
  } else if (actionType === "restore") {
    targetRecords = selectedRecords.filter(j => j.status === "deleted");
    confirmTitle = "Відновлення записів";
    confirmText = `Відновити ${targetRecords.length} елементів?`;
  } else if (actionType === "hardDelete") {
    targetRecords = selectedRecords.filter(j => j.status === "deleted");
    confirmTitle = "Знищення записів";
    confirmText = `Видалити назавжди ${targetRecords.length} елементів?`;
    isDanger = true;
  }

  if (targetRecords.length === 0) {
    showAlertModal("Серед вибраних записів немає жодного, до якого можна застосувати цю дію.", "Увага");
    return;
  }

  const targetIds = targetRecords.map(j => j.id);

  openConfirmModal({
    title: confirmTitle,
    message: confirmText,
    okText: okBtnText,
    cancelText: "Відміна",
    danger: isDanger,
    onConfirm: async () => {
      if (actionType === "hardDelete") {
        const { error } = await db.from("journal").delete().in("id", targetIds);
        if (error) {
          showAlertModal("Помилка видалення: " + error.message, "Помилка");
          return;
        }
      } else {
        const nextStatus = actionType === "post" ? "posted" : (actionType === "delete" ? "deleted" : "draft");
        const { error } = await db.from("journal").update({ status: nextStatus }).in("id", targetIds);
        if (error) {
          showAlertModal("Помилка оновлення статусу: " + error.message, "Помилка");
          return;
        }
      }
      resetJoSelection();
      loadAll();
    }
  });
}

function handleJoRowClick(event, id) {
  if (joLongPressTriggered) {
    joLongPressTriggered = false;
    return;
  }
  if (event && event.target && (event.target.closest("input") || event.target.closest("button"))) {
    return;
  }
  openEditOpModal(id);
}

function handleJoTouchStart(event, id) {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  if (!isMob) return;
  if (event.target && (event.target.closest("input") || event.target.closest("button"))) return;
  if (event.touches && event.touches.length > 1) return;

  joLongPressTriggered = false;
  joLongPressStartX = event.touches[0].clientX;
  joLongPressStartY = event.touches[0].clientY;

  if (joLongPressTimer) clearTimeout(joLongPressTimer);
  joLongPressTimer = setTimeout(() => {
    joLongPressTimer = null;
    joLongPressTriggered = true;
    clearBrowserSelectionSafe();
    if (navigator.vibrate) {
      try { navigator.vibrate(30); } catch (e) {}
    }
    openJoLongTapModal(id);
    setTimeout(clearBrowserSelectionSafe, 40);
  }, 500);
}

function handleJoTouchMove(event) {
  if (!joLongPressTimer || !event.touches || !event.touches.length) return;
  const dx = Math.abs(event.touches[0].clientX - joLongPressStartX);
  const dy = Math.abs(event.touches[0].clientY - joLongPressStartY);
  if (dx > 10 || dy > 10) {
    clearTimeout(joLongPressTimer);
    joLongPressTimer = null;
  }
}

function handleJoTouchEnd() {
  if (joLongPressTimer) {
    clearTimeout(joLongPressTimer);
    joLongPressTimer = null;
  }
  if (joLongPressTriggered) {
    clearBrowserSelectionSafe();
  }
}

function handleJoContextMenu(event) {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  if (isMob) {
    event.preventDefault();
    clearBrowserSelectionSafe();
  }
}

function openJoLongTapModal(rowId) {
  const j = journal.find(x => x.id === Number(rowId));
  if (!j) return;

  clearBrowserSelectionSafe();
  const isAdmin = curUser && curUser.role === "admin";
  const visibleSet = new Set(joLastRenderedIds);
  const validSelected = isAdmin ? Array.from(joSelectedIds).filter(id => visibleSet.has(id)) : [];

  if (isAdmin && validSelected.length >= 2) {
    const selectedRecords = validSelected
      .map(id => journal.find(x => x.id === id))
      .filter(Boolean);

    const hasDraft = selectedRecords.some(x => x.status === "draft");
    const hasPosted = selectedRecords.some(x => x.status === "posted");
    const hasActive = selectedRecords.some(x => x.status !== "deleted");
    const hasDeleted = selectedRecords.some(x => x.status === "deleted");

    let bulkBtnsHtml = "";
    if (hasDraft) {
      bulkBtnsHtml += `<button type="button" class="btn btn-green jo-lt-act-btn" onclick="closeAppModal(); executeJoAction('post', ${j.id})">✓ Провести</button>`;
    }
    if (hasPosted) {
      bulkBtnsHtml += `<button type="button" class="btn btn-yellow jo-lt-act-btn" onclick="closeAppModal(); executeJoAction('unpost', ${j.id})">↩ Повернути в записані</button>`;
    }
    if (hasActive) {
      bulkBtnsHtml += `<button type="button" class="btn btn-red jo-lt-act-btn" onclick="closeAppModal(); executeJoAction('delete', ${j.id})">✕ Видалити</button>`;
    }
    if (hasDeleted) {
      bulkBtnsHtml += `<button type="button" class="btn btn-blue jo-lt-act-btn" onclick="closeAppModal(); executeJoAction('restore', ${j.id})">↺ Відновити</button>`;
      bulkBtnsHtml += `<button type="button" class="btn btn-red jo-lt-act-btn" onclick="closeAppModal(); executeJoAction('hardDelete', ${j.id})">🗑 Видалити назавжди</button>`;
    }
    bulkBtnsHtml += `<button type="button" class="btn btn-gray jo-lt-act-btn" onclick="resetJoSelection(); syncJoSelectionCheckboxesUI(); closeAppModal();">Зняти виділення</button>`;

    openAppModal({
      title: `Дії з вибраними записами (${validSelected.length})`,
      bodyHtml: `<div class="jo-lt-actions-list">${bulkBtnsHtml}</div>`,
      buttons: [
        { text: "Закрити", type: "gray", onClick: closeAppModal }
      ],
      onOpen: (body) => {
        if (body) body.classList.add("jo-lt-modal-no-select");
        clearBrowserSelectionSafe();
      }
    });
    return;
  }

  const vals = getJoRowValues(j, false);
  const ttText = vals.tt2 ? `${vals.tt1} → ${vals.tt2}` : (vals.tt1 || vals.resp || "—");
  const sumText = vals.sum ? `${vals.sum} грн` : (vals.goods ? `${vals.goods} грн` : "0,00 грн");

  let rowBtnsHtml = "";
  if (isAdmin) {
    if (j.status === "draft") {
      rowBtnsHtml += `<button type="button" class="btn btn-green jo-lt-act-btn" onclick="closeAppModal(); executeJoAction('post', ${j.id})">✓ Провести</button>`;
      rowBtnsHtml += `<button type="button" class="btn btn-red jo-lt-act-btn" onclick="closeAppModal(); executeJoAction('delete', ${j.id})">✕ Видалити</button>`;
    } else if (j.status === "posted") {
      rowBtnsHtml += `<button type="button" class="btn btn-yellow jo-lt-act-btn" onclick="closeAppModal(); executeJoAction('unpost', ${j.id})">↩ Повернути в записані</button>`;
      rowBtnsHtml += `<button type="button" class="btn btn-red jo-lt-act-btn" onclick="closeAppModal(); executeJoAction('delete', ${j.id})">✕ Видалити</button>`;
    } else if (j.status === "deleted") {
      rowBtnsHtml += `<button type="button" class="btn btn-blue jo-lt-act-btn" onclick="closeAppModal(); executeJoAction('restore', ${j.id})">↺ Відновити</button>`;
      rowBtnsHtml += `<button type="button" class="btn btn-red jo-lt-act-btn" onclick="closeAppModal(); executeJoAction('hardDelete', ${j.id})">🗑 Видалити назавжди</button>`;
    }
  }
  rowBtnsHtml += `<button type="button" class="btn btn-gray jo-lt-act-btn" onclick="closeAppModal(); openEditOpModal(${j.id})">Відкрити / Редагувати</button>`;

  openAppModal({
    title: "Дії з операцією",
    bodyHtml: `
      <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:10px 12px; margin-bottom:12px; font-size:13.5px; line-height:1.45;">
        <div><b>Дата:</b> ${vals.date}</div>
        <div><b>Операція:</b> ${j.op_type || "—"}</div>
        <div><b>Точка / Відп.:</b> ${ttText}</div>
        <div><b>Сума:</b> ${sumText}</div>
      </div>
      <div class="jo-lt-actions-list">${rowBtnsHtml}</div>`,
    buttons: [
      { text: "Закрити", type: "gray", onClick: closeAppModal }
    ],
    onOpen: (body) => {
      if (body) body.classList.add("jo-lt-modal-no-select");
      clearBrowserSelectionSafe();
    }
  });
}

function renderJournal() {
  resetJoSelection();

  const stEl = document.getElementById("fStatus");
  const st = stEl ? stEl.value : "all";
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const useShortMob = typeof shouldUseShortNamesOnMobile === "function" ? shouldUseShortNamesOnMobile("jo") : isMob;
  const tblCfg = typeof getResponsiveTableConfig === "function"
    ? getResponsiveTableConfig(isMob)
    : {
        wrapStyle: "overflow:auto; max-height:calc(100vh - 220px); border:1px solid #000; border-radius:8px;",
        tableStyle: "width:100%; margin:0; border-collapse:collapse;",
        thPadding: "padding:6px 7px;",
        tdPadding: "padding:5px 7px;",
        commentColStyle: "width:auto;",
        commentCellStyle: "white-space:normal; word-break:break-word;"
      };

  const defaultSort = typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc";
  const sortOrder = (joFilters && joFilters.sortOrder) || defaultSort;
  const sortIcon = sortOrder === "desc" ? "↓" : "↑";
  const sortTitle = sortOrder === "desc" ? "Спочатку нові (натисніть для зміни)" : "Спочатку старі (натисніть для зміни)";

  const rows = getFilteredJournalRowsForRender();
  joLastRenderedIds = rows.map(j => j.id);

  const visCols = getJoVisibleCols();
  const isAdmin = curUser && curUser.role === "admin";
  const hasDateFilter = !!(joFilters.dateFrom || joFilters.dateTo || joFilters.exactDate);
  const draftIds = rows.filter(j => j.status === "draft").map(j => j.id);
  const showPostAllBtn = isAdmin && st === "draft" && draftIds.length >= 2;

  const activeDefs = JO_COLS_DEF.filter(c => visCols.includes(c.key));
  let ths = activeDefs.map(c => {
    const isFiltered = (c.key === "date" && !!joFilters.exactDate) || Array.isArray(joFilters.cols[c.key]);
    const clickable = c.filterType !== "none";
    const cursor = clickable ? "cursor:pointer; user-select:none;" : "";
    const bg = isFiltered ? "background:#dbeafe; color:#1d4ed8;" : "background:#f1f5f9;";
    const mark = isFiltered ? " ▾" : "";
    const onclick = clickable ? `onclick="openJoHeaderFilter('${c.key}')"` : "";
    const colTitle = (useShortMob && c.mobTitle) ? c.mobTitle : c.title;
    const widthStyle = c.key === "comment" ? tblCfg.commentColStyle : "width:1%; white-space:nowrap;";
    return `<th style="position:sticky; top:0; z-index:10; text-align:center; ${tblCfg.thPadding} ${JO_CELL_BORDER} ${bg} ${cursor} ${widthStyle}" ${onclick}>${colTitle}${mark}</th>`;
  }).join("");

  if (isAdmin) {
    const masterChkHtml = rows.length > 0
      ? `<input type="checkbox" id="joSelectAllChk" class="jo-chk jo-row-chk" title="Вибрати всі" onclick="event.stopPropagation(); toggleJoSelectAll(this.checked)">`
      : "";
    ths += `<th class="jo-actions-cell" style="position:sticky; top:0; z-index:10; ${tblCfg.thPadding} ${JO_CELL_BORDER} background:#f1f5f9; width:1%; white-space:nowrap;"><div class="jo-actions-wrap">${masterChkHtml}<span>Дії</span></div></th>`;
  }

  let totalSum = 0;
  let totalGoods = 0;

  let trs = `<thead><tr>${ths}</tr></thead><tbody>`;
  rows.forEach(j => {
    const vals = getJoRowValues(j, useShortMob);
    const hatchedKeys = JO_HATCH_MAP[j.op_type] || [];
    const errKeys = getJoRowErrors(j, vals);

    if (j.status !== "deleted") {
      totalSum += (+vals.sumNum || 0);
      totalGoods += (+vals.goodsNum || 0);
    }

    let tds = activeDefs.map(c => {
      const wStyle = c.key === "comment" ? tblCfg.commentCellStyle : "white-space:nowrap;";
      if (hatchedKeys.includes(c.key)) return `<td style="${tblCfg.tdPadding} ${JO_CELL_BORDER} ${wStyle} ${JO_HATCH_STYLE}"></td>`;
      const isErr = errKeys.includes(c.key);
      let badgeBg = "";
      if (!isErr) {
        if (c.key === "tt1" && vals.tt1Color) badgeBg = `background:${vals.tt1Color};`;
        else if (c.key === "tt2" && vals.tt2Color) badgeBg = `background:${vals.tt2Color};`;
        else if (c.key === "resp" && vals.respColor) badgeBg = `background:${vals.respColor};`;
      }
      const cellStyle = isErr ? JO_ERR_STYLE : badgeBg;
      if (c.key === "sum" || c.key === "goods") {
        const num = c.key === "sum" ? vals.sumNum : vals.goodsNum;
        const color = num < 0 ? "#dc2626" : "#0f172a";
        return `<td style="${tblCfg.tdPadding} ${JO_CELL_BORDER} ${wStyle} text-align:right; font-weight:500; color:${color}; ${cellStyle}">${vals[c.key]}</td>`;
      }
      return `<td style="${tblCfg.tdPadding} ${JO_CELL_BORDER} ${wStyle} ${cellStyle}">${vals[c.key]}</td>`;
    }).join("");

    if (isAdmin) {
      let btns = `<input type="checkbox" class="jo-chk jo-row-chk" data-id="${j.id}" onclick="event.stopPropagation(); toggleJoRowSelect(${j.id}, this.checked)">`;
      if (j.status === "draft") {
        btns += `<button type="button" class="btn btn-green jo-act-btn" title="Провести" onclick="event.stopPropagation(); executeJoAction('post', ${j.id})">✓</button>`;
        btns += `<button type="button" class="btn btn-red jo-act-btn" title="Видалити" onclick="event.stopPropagation(); executeJoAction('delete', ${j.id})">✕</button>`;
      } else if (j.status === "posted") {
        btns += `<button type="button" class="btn btn-yellow jo-act-btn" title="Розпровести" onclick="event.stopPropagation(); executeJoAction('unpost', ${j.id})">↩</button>`;
        btns += `<button type="button" class="btn btn-red jo-act-btn" title="Видалити" onclick="event.stopPropagation(); executeJoAction('delete', ${j.id})">✕</button>`;
      } else if (j.status === "deleted") {
        btns += `<button type="button" class="btn btn-blue jo-act-btn" title="Відновити" onclick="event.stopPropagation(); executeJoAction('restore', ${j.id})">↺</button>`;
        btns += `<button type="button" class="btn btn-red jo-act-btn" title="Знищити назавжди" onclick="event.stopPropagation(); executeJoAction('hardDelete', ${j.id})">🗑</button>`;
      }
      tds += `<td class="jo-actions-cell" style="${tblCfg.tdPadding} ${JO_CELL_BORDER} white-space:nowrap;" onclick="event.stopPropagation()"><div class="jo-actions-wrap">${btns}</div></td>`;
    }

    const isNewRow = typeof newlyAddedJournalIds !== "undefined" && newlyAddedJournalIds.has(j.id);
    const rowCls = `${j.status} jo-touch-row${isNewRow ? " jo-new-flash" : ""}`;
    trs += `<tr class="${rowCls}" style="cursor:pointer" onclick="handleJoRowClick(event, ${j.id})" ontouchstart="handleJoTouchStart(event, ${j.id})" ontouchmove="handleJoTouchMove(event)" ontouchend="handleJoTouchEnd()" ontouchcancel="handleJoTouchEnd()" oncontextmenu="handleJoContextMenu(event)">${tds}</tr>`;
  });
  trs += `</tbody>`;

  if (rows.length > 0) {
    let tfootTds = activeDefs.map((c, idx) => {
      const stickStyle = "position:sticky; bottom:0; z-index:9; background:#f1f5f9; font-weight:700;";
      if (idx === 0) {
        return `<td style="${tblCfg.tdPadding} ${JO_CELL_BORDER} ${stickStyle} white-space:nowrap;">Разом:</td>`;
      }
      if (c.key === "sum") {
        const sColor = totalSum < 0 ? "#dc2626" : "#0f172a";
        const sStr = Math.abs(totalSum) > 0.004 ? formatJoNum(totalSum, 2) : "0,00";
        return `<td style="${tblCfg.tdPadding} ${JO_CELL_BORDER} ${stickStyle} white-space:nowrap; text-align:right; color:${sColor};">${sStr}</td>`;
      }
      if (c.key === "goods") {
        const gColor = totalGoods < 0 ? "#dc2626" : "#0f172a";
        const gStr = Math.abs(totalGoods) > 0.004 ? formatJoNum(totalGoods, 2) : "0,00";
        return `<td style="${tblCfg.tdPadding} ${JO_CELL_BORDER} ${stickStyle} white-space:nowrap; text-align:right; color:${gColor};">${gStr}</td>`;
      }
      return `<td style="${tblCfg.tdPadding} ${JO_CELL_BORDER} ${stickStyle}"></td>`;
    }).join("");

    if (isAdmin) {
      tfootTds += `<td style="${tblCfg.tdPadding} ${JO_CELL_BORDER} position:sticky; bottom:0; z-index:9; background:#f1f5f9;"></td>`;
    }
    trs += `<tfoot><tr>${tfootTds}</tr></tfoot>`;
  }

  document.getElementById("tabJournal").innerHTML = `
    ${getOpButtonsHtml('jo')}
    <div style="margin-bottom:10px; display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
      <div style="display:flex; align-items:center; gap:4px;"><span style="font-size:13px; color:#475569;">З</span><input type="date" id="fDateFrom" value="${joFilters.dateFrom}" onchange="joFilters.dateFrom=this.value; renderJournal();" style="padding:5px 7px; border-radius:6px; border:1px solid #cbd5e1; height:30px;"></div>
      <div style="display:flex; align-items:center; gap:4px;"><span style="font-size:13px; color:#475569;">По</span><input type="date" id="fDateTo" value="${joFilters.dateTo}" onchange="joFilters.dateTo=this.value; renderJournal();" style="padding:5px 7px; border-radius:6px; border:1px solid #cbd5e1; height:30px;"></div>
      ${hasDateFilter ? `<button type="button" class="btn btn-gray jo-icon-btn" title="Скинути дати" onclick="resetJoDateFilter()">✕</button>` : ""}
      <select id="fStatus" onchange="renderJournal()" style="padding:0 8px; height:30px; border-radius:6px; border:1px solid #cbd5e1;">
        <option value="all" ${st==='all'?'selected':''}>Усі статуси</option>
        <option value="posted" ${st==='posted'?'selected':''}>Проведені (Зелені)</option>
        <option value="draft" ${st==='draft'?'selected':''}>Записані (Жовті)</option>
        <option value="deleted" ${st==='deleted'?'selected':''}>Видалені (Червоні)</option>
        <option value="errors" ${st==='errors'?'selected':''}>З помилками</option>
      </select>
      <button type="button" class="btn btn-gray jo-icon-btn" title="${sortTitle}" onclick="toggleJoSortOrder()">${sortIcon}</button>
      <button type="button" class="btn btn-gray jo-icon-btn" title="Налаштування таблиці ЖО" onclick="openJoSettingsModal()">⚙</button>
      ${showPostAllBtn ? `<button type="button" class="btn btn-green" style="height:30px; padding:0 10px; font-size:13px;" onclick="postAllFilteredDrafts()">✓ Провести всі (${draftIds.length})</button>` : ""}
    </div>
    <div style="${tblCfg.wrapStyle}">
      <table class="tbl-compact" style="${tblCfg.tableStyle}">${trs}</table>
    </div>`;
}

function postAllFilteredDrafts() {
  if (!curUser || curUser.role !== "admin") return;
  const stEl = document.getElementById("fStatus");
  const st = stEl ? stEl.value : "all";
  const draftIds = journal
    .filter(j => {
      if (j.status !== "draft") return false;
      if (st !== "draft" && st !== "all") return false;
      if (joFilters.dateFrom && (j.op_date || "") < joFilters.dateFrom) return false;
      if (joFilters.dateTo && (j.op_date || "") > joFilters.dateTo) return false;
      if (joFilters.exactDate && (j.op_date || "") !== joFilters.exactDate) return false;
      for (const key of Object.keys(joFilters.cols)) {
        const allowed = joFilters.cols[key];
        if (Array.isArray(allowed) && !allowed.includes(getJoRawFilterVal(j, key))) return false;
      }
      return true;
    })
    .map(j => j.id);

  if (draftIds.length < 2) return;

  openConfirmModal({
    title: "Проведення всіх записів",
    message: `Провести всі відфільтровані непроведені записи (${draftIds.length} шт.)?`,
    okText: `Провести всі (${draftIds.length})`,
    cancelText: "Відміна",
    danger: false,
    onConfirm: async () => {
      const { error } = await db.from("journal").update({ status: "posted" }).in("id", draftIds);
      if (error) {
        showAlertModal("Помилка масового проведення: " + error.message);
        return;
      }
      resetJoSelection();
      loadAll();
    }
  });
}

async function setStatus(id, status) {
  await db.from("journal").update({ status }).eq("id", id);
  loadAll();
}

function hardDeleteOp(id) {
  openConfirmModal({
    title: "Знищення запису",
    message: "Видалити цей запис назавжди з бази даних? Відновити його буде неможливо.",
    okText: "Знищити",
    cancelText: "Відміна",
    danger: true,
    onConfirm: async () => {
      await db.from("journal").delete().eq("id", id);
      loadAll();
    }
  });
}
