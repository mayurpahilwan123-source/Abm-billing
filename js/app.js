window.AppUser = null;
let rrPinBuffer = '';

window.AppActions = {
  _handlers: {},
  register(actionName, fn) { this._handlers[actionName] = fn; },
  trigger(actionName, payload = {}) {
    if (typeof this._handlers[actionName] === 'function') {
      this._handlers[actionName](payload);
    } else {
      showToast(`Module not added yet: "${actionName}"`);
    }
  },
  openScreen(htmlContent) {
    const el = document.getElementById('module-screen');
    el.innerHTML = htmlContent;
    el.classList.remove('hidden');
  },
  closeScreen() {
    const el = document.getElementById('module-screen');
    el.classList.add('hidden');
    el.innerHTML = '';
  }
};

let toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

const loginScreen = document.getElementById('login-screen');
const appShell = document.getElementById('app-shell');
const loginError = document.getElementById('login-error');
const loginUserInput = document.getElementById('login-user');

function renderPinDots() {
  const container = document.getElementById('rr-pin-dots');
  if (!container) return;
  const needed = Math.max(6, rrPinBuffer.length);
  while (container.children.length < needed) {
    const sp = document.createElement('span');
    sp.className = 'pin-dot-item';
    container.appendChild(sp);
  }
  while (container.children.length > needed) {
    container.removeChild(container.lastElementChild);
  }
  Array.from(container.children).forEach((d, idx) => {
    d.classList.toggle('filled', idx < rrPinBuffer.length);
  });
}

window.getKeypadPin = function () {
  return rrPinBuffer;
};

window.clearKeypadPin = function () {
  rrPinBuffer = '';
  renderPinDots();
};

window.rrPressKey = function (digit) {
  if (rrPinBuffer.length >= 12) return;
  rrPinBuffer += String(digit);
  if (loginError) loginError.classList.add('hidden');
  renderPinDots();
};

window.rrBackspace = function () {
  rrPinBuffer = rrPinBuffer.slice(0, -1);
  renderPinDots();
};

window.rrClearPin = function () {
  rrPinBuffer = '';
  renderPinDots();
};

if (loginUserInput) {
  loginUserInput.addEventListener('input', () => {
    const pos = loginUserInput.selectionStart;
    loginUserInput.value = loginUserInput.value.toUpperCase();
    try { loginUserInput.setSelectionRange(pos, pos); } catch {}
  });
}

function enterApp(userObj) {
  window.AppUser = userObj;
  try { localStorage.setItem('avm_user', JSON.stringify(userObj)); } catch {}
  const banner = document.getElementById('role-banner-text');
  if (banner) {
    const nm = userObj.name || userObj.displayName || '';
    if (userObj.role === 'Owner') {
      banner.innerHTML = nm && nm.toUpperCase() !== 'OWNER'
        ? `You're now logged in as <strong>Owner</strong> (${nm.toUpperCase()})`
        : `You're now logged in as <strong>Owner</strong>`;
    } else {
      banner.innerHTML = nm
        ? `You're now logged in as <strong>${userObj.role}</strong> (${nm.toUpperCase()})`
        : `You're now logged in as <strong>${userObj.role}</strong>`;
    }
  }
  if (loginScreen) loginScreen.classList.add('hidden');
  if (appShell) appShell.classList.remove('hidden');

  if (window.AppRoles && typeof window.AppRoles.apply === 'function') {
    window.AppRoles.apply();
  }
  if (userObj.role === 'Rider' || userObj.role === 'Worker') {
    const trkBtn = document.querySelector('.nav-btn[data-tab="tab-tracker"]');
    if (trkBtn) trkBtn.click();
  }
  if (window.AppTracker && typeof window.AppTracker.onRoleChange === 'function') {
    window.AppTracker.onRoleChange(userObj);
  }
}

window.AppSession = { enterApp };

const logoutBtn = document.getElementById('logout-btn');
if (logoutBtn) {
  logoutBtn.addEventListener('click', () => {
    try {
      localStorage.removeItem('avm_user');
      localStorage.removeItem('avm_custom_session_v1');
    } catch {}
    window.AppUser = null;
    window.clearKeypadPin();
    if (window.AppTracker && typeof window.AppTracker.onLogout === 'function') {
      window.AppTracker.onLogout();
    }
    if (appShell) appShell.classList.add('hidden');
    if (loginScreen) loginScreen.classList.remove('hidden');
  });
}

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-view').forEach(v => v.classList.remove('active'));
    btn.classList.add('active');
    const targetTab = document.getElementById(btn.dataset.tab);
    if (targetTab) targetTab.classList.add('active');
    if (btn.dataset.tab === 'tab-tracker' && window.AppTracker && typeof window.AppTracker.onTabOpen === 'function') {
      window.AppTracker.onTabOpen();
    }
  });
});

