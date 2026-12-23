let isMobileDraftsView = false;
let homeEditMode = false;
let homeLongPressTimer = null;
let homeDragStartTimer = null;
let homeDragState = null;
let homeEventsBound = false;

function openMobileDrafts() {
  isMobileDraftsView = true;
  if (typeof joFilters !== "undefined" && joFilters) {
    joFilters.dateFrom = "";
    joFilters.dateTo = "";
    joFilters.exactDate = "";
    joFilters.cols = {};
  }
  if (typeof joCurrentStatusFilter !== "undefined") {
    joCurrentStatusFilter = "draft";
  }
  const stEl = document.getElementById("fStatus");
  if (stEl) stEl.value = "draft";

  if (typeof showTab === "function") {
    showTab("tabJournal");
  }
  if (typeof renderJournal === "function") {
    renderJournal();
  }
}

function getCurrentUserRole() {
  return (curUser && curUser.role === "admin") ? "admin" : "partner";
}

function getAllowedHomeWidgetsForUser() {
  const role = getCurrentUserRole();
  const catalog = (typeof HOME_WIDGETS_CATALOG !== "undefined" && Array.isArray(HOME_WIDGETS_CATALOG))
    ? HOME_WIDGETS_CATALOG
    : [];
  return catalog.filter(w => w.roles.includes(role));
}

function getDefaultHomeWidgetIds() {
  const role = getCurrentUserRole();
  if (role === "admin") {
    return [
      "widget_pulse",
      "widget_cash_holders",
      "widget_cash_outlets",
      "widget_stock",
      "widget_control",
      "widget_debts_summary"
    ];
  }
  return [
    "widget_control",
    "widget_cash_holders",
    "widget_cash_outlets",
    "widget_stock",
    "widget_pulse"
  ];
}

function getHomeWidgetsStorageKey() {
  const uid = (curUser && curUser.id) ? curUser.id : "default";
  return `home_widgets_${uid}`;
}

function getUserHomeWidgetIds() {
  const allowedIds = new Set(getAllowedHomeWidgetsForUser().map(w => w.id));
  const defaults = getDefaultHomeWidgetIds().filter(id => allowedIds.has(id));
  try {
    const raw = localStorage.getItem(getHomeWidgetsStorageKey());
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const clean = [];
        parsed.forEach(id => {
          if (allowedIds.has(id) && !clean.includes(id)) {
            clean.push(id);
          }
        });
        return clean;
      }
    }
  } catch (e) {}
  return defaults;
}

function setUserHomeWidgetIds(ids) {
  const allowedIds = new Set(getAllowedHomeWidgetsForUser().map(w => w.id));
  const clean = [];
  (Array.isArray(ids) ? ids : []).forEach(id => {
    if (allowedIds.has(id) && !clean.includes(id)) {
      clean.push(id);
    }
  });
  try {
    localStorage.setItem(getHomeWidgetsStorageKey(), JSON.stringify(clean));
  } catch (e) {}
  return clean;
}

function enterHomeEditMode() {
  if (homeEditMode) return;
  homeEditMode = true;
  if (navigator.vibrate) {
    try { navigator.vibrate(35); } catch (e) {}
  }
  renderDashboard();
}

async function exitHomeEditModeAndSave() {
  cleanupHomeDragVisuals();
  homeEditMode = false;
  renderDashboard();
  if (typeof saveUserPrefsToCloud === "function") {
    await saveUserPrefsToCloud();
  }
}

function removeHomeWidget(widgetId, ev) {
  if (ev) {
    ev.preventDefault();
    ev.stopPropagation();
  }
  const curIds = getUserHomeWidgetIds();
  const nextIds = curIds.filter(id => id !== widgetId);
  setUserHomeWidgetIds(nextIds);
  renderDashboard();
}

function addHomeWidgetById(widgetId) {
  const curIds = getUserHomeWidgetIds();
  if (!curIds.includes(widgetId)) {
    curIds.push(widgetId);
    setUserHomeWidgetIds(curIds);
  }
  if (typeof closeAppModal === "function") {
    closeAppModal();
  }
  renderDashboard();
}

