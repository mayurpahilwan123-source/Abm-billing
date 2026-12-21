/**
 * AVM Shell Controller & Action Registry
 * Future files (pos.js, customers.js, items.js, reports.js) simply call:
 *   AppActions.register('add-new-sale', (payload) => { ... });
 * No edits to index.html or style.css needed!
 */

window.AppActions = {
  _handlers: {},

  register(actionName, fn) {
    this._handlers[actionName] = fn;
  },

  trigger(actionName, payload = {}) {
    if (typeof this._handlers[actionName] === 'function') {
      this._handlers[actionName](payload);
    } else {
      showToast(`Ready for module: "${actionName}"`);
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

// Toast helper
let toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

// 1. Bottom Navigation Tab Switching
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-view').forEach(v => v.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
  });
});

// 2. Home Sub-tabs (Transaction Details / Party Details)
document.querySelectorAll('.pill-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.pill-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.subtab-view').forEach(v => v.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('subtab-' + btn.dataset.subtab).classList.add('active');
  });
});

// 3. Menu Accordions
document.querySelectorAll('.accordion-trigger').forEach(btn => {
  btn.addEventListener('click', () => {
    btn.closest('.menu-group').classList.toggle('open');
  });
});

// 4. Bottom Sheets Open / Close
document.querySelectorAll('[data-sheet]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.getElementById(btn.dataset.sheet).classList.add('open');
  });
});

document.querySelectorAll('.sheet-backdrop').forEach(backdrop => {
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop || e.target.closest('[data-close-sheet]')) {
      backdrop.classList.remove('open');
    }
  });
});

// 5. Global Event Delegation for ALL future module buttons
document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-action]');
  if (!target) return;

  // Close any open bottom sheet when an option inside it is tapped
  const parentSheet = target.closest('.sheet-backdrop');
  if (parentSheet) parentSheet.classList.remove('open');

  AppActions.trigger(target.dataset.action, {
    id: target.dataset.id || null,
    element: target
  });
});
