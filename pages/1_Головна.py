import streamlit as st
from supabase import create_client
import pandas as pd

st.set_page_config(page_title="Головна", layout="wide")

if "user" not in st.session_state or st.session_state.user is None:
    st.warning("Будь ласка, увійдіть у систему на головній сторінці.")
    st.stop()

supabase = create_client(st.secrets["SUPABASE_URL"], st.secrets["SUPABASE_KEY"])

outlets = supabase.table("outlets").select("*").eq("is_active", True).order("id").execute().data
users_list = supabase.table("users").select("*").eq("is_active", True).order("id").execute().data
partners = [u["display_name"] for u in users_list]

journal_res = supabase.table("journal").select("*").eq("status", "posted").execute()
df_posted = pd.DataFrame(journal_res.data) if journal_res.data else pd.DataFrame()

st.header("Пульт керування бізнесом")
st.subheader("Готівка на руках (Гаманці)")

cols_cash = st.columns(len(partners) + 1 if len(partners) > 1 else 1)
total_cash = 0.0

for idx, p_name in enumerate(partners):
    p_cash = 0.0
    if not df_posted.empty:
        in_c = df_posted[(df_posted["responsible"] == p_name) & (df_posted["op_type"].isin(["Каса", "Спецціна", "Повернення боргу", "Стартовий залишок грошей"]))][["amount_cash", "amount_cashless"]].sum().sum()
        in_t = df_posted[(df_posted["outlet_to"] == p_name) & (df_posted["op_type"] == "Передача готівки")]["amount_cash"].sum()
        out_c = df_posted[(df_posted["responsible"] == p_name) & (df_posted["op_type"].isin(["Витрата", "Виплата ЗП", "Виведення прибутку", "Аванс під товар", "Оплата постачальнику"]))]["amount_cash"].sum()
        out_b = df_posted[(df_posted["responsible"] == p_name) & (df_posted["op_type"] == "Закупівля") & (df_posted["payment_status"] == "paid")]["amount_buy"].sum()
        out_t = df_posted[(df_posted["outlet_from"] == p_name) & (df_posted["op_type"] == "Передача готівки")]["amount_cash"].sum()
        p_cash = float(in_c + in_t - out_c - out_b - out_t)
    total_cash += p_cash
    if len(partners) > 1:
        cols_cash[idx].metric(f"Гаманець: {p_name}", f"{p_cash:,.2f} грн")

cols_cash[-1].metric("ЗАГАЛЬНИЙ КЕШ БІЗНЕСУ", f"{total_cash:,.2f} грн")

st.divider()
st.subheader("Залишки товару по торгових точках")

if outlets:
    cols_tt = st.columns(len(outlets))
    for idx, tt in enumerate(outlets):
        tt_name = tt["name"]
        sell_bal, buy_bal = 0.0, 0.0
        if not df_posted.empty:
            plus_ops = df_posted[(df_posted["outlet_to"] == tt_name) & (df_posted["op_type"].isin(["Закупівля", "Стартовий залишок товару"]))]
            tr_in = df_posted[(df_posted["outlet_to"] == tt_name) & (df_posted["op_type"] == "Переміщення")]
            sell_plus = plus_ops["amount_sell"].sum() + tr_in["amount_sell_to"].sum()
            buy_plus = plus_ops["amount_buy"].sum() + tr_in["amount_buy"].sum()

            minus_ops = df_posted[(df_posted["outlet_from"] == tt_name) & (df_posted["op_type"].isin(["Каса", "Переміщення", "Спецціна", "Списання", "Взяв додому"]))]
            sell_m_kasa = df_posted[(df_posted["outlet_from"] == tt_name) & (df_posted["op_type"] == "Каса")][["amount_cash", "amount_cashless"]].sum().sum()
            sell_m_oth = df_posted[(df_posted["outlet_from"] == tt_name) & (df_posted["op_type"].isin(["Переміщення", "Спецціна", "Списання", "Взяв додому"]))]["amount_sell"].sum()
            sell_bal = float(sell_plus - sell_m_kasa - sell_m_oth)
            buy_bal = float(buy_plus - minus_ops["amount_buy"].sum())

        markup = ((sell_bal / buy_bal - 1) * 100) if buy_bal > 0 else 0.0
        with cols_tt[idx]:
            st.info(f"**{tt_name}** ({tt['base_price']} грн/кг)")
            st.metric("Залишок (продаж)", f"{sell_bal:,.0f} грн")
            st.caption(f"Закупівля: {buy_bal:,.0f} грн | Націнка: {markup:.1f}%")
