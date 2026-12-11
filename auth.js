function renderAuthScreens() {
  document.getElementById("setupScreen").innerHTML = `
    <h2 style="margin-top:0">Перший запуск системи</h2>
    <p style="font-size:12px; color:#64748b">Створіть головного адміністратора (власника)</p>
    <div class="form-group"><label>Ваше ім'я</label><input id="sName" placeholder="Напр. Максим"></div>
    <div class="form-group"><label>Логін</label><input id="sUser" placeholder="Напр. max"></div>
    <div class="form-group"><label>Пароль</label><input id="sPass" type="password"></div><hr>
    <label style="font-size:13px; cursor:pointer"><input type="checkbox" id="hasPartner" onchange="document.getElementById('partnerBox').classList.toggle('hidden', !this.checked)"> Є партнер по бізнесу</label>
    <div id="partnerBox" class="hidden" style="margin-top:8px">
      <div class="form-group"><label>Ім'я партнера</label><input id="pName"></div>
      <div class="form-group"><label>Логін партнера</label><input id="pUser"></div>
      <div class="form-group"><label>Пароль партнера</label><input id="pPass" type="password"></div>
    </div>
    <button class="btn btn-green" style="width:100%; margin-top:12px" onclick="finishSetup()">Створити та розпочати</button>
    <div id="sErr" style="color:red; margin-top:8px; font-size:13px"></div>`;

  document.getElementById("loginScreen").innerHTML = `
    <h2 style="margin-top:0">Вхід у систему обліку</h2>
    <form onsubmit="event.preventDefault(); doLogin();">
      <div class="form-group"><label>Логін</label><input id="lUser"></div>
      <div class="form-group"><label>Пароль</label><input id="lPass" type="password"></div>
      <button type="submit" class="btn btn-blue" style="width:100%">Увійти</button>
    </form>
    <div id="lErr" style="color:red; margin-top:8px; font-size:13px"></div>`;
}

function enterApp(userObj) {
  curUser = userObj;
  localStorage.setItem("candy_user", JSON.stringify(userObj));
  document.getElementById("setupScreen").classList.add("hidden");
  document.getElementById("loginScreen").classList.add("hidden");
  document.getElementById("appScreen").classList.remove("hidden");
  document.getElementById("uName").innerText = curUser.display_name;
  document.getElementById("uRole").innerText = curUser.role === "admin" ? "(Адмін)" : "(Партнер)";
  if (curUser.role !== "admin") document.getElementById("btnNavSet").classList.add("hidden");
  
  let savedTab = localStorage.getItem("candy_tab") || "tabHome";
  if (savedTab === "tabSet" && curUser.role !== "admin") savedTab = "tabHome";
  showTab(savedTab);
  loadAll();
}

async function initApp() {
  renderAuthScreens();
  const saved = localStorage.getItem("candy_user");
  if (saved) {
    try {
      const u = JSON.parse(saved);
      const { data } = await db.from("users").select("*").eq("id", u.id).eq("is_active", true);
      if (data && data.length > 0) {
        enterApp(data[0]);
        return;
      }
    } catch (e) {}
    localStorage.removeItem("candy_user");
  }
  try {
    const { data, error } = await db.from("users").select("id").limit(1);
    if (!error && (!data || data.length === 0)) document.getElementById("setupScreen").classList.remove("hidden");
    else document.getElementById("loginScreen").classList.remove("hidden");
  } catch (e) { document.getElementById("loginScreen").classList.remove("hidden"); }
}

async function finishSetup() {
  const sName = document.getElementById("sName").value.trim(), sUser = document.getElementById("sUser").value.trim(), sPass = document.getElementById("sPass").value.trim();
  if (!sName || !sUser || !sPass) { document.getElementById("sErr").innerText = "Заповніть поля адміністратора"; return; }
  const toInsert = [{ username: sUser, password: sPass, display_name: sName, role: "admin" }];
  if (document.getElementById("hasPartner").checked) {
    const pName = document.getElementById("pName").value.trim(), pUser = document.getElementById("pUser").value.trim(), pPass = document.getElementById("pPass").value.trim();
    if (!pName || !pUser || !pPass) { document.getElementById("sErr").innerText = "Заповніть поля партнера"; return; }
    toInsert.push({ username: pUser, password: pPass, display_name: pName, role: "partner" });
  }
  const { error } = await db.from("users").insert(toInsert);
  if (error) { document.getElementById("sErr").innerText = "Помилка збереження"; return; }
  location.reload();
}

async function doLogin() {
  const u = document.getElementById("lUser").value.trim(), p = document.getElementById("lPass").value.trim();
  const { data, error } = await db.from("users").select("*").eq("username", u).eq("password", p).eq("is_active", true);
  if (error || !data.length) { document.getElementById("lErr").innerText = "Невірний логін або пароль"; return; }
  enterApp(data[0]);
}

function logout() {
  localStorage.removeItem("candy_user");
  localStorage.removeItem("candy_tab");
  location.reload();
}

function showTab(id, btn) {
  ["tabHome", "tabJournal", "tabCalc", "tabSet"].forEach(t => {
    const el = document.getElementById(t);
    if (el) el.classList.add("hidden");
  });
  const target = document.getElementById(id);
  if (target) target.classList.remove("hidden");
  localStorage.setItem("candy_tab", id);
  
  document.querySelectorAll(".nav button").forEach(b => {
    b.classList.remove("active");
    if (btn ? b === btn : (b.getAttribute("onclick") && b.getAttribute("onclick").includes(id))) {
      b.classList.add("active");
    }
  });
}
