// auth.js - авторизація, особисті налаштування користувача, автоперіоди та скорочення

function getUserSettingsKey() {
  const uid = (typeof curUser !== "undefined" && curUser && curUser.id) ? curUser.id : "default";
  return "candy_user_prefs_" + uid;
}

function getUserPrefs() {
  const defaults = {
    dateSort: "desc",
    defaultRange: "30d",
    mobShort: {
      jo: true,
      daily: true,
      debts: true,
      salary: true
    },
    mobOpPos: "top"
  };
  try {
    const raw = localStorage.getItem(getUserSettingsKey());
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      dateSort: parsed.dateSort === "asc" ? "asc" : "desc",
      defaultRange: parsed.defaultRange || "30d",
      mobShort: {
        jo: parsed.mobShort && typeof parsed.mobShort.jo === "boolean" ? parsed.mobShort.jo : true,
        daily: parsed.mobShort && typeof parsed.mobShort.daily === "boolean" ? parsed.mobShort.daily : true,
        debts: parsed.mobShort && typeof parsed.mobShort.debts === "boolean" ? parsed.mobShort.debts : true,
        salary: parsed.mobShort && typeof parsed.mobShort.salary === "boolean" ? parsed.mobShort.salary : true
      },
      mobOpPos: parsed.mobOpPos === "bottom" ? "bottom" : "top"
    };
  } catch (e) {
    return defaults;
  }
}

function saveUserPrefs(prefs) {
  try {
    localStorage.setItem(getUserSettingsKey(), JSON.stringify(prefs));
  } catch (e) {}
}

function getUserDateSortOrder() {
  return getUserPrefs().dateSort || "desc";
}

function shouldUseMobileShort(reportKey) {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  if (!isMob) return false;
  const prefs = getUserPrefs();
  if (!reportKey) return true;
  return prefs.mobShort[reportKey] !== false;
}

function setUserMobileShort(reportKey, enabled) {
  if (!reportKey) return;
  const prefs = getUserPrefs();
  prefs.mobShort[reportKey] = !!enabled;
  saveUserPrefs(prefs);
}

function getUserMobOpPosition() {
  return getUserPrefs().mobOpPos || "top";
}

function getUserMobOpsPos() {
  return getUserMobOpPosition();
}

function getUserMobileOpsPos() {
  return getUserMobOpPosition();
}

function getUserDefaultDateRange() {
  const range = getUserPrefs().defaultRange || "30d";
  if (range === "all") return { dateFrom: "", dateTo: "", from: "", to: "" };

  const now = new Date();
  const fmtIso = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  const todayIso = fmtIso(now);
  let maxDateTo = todayIso;
  if (typeof journal !== "undefined" && Array.isArray(journal)) {
    journal.forEach(j => {
      if (j && j.op_date && j.op_date > maxDateTo) {
        maxDateTo = j.op_date;
      }
    });
  }

  let fromDate = new Date(now);
  if (range === "7d") {
    fromDate.setDate(now.getDate() - 7);
  } else if (range === "30d") {
    fromDate.setDate(now.getDate() - 30);
  } else if (range === "month") {
    fromDate = new Date(now.getFullYear(), now.getMonth(), 1);
  } else if (range === "quarter") {
    fromDate = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  }

  const fromIso = fmtIso(fromDate);
  return {
    dateFrom: fromIso,
    dateTo: maxDateTo,
    from: fromIso,
    to: maxDateTo
  };
}

function applyUserMobOpBarLayout() {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const pos = getUserMobOpPosition();
  if (isMob && pos === "bottom") {
    document.body.classList.add("mob-op-bottom");
  } else {
    document.body.classList.remove("mob-op-bottom");
  }
}

function setupUserHeaderClick() {
  const uEl = document.getElementById("uName");
  if (!uEl || typeof curUser === "undefined" || !curUser) return;
  uEl.innerText = curUser.display_name || curUser.username || "Користувач";
  uEl.style.cursor = "pointer";
  uEl.title = "Особисті налаштування";
  uEl.onclick = openUserSettingsModal;
  applyUserMobOpBarLayout();
}

