let joSelectedIds = new Set();
let joLongPressTimer = null;
let joLongPressTriggered = false;
let joTouchStartX = 0;
let joTouchStartY = 0;
let joCurrentStatusFilter = "all";
let joStatusMenuOpen = false;

const JO_COL_ALIGN = {
  date: "center",
  op: "left",
  tt1: "center",
  tt2: "center",
  resp: "center",
  sum: "right",
  seller: "center",
  supplier: "center",
  goods: "right",
  comment: "left"
};

function clearBrowserSelectionSafe() {
  try {
    if (window.getSelection) {
      const sel = window.getSelection();
      if (sel && sel.removeAllRanges) sel.removeAllRanges();
    }
  } catch (e) {}
}

function toggleJoStatusMenu(ev) {
  if (ev) {
    ev.stopPropagation();
    ev.preventDefault();
  }
  joStatusMenuOpen = !joStatusMenuOpen;
  renderJournal();
}

function selectJoStatusFilter(newVal) {
  joCurrentStatusFilter = newVal || "all";
  joStatusMenuOpen = false;
  if (typeof isMobileDraftsView !== "undefined" && newVal !== "draft") {
    isMobileDraftsView = false;
  }
  renderJournal();
}

document.addEventListener("click", (e) => {
  if (joStatusMenuOpen) {
    const wrap = e.target && e.target.closest ? e.target.closest(".jo-status-menu-wrap") : null;
    if (!wrap) {
      joStatusMenuOpen = false;
      renderJournal();
    }
  }
});

function getJoFilteredRows(st) {
  const defaultSort = typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc";
  const sortOrder = (joFilters && joFilters.sortOrder) || defaultSort;
  return journal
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
    .sort((a, b) => {
      const cmp = (a.op_date || "").localeCompare(b.op_date || "") || (a.id - b.id);
      return sortOrder === "desc" ? -cmp : cmp;
    });
}

function toggleJoRowSelect(id, checked) {
  if (checked) joSelectedIds.add(id);
  else joSelectedIds.delete(id);
  renderJournal();
}

function toggleJoSelectAll(checked) {
  const rows = getJoFilteredRows(joCurrentStatusFilter);
  if (checked) {
    rows.forEach(r => joSelectedIds.add(r.id));
  } else {
    joSelectedIds.clear();
  }
  renderJournal();
}

function handleJoRowClick(id, ev) {
  if (joLongPressTriggered) {
    joLongPressTriggered = false;
    return;
  }
  if (ev && ev.target && ev.target.closest("input, button, label")) return;
  openEditOpModal(id);
}

function handleJoRowTouchStart(id, ev) {
  if (!ev.touches || ev.touches.length !== 1) return;
  joLongPressTriggered = false;
  joTouchStartX = ev.touches[0].clientX;
  joTouchStartY = ev.touches[0].clientY;
  clearTimeout(joLongPressTimer);
  joLongPressTimer = setTimeout(() => {
    joLongPressTriggered = true;
    clearBrowserSelectionSafe();
    if (navigator.vibrate) {
      try { navigator.vibrate(30); } catch (e) {}
    }
    openJoLongTapModal(id);
    setTimeout(clearBrowserSelectionSafe, 40);
  }, 500);
}

function handleJoRowTouchMove(ev) {
  if (!joLongPressTimer || !ev.touches || ev.touches.length !== 1) return;
  const dx = Math.abs(ev.touches[0].clientX - joTouchStartX);
  const dy = Math.abs(ev.touches[0].clientY - joTouchStartY);
  if (dx > 10 || dy > 10) {
    clearTimeout(joLongPressTimer);
    joLongPressTimer = null;
  }
}

function handleJoRowTouchEnd() {
  if (joLongPressTimer) {
    clearTimeout(joLongPressTimer);
    joLongPressTimer = null;
  }
}

