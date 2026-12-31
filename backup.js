// Резервні копії (блок у «Довідники → Архів», тільки адміністратор)
function renderBackupBlock() {
  if (!curUser || curUser.role !== "admin") return "";
  return `
    <h3 style="margin:22px 0 10px;">Резервні копії</h3>
    <div style="display:flex; gap:8px; flex-wrap:wrap;">
      <button type="button" class="btn btn-blue" onclick="backupDownloadJson()">Зберегти повну копію</button>
      <button type="button" class="btn btn-gray" onclick="backupDownloadCsv()">Таблиці для Excel (ZIP)</button>
      <button type="button" class="btn btn-red" onclick="document.getElementById('backupFileInput').click()">Відновити з копії</button>
    </div>
    <input type="file" id="backupFileInput" accept=".json" style="display:none" onchange="backupPickFile(this)">`;
}

function backupStamp() {
  const d = new Date(), p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}`;
}

function backupSaveFile(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

async function backupFetch() {
  const { data, error } = await db.rpc("backup_export");
  if (error) { showAlertModal("Копію не зроблено: " + error.message); return null; }
  return data;
}

async function backupDownloadJson(prefix) {
  const data = await backupFetch();
  if (!data) return false;
  backupSaveFile(new Blob([JSON.stringify(data)], { type: "application/json" }),
    `${prefix || "backup_oblik"}_${backupStamp()}.json`);
  return true;
}

function backupLoadZip() {
  if (window.JSZip) return Promise.resolve();
  return new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
    s.onload = ok;
    s.onerror = () => { s.remove(); fail(); };
    document.head.appendChild(s);
  });
}

function backupCsvCell(v) {
  if (v === null || v === undefined) return "";
  let s = typeof v === "number" ? String(v).replace(".", ",")
    : typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function backupDownloadCsv() {
  try { await backupLoadZip(); } catch (e) { showAlertModal("Не вдалося завантажити архіватор. Перевірте інтернет."); return; }
  const data = await backupFetch();
  if (!data) return;
  const zip = new JSZip();
  Object.keys(data).filter(t => Array.isArray(data[t])).forEach(t => {
    const rows = data[t];
    const cols = rows.length ? Object.keys(rows[0]) : [];
    const lines = [cols.join(";")].concat(rows.map(r => cols.map(c => backupCsvCell(r[c])).join(";")));
    zip.file(t + ".csv", "\uFEFF" + lines.join("\r\n"));
  });
  backupSaveFile(await zip.generateAsync({ type: "blob", compression: "DEFLATE" }),
    `backup_oblik_csv_${backupStamp()}.zip`);
}

async function backupPickFile(input) {
  const file = input.files && input.files[0];
  input.value = "";
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch (e) { data = null; }
  if (!data || data.app !== "candy") { showAlertModal("Це не файл повної копії."); return; }

  const list = Object.keys(data).filter(t => Array.isArray(data[t]))
    .map(t => `${t}: <b>${data[t].length}</b>`).join("<br>");
  openAppModal({
    title: "Відновити з копії?",
    titleColor: "#dc2626",
    bodyHtml: `<p>Копія від <b>${new Date(data.created_at).toLocaleString("uk-UA")}</b></p>
      <p style="line-height:1.6;">${list}</p>
      <p>Все, що внесено після цієї копії, зникне. Щоб продовжити, напишіть <b>ВІДНОВИТИ</b></p>
      <input type="text" id="backupWord" autocomplete="off">`,
    buttons: [
      { text: "Відміна", onClick: closeAppModal },
      { text: "Далі", type: "red", onClick: async () => {
        if (document.getElementById("backupWord").value.trim().toUpperCase() !== "ВІДНОВИТИ") {
          showAlertModal("Напишіть слово ВІДНОВИТИ.");
          return;
        }
        closeAppModal();
        if (await backupDownloadJson("pered_vidkatom")) backupConfirm(data);
      } }
    ]
  });
}

function backupConfirm(data) {
  openAppModal({
    title: "Страхувальна копія",
    bodyHtml: `<p>Перевірте, що файл <b>pered_vidkatom_…json</b> з'явився в «Завантаженнях».</p>`,
    buttons: [
      { text: "Відміна", onClick: closeAppModal },
      { text: "Файл є, відновити", type: "red", onClick: async () => {
        closeAppModal();
        const { error } = await db.rpc("backup_restore", { data });
        if (error) { showAlertModal("Не відновлено, база не змінилась: " + error.message); return; }
        showAlertModal("Базу відновлено.", "Готово", () => location.reload());
      } }
    ]
  });
}
