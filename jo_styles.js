const JO_COLS_DEF = [
  { key: "date", label: "Дата", title: "Дата", filterType: "date" },
  { key: "op", label: "Операція", title: "Операція", filterType: "list" },
  { key: "tt1", label: "ТТ1", title: "ТТ1", filterType: "list" },
  { key: "tt2", label: "ТТ2", title: "ТТ2", filterType: "list" },
  { key: "resp", label: "Відповід.", title: "Відповід.", mobTitle: "Відп", filterType: "list" },
  { key: "sum", label: "Сума (грн)", title: "Сума<br>грн", filterType: "none" },
  { key: "seller", label: "Продавець", title: "Продавець", filterType: "list" },
  { key: "supplier", label: "Постачальник", title: "Постачальник", filterType: "list" },
  { key: "goods", label: "Прихід (кг/грн)", title: "Прихід<br>грн", filterType: "none" },
  { key: "comment", label: "Коментар", title: "Коментар", filterType: "list" }
];

const JO_HATCH_MAP = {
  "Каса": ["tt2", "supplier", "goods"],
  "Каса б/г": ["tt2", "supplier", "goods"],
  "Закупівля": ["tt2", "seller"],
  "Закупівля (кг)": ["tt2", "seller"],
  "Закупівля (грн)": ["tt2", "seller"],
  "Переміщення": ["sum", "seller", "supplier"],
  "Переміщення (грн)": ["sum", "seller", "supplier"],
  "Витрата": ["tt2", "seller", "supplier", "goods"],
  "Виплата ЗП": ["tt1", "tt2", "supplier", "goods"],
  "Передача готівки": ["tt1", "tt2", "seller", "supplier", "goods"],
  "Передача коштів": ["tt1", "tt2", "seller", "supplier", "goods"],
  "Опл. пост.": ["tt1", "tt2", "seller", "goods"],
  "Аванс під товар": ["tt1", "tt2", "seller", "goods"],
  "Оплата постачальнику": ["tt1", "tt2", "seller", "goods"],
  "Виведення коштів": ["tt1", "tt2", "seller", "supplier", "goods"],
  "Виведення прибутку": ["tt1", "tt2", "seller", "supplier", "goods"],
  "Спецціна": ["tt2", "seller", "supplier"],
  "Списання": ["tt2", "sum", "seller", "supplier"],
  "Списання (грн)": ["tt2", "sum", "seller", "supplier"]
};

const JO_CELL_BORDER = "border:1px solid #000;";
const JO_HATCH_STYLE = "background-image: repeating-linear-gradient(-45deg, rgba(100,116,139,0.16), rgba(100,116,139,0.16) 4px, transparent 4px, transparent 8px);";
const JO_ERR_STYLE = "background:#fecaca; box-shadow: inset 0 0 0 1px #ef4444;";

function getJoEntityInfo(name, type, isMob) {
  if (!name) return { text: "", color: "" };
  if (name === "Борг") {
    const lbl = isMob ? "Б" : "Борг";
    return { text: `<b style="color:#dc2626">${lbl}</b>`, color: "" };
  }
  if (name === "Аванс") {
    const lbl = isMob ? "А" : "Аванс";
    return { text: `<b style="color:#1d4ed8">${lbl}</b>`, color: "" };
  }
  if (name === "Загальні" || name === "Загальні витрати") {
    return { text: isMob ? "Заг" : "Загальні", color: "" };
  }
  if (type === "tt") {
    const obj = allOutlets.find(o => o.name === name);
    if (obj) return { text: (obj.is_active === false ? "UD_" : "") + ((isMob && obj.short_name) ? obj.short_name : obj.name), color: obj.badge_color || "" };
  } else if (type === "user") {
    const obj = allUsers.find(u => u.display_name === name);
    if (obj) return { text: (obj.is_active === false ? "UD_" : "") + ((isMob && obj.short_name) ? obj.short_name : obj.display_name), color: obj.badge_color || "" };
  }
  return { text: name, color: "" };
}

