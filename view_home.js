let isMobileDraftsView = false;
let homeEditMode = false;
let homeLongPressTimer = null;
let homeDragStartTimer = null;
let homeDragState = null;
let homeEventsBound = false;
let homeLastSwapTime = 0;
let homeGridResizeBound = false;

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

function isHomeMobileView() {
  if (typeof isMobileDevice === "function") return !!isMobileDevice();
  return window.innerWidth <= 768;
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
      "op_btn_kasa",
      "op_btn_expense",
      "op_btn_move",
      "op_btn_buy",
      "widget_cash_outlets",
      "widget_debts_summary",
      "widget_pulse",
      "widget_cash_holders",
      "widget_stock",
      "widget_control"
    ];
  }
  return [
    "op_btn_kasa",
    "op_btn_expense",
    "op_btn_move",
    "op_btn_buy",
    "widget_cash_outlets",
    "widget_control",
    "widget_cash_holders",
    "widget_stock",
    "widget_pulse"
  ];
}

function getHomeWidgetsStorageKey(forMobile) {
  const uid = (curUser && curUser.id) ? curUser.id : "default";
  const isMob = (typeof forMobile === "boolean") ? forMobile : isHomeMobileView();
  return isMob ? `home_widgets_mob_${uid}` : `home_widgets_pc_${uid}`;
}

function getUserHomeWidgetIds(forMobile) {
  const allowedIds = new Set(getAllowedHomeWidgetsForUser().map(w => w.id));
  const defaults = getDefaultHomeWidgetIds().filter(id => allowedIds.has(id));
  const key = getHomeWidgetsStorageKey(forMobile);

  try {
    const raw = localStorage.getItem(key);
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

function setUserHomeWidgetIds(ids, forMobile) {
  const allowedIds = new Set(getAllowedHomeWidgetsForUser().map(w => w.id));
  const clean = [];
  (Array.isArray(ids) ? ids : []).forEach(id => {
    if (allowedIds.has(id) && !clean.includes(id)) {
      clean.push(id);
    }
  });
  const key = getHomeWidgetsStorageKey(forMobile);
  try {
    localStorage.setItem(key, JSON.stringify(clean));
  } catch (e) {}
  return clean;
}

function recalculateHomeSquareGrid() {
  const grid = document.getElementById("homeWidgetsGrid");
  if (!grid) return;

  const isMob = isHomeMobileView();
  const cols = isMob ? 4 : 12;
  const gap = isMob ? 8 : 10;
  const totalWidth = grid.clientWidth;

  if (!totalWidth || totalWidth <= 0) return;

  const cellSize = Math.max(36, Math.floor((totalWidth - gap * (cols - 1)) / cols));
  grid.style.setProperty("--hw-cols", String(cols));
  grid.style.setProperty("--hw-gap", gap + "px");
  grid.style.setProperty("--hw-cell", cellSize + "px");
  grid.style.gridAutoRows = cellSize + "px";
}

function bindHomeGridResizeOnce() {
  if (homeGridResizeBound) return;
  homeGridResizeBound = true;
  window.addEventListener("resize", () => {
    recalculateHomeSquareGrid();
  });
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
      showAlertModal("Усі доступні для вашої ролі віджети та кнопки вже додані на цей екран.", "Немає прихованих віджетів");
    }
    return;
  }

  const infoWidgets = available.filter(w => w.size !== "1x1");
  const btnWidgets = available.filter(w => w.size === "1x1");

  const renderItem = (w) => {
    const dimLabel = (w.size || "4x2").replace("x", "×");
    return `
      <button type="button" class="hw-add-item" onclick="addHomeWidgetById('${w.id}')">
        <div>
          <div style="font-size:14px; font-weight:700; color:#0f172a;">${w.icon} ${w.title} <span style="font-size:11px; font-weight:700; color:#2563eb; background:#dbeafe; padding:1px 6px; border-radius:4px; margin-left:4px;">${dimLabel}</span></div>
          <div style="font-size:12px; color:#64748b; margin-top:2px;">${w.desc}</div>
        </div>
        <span style="font-size:20px; font-weight:700; color:#16a34a; flex-shrink:0;">+</span>
      </button>`;
  };

  let bodyHtml = `<div class="hw-add-list">`;
  if (infoWidgets.length > 0) {
    bodyHtml += `<div style="font-size:12px; font-weight:700; color:#475569; text-transform:uppercase; margin-top:2px;">Інформаційні віджети</div>`;
    bodyHtml += infoWidgets.map(renderItem).join("");
  }
  if (btnWidgets.length > 0) {
    bodyHtml += `<div style="font-size:12px; font-weight:700; color:#475569; text-transform:uppercase; margin-top:${infoWidgets.length > 0 ? '8px' : '2px'};">Кнопки швидких операцій (1×1)</div>`;
    bodyHtml += btnWidgets.map(renderItem).join("");
  }
  bodyHtml += `</div>`;

  if (typeof openAppModal === "function") {
    const deviceTitle = isHomeMobileView() ? "Телефон" : "Комп'ютер";
    openAppModal({
      title: `Додати на Головну (${deviceTitle})`,
      maxWidth: "460px",
      bodyHtml,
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
   СТАБІЛЬНА АНІМАЦІЯ ПЕРЕТЯГУВАННЯ (БЕЗ ДЬОРГАННЯ)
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
      el.style.transition = "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)";
      el.style.transform = "";
      const clearTr = () => {
        el.style.transition = "";
        el.removeEventListener("transitionend", clearTr);
      };
      el.addEventListener("transitionend", clearTr);
    }
  });
}

