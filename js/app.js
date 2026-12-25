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
