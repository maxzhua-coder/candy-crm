function openKasaSelectOutletModal() {
  if (!outlets.length) {
    showAlertModal("Спочатку додайте хоча б одну торгову точку в Довідниках!", "Немає торгових точок");
    return;
  }
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const btnStyle = isMob
    ? "width:100%; padding:14px 16px; font-size:16px; font-weight:600; text-align:center;"
    : "width:100%; padding:9px 12px; font-size:14px; font-weight:600; text-align:center;";

  const ttBtns = outlets.map(o => {
    const safeName = o.name.replace(/'/g, "\'");
    return `<button type="button" class="btn btn-blue" style="${btnStyle}" onclick="openKasaFormModal('${safeName}')">${o.name}</button>`;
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

function calcSellerShiftZp(sellerName, opDate, totalRevenue) {
  const sObj = allSellers.find(s => s.name === sellerName);
  if (!sObj) return 0;
  const sRates = rates
    .filter(rt => rt.seller_id === sObj.id && rt.effective_date <= opDate)
    .sort((a, b) => b.effective_date.localeCompare(a.effective_date) || b.id - a.id);
  const r = sRates[0];
  if (!r) return 0;
  const calc = (+r.fixed_rate || 0) + totalRevenue * ((+r.percent_rate || 0) / 100);
  const zp = (+r.min_daily || 0) > 0 ? Math.max(calc, +r.min_daily) : calc;
  return +zp.toFixed(2);
}

function makeFormRowInline(label, controlHtml, extraClass) {
  return `
    <div class="${extraClass || ''}" style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
      <label style="margin:0; font-size:14px; font-weight:600; color:#334155; white-space:nowrap;">${label}</label>
      <div style="width:155px; flex-shrink:0;">${controlHtml}</div>
    </div>`;
}

function openKasaFormModal(ttName, rec) {
  editingJournalId = rec ? rec.id : null;
  const ttObj = allOutlets.find(o => o.name === ttName) || {};
  const isEditCashless = rec && rec.op_type === "Каса б/г";
  const hasTerminal = (+ttObj.cashless_fee_pct > 0) || !!ttObj.has_cashless;
  const hasDailyFee = !rec && (+ttObj.daily_fee > 0);

  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : today;
  const defSeller = rec ? (rec.seller || "") : (ttObj.default_seller || "");
  const defResp = rec ? (rec.responsible || "") : (curUser ? curUser.display_name : "");

  const showResp = users.length > 1 ? "" : "hidden";
  const sOpts = buildSelectOpts(sellers, "name", "name", defSeller);
  const pOpts = buildSelectOpts(users, "display_name", "display_name", defResp, users.length > 1 ? "— Не вибрано —" : undefined);

  const cashVal = rec && !isEditCashless ? fmtEditNum(rec.amount_cash) : "";
  const cashlessVal = rec ? fmtEditNum(isEditCashless ? (rec.amount_cashless || rec.amount_cash) : rec.amount_cashless) : "";
  const feeVal = hasDailyFee ? String(ttObj.daily_fee).replace(".", ",") : "";
  const commVal = rec ? escAttr(rec.comment || "") : "";

  const inpStyle = "width:100%; box-sizing:border-box; margin:0;";

  let rowsHtml = [
    makeFormRowInline("Дата", `<input id="mDate" type="date" style="${inpStyle}" value="${defDate}">`),
    makeFormRowInline("Продавець", `<select id="mSeller" style="${inpStyle}">${sOpts}</select>`)
  ];

  if (!rec) {
    rowsHtml.push(makeFormRowInline("Готівка (грн)", `<input id="mCash" class="num-only" style="${inpStyle}" value="">`));
    if (hasTerminal) {
      rowsHtml.push(makeFormRowInline("Безготівка (грн)", `<input id="mCashless" class="num-only" style="${inpStyle}" value="">`));
    } else {
      rowsHtml.push(`<input id="mCashless" type="hidden" value="">`);
    }
    if (hasDailyFee) {
      rowsHtml.push(makeFormRowInline("Місце (грн)", `<input id="mFee" class="num-only" style="${inpStyle}" value="${feeVal}">`));
    } else {
      rowsHtml.push(`<input id="mFee" type="hidden" value="">`);
    }
  } else if (isEditCashless) {
    rowsHtml.push(`<input id="mCash" type="hidden" value="">`);
    rowsHtml.push(makeFormRowInline("Безготівка (грн)", `<input id="mCashless" class="num-only" style="${inpStyle}" value="${cashlessVal}">`));
  } else {
    rowsHtml.push(makeFormRowInline("Готівка (грн)", `<input id="mCash" class="num-only" style="${inpStyle}" value="${cashVal}">`));
    rowsHtml.push(`<input id="mCashless" type="hidden" value="">`);
  }

  rowsHtml.push(makeFormRowInline("Відповідальний", `<select id="mResp" style="${inpStyle}">${pOpts}</select>`, showResp));
  if (rec) {
    rowsHtml.push(makeFormRowInline("Коментар", `<input id="mComm" style="${inpStyle}" value="${commVal}">`));
  }

  const btns = getModalButtonsHtml("kasa", rec);
  const modalTitle = rec
    ? `${rec.op_type} ${ttName} (№${rec.id})`
    : `Каса ${ttName}`;

  openAppModal({
    title: modalTitle,
    bodyHtml: `
      <input id="mTt" type="hidden" value="${escAttr(ttName)}">
      <input id="mEditOpType" type="hidden" value="${rec ? escAttr(rec.op_type) : ''}">
      ${rowsHtml.join("")}
      ${btns}`,
    onOpen: () => {
      if (!rec) {
        const inp = document.getElementById("mCash");
        if (inp) inp.focus();
      }
    }
  });
}

async function saveKasaOp(status) {
  const op_date = document.getElementById("mDate").value;
  if (!op_date) { showAlertModal("Вкажіть дату операції!"); return; }

  const tt = document.getElementById("mTt").value;
  const ttObj = allOutlets.find(o => o.name === tt) || {};
  const feePct = +ttObj.cashless_fee_pct || 0;
  const termResp = ttObj.terminal_responsible || null;

  const cash = parseNum(document.getElementById("mCash").value);
  const cashlessEl = document.getElementById("mCashless");
  const cashless = cashlessEl ? parseNum(cashlessEl.value) : 0;
  const feeEl = document.getElementById("mFee");
  const fee = feeEl ? parseNum(feeEl.value) : 0;
  const seller = document.getElementById("mSeller").value;
  const respEl = document.getElementById("mResp");
  const resp = respEl ? respEl.value : (users[0] ? users[0].display_name : "");
  const commEl = document.getElementById("mComm");
  const comm = commEl ? commEl.value.trim() : "";

  const executeSave = async () => {
    const totalRev = cash + cashless;
    const zp = calcSellerShiftZp(seller, op_date, totalRev);
    const coef = getCoef(tt);

    if (editingJournalId) {
      const editOpType = document.getElementById("mEditOpType").value || "Каса";
      const isCl = editOpType === "Каса б/г";
      const rev = isCl ? cashless : cash;
      const row = {
        op_date,
        status,
        op_type: editOpType,
        outlet_from: tt,
        outlet_to: null,
        responsible: resp || null,
        seller: seller || null,
        supplier: null,
        expense_category: null,
        is_candy: null,
        weight_kg: 0,
        amount_cash: isCl ? 0 : cash,
        amount_cashless: isCl ? cashless : 0,
        amount_buy: +(rev / coef).toFixed(2),
        amount_sell: 0,
        amount_sell_to: 0,
        payment_status: null,
        salary_accrued: zp,
        link_group: null,
        comment: comm
      };
      const oldRec = journal.find(j => j.id === editingJournalId);
      const { error } = await db.from("journal").update(row).eq("id", editingJournalId);
      if (error) { showAlertModal("Помилка оновлення: " + error.message); return; }
      editingJournalId = null;
      closeAppModal();
      await loadAll();
      // Якщо змінилась безготівка або її дата — пропонуємо перерахувати комісію
      if (isCl && oldRec && (+(oldRec.amount_cashless || oldRec.amount_cash) !== cashless || oldRec.op_date !== op_date)) {
        await askRecalcCashlessFee(tt, [oldRec.op_date, op_date]);
      }
      return;
    }

    const rowsToInsert = [];
    const baseRow = {
      op_date,
      status,
      outlet_from: tt,
      outlet_to: null,
      responsible: resp || null,
      seller: seller || null,
      supplier: null,
      expense_category: null,
      is_candy: null,
      weight_kg: 0,
      amount_cash: 0,
      amount_cashless: 0,
      amount_buy: 0,
      amount_sell: 0,
      amount_sell_to: 0,
      payment_status: null,
      salary_accrued: 0,
      link_group: null,
      comment: ""
    };

    if (cash > 0 || cashless === 0) {
      rowsToInsert.push({
        ...baseRow,
        op_type: "Каса",
        amount_cash: cash,
        amount_buy: +(cash / coef).toFixed(2),
        salary_accrued: zp,
        comment: ""
      });
    }

    if (cashless > 0) {
      const clOwner = termResp || resp || null;
      rowsToInsert.push({
        ...baseRow,
        op_type: "Каса б/г",
        responsible: clOwner,
        amount_cashless: cashless,
        amount_buy: +(cashless / coef).toFixed(2),
        salary_accrued: cash > 0 ? 0 : zp,
        comment: ""
      });

      if (feePct > 0) {
        const bankFee = +(cashless * feePct / 100).toFixed(2);
        if (bankFee > 0) {
          const cats = Array.isArray(expenseCategories) ? expenseCategories : [];
          const bankCat = cats.find(c => !!c.is_cashless_fee)
            || cats.find(c => /банк|еквайр|термінал|коміс/i.test(c.name))
            || null;
          const catName = bankCat ? bankCat.name : null;

          rowsToInsert.push({
            ...baseRow,
            op_type: "Витрата",
            responsible: clOwner,
            seller: null,
            expense_category: catName,
            amount_cash: bankFee,
            comment: catName || "Комісія банку"
          });
        }
      }
    }

    if (fee > 0) {
      const hasPlaceCat = Array.isArray(expenseCategories) && expenseCategories.some(c => c.name === "Місце");
      rowsToInsert.push({
        ...baseRow,
        op_type: "Витрата",
        seller: null,
        expense_category: hasPlaceCat ? "Місце" : null,
        amount_cash: fee,
        comment: "Місце"
      });
    }

    const { error } = await db.from("journal").insert(rowsToInsert);
    if (error) { showAlertModal("Помилка збереження: " + error.message); return; }

    closeAppModal();
    loadAll();
  };

  const afterDateValidated = async () => {
    if (users.length > 1 && respEl && !resp && (cash > 0 || fee > 0 || cashless === 0)) {
      openConfirmModal({
        title: "Увага",
        message: "Ввести дані без відповідально?",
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

// ===== Перерахунок комісії банку за день по ТТ =====
async function askRecalcCashlessFee(tt, dates, onDone) {
  const queue = Array.from(new Set(dates.filter(Boolean)));
  if (!queue.length) { if (onDone) onDone(); return; }
  const opDate = queue.shift();
  const next = () => askRecalcCashlessFee(tt, queue, onDone);

  const ttObj = allOutlets.find(o => o.name === tt) || {};
  const feePct = +ttObj.cashless_fee_pct || 0;
  if (feePct <= 0) return next();

  const { data, error } = await db.from("journal").select("*")
    .eq("outlet_from", tt).eq("op_date", opDate);
  if (error) { showAlertModal("Не вдалося перевірити комісію: " + error.message); return; }

  const cats = Array.isArray(expenseCategories) ? expenseCategories : [];
  const bankCat = cats.find(c => !!c.is_cashless_fee)
    || cats.find(c => /банк|еквайр|термінал|коміс/i.test(c.name))
    || null;
  const catName = bankCat ? bankCat.name : null;

  const active = data.filter(j => j.status !== "deleted");
  const clRows = active.filter(j => j.op_type === "Каса б/г");
  const isFeeRow = j => j.op_type === "Витрата" && (j.comment === "Комісія банку" || (catName && j.comment === catName && j.expense_category === catName));
  const feeRows = active.filter(isFeeRow).sort((a, b) => a.id - b.id);
  // Остання видалена комісія за цей день, яку можна відновити
  const deletedFee = data.filter(j => j.status === "deleted" && isFeeRow(j)).sort((a, b) => b.id - a.id)[0];

  const total = clRows.reduce((s, j) => s + (+j.amount_cashless || +j.amount_cash || 0), 0);
  const newFee = +(total * feePct / 100).toFixed(2);
  const oldFee = +feeRows.reduce((s, j) => s + (+j.amount_cash || 0), 0).toFixed(2);
  if (Math.abs(newFee - oldFee) < 0.005) return next();

  const money = v => v.toFixed(2).replace(".", ",") + " грн";

  const apply = async () => {
    let res = { error: null };
    let extra = feeRows;
    if (newFee > 0 && feeRows.length) {
      res = await db.from("journal").update({ amount_cash: newFee }).eq("id", feeRows[0].id);
      extra = feeRows.slice(1);
    } else if (newFee > 0 && deletedFee) {
      res = await db.from("journal").update({
        amount_cash: newFee,
        status: clRows.some(j => j.status === "posted") ? "posted" : "draft"
      }).eq("id", deletedFee.id);
    } else if (newFee > 0) {
      const first = clRows[0];
      res = await db.from("journal").insert({
        op_date: opDate,
        status: clRows.some(j => j.status === "posted") ? "posted" : "draft",
        op_type: "Витрата",
        outlet_from: tt,
        outlet_to: null,
        responsible: ttObj.terminal_responsible || first.responsible || null,
        seller: null,
        supplier: null,
        expense_category: catName,
        is_candy: null,
        weight_kg: 0,
        amount_cash: newFee,
        amount_cashless: 0,
        amount_buy: 0,
        amount_sell: 0,
        amount_sell_to: 0,
        payment_status: null,
        salary_accrued: 0,
        link_group: null,
        comment: catName || "Комісія банку"
      });
    }
    if (!res.error && extra.length) {
      res = await db.from("journal").update({ status: "deleted" }).in("id", extra.map(j => j.id));
    }
    if (res.error) { showAlertModal("Помилка перерахунку комісії: " + res.error.message); return; }
    await loadAll();
    await next();
  };

  openConfirmModal({
    title: "Комісія банку",
    message: `Перерахувати комісію за ${fmtDate(opDate)} по ТТ «${tt}»?<br><br>Було: <b>${money(oldFee)}</b><br>Буде: <b>${money(newFee)}</b>`,
    okText: "Так",
    cancelText: "Ні",
    danger: false,
    onConfirm: apply,
    onCancel: next
  });
}
