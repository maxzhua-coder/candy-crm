function openExpSelectOutletModal() {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const btnStyle = isMob
    ? "width:100%; padding:14px 16px; font-size:16px; font-weight:600; text-align:center;"
    : "width:100%; padding:9px 12px; font-size:14px; font-weight:600; text-align:center;";

  const ttBtns = outlets.map(o => {
    const safeName = o.name.replace(/'/g, "\\'");
    return `<button type="button" class="btn btn-blue" style="${btnStyle}" onclick="openExpFormModal('${safeName}')">${o.name}</button>`;
  }).join("");

  const genBtnStyle = `${btnStyle} background:#7c3aed; color:#fff; border:none;`;

  openAppModal({
    title: "Оберіть торгову точку",
    bodyHtml: `
      <div style="display:flex; flex-direction:column; gap:${isMob ? '10px' : '8px'};">
        ${ttBtns}
        <button type="button" class="btn" style="${genBtnStyle}" onclick="openExpFormModal('Загальні')">Загальні</button>
        <button type="button" class="btn btn-gray" style="${btnStyle} margin-top:4px;" onclick="closeAppModal()">Відміна</button>
      </div>`
  });
}

function makeExpRowInline(label, controlHtml, extraClass) {
  return `
    <div class="${extraClass || ''}" style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:10px;">
      <label style="margin:0; font-size:14px; font-weight:600; color:#334155; white-space:nowrap;">${label}</label>
      <div style="width:170px; flex-shrink:0;">${controlHtml}</div>
    </div>`;
}

function buildExpCategorySelectHtml(selectedCat) {
  const allCats = (typeof expenseCategories !== "undefined" && Array.isArray(expenseCategories))
    ? expenseCategories.slice()
    : [];

  const freqCats = allCats
    .filter(c => !!c.is_frequent)
    .sort((a, b) => a.name.localeCompare(b.name, "uk"));
  const otherCats = allCats
    .filter(c => !c.is_frequent)
    .sort((a, b) => a.name.localeCompare(b.name, "uk"));

  let html = `<option value="">— Не вибрано —</option>`;
  if (selectedCat && !allCats.some(c => c.name === selectedCat)) {
    html += `<option value="${escAttr(selectedCat)}" selected>${selectedCat}</option>`;
  }

  freqCats.forEach(c => {
    const sel = c.name === selectedCat ? "selected" : "";
    html += `<option value="${escAttr(c.name)}" ${sel}>★ ${c.name}</option>`;
  });

  if (freqCats.length > 0 && otherCats.length > 0) {
    const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
    const divider = isMob ? "───────" : "──────────";
    html += `<option disabled>${divider}</option>`;
  }

  otherCats.forEach(c => {
    const sel = c.name === selectedCat ? "selected" : "";
    html += `<option value="${escAttr(c.name)}" ${sel}>${c.name}</option>`;
  });

  return html;
}

function openExpFormModal(targetName, rec) {
  editingJournalId = rec ? rec.id : null;
  const today = new Date().toISOString().slice(0, 10);
  const defDate = rec ? rec.op_date : today;

  let resolvedTarget = targetName || "Загальні";
  if (rec && rec.outlet_from) {
    resolvedTarget = rec.outlet_from === "Загальні витрати" ? "Загальні" : rec.outlet_from;
  }

  let defCat = rec ? (rec.expense_category || "").trim() : "";
  let defComm = rec ? (rec.comment || "").trim() : "";

  if (rec) {
    if (defComm.includes(" // ")) {
      const idx = defComm.indexOf(" // ");
      const leftPart = defComm.slice(0, idx).trim();
      const rightPart = defComm.slice(idx + 4).trim();
      if (!defCat) defCat = leftPart;
      defComm = rightPart;
    } else if (defCat && defComm === defCat) {
      defComm = "";
    } else if (!defCat && defComm) {
      const knownCat = (typeof expenseCategories !== "undefined") && expenseCategories.some(c => c.name === defComm);
      if (knownCat) {
        defCat = defComm;
        defComm = "";
      }
    }
  }

  const catOpts = buildExpCategorySelectHtml(defCat);

  const showResp = users.length > 1 ? "" : "hidden";
  const defResp = rec ? (rec.responsible || "") : (curUser ? curUser.display_name : "");
  const pOpts = buildSelectOpts(users, "display_name", "display_name", defResp, users.length > 1 ? "— Не вибрано —" : undefined);

  const cashVal = rec ? fmtEditNum(rec.amount_cash) : "";
  const inpStyle = "width:100%; box-sizing:border-box; margin:0;";

  const rowsHtml = [
    makeExpRowInline("Дата", `<input id="mDate" type="date" style="${inpStyle}" value="${defDate}">`),
    makeExpRowInline("Стаття витрат", `<select id="mExpCat" style="${inpStyle}">${catOpts}</select>`),
    makeExpRowInline("Сума (грн)", `<input id="mCash" class="num-only" style="${inpStyle}" value="${cashVal}">`),
    makeExpRowInline("Відповідальний", `<select id="mResp" style="${inpStyle}">${pOpts}</select>`, showResp),
    makeExpRowInline("Коментар", `<input id="mComm" style="${inpStyle}" value="${escAttr(defComm)}">`)
  ].join("");

  const btns = getModalButtonsHtml("exp", rec);
  const title = rec ? `Витрата: ${resolvedTarget} (№${rec.id})` : `Витрата: ${resolvedTarget}`;

  openAppModal({
    title,
    bodyHtml: `
      <input id="mTarget" type="hidden" value="${escAttr(resolvedTarget)}">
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

async function saveExpOp(status) {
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

  const trg = document.getElementById("mTarget").value;
  const cat = document.getElementById("mExpCat").value.trim();
  const cash = parseNum(document.getElementById("mCash").value);
  const commRaw = document.getElementById("mComm").value.trim();

  if (!cat && !commRaw) {
    openAppModal({
      title: "Помилка",
      titleColor: "#dc2626",
      bodyHtml: `<p style="margin:0;">Оберіть статтю витрат або заповніть коментар!</p>`,
      buttons: [{ text: "ОК", type: "gray", primary: true, onClick: closeAppModal }]
    });
    return;
  }

  const respEl = document.getElementById("mResp");
  const resp = respEl ? respEl.value : (users[0] ? users[0].display_name : "");

  const doSave = async () => {
    let finalComment = "";
    if (cat && commRaw && commRaw !== cat) finalComment = `${cat} // ${commRaw}`;
    else if (cat) finalComment = cat;
    else finalComment = commRaw;

    const row = {
      op_date,
      status,
      op_type: "Витрата",
      outlet_from: trg,
      outlet_to: null,
      responsible: resp || null,
      seller: null,
      supplier: null,
      expense_category: cat || null,
      is_candy: null,
      weight_kg: 0,
      amount_cash: cash,
      amount_cashless: 0,
      amount_buy: 0,
      amount_sell: 0,
      amount_sell_to: 0,
      payment_status: null,
      salary_accrued: 0,
      link_group: null,
      comment: finalComment
    };

    if (editingJournalId) {
      const { error } = await db.from("journal").update(row).eq("id", editingJournalId);
      if (error) {
        openAppModal({
          title: "Помилка оновлення",
          titleColor: "#dc2626",
          bodyHtml: `<p style="margin:0;">${error.message}</p>`,
          buttons: [{ text: "ОК", type: "gray", primary: true, onClick: closeAppModal }]
        });
        return;
      }
    } else {
      const { error } = await db.from("journal").insert(row);
      if (error) {
        openAppModal({
          title: "Помилка збереження",
          titleColor: "#dc2626",
          bodyHtml: `<p style="margin:0;">${error.message}</p>`,
          buttons: [{ text: "ОК", type: "gray", primary: true, onClick: closeAppModal }]
        });
        return;
      }
    }

    editingJournalId = null;
    closeAppModal();
    loadAll();
  };

  if (users.length > 1 && respEl && !resp) {
    openConfirmModal({
      title: "Увага",
      message: "Ввести дані без відповідального?",
      okText: "Так",
      cancelText: "Відміна",
      danger: false,
      onConfirm: doSave
    });
    return;
  }

  await doSave();
}
