let deferredInstallPrompt = null;

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
});

function isAppRunningStandalone() {
  return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches)
    || window.navigator.standalone === true;
}

function isIosMobileBrowser() {
  const ua = window.navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return isIos && !isAppRunningStandalone();
}

function canOfferMobileInstall() {
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  if (!isMob || isAppRunningStandalone()) return false;
  return !!deferredInstallPrompt || isIosMobileBrowser();
}

function showMobileInstallGuideOrPrompt() {
  if (deferredInstallPrompt) {
    const promptEvt = deferredInstallPrompt;
    deferredInstallPrompt = null;
    promptEvt.prompt();
    promptEvt.userChoice.catch(() => {});
    return;
  }

  openAppModal({
    title: "Встановлення додатку на смартфон",
    bodyHtml: `
      <div style="font-size:14px; line-height:1.5; color:#1e293b;">
        <p style="margin-top:0;">Щоб значок додатку з'явився на головному екрані вашого телефону:</p>
        <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:10px 12px; margin-bottom:10px;">
          <b>Для iPhone / iPad (Safari):</b><br>
          1. Натисніть кнопку <b>«Поділитися»</b> (квадрат зі стрілкою вгору) внизу або зверху екрана.<br>
          2. Прогортайте список униз і оберіть <b>«На початковий екран»</b> → <b>«Додати»</b>.
        </div>
        <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:10px 12px;">
          <b>Для Android (Chrome):</b><br>
          1. Натисніть <b>⋮</b> (три крапки у правому верхньому куті браузера).<br>
          2. Оберіть <b>«Встановити додаток»</b> або <b>«Додати на головний екран»</b>.
        </div>
      </div>`,
    buttons: [
      { text: "Зрозуміло", type: "green", primary: true, onClick: closeAppModal }
    ]
  });
}

function maybePromptMobileInstallOnFirstLogin() {
  if (!curUser || !curUser.id) return;
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  if (!isMob || isAppRunningStandalone()) return;

  const askedKey = `candy_pwa_asked_${curUser.id}`;
  try {
    if (localStorage.getItem(askedKey) === "1") return;
    localStorage.setItem(askedKey, "1");
  } catch (e) {}

  setTimeout(() => {
    if (isAppRunningStandalone()) return;
    openConfirmModal({
      title: "Встановити додаток на телефон?",
      message: "Бажаєте встановити додаток на головний екран смартфону для швидкого запуску без браузера?",
      okText: "Так, встановити",
      cancelText: "Пізніше",
      danger: false,
      onConfirm: () => {
        showMobileInstallGuideOrPrompt();
      }
    });
  }, 600);
}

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
  return "7d";
}

function setUserPeriodPreset(preset) {
  try {
    const uid = curUser && curUser.id ? curUser.id : "default";
    localStorage.setItem(`candy_period_preset_${uid}`, preset);
  } catch (e) {}
}

