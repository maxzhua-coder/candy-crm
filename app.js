const SUPABASE_URL = "https://ankebhtycohxatxtcsgm.supabase.co";
const SUPABASE_KEY = "sb_publishable_SfCCI_o55Uz4d6Qmfth6mA_JUgw2Ba6";

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let curUser = null, outlets = [], sellers = [], suppliers = [], users = [], rates = [], journal = [];

async function initApp() {
  try {
    const { data, error } = await db.from("users").select("id").limit(1);
    if (!error && (!data || data.length === 0)) {
      document.getElementById("setupScreen").classList.remove("hidden");
    } else {
      document.getElementById("loginScreen").classList.remove("hidden");
    }
  } catch (e) {
    document.getElementById("loginScreen").classList.remove("hidden");
  }
}
initApp();


async function finishSetup() {
  const sName = document.getElementById("sName").value.trim();
  const sUser = document.getElementById("sUser").value.trim();
  const sPass = document.getElementById("sPass").value.trim();
  if (!sName || !sUser || !sPass) { document.getElementById("sErr").innerText = "Заповніть усі поля адміністратора"; return; }
  const toInsert = [{ username: sUser, password: sPass, display_name: sName, role: "admin" }];
  if (document.getElementById("hasPartner").checked) {
    const pName = document.getElementById("pName").value.trim();
    const pUser = document.getElementById("pUser").value.trim();
    const pPass = document.getElementById("pPass").value.trim();
    if (!pName || !pUser || !pPass) { document.getElementById("sErr").innerText = "Заповніть усі поля партнера"; return; }
    toInsert.push({ username: pUser, password: pPass, display_name: pName, role: "partner" });
  }
  const { error } = await db.from("users").insert(toInsert);
  if (error) { document.getElementById("sErr").innerText = "Помилка збереження"; return; }
  location.reload();
}

async function doLogin() {
  const u = document.getElementById("lUser").value.trim();
  const p = document.getElementById("lPass").value.trim();
  const { data, error } = await db.from("users").select("*").eq("username", u).eq("password", p).eq("is_active", true);
  if (error || !data.length) { document.getElementById("lErr").innerText = "Невірний логін або пароль"; return; }
  curUser = data[0];
  document.getElementById("loginScreen").classList.add("hidden");
  document.getElementById("appScreen").classList.remove("hidden");
  document.getElementById("uName").innerText = curUser.display_name;
  document.getElementById("uRole").innerText = curUser.role === "admin" ? "(Адмін)" : "(Партнер)";
  if (curUser.role !== "admin") document.getElementById("btnNavSet").classList.add("hidden");
  loadAll();
}

function logout() { location.reload(); }

function showTab(id, btn) {
  ["tabHome", "tabJournal", "tabCalc", "tabSet"].forEach(t => document.getElementById(t).classList.add("hidden"));
  document.getElementById(id).classList.remove("hidden");
  document.querySelectorAll(".nav button").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
}

async function loadAll() {
  const [r1, r2, r3, r4, r5, r6] = await Promise.all([
    db.from("outlets").select("*").eq("is_active", true).order("id"),
    db.from("sellers").select("*").eq("is_active", true).order("id"),
    db.from("suppliers").select("*").eq("is_active", true).order("id"),
    db.from("users").select("*").eq("is_active", true).order("id"),
    db.from("salary_rates").select("*").order("effective_date", { ascending: false }),
    db.from("journal").select("*").order("op_date", { ascending: false }).order("id", { ascending: false })
  ]);
  outlets = r1.data || []; sellers = r2.data || []; suppliers = r3.data || [];
  users = r4.data || []; rates = r5.data || []; journal = r6.data || [];
  renderDashboard(); renderJournal(); renderCalc(); renderSettings();
}

