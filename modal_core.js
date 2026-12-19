const APP_BADGE_COLORS = [
  { val: "", label: "Без кольору", hex: "#ffffff" },
  { val: "#fef08a", label: "Жовтий", hex: "#fef08a" },
  { val: "#bbf7d0", label: "Зелений", hex: "#bbf7d0" },
  { val: "#bfdbfe", label: "Блакитний", hex: "#bfdbfe" },
  { val: "#fed7aa", label: "Помаранчевий", hex: "#fed7aa" },
  { val: "#fbcfe8", label: "Рожевий", hex: "#fbcfe8" },
  { val: "#e9d5ff", label: "Бузковий", hex: "#e9d5ff" },
  { val: "#99f6e4", label: "Бірюзовий", hex: "#99f6e4" },
  { val: "#e2e8f0", label: "Сірий", hex: "#e2e8f0" }
];

function buildColorSelectHtml(id, selectedVal, extraStyle) {
  const cur = selectedVal || "";
  const bg = cur || "#ffffff";
  const opts = APP_BADGE_COLORS.map(c => {
    const sel = c.val === cur ? "selected" : "";
    return `<option value="${c.val}" style="background:${c.hex}; color:#0f172a;" ${sel}>${c.label}</option>`;
  }).join("");
  return `<select id="${id}" onchange="this.style.background=this.value||'#ffffff'" style="background:${bg}; color:#0f172a; ${extraStyle || ''}">${opts}</select>`;
}

function isMobileDevice() {
  return window.innerWidth <= 768 || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
}

