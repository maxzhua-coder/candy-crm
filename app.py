import streamlit as st
from supabase import create_client, Client
import pandas as pd
from datetime import date, timedelta

# Налаштування сторінки
st.set_page_config(page_title="Облік ТТ", page_icon="🍬", layout="wide")

# Підключення до Supabase
@st.cache_resource
def init_supabase() -> Client:
    url = st.secrets["SUPABASE_URL"]
    key = st.secrets["SUPABASE_KEY"]
    return create_client(url, key)

try:
    supabase = init_supabase()
except Exception as e:
    st.error("Помилка підключення до бази даних. Перевірте налаштування Secrets.")
    st.stop()

# Завантаження довідників
def load_dict(table_name, only_active=True):
    query = supabase.table(table_name).select("*")
    if only_active and table_name != "salary_rates" and table_name != "fixed_expenses":
        query = query.eq("is_active", True)
    res = query.order("id").execute()
    return res.data

# Авторизація
if "user" not in st.session_state:
    st.session_state.user = None

if st.session_state.user is None:
    col1, col2, col3 = st.columns([1, 1.5, 1])
    with col2:
        st.title("🍬 Вхід у систему обліку")
        with st.form("login_form"):
            username = st.text_input("Логін")
            password = st.text_input("Пароль", type="password")
            submitted = st.form_submit_button("Увійти", use_container_width=True)
            if submitted:
                res = supabase.table("users").select("*").eq("username", username).eq("password", password).eq("is_active", True).execute()
                if res.data:
                    st.session_state.user = res.data[0]
                    st.rerun()
                else:
                    st.error("Невірний логін або пароль")
    st.stop()

user = st.session_state.user
is_admin = (user["role"] == "admin")

# Завантажуємо активні сутності
outlets = load_dict("outlets")
sellers = load_dict("sellers")
suppliers = load_dict("suppliers")
categories = load_dict("expense_categories")
users_list = load_dict("users")
partners = [u["display_name"] for u in users_list]

# Завантажуємо журнал операцій
journal_res = supabase.table("journal").select("*").order("op_date", desc=True).order("id", desc=True).execute()
df_journal = pd.DataFrame(journal_res.data) if journal_res.data else pd.DataFrame()

# Бокове меню
with st.sidebar:
    st.title(f"👤 {user['display_name']}")
    st.caption("Роль: Адміністратор" if is_admin else "Роль: Партнер (Чернетки та Звіти)")
    
    drafts_count = len(df_journal[df_journal["status"] == "draft"]) if not df_journal.empty else 0
    if drafts_count > 0:
        st.warning(f"🟡 На перевірці: {drafts_count}")
        
    menu_options = ["📊 Головна", "➕ Внести операцію", "📒 Журнал операцій (ЖО)", "💰 Розрахунки (Борги та ЗП)"]
    if is_admin:
        menu_options.append("⚙️ Налаштування")
        
    page = st.radio("Меню", menu_options)
    
    st.divider()
    if st.button("Вийти з акаунту", use_container_width=True):
        st.session_state.user = None
        st.rerun()

# Фільтр проведених операцій для розрахунків
df_posted = df_journal[df_journal["status"] == "posted"].copy() if not df_journal.empty else pd.DataFrame()

