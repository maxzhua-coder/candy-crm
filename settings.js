let activeSetTab = "stUsers";

function isAnySettingsEditing() {
  return (typeof editUsersMode !== "undefined" && editUsersMode)
    || (typeof editOutletsMode !== "undefined" && editOutletsMode)
    || (typeof editPricesMode !== "undefined" && editPricesMode)
    || (typeof editSellersMode !== "undefined" && editSellersMode)
    || (typeof editRatesMode !== "undefined" && editRatesMode)
    || (typeof editSuppliersMode !== "undefined" && editSuppliersMode)
    || (typeof editExpensesMode !== "undefined" && editExpensesMode)
    || (typeof editProductsMode !== "undefined" && editProductsMode)
    || (typeof startBalanceDirty !== "undefined" && startBalanceDirty);
}

function hasAnySettingsChanges() {
  if (typeof editUsersMode !== "undefined" && editUsersMode && typeof hasUsersChanges === "function" && hasUsersChanges()) return true;
  if (typeof editOutletsMode !== "undefined" && editOutletsMode && typeof hasOutletsChanges === "function" && hasOutletsChanges()) return true;
  if (typeof editPricesMode !== "undefined" && editPricesMode && typeof hasPricesChanges === "function" && hasPricesChanges()) return true;
  if (typeof editSellersMode !== "undefined" && editSellersMode && typeof hasSellersChanges === "function" && hasSellersChanges()) return true;
  if (typeof editRatesMode !== "undefined" && editRatesMode && typeof hasRatesChanges === "function" && hasRatesChanges()) return true;
  if (typeof editSuppliersMode !== "undefined" && editSuppliersMode && typeof hasSuppliersChanges === "function" && hasSuppliersChanges()) return true;
  if (typeof editExpensesMode !== "undefined" && editExpensesMode && typeof hasExpensesChanges === "function" && hasExpensesChanges()) return true;
  if (typeof editProductsMode !== "undefined" && editProductsMode && typeof hasProductsChanges === "function" && hasProductsChanges()) return true;
  if (typeof startBalanceDirty !== "undefined" && startBalanceDirty) return true;
  return false;
}

function resetAllSettingsEditModes() {
  if (typeof editUsersMode !== "undefined") { editUsersMode = false; if (typeof draftUsers !== "undefined") draftUsers = null; }
  if (typeof editOutletsMode !== "undefined") { editOutletsMode = false; if (typeof draftOutlets !== "undefined") draftOutlets = null; }
  if (typeof editPricesMode !== "undefined") { editPricesMode = false; if (typeof draftPrices !== "undefined") draftPrices = null; }
  if (typeof editSellersMode !== "undefined") { editSellersMode = false; if (typeof draftSellers !== "undefined") draftSellers = null; }
  if (typeof editRatesMode !== "undefined") { editRatesMode = false; if (typeof draftRates !== "undefined") draftRates = null; }
  if (typeof editSuppliersMode !== "undefined") { editSuppliersMode = false; if (typeof draftSuppliers !== "undefined") draftSuppliers = null; }
  if (typeof editExpensesMode !== "undefined") { editExpensesMode = false; if (typeof draftExpenses !== "undefined") draftExpenses = null; }
  if (typeof editProductsMode !== "undefined") { editProductsMode = false; if (typeof draftProducts !== "undefined") draftProducts = null; }
  if (typeof startBalanceDirty !== "undefined") { startBalanceDirty = false; }
}

