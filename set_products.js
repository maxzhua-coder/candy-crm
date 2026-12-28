// ===== Довідник «Номенклатура» =====
let productsSaving = false;
let editProductsMode = false, draftProducts = null;
let productsCache = null, productsLoadedAt = 0;

async function syncProductsCache() {
  productsLoadedAt = Date.now();
  const [p, a, s] = await Promise.all([
    db.from("products").select("*"),
    db.from("product_aliases").select("*"),
    db.from("suppliers").select("*")
  ]);
  const error = p.error || a.error || s.error;
  if (error) { showAlertModal("Помилка довідника: " + error.message, "Помилка"); return; }
  // поки йшло завантаження, могли почати редагувати
  if (editProductsMode) return;
  productsCache = { products: p.data || [], aliases: a.data || [], suppliers: s.data || [] };
  renderSettings();
}

function startEditProducts() {
  if (!productsCache) return;
  editProductsMode = true;
  draftProducts = {
    products: productsCache.products.map(x => ({ ...x })),
    aliases: productsCache.aliases.map(x => ({ ...x }))
  };
  renderSettings();
}

function cancelEditProducts() {
  editProductsMode = false;
  draftProducts = null;
  renderSettings();
}

const isPieceProduct = p => /^шт/i.test(p.unit || "");
const isSideProduct = p => isPieceProduct(p) || p.kind === "side";

// Чи змінився товар порівняно з базою
function isProductChanged(orig, p) {
  return orig.name !== String(p.name).trim()
    || orig.kind !== p.kind
    || (+orig.sell_price || 0) !== (+p.sell_price || 0);
}

const aliasKey = a => `${a.supplier_id}|${a.invoice_name}`;

// Що додали, прибрали чи змінили в написаннях з накладних
function aliasChanges() {
  const before = new Map(productsCache.aliases.map(a => [aliasKey(a), a]));
  const after = new Set(draftProducts.aliases.map(aliasKey));
  return {
    removed: productsCache.aliases.filter(a => !after.has(aliasKey(a))),
    added: draftProducts.aliases.filter(a => !before.has(aliasKey(a))),
    changed: draftProducts.aliases.filter(a => {
      const o = before.get(aliasKey(a));
      return o && (o.product_id !== a.product_id || (+o.box_weight || 0) !== (+a.box_weight || 0));
    })
  };
}

function hasProductsChanges() {
  if (!draftProducts) return false;
  const c = aliasChanges();
  return draftProducts.products.some((p, i) => isProductChanged(productsCache.products[i], p))
    || c.removed.length + c.added.length + c.changed.length > 0;
}

// Усі написання одного товару в одного постачальника
const aliasesOf = (list, supId, prodId) => list.filter(a => String(a.supplier_id) === String(supId) && String(a.product_id) === String(prodId));

// Записує поле в чернетку й повторює його в інших рядках того самого товару
function editProductField(el, id, field) {
  const p = draftProducts.products.find(x => String(x.id) === String(id));
  if (!p) return;
  if (field === "name") p.name = el.value;
  if (field === "sell_price") p.sell_price = el.value.trim() ? parseNum(el.value) : null;
  if (field === "kind") p.kind = el.checked ? "side" : "main";
  document.querySelectorAll(`#stProducts [data-p="${id}"]`).forEach(x => {
    if (x.dataset.f === field && x !== el) {
      if (field === "kind") x.checked = el.checked;
      else x.value = el.value;
    }
    if (field === "kind" && x.dataset.f === "sell_price") x.disabled = !el.checked;
  });
}

function editBoxWeight(el, supId, prodId) {
  const value = el.value.trim() ? parseNum(el.value) : null;
  aliasesOf(draftProducts.aliases, supId, prodId).forEach(a => a.box_weight = value);
}

// Вікно «Як пишеться в накладній»: кожен варіант з нового рядка
function openAliasModal(supId, prodId) {
  const edit = !!(editProductsMode && draftProducts);
  const data = edit ? draftProducts : productsCache;
  const prod = data.products.find(p => String(p.id) === String(prodId));
  const text = aliasesOf(data.aliases, supId, prodId).map(a => a.invoice_name).join("\n");
  openAppModal({
    title: `У накладній: ${invEsc(prod.name)}`,
    bodyHtml: `
      <div style="font-size:13px; color:#64748b; margin-bottom:6px;">Кожен варіант з нового рядка.</div>
      <textarea id="prAlias" ${edit ? "" : "readonly"} onkeydown="if(event.key==='Enter') event.stopPropagation()" style="width:100%; height:45vh; box-sizing:border-box; font-size:15px; line-height:1.5; white-space:pre; overflow:auto;">${invEsc(text)}</textarea>
      <div id="prAliasErr" style="color:#dc2626; font-size:13px; margin-top:6px;"></div>`,
    buttons: edit
      ? [{ text: "Гаразд", type: "green", onClick: () => applyAliases(supId, prodId) }, { text: "Відміна", type: "gray", onClick: closeAppModal }]
      : [{ text: "Закрити", type: "gray", onClick: closeAppModal }],
    onOpen: widenAliasModal
  });
}