# ==================== 1. ГОЛОВНА ====================
if page == "📊 Головна":
    st.header("📊 Пульт керування бізнесом")
    
    # Розрахунок гаманців партнерів
    st.subheader("💵 Готівка на руках (Гаманці)")
    cols_cash = st.columns(len(partners) + 1 if len(partners) > 1 else 1)
    total_cash = 0.0
    
    for idx, p_name in enumerate(partners):
        p_cash = 0.0
        if not df_posted.empty:
            # Прихід грошей партнеру
            in_cash = df_posted[
                (df_posted["responsible"] == p_name) & 
                (df_posted["op_type"].isin(["Каса", "Спецціна", "Повернення боргу", "Стартовий залишок грошей"]))
            ][["amount_cash", "amount_cashless"]].sum().sum()
            
            in_transfer = df_posted[
                (df_posted["outlet_to"] == p_name) & (df_posted["op_type"] == "Передача готівки")
            ]["amount_cash"].sum()
            
            # Витрати грошей партнером
            out_cash = df_posted[
                (df_posted["responsible"] == p_name) & 
                (df_posted["op_type"].isin(["Витрата", "Виплата ЗП", "Виведення прибутку", "Аванс під товар", "Оплата постачальнику"]))
            ]["amount_cash"].sum()
            
            out_buy = df_posted[
                (df_posted["responsible"] == p_name) & 
                (df_posted["op_type"] == "Закупівля") & 
                (df_posted["payment_status"] == "paid")
            ]["amount_buy"].sum()
            
            out_transfer = df_posted[
                (df_posted["outlet_from"] == p_name) & (df_posted["op_type"] == "Передача готівки")
            ]["amount_cash"].sum()
            
            p_cash = float(in_cash + in_transfer - out_cash - out_buy - out_transfer)
            
        total_cash += p_cash
        if len(partners) > 1:
            cols_cash[idx].metric(f"Гаманець: {p_name}", f"{p_cash:,.2f} грн")
            
    cols_cash[-1].metric("ЗАГАЛЬНИЙ КЕШ БІЗНЕСУ", f"{total_cash:,.2f} грн")
    
    st.divider()
    st.subheader("🏪 Залишки товару по торгових точках")
    
    if outlets:
        cols_tt = st.columns(len(outlets))
        for idx, tt in enumerate(outlets):
            tt_name = tt["name"]
            sell_bal = 0.0
            buy_bal = 0.0
            
            if not df_posted.empty:
                # Надходження товару
                plus_ops = df_posted[
                    ((df_posted["outlet_to"] == tt_name) & (df_posted["op_type"].isin(["Закупівля", "Стартовий залишок товару"]))) |
                    ((df_posted["outlet_to"] == tt_name) & (df_posted["op_type"] == "Переміщення"))
                ]
                sell_plus = plus_ops["amount_sell"].sum()
                buy_plus = plus_ops["amount_buy"].sum()
                
                # Вибуття товару (в продажних цінах)
                minus_ops = df_posted[
                    (df_posted["outlet_from"] == tt_name) & 
                    (df_posted["op_type"].isin(["Каса", "Переміщення", "Спецціна", "Списання", "Взяв додому"]))
                ]
                # Для каси списуємо cash + cashless, для інших - amount_sell
                sell_minus_kasa = df_posted[(df_posted["outlet_from"] == tt_name) & (df_posted["op_type"] == "Каса")][["amount_cash", "amount_cashless"]].sum().sum()
                sell_minus_other = df_posted[(df_posted["outlet_from"] == tt_name) & (df_posted["op_type"].isin(["Переміщення", "Спецціна", "Списання", "Взяв додому"]))]["amount_sell"].sum()
                
                buy_minus = minus_ops["amount_buy"].sum()
                
                sell_bal = float(sell_plus - sell_minus_kasa - sell_minus_other)
                buy_bal = float(buy_plus - buy_minus)
                
            markup = ((sell_bal / buy_bal - 1) * 100) if buy_bal > 0 else 0.0
            
            with cols_tt[idx]:
                st.info(f"**{tt_name}** (Ціна: {tt['base_price']} грн)")
                st.metric("Залишок (продаж)", f"{sell_bal:,.0f} грн")
                st.caption(f"У закупівлі: {buy_bal:,.0f} грн | Націнка: {markup:.1f}%")