async function saveActiveSettingsEdits() {
  if (typeof editUsersMode !== "undefined" && editUsersMode && typeof saveAllUsers === "function") await saveAllUsers();
  if (typeof editOutletsMode !== "undefined" && editOutletsMode && typeof saveAllOutlets === "function") await saveAllOutlets();
  if (typeof editPricesMode !== "undefined" && editPricesMode && typeof saveAllPrices === "function") await saveAllPrices();
  if (typeof editSellersMode !== "undefined" && editSellersMode && typeof saveAllSellers === "function") await saveAllSellers();
  if (typeof editRatesMode !== "undefined" && editRatesMode && typeof saveAllRates === "function") await saveAllRates();
  if (typeof editSuppliersMode !== "undefined" && editSuppliersMode && typeof saveAllSuppliers === "function") await saveAllSuppliers();
  if (typeof editExpensesMode !== "undefined" && editExpensesMode && typeof saveAllExpenses === "function") await saveAllExpenses();
  if (typeof editProductsMode !== "undefined" && editProductsMode && typeof saveAllProducts === "function") await saveAllProducts();
  if (typeof startBalanceDirty !== "undefined" && startBalanceDirty && typeof saveStartBalanceFromPage === "function") {
    saveStartBalanceFromPage(true);
  }
}

function showSetTab(id, btn) {
  if (id === activeSetTab) return;

  if (isAnySettingsEditing() && hasAnySettingsChanges()) {
    openAppModal({
      title: "Зберегти зміни?",
      bodyHtml: `<p style="margin:0; font-size:14px;">Ви внесли зміни на сторінці. Зберегти їх перед переходом?</p>`,
      buttons: [
        {
          text: "Так",
          type: "green",
          primary: true,
          onClick: async () => {
            closeAppModal();
            await saveActiveSettingsEdits();
            if (!isAnySettingsEditing()) {
              activeSetTab = id;
              renderSettings();
            }
          }
        },
        {
          text: "Ні",
          type: "red",
          onClick: () => {
            closeAppModal();
            resetAllSettingsEditModes();
            activeSetTab = id;
            renderSettings();
          }
        },
        {
          text: "Відміна",
          type: "gray",
          onClick: () => {
            closeAppModal();
          }
        }
      ]
    });
    return;
  }

  resetAllSettingsEditModes();
  activeSetTab = id;
  renderSettings();
}

// ===== Спільний вигляд таблиць довідників (як у «Номенклатурі») =====
const DIR_FONT = 13;
// Ширини колонок на ПК (пікселі): { "Назва таблиці": { "Назва колонки": 100 } }
const DIR_WIDTHS = {
  "Користувачі": { "Ім'я": 80, "Скороч.": 60, "Колір": 60, "Логін": 80, "Пароль": 135, "Зміна пар.": 75, "Адмін": 75, "Дії": 70 },
  "Торгові точки": { "ТТ": 80, "Скороч.": 60, "Колір": 60, "Терм. %": 60, "Відп. терм.": 85, "Продавець": 85, "Місце грн": 60, "Дії": 50 },
  "Ціни": { "Дата": 100, "ТТ": 80, "Ціна грн": 60, "Дії": 50 },
  "Продавці": { "Продавець": 100, "Закріплена ТТ": 100, "Дії": 50 },
  "Мотивація": { "Дата": 100, "Продавець": 100, "Ставка грн": 75, "+%": 75, "Мін. за день грн": 75 },
  "Постачальники": { "Назва": 140, "Правила": 70 },
  "Види витрат": { "Група / Стаття витрат": 195, "Режим": 125, "Часті": 65, "Коміс. б/г": 65 }
};
// Телефон: свої ширини колонок
const DIR_PHONE_WIDTHS = {
  "Користувачі": { "Ім'я": 100, "Скороч.": 70, "Колір": 60, "Логін": 100, "Пароль": 150, "Зміна пар.": 75, "Адмін": 75, "Дії": 70 },
  "Торгові точки": { "ТТ": 80, "Скороч.": 65, "Колір": 60, "Терм. %": 60, "Відп. терм.": 85, "Продавець": 85, "Місце грн": 60, "Дії": 50 },
  "Ціни": { "Дата": 120, "ТТ": 80, "Ціна грн": 60, "Дії": 50 },
  "Продавці": { "Продавець": 100, "Закріплена ТТ": 100, "Дії": 50 },
  "Мотивація": { "Дата": 120, "Продавець": 100, "Ставка грн": 75, "+%": 75, "Мін. за день грн": 75, "Дії": 50 },
  "Постачальники": { "Назва": 140, "Правила": 70, "Дії": 75 },
  "Види витрат": { "Група / Стаття витрат": 195, "Режим": 125, "Часті": 65, "Коміс. б/г": 65, "Дії": 75 }
};
// Шрифт на телефоні, якщо не 13
const DIR_PHONE_FONTS = {};
const DIR_ICONS = { "Вид.": "🗑", "Відновити": "↺", "Знищити": "✕", "Правила": "📝", "Правила ✓": "📝✓", "−": "🗑" };
const DIR_TABLES = {
  stUsers: ["Користувачі"],
  stOutlets: ["Торгові точки", "Ціни"],
  stSellers: ["Продавці", "Мотивація"],
  stSuppliers: ["Постачальники"],
  stExpenses: ["Види витрат"]
};
const DIR_MONEY = ["Місце грн", "Ціна грн", "Ставка грн", "Мін. за день грн"];
const DIR_CENTER = ["Терм. %", "+%"];

