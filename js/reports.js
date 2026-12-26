(function () {
  if (window.__reportsModuleLoaded) return;
  window.__reportsModuleLoaded = true;

  if (!window.AppDB || !AppDB.collections) return;

  window.AppTxns = window.AppTxns || [];
  window.AppParties = window.AppParties || [];
  window.AppItems = window.AppItems || [];
  window.AppDcLots = window.AppDcLots || [];

  const state = {
    section: 'SHOP',         // SHOP | CUSTOMER
    shopType: 'SALES',       // SALES | ITEMS | PARTY_WISE | DC_PARTNER
    custType: 'STATEMENT',   // STATEMENT | UNPAID_ONLY | ITEMS_BOUGHT
    outlet: 'ALL',           // ALL | AVM 1 | AVM 2 ...
    saleStatus: 'ALL',       // ALL | PAID | UNPAID | PARTIAL
    saleSort: 'DATE_DESC',   // DATE_DESC | UNPAID_FIRST | PAID_FIRST | AMT_DESC
    preset: 'THIS_MONTH',    // TODAY | WEEK | THIS_MONTH | LAST_MONTH | ALL | CUSTOM
    from: '',
    to: '',
    partyId: '',
    opts: {
      includeItems: true,
      includeStatus: true,
      includePayments: true,
      includeTotalsOnly: false
    },
    customFileName: '',
    fileNameEdited: false,
    open: false
  };

  // --- Helpers ---
  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function caps(str) { return String(str == null ? '' : str).toUpperCase(); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function fmtRs(n) {
    const val = Math.abs(round2(n));
    return '₹ ' + val.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }
  function dateToYmd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function todayLocal() { return dateToYmd(new Date()); }
  function toYmd(val) {
    if (!val) return todayLocal();
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
    if (typeof val.toDate === 'function') return dateToYmd(val.toDate());
    if (val instanceof Date) return dateToYmd(val);
    return todayLocal();
  }
  function fmtDateShort(ymd) {
    if (!ymd || ymd === '0000-01-01' || ymd === '9999-12-31') return 'All';
    const p = String(ymd).split('-').map(Number);
    if (p.length !== 3 || !p[0]) return ymd;
    return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' });
  }
  function fmtDateFile(ymd) {
    if (!ymd || ymd === '0000-01-01' || ymd === '9999-12-31') return 'All';
    const p = String(ymd).split('-').map(Number);
    if (p.length !== 3 || !p[0]) return ymd;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${pad(p[2])}${months[p[1] - 1]}${String(p[0]).slice(-2)}`;
  }
  function fmtGeneratedStamp() {
    const d = new Date();
    const dateStr = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    let h = d.getHours();
    const m = pad(d.getMinutes());
    const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `Generated on ${dateStr} at ${pad(h)}:${m} ${ap}`;
  }
  function tsMs(t) {
    if (t && t.createdAt) {
      if (typeof t.createdAt.toMillis === 'function') return t.createdAt.toMillis();
      if (typeof t.createdAt.seconds === 'number') return t.createdAt.seconds * 1000;
    }
    if (t && typeof t.localCreatedMs === 'number' && t.localCreatedMs > 0) return t.localCreatedMs;
    return 0;
  }
  function sortTokNum(t) {
    if (!t || t.type === 'PAYMENT') return 0;
    const m = String(t.tokenNo || '').trim().match(/(\d+)$/);
    return m ? (parseInt(m[1], 10) || 0) : 0;
  }
  function canViewReports() {
    if (window.AppRoles && typeof AppRoles.can === 'function') return AppRoles.can('viewReports');
    return Boolean(window.AppUser && window.AppUser.role === 'Owner');
  }
  function toast(msg) { if (typeof showToast === 'function') showToast(msg); }
  function safeImgSrc(url) {
    const s = String(url || '').trim();
    if (s.startsWith('data:image/') || s.startsWith('https://')) return s;
    return '';
  }
  function getBranding() {
    const b = window.AppBranding || {};
    return {
      logo: safeImgSrc(b.logo || localStorage.getItem('avm_brand_logo') || ''),
      shopName: b.shopName || 'Professional Laundrywala',
      address: b.address || '',
      phone: b.phone || '',
      email: b.email || ''
    };
  }
  function getUnlinkedPayAmt(t) {
    if (!t || t.type !== 'PAYMENT') return 0;
    if (t.unlinkedAmount != null) return round2(t.unlinkedAmount);
    return round2(Number(t.amount || 0) - Number(t.linkedAmount || 0));
  }
  function deriveStatus(total, paid) {
    if (paid >= total - 0.01) return 'PAID';
    if (paid <= 0.01) return 'UNPAID';
    return 'PARTIAL';
  }
  function computeBillLinkedMap(list) {
    if (typeof window.computeLinkedCredits === 'function') {
      return window.computeLinkedCredits(list).billLinkedUsed || {};
    }
    const billCap = {};
    const used = {};
    list.forEach(t => {
      if (t.type !== 'PAYMENT') {
        billCap[t.id] = Math.max(0, round2(Number(t.paid || 0)));
        used[t.id] = 0;
      }
    });
    list.filter(t => t.type === 'PAYMENT').forEach(p => {
      if (Array.isArray(p.linkedBills)) {
        p.linkedBills.forEach(lb => {
          const ap = Math.max(0, round2(Number(lb.applied || 0)));
          if (ap <= 0.01 || !Object.prototype.hasOwnProperty.call(billCap, lb.txnId)) return;
          const take = Math.min(billCap[lb.txnId], ap);
          billCap[lb.txnId] = round2(billCap[lb.txnId] - take);
          used[lb.txnId] = round2((used[lb.txnId] || 0) + take);
        });
      }
    });
    return used;
  }

  function getOutletsList() {
    if (window.AppOutlets && typeof window.AppOutlets.getAll === 'function') {
      return window.AppOutlets.getAll();
    }
    return ['AVM 1'];
  }
  function getDefaultOutlet() {
    if (window.AppOutlets && typeof window.AppOutlets.getDefault === 'function') {
      return window.AppOutlets.getDefault();
    }
    return getOutletsList()[0] || 'AVM 1';
  }
  function matchesOutlet(t) {
    if (state.outlet === 'ALL') return true;
    if (!t) return false;
    if (t.type === 'PAYMENT') {
      const po = caps(t.outlet || '').trim();
      return po ? po === state.outlet : false;
    }
    const tOut = caps(t.outlet || '').trim();
    return (tOut || getDefaultOutlet()) === state.outlet;
  }
  function matchesEntryOutlet(e) {
    if (state.outlet === 'ALL') return true;
    if (!e) return false;
    const eo = caps(e.outlet || '').trim();
    return (eo || getDefaultOutlet()) === state.outlet;
  }
  function getEntryRecPcs(e) {
    if (!e) return 0;
    const tot = Math.max(0, round2(Number(e.pcs || 0)));
    if (typeof e.receivedPcs === 'number' && Number.isFinite(e.receivedPcs)) {
      return Math.max(0, Math.min(tot, round2(e.receivedPcs)));
    }
    return e.checkedBack ? tot : 0;
  }

  function applyPreset(preset) {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const today = dateToYmd(now);
    state.preset = preset;
    if (preset === 'TODAY') {
      state.from = today; state.to = today;
    } else if (preset === 'WEEK') {
      state.from = dateToYmd(new Date(y, m, now.getDate() - 6)); state.to = today;
    } else if (preset === 'THIS_MONTH') {
      state.from = `${y}-${pad(m + 1)}-01`; state.to = today;
    } else if (preset === 'LAST_MONTH') {
      state.from = dateToYmd(new Date(y, m - 1, 1));
      state.to = dateToYmd(new Date(y, m, 0));
    } else if (preset === 'ALL') {
      state.from = ''; state.to = '';
    }
    if (!state.fileNameEdited) state.customFileName = buildDefaultFileName();
  }

  function getPeriodRange() {
    if (state.preset === 'ALL' && !state.from && !state.to) {
      return { from: '0000-01-01', to: '9999-12-31', label: 'All Time' };
    }
    const f = state.from || '0000-01-01';
    const t = state.to || '9999-12-31';
    const label = (f === t)
      ? fmtDateShort(f)
      : `${fmtDateShort(f)} to ${fmtDateShort(t)}`;
    return { from: f, to: t, label };
  }

  function slugPart(s) {
    return String(s || '').trim().replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32);
  }

  function buildDefaultFileName() {
    const { from, to } = getPeriodRange();
    const rangeSlug = (from === '0000-01-01' && to === '9999-12-31')
      ? 'AllTime'
      : `${fmtDateFile(from)}_to_${fmtDateFile(to)}`;

    if (state.section === 'CUSTOMER') {
      const p = window.AppParties.find(x => x.id === state.partyId);
      const pName = slugPart(p ? p.name : 'Customer');
      const kind = state.custType === 'UNPAID_ONLY'
        ? 'Unpaid_Bills'
        : (state.custType === 'ITEMS_BOUGHT' ? 'Items_Summary' : 'Party_Statement');
      return `${pName}_${kind}_${rangeSlug}`;
    }
    let shopKind = 'Shop_Sales_Report';
    if (state.shopType === 'ITEMS') shopKind = 'Most_Sold_Items';
    else if (state.shopType === 'PARTY_WISE') shopKind = 'Party_Wise_Report';
    else if (state.shopType === 'DC_PARTNER') shopKind = 'DC_Partner_Settlement';
    else if (state.saleStatus !== 'ALL') shopKind = `Shop_Sales_${state.saleStatus}`;
    const outPart = state.outlet !== 'ALL' ? `_${slugPart(state.outlet)}` : '';
    return `${shopKind}${outPart}_${rangeSlug}`;
  }

  applyPreset('THIS_MONTH');

  // --- CSS ---
  if (!document.getElementById('reports-module-css')) {
    const s = document.createElement('style');
    s.id = 'reports-module-css';
    s.textContent = `
      .rep-seg {
        display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px;
      }
      .rep-seg-btn {
        height: 42px; border-radius: 12px; border: 1.5px solid var(--brand-border, #DCECEF);
        background: #fff; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 13px; font-weight: 700; cursor: pointer;
      }
      .rep-seg-btn.active {
        background: var(--brand-navy, #062C54); border-color: var(--brand-navy, #062C54);
        color: #fff; box-shadow: 0 4px 12px rgba(6,44,84,0.22), inset 0 -2.5px 0 var(--brand-orange, #FF5714);
      }
      .rep-card {
        background: #fff; border: 1px solid var(--brand-border, #DCECEF);
        border-radius: 14px; padding: 13px; margin-bottom: 11px;
      }
      .rep-card h4 {
        margin: 0 0 8px; font-size: 13.5px; color: var(--brand-navy, #062C54);
        display: flex; justify-content: space-between; align-items: center; gap: 8px;
      }
      .rep-chips {
        display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; margin-bottom: 8px;
        scrollbar-width: none; -ms-overflow-style: none;
      }
      .rep-chips::-webkit-scrollbar { display: none; }
      .rep-chip {
        border: 1px solid var(--brand-border, #DCECEF); background: #F8FCFD;
        color: var(--brand-navy, #062C54); border-radius: 999px;
        padding: 6px 12px; font-family: inherit; font-size: 11.5px; font-weight: 600;
        white-space: nowrap; cursor: pointer;
      }
      .rep-chip.active {
        background: var(--brand-teal, #0097A7); border-color: var(--brand-teal, #0097A7); color: #fff;
      }
      .rep-date-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .rep-lbl { display: block; font-size: 10.5px; font-weight: 600; color: #64748b; margin-bottom: 3px; }
      .rep-inp {
        width: 100%; height: 39px; padding: 0 10px; border-radius: 10px;
        border: 1.5px solid var(--brand-border, #DCECEF); background: #fff;
        font-family: inherit; font-size: 12.5px; font-weight: 600; color: var(--brand-navy, #062C54);
        box-sizing: border-box;
      }
      .rep-type-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 10px; }
      .rep-type-row.cols-2 { grid-template-columns: repeat(2, 1fr); }
      .rep-out-chip {
        border: 1.5px solid #CBD5E1; background: #fff; color: var(--brand-navy, #062C54);
        border-radius: 999px; padding: 5px 12px; font-family: inherit;
        font-size: 11px; font-weight: 700; white-space: nowrap; cursor: pointer; flex-shrink: 0;
      }
      .rep-out-chip.active {
        background: var(--brand-navy, #062C54); border-color: var(--brand-navy, #062C54);
        color: #fff; box-shadow: inset 0 -2px 0 var(--brand-orange, #FF5714);
      }
      .rep-sales-bar {
        display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
        gap: 6px; margin-bottom: 10px; padding: 8px 9px; border-radius: 11px;
        background: #F8FCFD; border: 1px solid #E2EEF1;
      }
      .rep-st-pills { display: flex; gap: 5px; flex-wrap: wrap; }
      .rep-st-pill {
        border: 1px solid #CBD5E1; background: #fff; color: var(--brand-navy, #062C54);
        border-radius: 999px; padding: 4px 10px; font-family: inherit;
        font-size: 11px; font-weight: 700; cursor: pointer;
      }
      .rep-st-pill.active { background: var(--brand-navy, #062C54); border-color: var(--brand-navy, #062C54); color: #fff; }
      .rep-st-pill.active.PAID { background: #15803D; border-color: #15803D; }
      .rep-st-pill.active.UNPAID { background: #BE123C; border-color: #BE123C; }
      .rep-st-pill.active.PARTIAL { background: #0369A1; border-color: #0369A1; }
      .rep-sort-sel {
        height: 29px; padding: 0 8px; border-radius: 8px;
        border: 1px solid #CBD5E1; background: #fff; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 11px; font-weight: 700; cursor: pointer;
      }
      .rep-type-btn {
        padding: 8px 6px; border-radius: 10px; border: 1.5px solid var(--brand-border, #DCECEF);
        background: #F8FCFD; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 11px; font-weight: 700; cursor: pointer;
        text-align: center; line-height: 1.25;
      }
      .rep-type-btn.active {
        background: #E0F7FA; border-color: var(--brand-teal, #0097A7); color: #006064;
      }
      .rep-opt-grid { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
      .rep-opt-pill {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 6px 10px; border-radius: 999px; font-size: 11px; font-weight: 700;
        border: 1px solid #CBD5E1; background: #F8FAFC; color: #475569; cursor: pointer; user-select: none;
      }
      .rep-opt-pill.on {
        background: #E0F7FA; border-color: var(--brand-teal, #0097A7); color: #006064;
      }
      .rep-opt-pill.locked {
        background: #EFF6FF; border-color: #BFDBFE; color: #1E3A8A; cursor: default;
      }
      .rep-kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 10px; }
      .rep-kpi {
        background: #F3F9FA; border: 1px solid #E2EEF1; border-radius: 11px;
        padding: 8px 6px; text-align: center;
      }
      .rep-kpi small { display: block; font-size: 10px; color: #64748b; font-weight: 600; }
      .rep-kpi strong { display: block; font-size: 13.5px; color: var(--brand-navy, #062C54); margin-top: 2px; }
      .rep-list { max-height: 280px; overflow-y: auto; border: 1px solid #E6F0F2; border-radius: 11px; }
      .rep-row {
        display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;
        padding: 9px 10px; border-bottom: 1px solid #EEF4F6;
      }
      .rep-row:last-child { border-bottom: none; }
      .rep-row-main { font-size: 12.5px; font-weight: 700; color: var(--brand-navy, #062C54); }
      .rep-row-sub { font-size: 11px; color: #64748b; margin-top: 2px; line-height: 1.35; }
      .rep-row-amt { font-size: 13px; font-weight: 700; color: var(--brand-navy, #062C54); white-space: nowrap; text-align: right; }
      .rep-simple-box {
        background: #F8FCFD; border: 1.5px solid #B2EBF2; border-radius: 12px;
        padding: 11px 12px; margin-top: 10px;
      }
      .rep-simple-line {
        display: flex; justify-content: space-between; font-size: 12.5px;
        color: #334155; margin-bottom: 5px; font-weight: 600;
      }
      .rep-simple-line.final {
        margin-top: 7px; padding-top: 7px; border-top: 1.5px dashed #7DD3FC;
        font-size: 14.5px; font-weight: 700; color: var(--brand-navy, #062C54); margin-bottom: 0;
      }
      .rep-export-bar {
        display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 10px;
      }
      .rep-btn {
        height: 44px; border-radius: 11px; border: 1.5px solid var(--brand-border, #DCECEF);
        background: #fff; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 13px; font-weight: 700; cursor: pointer;
        display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      }
      .rep-btn.primary {
        background: linear-gradient(135deg, var(--brand-orange, #FF5714) 0%, #E04306 100%);
        border: none; color: #fff; box-shadow: 0 5px 14px rgba(255,87,20,0.28);
      }
      .rep-btn.navy {
        background: var(--brand-navy, #062C54); border-color: var(--brand-navy, #062C54); color: #fff;
      }
      .rep-btn:disabled { opacity: 0.6; }
      .rep-party-pick {
        width: 100%; text-align: left; background: #F8FCFD;
        border: 1.5px dashed #7FA8B4; border-radius: 11px;
        padding: 10px 12px; cursor: pointer; font-family: inherit;
        display: flex; justify-content: space-between; align-items: center; gap: 8px;
        margin-bottom: 10px;
      }
      .rep-party-pick.selected { border-style: solid; border-color: var(--brand-teal, #0097A7); background: #F0FAFB; }
      .rep-menu-card {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 13px 14px; margin-bottom: 10px; cursor: pointer;
        background: #fff; border: 1px solid var(--brand-border, #DCECEF); border-radius: 14px;
      }
      .rep-modal-bg {
        position: fixed; inset: 0; background: rgba(6,44,84,0.5);
        display: flex; align-items: center; justify-content: center; z-index: 10050; padding: 14px;
      }
      .rep-modal {
        width: 100%; max-width: 370px; max-height: 82vh; overflow-y: auto;
        background: #fff; border-radius: 18px; padding: 15px;
        box-shadow: 0 20px 44px rgba(6,44,84,0.28);
      }
      .rep-prev-modal {
        width: 100%; max-width: 460px; max-height: 94vh;
        background: #fff; border-radius: 18px; overflow: hidden;
        display: flex; flex-direction: column;
        box-shadow: 0 24px 54px rgba(6,44,84,0.34);
      }
      .rep-prev-head {
        display: flex; justify-content: space-between; align-items: center; gap: 8px;
        padding: 12px 15px; border-bottom: 1px solid var(--brand-border, #DCECEF);
      }
      .rep-prev-head h4 {
        margin: 0; font-size: 14.5px; color: var(--brand-navy, #062C54); font-weight: 700;
        overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }
      .rep-prev-body {
        padding: 10px; overflow-y: auto; flex: 1; background: #EEF3F5;
        display: flex; flex-direction: column; align-items: center;
      }
      .rep-prev-img {
        width: 100%; height: auto; display: block; border-radius: 8px;
        background: #fff; box-shadow: 0 6px 20px rgba(6,44,84,0.14);
      }
      .rep-pager {
        display: flex; align-items: center; justify-content: center; gap: 10px;
        margin-top: 10px;
      }
      .rep-pg-btn {
        height: 32px; padding: 0 13px; border-radius: 9px;
        border: 1.5px solid #CBD5E1; background: #fff; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 12px; font-weight: 700; cursor: pointer;
      }
      .rep-pg-btn:disabled { opacity: 0.42; cursor: default; }
      .rep-prev-foot {
        padding: 11px 14px 13px; border-top: 1px solid var(--brand-border, #DCECEF);
        background: #fff; display: grid; grid-template-columns: 1fr 1fr; gap: 8px;
      }
      .rep-btn.teal {
        background: var(--brand-teal, #0097A7); border-color: var(--brand-teal, #0097A7); color: #fff;
      }
      .rep-hist-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 8px 10px; border-radius: 10px; margin-top: 9px;
        background: #FFFBEB; border: 1px dashed #F59E0B;
        font-size: 11px; color: #92400E; font-weight: 600;
      }
      .rep-hist-btn {
        border: 1px solid #D97706; background: #fff; color: #B45309;
        border-radius: 7px; padding: 4px 9px; font-family: inherit;
        font-size: 10.5px; font-weight: 700; cursor: pointer; white-space: nowrap; flex-shrink: 0;
      }
      .rep-hist-btn:disabled { opacity: 0.6; }
    `;
    document.head.appendChild(s);
  }

  // --- Data Aggregation ---
  function buildShopData() {
    const { from, to } = getPeriodRange();
    const allTxns = window.AppTxns || [];
    const parties = window.AppParties || [];
    const billLinkedUsed = computeBillLinkedMap(allTxns);
    const txns = allTxns.filter(matchesOutlet);

    const periodTxns = [];
    let totalSales = 0;
    let totalCollected = 0;
    let totalUnpaid = 0;
    let billCount = 0;
    const statusCounts = { ALL: 0, PAID: 0, UNPAID: 0, PARTIAL: 0 };
    const modes = { UPI: 0, CASH: 0, BANK: 0, OTHER: 0 };
    const itemMap = new Map();
    const partyMap = new Map();

    const normMode = (m) => {
      const up = caps(m || '');
      if (up.includes('UPI') || up.includes('GPAY') || up.includes('PHONEPE') || up.includes('PAYTM')) return 'UPI';
      if (up.includes('CASH')) return 'CASH';
      if (up.includes('BANK') || up.includes('CARD') || up.includes('NEFT') || up.includes('IMPS')) return 'BANK';
      return 'OTHER';
    };

    const ensurePartyRow = (pid, pname, pphone) => {
      const key = pid || ('NAME:' + caps(pname || 'CUSTOMER'));
      if (!partyMap.has(key)) {
        const live = pid ? parties.find(p => p.id === pid) : null;
        partyMap.set(key, {
          partyId: pid || '',
          name: caps((live && live.name) || pname || 'CUSTOMER'),
          phone: (live && live.phone) || pphone || '',
          bills: 0,
          billed: 0,
          paid: 0,
          unpaid: 0,
          overallBal: (pid && typeof window.getPartyBalance === 'function') ? round2(window.getPartyBalance(pid)) : 0
        });
      }
      return partyMap.get(key);
    };

    const applySaleStatusFilter = state.shopType === 'SALES' && state.saleStatus !== 'ALL';

    txns.forEach(t => {
      const ymd = toYmd(t.date || t.createdAt);
      if (ymd < from || ymd > to) return;

      if (t.type === 'PAYMENT') {
        const amt = round2(t.amount || 0);
        if (amt > 0.01) {
          statusCounts.ALL++;
          if (applySaleStatusFilter) return;
          totalCollected += amt;
          modes[normMode(t.paymentMode)] += amt;
          const pr = ensurePartyRow(t.partyId, t.partyName, t.partyPhone);
          pr.paid = round2(pr.paid + amt);
          periodTxns.push({ ...t, ymd, _st: 'PAYMENT' });
        }
      } else {
        const tot = round2(t.total || 0);
        const paid = round2(t.paid || 0);
        const bal = Math.max(0, round2(tot - paid));
        const st = t.status || deriveStatus(tot, paid);

        statusCounts.ALL++;
        if (statusCounts[st] != null) statusCounts[st]++;
        if (applySaleStatusFilter && st !== state.saleStatus) return;

        const directPaid = Math.max(0, round2(paid - Number(billLinkedUsed[t.id] || 0)));

        totalSales += tot;
        billCount++;
        if (directPaid > 0.01) {
          totalCollected += directPaid;
          modes[normMode(t.paymentMode)] += directPaid;
        }
        totalUnpaid += bal;

        const pr = ensurePartyRow(t.partyId, t.partyName, t.partyPhone);
        pr.bills++;
        pr.billed = round2(pr.billed + tot);
        pr.paid = round2(pr.paid + directPaid);
        pr.unpaid = round2(pr.unpaid + bal);

        if (Array.isArray(t.items)) {
          t.items.forEach(it => {
            const nm = caps(it.name || 'ITEM').trim();
            if (!nm) return;
            const qty = round2(it.qty || 0);
            const amt = round2(it.amount != null ? it.amount : qty * Number(it.rate || 0));
            const cur = itemMap.get(nm) || { name: nm, category: caps(it.category || ''), qty: 0, rev: 0 };
            cur.qty = round2(cur.qty + qty);
            cur.rev = round2(cur.rev + amt);
            if (!cur.category && it.category) cur.category = caps(it.category);
            itemMap.set(nm, cur);
          });
        }
        periodTxns.push({ ...t, ymd, _st: st });
      }
    });

    const rankUnpaid = { UNPAID: 0, PARTIAL: 1, PAID: 2, PAYMENT: 3 };
    const rankPaid = { PAID: 0, PARTIAL: 1, UNPAID: 2, PAYMENT: 3 };

    periodTxns.sort((a, b) => {
      if (state.shopType === 'SALES') {
        if (state.saleSort === 'UNPAID_FIRST') {
          const ra = rankUnpaid[a._st] != null ? rankUnpaid[a._st] : 9;
          const rb = rankUnpaid[b._st] != null ? rankUnpaid[b._st] : 9;
          if (ra !== rb) return ra - rb;
        } else if (state.saleSort === 'PAID_FIRST') {
          const ra = rankPaid[a._st] != null ? rankPaid[a._st] : 9;
          const rb = rankPaid[b._st] != null ? rankPaid[b._st] : 9;
          if (ra !== rb) return ra - rb;
        } else if (state.saleSort === 'AMT_DESC') {
          const aa = a.type === 'PAYMENT' ? round2(a.amount || 0) : round2(a.total || 0);
          const ab = b.type === 'PAYMENT' ? round2(b.amount || 0) : round2(b.total || 0);
          if (ab !== aa) return ab - aa;
        }
      }
      if (a.ymd !== b.ymd) return b.ymd.localeCompare(a.ymd);
      const ta = sortTokNum(a);
      const tb = sortTokNum(b);
      if (ta && tb && ta !== tb) return tb - ta;
      return tsMs(b) - tsMs(a);
    });

    const topItems = Array.from(itemMap.values()).sort((a, b) => b.qty - a.qty || b.rev - a.rev);
    const partyRows = Array.from(partyMap.values()).sort((a, b) => b.billed - a.billed || b.unpaid - a.unpaid);

    return {
      totalSales: round2(totalSales),
      totalCollected: round2(totalCollected),
      totalUnpaid: round2(totalUnpaid),
      billCount,
      statusCounts,
      modes,
      periodTxns,
      topItems,
      partyRows
    };
  }

  function buildDcPartnerData() {
    const { from, to } = getPeriodRange();
    const lots = window.AppDcLots || [];
    const partnerMap = new Map();
    const lotRows = [];
    let totalLots = 0;
    let totalSentPcs = 0;
    let totalRecPcs = 0;
    let totalStillOutPcs = 0;
    let totalReturnPcs = 0;

    lots.forEach(lot => {
      if (!lot) return;
      const ymd = toYmd(lot.date || lot.createdAt);
      if (ymd < from || ymd > to) return;

      const rawEntries = Array.isArray(lot.entries) ? lot.entries : [];
      const entries = state.outlet === 'ALL' ? rawEntries : rawEntries.filter(matchesEntryOutlet);
      if (!entries.length) return;

      let lotSent = 0;
      let lotRec = 0;
      let lotRet = 0;
      entries.forEach(e => {
        const pcs = Math.max(0, round2(Number((e && e.pcs) || 0)));
        const rec = getEntryRecPcs(e);
        lotSent = round2(lotSent + pcs);
        lotRec = round2(lotRec + rec);
        if (e && e.isReturn) lotRet = round2(lotRet + pcs);
      });
      const lotOut = Math.max(0, round2(lotSent - lotRec));
      const allRec = lotSent > 0 && lotOut <= 0.01;
      const pName = caps(lot.partnerName || 'DRYCLEAN PARTNER').trim() || 'DRYCLEAN PARTNER';

      if (!partnerMap.has(pName)) {
        partnerMap.set(pName, {
          name: pName,
          lots: 0,
          pendingLots: 0,
          sentPcs: 0,
          recPcs: 0,
          stillOutPcs: 0,
          returnPcs: 0
        });
      }
      const pr = partnerMap.get(pName);
      pr.lots++;
      if (!allRec) pr.pendingLots++;
      pr.sentPcs = round2(pr.sentPcs + lotSent);
      pr.recPcs = round2(pr.recPcs + lotRec);
      pr.stillOutPcs = round2(pr.stillOutPcs + lotOut);
      pr.returnPcs = round2(pr.returnPcs + lotRet);

      totalLots++;
      totalSentPcs = round2(totalSentPcs + lotSent);
      totalRecPcs = round2(totalRecPcs + lotRec);
      totalStillOutPcs = round2(totalStillOutPcs + lotOut);
      totalReturnPcs = round2(totalReturnPcs + lotRet);

      lotRows.push({
        id: lot.id || '',
        lotNo: caps(lot.lotNo || 'DC'),
        partnerName: pName,
        ymd,
        sentPcs: lotSent,
        recPcs: lotRec,
        stillOutPcs: lotOut,
        returnPcs: lotRet,
        status: allRec ? 'RECEIVED' : (lotRec > 0.01 ? 'PARTIAL' : 'PENDING')
      });
    });

    lotRows.sort((a, b) => b.ymd.localeCompare(a.ymd) || b.lotNo.localeCompare(a.lotNo));
    const partners = Array.from(partnerMap.values()).sort((a, b) => b.stillOutPcs - a.stillOutPcs || b.sentPcs - a.sentPcs);

    return {
      totalLots,
      totalSentPcs,
      totalRecPcs,
      totalStillOutPcs,
      totalReturnPcs,
      partners,
      lotRows
    };
  }

  function buildCustomerData(partyId) {
    const party = window.AppParties.find(p => p.id === partyId);
    if (!party) return null;

    const { from, to } = getPeriodRange();
    const allPartyTxns = (window.AppTxns || []).filter(t => t.partyId === partyId);
    const billLinkedUsed = computeBillLinkedMap(allPartyTxns);

    let prevBal = round2(party.openingBalance || 0);
    let periodBilled = 0;
    let periodPaid = 0;
    let periodBillCount = 0;
    const entries = [];
    const itemMap = new Map();

    allPartyTxns.forEach(t => {
      const ymd = toYmd(t.date || t.createdAt);
      if (ymd < from) {
        if (t.type === 'PAYMENT') {
          prevBal -= getUnlinkedPayAmt(t);
        } else {
          prevBal += round2(Number(t.total || 0) - Number(t.paid || 0));
        }
        return;
      }
      if (ymd > to) return;

      if (t.type === 'PAYMENT') {
        const amt = round2(t.amount || 0);
        if (amt <= 0.01) return;
        periodPaid += amt;
        if (state.custType === 'STATEMENT' && state.opts.includePayments) {
          entries.push({ ...t, ymd });
        }
      } else {
        const tot = round2(t.total || 0);
        const paid = round2(t.paid || 0);
        const bal = round2(tot - paid);
        const directPaid = Math.max(0, round2(paid - Number(billLinkedUsed[t.id] || 0)));

        periodBilled += tot;
        periodPaid += directPaid;
        periodBillCount++;

        if (Array.isArray(t.items)) {
          t.items.forEach(it => {
            const nm = caps(it.name || 'ITEM').trim();
            if (!nm) return;
            const qty = round2(it.qty || 0);
            const amt = round2(it.amount != null ? it.amount : qty * Number(it.rate || 0));
            const cur = itemMap.get(nm) || { name: nm, category: caps(it.category || ''), qty: 0, rev: 0 };
            cur.qty = round2(cur.qty + qty);
            cur.rev = round2(cur.rev + amt);
            itemMap.set(nm, cur);
          });
        }

        if (state.custType === 'UNPAID_ONLY') {
          if (bal > 0.01) entries.push({ ...t, ymd });
        } else if (state.custType === 'STATEMENT') {
          entries.push({ ...t, ymd });
        }
      }
    });

    entries.sort((a, b) => {
      if (a.ymd !== b.ymd) return a.ymd.localeCompare(b.ymd);
      const ta = sortTokNum(a);
      const tb = sortTokNum(b);
      if (ta && tb && ta !== tb) return ta - tb;
      return tsMs(a) - tsMs(b);
    });

    prevBal = round2(prevBal);
    periodBilled = round2(periodBilled);
    periodPaid = round2(periodPaid);
    const closingBal = round2(prevBal + periodBilled - periodPaid);
    const itemsBought = Array.from(itemMap.values()).sort((a, b) => b.qty - a.qty || b.rev - a.rev);

    return {
      party,
      prevBal,
      periodBilled,
      periodPaid,
      closingBal,
      periodBillCount,
      entries,
      itemsBought
    };
  }

  // =========================================================
  // PURE-JS MULTI-PAGE A4 PDF GENERATOR (100% offline, crisp ₹)
  // =========================================================
  function dataUrlToUint8Array(dataUrl) {
    const b64 = dataUrl.split(',')[1] || '';
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function buildPdfFromCanvases(canvases) {
    const enc = new TextEncoder();
    const chunks = [];
    let offset = 0;
    const offsets = [0]; // obj 0 dummy

    const pushBytes = (u8) => { chunks.push(u8); offset += u8.length; };
    const pushStr = (str) => pushBytes(enc.encode(str));

    // PDF 1.4 Header
    pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2D, 0x31, 0x2E, 0x34, 0x0A, 0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));

    const numPages = canvases.length;
    const pageObjIds = [];
    for (let i = 0; i < numPages; i++) {
      pageObjIds.push(3 + i * 3 + 2);
    }

    // Obj 1: Catalog
    offsets.push(offset);
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    // Obj 2: Pages
    offsets.push(offset);
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map(id => id + ' 0 R').join(' ')}] /Count ${numPages} >>\nendobj\n`);

    // Each page = 3 objects: Image XObject, Content Stream, Page
    for (let i = 0; i < numPages; i++) {
      const c = canvases[i];
      const jpegDataUrl = c.toDataURL('image/jpeg', 0.90);
      const jpegBytes = dataUrlToUint8Array(jpegDataUrl);
      const imgObjId = 3 + i * 3;
      const cntObjId = imgObjId + 1;
      const pageObjId = imgObjId + 2;

      // Image XObject
      offsets.push(offset);
      pushStr(
        `${imgObjId} 0 obj\n` +
        `<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
      );
      pushBytes(jpegBytes);
      pushStr('\nendstream\nendobj\n');

      // Content Stream (fit full A4 595.28 x 841.89 pt)
      const streamBody = `q 595.28 0 0 841.89 0 0 cm /Im0 Do Q\n`;
      offsets.push(offset);
      pushStr(`${cntObjId} 0 obj\n<< /Length ${streamBody.length} >>\nstream\n${streamBody}endstream\nendobj\n`);

      // Page Object
      offsets.push(offset);
      pushStr(
        `${pageObjId} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] ` +
        `/Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${cntObjId} 0 R >>\nendobj\n`
      );
    }

    // XRef table
    const xrefOffset = offset;
    const totalObjs = offsets.length;
    pushStr(`xref\n0 ${totalObjs}\n`);
    pushStr('0000000000 65535 f \n');
    for (let i = 1; i < totalObjs; i++) {
      pushStr(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
    }
    pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

    return new Blob(chunks, { type: 'application/pdf' });
  }

  // --- Canvas Drawing Utilities for Branded A4 Pages ---
  const A4_W = 1240;
  const A4_H = 1754;
  const M_X = 64;
  const CONTENT_W = A4_W - M_X * 2;
  const FONT = 'Poppins, "Noto Sans", system-ui, -apple-system, Roboto, Arial, sans-serif';

  function loadImg(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function wrapLines(ctx, text, maxW) {
    const out = [];
    String(text || '').split('\n').forEach(p => {
      const words = p.trim().split(/\s+/).filter(Boolean);
      if (!words.length) return;
      let line = '';
      words.forEach(w => {
        const test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width > maxW && line) {
          out.push(line); line = w;
        } else {
          line = test;
        }
      });
      if (line) out.push(line);
    });
    return out;
  }

  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  async function renderReportCanvases() {
    const b = getBranding();
    const logoImg = await loadImg(b.logo);
    const { label: periodLabel } = getPeriodRange();
    const stamp = fmtGeneratedStamp();

    const pages = [];
    let canvas, ctx, y;
    const FOOTER_TOP = A4_H - 76;

    function createPage(isFirst, titleText) {
      canvas = document.createElement('canvas');
      canvas.width = A4_W;
      canvas.height = A4_H;
      ctx = canvas.getContext('2d');
      pages.push(canvas);

      // White A4 background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, A4_W, A4_H);

      // Top Navy -> Teal -> Orange brand bar (matches Service Bill)
      const grad = ctx.createLinearGradient(0, 0, A4_W, 0);
      grad.addColorStop(0, '#062C54');
      grad.addColorStop(0.55, '#0097A7');
      grad.addColorStop(1, '#FF5714');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, A4_W, 14);

      y = 44;
      ctx.textBaseline = 'top';

      if (isFirst) {
        const textMaxW = logoImg ? CONTENT_W - 190 : CONTENT_W;
        let hy = y;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#062C54';
        ctx.font = `700 40px ${FONT}`;
        ctx.fillText(b.shopName, M_X, hy, textMaxW);
        hy += 50;

        ctx.fillStyle = '#475569';
        ctx.font = `400 21px ${FONT}`;
        if (b.address) {
          wrapLines(ctx, b.address, textMaxW).forEach(ln => {
            ctx.fillText(ln, M_X, hy); hy += 28;
          });
        }
        const contactLine = [b.phone ? `Phone: ${b.phone}` : '', b.email ? `Email: ${b.email}` : ''].filter(Boolean).join('   |   ');
        if (contactLine) {
          ctx.fillText(contactLine, M_X, hy, textMaxW); hy += 30;
        }

        if (logoImg) {
          const maxW = 155, maxH = 128;
          const sc = Math.min(maxW / logoImg.width, maxH / logoImg.height);
          const dw = logoImg.width * sc, dh = logoImg.height * sc;
          ctx.drawImage(logoImg, A4_W - M_X - dw, y - 4, dw, dh);
        }

        y = Math.max(hy, logoImg ? y + 132 : hy) + 16;

        // Divider
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(M_X, y); ctx.lineTo(A4_W - M_X, y); ctx.stroke();
        y += 18;

        // Centered Cyan Report Title (same signature style as Service Bill)
        ctx.textAlign = 'center';
        ctx.fillStyle = '#00A8C6';
        ctx.font = `700 34px ${FONT}`;
        ctx.fillText(titleText, A4_W / 2, y);
        y += 44;

        const subMetaParts = [`Period: ${periodLabel}`];
        if (state.section === 'SHOP' && state.outlet !== 'ALL') subMetaParts.push(`Shop: ${state.outlet}`);
        if (state.section === 'SHOP' && state.shopType === 'SALES' && state.saleStatus !== 'ALL') subMetaParts.push(`Status: ${state.saleStatus} ONLY`);
        const subMetaStr = subMetaParts.join('   •   ');

        ctx.fillStyle = '#475569';
        ctx.font = `500 20px ${FONT}`;
        ctx.fillText(subMetaStr, A4_W / 2, y);
        y += 38;
      } else {
        // Compact continuation header on page 2+
        ctx.textAlign = 'left';
        ctx.fillStyle = '#062C54';
        ctx.font = `700 22px ${FONT}`;
        ctx.fillText(`${b.shopName}  —  ${titleText}`, M_X, y);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#64748B';
        ctx.font = `400 18px ${FONT}`;
        const contMeta = state.section === 'SHOP' && state.outlet !== 'ALL' ? `${state.outlet}  •  ${periodLabel}` : `Period: ${periodLabel}`;
        ctx.fillText(contMeta, A4_W - M_X, y + 3);
        y += 38;
        ctx.strokeStyle = '#DCECEF';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(M_X, y); ctx.lineTo(A4_W - M_X, y); ctx.stroke();
        y += 18;
      }
    }

    function ensureSpace(neededH, titleText, redrawHeaderFn) {
      if (y + neededH > FOOTER_TOP) {
        createPage(false, titleText);
        if (redrawHeaderFn) redrawHeaderFn();
      }
    }

    function drawTableHeader(cols) {
      const thGrad = ctx.createLinearGradient(M_X, y, A4_W - M_X, y);
      thGrad.addColorStop(0, '#0097A7');
      thGrad.addColorStop(1, '#00B8D4');
      ctx.fillStyle = thGrad;
      rrect(ctx, M_X, y, CONTENT_W, 48, 8);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 20px ${FONT}`;
      ctx.textBaseline = 'middle';
      const mid = y + 24;
      cols.forEach(c => {
        ctx.textAlign = c.align || 'left';
        ctx.fillText(c.label, c.x, mid);
      });
      ctx.textBaseline = 'top';
      y += 54;
    }

    function drawKpiStrip(items) {
      const gap = 14;
      const bw = Math.floor((CONTENT_W - gap * (items.length - 1)) / items.length);
      const bh = 90;
      items.forEach((it, idx) => {
        const bx = M_X + idx * (bw + gap);
        rrect(ctx, bx, y, bw, bh, 12);
        ctx.fillStyle = it.bg || '#F3F9FA';
        ctx.fill();
        ctx.strokeStyle = it.border || '#DCECEF';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = it.lblColor || '#64748B';
        ctx.font = `600 17px ${FONT}`;
        ctx.fillText(it.label, bx + 16, y + 14);

        ctx.fillStyle = it.valColor || '#062C54';
        ctx.font = `700 27px ${FONT}`;
        ctx.fillText(it.value, bx + 16, y + 42, bw - 28);
      });
      y += bh + 20;
    }

    // ==================== CUSTOMER REPORTS ====================
    if (state.section === 'CUSTOMER') {
      const data = buildCustomerData(state.partyId);
      if (!data) throw new Error('Select a customer first');

      const titleText = state.custType === 'UNPAID_ONLY'
        ? 'Unpaid Bills Statement'
        : (state.custType === 'ITEMS_BOUGHT' ? 'Customer Items Summary' : 'Party Statement');

      createPage(true, titleText);

      // Customer Info Box
      rrect(ctx, M_X, y, CONTENT_W, 96, 12);
      ctx.fillStyle = '#F3F9FA';
      ctx.fill();
      ctx.strokeStyle = '#DCECEF';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#64748B';
      ctx.font = `600 16px ${FONT}`;
      ctx.fillText('CUSTOMER', M_X + 18, y + 12);
      ctx.fillStyle = '#062C54';
      ctx.font = `700 26px ${FONT}`;
      ctx.fillText(caps(data.party.name || 'CUSTOMER'), M_X + 18, y + 36, CONTENT_W * 0.6);

      const subParts = [data.party.phone ? `Phone: ${data.party.phone}` : '', data.party.address ? caps(data.party.address) : ''].filter(Boolean).join('   •   ');
      if (subParts) {
        ctx.fillStyle = '#475569';
        ctx.font = `400 18px ${FONT}`;
        ctx.fillText(subParts, M_X + 18, y + 68, CONTENT_W - 36);
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = '#64748B';
      ctx.font = `600 16px ${FONT}`;
      ctx.fillText('FINAL BALANCE DUE', A4_W - M_X - 18, y + 12);
      ctx.fillStyle = data.closingBal > 0.01 ? '#BE123C' : '#15803D';
      ctx.font = `700 28px ${FONT}`;
      const topBalTxt = data.closingBal > 0.01
        ? fmtRs(data.closingBal)
        : (data.closingBal < -0.01 ? `Adv ${fmtRs(data.closingBal)}` : '₹ 0 (SETTLED)');
      ctx.fillText(topBalTxt, A4_W - M_X - 18, y + 38);
      y += 116;

      if (state.custType === 'ITEMS_BOUGHT') {
        const cols = [
          { label: '#', x: M_X + 14, align: 'left' },
          { label: 'Item / Service Name', x: M_X + 70, align: 'left' },
          { label: 'Category', x: M_X + 630, align: 'left' },
          { label: 'Total Qty', x: A4_W - M_X - 220, align: 'right' },
          { label: 'Total Amount', x: A4_W - M_X - 16, align: 'right' }
        ];
        drawTableHeader(cols);
        if (!data.itemsBought.length) {
          ctx.textAlign = 'center'; ctx.fillStyle = '#64748B'; ctx.font = `500 22px ${FONT}`;
          ctx.fillText('No items billed in this period', A4_W / 2, y + 24);
          y += 70;
        } else {
          data.itemsBought.forEach((it, idx) => {
            ensureSpace(54, titleText, () => drawTableHeader(cols));
            if (idx % 2 === 1) { ctx.fillStyle = '#F8FCFD'; ctx.fillRect(M_X, y, CONTENT_W, 48); }
            ctx.fillStyle = '#111827'; ctx.font = `600 20px ${FONT}`; ctx.textAlign = 'left';
            ctx.fillText(String(idx + 1), M_X + 14, y + 12);
            ctx.fillText(it.name, M_X + 70, y + 12, 540);
            ctx.fillStyle = '#475569'; ctx.font = `400 18px ${FONT}`;
            ctx.fillText(it.category || '—', M_X + 630, y + 13, 210);
            ctx.textAlign = 'right'; ctx.fillStyle = '#062C54'; ctx.font = `600 20px ${FONT}`;
            ctx.fillText(String(it.qty), A4_W - M_X - 220, y + 12);
            ctx.fillText(fmtRs(it.rev), A4_W - M_X - 16, y + 12);
            y += 48;
            ctx.strokeStyle = '#E5E7EB'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(M_X, y); ctx.lineTo(A4_W - M_X, y); ctx.stroke();
          });
        }
      } else {
        // Statement or Unpaid Only
        const showItems = state.opts.includeItems && !state.opts.includeTotalsOnly;
        const showStatus = state.opts.includeStatus;

        const cols = [
          { label: 'Date', x: M_X + 14, align: 'left' },
          { label: 'Token / Particulars', x: M_X + 165, align: 'left' },
          { label: 'Bill Amt', x: A4_W - M_X - 335, align: 'right' },
          { label: 'Paid', x: A4_W - M_X - 185, align: 'right' },
          { label: 'Balance', x: A4_W - M_X - 16, align: 'right' }
        ];
        drawTableHeader(cols);

        if (!data.entries.length) {
          ctx.textAlign = 'center'; ctx.fillStyle = '#64748B'; ctx.font = `500 22px ${FONT}`;
          ctx.fillText('No transactions in this period', A4_W / 2, y + 24);
          y += 70;
        } else {
          data.entries.forEach((t, idx) => {
            const isPay = t.type === 'PAYMENT';
            const partMaxW = 540;
            let mainTitle = '';
            let subLines = [];

            if (isPay) {
              mainTitle = `Payment Received (${caps(t.paymentMode || 'CASH')})`;
              if (Array.isArray(t.linkedBills) && t.linkedBills.length) {
                const toks = t.linkedBills.map(lb => caps(lb.tokenNo || '')).filter(Boolean).join(', ');
                if (toks) subLines.push(`Adjusted for Token: ${toks}`);
              }
              if (t.note) subLines.push(`Note: ${caps(t.note)}`);
            } else {
              const tot = round2(t.total || 0);
              const pd = round2(t.paid || 0);
              const st = t.status || deriveStatus(tot, pd);
              mainTitle = t.tokenNo ? `Token #${caps(t.tokenNo)}` : 'Service Bill';
              if (showStatus) mainTitle += `   [${st === 'PAID' ? 'PAID' : (st === 'PARTIAL' ? 'PARTIAL' : 'UNPAID')}]`;
              if (t.archived) {
                subLines = ['Archived summary (item details cleared)'];
              } else if (showItems && Array.isArray(t.items) && t.items.length) {
                const itStr = t.items.map(i => `${caps(i.name)} (${round2(i.qty)}×₹${round2(i.rate)})`).join(', ');
                ctx.font = `400 17.5px ${FONT}`;
                subLines = wrapLines(ctx, itStr, partMaxW);
              }
            }

            const rowH = Math.max(52, 36 + subLines.length * 24 + 10);
            ensureSpace(rowH + 6, titleText, () => drawTableHeader(cols));

            if (isPay) {
              ctx.fillStyle = '#F0FDF4';
              ctx.fillRect(M_X, y, CONTENT_W, rowH);
            } else if (idx % 2 === 1) {
              ctx.fillStyle = '#F8FCFD';
              ctx.fillRect(M_X, y, CONTENT_W, rowH);
            }

            ctx.textAlign = 'left';
            ctx.fillStyle = '#334155';
            ctx.font = `500 19px ${FONT}`;
            ctx.fillText(fmtDateShort(t.ymd), M_X + 14, y + 12);

            ctx.fillStyle = isPay ? '#047857' : '#062C54';
            ctx.font = `700 20px ${FONT}`;
            ctx.fillText(mainTitle, M_X + 165, y + 11, partMaxW);

            if (subLines.length) {
              ctx.fillStyle = '#475569';
              ctx.font = `400 17.5px ${FONT}`;
              subLines.forEach((ln, li) => {
                ctx.fillText(ln, M_X + 165, y + 40 + li * 24);
              });
            }

            ctx.textAlign = 'right';
            ctx.font = `600 20px ${FONT}`;
            if (isPay) {
              ctx.fillStyle = '#64748B';
              ctx.fillText('—', A4_W - M_X - 335, y + 12);
              ctx.fillStyle = '#047857';
              ctx.fillText(`+ ${fmtRs(t.amount || 0)}`, A4_W - M_X - 185, y + 12);
              ctx.fillStyle = '#64748B';
              ctx.fillText('—', A4_W - M_X - 16, y + 12);
            } else {
              const tot = round2(t.total || 0);
              const pd = round2(t.paid || 0);
              const bl = Math.max(0, round2(tot - pd));
              ctx.fillStyle = '#062C54';
              ctx.fillText(fmtRs(tot), A4_W - M_X - 335, y + 12);
              ctx.fillStyle = pd > 0.01 ? '#047857' : '#94A3B8';
              ctx.fillText(pd > 0.01 ? fmtRs(pd) : '₹ 0', A4_W - M_X - 185, y + 12);
              ctx.fillStyle = bl > 0.01 ? '#BE123C' : '#15803D';
              ctx.fillText(bl > 0.01 ? fmtRs(bl) : '₹ 0', A4_W - M_X - 16, y + 12);
            }

            y += rowH;
            ctx.strokeStyle = '#E5E7EB';
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(M_X, y); ctx.lineTo(A4_W - M_X, y); ctx.stroke();
          });
        }
      }

      // Simplified, Bold, Customer-Friendly Summary Box at the bottom
      y += 22;
      ensureSpace(240, titleText, null);
      const boxH = 212;
      rrect(ctx, M_X, y, CONTENT_W, boxH, 14);
      ctx.fillStyle = '#F3F9FA';
      ctx.fill();
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 2;
      ctx.stroke();

      let sy = y + 16;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#062C54';
      ctx.font = `700 22px ${FONT}`;
      ctx.fillText('Account Summary (Easy Breakdown)', M_X + 22, sy);
      sy += 38;

      const drawSumRow = (lbl, val, valColor, bold) => {
        ctx.textAlign = 'left';
        ctx.fillStyle = bold ? '#062C54' : '#334155';
        ctx.font = `${bold ? '700' : '600'} ${bold ? 23 : 20}px ${FONT}`;
        ctx.fillText(lbl, M_X + 22, sy);
        ctx.textAlign = 'right';
        ctx.fillStyle = valColor || '#062C54';
        ctx.font = `700 ${bold ? 25 : 21}px ${FONT}`;
        ctx.fillText(val, A4_W - M_X - 22, sy);
        sy += bold ? 38 : 33;
      };

      const prevLbl = data.prevBal < -0.01
        ? `Previous Advance (before ${fmtDateShort(getPeriodRange().from)})`
        : `Previous Pending Balance (before ${fmtDateShort(getPeriodRange().from)})`;
      drawSumRow(prevLbl, (data.prevBal < 0 ? '- ' : '') + fmtRs(data.prevBal), data.prevBal > 0.01 ? '#B45309' : '#0E7490', false);
      drawSumRow(`+ New Bills in this Period (${data.periodBillCount} bills)`, fmtRs(data.periodBilled), '#062C54', false);
      drawSumRow(`− Total Paid in this Period`, fmtRs(data.periodPaid), '#047857', false);

      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(M_X + 22, sy - 4); ctx.lineTo(A4_W - M_X - 22, sy - 4); ctx.stroke();
      sy += 10;

      const finalLbl = data.closingBal > 0.01
        ? '= Final Amount To Pay (Balance Due)'
        : (data.closingBal < -0.01 ? '= Advance Credit Balance' : '= Final Balance (All Settled)');
      const finalVal = data.closingBal > 0.01
        ? fmtRs(data.closingBal)
        : (data.closingBal < -0.01 ? fmtRs(data.closingBal) : '₹ 0 (PAID)');
      drawSumRow(finalLbl, finalVal, data.closingBal > 0.01 ? '#BE123C' : '#15803D', true);
      y += boxH + 16;

    // ==================== SHOP REPORTS ====================
    } else if (state.shopType === 'DC_PARTNER') {
      const dc = buildDcPartnerData();
      const titleText = 'DC Partner Settlement Report';
      createPage(true, titleText);

      drawKpiStrip([
        { label: `GARMENTS SENT (${dc.totalLots} LOTS)`, value: `${dc.totalSentPcs} pcs`, bg: '#062C54', border: '#062C54', lblColor: '#CBD5E1', valColor: '#FFFFFF' },
        { label: 'STILL OUT (PENDING)', value: `${dc.totalStillOutPcs} pcs`, bg: dc.totalStillOutPcs > 0.01 ? '#FFF5F6' : '#F0FDF4', border: dc.totalStillOutPcs > 0.01 ? '#FECDD3' : '#86EFAC', lblColor: dc.totalStillOutPcs > 0.01 ? '#BE123C' : '#15803D', valColor: dc.totalStillOutPcs > 0.01 ? '#BE123C' : '#15803D' },
        { label: 'RETURN / RE-WASH', value: `${dc.totalReturnPcs} pcs`, bg: '#FFF7ED', border: '#FDBA74', lblColor: '#C2410C', valColor: '#C2410C' }
      ]);

      // Table 1: Partner-Wise Summary
      ctx.textAlign = 'left'; ctx.fillStyle = '#062C54'; ctx.font = `700 22px ${FONT}`;
      ctx.fillText('Partner-Wise Settlement Summary', M_X, y);
      y += 34;

      const pCols = [
        { label: 'DC Partner', x: M_X + 14, align: 'left' },
        { label: 'Lots', x: A4_W - M_X - 520, align: 'right' },
        { label: 'Sent', x: A4_W - M_X - 395, align: 'right' },
        { label: 'Received', x: A4_W - M_X - 265, align: 'right' },
        { label: 'Still Out', x: A4_W - M_X - 135, align: 'right' },
        { label: 'Returns', x: A4_W - M_X - 16, align: 'right' }
      ];
      drawTableHeader(pCols);
      if (!dc.partners.length) {
        ctx.textAlign = 'center'; ctx.fillStyle = '#64748B'; ctx.font = `500 22px ${FONT}`;
        ctx.fillText('No dryclean lots recorded in this period', A4_W / 2, y + 24);
        y += 66;
      } else {
        dc.partners.forEach((pr, idx) => {
          ensureSpace(50, titleText, () => drawTableHeader(pCols));
          if (idx % 2 === 1) { ctx.fillStyle = '#F8FCFD'; ctx.fillRect(M_X, y, CONTENT_W, 46); }
          ctx.textAlign = 'left'; ctx.fillStyle = '#062C54'; ctx.font = `700 19.5px ${FONT}`;
          ctx.fillText(pr.name, M_X + 14, y + 12, 470);
          ctx.textAlign = 'right'; ctx.font = `600 19.5px ${FONT}`;
          ctx.fillStyle = '#475569'; ctx.fillText(String(pr.lots), A4_W - M_X - 520, y + 12);
          ctx.fillStyle = '#062C54'; ctx.fillText(`${pr.sentPcs} pcs`, A4_W - M_X - 395, y + 12);
          ctx.fillStyle = '#15803D'; ctx.fillText(`${pr.recPcs} pcs`, A4_W - M_X - 265, y + 12);
          ctx.fillStyle = pr.stillOutPcs > 0.01 ? '#BE123C' : '#15803D';
          ctx.fillText(`${pr.stillOutPcs} pcs`, A4_W - M_X - 135, y + 12);
          ctx.fillStyle = pr.returnPcs > 0.01 ? '#C2410C' : '#94A3B8';
          ctx.fillText(`${pr.returnPcs} pcs`, A4_W - M_X - 16, y + 12);
          y += 46;
          ctx.strokeStyle = '#E5E7EB'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(M_X, y); ctx.lineTo(A4_W - M_X, y); ctx.stroke();
        });
      }

      // Table 2: Lot-Wise Breakdown
      if (dc.lotRows.length) {
        y += 28;
        ensureSpace(120, titleText, null);
        ctx.textAlign = 'left'; ctx.fillStyle = '#062C54'; ctx.font = `700 22px ${FONT}`;
        ctx.fillText('Lot-Wise Dispatch & Return Log', M_X, y);
        y += 34;

        const lCols = [
          { label: 'Date', x: M_X + 14, align: 'left' },
          { label: 'Lot No', x: M_X + 150, align: 'left' },
          { label: 'Partner', x: M_X + 275, align: 'left' },
          { label: 'Sent', x: A4_W - M_X - 365, align: 'right' },
          { label: 'Still Out', x: A4_W - M_X - 245, align: 'right' },
          { label: 'Returns', x: A4_W - M_X - 130, align: 'right' },
          { label: 'Status', x: A4_W - M_X - 16, align: 'right' }
        ];
        drawTableHeader(lCols);
        dc.lotRows.forEach((lr, idx) => {
          ensureSpace(48, titleText, () => drawTableHeader(lCols));
          if (idx % 2 === 1) { ctx.fillStyle = '#F8FCFD'; ctx.fillRect(M_X, y, CONTENT_W, 44); }
          ctx.textAlign = 'left';
          ctx.fillStyle = '#334155'; ctx.font = `500 18px ${FONT}`;
          ctx.fillText(fmtDateShort(lr.ymd), M_X + 14, y + 11);
          ctx.fillStyle = '#062C54'; ctx.font = `700 18px ${FONT}`;
          ctx.fillText(lr.lotNo, M_X + 150, y + 11, 115);
          ctx.fillText(lr.partnerName, M_X + 275, y + 11, 340);
          ctx.textAlign = 'right'; ctx.font = `600 18px ${FONT}`;
          ctx.fillStyle = '#062C54'; ctx.fillText(String(lr.sentPcs), A4_W - M_X - 365, y + 11);
          ctx.fillStyle = lr.stillOutPcs > 0.01 ? '#BE123C' : '#15803D';
          ctx.fillText(String(lr.stillOutPcs), A4_W - M_X - 245, y + 11);
          ctx.fillStyle = lr.returnPcs > 0.01 ? '#C2410C' : '#94A3B8';
          ctx.fillText(String(lr.returnPcs), A4_W - M_X - 130, y + 11);
          ctx.fillStyle = lr.status === 'RECEIVED' ? '#15803D' : (lr.status === 'PARTIAL' ? '#C2410C' : '#BE123C');
          ctx.fillText(lr.status, A4_W - M_X - 16, y + 11);
          y += 44;
          ctx.strokeStyle = '#E5E7EB'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(M_X, y); ctx.lineTo(A4_W - M_X, y); ctx.stroke();
        });
      }

    } else {
      const shop = buildShopData();
      const titleText = state.shopType === 'ITEMS'
        ? 'Most Sold Items Report'
        : (state.shopType === 'PARTY_WISE' ? 'Party-Wise Sales Report' : 'Shop Sales Report');

      createPage(true, titleText);

      drawKpiStrip([
        { label: `TOTAL SALES (${shop.billCount} BILLS)`, value: fmtRs(shop.totalSales), bg: '#062C54', border: '#062C54', lblColor: '#CBD5E1', valColor: '#FFFFFF' },
        { label: 'TOTAL COLLECTED', value: fmtRs(shop.totalCollected), bg: '#0097A7', border: '#0097A7', lblColor: '#E0F7FA', valColor: '#FFFFFF' },
        { label: 'UNPAID IN PERIOD', value: fmtRs(shop.totalUnpaid), bg: '#FFF5F6', border: '#FECDD3', lblColor: '#BE123C', valColor: '#BE123C' }
      ]);

      if (state.shopType === 'ITEMS') {
        const cols = [
          { label: '#', x: M_X + 14, align: 'left' },
          { label: 'Item / Service Name', x: M_X + 70, align: 'left' },
          { label: 'Category', x: M_X + 610, align: 'left' },
          { label: 'Qty Sold', x: A4_W - M_X - 230, align: 'right' },
          { label: 'Revenue', x: A4_W - M_X - 16, align: 'right' }
        ];
        drawTableHeader(cols);
        if (!shop.topItems.length) {
          ctx.textAlign = 'center'; ctx.fillStyle = '#64748B'; ctx.font = `500 22px ${FONT}`;
          ctx.fillText('No items sold in this period', A4_W / 2, y + 24);
        } else {
          shop.topItems.forEach((it, idx) => {
            ensureSpace(50, titleText, () => drawTableHeader(cols));
            if (idx % 2 === 1) { ctx.fillStyle = '#F8FCFD'; ctx.fillRect(M_X, y, CONTENT_W, 46); }
            ctx.textAlign = 'left'; ctx.fillStyle = '#062C54'; ctx.font = `600 20px ${FONT}`;
            ctx.fillText(String(idx + 1), M_X + 14, y + 11);
            ctx.fillText(it.name, M_X + 70, y + 11, 520);
            ctx.fillStyle = '#475569'; ctx.font = `400 18px ${FONT}`;
            ctx.fillText(it.category || '—', M_X + 610, y + 12, 220);
            ctx.textAlign = 'right'; ctx.fillStyle = '#062C54'; ctx.font = `700 20px ${FONT}`;
            ctx.fillText(String(it.qty), A4_W - M_X - 230, y + 11);
            ctx.fillText(fmtRs(it.rev), A4_W - M_X - 16, y + 11);
            y += 46;
            ctx.strokeStyle = '#E5E7EB'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(M_X, y); ctx.lineTo(A4_W - M_X, y); ctx.stroke();
          });
        }
      } else if (state.shopType === 'PARTY_WISE') {
        const cols = [
          { label: 'Party Name', x: M_X + 14, align: 'left' },
          { label: 'Bills', x: A4_W - M_X - 490, align: 'right' },
          { label: 'Total Billed', x: A4_W - M_X - 335, align: 'right' },
          { label: 'Paid', x: A4_W - M_X - 180, align: 'right' },
          { label: 'Unpaid', x: A4_W - M_X - 16, align: 'right' }
        ];
        drawTableHeader(cols);
        if (!shop.partyRows.length) {
          ctx.textAlign = 'center'; ctx.fillStyle = '#64748B'; ctx.font = `500 22px ${FONT}`;
          ctx.fillText('No customer activity in this period', A4_W / 2, y + 24);
        } else {
          shop.partyRows.forEach((pr, idx) => {
            ensureSpace(56, titleText, () => drawTableHeader(cols));
            const rh = pr.phone ? 56 : 46;
            if (idx % 2 === 1) { ctx.fillStyle = '#F8FCFD'; ctx.fillRect(M_X, y, CONTENT_W, rh); }
            ctx.textAlign = 'left'; ctx.fillStyle = '#062C54'; ctx.font = `700 20px ${FONT}`;
            ctx.fillText(pr.name, M_X + 14, y + 10, 560);
            if (pr.phone) {
              ctx.fillStyle = '#64748B'; ctx.font = `400 16px ${FONT}`;
              ctx.fillText(pr.phone, M_X + 14, y + 34);
            }
            ctx.textAlign = 'right'; ctx.font = `600 19.5px ${FONT}`;
            ctx.fillStyle = '#475569'; ctx.fillText(String(pr.bills), A4_W - M_X - 490, y + 13);
            ctx.fillStyle = '#062C54'; ctx.fillText(fmtRs(pr.billed), A4_W - M_X - 335, y + 13);
            ctx.fillStyle = '#047857'; ctx.fillText(fmtRs(pr.paid), A4_W - M_X - 180, y + 13);
            ctx.fillStyle = pr.unpaid > 0.01 ? '#BE123C' : '#15803D';
            ctx.fillText(pr.unpaid > 0.01 ? fmtRs(pr.unpaid) : '₹ 0', A4_W - M_X - 16, y + 13);
            y += rh;
            ctx.strokeStyle = '#E5E7EB'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(M_X, y); ctx.lineTo(A4_W - M_X, y); ctx.stroke();
          });
        }
      } else {
        // Shop Sales Summary & Day Book
        const modeText = `Payment Split:   UPI ${fmtRs(shop.modes.UPI)}   •   Cash ${fmtRs(shop.modes.CASH)}   •   Bank ${fmtRs(shop.modes.BANK)}${shop.modes.OTHER > 0.01 ? `   •   Other ${fmtRs(shop.modes.OTHER)}` : ''}`;
        ctx.textAlign = 'left'; ctx.fillStyle = '#334155'; ctx.font = `600 18.5px ${FONT}`;
        ctx.fillText(modeText, M_X, y);
        y += 34;

        const cols = [
          { label: 'Date', x: M_X + 14, align: 'left' },
          { label: 'Token', x: M_X + 150, align: 'left' },
          { label: 'Customer', x: M_X + 275, align: 'left' },
          { label: 'Total', x: A4_W - M_X - 280, align: 'right' },
          { label: 'Paid', x: A4_W - M_X - 145, align: 'right' },
          { label: 'Status', x: A4_W - M_X - 16, align: 'right' }
        ];
        drawTableHeader(cols);
        if (!shop.periodTxns.length) {
          ctx.textAlign = 'center'; ctx.fillStyle = '#64748B'; ctx.font = `500 22px ${FONT}`;
          ctx.fillText('No transactions in this period', A4_W / 2, y + 24);
        } else {
          shop.periodTxns.forEach((t, idx) => {
            ensureSpace(50, titleText, () => drawTableHeader(cols));
            const isPay = t.type === 'PAYMENT';
            if (isPay) { ctx.fillStyle = '#F0FDF4'; ctx.fillRect(M_X, y, CONTENT_W, 46); }
            else if (idx % 2 === 1) { ctx.fillStyle = '#F8FCFD'; ctx.fillRect(M_X, y, CONTENT_W, 46); }

            ctx.textAlign = 'left';
            ctx.fillStyle = '#334155'; ctx.font = `500 18.5px ${FONT}`;
            ctx.fillText(fmtDateShort(t.ymd), M_X + 14, y + 12);
            ctx.fillStyle = '#062C54'; ctx.font = `700 18.5px ${FONT}`;
            ctx.fillText(isPay ? 'PAY' : (t.tokenNo ? `#${caps(t.tokenNo)}` : '—'), M_X + 150, y + 12, 115);
            ctx.fillText(caps(t.partyName || 'CUSTOMER'), M_X + 275, y + 12, 430);

            ctx.textAlign = 'right'; ctx.font = `600 18.5px ${FONT}`;
            if (isPay) {
              ctx.fillStyle = '#64748B'; ctx.fillText('—', A4_W - M_X - 280, y + 12);
              ctx.fillStyle = '#047857'; ctx.fillText(`+${fmtRs(t.amount || 0)}`, A4_W - M_X - 145, y + 12);
              ctx.fillStyle = '#006978'; ctx.fillText('PAYMENT', A4_W - M_X - 16, y + 12);
            } else {
              const tot = round2(t.total || 0);
              const pd = round2(t.paid || 0);
              const st = t.status || deriveStatus(tot, pd);
              ctx.fillStyle = '#062C54'; ctx.fillText(fmtRs(tot), A4_W - M_X - 280, y + 12);
              ctx.fillStyle = pd > 0.01 ? '#047857' : '#94A3B8'; ctx.fillText(fmtRs(pd), A4_W - M_X - 145, y + 12);
              ctx.fillStyle = st === 'PAID' ? '#15803D' : (st === 'PARTIAL' ? '#0369A1' : '#BE123C');
              ctx.fillText(st, A4_W - M_X - 16, y + 12);
            }
            y += 46;
            ctx.strokeStyle = '#E5E7EB'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(M_X, y); ctx.lineTo(A4_W - M_X, y); ctx.stroke();
          });
        }
      }
    }

    // Draw thin timestamp footer + page numbers on every page
    const totalP = pages.length;
    pages.forEach((c, idx) => {
      const pctx = c.getContext('2d');
      const fy = A4_H - 52;
      pctx.strokeStyle = '#E2E8F0';
      pctx.lineWidth = 1;
      pctx.beginPath(); pctx.moveTo(M_X, fy - 12); pctx.lineTo(A4_W - M_X, fy - 12); pctx.stroke();

      pctx.textBaseline = 'top';
      pctx.fillStyle = '#94A3B8';
      pctx.font = `300 15px ${FONT}`;
      pctx.textAlign = 'left';
      pctx.fillText(`${stamp}  •  ${b.shopName}`, M_X, fy);
      pctx.textAlign = 'right';
      pctx.fillText(`Page ${idx + 1} of ${totalP}`, A4_W - M_X, fy);
    });

    return pages;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 300);
  }

  function getSanitizedPdfName() {
    let rawName = (document.getElementById('rep-filename')?.value || state.customFileName || buildDefaultFileName()).trim();
    rawName = rawName.replace(/[\\/:*?"<>|]+/g, '_').replace(/\.pdf$/i, '');
    return (rawName || 'AVM_Report') + '.pdf';
  }

  async function deliverPdfBlob(pdfBlob, finalName, shareMode) {
    const cleanTitle = finalName.replace(/\.pdf$/i, '');
    const shareText = `${getBranding().shopName} — ${cleanTitle.replace(/_/g, ' ')}`;
    const nativeApi = window.AppNativeShare || null;
    if (nativeApi && typeof nativeApi.isNative === 'function' && nativeApi.isNative()) {
      if (shareMode && typeof nativeApi.shareFile === 'function') {
        const res = await nativeApi.shareFile({
          blob: pdfBlob,
          fileName: finalName,
          title: cleanTitle,
          text: shareText,
          dialogTitle: 'Share PDF Report'
        });
        if (res.status === 'shared' || res.status === 'cancelled') return;
        if (res.status === 'missing_plugin') toast('Rebuild APK to enable PDF share');
        else if (res.status === 'error') toast(`Share failed: ${res.error}`);
        return;
      }
      if (!shareMode && typeof nativeApi.saveFile === 'function') {
        const res = await nativeApi.saveFile({
          blob: pdfBlob,
          fileName: finalName,
          title: cleanTitle,
          text: shareText
        });
        if (res.status === 'saved') toast(`Saved in ${res.path}`);
        else if (res.status === 'missing_plugin') toast('Rebuild APK to enable PDF save');
        else if (res.status === 'error') toast(`Save failed: ${res.error}`);
        return;
      }
    }
    if (shareMode && typeof File === 'function' && navigator.share) {
      const file = new File([pdfBlob], finalName, { type: 'application/pdf' });
      const canFiles = typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : true;
      if (canFiles) {
        try {
          await navigator.share({
            files: [file],
            title: cleanTitle,
            text: shareText
          });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
    }
    downloadBlob(pdfBlob, finalName);
    toast(`Downloaded ${finalName}`);
  }

  async function ensureReportHistoryLoaded(promptForShop) {
    const txSync = window.AppDB && AppDB.txnsSync;
    const dcSync = window.AppDB && AppDB.dcLotsSync;
    const { from, to } = getPeriodRange();

    if (state.section === 'CUSTOMER') {
      if (state.partyId && txSync && !txSync.hasPartyHistory(state.partyId)) {
        await txSync.loadPartyHistory(state.partyId);
      }
      return;
    }

    if (state.shopType === 'DC_PARTNER') {
      if (dcSync && !dcSync.hasAllHistory() && from < dcSync.getCutoffYmd() && !dcSync.isRangeLoaded(from)) {
        if (from === '0000-01-01') await dcSync.loadAllHistory();
        else await dcSync.loadOlderRange(from, to);
      }
      return;
    }

    if (txSync && !txSync.hasAllHistory() && from < txSync.getCutoffYmd() && !txSync.isRangeLoaded(from)) {
      if (!promptForShop || confirm('This report includes dates older than 60 days. Load older paid bills from Firebase first? (Cancel uses currently loaded bills only.)')) {
        if (from === '0000-01-01') await txSync.loadAllHistory();
        else await txSync.loadOlderRange(from, to);
      }
    }
  }

  async function openPdfPreviewModal() {
    if (state.section === 'CUSTOMER' && !state.partyId) {
      toast('Please select a customer first');
      return;
    }
    await ensureReportHistoryLoaded(true);
    const pvBtn = document.getElementById('rep-pv-pdf');
    const dlBtn = document.getElementById('rep-dl-pdf');
    const shBtn = document.getElementById('rep-sh-pdf');
    if (pvBtn) pvBtn.disabled = true;
    if (dlBtn) dlBtn.disabled = true;
    if (shBtn) shBtn.disabled = true;

    const finalName = getSanitizedPdfName();
    const bg = document.createElement('div');
    bg.className = 'rep-modal-bg';
    bg.style.zIndex = '10060';
    bg.innerHTML = `
      <div class="rep-prev-modal">
        <div class="rep-prev-head">
          <h4>PDF Preview • ${esc(finalName)}</h4>
          <button type="button" id="rpv-x" style="border:none;background:none;font-size:20px;color:#64748b;cursor:pointer;line-height:1;">✕</button>
        </div>
        <div class="rep-prev-body">
          <div id="rpv-loading" style="padding:40px 12px;color:#475569;font-size:13px;font-weight:600;">Rendering A4 PDF preview...</div>
          <img id="rpv-img" class="rep-prev-img" alt="Report PDF Preview" style="display:none;" />
          <div id="rpv-pager"></div>
        </div>
        <div class="rep-prev-foot">
          <button type="button" class="rep-btn navy" id="rpv-dl" disabled>↓ Download PDF</button>
          <button type="button" class="rep-btn primary" id="rpv-sh" disabled>Share PDF</button>
        </div>
      </div>
    `;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.querySelector('#rpv-x').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

    try {
      const canvases = await renderReportCanvases();
      const pdfBlob = buildPdfFromCanvases(canvases);
      const pageUrls = canvases.map(c => c.toDataURL('image/jpeg', 0.85));
      if (!bg.isConnected) return;

      let curPg = 0;
      const imgEl = bg.querySelector('#rpv-img');
      const loadEl = bg.querySelector('#rpv-loading');
      const pagerEl = bg.querySelector('#rpv-pager');
      const mDl = bg.querySelector('#rpv-dl');
      const mSh = bg.querySelector('#rpv-sh');

      function showPage() {
        imgEl.src = pageUrls[curPg];
        pagerEl.innerHTML = `
          <div class="rep-pager">
            <button type="button" class="rep-pg-btn" id="rpv-prev" ${curPg === 0 ? 'disabled' : ''}>‹ Prev</button>
            <span style="font-size:12.5px;font-weight:700;color:#062C54;">Page ${curPg + 1} / ${pageUrls.length}</span>
            <button type="button" class="rep-pg-btn" id="rpv-next" ${curPg >= pageUrls.length - 1 ? 'disabled' : ''}>Next ›</button>
          </div>`;
        pagerEl.querySelector('#rpv-prev').onclick = () => { if (curPg > 0) { curPg--; showPage(); } };
        pagerEl.querySelector('#rpv-next').onclick = () => { if (curPg < pageUrls.length - 1) { curPg++; showPage(); } };
      }

      showPage();
      loadEl.style.display = 'none';
      imgEl.style.display = 'block';
      mDl.disabled = false;
      mSh.disabled = false;

      mDl.onclick = () => deliverPdfBlob(pdfBlob, finalName, false);
      mSh.onclick = () => deliverPdfBlob(pdfBlob, finalName, true);
    } catch (err) {
      const loadEl = bg.querySelector('#rpv-loading');
      if (loadEl) loadEl.textContent = (err && err.message) || 'Could not generate preview';
    } finally {
      if (pvBtn) pvBtn.disabled = false;
      if (dlBtn) dlBtn.disabled = false;
      if (shBtn) shBtn.disabled = false;
    }
  }

  async function exportReportPDF(shareMode) {
    if (state.section === 'CUSTOMER' && !state.partyId) {
      toast('Please select a customer first');
      return;
    }
    await ensureReportHistoryLoaded(true);
    const pvBtn = document.getElementById('rep-pv-pdf');
    const dlBtn = document.getElementById('rep-dl-pdf');
    const shBtn = document.getElementById('rep-sh-pdf');
    if (pvBtn) pvBtn.disabled = true;
    if (dlBtn) dlBtn.disabled = true;
    if (shBtn) shBtn.disabled = true;
    toast('Generating PDF...');

    try {
      const canvases = await renderReportCanvases();
      const pdfBlob = buildPdfFromCanvases(canvases);
      const finalName = getSanitizedPdfName();
      await deliverPdfBlob(pdfBlob, finalName, shareMode);
    } catch (err) {
      toast((err && err.message) || 'Could not generate PDF');
    } finally {
      if (pvBtn) pvBtn.disabled = false;
      if (dlBtn) dlBtn.disabled = false;
      if (shBtn) shBtn.disabled = false;
    }
  }

  // --- Party Picker Modal for Customer Reports ---
  function openReportPartyPicker() {
    const bg = document.createElement('div');
    bg.className = 'rep-modal-bg';
    bg.innerHTML = `
      <div class="rep-modal">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <strong style="font-size:15px;color:var(--brand-navy,#062C54);">Select Customer</strong>
          <button type="button" id="rpp-x" style="border:none;background:none;font-size:19px;color:#64748b;cursor:pointer;">✕</button>
        </div>
        <input type="search" id="rpp-q" class="rep-inp" placeholder="Search name, phone or flat..." style="margin-bottom:8px;" />
        <div id="rpp-list" style="max-height:56vh;overflow-y:auto;"></div>
      </div>
    `;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.querySelector('#rpp-x').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

    const draw = () => {
      const q = (bg.querySelector('#rpp-q').value || '').trim().toLowerCase();
      const rows = (window.AppParties || []).filter(p => !q ||
        (p.name || '').toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q) ||
        (p.address || '').toLowerCase().includes(q));
      const el = bg.querySelector('#rpp-list');
      if (!rows.length) {
        el.innerHTML = '<div style="text-align:center;color:#64748b;font-size:12.5px;padding:18px 6px;">No matching customers</div>';
        return;
      }
      el.innerHTML = rows.map(p => {
        const bal = typeof window.getPartyBalance === 'function' ? round2(window.getPartyBalance(p.id)) : 0;
        return `
          <div style="padding:10px 8px;border-bottom:1px solid #eef4f6;cursor:pointer;" data-rpid="${esc(p.id)}">
            <div style="display:flex;justify-content:space-between;gap:8px;">
              <strong style="font-size:13px;color:var(--brand-navy,#062C54);">${esc(caps(p.name))}</strong>
              ${bal > 0.01 ? `<span style="font-size:11.5px;color:#be123c;font-weight:700;">Due ${fmtRs(bal)}</span>` : ''}
            </div>
            ${p.phone || p.address ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">${esc([p.phone, p.address ? caps(p.address) : ''].filter(Boolean).join(' • '))}</div>` : ''}
          </div>`;
      }).join('');
      el.querySelectorAll('[data-rpid]').forEach(r => {
        r.onclick = () => {
          state.partyId = r.dataset.rpid;
          state.fileNameEdited = false;
          state.customFileName = buildDefaultFileName();
          close();
          renderReportsBody();
        };
      });
    };

    bg.querySelector('#rpp-q').addEventListener('input', draw);
    draw();
  }

  // --- Main Reports Screen ---
  function openReportsScreen(opts = {}) {
    if (!canViewReports()) {
      toast('Owner access only');
      return;
    }
    if (opts.section) state.section = opts.section;
    if (opts.shopType) state.shopType = opts.shopType;
    if (opts.custType) state.custType = opts.custType;
    if (opts.partyId) {
      state.section = 'CUSTOMER';
      state.partyId = opts.partyId;
      if (window.AppDB && AppDB.txnsSync && !AppDB.txnsSync.hasPartyHistory(opts.partyId)) {
        AppDB.txnsSync.loadPartyHistory(opts.partyId).then(() => {
          if (state.open && state.section === 'CUSTOMER' && state.partyId === opts.partyId) {
            renderReportsBody();
          }
        });
      }
    }
    state.fileNameEdited = false;
    state.customFileName = buildDefaultFileName();
    state.open = true;

    AppActions.openScreen(`
      <div class="mod-header">
        <button class="mod-back" id="rep-back-btn">←</button>
        <div class="mod-title">REPORTS &amp; PDF</div>
      </div>
      <div class="mod-body" style="padding-bottom:44px;">
        <div class="rep-seg" id="rep-seg">
          <button type="button" class="rep-seg-btn" data-rs="SHOP">Shop Reports</button>
          <button type="button" class="rep-seg-btn" data-rs="CUSTOMER">Customer Reports</button>
        </div>
        <div id="rep-body"></div>
      </div>
    `);

    document.getElementById('rep-back-btn').onclick = () => {
      state.open = false;
      AppActions.closeScreen();
    };
    document.getElementById('rep-seg').onclick = (e) => {
      const b = e.target.closest('.rep-seg-btn');
      if (!b) return;
      state.section = b.dataset.rs;
      state.fileNameEdited = false;
      state.customFileName = buildDefaultFileName();
      renderReportsBody();
    };
    renderReportsBody();
  }

  function renderReportsBody() {
    document.querySelectorAll('#rep-seg .rep-seg-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.rs === state.section);
    });
    const host = document.getElementById('rep-body');
    if (!host) return;

    const { from: repFromYmd, to: repToYmd } = getPeriodRange();
    const txSync = window.AppDB && AppDB.txnsSync;
    const dcSync = window.AppDB && AppDB.dcLotsSync;
    let olderNoticeText = '';
    if (state.section === 'SHOP') {
      if (state.shopType === 'DC_PARTNER') {
        if (dcSync && !dcSync.hasAllHistory() && repFromYmd < dcSync.getCutoffYmd() && !dcSync.isRangeLoaded(repFromYmd)) {
          olderNoticeText = 'Older received DC lots (before ' + fmtDateShort(dcSync.getCutoffYmd()) + ') not loaded yet';
        }
      } else if (txSync && !txSync.hasAllHistory() && repFromYmd < txSync.getCutoffYmd() && !txSync.isRangeLoaded(repFromYmd)) {
        olderNoticeText = 'Older paid bills (before ' + fmtDateShort(txSync.getCutoffYmd()) + ') not loaded yet';
      }
    } else if (state.partyId && txSync && !txSync.hasPartyHistory(state.partyId)) {
      olderNoticeText = 'Tap Load to include older paid bills for this customer';
    }

    const dateCard = `
      <div class="rep-card">
        <h4>Time Period</h4>
        <div class="rep-chips" id="rep-presets">
          <button type="button" class="rep-chip ${state.preset === 'TODAY' ? 'active' : ''}" data-rp="TODAY">Today</button>
          <button type="button" class="rep-chip ${state.preset === 'WEEK' ? 'active' : ''}" data-rp="WEEK">Last 7 Days</button>
          <button type="button" class="rep-chip ${state.preset === 'THIS_MONTH' ? 'active' : ''}" data-rp="THIS_MONTH">This Month</button>
          <button type="button" class="rep-chip ${state.preset === 'LAST_MONTH' ? 'active' : ''}" data-rp="LAST_MONTH">Last Month</button>
          <button type="button" class="rep-chip ${state.preset === 'ALL' ? 'active' : ''}" data-rp="ALL">All Time</button>
        </div>
        <div class="rep-date-row">
          <div>
            <label class="rep-lbl" for="rep-from">From Date</label>
            <input type="date" id="rep-from" class="rep-inp" value="${esc(state.from)}" />
          </div>
          <div>
            <label class="rep-lbl" for="rep-to">To Date</label>
            <input type="date" id="rep-to" class="rep-inp" value="${esc(state.to)}" />
          </div>
        </div>
        ${olderNoticeText ? `
          <div class="rep-hist-bar">
            <span>${esc(olderNoticeText)}</span>
            <button type="button" class="rep-hist-btn" id="rep-load-older">Load Data</button>
          </div>` : ''}
      </div>`;

    let middleHtml = '';
    if (state.section === 'SHOP') {
      const outlets = getOutletsList();
      if (outlets.length <= 1 || (state.outlet !== 'ALL' && !outlets.includes(state.outlet))) {
        state.outlet = 'ALL';
      }
      const outletStripHtml = outlets.length > 1
        ? `<div class="rep-chips" id="rep-outlets" style="margin-bottom:10px;">
            <button type="button" class="rep-out-chip ${state.outlet === 'ALL' ? 'active' : ''}" data-ro="ALL">All Shops</button>
            ${outlets.map(o => `<button type="button" class="rep-out-chip ${state.outlet === o ? 'active' : ''}" data-ro="${esc(o)}">${esc(o)}</button>`).join('')}
          </div>`
        : '';

      let kpisHtml = '';
      let salesBarHtml = '';
      let listHtml = '';

      if (state.shopType === 'DC_PARTNER') {
        const dc = buildDcPartnerData();
        kpisHtml = `
          <div class="rep-kpis">
            <div class="rep-kpi"><small>Sent (${dc.totalLots} Lots)</small><strong>${dc.totalSentPcs} pcs</strong></div>
            <div class="rep-kpi"><small>Still Out</small><strong style="color:${dc.totalStillOutPcs > 0.01 ? '#BE123C' : '#15803D'};">${dc.totalStillOutPcs} pcs</strong></div>
            <div class="rep-kpi"><small>Returns</small><strong style="color:#C2410C;">${dc.totalReturnPcs} pcs</strong></div>
          </div>`;
        listHtml = dc.partners.length
          ? dc.partners.map(pr => `
              <div class="rep-row">
                <div>
                  <div class="rep-row-main">${esc(pr.name)}</div>
                  <div class="rep-row-sub">${pr.lots} lot(s) • Sent <strong>${pr.sentPcs}</strong> • Rec <strong>${pr.recPcs}</strong>${pr.returnPcs > 0.01 ? ` • <span style="color:#C2410C;font-weight:700;">Ret ${pr.returnPcs}</span>` : ''}</div>
                </div>
                <div class="rep-row-amt">
                  <span style="color:${pr.stillOutPcs > 0.01 ? '#BE123C' : '#15803D'};">${pr.stillOutPcs > 0.01 ? `${pr.stillOutPcs} Out` : 'All Rec ✓'}</span>
                  ${pr.pendingLots > 0 ? `<div style="font-size:10px;color:#BE123C;">${pr.pendingLots} pending lot(s)</div>` : ''}
                </div>
              </div>`).join('')
          : '<div style="text-align:center;color:#64748b;font-size:12px;padding:18px;">No dryclean lots in this period</div>';
      } else {
        const shop = buildShopData();
        kpisHtml = `
          <div class="rep-kpis">
            <div class="rep-kpi"><small>Total Sales</small><strong>${fmtRs(shop.totalSales)}</strong></div>
            <div class="rep-kpi"><small>Collected</small><strong style="color:#047857;">${fmtRs(shop.totalCollected)}</strong></div>
            <div class="rep-kpi"><small>Unpaid</small><strong style="color:#BE123C;">${fmtRs(shop.totalUnpaid)}</strong></div>
          </div>`;

        if (state.shopType === 'ITEMS') {
          listHtml = shop.topItems.length
            ? shop.topItems.map((it, i) => `
                <div class="rep-row">
                  <div>
                    <div class="rep-row-main">${i + 1}. ${esc(it.name)}</div>
                    <div class="rep-row-sub">${esc(it.category || 'SERVICE')} • <strong>${it.qty} pcs</strong> sold</div>
                  </div>
                  <div class="rep-row-amt">${fmtRs(it.rev)}</div>
                </div>`).join('')
            : '<div style="text-align:center;color:#64748b;font-size:12px;padding:18px;">No items sold in this period</div>';
        } else if (state.shopType === 'PARTY_WISE') {
          listHtml = shop.partyRows.length
            ? shop.partyRows.map(pr => `
                <div class="rep-row">
                  <div>
                    <div class="rep-row-main">${esc(pr.name)}</div>
                    <div class="rep-row-sub">${pr.bills} bill(s) • Paid ${fmtRs(pr.paid)}</div>
                  </div>
                  <div class="rep-row-amt">
                    ${fmtRs(pr.billed)}
                    ${pr.unpaid > 0.01 ? `<div style="font-size:10.5px;color:#BE123C;">Unpaid ${fmtRs(pr.unpaid)}</div>` : '<div style="font-size:10.5px;color:#15803D;">Settled</div>'}
                  </div>
                </div>`).join('')
            : '<div style="text-align:center;color:#64748b;font-size:12px;padding:18px;">No party sales in this period</div>';
        } else {
          const sc = shop.statusCounts || { ALL: 0, PAID: 0, UNPAID: 0, PARTIAL: 0 };
          salesBarHtml = `
            <div class="rep-sales-bar">
              <div class="rep-st-pills" id="rep-sale-status">
                <button type="button" class="rep-st-pill ${state.saleStatus === 'ALL' ? 'active' : ''}" data-ss="ALL">All (${sc.ALL})</button>
                <button type="button" class="rep-st-pill UNPAID ${state.saleStatus === 'UNPAID' ? 'active' : ''}" data-ss="UNPAID">Unpaid (${sc.UNPAID})</button>
                <button type="button" class="rep-st-pill PARTIAL ${state.saleStatus === 'PARTIAL' ? 'active' : ''}" data-ss="PARTIAL">Partial (${sc.PARTIAL})</button>
                <button type="button" class="rep-st-pill PAID ${state.saleStatus === 'PAID' ? 'active' : ''}" data-ss="PAID">Paid (${sc.PAID})</button>
              </div>
              <select id="rep-sale-sort" class="rep-sort-sel" aria-label="Sort sales">
                <option value="DATE_DESC" ${state.saleSort === 'DATE_DESC' ? 'selected' : ''}>Sort: Latest</option>
                <option value="UNPAID_FIRST" ${state.saleSort === 'UNPAID_FIRST' ? 'selected' : ''}>Sort: Unpaid First</option>
                <option value="PAID_FIRST" ${state.saleSort === 'PAID_FIRST' ? 'selected' : ''}>Sort: Paid First</option>
                <option value="AMT_DESC" ${state.saleSort === 'AMT_DESC' ? 'selected' : ''}>Sort: Highest ₹</option>
              </select>
            </div>`;
          listHtml = shop.periodTxns.length
            ? shop.periodTxns.map(t => {
                const isPay = t.type === 'PAYMENT';
                const st = isPay ? 'PAYMENT' : (t._st || t.status || deriveStatus(t.total, t.paid));
                const stCol = st === 'PAID' ? '#15803D' : (st === 'PARTIAL' ? '#0369A1' : (st === 'PAYMENT' ? '#006978' : '#BE123C'));
                return `
                  <div class="rep-row">
                    <div>
                      <div class="rep-row-main">${esc(caps(t.partyName || 'CUSTOMER'))} ${!isPay && t.tokenNo ? `• #${esc(caps(t.tokenNo))}` : ''}</div>
                      <div class="rep-row-sub">${fmtDateShort(t.ymd)} • <strong style="color:${stCol};">${isPay ? 'PAYMENT (' + esc(caps(t.paymentMode || 'CASH')) + ')' : esc(st)}</strong></div>
                    </div>
                    <div class="rep-row-amt" style="color:${isPay ? '#047857' : '#062C54'};">${isPay ? '+ ' + fmtRs(t.amount) : fmtRs(t.total)}</div>
                  </div>`;
              }).join('')
            : '<div style="text-align:center;color:#64748b;font-size:12px;padding:18px;">No matching transactions in this period</div>';
        }
      }

      middleHtml = `
        <div class="rep-card">
          <h4>Shop Report Type</h4>
          ${outletStripHtml}
          <div class="rep-type-row cols-2" id="rep-shop-types">
            <button type="button" class="rep-type-btn ${state.shopType === 'SALES' ? 'active' : ''}" data-st="SALES">Sales &amp; Day Book</button>
            <button type="button" class="rep-type-btn ${state.shopType === 'ITEMS' ? 'active' : ''}" data-st="ITEMS">Most Sold Items</button>
            <button type="button" class="rep-type-btn ${state.shopType === 'PARTY_WISE' ? 'active' : ''}" data-st="PARTY_WISE">Party-Wise Report</button>
            <button type="button" class="rep-type-btn ${state.shopType === 'DC_PARTNER' ? 'active' : ''}" data-st="DC_PARTNER">DC Partner Settlement</button>
          </div>
          ${salesBarHtml}
          ${kpisHtml}
          <div class="rep-list">${listHtml}</div>
        </div>`;
    } else {
      const party = window.AppParties.find(p => p.id === state.partyId);
      const cdata = party ? buildCustomerData(party.id) : null;

      let previewList = '';
      if (!cdata) {
        previewList = '<div style="text-align:center;color:#64748b;font-size:12.5px;padding:20px 8px;">Tap above to select a customer and preview their statement</div>';
      } else if (state.custType === 'ITEMS_BOUGHT') {
        previewList = cdata.itemsBought.length
          ? `<div class="rep-list">${cdata.itemsBought.map((it, i) => `
              <div class="rep-row">
                <div>
                  <div class="rep-row-main">${i + 1}. ${esc(it.name)}</div>
                  <div class="rep-row-sub">${it.qty} pcs • ${esc(it.category || 'SERVICE')}</div>
                </div>
                <div class="rep-row-amt">${fmtRs(it.rev)}</div>
              </div>`).join('')}</div>`
          : '<div style="text-align:center;color:#64748b;font-size:12px;padding:16px;">No items billed in this period</div>';
      } else {
        const showItems = state.opts.includeItems && !state.opts.includeTotalsOnly;
        previewList = cdata.entries.length
          ? `<div class="rep-list">${cdata.entries.map(t => {
              const isPay = t.type === 'PAYMENT';
              const itemsTxt = (!isPay && t.archived)
                ? 'Archived summary (item details cleared)'
                : ((!isPay && showItems && Array.isArray(t.items))
                  ? t.items.map(i => `${caps(i.name)} (${round2(i.qty)}×₹${round2(i.rate)})`).join(', ')
                  : '');
              const st = !isPay ? (t.status || deriveStatus(t.total, t.paid)) : 'PAYMENT';
              return `
                <div class="rep-row">
                  <div style="min-width:0;">
                    <div class="rep-row-main">${fmtDateShort(t.ymd)} • ${isPay ? 'Payment Received' : (t.tokenNo ? '#' + esc(caps(t.tokenNo)) : 'Bill')} ${!isPay && state.opts.includeStatus ? `<span style="font-size:10px;color:${st === 'PAID' ? '#15803D' : '#BE123C'};">[${st}]</span>` : ''}</div>
                    ${itemsTxt ? `<div class="rep-row-sub">${esc(itemsTxt)}</div>` : ''}
                  </div>
                  <div class="rep-row-amt" style="color:${isPay ? '#047857' : '#062C54'};">
                    ${isPay ? '+ ' + fmtRs(t.amount) : fmtRs(t.total)}
                    ${!isPay && round2(t.total - t.paid) > 0.01 ? `<div style="font-size:10px;color:#BE123C;">Due ${fmtRs(t.total - t.paid)}</div>` : ''}
                  </div>
                </div>`;
            }).join('')}</div>`
          : '<div style="text-align:center;color:#64748b;font-size:12px;padding:16px;">No entries in this period</div>';
      }

      const summaryHtml = cdata ? `
        <div class="rep-simple-box">
          <div class="rep-simple-line"><span>${cdata.prevBal < -0.01 ? 'Previous Advance' : 'Previous Pending'}</span><span>${cdata.prevBal < 0 ? '- ' : ''}${fmtRs(cdata.prevBal)}</span></div>
          <div class="rep-simple-line"><span>+ New Bills (${cdata.periodBillCount})</span><span>${fmtRs(cdata.periodBilled)}</span></div>
          <div class="rep-simple-line" style="color:#047857;"><span>− Total Paid</span><span>${fmtRs(cdata.periodPaid)}</span></div>
          <div class="rep-simple-line final">
            <span>${cdata.closingBal > 0.01 ? 'Final Amount To Pay' : (cdata.closingBal < -0.01 ? 'Advance Balance' : 'Final Balance')}</span>
            <span style="color:${cdata.closingBal > 0.01 ? '#BE123C' : '#15803D'};">${cdata.closingBal > 0.01 ? fmtRs(cdata.closingBal) : (cdata.closingBal < -0.01 ? fmtRs(cdata.closingBal) : '₹ 0 (PAID)')}</span>
          </div>
        </div>` : '';

      middleHtml = `
        <div class="rep-card">
          <h4>Customer Statement</h4>
          <button type="button" class="rep-party-pick ${party ? 'selected' : ''}" id="rep-pick-party">
            <div>
              <strong style="font-size:13.5px;color:var(--brand-navy,#062C54);">${party ? esc(caps(party.name)) : 'Tap to select customer...'}</strong>
              ${party && (party.phone || party.address) ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">${esc([party.phone, party.address ? caps(party.address) : ''].filter(Boolean).join(' • '))}</div>` : ''}
            </div>
            <span style="font-size:12px;color:var(--brand-teal,#0097A7);font-weight:700;">${party ? 'Change' : 'Select ›'}</span>
          </button>

          <div class="rep-type-row" id="rep-cust-types">
            <button type="button" class="rep-type-btn ${state.custType === 'STATEMENT' ? 'active' : ''}" data-ct="STATEMENT">Full Statement</button>
            <button type="button" class="rep-type-btn ${state.custType === 'UNPAID_ONLY' ? 'active' : ''}" data-ct="UNPAID_ONLY">Unpaid Bills Only</button>
            <button type="button" class="rep-type-btn ${state.custType === 'ITEMS_BOUGHT' ? 'active' : ''}" data-ct="ITEMS_BOUGHT">Items Summary</button>
          </div>

          ${state.custType !== 'ITEMS_BOUGHT' ? `
            <div style="margin-bottom:10px;">
              <span class="rep-lbl">Include in PDF</span>
              <div class="rep-opt-grid" id="rep-opt-grid">
                <span class="rep-opt-pill locked">✓ Basic Details</span>
                <button type="button" class="rep-opt-pill ${state.opts.includeItems && !state.opts.includeTotalsOnly ? 'on' : ''}" data-opt="includeItems">${state.opts.includeItems && !state.opts.includeTotalsOnly ? '✓ ' : ''}Item Details</button>
                <button type="button" class="rep-opt-pill ${state.opts.includeTotalsOnly ? 'on' : ''}" data-opt="includeTotalsOnly">${state.opts.includeTotalsOnly ? '✓ ' : ''}Totals Only</button>
                <button type="button" class="rep-opt-pill ${state.opts.includeStatus ? 'on' : ''}" data-opt="includeStatus">${state.opts.includeStatus ? '✓ ' : ''}Payment Status</button>
                ${state.custType === 'STATEMENT' ? `<button type="button" class="rep-opt-pill ${state.opts.includePayments ? 'on' : ''}" data-opt="includePayments">${state.opts.includePayments ? '✓ ' : ''}Payment-In Entries</button>` : ''}
              </div>
            </div>` : ''}

          ${previewList}
          ${summaryHtml}
        </div>`;
    }

    const exportCard = `
      <div class="rep-card">
        <h4>Export Branded PDF</h4>
        <label class="rep-lbl" for="rep-filename">PDF File Name (editable)</label>
        <input type="text" id="rep-filename" class="rep-inp" value="${esc(state.customFileName || buildDefaultFileName())}" placeholder="File name without .pdf" />
        <button type="button" class="rep-btn teal" id="rep-pv-pdf" style="width:100%;margin-top:10px;">👁 Preview PDF (Page by Page)</button>
        <div class="rep-export-bar">
          <button type="button" class="rep-btn navy" id="rep-dl-pdf">↓ Download PDF</button>
          <button type="button" class="rep-btn primary" id="rep-sh-pdf">Share PDF</button>
        </div>
      </div>`;

    host.innerHTML = dateCard + middleHtml + exportCard;

    const loadOlderBtn = host.querySelector('#rep-load-older');
    if (loadOlderBtn) {
      loadOlderBtn.onclick = async () => {
        loadOlderBtn.disabled = true;
        loadOlderBtn.textContent = 'Loading...';
        await ensureReportHistoryLoaded(false);
        renderReportsBody();
      };
    }

    // Bind Date Presets & Calendars
    host.querySelector('#rep-presets').onclick = (e) => {
      const b = e.target.closest('.rep-chip');
      if (!b) return;
      applyPreset(b.dataset.rp);
      renderReportsBody();
    };
    host.querySelector('#rep-from').onchange = (e) => {
      state.from = e.target.value;
      state.preset = 'CUSTOM';
      if (!state.fileNameEdited) state.customFileName = buildDefaultFileName();
      renderReportsBody();
    };
    host.querySelector('#rep-to').onchange = (e) => {
      state.to = e.target.value;
      state.preset = 'CUSTOM';
      if (!state.fileNameEdited) state.customFileName = buildDefaultFileName();
      renderReportsBody();
    };

    // Bind Shop or Customer controls
    const outWrap = host.querySelector('#rep-outlets');
    if (outWrap) {
      outWrap.onclick = (e) => {
        const b = e.target.closest('.rep-out-chip');
        if (!b) return;
        state.outlet = b.dataset.ro;
        state.fileNameEdited = false;
        state.customFileName = buildDefaultFileName();
        renderReportsBody();
      };
    }

    const stWrap = host.querySelector('#rep-shop-types');
    if (stWrap) {
      stWrap.onclick = (e) => {
        const b = e.target.closest('.rep-type-btn');
        if (!b) return;
        state.shopType = b.dataset.st;
        state.fileNameEdited = false;
        state.customFileName = buildDefaultFileName();
        renderReportsBody();
      };
    }

    const ssWrap = host.querySelector('#rep-sale-status');
    if (ssWrap) {
      ssWrap.onclick = (e) => {
        const b = e.target.closest('.rep-st-pill');
        if (!b) return;
        state.saleStatus = b.dataset.ss;
        state.fileNameEdited = false;
        state.customFileName = buildDefaultFileName();
        renderReportsBody();
      };
    }

    const sortSel = host.querySelector('#rep-sale-sort');
    if (sortSel) {
      sortSel.onchange = (e) => {
        state.saleSort = e.target.value;
        renderReportsBody();
      };
    }

    const pickPartyBtn = host.querySelector('#rep-pick-party');
    if (pickPartyBtn) pickPartyBtn.onclick = openReportPartyPicker;

    const ctWrap = host.querySelector('#rep-cust-types');
    if (ctWrap) {
      ctWrap.onclick = (e) => {
        const b = e.target.closest('.rep-type-btn');
        if (!b) return;
        state.custType = b.dataset.ct;
        state.fileNameEdited = false;
        state.customFileName = buildDefaultFileName();
        renderReportsBody();
      };
    }

    const optWrap = host.querySelector('#rep-opt-grid');
    if (optWrap) {
      optWrap.onclick = (e) => {
        const b = e.target.closest('[data-opt]');
        if (!b) return;
        const k = b.dataset.opt;
        if (k === 'includeTotalsOnly') {
          state.opts.includeTotalsOnly = !state.opts.includeTotalsOnly;
          if (state.opts.includeTotalsOnly) state.opts.includeItems = false;
        } else if (k === 'includeItems') {
          state.opts.includeItems = !state.opts.includeItems;
          if (state.opts.includeItems) state.opts.includeTotalsOnly = false;
        } else {
          state.opts[k] = !state.opts[k];
        }
        renderReportsBody();
      };
    }

    const fnInp = host.querySelector('#rep-filename');
    if (fnInp) {
      fnInp.oninput = (e) => {
        state.customFileName = e.target.value;
        state.fileNameEdited = true;
      };
    }

    host.querySelector('#rep-pv-pdf').onclick = () => openPdfPreviewModal();
    host.querySelector('#rep-dl-pdf').onclick = () => exportReportPDF(false);
    host.querySelector('#rep-sh-pdf').onclick = () => exportReportPDF(true);
  }

  // --- Wire Actions & Menu Card ---
  ['sale-report', 'open-sale-report', 'open-reports', 'open-day-book', 'open-all-txns', 'open-pnl', 'open-balance-sheet', 'open-billwise-pnl'].forEach(act => {
    AppActions.register(act, () => openReportsScreen({ section: 'SHOP', shopType: 'SALES' }));
  });

  window.AppReports = {
    openShopReports: (shopType = 'SALES') => openReportsScreen({ section: 'SHOP', shopType }),
    openCustomerStatement: (partyId = '') => openReportsScreen({ section: 'CUSTOMER', custType: 'STATEMENT', partyId })
  };

  function injectMenuCard() {
    const menuTab = document.getElementById('tab-menu');
    if (menuTab && !document.getElementById('rep-menu-card')) {
      const card = document.createElement('div');
      card.id = 'rep-menu-card';
      card.className = 'rep-menu-card owner-only';
      card.innerHTML = `
        <div>
          <strong style="font-size:14px;color:var(--brand-navy,#062C54);">Reports &amp; PDF Statements</strong>
          <div style="font-size:11.5px;color:#64748b;margin-top:2px;">Shop Sales • Most Sold Items • Party-Wise • Customer PDF</div>
        </div>
        <span style="font-size:18px;color:var(--brand-teal,#0097A7);font-weight:700;">›</span>
      `;
      menuTab.prepend(card);
      card.onclick = () => openReportsScreen({ section: 'SHOP' });
    }
  }

  if (AppDB.txnsSync) {
    AppDB.txnsSync.onChange(() => {
      if (state.open && !(state.section === 'SHOP' && state.shopType === 'DC_PARTNER')) {
        renderReportsBody();
      }
    });
  }
  if (AppDB.dcLotsSync) {
    AppDB.dcLotsSync.onChange(() => {
      if (state.open && state.section === 'SHOP' && state.shopType === 'DC_PARTNER') {
        renderReportsBody();
      }
    });
  } else if (AppDB.db) {
    AppDB.db.collection('billing_dc_lots').onSnapshot((snap) => {
      window.AppDcLots = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (state.open && state.section === 'SHOP' && state.shopType === 'DC_PARTNER') {
        renderReportsBody();
      }
    }, () => {});
  }
  if (AppDB.metaSync && typeof AppDB.metaSync.onDoc === 'function') {
    AppDB.metaSync.onDoc('outlets', () => {
      if (state.open && state.section === 'SHOP') renderReportsBody();
    });
  } else if (AppDB.collections.meta) {
    AppDB.collections.meta.doc('outlets').onSnapshot(() => {
      if (state.open && state.section === 'SHOP') renderReportsBody();
    }, () => {});
  }

  setTimeout(injectMenuCard, 250);
  setTimeout(injectMenuCard, 1000);
})();