# ==================== 2. ВНЕСТИ ОПЕРАЦІЮ ====================
elif page == "➕ Внести операцію":
    st.header("➕ Внесення операції")
    
    op_choice = st.radio(
        "Оберіть дію:",
        ["💰 Каса дня", "📦 Закупівля", "🔄 Переміщення", "💸 Витрати / Виплата ЗП", "⚡ Спецдії та Залишки"],
        horizontal=True
    )
    st.divider()
    
    # Функція збереження рядка
    def save_record(data_dict, status_code):
        data_dict["status"] = status_code
        supabase.table("journal").insert(data_dict).execute()
        if status_code == "posted":
            st.success("🟢 Операцію ПРОВЕДЕНО та враховано у звітах!")
        else:
            st.warning("🟡 Операцію ЗАПИСАНО як чернетку (чекає перевірки).")
            
    # --- 1. КАСА ДНЯ ---
    if op_choice == "💰 Каса дня":
        tt_names = [t["name"] for t in outlets]
        sel_tt_name = st.selectbox("Торгова точка", tt_names)
        tt_obj = next((t for t in outlets if t["name"] == sel_tt_name), None)
        
        col1, col2 = st.columns(2)
        op_date = col1.date_input("Дата каси", value=date.today() - timedelta(days=1))
        
        seller_names = [s["name"] for s in sellers]
        def_idx = seller_names.index(tt_obj["default_seller"]) if (tt_obj and tt_obj["default_seller"] in seller_names) else 0
        sel_seller = col2.selectbox("Продавець", seller_names, index=def_idx) if seller_names else col2.text_input("Продавець")
        
        col3, col4 = st.columns(2)
        cash_val = col3.number_input("Готівка (грн)", min_value=0.0, step=100.0)
        cashless_val = col4.number_input("Безготівка / Термінал (грн)", min_value=0.0, step=100.0) if (tt_obj and tt_obj["has_cashless"]) else 0.0
        
        resp_val = st.selectbox("Хто прийняв касу (Відповідальний)", partners) if len(partners) > 1 else partners[0]
        
        # Авторозрахунок ЗП продавця
        total_kasa = cash_val + cashless_val
        accrued_zp = 0.0
        if sel_seller and sellers:
            s_obj = next((s for s in sellers if s["name"] == sel_seller), None)
            if s_obj:
                rates = supabase.table("salary_rates").select("*").eq("seller_id", s_obj["id"]).lte("effective_date", str(op_date)).order("effective_date", desc=True).limit(1).execute().data
                if rates:
                    accrued_zp = float(rates[0]["fixed_rate"]) + (total_kasa * float(rates[0]["percent_rate"]) / 100.0)
                    
        st.info(f"Загальна каса: **{total_kasa:,.2f} грн** | Нараховано ЗП продавцю: **{accrued_zp:,.2f} грн**")
        comment = st.text_input("Коментар (необов'язково)")
        
        # Поточний коефіцієнт націнки точки для списання собівартості
        buy_cost = 0.0