function getCoef(ttName) {
  const posted = journal.filter(j => j.status === "posted");
  let s = 0, b = 0;
  posted.forEach(j => {
    if (j.outlet_to === ttName && ["Закупівля", "Стартовий залишок товару"].includes(j.op_type)) { s += +j.amount_sell; b += +j.amount_buy; }
    if (j.outlet_to === ttName && j.op_type === "Переміщення") { s += (+j.amount_sell_to || +j.amount_sell); b += +j.amount_buy; }
  });
  return b > 0 ? (s / b) : 1.4;
}

function renderDashboard() {
  const posted = journal.filter(j => j.status === "posted");
  const drafts = journal.filter(j => j.status === "draft").length;
  document.getElementById("draftBadge").innerText = drafts > 0 ? `(${drafts})` : "";

  let totalCash = 0, cashHtml = "";
  users.forEach(u => {
    const p = u.display_name;
    let c = 0;
    posted.forEach(j => {
      if (j.responsible === p && ["Каса", "Спецціна", "Повернення боргу", "Стартовий залишок грошей"].includes(j.op_type)) c += (+j.amount_cash + +j.amount_cashless);
      if (j.outlet_to === p && j.op_type === "Передача готівки") c += +j.amount_cash;
      if (j.responsible === p && ["Витрата", "Виплата ЗП", "Виведення прибутку", "Аванс під товар", "Оплата постачальнику"].includes(j.op_type)) c -= +j.amount_cash;
      if (j.responsible === p && j.op_type === "Закупівля" && j.payment_status === "paid") c -= +j.amount_buy;
      if (j.outlet_from === p && j.op_type === "Передача готівки") c -= +j.amount_cash;
    });
    totalCash += c;
    if (users.length > 1) cashHtml += `<div class="card"><div class="card-title">Гаманець: ${p}</div><div class="card-val">${c.toFixed(2)} грн</div></div>`;
  });
  cashHtml += `<div class="card" style="background:#eff6ff"><div class="card-title">Загальний кеш бізнесу</div><div class="card-val" style="color:#1d4ed8">${totalCash.toFixed(2)} грн</div></div>`;
  document.getElementById("cashCards").innerHTML = cashHtml;

  let ttHtml = "";
  outlets.forEach(t => {
    let s = 0, b = 0;
    posted.forEach(j => {
      if (j.outlet_to === t.name && ["Закупівля", "Стартовий залишок товару"].includes(j.op_type)) { s += +j.amount_sell; b += +j.amount_buy; }
      if (j.outlet_to === t.name && j.op_type === "Переміщення") { s += (+j.amount_sell_to || +j.amount_sell); b += +j.amount_buy; }
      if (j.outlet_from === t.name && j.op_type === "Каса") { s -= (+j.amount_cash + +j.amount_cashless); b -= +j.amount_buy; }
      if (j.outlet_from === t.name && ["Переміщення", "Спецціна", "Списання", "Взяв додому"].includes(j.op_type)) { s -= +j.amount_sell; b -= +j.amount_buy; }
    });
    const m = b > 0 ? ((s / b - 1) * 100).toFixed(1) : "0.0";
    ttHtml += `<div class="card"><div class="card-title">${t.name} (${t.base_price} грн/кг)</div><div class="card-val">${s.toFixed(0)} грн</div><div class="card-sub">Закупівля: ${b.toFixed(0)} грн | Націнка: ${m}%</div></div>`;
  });
  document.getElementById("ttCards").innerHTML = ttHtml;
}
function renderJournal() {
  const st = document.getElementById("fStatus").value;
  const rows = journal.filter(j => st === "all" || j.status === st);
  let html = `<tr><th>ID</th><th>Дата</th><th>Дія</th><th>Звідки / ТТ</th><th>Куди / Постач.</th><th>Сума</th><th>Відповід.</th><th>Дії</th></tr>`;
  rows.forEach(j => {
    const sum = +j.amount_cash + +j.amount_cashless + (j.op_type === "Закупівля" ? +j.amount_buy : 0);
    let btns = "";
    if (curUser.role === "admin") {
      if (j.status !== "posted") btns += `<button class="btn btn-green" style="padding:3px 7px" onclick="setStatus(${j.id},'posted')">Провести</button> `;
      if (j.status !== "deleted") btns += `<button class="btn btn-red" style="padding:3px 7px" onclick="setStatus(${j.id},'deleted')">Вид.</button>`;
    }
    html += `<tr class="${j.status}"><td>${j.id}</td><td>${j.op_date}</td><td><b>${j.op_type}</b><br><small>${j.comment||""}</small></td><td>${j.outlet_from||""}</td><td>${j.outlet_to||j.supplier||j.seller||""}</td><td>${sum.toFixed(2)}</td><td>${j.responsible||""}</td><td>${btns}</td></tr>`;
  });
  document.getElementById("jTable").innerHTML = html;
}