function parseNum(val) {
  if (val === null || val === undefined || val === '') return 0;
  const cleaned = String(val).replace(/\s+/g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function lockBackgroundScroll() {
  document.documentElement.style.overflow = 'hidden';
  document.body.style.overflow = 'hidden';
}

function unlockBackgroundScroll() {
  const mBg = document.getElementById('modalBg');
  const aBg = document.getElementById('appAlertBg');
  const cBg = document.getElementById('appConfirmBg');
  const sBg = document.getElementById('subCalcBg');
  const anyOpen = (mBg && (mBg.classList.contains('open') || mBg.style.display === 'flex'))
    || (aBg && aBg.style.display === 'flex')
    || (cBg && cBg.style.display === 'flex')
    || (sBg && sBg.style.display === 'flex');
  if (!anyOpen) {
    document.documentElement.style.overflow = '';
    document.body.style.overflow = '';
  }
}

function applyCompactModalSize(body, isMob, customMaxWidth) {
  if (!body) return;
  if (isMob) {
    body.style.width = 'calc(100vw - 20px)';
    body.style.maxWidth = customMaxWidth || '420px';
    body.style.minWidth = '0';
    body.style.padding = '16px';
    body.style.maxHeight = '92vh';
    body.style.overflowY = 'auto';
    body.style.boxSizing = 'border-box';
  } else {
    body.style.width = 'fit-content';
    body.style.minWidth = '320px';
    body.style.maxWidth = customMaxWidth || '460px';
    body.style.padding = '20px 22px';
    body.style.maxHeight = '90vh';
    body.style.overflowY = 'auto';
    body.style.boxSizing = 'border-box';
  }
}

function getQuickDateIso(offsetDays) {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function injectQuickDateButtons(container, isMob) {
  if (!container) return;
  const dateInp = container.querySelector('#mDate');
  if (!dateInp || container.querySelector('.mc-quick-dates')) return;

  const rowParent = dateInp.closest('div[style*="justify-content:space-between"]') || dateInp.parentElement;
  if (!rowParent || !rowParent.parentElement) return;

  const wrap = document.createElement('div');
  wrap.className = 'mc-quick-dates';
  wrap.style.cssText = 'display:flex; gap:6px; margin:-4px 0 10px 0; justify-content:flex-end;';

  const presets = [
    { label: 'Позавчора', offset: -2 },
    { label: 'Вчора', offset: -1 },
    { label: 'Сьогодні', offset: 0 }
  ];

  const updateActiveStyles = () => {
    const curVal = dateInp.value;
    wrap.querySelectorAll('button').forEach(b => {
      const isAct = b.dataset.iso === curVal;
      b.style.background = isAct ? '#2563eb' : '#f1f5f9';
      b.style.color = isAct ? '#ffffff' : '#334155';
      b.style.borderColor = isAct ? '#1d4ed8' : '#cbd5e1';
    });
  };

  presets.forEach(p => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.iso = getQuickDateIso(p.offset);
    btn.textContent = p.label;
    btn.style.cssText = isMob
      ? 'padding:6px 10px; font-size:13px; font-weight:600; border:1px solid #cbd5e1; border-radius:6px; cursor:pointer;'
      : 'padding:4px 9px; font-size:12px; font-weight:600; border:1px solid #cbd5e1; border-radius:5px; cursor:pointer;';
    btn.onclick = () => {
      dateInp.value = btn.dataset.iso;
      dateInp.dispatchEvent(new Event('change', { bubbles: true }));
      updateActiveStyles();
    };
    wrap.appendChild(btn);
  });

  dateInp.addEventListener('change', updateActiveStyles);
  rowParent.insertAdjacentElement('afterend', wrap);
  updateActiveStyles();
}

function openAppModal(opts) {
  const bg = document.getElementById('modalBg');
  const body = document.getElementById('modalBody');
  if (!bg || !body) return;

  bg.onclick = function(e) {
    if (e.target === bg) e.stopPropagation();
  };
  body.onclick = function(e) {
    e.stopPropagation();
  };

  const isMob = isMobileDevice();
  bg.classList.toggle('is-mobile', isMob);
  body.classList.toggle('is-mobile', isMob);
  applyCompactModalSize(body, isMob, opts.maxWidth);

  const buttons = opts.buttons || [];
  const footerHtml = buttons.length > 0
    ? `<div style="display:flex; gap:8px; margin-top:16px; flex-wrap:wrap;">${buttons.map((b, i) => {
        const cls = b.type === 'green' ? 'btn btn-green'
                  : b.type === 'blue' ? 'btn btn-blue'
                  : b.type === 'red' ? 'btn btn-red'
                  : 'btn btn-gray';
        const primaryAttr = b.primary ? 'data-primary="1"' : '';
        return `<button type="button" class="${cls}" id="mcBtn_${i}" ${primaryAttr}>${b.text}</button>`;
      }).join('')}</div>`
    : '';

  const titleSize = isMob ? '20px' : '18px';
  const titleColorStyle = opts.titleColor ? `color:${opts.titleColor};` : '';
  body.innerHTML = `
    <h3 style="margin-top:0; margin-bottom:14px; font-size:${titleSize}; ${titleColorStyle}">${opts.title || ''}</h3>
    <div class="mc-body">
      ${opts.bodyHtml || ''}
    </div>
    ${footerHtml}
  `;

  buttons.forEach((b, i) => {
    const btnEl = document.getElementById(`mcBtn_${i}`);
    if (btnEl && typeof b.onClick === 'function') {
      btnEl.onclick = b.onClick;
    }
  });

  bg.classList.add('open');
  bg.style.display = 'flex';
  lockBackgroundScroll();

  applyModalFieldRules(body, isMob);
  injectQuickDateButtons(body, isMob);

  if (typeof opts.onOpen === 'function') {
    opts.onOpen(body, isMob);
  }
}

function showAlertModal(message, titleText, onOk) {
  let alertBg = document.getElementById('appAlertBg');
  if (!alertBg) {
    alertBg = document.createElement('div');
    alertBg.id = 'appAlertBg';
    alertBg.style.cssText = 'display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:400; align-items:center; justify-content:center; padding:12px;';
    document.body.appendChild(alertBg);
  }

  const isMob = isMobileDevice();
  const boxWidth = isMob ? 'calc(100vw - 24px)' : '360px';
  const actBtnStyle = isMob ? 'width:100%; padding:13px; font-size:16px;' : 'padding:8px 20px; font-size:14px;';

  alertBg.innerHTML = `
    <div style="background:#fff; border-radius:12px; width:${boxWidth}; max-width:400px; padding:${isMob ? '18px' : '20px'}; box-shadow:0 12px 30px rgba(0,0,0,0.28); box-sizing:border-box;">
      <h3 style="margin-top:0; margin-bottom:10px; font-size:${isMob ? '19px' : '17px'}; color:#dc2626;">${titleText || 'Увага'}</h3>
      <p style="margin:0 0 16px 0; font-size:15px; line-height:1.45; color:#1e293b;">${message || ''}</p>
      <div style="display:flex; justify-content:flex-end;">
        <button type="button" id="appAlertOkBtn" class="btn btn-gray" style="${actBtnStyle}">ОК</button>
      </div>
    </div>
  `;

  alertBg.style.display = 'flex';
  lockBackgroundScroll();
  const okBtn = document.getElementById('appAlertOkBtn');
  if (okBtn) {
    okBtn.onclick = () => {
      closeAlertModal();
      if (typeof onOk === 'function') onOk();
    };
    setTimeout(() => okBtn.focus(), 20);
  }
}

function closeAlertModal() {
  const alertBg = document.getElementById('appAlertBg');
  if (alertBg) alertBg.style.display = 'none';
  unlockBackgroundScroll();
}

function openSubCalcModal(targetInputId, titleText, onApply) {
  let subBg = document.getElementById('subCalcBg');
  if (!subBg) {
    subBg = document.createElement('div');
    subBg.id = 'subCalcBg';
    subBg.style.cssText = 'display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:350; align-items:center; justify-content:center; padding:12px;';
    document.body.appendChild(subBg);
  }

  const isMob = isMobileDevice();
  const targetInp = document.getElementById(targetInputId);
  const startVal = targetInp ? targetInp.value : '';

  const boxWidth = isMob ? 'calc(100vw - 24px)' : '340px';
  const inpFont = isMob ? '22px' : '18px';
  const inpH = isMob ? '52px' : '42px';
  const opBtnStyle = isMob
    ? 'flex:1; height:52px; font-size:24px; font-weight:700; border:1px solid #cbd5e1; background:#e2e8f0; color:#0f172a; border-radius:8px; cursor:pointer;'
    : 'flex:1; height:40px; font-size:18px; font-weight:700; border:1px solid #cbd5e1; background:#e2e8f0; color:#0f172a; border-radius:6px; cursor:pointer;';
  const eqBtnStyle = opBtnStyle.replace('background:#e2e8f0; color:#0f172a;', 'background:#dbeafe; color:#1d4ed8; border-color:#93c5fd;');
  const actBtnStyle = isMob ? 'flex:1; padding:14px; font-size:16px;' : 'flex:1; padding:9px 14px; font-size:14px;';

  subBg.innerHTML = `
    <div id="subCalcBox" style="background:#fff; border-radius:12px; width:${boxWidth}; max-width:380px; padding:${isMob ? '18px' : '20px'}; box-shadow:0 12px 30px rgba(0,0,0,0.25); box-sizing:border-box;">
      <h3 style="margin-top:0; margin-bottom:12px; font-size:${isMob ? '19px' : '17px'};">${titleText || 'Калькулятор'}</h3>
      <input id="subCalcInp" type="text" inputmode="decimal" autocomplete="off" value="${String(startVal).replace(/"/g, '&quot;')}"
        style="width:100%; height:${inpH}; font-size:${inpFont}; font-weight:600; padding:8px 12px; border:1px solid #94a3b8; border-radius:8px; box-sizing:border-box; margin-bottom:12px;">
      <div style="display:flex; gap:8px; margin-bottom:16px;">
        <button type="button" style="${opBtnStyle}" onmousedown="event.preventDefault()" onclick="subCalcPress('+')">+</button>
        <button type="button" style="${opBtnStyle}" onmousedown="event.preventDefault()" onclick="subCalcPress('-')">−</button>
        <button type="button" style="${opBtnStyle}" onmousedown="event.preventDefault()" onclick="subCalcPress('*')">×</button>
        <button type="button" style="${opBtnStyle}" onmousedown="event.preventDefault()" onclick="subCalcPress('/')">÷</button>
        <button type="button" style="${eqBtnStyle}" onmousedown="event.preventDefault()" onclick="subCalcPress('=')">=</button>
      </div>
      <div style="display:flex; gap:8px;">
        <button type="button" id="subCalcOkBtn" class="btn btn-green" style="${actBtnStyle}">ОК</button>
        <button type="button" id="subCalcCancelBtn" class="btn btn-gray" style="${actBtnStyle}">Відміна</button>
      </div>
    </div>
  `;

  subBg.style.display = 'flex';
  lockBackgroundScroll();
  const cInp = document.getElementById('subCalcInp');
  if (cInp) {
    cInp.addEventListener('input', function() {
      const cleaned = this.value.replace(/\./g, ',').replace(/[^0-9,+\-*/\s]/g, '');
      if (this.value !== cleaned) this.value = cleaned;
    });
    setTimeout(() => cInp.focus(), 20);
  }

  document.getElementById('subCalcOkBtn').onclick = () => {
    const res = evalMoveExpr(cInp ? cInp.value : '');
    if (targetInp) {
      targetInp.value = res > 0 ? String(res).replace('.', ',') : '';
    }
    closeSubCalcModal();
    if (typeof onApply === 'function') onApply();
  };
  document.getElementById('subCalcCancelBtn').onclick = closeSubCalcModal;
}

function subCalcPress(ch) {
  const inp = document.getElementById('subCalcInp');
  if (!inp) return;
  if (ch === '=') {
    const res = evalMoveExpr(inp.value);
    inp.value = res > 0 ? String(res).replace('.', ',') : '';
    inp.focus();
    return;
  }
  const v = inp.value;
  if (!v && ch !== '-') {
    inp.focus();
    return;
  }
  if (/[+\-*/]$/.test(v)) {
    inp.value = v.slice(0, -1) + ch;
  } else {
    inp.value = v + ch;
  }
  inp.focus();
}

function closeSubCalcModal() {
  const subBg = document.getElementById('subCalcBg');
  if (subBg) subBg.style.display = 'none';
  unlockBackgroundScroll();
}

function openConfirmModal(opts) {
  const isDanger = opts.danger !== false;
  let confBg = document.getElementById('appConfirmBg');
  if (!confBg) {
    confBg = document.createElement('div');
    confBg.id = 'appConfirmBg';
    confBg.style.cssText = 'display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:380; align-items:center; justify-content:center; padding:12px;';
    document.body.appendChild(confBg);
  }

  const isMob = isMobileDevice();
  const boxWidth = isMob ? 'calc(100vw - 24px)' : '380px';
  const btnStyle = isMob ? 'flex:1; padding:13px; font-size:16px;' : 'padding:8px 16px; font-size:14px;';
  const okCls = isDanger ? 'btn btn-red' : 'btn btn-green';
  const titleColor = isDanger ? '#dc2626' : '#0f172a';

  confBg.innerHTML = `
    <div style="background:#fff; border-radius:12px; width:${boxWidth}; max-width:420px; padding:${isMob ? '18px' : '20px'}; box-shadow:0 12px 30px rgba(0,0,0,0.28); box-sizing:border-box;">
      <h3 style="margin-top:0; margin-bottom:10px; font-size:${isMob ? '19px' : '17px'}; color:${titleColor};">${opts.title || 'Підтвердження дії'}</h3>
      <p style="margin:0 0 16px 0; font-size:15px; line-height:1.45; color:#1e293b;">${opts.message || ''}</p>
      <div style="display:flex; gap:8px; justify-content:flex-end;">
        <button type="button" id="appConfOkBtn" class="${okCls}" style="${btnStyle}">${opts.okText || 'Так'}</button>
        <button type="button" id="appConfCancelBtn" class="btn btn-gray" style="${btnStyle}">${opts.cancelText || 'Відміна'}</button>
      </div>
    </div>
  `;

  confBg.style.display = 'flex';
  lockBackgroundScroll();
  document.getElementById('appConfOkBtn').onclick = async () => {
    closeConfirmModal();
    if (typeof opts.onConfirm === 'function') {
      await opts.onConfirm();
    }
  };
  document.getElementById('appConfCancelBtn').onclick = () => {
    closeConfirmModal();
    if (typeof opts.onCancel === 'function') {
      opts.onCancel();
    }
  };
}

function closeConfirmModal() {
  const confBg = document.getElementById('appConfirmBg');
  if (confBg) confBg.style.display = 'none';
  unlockBackgroundScroll();
}

function closeAppModal() {
  const bg = document.getElementById('modalBg');
  if (bg) {
    bg.classList.remove('open');
    bg.style.display = '';
  }
  closeSubCalcModal();
  closeConfirmModal();
  closeAlertModal();
  unlockBackgroundScroll();
}

function applyModalFieldRules(container, isMob) {
  if (!container) return;
  const mob = typeof isMob === 'boolean' ? isMob : isMobileDevice();

  container.querySelectorAll('label').forEach(lbl => {
    if (!lbl.querySelector('input[type="checkbox"]')) {
      lbl.style.fontSize = mob ? '16px' : '15px';
    }
  });

  container.querySelectorAll('input, select, textarea').forEach(el => {
    if (el.type === 'hidden' || el.type === 'checkbox') return;
    if (el.hasAttribute('placeholder')) el.removeAttribute('placeholder');
    el.setAttribute('autocomplete', 'off');
    el.style.fontSize = mob ? '17px' : '15px';
    el.style.padding = mob ? '11px 12px' : '8px 10px';
    el.style.minHeight = mob ? '46px' : '38px';
    el.style.boxSizing = 'border-box';
  });

  container.querySelectorAll('button.btn').forEach(btn => {
    if (btn.style.width === '100%') return;
    btn.style.fontSize = mob ? '16px' : '14px';
    btn.style.padding = mob ? '12px 16px' : '9px 14px';
    if (mob) {
      btn.style.flex = '1 1 auto';
      btn.style.textAlign = 'center';
    }
  });

  container.querySelectorAll('input[type="number"], input.num-only').forEach(inp => {
    const rawVal = inp.value;
    if (inp.type !== 'text') inp.type = 'text';
    inp.setAttribute('inputmode', 'decimal');
    inp.classList.add('mc-num-input');

    if (rawVal === '0' || rawVal === '0.00' || rawVal === '0.0' || rawVal === '0,00' || rawVal === '0,0') {
      inp.value = '';
    } else if (rawVal && rawVal.includes('.')) {
      inp.value = rawVal.replace('.', ',');
    }

    if (!inp.dataset.mcBound) {
      inp.dataset.mcBound = '1';

      inp.addEventListener('focus', function() {
        if (this.value === '0') {
          this.value = '';
        } else if (this.value.length > 0) {
          setTimeout(() => this.select(), 10);
        }
      });

      inp.addEventListener('input', function() {
        let v = this.value.replace(/\./g, ',');
        const allowNeg = this.dataset.allowNegative === '1';
        v = v.replace(allowNeg ? /[^0-9,-]/g : /[^0-9,]/g, '');
        const parts = v.split(',');
        if (parts.length > 2) {
          v = parts[0] + ',' + parts.slice(1).join('');
        }
        if (this.value !== v) {
          this.value = v;
        }
      });
    }
  });
}

function triggerModalOk(container) {
  const primaryBtn = container.querySelector('[data-primary="1"]')
    || container.querySelector('.btn-green, .btn-blue, .btn-primary');
  if (primaryBtn && !primaryBtn.disabled) {
    primaryBtn.click();
  }
}

function triggerModalCancel(container) {
  const cancelBtn = Array.from(container.querySelectorAll('button')).find(
    b => b.textContent.trim().toLowerCase() === 'відміна'
  );
  if (cancelBtn) {
    cancelBtn.click();
  } else if (typeof closeModal === 'function') {
    closeModal();
  } else {
    closeAppModal();
  }
}

document.addEventListener('keydown', (e) => {
  const alertBg = document.getElementById('appAlertBg');
  if (alertBg && alertBg.style.display === 'flex') {
    if (e.key === 'Escape' || e.key === 'Enter') {
      e.preventDefault();
      const okBtn = document.getElementById('appAlertOkBtn');
      if (okBtn) okBtn.click();
    }
    return;
  }

  const confBg = document.getElementById('appConfirmBg');
  if (confBg && confBg.style.display === 'flex') {
    if (e.key === 'Escape') {
      e.preventDefault();
      const cBtn = document.getElementById('appConfCancelBtn');
      if (cBtn) cBtn.click();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const okBtn = document.getElementById('appConfOkBtn');
      if (okBtn) okBtn.click();
    }
    return;
  }

  const subBg = document.getElementById('subCalcBg');
  if (subBg && subBg.style.display === 'flex') {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeSubCalcModal();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const okBtn = document.getElementById('subCalcOkBtn');
      if (okBtn) okBtn.click();
    }
    return;
  }

  const bg = document.getElementById('modalBg');
  if (!bg) return;
  const isVisible = bg.classList.contains('open') || bg.style.display === 'flex' || bg.style.display === 'block';
  if (!isVisible) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    triggerModalCancel(bg);
  } else if (e.key === 'Enter') {
    if (document.activeElement && document.activeElement.tagName === 'TEXTAREA') return;
    e.preventDefault();
    triggerModalOk(bg);
  }
});

document.addEventListener('DOMContentLoaded', () => {
  const bg = document.getElementById('modalBg');
  if (!bg) return;

  bg.removeAttribute('onclick');
  ['click', 'mousedown', 'touchstart'].forEach(evtName => {
    bg.addEventListener(evtName, (e) => {
      if (e.target === bg) {
        e.stopPropagation();
        e.preventDefault();
      }
    }, true);
  });
  bg.addEventListener('touchmove', (e) => {
    if (e.target === bg) {
      e.preventDefault();
    }
  }, { passive: false });
});
