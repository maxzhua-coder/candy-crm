let writeoffState = { unit: "kg" };

function makeSpecRowInline(label, controlHtml, extraClass, labelId) {
  const lblAttr = labelId ? `id="${labelId}"` : "";
  return `
    <div class="${extraClass || ''}" style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
      <label ${lblAttr} style="margin:0; font-size:14px; font-weight:600; color:#334155; white-space:nowrap;">${label}</label>
      <div style="width:170px; flex-shrink:0;">${controlHtml}</div>
    </div>`;
}

function openSpecSelectOutletModal(mode) {
  if (!outlets || !outlets.length) {
    showAlertModal("Спочатку додайте хоча б одну торгову точку в Довідниках!", "Немає торгових точок");
    return;
  }
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const btnStyle = isMob
    ? "width:100%; padding:14px 16px; font-size:16px; font-weight:600; text-align:center;"
    : "width:100%; padding:9px 12px; font-size:14px; font-weight:600; text-align:center;";

  const fnName = mode === "writeoff" ? "openWriteoffFormModal" : "openSpecPriceFormModal";
  const ttBtns = outlets.map(o => {
    const safeName = o.name.replace(/'/g, "\'");
    return `<button type="button" class="btn btn-blue" style="${btnStyle}" onclick="${fnName}('${safeName}')">${o.name}</button>`;
  }).join("");

  openAppModal({
    title: "Оберіть торгову точку",
    bodyHtml: `
      <div style="display:flex; flex-direction:column; gap:${isMob ? '10px' : '8px'};">
        ${ttBtns}
        <button type="button" class="btn btn-gray" style="${btnStyle} margin-top:4px;" onclick="closeAppModal()">Відміна</button>
      </div>`
  });
}

function syncSpecPriceFields(source) {
  const kgEl = document.getElementById("mSpecKg");
  const priceEl = document.getElementById("mSpecUnitPrice");
  const totalEl = document.getElementById("mSpecTotalCash");
  if (!kgEl || !priceEl || !totalEl) return;

  const kg = evalMoveExpr(kgEl.value);
  const price = parseNum(priceEl.value);
  const total = parseNum(totalEl.value);

  if (source === "kg") {
    if (kg > 0 && price > 0) {
      totalEl.value = fmtEditNum(+(kg * price).toFixed(2));
    } else if (kg > 0 && total > 0) {
      priceEl.value = fmtEditNum(+(total / kg).toFixed(2));
    }
  } else if (source === "price") {
    if (kg > 0 && price > 0) {
      totalEl.value = fmtEditNum(+(kg * price).toFixed(2));
    } else if (price <= 0) {
      totalEl.value = "";
    }
  } else if (source === "total") {
    if (kg > 0 && total > 0) {
      priceEl.value = fmtEditNum(+(total / kg).toFixed(2));
    } else if (total <= 0) {
      priceEl.value = "";
    }
  }
}

function isSpecRecInKasa(rec) {
  if (!rec) return false;
  if (rec.in_kasa === true) return true;
  return /\[В касі\]/i.test(String(rec.comment || ""));
}

function stripSpecInKasaTag(rawComm) {
  return String(rawComm || "").replace(/\s*\[В касі\]\s*/gi, " ").trim();
}

function openSpecPriceFormModal(ttName, rec) {
  editingJournalId = rec ? rec.id : null;
  const resolvedTt = rec ? (rec.outlet_from || rec.outlet_to || ttName) : ttName;
  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : today;
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;

  const kgVal = rec ? fmtEditNum(rec.weight_kg) : "";
  const totalCashVal = rec ? fmtEditNum(rec.amount_cash) : "";
  let unitPriceVal = "";
  if (rec && +rec.weight_kg > 0 && +rec.amount_cash > 0) {
    unitPriceVal = fmtEditNum(+(+rec.amount_cash / +rec.weight_kg).toFixed(2));
  }

  const inKasaChecked = isSpecRecInKasa(rec);
  const cleanComm = rec ? stripSpecInKasaTag(rec.comment) : "";

  const showResp = users.length > 1 ? "" : "hidden";
  const defResp = rec ? (rec.responsible || "") : (curUser ? curUser.display_name : "");
  const pOpts = buildSelectOpts(users, "display_name", "display_name", defResp, users.length > 1 ? "— Не вибрано —" : undefined);

  const inpStyle = "width:100%; box-sizing:border-box; margin:0;";
  const calcTriggerWidth = isMob ? "46px" : "38px";
  const calcTriggerFont = isMob ? "20px" : "16px";

  const kgWithCalcHtml = `
    <div style="display:flex; align-items:stretch; width:100%;">
      <input id="mSpecKg" class="num-only" oninput="syncSpecPriceFields('kg')" style="flex:1; min-width:0; margin:0; border-top-right-radius:0; border-bottom-right-radius:0;" value="${kgVal}">
      <button type="button" onclick="openSubCalcModal('mSpecKg', 'Калькулятор (кг)', () => syncSpecPriceFields('kg'))"
        style="width:${calcTriggerWidth}; flex-shrink:0; margin:0; padding:0; font-size:${calcTriggerFont}; background:#e2e8f0; border:1px solid #cbd5e1; border-left:none; border-top-right-radius:6px; border-bottom-right-radius:6px; cursor:pointer; display:flex; align-items:center; justify-content:center;"
        title="Калькулятор">🧮</button>
    </div>`;

  const inKasaRowHtml = `
    <div style="margin:6px 0 10px 0;">
      <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:14px; font-weight:600; color:#334155;">
        <input id="mSpecInKasa" type="checkbox" style="width:17px; height:17px; cursor:pointer;" ${inKasaChecked ? "checked" : ""}>
        <span>Врахувати в касу</span>
      </label>
    </div>`;

  const rowsHtml = [
    makeSpecRowInline("Дата", `<input id="mDate" type="date" style="${inpStyle}" value="${defDate}">`),
    makeSpecRowInline("Кількість (кг)", kgWithCalcHtml),
    makeSpecRowInline("Спецціна за 1 кг", `<input id="mSpecUnitPrice" class="num-only" oninput="syncSpecPriceFields('price')" style="${inpStyle}" value="${unitPriceVal}">`),
    makeSpecRowInline("Отримана сума", `<input id="mSpecTotalCash" class="num-only" oninput="syncSpecPriceFields('total')" style="${inpStyle}" value="${totalCashVal}">`),
    inKasaRowHtml,
    makeSpecRowInline("Відповідальний", `<select id="mResp" style="${inpStyle}">${pOpts}</select>`, showResp),
    rec ? makeSpecRowInline("Коментар", `<input id="mComm" style="${inpStyle}" value="${escAttr(cleanComm)}">`) : ""
  ].join("");

  const btns = getModalButtonsHtml("specprice", rec);
  const title = rec ? `Спецціна: ${resolvedTt} (№${rec.id})` : `Спецціна: ${resolvedTt}`;

  openAppModal({
    title,
    bodyHtml: `
      <input id="mTt" type="hidden" value="${escAttr(resolvedTt)}">
      ${rowsHtml}
      ${btns}`,
    onOpen: () => {
      if (!rec) {
        const inp = document.getElementById("mSpecKg");
        if (inp) inp.focus();
      }
    }
  });
}

async function saveSpecPriceOp(status) {
  const op_date = document.getElementById("mDate").value;
  if (!op_date) {
    showAlertModal("Вкажіть дату операції!");
    return;
  }

  const ttName = document.getElementById("mTt").value;
  const kg = evalMoveExpr(document.getElementById("mSpecKg").value);
  const unitPrice = parseNum(document.getElementById("mSpecUnitPrice").value);
  let totalCash = parseNum(document.getElementById("mSpecTotalCash").value);

  if (kg <= 0) {
    showAlertModal("Введіть кількість (кг), більшу за 0!");
    return;
  }

  if (totalCash <= 0 && unitPrice > 0) {
    totalCash = +(kg * unitPrice).toFixed(2);
  }

  if (totalCash <= 0) {
    showAlertModal("Вкажіть спецціну за 1 кг або загальну отриману суму!");
    return;
  }

  const inKasaEl = document.getElementById("mSpecInKasa");
  const isInKasa = !!(inKasaEl && inKasaEl.checked);

  const respEl = document.getElementById("mResp");
  const resp = isInKasa ? null : (respEl ? respEl.value : (users[0] ? users[0].display_name : ""));
  const commEl = document.getElementById("mComm");
  const rawComm = commEl ? stripSpecInKasaTag(commEl.value) : "";
  const finalComm = isInKasa
    ? (rawComm ? `[В касі] ${rawComm}` : "[В касі]")
    : rawComm;

  const executeSave = async () => {
    const basePrice = getOutletPrice(ttName, op_date);
    const baseSell = +(kg * basePrice).toFixed(2);
    const row = {
      op_date,
      status,
      op_type: "Спецціна",
      outlet_from: ttName,
      outlet_to: null,
      responsible: resp || null,
      seller: null,
      supplier: null,
      expense_category: null,
      is_candy: true,
      weight_kg: kg,
      amount_cash: totalCash,
      amount_cashless: 0,
      amount_buy: +(baseSell / getCoef(ttName)).toFixed(2),
      amount_sell: baseSell,
      amount_sell_to: 0,
      payment_status: isInKasa ? "in_kasa" : null,
      salary_accrued: 0,
      link_group: null,
      comment: finalComm
    };

    if (editingJournalId) {
      const { error } = await db.from("journal").update(row).eq("id", editingJournalId);
      if (error) { showAlertModal("Помилка оновлення: " + error.message); return; }
    } else {
      const { error } = await db.from("journal").insert(row);
      if (error) { showAlertModal("Помилка збереження: " + error.message); return; }
    }

    editingJournalId = null;
    closeAppModal();
    loadAll();
  };

  const afterDateValidated = async () => {
    if (!isInKasa && users.length > 1 && respEl && !resp) {
      openConfirmModal({
        title: "Увага",
        message: "Ввести дані без відповідального?",
        okText: "Так",
        cancelText: "Відміна",
        danger: false,
        onConfirm: executeSave
      });
      return;
    }
    await executeSave();
  };

  if (typeof validateOpDateRules === "function") {
    validateOpDateRules(op_date, afterDateValidated);
  } else {
    await afterDateValidated();
  }
}

function selectWriteoffUnit(unit) {
  writeoffState.unit = unit;
  updateWriteoffButtonsUI();
  const inp = document.getElementById("mWriteoffVal");
  if (inp) inp.focus();
}

function updateWriteoffButtonsUI() {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const btnKg = document.getElementById("woUnitKg");
  const btnUah = document.getElementById("woUnitUah");
  const uPad = isMob ? "10px 0" : "7px 0";
  const uSize = isMob ? "16px" : "14px";
  if (btnKg && btnUah) {
    const isKg = writeoffState.unit === "kg";
    btnKg.style.cssText = `flex:1; padding:${uPad}; font-size:${uSize}; font-weight:700; border-radius:6px; cursor:pointer; `
      + (isKg ? "background:#2563eb; color:#fff; border:2px solid #1d4ed8;" : "background:#f1f5f9; color:#334155; border:1px solid #cbd5e1;");
    btnUah.style.cssText = `flex:1; padding:${uPad}; font-size:${uSize}; font-weight:700; border-radius:6px; cursor:pointer; `
      + (!isKg ? "background:#2563eb; color:#fff; border:2px solid #1d4ed8;" : "background:#f1f5f9; color:#334155; border:1px solid #cbd5e1;");
  }

  const valLbl = document.getElementById("lblWriteoffVal");
  if (valLbl) {
    valLbl.innerText = writeoffState.unit === "kg" ? "Кількість (кг)" : "Сума (грн)";
  }
}

function openWriteoffFormModal(ttName, rec) {
  editingJournalId = rec ? rec.id : null;
  const resolvedTt = rec ? (rec.outlet_from || rec.outlet_to || ttName) : ttName;
  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : today;
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;

  let initUnit = "kg";
  if (rec) {
    if (rec.op_type === "Списання (грн)" || rec.is_candy === false || (+rec.weight_kg <= 0 && +rec.amount_sell > 0)) {
      initUnit = "uah";
    }
  }
  writeoffState.unit = initUnit;

  const rawVal = rec ? (initUnit === "kg" ? rec.weight_kg : rec.amount_sell) : 0;
  const valStr = fmtEditNum(rawVal);

  const showResp = users.length > 1 ? "" : "hidden";
  const defResp = rec ? (rec.responsible || "") : (curUser ? curUser.display_name : "");
  const pOpts = buildSelectOpts(users, "display_name", "display_name", defResp, users.length > 1 ? "— Не вибрано —" : undefined);

  const inpStyle = "width:100%; box-sizing:border-box; margin:0;";
  const unitSwitchHtml = `
    <div style="display:flex; gap:6px; width:100%;">
      <button type="button" id="woUnitKg" onclick="selectWriteoffUnit('kg')">КГ</button>
      <button type="button" id="woUnitUah" onclick="selectWriteoffUnit('uah')">ГРН</button>
    </div>`;

  const calcTriggerWidth = isMob ? "46px" : "38px";
  const calcTriggerFont = isMob ? "20px" : "16px";
  const valWithCalcHtml = `
    <div style="display:flex; align-items:stretch; width:100%;">
      <input id="mWriteoffVal" class="num-only" style="flex:1; min-width:0; margin:0; border-top-right-radius:0; border-bottom-right-radius:0;" value="${valStr}">
      <button type="button" onclick="openSubCalcModal('mWriteoffVal', writeoffState.unit === 'kg' ? 'Калькулятор (кг)' : 'Калькулятор (грн)')"
        style="width:${calcTriggerWidth}; flex-shrink:0; margin:0; padding:0; font-size:${calcTriggerFont}; background:#e2e8f0; border:1px solid #cbd5e1; border-left:none; border-top-right-radius:6px; border-bottom-right-radius:6px; cursor:pointer; display:flex; align-items:center; justify-content:center;"
        title="Калькулятор">🧮</button>
    </div>`;

  const rowsHtml = [
    makeSpecRowInline("Дата", `<input id="mDate" type="date" style="${inpStyle}" value="${defDate}">`),
    makeSpecRowInline("Одиниця", unitSwitchHtml),
    makeSpecRowInline(initUnit === "kg" ? "Кількість (кг)" : "Сума (грн)", valWithCalcHtml, "", "lblWriteoffVal"),
    makeSpecRowInline("Відповідальний", `<select id="mResp" style="${inpStyle}">${pOpts}</select>`, showResp),
    rec ? makeSpecRowInline("Коментар", `<input id="mComm" style="${inpStyle}" value="${escAttr(rec.comment || "")}">`) : ""
  ].join("");

  const btns = getModalButtonsHtml("writeoff", rec);
  const title = rec ? `${rec.op_type}: ${resolvedTt} (№${rec.id})` : `Списання: ${resolvedTt}`;

  openAppModal({
    title,
    bodyHtml: `
      <input id="mTt" type="hidden" value="${escAttr(resolvedTt)}">
      ${rowsHtml}
      ${btns}`,
    onOpen: () => {
      updateWriteoffButtonsUI();
      if (!rec) {
        const inp = document.getElementById("mWriteoffVal");
        if (inp) inp.focus();
      }
    }
  });
}

async function saveWriteoffOp(status) {
  const op_date = document.getElementById("mDate").value;
  if (!op_date) {
    showAlertModal("Вкажіть дату операції!");
    return;
  }

  const ttName = document.getElementById("mTt").value;
  const valInp = document.getElementById("mWriteoffVal");
  const val = evalMoveExpr(valInp ? valInp.value : "");
  if (val <= 0) {
    showAlertModal("Введіть коректну кількість або суму (більшу за 0)!");
    return;
  }

  const respEl = document.getElementById("mResp");
  const resp = respEl ? respEl.value : (users[0] ? users[0].display_name : "");
  const commEl = document.getElementById("mComm");
  const comm = commEl ? commEl.value.trim() : "";

  const executeSave = async () => {
    const isKg = writeoffState.unit === "kg";
    const opType = isKg ? "Списання" : "Списання (грн)";
    const sellSum = isKg ? +(val * getOutletPrice(ttName, op_date)).toFixed(2) : val;

    const row = {
      op_date,
      status,
      op_type: opType,
      outlet_from: ttName,
      outlet_to: null,
      responsible: resp || null,
      seller: null,
      supplier: null,
      expense_category: null,
      is_candy: isKg,
      weight_kg: isKg ? val : 0,
      amount_cash: 0,
      amount_cashless: 0,
      amount_buy: +(sellSum / getCoef(ttName)).toFixed(2),
      amount_sell: sellSum,
      amount_sell_to: 0,
      payment_status: null,
      salary_accrued: 0,
      link_group: null,
      comment: comm
    };

    if (editingJournalId) {
      const { error } = await db.from("journal").update(row).eq("id", editingJournalId);
      if (error) { showAlertModal("Помилка оновлення: " + error.message); return; }
    } else {
      const { error } = await db.from("journal").insert(row);
      if (error) { showAlertModal("Помилка збереження: " + error.message); return; }
    }

    editingJournalId = null;
    closeAppModal();
    loadAll();
  };

  const afterDateValidated = async () => {
    if (users.length > 1 && respEl && !resp) {
      openConfirmModal({
        title: "Увага",
        message: "Ввести дані без відповідального?",
        okText: "Так",
        cancelText: "Відміна",
        danger: false,
        onConfirm: executeSave
      });
      return;
    }
    await executeSave();
  };

  if (typeof validateOpDateRules === "function") {
    validateOpDateRules(op_date, afterDateValidated);
  } else {
    await afterDateValidated();
  }
}
