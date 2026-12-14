const SUPABASE_URL = "https://" + "ankebhtycohxatxtcsgm" + ".supabase.co";
const SUPABASE_KEY = "sb_publishable_SfCCI_o55Uz4d6Qmfth6mA_JUgw2Ba6";

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let curUser = null, outlets = [], allOutlets = [], outletPrices = [], sellers = [], allSellers = [], suppliers = [], users = [], allUsers = [], rates = [], journal = [];

function fmtDate(d) {
  if (!d) return "—";
  const p = d.split("-");
  return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : d;
}

async function loadAll() {
  const [r1, r2, r3, r4, r5, r6, r7, r8] = await Promise.all([
    db.from("outlets").select("*").order("id"),
    db.from("outlet_prices").select("*").order("effective_date", { ascending: false }).order("id", { ascending: false }),
    db.from("sellers").select("*").order("id"),
    db.from("suppliers").select("*").eq("is_active", true).order("id"),
    db.from("users").select("*").order("id"),
    db.from("salary_rates").select("*").order("effective_date", { ascending: false }).order("id", { ascending: false }),
    db.from("journal").select("*").order("op_date", { ascending: false }).order("id", { ascending: false }),
    db.from("expense_categories").select("*").order("id")
  ]);
  allOutlets = r1.data || [];
  outlets = allOutlets.filter(o => o.is_active);
  outletPrices = r2.data || [];
  allSellers = r3.data || [];
  sellers = allSellers.filter(s => s.is_active);
  suppliers = r4.data || [];
  allUsers = r5.data || [];
  users = allUsers.filter(u => u.is_active);
  rates = r6.data || [];
  journal = r7.data || [];
  if (typeof fullExpensesCache !== "undefined") {
    fullExpensesCache = r8.data || [];
    expenseCategories = fullExpensesCache
      .filter(c => c.is_active !== false)
      .sort((a, b) => (a.group_name || "Інші витрати").localeCompare(b.group_name || "Інші витрати", "uk") || a.name.localeCompare(b.name, "uk"));
  }
  renderDashboard(); renderJournal(); renderCalc(); renderSettings();
  if (typeof updateExpensesAlertBadges === "function") updateExpensesAlertBadges();
}

function getOutletPrice(ttName, onDate) {
  const tt = allOutlets.find(o => o.name === ttName);
  if (!tt) return 0;
  const d = onDate || new Date().toISOString().slice(0, 10);
  const found = outletPrices.find(p => p.outlet_id === tt.id && p.effective_date <= d);
  return found ? +found.price : (+tt.base_price || 0);
}

function getCoef(ttName) {
  const posted = journal.filter(j => j.status === "posted");
  let s = 0, b = 0;
  posted.forEach(j => {
    if (j.outlet_to === ttName && ["Закупівля", "Стартовий залишок товару"].includes(j.op_type)) { s += +j.amount_sell; b += +j.amount_buy; }
    if (j.outlet_to === ttName && j.op_type === "Переміщення") { s += (+j.amount_sell_to || +j.amount_sell); b += +j.amount_buy; }
  });
  return b > 0 ? (s / b) : 1.4;
}