const DIR_CSS = `
  .dir-box { overflow:auto !important; width:fit-content; max-width:100%; -webkit-text-size-adjust:100%; text-size-adjust:100%; }
  .dir-box table th, .dir-box table td { box-sizing:border-box; padding:3px 4px; font-size:var(--dir-font, ${DIR_FONT}px) !important; font-weight:400 !important; white-space:normal !important; overflow-wrap:anywhere; vertical-align:middle; }
  .dir-box table.dir-measure th, .dir-box table.dir-measure td { white-space:nowrap !important; }
  .dir-box table.dir-measure input:not([type=checkbox]):not([type=radio]) { width:120px !important; }
  .dir-box table.dir-measure input[type=number], .dir-box table.dir-measure input[maxlength] { width:60px !important; }
  .dir-box table.dir-measure input[type=date] { width:120px !important; }
  .dir-box table.dir-measure select { width:auto !important; }
  .dir-box table th, .dir-box table td[colspan] { font-weight:700 !important; }
  .dir-box table th { text-align:center !important; position:sticky; top:0; z-index:1; background:#f8fafc; }
  .dir-box table td b { font-weight:400; }
  .dir-box table input:not([type=checkbox]):not([type=radio]), .dir-box table select { width:100% !important; min-width:0; margin:0; padding:3px 2px !important; box-sizing:border-box; font-size:var(--dir-font, ${DIR_FONT}px) !important; font-family:inherit; }
  .dir-box table button.jo-act-btn { padding:0 !important; margin:1px; }
  .dir-box table button.dir-wide { width:auto; min-width:26px; padding:0 3px !important; }
  @media (max-width: 768px) {
    .dir-box table td[colspan] { font-size:var(--dir-font, ${DIR_FONT}px) !important; }
  }
`;

document.head.insertAdjacentHTML("beforeend", `<style>${DIR_CSS}</style>`);

const dirLabel = th => th.innerHTML.replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "").trim();

// Таблиця крутиться всередині блока
function dirFitBox(box, single) {
  if (!box.getClientRects().length) return;
  if (!single) { box.style.maxHeight = "45vh"; return; }
  box.style.maxHeight = "none";
  const rect = box.getBoundingClientRect();
  const top = rect.top + window.scrollY;
  const below = Math.max(0, document.documentElement.scrollHeight - (rect.bottom + window.scrollY));
  box.style.maxHeight = Math.max(200, window.innerHeight - top - Math.min(below, 40)) + "px";
}

