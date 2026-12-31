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
  const row = (label, ctrl) => `<div class="uprof-item"><div class="uprof-row"><div class="uprof-label">${label}</div><div class="uprof-ctrl">${ctrl}</div></div></div>`;
  box.innerHTML =
    row(data.on ? "✅ Підключено" : "Не підключено", data.on
      ? `<button type="button" class="btn btn-gray" onclick="tgRender('off')">Відключити</button>`
      : `<a class="btn btn-blue" href="${link}" target="_blank" rel="noopener">Підключити</a>`) +
    row(data.on ? "Перевірка зв’язку" : "Натиснув Start у боті?",
      `<button type="button" class="btn btn-gray" onclick="tgRender(${data.on ? "'test'" : ""})">${data.on ? "Тест" : "Перевірити"}</button>`) +
    tgTypeList().map(n => row(escAttr(n),
      `<input type="checkbox" class="tg-type" value="${escAttr(n)}" ${data.types.includes(n) ? "checked" : ""} onchange="tgSaveTypes()">`)).join("");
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