function openJoLongTapModal(rowId) {
  const isAdmin = curUser && curUser.role === "admin";
  const selectedCount = joSelectedIds.size;

  if (isAdmin && selectedCount >= 2) {
    const selectedOps = journal.filter(j => joSelectedIds.has(j.id));
    const hasDraft = selectedOps.some(j => j.status === "draft");
    const hasPosted = selectedOps.some(j => j.status === "posted");
    const hasNotDeleted = selectedOps.some(j => j.status !== "deleted");
    const hasDeleted = selectedOps.some(j => j.status === "deleted");

    let btnsHtml = "";
    if (hasDraft) {
      btnsHtml += `<button type="button" class="btn btn-green jo-lt-act-btn" onclick="closeAppModal(); handleJoActionBtn(${rowId}, 'posted')">✓ Провести (${selectedCount})</button>`;
    }
    if (hasPosted) {
      btnsHtml += `<button type="button" class="btn btn-yellow jo-lt-act-btn" onclick="closeAppModal(); handleJoActionBtn(${rowId}, 'draft')">↩ Повернути в записані (${selectedCount})</button>`;
    }
    if (hasNotDeleted) {
      btnsHtml += `<button type="button" class="btn btn-red jo-lt-act-btn" onclick="closeAppModal(); handleJoActionBtn(${rowId}, 'deleted')">✕ Видалити (${selectedCount})</button>`;
    }
    if (hasDeleted) {
      btnsHtml += `<button type="button" class="btn btn-blue jo-lt-act-btn" onclick="closeAppModal(); handleJoActionBtn(${rowId}, 'restore')">↺ Відновити (${selectedCount})</button>`;
      btnsHtml += `<button type="button" class="btn btn-red jo-lt-act-btn" onclick="closeAppModal(); handleJoActionBtn(${rowId}, 'hard_delete')">🗑 Видалити назавжди (${selectedCount})</button>`;
    }

    openAppModal({
      title: `Дії з вибраними записами (${selectedCount})`,
      bodyHtml: `<div class="jo-lt-actions-list">${btnsHtml}</div>`,
      buttons: [
        { text: "Закрити", type: "gray", onClick: closeAppModal }
      ],
      onOpen: (bodyEl) => {
        if (bodyEl) bodyEl.classList.add("jo-lt-modal-no-select");
        clearBrowserSelectionSafe();
      }
    });
    return;
  }

  const rec = journal.find(j => j.id === rowId);
  if (!rec) return;

  const vals = getJoRowValues(rec, false);
  const plainOp = String(vals.op || "").replace(/<[^>]*>/g, "").trim();
  const ttInfo = [vals.tt1, vals.tt2].filter(Boolean).join(" → ") || "—";
  const sumStr = vals.sum ? `${vals.sum} грн` : (vals.goods ? `${vals.goods} грн` : "—");

  let actBtns = `<button type="button" class="btn btn-blue jo-lt-act-btn" onclick="closeAppModal(); openEditOpModal(${rec.id})">✎ Відкрити / Редагувати</button>`;

  if (isAdmin) {
    if (rec.status === "draft") {
      actBtns += `<button type="button" class="btn btn-green jo-lt-act-btn" onclick="closeAppModal(); setStatus(${rec.id}, 'posted')">✓ Провести</button>`;
      actBtns += `<button type="button" class="btn btn-red jo-lt-act-btn" onclick="closeAppModal(); setStatus(${rec.id}, 'deleted')">✕ Видалити</button>`;
    } else if (rec.status === "posted") {
      actBtns += `<button type="button" class="btn btn-yellow jo-lt-act-btn" onclick="closeAppModal(); setStatus(${rec.id}, 'draft')">↩ Повернути в записані</button>`;
      actBtns += `<button type="button" class="btn btn-red jo-lt-act-btn" onclick="closeAppModal(); setStatus(${rec.id}, 'deleted')">✕ Видалити</button>`;
    } else if (rec.status === "deleted") {
      actBtns += `<button type="button" class="btn btn-blue jo-lt-act-btn" onclick="closeAppModal(); setStatus(${rec.id}, 'draft')">↺ Відновити</button>`;
      actBtns += `<button type="button" class="btn btn-red jo-lt-act-btn" onclick="closeAppModal(); hardDeleteOp(${rec.id})">🗑 Видалити назавжди</button>`;
    }
  }

  openAppModal({
    title: "Дії з операцією",
    bodyHtml: `
      <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:10px 12px; margin-bottom:12px; font-size:13.5px; line-height:1.45;">
        <div><b>Дата:</b> ${vals.date}</div>
        <div><b>Операція:</b> ${plainOp}</div>
        <div><b>Точка:</b> ${ttInfo}</div>
        <div><b>Сума:</b> ${sumStr}</div>
      </div>
      <div class="jo-lt-actions-list">${actBtns}</div>`,
    buttons: [
      { text: "Закрити", type: "gray", onClick: closeAppModal }
    ],
    onOpen: (bodyEl) => {
      if (bodyEl) bodyEl.classList.add("jo-lt-modal-no-select");
      clearBrowserSelectionSafe();
    }
  });
}