function getUserShortNamesPrefs() {
  const def = { jo: false, daily: false, debts: true, salary: true };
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

function readJsonLocalSafe(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

async function saveUserPrefsToCloud() {
  if (!curUser || !curUser.id || typeof db === "undefined") return;
  const uid = curUser.id;
  const payload = {
    sortOrder: getUserDateSortOrder(),
    periodPreset: getUserPeriodPreset(),
    shortNames: getUserShortNamesPrefs(),
    mobOpsPos: getUserMobOpsPos(),
    homeWidgetsMob: readJsonLocalSafe(`home_widgets_mob_${uid}`),
    homeWidgetsPc: readJsonLocalSafe(`home_widgets_pc_${uid}`),
    joCols: readJsonLocalSafe("candy_jo_cols"),
    joColsOrder: readJsonLocalSafe("candy_jo_cols_order"),
    joWidthsPc: readJsonLocalSafe("candy_jo_widths_pc"),
    joWidthsMob: readJsonLocalSafe("candy_jo_widths_mob"),
    dailyCols: readJsonLocalSafe("candy_daily_cols"),
    dailyColsOrder: readJsonLocalSafe("candy_daily_cols_order"),
    dailyWidthsPc: readJsonLocalSafe("candy_daily_widths_pc"),
    dailyWidthsMob: readJsonLocalSafe("candy_daily_widths_mob")
  };
  try {
    await db.from("app_settings").upsert(
      { key: `user_prefs_${uid}`, value: payload },
      { onConflict: "key" }
    );
  } catch (e) {}
}

async function syncUserPrefsFromCloud() {
  if (!curUser || !curUser.id || typeof db === "undefined") return;
  const uid = curUser.id;
  try {
    const { data, error } = await db
      .from("app_settings")
      .select("value")
      .eq("key", `user_prefs_${uid}`)
      .maybeSingle();

    if (error || !data || !data.value || typeof data.value !== "object") return;
    const p = data.value;

    if (p.sortOrder === "asc" || p.sortOrder === "desc") {
      setUserDateSortOrder(p.sortOrder);
      if (typeof joFilters !== "undefined" && joFilters) joFilters.sortOrder = p.sortOrder;
      if (typeof dailyViewState !== "undefined" && dailyViewState) dailyViewState.sortOrder = p.sortOrder;
      if (typeof debtsViewState !== "undefined" && debtsViewState) debtsViewState.sortOrder = p.sortOrder;
      if (typeof salaryViewState !== "undefined" && salaryViewState) salaryViewState.sortOrder = p.sortOrder;
    }
    if (["30d", "7d", "cur_month", "cur_quarter", "all"].includes(p.periodPreset)) {
      setUserPeriodPreset(p.periodPreset);
      applyUserPeriodToViews();
    }
    if (p.shortNames && typeof p.shortNames === "object") {
      setUserShortNamesPrefs({
        jo: p.shortNames.jo !== false,
        daily: p.shortNames.daily !== false,
        debts: p.shortNames.debts !== false,
        salary: p.shortNames.salary !== false
      });
    }
    if (p.mobOpsPos === "bottom" || p.mobOpsPos === "top") {
      setUserMobOpsPos(p.mobOpsPos);
      syncMobileOpsLayoutClass();
    }
    if (Array.isArray(p.homeWidgetsMob)) {
      localStorage.setItem(`home_widgets_mob_${uid}`, JSON.stringify(p.homeWidgetsMob));
    }
    if (Array.isArray(p.homeWidgetsPc)) {
      localStorage.setItem(`home_widgets_pc_${uid}`, JSON.stringify(p.homeWidgetsPc));
    }
    if (Array.isArray(p.joCols) && p.joCols.length > 0) {
      localStorage.setItem("candy_jo_cols", JSON.stringify(p.joCols));
    }
    if (Array.isArray(p.joColsOrder) && p.joColsOrder.length > 0) {
      localStorage.setItem("candy_jo_cols_order", JSON.stringify(p.joColsOrder));
    }
    if (p.joWidthsPc && typeof p.joWidthsPc === "object") {
      localStorage.setItem("candy_jo_widths_pc", JSON.stringify(p.joWidthsPc));
    }
    if (p.joWidthsMob && typeof p.joWidthsMob === "object") {
      localStorage.setItem("candy_jo_widths_mob", JSON.stringify(p.joWidthsMob));
    }
    if (Array.isArray(p.dailyCols) && p.dailyCols.length > 0) {
      localStorage.setItem("candy_daily_cols", JSON.stringify(p.dailyCols));
    }
    if (Array.isArray(p.dailyColsOrder) && p.dailyColsOrder.length > 0) {
      localStorage.setItem("candy_daily_cols_order", JSON.stringify(p.dailyColsOrder));
    }
    if (p.dailyWidthsPc && typeof p.dailyWidthsPc === "object") {
      localStorage.setItem("candy_daily_widths_pc", JSON.stringify(p.dailyWidthsPc));
    }
    if (p.dailyWidthsMob && typeof p.dailyWidthsMob === "object") {
      localStorage.setItem("candy_daily_widths_mob", JSON.stringify(p.dailyWidthsMob));
    }

    if (typeof renderDashboard === "function") renderDashboard();
    if (typeof renderJournal === "function") renderJournal();
    if (typeof renderDailyReport === "function") renderDailyReport();
    if (typeof renderCalc === "function") renderCalc();
  } catch (e) {}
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

// ===== Вхід через Supabase Auth =====
// Людина вводить логін. Для Auth робимо з нього технічну адресу
async function authEmail(username) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(username));
  const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  return hex.slice(0, 32) + "@dvarachka.app";
}

// префікс потрібен, бо Auth не приймає паролі коротші за 6 символів
function authPass(p) {
  return "dr#2027:" + p;
}

// переносить паролі з таблиці користувачів у Supabase Auth
async function syncAuthUsers() {
  const { data, error } = await db.functions.invoke("app-users", { body: {} });
  if (error) return error.message;
  return (data && data.error) || "";
}

async function authSignIn(username, password) {
  return db.auth.signInWithPassword({ email: await authEmail(username), password: authPass(password) });
}

async function loadSessionUser() {
  const { data } = await db.auth.getSession();
  if (!data || !data.session) return null;
  const res = await db.from("users").select("*").eq("auth_id", data.session.user.id).eq("is_active", true);
  if (res.error) throw res.error;
  return (res.data && res.data[0]) || null;
}

async function changeAuthPassword(newPassword) {
  const { error } = await db.auth.updateUser({ password: authPass(newPassword) });
  if (error) return /different/i.test(error.message) ? "Новий пароль має відрізнятися від поточного!" : error.message;
  const res = await db.rpc("password_changed");
  return res.error ? res.error.message : "";
}

function openChangeOwnPasswordModal() {
  if (!curUser) return;
  openAppModal({
    title: "Зміна пароля",
    bodyHtml: `
      <div class="form-group">
        <label>Поточний пароль</label>
        <input id="chOldPass" type="password" autocomplete="current-password">
      </div>
      <div class="form-group">
        <label>Новий пароль (мін. 4 символи)</label>
        <input id="chNewPass1" type="password" autocomplete="new-password">
      </div>
      <div class="form-group">
        <label>Підтвердіть новий пароль</label>
        <input id="chNewPass2" type="password" autocomplete="new-password">
      </div>
      <div id="chPassErr" style="color:#dc2626; font-size:13px; margin-top:6px;"></div>`,
    buttons: [
      {
        text: "Зберегти пароль",
        type: "green",
        primary: true,
        onClick: async () => {
          const oldP = (document.getElementById("chOldPass")?.value || "").trim();
          const newP1 = (document.getElementById("chNewPass1")?.value || "").trim();
          const newP2 = (document.getElementById("chNewPass2")?.value || "").trim();
          const errEl = document.getElementById("chPassErr");

          if (!oldP || (await authSignIn(curUser.username, oldP)).error) {
            if (errEl) errEl.innerText = "Поточний пароль вказано невірно!";
            return;
          }
          if (newP1.length < 4) {
            if (errEl) errEl.innerText = "Новий пароль має містити щонайменше 4 символи!";
            return;
          }
          if (newP1 === oldP) {
            if (errEl) errEl.innerText = "Новий пароль має відрізнятися від поточного!";
            return;
          }
          if (newP1 !== newP2) {
            if (errEl) errEl.innerText = "Нові паролі не збігаються!";
            return;
          }

          const problem = await changeAuthPassword(newP1);
          if (problem) {
            if (errEl) errEl.innerText = problem;
            return;
          }

          curUser.must_change_password = false;
          localStorage.setItem("candy_user", JSON.stringify(curUser));
          closeAppModal();
          showAlertModal("Ваш пароль успішно змінено!", "Готово");
        }
      },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ]
  });
}

function openForceFirstPasswordModal(userObj) {
  openAppModal({
    title: "Встановлення нового пароля",
    bodyHtml: `
      <p style="margin-top:0; margin-bottom:12px; font-size:13.5px; color:#334155; line-height:1.45;">
        Це ваш перший вхід (або пароль було скинуто). Встановіть власний постійний пароль для продовження роботи.
      </p>
      <div class="form-group">
        <label>Новий пароль (мін. 4 символи)</label>
        <input id="fpNewPass1" type="password" autocomplete="new-password">
      </div>
      <div class="form-group">
        <label>Підтвердіть новий пароль</label>
        <input id="fpNewPass2" type="password" autocomplete="new-password">
      </div>
      <div id="fpPassErr" style="color:#dc2626; font-size:13px; margin-top:6px;"></div>`,
    buttons: [
      {
        text: "Зберегти пароль та увійти",
        type: "green",
        primary: true,
        onClick: async () => {
          const p1 = (document.getElementById("fpNewPass1")?.value || "").trim();
          const p2 = (document.getElementById("fpNewPass2")?.value || "").trim();
          const errEl = document.getElementById("fpPassErr");

          if (p1.length < 4) {
            if (errEl) errEl.innerText = "Новий пароль має містити щонайменше 4 символи!";
            return;
          }
          if (p1 !== p2) {
            if (errEl) errEl.innerText = "Введені паролі не збігаються!";
            return;
          }

          const problem = await changeAuthPassword(p1);
          if (problem) {
            if (errEl) errEl.innerText = problem;
            return;
          }

          const updatedUser = { ...userObj, must_change_password: false };
          closeAppModal();
          enterApp(updatedUser);
        }
      },
      {
        text: "Вийти",
        type: "gray",
        onClick: () => {
          closeAppModal();
          logout();
        }
      }
    ]
  });
}

function openUserProfileModal() {
  if (!curUser) return;
  const curSort = getUserDateSortOrder();
  const curPeriod = getUserPeriodPreset();
  const shortPrefs = getUserShortNamesPrefs();
  const mobOpsPos = getUserMobOpsPos();
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const showInstallItem = isMob && !isAppRunningStandalone();

  const installItemHtml = showInstallItem
    ? `<div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">📱 Додаток на телефон</div>
          <div class="uprof-ctrl">
            <button type="button" class="btn btn-blue" onclick="closeAppModal(); showMobileInstallGuideOrPrompt();">Встановити</button>
          </div>
        </div>
        <div class="uprof-desc">Додати іконку додатку на головний екран смартфону</div>
      </div>`
    : "";

  openAppModal({
    title: `Налаштування: ${curUser.display_name}`,
    bodyHtml: `
      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">Пароль</div>
          <div class="uprof-ctrl">
            <button type="button" class="btn btn-blue" onclick="openChangeOwnPasswordModal()">Змінити</button>
          </div>
        </div>
        <div class="uprof-desc">Оновлення вашого пароля для входу в додаток</div>
      </div>

      ${installItemHtml}

      ${curUser.role === "admin" ? `<div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">Telegram (тест)</div>
          <div class="uprof-ctrl">
            <button type="button" class="btn btn-blue" onclick="openTgModal()">Налаштувати</button>
          </div>
        </div>
        <div class="uprof-desc">Сповіщення про операції</div>
      </div>` : ""}

      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">Порядок дат</div>
          <div class="uprof-ctrl">
            <select id="uPrefSortOrder">
              <option value="desc" ${curSort === "desc" ? "selected" : ""}>↓ Спочатку нові</option>
              <option value="asc" ${curSort === "asc" ? "selected" : ""}>↑ Спочатку старі</option>
            </select>
          </div>
        </div>
        <div class="uprof-desc">Сортування рядків у таблицях за замовчуванням</div>
      </div>

      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">Автоперіод</div>
          <div class="uprof-ctrl">
            <select id="uPrefPeriod">
              <option value="30d" ${curPeriod === "30d" ? "selected" : ""}>Останні 30 днів</option>
              <option value="7d" ${curPeriod === "7d" ? "selected" : ""}>Останні 7 днів</option>
              <option value="cur_month" ${curPeriod === "cur_month" ? "selected" : ""}>Поточний місяць</option>
              <option value="cur_quarter" ${curPeriod === "cur_quarter" ? "selected" : ""}>Поточний квартал</option>
              <option value="all" ${curPeriod === "all" ? "selected" : ""}>Увесь час</option>
            </select>
          </div>
        </div>
        <div class="uprof-desc">Діапазон дат при відкритті ЖО та звіту «По днях»</div>
      </div>

      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">📱 Скорочення назв у ЖО</div>
          <div class="uprof-ctrl">
            <input type="checkbox" id="uPrefShortJo" ${shortPrefs.jo ? "checked" : ""}>
          </div>
        </div>
        <div class="uprof-desc">Використовувати короткі назви точок та імена в ЖО</div>
      </div>

      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">📱 Скорочення у «По днях»</div>
          <div class="uprof-ctrl">
            <input type="checkbox" id="uPrefShortDaily" ${shortPrefs.daily ? "checked" : ""}>
          </div>
        </div>
        <div class="uprof-desc">Короткі назви торгових точок у звіті «По днях»</div>
      </div>

      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">📱 Скорочення у «Боргах»</div>
          <div class="uprof-ctrl">
            <input type="checkbox" id="uPrefShortDebts" ${shortPrefs.debts ? "checked" : ""}>
          </div>
        </div>
        <div class="uprof-desc">Короткі імена відповідальних у звіті «Борги»</div>
      </div>

      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">📱 Скорочення у «ЗП»</div>
          <div class="uprof-ctrl">
            <input type="checkbox" id="uPrefShortSalary" ${shortPrefs.salary ? "checked" : ""}>
          </div>
        </div>
        <div class="uprof-desc">Короткі назви торгових точок у розрахунку ЗП</div>
      </div>

      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">📱 Кнопки операцій</div>
          <div class="uprof-ctrl">
            <select id="uPrefMobOpsPos">
              <option value="top" ${mobOpsPos === "top" ? "selected" : ""}>Зверху екрана</option>
              <option value="bottom" ${mobOpsPos === "bottom" ? "selected" : ""}>Знизу екрана</option>
            </select>
          </div>
        </div>
        <div class="uprof-desc">Розташування панелі швидких дій на смартфоні</div>
      </div>`,
    buttons: [
      {
        text: "Зберегти",
        type: "green",
        primary: true,
        onClick: async () => {
          const selSort = document.getElementById("uPrefSortOrder");
          const newSort = selSort ? selSort.value : "desc";
          setUserDateSortOrder(newSort);

          const selPer = document.getElementById("uPrefPeriod");
          const newPer = selPer ? selPer.value : "7d";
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
          if (typeof renderDailyReport === "function") renderDailyReport();
          if (typeof renderCalc === "function") renderCalc();
          await saveUserPrefsToCloud();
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
  syncUserPrefsFromCloud();
  maybePromptMobileInstallOnFirstLogin();
}

async function initApp() {
  renderAuthScreens();
  try {
    const user = await loadSessionUser();
    if (user) {
      if (user.must_change_password === true) openForceFirstPasswordModal(user);
      else enterApp(user);
      return;
    }
  } catch (e) {}
  localStorage.removeItem("candy_user");
  document.getElementById("loginScreen").classList.remove("hidden");
}

async function finishSetup() {
  const sName = document.getElementById("sName").value.trim(), sUser = document.getElementById("sUser").value.trim(), sPass = document.getElementById("sPass").value.trim();
  if (!sName || !sUser || !sPass) { document.getElementById("sErr").innerText = "Заповніть поля адміністратора"; return; }
  const toInsert = [{ username: sUser, password: sPass, display_name: sName, role: "admin", must_change_password: false }];
  if (document.getElementById("hasPartner").checked) {
    const pName = document.getElementById("pName").value.trim(), pUser = document.getElementById("pUser").value.trim(), pPass = document.getElementById("pPass").value.trim();
    if (!pName || !pUser || !pPass) { document.getElementById("sErr").innerText = "Заповніть поля партнера"; return; }
    toInsert.push({ username: pUser, password: pPass, display_name: pName, role: "partner", must_change_password: true });
  }
  const { error } = await db.from("users").insert(toInsert);
  if (error) { document.getElementById("sErr").innerText = "Помилка збереження"; return; }
  location.reload();
}

async function doLogin() {
  const u = document.getElementById("lUser").value.trim(), p = document.getElementById("lPass").value.trim();
  const errEl = document.getElementById("lErr");
  errEl.innerText = "Перевіряю...";

  let res = await authSignIn(u, p);
  let syncProblem = "";
  if (res.error) {
    // можливо, пароль ще не перенесений в Auth
    syncProblem = await syncAuthUsers();
    res = await authSignIn(u, p);
  }

  let user = null;
  if (!res.error) {
    try { user = await loadSessionUser(); } catch (e) { syncProblem = e.message; }
  }
  if (!user) {
    await db.auth.signOut({ scope: "local" });
    errEl.innerText = syncProblem ? "Не вдалося увійти: " + syncProblem : "Невірний логін або пароль";
    return;
  }
  errEl.innerText = "";
  if (user.must_change_password === true) {
    openForceFirstPasswordModal(user);
    return;
  }
  enterApp(user);
}

async function logout() {
  await db.auth.signOut({ scope: "local" });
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

  if (id === "tabHome" && typeof recalculateHomeSquareGrid === "function") {
    requestAnimationFrame(() => recalculateHomeSquareGrid());
  }

  if (id === "tabJournal" && btn && !wasMobileDrafts) {
    if (typeof joCurrentStatusFilter !== "undefined" && joCurrentStatusFilter === "draft") {
      joCurrentStatusFilter = "all";
    }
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
