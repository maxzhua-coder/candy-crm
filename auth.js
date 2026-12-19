function login() {
  const l = document.getElementById("loginUser").value.trim();
  const p = document.getElementById("loginPass").value;
  const u = allUsers.find(x => x.login === l && x.password === p && x.is_active);
  if (!u) {
    document.getElementById("loginErr").innerText = "Невірний логін або пароль";
    return;
  }
  curUser = u;
  localStorage.setItem("candy_uid", u.id);
  showApp();
}

function logout() {
  curUser = null;
  localStorage.removeItem("candy_uid");
  document.getElementById("appScreen").classList.add("hidden");
  document.getElementById("loginScreen").classList.remove("hidden");
}

function showApp() {
  document.getElementById("loginScreen").classList.add("hidden");
  document.getElementById("appScreen").classList.remove("hidden");
  const uEl = document.getElementById("uName");
  if (uEl) {
    uEl.innerText = curUser.display_name;
    uEl.style.cursor = "pointer";
    uEl.title = "Особисті налаштування";
    uEl.onclick = openUserProfileModal;
  }
  const btnSet = document.getElementById("btnNavSet");
  if (btnSet) {
    btnSet.style.display = curUser.role === "admin" ? "" : "none";
  }
  applyUserDefaultFilters();
  renderDashboard();
  renderJournal();
  renderCalc();
  renderSettings();
  if (typeof updateExpensesAlertBadges === "function") updateExpensesAlertBadges();
}

function getUserPrefsKey() {
  const uid = curUser && curUser.id ? curUser.id : "guest";
  return `candy_user_prefs_${uid}`;
}

function getUserPrefs() {
  const defPrefs = {
    sortOrder: "desc",
    defaultRange: "30d",
    mobOpPos: "top",
    mobShort: {
      jo: true,
      daily: true,
      debts: true,
      salary: true
    }
  };
  try {
    const raw = JSON.parse(localStorage.getItem(getUserPrefsKey()));
    if (raw && typeof raw === "object") {
      return {
        sortOrder: raw.sortOrder === "asc" ? "asc" : "desc",
        defaultRange: raw.defaultRange || "30d",
        mobOpPos: raw.mobOpPos === "bottom" ? "bottom" : "top",
        mobShort: {
          jo: raw.mobShort && typeof raw.mobShort.jo === "boolean" ? raw.mobShort.jo : true,
          daily: raw.mobShort && typeof raw.mobShort.daily === "boolean" ? raw.mobShort.daily : true,
          debts: raw.mobShort && typeof raw.mobShort.debts === "boolean" ? raw.mobShort.debts : true,
          salary: raw.mobShort && typeof raw.mobShort.salary === "boolean" ? raw.mobShort.salary : true
        }
      };
    }
  } catch (e) {}
  return defPrefs;
}

function saveUserPrefs(nextPrefs) {
  const cur = getUserPrefs();
  const merged = {
    ...cur,
    ...nextPrefs,
    mobShort: {
      ...cur.mobShort,
      ...(nextPrefs.mobShort || {})
    }
  };
  localStorage.setItem(getUserPrefsKey(), JSON.stringify(merged));
  return merged;
}

function getUserDateSortOrder() {
  return getUserPrefs().sortOrder || "desc";
}

function getUserMobOpPosition() {
  return getUserPrefs().mobOpPos || "top";
}

function shouldUseMobileShort(reportKey) {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  if (!isMob) return false;
  const prefs = getUserPrefs();
  if (!reportKey) return true;
  return prefs.mobShort[reportKey] !== false;
}