if not df_posted.empty and total_kasa > 0:
p_ops = df_posted[(df_posted["outlet_to"] == sel_tt_name) & (df_posted["op_type"].isin(["Закупівля", "Стартовий залишок товару", "Переміщення"]))]
s_sum = p_ops["amount_sell"].sum()
b_sum = p_ops["amount_buy"].sum()
coef = (s_sum / b_sum) if b_sum > 0 else 1.4
buy_cost = round(total_kasa / coef, 2)
c1, c2, c3 = st.columns(3)
if is_admin and c1.button("🟢 Провести", use_container_width=True, type="primary"):
save_record({
"op_date": str(op_date), "op_type": "Каса", "outlet_from": sel_tt_name,
"responsible": resp_val, "seller": sel_seller, "amount_cash": cash_val,
"amount_cashless": cashless_val, "amount_buy": buy_cost, "salary_accrued": accrued_zp, "comment": comment
}, "posted")
if c2.button("🟡 Записати (Чернетка)", use_container_width=True):
save_record({
"op_date": str(op_date), "op_type": "Каса", "outlet_from": sel_tt_name,
"responsible": resp_val, "seller": sel_seller, "amount_cash": cash_val,
"amount_cashless": cashless_val, "amount_buy": buy_cost, "salary_accrued": accrued_zp, "comment": comment
}, "draft")
if c3.button("⚪ Відміна", use_container_width=True):
st.rerun()
# --- 2. ЗАКУПІВЛЯ ---
elif op_choice == "📦 Закупівля":
col1, col2 = st.columns(2)
op_date = col1.date_input("Дата накладної", value=date.today())
sel_tt = col2.selectbox("На яку точку прийшов товар", [t["name"] for t in outlets])
tt_obj = next((t for t in outlets if t["name"] == sel_tt), None)
col3, col4 = st.columns(2)
sup_names = [s["name"] for s in suppliers]
sel_sup = col3.selectbox("Постачальник", sup_names) if sup_names else col3.text_input("Постачальник")
good_type = col4.radio("Тип товару", ["🍬 Цукерки (вагові)", "🍪 Супутка (в грн)"], horizontal=True)
is_candy = ("Цукерки" in good_type)
col5, col6 = st.columns(2)
if is_candy:
weight = col5.number_input("Вага (кг)", min_value=0.0, step=1.0)
buy_sum = col6.number_input("Сума закупівлі (грн)", min_value=0.0, step=100.0)
sell_sum = round(weight * float(tt_obj["base_price"]), 2) if tt_obj else 0.0
st.caption(f"Сума в продажних цінах точки ({tt_obj['base_price']} грн/кг): {sell_sum:,.2f} грн")
else:
weight = 0.0
buy_sum = col5.number_input("Сума закупівлі (грн)", min_value=0.0, step=100.0)
sell_sum = col6.number_input("Сума в продажних цінах (грн)", min_value=0.0, step=100.0)
col7, col8 = st.columns(2)
pay_mode = col7.selectbox("Оплата постачальнику", ["Оплачено одразу", "В борг (ДЗ)", "В рахунок виданого авансу"])
resp_val = col8.selectbox("Хто оплатив (Відповідальний)", partners) if (pay_mode == "Оплачено одразу" and len(partners) > 1) else partners[0]
comment = st.text_input("Коментар / Номер накладної")
p_status = "paid" if pay_mode == "Оплачено одразу" else ("debt" if "борг" in pay_mode else "advance")
c1, c2, c3 = st.columns(3)
if is_admin and c1.button("🟢 Провести", use_container_width=True, type="primary"):
save_record({
"op_date": str(op_date), "op_type": "Закупівля", "outlet_to": sel_tt,
"supplier": sel_sup, "responsible": resp_val, "is_candy": is_candy,
"weight_kg": weight, "amount_buy": buy_sum, "amount_sell": sell_sum,
"payment_status": p_status, "comment": comment
}, "posted")
if c2.button("🟡 Записати (Чернетка)", use_container_width=True):
save_record({
"op_date": str(op_date), "op_type": "Закупівля", "outlet_to": sel_tt,
"supplier": sel_sup, "responsible": resp_val, "is_candy": is_candy,
"weight_kg": weight, "amount_buy": buy_sum, "amount_sell": sell_sum,
"payment_status": p_status, "comment": comment
}, "draft")
if c3.button("⚪ Відміна", use_container_width=True):
st.rerun()
# --- 3. ПЕРЕМІЩЕННЯ ---
elif op_choice == "🔄 Переміщення":
if len(outlets) < 2:
st.info("Для переміщень потрібно мінімум 2 торгові точки в налаштуваннях.")
else:
tt_names = [t["name"] for t in outlets]
col1, col2, col3 = st.columns(3)
op_date = col1.date_input("Дата переміщення", value=date.today())
tt_from = col2.selectbox("Звідки", tt_names, index=0)
tt_to = col3.selectbox("Куди", tt_names, index=1)
good_type = st.radio("Що переміщуємо", ["🍬 Цукерки (кг)", "🍪 Супутка (грн)"], horizontal=True)
is_candy = ("Цукерки" in good_type)
obj_from = next(t for t in outlets if t["name"] == tt_from)
obj_to = next(t for t in outlets if t["name"] == tt_to)
if is_candy:
w_kg = st.number_input("Вага переміщення (кг)", min_value=0.0, step=0.5)
sell_from = round(w_kg * float(obj_from["base_price"]), 2)
sell_to = round(w_kg * float(obj_to["base_price"]), 2)
st.caption(f"Спишеться з {tt_from}: {sell_from:,.2f} грн | Зарахується на {tt_to}: {sell_to:,.2f} грн")
else:
w_kg = 0.0
c_s1, c_s2 = st.columns(2)
sell_from = c_s1.number_input(f"Сума продажу на {tt_from} (грн)", min_value=0.0, step=50.0)
sell_to = c_s2.number_input(f"Сума продажу на {tt_to} (грн)", value=sell_from, min_value=0.0, step=50.0)
resp_val = st.selectbox("Відповідальний", partners) if len(partners) > 1 else partners[0]
# Собівартість за коефіцієнтом точки-відправника
buy_val = 0.0
if not df_posted.empty and sell_from > 0:
p_ops = df_posted[(df_posted["outlet_to"] == tt_from) & (df_posted["op_type"].isin(["Закупівля", "Стартовий залишок товару", "Переміщення"]))]
coef = (p_ops["amount_sell"].sum() / p_ops["amount_buy"].sum()) if p_ops["amount_buy"].sum() > 0 else 1.4
buy_val = round(sell_from / coef, 2)
c1, c2, c3 = st.columns(3)
if is_admin and c1.button("🟢 Провести", use_container_width=True, type="primary"):
save_record({
"op_date": str(op_date), "op_type": "Переміщення", "outlet_from": tt_from, "outlet_to": tt_to,
"responsible": resp_val, "is_candy": is_candy, "weight_kg": w_kg,
"amount_buy": buy_val, "amount_sell": sell_from, "amount_sell_to": sell_to
}, "posted")
if c2.button("🟡 Записати (Чернетка)", use_container_width=True):
save_record({
"op_date": str(op_date), "op_type": "Переміщення", "outlet_from": tt_from, "outlet_to": tt_to,
"responsible": resp_val, "is_candy": is_candy, "weight_kg": w_kg,
"amount_buy": buy_val, "amount_sell": sell_from, "amount_sell_to": sell_to
}, "draft")
if c3.button("⚪ Відміна", use_container_width=True):
st.rerun()
# --- 4. ВИТРАТИ ТА ВИПЛАТА ЗП ---
elif op_choice == "💸 Витрати / Виплата ЗП":
sub = st.radio("Тип платежу:", ["Поточна витрата", "Виплата ЗП продавцю"], horizontal=True)
if sub == "Поточна витрата":
col1, col2 = st.columns(2)
op_date = col1.date_input("Дата витрати", value=date.today())
target_opts = ["Загальні витрати (на всі ТТ)"] + [t["name"] for t in outlets]
sel_target = col2.selectbox("На яку точку віднести", target_opts)
col3, col4 = st.columns(2)
cat_names = [c["name"] for c in categories]
sel_cat = col3.selectbox("Категорія витрат", cat_names) if cat_names else col3.text_input("Категорія")
exp_sum = col4.number_input("Сума витрати (грн)", min_value=0.0, step=50.0)
resp_val = st.selectbox("З чийого гаманця оплачено", partners) if len(partners) > 1 else partners[0]
comment = st.text_input("Коментар")
c1, c2, c3 = st.columns(3)
if is_admin and c1.button("🟢 Провести", use_container_width=True, type="primary"):
save_record({
"op_date": str(op_date), "op_type": "Витрата", "outlet_from": sel_target,
"category": sel_cat, "amount_cash": exp_sum, "responsible": resp_val, "comment": comment
}, "posted")
if c2.button("🟡 Записати (Чернетка)", use_container_width=True):
save_record({
"op_date": str(op_date), "op_type": "Витрата", "outlet_from": sel_target,
"category": sel_cat, "amount_cash": exp_sum, "responsible": resp_val, "comment": comment
}, "draft")
if c3.button("⚪ Відміна", use_container_width=True):
st.rerun()
else:
col1, col2 = st.columns(2)
op_date = col1.date_input("Дата виплати", value=date.today())
sel_seller = col2.selectbox("Продавець", [s["name"] for s in sellers])
col3, col4 = st.columns(2)
zp_sum = col3.number_input("Сума виплати (грн)", min_value=0.0, step=100.0)
resp_val = col4.selectbox("З чийого гаманця виплачено", partners) if len(partners) > 1 else partners[0]
c1, c2, c3 = st.columns(3)
if is_admin and c1.button("🟢 Провести", use_container_width=True, type="primary"):
save_record({
"op_date": str(op_date), "op_type": "Виплата ЗП", "seller": sel_seller,
"amount_cash": zp_sum, "responsible": resp_val
}, "posted")
if c2.button("🟡 Записати (Чернетка)", use_container_width=True):
save_record({
"op_date": str(op_date), "op_type": "Виплата ЗП", "seller": sel_seller,
"amount_cash": zp_sum, "responsible": resp_val
}, "draft")
if c3.button("⚪ Відміна", use_container_width=True):
st.rerun()
# --- 5. СПЕЦДІЇ ТА СТАРТОВІ ЗАЛИШКИ ---
elif op_choice == "⚡ Спецдії та Залишки":
spec_type = st.selectbox("Оберіть операцію:", [
"Передача готівки між партнерами",
"Виведення прибутку (забрав власник)",
"Списання товару (брак / просрочка)",
"Взяв партнер додому (товар)",
"Аванс під товар (видали гроші в борг)",
"Стартовий залишок товару (при запуску)",
"Стартовий залишок грошей (при запуску)"
])
op_date = st.date_input("Дата", value=date.today())
if spec_type == "Передача готівки між партнерами":
c1, c2, c3 = st.columns(3)
p_from = c1.selectbox("Хто передав", partners, index=0)
p_to = c2.selectbox("Хто отримав", partners, index=1 if len(partners) > 1 else 0)
tr_sum = c3.number_input("Сума (грн)", min_value=0.0, step=500.0)
if is_admin and st.button("🟢 Провести передачу", type="primary"):
save_record({"op_date": str(op_date), "op_type": "Передача готівки", "outlet_from": p_from, "outlet_to": p_to, "amount_cash": tr_sum}, "posted")
elif spec_type == "Виведення прибутку (забрав власник)":
c1, c2 = st.columns(2)
p_who = c1.selectbox("Хто забрав", partners)
w_sum = c2.number_input("Сума (грн)", min_value=0.0, step=500.0)
if is_admin and st.button("🟢 Провести виведення", type="primary"):
save_record({"op_date": str(op_date), "op_type": "Виведення прибутку", "responsible": p_who, "amount_cash": w_sum}, "posted")
elif spec_type == "Стартовий залишок товару (при запуску)":
c1, c2, c3 = st.columns(3)
tt_st = c1.selectbox("Точка", [t["name"] for t in outlets])
b_st = c2.number_input("Залишок у закупівлі (грн)", min_value=0.0, step=1000.0)
s_st = c3.number_input("Залишок у продажі (грн)", min_value=0.0, step=1000.0)
if is_admin and st.button("🟢 Зафіксувати стартовий товар", type="primary"):
save_record({"op_date": str(op_date), "op_type": "Стартовий залишок товару", "outlet_to": tt_st, "amount_buy": b_st, "amount_sell": s_st}, "posted")
elif spec_type == "Стартовий залишок грошей (при запуску)":
c1, c2 = st.columns(2)
p_st = c1.selectbox("Партнер", partners)
c_st = c2.number_input("Готівка на руках (грн)", min_value=0.0, step=1000.0)
if is_admin and st.button("🟢 Зафіксувати стартову готівку", type="primary"):
save_record({"op_date": str(op_date), "op_type": "Стартовий залишок грошей", "responsible": p_st, "amount_cash": c_st}, "posted")

