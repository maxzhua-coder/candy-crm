function renderExpensesTab() {
  const isAdmin = curUser && curUser.role === "admin";
  if (!isAdmin) return `<h3 style="margin-top:0">Види витрат</h3><p style="color:#64748b">Редагування доступне лише адміністратору.</p>`;
  return `
    <h3 style="margin-top:0">Види витрат та постійні місячні тарифи</h3>
    <div class="sub-actions"><input id="newCat" placeholder="Нова категорія (напр. Пакети)" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px"><button class="btn btn-blue" onclick="addCat()">+ Категорія</button></div><hr>
    <h4>Фіксована місячна витрата (Оренда / Податок)</h4>
    <div class="row2"><select id="fixTt"><option value="">Загальні (на всі ТТ)</option>${outlets.map(o=>`<option value="${o.id}">${o.name}</option>`).join("")}</select><input id="fixCat" value="Оренда" placeholder="Назва"></div>
    <div class="row2" style="margin-top:8px"><input id="fixSum" type="number" placeholder="Сума на місяць (грн)"><input id="fixDate" type="date" value="${new Date().toISOString().slice(0,8)}01"></div>
    <button class="btn btn-green" style="margin-top:8px" onclick="addFixedExp()">Зберегти місячний тариф</button>`;
}

async function addCat() {
  const name = document.getElementById("newCat").value.trim();
  if (name) { await db.from("expense_categories").insert({ name }); alert("Категорію додано!"); loadAll(); }
}

async function addFixedExp() {
  const oVal = document.getElementById("fixTt").value, outlet_id = oVal ? +oVal : null, category_name = document.getElementById("fixCat").value.trim(), monthly_amount = +document.getElementById("fixSum").value, effective_date = document.getElementById("fixDate").value;
  if (category_name && monthly_amount > 0) { await db.from("fixed_expenses").insert({ outlet_id, category_name, monthly_amount, effective_date }); alert("Місячний тариф збережено!"); loadAll(); }
}
