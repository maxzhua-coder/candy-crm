function getJoDefaultSortOrder() {
  return typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc";
}

function getJoDefaultDates() {
  if (typeof getUserDefaultDateRange === "function") {
    return getUserDefaultDateRange();
  }
  return { from: "", to: "" };
}

let joFiltersInitialized = false;
function ensureJoFiltersInit() {
  if (joFiltersInitialized) return;
  joFiltersInitialized = true;
  if (typeof joFilters !== "undefined") {
    joFilters.sortOrder = getJoDefaultSortOrder();
    const defRange = getJoDefaultDates();
    if (!joFilters.dateFrom && defRange.from) joFilters.dateFrom = defRange.from;
    if (!joFilters.dateTo && defRange.to) joFilters.dateTo = defRange.to;
  }
}

async function setStatus(id, newStatus) {
  if (newStatus === "deleted") {
    openConfirmModal({
      title: "Видалення запису",
      message: `Перенести запис №${id} у видалені (червоні)?`,
      okText: "Видалити",
      cancelText: "Відміна",
      danger: true,
      onConfirm: async () => {
        const { error } = await db.from("journal").update({ status: "deleted" }).eq("id", id);
        if (error) {
          showAlertModal("Помилка зміни статусу: " + error.message);
          return;
        }
        loadAll();
      }
    });
    return;
  }

  const { error } = await db.from("journal").update({ status: newStatus }).eq("id", id);
  if (error) {
    showAlertModal("Помилка зміни статусу: " + error.message);
    return;
  }
  loadAll();
}

function hardDelete(id) {
  openConfirmModal({
    title: "Знищення запису назавжди",
    message: `Ви впевнені, що хочете безповоротно знищити запис №${id}? Цю дію неможливо скасувати.`,
    okText: "Знищити",
    cancelText: "Відміна",
    danger: true,
    onConfirm: async () => {
      const { error } = await db.from("journal").delete().eq("id", id);
      if (error) {
        showAlertModal("Помилка видалення: " + error.message);
        return;
      }
      loadAll();
    }
  });
}

function openJoTableSettingsModal() {
  const visCols = typeof getJoVisibleCols === "function" ? getJoVisibleCols() : JO_COLS_DEF.map(c => c.key);
  const useShort = typeof shouldUseMobileShort === "function" ? shouldUseMobileShort("jo") : true;

  const colsHtml = JO_COLS_DEF.map(c => `
    <label style="display:flex; align-items:center; gap:8px; padding:5px 2px; cursor:pointer; font-size:14px;">
      <input type="checkbox" class="jo-set-col-cb" value="${c.key}" ${visCols.includes(c.key) ? "checked" : ""}>
      <span>${c.label}</span>
    </label>
  `).join("");

  openAppModal({
    title: "Налаштування таблиці ЖО",
    bodyHtml: `
      <div style="margin-bottom:12px; padding:8px 10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px;">
        <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:14px; font-weight:600; color:#1e293b; margin:0;">
          <input type="checkbox" id="joSetMobShort" ${useShort ? "checked" : ""}>
          <span>Використовувати скорочення назв на телефоні</span>
        </label>
      </div>
      <div style="font-size:13px; font-weight:700; color:#475569; margin-bottom:6px;">Видимі стовпці:</div>
      <div style="border:1px solid #cbd5e1; border-radius:6px; padding:6px 10px; max-height:260px; overflow-y:auto;">
        <div style="display:flex; gap:12px; margin-bottom:6px; padding-bottom:6px; border-bottom:1px solid #e2e8f0;">
          <button type="button" class="btn btn-gray" style="padding:4px 8px; font-size:12px;" onclick="document.querySelectorAll('.jo-set-col-cb').forEach(cb=>cb.checked=true)">Вибрати усі</button>
          <button type="button" class="btn btn-gray" style="padding:4px 8px; font-size:12px;" onclick="document.querySelectorAll('.jo-set-col-cb').forEach(cb=>cb.checked=false)">Очитити усі</button>
        </div>
        ${colsHtml}
      </div>
    `,
    buttons: [
      {
        text: "Зберегти",
        type: "green",
        primary: true,
        onClick: () => {
          const checked = Array.from(document.querySelectorAll(".jo-set-col-cb:checked")).map(cb => cb.value);
          const finalCols = checked.length > 0 ? checked : ["date"];
          localStorage.setItem("candy_jo_cols", JSON.stringify(finalCols));

          const shortCb = document.getElementById("joSetMobShort");
          if (shortCb && typeof setUserMobileShort === "function") {
            setUserMobileShort("jo", shortCb.checked);
          }

          closeAppModal();
          renderJournal();
        }
      },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ]
  });
}

