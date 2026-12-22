(function () {
  if (window.__rolesModuleLoaded) return;
  window.__rolesModuleLoaded = true;

  // Central permission table (Owner gets all permissions automatically)
  const STAFF_PERMS = {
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

    // Allowed biller actions
    createTxn: true,
    editOwnTxn: true,
    receivePayment: true,
    createParty: true,
    editParty: true,
    viewPartyDues: true,
    viewPartyStatement: true,

    // Pending confirmation — flip to true only if you want Staff allowed
    deleteParty: true,
    deleteTxn: true,
    editAnyTxn: true
  };

  // Map data-action triggers to permission keys
  const ACTION_PERMS = {
    'open-day-book': 'viewReports',
    'open-all-txns': 'viewReports',
    'open-pnl': 'viewReports',
    'open-balance-sheet': 'viewReports',
    'open-billwise-pnl': 'viewReports',
    'sale-report': 'viewReports',
    'open-sale-report': 'viewReports',
    'open-print-settings': 'viewHeaderSettings',
    'open-sms-settings': 'viewHeaderSettings',
    'txn-settings': 'viewHeaderSettings',
    'open-txn-settings': 'viewHeaderSettings',
    'open-settings': 'viewHeaderSettings',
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
    'share-whatsapp': 'sendMessages',
    'send-bill': 'sendMessages',
    'send-reminder': 'sendMessages'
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

  // Inject role-based UI hiding styles
  if (!document.getElementById('roles-module-css')) {
    const s = document.createElement('style');
    s.id = 'roles-module-css';
    s.textContent = `
      body.role-staff .role-hide-staff,
      body.role-staff [data-sheet="sheet-home-more"],
      body.role-staff [data-sheet="sheet-items-more"] {
        display: none !important;
      }
      body.role-staff-no-dashboard .nav-btn[data-tab="tab-dashboard"] { display: none !important; }
      body.role-staff-no-items .nav-btn[data-tab="tab-items"] { display: none !important; }
      body.role-staff-no-menu .nav-btn[data-tab="tab-menu"] { display: none !important; }
      body.role-single-tab nav,
      body.role-single-tab .bottom-nav { display: none !important; }

      body.role-staff-no-total #p-total-due,
      body.role-staff-no-total .p-sum-label {
        display: none !important;
      }
      body.role-staff-no-total #customers-root .p-sum-sub {
        font-size: 16px !important;
        font-weight: 700 !important;
        opacity: 1 !important;
        margin-top: 0 !important;
      }

      body.role-staff-no-wa .p-act-btn.wa,
      body.role-staff-no-wa #st-share-btn {
        display: none !important;
      }
      body.role-staff-no-wa .p-actions {
        grid-template-columns: repeat(2, 1fr) !important;
      }
      body.role-single-tab #customers-root,
      body.role-single-tab #tab-home {
        padding-bottom: 92px !important;
      }
    `;
    document.head.appendChild(s);
  }

  function tagStaticElements() {
    // Header settings gear(s): hide everything in header except Logo box and Logout
    const header = document.querySelector('#app-shell header') || document.querySelector('header');
    if (header) {
      header.querySelectorAll('button').forEach((btn) => {
        if (btn.id === 'brand-logo-box' || btn.id === 'logout-btn') return;
        if (btn.textContent.trim().toUpperCase() === 'AVM') return;
        btn.classList.add('role-hide-staff');
      });
    }

    // Home Quick Links card (Sale Report, Txn Settings, Show All, etc.)
    document.querySelectorAll('#tab-home .ql-heading-enhanced, #tab-home h2, #tab-home h3, #tab-home h4, #tab-home .card-title').forEach((el) => {
      if (!el.textContent || !el.textContent.toLowerCase().includes('quick links')) return;
      const card = el.closest('.card');
      if (card && card.id !== 'tab-home' && !card.querySelector('#party-list') && card.querySelectorAll('button').length <= 6) {
        card.classList.add('role-hide-staff');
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
      'role-single-tab',
      'role-staff-no-total',
      'role-staff-no-wa'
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
    if (!can('viewTotalReceivable')) body.classList.add('role-staff-no-total');
    if (!can('sendMessages')) body.classList.add('role-staff-no-wa');

    const visibleTabs = 1 + (can('viewDashboard') ? 1 : 0) + (can('viewItemsTab') ? 1 : 0) + (can('viewMenuTab') ? 1 : 0);
    if (visibleTabs <= 1) body.classList.add('role-single-tab');

    // If Staff landed on a restricted tab, switch back to Home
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

  // Guard AppActions triggers centrally
  if (window.AppActions && !window.AppActions._roleWrapped) {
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
    STAFF_PERMS,
    role: getRole,
    isOwner,
    can,
    canEditTxn,
    apply: applyRoleUI
  };

  // Re-apply automatically on login/logout when #app-shell visibility toggles
  const appShell = document.getElementById('app-shell');
  if (appShell && window.MutationObserver) {
    const obs = new MutationObserver(() => applyRoleUI());
    obs.observe(appShell, { attributes: true, attributeFilter: ['class'] });
  }

  applyRoleUI();
})();