// Ширини колонок і шрифт: окремо для ПК і телефону
function dirSetWidths(table, name, single) {
  const box = table.parentElement;
  const heads = [...table.rows[0].cells];
  const labels = heads.map(th => { const t = dirLabel(th); return (!t || t === "+") ? "Дії" : t; });

  // спершу міряємо, скільки колонки займають самі
  const phone = window.matchMedia("(max-width: 768px)").matches;
  const font = (phone && DIR_PHONE_FONTS[name]) || DIR_FONT;
  table.style.setProperty("--dir-font", font + "px");

  table.classList.add("dir-measure");
  const natural = heads.map(th => Math.max(50, Math.min(360, Math.ceil(th.getBoundingClientRect().width))));
  table.classList.remove("dir-measure");

  const fixed = (phone ? DIR_PHONE_WIDTHS : DIR_WIDTHS)[name] || {};
  const widths = labels.map((l, i) => fixed[l] || natural[i]);

  const group = document.createElement("colgroup");
  widths.forEach(w => { const c = document.createElement("col"); c.style.width = w + "px"; group.appendChild(c); });
  table.prepend(group);

  const total = () => widths.reduce((a, b) => a + b, 0) + "px";
  table.style.tableLayout = "fixed";
  table.style.minWidth = "0";
  table.style.maxWidth = "none";
  table.style.width = total();

  dirFitBox(box, single);
}

function dirStyleTables(oldScroll) {
  const names = DIR_TABLES[activeSetTab];
  const tab = document.getElementById(activeSetTab);
  if (!names || !tab) return;

  let n = 0;
  tab.querySelectorAll("table").forEach(table => {
    const box = table.parentElement;
    const labels = [...table.rows[0].cells].map(dirLabel);
    const name = labels[0] === "Нерознесені статті" ? labels[0] : names[n++];
    box.classList.add("dir-box");
    box.dataset.name = name;
    box.dataset.single = names.length === 1 && name === names[0] ? "1" : "";

    // кнопки дій — значками, як у журналі операцій
    table.querySelectorAll("button.btn").forEach(btn => {
      const text = btn.textContent.trim();
      const icon = DIR_ICONS[text];
      if (icon) {
        if (!btn.title) btn.title = text;
        btn.textContent = icon;
        if (icon.length > 2) btn.classList.add("dir-wide");
      }
      btn.removeAttribute("style");
      btn.classList.add("jo-act-btn");
    });

    // без значка папки перед назвою групи
    table.querySelectorAll("td").forEach(td => {
      const walk = document.createTreeWalker(td, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) walk.currentNode.nodeValue = walk.currentNode.nodeValue.replace(/📁\s*/g, "");
    });

    // гроші — до копійок (тільки на екрані), цифри по центру
    [...table.rows].slice(1).forEach(row => {
      [...row.cells].forEach((td, i) => {
        const money = DIR_MONEY.includes(labels[i]);
        if (!money && !DIR_CENTER.includes(labels[i])) return;
        td.style.textAlign = "center";
        const text = td.textContent.trim();
        if (money && !td.children.length && /^-?\d+(\.\d+)?$/.test(text) && typeof invMoney === "function") {
          td.textContent = invMoney(+text);
        }
      });
    });

    const apply = () => {
      dirSetWidths(table, name, !!box.dataset.single);
      const pos = oldScroll[name];
      if (pos) { box.scrollTop = pos.top; box.scrollLeft = pos.left; }
    };
    // якщо вкладка ще схована, чекаємо, поки її відкриють
    if (table.getClientRects().length) { apply(); return; }
    const watch = new ResizeObserver(() => {
      if (!table.getClientRects().length) return;
      watch.disconnect();
      apply();
    });
    watch.observe(table);
  });
}

window.addEventListener("resize", () => {
  document.querySelectorAll(".dir-box").forEach(box => dirFitBox(box, !!box.dataset.single));
});