function openAddHomeWidgetModal() {
  const allowed = getAllowedHomeWidgetsForUser();
  const activeSet = new Set(getUserHomeWidgetIds());
  const available = allowed.filter(w => !activeSet.has(w.id));

  if (available.length === 0) {
    if (typeof showAlertModal === "function") {
      showAlertModal("Усі доступні для вашої ролі віджети вже додані на Головний екран.", "Немає прихованих віджетів");
    }
    return;
  }

  const listHtml = available.map(w => `
    <button type="button" class="hw-add-item" onclick="addHomeWidgetById('${w.id}')">
      <div>
        <div style="font-size:14px; font-weight:700; color:#0f172a;">${w.icon} ${w.title}</div>
        <div style="font-size:12px; color:#64748b; margin-top:2px;">${w.desc}</div>
      </div>
      <span style="font-size:20px; font-weight:700; color:#16a34a; flex-shrink:0;">+</span>
    </button>`).join("");

  if (typeof openAppModal === "function") {
    openAppModal({
      title: "Додати віджет на Головну",
      maxWidth: "460px",
      bodyHtml: `<div class="hw-add-list">${listHtml}</div>`,
      buttons: [
        { text: "Закрити", type: "gray", onClick: closeAppModal }
      ]
    });
  }
}

function persistOrderFromDomGrid() {
  const grid = document.getElementById("homeWidgetsGrid");
  if (!grid) return;
  const cards = Array.from(grid.querySelectorAll(".home-widget-card[data-widget-id]"));
  const newOrder = cards.map(c => c.getAttribute("data-widget-id")).filter(Boolean);
  if (newOrder.length > 0) {
    setUserHomeWidgetIds(newOrder);
  }
}

/* ============================================================================
   ПЛАВНА АНІМАЦІЯ ПЕРЕТЯГУВАННЯ (FLIP + ЛЕТЮЧА КАРТКА + АВТОПРОКРУТКА)
   ============================================================================ */
function animateGridReorderFLIP(grid, draggedCard, mutateDomFn) {
  const cards = Array.from(grid.querySelectorAll(".home-widget-card[data-widget-id]"));
  const firstRects = new Map();
  cards.forEach(el => {
    if (el !== draggedCard) {
      firstRects.set(el, el.getBoundingClientRect());
    }
  });

  mutateDomFn();

  cards.forEach(el => {
    if (el === draggedCard) return;
    const first = firstRects.get(el);
    if (!first) return;
    const last = el.getBoundingClientRect();
    const dx = first.left - last.left;
    const dy = first.top - last.top;
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      el.style.transition = "none";
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      el.getBoundingClientRect();
      el.style.transition = "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)";
      el.style.transform = "";
      const clearTr = () => {
        el.style.transition = "";
        el.removeEventListener("transitionend", clearTr);
      };
      el.addEventListener("transitionend", clearTr);
    }
  });
}

function startHomeCardDrag(card, pointerId, clientX, clientY) {
  const grid = document.getElementById("homeWidgetsGrid");
  if (!grid || !card) return;

  const rect = card.getBoundingClientRect();
  const ghost = card.cloneNode(true);
  ghost.classList.add("hw-drag-ghost");
  ghost.style.width = rect.width + "px";
  ghost.style.height = rect.height + "px";
  ghost.style.left = rect.left + "px";
  ghost.style.top = rect.top + "px";
  document.body.appendChild(ghost);

  card.classList.add("is-placeholder");
  grid.classList.add("is-dragging-active");

  if (navigator.vibrate) {
    try { navigator.vibrate(25); } catch (e) {}
  }

  homeDragState = {
    card,
    ghost,
    pointerId,
    offsetX: clientX - rect.left,
    offsetY: clientY - rect.top,
    lastClientX: clientX,
    lastClientY: clientY,
    autoScrollRaf: null
  };

  try {
    card.setPointerCapture(pointerId);
  } catch (err) {}

  runHomeAutoScrollLoop();
}

