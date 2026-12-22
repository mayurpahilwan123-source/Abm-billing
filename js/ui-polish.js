(function () {
  const LOGO_CACHE_KEY = 'avm_brand_logo';
  let currentLogoUrl = localStorage.getItem(LOGO_CACHE_KEY) || '';

  // 1. Complete Brand Theme (Deep Navy + Brand Teal + Hanger Orange) & Elevated UI
  if (!document.getElementById('ui-polish-css')) {
    const style = document.createElement('style');
    style.id = 'ui-polish-css';
    style.textContent = `
      :root {
        --brand-navy: #062C54;
        --brand-teal: #0097A7;
        --brand-teal-light: #E0F7FA;
        --brand-orange: #FF5714;
        --brand-orange-dark: #E04306;
        --brand-bg: #F3F9FA;
        --brand-border: #DCECEF;
      }

      /* Global App Background & Typography */
      body, #app-shell, .app-shell, main {
        background-color: var(--brand-bg) !important;
        color: var(--brand-navy);
      }

      /* Login Screen Branding */
      #login-screen {
        background: linear-gradient(160deg, #F3F9FA 0%, #E0F7FA 100%) !important;
      }
      .login-btn {
        background: linear-gradient(135deg, var(--brand-navy) 0%, #0A417A 100%) !important;
        color: #ffffff !important;
        border: none !important;
        box-shadow: 0 6px 16px rgba(6, 44, 84, 0.22) !important;
      }

      /* Header */
      #app-shell header, header {
        background: rgba(255, 255, 255, 0.96) !important;
        border-bottom: 1px solid var(--brand-border) !important;
        color: var(--brand-navy) !important;
      }
      #app-shell header h1, #app-shell header h2, #app-shell header .brand-name {
        color: var(--brand-navy) !important;
        font-weight: 700 !important;
      }
      #app-shell header button, #app-shell header svg {
        color: var(--brand-navy);
      }

      /* Logo Upload Box */
      .logo-upload-box {
        width: 40px;
        height: 40px;
        min-width: 40px;
        border-radius: 11px;
        border: 1.5px dashed #7FA8B4;
        background: #ffffff;
        color: var(--brand-navy);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        cursor: pointer;
        overflow: hidden;
        transition: all 0.15s ease;
        flex-shrink: 0;
      }
      .logo-upload-box:active { transform: scale(0.95); }
      .logo-upload-box span {
        font-size: 9px;
        font-weight: 700;
        letter-spacing: 0.08em;
        line-height: 1;
        user-select: none;
      }
      .logo-upload-box.has-logo {
        border: 1px solid var(--brand-border);
        background: #ffffff;
        padding: 2px;
      }
      .logo-upload-box img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        border-radius: 8px;
        display: block;
      }

      /* Logo Modal */
      .logo-modal-bg {
        position: fixed;
        inset: 0;
        background: rgba(6, 44, 84, 0.45);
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
        border-radius: 18px;
        padding: 18px;
        box-shadow: 0 20px 40px rgba(6, 44, 84, 0.2);
        text-align: center;
      }
      .logo-modal-card h4 {
        margin: 0 0 14px;
        font-size: 15px;
        font-weight: 600;
        color: var(--brand-navy);
      }
      .logo-modal-btns { display: flex; flex-direction: column; gap: 8px; }
      .logo-modal-btn {
        height: 42px;
        border-radius: 10px;
        border: 1px solid var(--brand-border);
        background: var(--brand-bg);
        color: var(--brand-navy);
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 600;
        cursor: pointer;
      }
      .logo-modal-btn.primary {
        background: var(--brand-navy);
        border-color: var(--brand-navy);
        color: #ffffff;
      }
      .logo-modal-btn.danger {
        color: #dc2626;
        background: #fef2f2;
        border-color: #fecaca;
      }

      /* Role Banner */
      #role-banner-text { color: var(--brand-navy) !important; font-weight: 500; }

      /* Segmented Pill Tabs (Transaction Details / Party Details) */
      .pill-btn {
        background: #ffffff !important;
        color: var(--brand-navy) !important;
        border: 1px solid var(--brand-border) !important;
        font-weight: 600 !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 7px !important;
        transition: all 0.18s ease !important;
        box-shadow: 0 2px 6px rgba(6, 44, 84, 0.04) !important;
      }
      .pill-btn.active {
        background: var(--brand-navy) !important;
        color: #ffffff !important;
        border-color: var(--brand-navy) !important;
        box-shadow: 0 4px 12px rgba(6, 44, 84, 0.22), inset 0 -2.5px 0 var(--brand-orange) !important;
      }
      .pill-tab-ico {
        width: 16px;
        height: 16px;
        flex-shrink: 0;
      }

      /* Elevated White Cards */
      .card {
        background: #ffffff !important;
        border: 1px solid var(--brand-border) !important;
        border-radius: 16px !important;
        box-shadow: 0 4px 14px rgba(6, 44, 84, 0.05) !important;
      }

      /* Quick Links Heading Accent */
      .ql-heading-enhanced {
        display: flex !important;
        align-items: center !important;
        gap: 7px !important;
        color: var(--brand-navy) !important;
        font-weight: 700 !important;
      }
      .ql-bolt {
        width: 15px;
        height: 15px;
        color: var(--brand-orange);
        flex-shrink: 0;
      }
      .ql-heading-line {
        flex: 1;
        height: 1.5px;
        margin-left: 8px;
        background: linear-gradient(90deg, rgba(0, 151, 167, 0.35), rgba(255, 87, 20, 0.35), transparent);
        border-radius: 99px;
      }

      /* Elevated Pill/Squircle Quick Link Icon Tiles */
      .ql-premium-icon {
        width: 56px !important;
        height: 46px !important;
        border-radius: 14px !important;
        background: #ffffff !important;
        border: 1px solid #E2EEF1 !important;
        color: var(--brand-navy) !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        box-shadow: 0 4px 12px rgba(6, 44, 84, 0.08) !important;
        transition: transform 0.14s ease, box-shadow 0.14s ease !important;
        position: relative !important;
        overflow: visible !important;
        margin-bottom: 6px !important;
      }
      .ql-premium-icon::before,
      .ql-premium-icon::after {
        display: none !important;
        content: none !important;
      }
      button:active .ql-premium-icon {
        transform: scale(0.94);
        box-shadow: 0 2px 6px rgba(6, 44, 84, 0.08) !important;
      }
      .ql-premium-icon svg {
        width: 24px !important;
        height: 24px !important;
        position: relative !important;
        z-index: 1 !important;
      }

      /* Search Inputs & Filter Buttons */
      input[type="search"], input[type="text"], #item-search {
        border-color: var(--brand-border) !important;
        color: var(--brand-navy) !important;
      }
      input:focus, select:focus {
        outline: none !important;
        border-color: var(--brand-teal) !important;
        box-shadow: 0 0 0 3px rgba(0, 151, 167, 0.14) !important;
      }
      [data-action*="filter"] {
        color: var(--brand-navy) !important;
        border-color: var(--brand-border) !important;
        background: #ffffff !important;
      }

      /* Primary Floating Action Buttons (Add New Sale / Add New Item) */
      [data-action="add-new-sale"],
      [data-action="add-new-item"],
      .fab, .fab-btn {
        background: linear-gradient(135deg, var(--brand-orange) 0%, var(--brand-orange-dark) 100%) !important;
        color: #ffffff !important;
        border: none !important;
        box-shadow: 0 8px 20px rgba(255, 87, 20, 0.34) !important;
      }

      /* Items Module & Filters Brand Alignment */
      .cat-pill {
        background: var(--brand-teal-light) !important;
        color: var(--brand-navy) !important;
      }
      .f-chip.active {
        background: var(--brand-teal) !important;
        border-color: var(--brand-teal) !important;
        color: #ffffff !important;
      }
      .btn-primary {
        background: var(--brand-teal) !important;
        color: #ffffff !important;
      }
      .item-name, .mod-title {
        color: var(--brand-navy) !important;
      }

      /* Bottom Navigation Bar */
      nav, .bottom-nav {
        background: #ffffff !important;
        border-top: 1px solid var(--brand-border) !important;
      }
      .nav-btn {
        color: #64748b !important;
      }
      .nav-btn.active {
        color: var(--brand-teal) !important;
        font-weight: 600 !important;
      }
      .nav-btn.active svg {
        stroke: var(--brand-teal) !important;
      }

      /* Toast */
      .toast {
        background: var(--brand-navy) !important;
        color: #ffffff !important;
      }
    `;
    document.head.appendChild(style);
  }

  // 2. Replace AVM Rhombus with Uploadable Logo Box
  function setupLogoBox() {
    const header = document.querySelector('#app-shell header') || document.querySelector('header');
    if (!header || document.getElementById('brand-logo-box')) return;

    let target = null;
    const candidates = header.querySelectorAll('div, span, svg');
    for (const el of candidates) {
      if (el.textContent && el.textContent.trim().toUpperCase() === 'AVM') {
        target = el;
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
      if (dataUrl) localStorage.setItem(LOGO_CACHE_KEY, dataUrl);
      else localStorage.removeItem(LOGO_CACHE_KEY);

      if (window.AppDB && AppDB.collections && AppDB.collections.meta && navigator.onLine) {
        try {
          await AppDB.collections.meta.doc('branding').set(
            { logo: dataUrl || '', updatedAt: AppDB.serverTimestamp() },
            { merge: true }
          );
          if (typeof showToast === 'function') showToast(dataUrl ? 'Logo updated' : 'Logo removed');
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
      if (currentLogoUrl) openLogoModal();
      else fileInput.click();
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
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          saveLogo(canvas.toDataURL('image/png', 0.9));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    renderLogo(currentLogoUrl);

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

  // 3. Add Crisp Icons to Pill Tabs (Transaction Details / Party Details)
  function polishPillTabs() {
    const txnIcon = '<svg class="pill-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>';
    const partyIcon = '<svg class="pill-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="3.5"/><path d="M21 21v-2a3.5 3.5 0 0 0-2.5-3.3"/><path d="M15.5 3.7a3.5 3.5 0 0 1 0 6.6"/></svg>';

    document.querySelectorAll('.pill-btn').forEach((btn) => {
      if (btn.querySelector('.pill-tab-ico')) return;
      const txt = btn.textContent.trim();
      if (txt.toLowerCase().includes('transaction')) {
        btn.innerHTML = `${txnIcon}<span>${txt}</span>`;
      } else if (txt.toLowerCase().includes('party')) {
        btn.innerHTML = `${partyIcon}<span>${txt}</span>`;
      }
    });
  }

  // 4. Custom Duotone Brand Icons (Matching Reference Style)
  const ICONS = {
    // Receipt with ₹ and Orange '+' badge
    addTxn: `<svg viewBox="0 0 28 28" fill="none">
      <rect x="4" y="3" width="16" height="20" rx="3" stroke="#062C54" stroke-width="2" fill="#F0FAFB"/>
      <path d="M8.5 8.5h7M8.5 11.8h7M10.5 8.5c2 0 3.2 1 3.2 2.5s-1.2 2.5-3.2 2.5h-2l4.2 4.5" stroke="#062C54" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="20.5" cy="20.5" r="5.5" fill="#FF5714" stroke="#ffffff" stroke-width="1.6"/>
      <path d="M20.5 18v5M18 20.5h5" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`,

    // Document with bar chart and Navy/Teal clock badge
    saleReport: `<svg viewBox="0 0 28 28" fill="none">
      <path d="M6 4.5A2.5 2.5 0 0 1 8.5 2h7.2L21 7.3V22.5a2.5 2.5 0 0 1-2.5 2.5h-10A2.5 2.5 0 0 1 6 22.5v-18Z" stroke="#062C54" stroke-width="2" fill="#F0FAFB"/>
      <path d="M15.5 2.5V7.5H20.5" stroke="#062C54" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M10 19v-4M13.5 19v-7M17 19v-2" stroke="#0097A7" stroke-width="2.1" stroke-linecap="round"/>
      <circle cx="20.5" cy="20.5" r="5.2" fill="#062C54" stroke="#ffffff" stroke-width="1.6"/>
      <path d="M20.5 18v2.6l1.7 1.1" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,

    // Crisp Gear
    settings: `<svg viewBox="0 0 28 28" fill="none">
      <circle cx="14" cy="14" r="3.6" stroke="#062C54" stroke-width="2" fill="#E0F7FA"/>
      <path d="M22.3 16.5a1.8 1.8 0 0 0 .36 2l.07.07a2.2 2.2 0 1 1-3.1 3.1l-.07-.07a1.8 1.8 0 0 0-2-.36 1.8 1.8 0 0 0-1.1 1.65v.1a2.2 2.2 0 0 1-4.4 0v-.1a1.8 1.8 0 0 0-1.16-1.65 1.8 1.8 0 0 0-2 .36l-.07.07a2.2 2.2 0 1 1-3.1-3.1l.07-.07a1.8 1.8 0 0 0 .36-2 1.8 1.8 0 0 0-1.65-1.1h-.1a2.2 2.2 0 0 1 0-4.4h.1a1.8 1.8 0 0 0 1.65-1.16 1.8 1.8 0 0 0-.36-2l-.07-.07a2.2 2.2 0 1 1 3.1-3.1l.07.07a1.8 1.8 0 0 0 2 .36h.08A1.8 1.8 0 0 0 11.8 4.4v-.1a2.2 2.2 0 0 1 4.4 0v.1a1.8 1.8 0 0 0 1.1 1.65 1.8 1.8 0 0 0 2-.36l.07-.07a2.2 2.2 0 1 1 3.1 3.1l-.07.07a1.8 1.8 0 0 0-.36 2v.08a1.8 1.8 0 0 0 1.65 1.1h.1a2.2 2.2 0 0 1 0 4.4h-.1a1.8 1.8 0 0 0-1.65 1.13Z" stroke="#062C54" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,

    // Crisp Eye (Show All)
    showAll: `<svg viewBox="0 0 28 28" fill="none">
      <path d="M3.5 14C5.8 9.2 9.6 6.8 14 6.8S22.2 9.2 24.5 14C22.2 18.8 18.4 21.2 14 21.2S5.8 18.8 3.5 14Z" stroke="#062C54" stroke-width="2" fill="#F0FAFB" stroke-linejoin="round"/>
      <circle cx="14" cy="14" r="3.4" fill="#062C54"/>
      <circle cx="15.1" cy="12.9" r="1" fill="#00BCD4"/>
    </svg>`,

    // Items Tab: Import
    import: `<svg viewBox="0 0 28 28" fill="none">
      <path d="M5 17.5v3A2.5 2.5 0 0 0 7.5 23h13a2.5 2.5 0 0 0 2.5-2.5v-3" stroke="#062C54" stroke-width="2" stroke-linecap="round"/>
      <path d="M14 5v11.5M9.5 12.5 14 17l4.5-4.5" stroke="#0097A7" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,

    // Items Tab: Export
    export: `<svg viewBox="0 0 28 28" fill="none">
      <path d="M5 17.5v3A2.5 2.5 0 0 0 7.5 23h13a2.5 2.5 0 0 0 2.5-2.5v-3" stroke="#062C54" stroke-width="2" stroke-linecap="round"/>
      <path d="M14 16.5V5M9.5 9.5 14 5l4.5 4.5" stroke="#FF5714" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,

    // Items Tab: Store / Catalog
    store: `<svg viewBox="0 0 28 28" fill="none">
      <path d="M4.5 11 6.5 5h15l2 6" stroke="#062C54" stroke-width="2" stroke-linejoin="round" fill="#E0F7FA"/>
      <path d="M4.5 11v1.2a3.2 3.2 0 0 0 6.3 0V11m0 1.2a3.2 3.2 0 0 0 6.4 0V11m0 1.2a3.2 3.2 0 0 0 6.3 0V11" stroke="#062C54" stroke-width="1.9"/>
      <path d="M6.5 15v8h15v-8" stroke="#062C54" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="11.5" y="17.5" width="5" height="5.5" rx="1" fill="#FF5714"/>
    </svg>`,

    // Items Tab: Price / Rate Tag
    tag: `<svg viewBox="0 0 28 28" fill="none">
      <path d="M14.2 4.5H6.5A2 2 0 0 0 4.5 6.5v7.7a2 2 0 0 0 .58 1.41l8.6 8.6a2 2 0 0 0 2.83 0l7.7-7.7a2 2 0 0 0 0-2.83l-8.6-8.6a2 2 0 0 0-1.41-.58Z" stroke="#062C54" stroke-width="2" fill="#F0FAFB" stroke-linejoin="round"/>
      <circle cx="9.8" cy="9.8" r="1.8" fill="#FF5714"/>
    </svg>`,

    // Items Tab: Package / Item Details
    box: `<svg viewBox="0 0 28 28" fill="none">
      <path d="M14 3.5 23 8.5v11L14 24.5 5 19.5v-11L14 3.5Z" stroke="#062C54" stroke-width="2" fill="#F0FAFB" stroke-linejoin="round"/>
      <path d="M5.5 8.8 14 13.8l8.5-5M14 13.8v10.4" stroke="#0097A7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`
  };

  function pickIcon(label) {
    const t = label.toLowerCase();
    if (t.includes('add')) return ICONS.addTxn;
    if (t.includes('report') || t.includes('summary') || t.includes('sale')) return ICONS.box;
}

  function polishQuickLinks() {
    const headings = document.querySelectorAll('#tab-home h2, #tab-home h3, #tab-home h4, #tab-home .card-title, #tab-items h2, #tab-items h3, #tab-items h4, #tab-items .card-title');
    headings.forEach((h) => {
      if (!h.textContent || !h.textContent.toLowerCase().includes('quick links')) return;

      // Add subtle lightning icon + gradient accent line to Quick Links title
      if (!h.classList.contains('ql-heading-enhanced')) {
        h.classList.add('ql-heading-enhanced');
        h.innerHTML = `<svg class="ql-bolt" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/></svg><span>Quick Links</span><span class="ql-heading-line"></span>`;
      }

      const card = h.closest('.card') || h.parentElement;
      if (!card) return;

      card.querySelectorAll('button').forEach((btn) => {
        const iconBox = btn.firstElementChild;
        if (!iconBox || iconBox.tagName === 'SPAN') return;
        const label = btn.textContent.trim();
        iconBox.classList.add('ql-premium-icon');
        iconBox.innerHTML = pickIcon(label);
      });
    });
  }

  setupLogoBox();
  polishPillTabs();
  polishQuickLinks();
})();