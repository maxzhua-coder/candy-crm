// Сповіщення в Telegram у вікні налаштувань користувача
const TG_BOT = "DvaRachka_bot"; // username бота без @
const TG_TYPES = ["Каса", "Каса б/г", "Витрата", "Закупівля", "Переміщення", "Виплата ЗП", "Передача готівки",
  "Опл. пост.", "Виведення коштів", "Спецціна", "Списання", "Взяв додому", "Повернення боргу"];

function tgTypeList() {
  const found = journal.map(j => String(j.op_type || "").replace(/ \(.*\)$/, "")
    .replace(/^(Аванс під товар|Оплата постачальнику)$/, "Опл. пост."))
    .filter(t => t && !t.startsWith("Стартов"));
  return Array.from(new Set([...TG_TYPES, ...found]));
}

async function tgRender(cmd = "info", list = null) {
  const box = document.getElementById("tgBox");
  if (!box) return;
  const { data, error } = await db.rpc("tg_app", { cmd, list });
  if (error) { box.textContent = "Telegram: " + error.message; return; }
  const link = `https://t.me/${TG_BOT}?start=${data.code}`;
  box.innerHTML = `
    <div class="uset-card">
      <div class="uset-row"><span>${data.on ? "✅ Підключено" : "Не підключено"}</span>
        ${data.on
          ? `<button type="button" class="btn btn-gray" onclick="tgRender('off')">Відключити</button>`
          : `<a class="btn btn-blue" style="text-align:center; text-decoration:none" href="${link}" target="_blank" rel="noopener">Підключити</a>`}</div>
      <div class="uset-row"><span>${data.on ? "Перевірка зв’язку" : "Натиснув Start у боті?"}</span>
        <button type="button" class="btn btn-gray" onclick="tgRender(${data.on ? "'test'" : ""})">${data.on ? "Тест" : "Перевірити"}</button></div>
    </div>
    <div class="uset-title">Про що сповіщати</div>
    <div class="uset-card uset-grid">${tgTypeList().map(n => `
      <label><input type="checkbox" class="tg-type" value="${escAttr(n)}" ${data.types.includes(n) ? "checked" : ""} onchange="tgSaveTypes()">${escAttr(n)}</label>`).join("")}</div>`;
}

function tgSaveTypes() {
  tgRender("types", Array.from(document.querySelectorAll(".tg-type:checked")).map(c => c.value));
}

function openTgModal() {
  if (curUser?.role !== "admin") return;
  openAppModal({
    title: "Сповіщення Telegram",
    bodyHtml: `<div id="tgBox">Завантаження…</div>`,
    buttons: [
      { text: "Назад", type: "gray", onClick: openUserProfileModal },
      { text: "Закрити", type: "gray", onClick: closeAppModal }
    ]
  });
  tgRender();
}
