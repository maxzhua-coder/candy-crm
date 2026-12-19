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

function getUserDateSortOrder() {
  try {
    const uid = curUser && curUser.id ? curUser.id : "default";
    const saved = localStorage.getItem(`candy_sort_order_${uid}`);
    if (saved === "asc" || saved === "desc") return saved;
  } catch (e) {}
  return "desc";
}

function setUserDateSortOrder(order) {
  try {
    const uid = curUser && curUser.id ? curUser.id : "default";
    localStorage.setItem(`candy_sort_order_${uid}`, order);
  } catch (e) {}
}

function getUserPeriodPreset() {
  try {
    const uid = curUser && curUser.id ? curUser.id : "default";
    const saved = localStorage.getItem(`candy_period_preset_${uid}`);
    if (["30d", "7d", "cur_month", "cur_quarter", "all"].includes(saved)) return saved;
  } catch (e) {}
  return "30d";
}

function setUserPeriodPreset(preset) {
  try {
    const uid = curUser && curUser.id ? curUser.id : "default";
    localStorage.setItem(`candy_period_preset_${uid}`, preset);
  } catch (e) {}
}

function getUserShortNamesPrefs() {
  const def = { jo: true, daily: true, debts: true, salary: true };
  try {
    const uid = curUser && curUser.id ? curUser.id : "default";
    const raw = localStorage.getItem(`candy_short_names_${uid}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return {
          jo: parsed.jo !== false,
          daily: parsed.daily !== false,
          debts: parsed.debts !== false,
          salary: parsed.salary !== false
        };
      }
    }
  } catch (e) {}
  return def;
}

function setUserShortNamesPrefs(prefs) {
  try {
    const uid = curUser && curUser.id ? curUser.id : "default";
    localStorage.setItem(`candy_short_names_${uid}`, JSON.stringify(prefs));
  } catch (e) {}
}

function shouldUseShortNamesOnMobile(reportKey) {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  if (!isMob) return false;
  const prefs = getUserShortNamesPrefs();
  return prefs[reportKey] !== false;
}

function getUserMobOpsPos() {
  try {
    const uid = curUser && curUser.id ? curUser.id : "default";
    const saved = localStorage.getItem(`candy_mob_ops_pos_${uid}`);
    if (saved === "bottom" || saved === "top") return saved;
  } catch (e) {}
  return "top";
}

function setUserMobOpsPos(pos) {
  try {
    const uid = curUser && curUser.id ? curUser.id : "default";
    localStorage.setItem(`candy_mob_ops_pos_${uid}`, pos === "bottom" ? "bottom" : "top");
  } catch (e) {}
}

function syncMobileOpsLayoutClass() {
  const appEl = document.getElementById("appScreen");
  if (!appEl) return;
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const isBottom = isMob && getUserMobOpsPos() === "bottom";
  appEl.classList.toggle("mob-ops-bottom", isBottom);
}

function getUserDefaultDateRange() {
  const preset = getUserPeriodPreset();
  if (preset === "all") return { dateFrom: "", dateTo: "" };

  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = now.getMonth();
  const pad = (n) => String(n).padStart(2, "0");
  const fmtLocal = (dt) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;

  const todayStr = fmtLocal(now);
  let maxJournalDate = "";
  if (typeof journal !== "undefined" && Array.isArray(journal)) {
    journal.forEach(j => {
      if (j && j.op_date && j.op_date > maxJournalDate) {
        maxJournalDate = j.op_date;
      }
    });
  }
  const dateToStr = maxJournalDate > todayStr ? maxJournalDate : todayStr;

  if (preset === "7d") {
    const dFrom = new Date(yyyy, mm, now.getDate() - 7);
    return { dateFrom: fmtLocal(dFrom), dateTo: dateToStr };
  }
  if (preset === "cur_month") {
    const dFrom = new Date(yyyy, mm, 1);
    return { dateFrom: fmtLocal(dFrom), dateTo: dateToStr };
  }
  if (preset === "cur_quarter") {
    const dFrom = new Date(yyyy, mm - 2, 1);
    return { dateFrom: fmtLocal(dFrom), dateTo: dateToStr };
  }
  const dFrom = new Date(yyyy, mm, now.getDate() - 30);
  return { dateFrom: fmtLocal(dFrom), dateTo: dateToStr };
}

function applyUserPeriodToViews() {
  const range = getUserDefaultDateRange();
  if (typeof joFilters !== "undefined" && joFilters) {
    joFilters.dateFrom = range.dateFrom;
    joFilters.dateTo = range.dateTo;
  }
  if (typeof dailyViewState !== "undefined" && dailyViewState) {
    dailyViewState.dateFrom = range.dateFrom;
    dailyViewState.dateTo = range.dateTo;
  }
}

function openUserProfileModal() {
  if (!curUser) return;
  const curSort = getUserDateSortOrder();
  const curPeriod = getUserPeriodPreset();
  const shortPrefs = getUserShortNamesPrefs();
  const mobOpsPos = getUserMobOpsPos();
  const isAdmin = curUser.role === "admin";

  const adminBlock = isAdmin
    ? `<hr style="margin:12px 0; border:none; border-top:1px solid #cbd5e1;">
       <div style="font-size:13px; font-weight:700; color:#475569; margin-bottom:8px;">Адміністрування</div>
       <button type="button" class="btn btn-blue" style="width:100%;" onclick="closeAppModal(); if(typeof openStartBalanceModal==='function') openStartBalanceModal();">Старт обліку (Початкові залишки)</button>`
    : "";

  const cbRowStyle = "display:flex; align-items:center; gap:8px; padding:4px 0; cursor:pointer; font-size:13.5px; font-weight:400;";

  openAppModal({
    title: `Налаштування: ${curUser.display_name}`,
    bodyHtml: `
      <div class="form-group">
        <label>Порядок дат у таблицях за замовчуванням</label>
        <select id="uPrefSortOrder" style="width:100%; box-sizing:border-box;">
          <option value="desc" ${curSort === "desc" ? "selected" : ""}>↓ Спочатку нові</option>
          <option value="asc" ${curSort === "asc" ? "selected" : ""}>↑ Спочатку старі</option>
        </select>
      </div>
      <div class="form-group">
        <label>Автоперіод за замовчуванням (ЖО та По днях)</label>
        <select id="uPrefPeriod" style="width:100%; box-sizing:border-box;">
          <option value="30d" ${curPeriod === "30d" ? "selected" : ""}>Останні 30 днів</option>
          <option value="7d" ${curPeriod === "7d" ? "selected" : ""}>Останні 7 днів</option>
          <option value="cur_month" ${curPeriod === "cur_month" ? "selected" : ""}>Поточний місяць</option>
          <option value="cur_quarter" ${curPeriod === "cur_quarter" ? "selected" : ""}>Поточний квартал (3 міс.)</option>
          <option value="all" ${curPeriod === "all" ? "selected" : ""}>Увесь час</option>
        </select>
      </div>
      <div class="form-group">
        <label>Скорочення назв на телефоні (точки та імена)</label>
        <div style="border:1px solid #cbd5e1; border-radius:6px; padding:6px 10px; background:#f8fafc;">
          <label style="${cbRowStyle}"><input type="checkbox" id="uPrefShortJo" style="width:auto;" ${shortPrefs.jo ? "checked" : ""}> Журнал (ЖО)</label>
          <label style="${cbRowStyle}"><input type="checkbox" id="uPrefShortDaily" style="width:auto;" ${shortPrefs.daily ? "checked" : ""}> По днях</label>
          <label style="${cbRowStyle}"><input type="checkbox" id="uPrefShortDebts" style="width:auto;" ${shortPrefs.debts ? "checked" : ""}> Борги</label>
          <label style="${cbRowStyle}"><input type="checkbox" id="uPrefShortSalary" style="width:auto;" ${shortPrefs.salary ? "checked" : ""}> ЗП</label>
        </div>
      </div>
      <div class="form-group">
        <label>Кнопки швидких операцій на телефоні</label>
        <select id="uPrefMobOpsPos" style="width:100%; box-sizing:border-box;">
          <option value="top" ${mobOpsPos === "top" ? "selected" : ""}>Зверху екрана</option>
          <option value="bottom" ${mobOpsPos === "bottom" ? "selected" : ""}>Знизу екрана (закріплені)</option>
        </select>
      </div>
      ${adminBlock}`,
    buttons: [
      {
        text: "Зберегти",
        type: "green",
        primary: true,
        onClick: () => {
          const selSort = document.getElementById("uPrefSortOrder");
          const newSort = selSort ? selSort.value : "desc";
          setUserDateSortOrder(newSort);

          const selPer = document.getElementById("uPrefPeriod");
          const newPer = selPer ? selPer.value : "30d";
          setUserPeriodPreset(newPer);

          const newShorts = {
            jo: !!document.getElementById("uPrefShortJo")?.checked,
            daily: !!document.getElementById("uPrefShortDaily")?.checked,
            debts: !!document.getElementById("uPrefShortDebts")?.checked,
            salary: !!document.getElementById("uPrefShortSalary")?.checked
          };
          setUserShortNamesPrefs(newShorts);

          const selPos = document.getElementById("uPrefMobOpsPos");
          const newPos = selPos ? selPos.value : "top";
          setUserMobOpsPos(newPos);
          syncMobileOpsLayoutClass();

          if (typeof joFilters !== "undefined" && joFilters) joFilters.sortOrder = newSort;
          if (typeof dailyViewState !== "undefined" && dailyViewState) dailyViewState.sortOrder = newSort;
          if (typeof debtsViewState !== "undefined" && debtsViewState) debtsViewState.sortOrder = newSort;
          if (typeof salaryViewState !== "undefined" && salaryViewState) salaryViewState.sortOrder = newSort;

          applyUserPeriodToViews();
          closeAppModal();
          if (typeof renderDashboard === "function") renderDashboard();
          if (typeof renderJournal === "function") renderJournal();
          if (typeof renderCalc === "function") renderCalc();
        }
      },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ]
  });
}

function enterApp(userObj) {
  curUser = userObj;
  localStorage.setItem("candy_user", JSON.stringify(userObj));
  document.getElementById("setupScreen").classList.add("hidden");
  document.getElementById("loginScreen").classList.add("hidden");
  document.getElementById("appScreen").classList.remove("hidden");

  const uNameEl = document.getElementById("uName");
  if (uNameEl) {
    uNameEl.innerText = curUser.display_name;
    uNameEl.style.cursor = "pointer";
    uNameEl.title = "Особисті налаштування";
    uNameEl.onclick = openUserProfileModal;
  }

  syncMobileOpsLayoutClass();

  const defSort = getUserDateSortOrder();
  if (typeof joFilters !== "undefined" && joFilters) joFilters.sortOrder = defSort;
  if (typeof dailyViewState !== "undefined" && dailyViewState) dailyViewState.sortOrder = defSort;
  if (typeof debtsViewState !== "undefined" && debtsViewState) debtsViewState.sortOrder = defSort;
  if (typeof salaryViewState !== "undefined" && salaryViewState) salaryViewState.sortOrder = defSort;
  applyUserPeriodToViews();

  let savedTab = localStorage.getItem("candy_tab") || "tabHome";
  if (savedTab === "tabCalc") savedTab = "tabSalary";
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
  const wasMobileDrafts = (typeof isMobileDraftsView !== "undefined" && isMobileDraftsView);
  if (id !== "tabJournal" && wasMobileDrafts) {
    isMobileDraftsView = false;
  }

  ["tabHome", "tabJournal", "tabDaily", "tabDebts", "tabSalary", "tabSet"].forEach(t => {
    const el = document.getElementById(t);
    if (el) el.classList.add("hidden");
  });
  const target = document.getElementById(id);
  if (target) target.classList.remove("hidden");
  localStorage.setItem("candy_tab", id);

  document.querySelectorAll(".nav button").forEach(b => {
    b.classList.remove("active");
    if (btn ? b === btn : (b.getAttribute("onclick") && b.getAttribute("onclick").includes(`'${id}'`))) {
      b.classList.add("active");
    }
  });

  if (id === "tabJournal" && btn && !wasMobileDrafts) {
    const stEl = document.getElementById("fStatus");
    if (stEl && stEl.value === "draft") {
      stEl.value = "all";
    }
    if (typeof applyUserPeriodToViews === "function") {
      applyUserPeriodToViews();
    }
    if (typeof joFilters !== "undefined" && joFilters) {
      joFilters.exactDate = "";
      joFilters.cols = {};
    }
    if (typeof renderJournal === "function") {
      renderJournal();
    }
  }
}