async function setStatus(id, status) {
  await db.from("journal").update({ status }).eq("id", id);
  loadAll();
}

function renderCalc() {
  const posted = journal.filter(j => j.status === "posted");
  let supHtml = "";
  suppliers.forEach(s => {
    let bal = 0;
    posted.forEach(j => {
      if (j.supplier === s.name && j.op_type === "Закупівля" && j.payment_status === "debt") bal -= +j.amount_buy;
      if (j.supplier === s.name && ["Аванс під товар", "Оплата постачальнику"].includes(j.op_type)) bal += +j.amount_cash;
    });
    supHtml += `<div style="padding:6px 0; border-bottom:1px solid #eee"><b>${s.name}:</b> <span style="color:${bal<0?'red':'green'}">${bal.toFixed(2)} грн</span></div>`;
  });
  document.getElementById("supBalances").innerHTML = supHtml || "Немає постачальників";

  let selHtml = "";
  sellers.forEach(s => {
    let acc = 0, paid = 0;
    posted.forEach(j => {
      if (j.seller === s.name) acc += +j.salary_accrued;
      if (j.seller === s.name && j.op_type === "Виплата ЗП") paid += +j.amount_cash;
    });
    selHtml += `<div style="padding:6px 0; border-bottom:1px solid #eee"><b>${s.name}:</b> До виплати <b>${(acc - paid).toFixed(2)} грн</b></div>`;
  });
  document.getElementById("selBalances").innerHTML = selHtml || "Немає продавців";
}

function renderSettings() {
  document.getElementById("setOutlets").innerHTML = outlets.map(o => `<div>• <b>${o.name}</b> — ${o.base_price} грн/кг</div>`).join("");
  document.getElementById("rateSeller").innerHTML = sellers.map(s => `<option value="${s.id}">${s.name}</option>`).join("");
}

async function addOutlet() {
  const name = document.getElementById("newTtName").value.trim();
  const base_price = +document.getElementById("newTtPrice").value;
  const has_cashless = document.getElementById("newTtCashless").value === "true";
  if (name) { await db.from("outlets").insert({ name, base_price, has_cashless }); loadAll(); }
}

async function addSimple(table, inpId) {
  const name = document.getElementById(inpId).value.trim();
  if (name) { await db.from(table).insert({ name }); document.getElementById(inpId).value = ""; loadAll(); }
}