function widenAliasModal() {
  const m = document.getElementById("modalBody"), bg = document.getElementById("modalBg");
  m.style.setProperty("max-width", "700px", "important");
  m.style.setProperty("width", "100%", "important");
  const obs = new MutationObserver(() => {
    if (bg.classList.contains("open") && document.getElementById("prAlias")) return;
    m.style.removeProperty("max-width");
    m.style.removeProperty("width");
    obs.disconnect();
  });
  obs.observe(bg, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
}

function applyAliases(supId, prodId) {
  const err = document.getElementById("prAliasErr");
  const lines = new Map();
  document.getElementById("prAlias").value.split("\n").map(x => x.trim()).filter(Boolean)
    .forEach(x => { if (!lines.has(invNorm(x))) lines.set(invNorm(x), x); });

  const mine = aliasesOf(draftProducts.aliases, supId, prodId);
  if (!lines.size) { err.textContent = "Залиш хоча б один варіант."; return; }

  for (const a of draftProducts.aliases) {
    if (String(a.supplier_id) !== String(supId) || String(a.product_id) === String(prodId) || !lines.has(invNorm(a.invoice_name))) continue;
    const other = draftProducts.products.find(p => p.id === a.product_id);
    err.textContent = `«${a.invoice_name}» вже записано в товару «${other ? other.name : "?"}». Спочатку прибери його там.`;
    return;
  }

  const base = mine[0];
  const fresh = [...lines.values()].map(name => {
    const known = productsCache.aliases.find(a => String(a.supplier_id) === String(supId) && a.invoice_name === name);
    return {
      supplier_id: base.supplier_id, product_id: base.product_id, invoice_name: name,
      box_weight: base.box_weight, last_buy_price: (known || base).last_buy_price
    };
  });
  const at = draftProducts.aliases.indexOf(base);
  draftProducts.aliases = draftProducts.aliases.filter(a => !mine.includes(a));
  draftProducts.aliases.splice(at, 0, ...fresh);
  closeAppModal();
  renderSettings();
}

// Таблиця крутиться всередині блока, сторінка стоїть на місці
function fitProductsTable() {
  const box = document.getElementById("prScroll");
  if (!box || !box.getClientRects().length) return;
  box.querySelectorAll("textarea").forEach(growName);
  box.style.maxHeight = "none";
  const rect = box.getBoundingClientRect();
  const top = rect.top + window.scrollY;
  const below = Math.max(0, document.documentElement.scrollHeight - (rect.bottom + window.scrollY));
  box.style.maxHeight = Math.max(200, window.innerHeight - top - Math.min(below, 40)) + "px";
}

function growName(el) {
  el.style.height = "auto";
  el.style.height = el.scrollHeight + 2 + "px";
}

window.addEventListener("resize", fitProductsTable);

// ТИМЧАСОВО: підбір ширини колонок і шрифту (приберемо, коли виберемо цифри)
const PR_SIZES_KEY = "pr_sizes_tmp";
let prSizes = { cols: [210, 90, 90, 90, 90, 90], font: 10 };
try {
  const saved = JSON.parse(localStorage.getItem(PR_SIZES_KEY));
  if (saved && saved.cols && saved.cols.length === 6) prSizes = saved;
} catch (e) {}

const prTableWidth = () => prSizes.cols.reduce((sum, w) => sum + w, 0);

function setProductSize(el, index) {
  const value = parseInt(el.value, 10);
  if (index < 0) {
    if (!(value >= 6 && value <= 24)) return;
    prSizes.font = value;
  } else {
    if (!(value >= 30 && value <= 600)) return;
    prSizes.cols[index] = value;
  }
  try { localStorage.setItem(PR_SIZES_KEY, JSON.stringify(prSizes)); } catch (e) {}
  const box = document.getElementById("prScroll");
  box.style.setProperty("--pr-font", prSizes.font + "px");
  box.querySelector("table").style.width = prTableWidth() + "px";
  box.querySelectorAll("col").forEach((c, i) => c.style.width = prSizes.cols[i] + "px");
  box.querySelectorAll("textarea").forEach(growName);
}

const PRODUCTS_CSS = `<style>
  #prScroll { overflow:auto; width:fit-content; max-width:100%; }
  #prScroll table { min-width:0; table-layout:fixed; }
  #prScroll th, #prScroll td { box-sizing:border-box; font-size:var(--pr-font) !important; font-weight:400 !important; padding:3px 2px !important; white-space:normal !important; overflow-wrap:anywhere; vertical-align:middle; }
  #prScroll th, #prScroll td.pr-group { font-weight:700 !important; }
  #prScroll th input.pr-size { display:block; margin:0 auto 3px; text-align:center; font-weight:400; background:#fef9c3; }
  #prScroll th { position:sticky; top:0; z-index:1; background:#f8fafc; }
  #prScroll input:not([type=checkbox]), #prScroll textarea { width:100%; min-width:0; margin:0; padding:3px 2px; box-sizing:border-box; font-size:var(--pr-font) !important; font-weight:400; font-family:inherit; }
  #prScroll textarea { resize:none; overflow:hidden; display:block; }
  #prScroll button { padding:2px 3px; font-size:11px; border:1px solid #cbd5e1; border-radius:5px; background:#fff; cursor:pointer; white-space:nowrap; }
</style>`;

function renderProductsTab() {
  // щоразу, як відкрили вкладку, беремо свіжі дані (накладні додають товари)
  if (activeSetTab === "stProducts" && !editProductsMode && Date.now() - productsLoadedAt > 5000) {
    syncProductsCache();
  }

  const head = `<h3 style="margin-top:0; margin-bottom:8px">Номенклатура</h3>`;
  if (!productsCache) return `${head}<div>Завантажую…</div>`;

  const isAdmin = curUser && curUser.role === "admin";
  const edit = !!(editProductsMode && isAdmin && draftProducts);
  const data = edit ? draftProducts : productsCache;
  const byId = new Map(data.products.map(p => [String(p.id), p]));
  const used = new Set(data.aliases.map(a => String(a.product_id)));
  const oldBox = document.getElementById("prScroll");
  const scrollPos = oldBox ? oldBox.scrollTop : 0;
  const scrollSide = oldBox ? oldBox.scrollLeft : 0;

  // list: усі написання товару в одного постачальника
  const row = (p, list) => {
    const side = isSideProduct(p);
    const piece = isPieceProduct(p);
    const a = list[0];
    const weighted = list.find(x => +x.box_weight);
    const priced = [...list].reverse().find(x => +x.last_buy_price);
    const boxWeight = weighted ? fmtEditNum(+weighted.box_weight) : "";
    const lastBuy = priced ? invMoney(priced.last_buy_price) : "—";
    const sell = +p.sell_price ? invMoney(p.sell_price) : "";
    const icon = !a ? "—"
      : `<button type="button" title="Як пишеться в накладній" onclick="openAliasModal('${a.supplier_id}', '${a.product_id}')">📝${list.length > 1 ? list.length : ""}</button>`;

    if (!edit) {
      return `<tr><td>${invEsc(p.name)}</td>
        <td style="text-align:center">${icon}</td>
        <td style="text-align:center">${piece ? "шт" : (boxWeight || "—")}</td>
        <td style="text-align:center">${lastBuy}</td>
        <td style="text-align:center">${side ? "✓" : ""}</td>
        <td style="text-align:center">${side ? (sell || "—") : ""}</td></tr>`;
    }

    const id = invEsc(p.id);
    const box = piece ? "шт" : (!a ? "—"
      : `<input class="num-only" value="${boxWeight}" oninput="editBoxWeight(this, '${a.supplier_id}', '${a.product_id}')">`);
    return `<tr><td><textarea rows="1" data-p="${id}" data-f="name" onkeydown="if(event.key==='Enter'){event.preventDefault(); this.blur();}" oninput="growName(this); editProductField(this, '${id}', 'name')">${invEsc(p.name)}</textarea></td>
      <td style="text-align:center">${icon}</td>
      <td style="text-align:center">${box}</td>
      <td style="text-align:center">${lastBuy}</td>
      <td style="text-align:center"><input type="checkbox" style="width:auto" data-p="${id}" data-f="kind" ${side ? "checked" : ""} ${piece ? "disabled" : ""} onchange="editProductField(this, '${id}', 'kind')"></td>
      <td><input class="num-only" data-p="${id}" data-f="sell_price" value="${+p.sell_price ? fmtEditNum(+p.sell_price) : ""}" ${side ? "" : "disabled"} oninput="editProductField(this, '${id}', 'sell_price')"></td></tr>`;
  };

  // порядок беремо з бази, щоб рядки не стрибали під час редагування
  const savedName = new Map(productsCache.products.map(p => [String(p.id), p.name]));
  const nameOf = id => String(savedName.get(String(id)) || "");

  const group = (title, lines) => !lines.length ? ""
    : `<tr><td colspan="6" class="pr-group" style="background:#e2e8f0;">${invEsc(title)}</td></tr>${lines.join("")}`;

  const groups = productsCache.suppliers.slice()
    .sort((a, b) => a.name.localeCompare(b.name, "uk"))
    .map(s => group(s.name, [...new Set(data.aliases.filter(a => String(a.supplier_id) === String(s.id)).map(a => String(a.product_id)))]
      .filter(id => byId.has(id))
      .sort((x, y) => nameOf(x).localeCompare(nameOf(y), "uk"))
      .map(id => row(byId.get(id), aliasesOf(data.aliases, s.id, id)))));

  groups.push(group("Без постачальника", data.products
    .filter(p => !used.has(String(p.id)))
    .sort((a, b) => nameOf(a.id).localeCompare(nameOf(b.id), "uk"))
    .map(p => row(p, []))));

  const off = productsSaving ? "disabled" : "";
  const actions = !isAdmin ? "" : (!edit
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="startEditProducts()">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-green" ${off} onclick="saveAllProducts()">${productsSaving ? SAVING_LABEL : "Готово"}</button><button class="btn btn-gray" ${off} onclick="cancelEditProducts()">Відміна</button></div>`);

  const body = data.products.length
    ? `${PRODUCTS_CSS}
      <div style="font-size:12px; margin-bottom:6px;">Шрифт: <input type="number" value="${prSizes.font}" style="width:60px; background:#fef9c3;" oninput="setProductSize(this, -1)"></div>
      <div id="prScroll" style="--pr-font:${prSizes.font}px">
        <table class="tbl-compact" style="width:${prTableWidth()}px">
          <colgroup>${prSizes.cols.map(w => `<col style="width:${w}px">`).join("")}</colgroup>
          <tr>${["Номенклатура", "Накл.", "Вага ящика", "Ціна закупки", "Сопутка", "Продажна ціна"]
            .map((title, i) => `<th><input type="number" class="pr-size" value="${prSizes.cols[i]}" oninput="setProductSize(this, ${i})">${title}</th>`).join("")}</tr>
          ${groups.join("")}
        </table>
      </div>`
    : `<div>Поки порожньо. Товари з'являться після запису накладної.</div>`;

  // після того як таблиця з'явиться на сторінці
  setTimeout(() => {
    fitProductsTable();
    const box = document.getElementById("prScroll");
    if (box) { box.scrollTop = scrollPos; box.scrollLeft = scrollSide; }
  }, 0);

  return head + actions + body;
}

async function saveAllProducts() {
  if (productsSaving || !draftProducts) return;

  for (const p of draftProducts.products) {
    const key = invNorm(p.name);
    const orig = productsCache.products.find(x => x.id === p.id);
    if (!key) { showAlertModal("Назва товару не може бути порожньою!"); return; }
    // однакові назви заважають лише там, де назву щойно змінили
    if (orig.name !== p.name.trim() && draftProducts.products.some(x => x.id !== p.id && invNorm(x.name) === key)) {
      showAlertModal(`Товар "${p.name.trim()}" вже є в довіднику!`);
      return;
    }
  }

  productsSaving = true;
  renderSettings();
  try {
    const check = res => { if (res.error) throw new Error(res.error.message); };
    for (const [i, p] of draftProducts.products.entries()) {
      if (!isProductChanged(productsCache.products[i], p)) continue;
      check(await db.from("products").update({ name: p.name.trim(), kind: p.kind, sell_price: p.sell_price }).eq("id", p.id));
    }
    const c = aliasChanges();
    const byKey = (query, a) => query.eq("supplier_id", a.supplier_id).eq("invoice_name", a.invoice_name);
    for (const a of c.removed) check(await byKey(db.from("product_aliases").delete(), a));
    for (const a of c.changed) check(await byKey(db.from("product_aliases").update({ product_id: a.product_id, box_weight: a.box_weight }), a));
    if (c.added.length) check(await db.from("product_aliases").insert(c.added.map(a => ({
      supplier_id: a.supplier_id, invoice_name: a.invoice_name, product_id: a.product_id,
      box_weight: a.box_weight, last_buy_price: a.last_buy_price
    }))));
    editProductsMode = false;
    draftProducts = null;
    productsSaving = false;
    await syncProductsCache();
  } catch (e) {
    showAlertModal("Не вдалося зберегти: " + e.message, "Помилка");
  } finally {
    if (productsSaving) {
      productsSaving = false;
      renderSettings();
    }
  }
}
