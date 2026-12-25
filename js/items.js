(function () {
  if (window.__itemsModuleLoaded) return;
  window.__itemsModuleLoaded = true;

  window.AppItems = window.AppItems || [];
  let activeCategory = 'ALL';

  const CAT_CACHE_KEY = 'avm_item_categories_v1';
  const DEFAULT_CATS = ['IRON ONLY', 'DRYCLEAN', 'WASH & IRON', 'WASH & FOLD', 'STEAM PRESS', 'OTHER'];

  const CAT_PALETTE = [
    { bg: '#E0F7FA', border: '#4DD0E1', text: '#006064', dot: '#0097A7' },
    { bg: '#E0F2FE', border: '#7DD3FC', text: '#0369A1', dot: '#0284C7' },
    { bg: '#FFF7ED', border: '#FDBA74', text: '#C2410C', dot: '#FF5714' },
    { bg: '#ECFDF5', border: '#6EE7B7', text: '#047857', dot: '#10B981' },
    { bg: '#F3E8FF', border: '#D8B4FE', text: '#6B21A8', dot: '#9333EA' },
    { bg: '#FEF3C7', border: '#FCD34D', text: '#B45309', dot: '#D97706' },
    { bg: '#FFE4E6', border: '#FDA4AF', text: '#BE123C', dot: '#E11D48' },
    { bg: '#E0E7FF', border: '#A5B4FC', text: '#3730A3', dot: '#4F46E5' }
  ];

  function caps(str) {
    return String(str == null ? '' : str).toUpperCase();
  }

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  window.getCategoryStyle = function (catName) {
    const c = caps(catName || 'OTHER').trim();
    if (c === 'IRON ONLY') return CAT_PALETTE[1];
    if (c === 'DRYCLEAN') return CAT_PALETTE[0];
    if (c === 'WASH & IRON') return CAT_PALETTE[3];
    if (c === 'WASH & FOLD') return CAT_PALETTE[4];
    if (c === 'STEAM PRESS') return CAT_PALETTE[2];
    if (c === 'OTHER') return { bg: '#F1F5F9', border: '#CBD5E1', text: '#475569', dot: '#64748B' };
    let h = 0;
    for (let i = 0; i < c.length; i++) h = ((h * 31) + c.charCodeAt(i)) >>> 0;
    return CAT_PALETTE[h % CAT_PALETTE.length];
  };

  function loadCachedCategories() {
    try {
      const raw = JSON.parse(localStorage.getItem(CAT_CACHE_KEY) || 'null');
      if (raw && Array.isArray(raw.list) && raw.list.length) {
        return {
          list: Array.from(new Set(raw.list.map(x => caps(x).trim()).filter(Boolean))),
          defaultCat: caps(raw.defaultCat || 'IRON ONLY').trim()
        };
      }
    } catch {}
    return { list: DEFAULT_CATS.slice(), defaultCat: 'IRON ONLY' };
  }

  const initCats = loadCachedCategories();
  window.AppCategories = {
    list: initCats.list,
    defaultCat: initCats.defaultCat,
    getAll: function () {
      const set = new Set(this.list.map(x => caps(x).trim()).filter(Boolean));
      (window.AppItems || []).forEach(it => {
        const c = caps(it.category || '').trim();
        if (c) set.add(c);
      });
      return Array.from(set);
    },
    getDefaultForPos: function () {
      const def = caps(this.defaultCat || '').trim();
      if (def === 'ALL') return 'ALL';
      const all = this.getAll();
      if (def && all.includes(def)) return def;
      if (all.includes('IRON ONLY')) return 'IRON ONLY';
      return 'ALL';
    },
    save: async function (newList, newDefault) {
      const cleaned = Array.from(new Set((newList || []).map(x => caps(x).trim()).filter(Boolean)));
      if (!cleaned.length) cleaned.push('OTHER');
      const def = caps(newDefault || this.defaultCat || 'IRON ONLY').trim();
      const finalDef = (def === 'ALL' || cleaned.includes(def)) ? def : cleaned[0];
      this.list = cleaned;
      this.defaultCat = finalDef;
      try {
        localStorage.setItem(CAT_CACHE_KEY, JSON.stringify({ list: cleaned, defaultCat: finalDef }));
      } catch {}
      if (window.AppDB && AppDB.collections && AppDB.collections.meta && navigator.onLine) {
        await AppDB.collections.meta.doc('item_categories').set(
          { list: cleaned, defaultCat: finalDef, updatedAt: AppDB.serverTimestamp() },
          { merge: true }
        );
      }
      return { list: cleaned, defaultCat: finalDef };
    }
  };

  if (!window.bindAutoCaps) {
    window.bindAutoCaps = function (container) {
      const root = container || document;
      root.querySelectorAll('input[data-caps="1"], textarea[data-caps="1"]').forEach((el) => {
        if (el.dataset.capsBound === '1') return;
        el.dataset.capsBound = '1';
        el.setAttribute('autocapitalize', 'characters');
        el.style.textTransform = 'uppercase';
        let composing = false;
        const applyCaps = () => {
          const val = el.value;
          const up = val.toUpperCase();
          if (val === up) return;
          const start = el.selectionStart;
          const end = el.selectionEnd;
          el.value = up;
          try {
            if (typeof start === 'number' && typeof end === 'number') {
              el.setSelectionRange(start, end);
            }
          } catch {}
        };
        el.addEventListener('compositionstart', () => { composing = true; });
        el.addEventListener('compositionend', () => { composing = false; applyCaps(); });
        el.addEventListener('input', (e) => { if (!composing && !e.isComposing) applyCaps(); });
        el.addEventListener('blur', applyCaps);
      });
    };
  }

  if (!document.getElementById('items-module-css')) {
    const s = document.createElement('style');
    s.id = 'items-module-css';
    s.textContent = `
      input[data-caps="1"], textarea[data-caps="1"] { text-transform: uppercase; }
      .item-card { cursor: pointer; }
      .item-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px; }
      .item-name { font-size: 14.5px; font-weight: 600; color: #1e293b; text-transform: uppercase; display: flex; align-items: center; gap: 5px; }
      .item-pin-star { color: #F59E0B; font-size: 14px; line-height: 1; }
      .cat-pill { font-size: 10px; font-weight: 600; padding: 3px 9px; border-radius: 999px; white-space: nowrap; border: 1px solid #E2E8F0 !important; background: #F4F7FA !important; color: #334155 !important; }
      #item-form .field { margin-bottom: 14px; }
      #item-form .field label { display: block; font-size: 12px; font-weight: 600; color: #475569; margin-bottom: 6px; }
      #item-form .field input[type="text"],
      #item-form .field input[type="number"] {
        width: 100%; height: 44px; padding: 0 13px; border-radius: 11px;
        border: 1.5px solid #DCE5EE; background: #FFFFFF;
        font-family: inherit; font-size: 14px; font-weight: 500;
        color: #0D2B4E; box-sizing: border-box;
      }
      #item-form .field input[type="text"]:focus,
      #item-form .field input[type="number"]:focus {
        border-color: #0D2B4E !important;
        box-shadow: 0 0 0 3px rgba(13, 43, 78, 0.08) !important;
        outline: none !important;
      }
      .item-meta { display: flex; gap: 28px; }
      .item-meta small { display: block; font-size: 11px; color: #64748b; }
      .item-meta strong { font-size: 14.5px; font-weight: 600; color: #0f172a; }
      .mod-header { position: sticky; top: 0; background: #fff; display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-bottom: 1px solid #e2e8f0; z-index: 5; }
      .mod-back { background: none; border: none; font-size: 20px; cursor: pointer; color: #1e293b; padding: 2px 6px; }
      .mod-title { font-size: 16px; font-weight: 600; }
      .mod-body { padding: 16px; }
      .mod-actions { display: flex; gap: 10px; margin-top: 18px; }
      .btn-danger { flex: 1; height: 46px; border: 1.5px solid #e6163c; background: #fff; color: #e6163c; border-radius: 10px; font-family: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
      .btn-primary { flex: 2; height: 46px; border: none; background: #0d9488; color: #fff; border-radius: 10px; font-family: inherit; font-size: 14.5px; font-weight: 600; cursor: pointer; }
      .filter-bar { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 10px; margin-bottom: 4px; }
      .f-chip { border: 1px solid #cbd5e1; background: #fff; color: #475569; border-radius: 999px; padding: 5px 12px; font-family: inherit; font-size: 11.5px; font-weight: 500; white-space: nowrap; cursor: pointer; }
      .f-chip.active { background: #0284c7; border-color: #0284c7; color: #fff; }
      .items-top-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        margin-bottom: 10px; flex-wrap: wrap;
      }
      .items-top-actions { display: flex; gap: 6px; align-items: center; }
      .items-count-pill {
        font-size: 12px; font-weight: 700; color: var(--brand-navy, #062C54);
        background: #ffffff; border: 1px solid var(--brand-border, #DCECEF);
        border-radius: 999px; padding: 5px 12px;
      }
      .items-import-btn {
        height: 34px; padding: 0 11px; border-radius: 10px;
        border: 1px solid var(--brand-teal, #0097A7);
        background: var(--brand-teal-light, #E0F7FA);
        color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 11.5px; font-weight: 700;
        cursor: pointer; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;
      }
      .items-import-btn.cat-btn {
        border-color: #FDBA74; background: #FFF7ED; color: #C2410C;
      }
      .items-import-btn:active { transform: scale(0.95); }

      /* Minimal Premium Category Pill Picker */
      .cat-picker-grid {
        display: flex; flex-wrap: wrap; gap: 7px; margin-top: 6px;
      }
      .cat-pick-pill {
        display: inline-flex; align-items: center; gap: 6px;
        padding: 8px 13px; border-radius: 999px;
        font-family: inherit; font-size: 12px; font-weight: 600;
        cursor: pointer;
        border: 1px solid #DCE5EE;
        background: #FFFFFF;
        color: #0D2B4E;
      }
      .cat-pick-pill:active { transform: scale(0.96); }
      .cat-pick-pill.selected {
        background: #0D2B4E;
        border-color: #0D2B4E;
        color: #FFFFFF;
        box-shadow: 0 3px 10px rgba(13, 43, 78, 0.16);
      }
      .cat-pick-dot {
        width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0;
        background: #94A3B8;
      }
      .cat-pick-pill.selected .cat-pick-dot { background: #FFFFFF; }
      .cat-pick-new {
        display: inline-flex; align-items: center; gap: 4px;
        padding: 8px 13px; border-radius: 999px;
        border: 1px dashed #94A3B8;
        background: #F8FAFC; color: #0D2B4E;
        font-family: inherit; font-size: 12px; font-weight: 600; cursor: pointer;
      }

      /* Pin-to-top toggle row in Item Form (Clean Minimal) */
      .it-pin-row {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 12px 13px; border-radius: 12px;
        background: #FFFFFF; border: 1px solid #E2E8F0;
        margin-top: 12px; cursor: pointer; user-select: none;
      }
      .it-pin-row strong { display: block; font-size: 13px; color: #0D2B4E; }
      .it-pin-row small { display: block; font-size: 11px; color: #64748B; margin-top: 1px; }

      /* Manage Categories Modal */
      .cm-bg {
        position: fixed; inset: 0; background: rgba(6,44,84,0.52);
        display: flex; align-items: center; justify-content: center;
        z-index: 10030; padding: 14px;
      }
      .cm-card {
        width: 100%; max-width: 400px; max-height: 88vh;
        background: #fff; border-radius: 20px; overflow: hidden;
        display: flex; flex-direction: column;
        box-shadow: 0 22px 48px rgba(6,44,84,0.28);
      }
      .cm-head {
        display: flex; justify-content: space-between; align-items: center;
        padding: 14px 16px; border-bottom: 1px solid var(--brand-border, #DCECEF);
      }
      .cm-head h4 { margin: 0; font-size: 15.5px; color: var(--brand-navy, #062C54); font-weight: 700; }
      .cm-body { padding: 14px 16px; overflow-y: auto; flex: 1; }
      .cm-add-row { display: flex; gap: 8px; margin-bottom: 12px; }
      .cm-input {
        flex: 1; height: 42px; padding: 0 12px; border-radius: 10px;
        border: 1.5px solid var(--brand-border, #DCECEF); background: #fff;
        font-family: inherit; font-size: 13px; color: var(--brand-navy, #062C54);
        box-sizing: border-box;
      }
      .cm-add-btn {
        height: 42px; padding: 0 14px; border: none; border-radius: 10px;
        background: linear-gradient(135deg, var(--brand-orange, #FF5714) 0%, #E04306 100%);
        color: #fff; font-family: inherit; font-size: 13px; font-weight: 700; cursor: pointer; white-space: nowrap;
      }
      .cm-row {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 10px 11px; border-radius: 12px; margin-bottom: 8px;
        border: 1px solid #E2EEF1; background: #F9FCFD;
      }
      .cm-row.is-def {
        background: #FFFBEB; border-color: #FCD34D;
      }
      .cm-row-left { min-width: 0; flex: 1; }
      .cm-row-name {
        display: flex; align-items: center; gap: 7px;
        font-size: 13px; font-weight: 700; color: var(--brand-navy, #062C54);
      }
      .cm-row-sub { font-size: 11px; color: #64748b; margin-top: 2px; }
      .cm-acts { display: flex; gap: 5px; flex-shrink: 0; }
      .cm-mini {
        height: 28px; padding: 0 8px; border-radius: 7px;
        border: 1px solid #CBD5E1; background: #fff; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 11px; font-weight: 700; cursor: pointer;
      }
      .cm-mini.star { border-color: #FCD34D; background: #FEF3C7; color: #B45309; }
      .cm-mini.star.on { background: #F59E0B; border-color: #F59E0B; color: #fff; }
      .cm-mini.del { border-color: #FECACA; background: #FEF2F2; color: #DC2626; }
    `;
    document.head.appendChild(s);
  }

  function ensureItemsTopBar(container) {
    let bar = document.getElementById('items-top-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'items-top-bar';
      bar.className = 'items-top-bar';
      bar.innerHTML = `
        <span class="items-count-pill" id="items-count-pill">0 Items</span>
        <div class="items-top-actions owner-only">
          <button type="button" class="items-import-btn cat-btn" id="items-cats-btn">⚙ Categories</button>
          <button type="button" class="items-import-btn" id="items-import-btn">↑ Import CSV</button>
        </div>
      `;
      container.before(bar);
      bar.querySelector('#items-cats-btn').onclick = () => openManageCategoriesModal();
      bar.querySelector('#items-import-btn').onclick = () => {
        if (window.AppActions) AppActions.trigger('import-items');
      };
    }
    const pill = document.getElementById('items-count-pill');
    if (pill) pill.textContent = `${window.AppItems.length} ${window.AppItems.length === 1 ? 'Item' : 'Items'}`;
  }

  function renderItems() {
    const container = document.getElementById('items-list');
    if (!container) return;
    ensureItemsTopBar(container);

    const q = (document.getElementById('item-search')?.value || '').trim().toLowerCase();
    const filtered = window.AppItems.filter(it => {
      const catMatch = activeCategory === 'ALL' || caps(it.category) === activeCategory;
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

    container.innerHTML = filtered.map(it => {
      const catLabel = caps(it.category || '');
      const cs = window.getCategoryStyle(catLabel);
      return `
        <article class="card item-card" data-action="edit-item" data-id="${esc(it.id)}">
          <div class="item-top">
            <h3 class="item-name">${it.pinned ? '<span class="item-pin-star" title="Pinned on top">★</span>' : ''}${esc(caps(it.name))}</h3>
            ${catLabel ? `<span class="cat-pill" style="background:${cs.bg};color:${cs.text};border-color:${cs.border};">${esc(catLabel)}</span>` : ''}
          </div>
          <div class="item-meta">
            <div><small>Sale Price</small><strong>₹ ${Number(it.price || 0)}</strong></div>
            ${it.code ? `<div><small>Code</small><strong>${esc(caps(it.code))}</strong></div>` : ''}
          </div>
        </article>`;
    }).join('');
  }

  function openManageCategoriesModal(onChanged) {
    const bg = document.createElement('div');
    bg.className = 'cm-bg';
    bg.innerHTML = `
      <div class="cm-card">
        <div class="cm-head">
          <h4>Manage Categories</h4>
          <button type="button" id="cm-x" style="border:none;background:none;font-size:20px;color:#64748b;cursor:pointer;line-height:1;">✕</button>
        </div>
        <div class="cm-body">
          <div style="font-size:11.5px;color:#64748b;margin-bottom:10px;line-height:1.4;">
            Add, rename or delete categories. Tap <strong>★ Default</strong> to choose which tab opens first when creating a bill.
          </div>
          <form class="cm-add-row" id="cm-add-form">
            <input type="text" id="cm-new-inp" data-caps="1" autocapitalize="characters" class="cm-input" placeholder="NEW CATEGORY (E.G. SHOES)" required />
            <button type="submit" class="cm-add-btn">+ Add</button>
          </form>
          <div id="cm-list"></div>
        </div>
      </div>
    `;
    document.body.appendChild(bg);
    window.bindAutoCaps(bg);
    const close = () => bg.remove();
    bg.querySelector('#cm-x').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

    function drawList() {
      const listEl = bg.querySelector('#cm-list');
      const cats = window.AppCategories.getAll();
      const defCat = caps(window.AppCategories.defaultCat || 'IRON ONLY');

      const allRow = `
        <div class="cm-row ${defCat === 'ALL' ? 'is-def' : ''}">
          <div class="cm-row-left">
            <div class="cm-row-name">
              <span class="cat-pick-dot" style="background:#062C54;"></span>
              <span>ALL CATEGORIES</span>
            </div>
            <div class="cm-row-sub">Show items from every category in POS</div>
          </div>
          <div class="cm-acts">
            <button type="button" class="cm-mini star ${defCat === 'ALL' ? 'on' : ''}" data-cact="def" data-cat="ALL">${defCat === 'ALL' ? '★ Default' : '☆ Default'}</button>
          </div>
        </div>`;

      const catRows = cats.map(c => {
        const cs = window.getCategoryStyle(c);
        const cnt = window.AppItems.filter(it => caps(it.category) === c).length;
        const isDef = defCat === c;
        return `
          <div class="cm-row ${isDef ? 'is-def' : ''}">
            <div class="cm-row-left">
              <div class="cm-row-name">
                <span class="cat-pick-dot" style="background:${cs.dot};"></span>
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(c)}</span>
              </div>
              <div class="cm-row-sub">${cnt} ${cnt === 1 ? 'item' : 'items'}${isDef ? ' • Default in POS' : ''}</div>
            </div>
            <div class="cm-acts">
              <button type="button" class="cm-mini star ${isDef ? 'on' : ''}" data-cact="def" data-cat="${esc(c)}">${isDef ? '★ Default' : '☆'}</button>
              <button type="button" class="cm-mini" data-cact="edit" data-cat="${esc(c)}">Edit</button>
              <button type="button" class="cm-mini del" data-cact="del" data-cat="${esc(c)}">✕</button>
            </div>
          </div>`;
      }).join('');

      listEl.innerHTML = allRow + catRows;

      listEl.querySelectorAll('[data-cact]').forEach(btn => {
        btn.onclick = async () => {
          const act = btn.dataset.cact;
          const cat = btn.dataset.cat;
          if (!AppDB.requireOnline()) return;

          if (act === 'def') {
            await window.AppCategories.save(window.AppCategories.getAll(), cat);
            showToast(cat === 'ALL' ? 'Default POS tab: ALL' : `Default POS tab: ${cat}`);
            drawList();
            if (onChanged) onChanged();
          } else if (act === 'edit') {
            const raw = prompt(`Rename category "${cat}" to:`, cat);
            if (raw == null) return;
            const nextName = caps(raw.trim());
            if (!nextName || nextName === cat) return;
            const curAll = window.AppCategories.getAll();
            if (curAll.includes(nextName)) {
              showToast('A category with this name already exists');
              return;
            }
            const nextList = curAll.map(x => x === cat ? nextName : x);
            const nextDef = caps(window.AppCategories.defaultCat) === cat ? nextName : window.AppCategories.defaultCat;
            await window.AppCategories.save(nextList, nextDef);

            const affected = window.AppItems.filter(it => caps(it.category) === cat);
            for (let i = 0; i < affected.length; i += 350) {
              const batch = AppDB.db.batch();
              affected.slice(i, i + 350).forEach(it => {
                batch.update(AppDB.collections.items.doc(it.id), { category: nextName, updatedAt: AppDB.serverTimestamp() });
              });
              await batch.commit();
            }
            if (activeCategory === cat) activeCategory = nextName;
            showToast(`Renamed to ${nextName}`);
            drawList();
            renderItems();
            if (onChanged) onChanged();
          } else if (act === 'del') {
            const curAll = window.AppCategories.getAll();
            if (curAll.length <= 1) {
              showToast('At least one category is required');
              return;
            }
            const affected = window.AppItems.filter(it => caps(it.category) === cat);
            const fallback = curAll.find(x => x !== cat && x === 'OTHER') || curAll.find(x => x !== cat) || 'OTHER';
            const msg = affected.length
              ? `Delete "${cat}"? Its ${affected.length} item(s) will be moved to "${fallback}".`
              : `Delete category "${cat}"?`;
            if (!confirm(msg)) return;

            const nextList = curAll.filter(x => x !== cat);
            if (affected.length && !nextList.includes(fallback)) nextList.push(fallback);
            const nextDef = caps(window.AppCategories.defaultCat) === cat ? nextList[0] : window.AppCategories.defaultCat;
            await window.AppCategories.save(nextList, nextDef);

            for (let i = 0; i < affected.length; i += 350) {
              const batch = AppDB.db.batch();
              affected.slice(i, i + 350).forEach(it => {
                batch.update(AppDB.collections.items.doc(it.id), { category: fallback, updatedAt: AppDB.serverTimestamp() });
              });
              await batch.commit();
            }
            if (activeCategory === cat) activeCategory = 'ALL';
            showToast(`Deleted ${cat}`);
            drawList();
            renderItems();
            if (onChanged) onChanged();
          }
        };
      });
    }

    bg.querySelector('#cm-add-form').onsubmit = async (e) => {
      e.preventDefault();
      if (!AppDB.requireOnline()) return;
      const inp = bg.querySelector('#cm-new-inp');
      const name = caps(inp.value.trim());
      if (!name) return;
      const curAll = window.AppCategories.getAll();
      if (curAll.includes(name)) {
        showToast('Category already exists');
        return;
      }
      await window.AppCategories.save([...curAll, name], window.AppCategories.defaultCat);
      inp.value = '';
      showToast(`Added ${name}`);
      drawList();
      if (onChanged) onChanged();
    };

    drawList();
  }

  function openItemForm(item = null) {
    const isEdit = Boolean(item);
    const isOwner = window.AppRoles
      ? AppRoles.can('manageItems')
      : (window.AppUser && window.AppUser.role === 'Owner');

    const allCats = window.AppCategories.getAll();
    let selectedCat = caps(item?.category || window.AppCategories.getDefaultForPos());
    if (selectedCat === 'ALL' || !selectedCat) selectedCat = allCats[0] || 'DRYCLEAN';
    let isPinned = Boolean(item && item.pinned);

    AppActions.openScreen(`
      <div class="mod-header">
        <button class="mod-back" id="item-back-btn">←</button>
        <div class="mod-title">${isEdit ? 'EDIT ITEM' : 'ADD NEW ITEM'}</div>
      </div>
      <form class="mod-body" id="item-form">
        <div class="field">
          <label for="it-name">Item Name *</label>
          <input type="text" id="it-name" data-caps="1" autocapitalize="characters" placeholder="E.G. SHIRT, SAREE DRYCLEAN" value="${esc(caps(item?.name || ''))}" required />
        </div>
        <div class="field">
          <label for="it-price">Sale Price (₹) *</label>
          <input type="number" id="it-price" placeholder="e.g. 40" min="0" step="1" value="${item ? Number(item.price) : ''}" required />
        </div>
        <div class="field">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <label style="margin:0;">Category</label>
            ${isOwner ? '<button type="button" id="it-manage-cats" style="background:none;border:none;color:#0097A7;font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer;padding:0;">Manage</button>' : ''}
          </div>
          <div class="cat-picker-grid" id="it-cat-picker"></div>
        </div>
        <div class="field">
          <label for="it-code">Item Code (Optional)</label>
          <input type="text" id="it-code" data-caps="1" autocapitalize="characters" placeholder="E.G. DC01" value="${esc(caps(item?.code || ''))}" />
        </div>
        <label class="it-pin-row">
          <div>
            <strong>★ Pin to Top in POS</strong>
            <small>Always show this item at the top while billing</small>
          </div>
          <input type="checkbox" id="it-pin-chk" ${isPinned ? 'checked' : ''} style="width:19px;height:19px;accent-color:#F59E0B;" />
        </label>
        <div class="mod-actions">
          ${isEdit && isOwner ? '<button type="button" class="btn-danger" id="item-del-btn">Delete</button>' : ''}
          <button type="submit" class="btn-primary" id="item-save-btn">${isEdit ? 'Update Item' : 'Save Item'}</button>
        </div>
      </form>
    `);

    const formEl = document.getElementById('item-form');
    window.bindAutoCaps(formEl);

    function renderCatPicker() {
      const box = document.getElementById('it-cat-picker');
      if (!box) return;
      const list = window.AppCategories.getAll();
      if (!list.includes(selectedCat) && selectedCat) list.push(selectedCat);

      box.innerHTML = list.map(c => {
        const sel = c === selectedCat;
        return `
          <button type="button" class="cat-pick-pill ${sel ? 'selected' : ''}" data-pick-cat="${esc(c)}">
            <span class="cat-pick-dot"></span>
            <span>${esc(c)}</span>
          </button>`;
      }).join('') + (isOwner ? `<button type="button" class="cat-pick-new" id="it-quick-new-cat">+ New</button>` : '');

      box.querySelectorAll('[data-pick-cat]').forEach(b => {
        b.onclick = () => {
          selectedCat = b.dataset.pickCat;
          renderCatPicker();
        };
      });

      const qNew = document.getElementById('it-quick-new-cat');
      if (qNew) {
        qNew.onclick = async () => {
          const raw = prompt('Enter new category name (e.g. SHOES, CARPET):');
          if (!raw) return;
          const nm = caps(raw.trim());
          if (!nm) return;
          const curAll = window.AppCategories.getAll();
          if (!curAll.includes(nm)) {
            await window.AppCategories.save([...curAll, nm], window.AppCategories.defaultCat);
          }
          selectedCat = nm;
          renderCatPicker();
          showToast(`Category "${nm}" ready`);
        };
      }
    }

    renderCatPicker();

    const mBtn = document.getElementById('it-manage-cats');
    if (mBtn) mBtn.onclick = () => openManageCategoriesModal(renderCatPicker);

    document.getElementById('item-back-btn').onclick = () => AppActions.closeScreen();

    if (isEdit && isOwner) {
      document.getElementById('item-del-btn').onclick = async () => {
        if (!AppDB.requireOnline()) return;
        if (!confirm(`Delete "${caps(item.name)}"?`)) return;
        await AppDB.collections.items.doc(item.id).delete();
        AppActions.closeScreen();
        showToast('Item deleted');
      };
    }

    formEl.onsubmit = async (e) => {
      e.preventDefault();
      if (!AppDB.requireOnline()) return;

      const btn = document.getElementById('item-save-btn');
      const name = caps(document.getElementById('it-name').value.trim());
      const price = Number(document.getElementById('it-price').value);
      const category = caps(selectedCat || 'OTHER');
      const code = caps(document.getElementById('it-code').value.trim());
      const pinned = Boolean(document.getElementById('it-pin-chk')?.checked);

      if (!name || isNaN(price)) return;
      btn.disabled = true;
      btn.textContent = 'Saving...';

      try {
        const data = { name, price, category, code, pinned, updatedAt: AppDB.serverTimestamp() };
        if (isEdit) {
          await AppDB.collections.items.doc(item.id).update(data);
          showToast('Item updated');
        } else {
          data.createdAt = AppDB.serverTimestamp();
          await AppDB.collections.items.add(data);
          showToast('Item added');
        }
        AppActions.closeScreen();
      } catch {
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
    const list = ['ALL', ...window.AppCategories.getAll()];
    bar.innerHTML = list.map(c => `<button class="f-chip ${c === activeCategory ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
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

  AppActions.register('add-new-item', () => openItemForm(null));
  AppActions.register('edit-item', ({ id }) => {
    const found = window.AppItems.find(x => x.id === id);
    if (found) openItemForm(found);
  });
  AppActions.register('filter-items', toggleFilterBar);
  AppActions.register('manage-categories', () => openManageCategoriesModal());

  const searchInput = document.getElementById('item-search');
  if (searchInput) searchInput.addEventListener('input', renderItems);

  // Live Firestore sync for dynamic categories + default POS category (shared metaSync)
  const onItemCatsDoc = (doc) => {
    if (!doc.exists) return;
    const d = doc.data() || {};
    if (Array.isArray(d.list) && d.list.length) {
      window.AppCategories.list = Array.from(new Set(d.list.map(x => caps(x).trim()).filter(Boolean)));
    }
    if (typeof d.defaultCat === 'string' && d.defaultCat.trim()) {
      window.AppCategories.defaultCat = caps(d.defaultCat).trim();
    }
    try {
      localStorage.setItem(CAT_CACHE_KEY, JSON.stringify({
        list: window.AppCategories.list,
        defaultCat: window.AppCategories.defaultCat
      }));
    } catch {}
  };
  if (window.AppDB && AppDB.metaSync && typeof AppDB.metaSync.onDoc === 'function') {
    AppDB.metaSync.onDoc('item_categories', onItemCatsDoc);
  } else if (window.AppDB && AppDB.collections && AppDB.collections.meta) {
    AppDB.collections.meta.doc('item_categories').onSnapshot(onItemCatsDoc, () => {});
  }

  if (AppDB.itemsSync && typeof AppDB.itemsSync.onChange === 'function') {
    AppDB.itemsSync.onChange(() => renderItems(), () => showToast('Could not load items'));
  } else {
    const startItemsSnap = () => {
      AppDB.collections.items.onSnapshot((snap) => {
        window.AppItems = snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => {
            const pa = a.pinned ? 1 : 0;
            const pb = b.pinned ? 1 : 0;
            if (pa !== pb) return pb - pa;
            return (a.name || '').localeCompare(b.name || '');
          });
        renderItems();
      }, () => showToast('Could not load items'));
    };
    if (AppDB.persistenceReady) AppDB.persistenceReady.then(startItemsSnap);
    else startItemsSnap();
  }
})();