function handleJoActionBtn(rowId, actionType) {
  const isAdmin = curUser && curUser.role === "admin";
  if (!isAdmin) return;

  const isBulk = joSelectedIds.size >= 2;
  if (!isBulk) {
    if (actionType === "posted") setStatus(rowId, "posted");
    else if (actionType === "draft") setStatus(rowId, "draft");
    else if (actionType === "deleted") setStatus(rowId, "deleted");
    else if (actionType === "restore") setStatus(rowId, "draft");
    else if (actionType === "hard_delete") hardDeleteOp(rowId);
    return;
  }

  const allSelected = journal.filter(j => joSelectedIds.has(j.id));
  let targetOps = [];
  let titleText = "Підтвердження дії";
  let msgText = "";
  let isDanger = false;

  if (actionType === "posted") {
    targetOps = allSelected.filter(j => j.status === "draft");
    if (targetOps.length === 0) targetOps = allSelected;
    msgText = `Провести ${targetOps.length} елементів?`;
  } else if (actionType === "draft") {
    targetOps = allSelected.filter(j => j.status === "posted");
    if (targetOps.length === 0) targetOps = allSelected;
    msgText = `Повернути в записані ${targetOps.length} елементів?`;
  } else if (actionType === "deleted") {
    targetOps = allSelected.filter(j => j.status !== "deleted");
    if (targetOps.length === 0) targetOps = allSelected;
    titleText = "Видалення записів";
    msgText = `Видалити ${targetOps.length} елементів?`;
    isDanger = true;
  } else if (actionType === "restore") {
    targetOps = allSelected.filter(j => j.status === "deleted");
    if (targetOps.length === 0) targetOps = allSelected;
    msgText = `Відновити ${targetOps.length} елементів?`;
  } else if (actionType === "hard_delete") {
    targetOps = allSelected.filter(j => j.status === "deleted");
    if (targetOps.length === 0) targetOps = allSelected;
    titleText = "Остаточне видалення";
    msgText = `Видалити назавжди ${targetOps.length} елементів?`;
    isDanger = true;
  }

  const targetIds = targetOps.map(j => j.id);
  if (targetIds.length === 0) return;

  openConfirmModal({
    title: titleText,
    message: msgText,
    okText: "ОК",
    cancelText: "Відміна",
    danger: isDanger,
    onConfirm: async () => {
      if (actionType === "hard_delete") {
        const { error } = await db.from("journal").delete().in("id", targetIds);
        if (error) {
          showAlertModal("Помилка видалення: " + error.message);
          return;
        }
      } else {
        const nextStatus = actionType === "restore" ? "draft" : actionType;
        const { error } = await db.from("journal").update({ status: nextStatus }).in("id", targetIds);
        if (error) {
          showAlertModal("Помилка оновлення статусу: " + error.message);
          return;
        }
      }
      joSelectedIds.clear();
      await loadAll();
      // Після видалення чи відновлення перевіряємо комісію
      if (["deleted", "restore", "hard_delete"].includes(actionType)) recalcFeeForOps(targetOps);
    }
  });
}

