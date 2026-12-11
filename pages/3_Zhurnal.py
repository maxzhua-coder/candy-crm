import streamlit as st
from supabase import create_client
import pandas as pd

if "user" not in st.session_state or st.session_state.user is None:
    st.stop()

user = st.session_state.user
is_admin = (user["role"] == "admin")
supabase = create_client(st.secrets["SUPABASE_URL"], st.secrets["SUPABASE_KEY"])

st.header("📒 Журнал операцій (ЖО)")

journal_res = supabase.table("journal").select("*").order("op_date", desc=True).order("id", desc=True).execute().data
if not journal_res:
    st.info("Журнал операцій поки що порожній.")
    st.stop()

df_journal = pd.DataFrame(journal_res)

f1, f2 = st.columns(2)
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

def color_rows(row):
    if row["status"] == "posted":
        return ["background-color: #d4edda; color: #155724"] * len(row)
    elif row["status"] == "draft":
        return ["background-color: #fff3cd; color: #856404"] * len(row)
    return ["background-color: #f8d7da; color: #721c24"] * len(row)

st.dataframe(df_view.style.apply(color_rows, axis=1), use_container_width=True, height=450)

if is_admin:
    st.divider()
    st.subheader("🛠 Зміна статусу рядка")
    sel_id = st.number_input("Введіть ID рядка:", min_value=1, step=1)
    b1, b2, b3 = st.columns(3)
    if b1.button("🟢 Провести", use_container_width=True):
        supabase.table("journal").update({"status": "posted"}).eq("id", sel_id).execute()
        st.rerun()
    if b2.button("🟡 У чернетку", use_container_width=True):
        supabase.table("journal").update({"status": "draft"}).eq("id", sel_id).execute()
        st.rerun()
    if b3.button("🔴 Видалити", use_container_width=True):
        supabase.table("journal").update({"status": "deleted"}).eq("id", sel_id).execute()
        st.rerun()