==================== 3. ЖУРНАЛ ОПЕРАЦІЙ (ЖО) ====================

elif page == "📒 Журнал операцій (ЖО)":
st.header("📒 Журнал операцій (ЖО)")
if df_journal.empty:
st.info("Журнал операцій поки що порожній.")
else:
# Фільтри
f1, f2, f3 = st.columns(3)
st_filter = f1.selectbox("Статус", ["Усі", "🟢 Проведені (posted)", "🟡 Записані (draft)", "🔴 Видалені (deleted)"])
op_filter = f2.multiselect("Тип операції", df_journal["op_type"].unique().tolist())
df_view = df_journal.copy()
if "posted" in st_filter:
df_view = df_view[df_view["status"] == "posted"]
elif "draft" in st_filter:
df_view = df_view[df_view["status"] == "draft"]
elif "deleted" in st_filter:
df_view = df_view[df_view["status"] == "deleted"]
if op_filter:
df_view = df_view[df_view["op_type"].isin(op_filter)]
# Підсвітка рядків
def color_rows(row):
if row["status"] == "posted":
return ["background-color: #d4edda; color: #155724"] * len(row)
elif row["status"] == "draft":
return ["background-color: #fff3cd; color: #856404"] * len(row)
else:
return ["background-color: #f8d7da; color: #721c24"] * len(row)
st.dataframe(df_view.style.apply(color_rows, axis=1), use_container_width=True, height=450)
# Панель керування рядком для Адміністратора
if is_admin:
st.divider()
st.subheader("🛠 Керування рядком ЖО")
sel_id = st.number_input("Введіть ID рядка для зміни статусу:", min_value=1, step=1)
b1, b2, b3 = st.columns(3)
if b1.button("🟢 Провести рядок", use_container_width=True):
supabase.table("journal").update({"status": "posted"}).eq("id", sel_id).execute()
st.rerun()
if b2.button("🟡 Повернути в чернетку", use_container_width=True):
supabase.table("journal").update({"status": "draft"}).eq("id", sel_id).execute()
st.rerun()
if b3.button("🔴 Позначити як видалений", use_container_width=True):
supabase.table("journal").update({"status": "deleted"}).eq("id", sel_id).execute()
st.rerun()

