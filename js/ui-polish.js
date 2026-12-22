(function () {
  const LOGO_CACHE_KEY = 'avm_brand_logo';
  const SHOP_CACHE_KEY = 'avm_shop_info';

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
      <path d="M32 6L58 32L32 58L6 32L32 6Z" fill="#0097A7" fill-opacity="0.14" stroke="#0097A7" stroke-width="2.5"/>
      <path d="M32 19a4 4 0 1 1 3.6 5.7c-.8.8-1.6 1.2-1.6 2.3v1.5" stroke="#062C54" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M16 40.5c0-1.5 1-2.8 2.4-3.4L32 30l13.6 7.1c1.4.6 2.4 1.9 2.4 3.4 0 1.4-1.1 2.5-2.5 2.5h-27c-1.4 0-2.5-1.1-2.5-2.5Z" fill="#FF5714" stroke="#062C54" stroke-width="2.2" stroke-linejoin="round"/>
    </svg>`;

  // 1. Complete Brand Theme (Deep Navy + Brand Teal + Hanger Orange) + Upgraded Login Screen
  if (!document.getElementById('ui-polish-css')) {
    const style = document.createElement('style');
    style.id = 'ui-polish-css';
    style.textContent = `
      :root {
        --brand-navy: #062C54;
        --brand-navy-light: #0B3E73;
        --brand-teal: #0097A7;
        --brand-teal-light: #E0F7FA;
        --brand-orange: #FF5714;
        --brand-orange-dark: #E04306;
        --brand-bg: #F3F9FA;
        --brand-border: #DCECEF;
      }

      body, #app-shell, .app-shell, main {
        background-color: var(--brand-bg) !important;
        color: var(--brand-navy);
      }

      /* ========== UPGRADED LOGIN SCREEN ========== */
      #login-screen {
        min-height: 100dvh;
        background:
          radial-gradient(circle at 12% 10%, rgba(0, 151, 167, 0.22) 0%, transparent 45%),
          radial-gradient(circle at 88% 85%, rgba(255, 87, 20, 0.14) 0%, transparent 46%),
          linear-gradient(160deg, #F3F9FA 0%, #E1F4F7 55%, #EFF8FA 100%) !important;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 24px 18px !important;
        box-sizing: border-box;
      }
      #login-screen.hidden {
        display: none !important;
      }
      .login-upgraded-card {
        position: relative;
        width: 100%;
        max-width: 370px;
        background: rgba(255, 255, 255, 0.96) !important;
        border: 1px solid rgba(220, 236, 239, 0.95) !important;
        border-radius: 24px !important;
        padding: 28px 22px 24px !important;
        box-shadow: 0 22px 48px rgba(6, 44, 84, 0.12), 0 4px 12px rgba(6, 44, 84, 0.05) !important;
        overflow: hidden;
        box-sizing: border-box;
      }
      .login-upgraded-card::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 5px;
        background: linear-gradient(90deg, var(--brand-navy) 0%, var(--brand-teal) 55%, var(--brand-orange) 100%);
      }
      .login-hero {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        margin-bottom: 22px;
      }
      .login-logo-frame {
        width: 88px;
        height: 88px;
        border-radius: 22px;
        background: #ffffff;
        border: 1.5px solid var(--brand-border);
        box-shadow: 0 10px 24px rgba(6, 44, 84, 0.11);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 8px;
        box-sizing: border-box;
        margin-bottom: 14px;
        overflow: hidden;
      }
      .login-logo-frame img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
        border-radius: 14px;
      }
      .login-shop-title {
        margin: 0;
        font-size: 20px;
        font-weight: 700;
        color: var(--brand-navy);
        letter-spacing: -0.01em;
        line-height: 1.25;
      }
      .login-portal-pill {
        display: inline-block;
        margin-top: 7px;
        padding: 3px 11px;
        border-radius: 999px;
        background: var(--brand-teal-light);
        color: #006978;
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }
      .login-old-brand {
        display: none !important;
      }
      #login-screen label {
        display: block;
        font-size: 12px !important;
        font-weight: 600 !important;
        color: #475569 !important;
        margin-bottom: 6px !important;
      }
      #login-screen input,
      #login-screen select {
        width: 100%;
        height: 46px !important;
        border-radius: 12px !important;
        border: 1.5px solid #D3E6EA !important;
        background: #F9FCFD !important;
        color: var(--brand-navy) !important;
        font-family: inherit !important;
        font-size: 14.5px !important;
        font-weight: 500 !important;
        padding: 0 14px !important;
        box-sizing: border-box !important;
        transition: border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease !important;
      }
      #login-screen input:focus,
      #login-screen select:focus {
        background: #ffffff !important;
        border-color: var(--brand-teal) !important;
        box-shadow: 0 0 0 3.5px rgba(0, 151, 167, 0.15) !important;
        outline: none !important;
      }
      #login-screen .login-btn,
      #login-screen button[type="submit"] {
        width: 100%;
        height: 48px !important;
        margin-top: 8px;
        border-radius: 13px !important;
        background: linear-gradient(135deg, var(--brand-navy-light) 0%, var(--brand-navy) 100%) !important;
        color: #ffffff !important;
        border: none !important;
        font-family: inherit !important;
        font-size: 15px !important;
        font-weight: 700 !important;
        letter-spacing: 0.02em;
        cursor: pointer;
        box-shadow: 0 8px 20px rgba(6, 44, 84, 0.24), inset 0 -2.5px 0 var(--brand-orange) !important;
        transition: transform 0.13s ease, box-shadow 0.13s ease !important;
      }
      #login-screen .login-btn:active,
      #login-screen button[type="submit"]:active {
        transform: scale(0.98);
      }
      .login-footer-note {
        margin-top: 16px;
        text-align: center;
        font-size: 11px;
        color: #64748b;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
      }
      .login-footer-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #16a34a;
        display: inline-block;
      }

      /* ========== APP HEADER & LOGO ========== */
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

      #role-banner-text { color: var(--brand-navy) !important; font-weight: 500; }

      /* Segmented Pill Tabs */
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
      .pill-tab-ico { width: 16px; height: 16px; flex-shrink: 0; }

      /* Cards */
      .card {
        background: #ffffff !important;
        border: 1px solid var(--brand-border) !important;
        border-radius: 16px !important;
        box-shadow: 0 4px 14px rgba(6, 44, 84, 0.05) !important;
      }

      /* Quick Links Heading */
      .ql-heading-enhanced {
        display: flex !important;
        align-items: center !important;
        gap: 7px !important;
        color: var(--brand-navy) !important;
        font-weight: 700 !important;
      }
      .ql-bolt { width: 14px; height: 14px; color: var(--brand-orange); flex-shrink: 0; }
      .ql-heading-line {
        flex: 1;
        height: 1.5px;
        margin-left: 8px;
        background: linear-gradient(90deg, rgba(0, 151, 167, 0.35), rgba(255, 87, 20, 0.3), transparent);
        border-radius: 99px;
      }

      /* Quick Link Button: Box-in-Box Monotone Style */
      .ql-clean-btn {
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: flex-start !important;
        gap: 7px !important;
        background: transparent !important;
        border: none !important;
        padding: 4px 2px !important;
        cursor: pointer !important;
      }
      .ql-outer-frame {
        padding: 4px;
        border-radius: 17px;
        background: #EEF6F8;
        border: 1px solid #DCECEF;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.14s ease;
      }
      .ql-clean-btn:active .ql-outer-frame {
        transform: scale(0.93);
      }
      .ql-mono-tile {
        width: 44px;
        height: 44px;
        border-radius: 13px;
        background: linear-gradient(145deg, var(--brand-navy-light) 0%, var(--brand-navy) 100%);
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 5px 12px rgba(6, 44, 84, 0.22);
      }
      .ql-mono-tile.is-orange {
        background: linear-gradient(145deg, #FF6D33 0%, var(--brand-orange-dark) 100%);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.26), 0 5px 12px rgba(255, 87, 20, 0.30);
      }
      .ql-mono-tile.is-teal {
        background: linear-gradient(145deg, #00ACC1 0%, #007E8C 100%);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 5px 12px rgba(0, 151, 167, 0.26);
      }
      .ql-mono-tile svg {
        width: 21px;
        height: 21px;
        stroke: #ffffff;
        fill: none;
        stroke-width: 1.9;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .ql-clean-label {
        font-size: 11.5px !important;
        font-weight: 600 !important;
        color: var(--brand-navy) !important;
        line-height: 1.2 !important;
        text-align: center !important;
      }

      /* Inputs & Filter */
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

      /* Primary FAB Buttons */
      [data-action="add-new-sale"],
      [data-action="add-new-item"],
      .fab, .fab-btn {
        background: linear-gradient(135deg, var(--brand-orange) 0%, var(--brand-orange-dark) 100%) !important;
        color: #ffffff !important;
        border: none !important;
        box-shadow: 0 8px 20px rgba(255, 87, 20, 0.34) !important;
      }

      /* Items Module & Filters */
      .cat-pill { background: var(--brand-teal-light) !important; color: var(--brand-navy) !important; }
      .f-chip.active { background: var(--brand-teal) !important; border-color: var(--brand-teal) !important; color: #ffffff !important; }
      .btn-primary { background: var(--brand-teal) !important; color: #ffffff !important; }
      .item-name, .mod-title { color: var(--brand-navy) !important; }

      /* Bottom Nav */
      nav, .bottom-nav { background: #ffffff !important; border-top: 1px solid var(--brand-border) !important; }
      .nav-btn { color: #64748b !important; }
      .nav-btn.active { color: var(--brand-teal) !important; font-weight: 600 !important; }
      .nav-btn.active svg { stroke: var(--brand-teal) !important; }

      .toast { background: var(--brand-navy) !important; color: #ffffff !important; }
      .ui-sheet-toggles {
        display: flex; flex-direction: column; gap: 8px;
        margin: 10px 0 6px; padding: 10px;
        border: 1px solid var(--brand-border); border-radius: 14px; background: #F8FCFD;
      }
      .ui-sheet-toggle-row {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 6px 4px; cursor: pointer; font-size: 13px; font-weight: 600; color: var(--brand-navy);
      }
      .ui-sheet-toggle-row small { display: block; font-size: 10.5px; font-weight: 500; color: #64748b; }
      .ui-sheet-toggle-row input { width: 18px; height: 18px; accent-color: var(--brand-teal); cursor: pointer; flex-shrink: 0; }
    `;
    document.head.appendChild(style);
  }

  // Helper to update logo & shop name everywhere (header + login screen)
  function renderLoginBrand() {
    const logoBox = document.getElementById('login-brand-logo');
    const titleEl = document.getElementById('login-brand-title');
    if (logoBox) {
      const safeUrl = safeImgSrc(currentLogoUrl);
      if (safeUrl) {
        logoBox.innerHTML = `<img src="${safeUrl}" alt="Logo" />`;
      } else {
        logoBox.innerHTML = FALLBACK_HANGER_SVG;
      }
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

  // 2. Upgrade Login Screen (keeps all existing form inputs & listeners intact)
  function polishLoginScreen() {
    const loginScreen = document.getElementById('login-screen');
    if (!loginScreen || document.getElementById('login-brand-hero')) return;

    const card = loginScreen.querySelector('.login-card, .card, .auth-card') ||
      (loginScreen.querySelector('form') ? loginScreen.querySelector('form').parentElement : null) ||
      loginScreen.firstElementChild;
    if (!card) return;

    card.classList.add('login-upgraded-card');

    // Hide old plain brand elements inside card (without touching form, inputs, or buttons)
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

  // 4. Pill Tab Icons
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

  // 5. Crisp White Icons for Monotone Boxes
  const WHITE_ICONS = {
    addTxn: '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 18v-6"/><path d="M9 15h6"/></svg>',
    saleReport: '<svg viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>',
    settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    showAll: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.8"/><rect x="14" y="3" width="7" height="7" rx="1.8"/><rect x="3" y="14" width="7" height="7" rx="1.8"/><rect x="14" y="14" width="7" height="7" rx="1.8"/></svg>',
    store: '<svg viewBox="0 0 24 24"><path d="M3 9l1.5-5h15L21 9"/><path d="M3 9v1a3 3 0 0 0 6 0V9m0 1a3 3 0 0 0 6 0V9m0 1a3 3 0 0 0 6 0V9"/><path d="M5 12v8h14v-8"/><path d="M10 20v-5h4v5"/></svg>',
    stock: '<svg viewBox="0 0 24 24"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
    itemSettings: '<svg viewBox="0 0 24 24"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>'
  };

  function getIconConfig(label) {
    const t = label.toLowerCase();
    if (t.includes('add')) return { svg: WHITE_ICONS.addTxn, tone: 'is-orange' };
    if (t.includes('store') || t.includes('online')) return { svg: WHITE_ICONS.store, tone: 'is-teal' };
    if (t.includes('report') || t.includes('sale')) return { svg: WHITE_ICONS.saleReport, tone: '' };
    if (t.includes('stock') || t.includes('summary')) return { svg: WHITE_ICONS.stock, tone: '' };
    if (t.includes('item') && t.includes('setting')) return { svg: WHITE_ICONS.itemSettings, tone: '' };
    if (t.includes('setting')) return { svg: WHITE_ICONS.settings, tone: '' };
    return { svg: WHITE_ICONS.showAll, tone: '' };
  }

  function polishQuickLinks() {
    const allEls = document.querySelectorAll('#tab-home *, #tab-items *');
    allEls.forEach((el) => {
      if (el.children.length > 0) return;
      if (el.textContent.trim().toLowerCase() !== 'quick links') return;

      if (!el.classList.contains('ql-heading-enhanced')) {
        el.classList.add('ql-heading-enhanced');
        el.innerHTML = `<svg class="ql-bolt" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/></svg><span>Quick Links</span><span class="ql-heading-line"></span>`;
      }

      const card = el.closest('.card') || el.parentElement;
      if (!card) return;

      card.querySelectorAll('button').forEach((btn) => {
        if (btn.classList.contains('ql-clean-btn')) return;
        const labelText = btn.textContent.trim();
        if (!labelText) return;

        const { svg, tone } = getIconConfig(labelText);
        btn.classList.add('ql-clean-btn');
        btn.innerHTML = `
          <div class="ql-outer-frame">
            <div class="ql-mono-tile ${tone}">${svg}</div>
          </div>
          <span class="ql-clean-label">${labelText}</span>
        `;
      });
    });
  }

  // 6. Live Firebase branding sync (feeds BOTH Header logo & Login screen logo/name)
  if (window.AppDB && AppDB.collections && AppDB.collections.meta) {
    AppDB.collections.meta.doc('branding').onSnapshot((doc) => {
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
    }, () => {});
  }

  const DC_BAR_KEY = 'avm_show_dc_bar';
  const OUT_BAR_KEY = 'avm_show_outlet_bar';

  function readFlag(key, defaultVal) {
    try {
      const v = localStorage.getItem(key);
      if (v === null) return defaultVal;
      return v === '1';
    } catch { return defaultVal; }
  }

  function applyHomeBarVisibility() {
    const showDc = readFlag(DC_BAR_KEY, true);
    const showOut = readFlag(OUT_BAR_KEY, true);
    const dcBar = document.getElementById('dc-home-bar');
    if (dcBar) dcBar.style.display = showDc ? '' : 'none';
    const outBar = document.getElementById('pos-outlet-filters');
    if (outBar) {
      if (!showOut) outBar.style.display = 'none';
      else if (!outBar.classList.contains('is-hidden')) outBar.style.display = '';
    }
  }

  window.AppDcBar = {
    isVisible: () => readFlag(DC_BAR_KEY, true),
    setVisible: (val) => {
      try { localStorage.setItem(DC_BAR_KEY, val ? '1' : '0'); } catch {}
      applyHomeBarVisibility();
    },
    toggle: () => {
      const next = !readFlag(DC_BAR_KEY, true);
      window.AppDcBar.setVisible(next);
      return next;
    }
  };

  window.AppOutletBar = {
    isVisible: () => readFlag(OUT_BAR_KEY, true),
    setVisible: (val) => {
      try { localStorage.setItem(OUT_BAR_KEY, val ? '1' : '0'); } catch {}
      applyHomeBarVisibility();
    },
    toggle: () => {
      const next = !readFlag(OUT_BAR_KEY, true);
      window.AppOutletBar.setVisible(next);
      return next;
    }
  };

  function injectShowMoreToggles() {
    applyHomeBarVisibility();
    const sheets = document.querySelectorAll('#sheet-home-more, [data-sheet="sheet-home-more"], .sheet.open, .bottom-sheet.open, .modal-sheet.open');
    sheets.forEach((sh) => {
      if (!sh || sh.offsetParent === null) return;
      const txt = (sh.textContent || '').toLowerCase();
      if (!txt.includes('today') && !txt.includes('more') && sh.id !== 'sheet-home-more') return;
      if (sh.querySelector('.ui-sheet-toggles')) {
        const dcChk = sh.querySelector('[data-ui-toggle="dc"]');
        const outChk = sh.querySelector('[data-ui-toggle="out"]');
        if (dcChk) dcChk.checked = readFlag(DC_BAR_KEY, true);
        if (outChk) outChk.checked = readFlag(OUT_BAR_KEY, true);
        return;
      }
      const box = document.createElement('div');
      box.className = 'ui-sheet-toggles';
      box.innerHTML = `
        <label class="ui-sheet-toggle-row">
          <div>Dryclean Lots Bar<small>Show/hide quick tracker strip on Home</small></div>
          <input type="checkbox" data-ui-toggle="dc" ${readFlag(DC_BAR_KEY, true) ? 'checked' : ''} />
        </label>
        <label class="ui-sheet-toggle-row">
          <div>Outlet Filter Chips<small>Show/hide shop filter row on Home</small></div>
          <input type="checkbox" data-ui-toggle="out" ${readFlag(OUT_BAR_KEY, true) ? 'checked' : ''} />
        </label>
      `;
      box.querySelector('[data-ui-toggle="dc"]').onchange = (e) => {
        window.AppDcBar.setVisible(e.target.checked);
      };
      box.querySelector('[data-ui-toggle="out"]').onchange = (e) => {
        window.AppOutletBar.setVisible(e.target.checked);
      };
      sh.appendChild(box);
    });
  }

  if (window.MutationObserver) {
    const obs = new MutationObserver(() => {
      polishQuickLinks();
      injectShowMoreToggles();
    });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
  }

  polishLoginScreen();
  setupLogoBox();
  polishPillTabs();
  polishQuickLinks();
  injectShowMoreToggles();
})();
