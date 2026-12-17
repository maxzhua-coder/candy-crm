function makePartnerRowInline(label, controlHtml, extraClass) {
  return `
    <div class="${extraClass || ''}" style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
      <label style="margin:0; font-size:14px; font-weight:600; color:#334155; white-space:nowrap;">${label}</label>
      <div style="width:175px; flex-shrink:0;">${controlHtml}</div>
    </div>`;
}

function parseTransferComment(rawComm) {
  const s = (rawComm || "").trim();
  const m = s.match(/^→\s*([^/]+?)(?:\s*\/\/\s*(.*))?$/);
  if (m) {
    return { recipient: m[1].trim(), text: (m[2] || "").trim() };
  }
  return { recipient: "", text: s };
}

function buildTransferComment(recipient, text) {
  const r = (recipient || "").trim();
  const t = (text || "").trim();
  if (r && t) return `→ ${r} // ${t}`;
  if (r) return `→ ${r}`;
  return t;
}

function openTransferModal(rec) {
  editingJournalId = rec ? rec.id : null;
  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : today;
  const isAdmin = curUser && curUser.role === "admin";
  const curName = curUser ? curUser.display_name : "";

  const parsed = rec ? parseTransferComment(rec.comment) : { recipient: "", text: "" };
  const defFrom = rec
    ? (rec.responsible || rec.outlet_from || curName)
    : curName;
  const defTo = rec
    ? (rec.outlet_to || parsed.recipient || "")
    : "";

  const inpStyle = "width:100%; box-sizing:border-box; margin:0;";

  let fromControlHtml = "";
  if (isAdmin) {
    const fromOpts = buildSelectOpts(users, "display_name", "display_name", defFrom);
    fromControlHtml = `<select id="mTrFrom" style="${inpStyle}" onchange="onTransferFromChange()">${fromOpts}</select>`;
  } else {
    fromControlHtml = `
      <input type="hidden" id="mTrFrom" value="${escAttr(defFrom)}">
      <div style="padding:8px 10px; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:6px; font-weight:600; color:#1e293b;">${defFrom}</div>`;
  }

  const otherUsers = users.filter(u => u.display_name !== defFrom);
  let toControlHtml = "";
  if (!isAdmin && otherUsers.length === 1) {
    const onlyOther = otherUsers[0].display_name;
    toControlHtml = `
      <input type="hidden" id="mTrTo" value="${escAttr(onlyOther)}">
      <div style="padding:8px 10px; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:6px; font-weight:600; color:#1e293b;">${onlyOther}</div>`;
  } else {
    const targetList = otherUsers.length > 0 ? otherUsers : users;
    const initTo = (defTo && defTo !== defFrom) ? defTo : (targetList[0] ? targetList[0].display_name : "");
    const toOpts = buildSelectOpts(targetList, "display_name", "display_name", initTo);
    toControlHtml = `<select id="mTrTo" style="${inpStyle}">${toOpts}</select>`;
  }

  const cashVal = rec ? fmtEditNum(rec.amount_cash) : "";
  const btns = getModalButtonsHtml("transfer", rec);
  const title = rec ? `Передача коштів (№${rec.id})` : "Передача коштів";

  openAppModal({
    title,
    bodyHtml: `
      ${makePartnerRowInline("Дата", `<input id="mDate" type="date" style="${inpStyle}" value="${defDate}">`)}
      ${makePartnerRowInline("Хто передав", fromControlHtml)}
      ${makePartnerRowInline("Кому передав", toControlHtml)}
      ${makePartnerRowInline("Сума (грн)", `<input id="mCash" class="num-only" style="${inpStyle}" value="${cashVal}">`)}
      ${rec ? makePartnerRowInline("Коментар", `<input id="mComm" style="${inpStyle}" value="${escAttr(parsed.text)}">`) : ""}
      ${btns}`,
    onOpen: () => {
      if (!rec) {
        const inp = document.getElementById("mCash");
        if (inp) inp.focus();
      }
    }
  });
}

