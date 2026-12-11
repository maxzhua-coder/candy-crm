import streamlit as st
from supabase import create_client, Client

st.set_page_config(page_title="Облік ТТ", page_icon="🍬", layout="wide")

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
        st.title("🍬 Вхід у систему обліку")
        with st.form("login_form"):
            username = st.text_input("Логін")
            password = st.text_input("Пароль", type="password")
            if st.form_submit_button("Увійти", use_container_width=True, type="primary"):
                res = supabase.table("users").select("*").eq("username", username).eq("password", password).eq("is_active", True).execute()
                if res.data:
                    st.session_state.user = res.data[0]
                    st.rerun()
                else:
                    st.error("Невірний логін або пароль")
    st.stop()

user = st.session_state.user
is_admin = (user["role"] == "admin")

# Красиве українське меню навігації
pages = [
    st.Page("pages/1_Головна.py", title="Головна (Пульт)", icon="📊"),
    st.Page("pages/2_Operacii.py", title="Внести операцію", icon="➕"),
    st.Page("pages/3_Zhurnal.py", title="Журнал операцій (ЖО)", icon="📒"),
]
if is_admin:
    pages.append(st.Page("pages/5_Налаштування.py", title="Налаштування", icon="⚙️"))

with st.sidebar:
    st.subheader(f"👤 {user['display_name']}")
    st.caption("Роль: Адміністратор" if is_admin else "Роль: Партнер")
    if st.button("Вийти з акаунту", use_container_width=True):
        st.session_state.user = None
        st.rerun()
    st.divider()

pg = st.navigation(pages)
pg.run()
