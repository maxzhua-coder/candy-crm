import streamlit as st
from supabase import create_client
import pandas as pd
from datetime import date

st.set_page_config(page_title="Налаштування", layout="wide")

if "user" not in st.session_state or st.session_state.user is None:
    st.warning("Будь ласка, увійдіть у систему на головній сторінці.")
    st.stop()

user = st.session_state.user
if user["role"] != "admin":
    st.error("Доступ до налаштувань має лише Адміністратор.")
    st.stop()

supabase = create_client(st.secrets["SUPABASE_URL"], st.secrets["SUPABASE_KEY"])

st.header("Конструктор налаштувань")
t1, t2, t3, t4, t5 = st.tabs(["Точки (ТТ)", "Продавці та Ставки", "Постачальники", "Постійні витрати", "Користувачі"])

with t1:
    st.subheader("Торгові точки")
    outlets = supabase.table("outlets").select("*").order("id").execute().data
    if outlets:
        st.dataframe(pd.DataFrame(outlets), use_container_width=True)
    with st.form("add_tt"):
        c1, c2, c3, c4 = st.columns(4)
        n_name = c1.text_input("Назва ТТ")
        n_price = c2.number_input("Ціна 1 кг (грн)", value=189.0, step=1.0)
        n_seller = c3.text_input("Продавець за замовч. (необов'язк.)")
        n_cashless = c4.checkbox("Є безготівка", value=True)
        if st.form_submit_button("Додати точку") and n_name:
            supabase.table("outlets").insert({"name": n_name, "base_price": n_price, "default_seller": n_seller or None, "has_cashless": n_cashless}).execute()
            st.rerun()

with t2:
    st.subheader("Продавці та їхня мотивація")
    sellers = supabase.table("sellers").select("*").order("id").execute().data
    c_left, c_right = st.columns(2)
    with c_left:
        with st.form("add_seller"):
            s_name = st.text_input("Ім'я нового продавця")
            if st.form_submit_button("Додати продавця") and s_name:
                supabase.table("sellers").insert({"name": s_name}).execute()
                st.rerun()
        if sellers:
            st.dataframe(pd.DataFrame(sellers)[["id", "name", "is_active"]], use_container_width=True)
    with c_right:
        if sellers:
            with st.form("add_rate"):
                sel_s = st.selectbox("Продавець", [s["name"] for s in sellers])
                eff_d = st.date_input("Діє з дати", value=date.today())
                f_rate = st.number_input("Ставка за вихід (грн)", min_value=0.0, step=50.0)
                p_rate = st.number_input("Відсоток від каси (%)", min_value=0.0, max_value=100.0, step=0.5)
                if st.form_submit_button("Зберегти ставку ЗП"):
                    s_id = next(s["id"] for s in sellers if s["name"] == sel_s)
                    supabase.table("salary_rates").insert({"seller_id": s_id, "effective_date": str(eff_d), "fixed_rate": f_rate, "percent_rate": p_rate}).execute()
                    st.success("Ставку збережено!")

with t3:
    st.subheader("Постачальники")
    suppliers = supabase.table("suppliers").select("*").order("id").execute().data
    if suppliers:
        st.dataframe(pd.DataFrame(suppliers), use_container_width=True)
    with st.form("add_sup"):
        sup_n = st.text_input("Назва постачальника")
        if st.form_submit_button("Додати постачальника") and sup_n:
            supabase.table("suppliers").insert({"name": sup_n}).execute()
            st.rerun()

with t4:
    st.subheader("Фіксовані місячні витрати (Оренда, податки)")
    outlets_act = supabase.table("outlets").select("*").eq("is_active", True).execute().data
    with st.form("add_fixed"):
        c1, c2, c3, c4 = st.columns(4)
        tt_opts = ["Загальні (на всі ТТ)"] + [o["name"] for o in outlets_act]
        f_tt = c1.selectbox("Точка", tt_opts)
        f_cat = c2.text_input("Назва (напр. Оренда)", value="Оренда")
        f_sum = c3.number_input("Сума на місяць (грн)", min_value=0.0, step=100.0)
        f_date = c4.date_input("Діє з дати", value=date.today().replace(day=1))
        if st.form_submit_button("Зберегти тариф") and f_sum > 0:
            o_id = None if "Загальні" in f_tt else next(o["id"] for o in outlets_act if o["name"] == f_tt)
            supabase.table("fixed_expenses").insert({"outlet_id": o_id, "category_name": f_cat, "monthly_amount": f_sum, "effective_date": str(f_date)}).execute()
            st.success("Тариф збережено!")

with t5:
    st.subheader("Користувачі (Зміна імен та паролів)")
    users = supabase.table("users").select("*").order("id").execute().data
    st.dataframe(pd.DataFrame(users)[["id", "username", "display_name", "role"]], use_container_width=True)
    with st.form("edit_user"):
        u_sel = st.selectbox("Оберіть користувача для зміни", [u["username"] for u in users])
        new_disp = st.text_input("Нове ім'я в системі (напр. Максим або Олександр)")
        new_pass = st.text_input("Новий пароль")
        if st.form_submit_button("Оновити дані"):
            upd = {}
            if new_disp:
                upd["display_name"] = new_disp
            if new_pass:
                upd["password"] = new_pass
            if upd:
                supabase.table("users").update(upd).eq("username", u_sel).execute()
                st.success("Оновлено! Перезайдіть у систему, щоб побачити нове ім'я.")