document.querySelectorAll('.pill-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const targetSub = btn.dataset.subtab;
    document.querySelectorAll('.pill-btn').forEach(b => b.classList.toggle('active', b === btn));
    requestAnimationFrame(() => {
      document.querySelectorAll('.subtab-view').forEach(v => v.classList.remove('active'));
      const sub = document.getElementById('subtab-' + targetSub);
      if (sub) sub.classList.add('active');
      if (targetSub === 'verify' && window.AppVerifyPayments && typeof window.AppVerifyPayments.render === 'function') {
        window.AppVerifyPayments.render();
      }
    });
  });
});

document.querySelectorAll('.accordion-trigger').forEach(btn => {
  btn.addEventListener('click', () => btn.closest('.menu-group').classList.toggle('open'));
});

document.querySelectorAll('[data-sheet]').forEach(btn => {
  btn.addEventListener('click', () => document.getElementById(btn.dataset.sheet).classList.add('open'));
});

document.querySelectorAll('.sheet-backdrop').forEach(backdrop => {
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop || e.target.closest('[data-close-sheet]')) {
      backdrop.classList.remove('open');
    }
  });
});

document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-action]');
  if (!target) return;
  const parentSheet = target.closest('.sheet-backdrop');
  if (parentSheet) parentSheet.classList.remove('open');
  AppActions.trigger(target.dataset.action, { id: target.dataset.id || null, element: target });
});

