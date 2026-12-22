(function () {
  const LOGO_CACHE_KEY = 'avm_brand_logo';
  let currentLogoUrl = localStorage.getItem(LOGO_CACHE_KEY) || '';

  // 1. Inject minimal, premium styles
  if (!document.getElementById('ui-polish-css')) {
    const style = document.createElement('style');
    style.id = 'ui-polish-css';
    style.textContent = `
      /* Minimal Logo Upload Box */
      .logo-upload-box {
        width: 38px;
        height: 38px;
        min-width: 38px;
        border-radius: 10px;
        border: 1.5px dashed #94a3b8;
        background: #f8fafc;
        color: #64748b;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        cursor: pointer;
        overflow: hidden;
        transition: border-color 0.15s ease, background 0.15s ease, transform 0.12s ease;
        flex-shrink: 0;
      }
      .logo-upload-box:active {
        transform: scale(0.95);
      }
      .logo-upload-box span {
        font-size: 9px;
        font-weight: 700;
        letter-spacing: 0.08em;
        line-height: 1;
        user-select: none;
      }
      .logo-upload-box.has-logo {
        border: 1px solid #e2e8f0;
        background: #ffffff;
        padding: 2px;
      }
      .logo-upload-box img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        border-radius: 7px;
        display: block;
      }

      /* Logo Options Mini Modal */
      .logo-modal-bg {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.45);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 9999;
        padding: 20px;
      }
      .logo-modal-card {
        width: 100%;
        max-width: 280px;
        background: #ffffff;
        border-radius: 16px;
        padding: 18px;
        box-shadow: 0 20px 40px rgba(15, 23, 42, 0.18);
        text-align: center;
      }
      .logo-modal-card h4 {
        margin: 0 0 14px;
        font-size: 15px;
        font-weight: 600;
        color: #0f172a;
      }
      .logo-modal-btns {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .logo-modal-btn {
        height: 42px;
        border-radius: 10px;
        border: 1px solid #e2e8f0;
        background: #f8fafc;
        color: #0f172a;
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 600;
        cursor: pointer;
      }
      .logo-modal-btn.primary {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }
      .logo-modal-btn.danger {
        color: #dc2626;
        background: #fef2f2;
        border-color: #fecaca;
      }

      /* Minimal Premium Quick Link Icons (Home & Items tabs) */
      .ql-premium-icon {
        width: 44px !important;
        height: 44px !important;
        border-radius: 13px !important;
        background: #f8fafc !important;
        border: 1px solid #e2e8f0 !important;
        color: #1e293b !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04) !important;
        transition: background 0.15s ease, transform 0.12s ease !important;
        position: relative !important;
        overflow: hidden !important;
      }
      .ql-premium-icon::before,
      .ql-premium-icon::after {
        display: none !important;
        content: none !important;
      }
      .ql-premium-icon.is-accent {
        background: #fef2f2 !important;
        border-color: #fecdd3 !important;
        color: #e11d48 !important;
      }
      button:active .ql-premium-icon {
        transform: scale(0.94);
        background: #f1f5f9 !important;
      }
      .ql-premium-icon svg {
        width: 20px !important;
        height: 20px !important;
        stroke: currentColor !important;
        fill: none !important;
        stroke-width: 1.8 !important;
        stroke-linecap: round !important;
        stroke-linejoin: round !important;
        position: relative !important;
        z-index: 1 !important;
      }
    `;
    document.head.appendChild(style);
  }

  // 2. Replace AVM Rhombus with Uploadable Logo Box
  function setupLogoBox() {
    const header = document.querySelector('#app-shell header') || document.querySelector('header');
    if (!header || document.getElementById('brand-logo-box')) return;

    // Locate the existing AVM rhombus element inside header
    let target = null;
    const candidates = header.querySelectorAll('div, span, svg');
    for (const el of candidates) {
      if (el.textContent && el.textContent.trim().toUpperCase() === 'AVM') {
        target = el;
        // If nested inside a small wrapper (like a rotated rhombus div), grab that wrapper
        if (el.parentElement && el.parentElement !== header && el.parentElement.textContent.trim().toUpperCase() === 'AVM') {
          target = el.parentElement;
        }
        break;
      }
    }
    if (!target) return;

    const box = document.createElement('button');
    box.type = 'button';
    box.id = 'brand-logo-box';
    box.className = 'logo-upload-box';
    box.title = 'Business Logo';
    box.innerHTML = '<span>LOGO</span>';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.style.display = 'none';
    fileInput.id = 'brand-logo-input';

    target.replaceWith(box);
    header.appendChild(fileInput);

    function renderLogo(url) {
      currentLogoUrl = url || '';
      if (currentLogoUrl) {
        box.classList.add('has-logo');
        box.innerHTML = `<img src="${currentLogoUrl}" alt="Logo" />`;
      } else {
        box.classList.remove('has-logo');
        box.innerHTML = '<span>LOGO</span>';
      }
    }

    async function saveLogo(dataUrl) {
      renderLogo(dataUrl);
      if (dataUrl) {
        localStorage.setItem(LOGO_CACHE_KEY, dataUrl);
      } else {
        localStorage.removeItem(LOGO_CACHE_KEY);
      }
      if (window.AppDB && AppDB.collections && AppDB.collections.meta && navigator.onLine) {
        try {
          await AppDB.collections.meta.doc('branding').set(
            { logo: dataUrl || '', updatedAt: AppDB.serverTimestamp() },
            { merge: true }
          );
          if (typeof showToast === 'function') {
            showToast(dataUrl ? 'Logo updated' : 'Logo removed');
          }
        } catch (err) {
          if (typeof showToast === 'function') showToast('Saved locally; sync failed');
        }
      }
    }

    function openLogoModal() {
      const bg = document.createElement('div');
      bg.className = 'logo-modal-bg';
      bg.innerHTML = `
        <div class="logo-modal-card">
          <h4>Business Logo</h4>
          <div class="logo-modal-btns">
            <button type="button" class="logo-modal-btn primary" id="lm-change">Change Logo</button>
            <button type="button" class="logo-modal-btn danger" id="lm-remove">Remove Logo</button>
            <button type="button" class="logo-modal-btn" id="lm-cancel">Cancel</button>
          </div>
        </div>
      `;
      document.body.appendChild(bg);
      const close = () => bg.remove();
      bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
      bg.querySelector('#lm-cancel').onclick = close;
      bg.querySelector('#lm-change').onclick = () => { close(); fileInput.click(); };
      bg.querySelector('#lm-remove').onclick = () => { close(); saveLogo(''); };
    }

    box.addEventListener('click', () => {
      const isOwner = window.AppUser && window.AppUser.role === 'Owner';
      if (!isOwner) return;
      if (currentLogoUrl) {
        openLogoModal();
      } else {
        fileInput.click();
      }
    });

    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const maxSide = 180;
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/png', 0.9);
          saveLogo(dataUrl);
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    renderLogo(currentLogoUrl);

    // Live sync logo across devices via Firestore
    if (window.AppDB && AppDB.collections && AppDB.collections.meta) {
      AppDB.collections.meta.doc('branding').onSnapshot((doc) => {
        if (!doc.exists) return;
        const remoteLogo = doc.data().logo || '';
        if (remoteLogo !== currentLogoUrl) {
          if (remoteLogo) localStorage.setItem(LOGO_CACHE_KEY, remoteLogo);
          else localStorage.removeItem(LOGO_CACHE_KEY);
          renderLogo(remoteLogo);
        }
      }, () => {});
    }
  }

  // 3. Upgrade Quick Links Icons (Home & Items Tabs) to Minimal Line SVGs
  const ICONS = {
    addTxn: '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 18v-6"/><path d="M9 15h6"/></svg>',
    report: '<svg viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="M7 14l4-4 4 3 5-6"/></svg>',
    settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    showAll: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    import: '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    export: '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
    box: '<svg viewBox="0 0 24 24"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
    store: '<svg viewBox="0 0 24 24"><path d="M3 9l1.5-5h15L21 9"/><path d="M3 9v1a3 3 0 0 0 6 0V9m0 1a3 3 0 0 0 6 0V9m0 1a3 3 0 0 0 6 0V9"/><path d="M5 12v8h14v-8"/></svg>',
    tag: '<svg viewBox="0 0 24 24"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>',
    list: '<svg viewBox="0 0 24 24"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>'
  };

  function pickIcon(label) {
    const t = label.toLowerCase();
    if (t.includes('add')) return { svg: ICONS.addTxn, accent: true };
    if (t.includes('report') || t.includes('summary') || t.includes('sale')) return { svg: ICONS.report };
    if (t.includes('setting')) return { svg: ICONS.settings };
    if (t.includes('show all') || t.includes('more')) return { svg: ICONS.showAll };
    if (t.includes('import')) return { svg: ICONS.import };
    if (t.includes('export')) return { svg: ICONS.export };
    if (t.includes('store') || t.includes('online')) return { svg: ICONS.store };
    if (t.includes('rate') || t.includes('price') || t.includes('bulk')) return { svg: ICONS.tag };
    if (t.includes('stock') || t.includes('item') || t.includes('detail')) return { svg: ICONS.list};
}

  function polishQuickLinks() {
    const headings = document.querySelectorAll('#tab-home h2, #tab-home h3, #tab-home h4, #tab-home .card-title, #tab-items h2, #tab-items h3, #tab-items h4, #tab-items .card-title');
    headings.forEach((h) => {
      if (!h.textContent || !h.textContent.toLowerCase().includes('quick links')) return;
      const card = h.closest('.card') || h.parentElement;
      if (!card) return;

      card.querySelectorAll('button').forEach((btn) => {
        const iconBox = btn.firstElementChild;
        if (!iconBox || iconBox.tagName === 'SPAN') return;
        const label = btn.textContent.trim();
        const { svg, accent } = pickIcon(label);

        iconBox.classList.add('ql-premium-icon');
        if (accent) iconBox.classList.add('is-accent');
        iconBox.innerHTML = svg;
      });
    });
  }

  setupLogoBox();
  polishQuickLinks();
})();
