(function () {
  if (window.__rolesModuleLoaded) return;
  window.__rolesModuleLoaded = true;

  // Central permission table
  // Owner ko saari permissions automatically milti hain.
  // Staff ke liye koi bhi rule change karna ho to bas true / false flip karo.
  const STAFF_PERMS = {
    // --- HIDDEN / BLOCKED FOR STAFF (Owner Only) ---
    viewDashboard: false,        // Dashboard tab & monthly sale graphs
    viewItemsTab: false,         // Items / Rate List tab
    viewMenuTab: false,          // Menu tab
    viewHeaderSettings: false,   // Header settings gear & print/SMS/txn settings
    viewQuickLinks: false,       // Home Quick Links card (Sale Report, Txn Settings, etc.)
    viewTotalReceivable: false,  // Total To Receive amount in Parties & Today's Sale summary
    viewReports: false,          // All sale/P&L/day-book reports
    sendMessages: false,         // WhatsApp bill share, reminder & statement share
    manageLogo: false,           // Upload / change / remove header logo
    importExport: false,         // CSV / Contacts import & export
    manageItems: false,          // Add / edit / delete items in rate list

    // --- ALLOWED FOR STAFF (Biller & Customer Management) ---
    createTxn: true,             // Create new bills
    editOwnTxn: true,            // Edit bills created by Staff
    editAnyTxn: true,            // Edit old bills created by Owner too
    deleteTxn: true,             // Delete any bill or payment (Owner's old ones too)
    receivePayment: true,        // Record customer payments (Receive ₹)
    createParty: true,           // Add new customers
    editParty: true,             // Edit customer details
    deleteParty: true,           // Delete customers
    viewPartyDues: true,         // View individual customer balance/due
    viewPartyStatement: true     // View individual customer ledger/statement
  };

  // Map data-action triggers to permission keys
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

    // WhatsApp & Messaging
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

  // Inject role-based CSS rules
  if (!document.getElementById('roles-module-css')) {
    const s = document.createElement('style');
    s.id = 'roles-module-css';
    s.textContent = `
      /* Hide Owner-only elements when logged in as Staff */
      body.role-staff .role-hide-staff,
      body.role-staff #pos-today-summary,
      body.role-staff [data-sheet="sheet-home-more"],
      body.role-staff [data-sheet="sheet-items-more"] {
        display: none !important;
      }

      /* Disable logo clicking for Staff */
      body.role-staff-no-logo #brand-logo-box {
        pointer-events: none !important;
        cursor: default !important;
      }

      /* Bottom navigation tab visibility */
      body.role-staff-no-dashboard .nav-btn[data-tab="tab-dashboard"] { display: none !important; }
      body.role-staff-no-items .nav-btn[data-tab="tab-items"] { display: none !important; }
      body.role-staff-no-menu .nav-btn[data-tab="tab-menu"] { display: none !important; }
      body.role-single-tab nav,
      body.role-single-tab .bottom-nav { display: none !important; }

      /* Hide Total To Receive amount in Parties banner (keep party count & Add button) */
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

      /* Hide WhatsApp buttons for Staff */
      body.role-staff-no-wa .p-act-btn.wa,
      body.role-staff-no-wa #st-share-btn,
      body.role-staff-no-wa #td-wa-btn,
      body.role-staff-no-wa .pos-wa-btn {
        display: none !important;
      }
      body.role-staff-no-wa .p-actions {
        grid-template-columns: repeat(2, 1fr) !important;
      }

      /* Extra bottom breathing room when bottom nav is hidden */
      body.role-single-tab #customers-root,
      body.role-single-tab #pos-root,
      body.role-single-tab #tab-home {
        padding-bottom: 96px !important;
      }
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
    // Header settings gear(s): hide everything in header except Logo box and Logout
    const header = document.querySelector('#app-shell header') || document.querySelector('header');
    if (header) {
      header.querySelectorAll('button').forEach((btn) => {
        if (btn.id === 'brand-logo-box' || isLogoutButton(btn)) return;
        if (btn.textContent.trim().toUpperCase() === 'AVM') return;
        btn.classList.add('role-hide-staff');
      });
    }

    // Home Quick Links card (Add Txn, Sale Report, Txn Settings, Show All)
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
      'role-staff-no-wa',
      'role-staff-no-logo'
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
    if (!can('manageLogo')) body.classList.add('role-staff-no-logo');

    const visibleTabs = 1 + (can('viewDashboard') ? 1 : 0) + (can('viewItemsTab') ? 1 : 0) + (can('viewMenuTab') ? 1 : 0);
    if (visibleTabs <= 1) body.classList.add('role-single-tab');

    // If Staff somehow lands on a blocked tab, redirect back to Home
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

  // Guard AppActions centrally so blocked actions cannot fire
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
    STAFF_PERMS,
    role: getRole,
    isOwner,
    can,
    canEditTxn,
    apply: applyRoleUI
  };

  // Re-apply automatically on login / logout visibility changes
  const appShell = document.getElementById('app-shell');
  if (appShell && window.MutationObserver) {
    const obs = new MutationObserver(() => applyRoleUI());
    obs.observe(appShell, { attributes: true, attributeFilter: ['class', 'style'] });
  }

  window.addEventListener('load', applyRoleUI);
  applyRoleUI();
})();
