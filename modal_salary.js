function openSalarySelectSellerModal() {
  if (!sellers || !sellers.length) {
    openAppModal({
      title: "Немає продавців",
      titleColor: "#dc2626",
      bodyHtml: `<p style="margin:0; font-size:15px;">Спочатку додайте хоча б одного активного продавця в Довідниках!</p>`,
      buttons: [{ text: "Зрозуміло", type: "gray", primary: true, onClick: closeAppModal }]
    });
    return;
  }

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const btnStyle = isMob
    ? "width:100%; padding:14px 16px; font-size:16px; font-weight:600; text-align:center;"
    : "width:100%; padding:9px 12px; font-size:14px; font-weight:600; text-align:center;";

  const sortedSellers = sellers.slice().sort((a, b) => a.name.localeCompare(b.name, "uk"));
  const sellerBtns = sortedSellers.map(s => {
    const safeName = s.name.replace(/'/g, "\\'");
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

function makeSalaryRowInline(label, controlHtml, extraClass) {
  return `
    <div class="${extraClass || ''}" style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
      <label style="margin:0; font-size:14px; font-weight:600; color:#334155; white-space:nowrap;">${label}</label>
      <div style="width:170px; flex-shrink:0;">${controlHtml}</div>
    </div>`;
}

function openSalaryFormModal(sellerName, rec) {
  editingJournalId = rec ? rec.id : null;
  const resolvedSeller = rec ? (rec.seller || sellerName) : sellerName;
  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : today;

  const cashVal = rec ? fmtEditNum(rec.amount_cash) : "";
  const showResp = users.length > 1 ? "" : "hidden";
  const defResp = rec ? (rec.responsible || "") : (curUser ? curUser.display_name : "");
  const pOpts = buildSelectOpts(users, "display_name", "display_name", defResp, users.length > 1 ? "— Не вибрано —" : undefined);

  const inpStyle = "width:100%; box-sizing:border-box; margin:0;";

  const rowsHtml = [
    makeSalaryRowInline("Дата", `<input id="mDate" type="date" style="${inpStyle}" value="${defDate}">`),
    makeSalaryRowInline("Сума (грн)", `<input id="mCash" class="num-only" style="${inpStyle}" value="${cashVal}">`),
    makeSalaryRowInline("З чийого гаманця", `<select id="mResp" style="${inpStyle}">${pOpts}</select>`, showResp),
    rec ? makeSalaryRowInline("Коментар", `<input id="mComm" style="${inpStyle}" value="${escAttr(rec.comment || "")}">`) : ""
  ].join("");

  const btns = getModalButtonsHtml("salary", rec);
  const title = rec ? `Виплата ЗП: ${resolvedSeller} (№${rec.id})` : `Виплата ЗП: ${resolvedSeller}`;

  openAppModal({
    title,
    bodyHtml: `
      <input id="mSeller" type="hidden" value="${escAttr(resolvedSeller)}">
      ${rowsHtml}
      ${btns}`,
    onOpen: () => {
      if (!rec) {
        const inp = document.getElementById("mCash");
        if (inp) inp.focus();
      }
    }
  });
}

async function saveSalaryOp(status) {
  const op_date = document.getElementById("mDate").value;
  if (!op_date) { alert("Вкажіть дату операції!"); return; }

  const sellerName = document.getElementById("mSeller").value;
  const cash = parseNum(document.getElementById("mCash").value);
  if (cash <= 0) {
    alert("Введіть суму виплати (більшу за 0)!");
    const inp = document.getElementById("mCash");
    if (inp) inp.focus();
    return;
  }

  const respEl = document.getElementById("mResp");
  const resp = respEl ? respEl.value : (users[0] ? users[0].display_name : "");

  const commEl = document.getElementById("mComm");
  const comm = commEl ? commEl.value.trim() : "";

  const doSave = async () => {
    const row = {
      op_date,
      status,
      op_type: "Виплата ЗП",
      outlet_from: null,
      outlet_to: null,
      responsible: resp || null,
      seller: sellerName || null,
      supplier: null,
      expense_category: null,
      is_candy: null,
      weight_kg: 0,
      amount_cash: cash,
      amount_cashless: 0,
      amount_buy: 0,
      amount_sell: 0,
      amount_sell_to: 0,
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
  };

  if (users.length > 1 && respEl && !resp) {
    openConfirmModal({
      title: "Увага",
      message: "Зберегти виплату ЗП без вибору гаманця (відповідального)?",
      okText: "Так, зберегти",
      cancelText: "Відміна",
      danger: false,
      onConfirm: doSave
    });
    return;
  }

  await doSave();
}
