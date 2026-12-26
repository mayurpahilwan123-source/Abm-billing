(function () {
  if (window.__importExportLoaded) return;
  window.__importExportLoaded = true;

  if (!window.AppDB || !AppDB.db || !AppDB.collections) return;

  window.AppParties = window.AppParties || [];
  window.AppTxns = window.AppTxns || [];
  window.AppItems = window.AppItems || [];

  const DEFAULT_DISPATCH_PATH = 'artifacts/plw-dispatch-v1/public/data/customers';
  const PROBE_PATHS = [
    'artifacts/plw-dispatch-v1/public/data/customers',
    'artifacts/plw-dispatch-v1/public/customers',
    'artifacts/plw-dispatch-v1/public/data/parties',
    'artifacts/plw-dispatch-v1/public/data/clients',
    'artifacts/plw-dispatch-v1/public/data/users'
  ];

  const state = {
    metaLoaded: false,
    partiesLoaded: false,
    latestParties: [],
    dispatchLoaded: false,
    dispatchPath: DEFAULT_DISPATCH_PATH,
    autoSync: true,
    pushToDispatch: true,
    pushing: false,
    seenIds: new Set(),
    dispatchDocs: [],
    dispatchError: '',
    lastSyncedAt: '',
    syncing: false,
    probeDone: false,
    unsubDispatch: null,
    activeTab: 'contacts',
    modalOpen: false
  };

  // --- Shared helpers ---
  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function caps(str) {
    return String(str == null ? '' : str).toUpperCase();
  }
  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }
  function fmtRs(n) {
    return '₹ ' + Math.abs(round2(n)).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function todayLocal() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function normPhoneKey(phone) {
    const d = String(phone || '').replace(/\D/g, '');
    if (d.length >= 10) return d.slice(-10);
    return d.length >= 7 ? d : '';
  }
  function cleanPhoneDisplay(phone) {
    const raw = String(phone || '').trim();
    if (!raw) return '';
    const d = raw.replace(/\D/g, '');
    if (d.length === 10) return d;
    if (d.length === 12 && d.startsWith('91')) return d.slice(2);
    if (d.length === 11 && d.startsWith('0')) return d.slice(1);
    return d.length >= 7 ? d : '';
  }
  function normNameKey(name) {
    return caps(name).replace(/\s+/g, ' ').trim();
  }
  function hasAvmPrefix(name) {
    return /^AVM(?:[\s._-]+C)?[\s._-]+\S/i.test(String(name || '').trim());
  }
  function stripAvmPrefix(name) {
    return caps(String(name || '').trim().replace(/^AVM(?:[\s._-]+C)?[\s._-]+/i, '')).replace(/\s+/g, ' ').trim();
  }
  function safeDocIdPart(id) {
    return String(id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 90);
  }
  function parseAmount(val) {
    if (val == null) return 0;
    let s = String(val).trim();
    if (!s) return 0;
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    s = s.replace(/[₹,\s]/g, '').replace(/^rs\.?/i, '').replace(/dr$/i, '').trim();
    if (/cr$/i.test(s)) { neg = true; s = s.replace(/cr$/i, '').trim(); }
    const n = parseFloat(s);
    if (!Number.isFinite(n)) return 0;
    return round2(neg ? -Math.abs(n) : n);
  }
  function parseTokenNum(val) {
    const s = String(val == null ? '' : val).trim();
    if (!/^\d+$/.test(s)) return null;
    const n = parseInt(s, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  function parseFlexibleDate(val) {
    const s = String(val || '').trim();
    if (!s) return todayLocal();
    // YYYY-MM-DD or ISO
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
    // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY (Indian default)
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
    if (m) {
      let dd = parseInt(m[1], 10);
      let mm = parseInt(m[2], 10);
      let yy = parseInt(m[3], 10);
      if (yy < 100) yy += 2000;
      if (mm > 12 && dd <= 12) { const tmp = dd; dd = mm; mm = tmp; }
      if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
        return `${yy}-${pad(mm)}-${pad(dd)}`;
      }
    }
    // DD MMM YYYY (e.g. 05 Dec 2026 / 5-Dec-26)
    const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
    m = s.match(/^(\d{1,2})[\s\-/]+([a-zA-Z]{3,4})[\s\-/,]+(\d{2,4})/);
    if (m) {
      const dd = parseInt(m[1], 10);
      const mon = months[m[2].toLowerCase()];
      let yy = parseInt(m[3], 10);
      if (yy < 100) yy += 2000;
      if (mon && dd >= 1 && dd <= 31) return `${yy}-${pad(mon)}-${pad(dd)}`;
    }
    const parsed = Date.parse(s);
    if (!Number.isNaN(parsed)) {
      const d = new Date(parsed);
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }
    return todayLocal();
  }
  function isOwner() {
    return Boolean(window.AppUser && window.AppUser.role === 'Owner');
  }
  function canImportExport() {
    if (window.AppRoles && typeof AppRoles.can === 'function') return AppRoles.can('importExport');
    return isOwner();
  }
  function arrayUnionFn(arr) {
    if (window.firebase && firebase.firestore && firebase.firestore.FieldValue && firebase.firestore.FieldValue.arrayUnion) {
      return firebase.firestore.FieldValue.arrayUnion.apply(firebase.firestore.FieldValue, arr);
    }
    return null;
  }
  function toast(msg) {
    if (typeof showToast === 'function') showToast(msg);
  }
  function safeExpireAt(total, paid, status) {
    if (status === 'PAID' && Math.abs(round2(total - paid)) <= 0.01 && AppDB.getExpireAt) {
      return AppDB.getExpireAt('PAID');
    }
    return null;
  }
  function isValidCollectionPath(path) {
    const parts = String(path || '').trim().split('/').filter(Boolean);
    return parts.length >= 1 && parts.length % 2 === 1;
  }

  // --- Styles ---
  if (!document.getElementById('ie-module-css')) {
    const st = document.createElement('style');
    st.id = 'ie-module-css';
    st.textContent = `
      .ie-entry-strip {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        margin-bottom: 10px; padding: 9px 12px; border-radius: 12px;
        background: #ffffff; border: 1px solid var(--brand-border, #DCECEF);
        box-shadow: 0 2px 8px rgba(6,44,84,0.04);
      }
      .ie-entry-info { min-width: 0; font-size: 12px; color: var(--brand-navy, #062C54); font-weight: 600; }
      .ie-entry-info small { display: block; font-size: 10.5px; color: #64748b; font-weight: 500; margin-top: 1px; }
      .ie-entry-btn {
        border: 1px solid var(--brand-teal, #0097A7); background: var(--brand-teal-light, #E0F7FA);
        color: var(--brand-navy, #062C54); border-radius: 9px; padding: 6px 11px;
        font-family: inherit; font-size: 11.5px; font-weight: 700; cursor: pointer; white-space: nowrap; flex-shrink: 0;
      }
      .ie-entry-btn:active { transform: scale(0.95); }

      .ie-tabs {
        display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; margin-bottom: 12px;
      }
      .ie-tab {
        height: 36px; border-radius: 10px; border: 1.5px solid var(--brand-border, #DCECEF);
        background: #fff; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 11.5px; font-weight: 700; cursor: pointer;
      }
      .ie-tab.active {
        background: var(--brand-navy, #062C54); border-color: var(--brand-navy, #062C54); color: #fff;
      }
      .ie-card {
        background: #fff; border: 1px solid var(--brand-border, #DCECEF);
        border-radius: 14px; padding: 14px; margin-bottom: 12px;
      }
      .ie-card h4 { margin: 0 0 6px; font-size: 14px; color: var(--brand-navy, #062C54); }
      .ie-muted { font-size: 12px; color: #64748b; line-height: 1.45; margin: 0 0 10px; }
      .ie-status-pill {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; margin-bottom: 10px;
      }
      .ie-status-pill.ok { background: #dcfce7; color: #15803d; }
      .ie-status-pill.warn { background: #fef3c7; color: #b45309; }
      .ie-status-pill.err { background: #ffe4e6; color: #be123c; }
      .ie-input {
        width: 100%; height: 40px; padding: 0 11px; border-radius: 10px;
        border: 1.5px solid var(--brand-border, #DCECEF); background: #fff;
        font-family: inherit; font-size: 12.5px; color: var(--brand-navy, #062C54);
        box-sizing: border-box;
      }
      .ie-btn-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; }
      .ie-btn {
        height: 42px; border-radius: 10px; border: 1.5px solid var(--brand-border, #DCECEF);
        background: #fff; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer;
        display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 0 10px;
      }
      .ie-btn.full { width: 100%; margin-top: 8px; }
      .ie-btn.primary {
        background: var(--brand-teal, #0097A7); border-color: var(--brand-teal, #0097A7); color: #fff;
      }
      .ie-btn.orange {
        background: linear-gradient(135deg, var(--brand-orange, #FF5714) 0%, #E04306 100%);
        border: none; color: #fff;
      }
      .ie-btn.navy {
        background: var(--brand-navy, #062C54); border-color: var(--brand-navy, #062C54); color: #fff;
      }
      .ie-btn:disabled { opacity: 0.58; }
      .ie-kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 10px 0; }
      .ie-kpi { background: var(--brand-bg, #F3F9FA); border-radius: 10px; padding: 8px 6px; text-align: center; }
      .ie-kpi small { display: block; font-size: 10px; color: #64748b; }
      .ie-kpi strong { font-size: 13.5px; color: var(--brand-navy, #062C54); }
      .ie-toggle-row {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 9px 0; border-top: 1px solid #eef4f6; font-size: 12.5px; font-weight: 600; color: var(--brand-navy, #062C54);
      }
      .ie-check-list {
        max-height: 240px; overflow-y: auto; border: 1px solid var(--brand-border, #DCECEF);
        border-radius: 11px; margin-top: 8px; background: #fff;
      }
      .ie-check-row {
        display: grid; grid-template-columns: 24px 1fr auto; gap: 8px; align-items: center;
        padding: 9px 10px; border-bottom: 1px solid #eef4f6; cursor: pointer;
      }
      .ie-check-row:last-child { border-bottom: none; }
      .ie-check-row.dup { opacity: 0.55; background: #f8fafc; }
      .ie-check-name { font-size: 12.5px; font-weight: 700; color: var(--brand-navy, #062C54); }
      .ie-check-sub { font-size: 10.5px; color: #64748b; margin-top: 1px; }
      .ie-tag { font-size: 9px; font-weight: 700; padding: 2px 6px; border-radius: 999px; }
      .ie-tag.new { background: #dcfce7; color: #15803d; }
      .ie-tag.dup { background: #e2e8f0; color: #475569; }
      .ie-tag.due { background: #ffe4e6; color: #be123c; }
      .ie-map-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; margin-top: 8px; }
      .ie-map-item label { display: block; font-size: 10px; color: #64748b; font-weight: 600; margin-bottom: 2px; }
      .ie-map-item select {
        width: 100%; height: 34px; border-radius: 8px; border: 1px solid #cbd5e1;
        font-family: inherit; font-size: 11.5px; background: #fff; color: var(--brand-navy, #062C54);
      }
      .ie-progress {
        margin-top: 8px; font-size: 12px; font-weight: 700; color: var(--brand-teal, #0097A7);
        text-align: center;
      }
      .ie-file-input { display: none; }
      .ie-bk-chips {
        display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; margin-bottom: 8px;
        scrollbar-width: none; -ms-overflow-style: none;
      }
      .ie-bk-chips::-webkit-scrollbar { display: none; }
      .ie-bk-chip {
        border: 1px solid var(--brand-border, #DCECEF); background: #F8FCFD;
        color: var(--brand-navy, #062C54); border-radius: 999px;
        padding: 5px 11px; font-family: inherit; font-size: 11px; font-weight: 700;
        white-space: nowrap; cursor: pointer; flex-shrink: 0;
      }
      .ie-bk-chip.active {
        background: var(--brand-teal, #0097A7); border-color: var(--brand-teal, #0097A7); color: #fff;
      }
      .ie-bk-dates { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
      .ie-bk-dates label { display: block; font-size: 10.5px; font-weight: 600; color: #64748b; margin-bottom: 3px; }
      .ie-bk-meta-pill {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700;
        background: #F3F9FA; border: 1px solid #DCECEF; color: var(--brand-navy, #062C54);
        margin-bottom: 10px;
      }
      .ie-cl-warn {
        padding: 9px 11px; border-radius: 10px; margin-bottom: 10px;
        background: #FFFBEB; border: 1px solid #FCD34D;
        font-size: 11.5px; color: #92400E; line-height: 1.4;
      }
      .ie-cl-safe {
        padding: 9px 11px; border-radius: 10px; margin: 8px 0 10px;
        background: #F0FDF4; border: 1px solid #86EFAC;
        font-size: 11px; color: #166534; line-height: 1.45;
      }
      .ie-cl-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
      .ie-cl-grid label { display: block; font-size: 10.5px; font-weight: 700; color: #475569; margin-bottom: 3px; }
      .ie-cl-grid select {
        width: 100%; height: 36px; border-radius: 9px; border: 1.5px solid var(--brand-border, #DCECEF);
        background: #fff; color: var(--brand-navy, #062C54); font-family: inherit;
        font-size: 12px; font-weight: 600; padding: 0 8px;
      }
      .ie-cl-preview {
        margin-top: 10px; padding: 10px 11px; border-radius: 11px;
        background: #F8FCFD; border: 1.5px solid #99E1EC;
      }
      .ie-cl-stat {
        display: flex; justify-content: space-between; font-size: 12px;
        padding: 4px 0; border-bottom: 1px solid #E6F0F2; color: var(--brand-navy, #062C54);
      }
      .ie-cl-stat:last-child { border-bottom: none; }
      .ie-cl-chk {
        display: flex; align-items: center; gap: 8px; margin-top: 10px;
        font-size: 11.5px; font-weight: 700; color: #BE123C; cursor: pointer;
      }
      .ie-btn.danger {
        background: #BE123C; border-color: #BE123C; color: #fff;
      }
      .ie-menu-card {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 13px 14px; margin-bottom: 10px; cursor: pointer;
        background: #fff; border: 1px solid var(--brand-border, #DCECEF); border-radius: 14px;
      }
      .ie-sheet-icon-btn {
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: flex-start !important;
        gap: 6px !important;
        background: transparent !important;
        border: none !important;
        padding: 6px 2px !important;
        cursor: pointer !important;
        font-family: inherit !important;
        text-align: center !important;
      }
      .ie-sheet-ico-outer {
        padding: 4px;
        border-radius: 16px;
        background: #EEF6F8;
        border: 1px solid #DCECEF;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.14s ease;
      }
      .ie-sheet-icon-btn:active .ie-sheet-ico-outer { transform: scale(0.93); }
      .ie-sheet-ico-inner {
        width: 42px;
        height: 42px;
        border-radius: 12px;
        background: linear-gradient(145deg, #00ACC1 0%, #007E8C 100%);
        color: #fff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-shadow: inset 0 1px 0 rgba(255,255,255,0.22), 0 4px 10px rgba(0,151,167,0.25);
      }
      .ie-sheet-ico-inner svg {
        width: 20px; height: 20px; stroke: #fff; fill: none;
        stroke-width: 2; stroke-linecap: round; stroke-linejoin: round;
      }
      .ie-sheet-ico-lbl {
        font-size: 11.5px; font-weight: 600; color: var(--brand-navy, #062C54);
        line-height: 1.2; text-align: center;
      }
      .ie-today-strip {
        grid-column: 1 / -1;
        width: 100%;
        box-sizing: border-box;
        margin-top: 12px;
        padding: 10px 13px;
        border-radius: 13px;
        background: #F3F9FA;
        border: 1px solid #DCECEF;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        cursor: pointer;
        user-select: none;
      }
      .ie-today-strip:active { background: #E6F4F6; }
      .ie-today-text strong {
        display: block; font-size: 13px; font-weight: 700; color: var(--brand-navy, #062C54);
      }
      .ie-today-text small {
        display: block; font-size: 11px; color: #64748b; margin-top: 1px;
      }
      .ie-switch {
        position: relative;
        width: 46px;
        height: 26px;
        border-radius: 999px;
        background: #CBD5E1;
        flex-shrink: 0;
        transition: background 0.18s ease;
      }
      .ie-switch::after {
        content: '';
        position: absolute;
        top: 3px;
        left: 3px;
        width: 20px;
        height: 20px;
        border-radius: 50%;
        background: #ffffff;
        box-shadow: 0 2px 5px rgba(6,44,84,0.22);
        transition: transform 0.18s ease;
      }
      .ie-switch.is-on {
        background: var(--brand-teal, #0097A7);
      }
      .ie-switch.is-on::after {
        transform: translateX(20px);
      }
      @keyframes ie-spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      #tab-home .role-strip {
        position: relative !important;
        justify-content: center !important;
        text-align: center !important;
        padding-left: 38px !important;
        padding-right: 38px !important;
      }
      .ie-home-sync-btn {
        position: absolute;
        right: 8px;
        top: 50%;
        transform: translateY(-50%);
        margin-left: 0;
        width: 28px;
        height: 28px;
        padding: 0;
        border-radius: 8px;
        border: 1px solid var(--brand-border, #DCECEF);
        background: #ffffff;
        color: var(--brand-teal, #0097A7);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        flex-shrink: 0;
        box-shadow: 0 1px 4px rgba(6,44,84,0.06);
        transition: transform 0.12s ease, background 0.14s ease;
      }
      .ie-home-sync-btn:active { transform: translateY(-50%) scale(0.9); background: #E0F7FA; }
      .ie-home-sync-btn svg {
        width: 15px;
        height: 15px;
        stroke: currentColor;
        fill: none;
        stroke-width: 2.2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .ie-home-sync-btn.is-spinning svg {
        animation: ie-spin 0.85s linear infinite;
      }
    `;
    document.head.appendChild(st);
  }

  // --- Dispatch Customer Mapping ---
  function extractDispatchCustomer(docId, data) {
    if (!data || typeof data !== 'object') return null;
    const rawName = data.name || data.customerName || data.partyName || data.customer || data.fullName || '';
    const name = caps(String(rawName).trim());
    const phone = cleanPhoneDisplay(data.phone || data.mobile || data.phoneNo || data.contact || data.mobileNo || '');
    const flat = String(data.flat || data.flatNo || data.wing || data.flatWing || '').trim();
    const society = String(data.society || data.societyAddress || data.building || data.area || '').trim();
    let address = [flat, society].filter(Boolean).join(', ');
    if (!address) address = String(data.address || '').trim();
    address = caps(address);
    const notes = caps(String(data.notes || data.note || '').trim());
    if (!name && !phone) return null;
    return {
      dispatchId: String(docId),
      name: name || ('CUSTOMER ' + phone.slice(-4)),
      phone,
      address,
      notes
    };
  }

  function findMatchingParty(cand, existingList) {
    const dspId = cand.dispatchId;
    if (dspId) {
      const byDsp = existingList.find(p => p.dispatchId === dspId || p.id === 'dsp_' + safeDocIdPart(dspId));
      if (byDsp) return { match: byDsp, reason: 'DISPATCH_ID' };
    }
    const pKey = normPhoneKey(cand.phone);
    if (pKey) {
      const byPhone = existingList.find(p => normPhoneKey(p.phone) === pKey);
      if (byPhone) return { match: byPhone, reason: 'PHONE' };
    }
    const nKey = normNameKey(cand.name);
    if (nKey) {
      const aKey = normNameKey(cand.address);
      const byName = existingList.find(p => {
        if (normNameKey(p.name) !== nKey) return false;
        const epKey = normPhoneKey(p.phone);
        if (!pKey || !epKey) return true;
        return pKey === epKey && (!aKey || !p.address || normNameKey(p.address) === aKey);
      });
      if (byName) return { match: byName, reason: 'NAME' };
    }
    return null;
  }

  async function saveDispatchMeta(patch) {
    try {
      await AppDB.collections.meta.doc('dispatch_sync').set(
        { ...patch, updatedAt: AppDB.serverTimestamp() },
        { merge: true }
      );
    } catch {}
  }

  function countPendingDispatch(includeSeen = false) {
    let newCount = 0;
    let linkedCount = 0;
    let skippedCount = 0;
    state.dispatchDocs.forEach(c => {
      if (!includeSeen && state.seenIds.has(c.dispatchId)) {
        skippedCount++;
        return;
      }
      const m = findMatchingParty(c, state.partiesLoaded ? state.latestParties : window.AppParties);
      if (m) linkedCount++;
      else newCount++;
    });
    return { newCount, linkedCount, skippedCount };
  }

  async function syncDispatchNow(options = {}) {
    const manual = Boolean(options.manual);
    const forceReset = Boolean(options.forceReset);

    if (!navigator.onLine) {
      if (manual) toast('Offline — connect to internet first');
      return { added: 0, linked: 0 };
    }
    if (state.syncing || !state.partiesLoaded || !state.metaLoaded || !state.dispatchLoaded) {
      return { added: 0, linked: 0 };
    }
    if (!state.dispatchDocs.length) {
      if (manual) toast('No customers found at this Dispatch path');
      return { added: 0, linked: 0 };
    }

    const workingParties = (state.partiesLoaded ? state.latestParties : window.AppParties).slice();
    const toCreate = [];
    const toBackfill = [];
    const newlySeen = [];

    for (const c of state.dispatchDocs) {
      if (!forceReset && state.seenIds.has(c.dispatchId)) continue;
      const hit = findMatchingParty(c, workingParties);
      if (hit) {
        newlySeen.push(c.dispatchId);
        const ex = hit.match;
        const patch = {};
        if (!ex.dispatchId) patch.dispatchId = c.dispatchId;
        if (!ex.phone && c.phone) patch.phone = c.phone;
        if (!ex.address && c.address) patch.address = c.address;
        if (Object.keys(patch).length > 0) {
          toBackfill.push({ id: ex.id, patch });
        }
      } else {
        const docId = 'dsp_' + safeDocIdPart(c.dispatchId);
        const data = {
          name: c.name,
          phone: c.phone,
          address: c.address,
          openingBalance: 0,
          notes: c.notes,
          source: 'DISPATCH',
          dispatchId: c.dispatchId,
          createdAt: AppDB.serverTimestamp(),
          updatedAt: AppDB.serverTimestamp()
        };
        toCreate.push({ docId, dispatchId: c.dispatchId, data });
        workingParties.push({ id: docId, ...data });
        newlySeen.push(c.dispatchId);
      }
    }

    if (!toCreate.length && !toBackfill.length && !newlySeen.length) {
      if (manual) toast('Already synced with Dispatch');
      return { added: 0, linked: 0 };
    }

    // For Staff automatic sync, only perform small incremental transaction writes
    const curRole = window.AppUser && window.AppUser.role;
    if (!manual && !curRole) {
      return { added: 0, linked: 0 };
    }
    if (!manual && curRole !== 'Owner' && toCreate.length > 15) {
      return { added: 0, linked: 0 };
    }

    state.syncing = true;
    try {
      let added = 0;
      // Small incremental set: use transaction so concurrent devices never overwrite edits
      if (toCreate.length > 0 && toCreate.length <= 15 && toBackfill.length <= 10) {
        for (const item of toCreate) {
          const ref = AppDB.collections.parties.doc(item.docId);
          const created = await AppDB.db.runTransaction(async (tx) => {
            const snap = await tx.get(ref);
            if (!snap.exists) {
              tx.set(ref, item.data);
              return true;
            }
            return false;
          });
          if (created) added++;
        }
        for (const bf of toBackfill) {
          await AppDB.collections.parties.doc(bf.id).set(
            { ...bf.patch, updatedAt: AppDB.serverTimestamp() },
            { merge: true }
          );
        }
      } else {
        // Bulk initial sync (chunked Firestore batches of 350 ops max)
        const ops = [];
        toCreate.forEach(item => ops.push({ type: 'set', ref: AppDB.collections.parties.doc(item.docId), data: item.data, merge: false }));
        toBackfill.forEach(bf => ops.push({ type: 'set', ref: AppDB.collections.parties.doc(bf.id), data: { ...bf.patch, updatedAt: AppDB.serverTimestamp() }, merge: true }));
        for (let i = 0; i < ops.length; i += 350) {
          const batch = AppDB.db.batch();
          ops.slice(i, i + 350).forEach(op => {
            if (op.merge) batch.set(op.ref, op.data, { merge: true });
            else batch.set(op.ref, op.data);
          });
          await batch.commit();
        }
        added = toCreate.length;
      }

      // Persist seenIds so deleted Dispatch customers are NOT resurrected by auto-sync
      newlySeen.forEach(id => state.seenIds.add(id));
      const syncStamp = new Date().toISOString();
      state.lastSyncedAt = syncStamp;
      const metaPatch = {
        collectionPath: state.dispatchPath,
        lastSyncedAt: syncStamp
      };
      if (forceReset) {
        metaPatch.seenIds = Array.from(state.seenIds);
      } else if (newlySeen.length) {
        const union = arrayUnionFn(newlySeen.slice(0, 500));
        if (union && newlySeen.length <= 500) metaPatch.seenIds = union;
        else metaPatch.seenIds = Array.from(state.seenIds);
      }
      await saveDispatchMeta(metaPatch);

      if (added > 0) toast(`Synced ${added} customer${added === 1 ? '' : 's'} from Dispatch`);
      else if (manual) toast(toBackfill.length ? `Linked ${toBackfill.length} existing customer(s)` : 'Already up to date');

      updateEntryBadges();
      if (state.modalOpen && state.activeTab === 'dispatch') renderActiveTab();
      return { added, linked: toBackfill.length };
    } catch (err) {
      if (manual) toast('Dispatch sync failed — check rules/path');
      return { added: 0, linked: 0 };
    } finally {
      state.syncing = false;
    }
  }

  function splitAddressForDispatch(address) {
    const raw = caps(String(address || '').trim());
    if (!raw) return { flat: '', society: '' };
    const idx = raw.indexOf(',');
    if (idx !== -1) {
      return {
        flat: raw.slice(0, idx).trim(),
        society: raw.slice(idx + 1).trim()
      };
    }
    // Single token: put in society so Rider Google Maps routing still gets the address
    return { flat: '', society: raw };
  }

  function countPendingPushToDispatch() {
    if (!state.partiesLoaded || !state.dispatchLoaded) return 0;
    const parties = state.latestParties || window.AppParties || [];
    let cnt = 0;
    parties.forEach(p => {
      if (!p || !p.id) return;
      if (p.dispatchId || String(p.id).startsWith('dsp_')) return;
      const pKey = normPhoneKey(p.phone);
      const nKey = normNameKey(p.name);
      const existsInDispatch = state.dispatchDocs.some(d =>
        d.dispatchId === ('bil_' + safeDocIdPart(p.id)) ||
        (pKey && normPhoneKey(d.phone) === pKey) ||
        (nKey && normNameKey(d.name) === nKey)
      );
      if (!existsInDispatch) cnt++;
    });
    return cnt;
  }

  async function pushBillingPartiesToDispatch(options = {}) {
    const manual = Boolean(options.manual);
    if (!navigator.onLine) {
      if (manual) toast('Offline — connect to internet first');
      return 0;
    }
    if (state.pushing || !state.partiesLoaded || !state.metaLoaded || !state.dispatchLoaded) return 0;
    if (!isValidCollectionPath(state.dispatchPath)) return 0;
    const curRole = window.AppUser && window.AppUser.role;
    if (!manual && !curRole) return 0;

    const parties = (state.latestParties || window.AppParties || []).slice();
    const toPush = [];
    const toLinkOnly = [];
    const newSeen = [];

    for (const p of parties) {
      if (!p || !p.id) continue;
      if (p.dispatchId || String(p.id).startsWith('dsp_')) continue;

      const pKey = normPhoneKey(p.phone);
      const nKey = normNameKey(p.name);
      const targetDspId = 'bil_' + safeDocIdPart(p.id);

      const matchDsp = state.dispatchDocs.find(d =>
        d.dispatchId === targetDspId ||
        (pKey && normPhoneKey(d.phone) === pKey) ||
        (nKey && normNameKey(d.name) === nKey)
      );

      if (matchDsp) {
        toLinkOnly.push({ partyId: p.id, dispatchId: matchDsp.dispatchId });
        newSeen.push(matchDsp.dispatchId);
      } else {
        const { flat, society } = splitAddressForDispatch(p.address);
        toPush.push({
          partyId: p.id,
          dispatchId: targetDspId,
          dispatchData: {
            name: caps(p.name || ''),
            flat,
            society,
            phone: cleanPhoneDisplay(p.phone || ''),
            notes: caps(p.notes || ''),
            source: 'BILLING',
            billingPartyId: p.id,
            createdAt: AppDB.serverTimestamp(),
            updatedAt: AppDB.serverTimestamp()
          }
        });
        newSeen.push(targetDspId);
      }
    }

    if (!toPush.length && !toLinkOnly.length) {
      if (manual) toast('All billing parties are already in Rider app');
      return 0;
    }

    // Staff auto-push only handles small incremental adds (e.g. when Staff adds a new customer)
    if (!manual && curRole !== 'Owner' && toPush.length > 10) return 0;

    state.pushing = true;
    try {
      const dspCol = AppDB.db.collection(state.dispatchPath);
      const ops = [];
      toPush.forEach(item => {
        ops.push({ ref: dspCol.doc(item.dispatchId), data: item.dispatchData, merge: true });
        ops.push({
          ref: AppDB.collections.parties.doc(item.partyId),
          data: { dispatchId: item.dispatchId, updatedAt: AppDB.serverTimestamp() },
          merge: true
        });
      });
      toLinkOnly.forEach(item => {
        ops.push({
          ref: AppDB.collections.parties.doc(item.partyId),
          data: { dispatchId: item.dispatchId, updatedAt: AppDB.serverTimestamp() },
          merge: true
        });
      });

      for (let i = 0; i < ops.length; i += 350) {
        const batch = AppDB.db.batch();
        ops.slice(i, i + 350).forEach(op => batch.set(op.ref, op.data, { merge: op.merge }));
        await batch.commit();
      }

      if (newSeen.length) {
        newSeen.forEach(id => state.seenIds.add(id));
        const union = arrayUnionFn(newSeen.slice(0, 500));
        const metaPatch = { lastSyncedAt: new Date().toISOString() };
        if (union && newSeen.length <= 500) metaPatch.seenIds = union;
        else metaPatch.seenIds = Array.from(state.seenIds);
        await saveDispatchMeta(metaPatch);
      }

      if (toPush.length > 0) {
        toast(`Pushed ${toPush.length} customer${toPush.length === 1 ? '' : 's'} to Rider app`);
      } else if (manual) {
        toast('Linked existing customers with Rider app');
      }
      if (state.modalOpen && state.activeTab === 'dispatch') renderActiveTab();
      return toPush.length;
    } catch (err) {
      if (manual) toast('Could not push to Rider app — check path/rules');
      return 0;
    } finally {
      state.pushing = false;
    }
  }

  async function probeDispatchPath() {
    if (state.probeDone || !navigator.onLine) return;
    state.probeDone = true;
    for (const p of PROBE_PATHS) {
      if (p === state.dispatchPath) continue;
      if (!isValidCollectionPath(p)) continue;
      try {
        const snap = await AppDB.db.collection(p).limit(1).get();
        if (!snap.empty) {
          const doc = snap.docs[0];
          const parsed = extractDispatchCustomer(doc.id, doc.data());
          if (parsed) {
            state.dispatchPath = p;
            await saveDispatchMeta({ collectionPath: p });
            attachDispatchListener(p);
            return;
          }
        }
      } catch {}
    }
  }

  // On-demand Dispatch fetch (replaces live onSnapshot to save ~3,500+ Firestore reads on every app open)
  async function fetchDispatchDocsOnce(path) {
    const targetPath = path || state.dispatchPath;
    state.dispatchError = '';
    if (!isValidCollectionPath(targetPath)) {
      state.dispatchError = 'Invalid collection path (must have odd segments)';
      state.dispatchLoaded = true;
      state.dispatchDocs = [];
      return [];
    }
    if (!navigator.onLine) return state.dispatchDocs;
    try {
      const snap = await AppDB.db.collection(targetPath).get();
      const list = [];
      snap.docs.forEach(d => {
        const parsed = extractDispatchCustomer(d.id, d.data());
        if (parsed) list.push(parsed);
      });
      state.dispatchDocs = list;
      state.dispatchLoaded = true;
      state.dispatchError = '';
      updateEntryBadges();
      return list;
    } catch (err) {
      state.dispatchLoaded = true;
      state.dispatchError = (err && err.message) ? err.message : 'Could not read Dispatch path';
      return [];
    }
  }

  function attachDispatchListener(path) {
    // No live listener attached on startup — Dispatch is fetched on-demand when user taps Sync.
    if (state.unsubDispatch) {
      try { state.unsubDispatch(); } catch {}
      state.unsubDispatch = null;
    }
    state.dispatchError = '';
    if (!isValidCollectionPath(path)) {
      state.dispatchError = 'Invalid collection path (must have odd segments)';
      state.dispatchLoaded = true;
      state.dispatchDocs = [];
    }
  }

  // --- CSV Parser (handles BOM, quotes, embedded commas/newlines, auto-delimiter) ---
  function detectDelimiter(sampleText) {
    const firstLines = sampleText.split(/\r?\n/).slice(0, 6).join('\n');
    const cComma = (firstLines.match(/,/g) || []).length;
    const cSemi = (firstLines.match(/;/g) || []).length;
    const cTab = (firstLines.match(/\t/g) || []).length;
    if (cTab > cComma && cTab > cSemi) return '\t';
    if (cSemi > cComma && cSemi > cTab) return ';';
    return ',';
  }

  function parseCSV(text) {
    let s = String(text || '');
    if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1);
    const delim = detectDelimiter(s);
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (inQuotes) {
        if (ch === '"') {
          if (s[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === delim) {
          row.push(field.trim());
          field = '';
        } else if (ch === '\r') {
          if (s[i + 1] === '\n') i++;
          row.push(field.trim());
          rows.push(row);
          row = [];
          field = '';
        } else if (ch === '\n') {
          row.push(field.trim());
          rows.push(row);
          row = [];
          field = '';
        } else {
          field += ch;
        }
      }
    }
    if (field.length || row.length) {
      row.push(field.trim());
      rows.push(row);
    }
    return rows.filter(r => r.some(c => String(c).trim() !== ''));
  }

  function csvCell(val) {
    let s = String(val == null ? '' : val);
    // Prevent CSV formula injection while leaving negative numbers alone
    if (/^[=+\-@\t\r]/.test(s) && !/^-\d+(\.\d+)?$/.test(s)) {
      s = "'" + s;
    }
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 250);
  }

  // --- vCard (.vcf) Parser (2.1 / 3.0 / 4.0 + UTF-8 QUOTED-PRINTABLE) ---
  function decodeQuotedPrintableUtf8(str) {
    const joined = String(str || '').replace(/=\r?\n/g, '');
    const bytes = [];
    for (let i = 0; i < joined.length; i++) {
      if (joined[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(joined.slice(i + 1, i + 3))) {
        bytes.push(parseInt(joined.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        bytes.push(joined.charCodeAt(i) & 0xff);
      }
    }
    try {
      return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
    } catch {
      return joined;
    }
  }

  function parseVCF(rawText) {
    // Handle soft line-breaks for quoted-printable and folded RFC lines
    const unfolded = String(rawText || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/=\n(?![A-Z0-9-]+[:;])/g, '')
      .replace(/\n[ \t]/g, '');

    const cards = unfolded.split(/BEGIN:VCARD/i).slice(1);
    const results = [];
    cards.forEach(block => {
      const lines = block.split(/END:VCARD/i)[0].split('\n');
      let fn = '';
      let nName = '';
      const phones = [];
      let address = '';
      let note = '';

      lines.forEach(line => {
        const idx = line.indexOf(':');
        if (idx === -1) return;
        const left = line.slice(0, idx).toUpperCase();
        let val = line.slice(idx + 1).trim();
        if (left.includes('QUOTED-PRINTABLE')) val = decodeQuotedPrintableUtf8(val);

        const prop = left.split(';')[0].replace(/^ITEM\d+\./, '');
        if (prop === 'FN' && val) fn = val;
        else if (prop === 'N' && val) {
          const parts = val.split(';').map(p => p.trim()).filter(Boolean);
          if (parts.length) {
            nName = parts.length >= 2 ? `${parts[1]} ${parts[0]}` : parts[0];
          }
        } else if (prop === 'TEL' && val) {
          const ph = cleanPhoneDisplay(val);
          if (ph) phones.push(ph);
        } else if (prop === 'ADR' && val && !address) {
          const parts = val.split(';').map(p => p.trim()).filter(Boolean);
          if (parts.length) address = parts.join(', ');
        } else if (prop === 'NOTE' && val && !note) {
          note = val.replace(/\\n/g, ' ').replace(/\\,/g, ',');
        }
      });

      const name = caps((fn || nName || '').replace(/\\,/g, ',').trim());
      const phone = phones[0] || '';
      if (name || phone) {
        results.push({
          name: name || ('CONTACT ' + phone.slice(-4)),
          phone,
          address: caps(address.replace(/\\,/g, ',').trim()),
          notes: caps(note.trim()),
          openingBalance: 0
        });
      }
    });
    return results;
  }

  // --- Header Auto-Detection for Vyapar CSV ---
  const VYAPAR_ALIASES = {
    date: ['date', 'invoice date', 'bill date', 'txn date', 'order date', 'transaction date'],
    tokenNo: ['invoice/token no', 'token no', 'token no.', 'token', 'invoice no', 'invoice no.', 'invoice number', 'bill no', 'bill no.', 'ref no', 'ref no.', 'order no', 'receipt no'],
    outlet: ['outlet', 'shop', 'shop / outlet', 'branch', 'store', 'shop name'],
    partyName: ['party name', 'customer name', 'party', 'customer', 'name', 'billing name'],
    phone: ['phone no', 'phone no.', 'phone', 'mobile', 'mobile no', 'mobile no.', 'contact', 'contact no', 'party phone'],
    address: ['address', 'party address', 'billing address', 'shipping address', 'flat', 'society'],
    itemName: ['item name', 'item', 'product', 'service', 'particulars', 'garment', 'item description'],
    category: ['category', 'item category', 'service type', 'group'],
    qty: ['quantity', 'qty', 'count', 'pcs', 'nos'],
    unit: ['unit', 'uom'],
    rate: ['rate', 'price/unit', 'price / unit', 'unit price', 'price', 'sale price'],
    amount: ['item amount', 'amount', 'line total', 'taxable amount'],
    total: ['bill total', 'total amount', 'total', 'invoice amount', 'grand total', 'bill amount', 'txn amount'],
    paid: ['paid', 'received', 'received amount', 'paid amount', 'amount received', 'received/paid', 'paid/received'],
    balance: ['balance due', 'balance', 'due', 'pending', 'pending amount', 'payment status/balance due', 'unpaid amount'],
    status: ['status', 'payment status', 'payment status/balance due'],
    txnType: ['transaction type', 'txn type', 'type', 'voucher type'],
    payMode: ['payment mode', 'payment type', 'mode'],
    note: ['description', 'note', 'notes', 'remarks', 'narration']
  };

  function normalizeHeader(h) {
    return String(h || '').toLowerCase().replace(/[^a-z0-9/ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function findHeaderRowIndex(rows) {
    let bestIdx = 0;
    let bestScore = -1;
    const allTerms = new Set(Object.values(VYAPAR_ALIASES).flat());
    const limit = Math.min(rows.length, 15);
    for (let i = 0; i < limit; i++) {
      let score = 0;
      rows[i].forEach(cell => {
        const nh = normalizeHeader(cell);
        if (!nh) return;
        if (allTerms.has(nh)) score += 3;
        else {
          for (const t of allTerms) {
            if (nh.includes(t) && t.length >= 4) { score += 1; break; }
          }
        }
      });
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function autoMapColumns(headers) {
    const map = {};
    const norms = headers.map(normalizeHeader);
    const used = new Set();

    // Pass 1: exact match
    Object.keys(VYAPAR_ALIASES).forEach(field => {
      const aliases = VYAPAR_ALIASES[field];
      for (const a of aliases) {
        const idx = norms.findIndex((h, i) => h === a && !used.has(i));
        if (idx !== -1) {
          map[field] = idx;
          if (field !== 'status' && field !== 'balance') used.add(idx);
          break;
        }
      }
    });
    // Pass 2: partial contains match for unmapped fields
    Object.keys(VYAPAR_ALIASES).forEach(field => {
      if (map[field] != null) return;
      const aliases = VYAPAR_ALIASES[field];
      for (const a of aliases) {
        if (a.length < 4) continue;
        const idx = norms.findIndex((h, i) => h.includes(a) && !used.has(i));
        if (idx !== -1) {
          map[field] = idx;
          if (field !== 'status' && field !== 'balance') used.add(idx);
          break;
        }
      }
    });

    // If total not found separately, fall back to amount
    if (map.total == null && map.amount != null) map.total = map.amount;
    if (map.amount == null && map.total != null) map.amount = map.total;
    return map;
  }

  function isDuplicateTxn(bill) {
    const tok = caps(bill.tokenNo || '').trim();
    const out = caps(bill.outlet || '').trim();
    const pKey = normNameKey(bill.partyName);
    return window.AppTxns.some(t => {
      if (t.type === 'PAYMENT') return false;
      const tTok = caps(t.tokenNo || '').trim();
      const tOut = caps(t.outlet || '').trim();
      const tP = normNameKey(t.partyName);
      const outMatch = !out || !tOut || out === tOut;
      if (tok && tTok && tok === tTok && outMatch && pKey === tP) return true;
      if (!tok && t.date === bill.date && outMatch && pKey === tP && Math.abs(round2(t.total) - round2(bill.total)) <= 0.01) return true;
      return false;
    });
  }

  // --- Group CSV rows into bills according to mapping ---
  function buildVyaparPreview(dataRows, colMap, unpaidOnly, skipNonSale) {
    const get = (row, field) => (colMap[field] != null && row[colMap[field]] != null) ? String(row[colMap[field]]).trim() : '';
    const defaultOutlet = (window.AppOutlets && typeof window.AppOutlets.getDefault === 'function')
      ? window.AppOutlets.getDefault()
      : 'AVM 1';
    const groups = new Map();
    let skippedTypeRows = 0;
    let skippedCancelledCount = 0;

    dataRows.forEach((row, idx) => {
      const txnType = normalizeHeader(get(row, 'txnType'));
      if (skipNonSale && txnType && !txnType.includes('sale') && !txnType.includes('invoice') && !txnType.includes('credit')) {
        skippedTypeRows++;
        return;
      }
      const statusCell = caps(get(row, 'status'));
      if (/CANCEL|VOID/.test(statusCell)) {
        skippedCancelledCount++;
        return;
      }

      const rawParty = get(row, 'partyName');
      const rawPhone = cleanPhoneDisplay(get(row, 'phone'));
      const partyName = caps(rawParty || (rawPhone ? 'CUSTOMER ' + rawPhone.slice(-4) : ''));
      if (!partyName) return;

      const date = parseFlexibleDate(get(row, 'date'));
      const tokenNo = caps(get(row, 'tokenNo'));
      const outlet = caps(get(row, 'outlet')) || defaultOutlet;
      const address = caps(get(row, 'address'));
      const itemName = caps(get(row, 'itemName'));
      const itemCat = caps(get(row, 'category'));
      const qtyRaw = parseAmount(get(row, 'qty'));
      const qty = qtyRaw > 0 ? qtyRaw : 1;
      const rateRaw = parseAmount(get(row, 'rate'));
      const lineAmtRaw = parseAmount(get(row, 'amount'));
      const totalRaw = parseAmount(get(row, 'total'));
      const paidRaw = get(row, 'paid') !== '' ? parseAmount(get(row, 'paid')) : null;
      const balCell = get(row, 'balance');
      const payMode = caps(get(row, 'payMode'));
      const note = caps(get(row, 'note'));

      const key = tokenNo ? `OUT:${outlet}|TOK:${tokenNo}|P:${partyName}` : `ROW:${idx}|D:${date}|P:${partyName}`;
      if (!groups.has(key)) {
        groups.set(key, {
          key, date, tokenNo, outlet, partyName, phone: rawPhone, address, payMode,
          items: [], rowSum: 0, headerTotal: 0, paidVal: null, balVal: null, statusText: '', notes: []
        });
      }
      const g = groups.get(key);
      if (!g.phone && rawPhone) g.phone = rawPhone;
      if (!g.address && address) g.address = address;
      if (!g.payMode && payMode) g.payMode = payMode;
      if (note && !g.notes.includes(note)) g.notes.push(note);
      if (statusCell) g.statusText = statusCell;
      if (totalRaw > g.headerTotal) g.headerTotal = totalRaw;
      if (paidRaw != null && (g.paidVal == null || paidRaw > g.paidVal)) g.paidVal = paidRaw;

      // Balance column may contain text like "UNPAID" or numeric amount
      if (balCell) {
        const numericBal = parseAmount(balCell);
        if (/\d/.test(balCell) && numericBal >= 0) {
          if (g.balVal == null || numericBal > g.balVal) g.balVal = numericBal;
        }
      }

      if (itemName) {
        const amt = lineAmtRaw > 0 ? lineAmtRaw : round2(qty * rateRaw);
        const rate = rateRaw > 0 ? rateRaw : (qty > 0 ? round2(amt / qty) : amt);
        g.items.push({
          itemId: '',
          name: itemName,
          category: itemCat || 'VYAPAR',
          code: '',
          qty: round2(qty),
          rate: round2(rate),
          amount: round2(amt)
        });
        g.rowSum = round2(g.rowSum + amt);
      }
    });

    const bills = [];
    let dupCount = 0;
    let skippedPaidCount = 0;
    let maxTok = 0;
    const maxTokByOutlet = {};
    const newPartiesMap = new Map();
    const existingSnapshot = (state.partiesLoaded ? state.latestParties : window.AppParties).slice();

    groups.forEach(g => {
      // Preserve recorded Bill Total from CSV when present; fall back to item sum only if Bill Total is blank/0
      const total = round2(g.headerTotal > 0.01 ? g.headerTotal : g.rowSum);
      if (total <= 0.01) return;
      const subtotal = round2(g.rowSum > total + 0.01 ? g.rowSum : total);
      const discount = round2(Math.max(0, subtotal - total));

      let paid = 0;
      let balance = total;
      const statusUp = g.statusText || '';
      const isMarkedUnpaid = /UNPAID|DUE|CREDIT|PENDING|NOT PAID|NOT RECEIVED/.test(statusUp) && !/PARTIAL/.test(statusUp);
      const isMarkedPaid = /\bPAID\b|\bRECEIVED\b|\bSETTLED\b/.test(statusUp) && !isMarkedUnpaid && !/PARTIAL/.test(statusUp);

      if (g.balVal != null) {
        balance = Math.max(0, Math.min(total, round2(g.balVal)));
        paid = round2(total - balance);
      } else if (g.paidVal != null) {
        paid = Math.max(0, Math.min(total, round2(g.paidVal)));
        balance = round2(total - paid);
      } else if (isMarkedPaid) {
        paid = total;
        balance = 0;
      } else if (isMarkedUnpaid) {
        paid = 0;
        balance = total;
      } else {
        // Default: treat rows from unpaid export as unpaid when no paid/balance column exists
        paid = 0;
        balance = total;
      }

      const status = paid >= total - 0.01 ? 'PAID' : (paid <= 0.01 ? 'UNPAID' : 'PARTIAL');
      if (unpaidOnly && status === 'PAID') {
        skippedPaidCount++;
        return;
      }

      if (!g.items.length) {
        g.items.push({
          itemId: '',
          name: 'VYAPAR BILL',
          category: 'IMPORTED',
          code: '',
          qty: 1,
          rate: total,
          amount: total
        });
      }

      const billObj = {
        date: g.date,
        tokenNo: g.tokenNo,
        outlet: g.outlet,
        partyName: g.partyName,
        phone: g.phone,
        address: g.address,
        items: g.items,
        subtotal,
        discount,
        total,
        paid,
        balance,
        status,
        paymentMode: paid > 0.01 ? (g.payMode || 'CASH') : 'Unpaid',
        note: g.notes.join(' | ')
      };

      if (isDuplicateTxn(billObj)) {
        dupCount++;
        return;
      }

      const tn = parseTokenNum(g.tokenNo);
      if (tn) {
        if (tn > maxTok) maxTok = tn;
        const oKey = g.outlet || defaultOutlet;
        if (!maxTokByOutlet[oKey] || tn > maxTokByOutlet[oKey]) maxTokByOutlet[oKey] = tn;
      }

      const cand = { dispatchId: '', name: g.partyName, phone: g.phone, address: g.address };
      if (!findMatchingParty(cand, existingSnapshot)) {
        const npKey = normPhoneKey(g.phone) || normNameKey(g.partyName);
        if (!newPartiesMap.has(npKey)) {
          newPartiesMap.set(npKey, { name: g.partyName, phone: g.phone, address: g.address });
          existingSnapshot.push({ id: '__pending_' + npKey, name: g.partyName, phone: g.phone, address: g.address });
        }
      }
      bills.push(billObj);
    });

    // Sort bills strictly token-wise (increasing order) so imports & reports stay in exact token sequence
    bills.sort((a, b) => {
      const ta = parseTokenNum(a.tokenNo);
      const tb = parseTokenNum(b.tokenNo);
      if (ta != null && tb != null && ta !== tb) return ta - tb;
      if (ta != null && tb == null) return -1;
      if (ta == null && tb != null) return 1;
      const da = String(a.date || '');
      const db = String(b.date || '');
      if (da !== db) return da.localeCompare(db);
      return String(a.tokenNo || '').localeCompare(String(b.tokenNo || ''), undefined, { numeric: true });
    });

    const totalUnpaidSum = round2(bills.reduce((s, b) => s + b.balance, 0));
    return {
      bills,
      newPartiesCount: newPartiesMap.size,
      dupCount,
      skippedPaidCount,
      skippedCancelledCount,
      skippedTypeRows,
      maxTok,
      maxTokByOutlet,
      totalUnpaidSum
    };
  }

  // --- Bulk Import Parties Helper ---
  async function bulkAddParties(candidates, sourceTag, progressEl, options = {}) {
    const silent = Boolean(options && options.silent);
    if (!AppDB.requireOnline()) return 0;
    const working = (state.partiesLoaded ? state.latestParties : window.AppParties).slice();
    const toInsert = [];
    candidates.forEach(c => {
      const name = caps(String(c.name || '').trim());
      const phone = cleanPhoneDisplay(c.phone || '');
      const address = caps(String(c.address || '').trim());
      const notes = caps(String(c.notes || '').trim());
      const openingBalance = round2(c.openingBalance || 0);
      if (!name && !phone) return;
      const cand = { dispatchId: '', name: name || ('CUSTOMER ' + phone.slice(-4)), phone, address };
      if (findMatchingParty(cand, working)) return;
      const docData = {
        name: cand.name,
        phone,
        address,
        openingBalance,
        notes,
        source: sourceTag,
        createdAt: AppDB.serverTimestamp(),
        updatedAt: AppDB.serverTimestamp()
      };
      toInsert.push(docData);
      working.push({ id: '__new_' + toInsert.length, ...docData });
    });

    if (!toInsert.length) {
      if (!silent) toast('All selected contacts already exist');
      return 0;
    }

    let done = 0;
    for (let i = 0; i < toInsert.length; i += 350) {
      const chunk = toInsert.slice(i, i + 350);
      const batch = AppDB.db.batch();
      chunk.forEach(d => batch.set(AppDB.collections.parties.doc(), d));
      await batch.commit();
      done += chunk.length;
      if (progressEl) progressEl.textContent = `Imported ${done} / ${toInsert.length}...`;
    }
    toast(`Imported ${done} customer${done === 1 ? '' : 's'}`);
    return done;
  }

  // --- Exports ---
  function exportPartiesCSV() {
    const header = ['Customer Name', 'Phone', 'Address', 'Opening Balance', 'Current Balance', 'Notes'];
    const lines = [header.map(csvCell).join(',')];
    window.AppParties.forEach(p => {
      const bal = window.getPartyBalance ? window.getPartyBalance(p.id) : round2(p.openingBalance || 0);
      lines.push([caps(p.name), p.phone || '', caps(p.address || ''), round2(p.openingBalance || 0), bal, caps(p.notes || '')].map(csvCell).join(','));
    });
    downloadFile(`avm-parties-${todayLocal()}.csv`, lines.join('\r\n'), 'text/csv;charset=utf-8;');
    toast(`Exported ${window.AppParties.length} parties`);
  }

  function exportItemsCSV() {
    const header = ['Item Name', 'Category', 'Sale Price', 'Code'];
    const lines = [header.map(csvCell).join(',')];
    window.AppItems.forEach(it => {
      lines.push([caps(it.name), caps(it.category || ''), round2(it.price || 0), caps(it.code || '')].map(csvCell).join(','));
    });
    downloadFile(`avm-items-${todayLocal()}.csv`, lines.join('\r\n'), 'text/csv;charset=utf-8;');
    toast(`Exported ${window.AppItems.length} items`);
  }

  function exportTxnsCSV() {
    const header = ['Date', 'Token No', 'Type', 'Party Name', 'Phone', 'Items', 'Subtotal', 'Discount', 'Total', 'Paid', 'Balance', 'Status', 'Payment Mode', 'Note'];
    const lines = [header.map(csvCell).join(',')];
    window.AppTxns.forEach(t => {
      const isPay = t.type === 'PAYMENT';
      const itemStr = Array.isArray(t.items)
        ? t.items.map(i => `${caps(i.name)} (${round2(i.qty)}x${round2(i.rate)})`).join(' | ')
        : '';
      lines.push([
        t.date || '',
        caps(t.tokenNo || ''),
        isPay ? 'PAYMENT' : 'SALE',
        caps(t.partyName || ''),
        t.partyPhone || '',
        itemStr,
        isPay ? 0 : round2(t.subtotal || t.total || 0),
        isPay ? 0 : round2(t.discount || 0),
        isPay ? 0 : round2(t.total || 0),
        isPay ? round2(t.amount || 0) : round2(t.paid || 0),
        isPay ? 0 : round2((t.total || 0) - (t.paid || 0)),
        t.status || (isPay ? 'PAID' : 'UNPAID'),
        caps(t.paymentMode || ''),
        caps(t.note || '')
      ].map(csvCell).join(','));
    });
    downloadFile(`avm-transactions-${todayLocal()}.csv`, lines.join('\r\n'), 'text/csv;charset=utf-8;');
    toast(`Exported ${window.AppTxns.length} transactions`);
  }

  function downloadSampleVyaparCSV() {
    const rows = [
      ['Date', 'Invoice/Token No', 'Party Name', 'Phone No', 'Item Name', 'Quantity', 'Unit', 'Rate', 'Amount', 'Payment Status/Balance Due'],
      ['20/12/2026', '1632', 'RAJESH PATIL', '9822000001', 'SHIRT DRYCLEAN', '2', 'PCS', '40', '80', '160'],
      ['20/12/2026', '1632', 'RAJESH PATIL', '9822000001', 'SAREE DRYCLEAN', '1', 'PCS', '80', '80', '160'],
      ['21/12/2026', '1633', 'ANITA KULKARNI', '9822000002', 'WASH & IRON', '3', 'KG', '90', '270', 'UNPAID']
    ];
    downloadFile('vyapar-unpaid-sample.csv', rows.map(r => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8;');
  }

  function downloadSampleItemsCSV() {
    const rows = [
      ['Item Name', 'Sale Price', 'Category', 'Item Code'],
      ['SHIRT DRYCLEAN', '50', 'DRYCLEAN', 'DC01'],
      ['PANT DRYCLEAN', '50', 'DRYCLEAN', 'DC02'],
      ['SAREE DRYCLEAN', '120', 'DRYCLEAN', 'DC03'],
      ['WASH & IRON (PER KG)', '90', 'WASH & IRON', 'WI01'],
      ['STEAM PRESS SHIRT', '20', 'STEAM PRESS', 'SP01']
    ];
    downloadFile('avm-items-sample.csv', rows.map(r => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8;');
  }

  const ITEM_COL_ALIASES = {
    name: ['item name', 'item', 'product', 'service', 'name', 'garment', 'particulars', 'description'],
    price: ['sale price', 'price', 'rate', 'selling price', 'price/unit', 'unit price', 'mrp', 'amount'],
    category: ['category', 'group', 'item category', 'service type', 'type'],
    code: ['item code', 'code', 'sku', 'barcode', 'hsn']
  };

  function autoMapItemColumns(headers) {
    const map = {};
    const norms = headers.map(normalizeHeader);
    const used = new Set();
    Object.keys(ITEM_COL_ALIASES).forEach(field => {
      for (const a of ITEM_COL_ALIASES[field]) {
        const idx = norms.findIndex((h, i) => h === a && !used.has(i));
        if (idx !== -1) { map[field] = idx; used.add(idx); break; }
      }
    });
    Object.keys(ITEM_COL_ALIASES).forEach(field => {
      if (map[field] != null) return;
      for (const a of ITEM_COL_ALIASES[field]) {
        if (a.length < 4) continue;
        const idx = norms.findIndex((h, i) => h.includes(a) && !used.has(i));
        if (idx !== -1) { map[field] = idx; used.add(idx); break; }
      }
    });
    if (map.name == null && headers.length >= 1) map.name = 0;
    if (map.price == null && headers.length >= 2) map.price = 1;
    return map;
  }

  function buildItemsPreview(dataRows, colMap, updateExisting) {
    const get = (row, f) => (colMap[f] != null && row[colMap[f]] != null) ? String(row[colMap[f]]).trim() : '';
    const existingByName = new Map();
    (window.AppItems || []).forEach(it => {
      const k = normNameKey(it.name);
      if (k) existingByName.set(k, it);
    });

    const seenLocal = new Set();
    const toCreate = [];
    const toUpdate = [];
    let skippedDup = 0;

    dataRows.forEach(row => {
      const name = caps(get(row, 'name'));
      if (!name) return;
      const key = normNameKey(name);
      if (seenLocal.has(key)) return;
      seenLocal.add(key);

      const price = Math.max(0, round2(parseAmount(get(row, 'price'))));
      const category = caps(get(row, 'category') || 'DRYCLEAN');
      const code = caps(get(row, 'code'));

      const ex = existingByName.get(key);
      if (ex) {
        if (updateExisting) {
          toUpdate.push({ id: ex.id, name, price, category: category || caps(ex.category || 'DRYCLEAN'), code: code || caps(ex.code || ''), oldPrice: round2(ex.price || 0) });
        } else {
          skippedDup++;
        }
      } else {
        toCreate.push({ name, price, category, code });
      }
    });

    return { toCreate, toUpdate, skippedDup };
  }

  // --- Full Modal UI ---
  let pendingContacts = [];
  let lastRawContacts = [];
  let contactFilterAvmOnly = true;
  let contactStripAvm = true;
  let nativeContactsSyncing = false;
  let nativeAutoSyncedOnce = false;
  let vyaparState = null;
  let itemsCsvState = null;

  function openSyncScreen(startTab = 'contacts') {
    if (!canImportExport()) {
      toast('Owner access only');
      return;
    }
    state.activeTab = (startTab === 'dispatch' ? 'contacts' : startTab);
    state.modalOpen = true;

    AppActions.openScreen(`
      <div class="mod-header">
        <button class="mod-back" id="ie-back-btn">←</button>
        <div class="mod-title">SYNC &amp; BULK IMPORT</div>
      </div>
      <div class="mod-body" style="padding-bottom:44px;">
        <div class="ie-tabs" id="ie-tabs">
          <button type="button" class="ie-tab" data-iet="contacts">Contacts</button>
          <button type="button" class="ie-tab" data-iet="vyapar">Vyapar</button>
          <button type="button" class="ie-tab" data-iet="items">Items</button>
          <button type="button" class="ie-tab" data-iet="backup">Backup</button>
        </div>
        <div id="ie-tab-body"></div>
      </div>
    `);

    document.getElementById('ie-back-btn').onclick = () => {
      state.modalOpen = false;
      AppActions.closeScreen();
    };
    document.getElementById('ie-tabs').onclick = (e) => {
      const b = e.target.closest('.ie-tab');
      if (!b) return;
      state.activeTab = b.dataset.iet;
      renderActiveTab();
    };
    renderActiveTab();
  }

  function renderActiveTab() {
    document.querySelectorAll('#ie-tabs .ie-tab').forEach(b => {
      b.classList.toggle('active', b.dataset.iet === state.activeTab);
    });
    const host = document.getElementById('ie-tab-body');
    if (!host) return;

    if (state.activeTab === 'dispatch') renderDispatchTab(host);
    else if (state.activeTab === 'contacts') renderContactsTab(host);
    else if (state.activeTab === 'vyapar') renderVyaparTab(host);
    else if (state.activeTab === 'items') renderItemsTab(host);
    else renderBackupTab(host);
  }

  function renderDispatchTab(host) {
    const counts = countPendingDispatch(false);
    const connected = state.dispatchLoaded && state.dispatchDocs.length > 0 && !state.dispatchError;
    const pillClass = connected ? 'ok' : (state.dispatchError ? 'err' : 'warn');
    const pillText = connected
      ? `Connected • ${state.dispatchDocs.length} customers found`
      : (state.dispatchError ? 'Connection Error' : (state.dispatchLoaded ? '0 customers at this path' : 'Checking Firestore...'));

    const lastStr = state.lastSyncedAt
      ? new Date(state.lastSyncedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
      : 'Not synced yet';

    host.innerHTML = `
      <div class="ie-card">
        <h4>Two-Way Firebase Sync (Billing ↔ Rider App)</h4>
        <p class="ie-muted">New Dispatch customers pull into Billing (ALL CAPS), and newly added Billing parties push to your Rider app (name, flat, society, phone). Deletes in Billing never delete from Rider app.</p>
        <div class="ie-status-pill ${pillClass}">${esc(pillText)}</div>
        ${state.dispatchError ? `<div class="ie-muted" style="color:#be123c;">${esc(state.dispatchError)}</div>` : ''}
        <div class="ie-kpis">
          <div class="ie-kpi"><small>In Rider App</small><strong>${state.dispatchDocs.length}</strong></div>
          <div class="ie-kpi"><small>To Pull / Push</small><strong>${counts.newCount} / ${countPendingPushToDispatch()}</strong></div>
          <div class="ie-kpi"><small>In Billing</small><strong>${window.AppParties.length}</strong></div>
        </div>
        <div class="ie-muted" style="margin-bottom:6px;">Last sync: <strong>${esc(lastStr)}</strong></div>
        <div class="ie-toggle-row">
          <span>Auto-pull new Rider app customers</span>
          <input type="checkbox" id="ie-auto-chk" ${state.autoSync ? 'checked' : ''} style="width:18px;height:18px;accent-color:#0097A7;" />
        </div>
        <div class="ie-toggle-row">
          <span>Auto-push new Billing parties → Rider app</span>
          <input type="checkbox" id="ie-push-chk" ${state.pushToDispatch ? 'checked' : ''} style="width:18px;height:18px;accent-color:#0097A7;" />
        </div>
        <div class="ie-btn-row">
          <button type="button" class="ie-btn primary" id="ie-sync-now">Sync Both Ways</button>
          <button type="button" class="ie-btn" id="ie-sync-force">Re-sync Missing</button>
        </div>
      </div>

      <div class="ie-card">
        <h4>Dispatch Firestore Path</h4>
        <p class="ie-muted">If it shows 0 customers, open <strong>artifacts → plw-dispatch-v1 → public</strong> in Firebase Console and paste the exact subcollection path below.</p>
        <input type="text" class="ie-input" id="ie-dsp-path" value="${esc(state.dispatchPath)}" placeholder="artifacts/plw-dispatch-v1/public/data/customers" />
        <button type="button" class="ie-btn navy full" id="ie-save-path">Save &amp; Connect Path</button>
      </div>
    `;

    host.querySelector('#ie-auto-chk').onchange = async (e) => {
      state.autoSync = Boolean(e.target.checked);
      await saveDispatchMeta({ autoSync: state.autoSync });
      toast(state.autoSync ? 'Auto-sync enabled' : 'Auto-sync paused');
      if (state.autoSync && state.dispatchDocs.length) syncDispatchNow({ manual: false });
    };

    host.querySelector('#ie-push-chk').onchange = async (e) => {
      state.pushToDispatch = Boolean(e.target.checked);
      await saveDispatchMeta({ pushToDispatch: state.pushToDispatch });
      toast(state.pushToDispatch ? 'Auto-push to Rider app ON' : 'Auto-push paused');
      if (state.pushToDispatch) pushBillingPartiesToDispatch({ manual: false });
    };

    host.querySelector('#ie-sync-now').onclick = async () => {
      const btn = host.querySelector('#ie-sync-now');
      btn.disabled = true; btn.textContent = 'Syncing...';
      await fetchDispatchDocsOnce(state.dispatchPath);
      await syncDispatchNow({ manual: true, forceReset: false });
      await pushBillingPartiesToDispatch({ manual: true });
      btn.disabled = false; btn.textContent = 'Sync Both Ways';
      renderDispatchTab(host);
    };

    host.querySelector('#ie-sync-force').onclick = async () => {
      if (!confirm('Re-check all Dispatch customers and pull back any missing ones (duplicates by phone/name will still be skipped)?')) return;
      const btn = host.querySelector('#ie-sync-force');
      btn.disabled = true; btn.textContent = 'Syncing...';
      await fetchDispatchDocsOnce(state.dispatchPath);
      await syncDispatchNow({ manual: true, forceReset: true });
      btn.disabled = false; btn.textContent = 'Re-sync Missing';
      renderDispatchTab(host);
    };

    host.querySelector('#ie-save-path').onclick = async () => {
      const next = host.querySelector('#ie-dsp-path').value.trim().replace(/^\/+|\/+$/g, '');
      if (!isValidCollectionPath(next)) {
        toast('Enter a valid collection path (odd segments)');
        return;
      }
      state.dispatchPath = next;
      state.probeDone = true;
      state.dispatchLoaded = false;
      await saveDispatchMeta({ collectionPath: next });
      attachDispatchListener(next);
      toast('Connecting to path...');
      renderDispatchTab(host);
    };
  }

  function renderContactsTab(host) {
    const pickerSupported = Boolean(navigator.contacts && typeof navigator.contacts.select === 'function');
    const selectedNew = pendingContacts.filter(c => c.checked && !c.dup).length;

    host.innerHTML = `
      <div class="ie-card">
        <h4>Bulk Import Phone Contacts</h4>
        <p class="ie-muted">Save customers in phonebook as <strong>AVM NAME</strong> (e.g. <code>AVM RAJESH PATIL</code>). The app filters only AVM contacts, removes <strong>"AVM "</strong> automatically, and skips duplicates.</p>
        <div class="ie-toggle-row" style="border-top:none;padding-top:2px;">
          <span>Only import "AVM ..." contacts</span>
          <input type="checkbox" id="ie-ct-avm-only" ${contactFilterAvmOnly ? 'checked' : ''} style="width:18px;height:18px;accent-color:#0097A7;" />
        </div>
        <div class="ie-toggle-row" style="padding-bottom:10px;">
          <span>Remove "AVM " prefix from name</span>
          <input type="checkbox" id="ie-ct-strip-avm" ${contactStripAvm ? 'checked' : ''} style="width:18px;height:18px;accent-color:#0097A7;" />
        </div>
        <button type="button" class="ie-btn orange full" id="ie-pick-contacts" ${pickerSupported ? '' : 'disabled'}>
          ${pickerSupported ? 'Pick Multiple from Phone Contacts' : 'Direct Contact Picker Not Supported Here'}
        </button>
        ${!pickerSupported ? `<div class="ie-muted" style="margin-top:6px;margin-bottom:4px;">Use <strong>Chrome on Android</strong> for direct picking, or upload a <strong>.vcf</strong> file from Google Contacts / Phone app below.</div>` : ''}
        <div class="ie-btn-row">
          <button type="button" class="ie-btn primary" id="ie-vcf-btn">Upload .VCF File</button>
          <button type="button" class="ie-btn" id="ie-pcsv-btn">Upload Parties CSV</button>
        </div>
        <input type="file" id="ie-vcf-input" class="ie-file-input" accept=".vcf,text/vcard,text/x-vcard" />
        <input type="file" id="ie-pcsv-input" class="ie-file-input" accept=".csv,text/csv" />
        <div class="ie-progress" id="ie-ct-progress"></div>
      </div>

      <div class="ie-card">
        <h4>Clean "AVM" / "AVM C" Prefix from Existing Data</h4>
        <p class="ie-muted">Removes leading <strong>AVM</strong> or <strong>AVM C</strong> from all existing customers and bills (e.g. <code>AVM C SHUBHAM MO</code> → <code>SHUBHAM MO</code>).</p>
        <div class="ie-kpis" style="grid-template-columns:1fr 1fr;">
          <div class="ie-kpi"><small>Customers with AVM</small><strong>${(window.AppParties || []).filter(p => hasAvmPrefix(p.name)).length}</strong></div>
          <div class="ie-kpi"><small>Loaded Bills with AVM</small><strong>${(window.AppTxns || []).filter(t => hasAvmPrefix(t.partyName)).length}</strong></div>
        </div>
        <button type="button" class="ie-btn navy full" id="ie-clean-avm-btn">Remove AVM / AVM C Prefix Now</button>
        <div class="ie-progress" id="ie-avm-progress"></div>
      </div>

      ${pendingContacts.length ? `
        <div class="ie-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
            <h4 style="margin:0;">Preview (${pendingContacts.length})</h4>
            <button type="button" class="lb-selall" id="ie-ct-toggleall" style="background:none;border:none;color:#0097A7;font-weight:700;font-size:11.5px;cursor:pointer;">Toggle New</button>
          </div>
          <div class="ie-check-list" id="ie-ct-list">
            ${pendingContacts.map((c, idx) => `
              <div class="ie-check-row ${c.dup ? 'dup' : ''}" data-cidx="${idx}">
                <input type="checkbox" ${c.checked && !c.dup ? 'checked' : ''} ${c.dup ? 'disabled' : ''} style="width:17px;height:17px;accent-color:#0097A7;" />
                <div style="min-width:0;">
                  <div class="ie-check-name">${esc(c.name)}</div>
                  <div class="ie-check-sub">${esc([c.phone, c.address].filter(Boolean).join(' • ') || 'No phone')}</div>
                </div>
                <span class="ie-tag ${c.dup ? 'dup' : 'new'}">${c.dup ? 'EXISTS' : 'NEW'}</span>
              </div>
            `).join('')}
          </div>
          <div class="ie-btn-row">
            <button type="button" class="ie-btn" id="ie-ct-clear">Clear</button>
            <button type="button" class="ie-btn primary" id="ie-ct-import" ${selectedNew ? '' : 'disabled'}>Import ${selectedNew} New</button>
          </div>
        </div>` : ''}
    `;

    function stageContacts(rawList, saveRaw = true) {
      if (saveRaw) lastRawContacts = Array.isArray(rawList) ? rawList.slice() : [];
      const existing = (state.partiesLoaded ? state.latestParties : window.AppParties).slice();
      const seenLocal = new Set();
      pendingContacts = [];
      let skippedNonAvm = 0;
      (rawList || []).forEach(c => {
        const rawName = String(c.name || '').trim();
        if (contactFilterAvmOnly && !hasAvmPrefix(rawName)) {
          skippedNonAvm++;
          return;
        }
        const cleanedName = contactStripAvm && hasAvmPrefix(rawName)
          ? stripAvmPrefix(rawName)
          : caps(rawName);
        const name = caps(cleanedName).trim();
        const phone = cleanPhoneDisplay(c.phone || '');
        const address = caps(String(c.address || '').trim());
        const notes = caps(String(c.notes || '').trim());
        const openingBalance = round2(c.openingBalance || 0);
        if (!name && !phone) return;
        const key = normPhoneKey(phone) || normNameKey(name);
        if (seenLocal.has(key)) return;
        seenLocal.add(key);
        const dup = Boolean(findMatchingParty({ dispatchId: '', name, phone, address }, existing));
        pendingContacts.push({
          name: name || ('CONTACT ' + phone.slice(-4)),
          phone, address, notes, openingBalance,
          dup, checked: !dup
        });
      });
      if (saveRaw && !pendingContacts.length && skippedNonAvm > 0) {
        toast(`No "AVM ..." contacts found (${skippedNonAvm} personal skipped)`);
      }
      renderContactsTab(host);
    }

    host.querySelector('#ie-ct-avm-only').onchange = (e) => {
      contactFilterAvmOnly = Boolean(e.target.checked);
      if (lastRawContacts.length) stageContacts(lastRawContacts, false);
    };
    host.querySelector('#ie-ct-strip-avm').onchange = (e) => {
      contactStripAvm = Boolean(e.target.checked);
      if (lastRawContacts.length) stageContacts(lastRawContacts, false);
    };

    const cleanAvmBtn = host.querySelector('#ie-clean-avm-btn');
    if (cleanAvmBtn) {
      cleanAvmBtn.onclick = async () => {
        if (!AppDB.requireOnline()) return;
        const prog = host.querySelector('#ie-avm-progress');
        cleanAvmBtn.disabled = true;
        cleanAvmBtn.textContent = 'Scanning...';
        try {
          const [pSnap, tSnap] = await Promise.all([
            AppDB.collections.parties.get(),
            AppDB.collections.txns.get()
          ]);
          const ops = [];
          let pCnt = 0;
          let tCnt = 0;
          pSnap.docs.forEach(d => {
            const nm = (d.data() && d.data().name) || '';
            if (hasAvmPrefix(nm)) {
              const cleaned = stripAvmPrefix(nm);
              if (cleaned && cleaned !== caps(nm).trim()) {
                ops.push({ ref: d.ref, data: { name: cleaned, updatedAt: AppDB.serverTimestamp() } });
                pCnt++;
              }
            }
          });
          tSnap.docs.forEach(d => {
            const nm = (d.data() && d.data().partyName) || '';
            if (hasAvmPrefix(nm)) {
              const cleaned = stripAvmPrefix(nm);
              if (cleaned && cleaned !== caps(nm).trim()) {
                ops.push({ ref: d.ref, data: { partyName: cleaned, updatedAt: AppDB.serverTimestamp() } });
                tCnt++;
              }
            }
          });
          if (!ops.length) {
            toast('No AVM / AVM C prefixes found!');
            cleanAvmBtn.disabled = false;
            cleanAvmBtn.textContent = 'Remove AVM / AVM C Prefix Now';
            return;
          }
          if (!confirm(`Remove "AVM" / "AVM C" prefix from ${pCnt} customer(s) and ${tCnt} bill(s)?`)) {
            cleanAvmBtn.disabled = false;
            cleanAvmBtn.textContent = 'Remove AVM / AVM C Prefix Now';
            return;
          }
          let done = 0;
          for (let i = 0; i < ops.length; i += 350) {
            const chunk = ops.slice(i, i + 350);
            const batch = AppDB.db.batch();
            chunk.forEach(op => batch.update(op.ref, op.data));
            await batch.commit();
            done += chunk.length;
            if (prog) prog.textContent = `Cleaned ${done} / ${ops.length}...`;
          }
          toast(`Cleaned ${pCnt} customers & ${tCnt} bills!`);
          renderContactsTab(host);
        } catch {
          toast('Cleanup failed — check connection');
          cleanAvmBtn.disabled = false;
          cleanAvmBtn.textContent = 'Remove AVM / AVM C Prefix Now';
        }
      };
    }

    const pickBtn = host.querySelector('#ie-pick-contacts');
    if (pickBtn && pickerSupported) {
      pickBtn.onclick = async () => {
        try {
          const props = ['name', 'tel'];
          const opts = { multiple: true };
          const selected = await navigator.contacts.select(props, opts);
          if (!selected || !selected.length) return;
          const mapped = selected.map(c => ({
            name: (c.name && c.name[0]) || '',
            phone: (c.tel && c.tel[0]) || '',
            address: ''
          }));
          stageContacts(mapped);
        } catch (err) {
          toast('Contact picking cancelled or blocked');
        }
      };
    }

    host.querySelector('#ie-vcf-btn').onclick = () => host.querySelector('#ie-vcf-input').click();
    host.querySelector('#ie-vcf-input').onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const parsed = parseVCF(ev.target.result);
        if (!parsed.length) { toast('No contacts found in .vcf file'); return; }
        stageContacts(parsed);
      };
      reader.readAsText(file);
    };

    host.querySelector('#ie-pcsv-btn').onclick = () => host.querySelector('#ie-pcsv-input').click();
    host.querySelector('#ie-pcsv-input').onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const rows = parseCSV(ev.target.result);
        if (rows.length < 2) { toast('CSV file has no data rows'); return; }
        const hIdx = findHeaderRowIndex(rows);
        const headers = rows[hIdx];
        const map = autoMapColumns(headers);
        const dataRows = rows.slice(hIdx + 1);
        const list = dataRows.map(r => ({
          name: map.partyName != null ? r[map.partyName] : r[0],
          phone: map.phone != null ? r[map.phone] : (r[1] || ''),
          address: map.address != null ? r[map.address] : '',
          notes: map.note != null ? r[map.note] : '',
          openingBalance: 0
        }));
        stageContacts(list);
      };
      reader.readAsText(file);
    };

    if (pendingContacts.length) {
      host.querySelectorAll('.ie-check-row').forEach(row => {
        row.onclick = (e) => {
          const idx = Number(row.dataset.cidx);
          const item = pendingContacts[idx];
          if (!item || item.dup) return;
          if (e.target.tagName !== 'INPUT') item.checked = !item.checked;
          else item.checked = e.target.checked;
          renderContactsTab(host);
        };
      });
      host.querySelector('#ie-ct-toggleall').onclick = () => {
        const newItems = pendingContacts.filter(c => !c.dup);
        const allOn = newItems.every(c => c.checked);
        newItems.forEach(c => { c.checked = !allOn; });
        renderContactsTab(host);
      };
      host.querySelector('#ie-ct-clear').onclick = () => {
        pendingContacts = [];
        lastRawContacts = [];
        renderContactsTab(host);
      };
      host.querySelector('#ie-ct-import').onclick = async () => {
        const chosen = pendingContacts.filter(c => c.checked && !c.dup);
        if (!chosen.length) return;
        const btn = host.querySelector('#ie-ct-import');
        const prog = host.querySelector('#ie-ct-progress');
        btn.disabled = true; btn.textContent = 'Importing...';
        await bulkAddParties(chosen, 'CONTACT', prog);
        pendingContacts = [];
        lastRawContacts = [];
        renderContactsTab(host);
      };
    }
  }

  function renderVyaparTab(host) {
    let previewHtml = '';
    if (vyaparState) {
      const pv = buildVyaparPreview(vyaparState.dataRows, vyaparState.colMap, vyaparState.unpaidOnly, vyaparState.skipNonSale);
      const colOpts = ['<option value="">— Ignore —</option>']
        .concat(vyaparState.headers.map((h, i) => `<option value="${i}">${esc(h || ('Col ' + (i + 1)))}</option>`));
      const mapSelect = (field, label) => {
        const cur = vyaparState.colMap[field] != null ? String(vyaparState.colMap[field]) : '';
        return `
          <div class="ie-map-item">
            <label>${label}</label>
            <select data-vmap="${field}">
              ${colOpts.map(opt => opt.replace(`value="${cur}"`, `value="${cur}" selected`)).join('')}
            </select>
          </div>`;
      };

      const sampleRows = pv.bills.slice(0, 8);
      previewHtml = `
        <div class="ie-card">
          <h4>Preview: ${esc(vyaparState.fileName)}</h4>
          <div class="ie-kpis">
            <div class="ie-kpi"><small>Bills to Import</small><strong>${pv.bills.length}</strong></div>
            <div class="ie-kpi"><small>New Customers</small><strong>${pv.newPartiesCount}</strong></div>
            <div class="ie-kpi"><small>Total Unpaid</small><strong>${fmtRs(pv.totalUnpaidSum)}</strong></div>
          </div>
          <div class="ie-muted" style="margin-bottom:8px;">
            Duplicates skipped: <strong>${pv.dupCount}</strong> •
            Paid skipped: <strong>${pv.skippedPaidCount}</strong>${pv.skippedCancelledCount ? ` • Cancelled skipped: <strong>${pv.skippedCancelledCount}</strong>` : ''}
            ${pv.maxTok > 0 ? `<br>Highest token captured: <strong>${pv.maxTok}</strong> → next bill auto-starts at <strong>${pv.maxTok + 1}</strong>` : ''}
          </div>
          <div class="ie-toggle-row">
            <span>Only Unpaid / Partial bills (Due &gt; ₹0)</span>
            <input type="checkbox" id="ie-v-unpaid" ${vyaparState.unpaidOnly ? 'checked' : ''} style="width:18px;height:18px;accent-color:#0097A7;" />
          </div>
          <div class="ie-toggle-row">
            <span>Skip Purchase / Expense / Payment rows</span>
            <input type="checkbox" id="ie-v-salefilter" ${vyaparState.skipNonSale ? 'checked' : ''} style="width:18px;height:18px;accent-color:#0097A7;" />
          </div>

          <details style="margin-top:8px;">
            <summary style="font-size:12px;font-weight:700;color:#0097A7;cursor:pointer;">Adjust Column Mapping (if needed)</summary>
            <div class="ie-map-grid">
              ${mapSelect('date', 'Date')}
              ${mapSelect('tokenNo', 'Token / Invoice No')}
              ${mapSelect('outlet', 'Shop / Outlet')}
              ${mapSelect('partyName', 'Party Name')}
              ${mapSelect('phone', 'Phone No')}
              ${mapSelect('itemName', 'Item Name')}
              ${mapSelect('category', 'Category')}
              ${mapSelect('qty', 'Quantity')}
              ${mapSelect('rate', 'Rate')}
              ${mapSelect('amount', 'Line Amount')}
              ${mapSelect('total', 'Bill Total')}
              ${mapSelect('paid', 'Paid / Received')}
              ${mapSelect('balance', 'Balance Due')}
              ${mapSelect('status', 'Payment Status')}
            </div>
          </details>

          ${sampleRows.length ? `
            <div class="ie-check-list" style="margin-top:10px;">
              ${sampleRows.map(b => `
                <div class="ie-check-row" style="grid-template-columns:1fr auto;cursor:default;">
                  <div>
                    <div class="ie-check-name">${esc(b.partyName)} ${b.tokenNo ? `• ${esc(b.tokenNo)}` : ''}${b.outlet ? ` (${esc(b.outlet)})` : ''}</div>
                    <div class="ie-check-sub">${esc(b.date)} • ${b.items.length} item(s) • Total ${fmtRs(b.total)}${b.paid > 0 ? ` • Paid ${fmtRs(b.paid)}` : ''}</div>
                  </div>
                  <span class="ie-tag due">${b.status === 'PAID' ? 'PAID' : 'DUE ' + fmtRs(b.balance)}</span>
                </div>
              `).join('')}
              ${pv.bills.length > 8 ? `<div style="text-align:center;padding:7px;font-size:11px;color:#64748b;">+ ${pv.bills.length - 8} more bills...</div>` : ''}
            </div>` : ''}

          <div class="ie-btn-row" style="margin-top:10px;">
            <button type="button" class="ie-btn" id="ie-v-clear">Clear</button>
            <button type="button" class="ie-btn orange" id="ie-v-import" ${pv.bills.length ? '' : 'disabled'}>Import ${pv.bills.length} Bills</button>
          </div>
          <div class="ie-progress" id="ie-v-progress"></div>
        </div>
      `;
    }

    host.innerHTML = `
      <div class="ie-card">
        <h4>Import Vyapar Unpaid Bills (CSV)</h4>
        <p class="ie-muted">Export Sale Report or Item Details from Vyapar as CSV and upload here. Missing customers are auto-created (with Opening Balance = 0 so dues are never double-counted), unpaid bills stay permanent (<code>expireAt: null</code>), and the highest token number is auto-captured for next bills.</p>
        <button type="button" class="ie-btn orange full" id="ie-v-upload-btn">Upload Vyapar CSV File</button>
        <button type="button" class="ie-btn full" id="ie-v-sample-btn">Download Sample CSV Template</button>
        <input type="file" id="ie-v-file-input" class="ie-file-input" accept=".csv,text/csv,text/plain" />
      </div>
      ${previewHtml}
    `;

    host.querySelector('#ie-v-upload-btn').onclick = () => host.querySelector('#ie-v-file-input').click();
    host.querySelector('#ie-v-sample-btn').onclick = downloadSampleVyaparCSV;

    host.querySelector('#ie-v-file-input').onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const rows = parseCSV(ev.target.result);
        if (rows.length < 2) {
          toast('CSV has no data rows');
          return;
        }
        const hIdx = findHeaderRowIndex(rows);
        const headers = rows[hIdx];
        const colMap = autoMapColumns(headers);
        vyaparState = {
          fileName: file.name,
          headers,
          dataRows: rows.slice(hIdx + 1),
          colMap,
          unpaidOnly: true,
          skipNonSale: true
        };
        renderVyaparTab(host);
      };
      reader.readAsText(file);
    };

    if (vyaparState) {
      host.querySelector('#ie-v-unpaid').onchange = (e) => {
        vyaparState.unpaidOnly = Boolean(e.target.checked);
        renderVyaparTab(host);
      };
      host.querySelector('#ie-v-salefilter').onchange = (e) => {
        vyaparState.skipNonSale = Boolean(e.target.checked);
        renderVyaparTab(host);
      };
      host.querySelectorAll('[data-vmap]').forEach(sel => {
        sel.onchange = () => {
          const f = sel.dataset.vmap;
          vyaparState.colMap[f] = sel.value === '' ? null : Number(sel.value);
          renderVyaparTab(host);
        };
      });
      host.querySelector('#ie-v-clear').onclick = () => {
        vyaparState = null;
        renderVyaparTab(host);
      };
      host.querySelector('#ie-v-import').onclick = async () => {
        if (!AppDB.requireOnline()) return;
        const pv = buildVyaparPreview(vyaparState.dataRows, vyaparState.colMap, vyaparState.unpaidOnly, vyaparState.skipNonSale);
        if (!pv.bills.length) return;
        if (!confirm(`Import ${pv.bills.length} bill(s) (${fmtRs(pv.totalUnpaidSum)} unpaid) and auto-create ${pv.newPartiesCount} new customer(s)?`)) return;

        const btn = host.querySelector('#ie-v-import');
        const prog = host.querySelector('#ie-v-progress');
        btn.disabled = true; btn.textContent = 'Importing...';

        try {
          const workingParties = window.AppParties.slice();
          const ops = [];
          const partyByKey = new Map();

          const baseImportMs = Date.now() - (pv.bills.length * 1000);
          pv.bills.forEach((b, bIdx) => {
            const seqMs = baseImportMs + (bIdx * 1000);
            const seqTs = (window.firebase && firebase.firestore && firebase.firestore.Timestamp && firebase.firestore.Timestamp.fromMillis)
              ? firebase.firestore.Timestamp.fromMillis(seqMs)
              : AppDB.serverTimestamp();
            const pKey = normPhoneKey(b.phone);
            const nKey = normNameKey(b.partyName);
            let existing = findMatchingParty({ dispatchId: '', name: b.partyName, phone: b.phone, address: b.address }, workingParties);
            let partyId;
            if (existing) {
              partyId = existing.match.id;
            } else {
              const cacheKey = pKey || nKey;
              if (partyByKey.has(cacheKey)) {
                partyId = partyByKey.get(cacheKey);
              } else {
                const pRef = AppDB.collections.parties.doc();
                partyId = pRef.id;
                const pData = {
                  name: b.partyName,
                  phone: b.phone,
                  address: b.address,
                  openingBalance: 0,
                  notes: '',
                  source: 'VYAPAR',
                  createdAt: AppDB.serverTimestamp(),
                  updatedAt: AppDB.serverTimestamp()
                };
                ops.push({ ref: pRef, data: pData });
                partyByKey.set(cacheKey, partyId);
                workingParties.push({ id: partyId, ...pData });
              }
            }

            const tRef = AppDB.collections.txns.doc();
            ops.push({
              ref: tRef,
              data: {
                type: 'SALE',
                tokenNo: b.tokenNo,
                outlet: b.outlet || 'AVM 1',
                date: b.date,
                partyId,
                partyName: b.partyName,
                partyPhone: b.phone,
                items: b.items,
                subtotal: b.subtotal,
                discount: b.discount || 0,
                total: b.total,
                paid: b.paid,
                balance: b.balance,
                paymentMode: b.paymentMode,
                status: b.status,
                serviceStatus: b.status === 'PAID' ? 'READY' : 'PROCESSING',
                note: b.note,
                source: 'VYAPAR',
                expireAt: safeExpireAt(b.total, b.paid, b.status),
                createdBy: 'Owner',
                localCreatedMs: seqMs,
                createdAt: seqTs,
                updatedAt: AppDB.serverTimestamp()
              }
            });
          });

          let written = 0;
          for (let i = 0; i < ops.length; i += 350) {
            const chunk = ops.slice(i, i + 350);
            const batch = AppDB.db.batch();
            chunk.forEach(op => batch.set(op.ref, op.data));
            await batch.commit();
            written += chunk.length;
            if (prog) prog.textContent = `Saving ${written} / ${ops.length} records...`;
          }

          // Auto-capture highest numeric token number (both shared & per-outlet) so next POS bill increments +1
          if (pv.maxTok > 0) {
            const cRef = AppDB.collections.meta.doc('counters');
            const outMaxMap = pv.maxTokByOutlet || {};
            await AppDB.db.runTransaction(async (tx) => {
              const doc = await tx.get(cRef);
              const d = doc.exists ? (doc.data() || {}) : {};
              const cur = Number(d.lastBillNo) || 0;
              const curByOut = (d.byOutlet && typeof d.byOutlet === 'object') ? { ...d.byOutlet } : {};
              let changed = false;
              const upd = { updatedAt: AppDB.serverTimestamp() };
              if (pv.maxTok > cur) { upd.lastBillNo = pv.maxTok; changed = true; }
              Object.keys(outMaxMap).forEach(ok => {
                if (outMaxMap[ok] > (Number(curByOut[ok]) || 0)) {
                  curByOut[ok] = outMaxMap[ok];
                  changed = true;
                }
              });
              if (changed) {
                upd.byOutlet = curByOut;
                tx.set(cRef, upd, { merge: true });
              }
            });
            window.AppCounters = window.AppCounters || { lastBillNo: 0, byOutlet: {} };
            window.AppCounters.byOutlet = window.AppCounters.byOutlet || {};
            window.AppCounters.lastBillNo = Math.max(Number(window.AppCounters.lastBillNo) || 0, pv.maxTok);
            Object.keys(outMaxMap).forEach(ok => {
              window.AppCounters.byOutlet[ok] = Math.max(Number(window.AppCounters.byOutlet[ok]) || 0, outMaxMap[ok]);
            });
          }

          toast(`Imported ${pv.bills.length} Vyapar bill(s)${pv.maxTok ? ` • Next token: ${pv.maxTok + 1}` : ''}`);
          vyaparState = null;
          renderVyaparTab(host);
        } catch (err) {
          btn.disabled = false; btn.textContent = `Import ${pv.bills.length} Bills`;
          if (prog) prog.textContent = '';
          toast('Vyapar import failed — check CSV format');
        }
      };
    }
  }

  function renderItemsTab(host) {
    let previewHtml = '';
    if (itemsCsvState) {
      const pv = buildItemsPreview(itemsCsvState.dataRows, itemsCsvState.colMap, itemsCsvState.updateExisting);
      const colOpts = ['<option value="">— Ignore —</option>']
        .concat(itemsCsvState.headers.map((h, i) => `<option value="${i}">${esc(h || ('Col ' + (i + 1)))}</option>`));
      const mapSelect = (field, label) => {
        const cur = itemsCsvState.colMap[field] != null ? String(itemsCsvState.colMap[field]) : '';
        return `
          <div class="ie-map-item">
            <label>${label}</label>
            <select data-imap="${field}">
              ${colOpts.map(opt => opt.replace(`value="${cur}"`, `value="${cur}" selected`)).join('')}
            </select>
          </div>`;
      };

      const totalApply = pv.toCreate.length + pv.toUpdate.length;
      const previewRows = [
        ...pv.toCreate.map(x => ({ ...x, kind: 'NEW' })),
        ...pv.toUpdate.map(x => ({ ...x, kind: 'UPD' }))
      ].slice(0, 12);

      previewHtml = `
        <div class="ie-card">
          <h4>Preview: ${esc(itemsCsvState.fileName)}</h4>
          <div class="ie-kpis">
            <div class="ie-kpi"><small>New Items</small><strong>${pv.toCreate.length}</strong></div>
            <div class="ie-kpi"><small>Price Updates</small><strong>${pv.toUpdate.length}</strong></div>
            <div class="ie-kpi"><small>Skipped</small><strong>${pv.skippedDup}</strong></div>
          </div>
          <div class="ie-toggle-row">
            <span>Update price if item already exists</span>
            <input type="checkbox" id="ie-it-upd" ${itemsCsvState.updateExisting ? 'checked' : ''} style="width:18px;height:18px;accent-color:#0097A7;" />
          </div>
          <details style="margin-top:8px;">
            <summary style="font-size:12px;font-weight:700;color:#0097A7;cursor:pointer;">Adjust Column Mapping</summary>
            <div class="ie-map-grid">
              ${mapSelect('name', 'Item Name *')}
              ${mapSelect('price', 'Sale Price (₹) *')}
              ${mapSelect('category', 'Category')}
              ${mapSelect('code', 'Item Code')}
            </div>
          </details>
          ${previewRows.length ? `
            <div class="ie-check-list" style="margin-top:10px;">
              ${previewRows.map(it => `
                <div class="ie-check-row" style="grid-template-columns:1fr auto;cursor:default;">
                  <div>
                    <div class="ie-check-name">${esc(it.name)}</div>
                    <div class="ie-check-sub">${esc(it.category)}${it.code ? ' • ' + esc(it.code) : ''}${it.kind === 'UPD' ? ` • Was ₹${it.oldPrice}` : ''}</div>
                  </div>
                  <span class="ie-tag ${it.kind === 'NEW' ? 'new' : 'due'}">₹${it.price} ${it.kind === 'UPD' ? '(UPD)' : ''}</span>
                </div>
              `).join('')}
              ${totalApply > 12 ? `<div style="text-align:center;padding:7px;font-size:11px;color:#64748b;">+ ${totalApply - 12} more items...</div>` : ''}
            </div>` : ''}
          <div class="ie-btn-row" style="margin-top:10px;">
            <button type="button" class="ie-btn" id="ie-it-clear">Clear</button>
            <button type="button" class="ie-btn orange" id="ie-it-import" ${totalApply ? '' : 'disabled'}>Import ${totalApply} Items</button>
          </div>
          <div class="ie-progress" id="ie-it-progress"></div>
        </div>`;
    }

    host.innerHTML = `
      <div class="ie-card">
        <h4>Bulk Import Items / Rate List (CSV)</h4>
        <p class="ie-muted">Upload your Vyapar Item List or Excel-exported CSV. All item names, categories &amp; codes are auto-saved in <strong>ALL CAPS</strong>.</p>
        <button type="button" class="ie-btn orange full" id="ie-it-upload-btn">Upload Items CSV File</button>
        <button type="button" class="ie-btn full" id="ie-it-sample-btn">Download Sample Items CSV</button>
        <input type="file" id="ie-it-file-input" class="ie-file-input" accept=".csv,text/csv,text/plain" />
      </div>
      ${previewHtml}
    `;

    host.querySelector('#ie-it-upload-btn').onclick = () => host.querySelector('#ie-it-file-input').click();
    host.querySelector('#ie-it-sample-btn').onclick = downloadSampleItemsCSV;

    host.querySelector('#ie-it-file-input').onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const rows = parseCSV(ev.target.result);
        if (rows.length < 2) { toast('CSV has no data rows'); return; }
        const hIdx = findHeaderRowIndex(rows);
        const headers = rows[hIdx];
        const colMap = autoMapItemColumns(headers);
        itemsCsvState = {
          fileName: file.name,
          headers,
          dataRows: rows.slice(hIdx + 1),
          colMap,
          updateExisting: false
        };
        renderItemsTab(host);
      };
      reader.readAsText(file);
    };

    if (itemsCsvState) {
      host.querySelector('#ie-it-upd').onchange = (e) => {
        itemsCsvState.updateExisting = Boolean(e.target.checked);
        renderItemsTab(host);
      };
      host.querySelectorAll('[data-imap]').forEach(sel => {
        sel.onchange = () => {
          itemsCsvState.colMap[sel.dataset.imap] = sel.value === '' ? null : Number(sel.value);
          renderItemsTab(host);
        };
      });
      host.querySelector('#ie-it-clear').onclick = () => {
        itemsCsvState = null;
        renderItemsTab(host);
      };
      host.querySelector('#ie-it-import').onclick = async () => {
        if (!AppDB.requireOnline()) return;
        const pv = buildItemsPreview(itemsCsvState.dataRows, itemsCsvState.colMap, itemsCsvState.updateExisting);
        const totalApply = pv.toCreate.length + pv.toUpdate.length;
        if (!totalApply) return;
        if (!confirm(`Import ${pv.toCreate.length} new item(s)${pv.toUpdate.length ? ` and update ${pv.toUpdate.length} existing price(s)` : ''}?`)) return;

        const btn = host.querySelector('#ie-it-import');
        const prog = host.querySelector('#ie-it-progress');
        btn.disabled = true; btn.textContent = 'Importing...';

        try {
          const ops = [];
          pv.toCreate.forEach(it => {
            ops.push({
              ref: AppDB.collections.items.doc(),
              merge: false,
              data: {
                name: it.name,
                price: it.price,
                category: it.category,
                code: it.code,
                createdAt: AppDB.serverTimestamp(),
                updatedAt: AppDB.serverTimestamp()
              }
            });
          });
          pv.toUpdate.forEach(it => {
            ops.push({
              ref: AppDB.collections.items.doc(it.id),
              merge: true,
              data: {
                price: it.price,
                category: it.category,
                code: it.code,
                updatedAt: AppDB.serverTimestamp()
              }
            });
          });

          let done = 0;
          for (let i = 0; i < ops.length; i += 350) {
            const chunk = ops.slice(i, i + 350);
            const batch = AppDB.db.batch();
            chunk.forEach(op => {
              if (op.merge) batch.set(op.ref, op.data, { merge: true });
              else batch.set(op.ref, op.data);
            });
            await batch.commit();
            done += chunk.length;
            if (prog) prog.textContent = `Saved ${done} / ${ops.length}...`;
          }

          toast(`Saved ${totalApply} item${totalApply === 1 ? '' : 's'}`);
          itemsCsvState = null;
          renderItemsTab(host);
        } catch {
          btn.disabled = false; btn.textContent = `Import ${totalApply} Items`;
          if (prog) prog.textContent = '';
          toast('Items import failed');
        }
      };
    }
  }

  const LAST_BACKUP_KEY = 'avm_last_backup_at';
  const bkState = {
    preset: '30D', // 7D | 30D | 1Y | CUSTOM | ALL
    from: '',
    to: ''
  };

  function dateToYmdLocal(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function docDateToYmd(val) {
    if (!val) return '';
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
    if (typeof val.toDate === 'function') return dateToYmdLocal(val.toDate());
    if (val instanceof Date) return dateToYmdLocal(val);
    return '';
  }
  function applyBackupPreset(preset) {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
    const today = dateToYmdLocal(now);
    bkState.preset = preset;
    if (preset === '7D') {
      bkState.from = dateToYmdLocal(new Date(y, m, d - 6));
      bkState.to = today;
    } else if (preset === '30D') {
      bkState.from = dateToYmdLocal(new Date(y, m, d - 29));
      bkState.to = today;
    } else if (preset === '1Y') {
      bkState.from = dateToYmdLocal(new Date(y - 1, m, d));
      bkState.to = today;
    } else if (preset === 'ALL') {
      bkState.from = '';
      bkState.to = '';
    } else if (preset === 'CUSTOM') {
      if (!bkState.from) bkState.from = dateToYmdLocal(new Date(y, m, d - 29));
      if (!bkState.to) bkState.to = today;
    }
  }
  applyBackupPreset('30D');

  function serializeForBackup(val) {
    if (val == null) return val;
    if (typeof val === 'object') {
      if (typeof val.toMillis === 'function') {
        return { __fbTs: val.toMillis() };
      }
      if (val instanceof Date) {
        return { __fbTs: val.getTime() };
      }
      if (Array.isArray(val)) return val.map(serializeForBackup);
      const out = {};
      Object.keys(val).forEach(k => { out[k] = serializeForBackup(val[k]); });
      return out;
    }
    return val;
  }

  function deserializeFromBackup(val) {
    if (val == null) return val;
    if (typeof val === 'object') {
      if (Object.prototype.hasOwnProperty.call(val, '__fbTs') && typeof val.__fbTs === 'number') {
        if (window.firebase && firebase.firestore && firebase.firestore.Timestamp && firebase.firestore.Timestamp.fromMillis) {
          return firebase.firestore.Timestamp.fromMillis(val.__fbTs);
        }
        return new Date(val.__fbTs);
      }
      if (Array.isArray(val)) return val.map(deserializeFromBackup);
      const out = {};
      Object.keys(val).forEach(k => { out[k] = deserializeFromBackup(val[k]); });
      return out;
    }
    return val;
  }

  function formatLastBackupLabel() {
    const raw = localStorage.getItem(LAST_BACKUP_KEY) || '';
    if (!raw) return 'Never backed up yet';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return 'Never backed up yet';
    return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  async function downloadJsonBackup(progEl) {
    if (!AppDB.requireOnline()) return;
    if (progEl) progEl.textContent = 'Reading latest cloud data...';

    try {
      const useRange = bkState.preset !== 'ALL' && (bkState.from || bkState.to);
      const fromYmd = bkState.from || '0000-01-01';
      const toYmdStr = bkState.to || '9999-12-31';

      let txnsQuery = AppDB.collections.txns;
      let dcQuery = AppDB.db.collection('billing_dc_lots');
      if (useRange && bkState.from && bkState.to) {
        txnsQuery = txnsQuery.where('date', '>=', fromYmd).where('date', '<=', toYmdStr);
        dcQuery = dcQuery.where('date', '>=', fromYmd).where('date', '<=', toYmdStr);
      } else if (useRange && bkState.from) {
        txnsQuery = txnsQuery.where('date', '>=', fromYmd);
        dcQuery = dcQuery.where('date', '>=', fromYmd);
      } else if (useRange && bkState.to) {
        txnsQuery = txnsQuery.where('date', '<=', toYmdStr);
        dcQuery = dcQuery.where('date', '<=', toYmdStr);
      }

      const useCachedParties = Boolean(AppDB.partiesSync && AppDB.partiesSync.isLoaded() && Array.isArray(window.AppParties));
      const useCachedItems = Boolean(AppDB.itemsSync && AppDB.itemsSync.isLoaded() && Array.isArray(window.AppItems));

      const [txnsSnap, partiesSnap, itemsSnap, dcSnap, metaSnap] = await Promise.all([
        txnsQuery.get(),
        useCachedParties ? Promise.resolve(null) : AppDB.collections.parties.get(),
        useCachedItems ? Promise.resolve(null) : AppDB.collections.items.get(),
        dcQuery.get().catch(() => ({ docs: [] })),
        AppDB.collections.meta.get().catch(() => ({ docs: [] }))
      ]);

      const inRange = (d) => {
        if (!useRange) return true;
        const ymd = docDateToYmd(d.date || d.createdAt);
        if (!ymd) return true;
        return ymd >= fromYmd && ymd <= toYmdStr;
      };

      const txns = [];
      txnsSnap.docs.forEach(doc => {
        const data = doc.data() || {};
        if (inRange(data)) txns.push({ id: doc.id, data: serializeForBackup(data) });
      });

      const dcLots = [];
      dcSnap.docs.forEach(doc => {
        const data = doc.data() || {};
        if (inRange(data)) dcLots.push({ id: doc.id, data: serializeForBackup(data) });
      });

      const parties = useCachedParties
        ? window.AppParties.map(p => ({ id: p.id, data: serializeForBackup(p) }))
        : partiesSnap.docs.map(doc => ({ id: doc.id, data: serializeForBackup(doc.data() || {}) }));
      const items = useCachedItems
        ? window.AppItems.map(it => ({ id: it.id, data: serializeForBackup(it) }))
        : itemsSnap.docs.map(doc => ({ id: doc.id, data: serializeForBackup(doc.data() || {}) }));
      const meta = metaSnap.docs.map(doc => ({ id: doc.id, data: serializeForBackup(doc.data() || {}) }));

      const exportedAt = new Date().toISOString();
      const payload = {
        app: 'AVM_LAUNDRYWALA_BACKUP',
        version: 1,
        exportedAt,
        interval: bkState.preset,
        range: useRange ? { from: fromYmd, to: toYmdStr } : { from: 'ALL', to: 'ALL' },
        counts: {
          txns: txns.length,
          parties: parties.length,
          items: items.length,
          dcLots: dcLots.length,
          meta: meta.length
        },
        collections: { txns, parties, items, dcLots, meta }
      };

      const slug = bkState.preset === 'ALL'
        ? 'AllTime'
        : (bkState.preset === 'CUSTOM' ? `${fromYmd}_to_${toYmdStr}` : bkState.preset);
      const fname = `avm-backup-${slug}-${todayLocal()}.json`;
      downloadFile(fname, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8;');

      try { localStorage.setItem(LAST_BACKUP_KEY, exportedAt); } catch {}
      try {
        await AppDB.collections.meta.doc('backup_info').set(
          { lastBackupAt: exportedAt, lastInterval: bkState.preset, updatedAt: AppDB.serverTimestamp() },
          { merge: true }
        );
      } catch {}

      if (progEl) progEl.textContent = `Backed up ${txns.length} bills, ${parties.length} parties, ${items.length} items, ${dcLots.length} DC lots.`;
      toast(`Backup saved: ${fname}`);
    } catch {
      if (progEl) progEl.textContent = '';
      toast('Backup failed — please check connection');
    }
  }

  async function restoreJsonBackupFile(file, progEl) {
    if (!AppDB.requireOnline()) return;
    if (!file) return;
    if (progEl) progEl.textContent = 'Reading backup file...';

    let parsed;
    try {
      const text = await file.text();
      parsed = JSON.parse(text);
    } catch {
      if (progEl) progEl.textContent = '';
      toast('Invalid JSON backup file');
      return;
    }

    const cols = parsed && parsed.collections;
    if (!cols || typeof cols !== 'object') {
      if (progEl) progEl.textContent = '';
      toast('Unrecognized backup format');
      return;
    }

    const txnsList = Array.isArray(cols.txns) ? cols.txns : [];
    const partiesList = Array.isArray(cols.parties) ? cols.parties : [];
    const itemsList = Array.isArray(cols.items) ? cols.items : [];
    const dcList = Array.isArray(cols.dcLots) ? cols.dcLots : [];
    const metaList = Array.isArray(cols.meta) ? cols.meta : [];

    const totalInFile = txnsList.length + partiesList.length + itemsList.length + dcList.length + metaList.length;
    if (!totalInFile) {
      if (progEl) progEl.textContent = '';
      toast('Backup file has no records');
      return;
    }

    const ok = confirm(
      `Restore from "${file.name}"?\n\n` +
      `Found: ${txnsList.length} bills, ${partiesList.length} parties, ${itemsList.length} items, ${dcList.length} DC lots, ${metaList.length} settings.\n\n` +
      `Existing records with matching IDs will be SKIPPED so nothing is overwritten.`
    );
    if (!ok) {
      if (progEl) progEl.textContent = '';
      return;
    }

    if (progEl) progEl.textContent = 'Checking existing records...';

    try {
      const [txSnap, ptSnap, itSnap, dcSnap, mtSnap] = await Promise.all([
        AppDB.collections.txns.get(),
        AppDB.collections.parties.get(),
        AppDB.collections.items.get(),
        AppDB.db.collection('billing_dc_lots').get().catch(() => ({ docs: [] })),
        AppDB.collections.meta.get().catch(() => ({ docs: [] }))
      ]);

      const existTx = new Set(txSnap.docs.map(d => d.id));
      const existPt = new Set(ptSnap.docs.map(d => d.id));
      const existIt = new Set(itSnap.docs.map(d => d.id));
      const existDc = new Set(dcSnap.docs.map(d => d.id));
      const existMt = new Set(mtSnap.docs.map(d => d.id));

      const ops = [];
      let skipped = 0;

      const queueMissing = (list, existSet, colRef) => {
        list.forEach(entry => {
          if (!entry || !entry.id || !entry.data || typeof entry.data !== 'object') return;
          const docId = String(entry.id);
          if (existSet.has(docId)) {
            skipped++;
            return;
          }
          existSet.add(docId);
          ops.push({ ref: colRef.doc(docId), data: deserializeFromBackup(entry.data) });
        });
      };

      queueMissing(partiesList, existPt, AppDB.collections.parties);
      queueMissing(itemsList, existIt, AppDB.collections.items);
      queueMissing(txnsList, existTx, AppDB.collections.txns);
      queueMissing(dcList, existDc, AppDB.db.collection('billing_dc_lots'));
      queueMissing(metaList, existMt, AppDB.collections.meta);

      if (!ops.length) {
        if (progEl) progEl.textContent = `Nothing to restore — all ${skipped} records already exist.`;
        toast('All backup records already exist');
        return;
      }

      let restored = 0;
      for (let i = 0; i < ops.length; i += 350) {
        const chunk = ops.slice(i, i + 350);
        const batch = AppDB.db.batch();
        chunk.forEach(op => batch.set(op.ref, op.data));
        await batch.commit();
        restored += chunk.length;
        if (progEl) progEl.textContent = `Restoring ${restored} / ${ops.length}...`;
      }

      if (progEl) progEl.textContent = `Restored ${restored} missing record(s) (${skipped} existing skipped).`;
      toast(`Restored ${restored} record(s)`);
    } catch {
      if (progEl) progEl.textContent = '';
      toast('Restore failed — check Firestore permissions');
    }
  }

  const LAST_CLEANUP_KEY = 'avm_last_cleanup_at';
  const clState = {
    paidMonths: 9,
    payMonths: 6,
    partyMonths: 12,
    dcMonths: 6,
    backupConfirmed: false,
    preview: null
  };

  function monthsAgoYmd(months) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setMonth(d.getMonth() - months);
    return dateToYmdLocal(d);
  }

  function isBackupRecentHours(maxHours = 24) {
    const raw = localStorage.getItem(LAST_BACKUP_KEY) || '';
    if (!raw) return false;
    const t = Date.parse(raw);
    if (!Number.isFinite(t)) return false;
    return (Date.now() - t) <= maxHours * 3600 * 1000;
  }

  function getEntryRecPcsSafe(e) {
    if (!e) return 0;
    const tot = Math.max(0, round2(Number(e.pcs || 0)));
    if (typeof e.receivedPcs === 'number' && Number.isFinite(e.receivedPcs)) {
      return Math.max(0, Math.min(tot, round2(e.receivedPcs)));
    }
    return e.checkedBack ? tot : 0;
  }

  function getPayUnlinkedSafe(d) {
    if (!d || d.type !== 'PAYMENT') return 0;
    if (d.unlinkedAmount != null) return round2(d.unlinkedAmount);
    return round2(Number(d.amount || 0) - Number(d.linkedAmount || 0));
  }

  function hasHeavyBillFields(d) {
    return Boolean(
      (Array.isArray(d.items) && d.items.length > 0) ||
      d.note || d.timeStr || d.subtotal != null || d.discount != null ||
      d.serviceStatus || d.readyAt || d.createdBy || d.updatedBy || d.expireAt
    );
  }

  async function scanCleanupCandidates(progEl) {
    if (!AppDB.requireOnline()) return null;
    if (progEl) progEl.textContent = 'Scanning cloud records safely...';
    try {
      const [txSnap, ptSnap, dcSnap] = await Promise.all([
        AppDB.collections.txns.get(),
        AppDB.collections.parties.get(),
        AppDB.db.collection('billing_dc_lots').get().catch(() => ({ docs: [] }))
      ]);

      const txDocs = txSnap.docs.map(doc => ({ id: doc.id, data: doc.data() || {} }));
      const ptDocs = ptSnap.docs.map(doc => ({ id: doc.id, data: doc.data() || {} }));
      const dcDocs = dcSnap.docs.map(doc => ({ id: doc.id, data: doc.data() || {} }));

      const paidCutoff = clState.paidMonths > 0 ? monthsAgoYmd(clState.paidMonths) : '';
      const payCutoff = clState.payMonths > 0 ? monthsAgoYmd(clState.payMonths) : '';
      const partyCutoff = clState.partyMonths > 0 ? monthsAgoYmd(clState.partyMonths) : '';
      const dcCutoff = clState.dcMonths > 0 ? monthsAgoYmd(clState.dcMonths) : '';

      const unpaidBillIds = new Set();
      const partyStats = new Map();
      const getPStat = (pid) => {
        if (!partyStats.has(pid)) {
          partyStats.set(pid, { latestYmd: '', hasUnpaid: false, hasAdvPay: false, deltaBal: 0 });
        }
        return partyStats.get(pid);
      };

      txDocs.forEach(({ id, data }) => {
        const ymd = docDateToYmd(data.date || data.createdAt);
        const pid = data.partyId || '';
        const st = pid ? getPStat(pid) : null;
        if (st && ymd && ymd > st.latestYmd) st.latestYmd = ymd;

        if (data.type === 'PAYMENT') {
          const unl = getPayUnlinkedSafe(data);
          if (st) {
            st.deltaBal = round2(st.deltaBal - unl);
            if (unl > 0.01) st.hasAdvPay = true;
          }
        } else {
          const tot = round2(data.total || 0);
          const pd = round2(data.paid || 0);
          const diff = round2(tot - pd);
          const statusUp = caps(data.status || '');
          const isFullyPaid = statusUp === 'PAID' && Math.abs(diff) <= 0.01;
          if (!isFullyPaid) unpaidBillIds.add(id);
          if (st) {
            st.deltaBal = round2(st.deltaBal + diff);
            if (!isFullyPaid) st.hasUnpaid = true;
          }
        }
      });

      // 1. Paid bills to trim (keep partyId, partyName, date, total, paid, balance, status, outlet, tokenNo)
      const paidToTrim = [];
      if (paidCutoff) {
        txDocs.forEach(({ id, data }) => {
          if (data.type === 'PAYMENT' || data.archived) return;
          const tot = round2(data.total || 0);
          const pd = round2(data.paid || 0);
          const statusUp = caps(data.status || '');
          if (statusUp !== 'PAID' || Math.abs(tot - pd) > 0.01) return;
          const ymd = docDateToYmd(data.date || data.createdAt);
          if (!ymd || ymd >= paidCutoff) return;
          if (!hasHeavyBillFields(data)) return;
          paidToTrim.push({ id, data });
        });
      }

      // 2. Settled payments to delete (skip any advance/unlinked payment OR any linked to unpaid/partial bill)
      const paymentsToDelete = [];
      let skippedAdvPayments = 0;
      if (payCutoff) {
        txDocs.forEach(({ id, data }) => {
          if (data.type !== 'PAYMENT') return;
          const ymd = docDateToYmd(data.date || data.createdAt);
          if (!ymd || ymd >= payCutoff) return;
          const unl = getPayUnlinkedSafe(data);
          if (unl > 0.01) {
            skippedAdvPayments++;
            return;
          }
          const linked = Array.isArray(data.linkedBills) ? data.linkedBills : [];
          if (linked.some(lb => lb && lb.txnId && unpaidBillIds.has(String(lb.txnId)))) {
            skippedAdvPayments++;
            return;
          }
          paymentsToDelete.push(id);
        });
      }

      // 3. Inactive customers to delete (balance ₹0, no unpaid/partial, no advance payment, no activity >= partyMonths)
      const partiesToDelete = [];
      if (partyCutoff) {
        ptDocs.forEach(({ id, data }) => {
          const st = partyStats.get(id) || { latestYmd: '', hasUnpaid: false, hasAdvPay: false, deltaBal: 0 };
          const openBal = round2(data.openingBalance || 0);
          const finalBal = round2(openBal + st.deltaBal);
          if (st.hasUnpaid || st.hasAdvPay || Math.abs(finalBal) > 0.01) return;
          const lastAct = st.latestYmd || docDateToYmd(data.updatedAt || data.createdAt);
          if (!lastAct || lastAct >= partyCutoff) return;
          partiesToDelete.push(id);
        });
      }

      // 4. Fully received DC lots to delete (skip ANY lot with even 1 missing/partial garment)
      const dcLotsToDelete = [];
      let skippedPendingDc = 0;
      if (dcCutoff) {
        dcDocs.forEach(({ id, data }) => {
          const ymd = docDateToYmd(data.date || data.createdAt);
          if (!ymd || ymd >= dcCutoff) return;
          const entries = Array.isArray(data.entries) ? data.entries : [];
          if (!entries.length) {
            skippedPendingDc++;
            return;
          }
          let totalPcs = 0;
          let recPcs = 0;
          entries.forEach(e => {
            totalPcs = round2(totalPcs + Math.max(0, Number((e && e.pcs) || 0)));
            recPcs = round2(recPcs + getEntryRecPcsSafe(e));
          });
          if (totalPcs > 0 && round2(totalPcs - recPcs) <= 0.01) {
            dcLotsToDelete.push(id);
          } else {
            skippedPendingDc++;
          }
        });
      }

      clState.preview = {
        paidCutoff, payCutoff, partyCutoff, dcCutoff,
        paidToTrim, paymentsToDelete, partiesToDelete, dcLotsToDelete,
        skippedAdvPayments, skippedPendingDc,
        totalOps: paidToTrim.length + paymentsToDelete.length + partiesToDelete.length + dcLotsToDelete.length
      };
      if (progEl) progEl.textContent = '';
      return clState.preview;
    } catch {
      if (progEl) progEl.textContent = '';
      toast('Could not scan records — check connection');
      return null;
    }
  }

  async function executeSmartCleanup(progEl) {
    if (!AppDB.requireOnline()) return false;
    const pv = clState.preview;
    if (!pv || !pv.totalOps) return false;

    const ok = confirm(
      `Confirm Smart Cleanup?\n\n` +
      `• Trim items on ${pv.paidToTrim.length} paid bill(s)\n` +
      `• Delete ${pv.paymentsToDelete.length} settled payment receipt(s)\n` +
      `• Delete ${pv.partiesToDelete.length} inactive ₹0 customer(s)\n` +
      `• Delete ${pv.dcLotsToDelete.length} fully received DC lot(s)\n\n` +
      `Unpaid bills, advance payments, missing DC lots, items & token counters are NOT touched.`
    );
    if (!ok) return false;

    const delField = (window.AppDB && AppDB.deleteField)
      ? () => AppDB.deleteField()
      : () => firebase.firestore.FieldValue.delete();
    const ops = [];
    const nowIso = new Date().toISOString();
    const trimmedLocalDocs = [];

    pv.paidToTrim.forEach(({ id, data }) => {
      const tot = round2(data.total || 0);
      ops.push({
        type: 'update',
        ref: AppDB.collections.txns.doc(id),
        data: {
          archived: true,
          archivedAt: nowIso,
          balance: 0,
          paid: tot,
          status: 'PAID',
          items: delField(),
          note: delField(),
          timeStr: delField(),
          subtotal: delField(),
          discount: delField(),
          serviceStatus: delField(),
          readyAt: delField(),
          createdBy: delField(),
          updatedBy: delField(),
          expireAt: delField()
        }
      });
      trimmedLocalDocs.push({
        id,
        type: data.type || 'SALE',
        partyId: data.partyId || '',
        partyName: data.partyName || '',
        partyPhone: data.partyPhone || '',
        date: data.date || '',
        total: tot,
        paid: tot,
        balance: 0,
        status: 'PAID',
        outlet: data.outlet || '',
        tokenNo: data.tokenNo || '',
        archived: true,
        archivedAt: nowIso
      });
    });

    pv.paymentsToDelete.forEach(id => {
      ops.push({ type: 'delete', ref: AppDB.collections.txns.doc(id) });
    });
    pv.partiesToDelete.forEach(id => {
      ops.push({ type: 'delete', ref: AppDB.collections.parties.doc(id) });
    });
    pv.dcLotsToDelete.forEach(id => {
      ops.push({ type: 'delete', ref: AppDB.db.collection('billing_dc_lots').doc(id) });
    });

    try {
      let done = 0;
      for (let i = 0; i < ops.length; i += 350) {
        const chunk = ops.slice(i, i + 350);
        const batch = AppDB.db.batch();
        chunk.forEach(op => {
          if (op.type === 'update') batch.update(op.ref, op.data);
          else batch.delete(op.ref);
        });
        await batch.commit();
        done += chunk.length;
        if (progEl) progEl.textContent = `Cleaning ${done} / ${ops.length}...`;
      }

      if (AppDB.txnsSync && typeof AppDB.txnsSync.applyCleanupLocal === 'function') {
        AppDB.txnsSync.applyCleanupLocal(trimmedLocalDocs, pv.paymentsToDelete);
      }
      if (AppDB.dcLotsSync) {
        pv.dcLotsToDelete.forEach(id => AppDB.dcLotsSync.removeLocal(id));
      }

      try { localStorage.setItem(LAST_CLEANUP_KEY, nowIso); } catch {}
      try {
        await AppDB.collections.meta.doc('backup_info').set(
          {
            lastCleanupAt: nowIso,
            lastCleanupSummary: {
              paidTrimmed: pv.paidToTrim.length,
              paymentsDeleted: pv.paymentsToDelete.length,
              partiesDeleted: pv.partiesToDelete.length,
              dcLotsDeleted: pv.dcLotsToDelete.length
            },
            updatedAt: AppDB.serverTimestamp()
          },
          { merge: true }
        );
      } catch {}

      if (progEl) {
        progEl.textContent = `Done! Trimmed ${pv.paidToTrim.length} bills, removed ${pv.paymentsToDelete.length} payments, ${pv.partiesToDelete.length} inactive parties, ${pv.dcLotsToDelete.length} DC lots.`;
      }
      clState.preview = null;
      clState.backupConfirmed = false;
      toast('Smart Cleanup complete');
      return true;
    } catch {
      if (progEl) progEl.textContent = '';
      toast('Cleanup failed — check Firestore permissions');
      return false;
    }
  }

  function renderBackupTab(host) {
    const showCustomDates = bkState.preset === 'CUSTOM';
    host.innerHTML = `
      <div class="ie-card">
        <h4>Data Backup &amp; Restore (JSON)</h4>
        <p class="ie-muted">Full cloud backup covering bills, parties, items, DC lots &amp; settings. Restoring skips existing IDs so live data is never overwritten.</p>
        <div class="ie-bk-meta-pill">Last backup: <span>${esc(formatLastBackupLabel())}</span></div>
        <div class="ie-bk-chips" id="ie-bk-presets">
          <button type="button" class="ie-bk-chip ${bkState.preset === '7D' ? 'active' : ''}" data-bkp="7D">7 Days</button>
          <button type="button" class="ie-bk-chip ${bkState.preset === '30D' ? 'active' : ''}" data-bkp="30D">30 Days / 1 Month</button>
          <button type="button" class="ie-bk-chip ${bkState.preset === '1Y' ? 'active' : ''}" data-bkp="1Y">1 Year</button>
          <button type="button" class="ie-bk-chip ${bkState.preset === 'CUSTOM' ? 'active' : ''}" data-bkp="CUSTOM">Custom Range</button>
          <button type="button" class="ie-bk-chip ${bkState.preset === 'ALL' ? 'active' : ''}" data-bkp="ALL">All Time</button>
        </div>
        ${showCustomDates ? `
          <div class="ie-bk-dates">
            <div>
              <label for="ie-bk-from">From Date</label>
              <input type="date" id="ie-bk-from" class="ie-input" value="${esc(bkState.from)}" style="height:36px;" />
            </div>
            <div>
              <label for="ie-bk-to">To Date</label>
              <input type="date" id="ie-bk-to" class="ie-input" value="${esc(bkState.to)}" style="height:36px;" />
            </div>
          </div>` : ''}
        <div class="ie-btn-row">
          <button type="button" class="ie-btn orange" id="ie-bk-download">↓ Download JSON</button>
          <button type="button" class="ie-btn navy" id="ie-bk-restore">↑ Restore Backup</button>
        </div>
        <input type="file" id="ie-bk-file" class="ie-file-input" accept=".json,application/json" />
        <div class="ie-progress" id="ie-bk-progress"></div>
      </div>

      <div class="ie-card">
        <h4>Smart Cleanup &amp; Archive</h4>
        <p class="ie-muted">Keep your Firebase Free Plan fast and clean. Download an <strong>All Time JSON Backup</strong> before running cleanup.</p>
        ${!isBackupRecentHours(24) ? `
          <div class="ie-cl-warn">
            <strong>Backup Recommended First:</strong> No backup in the last 24 hours.
            <button type="button" class="ie-btn orange sm" id="ie-cl-backup-all" style="margin-top:6px;height:32px;font-size:11.5px;width:100%;">Download All-Time Backup Now</button>
          </div>` : `<div class="ie-bk-meta-pill" style="background:#DCFCE7;border-color:#86EFAC;color:#15803D;">Recent backup found ✓</div>`}
        <div class="ie-cl-grid">
          <div>
            <label for="ie-cl-paid">Trim Paid Bills Older Than</label>
            <select id="ie-cl-paid">
              <option value="9" ${clState.paidMonths === 9 ? 'selected' : ''}>9 Months (Recommended)</option>
              <option value="6" ${clState.paidMonths === 6 ? 'selected' : ''}>6 Months</option>
              <option value="12" ${clState.paidMonths === 12 ? 'selected' : ''}>12 Months</option>
              <option value="0" ${clState.paidMonths === 0 ? 'selected' : ''}>Don't Trim</option>
            </select>
          </div>
          <div>
            <label for="ie-cl-pay">Delete Settled Payments</label>
            <select id="ie-cl-pay">
              <option value="6" ${clState.payMonths === 6 ? 'selected' : ''}>6 Months (Recommended)</option>
              <option value="9" ${clState.payMonths === 9 ? 'selected' : ''}>9 Months</option>
              <option value="12" ${clState.payMonths === 12 ? 'selected' : ''}>12 Months</option>
              <option value="0" ${clState.payMonths === 0 ? 'selected' : ''}>Don't Delete</option>
            </select>
          </div>
          <div>
            <label for="ie-cl-party">Inactive Customers (₹0)</label>
            <select id="ie-cl-party">
              <option value="12" ${clState.partyMonths === 12 ? 'selected' : ''}>12 Months (1 Year)</option>
              <option value="18" ${clState.partyMonths === 18 ? 'selected' : ''}>18 Months</option>
              <option value="0" ${clState.partyMonths === 0 ? 'selected' : ''}>Don't Delete</option>
            </select>
          </div>
          <div>
            <label for="ie-cl-dc">Received DC Lots</label>
            <select id="ie-cl-dc">
              <option value="6" ${clState.dcMonths === 6 ? 'selected' : ''}>6 Months (Recommended)</option>
              <option value="9" ${clState.dcMonths === 9 ? 'selected' : ''}>9 Months</option>
              <option value="12" ${clState.dcMonths === 12 ? 'selected' : ''}>12 Months</option>
              <option value="0" ${clState.dcMonths === 0 ? 'selected' : ''}>Don't Delete</option>
            </select>
          </div>
        </div>
        <div class="ie-cl-safe">
          <strong>Always Kept Safe:</strong> Unpaid &amp; Partial bills (even 3+ years old) • Advance / unlinked payments • Customers with due/advance balance • DC lots with any missing/partial garment • Items rate list • Token counters.
        </div>
        <button type="button" class="ie-btn primary full" id="ie-cl-scan">Scan &amp; Preview Cleanup</button>
        ${clState.preview ? `
          <div class="ie-cl-preview">
            <div class="ie-cl-stat"><span>Paid bills to trim (items removed, total/name/date kept)</span><strong>${clState.preview.paidToTrim.length}</strong></div>
            <div class="ie-cl-stat"><span>Settled payments to delete (${clState.preview.skippedAdvPayments} advance/linked kept)</span><strong>${clState.preview.paymentsToDelete.length}</strong></div>
            <div class="ie-cl-stat"><span>Inactive ₹0 customers to delete</span><strong>${clState.preview.partiesToDelete.length}</strong></div>
            <div class="ie-cl-stat"><span>Fully received DC lots to delete (${clState.preview.skippedPendingDc} pending kept)</span><strong>${clState.preview.dcLotsToDelete.length}</strong></div>
            ${clState.preview.totalOps > 0 ? `
              <label class="ie-cl-chk">
                <input type="checkbox" id="ie-cl-confirm-chk" ${clState.backupConfirmed ? 'checked' : ''} style="width:17px;height:17px;accent-color:#BE123C;" />
                <span>I downloaded a recent JSON backup</span>
              </label>
              <button type="button" class="ie-btn danger full" id="ie-cl-run" ${clState.backupConfirmed ? '' : 'disabled'}>Run Cleanup Now (${clState.preview.totalOps} ops)</button>
            ` : '<div style="text-align:center;font-size:12px;color:#15803D;font-weight:700;margin-top:8px;">Everything is already clean — nothing to remove!</div>'}
          </div>` : ''}
        <div class="ie-progress" id="ie-cl-progress"></div>
      </div>

      <div class="ie-card">
        <h4>Export Backups (CSV)</h4>
        <p class="ie-muted">Download Excel/Google Sheets compatible backups anytime.</p>
        <button type="button" class="ie-btn primary full" id="ie-exp-parties">Export Parties CSV (${window.AppParties.length})</button>
        <button type="button" class="ie-btn navy full" id="ie-exp-txns">Export Transactions CSV (${window.AppTxns.length})</button>
        <button type="button" class="ie-btn full" id="ie-exp-items">Export Items CSV (${window.AppItems.length})</button>
      </div>
    `;

    const progEl = host.querySelector('#ie-bk-progress');
    host.querySelector('#ie-bk-presets').onclick = (e) => {
      const b = e.target.closest('.ie-bk-chip');
      if (!b) return;
      applyBackupPreset(b.dataset.bkp);
      renderBackupTab(host);
    };
    const fromInp = host.querySelector('#ie-bk-from');
    if (fromInp) fromInp.onchange = (e) => { bkState.from = e.target.value; };
    const toInp = host.querySelector('#ie-bk-to');
    if (toInp) toInp.onchange = (e) => { bkState.to = e.target.value; };

    const dlBtn = host.querySelector('#ie-bk-download');
    dlBtn.onclick = async () => {
      dlBtn.disabled = true;
      await downloadJsonBackup(progEl);
      dlBtn.disabled = false;
      const metaSpan = host.querySelector('.ie-bk-meta-pill span');
      if (metaSpan) metaSpan.textContent = formatLastBackupLabel();
    };

    const resBtn = host.querySelector('#ie-bk-restore');
    const fileInp = host.querySelector('#ie-bk-file');
    resBtn.onclick = () => fileInp.click();
    fileInp.onchange = async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      resBtn.disabled = true;
      await restoreJsonBackupFile(f, progEl);
      resBtn.disabled = false;
    };

    const clProg = host.querySelector('#ie-cl-progress');
    const clBkAll = host.querySelector('#ie-cl-backup-all');
    if (clBkAll) {
      clBkAll.onclick = async () => {
        clBkAll.disabled = true;
        applyBackupPreset('ALL');
        await downloadJsonBackup(clProg);
        renderBackupTab(host);
      };
    }
    const bindClSel = (sel, key) => {
      const el = host.querySelector(sel);
      if (el) {
        el.onchange = (e) => {
          clState[key] = Number(e.target.value) || 0;
          clState.preview = null;
          clState.backupConfirmed = false;
          renderBackupTab(host);
        };
      }
    };
    bindClSel('#ie-cl-paid', 'paidMonths');
    bindClSel('#ie-cl-pay', 'payMonths');
    bindClSel('#ie-cl-party', 'partyMonths');
    bindClSel('#ie-cl-dc', 'dcMonths');

    const scanBtn = host.querySelector('#ie-cl-scan');
    if (scanBtn) {
      scanBtn.onclick = async () => {
        scanBtn.disabled = true;
        scanBtn.textContent = 'Scanning...';
        await scanCleanupCandidates(clProg);
        renderBackupTab(host);
      };
    }
    const confirmChk = host.querySelector('#ie-cl-confirm-chk');
    const runBtn = host.querySelector('#ie-cl-run');
    if (confirmChk && runBtn) {
      confirmChk.onchange = (e) => {
        clState.backupConfirmed = Boolean(e.target.checked);
        runBtn.disabled = !clState.backupConfirmed;
      };
      runBtn.onclick = async () => {
        runBtn.disabled = true;
        runBtn.textContent = 'Cleaning...';
        const ok = await executeSmartCleanup(clProg);
        if (ok) renderBackupTab(host);
        else runBtn.disabled = !clState.backupConfirmed;
      };
    }

    host.querySelector('#ie-exp-parties').onclick = exportPartiesCSV;
    host.querySelector('#ie-exp-txns').onclick = exportTxnsCSV;
    host.querySelector('#ie-exp-items').onclick = exportItemsCSV;
  }

  // --- Owner-only entry buttons injected cleanly across Home, Parties & Menu ---
  function updateEntryBadges() {
    const dspBadge = document.getElementById('ie-dsp-mini-status');
    if (dspBadge) {
      const c = countPendingDispatch(false);
      if (state.dispatchLoaded && state.dispatchDocs.length) {
        dspBadge.textContent = c.newCount > 0
          ? `${c.newCount} new from Dispatch • Contacts & Vyapar`
          : `Dispatch synced (${state.dispatchDocs.length}) • Contacts & Vyapar`;
      } else {
        dspBadge.textContent = 'Dispatch Firebase • Phone Contacts • Vyapar CSV';
      }
    }
  }

  let homeSheetUsesHidden = null;

  function closeHomeMoreSheet(sheet) {
    if (window.AppActions && typeof AppActions.closeSheets === 'function') {
      AppActions.closeSheets();
      return;
    }
    if (!sheet) return;
    const closeBtn = sheet.querySelector('[data-close-sheet], .sheet-close, .modal-close, .close-btn');
    if (closeBtn) {
      closeBtn.click();
      return;
    }
    sheet.classList.remove('open', 'active', 'show');
    if (homeSheetUsesHidden) sheet.classList.add('hidden');
  }

  function syncTodayToggleUI(strip) {
    if (!strip) return;
    const isVis = window.AppTodaySummary ? window.AppTodaySummary.isVisible() : (localStorage.getItem('avm_show_today_strip') === '1');
    const sw = strip.querySelector('.ie-switch');
    if (sw) sw.classList.toggle('is-on', isVis);
    const sub = strip.querySelector('.ie-today-sub');
    if (sub) sub.textContent = isVis ? 'Visible on Home screen' : 'Hidden on Home screen';
  }

  function syncDcBarToggleUI(strip) {
    if (!strip) return;
    const isVis = window.AppDcBarToggle ? window.AppDcBarToggle.isVisible() : (localStorage.getItem('avm_show_dc_bar') === '1');
    const sw = strip.querySelector('.ie-switch');
    if (sw) sw.classList.toggle('is-on', isVis);
    const sub = strip.querySelector('.ie-today-sub');
    if (sub) sub.textContent = isVis ? 'Visible on Home screen' : 'Hidden on Home screen';
  }

  function syncReadyIconToggleUI(strip) {
    if (!strip) return;
    const isVis = window.AppUiPrefs ? Boolean(window.AppUiPrefs.get().showReadyIcon) : false;
    const sw = strip.querySelector('.ie-switch');
    if (sw) sw.classList.toggle('is-on', isVis);
    const sub = strip.querySelector('.ie-today-sub');
    if (sub) sub.textContent = isVis ? 'Visible on Home bill cards' : 'Hidden on Home bill cards';
  }

  function injectIntoShowAllSheet() {
    const sheet = document.getElementById('sheet-home-more');
    if (!sheet || sheet.tagName === 'BUTTON' || sheet.closest('#tab-home')) return;

    if (homeSheetUsesHidden === null) {
      homeSheetUsesHidden = sheet.classList.contains('hidden');
    }

    // Remove any old stacked wrapper if present
    const oldWrap = document.getElementById('ie-sheet-extras');
    if (oldWrap) oldWrap.remove();

    // Locate the existing icon grid inside #sheet-home-more and the inner sheet card/panel
    const existingBtn = Array.from(sheet.querySelectorAll('button')).find((b) => {
      if (b.id && b.id.startsWith('ie-')) return false;
      if (b.matches('[data-close-sheet], .sheet-close, .modal-close, .close-btn')) return false;
      const txt = (b.textContent || '').trim();
      if (!txt || txt === '✕' || txt === '×') return false;
      return true;
    });

    const iconGrid = existingBtn
      ? existingBtn.parentElement
      : (sheet.querySelector('.sheet-grid, .ql-grid, .sheet-body, .sheet-list, .sheet-content') || sheet.firstElementChild || sheet);

    // Walk up from iconGrid to find the inner sheet panel (direct child of #sheet-home-more)
    let sheetPanel = iconGrid;
    while (sheetPanel && sheetPanel.parentElement && sheetPanel.parentElement !== sheet) {
      sheetPanel = sheetPanel.parentElement;
    }
    if (!sheetPanel || sheetPanel === sheet) {
      sheetPanel = sheet.firstElementChild || sheet;
    }

    // 1) Add "Sync & Import" as an icon tile inside the exact same icon grid
    if (!document.getElementById('ie-sheet-sync-btn')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'ie-sheet-sync-btn';
      btn.className = 'ie-sheet-icon-btn role-hide-staff';
      btn.innerHTML = `
        <div class="ie-sheet-ico-outer">
          <div class="ie-sheet-ico-inner">
            <svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          </div>
        </div>
        <span class="ie-sheet-ico-lbl">Sync &amp; Import</span>
      `;
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeHomeMoreSheet(sheet);
        openSyncScreen('dispatch');
      };
      iconGrid.appendChild(btn);
    }

    // 2) Add "Today's Billed / Collected" as a sleek full-width ON/OFF toggle strip below the icons
    let strip = document.getElementById('ie-sheet-today-btn');
    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'ie-sheet-today-btn';
      strip.className = 'ie-today-strip role-hide-staff';
      strip.setAttribute('role', 'switch');
      strip.setAttribute('tabindex', '0');
      strip.innerHTML = `
        <div class="ie-today-text">
          <strong>Today's Billed / Collected</strong>
          <small class="ie-today-sub">Hidden on Home screen</small>
        </div>
        <div class="ie-switch" aria-hidden="true"></div>
      `;
      strip.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        let nowVis;
        if (window.AppTodaySummary && typeof window.AppTodaySummary.toggle === 'function') {
          nowVis = window.AppTodaySummary.toggle();
        } else {
          nowVis = localStorage.getItem('avm_show_today_strip') !== '1';
          localStorage.setItem('avm_show_today_strip', nowVis ? '1' : '0');
          const sumEl = document.getElementById('pos-today-summary');
          if (sumEl) sumEl.classList.toggle('is-hidden', !nowVis);
        }
        syncTodayToggleUI(strip);
        toast(nowVis ? "Today's summary ON" : "Today's summary OFF");
      };
      // Place directly inside the sheet panel right after the iconGrid
      if (iconGrid !== sheetPanel && iconGrid.parentElement) {
        iconGrid.after(strip);
      } else {
        sheetPanel.appendChild(strip);
      }
    }
    syncTodayToggleUI(strip);

    // 3) Add "Dryclean Lots Live Tracker" ON/OFF toggle strip right below Today's Billed / Collected
    let dcStrip = document.getElementById('ie-sheet-dc-btn');
    if (!dcStrip) {
      dcStrip = document.createElement('div');
      dcStrip.id = 'ie-sheet-dc-btn';
      dcStrip.className = 'ie-today-strip';
      dcStrip.style.marginTop = '8px';
      dcStrip.setAttribute('role', 'switch');
      dcStrip.setAttribute('tabindex', '0');
      dcStrip.innerHTML = `
        <div class="ie-today-text">
          <strong>Dryclean Lots Live Tracker</strong>
          <small class="ie-today-sub">Hidden on Home screen</small>
        </div>
        <div class="ie-switch" aria-hidden="true"></div>
      `;
      dcStrip.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        let nowVis;
        if (window.AppDcBarToggle && typeof window.AppDcBarToggle.toggle === 'function') {
          nowVis = window.AppDcBarToggle.toggle();
        } else {
          nowVis = localStorage.getItem('avm_show_dc_bar') !== '1';
          localStorage.setItem('avm_show_dc_bar', nowVis ? '1' : '0');
          const dcEl = document.getElementById('dc-home-bar');
          if (dcEl) dcEl.classList.toggle('is-hidden', !nowVis);
        }
        syncDcBarToggleUI(dcStrip);
        toast(nowVis ? 'Dryclean tracker ON' : 'Dryclean tracker OFF');
      };
      if (strip && strip.parentElement) {
        strip.after(dcStrip);
      } else if (iconGrid !== sheetPanel && iconGrid.parentElement) {
        iconGrid.after(dcStrip);
      } else {
        sheetPanel.appendChild(dcStrip);
      }
    }
    syncDcBarToggleUI(dcStrip);

    // 4) Add "Ready / Processing Button" ON/OFF toggle strip right below Dryclean Lots Live Tracker (hidden by default)
    let readyStrip = document.getElementById('ie-sheet-ready-btn');
    if (!readyStrip) {
      readyStrip = document.createElement('div');
      readyStrip.id = 'ie-sheet-ready-btn';
      readyStrip.className = 'ie-today-strip';
      readyStrip.style.marginTop = '8px';
      readyStrip.setAttribute('role', 'switch');
      readyStrip.setAttribute('tabindex', '0');
      readyStrip.innerHTML = `
        <div class="ie-today-text">
          <strong>Ready / Processing Button</strong>
          <small class="ie-today-sub">Hidden on Home bill cards</small>
        </div>
        <div class="ie-switch" aria-hidden="true"></div>
      `;
      readyStrip.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        let nowVis = false;
        if (window.AppUiPrefs) {
          nowVis = !Boolean(window.AppUiPrefs.get().showReadyIcon);
          window.AppUiPrefs.set({ showReadyIcon: nowVis });
        } else {
          nowVis = document.body.classList.contains('ui-hide-ready');
          document.body.classList.toggle('ui-hide-ready', !nowVis);
        }
        syncReadyIconToggleUI(readyStrip);
        toast(nowVis ? 'Ready / Processing icon ON' : 'Ready / Processing icon hidden');
      };
      if (dcStrip && dcStrip.parentElement) {
        dcStrip.after(readyStrip);
      } else if (strip && strip.parentElement) {
        strip.after(readyStrip);
      } else {
        sheetPanel.appendChild(readyStrip);
      }
      if (window.AppUiPrefs && typeof window.AppUiPrefs.onChange === 'function') {
        window.AppUiPrefs.onChange(() => syncReadyIconToggleUI(document.getElementById('ie-sheet-ready-btn')));
      }
    }
    syncReadyIconToggleUI(readyStrip);
  }

  function injectEntryButtons() {
    const oldHome = document.getElementById('ie-home-strip');
    if (oldHome) oldHome.remove();
    const oldParty = document.getElementById('ie-party-strip');
    if (oldParty) oldParty.remove();

    injectIntoShowAllSheet();

    // Compact manual Sync icon at the very top of Home screen (.role-strip)
    const roleStrip = document.querySelector('#tab-home .role-strip');
    if (roleStrip && !document.getElementById('ie-home-sync-btn')) {
      const sBtn = document.createElement('button');
      sBtn.type = 'button';
      sBtn.id = 'ie-home-sync-btn';
      sBtn.className = 'ie-home-sync-btn';
      sBtn.title = 'Sync AVM Contacts';
      sBtn.setAttribute('aria-label', 'Sync AVM Contacts');
      sBtn.innerHTML = `<svg viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>`;
      sBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        runManualHomeSync(sBtn);
      };
      roleStrip.appendChild(sBtn);
    }

    const menuTab = document.getElementById('tab-menu');
    if (menuTab && !document.getElementById('ie-menu-card')) {
      const card = document.createElement('div');
      card.id = 'ie-menu-card';
      card.className = 'ie-menu-card role-hide-staff';
      card.innerHTML = `
        <div>
          <strong style="font-size:14px;color:var(--brand-navy,#062C54);">Sync &amp; Bulk Import / Export</strong>
          <div style="font-size:11.5px;color:#64748b;margin-top:2px;">Phone Contacts • Vyapar CSV • Items • Backups</div>
        </div>
        <span style="font-size:18px;color:var(--brand-teal,#0097A7);font-weight:700;">›</span>
      `;
      menuTab.prepend(card);
      card.onclick = () => openSyncScreen('dispatch');
    }

    updateEntryBadges();
  }

  // Register AppActions (automatically Owner-only guarded by roles.js)
  AppActions.register('open-sync', () => openSyncScreen('dispatch'));
  AppActions.register('import-parties', () => openSyncScreen('contacts'));
  AppActions.register('export-parties', () => exportPartiesCSV());
  AppActions.register('import-txns', () => openSyncScreen('vyapar'));
  AppActions.register('export-txns', () => exportTxnsCSV());
  AppActions.register('import-items', () => openSyncScreen('items'));
  AppActions.register('export-items', () => exportItemsCSV());

  // Observe late mounts of #customers-root / #pos-root
  setTimeout(injectEntryButtons, 250);
  setTimeout(injectEntryButtons, 1000);
  if (window.MutationObserver) {
    const appShell = document.getElementById('app-shell') || document.body;
    let tmr = null;
    const obs = new MutationObserver(() => {
      if (tmr) return;
      tmr = setTimeout(() => {
        tmr = null;
        injectEntryButtons();

      }, 200);
    });
    obs.observe(appShell, { childList: true, subtree: true });
    // Single shared billing_parties collection: no background Dispatch sync needed.
  }

  // Shared billing_parties collection active — dispatch_sync meta listener removed to save reads.

  const onBackupInfoDoc = (doc) => {
    if (!doc.exists) return;
    const d = doc.data() || {};
    if (d.lastBackupAt) {
      try { localStorage.setItem(LAST_BACKUP_KEY, String(d.lastBackupAt)); } catch {}
      if (state.modalOpen && state.activeTab === 'backup') renderActiveTab();
    }
  };
  if (AppDB.metaSync && typeof AppDB.metaSync.onDoc === 'function') {
    AppDB.metaSync.onDoc('backup_info', onBackupInfoDoc);
  } else {
    AppDB.collections.meta.doc('backup_info').onSnapshot(onBackupInfoDoc, () => {});
  }

  // APK-Ready Native Phonebook Sync:
  // Runs ONCE on fresh cold app start (silent if nothing new), or on-demand when tapping the Home Sync icon.
  // Does NOT run on resume / recent-apps switch / back navigation.
  async function syncNativeAvmContacts(manual = false) {
    if (nativeContactsSyncing) return { added: 0, supported: true };
    if (!navigator.onLine) {
      if (manual) toast('Offline — connect to internet first');
      return { added: 0, supported: true };
    }
    if (!state.partiesLoaded) return { added: 0, supported: true };
    if (!manual && nativeAutoSyncedOnce) return { added: 0, supported: true };

    const plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Contacts;
    if (!plugin || typeof plugin.getContacts !== 'function') {
      if (!manual) nativeAutoSyncedOnce = true;
      return { added: 0, supported: false };
    }

    if (!manual) nativeAutoSyncedOnce = true;
    nativeContactsSyncing = true;
    try {
      if (typeof plugin.requestPermissions === 'function') {
        const perm = await plugin.requestPermissions();
        if (perm && perm.contacts && perm.contacts !== 'granted') {
          if (manual) toast('Contacts permission denied');
          return { added: 0, supported: true };
        }
      }
      const res = await plugin.getContacts({ projection: { name: true, phones: true } });
      const list = (res && Array.isArray(res.contacts)) ? res.contacts : [];
      const candidates = [];
      list.forEach(ct => {
        const rawName = (ct.name && (ct.name.display || ct.name.given)) || '';
        if (!hasAvmPrefix(rawName)) return;
        const cleanName = stripAvmPrefix(rawName);
        const ph = (Array.isArray(ct.phones) && ct.phones[0] && ct.phones[0].number) ? ct.phones[0].number : '';
        if (cleanName || ph) {
          candidates.push({ name: cleanName, phone: ph, address: '', notes: '', openingBalance: 0 });
        }
      });
      if (candidates.length) {
        const added = await bulkAddParties(candidates, 'PHONE_AVM', null, { silent: true });
        return { added, supported: true };
      }
      return { added: 0, supported: true };
    } catch {
      return { added: 0, supported: true };
    } finally {
      nativeContactsSyncing = false;
    }
  }

  async function runManualHomeSync(btnEl) {
    if (!navigator.onLine) {
      toast('Offline — connect to internet first');
      return;
    }
    if (btnEl && btnEl.classList.contains('is-spinning')) return;
    if (btnEl) btnEl.classList.add('is-spinning');
    try {
      // Checks phonebook AVM contacts against local AppParties memory (0 Firestore reads).
      // Only truly NEW contacts are written to billing_parties.
      const nativeRes = await syncNativeAvmContacts(true);
      if (!nativeRes.added) {
        toast('Contacts up to date');
      }
    } finally {
      if (btnEl) btnEl.classList.remove('is-spinning');
    }
  }

  const onPartiesUpdate = (list) => {
    state.latestParties = Array.isArray(list) ? list.slice() : [];
    state.partiesLoaded = true;
    injectEntryButtons();
    if (!nativeAutoSyncedOnce) {
      syncNativeAvmContacts(false);
    }
  };
  if (AppDB.partiesSync && typeof AppDB.partiesSync.onChange === 'function') {
    AppDB.partiesSync.onChange(onPartiesUpdate);
  } else {
    AppDB.collections.parties.onSnapshot((snap) => {
      onPartiesUpdate(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, () => {});
  }
})();
