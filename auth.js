let deferredPwaInstallPrompt = null;

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPwaInstallPrompt = e;
});

function isAppRunningStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches
    || window.navigator.standalone === true
    || document.referrer.includes("android-app://");
}

function isIosDevice() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
}

function triggerPwaInstallFlow() {
  if (isAppRunningStandalone()) {
    showAlertModal("Додаток уже встановлено на головний екран цього пристрою.", "Встановлено");
    return;
  }

  if (deferredPwaInstallPrompt) {
    deferredPwaInstallPrompt.prompt();
    deferredPwaInstallPrompt.userChoice.then(() => {
      deferredPwaInstallPrompt = null;
      closeAppModal();
    }).catch(() => {
      closeAppModal();
    });
    return;
  }

  if (isIosDevice()) {
    openAppModal({
      title: "Встановлення на iPhone / iPad",
      bodyHtml: `
        <div style="font-size:14px; line-height:1.5; color:#1e293b;">
          <p style="margin-top:0;">Щоб іконка додатку з'явилася на головному екрані вашого iPhone:</p>
          <ol style="padding-left:20px; margin-bottom:0;">
            <li style="margin-bottom:8px;">Натисніть кнопку <b>«Поділитися»</b> (квадрат зі стрілкою вгору) на нижній панелі браузера Safari.</li>
            <li>Прогорніть меню вниз і оберіть пункт <b>«На початковий екран»</b> (Add to Home Screen), потім натисніть <b>«Додати»</b>.</li>
          </ol>
        </div>`,
      buttons: [
        { text: "Зрозуміло", type: "blue", primary: true, onClick: closeAppModal }
      ]
    });
    return;
  }

  openAppModal({
    title: "Встановлення на смартфон",
    bodyHtml: `
      <div style="font-size:14px; line-height:1.5; color:#1e293b;">
        <p style="margin-top:0;">Щоб додати ярлик додатку на головний екран телефону:</p>
        <ol style="padding-left:20px; margin-bottom:0;">
          <li style="margin-bottom:8px;">Відкрийте меню браузера (<b>⋮</b> у правому верхньому куті).</li>
          <li>Оберіть пункт <b>«Додати на головний екран»</b> або <b>«Встановити додаток»</b>.</li>
        </ol>
      </div>`,
    buttons: [
      { text: "Зрозуміло", type: "blue", primary: true, onClick: closeAppModal }
    ]
  });
}

