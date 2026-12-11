function openModal(type) {
  const yest = new Date(Date.now() - 86400000).toISOString().slice(0,10);
  const today = new Date().toISOString().slice(0,10);
  const ttOpts = outlets.map(o => `<option value="${o.name}">${o.name}</option>`).join("");
  const pOpts = users.map(u => `<option value="${u.display_name}">${u.display_name}</option>`).join("");
  const sOpts = sellers.map(s => `<option value="${s.name}">${s.name}</option>`).join("");
  const supOpts = suppliers.map(s => `<option value="${s.name}">${s.name}</option>`).join("");
  const showResp = users.length > 1 ? "" : "hidden";
  const btns = `<div style="margin-top:12px; display:flex; gap:6px">${curUser.role==='admin'?`<button class="btn btn-green" onclick="saveOp('${type}','posted')">Провести</button>`:''}<button class="btn btn-yellow" onclick="saveOp('${type}','draft')">Записати</button><button class="btn btn-gray" onclick="closeModal()">Відміна</button></div>`;

  let h = "";
  if (type === "kasa") {
    h = `<h3>Каса дня</h3><div class="row2"><div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${yest}"></div><div class="form-group"><label>Точка</label><select id="mTt" onchange="onTtChange()">${ttOpts}</select></div></div><div class="row2"><div class="form-group"><label>Готівка</label><input id="mCash" type="number" value="0"></div><div class="form-group" id="boxCashless"><label>Безготівка</label><input id="mCashless" type="number" value="0"></div></div><div class="row2"><div class="form-group"><label>Продавець</label><select id="mSeller">${sOpts}</select></div><div class="form-group ${showResp}"><label>Відповідальний</label><select id="mResp">${pOpts}</select></div></div><div class="form-group"><label>Коментар</label><input id="mComm"></div>${btns}`;
  } else if (type === "buy") {
    h = `<h3>Закупівля</h3><div class="row2"><div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${today}"></div><div class="form-group"><label>Точка</label><select id="mTt">${ttOpts}</select></div></div><div class="row2"><div class="form-group"><label>Постачальник</label><select id="mSup">${supOpts}</select></div><div class="form-group"><label>Тип</label><select id="mCandy"><option value="true">Цукерки (кг)</option><option value="false">Супутка (грн)</option></select></div></div><div class="row2"><div class="form-group"><label>Вага (кг)</label><input id="mKg" type="number" value="0"></div><div class="form-group"><label>Сума закупівлі</label><input id="mBuy" type="number" value="0"></div></div><div class="form-group"><label>Сума продажу (супутка)</label><input id="mSell" type="number" value="0"></div><div class="row2"><div class="form-group"><label>Оплата</label><select id="mPay"><option value="paid">Оплачено одразу</option><option value="debt">В борг</option><option value="advance">В рахунок авансу</option></select></div><div class="form-group ${showResp}"><label>Хто оплатив</label><select id="mResp">${pOpts}</select></div></div>${btns}`;
  } else if (type === "move") {
    h = `<h3>Переміщення</h3><div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${today}"></div><div class="row2"><div class="form-group"><label>Звідки</label><select id="mFrom">${ttOpts}</select></div><div class="form-group"><label>Куди</label><select id="mTo">${ttOpts}</select></div></div><div class="row2"><div class="form-group"><label>Тип</label><select id="mCandy"><option value="true">Цукерки (кг)</option><option value="false">Супутка (грн)</option></select></div><div class="form-group"><label>Кг або Сума грн</label><input id="mVal" type="number" value="0"></div></div><div class="form-group ${showResp}"><label>Відповідальний</label><select id="mResp">${pOpts}</select></div>${btns}`;
  } else if (type === "exp") {
    h = `<h3>Витрата або Виплата ЗП</h3><div class="row2"><div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${today}"></div><div class="form-group"><label>Тип</label><select id="mExpType"><option value="Витрата">Поточна витрата</option><option value="Виплата ЗП">Виплата ЗП</option></select></div></div><div class="form-group"><label>ТТ або Продавець</label><select id="mTarget"><option value="Загальні витрати">Загальні витрати</option>${ttOpts}${sOpts}</select></div><div class="row2"><div class="form-group"><label>Сума (грн)</label><input id="mCash" type="number" value="0"></div><div class="form-group ${showResp}"><label>З чийого гаманця</label><select id="mResp">${pOpts}</select></div></div><div class="form-group"><label>Коментар</label><input id="mComm"></div>${btns}`;
  } else if (type === "spec") {
    h = `<h3>Спецдії та Залишки</h3><div class="form-group"><label>Операція</label><select id="mSpecType"><option value="Спецціна">Продаж за спецціною (кг)</option><option value="Списання">Списання товару (брак/просрочка)</option><option value="Взяв додому">Взяв партнер додому (товар)</option><option value="Передача готівки">Передача готівки між партнерами</option><option value="Аванс під товар">Аванс під товар (гроші в борг)</option><option value="Виведення прибутку">Виведення прибутку</option><option value="Стартовий залишок грошей">Стартовий залишок грошей</option><option value="Стартовий залишок товару">Стартовий залишок товару</option></select></div><div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${today}"></div><div class="row2"><div class="form-group"><label>Хто / Звідки (ТТ або Партнер)</label><select id="mFrom">${ttOpts}${pOpts}</select></div><div class="form-group"><label>Кому / Куди (Партнер, ТТ, Постач.)</label><select id="mTo">${pOpts}${ttOpts}${supOpts}</select></div></div><div class="row2"><div class="form-group"><label>Вага (кг) або Сума (грн)</label><input id="mCash" type="number" value="0"></div><div class="form-group"><label>Спецціна за кг (або продаж старт)</label><input id="mSell" type="number" value="0"></div></div>${btns}`;
  }
  document.getElementById("modalBody").innerHTML = h;
  document.getElementById("modalBg").style.display = "flex";
  if (type === "kasa") onTtChange();
}