function runHomeAutoScrollLoop() {
  if (!homeDragState) return;
  const y = homeDragState.lastClientY;
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const edgeZone = 85;
  let scrollDelta = 0;

  if (y < edgeZone) {
    const ratio = Math.max(0.15, (edgeZone - y) / edgeZone);
    scrollDelta = -Math.round(14 * ratio);
  } else if (y > vh - edgeZone) {
    const ratio = Math.max(0.15, (y - (vh - edgeZone)) / edgeZone);
    scrollDelta = Math.round(14 * ratio);
  }

  if (scrollDelta !== 0) {
    window.scrollBy(0, scrollDelta);
    updateHomeDragTargetPosition(homeDragState.lastClientX, homeDragState.lastClientY);
  }

  homeDragState.autoScrollRaf = requestAnimationFrame(runHomeAutoScrollLoop);
}

function updateHomeDragTargetPosition(clientX, clientY) {
  if (!homeDragState || !homeDragState.card) return;
  const grid = document.getElementById("homeWidgetsGrid");
  if (!grid) return;

  const draggingCard = homeDragState.card;
  const siblings = Array.from(grid.querySelectorAll(".home-widget-card[data-widget-id]")).filter(c => c !== draggingCard);

  for (let i = 0; i < siblings.length; i++) {
    const target = siblings[i];
    const rect = target.getBoundingClientRect();
    const padX = rect.width * 0.12;
    const padY = rect.height * 0.15;
    const insideX = clientX >= (rect.left + padX) && clientX <= (rect.right - padX);
    const insideY = clientY >= (rect.top + padY) && clientY <= (rect.bottom - padY);

    if (insideX && insideY) {
      const allCards = Array.from(grid.children);
      const dragIdx = allCards.indexOf(draggingCard);
      const targetIdx = allCards.indexOf(target);
      if (dragIdx !== targetIdx) {
        animateGridReorderFLIP(grid, draggingCard, () => {
          if (dragIdx < targetIdx) {
            grid.insertBefore(draggingCard, target.nextSibling);
          } else {
            grid.insertBefore(draggingCard, target);
          }
        });
      }
      break;
    }
  }
}

function cleanupHomeDragVisuals() {
  if (homeLongPressTimer) {
    clearTimeout(homeLongPressTimer);
    homeLongPressTimer = null;
  }
  if (homeDragStartTimer) {
    clearTimeout(homeDragStartTimer);
    homeDragStartTimer = null;
  }
  if (!homeDragState) return;

  if (homeDragState.autoScrollRaf) {
    cancelAnimationFrame(homeDragState.autoScrollRaf);
  }
  if (homeDragState.ghost && homeDragState.ghost.parentNode) {
    homeDragState.ghost.parentNode.removeChild(homeDragState.ghost);
  }
  if (homeDragState.card) {
    homeDragState.card.classList.remove("is-placeholder");
    try {
      homeDragState.card.releasePointerCapture(homeDragState.pointerId);
    } catch (err) {}
  }
  const grid = document.getElementById("homeWidgetsGrid");
  if (grid) {
    grid.classList.remove("is-dragging-active");
  }
  homeDragState = null;
}

