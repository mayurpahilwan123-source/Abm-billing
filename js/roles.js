(function () {
  if (window.__rolesModuleLoaded) return;
  window.__rolesModuleLoaded = true;

  const AUTH_CACHE_KEY = 'avm_auth_config_v1';
  const PER_USER_KEY = 'avm_per_user_perms_v1';

  const DEFAULT_STAFF_PERMS = {
    viewDashboard: false,
    viewItemsTab: false,
    viewMenuTab: false,
    viewTrackerTab: true,
    riderModeEnabled: true,
    viewHeaderSettings: false,
    viewQuickLinks: false,
    viewTotalReceivable: false,
    viewReports: false,
    sendMessages: false,
    manageLogo: false,
    importExport: false,
    manageItems: false,

    createTxn: true,
    editOwnTxn: true,
    editAnyTxn: true,
    deleteTxn: true,
    receivePayment: true,
    createParty: true,
    editParty: true,
    deleteParty: true,
    viewPartyDues: true,
    viewPartyStatement: true,
    printTags: true
  };

  const STAFF_PERMS = { ...DEFAULT_STAFF_PERMS };
  let PER_USER_OVERRIDES = {}; // { [USERNAME_UPPER]: { ...partialPerms } }

  try {
    const cached = JSON.parse(localStorage.getItem(AUTH_CACHE_KEY) || '{}') || {};
    if (cached && cached.staffPerms && typeof cached.staffPerms === 'object') {
      Object.keys(DEFAULT_STAFF_PERMS).forEach((k) => {
        if (typeof cached.staffPerms[k] === 'boolean') STAFF_PERMS[k] = cached.staffPerms[k];
      });
    }
    const uCached = JSON.parse(localStorage.getItem(PER_USER_KEY) || '{}') || {};
    if (uCached && typeof uCached === 'object') {
      PER_USER_OVERRIDES = uCached;
    }
  } catch {}

  const ACTION_PERMS = {
    'open-day-book': 'viewReports',
    'open-all-txns': 'viewReports',
    'open-pnl': 'viewReports',
    'open-balance-sheet': 'viewReports',
    'open-billwise-pnl': 'viewReports',
    'sale-report': 'viewReports',
    'open-sale-report': 'viewReports',
    'open-reports': 'viewReports',

    'open-print-settings': 'viewHeaderSettings',
    'open-sms-settings': 'viewHeaderSettings',
    'txn-settings': 'viewHeaderSettings',
    'open-txn-settings': 'viewHeaderSettings',
    'open-settings': 'viewHeaderSettings',

    'open-sync': 'importExport',
    'import-items': 'importExport',
    'export-items': 'importExport',
    'import-parties': 'importExport',
    'export-parties': 'importExport',
    'import-txns': 'importExport',
    'export-txns': 'importExport',

    'item-details': 'manageItems',
    'add-new-item': 'manageItems',
    'edit-item': 'manageItems',
    'filter-items': 'viewItemsTab',

    'add-new-sale': 'createTxn',
    'add-sale': 'createTxn',
    'new-sale': 'createTxn',
    'add-new-party': 'createParty',
    'add-party': 'createParty',

    'share-whatsapp': 'sendMessages',
    'send-bill': 'sendMessages',
    'send-reminder': 'sendMessages',
    'print-tags': 'printTags'
  };

  function getUser() {
    return window.AppUser || null;
  }

  function getRole() {
    return (getUser() && getUser().role) || '';
  }

  function getUsername() {
    return String((getUser() && getUser().username) || '').trim().toUpperCase();
  }

  function isOwner() {
    return getRole() === 'Owner';
  }

  function isRider() {
    return getRole() === 'Rider';
  }

  function isWorker() {
    return getRole() === 'Worker';
  }

  function getEffectivePermsForUser(uname) {
    const base = { ...STAFF_PERMS };
    const key = String(uname || getUsername() || '').trim().toUpperCase();
    if (key && PER_USER_OVERRIDES[key] && typeof PER_USER_OVERRIDES[key] === 'object') {
      Object.keys(DEFAULT_STAFF_PERMS).forEach((k) => {
        if (typeof PER_USER_OVERRIDES[key][k] === 'boolean') {
          base[k] = PER_USER_OVERRIDES[key][k];
        }
      });
    }
    return base;
  }

  function can(perm, uname) {
    if (isOwner()) return true;
    if (isRider() || isWorker()) return false;
    if (getRole() !== 'Staff') return false;
    const eff = getEffectivePermsForUser(uname);
    return Boolean(eff[perm]);
  }

  function canEditTxn(txn) {
    if (isOwner()) return true;
    if (isRider() || isWorker()) return false;
    if (getRole() !== 'Staff') return false;
    if (can('editAnyTxn')) return true;
    return Boolean(can('editOwnTxn') && txn && txn.createdBy === 'Staff');
  }

  if (!document.getElementById('roles-module-css')) {
    const s = document.createElement('style');
    s.id = 'roles-module-css';
    s.textContent = `
      body.role-staff-no-settings .role-perm-settings { display: none !important; }
      body.role-staff-no-ql .role-perm-ql,
      body.role-staff-no-ql [data-sheet="sheet-home-more"],
      body.role-staff-no-ql [data-sheet="sheet-items-more"] { display: none !important; }
      body.role-staff-no-import .ie-menu-card,
      body.role-staff-no-import #ie-sheet-sync-btn,
      body.role-staff-no-import #ie-home-strip,
      body.role-staff-no-import #ie-party-strip { display: none !important; }
      body.role-staff-no-logo #brand-logo-box { pointer-events: none !important; cursor: default !important; }

      body.role-staff-no-dashboard .nav-btn[data-tab="tab-dashboard"] { display: none !important; }
      body.role-staff-no-items .nav-btn[data-tab="tab-items"] { display: none !important; }
      body.role-staff-no-menu .nav-btn[data-tab="tab-menu"] { display: none !important; }
      body.role-staff-no-tracker .nav-btn[data-tab="tab-tracker"] { display: none !important; }

      /* Rider role: ONLY Tracker tab is accessible; Home/Dashboard/Items/Menu & header settings hidden */
      body.role-rider .nav-btn[data-tab="tab-home"],
      body.role-rider .nav-btn[data-tab="tab-dashboard"],
      body.role-rider .nav-btn[data-tab="tab-items"],
      body.role-rider .nav-btn[data-tab="tab-menu"],
      body.role-rider .role-perm-settings,
      body.role-rider .fab-btn { display: none !important; }

      /* Worker role: ONLY Logout in header + Brand Logo screen; hide nav, stops, billing, settings, maps */
      #trk-worker-card { display: none !important; }
      body.role-worker #trk-worker-card { display: flex !important; }
      body.role-worker .bottom-nav,
      body.role-worker .role-perm-settings,
      body.role-worker .fab-btn,
      body.role-worker #trk-main-card,
      body.role-worker #trk-rider-bar,
      body.role-worker #trk-milgaya-box,
      body.role-worker #trk-stops-list { display: none !important; }

      body.role-staff-no-total #p-total-due,
      body.role-staff-no-total .p-sum-label,
      body.role-staff-no-total #pos-today-summary,
      body.role-staff-no-total #ie-sheet-today-btn { display: none !important; }
      body.role-staff-no-total #customers-root .p-sum-sub {
        font-size: 16px !important; font-weight: 700 !important; opacity: 1 !important; margin-top: 0 !important;
      }

      body.role-staff-no-wa .p-act-btn.wa,
      body.role-staff-no-wa #st-share-btn,
      body.role-staff-no-wa #td-wa-btn,
      body.role-staff-no-wa .pos-wa-btn,
      body.role-staff-no-wa #pos-hdr-share-btn { display: none !important; }
      body.role-staff-no-wa .p-actions { grid-template-columns: repeat(2, 1fr) !important; }

      body.role-staff-no-create-txn [data-action="add-new-sale"],
      body.role-staff-no-create-txn [data-action="add-sale"],
      body.role-staff-no-create-txn [data-action="new-sale"] { display: none !important; }
      body.role-staff-no-create-party #p-add-btn,
      body.role-staff-no-create-party #pos-new-party-btn,
      body.role-staff-no-create-party #pp-new { display: none !important; }
      body.role-staff-no-edit-party #pd-edit-btn { display: none !important; }
      body.role-staff-no-pay #pd-pay-btn,
      body.role-staff-no-pay #td-collect-btn { display: none !important; }
      body.role-staff-no-dues .p-bal-wrap,
      body.role-staff-no-dues .pos-prev-pill { display: none !important; }
      body.role-staff-no-stmt .stmt-box { display: none !important; }
      body.role-staff-no-print .pt-btn-tag-action { display: none !important; }

      body.role-staff .owner-only,
      body.role-rider .owner-only,
      body.role-worker .owner-only { display: none !important; }
    `;
    document.head.appendChild(s);
  }

  function isLogoutButton(btn) {
    if (!btn) return false;
    const title = (btn.getAttribute('title') || '').toLowerCase();
    const aria = (btn.getAttribute('aria-label') || '').toLowerCase();
    const action = (btn.dataset.action || '').toLowerCase();
    return (
      btn.id === 'logout-btn' ||
      action === 'logout' ||
      btn.classList.contains('logout-btn') ||
      title.includes('logout') ||
      title.includes('log out') ||
      title.includes('sign out') ||
      aria.includes('logout') ||
      aria.includes('log out')
    );
  }

  function tagStaticElements() {
    const header = document.querySelector('#app-shell header') || document.querySelector('header');
    if (header) {
      header.querySelectorAll('button').forEach((btn) => {
        if (btn.id === 'brand-logo-box' || isLogoutButton(btn)) return;
        if (btn.textContent.trim().toUpperCase() === 'AVM') return;
        btn.classList.add('role-perm-settings');
      });
    }
  }

  function applyRoleUI() {
    tagStaticElements();

    const body = document.body;
    const clsList = [
      'role-owner',
      'role-staff',
      'role-rider',
      'role-worker',
      'role-staff-no-dashboard',
      'role-staff-no-items',
      'role-staff-no-menu',
      'role-staff-no-tracker',
      'role-staff-no-settings',
      'role-staff-no-ql',
      'role-staff-no-import',
      'role-single-tab',
      'role-staff-no-total',
      'role-staff-no-wa',
      'role-staff-no-logo',
      'role-staff-no-create-txn',
      'role-staff-no-create-party',
      'role-staff-no-edit-party',
      'role-staff-no-pay',
      'role-staff-no-dues',
      'role-staff-no-stmt',
      'role-staff-no-print'
    ];
    body.classList.remove(...clsList);

    const role = getRole();
    if (role === 'Owner') {
      body.classList.add('role-owner');
      return;
    }
    if (role === 'Rider' || role === 'Worker') {
      body.classList.add(role === 'Worker' ? 'role-worker' : 'role-rider');
      const activeTab = document.querySelector('.tab-view.active');
      if (!activeTab || activeTab.id !== 'tab-tracker') {
        const trkBtn = document.querySelector('.nav-btn[data-tab="tab-tracker"]');
        if (trkBtn) trkBtn.click();
      }
      return;
    }
    if (role !== 'Staff') return;

    body.classList.add('role-staff');
    if (!can('viewDashboard')) body.classList.add('role-staff-no-dashboard');
    if (!can('viewItemsTab')) body.classList.add('role-staff-no-items');
    if (!can('viewMenuTab')) body.classList.add('role-staff-no-menu');
    if (!can('viewTrackerTab')) body.classList.add('role-staff-no-tracker');
    if (!can('viewHeaderSettings')) body.classList.add('role-staff-no-settings');
    if (!can('viewQuickLinks')) body.classList.add('role-staff-no-ql');
    if (!can('importExport')) body.classList.add('role-staff-no-import');
    if (!can('viewTotalReceivable')) body.classList.add('role-staff-no-total');
    if (!can('sendMessages')) body.classList.add('role-staff-no-wa');
    if (!can('manageLogo')) body.classList.add('role-staff-no-logo');
    if (!can('createTxn')) body.classList.add('role-staff-no-create-txn');
    if (!can('createParty')) body.classList.add('role-staff-no-create-party');
    if (!can('editParty')) body.classList.add('role-staff-no-edit-party');
    if (!can('receivePayment')) body.classList.add('role-staff-no-pay');
    if (!can('viewPartyDues')) body.classList.add('role-staff-no-dues');
    if (!can('viewPartyStatement')) body.classList.add('role-staff-no-stmt');
    if (!can('printTags')) body.classList.add('role-staff-no-print');
  }

  function applyPermsOverride(permsObj, perUserMap) {
    if (permsObj && typeof permsObj === 'object') {
      Object.keys(DEFAULT_STAFF_PERMS).forEach((k) => {
        if (typeof permsObj[k] === 'boolean') STAFF_PERMS[k] = permsObj[k];
        else STAFF_PERMS[k] = DEFAULT_STAFF_PERMS[k];
      });
    }
    if (perUserMap && typeof perUserMap === 'object') {
      PER_USER_OVERRIDES = perUserMap;
    }
    applyRoleUI();
  }

  function setStaffUserPerm(uname, permKey, val) {
    const key = String(uname || '').trim().toUpperCase();
    if (!key || !permKey) return;
    if (!PER_USER_OVERRIDES[key]) PER_USER_OVERRIDES[key] = {};
    PER_USER_OVERRIDES[key][permKey] = Boolean(val);
    try { localStorage.setItem(PER_USER_KEY, JSON.stringify(PER_USER_OVERRIDES)); } catch {}
    if (window.AppDB && AppDB.collections && AppDB.collections.meta) {
      AppDB.collections.meta.doc('auth_config').set({
        perUserPerms: PER_USER_OVERRIDES,
        updatedAt: AppDB.serverTimestamp()
      }, { merge: true }).catch(() => {});
    }
    applyRoleUI();
  }

  if (window.AppActions && typeof window.AppActions.trigger === 'function' && !window.AppActions._roleWrapped) {
    const origTrigger = window.AppActions.trigger.bind(window.AppActions);
    window.AppActions.trigger = function (actionName, payload) {
      const requiredPerm = ACTION_PERMS[actionName];
      if (requiredPerm && !can(requiredPerm)) {
        if (typeof showToast === 'function') showToast('Owner access only');
        return;
      }
      return origTrigger(actionName, payload);
    };
    window.AppActions._roleWrapped = true;
  }

  window.AppRoles = {
    DEFAULT_STAFF_PERMS,
    STAFF_PERMS,
    getPerUserOverrides: () => ({ ...PER_USER_OVERRIDES }),
    getEffectivePermsForUser,
    setStaffUserPerm,
    role: getRole,
    username: getUsername,
    isOwner,
    isRider,
    isWorker,
    can,
    canEditTxn,
    setPerms: applyPermsOverride,
    apply: applyRoleUI
  };

  if (window.AppDB && AppDB.collections && AppDB.collections.meta) {
    const onAuthDoc = (doc) => {
      if (!doc.exists) return;
      const d = doc.data() || {};
      if (d.staffPerms || d.perUserPerms) {
        try {
          if (d.perUserPerms) localStorage.setItem(PER_USER_KEY, JSON.stringify(d.perUserPerms));
        } catch {}
        applyPermsOverride(d.staffPerms, d.perUserPerms);
      }
    };
    if (AppDB.metaSync && typeof AppDB.metaSync.onDoc === 'function') {
      AppDB.metaSync.onDoc('auth_config', onAuthDoc);
    } else {
      AppDB.collections.meta.doc('auth_config').onSnapshot(onAuthDoc, () => {});
    }
  }

  const appShell = document.getElementById('app-shell');
  if (appShell && window.MutationObserver) {
    const obs = new MutationObserver(() => applyRoleUI());
    obs.observe(appShell, { attributes: true, attributeFilter: ['class', 'style'] });
  }

  window.addEventListener('load', applyRoleUI);
  applyRoleUI();
})();
