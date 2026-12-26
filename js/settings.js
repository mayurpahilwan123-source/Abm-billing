(function () {
  if (window.__settingsModuleLoaded) return;
  window.__settingsModuleLoaded = true;

  if (!window.AppDB || !AppDB.db || !AppDB.collections) return;

  const AUTH_CACHE_KEY = 'avm_auth_config_v1';
  const SESSION_KEY = 'avm_custom_session_v1';

  function getDefaultPerms() {
    if (window.AppRoles && AppRoles.DEFAULT_STAFF_PERMS) {
      return { ...AppRoles.DEFAULT_STAFF_PERMS };
    }
    return {
      viewDashboard: false, viewItemsTab: false, viewMenuTab: false,
      viewHeaderSettings: false, viewQuickLinks: false, viewTotalReceivable: false,
      viewReports: false, sendMessages: false, manageLogo: false,
      importExport: false, manageItems: false,
      createTxn: true, editOwnTxn: true, editAnyTxn: true, deleteTxn: true,
      receivePayment: true, createParty: true, editParty: true, deleteParty: true,
      viewPartyDues: true, viewPartyStatement: true, printTags: true
    };
  }

  function defaultAuthConfig() {
    return {
      ownerUsername: 'owner',
      ownerPin: '1234',
      ownerAccounts: [
        { id: 'own_primary', name: 'OWNER 1', username: 'owner', pin: '1234', active: true }
      ],
      staffAccounts: [
        { id: 'stf_default', name: 'COUNTER STAFF', username: 'staff', pin: '1234', role: 'Staff', canRide: true, active: true }
      ],
      staffPerms: getDefaultPerms(),
      perUserPerms: {}
    };
  }

  function normalizeOwnerAccounts(raw) {
    const primU = String((raw && raw.ownerUsername) || 'owner').trim().toLowerCase();
    const primP = String((raw && raw.ownerPin) || '1234').trim();
    let list = Array.isArray(raw && raw.ownerAccounts) && raw.ownerAccounts.length
      ? raw.ownerAccounts.map((o, idx) => ({
          id: o.id || ('own_' + idx),
          name: String(o.name || o.username || ('OWNER ' + (idx + 1))).trim().toUpperCase(),
          username: String(o.username || '').trim().toLowerCase(),
          pin: String(o.pin || '').trim(),
          active: o.active !== false
        })).filter(o => o.username && o.pin)
      : [{ id: 'own_primary', name: 'OWNER 1', username: primU, pin: primP, active: true }];

    // If primary ownerUsername/ownerPin was edited directly in Firebase Console, ensure it's reflected
    const hasPrim = list.some(o => o.username === primU);
    if (!hasPrim && primU && primP) {
      if (list.length === 1 && list[0].id === 'own_primary') {
        list[0].username = primU;
        list[0].pin = primP;
      } else {
        list.unshift({ id: 'own_primary', name: primU.toUpperCase(), username: primU, pin: primP, active: true });
      }
    }
    return list;
  }

  let authConfig = defaultAuthConfig();
  try {
    const raw = JSON.parse(localStorage.getItem(AUTH_CACHE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      authConfig = {
        ownerUsername: String(raw.ownerUsername || 'owner').trim().toLowerCase(),
        ownerPin: String(raw.ownerPin || '1234').trim(),
        ownerAccounts: normalizeOwnerAccounts(raw),
        staffAccounts: Array.isArray(raw.staffAccounts) && raw.staffAccounts.length
          ? raw.staffAccounts
          : defaultAuthConfig().staffAccounts,
        staffPerms: { ...getDefaultPerms(), ...(raw.staffPerms || {}) },
        perUserPerms: (raw.perUserPerms && typeof raw.perUserPerms === 'object') ? raw.perUserPerms : {}
      };
    }
  } catch {}

  let activeTab = 'staff';
  let settingsOpen = false;
  let authConfigSynced = false;

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function caps(str) { return String(str == null ? '' : str).toUpperCase(); }
  function toast(msg) { if (typeof showToast === 'function') showToast(msg); }
  function isOwner() { return Boolean(window.AppUser && window.AppUser.role === 'Owner'); }

  function persistAuthCache() {
    try { localStorage.setItem(AUTH_CACHE_KEY, JSON.stringify(authConfig)); } catch {}
  }

  async function saveAuthConfig(successMsg) {
    if (!AppDB.requireOnline()) return false;
    const primaryOwner = (authConfig.ownerAccounts || []).find(o => o.active !== false) || (authConfig.ownerAccounts || [])[0];
    if (primaryOwner) {
      authConfig.ownerUsername = String(primaryOwner.username || 'owner').trim().toLowerCase();
      authConfig.ownerPin = String(primaryOwner.pin || '1234').trim();
    }
    persistAuthCache();
    try {
      await AppDB.collections.meta.doc('auth_config').set(
        {
          ownerUsername: authConfig.ownerUsername,
          ownerPin: authConfig.ownerPin,
          ownerAccounts: authConfig.ownerAccounts,
          staffAccounts: authConfig.staffAccounts,
          staffPerms: authConfig.staffPerms,
          perUserPerms: authConfig.perUserPerms || {},
          updatedAt: AppDB.serverTimestamp()
        },
        { merge: true }
      );
      if (window.AppRoles && typeof AppRoles.setPerms === 'function') {
        AppRoles.setPerms(authConfig.staffPerms, authConfig.perUserPerms || {});
      }
      if (successMsg) toast(successMsg);
      return true;
    } catch {
      toast('Failed to save settings');
      return false;
    }
  }

  // --- CSS ---
  if (!document.getElementById('settings-module-css')) {
    const s = document.createElement('style');
    s.id = 'settings-module-css';
    s.textContent = `
      .st-tabs { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; margin-bottom: 12px; scrollbar-width: none; -ms-overflow-style: none; }
      .st-tabs::-webkit-scrollbar { display: none; }
      .st-ui-opt-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; margin-bottom: 10px; }
      .st-ui-opt {
        border: 1.5px solid var(--brand-border, #E6EEF5); background: #F8FAFC;
        border-radius: 12px; padding: 10px 6px; text-align: center; cursor: pointer;
        font-family: inherit; transition: all 0.14s ease;
      }
      .st-ui-opt.active {
        border-color: var(--brand-navy, #0D2B4E); background: #EFF6FF;
        box-shadow: 0 2px 8px rgba(13, 43, 78, 0.10);
      }
      .st-ui-swatch {
        width: 100%; height: 24px; border-radius: 7px; margin-bottom: 6px; box-sizing: border-box;
      }
      .st-ui-opt strong { display: block; font-size: 11px; color: var(--brand-navy, #0D2B4E); }
      .st-ui-opt small { display: block; font-size: 9.5px; color: #64748B; margin-top: 1px; }
      .st-ui-period-grid { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
      .st-ui-pchip {
        border: 1px solid #CBD5E1; background: #FFFFFF; color: var(--brand-navy, #0D2B4E);
        border-radius: 999px; padding: 6px 12px; font-family: inherit;
        font-size: 11.5px; font-weight: 600; cursor: pointer;
      }
      .st-ui-pchip.active {
        background: var(--brand-navy, #0D2B4E); border-color: var(--brand-navy, #0D2B4E); color: #FFFFFF;
      }
      .st-tab {
        height: 36px; min-height: 36px; padding: 0 14px; border-radius: 999px;
        border: 1px solid #DCE5EE; background: #FFFFFF; color: #0D2B4E;
        line-height: 1; white-space: nowrap; flex-shrink: 0;
        font-family: inherit; font-size: 12px; font-weight: 600; cursor: pointer;
        display: inline-flex; align-items: center; justify-content: center;
      }
      .st-tab.active {
        background: var(--brand-navy, #062C54); border-color: var(--brand-navy, #062C54); color: #fff;
      }
      .st-card {
        background: #fff; border: 1px solid var(--brand-border, #DCECEF);
        border-radius: 14px; padding: 14px; margin-bottom: 12px;
      }
      .st-card h4 {
        margin: 0 0 6px; font-size: 14px; color: var(--brand-navy, #062C54);
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
      }
      .st-muted { font-size: 11.5px; color: #64748b; line-height: 1.4; margin: 0 0 10px; }
      .st-row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px; }
      .st-label { display: block; font-size: 11px; font-weight: 600; color: #475569; margin-bottom: 4px; }
      .st-input {
        width: 100%; height: 40px; padding: 0 11px; border-radius: 10px;
        border: 1.5px solid var(--brand-border, #DCECEF); background: #fff;
        font-family: inherit; font-size: 13px; color: var(--brand-navy, #062C54);
        box-sizing: border-box;
      }
      .st-btn {
        height: 40px; border-radius: 10px; border: 1.5px solid var(--brand-border, #DCECEF);
        background: #fff; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer;
        padding: 0 12px; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      }
      .st-btn.full { width: 100%; margin-top: 6px; }
      .st-btn.primary { background: var(--brand-teal, #0097A7); border-color: var(--brand-teal, #0097A7); color: #fff; }
      .st-btn.navy { background: var(--brand-navy, #062C54); border-color: var(--brand-navy, #062C54); color: #fff; }
      .st-btn.orange { background: linear-gradient(135deg, var(--brand-orange, #FF5714) 0%, #E04306 100%); border: none; color: #fff; }
      .st-btn.sm { height: 30px; font-size: 11.5px; padding: 0 10px; border-radius: 8px; }
      .st-btn.danger { color: #dc2626; border-color: #fecaca; background: #fef2f2; }

      .st-staff-item {
        padding: 11px 12px; border: 1px solid #e6f0f2; border-radius: 12px;
        background: #f9fcfd; margin-bottom: 8px;
      }
      .st-staff-item.revoked { opacity: 0.65; background: #fff5f5; border-color: #fecaca; }
      .st-staff-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
      .st-staff-name { font-size: 13.5px; font-weight: 700; color: var(--brand-navy, #062C54); }
      .st-staff-meta { font-size: 11.5px; color: #64748b; margin-top: 3px; }
      .st-staff-acts { display: flex; gap: 6px; margin-top: 8px; }
      .st-badge {
        font-size: 9.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px;
      }
      .st-badge.on { background: #dcfce7; color: #15803d; }
      .st-badge.off { background: #ffe4e6; color: #be123c; }

      .st-perm-group {
        font-size: 11px; font-weight: 700; color: #0097A7;
        text-transform: uppercase; letter-spacing: 0.06em;
        margin: 12px 0 6px;
      }
      .st-perm-row {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 9px 0; border-bottom: 1px solid #eef4f6; cursor: pointer; user-select: none;
      }
      .st-perm-row:last-child { border-bottom: none; }
      .st-perm-txt strong { display: block; font-size: 12.5px; color: var(--brand-navy, #062C54); }
      .st-perm-txt small { display: block; font-size: 10.5px; color: #64748b; margin-top: 1px; }
      .st-switch {
        position: relative; width: 44px; height: 24px; border-radius: 999px;
        background: #CBD5E1; flex-shrink: 0; transition: background 0.16s ease;
      }
      .st-switch::after {
        content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px;
        border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgba(6,44,84,0.22);
        transition: transform 0.16s ease;
      }
      .st-switch.on { background: var(--brand-teal, #0097A7); }
      .st-switch.on::after { transform: translateX(20px); }

      .st-modal-bg {
        position: fixed; inset: 0; background: rgba(6,44,84,0.5);
        display: flex; align-items: center; justify-content: center; z-index: 10020; padding: 16px;
      }
      .st-modal {
        width: 100%; max-width: 360px; background: #fff; border-radius: 18px; padding: 16px;
        box-shadow: 0 20px 44px rgba(6,44,84,0.26);
      }
      .st-modal h4 {
        margin: 0 0 12px; font-size: 15.5px; color: var(--brand-navy, #062C54);
        display: flex; justify-content: space-between; align-items: center;
      }
      .st-menu-card {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 13px 14px; margin-bottom: 10px; cursor: pointer;
        background: #fff; border: 1px solid var(--brand-border, #DCECEF); border-radius: 14px;
      }
      .st-field { margin-bottom: 10px; }
      .st-textarea {
        width: 100%; padding: 8px 10px; border-radius: 10px;
        border: 1.5px solid var(--brand-border, #DCECEF); background: #fff;
        font-family: inherit; font-size: 12.5px; color: var(--brand-navy, #062C54);
        box-sizing: border-box; resize: vertical; line-height: 1.4;
      }
      .st-img-box {
        display: flex; align-items: center; gap: 10px; padding: 8px 10px;
        border: 1px solid var(--brand-border, #DCECEF); border-radius: 10px; background: #f8fcfd;
      }
      .st-thumb {
        width: 56px; height: 44px; border-radius: 7px; border: 1px solid #cbd5e1;
        background: #fff; display: flex; align-items: center; justify-content: center;
        font-size: 10px; font-weight: 700; color: #94a3b8; overflow: hidden; flex-shrink: 0;
      }
      .st-thumb img { width: 100%; height: 100%; object-fit: contain; display: block; }
      .st-img-acts { display: flex; gap: 6px; flex-wrap: wrap; }
      .st-var-chips {
        display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 10px;
      }
      .st-var-chip {
        border: 1px solid #99E1EC; background: #E6F8FB; color: #006064;
        border-radius: 999px; padding: 4px 10px;
        font-family: inherit; font-size: 11px; font-weight: 700; cursor: pointer;
        transition: transform 0.12s ease, background 0.12s ease;
      }
      .st-var-chip:active { transform: scale(0.94); background: #B2EBF2; }
      .st-wa-preview {
        background: #E7F8EC; border: 1px solid #BBE7C9; border-radius: 12px;
        padding: 10px 12px; margin-top: 8px; margin-bottom: 10px;
        font-size: 12px; color: #1E293B; line-height: 1.45; white-space: pre-wrap;
        word-break: break-word;
      }
      .st-wa-preview-lbl {
        font-size: 10px; font-weight: 700; color: #15803D; text-transform: uppercase;
        letter-spacing: 0.05em; margin-bottom: 4px; display: block;
      }
      .st-mode-list { display: flex; flex-direction: column; gap: 7px; margin-bottom: 12px; }
      .st-mode-opt {
        display: flex; align-items: flex-start; gap: 9px; padding: 9px 11px;
        border-radius: 11px; border: 1.5px solid var(--brand-border, #DCECEF);
        background: #F9FCFD; cursor: pointer; user-select: none;
      }
      .st-mode-opt.active {
        border-color: var(--brand-teal, #0097A7); background: #E6F8FB;
      }
      .st-mode-opt input { margin-top: 2px; accent-color: #0097A7; width: 16px; height: 16px; flex-shrink: 0; }
      .st-mode-opt strong { display: block; font-size: 12.5px; color: var(--brand-navy, #062C54); }
      .st-mode-opt small { display: block; font-size: 10.5px; color: #475569; margin-top: 1px; line-height: 1.35; }
      .st-out-add { display: flex; gap: 8px; margin-bottom: 10px; }
      .st-out-row {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 9px 11px; border-radius: 11px; margin-bottom: 7px;
        border: 1px solid #E2EEF1; background: #F9FCFD;
      }
      .st-out-row.is-def { background: #FFFBEB; border-color: #FCD34D; }
      .st-out-name { font-size: 13px; font-weight: 700; color: var(--brand-navy, #062C54); }
      .st-out-sub { font-size: 10.5px; color: #64748b; margin-top: 1px; }
      .st-out-acts { display: flex; gap: 5px; flex-shrink: 0; }
      .st-out-mini {
        height: 28px; padding: 0 8px; border-radius: 7px;
        border: 1px solid #CBD5E1; background: #fff; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 11px; font-weight: 700; cursor: pointer;
      }
      .st-out-mini.star { border-color: #FCD34D; background: #FEF3C7; color: #B45309; }
      .st-out-mini.star.on { background: #F59E0B; border-color: #F59E0B; color: #fff; }
      .st-out-mini.del { border-color: #FECACA; background: #FEF2F2; color: #DC2626; }
      .st-tok-mode-row { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; margin-bottom: 10px; }
      .st-tok-mode-btn {
        padding: 8px 10px; border-radius: 10px; border: 1.5px solid #CBD5E1;
        background: #F8FCFD; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 11.5px; font-weight: 700; cursor: pointer;
        text-align: center; line-height: 1.25;
      }
      .st-tok-mode-btn.active {
        background: var(--brand-navy, #062C54); border-color: var(--brand-navy, #062C54); color: #fff;
      }
      .st-out-tok-box {
        border: 1px solid #E2EEF1; border-radius: 11px; padding: 10px 11px;
        margin-bottom: 8px; background: #F9FCFD;
      }
      .st-out-tok-head {
        display: flex; justify-content: space-between; align-items: center;
        font-size: 12px; font-weight: 700; color: var(--brand-navy, #062C54); margin-bottom: 6px;
      }
    `;
    document.head.appendChild(s);
  }

  // --- Capture-phase Login Upgrade (Keypad PIN + Editable Multiple Owners, Staff & Riders in Firebase) ---
  function applyLoggedInUser(userObj) {
    window.AppUser = userObj;
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(userObj)); } catch {}
    if (window.AppSession && typeof window.AppSession.enterApp === 'function') {
      window.AppSession.enterApp(userObj);
      return;
    }
    const loginScreen = document.getElementById('login-screen');
    const appShell = document.getElementById('app-shell');
    if (loginScreen) loginScreen.classList.add('hidden');
    if (appShell) appShell.classList.remove('hidden');

    const banner = document.getElementById('role-banner-text');
    if (banner) {
      const nm = userObj.name ? ` (${esc(caps(userObj.name))})` : '';
      banner.innerHTML = `You're now logged in as <strong>${esc(userObj.role)}</strong>${nm}`;
    }
    if (window.AppRoles && typeof AppRoles.apply === 'function') AppRoles.apply();
    if (userObj.role === 'Rider' || userObj.role === 'Worker') {
      const trkBtn = document.querySelector('.nav-btn[data-tab="tab-tracker"]');
      if (trkBtn) trkBtn.click();
    }
    if (window.AppTracker && typeof window.AppTracker.onRoleChange === 'function') {
      window.AppTracker.onRoleChange(userObj);
    }
  }

  function forceLogout(reason) {
    window.AppUser = null;
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem('avm_user');
      localStorage.removeItem('avm_billing_user');
    } catch {}
    if (typeof window.clearKeypadPin === 'function') window.clearKeypadPin();
    if (window.AppTracker && typeof window.AppTracker.onLogout === 'function') {
      window.AppTracker.onLogout();
    }
    const loginScreen = document.getElementById('login-screen');
    const appShell = document.getElementById('app-shell');
    if (appShell) appShell.classList.add('hidden');
    if (loginScreen) loginScreen.classList.remove('hidden');
    if (window.AppActions && typeof AppActions.closeScreen === 'function') AppActions.closeScreen();
    if (reason) toast(reason);
  }

  function checkActiveStaffRevocation() {
    const u = window.AppUser;
    if (!u) return;
    const uname = String(u.username || '').trim().toLowerCase();
    if (u.role === 'Owner') {
      const owners = authConfig.ownerAccounts || [];
      if (owners.length) {
        const own = owners.find(o => (u.ownerId && o.id === u.ownerId) || (uname && String(o.username || '').trim().toLowerCase() === uname));
        if (own && own.active === false) {
          forceLogout('Your Owner access was revoked');
        }
      }
      return;
    }
    if (u.role !== 'Staff' && u.role !== 'Rider' && u.role !== 'Worker') return;
    const staff = (authConfig.staffAccounts || []).find(
      s => (u.staffId && s.id === u.staffId) || (uname && String(s.username || '').trim().toLowerCase() === uname)
    );
    if (!staff || staff.active === false) {
      forceLogout('Your access was revoked by Owner');
    }
  }

  function findLoginInputs(form) {
    const inputs = Array.from(form.querySelectorAll('input, select')).filter(el => el.type !== 'hidden' && el.type !== 'submit');
    const userEl = form.querySelector('#login-user, #login-username, #username, input[name*="user"], input[type="text"]') || inputs[0];
    const pinEl = form.querySelector('#login-pin, #login-pass, #login-password, #password, #pin, input[type="password"], input[type="number"], input[type="tel"]') || null;
    return { userEl, pinEl };
  }

  function setLoginError(msg) {
    const errEl = document.getElementById('login-error');
    if (errEl) {
      if (msg) {
        errEl.textContent = msg;
        errEl.classList.remove('hidden');
      } else {
        errEl.textContent = '';
        errEl.classList.add('hidden');
      }
    }
    if (msg) toast(msg);
  }

  function applyAuthDocData(d) {
    if (!d || typeof d !== 'object') return;
    if (d.ownerUsername) authConfig.ownerUsername = String(d.ownerUsername).trim().toLowerCase();
    if (d.ownerPin) authConfig.ownerPin = String(d.ownerPin).trim();
    authConfig.ownerAccounts = normalizeOwnerAccounts(d);
    if (Array.isArray(d.staffAccounts)) authConfig.staffAccounts = d.staffAccounts;
    if (d.staffPerms && typeof d.staffPerms === 'object') {
      authConfig.staffPerms = { ...getDefaultPerms(), ...d.staffPerms };
    }
    if (d.perUserPerms && typeof d.perUserPerms === 'object') {
      authConfig.perUserPerms = d.perUserPerms;
    }
    if (window.AppRoles && typeof AppRoles.setPerms === 'function') {
      AppRoles.setPerms(authConfig.staffPerms, authConfig.perUserPerms || {});
    }
    authConfigSynced = true;
    persistAuthCache();
  }

  function checkCredentials(uname, pin) {
    const uLow = String(uname || '').trim().toLowerCase();
    const pStr = String(pin || '').trim();

    // 1. Check all editable Owner accounts (case-insensitive username)
    const owners = authConfig.ownerAccounts || [];
    const matchedOwner = owners.find(o => String(o.username || '').trim().toLowerCase() === uLow);
    if (matchedOwner) {
      if (matchedOwner.active === false) {
        return { ok: false, error: 'Owner access revoked' };
      }
      if (pStr === String(matchedOwner.pin || '').trim()) {
        return {
          ok: true,
          user: {
            role: 'Owner',
            username: String(matchedOwner.username).trim().toUpperCase(),
            name: caps(matchedOwner.name || matchedOwner.username || 'OWNER'),
            ownerId: matchedOwner.id
          },
          msg: `Welcome, ${caps(matchedOwner.name || 'OWNER')}`
        };
      }
      return { ok: false, error: 'Wrong PIN for Owner account' };
    }

    // Legacy fallback if ownerUsername/ownerPin edited directly in Firebase Console
    if (uLow === String(authConfig.ownerUsername || 'owner').trim().toLowerCase() && pStr === String(authConfig.ownerPin || '1234').trim()) {
      return {
        ok: true,
        user: { role: 'Owner', username: uLow.toUpperCase(), name: uLow.toUpperCase() },
        msg: 'Welcome, Owner'
      };
    }

    // 2. Check all editable Staff / Rider accounts (case-insensitive username)
    const match = (authConfig.staffAccounts || []).find(s => String(s.username || '').trim().toLowerCase() === uLow);
    if (match) {
      if (match.active === false) {
        return { ok: false, error: 'Access revoked — contact Owner' };
      }
      if (pStr === String(match.pin || '').trim()) {
        const assignedRole = match.role === 'Rider' ? 'Rider' : (match.role === 'Worker' ? 'Worker' : 'Staff');
        return {
          ok: true,
          user: {
            role: assignedRole,
            username: String(match.username).trim().toUpperCase(),
            name: caps(match.name || match.username),
            staffId: match.id,
            canRide: match.canRide !== false
          },
          msg: `Welcome, ${caps(match.name || assignedRole)}`
        };
      }
      return { ok: false, error: 'Wrong PIN' };
    }
    return { ok: false, error: 'Invalid username or PIN' };
  }

  let loginBusy = false;
  async function handleCustomLogin(form) {
    if (loginBusy || !form) return;
    const { userEl, pinEl } = findLoginInputs(form);
    const uname = String(userEl ? userEl.value : '').trim().toLowerCase();
    const keypadPin = typeof window.getKeypadPin === 'function' ? String(window.getKeypadPin() || '').trim() : '';
    const pin = keypadPin || String(pinEl ? pinEl.value : '').trim();

    if (!uname || !pin) {
      setLoginError('Enter username and PIN');
      return;
    }

    let res = checkCredentials(uname, pin);

    // If not matched locally (e.g. new device or updated PIN in Firebase), fetch live auth_config once
    if (!res.ok && navigator.onLine) {
      loginBusy = true;
      const submitBtn = form.querySelector('.login-btn, button[type="submit"]');
      const origTxt = submitBtn ? submitBtn.textContent : '';
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Checking...'; }
      try {
        if (window.AppDB && window.AppDB.persistenceReady) await window.AppDB.persistenceReady;
        const snap = await AppDB.collections.meta.doc('auth_config').get({ source: 'server' }).catch(() => AppDB.collections.meta.doc('auth_config').get());
        if (snap && snap.exists) applyAuthDocData(snap.data());
        res = checkCredentials(uname, pin);
      } catch {}
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = origTxt || 'Sign In'; }
      loginBusy = false;
    }

    if (res.ok) {
      setLoginError('');
      if (pinEl) pinEl.value = '';
      if (typeof window.clearKeypadPin === 'function') window.clearKeypadPin();
      applyLoggedInUser(res.user);
      toast(res.msg);
    } else {
      setLoginError(res.error);
    }
  }

  // Intercept BOTH Sign In button click AND form submit in capture phase before app.js hardcoded check
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('#login-screen .login-btn, #login-screen button[type="submit"]');
    if (!btn) return;
    const form = btn.closest('form') || document.querySelector('#login-screen form');
    if (!form) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    handleCustomLogin(form);
  }, true);

  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (!form || !form.closest('#login-screen')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    handleCustomLogin(form);
  }, true);

  // Clear custom session on logout button click
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('#logout-btn, [data-action="logout"], .logout-btn');
    if (!btn) return;
    try { localStorage.removeItem(SESSION_KEY); } catch {}
  }, true);

  // Restore saved custom session if present
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (saved && (saved.role === 'Owner' || saved.role === 'Staff' || saved.role === 'Rider' || saved.role === 'Worker')) {
      applyLoggedInUser(saved);
    }
  } catch {}

  // --- Permission Definitions ---
  const PERM_GROUPS = [
    {
      title: 'Biller & Customer Actions',
      items: [
        { key: 'createTxn', label: 'Create New Bills', desc: 'Allow creating new sale entries' },
        { key: 'editOwnTxn', label: 'Edit Own Bills', desc: 'Edit bills created by Staff' },
        { key: 'editAnyTxn', label: 'Edit Owner / Old Bills', desc: 'Edit any bill including Owner entries' },
        { key: 'deleteTxn', label: 'Delete Bills & Payments', desc: 'Delete any transaction or payment entry' },
        { key: 'receivePayment', label: 'Take / Receive Payment', desc: 'Collect due balance & link bills' },
        { key: 'createParty', label: 'Add New Customers', desc: 'Create new customer profiles' },
        { key: 'editParty', label: 'Edit Customer Details', desc: 'Update customer name, phone or address' },
        { key: 'deleteParty', label: 'Delete Customers', desc: 'Remove customer from Billing app' },
        { key: 'viewPartyDues', label: 'View Individual Customer Dues', desc: 'See due balance on each customer card' },
        { key: 'viewPartyStatement', label: 'View Party Statement', desc: 'See customer bill & payment ledger' },
        { key: 'printTags', label: 'Print Dryclean Tags', desc: 'Print token tags on taffeta/label roll (zero data stored)' },
        { key: 'viewTrackerTab', label: 'View Tracker Tab', desc: 'Show Pickup & Drop Tracker tab in bottom bar' },
        { key: 'riderModeEnabled', label: 'Act as Rider (Stops + Live GPS)', desc: 'Allow this staff to work pickup/drop stops & share live GPS' }
      ]
    },
    {
      title: 'Owner-Only / Sensitive Features',
      items: [
        { key: 'viewTotalReceivable', label: 'View Total Receivable & Today Sale', desc: 'Show total dues banner & daily totals' },
        { key: 'viewDashboard', label: 'Dashboard & Sale Graphs', desc: 'Access monthly revenue & dashboard tab' },
        { key: 'viewItemsTab', label: 'View Items / Rate List Tab', desc: 'Access Items tab in bottom nav' },
        { key: 'manageItems', label: 'Add / Edit / Delete Item Prices', desc: 'Modify laundry service rate list' },
        { key: 'viewQuickLinks', label: 'Home Quick Links & Show All', desc: 'Show Quick Links card on Home screen' },
        { key: 'viewMenuTab', label: 'Access Menu Tab', desc: 'Show Menu tab in bottom navigation' },
        { key: 'viewReports', label: 'View Reports (Sale / P&L / Day Book)', desc: 'Access financial reports' },
        { key: 'sendMessages', label: 'WhatsApp Bill & Reminders', desc: 'Share bill photos, statements & reminders' },
        { key: 'importExport', label: 'Sync & Bulk Import / Export', desc: 'Firebase sync, Contacts & Vyapar CSV' },
        { key: 'manageLogo', label: 'Change Business Logo', desc: 'Upload or remove header logo' }
      ]
    }
  ];

  // --- Owner Add / Edit Modal (Multiple Owners, all editable in Firebase) ---
  function openOwnerModal(existing = null) {
    const isEdit = Boolean(existing);
    const bg = document.createElement('div');
    bg.className = 'st-modal-bg';
    bg.innerHTML = `
      <form class="st-modal" id="st-owner-form">
        <h4>${isEdit ? 'Edit Owner Account' : 'Add New Owner'} <button type="button" id="owm-x" style="border:none;background:none;font-size:18px;cursor:pointer;color:#64748b;">✕</button></h4>
        <div class="field">
          <label class="st-label">Owner Name *</label>
          <input type="text" id="owm-name" data-caps="1" autocapitalize="characters" class="st-input" placeholder="E.G. VINMAI" value="${esc(caps(existing?.name || ''))}" required />
        </div>
        <div class="field">
          <label class="st-label">Login Username * (CAPS / no spaces)</label>
          <input type="text" id="owm-user" data-caps="1" autocapitalize="characters" class="st-input" placeholder="E.G. VINMAI" value="${esc(caps(existing?.username || ''))}" required />
        </div>
        <div class="field">
          <label class="st-label">Numeric PIN * (for Keypad login)</label>
          <input type="tel" inputmode="numeric" id="owm-pin" class="st-input" placeholder="e.g. 311085" value="${esc(existing?.pin || '')}" required />
        </div>
        <div class="mod-actions">
          <button type="button" class="btn-danger" id="owm-cancel" style="border-color:#cbd5e1;color:#475569;">Cancel</button>
          <button type="submit" class="btn-primary" id="owm-save">${isEdit ? 'Update Owner' : 'Add Owner'}</button>
        </div>
      </form>
    `;
    document.body.appendChild(bg);
    if (window.bindAutoCaps) window.bindAutoCaps(bg);
    const close = () => bg.remove();
    bg.querySelector('#owm-x').onclick = close;
    bg.querySelector('#owm-cancel').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

    bg.querySelector('#st-owner-form').onsubmit = async (e) => {
      e.preventDefault();
      const name = caps(bg.querySelector('#owm-name').value.trim());
      const username = bg.querySelector('#owm-user').value.trim().toLowerCase().replace(/\s+/g, '');
      const pin = bg.querySelector('#owm-pin').value.trim();

      if (!name || !username || !pin) { toast('Fill all fields'); return; }
      if (!/^\d{4,12}$/.test(pin)) { toast('Use 4 to 12 digits for Keypad PIN'); return; }

      const dupOwn = (authConfig.ownerAccounts || []).find(o =>
        String(o.username || '').toLowerCase() === username && (!isEdit || o.id !== existing.id)
      );
      const dupStf = (authConfig.staffAccounts || []).find(s => String(s.username || '').toLowerCase() === username);
      if (dupOwn || dupStf) { toast('This username is already taken'); return; }

      if (isEdit) {
        authConfig.ownerAccounts = (authConfig.ownerAccounts || []).map(o =>
          o.id === existing.id ? { ...o, name, username, pin } : o
        );
      } else {
        authConfig.ownerAccounts = authConfig.ownerAccounts || [];
        authConfig.ownerAccounts.push({ id: 'own_' + Date.now(), name, username, pin, active: true });
      }

      const ok = await saveAuthConfig(isEdit ? 'Owner updated' : 'Owner added');
      if (ok) { close(); renderSettingsBody(); }
    };
  }

  // --- Staff / Rider Add / Edit Modal ---
  function openStaffModal(existing = null) {
    const isEdit = Boolean(existing);
    const curMode = existing
      ? (existing.role === 'Worker' ? 'WORKER_ONLY' : (existing.role === 'Rider' ? 'RIDER_ONLY' : (existing.canRide === false ? 'STAFF_ONLY' : 'STAFF_RIDER')))
      : 'STAFF_RIDER';
    const bg = document.createElement('div');
    bg.className = 'st-modal-bg';
    bg.innerHTML = `
      <form class="st-modal" id="st-staff-form">
        <h4>${isEdit ? 'Edit Staff / Rider' : 'Add New Staff / Rider'} <button type="button" id="stm-x" style="border:none;background:none;font-size:18px;cursor:pointer;color:#64748b;">✕</button></h4>
        <div class="field">
          <label class="st-label">Full Name *</label>
          <input type="text" id="stm-name" data-caps="1" autocapitalize="characters" class="st-input" placeholder="E.G. SUMAN" value="${esc(caps(existing?.name || ''))}" required />
        </div>
        <div class="field">
          <label class="st-label">Login Username * (CAPS / no spaces)</label>
          <input type="text" id="stm-user" data-caps="1" autocapitalize="characters" class="st-input" placeholder="E.G. SUMAN" value="${esc(caps(existing?.username || ''))}" required />
        </div>
        <div class="field">
          <label class="st-label">Numeric PIN * (for Keypad login)</label>
          <input type="tel" inputmode="numeric" id="stm-pin" class="st-input" placeholder="e.g. 4567" value="${esc(existing?.pin || '')}" required />
        </div>
        <div class="field">
          <label class="st-label">Role Type</label>
          <select id="stm-role-mode" class="st-input">
            <option value="STAFF_RIDER" ${curMode === 'STAFF_RIDER' ? 'selected' : ''}>Staff + Rider (Shop &amp; Pickup/Drop)</option>
            <option value="STAFF_ONLY" ${curMode === 'STAFF_ONLY' ? 'selected' : ''}>Staff Only (Shop Counter)</option>
            <option value="RIDER_ONLY" ${curMode === 'RIDER_ONLY' ? 'selected' : ''}>Rider Only (Tracker &amp; GPS Only)</option>
            <option value="WORKER_ONLY" ${curMode === 'WORKER_ONLY' ? 'selected' : ''}>Worker (Location Only)</option>
          </select>
        </div>
        <div class="mod-actions">
          <button type="button" class="btn-danger" id="stm-cancel" style="border-color:#cbd5e1;color:#475569;">Cancel</button>
          <button type="submit" class="btn-primary" id="stm-save">${isEdit ? 'Update Account' : 'Add Account'}</button>
        </div>
      </form>
    `;
    document.body.appendChild(bg);
    if (window.bindAutoCaps) window.bindAutoCaps(bg);
    const close = () => bg.remove();
    bg.querySelector('#stm-x').onclick = close;
    bg.querySelector('#stm-cancel').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

    bg.querySelector('#st-staff-form').onsubmit = async (e) => {
      e.preventDefault();
      const name = caps(bg.querySelector('#stm-name').value.trim());
      const username = bg.querySelector('#stm-user').value.trim().toLowerCase().replace(/\s+/g, '');
      const pin = bg.querySelector('#stm-pin').value.trim();
      const modeVal = bg.querySelector('#stm-role-mode').value;
      const role = modeVal === 'WORKER_ONLY' ? 'Worker' : (modeVal === 'RIDER_ONLY' ? 'Rider' : 'Staff');
      const canRide = (modeVal === 'STAFF_RIDER' || modeVal === 'RIDER_ONLY');

      if (!name || !username || !pin) { toast('Fill all fields'); return; }
      if (!/^\d{4,12}$/.test(pin)) { toast('Use 4 to 12 digits for Keypad PIN'); return; }

      const dupOwn = (authConfig.ownerAccounts || []).find(o => String(o.username || '').toLowerCase() === username);
      if (dupOwn) { toast('Username clashes with an Owner account'); return; }
      const dup = (authConfig.staffAccounts || []).find(s =>
        String(s.username || '').toLowerCase() === username && (!isEdit || s.id !== existing.id)
      );
      if (dup) { toast('This username is already used'); return; }

      if (isEdit) {
        authConfig.staffAccounts = authConfig.staffAccounts.map(s =>
          s.id === existing.id ? { ...s, name, username, pin, role, canRide } : s
        );
      } else {
        authConfig.staffAccounts.push({
          id: 'stf_' + Date.now(),
          name,
          username,
          pin,
          role,
          canRide,
          active: true
        });
      }

      // Sync riderModeEnabled into perUserPerms for Staff accounts
      authConfig.perUserPerms = authConfig.perUserPerms || {};
      const uKey = username.toUpperCase();
      authConfig.perUserPerms[uKey] = {
        ...(authConfig.perUserPerms[uKey] || {}),
        riderModeEnabled: canRide,
        viewTrackerTab: canRide ? true : (authConfig.perUserPerms[uKey]?.viewTrackerTab ?? false)
      };

      const ok = await saveAuthConfig(isEdit ? 'Account updated' : 'Account added');
      if (ok) {
        close();
        renderSettingsBody();
      }
    };
  }

  // --- Settings Screen ---
  function openSettingsScreen(startTab = 'staff') {
    if (!isOwner()) {
      toast('Owner access only');
      return;
    }
    activeTab = startTab;
    settingsOpen = true;

    AppActions.openScreen(`
      <div class="mod-header">
        <button class="mod-back" id="st-back-btn">←</button>
        <div class="mod-title">SETTINGS</div>
      </div>
      <div class="mod-body" style="padding-bottom:44px;">
        <div class="st-tabs" id="st-tabs">
          <button type="button" class="st-tab" data-stt="staff">Staff &amp; PINs</button>
          <button type="button" class="st-tab" data-stt="perms">Permissions</button>
          <button type="button" class="st-tab" data-stt="shop">Shop &amp; Token</button>
          <button type="button" class="st-tab" data-stt="ui">UI</button>
          <button type="button" class="st-tab" data-stt="printing">Printing</button>
        </div>
        <div id="st-body"></div>
      </div>
    `);

    document.getElementById('st-back-btn').onclick = () => {
      settingsOpen = false;
      AppActions.closeScreen();
    };
    document.getElementById('st-tabs').onclick = (e) => {
      const b = e.target.closest('.st-tab');
      if (!b) return;
      activeTab = b.dataset.stt;
      renderSettingsBody();
    };
    renderSettingsBody();
  }

  function renderSettingsBody() {
    document.querySelectorAll('#st-tabs .st-tab').forEach(b => {
      b.classList.toggle('active', b.dataset.stt === activeTab);
    });
    const host = document.getElementById('st-body');
    if (!host) return;

    if (activeTab === 'staff') renderStaffTab(host);
    else if (activeTab === 'perms') renderPermsTab(host);
    else if (activeTab === 'ui') renderUiTab(host);
    else if (activeTab === 'printing') renderPrintingTab(host);
    else renderShopTab(host);
  }

  let selectedPermTarget = '__DEFAULT__';

  function renderStaffTab(host) {
    const owners = authConfig.ownerAccounts || normalizeOwnerAccounts(authConfig);
    authConfig.ownerAccounts = owners;
    const accounts = authConfig.staffAccounts || [];

    host.innerHTML = `
      <div class="st-card">
        <h4>
          <span>Owner Accounts (${owners.length})</span>
          <button type="button" class="st-btn navy sm" id="st-add-owner">+ Add Owner</button>
        </h4>
        <p class="st-muted">Add or edit multiple Owner logins. All usernames &amp; PINs sync live via Firebase (nothing hardcoded).</p>
        <div id="st-owner-list">
          ${owners.map(o => `
            <div class="st-staff-item ${o.active === false ? 'revoked' : ''}" data-oid="${esc(o.id)}">
              <div class="st-staff-top">
                <div>
                  <div class="st-staff-name">${esc(caps(o.name || o.username))}</div>
                  <div class="st-staff-meta">Username: <strong>${esc(caps(o.username))}</strong> &nbsp;•&nbsp; PIN: <strong>${esc(o.pin)}</strong></div>
                </div>
                <span class="st-badge ${o.active === false ? 'off' : 'on'}">${o.active === false ? 'REVOKED' : 'OWNER'}</span>
              </div>
              <div class="st-staff-acts">
                <button type="button" class="st-btn sm" data-oact="edit">Edit</button>
                ${owners.length > 1 ? `<button type="button" class="st-btn sm" data-oact="toggle">${o.active === false ? 'Restore' : 'Revoke'}</button>` : ''}
                ${owners.length > 1 ? `<button type="button" class="st-btn sm danger" data-oact="del">Delete</button>` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="st-card">
        <h4>
          <span>Staff &amp; Rider Accounts (${accounts.length})</span>
          <button type="button" class="st-btn orange sm" id="st-add-staff">+ Add Staff</button>
        </h4>
        <p class="st-muted">Each account can be <strong>Staff + Rider</strong>, <strong>Staff Only</strong>, or <strong>Rider Only</strong>. Edit PINs or revoke access anytime.</p>
        <div id="st-staff-list">
          ${accounts.length ? accounts.map(s => {
            const roleTag = s.role === 'Worker' ? 'WORKER' : (s.role === 'Rider' ? 'RIDER ONLY' : (s.canRide === false ? 'STAFF ONLY' : 'STAFF + RIDER'));
            return `
            <div class="st-staff-item ${s.active === false ? 'revoked' : ''}" data-sid="${esc(s.id)}">
              <div class="st-staff-top">
                <div>
                  <div class="st-staff-name">${esc(caps(s.name || s.username))}</div>
                  <div class="st-staff-meta">User: <strong>${esc(caps(s.username))}</strong> &nbsp;•&nbsp; PIN: <strong>${esc(s.pin)}</strong> &nbsp;•&nbsp; <strong>${roleTag}</strong></div>
                </div>
                <span class="st-badge ${s.active === false ? 'off' : 'on'}">${s.active === false ? 'REVOKED' : 'ACTIVE'}</span>
              </div>
              <div class="st-staff-acts">
                <button type="button" class="st-btn sm" data-sact="toggle">${s.active === false ? 'Restore' : 'Revoke'}</button>
                <button type="button" class="st-btn sm" data-sact="edit">Edit</button>
                <button type="button" class="st-btn sm danger" data-sact="del">Delete</button>
              </div>
            </div>`;
          }).join('') : '<div class="st-muted" style="text-align:center;padding:12px 0;">No staff accounts yet — tap + Add Staff</div>'}
        </div>
      </div>
    `;

    host.querySelector('#st-add-owner').onclick = () => openOwnerModal(null);

    host.querySelectorAll('[data-oid]').forEach(card => {
      const oid = card.dataset.oid;
      const own = authConfig.ownerAccounts.find(o => o.id === oid);
      if (!own) return;
      const editBtn = card.querySelector('[data-oact="edit"]');
      if (editBtn) editBtn.onclick = () => openOwnerModal(own);
      const togBtn = card.querySelector('[data-oact="toggle"]');
      if (togBtn) {
        togBtn.onclick = async () => {
          const activeCount = authConfig.ownerAccounts.filter(o => o.active !== false).length;
          if (own.active !== false && activeCount <= 1) {
            toast('At least one active Owner is required');
            return;
          }
          own.active = (own.active === false);
          await saveAuthConfig(own.active ? 'Owner access restored' : 'Owner access revoked');
          renderStaffTab(host);
        };
      }
      const delBtn = card.querySelector('[data-oact="del"]');
      if (delBtn) {
        delBtn.onclick = async () => {
          const activeAfter = authConfig.ownerAccounts.filter(o => o.id !== oid && o.active !== false).length;
          if (activeAfter < 1) { toast('Cannot delete the last active Owner'); return; }
          if (!confirm(`Delete Owner "${caps(own.name)}" (${caps(own.username)})?`)) return;
          authConfig.ownerAccounts = authConfig.ownerAccounts.filter(o => o.id !== oid);
          await saveAuthConfig('Owner deleted');
          renderStaffTab(host);
        };
      }
    });

    host.querySelector('#st-add-staff').onclick = () => openStaffModal(null);

    host.querySelectorAll('[data-sid]').forEach(card => {
      const sid = card.dataset.sid;
      const staff = authConfig.staffAccounts.find(s => s.id === sid);
      if (!staff) return;

      card.querySelector('[data-sact="toggle"]').onclick = async () => {
        staff.active = (staff.active === false);
        await saveAuthConfig(staff.active ? `${caps(staff.name)} access restored` : `${caps(staff.name)} access revoked`);
        renderStaffTab(host);
      };
      card.querySelector('[data-sact="edit"]').onclick = () => openStaffModal(staff);
      card.querySelector('[data-sact="del"]').onclick = async () => {
        if (!confirm(`Delete account "${caps(staff.name)}" (${caps(staff.username)})?`)) return;
        authConfig.staffAccounts = authConfig.staffAccounts.filter(s => s.id !== sid);
        await saveAuthConfig('Account deleted');
        renderStaffTab(host);
      };
    });
  }

  function renderPermsTab(host) {
    const staffOnly = (authConfig.staffAccounts || []).filter(s => s.role !== 'Rider' && s.role !== 'Worker');
    if (selectedPermTarget !== '__DEFAULT__' && !staffOnly.some(s => caps(s.username) === selectedPermTarget)) {
      selectedPermTarget = '__DEFAULT__';
    }
    const isIndividual = selectedPermTarget !== '__DEFAULT__';
    const basePerms = authConfig.staffPerms || getDefaultPerms();
    const userOv = isIndividual ? ((authConfig.perUserPerms && authConfig.perUserPerms[selectedPermTarget]) || {}) : {};
    const effective = isIndividual ? { ...basePerms, ...userOv } : basePerms;

    host.innerHTML = `
      <div class="st-card">
        <h4>Staff Permissions</h4>
        <p class="st-muted">Set default rules for all Staff, or select a specific Staff member to customize their exact tasks.</p>
        <div class="st-field">
          <label class="st-label">Configure Permissions For:</label>
          <select id="st-perm-target" class="st-input">
            <option value="__DEFAULT__" ${!isIndividual ? 'selected' : ''}>ALL STAFF (Default Rules)</option>
            ${staffOnly.map(s => {
              const uKey = caps(s.username);
              return `<option value="${esc(uKey)}" ${selectedPermTarget === uKey ? 'selected' : ''}>${esc(caps(s.name || s.username))} (${esc(uKey)})</option>`;
            }).join('')}
          </select>
        </div>
        ${PERM_GROUPS.map(grp => `
          <div class="st-perm-group">${esc(grp.title)}</div>
          ${grp.items.map(it => {
            const on = Boolean(effective[it.key]);
            return `
              <div class="st-perm-row" data-pkey="${it.key}">
                <div class="st-perm-txt">
                  <strong>${esc(it.label)}</strong>
                  <small>${esc(it.desc)}</small>
                </div>
                <div class="st-switch ${on ? 'on' : ''}"></div>
              </div>`;
          }).join('')}
        `).join('')}
        <button type="button" class="st-btn full" id="st-reset-perms" style="margin-top:14px;">
          ${isIndividual ? `Reset ${esc(selectedPermTarget)} to Default Rules` : 'Reset Default Staff Rules'}
        </button>
      </div>
    `;

    host.querySelector('#st-perm-target').onchange = (e) => {
      selectedPermTarget = e.target.value || '__DEFAULT__';
      renderPermsTab(host);
    };

    host.querySelectorAll('.st-perm-row').forEach(row => {
      row.onclick = async () => {
        const key = row.dataset.pkey;
        const nextVal = !Boolean(effective[key]);
        if (isIndividual) {
          authConfig.perUserPerms = authConfig.perUserPerms || {};
          authConfig.perUserPerms[selectedPermTarget] = {
            ...(authConfig.perUserPerms[selectedPermTarget] || {}),
            [key]: nextVal
          };
          effective[key] = nextVal;
        } else {
          authConfig.staffPerms[key] = nextVal;
          effective[key] = nextVal;
        }
        row.querySelector('.st-switch').classList.toggle('on', nextVal);
        await saveAuthConfig(isIndividual
          ? `${selectedPermTarget}: ${nextVal ? 'Enabled' : 'Disabled'}`
          : (nextVal ? 'Permission enabled for Staff' : 'Permission revoked for Staff'));
      };
    });

    host.querySelector('#st-reset-perms').onclick = async () => {
      if (isIndividual) {
        if (!confirm(`Reset custom overrides for ${selectedPermTarget} back to default staff rules?`)) return;
        if (authConfig.perUserPerms) delete authConfig.perUserPerms[selectedPermTarget];
        await saveAuthConfig(`${selectedPermTarget} reset to default rules`);
      } else {
        if (!confirm('Reset all Staff permissions back to default biller rules?')) return;
        authConfig.staffPerms = getDefaultPerms();
        await saveAuthConfig('Staff permissions reset to default');
      }
      renderPermsTab(host);
    };
  }

  function safeImgUrl(url) {
    const s = String(url || '').trim();
    if (s.startsWith('data:image/') || s.startsWith('https://')) return s;
    return '';
  }

  function compressImgForBranding(file, maxW, maxH, asPng) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const sc = Math.min(1, maxW / img.width, maxH / img.height);
          const cw = Math.max(1, Math.round(img.width * sc));
          const ch = Math.max(1, Math.round(img.height * sc));
          const c = document.createElement('canvas');
          c.width = cw; c.height = ch;
          const ctx = c.getContext('2d');
          if (!asPng) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, cw, ch);
          }
          ctx.drawImage(img, 0, 0, cw, ch);
          let out = asPng ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.85);
          if (out.length > 180000) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, cw, ch);
            ctx.drawImage(img, 0, 0, cw, ch);
            out = c.toDataURL('image/jpeg', 0.72);
          }
          resolve(out);
        };
        img.onerror = () => reject(new Error('Invalid image'));
        img.src = ev.target.result;
      };
      reader.onerror = () => reject(new Error('Read failed'));
      reader.readAsDataURL(file);
    });
  }

  function renderUiTab(host) {
    const prefs = (window.AppUiPrefs && typeof window.AppUiPrefs.get === 'function')
      ? window.AppUiPrefs.get()
      : { billCardStyle: 'white', colorCodedStatus: true, showReadyIcon: false, dashDefaultPeriod: 'WEEK', compactCards: false, showBalanceOnPaid: true };

    const showToday = window.AppTodaySummary ? window.AppTodaySummary.isVisible() : (localStorage.getItem('avm_show_today_strip') === '1');
    const showDc = window.AppDcBarToggle ? window.AppDcBarToggle.isVisible() : (localStorage.getItem('avm_show_dc_bar') === '1');

    const periodOpts = [
      { id: 'TODAY', label: 'Today' },
      { id: 'WEEK', label: '7 Days (Default)' },
      { id: 'THIS_MONTH', label: 'This Month' },
      { id: 'LAST_MONTH', label: 'Last Month' },
      { id: 'M3', label: '3 Months' },
      { id: 'Y1', label: '1 Year' },
      { id: 'ALL', label: 'All Time' }
    ];

    host.innerHTML = `
      <div class="st-card">
        <h4>Home Bill Card Style</h4>
        <p class="st-muted">Choose how bill cards look on the Home screen. Changes apply instantly on this device (0 Firebase reads).</p>
        <div class="st-ui-opt-grid" id="st-ui-card-opts">
          <button type="button" class="st-ui-opt ${prefs.billCardStyle === 'white' ? 'active' : ''}" data-cstyle="white">
            <div class="st-ui-swatch" style="background:#FFFFFF;border:1px solid #CBD5E1;"></div>
            <strong>White</strong>
            <small>Clean Minimal</small>
          </button>
          <button type="button" class="st-ui-opt ${prefs.billCardStyle === 'border' ? 'active' : ''}" data-cstyle="border">
            <div class="st-ui-swatch" style="background:#FFFFFF;border:2px solid #F87171;"></div>
            <strong>Red Border</strong>
            <small>Status Outline</small>
          </button>
          <button type="button" class="st-ui-opt ${prefs.billCardStyle === 'tinted' ? 'active' : ''}" data-cstyle="tinted">
            <div class="st-ui-swatch" style="background:linear-gradient(180deg,#FEE2E2 0%,#FFFFFF 100%);border:1px solid #FCA5A5;"></div>
            <strong>Normal Red</strong>
            <small>Soft Tinted</small>
          </button>
        </div>

        <div class="st-perm-row" id="st-ui-color-status">
          <div class="st-perm-txt">
            <strong>Color-Coded Paid / Unpaid Pill</strong>
            <small>ON = orange/green/blue status pills • OFF = clean grey pill</small>
          </div>
          <div class="st-switch ${prefs.colorCodedStatus ? 'on' : ''}"></div>
        </div>
      </div>

      <div class="st-card">
        <h4>Dashboard Default Period</h4>
        <p class="st-muted">Select which time range opens automatically when you visit the Dashboard tab. Naturally set to <strong>7 Days</strong>.</p>
        <div class="st-ui-period-grid" id="st-ui-dash-periods">
          ${periodOpts.map(p => `
            <button type="button" class="st-ui-pchip ${prefs.dashDefaultPeriod === p.id ? 'active' : ''}" data-dp="${p.id}">${esc(p.label)}</button>
          `).join('')}
        </div>
      </div>

      <div class="st-card">
        <h4>Home Screen Toggles</h4>
        <p class="st-muted">Quickly show or hide extra buttons and sections on your Home screen.</p>

        <div class="st-perm-row" id="st-ui-ready-btn">
          <div class="st-perm-txt">
            <strong>Show Ready / Processing Icon</strong>
            <small>Display the Processing/Ready icon on Home bill cards (synced with Show All)</small>
          </div>
          <div class="st-switch ${prefs.showReadyIcon ? 'on' : ''}"></div>
        </div>

        <div class="st-perm-row" id="st-ui-today-strip">
          <div class="st-perm-txt">
            <strong>Today's Billed / Collected Strip</strong>
            <small>Show daily summary banner above bills on Home</small>
          </div>
          <div class="st-switch ${showToday ? 'on' : ''}"></div>
        </div>

        <div class="st-perm-row" id="st-ui-dc-bar">
          <div class="st-perm-txt">
            <strong>Dryclean Lots Live Tracker</strong>
            <small>Show DC partner tracking bar on Home screen</small>
          </div>
          <div class="st-switch ${showDc ? 'on' : ''}"></div>
        </div>

        <div class="st-perm-row" id="st-ui-compact">
          <div class="st-perm-txt">
            <strong>Compact Bill Cards</strong>
            <small>Tighter spacing so more bills fit on screen</small>
          </div>
          <div class="st-switch ${prefs.compactCards ? 'on' : ''}"></div>
        </div>

        <div class="st-perm-row" id="st-ui-paid-bal">
          <div class="st-perm-txt">
            <strong>Show Balance on Paid Bills</strong>
            <small>Show "Balance ₹ 0" next to Total on settled bills</small>
          </div>
          <div class="st-switch ${prefs.showBalanceOnPaid ? 'on' : ''}"></div>
        </div>

        <button type="button" class="st-btn full" id="st-ui-reset" style="margin-top:12px;">Reset UI to Defaults</button>
      </div>
    `;

    host.querySelectorAll('#st-ui-card-opts .st-ui-opt').forEach(btn => {
      btn.onclick = () => {
        const val = btn.dataset.cstyle;
        if (window.AppUiPrefs) window.AppUiPrefs.set({ billCardStyle: val });
        toast('Bill card style updated');
        renderUiTab(host);
      };
    });

    host.querySelector('#st-ui-color-status').onclick = () => {
      const next = !prefs.colorCodedStatus;
      if (window.AppUiPrefs) window.AppUiPrefs.set({ colorCodedStatus: next });
      toast(next ? 'Status pill colors ON' : 'Status pill colors OFF');
      renderUiTab(host);
    };

    host.querySelectorAll('#st-ui-dash-periods .st-ui-pchip').forEach(btn => {
      btn.onclick = () => {
        const dp = btn.dataset.dp;
        if (window.AppUiPrefs) window.AppUiPrefs.set({ dashDefaultPeriod: dp });
        if (window.AppDashboard && typeof window.AppDashboard.setPeriod === 'function') {
          window.AppDashboard.setPeriod(dp);
        }
        toast('Dashboard default updated');
        renderUiTab(host);
      };
    });

    host.querySelector('#st-ui-ready-btn').onclick = () => {
      const next = !prefs.showReadyIcon;
      if (window.AppUiPrefs) window.AppUiPrefs.set({ showReadyIcon: next });
      toast(next ? 'Ready / Processing icon ON' : 'Ready / Processing icon hidden');
      renderUiTab(host);
    };

    host.querySelector('#st-ui-today-strip').onclick = () => {
      const nowVis = window.AppTodaySummary ? window.AppTodaySummary.toggle() : false;
      toast(nowVis ? "Today's summary ON" : "Today's summary OFF");
      renderUiTab(host);
    };

    host.querySelector('#st-ui-dc-bar').onclick = () => {
      const nowVis = window.AppDcBarToggle ? window.AppDcBarToggle.toggle() : false;
      toast(nowVis ? 'Dryclean tracker ON' : 'Dryclean tracker OFF');
      renderUiTab(host);
    };

    host.querySelector('#st-ui-compact').onclick = () => {
      const next = !prefs.compactCards;
      if (window.AppUiPrefs) window.AppUiPrefs.set({ compactCards: next });
      toast(next ? 'Compact cards ON' : 'Compact cards OFF');
      renderUiTab(host);
    };

    host.querySelector('#st-ui-paid-bal').onclick = () => {
      const next = !prefs.showBalanceOnPaid;
      if (window.AppUiPrefs) window.AppUiPrefs.set({ showBalanceOnPaid: next });
      toast(next ? 'Paid bill balance shown' : 'Paid bill balance hidden');
      renderUiTab(host);
    };

    host.querySelector('#st-ui-reset').onclick = () => {
      if (window.AppUiPrefs) window.AppUiPrefs.reset();
      if (window.AppDashboard && typeof window.AppDashboard.setPeriod === 'function') {
        window.AppDashboard.setPeriod('WEEK');
      }
      toast('UI settings reset to defaults');
      renderUiTab(host);
    };
  }

  function renderPrintingTab(host) {
    if (window.AppTagPrinter && typeof window.AppTagPrinter.renderSettingsTab === 'function') {
      window.AppTagPrinter.renderSettingsTab(host);
    } else {
      host.innerHTML = `<div class="st-card"><h4>Printing Module Missing</h4><p class="st-muted">Please include <strong>js/print-tags.js</strong> in index.html to enable token tag printing.</p></div>`;
    }
  }

  function renderShopTab(host) {
    const lastTok = Number((window.AppCounters && window.AppCounters.lastBillNo) || 0);
    const b = window.AppBranding || {};
    let draftLogo = b.logo || '';
    let draftQr = b.qrImage || '';
    let draftSign = b.signature || '';
    let draftRemindImg = b.remindImage || '';

    const defaultTerms = [
      '1. Dryclean clothes require atleast 5 working days to get ready.',
      '2. No guarantee for stone-work, Tikli and Moti.',
      '3. Any Damage payable is 50% of cost, maximum upto Rs.1,000/-.'
    ].join('\n');
    const defaultReadyMsg = [
      'Hello *{name}*,',
      '',
      'Your clothes (Token: *{token}*) are *READY* to be collected at *{shop}*!',
      '',
      'Bill Total: {total}',
      'Pending Amount: *{due}*',
      '',
      'Address: {address}',
      '',
      'Please collect at your convenience. Thank you!'
    ].join('\n');
    const defaultBillMsg = [
      'Thank you *{name}* for choosing *{shop}*!',
      '',
      '*Service Bill (Token: {token})*',
      'Date: {date}',
      '----------------------------',
      '{items}',
      '----------------------------',
      '*Total: {total}*',
      'Paid: {paid} | Due: *{due}*',
      '',
      'We appreciate your business!'
    ].join('\n');
    const defaultRemindMsg = [
      'Hello *{name}*,',
      '',
      'This is a friendly reminder from *{shop}* regarding your pending balance of *{due}*.',
      '',
      'Unpaid Bills: {tokens}',
      'UPI ID: {upi}',
      '',
      'Please pay via the attached QR or UPI at your convenience. Thank you!'
    ].join('\n');
    const curShareMode = b.billShareMode || 'DIRECT_TEXT';
    const curRemindMode = b.remindShareMode || 'COPY_IMAGE_DIRECT';

    host.innerHTML = `
      <form class="st-card" id="st-shop-form">
        <h4>Shop Bill Info, UPI QR &amp; Signature</h4>
        <p class="st-muted">These details appear on every Service Bill photo and your Login screen. Syncs live to all devices.</p>

        <div class="st-field">
          <label class="st-label" for="st-sh-name">Shop Name *</label>
          <input type="text" id="st-sh-name" class="st-input" value="${esc(b.shopName || 'Professional Laundrywala 01')}" required />
        </div>

        <div class="st-field">
          <label class="st-label" for="st-sh-addr">Shop Address</label>
          <input type="text" id="st-sh-addr" class="st-input" value="${esc(b.address || '')}" placeholder="Shop no., landmark, area, city-pin" />
        </div>

        <div class="st-row2">
          <div>
            <label class="st-label" for="st-sh-phone">Phone No.</label>
            <input type="tel" id="st-sh-phone" class="st-input" value="${esc(b.phone || '')}" placeholder="8530016003" />
          </div>
          <div>
            <label class="st-label" for="st-sh-upi">UPI ID (Dynamic QR)</label>
            <input type="text" id="st-sh-upi" class="st-input" value="${esc(b.upiId || '')}" placeholder="name@okaxis" />
          </div>
        </div>

        <div class="st-field">
          <label class="st-label" for="st-sh-email">Email</label>
          <input type="email" id="st-sh-email" class="st-input" value="${esc(b.email || '')}" placeholder="shop@gmail.com" />
        </div>

        <div class="st-field">
          <label class="st-label" for="st-sh-signlbl">Signature Label</label>
          <input type="text" id="st-sh-signlbl" class="st-input" value="${esc(b.signLabel || 'For Professional Laundrywala')}" placeholder="For Professional Laundrywala" />
        </div>

        <div class="st-field">
          <label class="st-label">Business Logo</label>
          <div class="st-img-box">
            <div class="st-thumb" id="st-logo-thumb">${safeImgUrl(draftLogo) ? `<img src="${safeImgUrl(draftLogo)}" alt="Logo" />` : 'LOGO'}</div>
            <div class="st-img-acts">
              <button type="button" class="st-btn sm" id="st-logo-up">Upload Logo</button>
              <button type="button" class="st-btn sm danger" id="st-logo-rm" ${draftLogo ? '' : 'style="display:none;"'}>Remove</button>
            </div>
            <input type="file" id="st-logo-file" accept="image/*" style="display:none;" />
          </div>
        </div>

        <div class="st-field">
          <label class="st-label">Static UPI QR Image (Optional)</label>
          <div class="st-img-box">
            <div class="st-thumb" id="st-qr-thumb">${safeImgUrl(draftQr) ? `<img src="${safeImgUrl(draftQr)}" alt="QR" />` : 'QR'}</div>
            <div class="st-img-acts">
              <button type="button" class="st-btn sm" id="st-qr-up">Upload QR</button>
              <button type="button" class="st-btn sm danger" id="st-qr-rm" ${draftQr ? '' : 'style="display:none;"'}>Remove</button>
            </div>
            <input type="file" id="st-qr-file" accept="image/*" style="display:none;" />
          </div>
          <small style="display:block;font-size:10.5px;color:#64748b;margin-top:3px;">Leave blank to auto-generate dynamic amount QR from your UPI ID above.</small>
        </div>

        <div class="st-field">
          <label class="st-label">Signature Image (Optional)</label>
          <div class="st-img-box">
            <div class="st-thumb" id="st-sign-thumb">${safeImgUrl(draftSign) ? `<img src="${safeImgUrl(draftSign)}" alt="Sign" />` : 'SIGN'}</div>
            <div class="st-img-acts">
              <button type="button" class="st-btn sm" id="st-sign-up">Upload Sign</button>
              <button type="button" class="st-btn sm danger" id="st-sign-rm" ${draftSign ? '' : 'style="display:none;"'}>Remove</button>
            </div>
            <input type="file" id="st-sign-file" accept="image/*" style="display:none;" />
          </div>
        </div>

        <div class="st-field">
          <label class="st-label" for="st-sh-terms">Terms And Conditions (one per line)</label>
          <textarea id="st-sh-terms" class="st-textarea" rows="4">${esc(typeof b.terms === 'string' && b.terms.trim() ? b.terms : defaultTerms)}</textarea>
        </div>

        <button type="submit" class="st-btn orange full" id="st-save-shop">Save Shop Details</button>
      </form>

      <div class="st-card">
        <h4>Share Bill WhatsApp Settings</h4>
        <p class="st-muted">Choose what happens when you tap the <strong>Share</strong> icon on any bill card, and customize your pre-typed message.</p>
        <div class="st-mode-list" id="st-bill-modes">
          <label class="st-mode-opt ${curShareMode === 'DIRECT_TEXT' ? 'active' : ''}">
            <input type="radio" name="st-share-mode" value="DIRECT_TEXT" ${curShareMode === 'DIRECT_TEXT' ? 'checked' : ''} />
            <div>
              <strong>Direct WhatsApp Chat (2-Tap Fastest)</strong>
              <small>Opens customer's exact WhatsApp chat directly with your custom message &amp; bill pre-typed. Just press Send!</small>
            </div>
          </label>
          <label class="st-mode-opt ${curShareMode === 'PHOTO_CLIPBOARD' ? 'active' : ''}">
            <input type="radio" name="st-share-mode" value="PHOTO_CLIPBOARD" ${curShareMode === 'PHOTO_CLIPBOARD' ? 'checked' : ''} />
            <div>
              <strong>Copy Bill Photo + Direct Chat (Gboard Paste)</strong>
              <small>Copies Service Bill PNG to clipboard &amp; opens customer's chat directly with your message. Tap photo on keyboard &amp; Send.</small>
            </div>
          </label>
          <label class="st-mode-opt ${curShareMode === 'PHOTO_SHEET' ? 'active' : ''}">
            <input type="radio" name="st-share-mode" value="PHOTO_SHEET" ${curShareMode === 'PHOTO_SHEET' ? 'checked' : ''} />
            <div>
              <strong>Bill Photo (Android Share Sheet)</strong>
              <small>Generates PNG &amp; opens Android Share menu to attach photo to WhatsApp (requires picking contact).</small>
            </div>
          </label>
        </div>

        <label class="st-label">Customisable Bill Message / Caption</label>
        <div class="st-var-chips" id="st-bill-chips">
          <button type="button" class="st-var-chip" data-tag="{name}">+ {name}</button>
          <button type="button" class="st-var-chip" data-tag="{token}">+ {token}</button>
          <button type="button" class="st-var-chip" data-tag="{items}">+ {items}</button>
          <button type="button" class="st-var-chip" data-tag="{total}">+ {total}</button>
          <button type="button" class="st-var-chip" data-tag="{paid}">+ {paid}</button>
          <button type="button" class="st-var-chip" data-tag="{due}">+ {due}</button>
          <button type="button" class="st-var-chip" data-tag="{overall_due}">+ {overall_due}</button>
          <button type="button" class="st-var-chip" data-tag="{date}">+ {date}</button>
          <button type="button" class="st-var-chip" data-tag="{shop}">+ {shop}</button>
          <button type="button" class="st-var-chip" data-tag="{address}">+ {address}</button>
        </div>
        <textarea id="st-bill-tpl" class="st-textarea" rows="7">${esc(typeof b.billMsgTemplate === 'string' && b.billMsgTemplate.trim() ? b.billMsgTemplate : defaultBillMsg)}</textarea>
        <div class="st-wa-preview">
          <span class="st-wa-preview-lbl">Live Preview (Sample Bill)</span>
          <div id="st-bill-preview"></div>
        </div>
        <div class="st-row2" style="margin-bottom:0;">
          <button type="button" class="st-btn" id="st-bill-reset">Reset Default</button>
          <button type="button" class="st-btn orange" id="st-bill-save">Save Bill Share</button>
        </div>
      </div>

      <div class="st-card">
        <h4>Ready WhatsApp Message</h4>
        <p class="st-muted">Customize the message auto-typed when you tap <strong>Ready Msg</strong>. Tap any variable tag below to insert it at your cursor.</p>
        <div class="st-var-chips" id="st-ready-chips">
          <button type="button" class="st-var-chip" data-tag="{name}">+ {name}</button>
          <button type="button" class="st-var-chip" data-tag="{token}">+ {token}</button>
          <button type="button" class="st-var-chip" data-tag="{total}">+ {total}</button>
          <button type="button" class="st-var-chip" data-tag="{due}">+ {due}</button>
          <button type="button" class="st-var-chip" data-tag="{paid}">+ {paid}</button>
          <button type="button" class="st-var-chip" data-tag="{overall_due}">+ {overall_due}</button>
          <button type="button" class="st-var-chip" data-tag="{status}">+ {status}</button>
          <button type="button" class="st-var-chip" data-tag="{items}">+ {items}</button>
          <button type="button" class="st-var-chip" data-tag="{date}">+ {date}</button>
          <button type="button" class="st-var-chip" data-tag="{shop}">+ {shop}</button>
          <button type="button" class="st-var-chip" data-tag="{address}">+ {address}</button>
          <button type="button" class="st-var-chip" data-tag="{phone}">+ {phone}</button>
        </div>
        <textarea id="st-ready-tpl" class="st-textarea" rows="7">${esc(typeof b.readyMsgTemplate === 'string' && b.readyMsgTemplate.trim() ? b.readyMsgTemplate : defaultReadyMsg)}</textarea>
        <div class="st-wa-preview">
          <span class="st-wa-preview-lbl">Live Preview (Sample Customer)</span>
          <div id="st-ready-preview"></div>
        </div>
        <div class="st-row2" style="margin-bottom:0;">
          <button type="button" class="st-btn" id="st-ready-reset">Reset Default</button>
          <button type="button" class="st-btn primary" id="st-ready-save">Save Message</button>
        </div>
      </div>

      <div class="st-card">
        <h4>Payment Reminder WhatsApp Settings</h4>
        <p class="st-muted">Used when you tap the <strong>WhatsApp</strong> remind icon next to a customer's pending amount in the Customers tab (or inside Party Detail).</p>

        <div class="st-mode-list" id="st-rem-modes">
          <label class="st-mode-opt ${curRemindMode === 'COPY_IMAGE_DIRECT' ? 'active' : ''}">
            <input type="radio" name="st-rem-mode" value="COPY_IMAGE_DIRECT" ${curRemindMode === 'COPY_IMAGE_DIRECT' ? 'checked' : ''} />
            <div>
              <strong>Copy Image + Direct Chat (Like Bill Share)</strong>
              <small>Copies your reminder image (e.g. QR) to clipboard and opens the customer's exact WhatsApp chat with your message pre-typed. Tap image on keyboard &amp; Send.</small>
            </div>
          </label>
          <label class="st-mode-opt ${curRemindMode === 'SHARE_SHEET' ? 'active' : ''}">
            <input type="radio" name="st-rem-mode" value="SHARE_SHEET" ${curRemindMode === 'SHARE_SHEET' ? 'checked' : ''} />
            <div>
              <strong>Image + Message (Android Share Sheet)</strong>
              <small>Opens Android Share menu with image &amp; message attached (requires picking contact in WhatsApp).</small>
            </div>
          </label>
          <label class="st-mode-opt ${curRemindMode === 'DIRECT_TEXT' ? 'active' : ''}">
            <input type="radio" name="st-rem-mode" value="DIRECT_TEXT" ${curRemindMode === 'DIRECT_TEXT' ? 'checked' : ''} />
            <div>
              <strong>Direct WhatsApp Chat (Text Only)</strong>
              <small>Opens customer's chat directly with only your custom reminder message pre-typed.</small>
            </div>
          </label>
        </div>

        <div class="st-field">
          <label class="st-label">Reminder Image (e.g. UPI QR Code)</label>
          <div class="st-img-box">
            <div class="st-thumb" id="st-rem-thumb">${safeImgUrl(draftRemindImg) ? `<img src="${safeImgUrl(draftRemindImg)}" alt="Reminder" />` : 'IMG'}</div>
            <div class="st-img-acts">
              <button type="button" class="st-btn sm" id="st-rem-up">Upload Image</button>
              <button type="button" class="st-btn sm" id="st-rem-useqr" ${safeImgUrl(draftQr) ? '' : 'style="display:none;"'}>Use Shop QR</button>
              <button type="button" class="st-btn sm danger" id="st-rem-rm" ${draftRemindImg ? '' : 'style="display:none;"'}>Remove</button>
            </div>
            <input type="file" id="st-rem-file" accept="image/*" style="display:none;" />
          </div>
          <small style="display:block;font-size:10.5px;color:#64748b;margin-top:3px;">Tip: Tap <strong>Save Reminder</strong> after uploading or removing the image. Transparent QR PNGs get a white background when copied so they stay scannable.</small>
        </div>

        <label class="st-label">Customisable Payment Reminder Message</label>
        <div class="st-var-chips" id="st-rem-chips">
          <button type="button" class="st-var-chip" data-tag="{name}">+ {name}</button>
          <button type="button" class="st-var-chip" data-tag="{due}">+ {due}</button>
          <button type="button" class="st-var-chip" data-tag="{unpaid_bills}">+ {unpaid_bills}</button>
          <button type="button" class="st-var-chip" data-tag="{tokens}">+ {tokens}</button>
          <button type="button" class="st-var-chip" data-tag="{upi}">+ {upi}</button>
          <button type="button" class="st-var-chip" data-tag="{shop}">+ {shop}</button>
          <button type="button" class="st-var-chip" data-tag="{phone}">+ {phone}</button>
          <button type="button" class="st-var-chip" data-tag="{address}">+ {address}</button>
          <button type="button" class="st-var-chip" data-tag="{date}">+ {date}</button>
        </div>
        <textarea id="st-rem-tpl" class="st-textarea" rows="7">${esc(typeof b.remindMsgTemplate === 'string' && b.remindMsgTemplate.trim() ? b.remindMsgTemplate : defaultRemindMsg)}</textarea>
        <div class="st-wa-preview">
          <span class="st-wa-preview-lbl">Live Preview (Sample Customer)</span>
          <div id="st-rem-preview"></div>
          <div id="st-rem-img-note" style="margin-top:6px;font-size:10.5px;color:#15803D;font-weight:700;"></div>
        </div>
        <div class="st-row2" style="margin-bottom:0;">
          <button type="button" class="st-btn" id="st-rem-reset">Reset Default</button>
          <button type="button" class="st-btn orange" id="st-rem-save">Save Reminder</button>
        </div>
      </div>

      <div class="st-card">
        <h4>Shops / Outlets (AVM 1, AVM 2...)</h4>
        <p class="st-muted">Add, rename or remove shop outlets shown right next to Token No. Tap <strong>★ Default</strong> to pre-select an outlet for new bills.</p>
        <div class="st-out-add">
          <input type="text" id="st-out-inp" data-caps="1" autocapitalize="characters" class="st-input" placeholder="E.G. AVM 3" />
          <button type="button" class="st-btn orange" id="st-out-add-btn" style="white-space:nowrap;">+ Add</button>
        </div>
        <div id="st-out-list"></div>
      </div>

      <div class="st-card">
        <h4>Token Number Counter</h4>
        <p class="st-muted">Choose whether all shops share <strong>one token series</strong> or each shop keeps a <strong>separate token series</strong>. Next new bill uses <strong>Last Token + 1</strong>.</p>
        <div class="st-tok-mode-row" id="st-tok-mode-row">
          <button type="button" class="st-tok-mode-btn" data-tm="SHARED">Same Series (All Shops)</button>
          <button type="button" class="st-tok-mode-btn" data-tm="PER_OUTLET">Separate per Shop</button>
        </div>
        <div id="st-tok-shared-box">
          <div class="st-row2">
            <div>
              <label class="st-label">Last Used Token No.</label>
              <input type="number" id="st-last-tok" class="st-input" min="0" value="${lastTok}" />
            </div>
            <div>
              <label class="st-label">Next Bill Will Be</label>
              <input type="text" id="st-next-tok" class="st-input" value="${lastTok > 0 ? lastTok + 1 : 'Set once'}" disabled style="background:#f1f5f9;font-weight:700;" />
            </div>
          </div>
        </div>
        <div id="st-tok-outlet-box" style="display:none;"></div>
        <button type="button" class="st-btn primary full" id="st-save-tok">Save Token Counter</button>
      </div>

      <div class="st-card">
        <h4>Firebase Cache &amp; Read Saver</h4>
        <p class="st-muted">Verifies local IndexedDB cache so app opens stay near <strong>0–10 reads</strong> on the 50k/day Spark free tier.</p>
        <div id="st-cache-diag" style="font-size:12px;line-height:1.6;color:#334155;background:#F8FCFD;border:1px solid #DCECEF;border-radius:10px;padding:10px 12px;margin-bottom:10px;"></div>
        <button type="button" class="st-btn full" id="st-force-resync" style="background:#EFF6FF;color:#1D4ED8;border:1px solid #BFDBFE;">Full Cloud Refresh (Only If Needed)</button>
      </div>
    `;

    const diagEl = host.querySelector('#st-cache-diag');
    const renderCacheDiag = () => {
      if (!diagEl) return;
      const rs = window.__fsReadStats || {};
      const fmtT = (ms) => ms ? new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : 'Not yet';
      const lastErr = window.__idbLastError ? `<div style="color:#BE123C;font-weight:600;"><strong>Cache Write Error:</strong> ${esc(window.__idbLastError)}</div>` : '';
      diagEl.innerHTML = [
        `<div><strong>Firestore Cache:</strong> ${esc(window.__fsCacheStatus || 'unknown')} &nbsp;|&nbsp; <strong>IndexedDB:</strong> ${esc(window.__idbCacheStatus || 'unknown')}</div>`,
        `<div><strong>Cached Locally:</strong> ${(window.AppParties || []).length} Customers • ${(window.AppTxns || []).length} Bills • ${(window.AppItems || []).length} Items • ${(window.AppDcLots || []).length} DC Lots</div>`,
        `<div><strong>Boot Sources:</strong> Parties (${esc(rs.partiesSource || '-')}), Bills (${esc(rs.txnsSource || '-')}), Items (${esc(rs.itemsSource || '-')}), DC (${esc(rs.dcLotsSource || '-')})</div>`,
        `<div><strong>Session Docs Read:</strong> ${Number(rs.sessionReads || 0)} &nbsp;|&nbsp; <strong>Last Sync:</strong> ${fmtT(Math.max(rs.lastPartiesSyncMs || 0, rs.lastTxnsSyncMs || 0, rs.lastDcLotsSyncMs || 0))}</div>`,
        lastErr
      ].filter(Boolean).join('');
    };
    renderCacheDiag();
    const resyncBtn = host.querySelector('#st-force-resync');
    if (resyncBtn) {
      resyncBtn.onclick = async () => {
        if (!window.AppDB || typeof AppDB.forceFullResync !== 'function') return;
        if (!confirm('Force reload all customers, recent bills & items from Firebase? (Uses ~4k-5k reads)')) return;
        resyncBtn.disabled = true;
        resyncBtn.textContent = 'Syncing from Cloud...';
        try {
          await AppDB.forceFullResync();
          toast('Full cloud refresh complete');
          renderCacheDiag();
        } catch {
          toast('Cloud refresh failed');
        } finally {
          resyncBtn.disabled = false;
          resyncBtn.textContent = 'Full Cloud Refresh (Only If Needed)';
        }
      };
    }

    const wireUpload = (upSel, fileSel, rmSel, thumbSel, label, maxW, maxH, asPng, setter) => {
      host.querySelector(upSel).onclick = () => host.querySelector(fileSel).click();
      host.querySelector(fileSel).onchange = async (e) => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!f) return;
        try {
          const url = await compressImgForBranding(f, maxW, maxH, asPng);
          setter(url);
          host.querySelector(thumbSel).innerHTML = `<img src="${url}" alt="${label}" />`;
          host.querySelector(rmSel).style.display = '';
        } catch { toast('Could not read image'); }
      };
      host.querySelector(rmSel).onclick = () => {
        setter('');
        host.querySelector(thumbSel).textContent = label;
        host.querySelector(rmSel).style.display = 'none';
      };
    };

    wireUpload('#st-logo-up', '#st-logo-file', '#st-logo-rm', '#st-logo-thumb', 'LOGO', 220, 220, true, v => { draftLogo = v; });
    wireUpload('#st-qr-up', '#st-qr-file', '#st-qr-rm', '#st-qr-thumb', 'QR', 280, 280, false, v => {
      draftQr = v;
      const useQrBtn = host.querySelector('#st-rem-useqr');
      if (useQrBtn) useQrBtn.style.display = safeImgUrl(v) ? '' : 'none';
    });
    wireUpload('#st-sign-up', '#st-sign-file', '#st-sign-rm', '#st-sign-thumb', 'SIGN', 320, 140, true, v => { draftSign = v; });

    host.querySelector('#st-shop-form').onsubmit = async (e) => {
      e.preventDefault();
      if (!AppDB.requireOnline()) return;

      const shopName = host.querySelector('#st-sh-name').value.trim() || 'Professional Laundrywala 01';
      const address = host.querySelector('#st-sh-addr').value.trim();
      const phone = host.querySelector('#st-sh-phone').value.trim();
      const upiId = host.querySelector('#st-sh-upi').value.trim();
      const email = host.querySelector('#st-sh-email').value.trim();
      const signLabel = host.querySelector('#st-sh-signlbl').value.trim() || 'For Professional Laundrywala';
      const terms = host.querySelector('#st-sh-terms').value.trim();

      const btn = host.querySelector('#st-save-shop');
      btn.disabled = true;
      btn.textContent = 'Saving...';

      try {
        await AppDB.collections.meta.doc('branding').set(
          {
            shopName, address, phone, upiId, email, signLabel, terms,
            logo: draftLogo,
            qrImage: draftQr,
            signature: draftSign,
            updatedAt: AppDB.serverTimestamp()
          },
          { merge: true }
        );

        window.AppBranding = window.AppBranding || {};
        Object.assign(window.AppBranding, {
          shopName, address, phone, upiId, email, signLabel, terms,
          logo: draftLogo, qrImage: draftQr, signature: draftSign
        });
        try {
          if (draftLogo) localStorage.setItem('avm_brand_logo', draftLogo);
          else localStorage.removeItem('avm_brand_logo');
          localStorage.setItem('avm_shop_info', JSON.stringify({
            shopName, address, phone, email, signLabel, upiId,
            qrImage: draftQr, signature: draftSign, terms,
            readyMsgTemplate: (window.AppBranding && window.AppBranding.readyMsgTemplate) || defaultReadyMsg,
            billMsgTemplate: (window.AppBranding && window.AppBranding.billMsgTemplate) || defaultBillMsg,
            billShareMode: (window.AppBranding && window.AppBranding.billShareMode) || 'DIRECT_TEXT',
            remindMsgTemplate: (window.AppBranding && window.AppBranding.remindMsgTemplate) || defaultRemindMsg,
            remindImage: (window.AppBranding && window.AppBranding.remindImage) || '',
            remindShareMode: (window.AppBranding && window.AppBranding.remindShareMode) || 'COPY_IMAGE_DIRECT'
          }));
        } catch {}

        toast('Shop details saved');
      } catch {
        toast('Failed to save shop details');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Save Shop Details';
      }
    };

    // --- Share Bill WhatsApp Settings Handlers ---
    const billTplEl = host.querySelector('#st-bill-tpl');
    const billPrevEl = host.querySelector('#st-bill-preview');

    function updateBillPreview() {
      if (!billTplEl || !billPrevEl) return;
      const sampleShop = host.querySelector('#st-sh-name')?.value.trim() || b.shopName || 'Professional Laundrywala 01';
      const sampleAddr = host.querySelector('#st-sh-addr')?.value.trim() || b.address || 'Chovisawadi, Charholi Pune';
      const samplePhone = host.querySelector('#st-sh-phone')?.value.trim() || b.phone || '8530016003';
      const sampleVars = {
        name: 'RAJESH PATIL',
        customer: 'RAJESH PATIL',
        token: '1634',
        items: 'SHIRT DRYCLEAN (2 × ₹50) = ₹100\nSAREE DRYCLEAN (1 × ₹150) = ₹150',
        total: '₹ 250',
        paid: '₹ 100',
        due: '₹ 150',
        balance: '₹ 150',
        prev_due: '₹ 200',
        total_payable: '₹ 350',
        overall_due: '₹ 350',
        status: 'PARTIALLY PAID',
        date: '22-12-2026',
        shop: sampleShop,
        address: sampleAddr,
        phone: samplePhone
      };
      billPrevEl.textContent = billTplEl.value.replace(/\{\s*([a-zA-Z0-9_]+)\s*\}/g, (m, k) => {
        const key = String(k).toLowerCase();
        return Object.prototype.hasOwnProperty.call(sampleVars, key) ? sampleVars[key] : m;
      });
    }

    if (billTplEl) {
      billTplEl.addEventListener('input', updateBillPreview);
      updateBillPreview();
    }

    host.querySelectorAll('#st-bill-modes input[name="st-share-mode"]').forEach(rad => {
      rad.onchange = () => {
        host.querySelectorAll('#st-bill-modes .st-mode-opt').forEach(lbl => {
          lbl.classList.toggle('active', lbl.contains(rad) && rad.checked);
        });
      };
    });

    host.querySelectorAll('#st-bill-chips .st-var-chip').forEach(chip => {
      chip.onclick = () => {
        if (!billTplEl) return;
        const tag = chip.dataset.tag || '';
        const start = typeof billTplEl.selectionStart === 'number' ? billTplEl.selectionStart : billTplEl.value.length;
        const end = typeof billTplEl.selectionEnd === 'number' ? billTplEl.selectionEnd : billTplEl.value.length;
        billTplEl.value = billTplEl.value.slice(0, start) + tag + billTplEl.value.slice(end);
        const nextPos = start + tag.length;
        billTplEl.focus();
        try { billTplEl.setSelectionRange(nextPos, nextPos); } catch {}
        updateBillPreview();
      };
    });

    host.querySelector('#st-bill-reset').onclick = () => {
      if (!billTplEl) return;
      if (!confirm('Reset Bill message back to default template?')) return;
      billTplEl.value = defaultBillMsg;
      updateBillPreview();
    };

    host.querySelector('#st-bill-save').onclick = async () => {
      if (!AppDB.requireOnline()) return;
      const tpl = (billTplEl ? billTplEl.value : '').trim();
      const selRad = host.querySelector('#st-bill-modes input[name="st-share-mode"]:checked');
      const mode = selRad ? selRad.value : 'DIRECT_TEXT';
      if (!tpl) { toast('Message template cannot be empty'); return; }
      const btn = host.querySelector('#st-bill-save');
      btn.disabled = true;
      btn.textContent = 'Saving...';
      try {
        await AppDB.collections.meta.doc('branding').set(
          { billMsgTemplate: tpl, billShareMode: mode, updatedAt: AppDB.serverTimestamp() },
          { merge: true }
        );
        window.AppBranding = window.AppBranding || {};
        window.AppBranding.billMsgTemplate = tpl;
        window.AppBranding.billShareMode = mode;
        try {
          const cur = JSON.parse(localStorage.getItem('avm_shop_info') || '{}') || {};
          cur.billMsgTemplate = tpl;
          cur.billShareMode = mode;
          localStorage.setItem('avm_shop_info', JSON.stringify(cur));
        } catch {}
        toast('Bill share settings saved');
      } catch {
        toast('Failed to save bill share settings');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Save Bill Share';
      }
    };

    // --- Ready WhatsApp Message Template Handlers ---
    const readyTplEl = host.querySelector('#st-ready-tpl');
    const readyPrevEl = host.querySelector('#st-ready-preview');

    function updateReadyPreview() {
      if (!readyTplEl || !readyPrevEl) return;
      const sampleShop = host.querySelector('#st-sh-name')?.value.trim() || b.shopName || 'Professional Laundrywala 01';
      const sampleAddr = host.querySelector('#st-sh-addr')?.value.trim() || b.address || 'Chovisawadi, Charholi Pune';
      const samplePhone = host.querySelector('#st-sh-phone')?.value.trim() || b.phone || '8530016003';
      const sampleVars = {
        name: 'RAJESH PATIL',
        customer: 'RAJESH PATIL',
        token: '1634',
        total: '₹ 250',
        paid: '₹ 100',
        due: '₹ 150',
        balance: '₹ 150',
        overall_due: '₹ 350',
        status: 'PARTIALLY PAID',
        items: '2 SHIRT DRYCLEAN, 1 SAREE DRYCLEAN',
        date: '22-12-2026',
        shop: sampleShop,
        address: sampleAddr,
        phone: samplePhone
      };
      const rendered = readyTplEl.value.replace(/\{\s*([a-zA-Z0-9_]+)\s*\}/g, (m, k) => {
        const key = String(k).toLowerCase();
        return Object.prototype.hasOwnProperty.call(sampleVars, key) ? sampleVars[key] : m;
      });
      readyPrevEl.textContent = rendered;
    }

    if (readyTplEl) {
      readyTplEl.addEventListener('input', updateReadyPreview);
      updateReadyPreview();
    }

    host.querySelectorAll('#st-ready-chips .st-var-chip').forEach(chip => {
      chip.onclick = () => {
        if (!readyTplEl) return;
        const tag = chip.dataset.tag || '';
        const start = typeof readyTplEl.selectionStart === 'number' ? readyTplEl.selectionStart : readyTplEl.value.length;
        const end = typeof readyTplEl.selectionEnd === 'number' ? readyTplEl.selectionEnd : readyTplEl.value.length;
        const before = readyTplEl.value.slice(0, start);
        const after = readyTplEl.value.slice(end);
        readyTplEl.value = before + tag + after;
        const nextPos = start + tag.length;
        readyTplEl.focus();
        try { readyTplEl.setSelectionRange(nextPos, nextPos); } catch {}
        updateReadyPreview();
      };
    });

    host.querySelector('#st-ready-reset').onclick = () => {
      if (!readyTplEl) return;
      if (!confirm('Reset Ready message back to default template?')) return;
      readyTplEl.value = defaultReadyMsg;
      updateReadyPreview();
    };

    host.querySelector('#st-ready-save').onclick = async () => {
      if (!AppDB.requireOnline()) return;
      const tpl = (readyTplEl ? readyTplEl.value : '').trim();
      if (!tpl) { toast('Message template cannot be empty'); return; }
      const btn = host.querySelector('#st-ready-save');
      btn.disabled = true;
      btn.textContent = 'Saving...';
      try {
        await AppDB.collections.meta.doc('branding').set(
          { readyMsgTemplate: tpl, updatedAt: AppDB.serverTimestamp() },
          { merge: true }
        );
        window.AppBranding = window.AppBranding || {};
        window.AppBranding.readyMsgTemplate = tpl;
        try {
          const cur = JSON.parse(localStorage.getItem('avm_shop_info') || '{}') || {};
          cur.readyMsgTemplate = tpl;
          localStorage.setItem('avm_shop_info', JSON.stringify(cur));
        } catch {}
        toast('Ready message template saved');
      } catch {
        toast('Failed to save template');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Save Message';
      }
    };

    // --- Payment Reminder WhatsApp Settings Handlers ---
    const remTplEl = host.querySelector('#st-rem-tpl');
    const remPrevEl = host.querySelector('#st-rem-preview');
    const remImgNoteEl = host.querySelector('#st-rem-img-note');

    function updateRemindPreview() {
      if (!remTplEl || !remPrevEl) return;
      const sampleShop = host.querySelector('#st-sh-name')?.value.trim() || b.shopName || 'Professional Laundrywala 01';
      const sampleAddr = host.querySelector('#st-sh-addr')?.value.trim() || b.address || 'Chovisawadi, Charholi Pune';
      const samplePhone = host.querySelector('#st-sh-phone')?.value.trim() || b.phone || '8530016003';
      const sampleUpi = host.querySelector('#st-sh-upi')?.value.trim() || b.upiId || 'shop@okaxis';
      const sampleVars = {
        name: 'RAJESH PATIL',
        customer: 'RAJESH PATIL',
        due: '₹ 450',
        balance: '₹ 450',
        amount: '₹ 450',
        unpaid_bills: '2',
        tokens: '1632, 1634',
        upi: sampleUpi,
        shop: sampleShop,
        address: sampleAddr,
        phone: samplePhone,
        date: '22-12-2026'
      };
      remPrevEl.textContent = remTplEl.value.replace(/\{\s*([a-zA-Z0-9_]+)\s*\}/g, (m, k) => {
        const key = String(k).toLowerCase();
        return Object.prototype.hasOwnProperty.call(sampleVars, key) ? sampleVars[key] : m;
      });
      if (remImgNoteEl) {
        const selRad = host.querySelector('#st-rem-modes input[name="st-rem-mode"]:checked');
        const mode = selRad ? selRad.value : 'COPY_IMAGE_DIRECT';
        if (draftRemindImg && mode !== 'DIRECT_TEXT') {
          remImgNoteEl.textContent = mode === 'COPY_IMAGE_DIRECT'
            ? 'Image attached — will copy to clipboard when tapping Remind'
            : 'Image attached — will open Share menu with image';
        } else if (!draftRemindImg && mode !== 'DIRECT_TEXT') {
          remImgNoteEl.textContent = 'No image uploaded yet — text only will be sent';
        } else {
          remImgNoteEl.textContent = '';
        }
      }
    }

    wireUpload('#st-rem-up', '#st-rem-file', '#st-rem-rm', '#st-rem-thumb', 'IMG', 580, 580, true, v => {
      draftRemindImg = v;
      updateRemindPreview();
    });

    const useQrBtn = host.querySelector('#st-rem-useqr');
    if (useQrBtn) {
      useQrBtn.onclick = () => {
        const qrSrc = safeImgUrl(draftQr || b.qrImage || '');
        if (!qrSrc) { toast('Upload a Shop QR first'); return; }
        draftRemindImg = qrSrc;
        host.querySelector('#st-rem-thumb').innerHTML = `<img src="${qrSrc}" alt="Reminder" />`;
        host.querySelector('#st-rem-rm').style.display = '';
        updateRemindPreview();
        toast('Shop QR selected — tap Save Reminder');
      };
    }

    host.querySelectorAll('#st-rem-modes input[name="st-rem-mode"]').forEach(rad => {
      rad.onchange = () => {
        host.querySelectorAll('#st-rem-modes .st-mode-opt').forEach(lbl => {
          lbl.classList.toggle('active', lbl.contains(rad) && rad.checked);
        });
        updateRemindPreview();
      };
    });

    if (remTplEl) {
      remTplEl.addEventListener('input', updateRemindPreview);
      updateRemindPreview();
    }

    host.querySelectorAll('#st-rem-chips .st-var-chip').forEach(chip => {
      chip.onclick = () => {
        if (!remTplEl) return;
        const tag = chip.dataset.tag || '';
        const start = typeof remTplEl.selectionStart === 'number' ? remTplEl.selectionStart : remTplEl.value.length;
        const end = typeof remTplEl.selectionEnd === 'number' ? remTplEl.selectionEnd : remTplEl.value.length;
        remTplEl.value = remTplEl.value.slice(0, start) + tag + remTplEl.value.slice(end);
        const nextPos = start + tag.length;
        remTplEl.focus();
        try { remTplEl.setSelectionRange(nextPos, nextPos); } catch {}
        updateRemindPreview();
      };
    });

    host.querySelector('#st-rem-reset').onclick = () => {
      if (!remTplEl) return;
      if (!confirm('Reset Payment Reminder message back to default template?')) return;
      remTplEl.value = defaultRemindMsg;
      updateRemindPreview();
    };

    host.querySelector('#st-rem-save').onclick = async () => {
      if (!AppDB.requireOnline()) return;
      const tpl = (remTplEl ? remTplEl.value : '').trim();
      const selRad = host.querySelector('#st-rem-modes input[name="st-rem-mode"]:checked');
      const mode = selRad ? selRad.value : 'COPY_IMAGE_DIRECT';
      if (!tpl) { toast('Reminder message cannot be empty'); return; }
      const btn = host.querySelector('#st-rem-save');
      btn.disabled = true;
      btn.textContent = 'Saving...';
      try {
        await AppDB.collections.meta.doc('branding').set(
          { remindMsgTemplate: tpl, remindImage: draftRemindImg, remindShareMode: mode, updatedAt: AppDB.serverTimestamp() },
          { merge: true }
        );
        window.AppBranding = window.AppBranding || {};
        window.AppBranding.remindMsgTemplate = tpl;
        window.AppBranding.remindImage = draftRemindImg;
        window.AppBranding.remindShareMode = mode;
        try {
          const cur = JSON.parse(localStorage.getItem('avm_shop_info') || '{}') || {};
          cur.remindMsgTemplate = tpl;
          cur.remindImage = draftRemindImg;
          cur.remindShareMode = mode;
          localStorage.setItem('avm_shop_info', JSON.stringify(cur));
        } catch {}
        toast('Payment reminder settings saved');
      } catch {
        toast('Failed to save reminder settings');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Save Reminder';
      }
    };

    // --- Shops / Outlets Manager Handlers ---
    if (window.bindAutoCaps) window.bindAutoCaps(host);

    function getOutletsApi() {
      if (window.AppOutlets) return window.AppOutlets;
      return {
        list: ['AVM 1', 'AVM 2'],
        defaultOutlet: 'AVM 1',
        getAll: function () { return this.list.slice(); },
        getDefault: function () { return this.defaultOutlet; },
        save: async function (newList, newDef) {
          this.list = newList; this.defaultOutlet = newDef;
          await AppDB.collections.meta.doc('outlets').set(
            { list: newList, defaultOutlet: newDef, updatedAt: AppDB.serverTimestamp() },
            { merge: true }
          );
        }
      };
    }

    function drawOutletsList() {
      const box = host.querySelector('#st-out-list');
      if (!box) return;
      const api = getOutletsApi();
      const list = api.getAll();
      const def = api.getDefault();

      box.innerHTML = list.map(o => {
        const isDef = o === def;
        return `
          <div class="st-out-row ${isDef ? 'is-def' : ''}">
            <div>
              <div class="st-out-name">${esc(o)}</div>
              <div class="st-out-sub">${isDef ? 'Default outlet on new bills' : 'Tap ★ to set as default'}</div>
            </div>
            <div class="st-out-acts">
              <button type="button" class="st-out-mini star ${isDef ? 'on' : ''}" data-oact="def" data-out="${esc(o)}">${isDef ? '★ Default' : '☆'}</button>
              <button type="button" class="st-out-mini" data-oact="edit" data-out="${esc(o)}">Edit</button>
              <button type="button" class="st-out-mini del" data-oact="del" data-out="${esc(o)}">✕</button>
            </div>
          </div>`;
      }).join('');

      box.querySelectorAll('[data-oact]').forEach(btn => {
        btn.onclick = async () => {
          if (!AppDB.requireOnline()) return;
          const act = btn.dataset.oact;
          const out = btn.dataset.out;
          const cur = api.getAll();
          const curDef = api.getDefault();

          if (act === 'def') {
            await api.save(cur, out);
            toast(`Default outlet set to ${out}`);
            drawOutletsList();
            if (tokMode === 'PER_OUTLET') renderOutletTokenInputs();
          } else if (act === 'edit') {
            const raw = prompt(`Rename "${out}" to:`, out);
            if (raw == null) return;
            const next = caps(raw.trim());
            if (!next || next === out) return;
            if (cur.includes(next)) { toast('Outlet already exists'); return; }
            const nextList = cur.map(x => x === out ? next : x);
            const nextDef = curDef === out ? next : curDef;
            await api.save(nextList, nextDef);
            toast(`Renamed to ${next}`);
            drawOutletsList();
            if (tokMode === 'PER_OUTLET') renderOutletTokenInputs();
          } else if (act === 'del') {
            if (cur.length <= 1) { toast('At least one outlet is required'); return; }
            if (!confirm(`Remove outlet "${out}"? (Existing bills keep their saved label.)`)) return;
            const nextList = cur.filter(x => x !== out);
            const nextDef = curDef === out ? nextList[0] : curDef;
            await api.save(nextList, nextDef);
            toast(`Removed ${out}`);
            drawOutletsList();
            if (tokMode === 'PER_OUTLET') renderOutletTokenInputs();
          }
        };
      });
    }

    drawOutletsList();

    const outAddBtn = host.querySelector('#st-out-add-btn');
    const outInp = host.querySelector('#st-out-inp');
    if (outAddBtn && outInp) {
      outAddBtn.onclick = async () => {
        if (!AppDB.requireOnline()) return;
        const name = caps(outInp.value.trim());
        if (!name) { toast('Enter shop/outlet name'); return; }
        const api = getOutletsApi();
        const cur = api.getAll();
        if (cur.includes(name)) { toast('Outlet already exists'); return; }
        await api.save([...cur, name], api.getDefault());
        outInp.value = '';
        toast(`Added ${name}`);
        drawOutletsList();
            if (tokMode === 'PER_OUTLET') renderOutletTokenInputs();
      };
    }

    // --- Token Series Mode (Same Series vs Separate per Shop) ---
    window.AppCounters = window.AppCounters || { lastBillNo: 0, byOutlet: {}, tokenMode: 'SHARED' };
    if (!window.AppCounters.byOutlet || typeof window.AppCounters.byOutlet !== 'object') {
      window.AppCounters.byOutlet = {};
    }
    let tokMode = (window.AppCounters.tokenMode === 'PER_OUTLET') ? 'PER_OUTLET' : 'SHARED';

    const tokInp = host.querySelector('#st-last-tok');
    const nextInp = host.querySelector('#st-next-tok');
    const sharedBox = host.querySelector('#st-tok-shared-box');
    const outletBox = host.querySelector('#st-tok-outlet-box');

    function getCurrentOutletList() {
      if (window.AppOutlets && typeof window.AppOutlets.getAll === 'function') {
        return window.AppOutlets.getAll();
      }
      return ['AVM 1', 'AVM 2'];
    }
    function getDefaultOutletName() {
      if (window.AppOutlets && typeof window.AppOutlets.getDefault === 'function') {
        return window.AppOutlets.getDefault();
      }
      return getCurrentOutletList()[0] || 'AVM 1';
    }

    function renderOutletTokenInputs() {
      if (!outletBox) return;
      const outs = getCurrentOutletList();
      const defOut = getDefaultOutletName();
      const byOut = window.AppCounters.byOutlet || {};
      const baseShared = Number(window.AppCounters.lastBillNo) || 0;

      outletBox.innerHTML = outs.map((o, idx) => {
        const hasVal = Object.prototype.hasOwnProperty.call(byOut, o) && byOut[o] !== '' && byOut[o] != null;
        const curVal = hasVal ? Math.max(0, parseInt(byOut[o], 10) || 0) : (o === defOut ? baseShared : 0);
        const isDef = o === defOut;
        return `
          <div class="st-out-tok-box">
            <div class="st-out-tok-head">
              <span>${esc(o)} ${isDef ? '★ Default' : ''}</span>
              <span style="color:#0097A7;" id="st-out-next-${idx}">Next: ${curVal > 0 ? curVal + 1 : 'Set once'}</span>
            </div>
            <input type="number" class="st-input st-out-tok-inp" data-tok-out="${esc(o)}" data-next-id="st-out-next-${idx}" min="0" value="${curVal}" placeholder="Last used token" />
          </div>`;
      }).join('');

      outletBox.querySelectorAll('.st-out-tok-inp').forEach(inp => {
        inp.oninput = () => {
          const v = Math.max(0, parseInt(inp.value, 10) || 0);
          const lbl = host.querySelector('#' + inp.dataset.nextId);
          if (lbl) lbl.textContent = `Next: ${v > 0 ? v + 1 : 'Set once'}`;
        };
      });
    }

    function syncTokModeUI() {
      host.querySelectorAll('#st-tok-mode-row .st-tok-mode-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.tm === tokMode);
      });
      if (tokMode === 'PER_OUTLET') {
        if (sharedBox) sharedBox.style.display = 'none';
        if (outletBox) outletBox.style.display = '';
        renderOutletTokenInputs();
      } else {
        if (sharedBox) sharedBox.style.display = '';
        if (outletBox) outletBox.style.display = 'none';
      }
    }

    host.querySelectorAll('#st-tok-mode-row .st-tok-mode-btn').forEach(b => {
      b.onclick = () => {
        tokMode = b.dataset.tm;
        syncTokModeUI();
      };
    });

    if (tokInp && nextInp) {
      tokInp.oninput = () => {
        const v = parseInt(tokInp.value, 10) || 0;
        nextInp.value = v > 0 ? String(v + 1) : 'Set once';
      };
    }

    syncTokModeUI();

    host.querySelector('#st-save-tok').onclick = async () => {
      if (!AppDB.requireOnline()) return;
      const btn = host.querySelector('#st-save-tok');
      btn.disabled = true;
      btn.textContent = 'Saving...';

      const defOut = getDefaultOutletName();
      const nextByOut = { ...(window.AppCounters.byOutlet || {}) };
      let sharedVal = Math.max(0, parseInt(tokInp ? tokInp.value : 0, 10) || 0);

      if (tokMode === 'PER_OUTLET') {
        host.querySelectorAll('#st-tok-outlet-box .st-out-tok-inp').forEach(inp => {
          const o = inp.dataset.tokOut;
          const v = Math.max(0, parseInt(inp.value, 10) || 0);
          if (o) nextByOut[o] = v;
        });
        sharedVal = Number(nextByOut[defOut] || sharedVal || 0);
      } else {
        getCurrentOutletList().forEach(o => { nextByOut[o] = sharedVal; });
      }

      try {
        await AppDB.collections.meta.doc('counters').set(
          {
            tokenMode: tokMode,
            lastBillNo: sharedVal,
            byOutlet: nextByOut,
            updatedAt: AppDB.serverTimestamp()
          },
          { merge: true }
        );
        window.AppCounters.tokenMode = tokMode;
        window.AppCounters.lastBillNo = sharedVal;
        window.AppCounters.byOutlet = nextByOut;
        toast(tokMode === 'PER_OUTLET'
          ? 'Separate per-shop token counters saved'
          : (sharedVal > 0 ? `Shared series saved (Next: ${sharedVal + 1})` : 'Shared token counter cleared'));
      } catch {
        toast('Failed to update token counter');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Save Token Counter';
      }
    };
  }

  // --- Wire Header Settings Gear, Quick Links Txn Settings & Menu Card ---
  ['open-settings', 'txn-settings', 'open-txn-settings'].forEach(act => {
    AppActions.register(act, () => openSettingsScreen('staff'));
  });
  AppActions.register('open-print-settings', () => openSettingsScreen('printing'));
  AppActions.register('open-sms-settings', () => openSettingsScreen('shop'));

  function wireStaticTriggers() {
    // Wire header settings gear if it doesn't have a registered data-action
    const header = document.querySelector('#app-shell header') || document.querySelector('header');
    if (header) {
      header.querySelectorAll('button').forEach((btn) => {
        if (btn.id === 'brand-logo-box' || btn.id === 'logout-btn') return;
        if (btn.dataset.stWired === '1') return;
        const title = (btn.getAttribute('title') || btn.getAttribute('aria-label') || '').toLowerCase();
        const act = (btn.dataset.action || '').toLowerCase();
        if (act === 'logout' || title.includes('logout') || title.includes('log out')) return;
        if (title.includes('setting') || act.includes('setting') || btn.querySelector('svg')) {
          btn.dataset.stWired = '1';
          btn.addEventListener('click', (e) => {
            if (!btn.dataset.action) {
              e.preventDefault();
              openSettingsScreen('staff');
            }
          });
        }
      });
    }

    // Add Owner-only Settings card inside Menu tab
    const menuTab = document.getElementById('tab-menu');
    if (menuTab && !document.getElementById('st-menu-card')) {
      const card = document.createElement('div');
      card.id = 'st-menu-card';
      card.className = 'st-menu-card owner-only';
      card.innerHTML = `
        <div>
          <strong style="font-size:14px;color:var(--brand-navy,#062C54);">Settings: Staff, PINs &amp; Permissions</strong>
          <div style="font-size:11.5px;color:#64748b;margin-top:2px;">Staff &amp; PINs • Permissions • Shop • Tag Printing</div>
        </div>
        <span style="font-size:18px;color:var(--brand-teal,#0097A7);font-weight:700;">›</span>
      `;
      menuTab.prepend(card);
      card.onclick = () => openSettingsScreen('staff');
    }
  }

  // Live Firestore listener for auth_config (shared metaSync listener)
  const onAuthConfigDoc = (doc) => {
    if (!doc.exists) return;
    applyAuthDocData(doc.data() || {});
    checkActiveStaffRevocation();
    if (settingsOpen) renderSettingsBody();
  };
  if (AppDB.metaSync && typeof AppDB.metaSync.onDoc === 'function') {
    AppDB.metaSync.onDoc('auth_config', onAuthConfigDoc);
  } else {
    AppDB.collections.meta.doc('auth_config').onSnapshot(onAuthConfigDoc, () => {});
  }

  window.AppAuthConfig = {
    getWorkers: () => (authConfig.staffAccounts || []).filter(s => s && s.role === 'Worker' && s.active !== false),
    getStaffAccounts: () => (authConfig.staffAccounts || []).slice()
  };

  setTimeout(wireStaticTriggers, 250);
  setTimeout(wireStaticTriggers, 1000);
})();
