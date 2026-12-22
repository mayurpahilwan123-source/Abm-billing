(function () {
  window.AppItems = [];
  let activeCategory = 'ALL';

  const CATEGORIES = ['DRYCLEAN', 'WASH & IRON', 'WASH & FOLD', 'STEAM PRESS', 'IRON ONLY', 'OTHER'];

  // Scoped styles for item cards and module form
  if (!document.getElementById('items-module-css')) {
    const s = document.createElement('style');
    s.id = 'items-module-css';
    s.textContent = `
      .item-card { cursor: pointer; }
      .item-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; }
      .item-name { font-size: 14.5px; font-weight: 600; color: #1e293b; }
      .cat-pill { background: #e0f2fe; color: #0369a1; font-size: 10px; font-weight: 600; padding: 3px 8px; border-radius: 6px; white-space: nowrap; }
      .item-meta { display: flex; gap: 28px; }
      .item-meta small { display: block; font-size: 11px; color: #64748b; }
      .item-meta strong { font-size: 14.5px; font-weight: 600; color: #0f172a; }
      .mod-header { position: sticky; top: 0; background: #fff; display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-bottom: 1px solid #e2e8f0; z-index: 5; }
      .mod-back { background: none; border: none; font-size: 20px; cursor: pointer; color: #1e293b; padding: 2px 6px; }
      .mod-title { font-size: 16px; font-weight: 600; }
      .mod-body { padding: 16px; }
      .mod-select { width: 100%; height: 46px; padding: 0 12px; border-radius: 10px; border: 1.5px solid #cbd5e1; font-family: inherit; font-size: 14px; background: #fff; }
      .mod-actions { display: flex; gap: 10px; margin-top: 18px; }
      .btn-danger { flex: 1; height: 46px; border: 1.5px solid #e6163c; background: #fff; color: #e6163c; border-radius: 10px; font-family: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
      .btn-primary { flex: 2; height: 46px; border: none; background: #0d9488; color: #fff; border-radius: 10px; font-family: inherit; font-size: 14.5px; font-weight: 600; cursor: pointer; }
      .filter-bar { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 10px; margin-bottom: 4px; }
      .f-chip { border: 1px solid #cbd5e1; background: #fff; color: #475569; border-radius: 999px; padding: 5px 12px; font-family: inherit; font-size: 11.5px; font-weight: 500; white-space: nowrap; cursor: pointer; }
      .f-chip.active { background: #0284c7; border-color: #0284c7; color: #fff; }
    `;
    document.head.appendChild(s);
  }

  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function renderItems() {
    const container = document.getElementById('items-list');
    if (!container) return;

    const q = (document.getElementById('item-search')?.value || '').trim().toLowerCase();
    const filtered = window.AppItems.filter(it => {
      const catMatch = activeCategory === 'ALL' || it.category === activeCategory;
      const textMatch = !q ||
        (it.name || '').toLowerCase().includes(q) ||
        (it.code || '').toLowerCase().includes(q) ||
        (it.category || '').toLowerCase().includes(q);
      return catMatch && textMatch;
    });

    if (!filtered.length) {
      container.innerHTML = `
        <div class="empty-state">
          <p>${window.AppItems.length ? 'No matching items' : 'No items added yet'}</p>
          <small>${window.AppItems.length ? 'Try another search or filter' : 'Tap "Add New Item" to build your rate list'}</small>
        </div>`;
      return;
    }

    container.innerHTML = filtered.map(it => `
      <article class="card item-card" data-action="edit-item" data-id="${esc(it.id)}">
        <div class="item-top">
          <h3 class="item-name">${esc(it.name)}</h3>
          ${it.category ? `<span class="cat-pill">${esc(it.category)}</span>` : ''}
        </div>
        <div class="item-meta">
          <div><small>Sale Price</small><strong>₹ ${Number(it.price || 0)}</strong></div>
          ${it.code ? `<div><small>Code</small><strong>${esc(it.code)}</strong></div>` : ''}
        </div>
      </article>
    `).join('');
  }

  function openItemForm(item = null) {
    const isEdit = Boolean(item);
    const isOwner = window.AppUser && window.AppUser.role === 'Owner';

    AppActions.openScreen(`
      <div class="mod-header">
        <button class="mod-back" id="item-back-btn">←</button>
        <div class="mod-title">${isEdit ? 'Edit Item' : 'Add New Item'}</div>
      </div>
      <form class="mod-body" id="item-form">
        <div class="field">
          <label for="it-name">Item Name *</label>
          <input type="text" id="it-name" placeholder="e.g. Shirt, Saree Dryclean" value="${esc(item?.name || '')}" required />
        </div>
        <div class="field">
          <label for="it-price">Sale Price (₹) *</label>
          <input type="number" id="it-price" placeholder="e.g. 40" min="0" step="1" value="${item ? Number(item.price) : ''}" required />
        </div>
        <div class="field">
          <label for="it-cat">Category</label>
          <select id="it-cat" class="mod-select">
            ${CATEGORIES.map(c => `<option value="${c}" ${item?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="it-code">Item Code (Optional)</label>
          <input type="text" id="it-code" placeholder="e.g. DC01" value="${esc(item?.code || '')}" />
        </div>
        <div class="mod-actions">
          ${isEdit && isOwner ? '<button type="button" class="btn-danger" id="item-del-btn">Delete</button>' : ''}
          <button type="submit" class="btn-primary" id="item-save-btn">${isEdit ? 'Update Item' : 'Save Item'}</button>
        </div>
      </form>
    `);

    document.getElementById('item-back-btn').onclick = () => AppActions.closeScreen();

    if (isEdit && isOwner) {
      document.getElementById('item-del-btn').onclick = async () => {
        if (!AppDB.requireOnline()) return;
        if (!confirm(`Delete "${item.name}"?`)) return;
        await AppDB.collections.items.doc(item.id).delete();
        AppActions.closeScreen();
        showToast('Item deleted');
      };
    }

    document.getElementById('item-form').onsubmit = async (e) => {
      e.preventDefault();
      if (!AppDB.requireOnline()) return;

      const btn = document.getElementById('item-save-btn');
      const name = document.getElementById('it-name').value.trim();
      const price = Number(document.getElementById('it-price').value);
      const category = document.getElementById('it-cat').value;
      const code = document.getElementById('it-code').value.trim().toUpperCase();

      if (!name || isNaN(price)) return;
      btn.disabled = true;
      btn.textContent = 'Saving...';

      try {
        const data = { name, price, category, code, updatedAt: AppDB.serverTimestamp() };
        if (isEdit) {
          await AppDB.collections.items.doc(item.id).update(data);
          showToast('Item updated');
        } else {
          data.createdAt = AppDB.serverTimestamp();
          await AppDB.collections.items.add(data);
          showToast('Item added');
        }
        AppActions.closeScreen();
      } catch (err) {
        btn.disabled = false;
        btn.textContent = isEdit ? 'Update Item' : 'Save Item';
        showToast('Failed to save item');
      }
    };
  }

  function toggleFilterBar() {
    let bar = document.getElementById('item-filter-bar');
    if (bar) {
      bar.remove();
      activeCategory = 'ALL';
      renderItems();
      return;
    }
    bar = document.createElement('div');
    bar.id = 'item-filter-bar';
    bar.className = 'filter-bar';
    const list = ['ALL', ...CATEGORIES];
    bar.innerHTML = list.map(c => `<button class="f-chip ${c === activeCategory ? 'active' : ''}" data-cat="${c}">${c}</button>`).join('');
    document.getElementById('items-list').before(bar);

    bar.addEventListener('click', (e) => {
      const chip = e.target.closest('.f-chip');
      if (!chip) return;
      activeCategory = chip.dataset.cat;
      bar.querySelectorAll('.f-chip').forEach(b => b.classList.remove('active'));
      chip.classList.add('active');
      renderItems();
    });
  }

  // Register button actions
  AppActions.register('add-new-item', () => openItemForm(null));
  AppActions.register('edit-item', ({ id }) => {
    const found = window.AppItems.find(x => x.id === id);
    if (found) openItemForm(found);
  });
  AppActions.register('filter-items', toggleFilterBar);

  // Live search
  const searchInput = document.getElementById('item-search');
  if (searchInput) searchInput.addEventListener('input', renderItems);

  // Live Firestore listener
  AppDB.collections.items.onSnapshot((snap) => {
    window.AppItems = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    renderItems();
  }, () => showToast('Could not load items'));
})();
