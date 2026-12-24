const ACCOUNTS = {
  OWNER: { pass: '311085', role: 'Owner', displayName: 'OWNER 1', canRide: true },
  OWNER1: { pass: '311085', role: 'Owner', displayName: 'OWNER 1', canRide: true },
  OWNER2: { pass: '311085', role: 'Owner', displayName: 'OWNER 2', canRide: true },
  STAFF: { pass: '1234', role: 'Staff', displayName: 'STAFF 1', canRide: true },
  STAFF1: { pass: '1234', role: 'Staff', displayName: 'STAFF 1', canRide: true },
  STAFF2: { pass: '1234', role: 'Staff', displayName: 'STAFF 2', canRide: true },
  RIDER: { pass: '0000', role: 'Rider', displayName: 'RIDER 1', canRide: true }
};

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
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const loginUserInput = document.getElementById('login-user');

function renderPinDots() {
  const dots = document.querySelectorAll('#rr-pin-dots .pin-dot-item');
  dots.forEach((d, idx) => {
    d.classList.toggle('filled', idx < rrPinBuffer.length);
  });
}

window.rrPressKey = function (digit) {
  if (rrPinBuffer.length >= 6) return;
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

function resolveAccount(rawUser, rawPin) {
  const u = String(rawUser || '').trim().toUpperCase();
  const p = String(rawPin || '').trim();
  if (!u || !p) return null;

  // Check custom multi-owner / per-staff accounts saved in localStorage first
  let customMap = {};
  try {
    customMap = JSON.parse(localStorage.getItem('avm_custom_accounts_v1') || '{}') || {};
  } catch {}

  const merged = { ...ACCOUNTS, ...customMap };
  if (merged[u] && String(merged[u].pass) === p) {
    return {
      username: u,
      role: merged[u].role || 'Staff',
      displayName: merged[u].displayName || u,
      canRide: merged[u].canRide !== false
    };
  }

  // Allow OWNER1 / OWNER2 / STAFF1 / STAFF2 / RIDER1 style names using base role PINs
  if (/^OWNER\d*$/.test(u) && p === String(merged.OWNER.pass)) {
    return { username: u, role: 'Owner', displayName: u, canRide: true };
  }
  if (/^STAFF\d*$/.test(u) && p === String(merged.STAFF.pass)) {
    return { username: u, role: 'Staff', displayName: u, canRide: true };
  }
  if (/^RIDER\d*$/.test(u) && p === String(merged.RIDER.pass)) {
    return { username: u, role: 'Rider', displayName: u, canRide: true };
  }
  return null;
}

function enterApp(userObj) {
  window.AppUser = userObj;
  localStorage.setItem('avm_user', JSON.stringify(userObj));
  const banner = document.getElementById('role-banner-text');
  if (banner) {
    const label = userObj.displayName && userObj.displayName !== userObj.role
      ? `${userObj.displayName} (${userObj.role})`
      : userObj.role;
    banner.textContent = `You're now logged in as ${label}`;
  }
  loginScreen.classList.add('hidden');
  appShell.classList.remove('hidden');

  if (window.AppRoles && typeof window.AppRoles.apply === 'function') {
    window.AppRoles.apply();
  }
  if (userObj.role === 'Rider') {
    const trkBtn = document.querySelector('.nav-btn[data-tab="tab-tracker"]');
    if (trkBtn) trkBtn.click();
  }
  if (window.AppTracker && typeof window.AppTracker.onRoleChange === 'function') {
    window.AppTracker.onRoleChange(userObj);
  }
}

function doLogin() {
  const u = (loginUserInput ? loginUserInput.value : '').trim().toUpperCase();
  const p = rrPinBuffer.trim();
  const matched = resolveAccount(u, p);

  if (matched) {
    if (loginError) loginError.classList.add('hidden');
    rrPinBuffer = '';
    renderPinDots();
    enterApp(matched);
  } else if (loginError) {
    loginError.textContent = 'Invalid uppercase username or PIN';
    loginError.classList.remove('hidden');
  }
}

if (loginForm) {
  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    doLogin();
  });
}

const logoutBtn = document.getElementById('logout-btn');
if (logoutBtn) {
  logoutBtn.addEventListener('click', () => {
    localStorage.removeItem('avm_user');
    window.AppUser = null;
    rrPinBuffer = '';
    renderPinDots();
    if (window.AppTracker && typeof window.AppTracker.onLogout === 'function') {
      window.AppTracker.onLogout();
    }
    appShell.classList.add('hidden');
    loginScreen.classList.remove('hidden');
  });
}

const savedUser = localStorage.getItem('avm_user');
if (savedUser) {
  try { enterApp(JSON.parse(savedUser)); } catch { localStorage.removeItem('avm_user'); }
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
    document.querySelectorAll('.pill-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.subtab-view').forEach(v => v.classList.remove('active'));
    btn.classList.add('active');
    const sub = document.getElementById('subtab-' + btn.dataset.subtab);
    if (sub) sub.classList.add('active');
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