function formatJoNum(v, dec) {
  if (v === null || v === undefined || v === "" || +v === 0) return "";
  const n = +v;
  const sign = n < 0 ? "-" : "";
  const fixed = Math.abs(n).toFixed(dec !== undefined ? dec : 2);
  const parts = fixed.split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return sign + parts.join(",");
}

function getJoRowValues(j, isMob) {
  const op = j.op_type || "";
  const isBuyOp = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"].includes(op);
  const isTransferOp = ["Передача готівки", "Передача коштів"].includes(op);
  const isSupplierPayOp = ["Опл. пост.", "Аванс під товар", "Оплата постачальнику"].includes(op);
  const isNoTtOp = isTransferOp || isSupplierPayOp || ["Виведення коштів", "Виведення прибутку", "Виплата ЗП"].includes(op);
  let sumNum = 0, goodsNum = 0;

  if (["Каса", "Каса б/г", "Спецціна", "Повернення боргу", "Стартовий залишок грошей"].includes(op)) sumNum = +j.amount_cash + +j.amount_cashless;
  else if (["Витрата", "Виплата ЗП", "Виведення коштів", "Виведення прибутку"].includes(op) || isTransferOp || isSupplierPayOp) sumNum = -Math.abs(+j.amount_cash);
  else if (isBuyOp) sumNum = -Math.abs(+j.amount_buy);

  if (isBuyOp || op === "Стартовий залишок товару") {
    goodsNum = +j.amount_sell > 0 ? +j.amount_sell : (+j.weight_kg > 0 ? +j.weight_kg : +j.amount_buy);
  } else if (op === "Переміщення" || op === "Переміщення (грн)") {
    goodsNum = +j.amount_sell > 0 ? +j.amount_sell : +j.weight_kg;
  } else if (["Спецціна", "Списання", "Списання (грн)", "Взяв додому"].includes(op)) {
    const valUah = +j.amount_sell > 0 ? +j.amount_sell : +j.weight_kg;
    goodsNum = -Math.abs(valUah);
  }

  const rawTt1 = isNoTtOp ? "" : (j.outlet_from || j.outlet_to || "");
  const rawTt2 = (op === "Переміщення" || op === "Переміщення (грн)") ? (j.outlet_to || "") : "";
  const rawResp = isBuyOp ? (j.responsible || "Борг") : (j.responsible || (isTransferOp ? j.outlet_from : "") || "");

  const tt1Info = getJoEntityInfo(rawTt1, "tt", isMob);
  const tt2Info = getJoEntityInfo(rawTt2, "tt", isMob);
  const respInfo = getJoEntityInfo(rawResp, "user", isMob);

  let commDisplay = j.comment || "";
  if (isTransferOp && !commDisplay && j.outlet_to) {
    commDisplay = `→ ${j.outlet_to}`;
  }

  let opDisplay = op;
  if (op === "Передача готівки") opDisplay = "Передача коштів";
  else if (isSupplierPayOp) opDisplay = "Опл. пост.";

  return {
    date: fmtDate(j.op_date),
    op: `<b>${opDisplay}</b>`,
    tt1: tt1Info.text, tt1Color: tt1Info.color,
    tt2: tt2Info.text, tt2Color: tt2Info.color,
    resp: respInfo.text, respColor: respInfo.color,
    sum: formatJoNum(sumNum, 2), sumNum,
    seller: j.seller || "",
    supplier: j.supplier || "",
    goods: formatJoNum(goodsNum, 2), goodsNum,
    comment: commDisplay
  };
}

function getJoRowErrors(j, vals) {
  const op = j.op_type || "";
  if (!JO_HATCH_MAP[op]) return [];
  const hatched = JO_HATCH_MAP[op];
  const errs = [];
  JO_COLS_DEF.forEach(c => {
    if (c.key === "comment" || hatched.includes(c.key)) return;
    if (c.key === "sum") {
      if (vals.sumNum === 0) errs.push(c.key);
    } else if (c.key === "goods") {
      if (vals.goodsNum === 0) errs.push(c.key);
    } else {
      const raw = String(vals[c.key] || "").replace(/<[^>]*>/g, "").trim();
      if (!raw || raw === "—") errs.push(c.key);
    }
  });
  return errs;
}
