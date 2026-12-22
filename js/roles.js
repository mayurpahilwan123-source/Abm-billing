(function () {
  if (window.__rolesModuleLoaded) return;
  window.__rolesModuleLoaded = true;

  const AUTH_CACHE_KEY = 'avm_auth_config_v1';

  // Default Staff permissions (live overrides load from Firestore billing_meta/auth_config)
  const DEFAULT_STAFF_PERMS = {
    // --- HIDDEN / BLOCKED FOR STAFF (Owner Only) ---
    viewDashboard: false,
    viewItemsTab: false,
    viewMenuTab: false,
    viewHeaderSettings: false,
    viewQuickLinks: false,
    viewTotalReceivable: false,
    viewReports: false,
    sendMessages: false,
    manageLogo: false,
    importExport: false,
    manageItems: false,

    // --- ALLOWED FOR STAFF (Biller & Customer Management) ---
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

  // Hydrate cached permission overrides immediately before Firestore replies
  try {
    const cached = JSON.parse(localStorage.getItem(AUTH_CACHE_KEY) || '{}') || {};
    if (cached && cached.staffPerms && typeof cached.staffPerms === 'object') {
      Object.keys(DEFAULT_STAFF_PERMS).forEach((k) => {
        if (typeof cached.staffPerms[k] === 'boolean') STAFF_PERMS[k] = cached.staffPerms[k];
      });
    }
  } catch {}

  const ACTION_PERMS = {
    // Reports
    'open-day-book': 'viewReports',
    'open-all-txns': 'viewReports',
    'open-pnl': 'viewReports',
    'open-balance-sheet': 'viewReports',
    'open-billwise-pnl': 'viewReports',
    'sale-report': 'viewReports',
    'open-sale-report': 'viewReports',
    'open-reports': 'viewReports',

    // Settings
    'open-print-settings': 'viewHeaderSettings',
    'open-sms-settings': 'viewHeaderSettings',
    'txn-settings': 'viewHeaderSettings',
    'open-txn-settings': 'viewHeaderSettings',
    'open-settings': 'viewHeaderSettings',

    // Import / Export
    'open-sync': 'importExport',
    'import-items': 'importExport',
    'export-items': 'importExport',
    'import-parties': 'importExport',
    'export-parties': 'importExport',
    'import-txns': 'importExport',
    'export-txns': 'importExport',

    // Items / Rate List
    'item-details': 'manageItems',
    'add-new-item': 'manageItems',
    'edit-item': 'manageItems',
    'filter-items': 'viewItemsTab',

    // Biller / Party actions (add-txn is now DC Lots — open to both Owner & Staff)
    'add-new-sale': 'createTxn',
    'add-sale': 'createTxn',
    'new-sale': 'createTxn',
    'add-new-party': 'createParty',
    'add-party': 'createParty',

    // WhatsApp & Messaging
    'share-whatsapp': 'sendMessages',
    'send-bill': 'sendMessages',
    'send-reminder': 'sendMessages',
    'print-tags': 'printTags'
  };

  function getRole() {
    return (window.AppUser && window.AppUser.role) || '';
  }

  function isOwner() {
    return getRole() === 'Owner';
  }

  function can(perm) {
    if (isOwner()) return true;
    if (getRole() !== 'Staff') return false;
    return Boolean(STAFF_PERMS[perm]);
  }

  function canEditTxn(txn) {
    if (isOwner()) return true;
    if (getRole() !== 'Staff') return false;
    if (can('editAnyTxn')) return true;
    return Boolean(can('editOwnTxn') && txn && txn.createdBy === 'Staff');
  }

  if (!document.getElementById('roles-module-css')) {
    const s = document.createElement('style');
    s.id = 'roles-module-css';
    s.textContent = `
      /* Fine-grained permission classes for Staff */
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
      body.role-single-tab nav,
      body.role-single-tab .bottom-nav { display: none !important; }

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

      /* Strict Owner-only elements (like Settings card itself) */
      body.role-staff .owner-only { display: none !important; }

      body.role-single-tab #customers-root,
      body.role-single-tab #pos-root,
      body.role-single-tab #tab-home { padding-bottom: 96px !important; }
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

    document.querySelectorAll('#tab-home .ql-heading-enhanced, #tab-home h2, #tab-home h3, #tab-home h4, #tab-home .card-title').forEach((el) => {
      if (!el.textContent || !el.textContent.toLowerCase().includes('quick links')) return;
      const card = el.closest('.card');
      if (card && card.id !== 'tab-home' && !card.querySelector('#party-list') && card.querySelectorAll('button').length <= 6) {
        card.classList.add('role-perm-ql');
      }
    });
  }

  function applyRoleUI() {
    tagStaticElements();

    const body = document.body;
    const clsList = [
      'role-owner',
      'role-staff',
      'role-staff-no-dashboard',
      'role-staff-no-items',
      'role-staff-no-menu',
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
    if (role !== 'Staff') return;

    body.classList.add('role-staff');
    if (!can('viewDashboard')) body.classList.add('role-staff-no-dashboard');
    if (!can('viewItemsTab')) body.classList.add('role-staff-no-items');
    if (!can('viewMenuTab')) body.classList.add('role-staff-no-menu');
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

    const visibleTabs = 1 + (can('viewDashboard') ? 1 : 0) + (can('viewItemsTab') ? 1 : 0) + (can('viewMenuTab') ? 1 : 0);
    if (visibleTabs <= 1) body.classList.add('role-single-tab');

    const activeTab = document.querySelector('.tab-view.active');
    if (activeTab && activeTab.id !== 'tab-home') {
      const blocked =
        (activeTab.id === 'tab-dashboard' && !can('viewDashboard')) ||
        (activeTab.id === 'tab-items' && !can('viewItemsTab')) ||
        (activeTab.id === 'tab-menu' && !can('viewMenuTab'));
      if (blocked) {
        const homeBtn = document.querySelector('.nav-btn[data-tab="tab-home"]');
        if (homeBtn) homeBtn.click();
      }
    }
  }

  function applyPermsOverride(permsObj) {
    if (!permsObj || typeof permsObj !== 'object') return;
    Object.keys(DEFAULT_STAFF_PERMS).forEach((k) => {
      if (typeof permsObj[k] === 'boolean') STAFF_PERMS[k] = permsObj[k];
      else STAFF_PERMS[k] = DEFAULT_STAFF_PERMS[k];
    });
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
    role: getRole,
    isOwner,
    can,
    canEditTxn,
    setPerms: applyPermsOverride,
    apply: applyRoleUI
  };

  // Live Firestore sync for Staff permissions (shared metaSync listener)
  if (window.AppDB && AppDB.collections && AppDB.collections.meta) {
    const onAuthDoc = (doc) => {
      if (!doc.exists) return;
      const d = doc.data() || {};
      if (d.staffPerms) applyPermsOverride(d.staffPerms);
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