function handleHomePointerDown(e) {
  const tabHome = document.getElementById("tabHome");
  if (!tabHome || tabHome.classList.contains("hidden")) return;
  if (e.button !== undefined && e.button !== 0) return;
  if (e.target.closest(".hw-remove-btn")) return;

  const card = e.target.closest(".home-widget-card[data-widget-id]");
  if (!card) return;

  const startX = e.clientX;
  const startY = e.clientY;
  const pointerId = e.pointerId;

  // 1. Звичайний режим: довге утримання (~550 мс) вмикає режим редагування
  if (!homeEditMode) {
    if (homeLongPressTimer) clearTimeout(homeLongPressTimer);
    homeLongPressTimer = setTimeout(() => {
      homeLongPressTimer = null;
      enterHomeEditMode();
    }, 550);

    const cancelLp = (mvEv) => {
      if (mvEv.type === "pointermove") {
        if (Math.abs(mvEv.clientX - startX) < 10 && Math.abs(mvEv.clientY - startY) < 10) return;
      }
      if (homeLongPressTimer) {
        clearTimeout(homeLongPressTimer);
        homeLongPressTimer = null;
      }
      window.removeEventListener("pointermove", cancelLp);
      window.removeEventListener("pointerup", cancelLp);
      window.removeEventListener("pointercancel", cancelLp);
    };

    window.addEventListener("pointermove", cancelLp, { passive: true });
    window.addEventListener("pointerup", cancelLp, { passive: true });
    window.addEventListener("pointercancel", cancelLp, { passive: true });
    return;
  }

  // 2. Режим редагування:
  // Якщо натиснули на спеціальну ручку перетягування (.hw-drag-handle) або мишею на ПК — старт одразу!
  const isHandle = !!e.target.closest(".hw-drag-handle");
  const isMouse = e.pointerType === "mouse";

  if (isHandle || isMouse) {
    e.preventDefault();
    startHomeCardDrag(card, pointerId, startX, startY);
    return;
  }

  // На сенсорному екрані при дотику до тіла картки:
  // Якщо палець одразу поїхав (скрол сторінки вгору/вниз) — дозволяємо вільний скрол!
  // Якщо палець затримався на ~220 мс — картка «піднімається» і починається перетягування!
  if (homeDragStartTimer) clearTimeout(homeDragStartTimer);
  homeDragStartTimer = setTimeout(() => {
    homeDragStartTimer = null;
    window.removeEventListener("pointermove", onPreDragMove);
    window.removeEventListener("pointerup", onPreDragEnd);
    window.removeEventListener("pointercancel", onPreDragEnd);
    startHomeCardDrag(card, pointerId, startX, startY);
  }, 220);

  const onPreDragMove = (mvEv) => {
    if (mvEv.pointerId !== pointerId) return;
    if (Math.abs(mvEv.clientX - startX) > 9 || Math.abs(mvEv.clientY - startY) > 9) {
      // Користувач гортає сторінку — скасовуємо захват картки, щоб скрол працював вільно
      if (homeDragStartTimer) {
        clearTimeout(homeDragStartTimer);
        homeDragStartTimer = null;
      }
      window.removeEventListener("pointermove", onPreDragMove);
      window.removeEventListener("pointerup", onPreDragEnd);
      window.removeEventListener("pointercancel", onPreDragEnd);
    }
  };

  const onPreDragEnd = (endEv) => {
    if (endEv.pointerId !== pointerId) return;
    if (homeDragStartTimer) {
      clearTimeout(homeDragStartTimer);
      homeDragStartTimer = null;
    }
    window.removeEventListener("pointermove", onPreDragMove);
    window.removeEventListener("pointerup", onPreDragEnd);
    window.removeEventListener("pointercancel", onPreDragEnd);
  };

  window.addEventListener("pointermove", onPreDragMove, { passive: true });
  window.addEventListener("pointerup", onPreDragEnd, { passive: true });
  window.addEventListener("pointercancel", onPreDragEnd, { passive: true });
}

function handleHomePointerMove(e) {
  if (!homeEditMode || !homeDragState) return;
  if (homeDragState.pointerId !== e.pointerId) return;

  e.preventDefault();
  homeDragState.lastClientX = e.clientX;
  homeDragState.lastClientY = e.clientY;

  if (homeDragState.ghost) {
    const newLeft = e.clientX - homeDragState.offsetX;
    const newTop = e.clientY - homeDragState.offsetY;
    homeDragState.ghost.style.left = newLeft + "px";
    homeDragState.ghost.style.top = newTop + "px";
  }

  updateHomeDragTargetPosition(e.clientX, e.clientY);
}

function handleHomePointerUp(e) {
  if (!homeDragState) return;
  if (homeDragState.pointerId !== e.pointerId) return;

  cleanupHomeDragVisuals();
  persistOrderFromDomGrid();
}

