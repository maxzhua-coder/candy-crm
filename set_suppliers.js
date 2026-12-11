function renderSuppliersTab() {
  const isAdmin = curUser && curUser.role === "admin";
  const rows = suppliers.map(s => `<tr><td><b>${s.name}</b></td>${isAdmin ? `<td><button class="btn btn-red" style="padding:3px 7px" onclick="delSup(${s.id},'${s.name}')">Вид.</button></td>` : ''}</tr>`).join("");
  const addBox = isAdmin ? `<div class="sub-actions"><input id="newSup" placeholder="Новий постачальник" style="padding:7px; border:1px solid #cbd5e1; border-radius:6px"><button class="btn btn-blue" onclick="addSup()">+ Додати</button></div>` : "";
  return `<h3 style="margin-top:0">Постачальники</h3>${addBox}<table class="tbl-compact"><tr><th>Назва</th>${isAdmin?'<th>Дії</th>':''}</tr>${rows}</table>`;
}

async function addSup() {
  const name = document.getElementById("newSup").value.trim();
  if (name) { await db.from("suppliers").insert({ name }); loadAll(); }
}

async function delSup(id, name) {
  if (confirm(`Видалити постачальника "${name}"?`)) {
    await db.from("suppliers").update({ is_active: false }).eq("id", id);
    loadAll();
  }
}