function resetJoDateInputsOnly() {
  if (typeof joFilters !== "undefined") {
    joFilters.dateFrom = "";
    joFilters.dateTo = "";
    joFilters.exactDate = "";
  }
  renderJournal();
}

function postAllFilteredDrafts(draftIds) {
  if (!Array.isArray(draftIds) || draftIds.length === 0) return;
  openConfirmModal({
    title: "Провести всі записи?",
    message: `Перевести всі відфільтровані чернетки (${draftIds.length} шт.) у статус «Проведені»?`,
    okText: "Так, провести всі",
    cancelText: "Відміна",
    danger: false,
    onConfirm: async () => {
      const { error } = await db.from("journal").update({ status: "posted" }).in("id", draftIds);
      if (error) {
        showAlertModal("Помилка проведення: " + error.message);
        return;
      }
      loadAll();
    }
  });
}

function renderJournal(keepMenuOpen) {
  ensureJoFiltersInit();
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const useShort = typeof shouldUseMobileShort === "function" ? shouldUseMobileShort("jo") : isMob;
  const isAdmin = curUser && curUser.role === "admin";
  const stEl = document.getElementById("fStatus");
  const st = stEl ? stEl.value : "all";
  const visCols = getJoVisibleCols();
  const activeCols = JO_COLS_DEF.filter(c => visCols.includes(c.key));
  const sortOrder = (joFilters && joFilters.sortOrder) || getJoDefaultSortOrder();
  const sortBtnText = sortOrder === "desc" ? "↓" : "↑";
  const sortBtnTitle = sortOrder === "desc" ? "Спочатку нові" : "Спочатку старі";

  const hasDateFilter = !!(joFilters.dateFrom || joFilters.dateTo || joFilters.exactDate);
  const hasAnyFilter = hasDateFilter || st !== "all" || Object.keys(joFilters.cols || {}).length > 0;

  let filtered = (journal || []).filter(j => {
    const vals = getJoRowValues(j, useShort);
    if (st === "errors") {
      if (getJoRowErrors(j, vals).length === 0) return false;
    } else if (st !== "all" && j.status !== st) {
      return false;
    }
    if (joFilters.dateFrom && (j.op_date || "") < joFilters.dateFrom) return false;
    if (joFilters.dateTo && (j.op_date || "") > joFilters.dateTo) return false;
    if (joFilters.exactDate && (j.op_date || "") !== joFilters.exactDate) return false;

    for (const key of Object.keys(joFilters.cols || {})) {
      const allowed = joFilters.cols[key];
      if (Array.isArray(allowed) && !allowed.includes(getJoRawFilterVal(j, key))) return false;
    }
    return true;
  });

  if (sortOrder === "asc") {
    filtered = filtered.slice().reverse();
  }

  const draftIdsInView = filtered.filter(j => j.status === "draft").map(j => j.id);
  const showPostAllBtn = isAdmin && st === "draft" && draftIdsInView.length >= 2;

  const tblCfg = typeof getResponsiveTableConfig === "function"
    ? getResponsiveTableConfig(isMob)
    : {
        wrapStyle: "overflow-x:hidden; overflow-y:auto; max-height:calc(100vh - 220px); border:1px solid #000; border-radius:8px;",
        tableStyle: "width:100%; margin:0; border-collapse:collapse;",
        thPadding: "padding:6px 7px;",
        tdPadding: "padding:5px 7px;",
        commentColStyle: "width:auto;",
        commentCellStyle: "white-space:normal; word-break:break-word; min-width:110px;"
      };

  const thStyle = `position:sticky; top:0; z-index:10; text-align:center; ${tblCfg.thPadding} ${JO_CELL_BORDER} background:#f1f5f9;`;

  const colGroupHtml = `<colgroup>
    ${activeCols.map(c => c.key === "comment"
      ? `<col style="${tblCfg.commentColStyle}">`
      : `<col style="width:1%; white-space:nowrap;">`
    ).join("")}
    <col style="width:1%; white-space:nowrap;">
  </colgroup>`;

  const thHtml = activeCols.map(c => {
    const isFiltered = (c.key === "date" && !!joFilters.exactDate) || Array.isArray((joFilters.cols || {})[c.key]);
    const labelText = (useShort && c.mobTitle) ? c.mobTitle : c.title;
    if (c.filterType === "none") return `<th style="${thStyle}">${labelText}</th>`;
    const colorSt = isFiltered ? "color:#2563eb; background:#dbeafe;" : "";
    const arrow = isFiltered ? " ▾" : "";
    return `<th style="${thStyle} cursor:pointer; user-select:none; ${colorSt}" onclick="openJoHeaderFilter('${c.key}')" title="Натисніть для фільтрації">${labelText}${arrow}</th>`;
  }).join("") + `<th style="${thStyle}">Дії</th>`;

  let totalSum = 0;
  let totalGoods = 0;

  const sqBtnSize = isMob ? "width:30px; height:30px; font-size:15px;" : "width:26px; height:26px; font-size:14px;";
  const sqBtnBase = `${sqBtnSize} padding:0; display:inline-flex; align-items:center; justify-content:center; border-radius:5px; line-height:1;`;

  const flashId = typeof window !== "undefined" ? window.__lastInsertedJournalId : null;

  const rowsHtml = filtered.map(j => {
    const vals = getJoRowValues(j, useShort);
    const errs = getJoRowErrors(j, vals);
    const hatched = JO_HATCH_MAP[j.op_type] || [];

    if (j.status !== "deleted") {
      totalSum += (+vals.sumNum || 0);
      totalGoods += (+vals.goodsNum || 0);
    }

    let acts = "";
    if (isAdmin) {
      if (j.status === "draft") {
        acts = `<div style="display:inline-flex; gap:4px;">
          <button type="button" class="btn btn-green" style="${sqBtnBase}" onclick="event.stopPropagation(); setStatus(${j.id},'posted')" title="Провести">✓</button>
          <button type="button" class="btn btn-red" style="${sqBtnBase}" onclick="event.stopPropagation(); setStatus(${j.id},'deleted')" title="Видалити">✕</button>
        </div>`;
      } else if (j.status === "posted") {
        acts = `<div style="display:inline-flex; gap:4px;">
          <button type="button" class="btn btn-yellow" style="${sqBtnBase}" onclick="event.stopPropagation(); setStatus(${j.id},'draft')" title="Розпровести">↩</button>
          <button type="button" class="btn btn-red" style="${sqBtnBase}" onclick="event.stopPropagation(); setStatus(${j.id},'deleted')" title="Видалити">✕</button>
        </div>`;
      } else if (j.status === "deleted") {
        acts = `<div style="display:inline-flex; gap:4px;">
          <button type="button" class="btn btn-blue" style="${sqBtnBase}" onclick="event.stopPropagation(); setStatus(${j.id},'draft')" title="Відновити">↺</button>
          <button type="button" class="btn btn-red" style="${sqBtnBase}" onclick="event.stopPropagation(); hardDelete(${j.id})" title="Знищити назавжди">🗑</button>
        </div>`;
      }
    }

    const canEdit = isAdmin || j.status === "draft";
    const rowClick = canEdit ? `onclick="openEditOpModal(${j.id})" style="cursor:pointer"` : "";
    const isFlashRow = flashId && String(j.id) === String(flashId);
    const rowClasses = [j.status, isFlashRow ? "jo-row-flash" : ""].filter(Boolean).join(" ");
    const rowAttrId = isFlashRow ? `id="joFlashRowTarget"` : "";

    const tdsHtml = activeCols.map(c => {
      const isErr = errs.includes(c.key);
      const isHatch = hatched.includes(c.key);
      let cellBg = "";
      if (isErr) cellBg = JO_ERR_STYLE;
      else if (isHatch) cellBg = JO_HATCH_STYLE;
      else if (c.key === "tt1" && vals.tt1Color) cellBg = `background:${vals.tt1Color};`;
      else if (c.key === "tt2" && vals.tt2Color) cellBg = `background:${vals.tt2Color};`;
      else if (c.key === "resp" && vals.respColor) cellBg = `background:${vals.respColor};`;

      const align = (c.key === "sum" || c.key === "goods") ? "text-align:right;" : "";
      const wrapRule = c.key === "comment" ? tblCfg.commentCellStyle : "white-space:nowrap;";
      const tdStyle = `${tblCfg.tdPadding} ${JO_CELL_BORDER} ${wrapRule} ${align} ${cellBg}`;
      return `<td style="${tdStyle}">${vals[c.key] || ""}</td>`;
    }).join("");

    return `<tr ${rowAttrId} class="${rowClasses}" ${rowClick}>${tdsHtml}<td style="${tblCfg.tdPadding} ${JO_CELL_BORDER} white-space:nowrap; text-align:center;">${acts}</td></tr>`;
  }).join("");

  let tfootHtml = "";
  if (filtered.length > 0) {
    const footStyle = `position:sticky; bottom:0; z-index:9; background:#f1f5f9; font-weight:700; ${tblCfg.tdPadding} ${JO_CELL_BORDER} white-space:nowrap;`;
    const footCells = activeCols.map((c, idx) => {
      if (idx === 0) return `<td style="${footStyle}">Разом:</td>`;
      if (c.key === "sum") return `<td style="${footStyle} text-align:right;">${formatJoNum(totalSum, 2) || "0,00"}</td>`;
      if (c.key === "goods") return `<td style="${footStyle} text-align:right;">${formatJoNum(totalGoods, 2) || "0,00"}</td>`;
      return `<td style="${footStyle}"></td>`;
    }).join("") + `<td style="${footStyle}"></td>`;
    tfootHtml = `<tfoot><tr>${footCells}</tr></tfoot>`;
  }

  const ctrlBtnStyle = "padding:6px 10px; font-size:13px; min-width:34px; display:inline-flex; align-items:center; justify-content:center;";
  const opBtnsHtml = typeof getOpButtonsHtml === "function" ? getOpButtonsHtml("jo") : "";
  const mobBottomPad = (isMob && typeof getUserMobileOpsPos === "function" && getUserMobileOpsPos() === "bottom")
    ? "padding-bottom:76px;"
    : "";

  document.getElementById("tabJournal").innerHTML = `
    <div style="${mobBottomPad}">
      ${opBtnsHtml}
      <div style="margin-bottom:10px; display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
        <div style="display:flex; align-items:center; gap:4px;">
          <span style="font-size:13px; color:#475569;">З</span>
          <input type="date" value="${joFilters.dateFrom || ""}" onchange="joFilters.dateFrom=this.value; renderJournal();" style="padding:5px 7px; border-radius:6px; border:1px solid #cbd5e1;">
        </div>
        <div style="display:flex; align-items:center; gap:4px;">
          <span style="font-size:13px; color:#475569;">По</span>
          <input type="date" value="${joFilters.dateTo || ""}" onchange="joFilters.dateTo=this.value; renderJournal();" style="padding:5px 7px; border-radius:6px; border:1px solid #cbd5e1;">
          ${hasDateFilter ? `<button type="button" class="btn btn-gray" style="${ctrlBtnStyle}" onclick="resetJoDateInputsOnly()" title="Скинути дати">✕</button>` : ""}
        </div>
        <select id="fStatus" onchange="renderJournal()" style="padding:6px 8px; border-radius:6px; border:1px solid #cbd5e1;">
          <option value="all" ${st==='all'?'selected':''}>Усі статуси</option>
          <option value="posted" ${st==='posted'?'selected':''}>Проведені (Зелені)</option>
          <option value="draft" ${st==='draft'?'selected':''}>Записані (Жовті)</option>
          <option value="deleted" ${st==='deleted'?'selected':''}>Видалені (Червоні)</option>
          <option value="errors" ${st==='errors'?'selected':''}>З помилками</option>
        </select>
        <button type="button" class="btn btn-gray" style="${ctrlBtnStyle}" onclick="toggleJoSortOrder()" title="${sortBtnTitle}">${sortBtnText}</button>
        <button type="button" class="btn btn-gray" style="${ctrlBtnStyle}" onclick="openJoTableSettingsModal()" title="Налаштування таблиці">⚙</button>
        ${showPostAllBtn ? `<button type="button" class="btn btn-green" style="padding:6px 10px; font-size:13px;" onclick="postAllFilteredDrafts([${draftIdsInView.join(",")}])">✓ Провести всі (${draftIdsInView.length})</button>` : ""}
        ${hasAnyFilter ? `<button type="button" class="btn btn-gray" style="padding:6px 10px; font-size:13px;" onclick="resetAllJoFilters()">Скинути все</button>` : ""}
      </div>
      <div style="${tblCfg.wrapStyle}">
        <table style="${tblCfg.tableStyle}">
          ${colGroupHtml}
          <thead><tr>${thHtml}</tr></thead>
          <tbody>${rowsHtml}</tbody>
          ${tfootHtml}
        </table>
      </div>
    </div>`;

  if (flashId) {
    const targetRow = document.getElementById("joFlashRowTarget");
    if (targetRow && typeof targetRow.scrollIntoView === "function") {
      targetRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    setTimeout(() => {
      if (window.__lastInsertedJournalId === flashId) {
        window.__lastInsertedJournalId = null;
      }
      const rEl = document.getElementById("joFlashRowTarget");
      if (rEl) rEl.classList.remove("jo-row-flash");
    }, 1100);
  }
}
