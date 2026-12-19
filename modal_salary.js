function openSalarySelectSellerModal() {
  if (!sellers.length) {
    showAlertModal("Спочатку додайте продавців у Довідниках!", "Немає продавців");
    return;
  }
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const btnStyle = isMob
    ? "width:100%; padding:14px 16px; font-size:16px; font-weight:600; text-align:center;"
    : "width:100%; padding:9px 12px; font-size:14px; font-weight:600; text-align:center;";

  const sellerBtns = sellers.map(s => {
    const safeName = s.name.replace(/'/g, "\'");
    return `<button type="button" class="btn btn-blue" style="${btnStyle}" onclick="openSalaryFormModal('${safeName}')">${s.name}</button>`;
  }).join("");

  openAppModal({
    title: "Оберіть продавця",
    bodyHtml: `
      <div style="display:flex; flex-direction:column; gap:${isMob ? '10px' : '8px'};">
        ${sellerBtns}
        <button type="button" class="btn btn-gray" style="${btnStyle} margin-top:4px;" onclick="closeAppModal()">Відміна</button>
      </div>`
  });
}

function makeSalaryRowInline(label, controlHtml) {
  return `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
      <label style="margin:0; font-size:14px; font-weight:600; color:#334155; white-space:nowrap;">${label}</label>
      <div style="width:170px; flex-shrink:0;">${controlHtml}</div>
    </div>`;
}

function openSalaryFormModal(sellerName, rec, prefillSum) {
  editingJournalId = rec ? rec.id : null;

  const resolvedSeller = rec ? (rec.seller || sellerName) : sellerName;
  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : today;
  const sumVal = rec ? fmtEditNum(rec.amount_cash) : (prefillSum > 0 ? String(prefillSum) : "");
  const commVal = rec ? (rec.comment || "") : "";

  const defResp = rec
    ? (rec.responsible || "")
    : (curUser && users.some(u => u.display_name === curUser.display_name) ? curUser.display_name : (users[0] ? users[0].display_name : ""));

  const respList = [
    { v: "", l: "— не обрано —" },
    ...users.map(u => ({ v: u.display_name, l: u.display_name }))
  ];
  const pOpts = buildSelectOpts(respList, "v", "l", defResp);
  const inpStyle = "width:100%; box-sizing:border-box; margin:0;";

  const rowsHtml = [
    makeSalaryRowInline("Дата", `<input id="mDate" type="date" style="${inpStyle}" value="${defDate}">`),
    makeSalaryRowInline("Сума (грн)", `<input id="mSum" class="num-only" style="${inpStyle}" value="${sumVal}">`),
    makeSalaryRowInline("З чийого гаманця", `<select id="mResp" style="${inpStyle}">${pOpts}</select>`),
    makeSalaryRowInline("Коментар", `<input id="mComm" style="${inpStyle}" value="${escAttr(commVal)}">`)
  ].join("");

  const btns = getModalButtonsHtml("salary", rec);
  const title = rec
    ? `Виплата ЗП: ${resolvedSeller} (№${rec.id})`
    : `Виплата ЗП: ${resolvedSeller}`;

  openAppModal({
    title,
    bodyHtml: `
      <input id="mSel" type="hidden" value="${escAttr(resolvedSeller)}">
      ${rowsHtml}
      ${btns}`,
    onOpen: () => {
      if (!rec) {
        const inp = document.getElementById("mSum");
        if (inp) {
          inp.focus();
          if (inp.value) inp.select();
        }
      }
    }
  });
}

async function saveSalaryOp(status) {
  const op_date = document.getElementById("mDate").value;
  if (!op_date) { showAlertModal("Вкажіть дату операції!"); return; }

  const seller = document.getElementById("mSel").value;
  const sum = parseNum(document.getElementById("mSum").value);
  if (sum <= 0) { showAlertModal("Введіть суму виплати!"); return; }

  const resp = document.getElementById("mResp").value || null;
  const comm = document.getElementById("mComm").value.trim();

  const executeSave = async () => {
    const row = {
      op_date,
      status,
      op_type: "Виплата ЗП",
      outlet_from: null,
      outlet_to: null,
      responsible: resp,
      seller: seller || null,
      supplier: null,
      expense_category: null,
      is_candy: false,
      weight_kg: 0,
      amount_cash: sum,
      amount_cashless: 0,
      amount_buy: 0,
      amount_sell: 0,
      amount_sell_to: 0,
      payment_status: "paid",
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

  if (typeof validateOpDateRules === "function") {
    validateOpDateRules(op_date, executeSave);
  } else {
    await executeSave();
  }
}
