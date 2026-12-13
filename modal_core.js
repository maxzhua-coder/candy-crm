function isMobileDevice() {
  return window.innerWidth <= 768 || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
}

function parseNum(val) {
  if (val === null || val === undefined || val === '') return 0;
  const cleaned = String(val).replace(/\s+/g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function openAppModal(opts) {
  let overlay = document.getElementById('modalOverlay') || document.getElementById('modalBackdrop');
  let box = document.getElementById('modalContent') || document.getElementById('modalBox');

  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'modalOverlay';
    overlay.className = 'modal-overlay';
    overlay.innerHTML = '<div id="modalContent" class="modal-box"></div>';
    document.body.appendChild(overlay);
    box = document.getElementById('modalContent');
  }

  overlay.onclick = function(e) {
    if (e.target === overlay) {
      e.stopPropagation();
    }
  };
  if (box) {
    box.onclick = function(e) {
      e.stopPropagation();
    };
  }

  const isMob = isMobileDevice();
  overlay.classList.toggle('is-mobile', isMob);
  if (box) box.classList.toggle('is-mobile', isMob);

  const buttons = opts.buttons || [];
  const footerHtml = buttons.length > 0
    ? `<div class="mc-footer">${buttons.map((b, i) => {
        const cls = b.type === 'green' ? 'btn-green'
                  : b.type === 'blue' ? 'btn-blue'
                  : b.type === 'red' ? 'btn-red'
                  : 'btn-gray';
        const primaryAttr = b.primary ? 'data-primary="1"' : '';
        return `<button type="button" class="${cls}" id="mcBtn_${i}" ${primaryAttr}>${b.text}</button>`;
      }).join('')}</div>`
    : '';

  box.innerHTML = `
    <div class="mc-header">
      <h3 class="mc-title">${opts.title || ''}</h3>
    </div>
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

  overlay.style.display = 'flex';
  overlay.classList.remove('hidden');

  applyModalFieldRules(box);

  if (typeof opts.onOpen === 'function') {
    opts.onOpen(box, isMob);
  }
}

function closeAppModal() {
  const overlay = document.getElementById('modalOverlay') || document.getElementById('modalBackdrop');
  if (overlay) {
    overlay.style.display = 'none';
    overlay.classList.add('hidden');
  }
}

window.closeModal = closeAppModal;

function applyModalFieldRules(container) {
  if (!container) return;

  container.querySelectorAll('input, textarea').forEach(el => {
    el.removeAttribute('placeholder');
    el.setAttribute('autocomplete', 'off');
  });

  container.querySelectorAll('input[type="number"], input.num-only').forEach(inp => {
    const rawVal = inp.value;
    inp.type = 'text';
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
    || container.querySelector('.btn-green, .btn-primary, button[style*="16a34a"]');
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
  } else {
    closeAppModal();
  }
}

document.addEventListener('keydown', (e) => {
  const overlay = document.getElementById('modalOverlay') || document.getElementById('modalBackdrop');
  if (!overlay) return;
  const isVisible = overlay.style.display !== 'none' && !overlay.classList.contains('hidden');
  if (!isVisible) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    triggerModalCancel(overlay);
  } else if (e.key === 'Enter') {
    if (document.activeElement && document.activeElement.tagName === 'TEXTAREA') return;
    e.preventDefault();
    triggerModalOk(overlay);
  }
});

document.addEventListener('DOMContentLoaded', () => {
  const targets = [document.getElementById('modalOverlay'), document.getElementById('modalBackdrop')].filter(Boolean);
  targets.forEach(overlay => {
    ['click', 'mousedown', 'touchstart'].forEach(evtName => {
      overlay.addEventListener(evtName, (e) => {
        if (e.target === overlay) {
          e.stopPropagation();
          e.preventDefault();
        }
      }, true);
    });

    const observer = new MutationObserver(() => {
      const isVisible = overlay.style.display !== 'none' && !overlay.classList.contains('hidden');
      if (isVisible) {
        overlay.classList.toggle('is-mobile', isMobileDevice());
        applyModalFieldRules(overlay);
      }
    });
    observer.observe(overlay, { attributes: true, attributeFilter: ['style', 'class'], childList: true, subtree: true });
  });
});