// Риска перед «Старт обліку» та «Архів» + два вигляди підменю на ПК
document.head.insertAdjacentHTML("beforeend", `<style>
  .set-sep { flex-shrink:0; align-self:stretch; border-top:1px solid #cbd5e1; border-left:1px solid #cbd5e1; border-width:1px 0 0 0; }
  #subTune { display:none; }
  @media (max-width: 700px) { .set-sep { border-width:0 0 0 1px; } }
  @media (min-width: 769px) and (hover: hover) and (pointer: fine) {
    .set-layout { grid-template-columns:1fr; }
    .set-menu { gap:var(--sub-gap, 6px); }
    .set-menu button { font-size:var(--sub-font, 13px); padding:var(--sub-pad, 9px) 12px; }
    /* Варіант 1: друга бокова панель */
    body.sm-side #appScreen:has(#tabSet:not(.hidden)) { padding-left:calc(var(--nav-w) + var(--sub-w, 190px)); }
    body.sm-side .set-menu { position:fixed; left:var(--nav-w); top:0; bottom:0; width:var(--sub-w, 190px); z-index:105; overflow-y:auto; padding:14px 8px; background:#eef2f7; border:0; border-right:1px solid #c5cfdd; border-radius:0; }
    body.sm-side .set-menu button { flex-shrink:0; white-space:normal; }
    /* Варіант 3: вкладки вгорі */
    body.sm-tabs .set-menu { flex-direction:row; flex-wrap:wrap; background:transparent; border:0; border-bottom:1px solid #cbd5e1; border-radius:0; padding:0; }
    body.sm-tabs .set-menu button { background:transparent; color:var(--text); border-radius:0; border-bottom:3px solid transparent; }
    body.sm-tabs .set-menu button.active { color:var(--primary); border-bottom-color:var(--primary); }
    body.sm-tabs .set-sep { border-width:0 0 0 1px; margin:6px 0; }
    #subTune { display:flex; flex-direction:column; gap:6px; position:fixed; right:16px; bottom:16px; z-index:120; width:270px; padding:12px; background:#fef08a; border:2px solid #eab308; border-radius:10px; font-size:13px; box-shadow:0 6px 20px rgba(0,0,0,.2); }
    #subTune label { display:flex; justify-content:space-between; align-items:center; gap:8px; }
    #subTune input { width:64px; padding:3px 5px; }
    #subTune select { padding:3px; }
  }
</style>`);

// ТИМЧАСОВО: жовте віконце для підбору вигляду підменю (потім приберемо)
const subSaved = (() => { try { return JSON.parse(localStorage.getItem("sub_tune")) || {}; } catch (e) { return {}; } })();
const SUB_ITEMS = [
  ["--sub-font", "Шрифт", 13],
  ["--sub-pad", "Відступ у кнопці (зверху/знизу)", 9],
  ["--sub-gap", "Відступ між пунктами", 6],
  ["--sub-w", "Ширина бокової панелі", 190]
];
function subApply() {
  SUB_ITEMS.forEach(([key, , def]) => document.documentElement.style.setProperty(key, (subSaved[key] ?? def) + "px"));
  const tabs = subSaved.view === "tabs";
  document.body.classList.toggle("sm-tabs", tabs);
  document.body.classList.toggle("sm-side", !tabs);
}
function subTune(host) {
  subApply();
  const panel = document.createElement("div");
  panel.id = "subTune";
  panel.innerHTML = `<b>Підменю (тимчасово)</b>
    <label>Вигляд <select data-key="view"><option value="side">Бокова панель</option><option value="tabs">Вкладки вгорі</option></select></label>`
    + SUB_ITEMS.map(([key, text, def]) => `<label>${text} <input type="number" min="0" data-key="${key}" value="${subSaved[key] ?? def}"></label>`).join("");
  panel.querySelector("select").value = subSaved.view || "side";
  panel.addEventListener("input", e => {
    if (e.target.value === "") return;
    subSaved[e.target.dataset.key] = e.target.value;
    try { localStorage.setItem("sub_tune", JSON.stringify(subSaved)); } catch (err) {}
    subApply();
    window.dispatchEvent(new Event("resize"));
  });
  host.appendChild(panel);
}