==================== 4. РОЗРАХУНКИ (БОРГИ ТА ЗП) ====================

elif page == "💰 Розрахунки (Борги та ЗП)":
st.header("💰 Взаєморозрахунки")
tab1, tab2 = st.tabs(["🚚 Борги постачальникам", "👩‍💼 Зарплата продавців"])
with tab1:
if not df_posted.empty and suppliers:
for sup in suppliers:
s_name = sup["name"]
debts = df_posted[(df_posted["supplier"] == s_name) & (df_posted["op_type"] == "Закупівля") & (df_posted["payment_status"] == "debt")]["amount_buy"].sum()
advances = df_posted[(df_posted["supplier"] == s_name) & (df_posted["op_type"] == "Аванс під товар")]["amount_cash"].sum()
paid_back = df_posted[(df_posted["supplier"] == s_name) & (df_posted["op_type"] == "Оплата постачальнику")]["amount_cash"].sum()
balance = float(advances + paid_back - debts)
if balance < 0:
st.error(f"{s_name}: Ми винні {abs(balance):,.2f} грн")
elif balance > 0:
st.success(f"{s_name}: Нам винні товаром {balance:,.2f} грн")
else:
st.write(f"{s_name}: Розрахунок закрито (0.00 грн)")
with tab2:
if not df_posted.empty and sellers:
for sel in sellers:
sel_name = sel["name"]
accrued = df_posted[df_posted["seller"] == sel_name]["salary_accrued"].sum()
paid = df_posted[(df_posted["seller"] == sel_name) & (df_posted["op_type"] == "Виплата ЗП")]["amount_cash"].sum()
to_pay = float(accrued - paid)
st.metric(f"Продавець: {sel_name}", f"До виплати: {to_pay:,.2f} грн", f"Нараховано: {accrued:,.0f} | Виплачено: {paid:,.0f}")