async function addRate() {
  const seller_id = +document.getElementById("rateSeller").value;
  const fixed_rate = +document.getElementById("rateFixed").value;
  const percent_rate = +document.getElementById("ratePct").value;
  await db.from("salary_rates").insert({ seller_id, effective_date: "2020-01-01", fixed_rate, percent_rate });
  alert("Ставку збережено!"); loadAll();
}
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
    h = `<h3>Закупівля</h3><div class="row2"><div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${today}"></div><div class="form-group"><label>Точка</label><select id="mTt">${ttOpts}</select></div></div><div class="row2"><div class="form-group"><label>Постачальник</label><select id="mSup">${supOpts}</select></div><div class="form-group"><label>Тип</label><select id="mCandy"><option value="true">Цукерки (кг)</option><option value="false">Супутка (грн)</option></select></div></div><div class="row2"><div class="form-group"><label>Вага (кг)</label><input id="mKg" type="number" value="0"></div><div class="form-group"><label>Сума закупівлі</label><input id="mBuy" type="number" value="0"></div></div><div class="form-group"><label>Сума продажу (супутка)</label><input id="mSell" type="number" value="0"></div><div class="row2"><div class="form-group"><label>Оплата</label><select id="mPay"><option value="paid">Оплачено одразу</option><option value="debt">В борг</option></select></div><div class="form-group ${showResp}"><label>Хто оплатив</label><select id="mResp">${pOpts}</select></div></div>${btns}`;
  } else if (type === "move") {
    h = `<h3>Переміщення</h3><div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${today}"></div><div class="row2"><div class="form-group"><label>Звідки</label><select id="mFrom">${ttOpts}</select></div><div class="form-group"><label>Куди</label><select id="mTo">${ttOpts}</select></div></div><div class="row2"><div class="form-group"><label>Тип</label><select id="mCandy"><option value="true">Цукерки (кг)</option><option value="false">Супутка (грн)</option></select></div><div class="form-group"><label>Кг або Сума грн</label><input id="mVal" type="number" value="0"></div></div><div class="form-group ${showResp}"><label>Відповідальний</label><select id="mResp">${pOpts}</select></div>${btns}`;
  } else if (type === "exp") {
    h = `<h3>Витрата або Виплата ЗП</h3><div class="row2"><div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${today}"></div><div class="form-group"><label>Тип</label><select id="mExpType"><option value="Витрата">Поточна витрата</option><option value="Виплата ЗП">Виплата ЗП</option></select></div></div><div class="form-group"><label>ТТ або Продавець</label><select id="mTarget"><option value="Загальні витрати">Загальні витрати</option>${ttOpts}${sOpts}</select></div><div class="row2"><div class="form-group"><label>Сума (грн)</label><input id="mCash" type="number" value="0"></div><div class="form-group ${showResp}"><label>З чийого гаманця</label><select id="mResp">${pOpts}</select></div></div><div class="form-group"><label>Коментар</label><input id="mComm"></div>${btns}`;
  } else if (type === "spec") {
    h = `<h3>Спецдії та Залишки</h3><div class="form-group"><label>Операція</label><select id="mSpecType"><option value="Передача готівки">Передача готівки між партнерами</option><option value="Виведення прибутку">Виведення прибутку</option><option value="Стартовий залишок грошей">Стартовий залишок грошей</option><option value="Стартовий залишок товару">Стартовий залишок товару</option></select></div><div class="form-group"><label>Дата</label><input id="mDate" type="date" value="${today}"></div><div class="row2"><div class="form-group"><label>Хто / Звідки</label><select id="mFrom">${pOpts}${ttOpts}</select></div><div class="form-group"><label>Кому / Куди</label><select id="mTo">${pOpts}${ttOpts}</select></div></div><div class="row2"><div class="form-group"><label>Сума / Закупівля</label><input id="mCash" type="number" value="0"></div><div class="form-group"><label>Сума продажу (старт)</label><input id="mSell" type="number" value="0"></div></div>${btns}`;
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
    if (st === "Передача готівки") row = { ...row, op_type: st, outlet_from: f, outlet_to: t, amount_cash: c };
    else if (st === "Виведення прибутку" || st === "Стартовий залишок грошей") row = { ...row, op_type: st, responsible: f, amount_cash: c };
    else if (st === "Стартовий залишок товару") row = { ...row, op_type: st, outlet_to: t, amount_buy: c, amount_sell: s };
  }
  await db.from("journal").insert(row);
  closeModal(); loadAll();
}
