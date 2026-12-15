let moveState = { from: "", to: "", unit: "kg" };

function evalMoveExpr(rawStr) {
  if (rawStr === null || rawStr === undefined) return 0;
  let expr = String(rawStr)
    .replace(/\s+/g, "")
    .replace(/,/g, ".")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-");
  expr = expr.replace(/[^0-9.+\-*/]/g, "");
  expr = expr.replace(/[+\-*/]+$/g, "");
  if (!expr) return 0;
  try {
    const res = Function('"use strict"; return (' + expr + ')')();
    if (typeof res === "number" && isFinite(res)) {
      return +res.toFixed(3);
    }
  } catch (e) {}
  return 0;
}

function appendMoveCalcChar(ch) {
  const inp = document.getElementById("mMoveVal");
  if (!inp) return;
  if (ch === "=") {
    const res = evalMoveExpr(inp.value);
    inp.value = res > 0 ? String(res).replace(".", ",") : "";
    inp.focus();
    return;
  }
  const v = inp.value;
  if (!v && ch !== "-") {
    inp.focus();
    return;
  }
  if (/[+\-*/]$/.test(v)) {
    inp.value = v.slice(0, -1) + ch;
  } else {
    inp.value = v + ch;
  }
  inp.focus();
}

function makeMoveRowInline(label, controlHtml, extraClass, labelId) {
  const lblAttr = labelId ? `id="${labelId}"` : "";
  return `
    <div class="${extraClass || ''}" style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
      <label ${lblAttr} style="margin:0; font-size:14px; font-weight:600; color:#334155; white-space:nowrap;">${label}</label>
      <div style="width:170px; flex-shrink:0;">${controlHtml}</div>
    </div>`;
}

function selectMoveOutlet(side, ttName) {
  if (side === "from") {
    moveState.from = (moveState.from === ttName) ? "" : ttName;
    if (moveState.from && moveState.from === moveState.to) moveState.to = "";
  } else {
    moveState.to = (moveState.to === ttName) ? "" : ttName;
    if (moveState.to && moveState.to === moveState.from) moveState.from = "";
  }
  updateMoveButtonsUI();
}

function selectMoveUnit(unit) {
  moveState.unit = unit;
  updateMoveButtonsUI();
  const inp = document.getElementById("mMoveVal");
  if (inp) inp.focus();
}
function updateMoveButtonsUI() {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const pad = isMob ? "11px 8px" : "8px 10px";
  const fSize = isMob ? "15px" : "14px";

  document.querySelectorAll(".mv-btn-from").forEach(btn => {
    const active = btn.dataset.tt === moveState.from;
    btn.style.cssText = `width:100%; padding:${pad}; font-size:${fSize}; font-weight:600; border-radius:6px; cursor:pointer; transition:0.15s; `
      + (active
        ? "background:#2563eb; color:#fff; border:2px solid #1d4ed8;"
        : "background:#f1f5f9; color:#1e293b; border:1px solid #cbd5e1;");
  });

  document.querySelectorAll(".mv-btn-to").forEach(btn => {
    const active = btn.dataset.tt === moveState.to;
    btn.style.cssText = `width:100%; padding:${pad}; font-size:${fSize}; font-weight:600; border-radius:6px; cursor:pointer; transition:0.15s; `
      + (active
        ? "background:#16a34a; color:#fff; border:2px solid #15803d;"
        : "background:#f1f5f9; color:#1e293b; border:1px solid #cbd5e1;");
  });

  const btnKg = document.getElementById("mvUnitKg");
  const btnUah = document.getElementById("mvUnitUah");
  const uPad = isMob ? "10px 0" : "7px 0";
  const uSize = isMob ? "16px" : "14px";
  if (btnKg && btnUah) {
    const isKg = moveState.unit === "kg";
    btnKg.style.cssText = `flex:1; padding:${uPad}; font-size:${uSize}; font-weight:700; border-radius:6px; cursor:pointer; `
      + (isKg ? "background:#2563eb; color:#fff; border:2px solid #1d4ed8;" : "background:#f1f5f9; color:#334155; border:1px solid #cbd5e1;");
    btnUah.style.cssText = `flex:1; padding:${uPad}; font-size:${uSize}; font-weight:700; border-radius:6px; cursor:pointer; `
      + (!isKg ? "background:#2563eb; color:#fff; border:2px solid #1d4ed8;" : "background:#f1f5f9; color:#334155; border:1px solid #cbd5e1;");
  }

  const valLbl = document.getElementById("lblMoveVal");
  if (valLbl) {
    valLbl.innerText = moveState.unit === "kg" ? "Кількість (кг)" : "Сума (грн)";
  }
}

