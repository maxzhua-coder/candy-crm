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