function onTransferFromChange() {
  const fromEl = document.getElementById("mTrFrom");
  const toEl = document.getElementById("mTrTo");
  if (!fromEl || !toEl || toEl.tagName !== "SELECT") return;
  const fromVal = fromEl.value;
  const curTo = toEl.value;
  const filtered = users.filter(u => u.display_name !== fromVal);
  const list = filtered.length > 0 ? filtered : users;
  const nextTo = (curTo && curTo !== fromVal) ? curTo : (list[0] ? list[0].display_name : "");
  toEl.innerHTML = buildSelectOpts(list, "display_name", "display_name", nextTo);
}

async function saveTransferOp(status) {
  const op_date = document.getElementById("mDate").value;
  if (!op_date) {
    openAppModal({
      title: "Помилка",
      titleColor: "#dc2626",
      bodyHtml: `<p style="margin:0;">Вкажіть дату операції!</p>`,
      buttons: [{ text: "ОК", type: "gray", primary: true, onClick: closeAppModal }]
    });
    return;
  }

  const fromUser = document.getElementById("mTrFrom").value.trim();
  const toUser = document.getElementById("mTrTo").value.trim();
  const cash = parseNum(document.getElementById("mCash").value);

  if (!fromUser || !toUser || fromUser === toUser) {
    openAppModal({
      title: "Помилка",
      titleColor: "#dc2626",
      bodyHtml: `<p style="margin:0;">Оберіть різних користувачів у полях «Хто передав» та «Кому передав»!</p>`,
      buttons: [{ text: "ОК", type: "gray", primary: true, onClick: closeAppModal }]
    });
    return;
  }

  if (cash <= 0) {
    openAppModal({
      title: "Помилка",
      titleColor: "#dc2626",
      bodyHtml: `<p style="margin:0;">Введіть суму передачі (більшу за 0)!</p>`,
      buttons: [{ text: "ОК", type: "gray", primary: true, onClick: closeAppModal }]
    });
    return;
  }

  const commEl = document.getElementById("mComm");
  const extraComm = commEl ? commEl.value.trim() : "";
  const fullComment = buildTransferComment(toUser, extraComm);

  const row = {
    op_date,
    status,
    op_type: "Передача готівки",
    outlet_from: null,
    outlet_to: toUser,
    responsible: fromUser,
    seller: null,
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
    comment: fullComment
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

function openAdvanceSelectSupplierModal() {
  if (!suppliers || !suppliers.length) {
    openAppModal({
      title: "Немає постачальників",
      titleColor: "#dc2626",
      bodyHtml: `<p style="margin:0; font-size:15px;">Спочатку додайте хоча б одного постачальника в Довідниках!</p>`,
      buttons: [{ text: "Зрозуміло", type: "gray", primary: true, onClick: closeAppModal }]
    });
    return;
  }

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const btnStyle = isMob
    ? "width:100%; padding:14px 16px; font-size:16px; font-weight:600; text-align:center;"
    : "width:100%; padding:9px 12px; font-size:14px; font-weight:600; text-align:center;";

  const sortedSups = suppliers.slice().sort((a, b) => a.name.localeCompare(b.name, "uk"));
  const supBtns = sortedSups.map(s => {
    const safeName = s.name.replace(/'/g, "\'");
    return `<button type="button" class="btn btn-blue" style="${btnStyle}" onclick="openAdvanceFormModal('${safeName}')">${s.name}</button>`;
  }).join("");

  openAppModal({
    title: "Оберіть постачальника",
    bodyHtml: `
      <div style="display:flex; flex-direction:column; gap:${isMob ? '10px' : '8px'};">
        ${supBtns}
        <button type="button" class="btn btn-gray" style="${btnStyle} margin-top:4px;" onclick="closeAppModal()">Відміна</button>
      </div>`
  });
}

function openAdvanceFormModal(supName, rec) {
  editingJournalId = rec ? rec.id : null;
  const resolvedSup = rec ? (rec.supplier || supName) : supName;
  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : today;
  const isAdmin = curUser && curUser.role === "admin";
  const curName = curUser ? curUser.display_name : "";

  const defResp = rec ? (rec.responsible || curName) : curName;
  const cashVal = rec ? fmtEditNum(rec.amount_cash) : "";
  const inpStyle = "width:100%; box-sizing:border-box; margin:0;";

  let respControlHtml = "";
  if (isAdmin && users.length > 1) {
    const pOpts = buildSelectOpts(users, "display_name", "display_name", defResp);
    respControlHtml = `<select id="mResp" style="${inpStyle}">${pOpts}</select>`;
  } else {
    respControlHtml = `
      <input type="hidden" id="mResp" value="${escAttr(defResp)}">
      <div style="padding:8px 10px; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:6px; font-weight:600; color:#1e293b;">${defResp}</div>`;
  }

  const btns = getModalButtonsHtml("advance", rec);
  const title = rec ? `Аванс постачальнику: ${resolvedSup} (№${rec.id})` : `Аванс постачальнику: ${resolvedSup}`;

  openAppModal({
    title,
    bodyHtml: `
      <input id="mSup" type="hidden" value="${escAttr(resolvedSup)}">
      ${makePartnerRowInline("Дата", `<input id="mDate" type="date" style="${inpStyle}" value="${defDate}">`)}
      ${makePartnerRowInline("Сума (грн)", `<input id="mCash" class="num-only" style="${inpStyle}" value="${cashVal}">`)}
      ${makePartnerRowInline("З чийого гаманця", respControlHtml)}
      ${rec ? makePartnerRowInline("Коментар", `<input id="mComm" style="${inpStyle}" value="${escAttr(rec.comment || "")}">`) : ""}
      ${btns}`,
    onOpen: () => {
      if (!rec) {
        const inp = document.getElementById("mCash");
        if (inp) inp.focus();
      }
    }
  });
}

async function applyFifoAdvanceSettlement(supName, payerName, payDateIso, availableCash) {
  let rem = +(+availableCash).toFixed(2);
  if (rem <= 0) return 0;

  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const unpaid = (journal || [])
    .filter(j =>
      j.status === "posted" &&
      j.supplier === supName &&
      buyOps.includes(j.op_type) &&
      (+j.amount_buy || 0) > 0 &&
      (!j.responsible || j.responsible === "Борг" || j.payment_status === "debt")
    )
    .slice()
    .sort((a, b) => (a.op_date || "").localeCompare(b.op_date || "") || (a.id - b.id));

  for (const inv of unpaid) {
    const invSum = +(+inv.amount_buy).toFixed(2);
    if (rem >= invSum) {
      let totalSell = +inv.amount_sell || 0;
      if (inv.link_group) {
        const pair = (journal || []).filter(j => j.link_group === inv.link_group);
        totalSell = pair.reduce((acc, item) => acc + (+item.amount_sell || 0), 0);
      }
      const userComm = stripAutoMarkupComment(inv.comment);
      const newComment = buildBuyFullComment(totalSell, invSum, payDateIso, userComm);

      const { error } = await db.from("journal").update({
        responsible: payerName,
        payment_status: "paid",
        comment: newComment
      }).eq("id", inv.id);

      if (!error) {
        rem = +(rem - invSum).toFixed(2);
      }
    }
  }

  return rem;
}

async function saveAdvanceOp(status) {
  const op_date = document.getElementById("mDate").value;
  if (!op_date) {
    openAppModal({
      title: "Помилка",
      titleColor: "#dc2626",
      bodyHtml: `<p style="margin:0;">Вкажіть дату операції!</p>`,
      buttons: [{ text: "ОК", type: "gray", primary: true, onClick: closeAppModal }]
    });
    return;
  }

  const supName = document.getElementById("mSup").value.trim();
  const cash = parseNum(document.getElementById("mCash").value);
  const resp = document.getElementById("mResp").value.trim();
  const commEl = document.getElementById("mComm");
  const comm = commEl ? commEl.value.trim() : "";

  if (cash <= 0) {
    openAppModal({
      title: "Помилка",
      titleColor: "#dc2626",
      bodyHtml: `<p style="margin:0;">Введіть суму авансу (більшу за 0)!</p>`,
      buttons: [{ text: "ОК", type: "gray", primary: true, onClick: closeAppModal }]
    });
    return;
  }

  let finalCash = cash;
  if (status === "posted" && supName && resp) {
    finalCash = await applyFifoAdvanceSettlement(supName, resp, op_date, cash);
  }

  if (finalCash <= 0) {
    if (editingJournalId) {
      await db.from("journal").delete().eq("id", editingJournalId);
    }
    editingJournalId = null;
    closeAppModal();
    loadAll();
    return;
  }

  const row = {
    op_date,
    status,
    op_type: "Аванс під товар",
    outlet_from: null,
    outlet_to: null,
    responsible: resp || null,
    seller: null,
    supplier: supName || null,
    expense_category: null,
    is_candy: null,
    weight_kg: 0,
    amount_cash: finalCash,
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
}

function openWithdrawModal(rec) {
  editingJournalId = rec ? rec.id : null;
  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : today;
  const isAdmin = curUser && curUser.role === "admin";
  const curName = curUser ? curUser.display_name : "";

  const defResp = rec ? (rec.responsible || curName) : curName;
  const cashVal = rec ? fmtEditNum(rec.amount_cash) : "";
  const inpStyle = "width:100%; box-sizing:border-box; margin:0;";

  let respControlHtml = "";
  if (isAdmin && users.length > 1) {
    const pOpts = buildSelectOpts(users, "display_name", "display_name", defResp);
    respControlHtml = `<select id="mResp" style="${inpStyle}">${pOpts}</select>`;
  } else {
    respControlHtml = `
      <input type="hidden" id="mResp" value="${escAttr(defResp)}">
      <div style="padding:8px 10px; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:6px; font-weight:600; color:#1e293b;">${defResp}</div>`;
  }

  const btns = getModalButtonsHtml("withdraw", rec);
  const title = rec ? `Виведення коштів (№${rec.id})` : "Виведення коштів";

  openAppModal({
    title,
    bodyHtml: `
      ${makePartnerRowInline("Дата", `<input id="mDate" type="date" style="${inpStyle}" value="${defDate}">`)}
      ${makePartnerRowInline("З чийого гаманця", respControlHtml)}
      ${makePartnerRowInline("Сума (грн)", `<input id="mCash" class="num-only" style="${inpStyle}" value="${cashVal}">`)}
      ${rec ? makePartnerRowInline("Коментар", `<input id="mComm" style="${inpStyle}" value="${escAttr(rec.comment || "")}">`) : ""}
      ${btns}`,
    onOpen: () => {
      if (!rec) {
        const inp = document.getElementById("mCash");
        if (inp) inp.focus();
      }
    }
  });
}

async function saveWithdrawOp(status) {
  const op_date = document.getElementById("mDate").value;
  if (!op_date) {
    openAppModal({
      title: "Помилка",
      titleColor: "#dc2626",
      bodyHtml: `<p style="margin:0;">Вкажіть дату операції!</p>`,
      buttons: [{ text: "ОК", type: "gray", primary: true, onClick: closeAppModal }]
    });
    return;
  }

  const resp = document.getElementById("mResp").value.trim();
  const cash = parseNum(document.getElementById("mCash").value);
  const commEl = document.getElementById("mComm");
  const comm = commEl ? commEl.value.trim() : "";

  if (cash <= 0) {
    openAppModal({
      title: "Помилка",
      titleColor: "#dc2626",
      bodyHtml: `<p style="margin:0;">Введіть суму виведення (більшу за 0)!</p>`,
      buttons: [{ text: "ОК", type: "gray", primary: true, onClick: closeAppModal }]
    });
    return;
  }

  const row = {
    op_date,
    status,
    op_type: "Виведення коштів",
    outlet_from: null,
    outlet_to: null,
    responsible: resp || null,
    seller: null,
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
}