function openUserSettingsModal() {
  if (typeof curUser === "undefined" || !curUser) return;
  const prefs = getUserPrefs();
  const isAdmin = curUser.role === "admin";

  const adminBtnHtml = isAdmin
    ? `<div style="margin-top:14px; padding-top:12px; border-top:1px solid #e2e8f0;">
         <button type="button" class="btn btn-gray" style="width:100%; text-align:center;" onclick="closeAppModal(); if(typeof openStartBalanceModal==='function') openStartBalanceModal();">🔒 Старт обліку (Початкові залишки)</button>
       </div>`
    : "";

  const bodyHtml = `
    <div style="font-size:13.5px;">
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px 12px; margin-bottom:12px;">
        <div><b>Користувач:</b> ${curUser.display_name || curUser.username}</div>
        <div style="color:#64748b; font-size:12px; margin-top:2px;">Роль: ${isAdmin ? "Адміністратор" : "Користувач"}</div>
      </div>

      <div class="form-group">
        <label>Порядок дат у таблицях за замовчуванням</label>
        <select id="upDateSort">
          <option value="desc" ${prefs.dateSort === "desc" ? "selected" : ""}>Спочатку нові (↓)</option>
          <option value="asc" ${prefs.dateSort === "asc" ? "selected" : ""}>Спочатку старі (↑)</option>
        </select>
      </div>

      <div class="form-group">
        <label>Період відображення за замовчуванням</label>
        <select id="upDefaultRange">
          <option value="30d" ${prefs.defaultRange === "30d" ? "selected" : ""}>Останні 30 днів</option>
          <option value="7d" ${prefs.defaultRange === "7d" ? "selected" : ""}>Останні 7 днів</option>
          <option value="month" ${prefs.defaultRange === "month" ? "selected" : ""}>Поточний місяць</option>
          <option value="quarter" ${prefs.defaultRange === "quarter" ? "selected" : ""}>Поточний квартал (3 міс.)</option>
          <option value="all" ${prefs.defaultRange === "all" ? "selected" : ""}>Увесь час</option>
        </select>
      </div>

      <div class="form-group">
        <label>Кнопки операцій на телефоні</label>
        <select id="upMobOpPos">
          <option value="top" ${prefs.mobOpPos === "top" ? "selected" : ""}>Зверху екрана</option>
          <option value="bottom" ${prefs.mobOpPos === "bottom" ? "selected" : ""}>Знизу екрана (закріплені)</option>
        </select>
      </div>

      <div class="form-group" style="margin-top:10px;">
        <label>Скорочення назв на телефоні</label>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px; padding:8px 10px;">
          <label style="display:flex; align-items:center; gap:6px; font-weight:500; margin:0; cursor:pointer;">
            <input type="checkbox" id="upShortJo" ${prefs.mobShort.jo ? "checked" : ""} style="width:auto;"> Журнал (ЖО)
          </label>
          <label style="display:flex; align-items:center; gap:6px; font-weight:500; margin:0; cursor:pointer;">
            <input type="checkbox" id="upShortDaily" ${prefs.mobShort.daily ? "checked" : ""} style="width:auto;"> По днях
          </label>
          <label style="display:flex; align-items:center; gap:6px; font-weight:500; margin:0; cursor:pointer;">
            <input type="checkbox" id="upShortDebts" ${prefs.mobShort.debts ? "checked" : ""} style="width:auto;"> Борги
          </label>
          <label style="display:flex; align-items:center; gap:6px; font-weight:500; margin:0; cursor:pointer;">
            <input type="checkbox" id="upShortSalary" ${prefs.mobShort.salary ? "checked" : ""} style="width:auto;"> Зарплата (ЗП)
          </label>
        </div>
      </div>

      <div style="margin-top:12px; padding-top:10px; border-top:1px dashed #cbd5e1; color:#64748b; font-size:12px;">
        Зміна пароля та додаткові персональні параметри будуть доступні тут.
      </div>
      ${adminBtnHtml}
    </div>
  `;

  openAppModal({
    title: "Особисті налаштування",
    bodyHtml,
    buttons: [
      {
        text: "Зберегти",
        type: "green",
        primary: true,
        onClick: () => {
          const nextPrefs = {
            dateSort: document.getElementById("upDateSort").value,
            defaultRange: document.getElementById("upDefaultRange").value,
            mobOpPos: document.getElementById("upMobOpPos").value,
            mobShort: {
              jo: document.getElementById("upShortJo").checked,
              daily: document.getElementById("upShortDaily").checked,
              debts: document.getElementById("upShortDebts").checked,
              salary: document.getElementById("upShortSalary").checked
            }
          };
          saveUserPrefs(nextPrefs);
          applyUserMobOpBarLayout();

          const defRange = getUserDefaultDateRange();
          if (typeof joFilters !== "undefined") {
            joFilters.sortOrder = nextPrefs.dateSort;
            joFilters.dateFrom = defRange.dateFrom;
            joFilters.dateTo = defRange.dateTo;
          }
          if (typeof dailyViewState !== "undefined") {
            dailyViewState.sortOrder = nextPrefs.dateSort;
            dailyViewState.dateFrom = defRange.dateFrom;
            dailyViewState.dateTo = defRange.dateTo;
            dailyViewState.initializedDates = true;
          }
          if (typeof debtsViewState !== "undefined") debtsViewState.sortOrder = nextPrefs.dateSort;
          if (typeof salaryViewState !== "undefined") salaryViewState.sortOrder = nextPrefs.dateSort;

          closeAppModal();
          if (typeof renderAll === "function") renderAll();
        }
      },
      { text: "Закрити", type: "gray", onClick: closeAppModal }
    ]
  });
}

