let curUser = null;
const USER_PREFS_PREFIX = "candy_user_prefs_";

function getUserPrefsKey() {
  const uid = curUser ? (curUser.id || curUser.username || "default") : "default";
  return USER_PREFS_PREFIX + uid;
}

function getUserPrefs() {
  const defaults = {
    dateSortOrder: "desc",
    defaultDateRange: "30d",
    mobShort: {
      jo: true,
      daily: true,
      debts: true,
      salary: true
    },
    mobOpBarPos: "top"
  };
  try {
    const raw = JSON.parse(localStorage.getItem(getUserPrefsKey()));
    if (raw && typeof raw === "object") {
      return {
        ...defaults,
        ...raw,
        mobShort: {
          ...defaults.mobShort,
          ...(raw.mobShort || {})
        }
      };
    }
  } catch (e) {}
  return defaults;
}

function saveUserPrefs(partial) {
  const next = { ...getUserPrefs(), ...partial };
  try {
    localStorage.setItem(getUserPrefsKey(), JSON.stringify(next));
  } catch (e) {}
  return next;
}

function getUserDateSortOrder() {
  return getUserPrefs().dateSortOrder || "desc";
}

function shouldUseMobileShort(reportKey) {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  if (!isMob) return false;
  const prefs = getUserPrefs();
  if (!reportKey) return true;
  return prefs.mobShort && prefs.mobShort[reportKey] !== false;
}

function getUserMobOpBarPos() {
  return getUserPrefs().mobOpBarPos || "top";
}

function setUserReportMobShort(reportKey, enabled) {
  const prefs = getUserPrefs();
  const nextMobShort = { ...(prefs.mobShort || {}), [reportKey]: !!enabled };
  saveUserPrefs({ mobShort: nextMobShort });
}

function getUserDefaultDateRange() {
  const mode = getUserPrefs().defaultDateRange || "30d";
  if (mode === "all") return { dateFrom: "", dateTo: "" };

  const now = new Date();
  const toIso = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  let maxDateStr = toIso(now);
  if (typeof journal !== "undefined" && Array.isArray(journal)) {
    journal.forEach(j => {
      if (j && j.op_date && j.op_date > maxDateStr) {
        maxDateStr = j.op_date;
      }
    });
  }

  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (mode === "7d") {
    from.setDate(from.getDate() - 6);
  } else if (mode === "30d") {
    from.setDate(from.getDate() - 29);
  } else if (mode === "month") {
    from.setDate(1);
  } else if (mode === "quarter") {
    from.setMonth(from.getMonth() - 2);
    from.setDate(1);
  }
  return { dateFrom: toIso(from), dateTo: maxDateStr };
}

function applyUserDefaultDateFilters() {
  const rng = getUserDefaultDateRange();
  if (typeof joFilters !== "undefined" && joFilters) {
    joFilters.dateFrom = rng.dateFrom;
    joFilters.dateTo = rng.dateTo;
    joFilters.sortOrder = getUserDateSortOrder();
  }
  if (typeof dailyViewState !== "undefined" && dailyViewState) {
    dailyViewState.dateFrom = rng.dateFrom;
    dailyViewState.dateTo = rng.dateTo;
    dailyViewState.sortOrder = getUserDateSortOrder();
  }
  if (typeof debtsViewState !== "undefined" && debtsViewState) {
    debtsViewState.sortOrder = getUserDateSortOrder();
  }
  if (typeof salaryViewState !== "undefined" && salaryViewState) {
    salaryViewState.sortOrder = getUserDateSortOrder();
  }
}

function bindTopUserProfileClick() {
  const uEl = document.getElementById("uName");
  if (!uEl) return;
  uEl.style.cursor = "pointer";
  uEl.title = "Особисті налаштування";
  uEl.onclick = openUserProfileSettingsModal;
}