function renderSettings() {
  const tabSetEl = document.getElementById("tabSet");
  if (!tabSetEl) return;

  const oldMenu = tabSetEl.querySelector(".set-menu");
  const prevScrollLeft = oldMenu ? oldMenu.scrollLeft : 0;

  // де стояла прокрутка в таблицях
  const oldScroll = {};
  tabSetEl.querySelectorAll(".dir-box").forEach(b => { oldScroll[b.dataset.name] = { top: b.scrollTop, left: b.scrollLeft }; });

  const isAdmin = curUser && curUser.role === "admin";
  if (!isAdmin && (activeSetTab === "stStartBalance" || activeSetTab === "stArchiveImport")) {
    activeSetTab = "stUsers";
  }

  const unmappedCount = (isAdmin && typeof getUnmappedExpenseItems === "function") ? getUnmappedExpenseItems().length : 0;
  const redDot = unmappedCount > 0 ? ` <span style="color:#ef4444; font-size:14px; font-weight:900;">●</span>` : "";

  const startBalBtn = isAdmin
    ? `<span class="set-sep"></span><button type="button" class="${activeSetTab==='stStartBalance'?'active':''}" onclick="showSetTab('stStartBalance', this)">Старт обліку</button>`
    : "";

  const archiveBtn = isAdmin
    ? `<button type="button" class="${activeSetTab==='stArchiveImport'?'active':''}" onclick="showSetTab('stArchiveImport', this)">Архів</button>`
    : "";

  const startBalCard = isAdmin
    ? `<div id="stStartBalance" class="card ${activeSetTab==='stStartBalance'?'':'hidden'}">${typeof renderStartBalanceTab === 'function' ? renderStartBalanceTab() : ''}</div>`
    : "";

  const archiveCard = isAdmin
    ? `<div id="stArchiveImport" class="card ${activeSetTab==='stArchiveImport'?'':'hidden'}">${typeof renderArchiveImportTab === 'function' ? renderArchiveImportTab() : ''}</div>`
    : "";

  tabSetEl.innerHTML = `
    <div class="set-layout">
      <div class="set-menu">
        <button class="${activeSetTab==='stUsers'?'active':''}" onclick="showSetTab('stUsers', this)">Користувачі</button>
        <button class="${activeSetTab==='stOutlets'?'active':''}" onclick="showSetTab('stOutlets', this)">Торгові точки</button>
        <button class="${activeSetTab==='stSellers'?'active':''}" onclick="showSetTab('stSellers', this)">Продавці</button>
        <button class="${activeSetTab==='stSuppliers'?'active':''}" onclick="showSetTab('stSuppliers', this)">Постачальники</button>
        <button class="${activeSetTab==='stProducts'?'active':''}" onclick="showSetTab('stProducts', this)">Номенклатура</button>
        <button class="${activeSetTab==='stExpenses'?'active':''}" onclick="showSetTab('stExpenses', this)">Види витрат${redDot}</button>
        ${startBalBtn}
        ${archiveBtn}
      </div>
      <div style="min-width:0;">
        <div id="stUsers" class="card ${activeSetTab==='stUsers'?'':'hidden'}">${renderUsersTab()}</div>
        <div id="stOutlets" class="card ${activeSetTab==='stOutlets'?'':'hidden'}">${renderOutletsTab()}</div>
        <div id="stSellers" class="card ${activeSetTab==='stSellers'?'':'hidden'}">${renderSellersTab()}</div>
        <div id="stSuppliers" class="card ${activeSetTab==='stSuppliers'?'':'hidden'}">${renderSuppliersTab()}</div>
        <div id="stProducts" class="card ${activeSetTab==='stProducts'?'':'hidden'}">${typeof renderProductsTab === 'function' ? renderProductsTab() : ''}</div>
        <div id="stExpenses" class="card ${activeSetTab==='stExpenses'?'':'hidden'}">${renderExpensesTab()}</div>
        ${startBalCard}
        ${archiveCard}
      </div>
    </div>`;

  const newMenu = tabSetEl.querySelector(".set-menu");
  if (newMenu) {
    newMenu.scrollLeft = prevScrollLeft;
    const activeBtn = newMenu.querySelector("button.active");
    if (activeBtn && typeof activeBtn.scrollIntoView === "function") {
      activeBtn.scrollIntoView({ behavior: "auto", block: "nearest", inline: "nearest" });
    }
  }

  subTune(tabSetEl);
  dirStyleTables(oldScroll);

  if (activeSetTab === "stArchiveImport" && typeof loadArchiveStats === "function") {
    loadArchiveStats();
  }

  if (typeof updateExpensesAlertBadges === "function") {
    updateExpensesAlertBadges();
  }
}
