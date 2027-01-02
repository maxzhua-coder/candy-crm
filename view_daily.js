function formatDailyInt(val) {
  if (val === null || val === undefined || isNaN(val)) return "0";
  const rounded = Math.round(+val);
  const sign = rounded < 0 ? "-" : "";
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return sign + digits;
}

function formatDailyKgStr(val) {
  const num = +val || 0;
  if (Math.abs(num) < 0.0005) return "";
  const fixed = Number.isInteger(num) ? String(num) : String(+num.toFixed(3));
  return fixed.replace(".", ",");
}

function formatDailyPct(val) {
  const num = (+val || 0);
  return `${num.toFixed(1).replace(".", ",")}%`;
}

function addDaysIso(isoStr, days) {
  const p = String(isoStr || "").split("-");
  if (p.length !== 3) return "";
  const dt = new Date(+p[0], +p[1] - 1, +p[2] + (days || 0));
  const pad = (n) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

function getDaysInMonthIso(ymStr) {
  const parts = ymStr.split("-");
  const y = +parts[0] || 2026;
  const m = +parts[1] || 1;
  return new Date(y, m, 0).getDate();
}

function getPrevMonthsList(ymStr, count) {
  const parts = ymStr.split("-");
  let y = +parts[0] || 2026;
  let m = +parts[1] || 1;
  const res = [];
  for (let i = 0; i < count; i++) {
    m -= 1;
    if (m <= 0) {
      m = 12;
      y -= 1;
    }
    res.push(`${y}-${String(m).padStart(2, "0")}`);
  }
  return res;
}

function isSpecPriceInKasa(j) {
  if (!j) return false;
  if (j.in_kasa === true || j.is_in_kasa === true) return true;
  const comm = String(j.comment || "");
  return comm.includes("[В касі]");
}

function getDailyCatMode(c) {
  if (!c) return "once";
  if (typeof resolveCatCalcMode === "function") return resolveCatCalcMode(c);
  if (typeof getExpenseCalcMode === "function") return getExpenseCalcMode(c);
  if (c.calc_mode === "avg3" || c.calc_mode === "last1" || c.calc_mode === "once") return c.calc_mode;
  if (c.id) {
    const saved = localStorage.getItem("candy_exp_mode_" + c.id);
    if (saved === "avg3" || saved === "last1" || saved === "once") return saved;
  }
  return "once";
}

function getBuyWalletDate(j, startDateStr) {
  const d = extractBuyPayDateIso(j.comment) || j.op_date;
  return startDateStr && d < startDateStr ? startDateStr : d;
}

// Гроші на точках і борги на кінець дня dStr (як «Вільні» на головній)
function getFreeCashParts(dStr, startDateStr, outletsList) {
  let outletCash = 0;
  journal.forEach(j => {
    if (j.status !== "posted" || !j.op_date || j.op_date > dStr) return;
    const op = j.op_type || "";
    outletsList.forEach(o => {
      if (j.outlet_from === o.name && (op === "Каса" || op === "Каса б/г") && !j.responsible) outletCash += (+j.amount_cash || 0);
      if (j.outlet_to === o.name && op === "Каса в точці") outletCash += (+j.amount_cash || 0);
      if (j.outlet_from === o.name && op === "Інкасація") outletCash -= (+j.amount_cash || 0);
    });
  });

  // звіти боргів рахують увесь журнал, тому тимчасово лишаємо тільки записи по dStr
  const full = journal;
  let salaryDebt = 0, supplierDebt = 0;
  try {
    journal = full.filter(j => j.op_date && j.op_date <= dStr).map(j => {
      const isBuy = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"].includes(j.op_type);
      // накладна, оплачена пізніше, на цей день ще була боргом
      if (isBuy && j.responsible && j.responsible !== "Борг" && j.responsible !== "Аванс" && getBuyWalletDate(j, startDateStr) > dStr) {
        return { ...j, responsible: "Борг", payment_status: "debt" };
      }
      return j;
    });
    reportSellers().forEach(s => {
      const b = buildSellerSalaryReport(s).balance;
      if (b > 0) salaryDebt += b;
    });
    (suppliers || []).forEach(s => {
      const b = buildSupplierDebtReport(s).balance;
      if (b > 0) supplierDebt += b;
    });
  } finally {
    journal = full;
  }
  return { outletCash, salaryDebt, supplierDebt };
}

function buildArchiveDayRows(archiveRows, activeOutletsList, startDateStr) {
  if (!Array.isArray(archiveRows) || archiveRows.length === 0) return [];

  const outletOrderMap = {};
  activeOutletsList.forEach((o, idx) => { outletOrderMap[o.name] = idx; });

  const byDate = {};
  archiveRows.forEach(r => {
    if (!r || !r.op_date) return;
    if (startDateStr && r.op_date >= startDateStr) return;
    if (!byDate[r.op_date]) byDate[r.op_date] = [];
    byDate[r.op_date].push(r);
  });

  const sortedDates = Object.keys(byDate).sort((a, b) => a.localeCompare(b));
  const res = [];

  sortedDates.forEach(dStr => {
    const items = byDate[dStr].slice().sort((a, b) => {
      const ia = outletOrderMap.hasOwnProperty(a.outlet_name) ? outletOrderMap[a.outlet_name] : 99;
      const ib = outletOrderMap.hasOwnProperty(b.outlet_name) ? outletOrderMap[b.outlet_name] : 99;
      return ia - ib;
    });

    let totalKasa = 0;
    let totalKasaCash = 0;
    let totalKasaCashless = 0;
    let totalZp = 0;
    let totalExp = 0;
    let totalProfit = 0;
    let totalStockSell = 0;
    let walletsVal = null;
    let totalAssetsVal = null;
    let weightedMarkupSum = 0;
    let weightedKasaSum = 0;

    const perOutlet = items.map(r => {
      const cash = +r.amount_cash || 0;
      const cashless = +r.amount_cashless || 0;
      const kasa = cash + cashless;
      const zp = +r.salary_amount || 0;
      const exp = +r.expenses_amount || 0;
      const prof = +r.profit_amount || 0;
      const stockKg = +r.stock_end_kg || 0;
      const sellPrice = +r.sell_price || 0;
      const avgBuy = +r.avg_buy_price || 0;
      const mPct = +r.markup_pct || 0;

      const stockSell = (r.stock_sell_amount !== null && r.stock_sell_amount !== undefined)
        ? (+r.stock_sell_amount || 0)
        : (stockKg * sellPrice);

      if (r.wallets_amount !== null && r.wallets_amount !== undefined && walletsVal === null) {
        walletsVal = +r.wallets_amount;
      }
      if (r.total_assets_amount !== null && r.total_assets_amount !== undefined && totalAssetsVal === null) {
        totalAssetsVal = +r.total_assets_amount;
      }

      totalKasa += kasa;
      totalKasaCash += cash;
      totalKasaCashless += cashless;
      totalZp += zp;
      totalExp += exp;
      totalProfit += prof;
      totalStockSell += stockSell;

      if (kasa > 0 && mPct > 0) {
        weightedMarkupSum += kasa * mPct;
        weightedKasaSum += kasa;
      }

      return {
        name: r.outlet_name,
        isArchive: true,
        markupPct: mPct,
        kasa: kasa,
        kasaCash: cash,
        kasaCashless: cashless,
        zp: zp,
        expenses: exp,
        profit: prof,
        stockSellEnd: stockSell,
        stockEndKg: stockKg,
        soldKg: +r.sold_kg || 0,
        sellPrice: sellPrice,
        avgBuyPrice: avgBuy,
        sourceNote: r.source_note || ""
      };
    });

    let avgMarkupPct = 0;
    if (weightedKasaSum > 0) {
      avgMarkupPct = +(weightedMarkupSum / weightedKasaSum).toFixed(1);
    } else if (perOutlet.length > 0) {
      const validM = perOutlet.filter(x => x.markupPct > 0);
      if (validM.length > 0) {
        avgMarkupPct = +(validM.reduce((s, x) => s + x.markupPct, 0) / validM.length).toFixed(1);
      }
    }

    const finalTotalAssets = totalAssetsVal !== null
      ? totalAssetsVal
      : (walletsVal !== null ? +(totalStockSell + walletsVal).toFixed(2) : null);

    res.push({
      date: dStr,
      isArchive: true,
      markupPct: avgMarkupPct,
      kasa: totalKasa,
      kasaCash: totalKasaCash,
      kasaCashless: totalKasaCashless,
      zp: totalZp,
      expenses: totalExp,
      generalExpenses: 0,
      generalExpDetails: [],
      profit: totalProfit,
      stockSellEnd: totalStockSell,
      walletsEnd: walletsVal,
      walletsBreakdown: [],
      totalAssetsEnd: finalTotalAssets,
      perOutlet: perOutlet
    });
  });

  return res;
}

async function renderDailyReport(includeDrafts) {
  const container = document.getElementById("tabDaily");
  if (!container) return;

  const prevScrollEl = document.getElementById("dailyTableScrollWrap");
  const savedScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;
  const savedScrollLeft = prevScrollEl ? prevScrollEl.scrollLeft : 0;

  if (typeof ensureArchiveDailyLoaded === "function" && !archiveDailyLoaded) {
    container.innerHTML = `<div class="card" style="text-align:center; padding:18px; color:#64748b;">⏳ Завантаження звіту та архівних даних...</div>`;
    await ensureArchiveDailyLoaded(false);
  }

  const isMob = typeof isMobileDevice === "function" ? isMobileDevice() : false;
  const useShortMob = typeof shouldUseShortNamesOnMobile === "function" ? shouldUseShortNamesOnMobile("daily") : isMob;
  // includeDrafts — для віджета «Каси за день»: враховує й непроведені
  const posted = (journal || []).filter(j => j.status === "posted" || (includeDrafts === true && j.status === "draft"));
  const sb = typeof getStartBalanceConfig === "function" ? getStartBalanceConfig() : { startDate: "", outlets: {}, wallets: {}, monthlyExpenses: {} };

  const buyOps = ["Закупівля", "Закупівля (кг)", "Закупівля (грн)"];
  const payOps = ["Аванс під товар", "Оплата постачальнику", "Опл. пост."];
  const moveOps = ["Переміщення", "Переміщення (грн)"];
  const transferOps = ["Передача готівки", "Передача коштів"];
  const withdrawOps = ["Виведення коштів", "Виведення прибутку"];

  const allCats = (typeof fullExpensesCache !== "undefined" && Array.isArray(fullExpensesCache) && fullExpensesCache.length > 0)
    ? fullExpensesCache
    : ((typeof expenseCategories !== "undefined" && Array.isArray(expenseCategories)) ? expenseCategories : []);

  const catModeMap = {};
  allCats.forEach(c => {
    if (c && c.name) catModeMap[c.name.trim()] = getDailyCatMode(c);
  });

  const activeOutletsList = reportOutlets().sort((a, b) => a.id - b.id);
  const activeUsersList = reportUsers().sort((a, b) => a.id - b.id);
  // вимкнена точка бере участь у витратах до кінця місяця її останнього запису
  const lastOutletDay = {};
  journal.forEach(j => {
    if (j.status === "deleted") return;
    [j.outlet_from, j.outlet_to].forEach(n => {
      if (n && (!lastOutletDay[n] || j.op_date > lastOutletDay[n])) lastOutletDay[n] = j.op_date;
    });
  });
  const isWorking = (o, day) => o.is_active || day.slice(0, 7) <= (lastOutletDay[o.name] || "").slice(0, 7);

  const startDateStr = (sb && typeof sb.startDate === "string") ? sb.startDate.trim() : "";
  const startYm = (startDateStr && startDateStr.length >= 7) ? startDateStr.slice(0, 7) : "";

  const monthlyFactByYm = {};
  const onceExpOpsByDate = {};

  posted.forEach(j => {
    if (j.op_type !== "Витрата" || !j.op_date) return;
    if (startDateStr && j.op_date < startDateStr) return;

    const catName = (j.expense_category || "").trim();
    const mode = catModeMap[catName] || "once";
    const amt = +j.amount_cash || 0;
    const trg = (j.outlet_from && activeOutletsList.some(o => o.name === j.outlet_from)) ? j.outlet_from : "Загальні";

    if (mode === "avg3" || mode === "last1") {
      const ym = j.op_date.slice(0, 7);
      const key = `${catName}__${trg}`;
      if (!monthlyFactByYm[ym]) monthlyFactByYm[ym] = {};
      monthlyFactByYm[ym][key] = (monthlyFactByYm[ym][key] || 0) + amt;
    } else {
      if (!onceExpOpsByDate[j.op_date]) onceExpOpsByDate[j.op_date] = [];
      onceExpOpsByDate[j.op_date].push({
        target: trg,
        label: catName || j.comment || "Витрата",
        amount: amt
      });
    }
  });

  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const curYm = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const yestDt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayIso = `${yestDt.getFullYear()}-${pad(yestDt.getMonth() + 1)}-${pad(yestDt.getDate())}`;

  const opDatesList = [];
  const userCash0 = new Set(activeUsersList.map(u => u.display_name));
  posted.forEach(j => {
    if (j.op_date && (!startDateStr || j.op_date >= startDateStr)) {
      opDatesList.push(j.op_date);
      if (buyOps.includes(j.op_type) && userCash0.has(j.responsible)) opDatesList.push(getBuyWalletDate(j, startDateStr));
    }
  });
  opDatesList.sort((a, b) => a.localeCompare(b));

  let rangeStartIso = "";
  if (startDateStr && /^\d{4}-\d{2}-\d{2}$/.test(startDateStr)) {
    rangeStartIso = startDateStr;
  } else if (opDatesList.length > 0) {
    rangeStartIso = opDatesList[0];
  }

  let rangeEndIso = yesterdayIso;
  if (opDatesList.length > 0) {
    const maxOpDate = opDatesList[opDatesList.length - 1];
    if (!rangeEndIso || maxOpDate > rangeEndIso) {
      rangeEndIso = maxOpDate;
    }
  }

  const sortedDatesAsc = [];
  if (rangeStartIso && rangeEndIso && rangeStartIso <= rangeEndIso) {
    let curIso = rangeStartIso;
    let safetyCounter = 0;
    while (curIso && curIso <= rangeEndIso && safetyCounter < 4000) {
      sortedDatesAsc.push(curIso);
      curIso = addDaysIso(curIso, 1);
      safetyCounter++;
    }
  }

  const ttStock = {};
  activeOutletsList.forEach(o => {
    const initTt = (sb.outlets && sb.outlets[o.name]) || { sell: 0, buy: 0 };
    ttStock[o.name] = { sell: +initTt.sell || 0, buy: +initTt.buy || 0 };
  });

  const userCash = {};
  activeUsersList.forEach(u => {
    const initW = (sb.wallets && sb.wallets[u.display_name]) || 0;
    userCash[u.display_name] = +initW || 0;
  });

  const liveRowsData = [];
  lastCalculatedDailyMap = {};

  sortedDatesAsc.forEach(dStr => {
    const dayOps = posted.filter(j => j.op_date === dStr);
    const ym = dStr.slice(0, 7);
    const outletsCount = activeOutletsList.filter(o => isWorking(o, dStr)).length || 1;
    const daysInMonth = getDaysInMonthIso(ym);
    const isClosedMonth = ym < curYm;

    const buyAggByTt = {};
    const moveAggByTt = {};
    const extraMovesByTt = {};
    activeOutletsList.forEach(o => {
      buyAggByTt[o.name] = new Map();
      moveAggByTt[o.name] = new Map();
      extraMovesByTt[o.name] = [];
    });

    dayOps.forEach(j => {
      const op = j.op_type || "";
      const kgVal = +j.weight_kg || 0;

      if ([...buyOps, "Стартовий залишок товару"].includes(op) && j.outlet_to && ttStock[j.outlet_to]) {
        const sVal = +j.amount_sell || 0;
        const bVal = +j.amount_buy || 0;
        ttStock[j.outlet_to].sell += sVal;
        ttStock[j.outlet_to].buy += bVal;

        const ttPrice = typeof getOutletPrice === "function" ? (+getOutletPrice(j.outlet_to, dStr) || 0) : 0;
        let uahPart = 0;
        if (kgVal > 0 && ttPrice > 0) {
          uahPart = Math.max(0, +(sVal - kgVal * ttPrice).toFixed(2));
        } else if (kgVal <= 0) {
          uahPart = sVal;
        }

        const supKey = (op === "Стартовий залишок товару")
          ? "Стартовий залишок"
          : `Закупівля (${j.supplier || "—"})`;

        const aggMap = buyAggByTt[j.outlet_to];
        if (!aggMap.has(supKey)) {
          aggMap.set(supKey, { label: supKey, kg: 0, uahPart: 0, totalSell: 0 });
        }
        const rec = aggMap.get(supKey);
        rec.kg = +(rec.kg + kgVal).toFixed(3);
        rec.uahPart = +(rec.uahPart + uahPart).toFixed(2);
        rec.totalSell = +(rec.totalSell + sVal).toFixed(2);
      }

      if (moveOps.includes(op)) {
        const sFrom = +j.amount_sell || 0;
        const sTo = +j.amount_sell_to || sFrom;
        const bVal = +j.amount_buy || 0;
        const isKgMove = (op === "Переміщення" || kgVal > 0);

        if (j.outlet_from && ttStock[j.outlet_from]) {
          ttStock[j.outlet_from].sell -= sFrom;
          ttStock[j.outlet_from].buy -= bVal;

          const toName = j.outlet_to || "—";
          const mKey = `out__${toName}`;
          const mMap = moveAggByTt[j.outlet_from];
          if (!mMap.has(mKey)) {
            mMap.set(mKey, { dir: "out", partner: toName, kg: 0, uahOnly: 0, totalSell: 0 });
          }
          const rec = mMap.get(mKey);
          if (isKgMove) {
            rec.kg = +(rec.kg + kgVal).toFixed(3);
          } else {
            rec.uahOnly = +(rec.uahOnly + sFrom).toFixed(2);
          }
          rec.totalSell = +(rec.totalSell + sFrom).toFixed(2);
        }

        if (j.outlet_to && ttStock[j.outlet_to]) {
          ttStock[j.outlet_to].sell += sTo;
          ttStock[j.outlet_to].buy += bVal;

          const fromName = j.outlet_from || "—";
          const mKey = `in__${fromName}`;
          const mMap = moveAggByTt[j.outlet_to];
          if (!mMap.has(mKey)) {
            mMap.set(mKey, { dir: "in", partner: fromName, kg: 0, uahOnly: 0, totalSell: 0 });
          }
          const rec = mMap.get(mKey);
          if (isKgMove) {
            rec.kg = +(rec.kg + kgVal).toFixed(3);
          } else {
            rec.uahOnly = +(rec.uahOnly + sTo).toFixed(2);
          }
          rec.totalSell = +(rec.totalSell + sTo).toFixed(2);
        }
      }
    });

    const ttMarkupPct = {};
    activeOutletsList.forEach(o => {
      const st = ttStock[o.name];
      if (st && Math.abs(st.buy) > 0.004 && Math.abs(st.sell) > 0.004 && (st.sell / st.buy) > 0) {
        const coef = st.sell / st.buy;
        ttMarkupPct[o.name] = +((coef - 1) * 100).toFixed(1);
      } else {
        ttMarkupPct[o.name] = 0;
      }
    });

    const perOutlet = {};
    activeOutletsList.forEach(o => {
      perOutlet[o.name] = {
        name: o.name,
        markupPct: ttMarkupPct[o.name],
        kasa: 0,
        kasaCash: 0,
        kasaCashless: 0,
        zp: 0,
        sellerNames: [],
        expenses: 0,
        specDiff: 0,
        writeoffLoss: 0,
        grossRegular: 0,
        profit: 0,
        stockSellEnd: 0,
        stockBuyEnd: 0,
        estKgEnd: 0,
        expDetails: [],
        moveDetails: []
      };
    });

    let generalOnceExpenses = 0;
    const generalExpDetails = [];

    (onceExpOpsByDate[dStr] || []).forEach(e => {
      if (e.target && perOutlet[e.target]) {
        perOutlet[e.target].expenses += e.amount;
        perOutlet[e.target].expDetails.push({ label: e.label, amount: e.amount });
      } else {
        generalOnceExpenses += e.amount;
        generalExpDetails.push({ label: e.label, amount: e.amount });
      }
    });

    const getMonthTotalForCatAndTarget = (targetYm, cleanCatName, trg) => {
      const key = `${cleanCatName}__${trg}`;
      const startVal = (sb.monthlyExpenses && sb.monthlyExpenses[key] !== undefined)
        ? (+sb.monthlyExpenses[key] || 0)
        : 0;

      if (startYm && targetYm < startYm) {
        return startVal;
      }

      return (monthlyFactByYm[targetYm] && monthlyFactByYm[targetYm][key])
        ? (+monthlyFactByYm[targetYm][key] || 0)
        : 0;
    };

    allCats.forEach(cat => {
      const mode = getDailyCatMode(cat);
      if (cat.is_active === false || (mode !== "avg3" && mode !== "last1")) return;

      const cleanCatName = (cat.name || "").trim();
      const genKey = `${cleanCatName}__Загальні`;

      activeOutletsList.forEach(o => {
        if (!isWorking(o, dStr)) return;
        let monthNormTt = 0;
        let monthNormGen = 0;

        if (isClosedMonth) {
          const ttKey = `${cleanCatName}__${o.name}`;
          monthNormTt = (monthlyFactByYm[ym] && monthlyFactByYm[ym][ttKey]) ? (+monthlyFactByYm[ym][ttKey] || 0) : 0;
          monthNormGen = (monthlyFactByYm[ym] && monthlyFactByYm[ym][genKey]) ? (+monthlyFactByYm[ym][genKey] || 0) : 0;
        } else {
          if (mode === "last1") {
            const prev1 = getPrevMonthsList(ym, 1)[0];
            monthNormTt = getMonthTotalForCatAndTarget(prev1, cleanCatName, o.name);
            monthNormGen = getMonthTotalForCatAndTarget(prev1, cleanCatName, "Загальні");
          } else {
            const prev3 = getPrevMonthsList(ym, 3);
            const sumTt = prev3.reduce((acc, pm) => acc + getMonthTotalForCatAndTarget(pm, cleanCatName, o.name), 0);
            const sumGen = prev3.reduce((acc, pm) => acc + getMonthTotalForCatAndTarget(pm, cleanCatName, "Загальні"), 0);
            monthNormTt = sumTt / 3;
            monthNormGen = sumGen / 3;
          }
        }

        const totalMonthForOutlet = monthNormTt + (monthNormGen / outletsCount);
        if (totalMonthForOutlet > 0) {
          const dailyShare = totalMonthForOutlet / daysInMonth;
          perOutlet[o.name].expenses += dailyShare;
          const modeLabel = isClosedMonth ? "факт міс." : "розрахункові";
          perOutlet[o.name].expDetails.push({
            label: `${cleanCatName} (${modeLabel})`,
            amount: dailyShare
          });
        }
      });
    });

    const shiftsMap = new Map();

    dayOps.forEach(j => {
      const op = j.op_type || "";
      const ttFrom = j.outlet_from || "";
      const kgStr = formatDailyKgStr(j.weight_kg);

      if (op === "Каса" || op === "Каса б/г") {
        const cAmt = +j.amount_cash || 0;
        const clAmt = +j.amount_cashless || 0;
        const rev = cAmt + clAmt;
        if (ttFrom && perOutlet[ttFrom]) {
          perOutlet[ttFrom].kasa += rev;
          perOutlet[ttFrom].kasaCash += cAmt;
          perOutlet[ttFrom].kasaCashless += clAmt;
        }
        if (ttFrom && ttStock[ttFrom]) {
          const stockSell = j._stockSell ?? rev;
          ttStock[ttFrom].sell -= stockSell;
          ttStock[ttFrom].buy -= (+j.amount_buy || 0);
          if (perOutlet[ttFrom]) perOutlet[ttFrom].grossRegular += stockSell - (+j.amount_buy || 0);
        }
        if (j.seller && ttFrom) {
          const sKey = `${ttFrom}__${j.seller}`;
          if (!shiftsMap.has(sKey)) {
            shiftsMap.set(sKey, { tt: ttFrom, seller: j.seller, rev: 0, storedZp: 0 });
          }
          const sh = shiftsMap.get(sKey);
          sh.rev += rev;
          sh.storedZp += (+j.salary_accrued || 0);
        }
      } else if (op === "Спецціна") {
        const cashGot = (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        const retailVal = +j.amount_sell || 0;
        const buyVal = +j.amount_buy || 0;

        if (ttFrom && perOutlet[ttFrom]) {
          perOutlet[ttFrom].specDiff += (cashGot - buyVal);
          const spDesc = kgStr
            ? `−${kgStr} кг (${formatDailyInt(cashGot)} / база ${formatDailyInt(retailVal)} грн)`
            : `${formatDailyInt(cashGot)} грн (база ${formatDailyInt(retailVal)} грн)`;
          extraMovesByTt[ttFrom].push({
            label: "Спецціна",
            amountStr: spDesc
          });
        }
        if (ttFrom && ttStock[ttFrom]) {
          ttStock[ttFrom].sell -= retailVal;
          ttStock[ttFrom].buy -= buyVal;
        }
      } else if (op === "Списання" || op === "Списання (грн)" || op === "Взяв додому") {
        const retailVal = +j.amount_sell || 0;
        const buyVal = +j.amount_buy || 0;
        if (ttFrom && perOutlet[ttFrom]) {
          perOutlet[ttFrom].writeoffLoss += buyVal;
          const woDesc = kgStr
            ? `−${kgStr} кг (−${formatDailyInt(retailVal)} грн)`
            : `−${formatDailyInt(retailVal)} грн`;
          extraMovesByTt[ttFrom].push({
            label: op,
            amountStr: woDesc
          });
        }
        if (ttFrom && ttStock[ttFrom]) {
          ttStock[ttFrom].sell -= retailVal;
          ttStock[ttFrom].buy -= buyVal;
        }
      }
    });

    activeOutletsList.forEach(o => {
      const list = [];

      buyAggByTt[o.name].forEach(bRec => {
        const kgTxt = formatDailyKgStr(bRec.kg);
        const hasKg = bRec.kg > 0.0005;
        const hasUah = Math.round(bRec.uahPart) > 0;
        let amountStr = "";
        if (hasKg && hasUah) {
          amountStr = `${kgTxt} кг || ${formatDailyInt(bRec.uahPart)} грн (${formatDailyInt(bRec.totalSell)} грн)`;
        } else if (hasKg) {
          amountStr = `${kgTxt} кг (${formatDailyInt(bRec.totalSell)} грн)`;
        } else {
          amountStr = `${formatDailyInt(bRec.totalSell)} грн`;
        }
        list.push({ label: bRec.label, amountStr });
      });

      moveAggByTt[o.name].forEach(mRec => {
        const sign = mRec.dir === "out" ? "−" : "+";
        const lbl = mRec.dir === "out"
          ? `Переміщення → ${mRec.partner}`
          : `Переміщення ← ${mRec.partner}`;
        const kgTxt = formatDailyKgStr(mRec.kg);
        const hasKg = mRec.kg > 0.0005;
        const hasUah = Math.round(mRec.uahOnly) > 0;
        let amountStr = "";
        if (hasKg && hasUah) {
          amountStr = `${sign}${kgTxt} кг || ${sign}${formatDailyInt(mRec.uahOnly)} грн (${sign}${formatDailyInt(mRec.totalSell)} грн)`;
        } else if (hasKg) {
          amountStr = `${sign}${kgTxt} кг (${sign}${formatDailyInt(mRec.totalSell)} грн)`;
        } else {
          amountStr = `${sign}${formatDailyInt(mRec.totalSell)} грн`;
        }
        list.push({ label: lbl, amountStr });
      });

      extraMovesByTt[o.name].forEach(ex => list.push(ex));
      perOutlet[o.name].moveDetails = list;
    });

    shiftsMap.forEach(sh => {
      if (!perOutlet[sh.tt]) return;
      // рахуємо за тарифом, так само як звіт «ЗП»
      let zpVal = sh.storedZp;
      if (typeof allSellers !== "undefined" && typeof getSellerRateOnDate === "function" && typeof calcShiftSalaryFromRate === "function") {
        const sObj = allSellers.find(s => s.name === sh.seller);
        if (sObj) {
          const rObj = getSellerRateOnDate(sObj.id, dStr);
          zpVal = calcShiftSalaryFromRate(rObj, sh.rev);
        }
      }
      perOutlet[sh.tt].zp += zpVal;
      if (sh.seller && !perOutlet[sh.tt].sellerNames.includes(sh.seller)) {
        perOutlet[sh.tt].sellerNames.push(sh.seller);
      }
    });

    dayOps.forEach(j => {
      const op = j.op_type || "";
      const p = j.responsible || "";
      if (p && userCash.hasOwnProperty(p)) {
        if (["Каса", "Каса б/г", "Повернення боргу", "Стартовий залишок грошей"].includes(op)) {
          userCash[p] += (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        }
        if (op === "Спецціна") {
          userCash[p] += (+j.amount_cash || 0) + (+j.amount_cashless || 0);
        }
        if (["Витрата", "Виплата ЗП", ...withdrawOps, ...payOps].includes(op)) {
          userCash[p] -= (+j.amount_cash || 0);
        }
        if (transferOps.includes(op)) {
          userCash[p] -= (+j.amount_cash || 0);
        }
      }
      if (transferOps.includes(op) && j.outlet_to && userCash.hasOwnProperty(j.outlet_to)) {
        userCash[j.outlet_to] += (+j.amount_cash || 0);
      }
    });

    // гроші за товар списуються з гаманця в день оплати
    posted.forEach(j => {
      if (!buyOps.includes(j.op_type) || !userCash.hasOwnProperty(j.responsible || "")) return;
      if (getBuyWalletDate(j, startDateStr) === dStr) userCash[j.responsible] -= (+j.amount_buy || 0);
    });

    let totalKasa = 0;
    let totalKasaCash = 0;
    let totalKasaCashless = 0;
    let totalZp = 0;
    let totalExp = generalOnceExpenses;
    let totalProfit = 0;
    let totalStockSell = 0;
    let totalStockBuy = 0;

    activeOutletsList.forEach(o => {
      const item = perOutlet[o.name];
      const grossRegular = item.grossRegular;

      item.profit = grossRegular + item.specDiff - item.zp - item.expenses - item.writeoffLoss;
      item.stockSellEnd = ttStock[o.name].sell;
      item.stockBuyEnd = ttStock[o.name].buy;
      const dayPrice = typeof getOutletPrice === "function" ? (+getOutletPrice(o.name, dStr) || 0) : 0;
      item.estKgEnd = dayPrice > 0 ? +(item.stockSellEnd / dayPrice).toFixed(1) : 0;

      totalKasa += item.kasa;
      totalKasaCash += item.kasaCash;
      totalKasaCashless += item.kasaCashless;
      totalZp += item.zp;
      totalExp += item.expenses;
      totalProfit += item.profit;

      totalStockSell += ttStock[o.name].sell;
      totalStockBuy += ttStock[o.name].buy;
    });

    totalProfit -= generalOnceExpenses;

    const avgMarkupPct = Math.abs(totalStockBuy) > 0.004 && Math.abs(totalStockSell) > 0.004 && (totalStockSell / totalStockBuy) > 0
      ? +(((totalStockSell / totalStockBuy) - 1) * 100).toFixed(1)
      : 0;

    let totalWalletsEnd = 0;
    const walletsBreakdown = [];
    activeUsersList.forEach(u => {
      const val = +userCash[u.display_name] || 0;
      totalWalletsEnd += val;
      if (u.is_active || Math.abs(val) > 0.004) walletsBreakdown.push({ name: udName(u.display_name, "user"), amount: val });
    });

    const fc = getFreeCashParts(dStr, startDateStr, activeOutletsList);
    const freeCash = totalWalletsEnd + fc.outletCash - fc.salaryDebt - fc.supplierDebt;

    liveRowsData.push({
      date: dStr,
      isArchive: false,
      markupPct: avgMarkupPct,
      kasa: totalKasa,
      kasaCash: totalKasaCash,
      kasaCashless: totalKasaCashless,
      zp: totalZp,
      expenses: totalExp,
      generalExpenses: generalOnceExpenses,
      generalExpDetails: generalExpDetails,
      profit: totalProfit,
      stockSellEnd: totalStockSell,
      walletsEnd: freeCash,
      cashParts: { holders: totalWalletsEnd, ...fc },
      walletsBreakdown: walletsBreakdown,
      totalAssetsEnd: totalStockSell + freeCash,
      perOutlet: activeOutletsList.map(o => perOutlet[o.name]).filter((p, i) =>
        isWorking(activeOutletsList[i], dStr) || Math.abs(p.stockSellEnd) > 0.5 || p.kasa || p.expenses || p.writeoffLoss || p.specDiff)
    });
  });

  const archiveRowsData = typeof archiveDailyCache !== "undefined" && Array.isArray(archiveDailyCache)
    ? buildArchiveDayRows(archiveDailyCache, activeOutletsList, startDateStr)
    : [];

  const liveDatesSet = new Set(liveRowsData.map(x => x.date));
  const combinedAsc = [
    ...archiveRowsData.filter(a => !liveDatesSet.has(a.date)),
    ...liveRowsData
  ].sort((a, b) => a.date.localeCompare(b.date));

  combinedAsc.forEach(rec => {
    lastCalculatedDailyMap[rec.date] = rec;
  });

  let filteredDays = combinedAsc.filter(d => {
    if (dailyViewState.dateFrom && d.date < dailyViewState.dateFrom) return false;
    if (dailyViewState.dateTo && d.date > dailyViewState.dateTo) return false;
    return true;
  });

  if (dailyViewState.sortOrder === "desc") {
    filteredDays = filteredDays.slice().reverse();
  }

  let periodKasa = 0, periodZp = 0, periodExp = 0, periodProfit = 0;
  filteredDays.forEach(d => {
    periodKasa += d.kasa;
    periodZp += d.zp;
    periodExp += d.expenses;
    periodProfit += d.profit;
  });

  const activeNumDefs = getOrderedDailyActiveCols();
  const totalColsCount = 1 + activeNumDefs.length;

  const allExpanded = filteredDays.length > 0 && filteredDays.every(d => !!dailyViewState.expandedDates[d.date]);
  const expandAllIcon = allExpanded ? "⊟" : "⊞";
  const expandAllTitle = allExpanded ? "Згорнути всі дні" : "Розгорнути всі дні";

  const sortIcon = dailyViewState.sortOrder === "desc" ? "↓" : "↑";
  const sortTitle = dailyViewState.sortOrder === "desc" ? "Спочатку нові (натисніть для зміни)" : "Спочатку старі (натисніть для зміни)";
  const hasDateFilter = !!(dailyViewState.dateFrom || dailyViewState.dateTo);

  const cellBorder = "border:1px solid #000;";
  const thPad = isMob ? "padding:6px 5px;" : "padding:6px 7px;";
  const tdPad = isMob ? "padding:5px 5px;" : "padding:5px 7px;";

  const stickyLeftTh = isMob ? "left:0; z-index:20;" : "";
  const stickyLeftTd = isMob ? "position:sticky; left:0; z-index:6;" : "";
  const stickyLeftFoot = isMob ? "left:0; z-index:15;" : "";

  const thStyle = `position:sticky; top:0; z-index:10; text-align:center; ${thPad} ${cellBorder} background:#f1f5f9; font-weight:600;`;
  const thDateStyle = `position:sticky; top:0; ${stickyLeftTh} z-index:${isMob ? 20 : 10}; text-align:center; ${thPad} ${cellBorder} background:#f1f5f9; font-weight:600;`;
  const tdBase = `${tdPad} ${cellBorder} white-space:nowrap;`;
  const tdNum = `${tdBase} text-align:right;`;

  const wProfile = getDailyColWidthsForDevice(isMob);
  const dateColW = wProfile.date || (isMob ? 124 : 138);
  let tableTotalW = dateColW;
  const colTagsHtml = activeNumDefs.map(c => {
    const cw = wProfile[c.key] || (isMob ? 88 : 108);
    tableTotalW += cw;
    return `<col style="width:${cw}px;">`;
  }).join("");

  const colGroupHtml = `
    <colgroup>
      <col style="width:${dateColW}px;">
      ${colTagsHtml}
    </colgroup>`;

  const getCellValForDay = (day, key) => {
    if (key === "markup") return formatDailyPct(day.markupPct);
    if (key === "kasa") return formatDailyInt(day.kasa);
    if (key === "zp") return formatDailyInt(day.zp);
    if (key === "expenses") return formatDailyInt(day.expenses);
    if (key === "profit") return formatDailyInt(day.profit);
    if (key === "stock") return formatDailyInt(day.stockSellEnd);
    if (key === "wallets") return day.walletsEnd === null ? "—" : formatDailyInt(day.walletsEnd);
    if (key === "totalAssets") return day.totalAssetsEnd === null ? "—" : formatDailyInt(day.totalAssetsEnd);
    return "";
  };

  const getCellValForTt = (tt, key) => {
    if (key === "markup") return formatDailyPct(tt.markupPct);
    if (key === "kasa") return formatDailyInt(tt.kasa);
    if (key === "zp") return formatDailyInt(tt.zp);
    if (key === "expenses") return formatDailyInt(tt.expenses);
    if (key === "profit") return formatDailyInt(tt.profit);
    if (key === "stock") return formatDailyInt(tt.stockSellEnd);
    return "—";
  };

  let tbodyHtml = "";
  let tfootHtml = "";

  if (filteredDays.length === 0) {
    tbodyHtml = `<tr><td colspan="${totalColsCount}" style="${tdBase} text-align:center; color:#64748b; padding:14px;">Немає операцій за обраний період</td></tr>`;
  } else {
    filteredDays.forEach(day => {
      const isExp = !!dailyViewState.expandedDates[day.date];
      const isArch = !!day.isArchive;
      const arrow = isExp ? "▴" : "▾";
      const hasGenExpRow = isExp && day.generalExpenses > 0;
      const rowSpanCount = isExp ? (1 + day.perOutlet.length + (hasGenExpRow ? 1 : 0)) : 1;

      const rowCls = `daily-summary-row${isArch ? " daily-archive-row" : ""}${isExp ? " is-expanded" : ""}`;
      const clickCls = isExp ? " daily-cell-clickable" : "";

      const mainCells = activeNumDefs.map(c => {
        const safeColTitle = c.label.replace(/'/g, "\\'");
        const clickAttr = `onclick="handleDailySummaryCellClick(event, '${day.date}', '${c.key}', '${safeColTitle}')"`;
        const hintTitle = isExp ? `title="Натисніть для картки дня по мережі"` : `title="Натисніть, щоб розгорнути день"`;

        if (c.key === "wallets" || c.key === "totalAssets") {
          const spanCls = isExp ? " daily-span-cell" : "";
          const valRaw = c.key === "wallets" ? day.walletsEnd : day.totalAssetsEnd;
          const emptyStyle = valRaw === null ? "text-align:center; color:#94a3b8;" : "";
          const negStyle = (valRaw !== null && Math.round(valRaw) < 0) ? "color:#dc2626;" : "";
          return `<td rowspan="${rowSpanCount}" class="${spanCls}${clickCls}" style="${tdNum} ${emptyStyle} ${negStyle} vertical-align:middle;" ${clickAttr} ${hintTitle}>${getCellValForDay(day, c.key)}</td>`;
        }
        if (c.key === "stock") {
          const sColor = Math.round(day.stockSellEnd) < 0 ? "color:#dc2626;" : "";
          return `<td class="${clickCls}" style="${tdNum} ${sColor}" ${clickAttr} ${hintTitle}>${getCellValForDay(day, c.key)}</td>`;
        }
        if (c.key === "profit") {
          const pColor = isArch
            ? (Math.round(day.profit) < 0 ? "#b91c1c" : "#475569")
            : (Math.round(day.profit) < 0 ? "#dc2626" : (Math.round(day.profit) > 0 ? "#16a34a" : "#0f172a"));
          return `<td class="${clickCls}" style="${tdNum} color:${pColor};" ${clickAttr} ${hintTitle}>${getCellValForDay(day, c.key)}</td>`;
        }
        return `<td class="${clickCls}" style="${tdNum}" ${clickAttr} ${hintTitle}>${getCellValForDay(day, c.key)}</td>`;
      }).join("");

      const dateHint = isExp ? "Натисніть на дату, щоб згорнути день" : "Натисніть, щоб розгорнути день";
      const dateColor = isArch ? "#475569" : "#1d4ed8";

      tbodyHtml += `
        <tr class="${rowCls}">
          <td class="daily-date-cell" style="${tdBase} ${stickyLeftTd} cursor:pointer; color:${dateColor};" onclick="toggleDailyExpand('${day.date}')" title="${dateHint}">${arrow} ${fmtDate(day.date)}</td>
          ${mainCells}
        </tr>`;

      if (isExp) {
        day.perOutlet.forEach(tt => {
          const ttInfo = typeof getJoEntityInfo === "function" ? getJoEntityInfo(tt.name, "tt", useShortMob) : { text: tt.name, color: "" };
          const ttBg = (!isArch && ttInfo.color) ? `background:${ttInfo.color};` : "background:#f8fafc;";
          const safeTt = tt.name.replace(/'/g, "\\'");
          const subRowCls = isArch ? "daily-archive-subrow" : "";
          const ttRowClick = `onclick="openDailyCellDetails('${day.date}', '${safeTt}', 'summary', '${safeTt}')"`;
          const ttRowTitle = `title="Натисніть для картки точки: ${tt.name}"`;

          const ttCells = activeNumDefs
            .filter(c => c.key !== "wallets" && c.key !== "totalAssets")
            .map(c => {
              if (c.key === "stock") {
                const ttStockColor = Math.round(tt.stockSellEnd) < 0 ? "color:#dc2626;" : "";
                return `<td class="daily-cell-clickable" style="${tdNum} background:#f8fafc; ${ttStockColor}" ${ttRowClick} ${ttRowTitle}>${getCellValForTt(tt, c.key)}</td>`;
              }
              if (c.key === "profit") {
                const ttProfColor = isArch
                  ? (Math.round(tt.profit) < 0 ? "#b91c1c" : "#64748b")
                  : (Math.round(tt.profit) < 0 ? "#dc2626" : (Math.round(tt.profit) > 0 ? "#16a34a" : "#0f172a"));
                return `<td class="daily-cell-clickable" style="${tdNum} background:#f8fafc; color:${ttProfColor};" ${ttRowClick} ${ttRowTitle}>${getCellValForTt(tt, c.key)}</td>`;
              }
              return `<td class="daily-cell-clickable" style="${tdNum} background:#f8fafc;" ${ttRowClick} ${ttRowTitle}>${getCellValForTt(tt, c.key)}</td>`;
            }).join("");

          tbodyHtml += `
            <tr class="${subRowCls}" style="background:#f8fafc;">
              <td class="daily-cell-clickable" style="${tdBase} ${stickyLeftTd} ${ttBg} padding-left:${isMob ? 12 : 18}px; font-weight:500;" ${ttRowClick} ${ttRowTitle}>${ttInfo.text}</td>
              ${ttCells}
            </tr>`;
        });

        if (hasGenExpRow) {
          const genRowClick = `onclick="openDailyCellDetails('${day.date}', '', 'summary', 'Уся мережа')"`;
          const genCells = activeNumDefs
            .filter(c => c.key !== "wallets" && c.key !== "totalAssets")
            .map(c => {
              if (c.key === "expenses") {
                return `<td class="daily-cell-clickable" style="${tdNum} background:#fef2f2; color:#dc2626;" ${genRowClick}>${formatDailyInt(day.generalExpenses)}</td>`;
              }
              if (c.key === "profit") {
                return `<td class="daily-cell-clickable" style="${tdNum} background:#fef2f2; color:#dc2626;" ${genRowClick}>${formatDailyInt(-day.generalExpenses)}</td>`;
              }
              return `<td class="daily-cell-clickable" style="${tdNum} background:#fef2f2; color:#94a3b8;" ${genRowClick}>—</td>`;
            }).join("");

          tbodyHtml += `
            <tr style="background:#fef2f2;">
              <td class="daily-cell-clickable" style="${tdBase} ${stickyLeftTd} background:#fef2f2; padding-left:${isMob ? 12 : 18}px; color:#991b1b;" ${genRowClick}>Загальні</td>
              ${genCells}
            </tr>`;
        }
      }
    });

    const stickFoot = "position:sticky; bottom:0; z-index:9; background:#f1f5f9; font-weight:700;";
    const totalCells = activeNumDefs.map(c => {
      if (c.key === "kasa") return `<td style="${tdNum} ${stickFoot}">${formatDailyInt(periodKasa)}</td>`;
      if (c.key === "zp") return `<td style="${tdNum} ${stickFoot}">${formatDailyInt(periodZp)}</td>`;
      if (c.key === "expenses") return `<td style="${tdNum} ${stickFoot}">${formatDailyInt(periodExp)}</td>`;
      if (c.key === "profit") {
        const pColor = Math.round(periodProfit) < 0 ? "#dc2626" : (Math.round(periodProfit) > 0 ? "#16a34a" : "#0f172a");
        return `<td style="${tdNum} ${stickFoot} color:${pColor};">${formatDailyInt(periodProfit)}</td>`;
      }
      return `<td style="${tdNum} ${stickFoot}">—</td>`;
    }).join("");

    tfootHtml = `
      <tfoot>
        <tr>
          <td style="${tdBase} ${stickFoot} ${stickyLeftFoot} z-index:${isMob ? 15 : 9};">Разом:</td>
          ${totalCells}
        </tr>
      </tfoot>`;
  }

  const outerAlign = isMob ? "" : "display:flex; flex-direction:column; align-items:center;";
  const controlsStyle = isMob
    ? "margin-bottom:10px; display:flex; gap:6px; align-items:center; flex-wrap:wrap; width:100%;"
    : "margin-bottom:10px; display:flex; gap:6px; align-items:center; flex-wrap:wrap; justify-content:center;";

  const wrapStyle = isMob
    ? "overflow:auto; max-height:calc(100vh - 200px); border:1px solid #000; border-radius:8px; width:100%;"
    : "display:inline-block; max-width:none; overflow-x:hidden; overflow-y:auto; max-height:calc(100vh - 200px); border:1px solid #000; border-radius:8px;";

  const tableStyle = isMob
    ? `width:${tableTotalW}px; min-width:${tableTotalW}px; margin:0; border-collapse:collapse; table-layout:fixed;`
    : `width:${tableTotalW}px !important; table-layout:fixed !important; margin:0; border-collapse:collapse;`;

  container.innerHTML = `
    <div style="${outerAlign}">
      <div style="${controlsStyle}">
        <div style="display:flex; align-items:center; gap:4px;">
          <span style="font-size:13px; color:#475569;">З</span>
          <input type="date" value="${dailyViewState.dateFrom}" onchange="handleSafeDateFilterInput(this, v => { dailyViewState.dateFrom = v; }, renderDailyReport)" style="padding:5px 7px; border-radius:6px; border:1px solid #cbd5e1; height:30px;">
        </div>
        <div style="display:flex; align-items:center; gap:4px;">
          <span style="font-size:13px; color:#475569;">По</span>
          <input type="date" value="${dailyViewState.dateTo}" onchange="handleSafeDateFilterInput(this, v => { dailyViewState.dateTo = v; }, renderDailyReport)" style="padding:5px 7px; border-radius:6px; border:1px solid #cbd5e1; height:30px;">
        </div>
        ${hasDateFilter ? `<button type="button" class="btn btn-gray jo-icon-btn" title="Скинути дати" onclick="resetDailyDateFilter()">✕</button>` : ""}
        <button type="button" class="btn btn-gray jo-icon-btn" title="${sortTitle}" onclick="toggleDailySortOrder()">${sortIcon}</button>
        <button type="button" class="btn btn-gray jo-icon-btn" title="${expandAllTitle}" onclick="toggleAllDailyExpand(${!allExpanded})">${expandAllIcon}</button>
        <button type="button" class="btn btn-gray jo-icon-btn" title="Налаштування звіту «По днях»" onclick="openDailySettingsModal()">⚙</button>
      </div>
      <div id="dailyTableScrollWrap" class="daily-scroll-wrap" style="${wrapStyle}">
        <table style="${tableStyle}">
          ${colGroupHtml}
          <thead>
            <tr>
              <th style="${thDateStyle}">Дата</th>
              ${activeNumDefs.map(c => `<th style="${thStyle}">${c.title}</th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${tbodyHtml}
          </tbody>
          ${tfootHtml}
        </table>
      </div>
    </div>`;

  const newScrollEl = document.getElementById("dailyTableScrollWrap");
  if (newScrollEl) {
    newScrollEl.scrollTop = savedScrollTop;
    newScrollEl.scrollLeft = savedScrollLeft;
  }
}