function openUserProfileSettingsModal() {
  if (!curUser) return;
  const prefs = getUserPrefs();
  const isAdmin = curUser.role === "admin";
  const roleLabel = isAdmin ? "Адміністратор" : "Користувач";

  const bodyHtml = `
    <div style="display:flex; flex-direction:column; gap:12px;">
      <div style="padding:10px 12px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px;">
        <div style="font-size:15px; font-weight:700; color:#0f172a;">${curUser.display_name || curUser.username}</div>
        <div style="font-size:12px; color:#64748b; margin-top:2px;">Логін: <b>${curUser.username}</b> • Роль: <b>${roleLabel}</b></div>
      </div>

      <div class="form-group" style="margin:0;">
        <label style="font-size:13px; color:#334155;">Порядок дат у таблицях за замовчуванням</label>
        <select id="upSortOrder" style="width:100%; padding:8px; border:1px solid #cbd5e1; border-radius:6px; font-size:14px;">
          <option value="desc" ${prefs.dateSortOrder === "desc" ? "selected" : ""}>↓ Спочатку нові</option>
          <option value="asc" ${prefs.dateSortOrder === "asc" ? "selected" : ""}>↑ Спочатку старі</option>
        </select>
      </div>

      <div class="form-group" style="margin:0;">
        <label style="font-size:13px; color:#334155;">Період відображення за замовчуванням</label>
        <select id="upDateRange" style="width:100%; padding:8px; border:1px solid #cbd5e1; border-radius:6px; font-size:14px;">
          <option value="30d" ${prefs.defaultDateRange === "30d" ? "selected" : ""}>Останні 30 днів</option>
          <option value="7d" ${prefs.defaultDateRange === "7d" ? "selected" : ""}>Останні 7 днів</option>
          <option value="month" ${prefs.defaultDateRange === "month" ? "selected" : ""}>Поточний місяць</option>
          <option value="quarter" ${prefs.defaultDateRange === "quarter" ? "selected" : ""}>Поточний квартал (3 міс.)</option>
          <option value="all" ${prefs.defaultDateRange === "all" ? "selected" : ""}>Увесь час</option>
        </select>
      </div>

      <div class="form-group" style="margin:0;">
        <label style="font-size:13px; color:#334155;">Кнопки швидких операцій на телефоні</label>
        <select id="upMobOpBarPos" style="width:100%; padding:8px; border:1px solid #cbd5e1; border-radius:6px; font-size:14px;">
          <option value="top" ${prefs.mobOpBarPos !== "bottom" ? "selected" : ""}>Зверху екрана</option>
          <option value="bottom" ${prefs.mobOpBarPos === "bottom" ? "selected" : ""}>Знизу екрана (закріплені)</option>
        </select>
      </div>

      <div style="border:1px solid #cbd5e1; border-radius:8px; padding:10px 12px; background:#fff;">
        <div style="font-size:13px; font-weight:700; color:#334155; margin-bottom:6px;">Скорочення назв на телефоні</div>
        <label style="display:flex; align-items:center; gap:8px; padding:3px 0; cursor:pointer; font-size:14px;">
          <input type="checkbox" id="upShortJo" ${prefs.mobShort.jo !== false ? "checked" : ""}>
          <span>Журнал операцій (ЖО)</span>
        </label>
        <label style="display:flex; align-items:center; gap:8px; padding:3px 0; cursor:pointer; font-size:14px;">
          <input type="checkbox" id="upShortDaily" ${prefs.mobShort.daily !== false ? "checked" : ""}>
          <span>Звіт «По днях»</span>
        </label>
        <label style="display:flex; align-items:center; gap:8px; padding:3px 0; cursor:pointer; font-size:14px;">
          <input type="checkbox" id="upShortDebts" ${prefs.mobShort.debts !== false ? "checked" : ""}>
          <span>Борги</span>
        </label>
        <label style="display:flex; align-items:center; gap:8px; padding:3px 0; cursor:pointer; font-size:14px;">
          <input type="checkbox" id="upShortSalary" ${prefs.mobShort.salary !== false ? "checked" : ""}>
          <span>Зарплата (ЗП)</span>
        </label>
      </div>

      ${isAdmin && typeof openStartBalanceModal === "function" ? `
        <button type="button" class="btn btn-blue" style="width:100%; padding:10px; font-size:14px;" onclick="closeAppModal(); openStartBalanceModal();">
          🔒 Старт обліку (Початкові залишки)
        </button>` : ""}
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
          const sortVal = document.getElementById("upSortOrder").value;
          const rangeVal = document.getElementById("upDateRange").value;
          const posVal = document.getElementById("upMobOpBarPos").value;
          saveUserPrefs({
            dateSortOrder: sortVal,
            defaultDateRange: rangeVal,
            mobOpBarPos: posVal,
            mobShort: {
              jo: document.getElementById("upShortJo").checked,
              daily: document.getElementById("upShortDaily").checked,
              debts: document.getElementById("upShortDebts").checked,
              salary: document.getElementById("upShortSalary").checked
            }
          });
          applyUserDefaultDateFilters();
          closeAppModal();
          if (typeof renderHome === "function") renderHome();
          if (typeof renderJournal === "function") renderJournal();
          if (typeof renderDailyReport === "function") renderDailyReport();
          if (typeof renderDebts === "function") renderDebts();
          if (typeof renderSalary === "function") renderSalary();
        }
      },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ]
  });
}

async function doLogin() {
  const u = document.getElementById("lUser").value.trim();
  const p = document.getElementById("lPass").value.trim();
  const { data, error } = await db.from("app_users").select("*").eq("username", u).eq("password", p).single();
  if (error || !data) {
    document.getElementById("lErr").innerText = "Невірний логін або пароль";
    return;
  }
  curUser = data;
  localStorage.setItem("candy_user", JSON.stringify(data));
  initApp();
}

function logout() {
  localStorage.removeItem("candy_user");
  location.reload();
}

function initApp() {
  document.getElementById("loginScreen").classList.add("hidden");
  document.getElementById("appScreen").classList.remove("hidden");
  document.getElementById("uName").innerText = curUser.display_name;
  bindTopUserProfileClick();
  applyUserDefaultDateFilters();
  loadAll();
}

function showTab(id, btn) {
  ["tabHome", "tabJournal", "tabDaily", "tabDebts", "tabSalary", "tabSet"].forEach(t => {
    const el = document.getElementById(t);
    if (el) el.classList.add("hidden");
  });
  const target = document.getElementById(id);
  if (target) target.classList.remove("hidden");

  document.querySelectorAll(".nav button").forEach(b => b.classList.remove("active"));
  if (btn) {
    btn.classList.add("active");
  } else {
    const matchBtn = document.querySelector(`.nav button[onclick*="'${id}'"]`);
    if (matchBtn) matchBtn.classList.add("active");
  }

  if (id === "tabDaily" && typeof renderDailyReport === "function") renderDailyReport();
  if (id === "tabDebts" && typeof renderDebts === "function") renderDebts();
  if (id === "tabSalary" && typeof renderSalary === "function") renderSalary();
  if (id === "tabJournal" && typeof renderJournal === "function") renderJournal();
}

const savedUser = localStorage.getItem("candy_user");
if (savedUser) {
  try {
    curUser = JSON.parse(savedUser);
    initApp();
  } catch (e) {
    localStorage.removeItem("candy_user");
  }
}
