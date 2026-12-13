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

function applyCompactModalSize(body, isMob, customMaxWidth) {
  if (!body) return;
  if (isMob) {
    body.style.width = 'calc(100vw - 24px)';
    body.style.maxWidth = customMaxWidth || '380px';
    body.style.minWidth = '0';
    body.style.padding = '14px';
    body.style.maxHeight = '90vh';
    body.style.overflowY = 'auto';
    body.style.boxSizing = 'border-box';
  } else {
    body.style.width = 'fit-content';
    body.style.minWidth = '280px';
    body.style.maxWidth = customMaxWidth || '430px';
    body.style.padding = '18px 20px';
    body.style.maxHeight = '90vh';
    body.style.overflowY = 'auto';
    body.style.boxSizing = 'border-box';
  }
}

function openAppModal(opts) {
  const bg = document.getElementById('modalBg');
  const body = document.getElementById('modalBody');
  if (!bg || !body) return;

  bg.onclick = function(e) {
    if (e.target === bg) {
      e.stopPropagation();
    }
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
    ? `<div style="display:flex; gap:8px; margin-top:14px; flex-wrap:wrap;">${buttons.map((b, i) => {
        const cls = b.type === 'green' ? 'btn btn-green'
                  : b.type === 'blue' ? 'btn btn-blue'
                  : b.type === 'red' ? 'btn btn-red'
                  : 'btn btn-gray';
        const primaryAttr = b.primary ? 'data-primary="1"' : '';
        return `<button type="button" class="${cls}" id="mcBtn_${i}" ${primaryAttr}>${b.text}</button>`;
      }).join('')}</div>`
    : '';

  body.innerHTML = `
    <h3 style="margin-top:0; margin-bottom:10px; font-size:17px;">${opts.title || ''}</h3>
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

  applyModalFieldRules(body);

  if (typeof opts.onOpen === 'function') {
    opts.onOpen(body, isMob);
  }
}

function closeAppModal() {
  const bg = document.getElementById('modalBg');
  if (bg) {
    bg.classList.remove('open');
    bg.style.display = '';
  }
}

function applyModalFieldRules(container) {
  if (!container) return;

  container.querySelectorAll('input, textarea').forEach(el => {
    if (el.hasAttribute('placeholder')) el.removeAttribute('placeholder');
    el.setAttribute('autocomplete', 'off');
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
});