function renderJournal() {
  const st = joCurrentStatusFilter || "all";
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const useShortMob = typeof shouldUseShortNamesOnMobile === "function" ? shouldUseShortNamesOnMobile("jo") : isMob;

  const defaultSort = typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc";
  const sortOrder = (joFilters && joFilters.sortOrder) || defaultSort;
  const sortIcon = sortOrder === "desc" ? "↓" : "↑";
  const sortTitle = sortOrder === "desc" ? "Спочатку нові (натисніть для зміни)" : "Спочатку старі (натисніть для зміни)";

  const rows = getJoFilteredRows(st);
  const visibleIdsSet = new Set(rows.map(r => r.id));
  Array.from(joSelectedIds).forEach(id => {
    if (!visibleIdsSet.has(id)) joSelectedIds.delete(id);
  });

  const visCols = getJoVisibleCols();
  const isAdmin = curUser && curUser.role === "admin";
  const hasDateFilter = !!(joFilters.dateFrom || joFilters.dateTo || joFilters.exactDate);
  const draftIds = rows.filter(j => j.status === "draft").map(j => j.id);
  const showPostAllBtn = isAdmin && st === "draft" && draftIds.length >= 2;
  const allVisibleSelected = isAdmin && rows.length > 0 && rows.every(r => joSelectedIds.has(r.id));

  const defMap = {};
  JO_COLS_DEF.forEach(c => { defMap[c.key] = c; });
  const activeDefs = visCols.map(k => defMap[k]).filter(Boolean);

  const wProfile = typeof getJoColWidthsForDevice === "function"
    ? getJoColWidthsForDevice(isMob)
    : { date: 94, op: 135, tt1: 90, tt2: 90, resp: 90, sum: 95, seller: 90, supplier: 90, goods: 95, comment: 220, actions: 92 };

  let totalTableWidth = 0;
  const colTags = activeDefs.map(c => {
    const w = wProfile[c.key] || 95;
    totalTableWidth += w;
    return `<col style="width:${w}px;">`;
  });
  if (isAdmin) {
    const actW = Math.max(92, wProfile.actions || 92);
    totalTableWidth += actW;
    colTags.push(`<col style="width:${actW}px;">`);
  }
  const colGroupHtml = `<colgroup>${colTags.join("")}</colgroup>`;

  const cellPad = isMob ? "padding:6px 5px;" : "padding:5px 6px;";

  let ths = activeDefs.map(c => {
    const isFiltered = (c.key === "date" && !!joFilters.exactDate) || Array.isArray(joFilters.cols[c.key]);
    const clickable = c.filterType !== "none";
    const cursor = clickable ? "cursor:pointer; user-select:none;" : "";
    const bg = isFiltered ? "background:#dbeafe; color:#1d4ed8;" : "background:#f1f5f9;";
    const mark = isFiltered ? " ▾" : "";
    const onclick = clickable ? `onclick="openJoHeaderFilter('${c.key}')"` : "";
    const colTitle = (useShortMob && c.mobTitle) ? c.mobTitle : c.title;
    return `<th style="position:sticky; top:0; z-index:10; text-align:center; ${cellPad} ${JO_CELL_BORDER} ${bg} ${cursor}" ${onclick}>${colTitle}${mark}</th>`;
  }).join("");

  if (isAdmin) {
    ths += `<th class="jo-actions-cell" style="position:sticky; top:0; z-index:10; padding-top:6px; padding-bottom:6px; ${JO_CELL_BORDER} background:#f1f5f9; white-space:nowrap;">
      <div class="jo-actions-wrap">
        <input type="checkbox" class="jo-chk jo-row-chk" title="Вибрати всі" ${allVisibleSelected ? "checked" : ""} onchange="toggleJoSelectAll(this.checked)">
        <span>Дії</span>
      </div>
    </th>`;
  }

  let totalSum = 0;
  let totalGoods = 0;

  let trs = `${colGroupHtml}<thead><tr>${ths}</tr></thead><tbody>`;
  rows.forEach(j => {
    const vals = getJoRowValues(j, useShortMob);
    const hatchedKeys = JO_HATCH_MAP[j.op_type] || [];
    const errKeys = getJoRowErrors(j, vals);
    const isSelected = isAdmin && joSelectedIds.has(j.id);

    if (j.status !== "deleted") {
      totalSum += (+vals.sumNum || 0);
      totalGoods += (+vals.goodsNum || 0);
    }

    let tds = activeDefs.map(c => {
      const isComm = c.key === "comment";
      const tdExtraCls = isComm ? ` class="jo-comm-cell"` : "";
      const wStyle = isComm ? "white-space:normal; word-break:break-word;" : "white-space:nowrap;";
      const alignDir = JO_COL_ALIGN[c.key] || "left";
      const alignCss = `text-align:${alignDir};`;

      if (hatchedKeys.includes(c.key)) {
        return `<td${tdExtraCls} style="${cellPad} ${JO_CELL_BORDER} ${wStyle} ${alignCss} ${JO_HATCH_STYLE}"></td>`;
      }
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
        return `<td${tdExtraCls} style="${cellPad} ${JO_CELL_BORDER} ${wStyle} ${alignCss} font-weight:500; color:${color}; ${cellStyle}">${vals[c.key]}</td>`;
      }
      return `<td${tdExtraCls} style="${cellPad} ${JO_CELL_BORDER} ${wStyle} ${alignCss} ${cellStyle}">${vals[c.key]}</td>`;
    }).join("");

    if (isAdmin) {
      let btns = "";
      if (j.status === "draft") {
        btns += `<button type="button" class="btn btn-green jo-act-btn" title="Провести" onclick="event.stopPropagation(); handleJoActionBtn(${j.id}, 'posted')">✓</button>`;
        btns += `<button type="button" class="btn btn-red jo-act-btn" title="Видалити" onclick="event.stopPropagation(); handleJoActionBtn(${j.id}, 'deleted')">✕</button>`;
      } else if (j.status === "posted") {
        btns += `<button type="button" class="btn btn-yellow jo-act-btn" title="Розпровести" onclick="event.stopPropagation(); handleJoActionBtn(${j.id}, 'draft')">↩</button>`;
        btns += `<button type="button" class="btn btn-red jo-act-btn" title="Видалити" onclick="event.stopPropagation(); handleJoActionBtn(${j.id}, 'deleted')">✕</button>`;
      } else if (j.status === "deleted") {
        btns += `<button type="button" class="btn btn-blue jo-act-btn" title="Відновити" onclick="event.stopPropagation(); handleJoActionBtn(${j.id}, 'restore')">↺</button>`;
        btns += `<button type="button" class="btn btn-red jo-act-btn" title="Знищити назавжди" onclick="event.stopPropagation(); handleJoActionBtn(${j.id}, 'hard_delete')">🗑</button>`;
      }
      tds += `<td class="jo-actions-cell" style="padding-top:5px; padding-bottom:5px; ${JO_CELL_BORDER} white-space:nowrap;" onclick="event.stopPropagation()">
        <div class="jo-actions-wrap">
          <input type="checkbox" class="jo-chk jo-row-chk" ${isSelected ? "checked" : ""} onchange="toggleJoRowSelect(${j.id}, this.checked)">
          ${btns}
        </div>
      </td>`;
    }

    const isNewRow = typeof newlyAddedJournalIds !== "undefined" && newlyAddedJournalIds.has(j.id);
    const rowCls = `${j.status} jo-touch-row${isNewRow ? " jo-new-flash" : ""}${isSelected ? " jo-row-selected" : ""}`;
    const touchHandlers = isMob
      ? `ontouchstart="handleJoRowTouchStart(${j.id}, event)" ontouchmove="handleJoRowTouchMove(event)" ontouchend="handleJoRowTouchEnd()" ontouchcancel="handleJoRowTouchEnd()" oncontextmenu="event.preventDefault(); return false;"`
      : "";
    trs += `<tr class="${rowCls}" style="cursor:pointer" ${touchHandlers} onclick="handleJoRowClick(${j.id}, event)">${tds}</tr>`;
  });
  trs += `</tbody>`;

  if (rows.length > 0) {
    let tfootTds = activeDefs.map((c, idx) => {
      const stickStyle = "position:sticky; bottom:0; z-index:9; background:#f1f5f9; font-weight:700;";
      if (idx === 0) {
        return `<td style="${cellPad} ${JO_CELL_BORDER} ${stickStyle} white-space:nowrap; text-align:left;">Разом:</td>`;
      }
      if (c.key === "sum") {
        const sColor = totalSum < 0 ? "#dc2626" : "#0f172a";
        const sStr = Math.abs(totalSum) > 0.004 ? formatJoNum(totalSum, 2) : "0,00";
        return `<td style="${cellPad} ${JO_CELL_BORDER} ${stickStyle} white-space:nowrap; text-align:right; color:${sColor};">${sStr}</td>`;
      }
      if (c.key === "goods") {
        const gColor = totalGoods < 0 ? "#dc2626" : "#0f172a";
        const gStr = Math.abs(totalGoods) > 0.004 ? formatJoNum(totalGoods, 2) : "0,00";
        return `<td style="${cellPad} ${JO_CELL_BORDER} ${stickStyle} white-space:nowrap; text-align:right; color:${gColor};">${gStr}</td>`;
      }
      return `<td style="${cellPad} ${JO_CELL_BORDER} ${stickStyle}"></td>`;
    }).join("");

    if (isAdmin) {
      tfootTds += `<td class="jo-actions-cell" style="padding-top:5px; padding-bottom:5px; ${JO_CELL_BORDER} position:sticky; bottom:0; z-index:9; background:#f1f5f9;"></td>`;
    }
    trs += `<tfoot><tr>${tfootTds}</tr></tfoot>`;
  }

  const statusOpts = [
    { val: "all", label: "Усі статуси" },
    { val: "posted", label: "Проведені (Зелені)" },
    { val: "draft", label: "Записані (Жовті)" },
    { val: "deleted", label: "Видалені (Червоні)" },
    { val: "errors", label: "З помилками" }
  ];
  const curStatusObj = statusOpts.find(o => o.val === st) || statusOpts[0];
  const isStatusFiltered = st !== "all";
  const statusBtnStyle = isStatusFiltered
    ? "background:#dbeafe; color:#1d4ed8; border:1px solid #93c5fd;"
    : "";
  const statusDropdownHtml = joStatusMenuOpen
    ? `<div class="jo-status-dropdown" onclick="event.stopPropagation()">
        ${statusOpts.map(o => `<button type="button" class="jo-status-opt${o.val === st ? " is-active" : ""}" onclick="selectJoStatusFilter('${o.val}')"><span>${o.label}</span>${o.val === st ? "<span>✓</span>" : ""}</button>`).join("")}
      </div>`
    : "";

  const outerAlign = isMob ? "" : "display:flex; flex-direction:column; align-items:center;";
  const controlsStyle = isMob
    ? "margin-bottom:10px; display:flex; gap:6px; align-items:center; flex-wrap:wrap; width:100%;"
    : "margin-bottom:10px; display:flex; gap:6px; align-items:center; flex-wrap:wrap; justify-content:center;";
  const wrapStyle = isMob
    ? "overflow:auto; max-height:calc(100vh - 220px); border:1px solid #000; border-radius:8px; width:100%;"
    : "display:inline-block; max-width:none; overflow-x:hidden; overflow-y:auto; max-height:calc(100vh - 220px); border:1px solid #000; border-radius:8px;";
  const tableStyle = `width:${totalTableWidth}px !important; min-width:${totalTableWidth}px; margin:0; border-collapse:collapse;`;

  // Запам'ятовуємо місце прокрутки перед перемальовуванням
  const joTab = document.getElementById("tabJournal");
  const oldWrap = joTab.querySelector(".jo-scroll-wrap");
  const keepTop = oldWrap ? oldWrap.scrollTop : 0;
  const keepLeft = oldWrap ? oldWrap.scrollLeft : 0;
  const keepPageX = window.scrollX;
  const keepPageY = window.scrollY;

  document.getElementById("tabJournal").innerHTML = `
    ${getOpButtonsHtml('jo')}
    <div style="${outerAlign}">
      <div style="${controlsStyle}">
        <div style="display:flex; align-items:center; gap:4px;"><span style="font-size:13px; color:#475569;">З</span><input type="date" id="fDateFrom" value="${joFilters.dateFrom}" onchange="handleSafeDateFilterInput(this, v => { joFilters.dateFrom = v; }, renderJournal)" style="padding:5px 7px; border-radius:6px; border:1px solid #cbd5e1; height:30px;"></div>
        <div style="display:flex; align-items:center; gap:4px;"><span style="font-size:13px; color:#475569;">По</span><input type="date" id="fDateTo" value="${joFilters.dateTo}" onchange="handleSafeDateFilterInput(this, v => { joFilters.dateTo = v; }, renderJournal)" style="padding:5px 7px; border-radius:6px; border:1px solid #cbd5e1; height:30px;"></div>
        ${hasDateFilter ? `<button type="button" class="btn btn-gray jo-icon-btn" title="Скинути дати" onclick="resetJoDateFilter()">✕</button>` : ""}
        <div class="jo-status-menu-wrap">
          <button type="button" class="btn btn-gray jo-icon-btn" style="${statusBtnStyle}" title="Фільтр статусу: ${curStatusObj.label}" onclick="toggleJoStatusMenu(event)">☰</button>
          ${statusDropdownHtml}
        </div>
        <button type="button" class="btn btn-gray jo-icon-btn" title="${sortTitle}" onclick="toggleJoSortOrder()">${sortIcon}</button>
        <button type="button" class="btn btn-gray jo-icon-btn" title="Налаштування таблиці ЖО" onclick="openJoSettingsModal()">⚙</button>
        ${showPostAllBtn ? `<button type="button" class="btn btn-green" style="height:30px; padding:0 10px; font-size:13px;" onclick="postAllFilteredDrafts()">✓ Провести всі (${draftIds.length})</button>` : ""}
      </div>
      <div class="jo-scroll-wrap" style="${wrapStyle}">
        <table class="tbl-compact jo-fixed-table" style="${tableStyle}">${trs}</table>
      </div>
    </div>`;

  // Повертаємо таблицю та сторінку на те саме місце
  const newWrap = joTab.querySelector(".jo-scroll-wrap");
  if (newWrap && oldWrap) {
    newWrap.scrollTop = keepTop;
    newWrap.scrollLeft = keepLeft;
    window.scrollTo(keepPageX, keepPageY);
  }
}

