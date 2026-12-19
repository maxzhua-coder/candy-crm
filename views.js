function renderJournal(keepDropOpen) {
  const stEl = document.getElementById("fStatus");
  const st = stEl ? stEl.value : "all";
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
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

  const defSort = typeof getUserDateSortOrder === "function" ? getUserDateSortOrder() : "desc";
  if (joFilters && !joFilters.sortOrder) joFilters.sortOrder = defSort;
  const sortOrder = (joFilters && joFilters.sortOrder) || defSort;
  const sortBtnText = sortOrder === "desc" ? "↓ Спочатку нові" : "↑ Спочатку старі";

  const rows = journal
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

  const visCols = getJoVisibleCols();
  const isAdmin = curUser && curUser.role === "admin";
  const hasActiveFilters = !!(joFilters.dateFrom || joFilters.dateTo || joFilters.exactDate || Object.keys(joFilters.cols).length > 0 || st !== "all");

  const activeDefs = JO_COLS_DEF.filter(c => visCols.includes(c.key));
  let ths = activeDefs.map(c => {
    const isFiltered = (c.key === "date" && !!joFilters.exactDate) || Array.isArray(joFilters.cols[c.key]);
    const clickable = c.filterType !== "none";
    const cursor = clickable ? "cursor:pointer; user-select:none;" : "";
    const bg = isFiltered ? "background:#dbeafe; color:#1d4ed8;" : "background:#f1f5f9;";
    const mark = isFiltered ? " ▾" : "";
    const onclick = clickable ? `onclick="openJoHeaderFilter('${c.key}')"` : "";
    const colTitle = (isMob && c.mobTitle) ? c.mobTitle : c.title;
    const widthStyle = c.key === "comment" ? tblCfg.commentColStyle : "width:1%; white-space:nowrap;";
    return `<th style="position:sticky; top:0; z-index:10; text-align:center; ${tblCfg.thPadding} ${JO_CELL_BORDER} ${bg} ${cursor} ${widthStyle}" ${onclick}>${colTitle}${mark}</th>`;
  }).join("");
  if (isAdmin) ths += `<th style="position:sticky; top:0; z-index:10; text-align:center; ${tblCfg.thPadding} ${JO_CELL_BORDER} background:#f1f5f9; width:1%; white-space:nowrap;">Дії</th>`;

  let trs = `<thead><tr>${ths}</tr></thead><tbody>`;
  rows.forEach(j => {
    const vals = getJoRowValues(j, isMob);
    const hatchedKeys = JO_HATCH_MAP[j.op_type] || [];
    const errKeys = getJoRowErrors(j, vals);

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
      tds += `<td style="${tblCfg.tdPadding} ${JO_CELL_BORDER} white-space:nowrap; text-align:left">${btns}</td>`;
    }

    trs += `<tr class="${j.status}" style="cursor:pointer" onclick="openEditOpModal(${j.id})">${tds}</tr>`;
  });
  trs += `</tbody>`;

  const allSelected = visCols.length === JO_COLS_DEF.length;
  const noneSelected = visCols.length === 1 && visCols[0] === "date";
  const colsChecks = `
    <label style="display:flex; align-items:center; gap:6px; padding:5px 8px; cursor:pointer; font-size:13px; font-weight:700; white-space:nowrap;"><input type="checkbox" ${allSelected ? "checked" : ""} onchange="selectAllJoCols()"> Вибрати усі</label>
    <label style="display:flex; align-items:center; gap:6px; padding:5px 8px; cursor:pointer; font-size:13px; font-weight:700; white-space:nowrap;"><input type="checkbox" ${noneSelected ? "checked" : ""} onchange="clearAllJoCols()"> Очистити усі</label>
    <hr style="margin:4px 0; border:none; border-top:1px solid #cbd5e1;">
    ${JO_COLS_DEF.map(c => `<label style="display:flex; align-items:center; gap:6px; padding:4px 8px; cursor:pointer; font-size:13px; white-space:nowrap;"><input type="checkbox" ${visCols.includes(c.key) ? "checked" : ""} onchange="toggleJoCol('${c.key}', this.checked)"> ${c.label}</label>`).join("")}`;

  const rawOpBtns = typeof getOpButtonsHtml === "function" ? getOpButtonsHtml() : "";
  const joOpBtns = rawOpBtns.replace(/id="([^"]+)"/g, 'id="jo_$1"');

  document.getElementById("tabJournal").innerHTML = `
    ${joOpBtns}
    <div style="margin-bottom:10px; display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
      <div style="display:flex; align-items:center; gap:4px;"><span style="font-size:13px; color:#475569;">З</span><input type="date" id="fDateFrom" value="${joFilters.dateFrom}" onchange="joFilters.dateFrom=this.value; renderJournal();" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1;"></div>
      <div style="display:flex; align-items:center; gap:4px;"><span style="font-size:13px; color:#475569;">По</span><input type="date" id="fDateTo" value="${joFilters.dateTo}" onchange="joFilters.dateTo=this.value; renderJournal();" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1;"></div>
      <select id="fStatus" onchange="renderJournal()" style="padding:6px 10px; border-radius:6px; border:1px solid #cbd5e1;">
        <option value="all" ${st==='all'?'selected':''}>Усі статуси</option>
        <option value="posted" ${st==='posted'?'selected':''}>Проведені (Зелені)</option>
        <option value="draft" ${st==='draft'?'selected':''}>Записані (Жовті)</option>
        <option value="deleted" ${st==='deleted'?'selected':''}>Видалені (Червоні)</option>
        <option value="errors" ${st==='errors'?'selected':''}>З помилками</option>
      </select>
      <button type="button" class="btn btn-gray" style="padding:6px 10px; font-size:13px;" onclick="toggleJoSortOrder()">${sortBtnText}</button>
      <div id="joColsWrap" style="position:relative; display:inline-block;">
        <button type="button" class="btn btn-gray" style="padding:6px 10px; font-size:13px;" onclick="toggleJoColsMenu(event)">Стовпці ▾</button>
        <div id="joColsDrop" class="${keepDropOpen ? '' : 'hidden'}" style="position:absolute; top:100%; left:0; margin-top:4px; background:#fff; border:1px solid #cbd5e1; border-radius:8px; padding:6px 4px; box-shadow:0 4px 12px rgba(0,0,0,0.12); z-index:50; min-width:185px;">${colsChecks}</div>
      </div>
      ${hasActiveFilters ? `<button type="button" class="btn btn-red" style="padding:6px 10px; font-size:13px;" onclick="resetAllJoFilters()">Скинути фільтри</button>` : ""}
    </div>
    <div style="${tblCfg.wrapStyle}">
      <table class="tbl-compact" style="${tblCfg.tableStyle}">${trs}</table>
    </div>`;

  const joWrap = document.getElementById("tabJournal");
  if (joWrap) {
    joWrap.querySelectorAll("button").forEach(btn => {
      if ((btn.textContent || "").includes("Ще")) {
        btn.onclick = function (e) {
          e.preventDefault();
          e.stopPropagation();
          const container = btn.parentElement ? btn.parentElement.parentElement : joWrap;
          const extra = container ? container.querySelector('[id*="More"], [id*="more"], [id*="Extra"], [id*="extra"], .op-more-grid') : null;
          if (extra) {
            extra.classList.toggle("hidden");
            if (extra.style.display === "none") extra.style.display = "";
          } else {
            let sib = btn.parentElement ? btn.parentElement.nextElementSibling : null;
            if (sib) {
              sib.classList.toggle("hidden");
              if (sib.style.display === "none") sib.style.display = "";
            }
          }
        };
      }
    });
  }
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