function openMoveModal(rec) {
  if (!outlets || outlets.length < 2) {
    alert("Для переміщення потрібно щонайменше 2 активні торгові точки!");
    return;
  }

  editingJournalId = rec ? rec.id : null;
  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : today;
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;

  let initUnit = "kg";
  if (rec) {
    if (rec.op_type === "Переміщення (грн)" || rec.is_candy === false) initUnit = "uah";
  }

  moveState = {
    from: rec ? (rec.outlet_from || "") : "",
    to: rec ? (rec.outlet_to || "") : "",
    unit: initUnit
  };

  const fromBtns = outlets.map(o => {
    const safe = o.name.replace(/'/g, "\\'");
    return `<button type="button" class="mv-btn-from" data-tt="${escAttr(o.name)}" onclick="selectMoveOutlet('from','${safe}')">${o.name}</button>`;
  }).join("");

  const toBtns = outlets.map(o => {
    const safe = o.name.replace(/'/g, "\\'");
    return `<button type="button" class="mv-btn-to" data-tt="${escAttr(o.name)}" onclick="selectMoveOutlet('to','${safe}')">${o.name}</button>`;
  }).join("");

  const rawVal = rec ? (initUnit === "kg" ? rec.weight_kg : rec.amount_sell) : 0;
  const valStr = fmtEditNum(rawVal);

  const showResp = users.length > 1 ? "" : "hidden";
  const defResp = rec ? (rec.responsible || "") : (curUser ? curUser.display_name : "");
  const pOpts = buildSelectOpts(users, "display_name", "display_name", defResp, users.length > 1 ? "— Не вибрано —" : undefined);

  const inpStyle = "width:100%; box-sizing:border-box; margin:0;";

  const unitSwitchHtml = `
    <div style="display:flex; gap:6px; width:100%;">
      <button type="button" id="mvUnitKg" onclick="selectMoveUnit('kg')">КГ</button>
      <button type="button" id="mvUnitUah" onclick="selectMoveUnit('uah')">ГРН</button>
    </div>`;

  const calcBtnStyle = isMob
    ? "flex:1; height:42px; font-size:20px; font-weight:700; border:1px solid #cbd5e1; background:#e2e8f0; color:#0f172a; border-radius:6px; cursor:pointer;"
    : "flex:1; height:32px; font-size:16px; font-weight:700; border:1px solid #cbd5e1; background:#e2e8f0; color:#0f172a; border-radius:6px; cursor:pointer;";
  const calcEqStyle = calcBtnStyle.replace("background:#e2e8f0; color:#0f172a;", "background:#dbeafe; color:#1d4ed8; border-color:#93c5fd;");

  const calcBarHtml = `
    <div style="display:flex; gap:6px; margin-top:-4px; margin-bottom:10px; justify-content:flex-end;">
      <div style="width:170px; display:flex; gap:4px;">
        <button type="button" style="${calcBtnStyle}" onmousedown="event.preventDefault()" onclick="appendMoveCalcChar('+')">+</button>
        <button type="button" style="${calcBtnStyle}" onmousedown="event.preventDefault()" onclick="appendMoveCalcChar('-')">−</button>
        <button type="button" style="${calcBtnStyle}" onmousedown="event.preventDefault()" onclick="appendMoveCalcChar('*')">×</button>
        <button type="button" style="${calcBtnStyle}" onmousedown="event.preventDefault()" onclick="appendMoveCalcChar('/')">÷</button>
        <button type="button" style="${calcEqStyle}" onmousedown="event.preventDefault()" onclick="appendMoveCalcChar('=')">=</button>
      </div>
    </div>`;

  const rowsHtml = [
    makeMoveRowInline("Дата", `<input id="mDate" type="date" style="${inpStyle}" value="${defDate}">`),
    `<div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:12px;">
       <div>
         <div style="font-size:13px; font-weight:700; color:#475569; text-align:center; margin-bottom:6px;">Звідки (ТТ1)</div>
         <div style="display:flex; flex-direction:column; gap:6px;">${fromBtns}</div>
       </div>
       <div>
         <div style="font-size:13px; font-weight:700; color:#475569; text-align:center; margin-bottom:6px;">Куди (ТТ2)</div>
         <div style="display:flex; flex-direction:column; gap:6px;">${toBtns}</div>
       </div>
     </div>`,
    makeMoveRowInline("Одиниця", unitSwitchHtml),
    makeMoveRowInline(initUnit === "kg" ? "Кількість (кг)" : "Сума (грн)", `<input id="mMoveVal" type="text" inputmode="decimal" autocomplete="off" style="${inpStyle}" value="${valStr}">`, "", "lblMoveVal"),
    calcBarHtml,
    makeMoveRowInline("Відповідальний", `<select id="mResp" style="${inpStyle}">${pOpts}</select>`, showResp),
    rec ? makeMoveRowInline("Коментар", `<input id="mComm" style="${inpStyle}" value="${escAttr(rec.comment || "")}">`) : ""
  ].join("");

  const btns = getModalButtonsHtml("move", rec);
  const title = rec ? `${rec.op_type} (№${rec.id})` : "Переміщення";

  openAppModal({
    title,
    bodyHtml: `${rowsHtml}${btns}`,
    onOpen: () => {
      updateMoveButtonsUI();
      const valInp = document.getElementById("mMoveVal");
      if (valInp) {
        valInp.addEventListener("input", function() {
          const cleaned = this.value.replace(/\./g, ",").replace(/[^0-9,+\-*/\s]/g, "");
          if (this.value !== cleaned) this.value = cleaned;
        });
        valInp.addEventListener("blur", function() {
          if (/[+\-*/]/.test(this.value.slice(1))) {
            const res = evalMoveExpr(this.value);
            if (res > 0) this.value = String(res).replace(".", ",");
          }
        });
      }
    }
  });
}

async function saveMoveOp(status) {
  const op_date = document.getElementById("mDate").value;
  if (!op_date) { alert("Вкажіть дату операції!"); return; }

  const fName = moveState.from;
  const tName = moveState.to;
  if (!fName || !tName) {
    alert("Оберіть торгову точку «Звідки» та торгову точку «Куди»!");
    return;
  }
  if (fName === tName) {
    alert("Торгові точки «Звідки» та «Куди» мають бути різними!");
    return;
  }

  const valInp = document.getElementById("mMoveVal");
  const val = evalMoveExpr(valInp ? valInp.value : "");
  if (val <= 0) {
    alert("Введіть коректну кількість або суму (більшу за 0)!");
    if (valInp) valInp.focus();
    return;
  }

  const respEl = document.getElementById("mResp");
  const resp = respEl ? respEl.value : (users[0] ? users[0].display_name : "");
  if (users.length > 1 && respEl && !resp) {
    if (!confirm("Ввести дані без відповідального?")) return;
  }

  const commEl = document.getElementById("mComm");
  const comm = commEl ? commEl.value.trim() : "";

  const isKg = moveState.unit === "kg";
  const opType = isKg ? "Переміщення" : "Переміщення (грн)";
  const sFrom = isKg ? +(val * getOutletPrice(fName, op_date)).toFixed(2) : val;
  const sTo = isKg ? +(val * getOutletPrice(tName, op_date)).toFixed(2) : val;

  const row = {
    op_date,
    status,
    op_type: opType,
    outlet_from: fName,
    outlet_to: tName,
    responsible: resp || null,
    seller: null,
    supplier: null,
    expense_category: null,
    is_candy: isKg,
    weight_kg: isKg ? val : 0,
    amount_cash: 0,
    amount_cashless: 0,
    amount_buy: +(sFrom / getCoef(fName)).toFixed(2),
    amount_sell: sFrom,
    amount_sell_to: sTo,
    payment_status: null,
    salary_accrued: 0,
    comment: comm
  };

  if (editingJournalId) {
    const { error } = await db.from("journal").update(row).eq("id", editingJournalId);
    if (error) { alert("Помилка оновлення: " + error.message); return; }
  } else {
    const { error } = await db.from("journal").insert(row);
    if (error) { alert("Помилка збереження: " + error.message); return; }
  }

  editingJournalId = null;
  closeAppModal();
  loadAll();
}