function maybePromptMobileInstallOnFirstLogin(userObj) {
  if (!userObj || !userObj.id) return;
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  if (!isMob || isAppRunningStandalone()) return;

  const promptKey = `candy_pwa_prompted_${userObj.id}`;
  if (localStorage.getItem(promptKey) === "1") return;
  localStorage.setItem(promptKey, "1");

  setTimeout(() => {
    openAppModal({
      title: "Встановити додаток на телефон?",
      bodyHtml: `
        <div style="font-size:14px; line-height:1.45; color:#1e293b;">
          Бажаєте встановити додаток <b>«Облік ТТ»</b> на головний екран вашого смартфону для швидкого та зручного запуску?
        </div>`,
      buttons: [
        {
          text: "Так, встановити",
          type: "green",
          primary: true,
          onClick: () => {
            closeAppModal();
            triggerPwaInstallFlow();
          }
        },
        {
          text: "Пізніше",
          type: "gray",
          onClick: closeAppModal
        }
      ]
    });
  }, 450);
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

function collectCurrentUserCloudPrefs(uid) {
  let dailyCols = null;
  try {
    const rawDc = localStorage.getItem("candy_daily_cols");
    if (rawDc) dailyCols = JSON.parse(rawDc);
  } catch (e) {}

  return {
    sortOrder: getUserDateSortOrder(),
    periodPreset: getUserPeriodPreset(),
    shortNames: getUserShortNamesPrefs(),
    mobOpsPos: getUserMobOpsPos(),
    dailyCols: Array.isArray(dailyCols) ? dailyCols : null,
    updatedAt: Date.now()
  };
}

function applyCloudPrefsToLocal(uid, prefs) {
  if (!uid || !prefs || typeof prefs !== "object") return;
  if (prefs.sortOrder === "asc" || prefs.sortOrder === "desc") {
    localStorage.setItem(`candy_sort_order_${uid}`, prefs.sortOrder);
  }
  if (["30d", "7d", "cur_month", "cur_quarter", "all"].includes(prefs.periodPreset)) {
    localStorage.setItem(`candy_period_preset_${uid}`, prefs.periodPreset);
  }
  if (prefs.shortNames && typeof prefs.shortNames === "object") {
    localStorage.setItem(`candy_short_names_${uid}`, JSON.stringify({
      jo: prefs.shortNames.jo !== false,
      daily: prefs.shortNames.daily !== false,
      debts: prefs.shortNames.debts !== false,
      salary: prefs.shortNames.salary !== false
    }));
  }
  if (prefs.mobOpsPos === "bottom" || prefs.mobOpsPos === "top") {
    localStorage.setItem(`candy_mob_ops_pos_${uid}`, prefs.mobOpsPos);
  }
  if (Array.isArray(prefs.dailyCols) && prefs.dailyCols.length > 0) {
    localStorage.setItem("candy_daily_cols", JSON.stringify(prefs.dailyCols));
  }
}

async function saveUserCloudPrefs(userObj) {
  const u = userObj || curUser;
  if (!u || !u.id || typeof db === "undefined") return;
  try {
    const key = `user_prefs_${u.id}`;
    const value = collectCurrentUserCloudPrefs(u.id);
    await db.from("app_settings").upsert({ key, value }, { onConflict: "key" });
  } catch (e) {}
}

async function syncUserCloudPrefsOnLogin(userObj) {
  const u = userObj || curUser;
  if (!u || !u.id || typeof db === "undefined") return;
  try {
    const key = `user_prefs_${u.id}`;
    const { data, error } = await db.from("app_settings").select("value").eq("key", key).maybeSingle();
    if (!error && data && data.value && typeof data.value === "object") {
      applyCloudPrefsToLocal(u.id, data.value);

      syncMobileOpsLayoutClass();
      const defSort = getUserDateSortOrder();
      if (typeof joFilters !== "undefined" && joFilters) joFilters.sortOrder = defSort;
      if (typeof dailyViewState !== "undefined" && dailyViewState) dailyViewState.sortOrder = defSort;
      if (typeof debtsViewState !== "undefined" && debtsViewState) debtsViewState.sortOrder = defSort;
      if (typeof salaryViewState !== "undefined" && salaryViewState) salaryViewState.sortOrder = defSort;
      applyUserPeriodToViews();

      if (typeof renderDashboard === "function") renderDashboard();
      if (typeof renderJournal === "function") renderJournal();
      if (typeof renderDailyReport === "function") renderDailyReport();
      if (typeof renderDebtsReport === "function") renderDebtsReport();
      if (typeof renderCalc === "function") renderCalc();
    } else if (!error && !data) {
      await saveUserCloudPrefs(u);
    }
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

function openForcePasswordChangeModal(userObj) {
  document.getElementById("setupScreen").classList.add("hidden");
  document.getElementById("loginScreen").classList.add("hidden");
  document.getElementById("appScreen").classList.add("hidden");

  openAppModal({
    title: "Встановлення нового пароля",
    bodyHtml: `
      <div style="font-size:13.5px; color:#334155; line-height:1.45; margin-bottom:12px; background:#eff6ff; border:1px solid #bfdbfe; padding:8px 10px; border-radius:6px;">
        Це ваш перший вхід (або пароль було скинуто). Встановіть власний постійний пароль для продовження роботи.
      </div>
      <div class="form-group">
        <label>Новий пароль (мінімум 4 символи)</label>
        <input id="fcNewPass1" type="password" autocomplete="new-password">
      </div>
      <div class="form-group">
        <label>Підтвердіть новий пароль</label>
        <input id="fcNewPass2" type="password" autocomplete="new-password">
      </div>
      <div id="fcPassErr" style="color:#dc2626; font-size:13px; margin-top:6px;"></div>`,
    buttons: [
      {
        text: "Зберегти пароль та увійти",
        type: "green",
        primary: true,
        onClick: async () => {
          const p1 = (document.getElementById("fcNewPass1")?.value || "").trim();
          const p2 = (document.getElementById("fcNewPass2")?.value || "").trim();
          const errEl = document.getElementById("fcPassErr");

          if (p1.length < 4) {
            if (errEl) errEl.innerText = "Новий пароль має містити щонайменше 4 символи!";
            return;
          }
          if (p1 === (userObj.password || "").trim()) {
            if (errEl) errEl.innerText = "Новий пароль не повинен збігатися зі старим початковим паролем!";
            return;
          }
          if (p1 !== p2) {
            if (errEl) errEl.innerText = "Введені паролі не збігаються!";
            return;
          }

          const updPayload = { password: p1, must_change_password: false };
          let { error } = await db.from("users").update(updPayload).eq("id", userObj.id);
          if (error && String(error.message || "").includes("must_change_password")) {
            delete updPayload.must_change_password;
            const retry = await db.from("users").update(updPayload).eq("id", userObj.id);
            error = retry.error;
          }
          if (error) {
            if (errEl) errEl.innerText = "Помилка збереження пароля: " + error.message;
            return;
          }

          const updatedUser = { ...userObj, password: p1, must_change_password: false };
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
    ],
    onOpen: () => {
      const inp = document.getElementById("fcNewPass1");
      if (inp) inp.focus();
    }
  });
}

function openSelfChangePasswordModal() {
  if (!curUser) return;
  openAppModal({
    title: "Зміна пароля",
    bodyHtml: `
      <div class="form-group">
        <label>Поточний пароль</label>
        <input id="scOldPass" type="password" autocomplete="current-password">
      </div>
      <div class="form-group">
        <label>Новий пароль (мінімум 4 символи)</label>
        <input id="scNewPass1" type="password" autocomplete="new-password">
      </div>
      <div class="form-group">
        <label>Підтвердіть новий пароль</label>
        <input id="scNewPass2" type="password" autocomplete="new-password">
      </div>
      <div id="scPassErr" style="color:#dc2626; font-size:13px; margin-top:6px;"></div>`,
    buttons: [
      {
        text: "Зберегти",
        type: "green",
        primary: true,
        onClick: async () => {
          const oldP = (document.getElementById("scOldPass")?.value || "").trim();
          const newP1 = (document.getElementById("scNewPass1")?.value || "").trim();
          const newP2 = (document.getElementById("scNewPass2")?.value || "").trim();
          const errEl = document.getElementById("scPassErr");

          if (oldP !== (curUser.password || "").trim()) {
            if (errEl) errEl.innerText = "Поточний пароль введено невірно!";
            return;
          }
          if (newP1.length < 4) {
            if (errEl) errEl.innerText = "Новий пароль має містити мінімум 4 символи!";
            return;
          }
          if (newP1 === oldP) {
            if (errEl) errEl.innerText = "Новий пароль має відрізнятися від поточного!";
            return;
          }
          if (newP1 !== newP2) {
            if (errEl) errEl.innerText = "Новий пароль та підтвердження не збігаються!";
            return;
          }

          const { error } = await db.from("users").update({ password: newP1 }).eq("id", curUser.id);
          if (error) {
            if (errEl) errEl.innerText = "Помилка оновлення пароля: " + error.message;
            return;
          }

          curUser.password = newP1;
          localStorage.setItem("candy_user", JSON.stringify(curUser));
          if (typeof allUsers !== "undefined" && Array.isArray(allUsers)) {
            const idx = allUsers.findIndex(u => u.id === curUser.id);
            if (idx >= 0) allUsers[idx].password = newP1;
          }

          closeAppModal();
          showAlertModal("Ваш пароль успішно змінено!", "Готово");
        }
      },
      {
        text: "Відміна",
        type: "gray",
        onClick: openUserProfileModal
      }
    ],
    onOpen: () => {
      const inp = document.getElementById("scOldPass");
      if (inp) inp.focus();
    }
  });
}

function openUserProfileModal() {
  if (!curUser) return;
  const curSort = getUserDateSortOrder();
  const curPeriod = getUserPeriodPreset();
  const shortPrefs = getUserShortNamesPrefs();
  const mobOpsPos = getUserMobOpsPos();
  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;

  const phoneIconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px; margin-right:5px; color:#475569; flex-shrink:0;"><rect x="6" y="2" width="12" height="20" rx="2" ry="2"></rect><line x1="12" y1="18" x2="12.01" y2="18"></line></svg>`;

  const pwaItemHtml = (isMob && !isAppRunningStandalone())
    ? `<div class="uprof-item">
         <div class="uprof-row">
           <div class="uprof-label">${phoneIconSvg}Встановити додаток</div>
           <div class="uprof-ctrl">
             <button type="button" class="btn btn-blue" onclick="triggerPwaInstallFlow()">Встановити</button>
           </div>
         </div>
         <div class="uprof-desc">Додати іконку обліку на головний екран смартфону</div>
       </div>`
    : "";

  openAppModal({
    title: `Налаштування: ${curUser.display_name}`,
    maxWidth: "480px",
    bodyHtml: `
      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">Пароль</div>
          <div class="uprof-ctrl">
            <button type="button" class="btn btn-blue" onclick="openSelfChangePasswordModal()">Змінити</button>
          </div>
        </div>
        <div class="uprof-desc">Оновлення вашого пароля для входу в додаток</div>
      </div>

      ${pwaItemHtml}

      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">Порядок сортування дат</div>
          <div class="uprof-ctrl">
            <select id="uPrefSortOrder">
              <option value="desc" ${curSort === "desc" ? "selected" : ""}>↓ Спочатку нові</option>
              <option value="asc" ${curSort === "asc" ? "selected" : ""}>↑ Спочатку старі</option>
            </select>
          </div>
        </div>
        <div class="uprof-desc">Напрямок відображення записів у таблицях за замовчуванням</div>
      </div>

      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">Автоперіод за замовчуванням</div>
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
        <div class="uprof-desc">Період дат, який автоматично підставляється у ЖО та звіті «По днях»</div>
      </div>

      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">${phoneIconSvg}Скорочення назв у ЖО</div>
          <div class="uprof-ctrl">
            <input type="checkbox" id="uPrefShortJo" ${shortPrefs.jo ? "checked" : ""}>
          </div>
        </div>
        <div class="uprof-desc">Показувати короткі назви точок та імен у Журналі операцій на смартфоні</div>
      </div>

      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">${phoneIconSvg}Скорочення у «По днях»</div>
          <div class="uprof-ctrl">
            <input type="checkbox" id="uPrefShortDaily" ${shortPrefs.daily ? "checked" : ""}>
          </div>
        </div>
        <div class="uprof-desc">Скорочувати назви торгових точок у звіті «По днях» на смартфоні</div>
      </div>

      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">${phoneIconSvg}Скорочення у «Боргах»</div>
          <div class="uprof-ctrl">
            <input type="checkbox" id="uPrefShortDebts" ${shortPrefs.debts ? "checked" : ""}>
          </div>
        </div>
        <div class="uprof-desc">Використовувати короткі назви в деталізації боргів на смартфоні</div>
      </div>

      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">${phoneIconSvg}Скорочення у «ЗП»</div>
          <div class="uprof-ctrl">
            <input type="checkbox" id="uPrefShortSalary" ${shortPrefs.salary ? "checked" : ""}>
          </div>
        </div>
        <div class="uprof-desc">Використовувати короткі назви точок у нарахуванні зарплати на смартфоні</div>
      </div>

      <div class="uprof-item">
        <div class="uprof-row">
          <div class="uprof-label">${phoneIconSvg}Кнопки операцій</div>
          <div class="uprof-ctrl">
            <select id="uPrefMobOpsPos">
              <option value="top" ${mobOpsPos === "top" ? "selected" : ""}>Зверху екрана</option>
              <option value="bottom" ${mobOpsPos === "bottom" ? "selected" : ""}>Знизу (закріплені)</option>
            </select>
          </div>
        </div>
        <div class="uprof-desc">Розташування панелі швидкого створення операцій на екрані смартфону</div>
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
          if (typeof renderDailyReport === "function") renderDailyReport();
          if (typeof renderDebtsReport === "function") renderDebtsReport();
          if (typeof renderCalc === "function") renderCalc();

          await saveUserCloudPrefs(curUser);
        }
      },
      { text: "Відміна", type: "gray", onClick: closeAppModal }
    ]
  });
}

function enterApp(userObj) {
  if (userObj && userObj.must_change_password === true) {
    openForcePasswordChangeModal(userObj);
    return;
  }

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

  syncUserCloudPrefsOnLogin(userObj);
  maybePromptMobileInstallOnFirstLogin(userObj);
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