function applyInitialUserFilters() {
  const defRange = getUserDefaultDateRange();
  const sortOrd = getUserDateSortOrder();
  if (typeof joFilters !== "undefined") {
    joFilters.sortOrder = sortOrd;
    joFilters.dateFrom = defRange.dateFrom;
    joFilters.dateTo = defRange.dateTo;
  }
  if (typeof dailyViewState !== "undefined") {
    dailyViewState.sortOrder = sortOrd;
    dailyViewState.dateFrom = defRange.dateFrom;
    dailyViewState.dateTo = defRange.dateTo;
    dailyViewState.initializedDates = true;
  }
  if (typeof debtsViewState !== "undefined") debtsViewState.sortOrder = sortOrd;
  if (typeof salaryViewState !== "undefined") salaryViewState.sortOrder = sortOrd;
}

async function doLogin() {
  const loginEl = document.getElementById("lUser") || document.getElementById("lLogin");
  const passEl = document.getElementById("lPass");
  const errEl = document.getElementById("lErr");
  const loginVal = (loginEl ? loginEl.value : "").trim();
  const passVal = (passEl ? passEl.value : "").trim();

  if (errEl) { errEl.classList.add("hidden"); errEl.innerText = ""; }
  if (!loginVal || !passVal) {
    if (errEl) { errEl.innerText = "Введіть логін і пароль"; errEl.classList.remove("hidden"); }
    return;
  }

  try {
    const { data, error } = await db
      .from("users")
      .select("*")
      .eq("username", loginVal)
      .eq("password", passVal)
      .limit(1);

    if (error) throw error;
    if (!data || data.length === 0) {
      if (errEl) { errEl.innerText = "Невірний логін або пароль"; errEl.classList.remove("hidden"); }
      return;
    }

    const user = data[0];
    if (user.is_active === false) {
      if (errEl) { errEl.innerText = "Користувач заблокований"; errEl.classList.remove("hidden"); }
      return;
    }

    curUser = user;
    localStorage.setItem("candy_user", JSON.stringify(user));

    document.getElementById("loginScreen").classList.add("hidden");
    document.getElementById("appScreen").classList.remove("hidden");
    setupUserHeaderClick();

    if (typeof loadAll === "function") {
      await loadAll();
      applyInitialUserFilters();
      if (typeof renderAll === "function") renderAll();
    }
  } catch (e) {
    if (errEl) {
      errEl.innerText = "Помилка входу: " + (e.message || e);
      errEl.classList.remove("hidden");
    }
  }
}

function doLogout() {
  curUser = null;
  localStorage.removeItem("candy_user");
  document.body.classList.remove("mob-op-bottom");
  document.getElementById("appScreen").classList.add("hidden");
  document.getElementById("loginScreen").classList.remove("hidden");
}

function logout() {
  doLogout();
}

async function checkSavedSession() {
  try {
    const saved = localStorage.getItem("candy_user");
    if (!saved) return;
    const parsed = JSON.parse(saved);
    if (!parsed || !parsed.id) return;
    if (typeof curUser !== "undefined" && curUser && curUser.id === parsed.id && !document.getElementById("appScreen").classList.contains("hidden")) {
      return;
    }
    curUser = parsed;
    document.getElementById("loginScreen").classList.add("hidden");
    document.getElementById("appScreen").classList.remove("hidden");
    setupUserHeaderClick();
    if (typeof loadAll === "function") {
      await loadAll();
      applyInitialUserFilters();
      if (typeof renderAll === "function") renderAll();
    }
  } catch (e) {
    localStorage.removeItem("candy_user");
  }
}