==================== 5. НАЛАШТУВАННЯ ====================

elif page == "⚙️ Налаштування" and is_admin:
st.header("⚙️ Конструктор налаштувань")
t1, t2, t3, t4 = st.tabs(["🏪 Точки (ТТ)", "👩‍💼 Продавці та Ставки", "🚚 Постачальники", "👤 Користувачі"])
with t1:
st.subheader("Торгові точки")
st.dataframe(pd.DataFrame(outlets), use_container_width=True)
with st.form("add_tt"):
n_name = st.text_input("Назва нової ТТ")
n_price = st.number_input("Базова ціна 1 кг (грн)", value=189.0)
n_cashless = st.checkbox("Є безготівка / термінал", value=True)
if st.form_submit_button("Додати точку") and n_name:
supabase.table("outlets").insert({"name": n_name, "base_price": n_price, "has_cashless": n_cashless}).execute()
st.rerun()
with t2:
st.subheader("Продавці")
with st.form("add_seller"):
s_name = st.text_input("Ім'я продавця")
if st.form_submit_button("Додати продавця") and s_name:
supabase.table("sellers").insert({"name": s_name}).execute()
st.rerun()
st.subheader("Задати ставку ЗП продавцю")
if sellers:
with st.form("add_rate"):
sel_s = st.selectbox("Продавець", [s["name"] for s in sellers])
eff_d = st.date_input("Діє з дати", value=date.today())
f_rate = st.number_input("Фіксована ставка за вихід (грн)", min_value=0.0, step=50.0)
p_rate = st.number_input("Відсоток від каси (%)", min_value=0.0, max_value=100.0, step=0.5)
if st.form_submit_button("Зберегти ставку"):
s_id = next(s["id"] for s in sellers if s["name"] == sel_s)
supabase.table("salary_rates").insert({"seller_id": s_id, "effective_date": str(eff_d), "fixed_rate": f_rate, "percent_rate": p_rate}).execute()
st.success("Ставку збережено!")
with t3:
st.subheader("Постачальники")
st.dataframe(pd.DataFrame(suppliers), use_container_width=True)
with st.form("add_sup"):
sup_n = st.text_input("Назва постачальника")
if st.form_submit_button("Додати постачальника") and sup_n:
supabase.table("suppliers").insert({"name": sup_n}).execute()
st.rerun()
with t4:
st.subheader("Користувачі (Адмін / Партнер)")
st.dataframe(pd.DataFrame(users_list)[["id", "username", "display_name", "role"]], use_container_width=True)
