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

function changedAliases() {
  return draftProducts.aliases.filter((a, i) => (+productsCache.aliases[i].box_weight || 0) !== (+a.box_weight || 0));
}

function hasProductsChanges() {
  if (!draftProducts) return false;
  return draftProducts.products.some((p, i) => isProductChanged(productsCache.products[i], p))
    || changedAliases().length > 0;
}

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

function editBoxWeight(el, index) {
  draftProducts.aliases[index].box_weight = el.value.trim() ? parseNum(el.value) : null;
}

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

  const row = (p, a, index) => {
    const side = isSideProduct(p);
    const piece = isPieceProduct(p);
    const boxWeight = a && +a.box_weight ? fmtEditNum(+a.box_weight) : "";
    const lastBuy = a && +a.last_buy_price ? invMoney(a.last_buy_price) : "—";
    const sell = +p.sell_price ? invMoney(p.sell_price) : "";
    const written = a ? invEsc(a.invoice_name) : "—";

    if (!edit) {
      return `<tr><td><b>${invEsc(p.name)}</b></td>
        <td style="font-size:12px; color:#64748b;">${written}</td>
        <td style="text-align:right">${piece ? "шт" : (boxWeight || "—")}</td>
        <td style="text-align:right">${lastBuy}</td>
        <td style="text-align:center">${side ? "✓" : ""}</td>
        <td style="text-align:right">${side ? (sell || "—") : ""}</td></tr>`;
    }

    const id = invEsc(p.id);
    const box = piece ? "шт" : (!a ? "—"
      : `<input class="num-only" style="width:70px" value="${boxWeight}" oninput="editBoxWeight(this, ${index})">`);
    return `<tr><td><input style="min-width:160px" data-p="${id}" data-f="name" value="${invEsc(p.name)}" oninput="editProductField(this, '${id}', 'name')"></td>
      <td style="font-size:12px; color:#64748b;">${written}</td>
      <td style="text-align:right">${box}</td>
      <td style="text-align:right">${lastBuy}</td>
      <td style="text-align:center"><input type="checkbox" style="width:auto" data-p="${id}" data-f="kind" ${side ? "checked" : ""} ${piece ? "disabled" : ""} onchange="editProductField(this, '${id}', 'kind')"></td>
      <td><input class="num-only" style="width:80px" data-p="${id}" data-f="sell_price" value="${+p.sell_price ? fmtEditNum(+p.sell_price) : ""}" ${side ? "" : "disabled"} oninput="editProductField(this, '${id}', 'sell_price')"></td></tr>`;
  };

  // порядок беремо з бази, щоб рядки не стрибали під час редагування
  const savedName = new Map(productsCache.products.map(p => [String(p.id), p.name]));
  const nameOf = id => String(savedName.get(String(id)) || "");

  const group = (title, lines) => !lines.length ? ""
    : `<tr><td colspan="6" style="background:#e2e8f0; font-weight:700;">${invEsc(title)}</td></tr>${lines.join("")}`;

  const groups = productsCache.suppliers.slice()
    .sort((a, b) => a.name.localeCompare(b.name, "uk"))
    .map(s => group(s.name, data.aliases
      .map((a, index) => ({ a, index, p: byId.get(String(a.product_id)) }))
      .filter(x => x.p && String(x.a.supplier_id) === String(s.id))
      .sort((x, y) => nameOf(x.p.id).localeCompare(nameOf(y.p.id), "uk"))
      .map(x => row(x.p, x.a, x.index))));

  groups.push(group("Без постачальника", data.products
    .filter(p => !used.has(String(p.id)))
    .sort((a, b) => nameOf(a.id).localeCompare(nameOf(b.id), "uk"))
    .map(p => row(p, null, -1))));

  const off = productsSaving ? "disabled" : "";
  const actions = !isAdmin ? "" : (!edit
    ? `<div class="sub-actions"><button class="btn btn-blue" onclick="startEditProducts()">Редагувати таблицю</button></div>`
    : `<div class="sub-actions"><button class="btn btn-green" ${off} onclick="saveAllProducts()">${productsSaving ? SAVING_LABEL : "Готово"}</button><button class="btn btn-gray" ${off} onclick="cancelEditProducts()">Відміна</button></div>`);

  const body = data.products.length
    ? `<div style="overflow-x:auto; max-width:100%;">
        <table class="tbl-compact">
          <tr><th>Номенклатура</th><th>У накладній</th><th>Вага ящика</th><th>Ціна закупки</th><th>Сопутка</th><th>Продажна ціна</th></tr>
          ${groups.join("")}
        </table>
      </div>`
    : `<div>Поки порожньо. Товари з'являться після запису накладної.</div>`;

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
    for (const a of changedAliases()) {
      check(await db.from("product_aliases").update({ box_weight: a.box_weight })
        .eq("supplier_id", a.supplier_id).eq("invoice_name", a.invoice_name));
    }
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