function toIsoLocal(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getUserDefaultDateRange() {
  const mode = getUserPrefs().defaultRange || "30d";
  if (mode === "all") return { dateFrom: "", dateTo: "" };

  const now = new Date();
  const todayStr = toIsoLocal(now);
  let maxDateStr = todayStr;

  if (Array.isArray(journal)) {
    journal.forEach(j => {
      if (j.op_date && j.op_date > maxDateStr) {
        maxDateStr = j.op_date;
      }
    });
  }

  const fromDt = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (mode === "7d") {
    fromDt.setDate(fromDt.getDate() - 7);
  } else if (mode === "30d") {
    fromDt.setDate(fromDt.getDate() - 30);
  } else if (mode === "month") {
    fromDt.setDate(1);
  } else if (mode === "quarter") {
    fromDt.setMonth(fromDt.getMonth() - 2);
    fromDt.setDate(1);
  }

  return {
    dateFrom: toIsoLocal(fromDt),
    dateTo: maxDateStr
  };
}

function applyUserDefaultFilters() {
  const order = getUserDateSortOrder();
  const range = getUserDefaultDateRange();

  if (typeof joFilters !== "undefined" && joFilters) {
    joFilters.sortOrder = order;
    joFilters.dateFrom = range.dateFrom;
    joFilters.dateTo = range.dateTo;
  }
  if (typeof dailyViewState !== "undefined" && dailyViewState) {
    dailyViewState.sortOrder = order;
    dailyViewState.dateFrom = range.dateFrom;
    dailyViewState.dateTo = range.dateTo;
  }
  if (typeof debtsViewState !== "undefined" && debtsViewState) {
    debtsViewState.sortOrder = order;
  }
  if (typeof salaryViewState !== "undefined" && salaryViewState) {
    salaryViewState.sortOrder = order;
  }
}

function openUserProfileModal() {
  if (!curUser) return;
  const prefs = getUserPrefs();
  const isAdmin = curUser.role === "admin";

  openAppModal({
    title: `Налаштування: ${curUser.display_name}`,
    bodyHtml: `
      <div class="form-group">
        <label>Порядок дат у таблицях</label>
        <select id="upSortOrder">
          <option value="desc" ${prefs.sortOrder === "desc" ? "selected" : ""}>Спочатку нові</option>
          <option value="asc" ${prefs.sortOrder === "asc" ? "selected" : ""}>Спочатку старі</option>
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
        <label>Кнопки швидких операцій на телефоні</label>
        <select id="upMobOpPos">
          <option value="top" ${prefs.mobOpPos === "top" ? "selected" : ""}>Зверху екрана</option>
          <option value="bottom" ${prefs.mobOpPos === "bottom" ? "selected" : ""}>Знизу екрана (закріплені)</option>
        </select>
      </div>
      <div class="form-group" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px;">
        <label style="margin-bottom:6px; color:#334155;">Скорочення назв на телефоні:</label>
        <label style="display:flex; align-items:center; gap:8px; font-weight:500; margin-bottom:5px; cursor:pointer;">
          <input type="checkbox" id="upShortJo" ${prefs.mobShort.jo ? "checked" : ""}> Журнал операцій (ЖО)
        </label>
        <label style="display:flex; align-items:center; gap:8px; font-weight:500; margin-bottom:5px; cursor:pointer;">
          <input type="checkbox" id="upShortDaily" ${prefs.mobShort.daily ? "checked" : ""}> Звіт «По днях»
        </label>
        <label style="display:flex; align-items:center; gap:8px; font-weight:500; margin-bottom:5px; cursor:pointer;">
          <input type="checkbox" id="upShortDebts" ${prefs.mobShort.debts ? "checked" : ""}> Борги
        </label>
        <label style="display:flex; align-items:center; gap:8px; font-weight:500; margin-bottom:0; cursor:pointer;">
          <input type="checkbox" id="upShortSalary" ${prefs.mobShort.salary ? "checked" : ""}> Зарплата (ЗП)
        </label>
      </div>
      ${isAdmin ? `
        <div style="margin-top:12px; padding-top:10px; border-top:1px solid #e2e8f0;">
          <button type="button" class="btn btn-blue" style="width:100%;" onclick="closeAppModal(); if(typeof openStartBalanceModal==='function') openStartBalanceModal();">🔒 Старт обліку (Початкові залишки)</button>
        </div>` : ""}`,
    buttons: [
      {
        text: "Зберегти",
        type: "green",
        primary: true,
        onClick: () => {
          const sortOrder = document.getElementById("upSortOrder").value;
          const defaultRange = document.getElementById("upDefaultRange").value;
          const mobOpPos = document.getElementById("upMobOpPos").value;
          const mobShort = {
            jo: !!document.getElementById("upShortJo").checked,
            daily: !!document.getElementById("upShortDaily").checked,
            debts: !!document.getElementById("upShortDebts").checked,
            salary: !!document.getElementById("upShortSalary").checked
          };
          saveUserPrefs({ sortOrder, defaultRange, mobOpPos, mobShort });
          applyUserDefaultFilters();
          closeAppModal();
          if (typeof renderDashboard === "function") renderDashboard();
          if (typeof renderJournal === "function") renderJournal();
          if (typeof renderDailyReport === "function") renderDailyReport();
          if (typeof renderDebtsReport === "function") renderDebtsReport();
          if (typeof renderSalaryReport === "function") renderSalaryReport();
        }
      },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ]
  });
}
