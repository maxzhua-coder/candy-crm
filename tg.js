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
    <div class="uprof-row"><div class="uprof-label">Сповіщення в Telegram</div><div class="uprof-ctrl">
      ${data.on
        ? `<button type="button" class="btn btn-gray" onclick="tgRender('off')">Відключити</button>`
        : `<a class="btn btn-blue" href="${link}" target="_blank" rel="noopener">Підключити Telegram</a>`}
    </div></div>
    <div class="uprof-desc">${data.on ? "✅ Підключено" : "Натисни кнопку, потім «Start» у боті, і повернись сюди"}</div>
    ${data.on
      ? `<button type="button" class="btn btn-blue" onclick="tgRender('test')">Надіслати тестове</button>`
      : `<button type="button" class="btn btn-gray" onclick="tgRender()">Перевірити підключення</button>`}
    <div style="margin-top:8px">${tgTypeList().map(t => `
      <label style="display:flex; gap:8px; padding:4px 0"><input type="checkbox" class="tg-type" style="width:auto" value="${escAttr(t)}"
        ${data.types.includes(t) ? "checked" : ""} onchange="tgSaveTypes()">${escAttr(t)}</label>`).join("")}</div>`;
}

function tgSaveTypes() {
  tgRender("types", Array.from(document.querySelectorAll(".tg-type:checked")).map(c => c.value));
}

const tgOpenProfile = window.openUserProfileModal;
window.openUserProfileModal = function () {
  tgOpenProfile();
  const item = document.querySelector("#modalBody .uprof-item");
  if (!item) return;
  item.insertAdjacentHTML("afterend", '<div class="uprof-item" id="tgBox">Telegram: завантаження…</div>');
  tgRender();
};
