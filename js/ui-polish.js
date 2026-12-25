(function () {
  const LOGO_CACHE_KEY = 'avm_brand_logo';
  const SHOP_CACHE_KEY = 'avm_shop_info';
  const UI_PREFS_KEY = 'avm_ui_prefs_v1';

  const DEFAULT_UI_PREFS = {
    billCardStyle: 'white',     // 'white' | 'border' | 'tinted'
    colorCodedStatus: true,     // true = color-coded Paid/Unpaid pill | false = neutral monochrome pill
    showReadyIcon: false,       // false = hidden by default (also toggleable under Show All)
    dashDefaultPeriod: 'WEEK',  // 'WEEK' (7 Days) default!
    compactCards: false,        // slightly tighter bill cards
    showBalanceOnPaid: true     // show Balance ₹ 0 on paid bills
  };

  let uiPrefs = { ...DEFAULT_UI_PREFS };
  try {
    const saved = JSON.parse(localStorage.getItem(UI_PREFS_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      uiPrefs = {
        billCardStyle: ['white', 'border', 'tinted'].includes(saved.billCardStyle) ? saved.billCardStyle : 'white',
        colorCodedStatus: typeof saved.colorCodedStatus === 'boolean' ? saved.colorCodedStatus : true,
        showReadyIcon: typeof saved.showReadyIcon === 'boolean' ? saved.showReadyIcon : false,
        dashDefaultPeriod: ['TODAY', 'WEEK', 'THIS_MONTH', 'LAST_MONTH', 'M3', 'Y1', 'ALL'].includes(saved.dashDefaultPeriod)
          ? saved.dashDefaultPeriod : 'WEEK',
        compactCards: typeof saved.compactCards === 'boolean' ? saved.compactCards : false,
        showBalanceOnPaid: typeof saved.showBalanceOnPaid === 'boolean' ? saved.showBalanceOnPaid : true
      };
    }
  } catch {}

  const uiPrefListeners = new Set();

  function applyUiPrefsToBody() {
    const b = document.body;
    if (!b) return;
    b.classList.remove('ui-card-white', 'ui-card-border', 'ui-card-tinted', 'ui-status-plain', 'ui-hide-ready', 'ui-compact-cards', 'ui-hide-paid-bal');
    b.classList.add('ui-card-' + (uiPrefs.billCardStyle || 'white'));
    if (!uiPrefs.colorCodedStatus) b.classList.add('ui-status-plain');
    if (!uiPrefs.showReadyIcon) b.classList.add('ui-hide-ready');
    if (uiPrefs.compactCards) b.classList.add('ui-compact-cards');
    if (!uiPrefs.showBalanceOnPaid) b.classList.add('ui-hide-paid-bal');
  }

  window.AppUiPrefs = {
    DEFAULTS: { ...DEFAULT_UI_PREFS },
    get() { return { ...uiPrefs }; },
    set(patch) {
      if (!patch || typeof patch !== 'object') return this.get();
      uiPrefs = { ...uiPrefs, ...patch };
      try { localStorage.setItem(UI_PREFS_KEY, JSON.stringify(uiPrefs)); } catch {}
      applyUiPrefsToBody();
      uiPrefListeners.forEach(fn => { try { fn({ ...uiPrefs }); } catch {} });
      return this.get();
    },
    reset() {
      return this.set({ ...DEFAULT_UI_PREFS });
    },
    apply: applyUiPrefsToBody,
    onChange(fn) {
      if (typeof fn === 'function') uiPrefListeners.add(fn);
      return () => uiPrefListeners.delete(fn);
    }
  };

  let currentLogoUrl = localStorage.getItem(LOGO_CACHE_KEY) || '';
  let currentShopName = 'Professional Laundrywala';
  try {
    const cached = JSON.parse(localStorage.getItem(SHOP_CACHE_KEY) || '{}') || {};
    if (cached.shopName) currentShopName = cached.shopName;
  } catch {}

  function safeImgSrc(url) {
    const s = String(url || '').trim();
    if (s.startsWith('data:image/') || s.startsWith('https://')) return s;
    return '';
  }

  // Fallback branded hanger emblem when no logo is uploaded yet
  const FALLBACK_HANGER_SVG = `
    <svg viewBox="0 0 64 64" width="46" height="46" fill="none">
      <path d="M32 6L58 32L32 58L6 32L32 6Z" fill="#0088A3" fill-opacity="0.14" stroke="#0088A3" stroke-width="2.5"/>
      <path d="M32 19a4 4 0 1 1 3.6 5.7c-.8.8-1.6 1.2-1.6 2.3v1.5" stroke="#0D2B4E" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M16 40.5c0-1.5 1-2.8 2.4-3.4L32 30l13.6 7.1c1.4.6 2.4 1.9 2.4 3.4 0 1.4-1.1 2.5-2.5 2.5h-27c-1.4 0-2.5-1.1-2.5-2.5Z" fill="#EA4C0F" stroke="#0D2B4E" stroke-width="2.2" stroke-linejoin="round"/>
    </svg>`;

  // 1. Minimal Professional Brand Theme (Reference 49724 Palette)
  if (!document.getElementById('ui-polish-css')) {
    const style = document.createElement('style');
    style.id = 'ui-polish-css';
    style.textContent = `
      :root {
        --brand-navy: #0D2B4E;
        --brand-navy-light: #163B66;
        --brand-teal: #0088A3;
        --brand-teal-light: #E6F4F7;
        --brand-orange: #EA4C0F;
        --brand-orange-dark: #D13F08;
        --brand-bg: #F4F7FA;
        --brand-border: #E6EEF5;
      }

      body, #app-shell, .app-shell, main {
        background-color: var(--brand-bg) !important;
        color: var(--brand-navy);
      }

      /* ========== UPGRADED LOGIN SCREEN ========== */
      #login-screen {
        min-height: 100dvh;
        background:
          radial-gradient(circle at 12% 10%, rgba(0, 136, 163, 0.14) 0%, transparent 45%),
          radial-gradient(circle at 88% 85%, rgba(234, 76, 15, 0.10) 0%, transparent 46%),
          linear-gradient(160deg, #F4F7FA 0%, #EBF2F7 55%, #F4F7FA 100%) !important;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 24px 18px !important;
        box-sizing: border-box;
      }
      #login-screen.hidden { display: none !important; }
      .login-upgraded-card {
        position: relative;
        width: 100%;
        max-width: 370px;
        background: #ffffff !important;
        border: 1px solid var(--brand-border) !important;
        border-radius: 22px !important;
        padding: 28px 22px 24px !important;
        box-shadow: 0 18px 40px rgba(13, 43, 78, 0.10) !important;
        overflow: hidden;
        box-sizing: border-box;
      }
      .login-upgraded-card::before {
        content: '';
        position: absolute;
        top: 0; left: 0; right: 0; height: 4px;
        background: linear-gradient(90deg, var(--brand-navy) 0%, var(--brand-teal) 55%, var(--brand-orange) 100%);
      }
      .login-hero {
        display: flex; flex-direction: column; align-items: center; text-align: center;
        margin-bottom: 22px;
      }
      .login-logo-frame {
        width: 84px; height: 84px; border-radius: 20px; background: #ffffff;
        border: 1.5px solid var(--brand-border);
        box-shadow: 0 8px 20px rgba(13, 43, 78, 0.08);
        display: flex; align-items: center; justify-content: center;
        padding: 8px; box-sizing: border-box; margin-bottom: 14px; overflow: hidden;
      }
      .login-logo-frame img { width: 100%; height: 100%; object-fit: contain; display: block; border-radius: 12px; }
      .login-shop-title { margin: 0; font-size: 20px; font-weight: 700; color: var(--brand-navy); letter-spacing: -0.01em; line-height: 1.25; }
      .login-portal-pill {
        display: inline-block; margin-top: 7px; padding: 3px 11px; border-radius: 999px;
        background: var(--brand-teal-light); color: #006978;
        font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;
      }
      .login-old-brand { display: none !important; }
      #login-screen label {
        display: block; font-size: 12px !important; font-weight: 600 !important;
        color: #475569 !important; margin-bottom: 6px !important;
      }
      #login-screen input, #login-screen select {
        width: 100%; height: 46px !important; border-radius: 12px !important;
        border: 1.5px solid #DCE5EE !important; background: #F8FAFC !important;
        color: var(--brand-navy) !important; font-family: inherit !important;
        font-size: 14.5px !important; font-weight: 500 !important;
        padding: 0 14px !important; box-sizing: border-box !important;
      }
      #login-screen input:focus, #login-screen select:focus {
        background: #ffffff !important; border-color: var(--brand-navy) !important;
        box-shadow: 0 0 0 3px rgba(13, 43, 78, 0.10) !important; outline: none !important;
      }
      #login-screen .login-btn, #login-screen button[type="submit"] {
        width: 100%; height: 48px !important; margin-top: 8px; border-radius: 13px !important;
        background: var(--brand-navy) !important; color: #ffffff !important; border: none !important;
        font-family: inherit !important; font-size: 15px !important; font-weight: 700 !important;
        letter-spacing: 0.02em; cursor: pointer;
        box-shadow: 0 6px 16px rgba(13, 43, 78, 0.22) !important;
      }
      .login-footer-note {
        margin-top: 16px; text-align: center; font-size: 11px; color: #64748b;
        display: flex; align-items: center; justify-content: center; gap: 6px;
      }
      .login-footer-dot { width: 7px; height: 7px; border-radius: 50%; background: #16a34a; display: inline-block; }

      /* ========== APP HEADER & LOGO ========== */
      #app-shell header, header {
        background: #ffffff !important;
        border-bottom: 1px solid #EAEFF5 !important;
        color: var(--brand-navy) !important;
      }
      #app-shell header h1, #app-shell header h2, #app-shell header .brand-name {
        color: var(--brand-navy) !important;
        font-weight: 700 !important;
        font-size: 16px !important;
      }
      #app-shell header button, #app-shell header svg { color: var(--brand-navy); }

      .logo-upload-box {
        width: 38px; height: 38px; min-width: 38px; border-radius: 10px;
        border: 1.5px dashed #94A3B8; background: #ffffff; color: var(--brand-navy);
        display: inline-flex; align-items: center; justify-content: center;
        padding: 0; cursor: pointer; overflow: hidden; flex-shrink: 0;
      }
      .logo-upload-box:active { transform: scale(0.95); }
      .logo-upload-box span { font-size: 9px; font-weight: 700; letter-spacing: 0.08em; line-height: 1; user-select: none; }
      .logo-upload-box.has-logo { border: none; background: transparent; padding: 0; }
      .logo-upload-box img { width: 100%; height: 100%; object-fit: contain; border-radius: 8px; display: block; }

      .logo-modal-bg {
        position: fixed; inset: 0; background: rgba(13, 43, 78, 0.45);
        display: flex; align-items: center; justify-content: center; z-index: 9999; padding: 20px;
      }
      .logo-modal-card {
        width: 100%; max-width: 280px; background: #ffffff; border-radius: 18px;
        padding: 18px; box-shadow: 0 20px 40px rgba(13, 43, 78, 0.2); text-align: center;
      }
      .logo-modal-card h4 { margin: 0 0 14px; font-size: 15px; font-weight: 600; color: var(--brand-navy); }
      .logo-modal-btns { display: flex; flex-direction: column; gap: 8px; }
      .logo-modal-btn {
        height: 42px; border-radius: 10px; border: 1px solid var(--brand-border);
        background: var(--brand-bg); color: var(--brand-navy);
        font-family: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer;
      }
      .logo-modal-btn.primary { background: var(--brand-navy); border-color: var(--brand-navy); color: #ffffff; }
      .logo-modal-btn.danger { color: #dc2626; background: #fef2f2; border-color: #fecaca; }

      .role-strip {
        background: transparent !important;
        border-bottom: none !important;
        padding: 8px 14px 4px !important;
      }
      #role-banner-text { color: #334155 !important; font-weight: 500; font-size: 12.5px; }
      #role-banner-text strong { color: var(--brand-navy) !important; font-weight: 700; }

      /* Segmented Pill Tabs — Clean Reference Style */
      .pill-switch-wrap {
        background: transparent !important;
        box-shadow: none !important;
        padding: 6px 14px 10px !important;
        margin: 0 -12px 4px !important;
      }
      .pill-btn {
        background: #ffffff !important;
        color: var(--brand-navy) !important;
        border: 1px solid #E2E8F0 !important;
        font-weight: 600 !important;
        height: 40px !important;
        min-height: 40px !important;
        padding: 0 8px !important;
        white-space: nowrap !important;
        font-size: clamp(11px, 3vw, 12.5px) !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 5px !important;
        transition: none !important;
        box-shadow: 0 1px 4px rgba(13, 43, 78, 0.04) !important;
      }
      .pill-btn.active {
        background: var(--brand-navy) !important;
        color: #ffffff !important;
        border-color: var(--brand-navy) !important;
        box-shadow: 0 3px 10px rgba(13, 43, 78, 0.18) !important;
      }
      .pill-tab-ico { width: 15px; height: 15px; flex-shrink: 0; }

      /* Cards — Crisp Minimal White */
      .card {
        background: #ffffff !important;
        border: 1px solid var(--brand-border) !important;
        border-radius: 16px !important;
        box-shadow: 0 2px 10px rgba(13, 43, 78, 0.04) !important;
      }

      /* Quick Links Heading — Clean Reference Style (no orange bolt) */
      .ql-heading-enhanced {
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        color: var(--brand-navy) !important;
        font-weight: 700 !important;
        font-size: 15px !important;
        margin-bottom: 12px !important;
      }
      .ql-showall-link {
        font-size: 12px; font-weight: 600; color: var(--brand-navy);
        opacity: 0.78; background: none; border: none; padding: 0; cursor: pointer;
        font-family: inherit;
      }

      /* Quick Link Button: Light Rounded Tile with Navy Outline Icon (95% match to 49724.png) */
      .quick-links-card { padding: 14px 12px 12px !important; }
      .ql-clean-btn {
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 7px !important;
        background: #F4F7FA !important;
        border: 1px solid #E6EEF5 !important;
        border-radius: 14px !important;
        padding: 12px 4px 10px !important;
        cursor: pointer !important;
        transition: transform 0.13s ease, background 0.14s ease !important;
      }
      .ql-clean-btn:active {
        transform: scale(0.95);
        background: #EAF1F8 !important;
      }
      .ql-mono-icon {
        width: 26px; height: 26px;
        display: inline-flex; align-items: center; justify-content: center;
        color: var(--brand-navy);
      }
      .ql-mono-icon svg {
        width: 23px; height: 23px;
        stroke: var(--brand-navy);
        fill: none;
        stroke-width: 1.9;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .ql-clean-label {
        font-size: 11px !important;
        font-weight: 600 !important;
        color: var(--brand-navy) !important;
        line-height: 1.2 !important;
        text-align: center !important;
      }

      /* Search & Filter — Clean White Minimal (No Thin Inner Strip) */
      .search-box {
        background: #ffffff !important;
        border: 1px solid #E2E8F0 !important;
        border-radius: 12px !important;
        box-shadow: 0 1px 4px rgba(13, 43, 78, 0.03) !important;
      }
      .search-box:focus-within {
        border-color: var(--brand-navy) !important;
        box-shadow: 0 0 0 3px rgba(13, 43, 78, 0.08) !important;
      }
      .search-box input,
      .search-box input:focus {
        border: none !important;
        outline: none !important;
        box-shadow: none !important;
        background: transparent !important;
        height: 100% !important;
        padding: 0 !important;
      }
      .search-box svg { stroke: var(--brand-navy) !important; flex-shrink: 0; }
      .filter-btn {
        background: #ffffff !important;
        border: 1px solid #E2E8F0 !important;
        border-radius: 12px !important;
        box-shadow: 0 1px 4px rgba(13, 43, 78, 0.03) !important;
      }
      .filter-btn svg { stroke: var(--brand-navy) !important; }
      input[type="search"]:not(.search-box input), input[type="text"]:not(.search-box input) {
        border-color: #E2E8F0;
        color: var(--brand-navy);
      }
      input:not(.search-box input):focus, select:focus {
        outline: none !important;
        border-color: var(--brand-navy) !important;
        box-shadow: 0 0 0 3px rgba(13, 43, 78, 0.08) !important;
      }

      /* Primary FAB Buttons — Crisp Burnt Orange matching 49724.png */
      [data-action="add-new-sale"],
      [data-action="add-new-item"],
      .fab, .fab-btn {
        background: #EA4C0F !important;
        color: #ffffff !important;
        border: none !important;
        box-shadow: 0 8px 20px rgba(234, 76, 15, 0.32) !important;
      }

      /* Items Module & Filters */
      .cat-pill { background: var(--brand-teal-light) !important; color: var(--brand-navy) !important; }
      .f-chip.active { background: var(--brand-navy) !important; border-color: var(--brand-navy) !important; color: #ffffff !important; }
      .btn-primary { background: var(--brand-navy) !important; color: #ffffff !important; }
      .item-name, .mod-title { color: var(--brand-navy) !important; }

      /* Bottom Nav — Crisp White with Navy Active State matching 49724.png */
      nav, .bottom-nav {
        background: #ffffff !important;
        border-top: 1px solid #E6EEF5 !important;
        box-shadow: 0 -2px 10px rgba(13, 43, 78, 0.04) !important;
      }
      .nav-btn { color: #64748B !important; font-weight: 600 !important; position: relative; gap: 3px !important; }
      .nav-btn .nav-ico-wrap {
        width: 44px; height: 28px; border-radius: 999px;
        display: inline-flex; align-items: center; justify-content: center;
      }
      .nav-btn.active { color: var(--brand-navy) !important; font-weight: 700 !important; }
      .nav-btn.active .nav-ico-wrap { background: #EBF2F8; }
      .nav-btn.active svg { stroke: var(--brand-navy) !important; stroke-width: 2.15 !important; }

      .toast { background: var(--brand-navy) !important; color: #ffffff !important; }
    `;
    document.head.appendChild(style);
  }

  function renderLoginBrand() {
    const logoBox = document.getElementById('login-brand-logo');
    const titleEl = document.getElementById('login-brand-title');
    if (logoBox) {
      const safeUrl = safeImgSrc(currentLogoUrl);
      logoBox.innerHTML = safeUrl ? `<img src="${safeUrl}" alt="Logo" />` : FALLBACK_HANGER_SVG;
    }
    if (titleEl) {
      titleEl.textContent = currentShopName || 'Professional Laundrywala';
    }
  }

  function renderHeaderLogo() {
    const box = document.getElementById('brand-logo-box');
    if (!box) return;
    const safeUrl = safeImgSrc(currentLogoUrl);
    if (safeUrl) {
      box.classList.add('has-logo');
      box.innerHTML = `<img src="${safeUrl}" alt="Logo" />`;
    } else {
      box.classList.remove('has-logo');
      box.innerHTML = '<span>LOGO</span>';
    }
  }

  // 2. Upgrade Login Screen
  function polishLoginScreen() {
    const loginScreen = document.getElementById('login-screen');
    if (!loginScreen || document.getElementById('login-brand-hero')) return;

    const card = loginScreen.querySelector('.login-card, .card, .auth-card') ||
      (loginScreen.querySelector('form') ? loginScreen.querySelector('form').parentElement : null) ||
      loginScreen.firstElementChild;
    if (!card) return;

    card.classList.add('login-upgraded-card');
    Array.from(card.children).forEach((child) => {
      if (child.tagName === 'FORM' || child.querySelector('form, input, select')) return;
      child.classList.add('login-old-brand');
    });

    const hero = document.createElement('div');
    hero.id = 'login-brand-hero';
    hero.className = 'login-hero';
    hero.innerHTML = `
      <div class="login-logo-frame" id="login-brand-logo"></div>
      <h1 class="login-shop-title" id="login-brand-title">Professional Laundrywala</h1>
      <span class="login-portal-pill">Billing &amp; Khata Portal</span>
    `;
    card.prepend(hero);

    if (!document.getElementById('login-footer-note')) {
      const foot = document.createElement('div');
      foot.id = 'login-footer-note';
      foot.className = 'login-footer-note';
      foot.innerHTML = `<span class="login-footer-dot"></span><span>Live Cloud Sync Enabled</span>`;
      card.appendChild(foot);
    }

    renderLoginBrand();
  }

  // 3. Replace AVM Rhombus in Header with Uploadable Logo Box
  function setupLogoBox() {
    const header = document.querySelector('#app-shell header') || document.querySelector('header');
    if (!header || document.getElementById('brand-logo-box')) return;

    let target = null;
    for (const el of header.querySelectorAll('div, span, svg')) {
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

    async function saveLogo(dataUrl) {
      currentLogoUrl = dataUrl || '';
      renderHeaderLogo();
      renderLoginBrand();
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
          const maxSide = 220;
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

    renderHeaderLogo();
  }

  // 4. Pill Tab Icons + Search Clear Buttons
  function polishPillTabs() {
    const txnIcon = '<svg class="pill-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>';
    const partyIcon = '<svg class="pill-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="3.5"/><path d="M21 21v-2a3.5 3.5 0 0 0-2.5-3.3"/><path d="M15.5 3.7a3.5 3.5 0 0 1 0 6.6"/></svg>';
    const verifyIcon = '<svg class="pill-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>';

    document.querySelectorAll('.pill-btn').forEach((btn) => {
      if (btn.querySelector('.pill-tab-ico')) return;
      const sub = (btn.dataset.subtab || '').toLowerCase();
      const badge = btn.querySelector('.pill-badge');
      const badgeHtml = badge ? badge.outerHTML : '';
      const rawTxt = Array.from(btn.childNodes)
        .filter(n => n.nodeType === 3)
        .map(n => n.textContent)
        .join('').trim() || btn.textContent.trim();
      if (sub === 'txn' || rawTxt.toLowerCase().includes('transaction')) {
        btn.innerHTML = `${txnIcon}<span>${rawTxt}</span>${badgeHtml}`;
      } else if (sub === 'party' || rawTxt.toLowerCase().includes('part')) {
        btn.innerHTML = `${partyIcon}<span>${rawTxt}</span>${badgeHtml}`;
      } else if (sub === 'verify' || rawTxt.toLowerCase().includes('verify')) {
        btn.innerHTML = `${verifyIcon}<span>${rawTxt}</span>${badgeHtml}`;
      }
    });
  }

  function wireSearchClearButtons() {
    document.querySelectorAll('.search-box').forEach((box) => {
      const inp = box.querySelector('input');
      if (!inp || box.querySelector('.search-clear-btn')) return;
      const clr = document.createElement('button');
      clr.type = 'button';
      clr.className = 'search-clear-btn hidden';
      clr.setAttribute('aria-label', 'Clear search');
      clr.textContent = '✕';
      box.appendChild(clr);

      const sync = () => clr.classList.toggle('hidden', !inp.value.trim());
      inp.addEventListener('input', sync);
      clr.addEventListener('click', () => {
        inp.value = '';
        sync();
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.focus();
      });
      sync();
    });
  }

  // 5. Crisp Navy Outline Icons for Minimal Light Quick Link Tiles (Reference 49724.png)
  const OUTLINE_ICONS = {
    addTxn: '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 18v-6"/><path d="M9 15h6"/></svg>',
    saleReport: '<svg viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>',
    settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    showAll: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M10 8l4 4-4 4"/></svg>',
    store: '<svg viewBox="0 0 24 24"><path d="M3 9l1.5-5h15L21 9"/><path d="M3 9v1a3 3 0 0 0 6 0V9m0 1a3 3 0 0 0 6 0V9m0 1a3 3 0 0 0 6 0V9"/><path d="M5 12v8h14v-8"/><path d="M10 20v-5h4v5"/></svg>',
    stock: '<svg viewBox="0 0 24 24"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
    itemSettings: '<svg viewBox="0 0 24 24"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>'
  };

  function getIconSvg(label) {
    const t = label.toLowerCase();
    if (t.includes('add') || t.includes('dc lot')) return OUTLINE_ICONS.addTxn;
    if (t.includes('store') || t.includes('online')) return OUTLINE_ICONS.store;
    if (t.includes('report') || t.includes('sale')) return OUTLINE_ICONS.saleReport;
    if (t.includes('stock') || t.includes('summary')) return OUTLINE_ICONS.stock;
    if (t.includes('item') && t.includes('setting')) return OUTLINE_ICONS.itemSettings;
    if (t.includes('setting')) return OUTLINE_ICONS.settings;
    return OUTLINE_ICONS.showAll;
  }

  function polishQuickLinks() {
    const allEls = document.querySelectorAll('#tab-home *, #tab-items *');
    allEls.forEach((el) => {
      if (el.children.length > 0) return;
      if (el.textContent.trim().toLowerCase() !== 'quick links') return;

      const card = el.closest('.card') || el.parentElement;
      if (!card) return;

      if (!el.classList.contains('ql-heading-enhanced')) {
        el.classList.add('ql-heading-enhanced');
        const sheetBtn = card.querySelector('[data-sheet]');
        const sheetAttr = sheetBtn ? sheetBtn.getAttribute('data-sheet') : '';
        el.innerHTML = `<span>Quick Links</span>${sheetAttr ? `<button type="button" class="ql-showall-link" data-sheet="${sheetAttr}">Show All →</button>` : ''}`;
      }

      card.querySelectorAll('.quick-grid button').forEach((btn) => {
        if (btn.classList.contains('ql-clean-btn')) return;
        const labelText = btn.textContent.trim();
        if (!labelText) return;

        const svg = getIconSvg(labelText);
        btn.classList.add('ql-clean-btn');
        btn.innerHTML = `
          <span class="ql-mono-icon">${svg}</span>
          <span class="ql-clean-label">${labelText}</span>
        `;
      });
    });
  }

  // 6. Live Firebase branding sync (shared metaSync listener)
  if (window.AppDB && AppDB.collections && AppDB.collections.meta) {
    const onBrandDoc = (doc) => {
      if (!doc.exists) return;
      const d = doc.data() || {};
      if (typeof d.logo === 'string') {
        currentLogoUrl = d.logo;
        if (d.logo) localStorage.setItem(LOGO_CACHE_KEY, d.logo);
        else localStorage.removeItem(LOGO_CACHE_KEY);
      }
      if (typeof d.shopName === 'string' && d.shopName.trim()) {
        currentShopName = d.shopName.trim();
      }
      renderHeaderLogo();
      renderLoginBrand();
    };
    if (AppDB.metaSync && typeof AppDB.metaSync.onDoc === 'function') {
      AppDB.metaSync.onDoc('branding', onBrandDoc);
    } else {
      AppDB.collections.meta.doc('branding').onSnapshot(onBrandDoc, () => {});
    }
  }

  applyUiPrefsToBody();
  polishLoginScreen();
  setupLogoBox();
  polishPillTabs();
  wireSearchClearButtons();
  polishQuickLinks();
})();
