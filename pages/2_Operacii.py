import streamlit as st
from supabase import create_client
import pandas as pd
from datetime import date, timedelta

if "user" not in st.session_state or st.session_state.user is None:
    st.stop()

user = st.session_state.user
is_admin = (user["role"] == "admin")
supabase = create_client(st.secrets["SUPABASE_URL"], st.secrets["SUPABASE_KEY"])

outlets = supabase.table("outlets").select("*").eq("is_active", True).order("id").execute().data
sellers = supabase.table("sellers").select("*").eq("is_active", True).order("id").execute().data
suppliers = supabase.table("suppliers").select("*").eq("is_active", True).order("id").execute().data
categories = supabase.table("expense_categories").select("*").eq("is_active", True).order("id").execute().data
users_list = supabase.table("users").select("*").eq("is_active", True).order("id").execute().data
partners = [u["display_name"] for u in users_list]

posted_res = supabase.table("journal").select("*").eq("status", "posted").execute().data
df_posted = pd.DataFrame(posted_res) if posted_res else pd.DataFrame()

st.header("➕ Внесення операції")

op_choice = st.radio(
    "Оберіть дію:",
    ["💰 Каса дня", "📦 Закупівля", "🔄 Переміщення", "💸 Витрати / Виплата ЗП", "⚡ Спецдії та Залишки"],
    horizontal=True
)
st.divider()

def save_record(data_dict, status_code):
    data_dict["status"] = status_code
    supabase.table("journal").insert(data_dict).execute()
    if status_code == "posted":
        st.success("🟢 Операцію ПРОВЕДЕНО!")
    else:
        st.warning("🟡 Операцію ЗАПИСАНО як чернетку.")

def action_buttons(payload):
    c1, c2, c3 = st.columns(3)
    if is_admin and c1.button("🟢 Провести", use_container_width=True, type="primary"):
        save_record(payload, "posted")
    if c2.button("🟡 Записати (Чернетка)", use_container_width=True):
        save_record(payload, "draft")
    if c3.button("⚪ Відміна", use_container_width=True):
        st.rerun()

if op_choice == "💰 Каса дня":
    sel_tt_name = st.selectbox("Торгова точка", [t["name"] for t in outlets])
    tt_obj = next((t for t in outlets if t["name"] == sel_tt_name), None)
    col1, col2 = st.columns(2)
    op_date = col1.date_input("Дата каси", value=date.today() - timedelta(days=1))
    seller_names = [s["name"] for s in sellers]
    def_idx = seller_names.index(tt_obj["default_seller"]) if (tt_obj and tt_obj["default_seller"] in seller_names) else 0
    sel_seller = col2.selectbox("Продавець", seller_names, index=def_idx) if seller_names else col2.text_input("Продавець")
    col3, col4 = st.columns(2)
    cash_val = col3.number_input("Готівка (грн)", min_value=0.0, step=100.0)
    cashless_val = col4.number_input("Безготівка (грн)", min_value=0.0, step=100.0) if (tt_obj and tt_obj["has_cashless"]) else 0.0
    resp_val = st.selectbox("Відповідальний (хто прийняв)", partners) if len(partners) > 1 else partners[0]
    total_kasa = cash_val + cashless_val
    accrued_zp = 0.0
    if sel_seller and sellers:
        s_obj = next((s for s in sellers if s["name"] == sel_seller), None)
        if s_obj:
            rates = supabase.table("salary_rates").select("*").eq("seller_id", s_obj["id"]).lte("effective_date", str(op_date)).order("effective_date", desc=True).limit(1).execute().data
            if rates:
                accrued_zp = float(rates[0]["fixed_rate"]) + (total_kasa * float(rates[0]["percent_rate"]) / 100.0)
    st.info(f"Загальна каса: **{total_kasa:,.2f} грн** | Нараховано ЗП продавцю: **{accrued_zp:,.2f} грн**")
    comment = st.text_input("Коментар")
    buy_cost = 0.0
    if not df_posted.empty and total_kasa > 0:
        p_ops = df_posted[(df_posted["outlet_to"] == sel_tt_name) & (df_posted["op_type"].isin(["Закупівля", "Стартовий залишок товару", "Переміщення"]))]
        coef = (p_ops["amount_sell"].sum() / p_ops["amount_buy"].sum()) if p_ops["amount_buy"].sum() > 0 else 1.4
        buy_cost = round(total_kasa / coef, 2)
    action_buttons({"op_date": str(op_date), "op_type": "Каса", "outlet_from": sel_tt_name, "responsible": resp_val, "seller": sel_seller, "amount_cash": cash_val, "amount_cashless": cashless_val, "amount_buy": buy_cost, "salary_accrued": accrued_zp, "comment": comment})

elif op_choice == "📦 Закупівля":
    col1, col2 = st.columns(2)
    op_date = col1.date_input("Дата накладної", value=date.today())
    sel_tt = col2.selectbox("На яку точку", [t["name"] for t in outlets])
    tt_obj = next((t for t in outlets if t["name"] == sel_tt), None)
    col3, col4 = st.columns(2)
    sup_names = [s["name"] for s in suppliers]
    sel_sup = col3.selectbox("Постачальник", sup_names) if sup_names else col3.text_input("Постачальник")
    good_type = col4.radio("Тип товару", ["Цукерки (вагові)", "Супутка (в грн)"], horizontal=True)
    is_candy = ("Цукерки" in good_type)
    col5, col6 = st.columns(2)
    if is_candy:
        weight = col5.number_input("Вага (кг)", min_value=0.0, step=1.0)
        buy_sum = col6.number_input("Сума закупівлі (грн)", min_value=0.0, step=100.0)
        sell_sum = round(weight * float(tt_obj["base_price"]), 2) if tt_obj else 0.0
        st.caption(f"Сума продажу точки: **{sell_sum:,.2f} грн**")
    else:
        weight = 0.0
        buy_sum = col5.number_input("Сума закупівлі (грн)", min_value=0.0, step=100.0)
        sell_sum = col6.number_input("Сума продажу (грн)", min_value=0.0, step=100.0)
    col7, col8 = st.columns(2)
    pay_mode = col7.selectbox("Оплата", ["Оплачено одразу", "В борг (ДЗ)", "В рахунок авансу"])
    resp_val = col8.selectbox("Відповідальний", partners) if (pay_mode == "Оплачено одразу" and len(partners) > 1) else partners[0]
    comment = st.text_input("Коментар / Номер накладної")
    p_status = "paid" if pay_mode == "Оплачено одразу" else ("debt" if "борг" in pay_mode else "advance")
    action_buttons({"op_date": str(op_date), "op_type": "Закупівля", "outlet_to": sel_tt, "supplier": sel_sup, "responsible": resp_val, "is_candy": is_candy, "weight_kg": weight, "amount_buy": buy_sum, "amount_sell": sell_sum, "payment_status": p_status, "comment": comment})