function bindHomeInteractiveEventsOnce() {
  if (homeEventsBound) return;
  homeEventsBound = true;
  document.addEventListener("pointerdown", handleHomePointerDown);
  document.addEventListener("pointermove", handleHomePointerMove, { passive: false });
  document.addEventListener("pointerup", handleHomePointerUp);
  document.addEventListener("pointercancel", handleHomePointerUp);
}

function renderDashboard() {
  bindHomeInteractiveEventsOnce();

  const drafts = (journal || []).filter(j => j.status === "draft").length;
  const badgeEl = document.getElementById("draftBadge");
  if (badgeEl) {
    badgeEl.innerHTML = drafts > 0 ? `<span class="draft-dot-pc" title="Є непроведені документи (${drafts})"></span>` : "";
  }

  const mobBanner = document.getElementById("mobDraftBanner");
  if (mobBanner) {
    mobBanner.innerText = "Є непроведені документи";
    mobBanner.classList.toggle("hidden", drafts === 0);
  }

  const tabHome = document.getElementById("tabHome");
  if (!tabHome) return;

  const allowedWidgets = getAllowedHomeWidgetsForUser();
  const activeIds = getUserHomeWidgetIds();
  const hiddenCount = allowedWidgets.filter(w => !activeIds.includes(w.id)).length;
  const metrics = typeof computeHomeMetrics === "function" ? computeHomeMetrics() : null;

  let headerBarHtml = "";
  if (homeEditMode) {
    headerBarHtml = `
      <div class="home-dash-header">
        <div class="home-edit-toolbar">
          <button type="button" class="home-edit-add-btn" onclick="openAddHomeWidgetModal()" ${hiddenCount === 0 ? "disabled" : ""}>+ Додати${hiddenCount > 0 ? ` (${hiddenCount})` : ""}</button>
          <span class="home-edit-toolbar-title">Тягніть за ⠿ або утримуйте картку</span>
          <button type="button" class="home-edit-done-btn" onclick="exitHomeEditModeAndSave()">Готово</button>
        </div>
      </div>`;
  } else {
    headerBarHtml = `
      <div class="home-dash-header">
        <span class="home-dash-hint">Утримуйте картку, щоб змінити порядок</span>
        <button type="button" class="home-edit-gear-btn" onclick="enterHomeEditMode()">⚙ Налаштувати</button>
      </div>`;
  }

  let cardsHtml = "";
  if (activeIds.length === 0 || !metrics) {
    cardsHtml = `
      <div class="card" style="text-align:center; padding:24px 16px;">
        <div style="font-size:15px; font-weight:700; color:#334155; margin-bottom:6px;">На Головній сторінці зараз немає віджетів</div>
        <div style="font-size:13px; color:#64748b; margin-bottom:12px;">Натисніть кнопку нижче, щоб обрати потрібні показники.</div>
        <button type="button" class="btn btn-blue" onclick="enterHomeEditMode(); openAddHomeWidgetModal();">+ Додати віджети</button>
      </div>`;
  } else {
    const items = activeIds.map(id => {
      const inner = typeof buildSingleWidgetInnerHtml === "function" ? buildSingleWidgetInnerHtml(id, metrics) : "";
      if (!inner) return "";
      const removeBtn = homeEditMode
        ? `<button type="button" class="hw-remove-btn" title="Прибрати віджет" onclick="removeHomeWidget('${id}', event)">−</button>`
        : "";
      const dragHandle = homeEditMode
        ? `<span class="hw-drag-handle" title="Потягніть, щоб перемістити">⠿</span>`
        : "";
      return `
        <div class="home-widget-card" data-widget-id="${id}">
          ${removeBtn}
          ${dragHandle}
          ${inner}
        </div>`;
    }).join("");

    cardsHtml = `<div id="homeWidgetsGrid" class="home-widgets-grid${homeEditMode ? " is-edit-mode" : ""}">${items}</div>`;
  }

  tabHome.innerHTML = `
    ${typeof getOpButtonsHtml === "function" ? getOpButtonsHtml("home") : ""}
    ${headerBarHtml}
    ${cardsHtml}`;
}
