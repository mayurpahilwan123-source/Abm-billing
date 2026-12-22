(function () {
  if (window.__customersModuleLoaded) return;
  window.__customersModuleLoaded = true;

  window.AppParties = window.AppParties || [];
  window.AppTxns = window.AppTxns || [];

  let partyFilter = 'ALL';
  let activePartyId = null;
  let stmtFrom = monthStartLocal();
  let stmtTo = todayLocal();
  let stmtAll = false;

  if (!document.getElementById('customers-module-css')) {
    const s = document.createElement('style');
    s.id = 'customers-module-css';
    s.textContent = `
      #customers-root { padding-bottom: 92px; }
      .p-summary { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 14px; margin-bottom: 12px; background: linear-gradient(135deg, var(--brand-navy, #062C54) 0%, #0A417A 100%) !important; color: #fff !important; border: none !important; }
      .p-sum-label { font-size: 11px; opacity: 0.82; letter-spacing: 0.03em; }
      .p-sum-val { font-size: 21px; font-weight: 700; margin-top: 2px; }
      .p-sum-sub { font-size: 11.5px; opacity: 0.8; margin-top: 2px; }
      .p-add-btn { background: var(--brand-orange, #FF5714); color: #fff; border: none; border-radius: 11px; padding: 10px 14px; font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap; box-shadow: 0 4px 12px rgba(255,87,20,0.32); }
      .p-add-btn:active { transform: scale(0.96); }
      .p-search-row { margin-bottom: 8px; }
      .p-search { width: 100%; height: 42px; padding: 0 13px; border-radius: 12px; border: 1px solid var(--brand-border, #DCECEF); background: #fff; font-family: inherit; font-size: 13.5px; color: var(--brand-navy, #062C54); box-sizing: border-box; }
      .p-filters { display: flex; gap: 6px; margin-bottom: 12px; overflow-x: auto; }
      .party-card { cursor: pointer; padding: 13px 14px; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center; gap: 10px; }
      .party-card:active { transform: scale(0.99); }
      .p-info { min-width: 0; flex: 1; }
      .p-name { font-size: 14.5px; font-weight: 600; color: var(--brand-navy, #062C54); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .p-sub { font-size: 11.5px; color: #64748b; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .p-bal-wrap { text-align: right; flex-shrink: 0; }
      .p-bal { font-size: 14.5px; font-weight: 700; }
      .p-bal.due { color: #e11d48; }
      .p-bal.adv { color: var(--brand-teal, #0097A7); }
      .p-bal.clear { color: #16a34a; }
      .p-badge { display: inline-block; font-size: 9.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px; margin-top: 3px; letter-spacing: 0.04em; }
      .p-badge.due { background: #ffe4e6; color: #be123c; }
      .p-badge.adv { background: var(--brand-teal-light, #E0F7FA); color: #006978; }
      .p-badge.clear { background: #dcfce7; color: #15803d; }
      .p-hero { padding: 16px; border-radius: 16px; background: #fff; border: 1px solid var(--brand-border, #DCECEF); margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; gap: 10px; }
      .p-actions { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 14px; }
      .p-act-btn { height: 42px; border-radius: 11px; border: 1px solid var(--brand-border, #DCECEF); background: #fff; color: var(--brand-navy, #062C54); font-family: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 5px; text-decoration: none; }
      .p-act-btn.pay { background: var(--brand-teal, #0097A7); border-color: var(--brand-teal, #0097A7); color: #fff; }
      .p-act-btn.wa { background: #ecfdf5; border-color: #a7f3d0; color: #047857; }
      .stmt-box { background: #fff; border: 1px solid var(--brand-border, #DCECEF); border-radius: 16px; padding: 14px; }
      .stmt-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; gap: 8px; }
      .stmt-head h4 { margin: 0; font-size: 14px; color: var(--brand-navy, #062C54); }
      .stmt-dates { display: grid; grid-template-columns: 1fr 1fr auto; gap: 6px; margin-bottom: 10px; align-items: center; }
      .stmt-dates input[type="date"] { width: 100%; height: 36px; border-radius: 9px; border: 1px solid var(--brand-border, #DCECEF); padding: 0 6px; font-family: inherit; font-size: 11.5px; color: var(--brand-navy, #062C54); background: #f8fcfd; box-sizing: border-box; }
      .stmt-all-btn { height: 36px; padding: 0 10px; border-radius: 9px; border: 1px solid var(--brand-border, #DCECEF); background: #fff; color: var(--brand-navy, #062C54); font-family: inherit; font-size: 11.5px; font-weight: 600; cursor: pointer; }
      .stmt-all-btn.active { background: var(--brand-navy, #062C54); color: #fff; border-color: var(--brand-navy, #062C54); }
      .stmt-kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 10px; }
      .stmt-kpi { background: var(--brand-bg, #F3F9FA); border-radius: 10px; padding: 7px 6px; text-align: center; }
      .stmt-kpi small { display: block; font-size: 10px; color: #64748b; }
      .stmt-kpi strong { font-size: 12px; color: var(--brand-navy, #062C54); }
      .stmt-table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
      .stmt-table th { text-align: left; padding: 7px 4px; border-bottom: 1.5px solid var(--brand-border, #DCECEF); color: #64748b; font-size: 10.5px; font-weight: 600; }
      .stmt-table td { padding: 8px 4px; border-bottom: 1px solid #eef4f6; vertical-align: top; color: var(--brand-navy, #062C54); }
      .stmt-num { text-align: right !important; white-space: nowrap; }
      .stmt-del { background: none; border: none; color: #dc2626; font-size: 13px; padding: 0 2px; margin-left: 4px; cursor: pointer; }
      .stmt-share { width: 100%; height: 42px; margin-top: 12px; border-radius: 11px; border: none; background: #16a34a; color: #fff; font-family: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer; }
      .p-modal-bg { position: fixed; inset: 0; background: rgba(6,44,84,0.48); display: flex; align-items: center; justify-content: center; z-index: 9999; padding: 18px; }
      .p-modal { width: 100%; max-width: 340px; background: #fff; border-radius: 18px; padding: 18px; box-shadow: 0 20px 40px rgba(6,44,84,0.22); }
      .p-modal h4 { margin: 0 0 12px; font-size: 16px; color: var(--brand-navy, #062C54); }
      .p-mod-input { width: 100%; height: 42px; padding: 0 12px; border-radius: 10px; border: 1.5px solid #cbd5e1; font-family: inherit; font-size: 14px; box-sizing: border-box; color: var(--brand-navy, #062C54); background: #fff; }
      .p-edit-top { margin-left: auto; background: none; border: 1px solid var(--brand-border, #DCECEF); border-radius: 8px; padding: 5px 10px; font-family: inherit; font-size: 12px; font-weight: 600; color: var(--brand-navy, #062C54); cursor: pointer; }
      .p-note-sm { display: block; font-size: 11px; color: #64748b; margin-top: 4px; }
    `;
    document.head.appendChild(s);
  }

  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function dateToYmd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function todayLocal() { return dateToYmd(new Date()); }
  function monthStartLocal() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`; }
  function toYmd(val) {
    if (!val) return todayLocal();
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
    if (typeof val.toDate === 'function') return dateToYmd(val.toDate());
    if (val instanceof Date) return dateToYmd(val);
    return todayLocal();
  }
  function fmtDate(ymd) {
    const p = String(ymd || '').split('-').map(Number);
    if (p.length !== 3 || !p[0]) return ymd || '';
    return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' });
  }
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function fmtRs(n) {
    return '₹ ' + Math.abs(round2(n)).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }
  function waDigits(phone) {
    const d = String(phone || '').replace(/\D/g, '');
    if (d.length === 10) return '91' + d;
    if (d.length > 10) return d;
    return '';
  }
  function tsMs(t) {
    if (t.createdAt && typeof t.createdAt.toMillis === 'function') return t.createdAt.toMillis();
    const y = toYmd(t.date || t.createdAt);
    return Date.parse(y) || 0;
  }

  function getPartyTxns(partyId) {
    return window.AppTxns.filter(t => t.partyId === partyId);
  }

  window.getPartyBalance = function (partyId) {
    const party = window.AppParties.find(p => p.id === partyId);
    let bal = party ? Number(party.openingBalance || 0) : 0;
    getPartyTxns(partyId).forEach(t => {
      if (t.type === 'PAYMENT') bal -= Number(t.amount || 0);
      else bal += Number(t.total || 0) - Number(t.paid || 0);
    });
    return round2(bal);
  };

  function balMeta(bal) {
    if (bal > 0.01) return { cls: 'due', badge: 'DUE', label: 'To Receive' };
    if (bal < -0.01) return { cls: 'adv', badge: 'ADV', label: 'Advance' };
    return { cls: 'clear', badge: 'CLEAR', label: 'Settled' };
  }

  function mountContainer() {
    if (document.getElementById('customers-root')) return true;
    const partyPill = Array.from(document.querySelectorAll('.pill-btn'))
      .find(b => b.textContent.toLowerCase().includes('party'));
    const subId = partyPill && partyPill.dataset.subtab ? 'subtab-' + partyPill.dataset.subtab : null;
    const host = (subId && document.getElementById(subId)) ||
      document.querySelector('#subtab-party, #subtab-parties, #subtab-party-details');
    if (!host) return false;

    host.innerHTML = `
      <div id="customers-root">
        <div class="card p-summary">
          <div>
            <div class="p-sum-label">TOTAL TO RECEIVE</div>
            <div class="p-sum-val" id="p-total-due">₹ 0</div>
            <div class="p-sum-sub" id="p-total-count">0 Parties</div>
          </div>
          <button type="button" class="p-add-btn" id="p-add-btn">+ Add Party</button>
        </div>
        <div class="p-search-row">
          <input type="search" id="party-search" class="p-search" placeholder="Search name, phone or society/flat..." />
        </div>
        <div class="p-filters" id="party-filters">
          <button type="button" class="f-chip active" data-pf="ALL">All</button>
          <button type="button" class="f-chip" data-pf="DUE">Due Only</button>
          <button type="button" class="f-chip" data-pf="CLEAR">Clear / Adv</button>
        </div>
        <div id="party-list"></div>
      </div>
    `;

    document.getElementById('p-add-btn').onclick = () => openPartyForm(null);
    document.getElementById('party-search').addEventListener('input', renderParties);
    document.getElementById('party-filters').addEventListener('click', (e) => {
      const chip = e.target.closest('.f-chip');
      if (!chip) return;
      partyFilter = chip.dataset.pf;
      document.querySelectorAll('#party-filters .f-chip').forEach(b => b.classList.remove('active'));
      chip.classList.add('active');
      renderParties();
    });
    return true;
  }

  function renderParties() {
    if (!mountContainer()) return;
    const listEl = document.getElementById('party-list');
    const q = (document.getElementById('party-search').value || '').trim().toLowerCase();

    let totalDue = 0;
    const enriched = window.AppParties.map(p => {
      const bal = window.getPartyBalance(p.id);
      if (bal > 0) totalDue += bal;
      return { ...p, bal };
    });

    document.getElementById('p-total-due').textContent = fmtRs(totalDue);
    document.getElementById('p-total-count').textContent = `${enriched.length} ${enriched.length === 1 ? 'Party' : 'Parties'}`;

    const filtered = enriched.filter(p => {
      if (partyFilter === 'DUE' && p.bal <= 0.01) return false;
      if (partyFilter === 'CLEAR' && p.bal > 0.01) return false;
      if (!q) return true;
      return (p.name || '').toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q) ||
        (p.address || '').toLowerCase().includes(q);
    });

    if (!filtered.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <p>${enriched.length ? 'No matching parties' : 'No customers added yet'}</p>
          <small>${enriched.length ? 'Try a different search or filter' : 'Tap "+ Add Party" to add your first customer'}</small>
        </div>`;
      return;
    }

    listEl.innerHTML = filtered.map(p => {
      const m = balMeta(p.bal);
      const subParts = [p.phone, p.address].filter(Boolean);
      return `
        <article class="card party-card" data-action="open-party" data-id="${esc(p.id)}">
          <div class="p-info">
            <div class="p-name">${esc(p.name)}</div>
            <div class="p-sub">${subParts.length ? esc(subParts.join(' • ')) : 'No contact details'}</div>
          </div>
          <div class="p-bal-wrap">
            <div class="p-bal ${m.cls}">${fmtRs(p.bal)}</div>
            <span class="p-badge ${m.cls}">${m.badge}</span>
          </div>
        </article>`;
    }).join('');
  }

  function openPartyForm(party = null) {
    const isEdit = Boolean(party);
    const isOwner = window.AppUser && window.AppUser.role === 'Owner';

    AppActions.openScreen(`
      <div class="mod-header">
        <button class="mod-back" id="pf-back-btn">←</button>
        <div class="mod-title">${isEdit ? 'Edit Party' : 'Add New Party'}</div>
      </div>
      <form class="mod-body" id="party-form">
        <div class="field">
          <label for="pt-name">Customer Name *</label>
          <input type="text" id="pt-name" placeholder="e.g. Rajesh Patil" value="${esc(party?.name || '')}" required />
        </div>
        <div class="field">
          <label for="pt-phone">Phone Number</label>
          <input type="tel" id="pt-phone" class="p-mod-input" placeholder="10-digit mobile number" maxlength="13" value="${esc(party?.phone || '')}" />
        </div>
        <div class="field">
          <label for="pt-addr">Flat / Wing &amp; Society</label>
          <input type="text" id="pt-addr" placeholder="e.g. A-402, Pride World City" value="${esc(party?.address || '')}" />
        </div>
        <div class="field">
          <label for="pt-open">Opening Balance (₹)</label>
          <input type="number" id="pt-open" class="p-mod-input" step="any" placeholder="0" value="${party ? Number(party.openingBalance || 0) : ''}" />
          <small class="p-note-sm">Positive = Due (To Receive) &nbsp;|&nbsp; Negative = Advance</small>
        </div>
        <div class="field">
          <label for="pt-notes">Notes (Optional)</label>
          <input type="text" id="pt-notes" placeholder="e.g. Starch shirts, pickup Tue/Fri" value="${esc(party?.notes || '')}" />
        </div>
        <div class="mod-actions">
          ${isEdit && isOwner ? '<button type="button" class="btn-danger" id="pt-del-btn">Delete</button>' : ''}
          <button type="submit" class="btn-primary" id="pt-save-btn">${isEdit ? 'Update Party' : 'Save Party'}</button>
        </div>
      </form>
    `);

    document.getElementById('pf-back-btn').onclick = () => {
      if (isEdit && activePartyId === party.id) openPartyDetail(party.id);
      else { activePartyId = null; AppActions.closeScreen(); }
    };

    if (isEdit && isOwner) {
      document.getElementById('pt-del-btn').onclick = async () => {
        if (!AppDB.requireOnline()) return;
        const bal = window.getPartyBalance(party.id);
        const msg = Math.abs(bal) > 0.01
          ? `Delete "${party.name}"? They still have a balance of ${fmtRs(bal)}.`
          : `Delete "${party.name}"?`;
        if (!confirm(msg)) return;
        try {
          await AppDB.collections.parties.doc(party.id).delete();
          activePartyId = null;
          AppActions.closeScreen();
          showToast('Party deleted');
        } catch {
          showToast('Failed to delete party');
        }
      };
    }

    document.getElementById('party-form').onsubmit = async (e) => {
      e.preventDefault();
      if (!AppDB.requireOnline()) return;
      const name = document.getElementById('pt-name').value.trim();
      const phone = document.getElementById('pt-phone').value.trim();
      const address = document.getElementById('pt-addr').value.trim();
      const openingBalance = round2(document.getElementById('pt-open').value || 0);
      const notes = document.getElementById('pt-notes').value.trim();
      if (!name) return;

      const btn = document.getElementById('pt-save-btn');
      btn.disabled = true;
      btn.textContent = 'Saving...';

      try {
        const data = { name, phone, address, openingBalance, notes, updatedAt: AppDB.serverTimestamp() };
        if (isEdit) {
          await AppDB.collections.parties.doc(party.id).update(data);
          showToast('Party updated');
          openPartyDetail(party.id);
        } else {
          data.createdAt = AppDB.serverTimestamp();
          await AppDB.collections.parties.add(data);
          activePartyId = null;
          AppActions.closeScreen();
          showToast('Party added');
        }
      } catch {
        btn.disabled = false;
        btn.textContent = isEdit ? 'Update Party' : 'Save Party';
        showToast('Failed to save party');
      }
    };
  }

  function buildStatement(party) {
    const txns = getPartyTxns(party.id).slice().sort((a, b) => {
      const da = toYmd(a.date || a.createdAt);
      const db = toYmd(b.date || b.createdAt);
      if (da !== db) return da.localeCompare(db);
      return tsMs(a) - tsMs(b);
    });

    let opening = Number(party.openingBalance || 0);
    const rows = [];
    let totalDr = 0;
    let totalCr = 0;

    txns.forEach(t => {
      const ymd = toYmd(t.date || t.createdAt);
      const isPay = t.type === 'PAYMENT';
      const dr = isPay ? 0 : round2(t.total || 0);
      const cr = isPay ? round2(t.amount || 0) : round2(t.paid || 0);

      if (!stmtAll && ymd < stmtFrom) {
        opening += dr - cr;
        return;
      }
      if (!stmtAll && ymd > stmtTo) return;

      totalDr += dr;
      totalCr += cr;
      rows.push({
        id: t.id, ymd, isPay,
        title: isPay ? `Payment (${t.paymentMode || 'Cash'})` : (t.tokenNo ? `Bill #${t.tokenNo}` : 'Sale Bill'),
        note: t.note || '',
        dr, cr
      });
    });

    let running = round2(opening);
    rows.forEach(r => {
      running = round2(running + r.dr - r.cr);
      r.bal = running;
    });

    return { opening: round2(opening), rows, totalDr: round2(totalDr), totalCr: round2(totalCr), closing: running };
  }

  function openPaymentModal(party) {
    const due = window.getPartyBalance(party.id);
    const bg = document.createElement('div');
    bg.className = 'p-modal-bg';
    bg.innerHTML = `
      <form class="p-modal" id="pay-in-form">
        <h4>Receive Payment — ${esc(party.name)}</h4>
        <div class="field">
          <label>Amount (₹) *</label>
          <input type="number" id="py-amt" class="p-mod-input" step="any" min="0.01" placeholder="0" value="${due > 0 ? due : ''}" required />
        </div>
        <div class="field">
          <label>Date</label>
          <input type="date" id="py-date" class="p-mod-input" value="${todayLocal()}" required />
        </div>
        <div class="field">
          <label>Payment Mode</label>
          <select id="py-mode" class="mod-select">
            <option value="UPI">UPI</option>
            <option value="Cash">Cash</option>
            <option value="Bank">Bank Transfer</option>
            <option value="Other">Other</option>
          </select>
        </div>
        <div class="field">
          <label>Note (Optional)</label>
          <input type="text" id="py-note" class="p-mod-input" placeholder="e.g. GPay ref / settled bill" />
        </div>
        <div class="mod-actions">
          <button type="button" class="btn-danger" id="py-cancel" style="border-color:#cbd5e1;color:#475569;">Cancel</button>
          <button type="submit" class="btn-primary" id="py-save">Save Payment</button>
        </div>
      </form>
    `;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
    bg.querySelector('#py-cancel').onclick = close;

    bg.querySelector('#pay-in-form').onsubmit = async (e) => {
      e.preventDefault();
      if (!AppDB.requireOnline()) return;
      const amount = round2(bg.querySelector('#py-amt').value);
      const date = bg.querySelector('#py-date').value || todayLocal();
      const paymentMode = bg.querySelector('#py-mode').value;
      const note = bg.querySelector('#py-note').value.trim();
      if (!amount || amount <= 0) return;

      const btn = bg.querySelector('#py-save');
      btn.disabled = true;
      btn.textContent = 'Saving...';
      try {
        await AppDB.collections.txns.add({
          type: 'PAYMENT',
          partyId: party.id,
          partyName: party.name,
          amount,
          date,
          paymentMode,
          note,
          status: 'PAID',
          expireAt: null,
          createdBy: window.AppUser ? window.AppUser.role : 'Staff',
          createdAt: AppDB.serverTimestamp()
        });
        close();
        showToast(`Received ${fmtRs(amount)}`);
      } catch {
        btn.disabled = false;
        btn.textContent = 'Save Payment';
        showToast('Failed to save payment');
      }
    };
  }

  function openPartyDetail(partyId) {
    const party = window.AppParties.find(p => p.id === partyId);
    if (!party) { activePartyId = null; AppActions.closeScreen(); return; }
    activePartyId = partyId;

    const isOwner = window.AppUser && window.AppUser.role === 'Owner';
    const bal = window.getPartyBalance(party.id);
    const m = balMeta(bal);
    const st = buildStatement(party);
    const wa = waDigits(party.phone);
    const callHref = party.phone ? `tel:${String(party.phone).replace(/\s+/g, '')}` : '';
    const remindText = encodeURIComponent(
      `Hello ${party.name},\n\nThis is a friendly reminder from Professional Laundrywala regarding your pending balance of ${fmtRs(bal)}.\n\nThank you!`
    );
    const remindHref = `https://wa.me/${wa}?text=${remindText}`;

    AppActions.openScreen(`
      <div class="mod-header">
        <button class="mod-back" id="pd-back-btn">←</button>
        <div class="mod-title">${esc(party.name)}</div>
        <button type="button" class="p-edit-top" id="pd-edit-btn">Edit</button>
      </div>
      <div class="mod-body" style="padding-bottom:36px;">
        <div class="p-hero">
          <div class="p-info">
            <div class="p-sub" style="margin:0;color:#475569;">${esc(party.phone || 'No phone number')}</div>
            ${party.address ? `<div class="p-sub" style="margin-top:3px;">${esc(party.address)}</div>` : ''}
            ${party.notes ? `<div class="p-sub" style="margin-top:3px;font-style:italic;">${esc(party.notes)}</div>` : ''}
          </div>
          <div class="p-bal-wrap">
            <div style="font-size:10.5px;color:#64748b;">${m.label}</div>
            <div class="p-bal ${m.cls}" style="font-size:18px;">${fmtRs(bal)}</div>
          </div>
        </div>

        <div class="p-actions">
          ${callHref ? `<a class="p-act-btn" href="${callHref}">Call</a>` : `<button type="button" class="p-act-btn" disabled style="opacity:0.45;">No Phone</button>`}
          <a class="p-act-btn wa" href="${remindHref}" target="_blank" rel="noopener">Remind</a>
          <button type="button" class="p-act-btn pay" id="pd-pay-btn">Receive ₹</button>
        </div>

        <div class="stmt-box">
          <div class="stmt-head">
            <h4>Party Statement</h4>
            <span style="font-size:11px;color:#64748b;">${st.rows.length} entries</span>
          </div>
          <div class="stmt-dates">
            <input type="date" id="st-from" value="${stmtFrom}" ${stmtAll ? 'disabled' : ''} />
            <input type="date" id="st-to" value="${stmtTo}" ${stmtAll ? 'disabled' : ''} />
            <button type="button" class="stmt-all-btn ${stmtAll ? 'active' : ''}" id="st-all-btn">All</button>
          </div>
          <div class="stmt-kpis">
            <div class="stmt-kpi"><small>Opening</small><strong>${st.opening < 0 ? '-' : ''}${fmtRs(st.opening)}</strong></div>
            <div class="stmt-kpi"><small>Billed / Paid</small><strong>${fmtRs(st.totalDr)} / ${fmtRs(st.totalCr)}</strong></div>
            <div class="stmt-kpi"><small>Closing</small><strong>${st.closing < 0 ? '-' : ''}${fmtRs(st.closing)}</strong></div>
          </div>
          <table class="stmt-table">
            <thead>
              <tr>
                <th>Date / Entry</th>
                <th class="stmt-num">Bill</th>
                <th class="stmt-num">Paid</th>
                <th class="stmt-num">Bal</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Opening Balance</strong></td>
                <td class="stmt-num">—</td>
                <td class="stmt-num">—</td>
                <td class="stmt-num"><strong>${st.opening < 0 ? '-' : ''}${fmtRs(st.opening)}</strong></td>
              </tr>
              ${st.rows.length ? st.rows.map(r => `
                <tr>
                  <td>
                    <div>${fmtDate(r.ymd)} • ${esc(r.title)}${r.isPay && isOwner ? `<button type="button" class="stmt-del" data-del-pay="${esc(r.id)}" title="Delete">✕</button>` : ''}</div>
                    ${r.note ? `<div style="font-size:10px;color:#64748b;">${esc(r.note)}</div>` : ''}
                  </td>
                  <td class="stmt-num">${r.dr ? fmtRs(r.dr) : '—'}</td>
                  <td class="stmt-num" style="color:#047857;">${r.cr ? fmtRs(r.cr) : '—'}</td>
                  <td class="stmt-num">${r.bal < 0 ? '-' : ''}${fmtRs(r.bal)}</td>
                </tr>`).join('') : `
                <tr><td colspan="4" style="text-align:center;color:#64748b;padding:16px 4px;">No transactions in this period</td></tr>`}
            </tbody>
          </table>
          <button type="button" class="stmt-share" id="st-share-btn">Share Statement on WhatsApp</button>
        </div>
      </div>
    `);

    document.getElementById('pd-back-btn').onclick = () => { activePartyId = null; AppActions.closeScreen(); };
    document.getElementById('pd-edit-btn').onclick = () => openPartyForm(party);
    document.getElementById('pd-pay-btn').onclick = () => openPaymentModal(party);

    document.getElementById('st-from').onchange = (e) => { stmtFrom = e.target.value || monthStartLocal(); stmtAll = false; openPartyDetail(partyId); };
    document.getElementById('st-to').onchange = (e) => { stmtTo = e.target.value || todayLocal(); stmtAll = false; openPartyDetail(partyId); };
    document.getElementById('st-all-btn').onclick = () => { stmtAll = !stmtAll; openPartyDetail(partyId); };

    document.querySelectorAll('[data-del-pay]').forEach(btn => {
      btn.onclick = async () => {
        if (!AppDB.requireOnline()) return;
        if (!confirm('Delete this payment entry?')) return;
        try {
          await AppDB.collections.txns.doc(btn.dataset.delPay).delete();
          showToast('Payment deleted');
        } catch {
          showToast('Failed to delete payment');
        }
      };
    });

    document.getElementById('st-share-btn').onclick = () => {
      const rangeText = stmtAll ? 'All Time' : `${fmtDate(stmtFrom)} to ${fmtDate(stmtTo)}`;
      const msg = [
        `*Professional Laundrywala — Statement*`,
        `Customer: ${party.name}`,
        `Period: ${rangeText}`,
        ``,
        `Opening Balance: ${st.opening < 0 ? '-' : ''}${fmtRs(st.opening)}`,
        `Total Billed: ${fmtRs(st.totalDr)}`,
        `Total Paid: ${fmtRs(st.totalCr)}`,
        `*Closing Balance: ${st.closing < 0 ? '-' : ''}${fmtRs(st.closing)}*`,
        ``,
        `Thank you for your business!`
      ].join('\n');
      window.open(`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    };
  }

  function refreshUI() {
    renderParties();
    if (activePartyId && !document.getElementById('party-form')) {
      const mod = document.getElementById('module-screen');
      if (mod && !mod.classList.contains('hidden')) openPartyDetail(activePartyId);
    }
  }

  AppActions.register('add-new-party', () => openPartyForm(null));
  AppActions.register('add-party', () => openPartyForm(null));
  AppActions.register('open-party', ({ id }) => { if (id) openPartyDetail(id); });
  AppActions.register('party-statement', ({ id }) => { if (id) openPartyDetail(id); });

  mountContainer();

  AppDB.collections.parties.onSnapshot((snap) => {
    window.AppParties = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    refreshUI();
  }, () => showToast('Could not load parties'));

  AppDB.collections.txns.onSnapshot((snap) => {
    window.AppTxns = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    refreshUI();
  }, () => {});
})();