// =========================================================
// GLOBAL ANDROID / HARDWARE BACK BUTTON NAVIGATION
// Step-by-step back: Keyboard -> Top Modal -> Sheet -> Inner Picker ->
// Module Screen (Party Detail, Bill Detail, POS, Settings, Reports, etc.) ->
// Parties/Verify Subtab -> Transactions Subtab -> Other Nav Tab -> Home ->
// Double-press to exit.
// Works natively via @capacitor/app AND via popstate fallback on web/PWA.
// =========================================================
(function initGlobalBackNavigation() {
  let lastExitPressAt = 0;

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    const cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
    return true;
  }

  function dismissKeyboardIfFocused() {
    const ae = document.activeElement;
    if (!ae || ae === document.body || ae === document.documentElement) return false;
    const tag = (ae.tagName || '').toUpperCase();
    if (tag === 'TEXTAREA' || tag === 'SELECT' || ae.isContentEditable) {
      try { ae.blur(); } catch {}
      return true;
    }
    if (tag === 'INPUT') {
      const tp = (ae.type || 'text').toLowerCase();
      const nonText = ['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'range', 'color', 'hidden', 'image'];
      if (!nonText.includes(tp)) {
        try { ae.blur(); } catch {}
        return true;
      }
    }
    return false;
  }

  function closeDynamicModal(modalEl) {
    if (!modalEl) return false;
    const buttons = Array.from(modalEl.querySelectorAll('button'));
    const closeBtn = buttons.find((b) => {
      if (b.disabled) return false;
      if (b.matches('[data-close], [data-dismiss], [data-close-sheet], .modal-close, .close-btn, .sheet-close')) return true;
      const id = (b.id || '').toLowerCase();
      if (/(^|-)(x|close|cancel|no)$/.test(id)) return true;
      const txt = (b.textContent || '').trim().toLowerCase();
      return txt === '✕' || txt === '×' || txt === 'close' || txt === 'cancel';
    });
    if (closeBtn) {
      closeBtn.click();
      return true;
    }
    try { modalEl.remove(); } catch {}
    return true;
  }

  function closeTopOverlay() {
    // 1. Dynamic modal backdrops (choose the last/topmost visible one)
    const modalSel = '.logo-modal-bg, .pt-modal-bg, .rep-modal-bg, .st-modal-bg, .pb-modal-bg, .pos-modal-bg, .p-modal-bg, .ie-modal-bg';
    const openModals = Array.from(document.querySelectorAll(modalSel)).filter(isVisible);
    if (openModals.length) {
      openModals.sort((a, b) => {
        const za = parseInt(window.getComputedStyle(a).zIndex, 10) || 0;
        const zb = parseInt(window.getComputedStyle(b).zIndex, 10) || 0;
        return za - zb;
      });
      return closeDynamicModal(openModals[openModals.length - 1]);
    }

    // 2. Tracker modals
    const trkClosers = [
      ['trk-qr-modal', () => window.AppTracker && window.AppTracker.closeQr && window.AppTracker.closeQr()],
      ['trk-staff-modal', () => window.AppTracker && window.AppTracker.closeStaffAccessModal && window.AppTracker.closeStaffAccessModal()],
      ['trk-gps-modal', () => window.AppTracker && window.AppTracker.closeGpsModal && window.AppTracker.closeGpsModal()],
      ['trk-pay-modal', () => window.AppTracker && window.AppTracker.closePayModal && window.AppTracker.closePayModal()]
    ];
    for (const [id, fn] of trkClosers) {
      const el = document.getElementById(id);
      if (el && el.classList.contains('open')) {
        try { fn(); } catch { el.classList.remove('open'); }
        return true;
      }
    }

    // 3. Bottom sheets
    const openSheets = Array.from(document.querySelectorAll('.sheet-backdrop.open'));
    if (openSheets.length) {
      openSheets[openSheets.length - 1].classList.remove('open');
      return true;
    }

    return false;
  }

  function handleGlobalBack(source) {
    // 1. Dismiss keyboard if an input is focused (native hardware back)
    if (source === 'native' && dismissKeyboardIfFocused()) return true;

    // 2. Close topmost modal / tracker overlay / sheet
    if (closeTopOverlay()) return true;

    // 3. Full-screen module screen (Party Detail, Bill Detail, POS Form, Settings, Reports, DC Lots, etc.)
    const mod = document.getElementById('module-screen');
    if (mod && !mod.classList.contains('hidden')) {
      // Inner pickers first (POS item selector overlay, Customer merge view)
      const fsBack = mod.querySelector('#fs-back');
      if (fsBack && isVisible(fsBack)) { fsBack.click(); return true; }
      const cmBack = mod.querySelector('#cm-back');
      if (cmBack && isVisible(cmBack)) { cmBack.click(); return true; }

      // POS form back button respects unsaved-changes leave guard
      const posForm = mod.querySelector('#pos-form');
      const posBack = mod.querySelector('#pos-back-btn');
      if (posForm && posBack && isVisible(posBack)) { posBack.click(); return true; }

      // Standard module back button (clears activePartyId / activeTxnId / etc. properly)
      const modBack = Array.from(mod.querySelectorAll('.mod-back')).find(isVisible);
      if (modBack) { modBack.click(); return true; }

      AppActions.closeScreen();
      return true;
    }

    // 4. Inside app shell: navigate back subtab / tab before exiting
    const shell = document.getElementById('app-shell');
    const login = document.getElementById('login-screen');
    const loggedIn = shell && !shell.classList.contains('hidden') && (!login || login.classList.contains('hidden'));

    if (loggedIn) {
      const activeTab = document.querySelector('.tab-view.active');
      const activeTabId = activeTab ? activeTab.id : '';

      // If on Home -> Parties / Verify subtab, go directly back to Transactions subtab
      if (activeTabId === 'tab-home') {
        const activePill = document.querySelector('.pill-btn.active');
        if (activePill && activePill.dataset.subtab && activePill.dataset.subtab !== 'txn') {
          const txnPill = document.querySelector('.pill-btn[data-subtab="txn"]');
          if (txnPill) {
            txnPill.click();
            return true;
          }
        }
      } else {
        // If on Dashboard / Items / Tracker / Menu and Home tab is allowed, go back to Home tab
        const homeNav = document.querySelector('.nav-btn[data-tab="tab-home"]');
        if (homeNav && isVisible(homeNav)) {
          homeNav.click();
          return true;
        }
      }
    }

    // 5. At root: require double-press within 2 seconds to exit
    const now = Date.now();
    if (now - lastExitPressAt < 2000) {
      const capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
      if (capApp && typeof capApp.exitApp === 'function') {
        capApp.exitApp();
      }
      return false;
    }
    lastExitPressAt = now;
    if (typeof showToast === 'function') showToast('Press back again to exit');
    return true;
  }

  window.AppBack = { handle: handleGlobalBack };

  // Wire Capacitor native hardware back button (Android APK)
  let nativeRegistered = false;
  function tryRegisterNativeBack() {
    if (nativeRegistered) return true;
    const capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (capApp && typeof capApp.addListener === 'function') {
      nativeRegistered = true;
      try {
        capApp.addListener('backButton', () => {
          handleGlobalBack('native');
        });
      } catch {}
      return true;
    }
    return false;
  }

  tryRegisterNativeBack();

  // Fallback for browser / PWA / WebViews without @capacitor/app plugin
  if (!nativeRegistered) {
    try { history.pushState({ plwBackGuard: true }, ''); } catch {}
    window.addEventListener('popstate', () => {
      if (tryRegisterNativeBack()) return;
      // Let pos.js handle its own unsaved-changes leave guard when POS form is mounted
      if (document.getElementById('pos-form')) return;
      const consumed = handleGlobalBack('popstate');
      if (consumed) {
        try { history.pushState({ plwBackGuard: true }, ''); } catch {}
      }
    });
  }
})();