function onTtChange() {
  const tt = outlets.find(o => o.name === document.getElementById("mTt").value);
  if (!tt) return;
  document.getElementById("boxCashless").style.display = tt.has_cashless ? "block" : "none";
  if (tt.default_seller) document.getElementById("mSeller").value = tt.default_seller;
}

function closeModal() { document.getElementById("modalBg").style.display = "none"; }
async function saveOp(type, status) {
  const op_date = document.getElementById("mDate").value;
  const respEl = document.getElementById("mResp");
  const resp = respEl ? respEl.value : users[0].display_name;
  let row = { op_date, status };
  if (type === "kasa") {
    const tt = document.getElementById("mTt").value;
    const cash = +document.getElementById("mCash").value, cashless = +document.getElementById("mCashless").value;
    const seller = document.getElementById("mSeller").value, sObj = sellers.find(s => s.name === seller);
    let zp = 0;
    if (sObj) { const r = rates.find(rt => rt.seller_id === sObj.id && rt.effective_date <= op_date); if (r) zp = +r.fixed_rate + (cash + cashless) * (+r.percent_rate / 100); }
    row = { ...row, op_type: "Каса", outlet_from: tt, responsible: resp, seller, amount_cash: cash, amount_cashless: cashless, amount_buy: +((cash+cashless)/getCoef(tt)).toFixed(2), salary_accrued: zp, comment: document.getElementById("mComm").value };
  } else if (type === "buy") {
    const tt = outlets.find(o => o.name === document.getElementById("mTt").value);
    const is_candy = document.getElementById("mCandy").value === "true", kg = +document.getElementById("mKg").value, buy = +document.getElementById("mBuy").value;
    row = { ...row, op_type: "Закупівля", outlet_to: tt.name, supplier: document.getElementById("mSup").value, is_candy, weight_kg: kg, amount_buy: buy, amount_sell: is_candy ? +(kg * +tt.base_price).toFixed(2) : +document.getElementById("mSell").value, payment_status: document.getElementById("mPay").value, responsible: resp };
  } else if (type === "move") {
    const f = outlets.find(o => o.name === document.getElementById("mFrom").value), t = outlets.find(o => o.name === document.getElementById("mTo").value);
    const is_candy = document.getElementById("mCandy").value === "true", val = +document.getElementById("mVal").value;
    const sFrom = is_candy ? +(val * +f.base_price).toFixed(2) : val, sTo = is_candy ? +(val * +t.base_price).toFixed(2) : val;
    row = { ...row, op_type: "Переміщення", outlet_from: f.name, outlet_to: t.name, is_candy, weight_kg: is_candy?val:0, amount_sell: sFrom, amount_sell_to: sTo, amount_buy: +(sFrom/getCoef(f.name)).toFixed(2), responsible: resp };
  } else if (type === "exp") {
    const et = document.getElementById("mExpType").value, trg = document.getElementById("mTarget").value;
    row = { ...row, op_type: et, outlet_from: et==="Витрата"?trg:null, seller: et==="Виплата ЗП"?trg:null, amount_cash: +document.getElementById("mCash").value, responsible: resp, comment: document.getElementById("mComm").value };
  } else if (type === "spec") {
    const st = document.getElementById("mSpecType").value, f = document.getElementById("mFrom").value, t = document.getElementById("mTo").value;
    const c = +document.getElementById("mCash").value, s = +document.getElementById("mSell").value;
    const ttObj = outlets.find(o => o.name === f);
    if (st === "Спецціна" && ttObj) { const baseS = +(c * +ttObj.base_price).toFixed(2); row = { ...row, op_type: st, outlet_from: f, responsible: t, weight_kg: c, amount_cash: +(c * s).toFixed(2), amount_sell: baseS, amount_buy: +(baseS/getCoef(f)).toFixed(2) }; }
    else if ((st === "Списання" || st === "Взяв додому") && ttObj) { const baseS = +(c * +ttObj.base_price).toFixed(2); row = { ...row, op_type: st, outlet_from: f, responsible: t, weight_kg: c, amount_sell: baseS, amount_buy: +(baseS/getCoef(f)).toFixed(2) }; }
    else if (st === "Передача готівки") row = { ...row, op_type: st, outlet_from: f, outlet_to: t, amount_cash: c };
    else if (st === "Аванс під товар") row = { ...row, op_type: st, responsible: f, supplier: t, amount_cash: c };
    else if (st === "Виведення прибутку" || st === "Стартовий залишок грошей") row = { ...row, op_type: st, responsible: f, amount_cash: c };
    else if (st === "Стартовий залишок товару") row = { ...row, op_type: st, outlet_to: t, amount_buy: c, amount_sell: s };
  }
  await db.from("journal").insert(row);
  closeModal(); loadAll();
}
