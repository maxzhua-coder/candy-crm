import streamlit as st
from supabase import create_client, Client
import pandas as pd

st.set_page_config(page_title="Облік ТТ", layout="wide")

@st.cache_resource
def init_supabase() -> Client:
    return create_client(st.secrets["SUPABASE_URL"], st.secrets["SUPABASE_KEY"])

try:
    supabase = init_supabase()
except Exception:
    st.error("Помилка підключення до бази. Перевірте Secrets.")
    st.stop()

if "user" not in st.session_state:
    st.session_state.user = None

if st.session_state.user is None:
    _, col2, _ = st.columns([1, 1.5, 1])
    with col2:
        st.title("Вхід у систему обліку")
        with st.form("login_form"):
            username = st.text_input("Логін")
            password = st.text_input("Пароль", type="password")
            if st.form_submit_button("Увійти", use_container_width=True):
                res = supabase.table("users").select("*").eq("username", username).eq("password", password).eq("is_active", True).execute()
                if res.data:
                    st.session_state.user = res.data[0]
                    st.rerun()
                else:
                    st.error("Невірний логін або пароль")
    st.stop()

user = st.session_state.user
with st.sidebar:
    st.title(user["display_name"])
    st.caption("Адміністратор" if user["role"] == "admin" else "Партнер")
    if st.button("Вийти", use_container_width=True):
        st.session_state.user = None
        st.rerun()

st.header("Вітаємо в системі обліку торгових точок!")
st.info("Оберіть потрібний розділ у меню зліва.")
