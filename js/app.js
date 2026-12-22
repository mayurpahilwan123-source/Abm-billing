// Simple Login Accounts (Baad mein Firebase se aur workers add kar sakte hain)
const ACCOUNTS = {
  owner: { pass: '1234', role: 'Owner' },
  staff: { pass: '1234', role: 'Staff' }
};

window.AppUser = null;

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
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

// ==================== LOGIN / LOGOUT ====================
const loginScreen = document.getElementById('login-screen');
const appShell = document.getElementById('app-shell');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');

function enterApp(userObj) {
  window.AppUser = userObj;
  localStorage.setItem('avm_user', JSON.stringify(userObj));
  document.getElementById('role-banner-text').textContent =
    `You're now logged in as ${userObj.role}`;
  loginScreen.classList.add('hidden');
  appShell.classList.remove('hidden');
}

loginForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const u = document.getElementById('login-user').value.trim().toLowerCase();
  const p = document.getElementById('login-pass').value.trim();

  if (ACCOUNTS[u] && ACCOUNTS[u].pass === p) {
    loginError.classList.add('hidden');
    enterApp({ username: u, role: ACCOUNTS[u].role });
  } else {
    loginError.textContent = 'Wrong username or password';
    loginError.classList.remove('hidden');
  }
});

document.getElementById('logout-btn').addEventListener('click', () => {
  localStorage.removeItem('avm_user');
  window.AppUser = null;
  document.getElementById('login-pass').value = '';
  appShell.classList.add('hidden');
  loginScreen.classList.remove('hidden');
});

// Auto-login if already signed in
const savedUser = localStorage.getItem('avm_user');
if (savedUser) {
  try { enterApp(JSON.parse(savedUser)); } catch { localStorage.removeItem('avm_user'); }
}

// ==================== SHELL NAVIGATION ====================
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-view').forEach(v => v.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
  });
});

document.querySelectorAll('.pill-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.pill-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.subtab-view').forEach(v => v.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('subtab-' + btn.dataset.subtab).classList.add('active');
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