function postAllFilteredDrafts() {
  if (!curUser || curUser.role !== "admin") return;
  const st = joCurrentStatusFilter || "all";
  const draftIds = getJoFilteredRows(st)
    .filter(j => j.status === "draft")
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
      joSelectedIds.clear();
      loadAll();
    }
  });
}

// Пропонує перерахувати комісію по кожній ТТ та даті, де змінилась безготівка
function recalcFeeForOps(ops) {
  const byTt = new Map();
  ops.filter(j => j && j.op_type === "Каса б/г").forEach(j => {
    if (!byTt.has(j.outlet_from)) byTt.set(j.outlet_from, []);
    byTt.get(j.outlet_from).push(j.op_date);
  });
  const list = Array.from(byTt);
  const run = () => {
    const item = list.shift();
    if (item) askRecalcCashlessFee(item[0], item[1], run);
  };
  run();
}

async function setStatus(id, status) {
  const rec = journal.find(j => j.id === id);
  const affectsFee = !!rec && (status === "deleted" || rec.status === "deleted");
  await db.from("journal").update({ status }).eq("id", id);
  await loadAll();
  if (affectsFee) recalcFeeForOps([rec]);
}

function hardDeleteOp(id) {
  const rec = journal.find(j => j.id === id);
  openConfirmModal({
    title: "Знищення запису",
    message: "Видалити цей запис назавжди з бази даних? Відновити його буде неможливо.",
    okText: "Знищити",
    cancelText: "Відміна",
    danger: true,
    onConfirm: async () => {
      await db.from("journal").delete().eq("id", id);
      await loadAll();
      recalcFeeForOps([rec]);
    }
  });
}