function startHomeCardDrag(card, pointerId, clientX, clientY, isTouch) {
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
    try { navigator.vibrate(30); } catch (e) {}
  }

  homeLastSwapTime = Date.now();
  homeDragState = {
    card,
    ghost,
    pointerId,
    isTouch: !!isTouch,
    offsetX: clientX - rect.left,
    offsetY: clientY - rect.top,
    lastClientX: clientX,
    lastClientY: clientY,
    autoScrollRaf: null
  };

  if (!isTouch) {
    try {
      card.setPointerCapture(pointerId);
    } catch (err) {}
  }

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
    scrollDelta = -Math.round(13 * ratio);
  } else if (y > vh - edgeZone) {
    const ratio = Math.max(0.15, (y - (vh - edgeZone)) / edgeZone);
    scrollDelta = Math.round(13 * ratio);
  }

  if (scrollDelta !== 0) {
    window.scrollBy(0, scrollDelta);
    updateHomeDragTargetPosition(homeDragState.lastClientX, homeDragState.lastClientY);
  }

  homeDragState.autoScrollRaf = requestAnimationFrame(runHomeAutoScrollLoop);
}

function updateHomeDragTargetPosition(clientX, clientY) {
  if (!homeDragState || !homeDragState.card) return;

  const now = Date.now();
  if (now - homeLastSwapTime < 260) return;

  const grid = document.getElementById("homeWidgetsGrid");
  if (!grid) return;

  const draggingCard = homeDragState.card;
  const allCards = Array.from(grid.querySelectorAll(".home-widget-card[data-widget-id]"));
  const dragIdx = allCards.indexOf(draggingCard);
  if (dragIdx < 0) return;

  for (let i = 0; i < allCards.length; i++) {
    const target = allCards[i];
    if (target === draggingCard) continue;

    const rect = target.getBoundingClientRect();
    const marginX = rect.width * 0.18;
    const marginY = rect.height * 0.18;
    const inCenterX = clientX >= (rect.left + marginX) && clientX <= (rect.right - marginX);
    const inCenterY = clientY >= (rect.top + marginY) && clientY <= (rect.bottom - marginY);

    if (inCenterX && inCenterY) {
      homeLastSwapTime = now;
      animateGridReorderFLIP(grid, draggingCard, () => {
        if (dragIdx < i) {
          grid.insertBefore(draggingCard, target.nextSibling);
        } else {
          grid.insertBefore(draggingCard, target);
        }
      });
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

/* ============================================================================
   СЕНСОРНІ ПОДІЇ (ТЕЛЕФОН):
   - Швидкий свайп вгору/вниз = плавна прокрутка сторінки
   - Утримання пальця (~260 мс) = старт перетягування
   ============================================================================ */
function handleHomeTouchStart(e) {
  const tabHome = document.getElementById("tabHome");
  if (!tabHome || tabHome.classList.contains("hidden")) return;
  if (!e.touches || e.touches.length !== 1) return;
  if (e.target.closest(".hw-remove-btn")) return;

  const card = e.target.closest(".home-widget-card[data-widget-id]");
  if (!card) return;

  const touch = e.touches[0];
  const startX = touch.clientX;
  const startY = touch.clientY;
  const touchId = touch.identifier;

  if (!homeEditMode) {
    if (homeLongPressTimer) clearTimeout(homeLongPressTimer);
    homeLongPressTimer = setTimeout(() => {
      homeLongPressTimer = null;
      enterHomeEditMode();
    }, 550);

    const cancelLp = (mvEv) => {
      if (mvEv.type === "touchmove" && mvEv.touches && mvEv.touches[0]) {
        const dx = Math.abs(mvEv.touches[0].clientX - startX);
        const dy = Math.abs(mvEv.touches[0].clientY - startY);
        if (dx < 10 && dy < 10) return;
      }
      if (homeLongPressTimer) {
        clearTimeout(homeLongPressTimer);
        homeLongPressTimer = null;
      }
      window.removeEventListener("touchmove", cancelLp);
      window.removeEventListener("touchend", cancelLp);
      window.removeEventListener("touchcancel", cancelLp);
    };

    window.addEventListener("touchmove", cancelLp, { passive: true });
    window.addEventListener("touchend", cancelLp, { passive: true });
    window.addEventListener("touchcancel", cancelLp, { passive: true });
    return;
  }

  if (homeDragStartTimer) clearTimeout(homeDragStartTimer);
  homeDragStartTimer = setTimeout(() => {
    homeDragStartTimer = null;
    window.removeEventListener("touchmove", onPreTouchMove);
    window.removeEventListener("touchend", onPreTouchEnd);
    window.removeEventListener("touchcancel", onPreTouchEnd);
    startHomeCardDrag(card, touchId, startX, startY, true);
  }, 260);

  const onPreTouchMove = (mvEv) => {
    const t = Array.from(mvEv.touches || []).find(item => item.identifier === touchId);
    if (!t) return;
    if (Math.abs(t.clientX - startX) > 8 || Math.abs(t.clientY - startY) > 8) {
      if (homeDragStartTimer) {
        clearTimeout(homeDragStartTimer);
        homeDragStartTimer = null;
      }
      window.removeEventListener("touchmove", onPreTouchMove);
      window.removeEventListener("touchend", onPreTouchEnd);
      window.removeEventListener("touchcancel", onPreTouchEnd);
    }
  };

  const onPreTouchEnd = () => {
    if (homeDragStartTimer) {
      clearTimeout(homeDragStartTimer);
      homeDragStartTimer = null;
    }
    window.removeEventListener("touchmove", onPreTouchMove);
    window.removeEventListener("touchend", onPreTouchEnd);
    window.removeEventListener("touchcancel", onPreTouchEnd);
  };

  window.addEventListener("touchmove", onPreTouchMove, { passive: true });
  window.addEventListener("touchend", onPreTouchEnd, { passive: true });
  window.addEventListener("touchcancel", onPreTouchEnd, { passive: true });
}

function handleHomeTouchMove(e) {
  if (!homeEditMode || !homeDragState || !homeDragState.isTouch) return;
  const t = Array.from(e.touches || []).find(item => item.identifier === homeDragState.pointerId);
  if (!t) return;

  e.preventDefault();
  homeDragState.lastClientX = t.clientX;
  homeDragState.lastClientY = t.clientY;

  if (homeDragState.ghost) {
    homeDragState.ghost.style.left = (t.clientX - homeDragState.offsetX) + "px";
    homeDragState.ghost.style.top = (t.clientY - homeDragState.offsetY) + "px";
  }

  updateHomeDragTargetPosition(t.clientX, t.clientY);
}

function handleHomeTouchEnd() {
  if (!homeDragState || !homeDragState.isTouch) return;
  cleanupHomeDragVisuals();
  persistOrderFromDomGrid();
}

/* ============================================================================
   ПОДІЇ МИШІ (ПК)
   ============================================================================ */
function handleHomeMouseDown(e) {
  const tabHome = document.getElementById("tabHome");
  if (!tabHome || tabHome.classList.contains("hidden")) return;
  if (e.button !== 0) return;
  if (e.target.closest(".hw-remove-btn")) return;

  const card = e.target.closest(".home-widget-card[data-widget-id]");
  if (!card) return;

  const startX = e.clientX;
  const startY = e.clientY;

  if (!homeEditMode) {
    if (homeLongPressTimer) clearTimeout(homeLongPressTimer);
    homeLongPressTimer = setTimeout(() => {
      homeLongPressTimer = null;
      enterHomeEditMode();
    }, 550);

    const cancelLp = (mvEv) => {
      if (mvEv.type === "mousemove") {
        if (Math.abs(mvEv.clientX - startX) < 8 && Math.abs(mvEv.clientY - startY) < 8) return;
      }
      if (homeLongPressTimer) {
        clearTimeout(homeLongPressTimer);
        homeLongPressTimer = null;
      }
      window.removeEventListener("mousemove", cancelLp);
      window.removeEventListener("mouseup", cancelLp);
    };

    window.addEventListener("mousemove", cancelLp);
    window.addEventListener("mouseup", cancelLp);
    return;
  }

  e.preventDefault();
  startHomeCardDrag(card, 1, startX, startY, false);
}

function handleHomeMouseMove(e) {
  if (!homeEditMode || !homeDragState || homeDragState.isTouch) return;
  e.preventDefault();
  homeDragState.lastClientX = e.clientX;
  homeDragState.lastClientY = e.clientY;

  if (homeDragState.ghost) {
    homeDragState.ghost.style.left = (e.clientX - homeDragState.offsetX) + "px";
    homeDragState.ghost.style.top = (e.clientY - homeDragState.offsetY) + "px";
  }

  updateHomeDragTargetPosition(e.clientX, e.clientY);
}

function handleHomeMouseUp() {
  if (!homeDragState || homeDragState.isTouch) return;
  cleanupHomeDragVisuals();
  persistOrderFromDomGrid();
}

function bindHomeInteractiveEventsOnce() {
  if (homeEventsBound) return;
  homeEventsBound = true;

  document.addEventListener("touchstart", handleHomeTouchStart, { passive: true });
  document.addEventListener("touchmove", handleHomeTouchMove, { passive: false });
  document.addEventListener("touchend", handleHomeTouchEnd, { passive: true });
  document.addEventListener("touchcancel", handleHomeTouchEnd, { passive: true });

  document.addEventListener("mousedown", handleHomeMouseDown);
  document.addEventListener("mousemove", handleHomeMouseMove);
  document.addEventListener("mouseup", handleHomeMouseUp);
}

function parseWidgetSpan(sizeStr) {
  const m = String(sizeStr || "4x2").toLowerCase().match(/^(\d+)x(\d+)$/);
  if (!m) return { w: 4, h: 2 };
  return { w: Math.max(1, +m[1]), h: Math.max(1, +m[2]) };
}

function renderDashboard() {
  bindHomeInteractiveEventsOnce();
  bindHomeGridResizeOnce();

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

  const isMob = isHomeMobileView();
  const allowedWidgets = getAllowedHomeWidgetsForUser();
  const activeIds = getUserHomeWidgetIds(isMob);
  const hiddenCount = allowedWidgets.filter(w => !activeIds.includes(w.id)).length;
  const metrics = typeof computeHomeMetrics === "function" ? computeHomeMetrics() : null;

  let headerBarHtml = "";
  if (homeEditMode) {
    const devLabel = isMob ? "Телефон" : "ПК";
    headerBarHtml = `
      <div class="home-dash-header">
        <div class="home-edit-toolbar">
          <button type="button" class="home-edit-add-btn" onclick="openAddHomeWidgetModal()" ${hiddenCount === 0 ? "disabled" : ""}>+ Додати${hiddenCount > 0 ? ` (${hiddenCount})` : ""}</button>
          <span class="home-edit-toolbar-title">Екран: ${devLabel}</span>
          <button type="button" class="home-edit-done-btn" onclick="exitHomeEditModeAndSave()">Готово</button>
        </div>
      </div>`;
  }

  let cardsHtml = "";
  if (activeIds.length === 0 || !metrics) {
    cardsHtml = `
      <div class="card" style="text-align:center; padding:24px 16px;">
        <div style="font-size:15px; font-weight:700; color:#334155; margin-bottom:6px;">На Головній сторінці немає віджетів</div>
        <button type="button" class="btn btn-blue" onclick="enterHomeEditMode(); openAddHomeWidgetModal();">+ Додати віджети</button>
      </div>`;
  } else {
    const items = activeIds.map(id => {
      const def = typeof getHomeWidgetDefById === "function" ? getHomeWidgetDefById(id) : null;
      const inner = typeof buildSingleWidgetInnerHtml === "function" ? buildSingleWidgetInnerHtml(id, metrics) : "";
      if (!inner || !def) return "";

      const sizeStr = typeof resolveWidgetSizeForDevice === "function"
        ? resolveWidgetSizeForDevice(def, isMob)
        : (def.size || "4x2");
      const span = parseWidgetSpan(sizeStr);
      const isBtn1x1 = (span.w === 1 && span.h === 1);
      const isCompact2x2 = (span.w <= 2 && span.h <= 2 && !isBtn1x1);

      const extraCls = isBtn1x1
        ? "hw-size-btn1x1"
        : (isCompact2x2 ? "hw-size-compact" : "hw-size-wide");

      const spanStyle = `grid-column: span ${span.w}; grid-row: span ${span.h};`;
      const removeBtn = homeEditMode
        ? `<button type="button" class="hw-remove-btn" title="Прибрати" onclick="removeHomeWidget('${id}', event)">−</button>`
        : "";

      return `
        <div class="home-widget-card ${extraCls}" data-widget-id="${id}" style="${spanStyle}">
          ${removeBtn}
          ${inner}
        </div>`;
    }).join("");

    const gridColsCls = isMob ? "hw-grid-4" : "hw-grid-12";
    cardsHtml = `<div id="homeWidgetsGrid" class="home-widgets-grid ${gridColsCls}${homeEditMode ? " is-edit-mode" : ""}">${items}</div>`;
  }

  tabHome.innerHTML = `
    ${headerBarHtml}
    ${cardsHtml}`;

  requestAnimationFrame(() => {
    recalculateHomeSquareGrid();
  });
}
