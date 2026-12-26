(function () {
  if (window.__posModuleLoaded) return;
  window.__posModuleLoaded = true;

  window.AppItems = window.AppItems || [];
  window.AppParties = window.AppParties || [];
  window.AppTxns = window.AppTxns || [];

  const LOGO_CACHE_KEY = 'avm_brand_logo';
  const SHOP_CACHE_KEY = 'avm_shop_info';

  let cachedShop = {};
  try { cachedShop = JSON.parse(localStorage.getItem(SHOP_CACHE_KEY) || '{}') || {}; } catch { cachedShop = {}; }

  const DEFAULT_SHOP_NAME = 'Professional Laundrywala 01';
  const DEFAULT_ADDRESS = 'Shop 02, Besides Rockfit GYM, Chovisawadi, Opp Chovisawadi Bus Stop, Pune-412105';
  const DEFAULT_PHONE = '8530016003';
  const DEFAULT_EMAIL = 'avmprolaundrywala.charholi@gmail.com';
  const DEFAULT_SIGN_LABEL = 'For Professional Laundrywala';
  const DEFAULT_TERMS = [
    '1. Dryclean clothes require atleast 5 working days to get ready.',
    '2. No guarantee for stone-work, Tikli and Moti.',
    '3. Any Damage payable is 50% of cost, maximum upto Rs.1,000/-.'
  ].join('\n');
  const DEFAULT_READY_MSG = [
    'Hello *{name}*,',
    '',
    'Your clothes (Token: *{token}*) are *READY* to be collected at *{shop}*!',
    '',
    'Bill Total: {total}',
    'Pending Amount: *{due}*',
    '',
    'Address: {address}',
    '',
    'Please collect at your convenience. Thank you!'
  ].join('\n');
  const DEFAULT_REMIND_MSG = [
    'Hello *{name}*,',
    '',
    'This is a friendly reminder from *{shop}* regarding your pending balance of *{due}*.',
    '',
    'Unpaid Bills: {tokens}',
    'UPI ID: {upi}',
    '',
    'Please pay via the attached QR or UPI at your convenience. Thank you!'
  ].join('\n');
  const DEFAULT_BILL_MSG = [
    'Thank you *{name}* for choosing *{shop}*!',
    '',
    '*Service Bill (Token: {token})*',
    'Date: {date}',
    '----------------------------',
    '{items}',
    '----------------------------',
    '*Total: {total}*',
    'Paid: {paid} | Due: *{due}*',
    '',
    'We appreciate your business!'
  ].join('\n');

  window.AppBranding = {
    logo: localStorage.getItem(LOGO_CACHE_KEY) || '',
    shopName: cachedShop.shopName || DEFAULT_SHOP_NAME,
    address: cachedShop.address || DEFAULT_ADDRESS,
    phone: cachedShop.phone || DEFAULT_PHONE,
    email: cachedShop.email || DEFAULT_EMAIL,
    signLabel: cachedShop.signLabel || DEFAULT_SIGN_LABEL,
    upiId: cachedShop.upiId || '',
    qrImage: cachedShop.qrImage || '',
    signature: cachedShop.signature || '',
    terms: (typeof cachedShop.terms === 'string' && cachedShop.terms.trim()) ? cachedShop.terms : DEFAULT_TERMS,
    readyMsgTemplate: (typeof cachedShop.readyMsgTemplate === 'string' && cachedShop.readyMsgTemplate.trim()) ? cachedShop.readyMsgTemplate : DEFAULT_READY_MSG,
    billMsgTemplate: (typeof cachedShop.billMsgTemplate === 'string' && cachedShop.billMsgTemplate.trim()) ? cachedShop.billMsgTemplate : DEFAULT_BILL_MSG,
    billShareMode: cachedShop.billShareMode || 'DIRECT_TEXT',
    remindMsgTemplate: (typeof cachedShop.remindMsgTemplate === 'string' && cachedShop.remindMsgTemplate.trim()) ? cachedShop.remindMsgTemplate : DEFAULT_REMIND_MSG,
    remindImage: typeof cachedShop.remindImage === 'string' ? cachedShop.remindImage : '',
    remindShareMode: cachedShop.remindShareMode || 'COPY_IMAGE_DIRECT'
  };

  function persistBrandingCache() {
    try {
      const b = window.AppBranding;
      localStorage.setItem(SHOP_CACHE_KEY, JSON.stringify({
        shopName: b.shopName,
        address: b.address,
        phone: b.phone,
        email: b.email,
        signLabel: b.signLabel,
        upiId: b.upiId,
        qrImage: b.qrImage,
        signature: b.signature,
        terms: b.terms,
        readyMsgTemplate: b.readyMsgTemplate,
        billMsgTemplate: b.billMsgTemplate,
        billShareMode: b.billShareMode,
        remindMsgTemplate: b.remindMsgTemplate,
        remindImage: b.remindImage,
        remindShareMode: b.remindShareMode
      }));
    } catch {}
  }
  window.AppCounters = window.AppCounters || { lastBillNo: 0, byOutlet: {} };
  if (!window.AppCounters.byOutlet || typeof window.AppCounters.byOutlet !== 'object') {
    window.AppCounters.byOutlet = {};
  }

  const PDF_ITEM_THRESHOLD = 15; // Switch to multi-page A4 PDF when UNIQUE item rows > 15 (not total qty)
  const OUTLETS_CACHE_KEY = 'avm_outlets_v1';
  const DEFAULT_OUTLETS = ['AVM 1', 'AVM 2'];

  function loadCachedOutlets() {
    try {
      const raw = JSON.parse(localStorage.getItem(OUTLETS_CACHE_KEY) || 'null');
      if (raw && Array.isArray(raw.list) && raw.list.length) {
        const list = Array.from(new Set(raw.list.map(x => String(x || '').trim().toUpperCase()).filter(Boolean)));
        const def = String(raw.defaultOutlet || list[0] || 'AVM 1').trim().toUpperCase();
        return { list, defaultOutlet: list.includes(def) ? def : list[0] };
      }
    } catch {}
    return { list: DEFAULT_OUTLETS.slice(), defaultOutlet: 'AVM 1' };
  }

  const initOutlets = loadCachedOutlets();
  window.AppOutlets = {
    list: initOutlets.list,
    defaultOutlet: initOutlets.defaultOutlet,
    getAll: function () {
      const cleaned = Array.from(new Set((this.list || []).map(x => String(x || '').trim().toUpperCase()).filter(Boolean)));
      return cleaned.length ? cleaned : DEFAULT_OUTLETS.slice();
    },
    getDefault: function () {
      const all = this.getAll();
      const def = String(this.defaultOutlet || '').trim().toUpperCase();
      return (def && all.includes(def)) ? def : all[0];
    },
    save: async function (newList, newDefault) {
      const cleaned = Array.from(new Set((newList || []).map(x => String(x || '').trim().toUpperCase()).filter(Boolean)));
      if (!cleaned.length) cleaned.push('AVM 1');
      const def = String(newDefault || this.defaultOutlet || cleaned[0]).trim().toUpperCase();
      const finalDef = cleaned.includes(def) ? def : cleaned[0];
      this.list = cleaned;
      this.defaultOutlet = finalDef;
      try {
        localStorage.setItem(OUTLETS_CACHE_KEY, JSON.stringify({ list: cleaned, defaultOutlet: finalDef }));
      } catch {}
      if (window.AppDB && AppDB.collections && AppDB.collections.meta && navigator.onLine) {
        await AppDB.collections.meta.doc('outlets').set(
          { list: cleaned, defaultOutlet: finalDef, updatedAt: AppDB.serverTimestamp() },
          { merge: true }
        );
      }
      return { list: cleaned, defaultOutlet: finalDef };
    }
  };

  function shouldUseBillPdf(txn) {
    return Boolean(txn && Array.isArray(txn.items) && txn.items.length > PDF_ITEM_THRESHOLD);
  }
  function formatTokenWithOutlet(tokenNo, outlet) {
    const tok = caps(tokenNo || '').trim();
    const out = caps(outlet || '').trim();
    if (tok && out) return `${tok}  •  ${out}`;
    return tok || out || '';
  }

  const SHOW_TODAY_KEY = 'avm_show_today_strip';
  let showTodayStrip = localStorage.getItem(SHOW_TODAY_KEY) === '1';
  const SHOW_DC_BAR_KEY = 'avm_show_dc_bar';
  let showDcBar = localStorage.getItem(SHOW_DC_BAR_KEY) === '1';
  let txnFilter = 'ALL';
  let outletFilter = 'ALL';
  let filtersOpen = false;
  let activeTxnId = null;
  let searchBound = false;
  const HOME_PAGE_SIZE = 30;
  let homeDisplayLimit = HOME_PAGE_SIZE;
  const togglingIds = new Set();
  let activePosLeaveCleanup = null;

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
  function caps(str) {
    return String(str == null ? '' : str).toUpperCase();
  }
  function getUnlinkedPayAmt(t) {
    if (!t || t.type !== 'PAYMENT') return 0;
    if (t.unlinkedAmount != null) return round2(t.unlinkedAmount);
    return round2(Number(t.amount || 0) - Number(t.linkedAmount || 0));
  }
  function hasLinkedPaymentForBill(billId) {
    return window.AppTxns.some(t =>
      t.type === 'PAYMENT' &&
      Array.isArray(t.linkedBills) &&
      t.linkedBills.some(lb => lb && lb.txnId === billId && Number(lb.applied || 0) > 0.01)
    );
  }
  function fallbackComputeLinkedCredits(list) {
    if (typeof window.computeLinkedCredits === 'function') return window.computeLinkedCredits(list);
    const billCap = {};
    const billLinkedUsed = {};
    list.forEach(t => {
      if (t.type !== 'PAYMENT') {
        billCap[t.id] = Math.max(0, round2(Number(t.paid || 0)));
        billLinkedUsed[t.id] = 0;
      }
    });
    list.filter(t => t.type === 'PAYMENT').forEach(p => {
      if (Array.isArray(p.linkedBills)) {
        p.linkedBills.forEach(lb => {
          const applied = Math.max(0, round2(Number(lb.applied || 0)));
          if (applied <= 0.01 || !Object.prototype.hasOwnProperty.call(billCap, lb.txnId)) return;
          const take = Math.min(billCap[lb.txnId], applied);
          billCap[lb.txnId] = round2(billCap[lb.txnId] - take);
          billLinkedUsed[lb.txnId] = round2((billLinkedUsed[lb.txnId] || 0) + take);
        });
      }
    });
    return { billLinkedUsed };
  }

  function getPosCategories() {
    if (window.AppCategories && typeof window.AppCategories.getAll === 'function') {
      return window.AppCategories.getAll();
    }
    const set = new Set(['IRON ONLY', 'DRYCLEAN', 'WASH & IRON', 'WASH & FOLD', 'STEAM PRESS', 'OTHER']);
    (window.AppItems || []).forEach(it => { if (it.category) set.add(caps(it.category).trim()); });
    return Array.from(set);
  }

  function getPosDefaultCategory() {
    if (window.AppCategories && typeof window.AppCategories.getDefaultForPos === 'function') {
      return window.AppCategories.getDefaultForPos();
    }
    const hasIron = (window.AppItems || []).some(it => caps(it.category).trim() === 'IRON ONLY');
    return hasIron ? 'IRON ONLY' : 'ALL';
  }

  function getPosCatStyle(catName) {
    if (typeof window.getCategoryStyle === 'function') return window.getCategoryStyle(catName);
    return { bg: '#E0F7FA', border: '#4DD0E1', text: '#006064', dot: '#0097A7' };
  }

  function getItemSalesScoreMap() {
    const now = new Date();
    const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
    const cutoffYmd = dateToYmd(cutoff);
    const recentById = new Map();
    const recentByName = new Map();
    const allById = new Map();
    const allByName = new Map();
    let recentTotal = 0;

    (window.AppTxns || []).forEach(t => {
      if (!t || t.type === 'PAYMENT' || !Array.isArray(t.items)) return;
      const ymd = toYmd(t.date || t.createdAt);
      const isRecent = ymd >= cutoffYmd;
      t.items.forEach(it => {
        const qty = Math.max(0, Number(it.qty) || 0);
        if (!qty) return;
        const id = it.itemId || '';
        const nm = caps(it.name || '').trim();
        if (id) allById.set(id, (allById.get(id) || 0) + qty);
        if (nm) allByName.set(nm, (allByName.get(nm) || 0) + qty);
        if (isRecent) {
          recentTotal += qty;
          if (id) recentById.set(id, (recentById.get(id) || 0) + qty);
          if (nm) recentByName.set(nm, (recentByName.get(nm) || 0) + qty);
        }
      });
    });

    const useId = recentTotal > 0 ? recentById : allById;
    const useName = recentTotal > 0 ? recentByName : allByName;
    return (item) => {
      const s1 = item.id ? (useId.get(item.id) || 0) : 0;
      const s2 = useName.get(caps(item.name || '').trim()) || 0;
      return Math.max(s1, s2);
    };
  }

  function sortPosItems(list) {
    const scoreFn = getItemSalesScoreMap();
    return list.slice().sort((a, b) => {
      const pa = a.pinned ? 1 : 0;
      const pb = b.pinned ? 1 : 0;
      if (pa !== pb) return pb - pa;
      const sa = scoreFn(a);
      const sb = scoreFn(b);
      if (sa !== sb) return sb - sa;
      return (a.name || '').localeCompare(b.name || '');
    });
  }

  if (!document.getElementById('pos-module-css')) {
    const s = document.createElement('style');
    s.id = 'pos-module-css';
    s.textContent = `
      #pos-root { padding-bottom: 96px; }
      input[data-caps="1"], textarea[data-caps="1"] { text-transform: uppercase; }
      .pos-summary {
        display: grid; grid-template-columns: 1fr 1fr; gap: 10px;
        margin-bottom: 12px; padding: 12px 14px;
        background: linear-gradient(135deg, var(--brand-navy, #062C54) 0%, #0A417A 100%) !important;
        color: #fff !important; border: none !important;
      }
      .pos-sum-label { font-size: 10.5px; opacity: 0.78; letter-spacing: 0.03em; text-transform: uppercase; }
      .pos-sum-val { font-size: 18px; font-weight: 700; margin-top: 2px; }
      .pos-filter-drawer {
        background: #ffffff;
        border: 1px solid var(--brand-border, #DCECEF);
        border-radius: 13px;
        padding: 9px 10px 8px;
        margin-bottom: 10px;
        box-shadow: 0 4px 12px rgba(6, 44, 84, 0.06);
      }
      .pos-filter-drawer.is-hidden { display: none !important; }
      .pos-fd-head {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        margin-bottom: 8px;
      }
      .pos-fd-title {
        font-size: 11px; font-weight: 700; color: #64748b;
        text-transform: uppercase; letter-spacing: 0.05em;
      }
      .pos-fd-acts { display: flex; align-items: center; gap: 8px; }
      .pos-fd-reset {
        border: none; background: #FFF1F2; color: #BE123C; border-radius: 999px;
        padding: 2px 9px; font-family: inherit; font-size: 10.5px; font-weight: 700;
        cursor: pointer;
      }
      .pos-fd-reset.is-hidden { display: none !important; }
      .pos-fd-close {
        border: none; background: #F1F5F9; color: #475569; border-radius: 999px;
        width: 24px; height: 24px; font-size: 12px; font-weight: 700; cursor: pointer;
        display: inline-flex; align-items: center; justify-content: center;
      }
      [data-action="filter-txns"].pos-funnel-active {
        background: var(--brand-teal-light, #E0F7FA) !important;
        border-color: var(--brand-teal, #0097A7) !important;
        color: #006064 !important;
      }
      .pos-filters {
        display: flex; gap: 6px; overflow-x: auto; margin-bottom: 2px; padding-bottom: 2px;
        scrollbar-width: none; -ms-overflow-style: none;
      }
      .pos-outlet-filters {
        display: flex; gap: 6px; overflow-x: auto; margin-bottom: 8px; padding-bottom: 2px;
        scrollbar-width: none; -ms-overflow-style: none;
      }
      .pos-outlet-filters.is-hidden { display: none !important; }
      .pos-out-chip {
        border: 1.5px solid #CBD5E1; background: #fff; color: var(--brand-navy, #062C54);
        border-radius: 999px; padding: 4px 12px; font-family: inherit;
        font-size: 11px; font-weight: 700; white-space: nowrap; cursor: pointer; flex-shrink: 0;
      }
      .pos-out-chip.active {
        background: var(--brand-navy, #062C54); border-color: var(--brand-navy, #062C54);
        color: #fff; box-shadow: inset 0 -2px 0 var(--brand-orange, #FF5714);
      }
      .pos-filters::-webkit-scrollbar,
      .pos-outlet-filters::-webkit-scrollbar,
      .pos-cat-bar::-webkit-scrollbar,
      .pos-fs-cats::-webkit-scrollbar { display: none; }
      .txn-dc-pill {
        display: inline-block; margin-left: 4px; padding: 1px 6px; border-radius: 5px;
        font-size: 9.5px; font-weight: 700; letter-spacing: 0.02em; vertical-align: middle;
      }
      .txn-dc-pill.is-out {
        background: #FFE4E6; border: 1px solid #FDA4AF; color: #BE123C;
      }
      .txn-dc-pill.is-rec {
        background: #DCFCE7; border: 1px solid #86EFAC; color: #15803D;
      }
      .pos-mini-rate.is-blank {
        border: 1.5px solid #E11D48 !important; background: #FFF1F2 !important;
      }
      .txn-card {
        cursor: pointer; padding: 10px 13px; margin-bottom: 8px;
        background: #FFFFFF !important;
        border: 1px solid #E6EEF5 !important;
        border-radius: 15px !important;
        box-shadow: 0 2px 8px rgba(13, 43, 78, 0.04) !important;
        transition: transform 0.12s ease, box-shadow 0.15s ease;
      }
      .txn-card:active { transform: scale(0.99); }
      body.ui-compact-cards .txn-card.txn-ref { padding: 8px 11px; margin-bottom: 7px; }

      /* Bill Card Style Mode 1: Minimal White (Default — Reference 49724.png) */
      body.ui-card-white .txn-card.st-paid,
      body.ui-card-white .txn-card.st-unpaid,
      body.ui-card-white .txn-card.st-partial {
        background: #FFFFFF !important;
        border: 1px solid #E6EEF5 !important;
        box-shadow: 0 2px 8px rgba(13, 43, 78, 0.04) !important;
      }

      /* Bill Card Style Mode 2: Red / Status Border */
      body.ui-card-border .txn-card.st-unpaid {
        background: #FFFFFF !important;
        border: 1.5px solid #FCA5A5 !important;
        box-shadow: 0 2px 8px rgba(225, 29, 72, 0.06) !important;
      }
      body.ui-card-border .txn-card.st-paid {
        background: #FFFFFF !important;
        border: 1.5px solid #86EFAC !important;
        box-shadow: 0 2px 8px rgba(22, 163, 74, 0.05) !important;
      }
      body.ui-card-border .txn-card.st-partial {
        background: #FFFFFF !important;
        border: 1.5px solid #7DD3FC !important;
        box-shadow: 0 2px 8px rgba(14, 165, 233, 0.06) !important;
      }

      /* Bill Card Style Mode 3: Normal Red / Soft Tinted */
      body.ui-card-tinted .txn-card.st-unpaid {
        background: linear-gradient(180deg, #FFF5F5 0%, #FFFFFF 100%) !important;
        border: 1px solid #FECACA !important;
        border-top: 2.5px solid #F87171 !important;
      }
      body.ui-card-tinted .txn-card.st-paid {
        background: linear-gradient(180deg, #F2FCF5 0%, #FFFFFF 100%) !important;
        border: 1px solid #BBF7D0 !important;
        border-top: 2.5px solid #4ADE80 !important;
      }
      body.ui-card-tinted .txn-card.st-partial {
        background: linear-gradient(180deg, #F0F9FF 0%, #FFFFFF 100%) !important;
        border: 1px solid #BAE6FD !important;
        border-top: 2.5px solid #38BDF8 !important;
      }

      /* Reference 49724 Bill Card Layout */
      .txn-ref-head {
        display: flex; justify-content: space-between; align-items: flex-start; gap: 10px;
      }
      .txn-ref-name {
        font-size: 15px; font-weight: 700; color: var(--brand-navy, #0D2B4E);
        line-height: 1.25; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }
      .txn-ref-meta {
        text-align: right; flex-shrink: 0; line-height: 1.25;
      }
      .txn-ref-tok {
        font-size: 12.5px; font-weight: 700; color: #334155; white-space: nowrap;
      }
      .txn-ref-date {
        font-size: 11px; font-weight: 500; color: #64748B; margin-top: 2px; white-space: nowrap;
      }
      .txn-ref-pill-row {
        display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
        margin-top: 3px; margin-bottom: 6px;
      }
      body.ui-compact-cards .txn-ref-pill-row { margin-top: 2px; margin-bottom: 4px; }
      .txn-ref-foot {
        display: grid; grid-template-columns: 1fr auto; align-items: flex-end; gap: 8px;
      }
      .txn-ref-amts {
        display: grid; grid-template-columns: minmax(76px, 1fr) minmax(84px, 1fr); align-items: flex-end; gap: 6px; min-width: 0;
      }
      .txn-ref-bal-col { text-align: center; padding-right: 12px; }
      .txn-ref-amt-col small {
        display: block; font-size: 10.5px; font-weight: 500; color: #64748B; line-height: 1.15;
      }
      .txn-ref-amt-col strong {
        display: block; font-size: 14.5px; font-weight: 700; color: var(--brand-navy, #0D2B4E);
        margin-top: 1px; white-space: nowrap;
      }
      body.ui-hide-paid-bal .txn-card.st-paid .txn-ref-bal-col { display: none !important; }

      /* Paid / Unpaid / Partial Pill (NO 'SALE :' prefix, clean minimal pill) */
      .txn-status-pill {
        border: none; border-radius: 8px; padding: 4px 12px; min-height: 27px;
        font-family: inherit; font-size: 12px; font-weight: 700; letter-spacing: 0.03em;
        cursor: pointer; display: inline-flex; align-items: center; gap: 4px;
        white-space: nowrap; transition: transform 0.12s ease;
      }
      .txn-status-pill:active { transform: scale(0.95); }
      .txn-status-pill.is-unpaid { background: #FDEBD3; color: #C2410C; }
      .txn-status-pill.is-paid { background: #DCFCE7; color: #15803D; }
      .txn-status-pill.is-partial { background: #E0F2FE; color: #0369A1; }

      /* Plain / Monochrome status pill when color-coding is OFF in Settings -> UI */
      body.ui-status-plain .txn-status-pill.is-unpaid,
      body.ui-status-plain .txn-status-pill.is-paid,
      body.ui-status-plain .txn-status-pill.is-partial {
        background: #F1F5F9 !important;
        color: #334155 !important;
      }

      /* Hardcoded Borderless, Colorless Action Icons (Processing/Ready, Share, WhatsApp) */
      .txn-ref-icons {
        display: flex; align-items: center; gap: 6px; flex-shrink: 0;
      }
      .txn-plain-ico {
        width: 36px; height: 36px; padding: 0;
        border: none !important; background: transparent !important;
        color: #334155; display: inline-flex; align-items: center; justify-content: center;
        cursor: pointer; border-radius: 9px; flex-shrink: 0;
        transition: transform 0.12s ease, opacity 0.12s ease;
      }
      .txn-plain-ico:active { transform: scale(0.88); opacity: 0.65; }
      .txn-plain-ico svg {
        width: 22px; height: 22px; stroke: currentColor; fill: none;
        stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round;
      }
      .txn-plain-ico.is-ready-state { color: #0D2B4E; }
      body.ui-hide-ready .txn-ready-ico-btn { display: none !important; }
      .pos-summary.is-hidden { display: none !important; }
      .txn-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
      .txn-party { font-size: 14.5px; font-weight: 600; color: var(--brand-navy, #062C54); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .txn-amt { font-size: 15px; font-weight: 700; color: var(--brand-navy, #062C54); white-space: nowrap; }
      .txn-amt.pay { color: #047857; }
      .txn-mid { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 7px; font-size: 11.5px; color: #64748b; }
      .txn-tok-pill { font-weight: 700; color: var(--brand-navy, #062C54); }
      .txn-outlet-pill {
        display: inline-block; margin-left: 4px; padding: 1px 6px; border-radius: 5px;
        background: #E0F7FA; border: 1px solid #80DEEA; color: #006064;
        font-size: 9.5px; font-weight: 700; letter-spacing: 0.03em; vertical-align: middle;
      }
      .pos-tok-outlet-grid {
        display: grid; grid-template-columns: 112px 1fr; gap: 8px; align-items: end; margin-bottom: 12px;
      }
      .pos-outlet-chips {
        display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px;
        scrollbar-width: none; -ms-overflow-style: none;
      }
      .pos-outlet-chips::-webkit-scrollbar { display: none; }
      .pos-outlet-chip {
        height: 42px; padding: 0 11px; border-radius: 10px;
        border: 1.5px solid var(--brand-border, #DCECEF); background: #F8FCFD;
        color: var(--brand-navy, #062C54); font-family: inherit; font-size: 12px; font-weight: 700;
        white-space: nowrap; cursor: pointer; flex-shrink: 0;
      }
      .pos-outlet-chip.active {
        background: var(--brand-navy, #062C54); border-color: var(--brand-navy, #062C54); color: #fff;
        box-shadow: inset 0 -2.5px 0 var(--brand-orange, #FF5714);
      }
      .pb-pdf-badge {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 3px 9px; border-radius: 999px; font-size: 10.5px; font-weight: 700;
        background: #FFF7ED; border: 1px solid #FDBA74; color: #C2410C; margin-bottom: 8px;
      }
      .pb-pager {
        display: flex; align-items: center; justify-content: center; gap: 10px;
        margin-top: 8px;
      }
      .pb-pg-btn {
        height: 30px; padding: 0 12px; border-radius: 8px;
        border: 1px solid #CBD5E1; background: #fff; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 12px; font-weight: 700; cursor: pointer;
      }
      .pb-pg-btn:disabled { opacity: 0.45; }
      .txn-badge { font-size: 9.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px; letter-spacing: 0.04em; }
      .txn-badge.PAID { background: #dcfce7; color: #15803d; }
      .txn-badge.UNPAID { background: #ffe4e6; color: #be123c; }
      .txn-badge.PARTIAL { background: #e0f2fe; color: #0369a1; }
      .txn-badge.PAYMENT { background: var(--brand-teal-light, #E0F7FA); color: #006978; }
      .txn-bal-line { margin-top: 5px; font-size: 11.5px; color: #be123c; font-weight: 600; }
      .txn-arch-tag {
        display: inline-block; margin-left: 5px; padding: 1px 6px; border-radius: 5px;
        background: #F1F5F9; border: 1px solid #CBD5E1; color: #475569;
        font-size: 9px; font-weight: 700; letter-spacing: 0.03em; vertical-align: middle;
      }
      .pos-load-more-wrap { display: flex; flex-direction: column; gap: 8px; margin-top: 6px; margin-bottom: 10px; }
      .pos-load-more-btn {
        width: 100%; height: 42px; border-radius: 12px;
        border: 1.5px solid var(--brand-border, #DCECEF); background: #fff;
        color: var(--brand-navy, #062C54); font-family: inherit;
        font-size: 12.5px; font-weight: 700; cursor: pointer;
      }
      .pos-load-more-btn:active { background: #F0FAFB; }
      .pos-hist-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 9px 12px; border-radius: 12px;
        background: #F8FCFD; border: 1px dashed #94A3B8;
        font-size: 11.5px; color: #475569; font-weight: 600;
      }
      .pos-hist-btn {
        border: 1px solid var(--brand-teal, #0097A7); background: var(--brand-teal-light, #E0F7FA);
        color: #006064; border-radius: 8px; padding: 5px 10px;
        font-family: inherit; font-size: 11px; font-weight: 700;
        cursor: pointer; white-space: nowrap; flex-shrink: 0;
      }
      .pos-hist-btn:disabled { opacity: 0.6; }
      .pos-arch-banner {
        margin: 8px 0; padding: 9px 11px; border-radius: 10px;
        background: #F8FAFC; border: 1px dashed #94A3B8;
        font-size: 11.5px; color: #475569; font-weight: 600; text-align: center;
      }

      /* One-tap Received / Not Received button on Home card */
      .txn-toggle-btn {
        border: 1.5px solid #fecdd3; background: #fff1f2; color: #be123c;
        border-radius: 999px; padding: 5px 11px; min-height: 28px;
        font-family: inherit; font-size: 11px; font-weight: 700;
        cursor: pointer; display: inline-flex; align-items: center; gap: 4px;
        white-space: nowrap; flex-shrink: 0; transition: all 0.14s ease;
      }
      .txn-toggle-btn:active { transform: scale(0.94); }
      .txn-toggle-btn.is-paid {
        background: #16a34a; border-color: #16a34a; color: #ffffff;
      }
      .txn-toggle-btn.is-partial {
        background: #e0f2fe; border-color: #7dd3fc; color: #0369a1;
      }
      /* Compact Sale Card Layout (Name + Meta on Left | Amt + Paid + 3 Icons on Right) */
      .txn-card.txn-compact {
        padding: 10px 12px;
        margin-bottom: 8px;
      }
      .txn-compact-row {
        display: flex;
        justify-content: space-between;
        align-items: stretch;
        gap: 10px;
      }
      .txn-left {
        min-width: 0;
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 6px;
        padding: 1px 0;
      }
      .txn-left .txn-party {
        font-size: 14.5px;
        font-weight: 700;
        line-height: 1.25;
      }
      .txn-meta-line {
        font-size: 11.5px;
        color: #64748b;
        line-height: 1.3;
      }
      .txn-due-mini {
        font-size: 11px;
        color: #be123c;
        font-weight: 700;
        margin-top: 2px;
      }
      .txn-right {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        justify-content: space-between;
        gap: 5px;
        flex-shrink: 0;
      }
      .txn-right .txn-amt {
        font-size: 15.5px;
        font-weight: 700;
        line-height: 1.1;
      }
      .txn-right .txn-toggle-btn {
        min-height: 24px;
        padding: 2px 10px;
        font-size: 10.5px;
        border-radius: 7px;
      }
      .txn-icon-row {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .txn-sq-btn {
        width: 30px;
        height: 30px;
        padding: 0;
        border-radius: 8px;
        border: 1.5px solid var(--brand-border, #DCECEF);
        background: #F8FCFD;
        color: var(--brand-navy, #062C54);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        flex-shrink: 0;
        transition: transform 0.12s ease, background 0.14s ease, border-color 0.14s ease;
      }
      .txn-sq-btn:active { transform: scale(0.91); }
      .txn-sq-btn svg {
        width: 15px;
        height: 15px;
        stroke: currentColor;
        fill: none;
        stroke-width: 2.1;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .txn-sq-btn.is-proc {
        background: #FFFBEB;
        border-color: #FCD34D;
        color: #B45309;
      }
      .txn-sq-btn.is-ready {
        background: var(--brand-teal, #0097A7);
        border-color: var(--brand-teal, #0097A7);
        color: #ffffff;
      }
      .txn-sq-btn.is-share {
        background: #F0F9FF;
        border-color: #BAE6FD;
        color: #0369A1;
      }
      .txn-sq-btn.is-wa {
        background: #F0FDF4;
        border-color: #BBF7D0;
        color: #15803D;
      }
      /* Keep full-width button styles for Receipt Detail screen */
      .txn-ready-btn {
        width: 100%;
        min-height: 36px;
        padding: 5px 10px;
        border-radius: 10px;
        border: 1.5px solid #FDE68A;
        background: #FFFBEB;
        color: #B45309;
        font-family: inherit;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        white-space: nowrap;
      }
      .txn-ready-btn.is-ready {
        background: var(--brand-teal, #0097A7);
        border-color: var(--brand-teal, #0097A7);
        color: #ffffff;
      }
      .txn-ico-btn {
        width: 100%;
        min-height: 36px;
        padding: 5px 10px;
        border-radius: 10px;
        border: 1px solid #BBF7D0;
        background: #F0FDF4;
        color: #15803D;
        font-family: inherit;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        white-space: nowrap;
      }
      body.role-staff-no-wa .txn-wa-only { display: none !important; }
      .txn-svc-badge {
        font-size: 9.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px;
        letter-spacing: 0.04em; display: inline-block;
      }
      .txn-svc-badge.DRYCLEANING { background: #F3E8FF; color: #7E22CE; }
      .txn-svc-badge.IRONING { background: #FFEDD5; color: #C2410C; }
      .txn-svc-badge.READY { background: #E0F7FA; color: #006978; }
      .txn-svc-badge.OUT_FOR_DELIVERY { background: #EEF2FF; color: #4338CA; }
      .txn-svc-badge.PROCESSING { background: #FEF3C7; color: #B45309; }
      .txn-plain-ico.is-dc-state { color: #7E22CE; }
      .txn-plain-ico.is-iron-state { color: #C2410C; }
      .txn-plain-ico.is-ofd-state { color: #EA4C0F; }

      /* Header Share Button in POS Form */
      .pos-hdr-share {
        margin-left: auto; height: 34px; padding: 0 11px;
        border-radius: 9px; border: 1px solid #a7f3d0;
        background: #ecfdf5; color: #047857;
        font-family: inherit; font-size: 12px; font-weight: 700;
        display: inline-flex; align-items: center; gap: 5px;
        cursor: pointer; flex-shrink: 0;
      }
      .pos-hdr-share:active { transform: scale(0.95); }

      /* POS Form */
      .pos-form-body { padding: 14px 14px 28px; }
      .pos-row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; }
      .pos-field-label { display: block; font-size: 11.5px; font-weight: 600; color: #475569; margin-bottom: 5px; }
      .pos-input {
        width: 100%; height: 42px; padding: 0 11px; border-radius: 10px;
        border: 1.5px solid var(--brand-border, #DCECEF); background: #fff;
        font-family: inherit; font-size: 13.5px; color: var(--brand-navy, #062C54);
        box-sizing: border-box;
      }
      .pos-sec {
        background: #fff; border: 1px solid var(--brand-border, #DCECEF);
        border-radius: 14px; padding: 12px; margin-bottom: 12px;
      }
      .pos-sec-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; gap: 8px; }
      .pos-sec-title { font-size: 13px; font-weight: 700; color: var(--brand-navy, #062C54); }
      .pos-link-btn {
        background: var(--brand-teal-light, #E0F7FA); color: var(--brand-navy, #062C54);
        border: none; border-radius: 8px; padding: 5px 10px;
        font-family: inherit; font-size: 11.5px; font-weight: 600; cursor: pointer;
      }
      .pos-party-pick {
        width: 100%; text-align: left; background: #f8fcfd;
        border: 1.5px dashed #7FA8B4; border-radius: 11px;
        padding: 11px 12px; cursor: pointer; font-family: inherit;
        display: flex; justify-content: space-between; align-items: center; gap: 8px;
      }
      .pos-party-pick.selected { border-style: solid; border-color: var(--brand-teal, #0097A7); background: #f0fafb; }
      .pos-prev-pill {
        margin-top: 8px; padding: 7px 10px; border-radius: 9px; font-size: 12px; font-weight: 600;
        display: flex; justify-content: space-between; align-items: center;
      }
      .pos-prev-pill.due { background: #fff1f2; border: 1px solid #fecdd3; color: #be123c; }
      .pos-prev-pill.adv { background: #ecfeff; border: 1px solid #a5f3fc; color: #0e7490; }
      .pos-cat-bar { display: flex; gap: 6px; overflow-x: auto; padding: 8px 0 6px; scrollbar-width: none; -ms-overflow-style: none; }
      .pos-item-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; max-height: 250px; overflow-y: auto; padding-top: 4px; }
      .pos-pick-tile {
        position: relative; text-align: left; background: #f8fcfd;
        border: 1px solid var(--brand-border, #DCECEF); border-radius: 11px;
        padding: 9px 10px; cursor: pointer; font-family: inherit;
      }
      .pos-pick-tile:active { transform: scale(0.97); }
      .pos-pick-tile.in-cart { border-color: var(--brand-teal, #0097A7); background: #e8f8fa; }
      .pos-pick-name { font-size: 12.5px; font-weight: 600; color: var(--brand-navy, #062C54); line-height: 1.25; }
      .pos-pick-price { font-size: 12px; color: #475569; margin-top: 3px; font-weight: 600; }
      .pos-pick-badge {
        position: absolute; top: 6px; right: 6px; min-width: 20px; height: 20px;
        border-radius: 999px; background: var(--brand-orange, #FF5714); color: #fff;
        font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; padding: 0 5px;
      }
      .pos-quick-add-tile {
        grid-column: 1 / -1;
        width: 100%;
        text-align: left;
        background: #FFF7ED;
        border: 1.5px dashed var(--brand-orange, #FF5714);
        border-radius: 11px;
        padding: 10px 12px;
        cursor: pointer;
        font-family: inherit;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .pos-quick-add-tile:active { transform: scale(0.98); background: #FFEDD5; }
      .pos-qa-title { font-size: 13px; font-weight: 700; color: var(--brand-navy, #062C54); }
      .pos-qa-sub { font-size: 11px; color: #C2410C; margin-top: 2px; font-weight: 600; }
      .pos-qa-plus {
        width: 28px; height: 28px; border-radius: 8px;
        background: var(--brand-orange, #FF5714); color: #fff;
        font-size: 18px; font-weight: 700; flex-shrink: 0;
        display: inline-flex; align-items: center; justify-content: center;
      }
      .pos-search-trigger {
        width: 100%; height: 42px; padding: 0 12px; border-radius: 10px;
        border: 1.5px solid var(--brand-border, #DCECEF); background: #F8FCFD;
        font-family: inherit; font-size: 13.5px; color: #64748b;
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        cursor: pointer; text-align: left; box-sizing: border-box;
      }
      .pos-search-trigger:active { background: #EEF6F8; border-color: var(--brand-teal, #0097A7); }
      .pos-search-pill-hint {
        font-size: 10px; font-weight: 700; color: var(--brand-teal, #0097A7);
        background: var(--brand-teal-light, #E0F7FA); padding: 2px 7px; border-radius: 999px; white-space: nowrap;
      }
      .pos-fs-search {
        position: fixed; inset: 0; z-index: 10040;
        background: var(--brand-bg, #F3F9FA);
        display: flex; flex-direction: column;
      }
      .pos-fs-head {
        background: #ffffff; border-bottom: 1px solid var(--brand-border, #DCECEF);
        padding: 10px 12px; display: flex; align-items: center; gap: 8px;
        box-shadow: 0 2px 10px rgba(6,44,84,0.05);
      }
      .pos-fs-back {
        width: 36px; height: 36px; border: none; background: #F1F5F9; border-radius: 10px;
        font-size: 19px; color: var(--brand-navy, #062C54); cursor: pointer;
        display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
      }
      .pos-fs-inp-wrap { flex: 1; position: relative; display: flex; align-items: center; }
      .pos-fs-inp {
        width: 100%; height: 40px; padding: 0 32px 0 12px; border-radius: 10px;
        border: 1.5px solid var(--brand-teal, #0097A7); background: #fff;
        font-family: inherit; font-size: 14px; font-weight: 600; color: var(--brand-navy, #062C54);
        box-sizing: border-box;
      }
      .pos-fs-clear {
        position: absolute; right: 6px; width: 26px; height: 26px; border: none;
        background: #E2E8F0; color: #475569; border-radius: 999px; font-size: 13px;
        cursor: pointer; display: none; align-items: center; justify-content: center;
      }
      .pos-fs-done {
        height: 36px; padding: 0 12px; border: none; border-radius: 10px;
        background: var(--brand-navy, #062C54); color: #fff;
        font-family: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer;
        white-space: nowrap; flex-shrink: 0;
      }
      .pos-fs-cats {
        display: flex; gap: 6px; overflow-x: auto; padding: 8px 12px;
        background: #ffffff; border-bottom: 1px solid #E6F0F2; flex-shrink: 0;
        scrollbar-width: none; -ms-overflow-style: none;
      }
      .pos-fs-list {
        flex: 1; overflow-y: auto; padding: 10px 12px 28px;
        -webkit-overflow-scrolling: touch;
      }
      .pos-fs-row {
        background: #ffffff; border: 1px solid var(--brand-border, #DCECEF);
        border-radius: 13px; padding: 11px 12px; margin-bottom: 8px;
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
      }
      .pos-fs-row.in-cart { border-color: var(--brand-teal, #0097A7); background: #F0FAFB; }
      .pos-fs-info { min-width: 0; flex: 1; }
      .pos-fs-name {
        font-size: 13.5px; font-weight: 700; color: var(--brand-navy, #062C54);
        line-height: 1.25; display: flex; align-items: center; gap: 5px; flex-wrap: wrap;
      }
      .pos-fs-meta {
        display: flex; align-items: center; gap: 6px; margin-top: 4px; flex-wrap: wrap;
        font-size: 12px; font-weight: 600; color: #475569;
      }
      .pos-fs-cat-tag {
        font-size: 9.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px;
        border: 1px solid transparent;
      }
      .pos-fs-add-btn {
        height: 34px; padding: 0 13px; border-radius: 9px;
        border: 1.5px solid var(--brand-teal, #0097A7);
        background: var(--brand-teal-light, #E0F7FA); color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer;
        white-space: nowrap; flex-shrink: 0;
      }
      .pos-fs-add-btn:active { transform: scale(0.95); }
      .pos-qni-cats { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
      .pos-qni-cpill {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 6px 10px; border-radius: 9px; border: 1.5px solid transparent;
        font-family: inherit; font-size: 11.5px; font-weight: 700; cursor: pointer;
      }

      /* Cart */
      .pos-cart-row { display: grid; grid-template-columns: 1fr auto auto; gap: 8px; align-items: center; padding: 9px 0; border-bottom: 1px solid #eef4f6; }
      .pos-cart-row:last-child { border-bottom: none; }
      .pos-cart-name { font-size: 13px; font-weight: 600; color: var(--brand-navy, #062C54); }
      .pos-cart-rate-wrap { display: flex; align-items: center; gap: 4px; margin-top: 3px; font-size: 11px; color: #64748b; }
      .pos-mini-rate { width: 62px; height: 26px; border-radius: 6px; border: 1px solid #cbd5e1; padding: 0 5px; font-size: 11.5px; font-family: inherit; color: var(--brand-navy, #062C54); }
      .pos-qty-ctrl { display: inline-flex; align-items: center; border: 1px solid var(--brand-border, #DCECEF); border-radius: 8px; overflow: hidden; background: #fff; }
      .pos-qty-btn { width: 28px; height: 30px; border: none; background: #f1f5f9; color: var(--brand-navy, #062C54); font-size: 15px; font-weight: 700; cursor: pointer; }
      .pos-qty-inp { width: 36px; height: 30px; border: none; text-align: center; font-family: inherit; font-size: 12.5px; font-weight: 600; color: var(--brand-navy, #062C54); }
      .pos-cart-amt { text-align: right; font-size: 13px; font-weight: 700; color: var(--brand-navy, #062C54); white-space: nowrap; }
      .pos-rm-btn { display: block; margin-left: auto; background: none; border: none; color: #dc2626; font-size: 11px; font-weight: 600; cursor: pointer; padding: 2px 0 0; }
      .pos-split-btn {
        margin-left: 5px; height: 24px; padding: 0 7px; border-radius: 6px;
        border: 1px solid var(--brand-teal, #0097A7); background: var(--brand-teal-light, #E0F7FA);
        color: var(--brand-navy, #062C54); font-family: inherit; font-size: 10.5px; font-weight: 700;
        cursor: pointer; white-space: nowrap;
      }
      .pos-split-btn:active { transform: scale(0.94); }

      /* Totals & Payment */
      .pos-tot-line { display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: #475569; margin-bottom: 7px; gap: 8px; }
      .pos-tot-line.grand { font-size: 17px; font-weight: 700; color: var(--brand-navy, #062C54); border-top: 1px dashed var(--brand-border, #DCECEF); padding-top: 9px; margin-top: 4px; }
      .pos-pay-tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 10px 0; }
      .pos-ptab { height: 38px; border-radius: 10px; border: 1.5px solid var(--brand-border, #DCECEF); background: #fff; color: var(--brand-navy, #062C54); font-family: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer; }
      .pos-ptab.active.UNPAID { background: #be123c; border-color: #be123c; color: #fff; }
      .pos-ptab.active.PARTIAL { background: #0284c7; border-color: #0284c7; color: #fff; }
      .pos-ptab.active.PAID { background: #15803d; border-color: #15803d; color: #fff; }

      /* Sticky Bottom Bar: Total + Two Buttons (Save & New | Save) */
      .pos-sticky-bar {
        position: sticky; bottom: 0; left: 0; right: 0;
        background: #fff; border-top: 1px solid var(--brand-border, #DCECEF);
        padding: 9px 14px 12px; z-index: 20;
        box-shadow: 0 -4px 16px rgba(6,44,84,0.08);
      }
      .pos-sticky-top {
        display: flex; justify-content: space-between; align-items: center;
        margin-bottom: 8px;
      }
      .pos-sticky-btns {
        display: grid; grid-template-columns: 1fr 1fr; gap: 10px;
      }
      .pos-save-new-btn {
        height: 45px; border-radius: 12px;
        border: 1.5px solid var(--brand-navy, #062C54);
        background: #ffffff; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 14px; font-weight: 700; cursor: pointer;
      }
      .pos-save-new-btn:active { background: #f1f5f9; }
      .pos-save-btn {
        height: 45px; border: none; border-radius: 12px;
        background: linear-gradient(135deg, var(--brand-orange, #FF5714) 0%, #E04306 100%);
        color: #fff; font-family: inherit; font-size: 14.5px; font-weight: 700;
        cursor: pointer; box-shadow: 0 5px 14px rgba(255,87,20,0.28);
      }
      .pos-save-btn:disabled, .pos-save-new-btn:disabled { opacity: 0.65; }

      /* Modals & Receipt Detail */
      .pos-modal-bg { position: fixed; inset: 0; background: rgba(6,44,84,0.48); display: flex; align-items: center; justify-content: center; z-index: 10000; padding: 16px; }
      .pos-modal { width: 100%; max-width: 360px; max-height: 84vh; overflow-y: auto; background: #fff; border-radius: 18px; padding: 16px; box-shadow: 0 20px 40px rgba(6,44,84,0.22); }
      .pos-modal h4 { margin: 0 0 12px; font-size: 15.5px; color: var(--brand-navy, #062C54); display: flex; justify-content: space-between; align-items: center; }
      .pos-unsaved-modal { text-align: center; max-width: 330px; border-top: 4px solid #E11D48; }
      .pos-unsaved-ico {
        width: 48px; height: 48px; margin: 0 auto 10px; border-radius: 50%;
        background: #FFF1F2; border: 1.5px solid #FDA4AF; color: #BE123C;
        display: inline-flex; align-items: center; justify-content: center;
        font-size: 24px; font-weight: 800;
      }
      .pos-unsaved-title { margin: 0 0 6px; font-size: 16.5px; font-weight: 700; color: #BE123C; }
      .pos-unsaved-msg { margin: 0 0 16px; font-size: 13px; color: #475569; line-height: 1.45; }
      /* Background Sync Status Pills & Issue Modal */
      .txn-sync-pill {
        display: inline-flex; align-items: center; gap: 3px;
        margin-left: 5px; padding: 1.5px 6px; border-radius: 999px;
        font-family: inherit; font-size: 9px; font-weight: 700;
        letter-spacing: 0.03em; vertical-align: middle; line-height: 1.3;
      }
      .txn-sync-pill.syncing {
        background: #E0F2FE; border: 1px solid #7DD3FC; color: #0369A1;
      }
      .txn-sync-pill.err {
        background: #FFE4E6; border: 1px solid #FDA4AF; color: #BE123C; cursor: pointer;
      }
      .txn-sync-pill.warn {
        background: #FEF3C7; border: 1px solid #FCD34D; color: #B45309; cursor: pointer;
      }
      .txn-card.st-sync-err {
        border-color: #FB7185 !important;
        box-shadow: 0 3px 14px rgba(225, 29, 72, 0.16) !important;
      }
      .pos-sync-banner {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 10px 12px; border-radius: 12px; margin-bottom: 10px;
        font-size: 12px; font-weight: 700;
      }
      .pos-sync-banner.syncing { background: #E0F2FE; border: 1px solid #7DD3FC; color: #0369A1; }
      .pos-sync-banner.err { background: #FFF1F2; border: 1.5px solid #FDA4AF; color: #BE123C; cursor: pointer; }
      .pos-sync-banner.warn { background: #FFFBEB; border: 1.5px solid #FCD34D; color: #B45309; cursor: pointer; }
      .pos-issue-modal { text-align: center; max-width: 345px; border-top: 4px solid #E11D48; }
      .pos-issue-modal.is-warn { border-top-color: #F59E0B; }
      .pos-issue-ico {
        width: 48px; height: 48px; margin: 0 auto 10px; border-radius: 50%;
        background: #FFF1F2; border: 1.5px solid #FDA4AF; color: #BE123C;
        display: inline-flex; align-items: center; justify-content: center;
        font-size: 24px; font-weight: 800;
      }
      .pos-issue-modal.is-warn .pos-issue-ico {
        background: #FFFBEB; border-color: #FCD34D; color: #B45309;
      }
      .pos-issue-meta {
        background: #F8FCFD; border: 1px solid var(--brand-border, #DCECEF);
        border-radius: 11px; padding: 9px 11px; margin-bottom: 12px;
        font-size: 12.5px; color: var(--brand-navy, #062C54); line-height: 1.45;
        text-align: left;
      }
      .pos-issue-stack { display: flex; flex-direction: column; gap: 8px; }
      .pos-issue-discard {
        background: none; border: none; color: #BE123C; font-family: inherit;
        font-size: 12px; font-weight: 600; cursor: pointer; padding: 6px 4px 2px;
        text-decoration: underline;
      }
      .pos-plist-row { padding: 10px; border-bottom: 1px solid #eef4f6; cursor: pointer; }
      .pos-plist-row:active { background: #f0fafb; }
      .pos-rcpt { background: #fff; border: 1px solid var(--brand-border, #DCECEF); border-radius: 16px; padding: 16px; margin-bottom: 12px; }
      .pos-rcpt-head { text-align: center; border-bottom: 1px dashed #cbd5e1; padding-bottom: 11px; margin-bottom: 10px; }
      .pos-rcpt-logo { max-height: 54px; max-width: 130px; object-fit: contain; display: block; margin: 0 auto 6px; border-radius: 8px; }
      .pos-rcpt-head h3 { margin: 0; font-size: 16.5px; color: var(--brand-navy, #062C54); font-weight: 700; }
      .pos-rcpt-shopmeta { font-size: 11.5px; color: #475569; margin-top: 3px; line-height: 1.4; }
      .pos-rcpt-tok {
        display: inline-block; margin-top: 7px; padding: 3px 12px; border-radius: 999px;
        background: var(--brand-navy, #062C54); color: #fff; font-size: 13.5px; font-weight: 700; letter-spacing: 0.04em;
      }
      .pos-rcpt-prevbox {
        margin-top: 9px; padding: 9px 10px; border-radius: 10px;
        background: #fff1f2; border: 1px solid #fecdd3;
      }
      .pos-rcpt-prevbox.adv { background: #ecfeff; border-color: #a5f3fc; }
      .pos-rcpt-prevbox .pos-tot-line { margin-bottom: 4px; font-size: 12.5px; }
      .pos-rcpt-prevbox .pos-tot-line:last-child { margin-bottom: 0; }
      .pos-rcpt-table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin: 10px 0; }
      .pos-rcpt-table th { text-align: left; font-size: 11px; color: #64748b; border-bottom: 1px solid var(--brand-border, #DCECEF); padding: 6px 2px; }
      .pos-rcpt-table td { padding: 7px 2px; border-bottom: 1px solid #f1f5f9; color: var(--brand-navy, #062C54); }
      .pos-num { text-align: right !important; white-space: nowrap; }
      /* Strictly Monochrome, Minimal, Sophisticated Bill Detail Actions */
      .pos-det-actions {
        display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 2px;
      }
      .pos-det-btn {
        height: 40px; padding: 0 12px; border-radius: 10px;
        border: 1px solid #E2E8F0; background: #FFFFFF; color: #0F172A;
        font-family: inherit; font-size: 12.5px; font-weight: 600; letter-spacing: 0.01em;
        display: inline-flex; align-items: center; justify-content: center; gap: 6px;
        cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
        transition: background 0.12s ease, border-color 0.12s ease, transform 0.1s ease;
      }
      .pos-det-btn:active { transform: scale(0.985); background: #F1F5F9; border-color: #CBD5E1; }
      .pos-det-btn svg {
        width: 18px; height: 18px; stroke: currentColor; fill: none;
        stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; flex-shrink: 0;
      }
      .pos-det-btn.span2 { grid-column: 1 / -1; height: 42px; font-size: 13px; }
      .pos-det-btn.is-primary {
        background: #0F172A; border-color: #0F172A; color: #FFFFFF;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.16);
      }
      .pos-det-btn.is-primary:active { background: #1E293B; }
      .pos-det-btn.is-subtle {
        background: #F8FAFC; border-color: #E2E8F0; color: #334155;
      }
      .pos-det-btn.is-ready-active {
        background: #F1F5F9; border-color: #94A3B8; color: #0F172A;
      }
      .pos-det-btn.is-danger-mono {
        background: #FFFFFF; border-color: #CBD5E1; color: #475569;
      }
      .pos-det-btn.is-danger-mono:active { background: #F1F5F9; color: #0F172A; }
      .pos-wa-btn {
        grid-column: 1 / -1; height: 42px; border: 1px solid #CBD5E1; border-radius: 10px;
        background: #FFFFFF; color: #0F172A; font-family: inherit; font-size: 13px; font-weight: 600;
        display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer;
      }
      .pos-collect-btn {
        grid-column: 1 / -1; height: 42px; border: none; border-radius: 10px;
        background: #0F172A; color: #FFFFFF; font-family: inherit; font-size: 13px; font-weight: 600;
        display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer;
      }
      .pos-shop-edit-link {
        display: inline-block; margin-top: 6px; background: none; border: 1px dashed #7FA8B4;
        border-radius: 7px; padding: 4px 10px; font-family: inherit; font-size: 11px; font-weight: 600;
        color: var(--brand-teal, #0097A7); cursor: pointer;
      }
      /* Photo Bill Preview Modal */
      .pb-modal-bg {
        position: fixed; inset: 0; background: rgba(6,44,84,0.68);
        display: flex; align-items: center; justify-content: center;
        z-index: 10050; padding: 12px;
      }
      .pb-modal {
        width: 100%; max-width: 440px; max-height: 94vh;
        background: #ffffff; border-radius: 18px; overflow: hidden;
        display: flex; flex-direction: column;
        box-shadow: 0 24px 54px rgba(6,44,84,0.34);
      }
      .pb-head {
        display: flex; justify-content: space-between; align-items: center;
        padding: 12px 15px; border-bottom: 1px solid var(--brand-border, #DCECEF);
      }
      .pb-head h4 { margin: 0; font-size: 15px; color: var(--brand-navy, #062C54); font-weight: 700; }
      .pb-scroll {
        padding: 10px; overflow-y: auto; flex: 1; background: #eef3f5;
        display: flex; flex-direction: column; align-items: center; justify-content: flex-start;
      }
      .pb-img {
        width: 100%; height: auto; display: block; border-radius: 8px;
        background: #fff; box-shadow: 0 6px 20px rgba(6,44,84,0.14);
      }
      .pb-hint { font-size: 11px; color: #64748b; text-align: center; margin-top: 8px; line-height: 1.35; }
      .pb-foot {
        padding: 11px 14px 13px; border-top: 1px solid var(--brand-border, #DCECEF);
        background: #fff; display: flex; flex-direction: column; gap: 8px;
      }
      .pb-btn-share {
        width: 100%; height: 45px; border: none; border-radius: 12px;
        background: #16a34a; color: #fff; font-family: inherit; font-size: 14.5px; font-weight: 700;
        cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 7px;
      }
      .pb-btn-share:active { transform: scale(0.98); }
      .pb-btn-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .pb-btn-sec {
        height: 40px; border-radius: 10px; border: 1.5px solid var(--brand-border, #DCECEF);
        background: #f8fcfd; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer;
      }
      .si-img-box {
        display: flex; align-items: center; gap: 10px; padding: 8px 10px;
        border: 1px solid var(--brand-border, #DCECEF); border-radius: 10px; background: #f8fcfd;
      }
      .si-thumb {
        width: 56px; height: 44px; border-radius: 7px; border: 1px solid #cbd5e1;
        background: #fff; object-fit: contain; display: flex; align-items: center; justify-content: center;
        font-size: 10px; color: #94a3b8; overflow: hidden; flex-shrink: 0;
      }
      .si-thumb img { width: 100%; height: 100%; object-fit: contain; display: block; }
      .si-img-actions { display: flex; gap: 6px; flex-wrap: wrap; }
      .si-mini-btn {
        height: 30px; padding: 0 10px; border-radius: 7px; border: 1px solid var(--brand-teal, #0097A7);
        background: #fff; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 11.5px; font-weight: 600; cursor: pointer;
      }
      .si-mini-btn.danger { border-color: #fecaca; color: #dc2626; background: #fef2f2; }
      .pos-textarea {
        width: 100%; padding: 8px 10px; border-radius: 10px;
        border: 1.5px solid var(--brand-border, #DCECEF); background: #fff;
        font-family: inherit; font-size: 12.5px; color: var(--brand-navy, #062C54);
        box-sizing: border-box; resize: vertical; line-height: 1.4;
      }
      /* Dryclean Lots (DC Dispatch Tracking) — Reddish until ALL received, Green when ALL received */
      .dc-home-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 9px 12px; margin-bottom: 10px; border-radius: 13px;
        background: linear-gradient(135deg, #FFF1F2 0%, #FFFFFF 100%);
        border: 1.5px solid #FDA4AF; cursor: pointer;
        box-shadow: 0 3px 10px rgba(225, 29, 72, 0.08);
      }
      .dc-home-bar.is-hidden { display: none !important; }
      .dc-home-bar:active { transform: scale(0.99); filter: brightness(0.97); }
      .dc-home-bar.all-rec {
        background: linear-gradient(135deg, #F0FDF4 0%, #FFFFFF 100%);
        border-color: #86EFAC;
        box-shadow: 0 3px 10px rgba(22, 163, 74, 0.08);
      }
      .dc-home-left { display: flex; align-items: center; gap: 9px; min-width: 0; }
      .dc-home-ico {
        width: 34px; height: 34px; border-radius: 10px;
        background: linear-gradient(135deg, #E11D48 0%, #BE123C 100%);
        color: #fff; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
      }
      .dc-home-bar.all-rec .dc-home-ico {
        background: linear-gradient(135deg, #16A34A 0%, #15803D 100%);
      }
      .dc-home-ico svg { width: 18px; height: 18px; stroke: #fff; fill: none; stroke-width: 2.1; stroke-linecap: round; stroke-linejoin: round; }
      .dc-home-title { font-size: 13px; font-weight: 700; color: var(--brand-navy, #062C54); }
      .dc-home-sub { font-size: 11px; color: #9F1239; font-weight: 600; margin-top: 1px; }
      .dc-home-bar.all-rec .dc-home-sub { color: #166534; }
      .dc-home-pill {
        font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 999px;
        background: #E11D48; color: #fff; white-space: nowrap; flex-shrink: 0;
      }
      .dc-home-pill.zero { background: #DCFCE7; color: #15803D; border: 1px solid #86EFAC; }

      .dc-card {
        background: #fff; border: 1px solid var(--brand-border, #DCECEF);
        border-radius: 14px; padding: 13px; margin-bottom: 10px;
      }
      .dc-card.is-pending-card {
        background: linear-gradient(180deg, #FFF5F6 0%, #FFFFFF 100%);
        border: 1.5px solid #FDA4AF; border-top: 3px solid #E11D48;
      }
      .dc-card.is-rec-card {
        background: linear-gradient(180deg, #F0FDF4 0%, #FFFFFF 100%);
        border: 1.5px solid #86EFAC; border-top: 3px solid #16A34A;
      }
      .dc-lot-card {
        background: linear-gradient(180deg, #FFF5F6 0%, #FFFFFF 100%);
        border: 1.5px solid #F7C7CF; border-top: 3px solid #E11D48;
        border-radius: 14px; padding: 12px 13px; margin-bottom: 9px; cursor: pointer;
        box-shadow: 0 3px 10px rgba(225, 29, 72, 0.08);
      }
      .dc-lot-card:active { transform: scale(0.99); }
      .dc-lot-card.is-rec {
        border-color: #86EFAC; border-top-color: #16A34A;
        background: linear-gradient(180deg, #F0FDF4 0%, #FFFFFF 100%);
        box-shadow: 0 3px 10px rgba(22, 163, 74, 0.07);
      }
      .dc-lot-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
      .dc-lot-no { font-size: 14px; font-weight: 700; color: var(--brand-navy, #062C54); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .dc-lot-badge {
        font-size: 10px; font-weight: 700; padding: 3px 9px; border-radius: 999px; white-space: nowrap; flex-shrink: 0;
      }
      .dc-lot-badge.SENT,
      .dc-lot-badge.PENDING,
      .dc-lot-badge.PARTIAL { background: #FFE4E6; color: #BE123C; border: 1px solid #FDA4AF; }
      .dc-lot-badge.RECEIVED { background: #DCFCE7; color: #15803D; border: 1px solid #86EFAC; }
      .dc-lot-meta { font-size: 11.5px; color: #64748b; margin-top: 5px; }
      .dc-lot-tokens { font-size: 11.5px; color: #334155; font-weight: 600; margin-top: 6px; line-height: 1.4; }
      .dc-lot-match {
        margin-top: 6px; padding: 5px 8px; border-radius: 8px; font-size: 11px; font-weight: 700;
        background: #FFF1F2; border: 1px solid #FECDD3; color: #9F1239;
      }
      .dc-lot-match.is-rec {
        background: #DCFCE7; border-color: #86EFAC; color: #166534;
      }
      .dc-search-wrap { position: relative; margin-bottom: 10px; }
      .dc-search-inp {
        width: 100%; height: 40px; padding: 0 34px 0 12px; border-radius: 11px;
        border: 1.5px solid var(--brand-border, #DCECEF); background: #fff;
        font-family: inherit; font-size: 13px; font-weight: 600; color: var(--brand-navy, #062C54);
        box-sizing: border-box;
      }
      .dc-search-clr {
        position: absolute; right: 6px; top: 7px; width: 26px; height: 26px;
        border: none; border-radius: 999px; background: #E2E8F0; color: #475569;
        font-size: 12px; font-weight: 700; cursor: pointer; display: none;
        align-items: center; justify-content: center;
      }

      .dc-partner-chips { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 6px; }
      .dc-pchip {
        height: 36px; padding: 0 13px; border-radius: 10px;
        border: 1.5px solid var(--brand-border, #DCECEF); background: #F8FCFD;
        color: var(--brand-navy, #062C54); font-family: inherit; font-size: 12.5px; font-weight: 700;
        cursor: pointer;
      }
      .dc-pchip.active {
        background: var(--brand-navy, #062C54); border-color: var(--brand-navy, #062C54); color: #fff;
        box-shadow: inset 0 -2.5px 0 var(--brand-orange, #FF5714);
      }
      .dc-bill-row {
        display: grid; grid-template-columns: 26px 1fr 72px; gap: 8px; align-items: center;
        padding: 9px 10px; border-radius: 11px; border: 1.5px solid #E2EEF1;
        background: #F9FCFD; margin-bottom: 7px;
      }
      .dc-bill-row.checked {
        border-color: var(--brand-teal, #0097A7); background: #EBF9FB;
      }
      .dc-bill-row input[type="checkbox"] {
        width: 19px; height: 19px; accent-color: #0097A7; cursor: pointer;
      }
      .dc-pcs-inp {
        width: 100%; height: 34px; border-radius: 8px; text-align: center;
        border: 1.5px solid #CBD5E1; background: #fff; font-family: inherit;
        font-size: 13.5px; font-weight: 700; color: var(--brand-navy, #062C54);
        box-sizing: border-box;
      }
      .dc-partial-tag {
        display: inline-block; font-size: 9.5px; font-weight: 700; padding: 1px 6px;
        border-radius: 999px; background: #FEF3C7; color: #B45309; margin-left: 4px;
      }
      .dc-ret-tag {
        display: inline-block; font-size: 9.5px; font-weight: 700; padding: 1px 6px;
        border-radius: 999px; background: #FFE4E6; color: #BE123C; margin-left: 5px;
      }
      .dc-recheck-row {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 10px 10px; margin-bottom: 6px; border-radius: 10px;
        border: 1px solid #FECDD3; border-left: 3.5px solid #E11D48;
        background: #FFF5F6; cursor: pointer;
      }
      .dc-recheck-row:last-child { margin-bottom: 0; }
      .dc-recheck-row.done {
        border-color: #BBF7D0; border-left-color: #16A34A;
        background: #F0FDF4;
      }
      .dc-recheck-row.done .dc-rc-name { text-decoration: line-through; color: #64748b; }
      .dc-rc-state {
        font-size: 9.5px; font-weight: 700; padding: 1px 6px; border-radius: 999px; margin-left: 4px;
      }
      .dc-recheck-row.partial {
        border-color: #FDBA74; border-left-color: #EA580C;
        background: #FFF7ED;
      }
      .dc-rc-state.pending { background: #FFE4E6; color: #BE123C; }
      .dc-rc-state.partial { background: #FFEDD5; color: #C2410C; }
      .dc-rc-state.ok { background: #DCFCE7; color: #15803D; }
      .dc-rc-stepper {
        display: inline-flex; align-items: center; gap: 3px; flex-shrink: 0;
        background: #fff; border: 1.5px solid #CBD5E1; border-radius: 9px; padding: 2px;
      }
      .dc-recheck-row.done .dc-rc-stepper { border-color: #86EFAC; background: #F0FDF4; }
      .dc-recheck-row.partial .dc-rc-stepper { border-color: #FDBA74; background: #FFF7ED; }
      .dc-rc-step-btn {
        width: 26px; height: 26px; border: none; border-radius: 6px;
        background: #F1F5F9; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 15px; font-weight: 700; line-height: 1;
        display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
      }
      .dc-rc-step-btn:active { transform: scale(0.9); background: #E2E8F0; }
      .dc-rc-step-btn:disabled { opacity: 0.35; cursor: default; }
      .dc-rc-step-val {
        min-width: 38px; padding: 0 4px; border: none; background: transparent;
        font-family: inherit; font-size: 12px; font-weight: 700; text-align: center;
        color: var(--brand-navy, #062C54); cursor: pointer; white-space: nowrap;
      }
      .dc-recheck-row.done .dc-rc-step-val { color: #15803D; }
      .dc-recheck-row.partial .dc-rc-step-val { color: #C2410C; }

      /* Verify Tab: 2 Sections (Online Payments + Unpaid by Date 1-Tap Paid) */
      .vp-seg {
        display: grid; grid-template-columns: 1fr 1fr; gap: 7px; margin-bottom: 11px;
      }
      .vp-seg-btn {
        height: 40px; padding: 0 8px; border-radius: 11px;
        border: 1.5px solid #DCECEF; background: #FFFFFF; color: #0D2B4E;
        font-family: inherit; font-size: 12px; font-weight: 700;
        display: inline-flex; align-items: center; justify-content: center; gap: 6px;
        cursor: pointer; transition: all 0.14s ease;
      }
      .vp-seg-btn.active {
        background: #0D2B4E; border-color: #0D2B4E; color: #FFFFFF;
        box-shadow: 0 3px 10px rgba(13, 43, 78, 0.18), inset 0 -2.5px 0 #EA4C0F;
      }
      .vp-seg-cnt {
        font-size: 10.5px; font-weight: 700; padding: 1px 7px; border-radius: 999px;
        background: #F1F5F9; color: #334155;
      }
      .vp-seg-btn.active .vp-seg-cnt {
        background: rgba(255, 255, 255, 0.2); color: #FFFFFF;
      }
      .vp-card {
        background: #FFFFFF; border: 1px solid #E6EEF5; border-radius: 14px;
        padding: 12px; margin-bottom: 10px;
        box-shadow: 0 2px 8px rgba(13, 43, 78, 0.04);
      }
      .vp-chips {
        display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; margin-bottom: 8px;
        scrollbar-width: none; -ms-overflow-style: none;
      }
      .vp-chips::-webkit-scrollbar { display: none; }
      .vp-chip {
        border: 1px solid #DCECEF; background: #F8FCFD; color: #0D2B4E;
        border-radius: 999px; padding: 5px 11px; font-family: inherit;
        font-size: 11px; font-weight: 700; white-space: nowrap; cursor: pointer; flex-shrink: 0;
      }
      .vp-chip.active {
        background: #0097A7; border-color: #0097A7; color: #FFFFFF;
      }
      .vp-dates {
        display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px;
      }
      .vp-dates label {
        display: block; font-size: 10px; font-weight: 700; color: #64748B;
        text-transform: uppercase; letter-spacing: 0.03em; margin-bottom: 3px;
      }
      .vp-date-inp {
        width: 100%; height: 37px; padding: 0 9px; border-radius: 9px;
        border: 1.5px solid #DCECEF; background: #FFFFFF; color: #0D2B4E;
        font-family: inherit; font-size: 12px; font-weight: 600; box-sizing: border-box;
      }
      .vp-search {
        width: 100%; height: 38px; padding: 0 11px; border-radius: 9px;
        border: 1.5px solid #DCECEF; background: #F8FCFD; color: #0D2B4E;
        font-family: inherit; font-size: 12.5px; box-sizing: border-box; margin-bottom: 8px;
      }
      .vp-mode-row {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding-top: 6px; border-top: 1px dashed #E6EEF5;
      }
      .vp-mode-lbl { font-size: 11px; font-weight: 700; color: #64748B; white-space: nowrap; }
      .vp-mode-pills { display: flex; gap: 5px; }
      .vp-mode-pill {
        border: 1px solid #CBD5E1; background: #FFFFFF; color: #334155;
        border-radius: 8px; padding: 4px 10px; font-family: inherit;
        font-size: 11px; font-weight: 700; cursor: pointer;
      }
      .vp-mode-pill.active {
        background: #0D2B4E; border-color: #0D2B4E; color: #FFFFFF;
      }
      .vp-sum-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 10px 12px; margin-bottom: 9px; border-radius: 13px;
        background: #F8FCFD; border: 1px solid #DCECEF;
      }
      .vp-sum-info strong { display: block; font-size: 13.5px; color: #0D2B4E; }
      .vp-sum-info small { display: block; font-size: 11px; color: #BE123C; font-weight: 700; margin-top: 1px; }
      .vp-bulk-btn {
        height: 36px; padding: 0 12px; border: none; border-radius: 9px;
        background: #0D2B4E; color: #FFFFFF; font-family: inherit;
        font-size: 11.5px; font-weight: 700; cursor: pointer; white-space: nowrap; flex-shrink: 0;
      }
      .vp-bulk-btn:active { transform: scale(0.96); }
      .vp-bulk-btn:disabled { opacity: 0.45; cursor: default; }
      .vp-bill-card {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 11px 12px; margin-bottom: 8px; border-radius: 13px;
        background: #FFFFFF; border: 1px solid #E6EEF5;
        box-shadow: 0 2px 6px rgba(13, 43, 78, 0.03); cursor: pointer;
      }
      .vp-bill-card:active { transform: scale(0.99); }
      .vp-bill-info { min-width: 0; flex: 1; }
      .vp-bill-name {
        font-size: 14px; font-weight: 700; color: #0D2B4E;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .vp-bill-meta {
        font-size: 11px; color: #64748B; margin-top: 2px;
        display: flex; align-items: center; gap: 5px; flex-wrap: wrap;
      }
      .vp-st-tag {
        font-size: 9px; font-weight: 700; padding: 1.5px 6px; border-radius: 6px;
      }
      .vp-st-tag.UNPAID { background: #FDEBD3; color: #C2410C; }
      .vp-st-tag.PARTIAL { background: #E0F2FE; color: #0369A1; }
      .vp-bill-right {
        display: flex; align-items: center; gap: 9px; flex-shrink: 0;
      }
      .vp-bill-due { text-align: right; }
      .vp-bill-due strong { display: block; font-size: 14px; color: #0D2B4E; white-space: nowrap; }
      .vp-bill-due small { display: block; font-size: 9.5px; color: #64748B; }
      .vp-paid-btn {
        height: 35px; padding: 0 12px; border: none; border-radius: 9px;
        background: #16A34A; color: #FFFFFF; font-family: inherit;
        font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap;
        display: inline-flex; align-items: center; gap: 4px;
        box-shadow: 0 2px 6px rgba(22, 163, 74, 0.24);
      }
      .vp-paid-btn:active { transform: scale(0.94); }
      .vp-paid-btn:disabled { opacity: 0.55; }
      .vp-undo-bar {
        position: fixed; left: 14px; right: 14px; bottom: 78px; z-index: 9990;
        max-width: 440px; margin: 0 auto;
        background: #0F172A; color: #FFFFFF; border-radius: 12px;
        padding: 10px 14px; display: flex; align-items: center; justify-content: space-between; gap: 10px;
        box-shadow: 0 10px 26px rgba(15, 23, 42, 0.35); font-size: 12.5px; font-weight: 600;
      }
      .vp-undo-btn {
        border: 1px solid rgba(255,255,255,0.28); background: rgba(255,255,255,0.12);
        color: #FFFFFF; border-radius: 8px; padding: 4px 11px;
        font-family: inherit; font-size: 11.5px; font-weight: 700; cursor: pointer;
        white-space: nowrap; flex-shrink: 0;
      }
    `;
    document.head.appendChild(s);
  }

  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function safeLogoSrc(url) {
    const s = String(url || '').trim();
    if (s.startsWith('data:image/') || s.startsWith('https://')) return s;
    return '';
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function dateToYmd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function todayLocal() { return dateToYmd(new Date()); }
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
  function fmtDateDDMMYYYY(ymd) {
    const p = String(ymd || '').split('-');
    if (p.length !== 3 || !p[0]) return ymd || '';
    return `${pad(p[2])}-${pad(p[1])}-${p[0]}`;
  }
  function nowTimeStr() {
    const d = new Date();
    let h = d.getHours();
    const m = pad(d.getMinutes());
    const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12;
    if (h === 0) h = 12;
    return `${pad(h)}:${m} ${ap}`;
  }
  function getTxnTimeStr(txn) {
    if (!txn) return '';
    if (txn.timeStr) return String(txn.timeStr).toUpperCase();
    if (txn.createdAt && typeof txn.createdAt.toDate === 'function') {
      const d = txn.createdAt.toDate();
      let h = d.getHours();
      const m = pad(d.getMinutes());
      const ap = h >= 12 ? 'PM' : 'AM';
      h = h % 12;
      if (h === 0) h = 12;
      return `${pad(h)}:${m} ${ap}`;
    }
    return '';
  }

  // Indian numbering system amount in words (e.g. "One Hundred Rupees only")
  function numberToWordsIN(num) {
    const n = Math.abs(Math.round((Number(num) || 0) * 100) / 100);
    const rupees = Math.floor(n);
    const paise = Math.round((n - rupees) * 100);
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
      'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    function twoDigits(v) {
      if (v < 20) return ones[v];
      return tens[Math.floor(v / 10)] + (v % 10 ? ' ' + ones[v % 10] : '');
    }
    function threeDigits(v) {
      const h = Math.floor(v / 100);
      const r = v % 100;
      let out = '';
      if (h) out += ones[h] + ' Hundred';
      if (r) out += (out ? ' ' : '') + twoDigits(r);
      return out;
    }
    function intToWords(v) {
      if (v === 0) return 'Zero';
      let out = '';
      const crore = Math.floor(v / 10000000);
      v %= 10000000;
      const lakh = Math.floor(v / 100000);
      v %= 100000;
      const thousand = Math.floor(v / 1000);
      v %= 1000;
      if (crore) out += intToWords(crore) + ' Crore';
      if (lakh) out += (out ? ' ' : '') + twoDigits(lakh) + ' Lakh';
      if (thousand) out += (out ? ' ' : '') + twoDigits(thousand) + ' Thousand';
      if (v) out += (out ? ' ' : '') + threeDigits(v);
      return out;
    }

    let res = intToWords(rupees) + (rupees === 1 ? ' Rupee' : ' Rupees');
    if (paise > 0) res += ' and ' + twoDigits(paise) + ' Paise';
    return res + ' only';
  }

  // Compact offline QR Code Matrix Generator (Byte Mode, ECC-M, Versions 1..10, ISO/IEC 18004)
  const QR_M_SPECS = [
    null,
    [16,  10, 1, 16, 0, 0],
    [28,  16, 1, 28, 0, 0],
    [44,  26, 1, 44, 0, 0],
    [64,  18, 2, 32, 0, 0],
    [86,  24, 2, 43, 0, 0],
    [108, 16, 4, 27, 0, 0],
    [124, 18, 4, 31, 0, 0],
    [154, 22, 2, 38, 2, 39],
    [182, 22, 3, 36, 2, 37],
    [216, 26, 4, 43, 1, 44]
  ];
  const QR_ALIGN_POS = [
    null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]
  ];
  const QR_EXP = new Uint8Array(512);
  const QR_LOG = new Uint8Array(256);
  (function initQrGf() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      QR_EXP[i] = x;
      QR_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) QR_EXP[i] = QR_EXP[i - 255];
  })();

  function qrGfMul(a, b) {
    return (a === 0 || b === 0) ? 0 : QR_EXP[QR_LOG[a] + QR_LOG[b]];
  }
  function qrRsEncode(data, ecLen) {
    let gen = [1];
    for (let i = 0; i < ecLen; i++) {
      const ng = new Array(gen.length + 1).fill(0);
      for (let j = 0; j < gen.length; j++) {
        ng[j] ^= gen[j];
        ng[j + 1] ^= qrGfMul(gen[j], QR_EXP[i]);
      }
      gen = ng;
    }
    const buf = data.slice();
    for (let i = 0; i < ecLen; i++) buf.push(0);
    for (let i = 0; i < data.length; i++) {
      const f = buf[i];
      if (f !== 0) {
        for (let j = 1; j < gen.length; j++) buf[i + j] ^= qrGfMul(gen[j], f);
      }
    }
    return buf.slice(data.length);
  }
  function qrBitLen(v) {
    let n = 0;
    while (v > 0) { n++; v >>>= 1; }
    return n;
  }
  function qrBchFormat(eccBits, mask) {
    const data = (eccBits << 3) | mask;
    let d = data << 10;
    const g = 0x537;
    while (qrBitLen(d) >= 11) d ^= g << (qrBitLen(d) - 11);
    return ((data << 10) | d) ^ 0x5412;
  }
  function qrBchVersion(ver) {
    let d = ver << 12;
    const g = 0x1f25;
    while (qrBitLen(d) >= 13) d ^= g << (qrBitLen(d) - 13);
    return (ver << 12) | d;
  }
  function qrEncodeUtf8(text) {
    if (window.TextEncoder) return Array.from(new TextEncoder().encode(String(text)));
    const s = unescape(encodeURIComponent(String(text)));
    const out = [];
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 0xff);
    return out;
  }
  function makeQrMatrix(text) {
    const raw = qrEncodeUtf8(text);
    let ver = 0;
    for (let v = 1; v <= 10; v++) {
      const capCw = QR_M_SPECS[v][0];
      const hdrBits = 4 + (v <= 9 ? 8 : 16);
      const maxBytes = Math.floor((capCw * 8 - hdrBits) / 8);
      if (raw.length <= maxBytes) { ver = v; break; }
    }
    if (!ver) return null;

    const spec = QR_M_SPECS[ver];
    const totalDataCw = spec[0], ecLen = spec[1], g1B = spec[2], g1D = spec[3], g2B = spec[4], g2D = spec[5];
    const bits = [];
    const pushBits = (val, count) => {
      for (let i = count - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(4, 4); // Byte mode
    pushBits(raw.length, ver <= 9 ? 8 : 16);
    for (let i = 0; i < raw.length; i++) pushBits(raw[i], 8);
    const term = Math.min(4, totalDataCw * 8 - bits.length);
    pushBits(0, term);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      dataCw.push(b);
    }
    let pi = 0;
    while (dataCw.length < totalDataCw) {
      dataCw.push((pi & 1) === 0 ? 0xEC : 0x11);
      pi++;
    }

    const blocks = [], ecBlocks = [];
    let pos = 0;
    for (let i = 0; i < g1B; i++) {
      const blk = dataCw.slice(pos, pos + g1D); pos += g1D;
      blocks.push(blk); ecBlocks.push(qrRsEncode(blk, ecLen));
    }
    for (let i = 0; i < g2B; i++) {
      const blk = dataCw.slice(pos, pos + g2D); pos += g2D;
      blocks.push(blk); ecBlocks.push(qrRsEncode(blk, ecLen));
    }

    const inter = [];
    const maxD = Math.max.apply(null, blocks.map(b => b.length));
    for (let i = 0; i < maxD; i++) {
      for (let j = 0; j < blocks.length; j++) if (i < blocks[j].length) inter.push(blocks[j][i]);
    }
    for (let i = 0; i < ecLen; i++) {
      for (let j = 0; j < ecBlocks.length; j++) inter.push(ecBlocks[j][i]);
    }

    const stream = [];
    for (let i = 0; i < inter.length; i++) {
      for (let b = 7; b >= 0; b--) stream.push((inter[i] >> b) & 1);
    }

    const size = ver * 4 + 17;
    const base = Array.from({ length: size }, () => new Uint8Array(size));
    const func = Array.from({ length: size }, () => new Uint8Array(size));
    const setMod = (r, c, v) => { base[r][c] = v ? 1 : 0; func[r][c] = 1; };

    const placeFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr, c = c0 + dc;
          if (r >= 0 && r < size && c >= 0 && c < size) {
            const outer = (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) && (dr === 0 || dr === 6 || dc === 0 || dc === 6);
            const inner = (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
            setMod(r, c, outer || inner);
          }
        }
      }
    };
    placeFinder(0, 0);
    placeFinder(0, size - 7);
    placeFinder(size - 7, 0);

    const centers = QR_ALIGN_POS[ver];
    for (let i = 0; i < centers.length; i++) {
      for (let j = 0; j < centers.length; j++) {
        const r = centers[i], c = centers[j];
        if ((r < 9 && c < 9) || (r < 9 && c >= size - 8) || (r >= size - 8 && c < 9)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setMod(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }

    for (let i = 8; i < size - 8; i++) {
      if (!func[6][i]) setMod(6, i, (i % 2) === 0);
      if (!func[i][6]) setMod(i, 6, (i % 2) === 0);
    }
    setMod(size - 8, 8, 1);

    for (let i = 0; i < 9; i++) {
      if (!func[8][i]) setMod(8, i, 0);
      if (!func[i][8]) setMod(i, 8, 0);
    }
    for (let i = 0; i < 8; i++) {
      if (!func[8][size - 1 - i]) setMod(8, size - 1 - i, 0);
      if (!func[size - 1 - i][8]) setMod(size - 1 - i, 8, 0);
    }

    if (ver >= 7) {
      const vb = qrBchVersion(ver);
      for (let i = 0; i < 18; i++) {
        const bit = ((vb >> i) & 1) === 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setMod(b, a, bit);
        setMod(a, b, bit);
      }
    }

    let si = 0, up = true, c = size - 1;
    while (c > 0) {
      if (c === 6) c--;
      for (let k = 0; k < size; k++) {
        const r = up ? (size - 1 - k) : k;
        for (let dc = 0; dc >= -1; dc--) {
          const cc = c + dc;
          if (!func[r][cc]) {
            base[r][cc] = si < stream.length ? stream[si] : 0;
            si++;
          }
        }
      }
      up = !up;
      c -= 2;
    }

    const maskCond = (m, r, cc) => {
      switch (m) {
        case 0: return ((r + cc) % 2) === 0;
        case 1: return (r % 2) === 0;
        case 2: return (cc % 3) === 0;
        case 3: return ((r + cc) % 3) === 0;
        case 4: return ((Math.floor(r / 2) + Math.floor(cc / 3)) % 2) === 0;
        case 5: return (((r * cc) % 2) + ((r * cc) % 3)) === 0;
        case 6: return ((((r * cc) % 2) + ((r * cc) % 3)) % 2) === 0;
        default: return ((((r + cc) % 2) + ((r * cc) % 3)) % 2) === 0;
      }
    };

    let best = null, bestScore = 1e9;
    for (let m = 0; m < 8; m++) {
      const mat = base.map(row => new Uint8Array(row));
      for (let r = 0; r < size; r++) {
        for (let cc = 0; cc < size; cc++) {
          if (!func[r][cc] && maskCond(m, r, cc)) mat[r][cc] ^= 1;
        }
      }
      const f = qrBchFormat(0, m); // ECC M = 00
      for (let i = 0; i < 6; i++) mat[8][i] = (f >> (14 - i)) & 1;
      mat[8][7] = (f >> 8) & 1;
      mat[8][8] = (f >> 7) & 1;
      mat[7][8] = (f >> 6) & 1;
      for (let i = 0; i < 6; i++) mat[5 - i][8] = (f >> (5 - i)) & 1;
      for (let i = 0; i < 7; i++) mat[size - 1 - i][8] = (f >> (14 - i)) & 1;
      for (let i = 0; i < 8; i++) mat[8][size - 8 + i] = (f >> (7 - i)) & 1;

      let score = 0;
      for (let r = 0; r < size; r++) {
        let run = 1;
        for (let cc = 1; cc < size; cc++) {
          if (mat[r][cc] === mat[r][cc - 1]) run++;
          else { if (run >= 5) score += 3 + (run - 5); run = 1; }
        }
        if (run >= 5) score += 3 + (run - 5);
      }
      for (let cc = 0; cc < size; cc++) {
        let run = 1;
        for (let r = 1; r < size; r++) {
          if (mat[r][cc] === mat[r - 1][cc]) run++;
          else { if (run >= 5) score += 3 + (run - 5); run = 1; }
        }
        if (run >= 5) score += 3 + (run - 5);
      }
      for (let r = 0; r < size - 1; r++) {
        for (let cc = 0; cc < size - 1; cc++) {
          const v = mat[r][cc];
          if (mat[r][cc + 1] === v && mat[r + 1][cc] === v && mat[r + 1][cc + 1] === v) score += 3;
        }
      }
      let dark = 0;
      for (let r = 0; r < size; r++) for (let cc = 0; cc < size; cc++) dark += mat[r][cc];
      score += Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;

      if (score < bestScore) { bestScore = score; best = mat; }
    }
    return best;
  }

  function buildUpiUri(upiId, shopName, amount, tokenNo) {
    const pa = String(upiId || '').trim();
    if (!pa) return '';
    const pn = encodeURIComponent(String(shopName || 'Professional Laundrywala').slice(0, 48));
    let uri = `upi://pay?pa=${encodeURIComponent(pa)}&pn=${pn}&cu=INR`;
    const amt = round2(amount || 0);
    if (amt > 0.01) uri += `&am=${amt.toFixed(2)}`;
    if (tokenNo) uri += `&tn=${encodeURIComponent(String(tokenNo).slice(0, 24))}`;
    return uri;
  }

  function drawQrToCanvas(ctx, uri, x, y, boxSize) {
    const mat = makeQrMatrix(uri);
    if (!mat) return false;
    const sz = mat.length;
    const quiet = 3;
    const totalMods = sz + quiet * 2;
    const cell = Math.max(2, Math.floor(boxSize / totalMods));
    const drawSz = cell * totalMods;
    const ox = Math.round(x + (boxSize - drawSz) / 2);
    const oy = Math.round(y + (boxSize - drawSz) / 2);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(ox, oy, drawSz, drawSz);
    ctx.fillStyle = '#0F172A';
    for (let r = 0; r < sz; r++) {
      for (let c = 0; c < sz; c++) {
        if (mat[r][c]) {
          ctx.fillRect(ox + (c + quiet) * cell, oy + (r + quiet) * cell, cell, cell);
        }
      }
    }
    return true;
  }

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

  function wrapLines(ctx, text, maxWidth) {
    const paragraphs = String(text || '').split('\n');
    const allLines = [];
    paragraphs.forEach(p => {
      const words = p.trim().split(/\s+/).filter(Boolean);
      if (!words.length) return;
      let line = '';
      words.forEach(w => {
        const test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width > maxWidth && line) {
          allLines.push(line);
          line = w;
        } else {
          line = test;
        }
      });
      if (line) allLines.push(line);
    });
    return allLines;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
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

  function fmtBillRs(n) {
    const val = Math.abs(round2(n));
    return '₹ ' + val.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }

  // Generate Service Bill PNG matching reference 48807.jpg
  async function generateServiceBillPNG(txn, isNewDraft = false) {
    const b = window.AppBranding;
    const W = 1080;
    const OUTER_PAD = 28;
    const PAD = 38;
    const CARD_X = OUTER_PAD;
    const CARD_W = W - OUTER_PAD * 2;
    const LEFT_X = CARD_X + PAD;
    const RIGHT_X = CARD_X + CARD_W - PAD;
    const CONTENT_W = RIGHT_X - LEFT_X;
    const FONT = 'Poppins, "Noto Sans", system-ui, -apple-system, Roboto, Arial, sans-serif';

    const total = round2(txn.total || 0);
    const paid = round2(txn.paid || 0);
    const discount = round2(txn.discount || 0);
    const subtotal = round2(txn.subtotal || (total + discount));
    const bal = round2(total - paid);
    const status = txn.status || deriveStatus(total, paid);
    const { prevBal, overallBal, unpaidTokens } = getPrevBalanceInfo(txn, isNewDraft);
    const combined = round2(prevBal + bal);
    const ymd = toYmd(txn.date || txn.createdAt);
    const timeStr = getTxnTimeStr(txn) || (isNewDraft ? nowTimeStr() : '');

    const liveParty = window.AppParties.find(p => p.id === txn.partyId);
    const partyName = caps((liveParty && liveParty.name) || txn.partyName || 'CUSTOMER');
    const partyPhone = (liveParty && liveParty.phone) || txn.partyPhone || '';
    const partyAddr = (liveParty && liveParty.address) ? caps(liveParty.address) : '';
    const items = Array.isArray(txn.items) && txn.items.length
      ? txn.items
      : [{ name: txn.archived ? 'ARCHIVED SUMMARY (ITEMS CLEARED)' : 'LAUNDRY SERVICE', qty: 1, rate: total, amount: total }];
    const totalQty = round2(items.reduce((s, it) => s + (Number(it.qty) || 0), 0));

    // Preload images (base64 data URLs => zero CORS canvas taint)
    const [logoImg, qrUploadImg, signImg] = await Promise.all([
      loadImg(safeLogoSrc(b.logo)),
      loadImg(safeLogoSrc(b.qrImage)),
      loadImg(safeLogoSrc(b.signature))
    ]);

    // First pass: measure dynamic height
    const mCanvas = document.createElement('canvas');
    mCanvas.width = W;
    mCanvas.height = 100;
    const mctx = mCanvas.getContext('2d');

    const shopMaxW = logoImg ? CONTENT_W - 195 : CONTENT_W;
    mctx.font = `400 22px ${FONT}`;
    const addrLines = b.address ? wrapLines(mctx, b.address, shopMaxW) : [];

    let headerTextH = 54;
    headerTextH += addrLines.length * 29;
    if (b.phone) headerTextH += 30;
    if (b.email) headerTextH += 30;
    const headerBlockH = Math.max(headerTextH, logoImg ? 148 : 0) + 22;

    mctx.font = `400 21px ${FONT}`;
    const billToAddrLines = partyAddr ? wrapLines(mctx, partyAddr, CONTENT_W * 0.54) : [];
    let infoLeftH = 34 + 34;
    if (partyPhone) infoLeftH += 30;
    infoLeftH += billToAddrLines.length * 26;
    let infoRightH = 34 + ((txn.tokenNo || txn.outlet) ? 34 : 0) + 30 + (timeStr ? 30 : 0);
    const infoBlockH = Math.max(infoLeftH, infoRightH) + 24;

    const colHashX = LEFT_X + 14;
    const colNameX = LEFT_X + 66;
    const colNameW = 470;
    const colQtyR = RIGHT_X - 280;
    const colRateR = RIGHT_X - 150;
    const colAmtR = RIGHT_X - 14;

    mctx.font = `500 22px ${FONT}`;
    const rowLayouts = items.map((it, idx) => {
      const nm = caps(it.name || 'ITEM');
      const lines = wrapLines(mctx, nm, colNameW);
      const h = Math.max(52, lines.length * 29 + 22);
      return { idx: idx + 1, lines, qty: round2(it.qty || 0), rate: round2(it.rate || 0), amt: round2(it.amount != null ? it.amount : it.qty * it.rate), h };
    });
    const tableBodyH = Math.max(190, rowLayouts.reduce((s, r) => s + r.h, 0) + 26);

    const leftSplitW = Math.round(CONTENT_W * 0.55);
    mctx.font = `400 21px ${FONT}`;
    const wordsText = numberToWordsIN(total);
    const wordsLines = wrapLines(mctx, wordsText, leftSplitW);
    const termsRaw = (b.terms && b.terms.trim()) ? b.terms.trim() : '';
    mctx.font = `400 20px ${FONT}`;
    const termsLines = termsRaw ? wrapLines(mctx, termsRaw, leftSplitW) : [];
    const noteLines = txn.note ? wrapLines(mctx, 'Note: ' + caps(txn.note), leftSplitW) : [];

    let lowerLeftH = 34 + wordsLines.length * 29 + 26;
    if (termsLines.length) lowerLeftH += 34 + termsLines.length * 27;
    if (noteLines.length) lowerLeftH += 14 + noteLines.length * 26;

    let rRows = 1;
    if (discount > 0.01) rRows += 1;
    rRows += 1;
    if (paid > 0.01) rRows += 1;
    rRows += 1;
    if (Math.abs(prevBal) > 0.01) rRows += 2;
    if (!isNewDraft && Math.abs(overallBal - combined) > 0.01) rRows += 1;
    if (status === 'PAID' && bal <= 0.01) rRows += 1;
    const lowerRightH = rRows * 46 + 24;
    const lowerSplitH = Math.max(lowerLeftH, lowerRightH) + 22;

    const showUpiQr = Boolean(qrUploadImg || (b.upiId && b.upiId.trim()));
    const bottomH = showUpiQr ? 226 : (signImg ? 185 : 150);

    const CARD_H = 32 + headerBlockH + 62 + infoBlockH + 54 + tableBodyH + 54 + 24 + lowerSplitH + 16 + bottomH + 26;
    const H = CARD_H + OUTER_PAD * 2;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#F3F7F9';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    drawRoundedRect(ctx, CARD_X, OUTER_PAD, CARD_W, CARD_H, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#DCECEF';
    ctx.stroke();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, CARD_X, OUTER_PAD, CARD_W, CARD_H, 16);
    ctx.clip();
    const topGrad = ctx.createLinearGradient(CARD_X, 0, CARD_X + CARD_W, 0);
    topGrad.addColorStop(0, '#062C54');
    topGrad.addColorStop(0.55, '#0097A7');
    topGrad.addColorStop(1, '#FF5714');
    ctx.fillStyle = topGrad;
    ctx.fillRect(CARD_X, OUTER_PAD, CARD_W, 10);
    ctx.restore();

    let y = OUTER_PAD + 38;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    let hy = y;
    ctx.fillStyle = '#111827';
    ctx.font = `700 40px ${FONT}`;
    ctx.fillText(b.shopName || DEFAULT_SHOP_NAME, LEFT_X, hy, shopMaxW);
    hy += 50;

    ctx.fillStyle = '#374151';
    ctx.font = `400 22px ${FONT}`;
    addrLines.forEach(line => {
      ctx.fillText(line, LEFT_X, hy);
      hy += 29;
    });
    if (b.phone) {
      ctx.fillText(`Phone no.: ${b.phone}`, LEFT_X, hy);
      hy += 30;
    }
    if (b.email) {
      ctx.fillText(`Email: ${b.email}`, LEFT_X, hy);
      hy += 30;
    }

    if (logoImg) {
      const maxLw = 172, maxLh = 148;
      const sc = Math.min(maxLw / logoImg.width, maxLh / logoImg.height);
      const dw = logoImg.width * sc;
      const dh = logoImg.height * sc;
      ctx.drawImage(logoImg, RIGHT_X - dw, y - 4, dw, dh);
    }

    y += headerBlockH;

    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(LEFT_X, y);
    ctx.lineTo(RIGHT_X, y);
    ctx.stroke();

    y += 18;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#00B0C8';
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText('Service Bill', W / 2, y);
    y += 50;

    let ly = y;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#111827';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('Bill To', LEFT_X, ly);
    ly += 33;
    ctx.fillStyle = '#062C54';
    ctx.font = `700 25px ${FONT}`;
    ctx.fillText(partyName, LEFT_X, ly, CONTENT_W * 0.54);
    ly += 34;
    ctx.fillStyle = '#374151';
    ctx.font = `400 21px ${FONT}`;
    if (partyPhone) {
      ctx.fillText(`Contact No.: ${partyPhone}`, LEFT_X, ly);
      ly += 30;
    }
    billToAddrLines.forEach(line => {
      ctx.fillText(line, LEFT_X, ly);
      ly += 26;
    });

    let ry = y;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#111827';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('Invoice Details', RIGHT_X, ry);
    ry += 33;
    const tokOutLine = formatTokenWithOutlet(txn.tokenNo, txn.outlet);
    if (tokOutLine) {
      ctx.fillStyle = '#062C54';
      ctx.font = `700 24px ${FONT}`;
      ctx.fillText(tokOutLine, RIGHT_X, ry);
      ry += 33;
    }
    ctx.fillStyle = '#374151';
    ctx.font = `400 21px ${FONT}`;
    ctx.fillText(`Date: ${fmtDateDDMMYYYY(ymd)}`, RIGHT_X, ry);
    ry += 30;
    if (timeStr) {
      ctx.fillText(`Time: ${timeStr}`, RIGHT_X, ry);
      ry += 30;
    }

    y += infoBlockH;

    const thGrad = ctx.createLinearGradient(LEFT_X, y, RIGHT_X, y);
    thGrad.addColorStop(0, '#0097A7');
    thGrad.addColorStop(0.5, '#00B8D4');
    thGrad.addColorStop(1, '#00BCE8');
    ctx.fillStyle = thGrad;
    ctx.fillRect(LEFT_X, y, CONTENT_W, 52);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 22px ${FONT}`;
    ctx.textBaseline = 'middle';
    const thMid = y + 26;
    ctx.textAlign = 'left';
    ctx.fillText('#', colHashX, thMid);
    ctx.fillText('Item Name', colNameX, thMid);
    ctx.textAlign = 'right';
    ctx.fillText('Quantity', colQtyR, thMid);
    ctx.fillText('Price/ Unit', colRateR, thMid);
    ctx.fillText('Amount', colAmtR, thMid);
    ctx.textBaseline = 'top';
    y += 52;

    const tableStartY = y;
    rowLayouts.forEach((row, i) => {
      if (i % 2 === 1) {
        ctx.fillStyle = '#F7FBFD';
        ctx.fillRect(LEFT_X, y, CONTENT_W, row.h);
      }
      ctx.fillStyle = '#111827';
      ctx.font = `500 22px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(String(row.idx), colHashX, y + 14);
      row.lines.forEach((ln, li) => {
        ctx.fillText(ln, colNameX, y + 14 + li * 29);
      });
      ctx.textAlign = 'right';
      ctx.font = `400 22px ${FONT}`;
      ctx.fillText(String(row.qty), colQtyR, y + 14);
      ctx.fillText(fmtBillRs(row.rate), colRateR, y + 14);
      ctx.font = `600 22px ${FONT}`;
      ctx.fillText(fmtBillRs(row.amt), colAmtR, y + 14);
      y += row.h;
      ctx.strokeStyle = '#E5E7EB';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(LEFT_X, y);
      ctx.lineTo(RIGHT_X, y);
      ctx.stroke();
    });

    y = Math.max(y + 12, tableStartY + tableBodyH);

    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(LEFT_X, y);
    ctx.lineTo(RIGHT_X, y);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    const totMid = y + 27;
    ctx.fillStyle = '#111827';
    ctx.font = `700 23px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('Total', colNameX, totMid);
    ctx.textAlign = 'right';
    ctx.fillText(String(totalQty), colQtyR, totMid);
    ctx.fillText(fmtBillRs(subtotal), colAmtR, totMid);
    ctx.textBaseline = 'top';
    y += 54;

    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(LEFT_X, y);
    ctx.lineTo(RIGHT_X, y);
    ctx.stroke();
    y += 24;

    const splitTopY = y;
    let lly = splitTopY;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#111827';
    ctx.font = `700 21px ${FONT}`;
    ctx.fillText('Invoice Amount In Words', LEFT_X, lly);
    lly += 33;
    ctx.fillStyle = '#1F2937';
    ctx.font = `400 21px ${FONT}`;
    wordsLines.forEach(ln => {
      ctx.fillText(ln, LEFT_X, lly);
      lly += 29;
    });

    if (termsLines.length) {
      lly += 20;
      ctx.fillStyle = '#111827';
      ctx.font = `700 21px ${FONT}`;
      ctx.fillText('Terms And Conditions', LEFT_X, lly);
      lly += 32;
      ctx.fillStyle = '#374151';
      ctx.font = `400 20px ${FONT}`;
      termsLines.forEach(ln => {
        ctx.fillText(ln, LEFT_X, lly);
        lly += 27;
      });
    }
    if (noteLines.length) {
      lly += 14;
      ctx.fillStyle = '#062C54';
      ctx.font = `600 19px ${FONT}`;
      noteLines.forEach(ln => {
        ctx.fillText(ln, LEFT_X, lly);
        lly += 26;
      });
    }

    const rtX = LEFT_X + leftSplitW + 24;
    const rtW = RIGHT_X - rtX;
    let rry = splitTopY;

    const drawTotRow = (label, valText, opts = {}) => {
      const rh = opts.bar ? 46 : 42;
      if (opts.bar) {
        ctx.fillStyle = '#00B4D8';
        ctx.fillRect(rtX - 10, rry - 4, rtW + 10, rh);
      }
      ctx.textBaseline = 'middle';
      const mid = rry - 4 + rh / 2;
      ctx.textAlign = 'left';
      ctx.fillStyle = opts.bar ? '#FFFFFF' : (opts.labelColor || '#374151');
      ctx.font = `${opts.bold || opts.bar ? '700' : '500'} ${opts.bar ? 23 : 21}px ${FONT}`;
      ctx.fillText(label, rtX, mid);
      ctx.textAlign = 'right';
      ctx.fillStyle = opts.bar ? '#FFFFFF' : (opts.valColor || '#111827');
      ctx.font = `${opts.bold || opts.bar ? '700' : '500'} ${opts.bar ? 23 : 21}px ${FONT}`;
      ctx.fillText(valText, RIGHT_X - 8, mid);
      ctx.textBaseline = 'top';
      rry += rh + (opts.bar ? 4 : 2);
    };

    drawTotRow('Sub Total', fmtBillRs(subtotal));
    if (discount > 0.01) {
      drawTotRow('Discount', '- ' + fmtBillRs(discount), { valColor: '#047857' });
    }
    drawTotRow('Total', fmtBillRs(total), { bar: true });
    if (paid > 0.01) {
      drawTotRow('Received', fmtBillRs(paid), { valColor: '#047857' });
    }
    drawTotRow('Balance', bal > 0.01 ? fmtBillRs(bal) : '₹ 0', {
      valColor: bal > 0.01 ? '#111827' : '#15803d',
      bold: bal <= 0.01
    });

    if (Math.abs(prevBal) > 0.01) {
      const prevLabel = prevBal > 0.01 ? 'Previous Balance' : 'Previous Advance';
      drawTotRow(prevLabel, (prevBal < 0 ? '- ' : '') + fmtBillRs(prevBal), {
        valColor: prevBal > 0.01 ? '#111827' : '#0e7490'
      });
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(rtX - 6, rry + 1);
      ctx.lineTo(RIGHT_X, rry + 1);
      ctx.stroke();
      rry += 8;
      drawTotRow('Current Balance', (combined < 0 ? '- ' : '') + fmtBillRs(combined), {
        bold: true,
        labelColor: '#062C54',
        valColor: combined > 0.01 ? '#BE123C' : '#047857'
      });
    }
    if (!isNewDraft && Math.abs(overallBal - combined) > 0.01) {
      drawTotRow('Overall Due', (overallBal < 0 ? '- ' : '') + fmtBillRs(overallBal), {
        labelColor: '#64748B',
        valColor: overallBal > 0.01 ? '#BE123C' : '#15803D'
      });
    }
    if (status === 'PAID' && bal <= 0.01) {
      const badgeW = 148, badgeH = 34;
      const bx = RIGHT_X - badgeW - 6;
      drawRoundedRect(ctx, bx, rry + 4, badgeW, badgeH, 17);
      ctx.fillStyle = '#DCFCE7';
      ctx.fill();
      ctx.strokeStyle = '#16A34A';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#15803D';
      ctx.font = `700 17px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓ PAID', bx + badgeW / 2, rry + 4 + badgeH / 2);
      ctx.textBaseline = 'top';
      rry += 44;
    }

    y = splitTopY + lowerSplitH;

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(LEFT_X, y);
    ctx.lineTo(RIGHT_X, y);
    ctx.stroke();
    y += 18;

    const payableAmt = Math.abs(prevBal) > 0.01 ? Math.max(0, combined) : Math.max(0, bal);
    if (qrUploadImg) {
      const qBox = 162;
      ctx.drawImage(qrUploadImg, LEFT_X + 6, y + 4, qBox, qBox);
      ctx.fillStyle = '#111827';
      ctx.font = `700 16px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('UPI', LEFT_X + 10, y + qBox + 14);
      drawRoundedRect(ctx, LEFT_X + 46, y + qBox + 11, 118, 26, 5);
      ctx.fillStyle = '#0097A7';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SCAN TO PAY', LEFT_X + 105, y + qBox + 24);
      ctx.textBaseline = 'top';
    } else if (b.upiId && b.upiId.trim()) {
      const upiUri = buildUpiUri(b.upiId, b.shopName, payableAmt, txn.tokenNo);
      const qBox = 166;
      ctx.imageSmoothingEnabled = false;
      const ok = drawQrToCanvas(ctx, upiUri, LEFT_X + 4, y + 2, qBox);
      ctx.imageSmoothingEnabled = true;
      if (ok) {
        ctx.fillStyle = '#111827';
        ctx.font = `700 16px ${FONT}`;
        ctx.textAlign = 'left';
        ctx.fillText('UPI', LEFT_X + 10, y + qBox + 12);
        drawRoundedRect(ctx, LEFT_X + 46, y + qBox + 9, 122, 26, 5);
        ctx.fillStyle = '#0097A7';
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 13px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(payableAmt > 0.01 ? `PAY ${fmtBillRs(payableAmt)}` : 'SCAN TO PAY', LEFT_X + 107, y + qBox + 22);
        ctx.textBaseline = 'top';
      }
    } else {
      ctx.fillStyle = '#64748B';
      ctx.font = `500 20px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('Thank you for choosing', LEFT_X, y + 54);
      ctx.fillStyle = '#062C54';
      ctx.font = `700 22px ${FONT}`;
      ctx.fillText(b.shopName || DEFAULT_SHOP_NAME, LEFT_X, y + 84, leftSplitW);
    }

    const sigCenterX = rtX + rtW / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1F2937';
    ctx.font = `500 21px ${FONT}`;
    ctx.fillText(`For: ${b.shopName || DEFAULT_SHOP_NAME}`, sigCenterX, y + 18, rtW);

    if (signImg) {
      const maxSw = 230, maxSh = 86;
      const ssc = Math.min(maxSw / signImg.width, maxSh / signImg.height);
      const sdw = signImg.width * ssc;
      const sdh = signImg.height * ssc;
      ctx.drawImage(signImg, sigCenterX - sdw / 2, y + 52 + (maxSh - sdh) / 2, sdw, sdh);
    }
    const sigLineY = y + (showUpiQr ? 152 : 124);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(sigCenterX - 115, sigLineY);
    ctx.lineTo(sigCenterX + 115, sigLineY);
    ctx.stroke();

    ctx.fillStyle = '#111827';
    ctx.font = `700 21px ${FONT}`;
    ctx.fillText(b.signLabel || DEFAULT_SIGN_LABEL, sigCenterX, sigLineY + 12, rtW);

    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        const dataUrl = canvas.toDataURL('image/png', 0.95);
        resolve({ blob, dataUrl });
      }, 'image/png');
    });
  }

  function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 250);
  }

  function dataUrlToU8(dataUrl) {
    const b64 = dataUrl.split(',')[1] || '';
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function buildBillPdfFromCanvases(canvases) {
    const te = new TextEncoder();
    const chunks = [];
    let offset = 0;
    const offsets = [0];
    const pushBytes = (u8) => { chunks.push(u8); offset += u8.length; };
    const pushStr = (str) => pushBytes(te.encode(str));

    pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2D, 0x31, 0x2E, 0x34, 0x0A, 0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
    const numPages = canvases.length;
    const pageObjIds = [];
    for (let i = 0; i < numPages; i++) pageObjIds.push(3 + i * 3 + 2);

    offsets.push(offset);
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    offsets.push(offset);
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map(id => id + ' 0 R').join(' ')}] /Count ${numPages} >>\nendobj\n`);

    for (let i = 0; i < numPages; i++) {
      const c = canvases[i];
      const jpegBytes = dataUrlToU8(c.toDataURL('image/jpeg', 0.90));
      const imgId = 3 + i * 3;
      const cntId = imgId + 1;
      const pgId = imgId + 2;

      offsets.push(offset);
      pushStr(
        `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
      );
      pushBytes(jpegBytes);
      pushStr('\nendstream\nendobj\n');

      const streamBody = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q\n';
      offsets.push(offset);
      pushStr(`${cntId} 0 obj\n<< /Length ${streamBody.length} >>\nstream\n${streamBody}endstream\nendobj\n`);

      offsets.push(offset);
      pushStr(
        `${pgId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] ` +
        `/Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${cntId} 0 R >>\nendobj\n`
      );
    }

    const xrefOffset = offset;
    const totalObjs = offsets.length;
    pushStr(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
    for (let i = 1; i < totalObjs; i++) pushStr(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
    pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
    return new Blob(chunks, { type: 'application/pdf' });
  }

  // Multi-Page Branded A4 Service Bill PDF (auto-used when unique items > 15)
  async function generateServiceBillPDF(txn, isNewDraft = false) {
    const b = window.AppBranding;
    const W = 1240, H = 1754;
    const M_X = 60;
    const LEFT_X = M_X, RIGHT_X = W - M_X;
    const CONTENT_W = RIGHT_X - LEFT_X;
    const FOOTER_TOP = H - 72;
    const FONT = 'Poppins, "Noto Sans", system-ui, -apple-system, Roboto, Arial, sans-serif';

    const total = round2(txn.total || 0);
    const paid = round2(txn.paid || 0);
    const discount = round2(txn.discount || 0);
    const subtotal = round2(txn.subtotal || (total + discount));
    const bal = round2(total - paid);
    const status = txn.status || deriveStatus(total, paid);
    const { prevBal, overallBal } = getPrevBalanceInfo(txn, isNewDraft);
    const combined = round2(prevBal + bal);
    const ymd = toYmd(txn.date || txn.createdAt);
    const timeStr = getTxnTimeStr(txn) || (isNewDraft ? nowTimeStr() : '');
    const tokOutLine = formatTokenWithOutlet(txn.tokenNo, txn.outlet);

    const liveParty = window.AppParties.find(p => p.id === txn.partyId);
    const partyName = caps((liveParty && liveParty.name) || txn.partyName || 'CUSTOMER');
    const partyPhone = (liveParty && liveParty.phone) || txn.partyPhone || '';
    const partyAddr = (liveParty && liveParty.address) ? caps(liveParty.address) : '';
    const items = Array.isArray(txn.items) && txn.items.length
      ? txn.items
      : [{ name: txn.archived ? 'ARCHIVED SUMMARY (ITEMS CLEARED)' : 'LAUNDRY SERVICE', qty: 1, rate: total, amount: total }];
    const totalQty = round2(items.reduce((s, it) => s + (Number(it.qty) || 0), 0));

    const [logoImg, qrUploadImg, signImg] = await Promise.all([
      loadImg(safeLogoSrc(b.logo)),
      loadImg(safeLogoSrc(b.qrImage)),
      loadImg(safeLogoSrc(b.signature))
    ]);

    const colHashX = LEFT_X + 14;
    const colNameX = LEFT_X + 68;
    const colNameW = 570;
    const colQtyR = RIGHT_X - 305;
    const colRateR = RIGHT_X - 160;
    const colAmtR = RIGHT_X - 14;

    const pages = [];
    let canvas, ctx, y;

    function newPage(isFirst) {
      canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      ctx = canvas.getContext('2d');
      pages.push(canvas);

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, W, H);

      const topGrad = ctx.createLinearGradient(0, 0, W, 0);
      topGrad.addColorStop(0, '#062C54');
      topGrad.addColorStop(0.55, '#0097A7');
      topGrad.addColorStop(1, '#FF5714');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, W, 14);

      y = 42;
      ctx.textBaseline = 'top';

      if (isFirst) {
        const shopMaxW = logoImg ? CONTENT_W - 195 : CONTENT_W;
        let hy = y;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#111827';
        ctx.font = `700 40px ${FONT}`;
        ctx.fillText(b.shopName || DEFAULT_SHOP_NAME, LEFT_X, hy, shopMaxW);
        hy += 50;

        ctx.fillStyle = '#374151';
        ctx.font = `400 21px ${FONT}`;
        if (b.address) {
          wrapLines(ctx, b.address, shopMaxW).forEach(ln => { ctx.fillText(ln, LEFT_X, hy); hy += 28; });
        }
        const contactStr = [b.phone ? `Phone no.: ${b.phone}` : '', b.email ? `Email: ${b.email}` : ''].filter(Boolean).join('   |   ');
        if (contactStr) { ctx.fillText(contactStr, LEFT_X, hy, shopMaxW); hy += 29; }

        if (logoImg) {
          const sc = Math.min(168 / logoImg.width, 138 / logoImg.height);
          const dw = logoImg.width * sc, dh = logoImg.height * sc;
          ctx.drawImage(logoImg, RIGHT_X - dw, y - 4, dw, dh);
        }
        y = Math.max(hy, logoImg ? y + 140 : hy) + 14;

        ctx.strokeStyle = '#94A3B8'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(LEFT_X, y); ctx.lineTo(RIGHT_X, y); ctx.stroke();
        y += 16;

        ctx.textAlign = 'center';
        ctx.fillStyle = '#00B0C8';
        ctx.font = `700 34px ${FONT}`;
        ctx.fillText('Service Bill', W / 2, y);
        y += 46;

        // Bill To + Invoice Details
        let ly = y;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#111827'; ctx.font = `700 21px ${FONT}`;
        ctx.fillText('Bill To', LEFT_X, ly); ly += 31;
        ctx.fillStyle = '#062C54'; ctx.font = `700 25px ${FONT}`;
        ctx.fillText(partyName, LEFT_X, ly, CONTENT_W * 0.56); ly += 33;
        ctx.fillStyle = '#374151'; ctx.font = `400 20px ${FONT}`;
        if (partyPhone) { ctx.fillText(`Contact No.: ${partyPhone}`, LEFT_X, ly); ly += 28; }
        if (partyAddr) {
          wrapLines(ctx, partyAddr, CONTENT_W * 0.56).forEach(ln => { ctx.fillText(ln, LEFT_X, ly); ly += 25; });
        }

        let ry = y;
        ctx.textAlign = 'right';
        ctx.fillStyle = '#111827'; ctx.font = `700 21px ${FONT}`;
        ctx.fillText('Invoice Details', RIGHT_X, ry); ry += 31;
        if (tokOutLine) {
          ctx.fillStyle = '#062C54'; ctx.font = `700 24px ${FONT}`;
          ctx.fillText(tokOutLine, RIGHT_X, ry); ry += 32;
        }
        ctx.fillStyle = '#374151'; ctx.font = `400 20px ${FONT}`;
        ctx.fillText(`Date: ${fmtDateDDMMYYYY(ymd)}`, RIGHT_X, ry); ry += 28;
        if (timeStr) { ctx.fillText(`Time: ${timeStr}`, RIGHT_X, ry); ry += 28; }

        y = Math.max(ly, ry) + 18;
      } else {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#062C54'; ctx.font = `700 22px ${FONT}`;
        ctx.fillText(`${b.shopName || DEFAULT_SHOP_NAME}  —  Service Bill`, LEFT_X, y);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#475569'; ctx.font = `600 19px ${FONT}`;
        ctx.fillText([partyName, tokOutLine].filter(Boolean).join('  •  '), RIGHT_X, y + 2);
        y += 36;
        ctx.strokeStyle = '#DCECEF'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(LEFT_X, y); ctx.lineTo(RIGHT_X, y); ctx.stroke();
        y += 16;
      }
    }

    function drawTableHead() {
      const thGrad = ctx.createLinearGradient(LEFT_X, y, RIGHT_X, y);
      thGrad.addColorStop(0, '#0097A7');
      thGrad.addColorStop(0.5, '#00B8D4');
      thGrad.addColorStop(1, '#00BCE8');
      ctx.fillStyle = thGrad;
      ctx.fillRect(LEFT_X, y, CONTENT_W, 48);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 21px ${FONT}`;
      ctx.textBaseline = 'middle';
      const mid = y + 24;
      ctx.textAlign = 'left';
      ctx.fillText('#', colHashX, mid);
      ctx.fillText('Item Name', colNameX, mid);
      ctx.textAlign = 'right';
      ctx.fillText('Quantity', colQtyR, mid);
      ctx.fillText('Price/ Unit', colRateR, mid);
      ctx.fillText('Amount', colAmtR, mid);
      ctx.textBaseline = 'top';
      y += 48;
    }

    function ensureSpace(needH, redrawHead) {
      if (y + needH > FOOTER_TOP) {
        newPage(false);
        if (redrawHead) drawTableHead();
      }
    }

    newPage(true);
    drawTableHead();

    items.forEach((it, idx) => {
      ctx.font = `500 21px ${FONT}`;
      const nmLines = wrapLines(ctx, caps(it.name || 'ITEM'), colNameW);
      const rh = Math.max(48, nmLines.length * 27 + 20);
      ensureSpace(rh + 4, true);

      if (idx % 2 === 1) {
        ctx.fillStyle = '#F7FBFD';
        ctx.fillRect(LEFT_X, y, CONTENT_W, rh);
      }
      ctx.fillStyle = '#111827';
      ctx.font = `500 21px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(String(idx + 1), colHashX, y + 12);
      nmLines.forEach((ln, li) => ctx.fillText(ln, colNameX, y + 12 + li * 27));

      const qty = round2(it.qty || 0);
      const rate = round2(it.rate || 0);
      const amt = round2(it.amount != null ? it.amount : qty * rate);
      ctx.textAlign = 'right';
      ctx.font = `400 21px ${FONT}`;
      ctx.fillText(String(qty), colQtyR, y + 12);
      ctx.fillText(fmtBillRs(rate), colRateR, y + 12);
      ctx.font = `600 21px ${FONT}`;
      ctx.fillText(fmtBillRs(amt), colAmtR, y + 12);

      y += rh;
      ctx.strokeStyle = '#E5E7EB'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(LEFT_X, y); ctx.lineTo(RIGHT_X, y); ctx.stroke();
    });

    // Total row
    ensureSpace(64, false);
    ctx.strokeStyle = '#64748B'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(LEFT_X, y); ctx.lineTo(RIGHT_X, y); ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#111827'; ctx.font = `700 22px ${FONT}`;
    ctx.textAlign = 'left'; ctx.fillText('Total', colNameX, y + 26);
    ctx.textAlign = 'right';
    ctx.fillText(String(totalQty), colQtyR, y + 26);
    ctx.fillText(fmtBillRs(subtotal), colAmtR, y + 26);
    ctx.textBaseline = 'top';
    y += 52;
    ctx.strokeStyle = '#64748B'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(LEFT_X, y); ctx.lineTo(RIGHT_X, y); ctx.stroke();
    y += 22;

    // Measure lower summary + QR/Signature block to keep it intact on one page
    const leftSplitW = Math.round(CONTENT_W * 0.55);
    ctx.font = `400 20px ${FONT}`;
    const wordsLines = wrapLines(ctx, numberToWordsIN(total), leftSplitW);
    const termsRaw = (b.terms && b.terms.trim()) ? b.terms.trim() : '';
    ctx.font = `400 19px ${FONT}`;
    const termsLines = termsRaw ? wrapLines(ctx, termsRaw, leftSplitW) : [];
    const noteLines = txn.note ? wrapLines(ctx, 'Note: ' + caps(txn.note), leftSplitW) : [];

    let lowerLeftH = 32 + wordsLines.length * 27 + 22;
    if (termsLines.length) lowerLeftH += 32 + termsLines.length * 26;
    if (noteLines.length) lowerLeftH += 14 + noteLines.length * 25;

    let rRows = 3 + (discount > 0.01 ? 1 : 0) + (paid > 0.01 ? 1 : 0) + (Math.abs(prevBal) > 0.01 ? 2 : 0) + (!isNewDraft && Math.abs(overallBal - combined) > 0.01 ? 1 : 0) + (status === 'PAID' && bal <= 0.01 ? 1 : 0);
    const lowerSplitH = Math.max(lowerLeftH, rRows * 44 + 20) + 18;
    const showUpiQr = Boolean(qrUploadImg || (b.upiId && b.upiId.trim()));
    const bottomH = showUpiQr ? 215 : (signImg ? 175 : 140);

    ensureSpace(lowerSplitH + bottomH + 24, false);

    const splitTopY = y;
    let lly = splitTopY;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#111827'; ctx.font = `700 20px ${FONT}`;
    ctx.fillText('Invoice Amount In Words', LEFT_X, lly); lly += 31;
    ctx.fillStyle = '#1F2937'; ctx.font = `400 20px ${FONT}`;
    wordsLines.forEach(ln => { ctx.fillText(ln, LEFT_X, lly); lly += 27; });

    if (termsLines.length) {
      lly += 18;
      ctx.fillStyle = '#111827'; ctx.font = `700 20px ${FONT}`;
      ctx.fillText('Terms And Conditions', LEFT_X, lly); lly += 30;
      ctx.fillStyle = '#374151'; ctx.font = `400 19px ${FONT}`;
      termsLines.forEach(ln => { ctx.fillText(ln, LEFT_X, lly); lly += 26; });
    }
    if (noteLines.length) {
      lly += 12;
      ctx.fillStyle = '#062C54'; ctx.font = `600 18.5px ${FONT}`;
      noteLines.forEach(ln => { ctx.fillText(ln, LEFT_X, lly); lly += 25; });
    }

    const rtX = LEFT_X + leftSplitW + 24;
    const rtW = RIGHT_X - rtX;
    let rry = splitTopY;

    const drawTotRow = (label, valText, opts = {}) => {
      const rh = opts.bar ? 44 : 40;
      if (opts.bar) {
        ctx.fillStyle = '#00B4D8';
        ctx.fillRect(rtX - 10, rry - 4, rtW + 10, rh);
      }
      ctx.textBaseline = 'middle';
      const mid = rry - 4 + rh / 2;
      ctx.textAlign = 'left';
      ctx.fillStyle = opts.bar ? '#FFFFFF' : (opts.labelColor || '#374151');
      ctx.font = `${opts.bold || opts.bar ? '700' : '500'} ${opts.bar ? 22 : 20}px ${FONT}`;
      ctx.fillText(label, rtX, mid);
      ctx.textAlign = 'right';
      ctx.fillStyle = opts.bar ? '#FFFFFF' : (opts.valColor || '#111827');
      ctx.font = `${opts.bold || opts.bar ? '700' : '500'} ${opts.bar ? 22 : 20}px ${FONT}`;
      ctx.fillText(valText, RIGHT_X - 8, mid);
      ctx.textBaseline = 'top';
      rry += rh + (opts.bar ? 4 : 2);
    };

    drawTotRow('Sub Total', fmtBillRs(subtotal));
    if (discount > 0.01) drawTotRow('Discount', '- ' + fmtBillRs(discount), { valColor: '#047857' });
    drawTotRow('Total', fmtBillRs(total), { bar: true });
    if (paid > 0.01) drawTotRow('Received', fmtBillRs(paid), { valColor: '#047857' });
    drawTotRow('Balance', bal > 0.01 ? fmtBillRs(bal) : '₹ 0', { valColor: bal > 0.01 ? '#111827' : '#15803d', bold: bal <= 0.01 });

    if (Math.abs(prevBal) > 0.01) {
      drawTotRow(prevBal > 0.01 ? 'Previous Balance' : 'Previous Advance', (prevBal < 0 ? '- ' : '') + fmtBillRs(prevBal), { valColor: prevBal > 0.01 ? '#111827' : '#0e7490' });
      ctx.strokeStyle = '#94A3B8'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(rtX - 6, rry + 1); ctx.lineTo(RIGHT_X, rry + 1); ctx.stroke();
      rry += 8;
      drawTotRow('Current Balance', (combined < 0 ? '- ' : '') + fmtBillRs(combined), { bold: true, labelColor: '#062C54', valColor: combined > 0.01 ? '#BE123C' : '#047857' });
    }
    if (!isNewDraft && Math.abs(overallBal - combined) > 0.01) {
      drawTotRow('Overall Due', (overallBal < 0 ? '- ' : '') + fmtBillRs(overallBal), { labelColor: '#64748B', valColor: overallBal > 0.01 ? '#BE123C' : '#15803D' });
    }
    if (status === 'PAID' && bal <= 0.01) {
      const badgeW = 144, badgeH = 32;
      const bx = RIGHT_X - badgeW - 6;
      drawRoundedRect(ctx, bx, rry + 4, badgeW, badgeH, 16);
      ctx.fillStyle = '#DCFCE7'; ctx.fill();
      ctx.strokeStyle = '#16A34A'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#15803D'; ctx.font = `700 16.5px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('✓ PAID', bx + badgeW / 2, rry + 4 + badgeH / 2);
      ctx.textBaseline = 'top';
    }

    y = splitTopY + lowerSplitH;
    ctx.strokeStyle = '#E2E8F0'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(LEFT_X, y); ctx.lineTo(RIGHT_X, y); ctx.stroke();
    y += 16;

    const payableAmt = Math.abs(prevBal) > 0.01 ? Math.max(0, combined) : Math.max(0, bal);
    if (qrUploadImg) {
      const qBox = 156;
      ctx.drawImage(qrUploadImg, LEFT_X + 6, y + 4, qBox, qBox);
      ctx.fillStyle = '#111827'; ctx.font = `700 16px ${FONT}`; ctx.textAlign = 'left';
      ctx.fillText('UPI', LEFT_X + 10, y + qBox + 12);
      drawRoundedRect(ctx, LEFT_X + 46, y + qBox + 9, 116, 25, 5);
      ctx.fillStyle = '#0097A7'; ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.font = `700 13px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('SCAN TO PAY', LEFT_X + 104, y + qBox + 21);
      ctx.textBaseline = 'top';
    } else if (b.upiId && b.upiId.trim()) {
      const upiUri = buildUpiUri(b.upiId, b.shopName, payableAmt, txn.tokenNo);
      const qBox = 160;
      ctx.imageSmoothingEnabled = false;
      const ok = drawQrToCanvas(ctx, upiUri, LEFT_X + 4, y + 2, qBox);
      ctx.imageSmoothingEnabled = true;
      if (ok) {
        ctx.fillStyle = '#111827'; ctx.font = `700 16px ${FONT}`; ctx.textAlign = 'left';
        ctx.fillText('UPI', LEFT_X + 10, y + qBox + 10);
        drawRoundedRect(ctx, LEFT_X + 46, y + qBox + 7, 120, 25, 5);
        ctx.fillStyle = '#0097A7'; ctx.fill();
        ctx.fillStyle = '#FFFFFF'; ctx.font = `700 13px ${FONT}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(payableAmt > 0.01 ? `PAY ${fmtBillRs(payableAmt)}` : 'SCAN TO PAY', LEFT_X + 106, y + qBox + 19);
        ctx.textBaseline = 'top';
      }
    } else {
      ctx.fillStyle = '#64748B'; ctx.font = `500 20px ${FONT}`; ctx.textAlign = 'left';
      ctx.fillText('Thank you for choosing', LEFT_X, y + 48);
      ctx.fillStyle = '#062C54'; ctx.font = `700 22px ${FONT}`;
      ctx.fillText(b.shopName || DEFAULT_SHOP_NAME, LEFT_X, y + 78, leftSplitW);
    }

    const sigCenterX = rtX + rtW / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1F2937'; ctx.font = `500 20px ${FONT}`;
    ctx.fillText(`For: ${b.shopName || DEFAULT_SHOP_NAME}`, sigCenterX, y + 14, rtW);
    if (signImg) {
      const ssc = Math.min(220 / signImg.width, 82 / signImg.height);
      const sdw = signImg.width * ssc, sdh = signImg.height * ssc;
      ctx.drawImage(signImg, sigCenterX - sdw / 2, y + 46 + (82 - sdh) / 2, sdw, sdh);
    }
    const sigLineY = y + (showUpiQr ? 144 : 116);
    ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(sigCenterX - 110, sigLineY); ctx.lineTo(sigCenterX + 110, sigLineY); ctx.stroke();
    ctx.fillStyle = '#111827'; ctx.font = `700 20px ${FONT}`;
    ctx.fillText(b.signLabel || DEFAULT_SIGN_LABEL, sigCenterX, sigLineY + 12, rtW);

    // Thin page footer on every page
    const totalP = pages.length;
    const genD = new Date();
    const genStr = `Generated on ${genD.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} at ${nowTimeStr()}`;
    pages.forEach((c, idx) => {
      const pctx = c.getContext('2d');
      const fy = H - 48;
      pctx.strokeStyle = '#E2E8F0'; pctx.lineWidth = 1;
      pctx.beginPath(); pctx.moveTo(LEFT_X, fy - 12); pctx.lineTo(RIGHT_X, fy - 12); pctx.stroke();
      pctx.textBaseline = 'top';
      pctx.fillStyle = '#94A3B8'; pctx.font = `300 15px ${FONT}`;
      pctx.textAlign = 'left';
      pctx.fillText(`${genStr}  •  ${b.shopName || DEFAULT_SHOP_NAME}`, LEFT_X, fy);
      pctx.textAlign = 'right';
      pctx.fillText(`Page ${idx + 1} of ${totalP}`, RIGHT_X, fy);
    });

    const pdfBlob = buildBillPdfFromCanvases(pages);
    const pageDataUrls = pages.map(c => c.toDataURL('image/jpeg', 0.85));
    return { pdfBlob, pageDataUrls };
  }

  function downloadPdfBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 300);
  }

  // =========================================================
  // NATIVE ANDROID APK SHARE & SAVE (Capacitor Filesystem + Share)
  // Exposed globally as window.AppNativeShare for Reminder QR etc.
  // =========================================================
  function isNativeApk() {
    try {
      const cap = window.Capacitor;
      if (!cap) return false;
      if (typeof cap.isNativePlatform === 'function') return Boolean(cap.isNativePlatform());
      if (typeof cap.getPlatform === 'function') return cap.getPlatform() !== 'web';
    } catch {}
    return false;
  }

  function getCapPlugin(name) {
    try {
      return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins[name]) || null;
    } catch {
      return null;
    }
  }

  function sanitizeShareFileName(name, fallback) {
    const clean = String(name || fallback || 'ProLaundrywala-File.png')
      .trim()
      .replace(/[^a-zA-Z0-9._-]+/g, '-');
    return clean || (fallback || 'ProLaundrywala-File.png');
  }

  function blobToBase64Raw(blob) {
    return new Promise((resolve, reject) => {
      if (!blob) return reject(new Error('Empty file'));
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const comma = res.indexOf(',');
        resolve(comma >= 0 ? res.slice(comma + 1) : res);
      };
      reader.onerror = () => reject(new Error('Could not read file data'));
      reader.readAsDataURL(blob);
    });
  }

  async function resolveBase64Raw(blob, dataUrl) {
    if (dataUrl && typeof dataUrl === 'string') {
      const comma = dataUrl.indexOf(',');
      const raw = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
      if (raw) return raw;
    }
    return blobToBase64Raw(blob);
  }

  function isShareCancelledError(err) {
    const name = String((err && err.name) || '').toLowerCase();
    const msg = String((err && err.message) || err || '').toLowerCase();
    return name === 'aborterror' || msg.includes('cancel') || msg.includes('dismiss');
  }

  async function nativeShareFile({ blob, dataUrl, fileName, title, text, dialogTitle }) {
    if (!isNativeApk()) return { status: 'not_native' };
    const Filesystem = getCapPlugin('Filesystem');
    const Share = getCapPlugin('Share');
    if (!Filesystem || typeof Filesystem.writeFile !== 'function' || !Share || typeof Share.share !== 'function') {
      return { status: 'missing_plugin' };
    }
    try {
      const safeName = sanitizeShareFileName(fileName, 'Service-Bill.png');
      const b64 = await resolveBase64Raw(blob, dataUrl);
      const writeRes = await Filesystem.writeFile({
        path: safeName,
        data: b64,
        directory: 'CACHE'
      });
      const fileUri = (writeRes && writeRes.uri) ? writeRes.uri : '';
      if (!fileUri) return { status: 'error', error: 'No cached file URI returned' };

      const shareOpts = {
        files: [fileUri],
        dialogTitle: dialogTitle || title || 'Share Bill'
      };
      if (title) shareOpts.title = String(title);
      if (text) shareOpts.text = String(text);

      await Share.share(shareOpts);
      return { status: 'shared' };
    } catch (err) {
      if (isShareCancelledError(err)) return { status: 'cancelled' };
      return { status: 'error', error: (err && err.message) ? String(err.message) : 'Native share failed' };
    }
  }

  async function nativeSaveFile({ blob, dataUrl, fileName, title, text }) {
    if (!isNativeApk()) return { status: 'not_native' };
    const Filesystem = getCapPlugin('Filesystem');
    if (!Filesystem || typeof Filesystem.writeFile !== 'function') {
      return { status: 'missing_plugin' };
    }
    const safeName = sanitizeShareFileName(fileName, 'Service-Bill.png');
    try {
      const b64 = await resolveBase64Raw(blob, dataUrl);
      await Filesystem.writeFile({
        path: safeName,
        data: b64,
        directory: 'DOCUMENTS',
        recursive: true
      });
      return { status: 'saved', path: 'Documents/' + safeName };
    } catch (err) {
      // Fallback on older/restricted Android: open Share sheet so user can Save to Files / Drive / Gallery
      const fallback = await nativeShareFile({ blob, dataUrl, fileName: safeName, title, text, dialogTitle: 'Save / Share File' });
      if (fallback.status === 'shared' || fallback.status === 'cancelled') {
        return { status: fallback.status, fallback: true };
      }
      return { status: 'error', error: (err && err.message) ? String(err.message) : 'Could not save file' };
    }
  }

  async function nativeCopyImage({ blob, dataUrl, mimeType, label }) {
    if (!isNativeApk()) return { status: 'not_native' };
    const ImageClipboard = getCapPlugin('ImageClipboard');
    if (!ImageClipboard || typeof ImageClipboard.copyImage !== 'function') {
      return { status: 'missing_plugin' };
    }
    try {
      const b64 = await resolveBase64Raw(blob, dataUrl);
      const inferredMime = mimeType
        || (blob && blob.type)
        || ((typeof dataUrl === 'string' && dataUrl.startsWith('data:image/jpeg')) ? 'image/jpeg' : 'image/png');
      const res = await ImageClipboard.copyImage({
        data: b64,
        mimeType: inferredMime,
        label: label || 'Service Bill'
      });
      return { status: 'copied', uri: (res && res.uri) || '' };
    } catch (err) {
      return { status: 'error', error: (err && err.message) ? String(err.message) : 'Could not copy image' };
    }
  }

  window.AppNativeShare = {
    isNative: isNativeApk,
    hasPlugins: () => Boolean(getCapPlugin('Filesystem') && getCapPlugin('Share')),
    hasCopyPlugin: () => Boolean(getCapPlugin('ImageClipboard')),
    copyImage: nativeCopyImage,
    shareFile: nativeShareFile,
    saveFile: nativeSaveFile
  };

  async function openPhotoBillModal(txn, phone, isNewDraft = false) {
    if (!can('sendMessages')) {
      showToast('Owner access only');
      return;
    }
    const isPdf = shouldUseBillPdf(txn);
    const tokSlug = caps(txn.tokenNo || 'BILL').replace(/[^A-Z0-9_-]/g, '');
    const outSlug = caps(txn.outlet || '').replace(/[^A-Z0-9_-]/g, '');
    const baseSlug = [outSlug, tokSlug || 'LAUNDRYWALA'].filter(Boolean).join('-');
    const fileName = `Service-Bill-${baseSlug}.${isPdf ? 'pdf' : 'png'}`;

    const bg = document.createElement('div');
    bg.className = 'pb-modal-bg';
    bg.innerHTML = `
      <div class="pb-modal">
        <div class="pb-head">
          <h4>Service Bill ${isPdf ? 'PDF' : 'Photo'} ${txn.tokenNo ? `• ${esc(formatTokenWithOutlet(txn.tokenNo, txn.outlet))}` : ''}</h4>
          <button type="button" id="pb-x" style="border:none;background:none;font-size:20px;color:#64748b;cursor:pointer;line-height:1;">✕</button>
        </div>
        <div class="pb-scroll">
          ${isPdf ? `<div class="pb-pdf-badge" id="pb-pdf-badge">Auto-PDF (${txn.items.length} unique items)</div>` : ''}
          <div id="pb-loading" style="padding:36px 12px;color:#475569;font-size:13px;font-weight:600;">${isPdf ? 'Generating multi-page PDF...' : 'Generating bill photo...'}</div>
          <img id="pb-img" class="pb-img" alt="Service Bill" style="display:none;" />
          <div id="pb-pager-wrap"></div>
          <div class="pb-hint">${isPdf ? 'Tap Share PDF → select WhatsApp → pick customer chat.' : 'Tap Copy Photo &amp; Open WhatsApp → paste from keyboard &amp; Send (or use Share Sheet).'}</div>
        </div>
        <div class="pb-foot">
          ${isPdf
            ? `<button type="button" class="pb-btn-share" id="pb-share-btn" disabled>Share PDF on WhatsApp</button>
               <div class="pb-btn-row">
                 <button type="button" class="pb-btn-sec" id="pb-dl-btn" disabled>Download PDF</button>
                 <button type="button" class="pb-btn-sec" id="pb-txt-btn">Send Text Instead</button>
               </div>`
            : `<button type="button" class="pb-btn-share" id="pb-copy-btn" disabled>Copy Photo &amp; Open WhatsApp</button>
               <div class="pb-btn-row" style="grid-template-columns:1fr 1fr 1fr;">
                 <button type="button" class="pb-btn-sec" id="pb-share-btn" disabled>Share Sheet</button>
                 <button type="button" class="pb-btn-sec" id="pb-dl-btn" disabled>Download</button>
                 <button type="button" class="pb-btn-sec" id="pb-txt-btn">Text Only</button>
               </div>`}
        </div>
      </div>
    `;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.querySelector('#pb-x').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

    bg.querySelector('#pb-txt-btn').onclick = () => {
      openWhatsAppDirect(phone, buildBillWaText(txn, isNewDraft));
    };

    try {
      const imgEl = bg.querySelector('#pb-img');
      const loadEl = bg.querySelector('#pb-loading');
      const shareBtn = bg.querySelector('#pb-share-btn');
      const dlBtn = bg.querySelector('#pb-dl-btn');

      if (isPdf) {
        const { pdfBlob, pageDataUrls } = await generateServiceBillPDF(txn, isNewDraft);
        if (!bg.isConnected) return;
        let curPg = 0;
        const badge = bg.querySelector('#pb-pdf-badge');
        if (badge) badge.textContent = `Auto-PDF • ${txn.items.length} unique items • ${pageDataUrls.length} ${pageDataUrls.length === 1 ? 'page' : 'pages'}`;

        const showPg = () => {
          imgEl.src = pageDataUrls[curPg];
          const pw = bg.querySelector('#pb-pager-wrap');
          if (pw && pageDataUrls.length > 1) {
            pw.innerHTML = `
              <div class="pb-pager">
                <button type="button" class="pb-pg-btn" id="pb-prev" ${curPg === 0 ? 'disabled' : ''}>‹ Prev</button>
                <span style="font-size:12px;font-weight:700;color:#062C54;">Page ${curPg + 1} / ${pageDataUrls.length}</span>
                <button type="button" class="pb-pg-btn" id="pb-next" ${curPg >= pageDataUrls.length - 1 ? 'disabled' : ''}>Next ›</button>
              </div>`;
            pw.querySelector('#pb-prev').onclick = () => { if (curPg > 0) { curPg--; showPg(); } };
            pw.querySelector('#pb-next').onclick = () => { if (curPg < pageDataUrls.length - 1) { curPg++; showPg(); } };
          }
        };
        showPg();
        imgEl.style.display = 'block';
        loadEl.style.display = 'none';
        shareBtn.disabled = false;
        dlBtn.disabled = false;

        const pdfTitle = `${window.AppBranding.shopName || DEFAULT_SHOP_NAME} - ${formatTokenWithOutlet(txn.tokenNo, txn.outlet) || 'Service Bill'}`;
        dlBtn.onclick = async () => {
          if (isNativeApk()) {
            dlBtn.disabled = true;
            const res = await nativeSaveFile({ blob: pdfBlob, fileName, title: pdfTitle, text: buildBillWaText(txn, isNewDraft) });
            dlBtn.disabled = false;
            if (res.status === 'saved') showToast(`Saved in ${res.path}`);
            else if (res.status === 'missing_plugin') showToast('Rebuild APK to enable PDF save');
            else if (res.status === 'error') showToast(`Save failed: ${res.error}`);
            return;
          }
          downloadPdfBlob(pdfBlob, fileName);
          showToast('Bill PDF saved');
        };
        shareBtn.onclick = async () => {
          const shareText = buildBillWaText(txn, isNewDraft);
          if (isNativeApk()) {
            shareBtn.disabled = true;
            const origLbl = shareBtn.textContent;
            shareBtn.textContent = 'Opening Share...';
            const res = await nativeShareFile({ blob: pdfBlob, fileName, title: pdfTitle, text: shareText, dialogTitle: 'Share Service Bill PDF' });
            shareBtn.disabled = false;
            shareBtn.textContent = origLbl;
            if (res.status === 'missing_plugin') showToast('Rebuild APK to enable PDF share');
            else if (res.status === 'error') showToast(`Share failed: ${res.error}`);
            return;
          }
          try {
            if (pdfBlob && typeof File === 'function' && navigator.share) {
              const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
              const canFiles = typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : true;
              if (canFiles) {
                await navigator.share({
                  files: [file],
                  title: pdfTitle,
                  text: shareText
                });
                return;
              }
            }
            downloadPdfBlob(pdfBlob, fileName);
            showToast('Saved PDF — attach it in WhatsApp');
          } catch (err) {
            if (isShareCancelledError(err)) return;
            downloadPdfBlob(pdfBlob, fileName);
            showToast('Saved PDF — attach it in WhatsApp');
          }
        };
      } else {
        const { blob, dataUrl } = await generateServiceBillPNG(txn, isNewDraft);
        if (!bg.isConnected) return;

        const copyBtn = bg.querySelector('#pb-copy-btn');
        imgEl.src = dataUrl;
        imgEl.style.display = 'block';
        loadEl.style.display = 'none';
        shareBtn.disabled = false;
        dlBtn.disabled = false;
        if (copyBtn) copyBtn.disabled = false;

        const pngTitle = `${window.AppBranding.shopName || DEFAULT_SHOP_NAME} - ${formatTokenWithOutlet(txn.tokenNo, txn.outlet) || 'Service Bill'}`;

        if (copyBtn) {
          copyBtn.onclick = async () => {
            const shareText = buildBillWaText(txn, isNewDraft);
            copyBtn.disabled = true;
            const origTxt = copyBtn.textContent;
            copyBtn.textContent = 'Copying...';
            try {
              if (isNativeApk()) {
                const res = await nativeCopyImage({ blob, dataUrl, mimeType: 'image/png', label: pngTitle });
                if (res.status === 'copied') {
                  showToast('Bill photo copied! Paste from keyboard & Send');
                  openWhatsAppDirect(phone, shareText);
                  return;
                }
                if (res.status === 'missing_plugin') {
                  showToast('Rebuild APK to enable Copy Photo — use Share Sheet');
                } else {
                  showToast(`Copy failed: ${res.error || 'Unknown error'}`);
                }
              } else if (blob && navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem === 'function') {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                showToast('Bill photo copied! Paste from keyboard & Send');
                openWhatsAppDirect(phone, shareText);
                return;
              } else {
                showToast('Image copy not supported — use Share Sheet');
              }
            } catch (err) {
              showToast(`Copy failed: ${(err && err.message) ? err.message : 'blocked'}`);
            } finally {
              copyBtn.disabled = false;
              copyBtn.textContent = origTxt;
            }
          };
        }
        dlBtn.onclick = async () => {
          if (isNativeApk()) {
            dlBtn.disabled = true;
            const res = await nativeSaveFile({ blob, dataUrl, fileName, title: pngTitle, text: buildBillWaText(txn, isNewDraft) });
            dlBtn.disabled = false;
            if (res.status === 'saved') showToast(`Saved in ${res.path}`);
            else if (res.status === 'missing_plugin') showToast('Rebuild APK to enable photo save');
            else if (res.status === 'error') showToast(`Save failed: ${res.error}`);
            return;
          }
          downloadDataUrl(dataUrl, fileName);
          showToast('Bill photo saved');
        };

        shareBtn.onclick = async () => {
          const shareText = buildBillWaText(txn, isNewDraft);
          if (isNativeApk()) {
            shareBtn.disabled = true;
            const origLbl = shareBtn.textContent;
            shareBtn.textContent = 'Opening Share...';
            const res = await nativeShareFile({ blob, dataUrl, fileName, title: pngTitle, text: shareText, dialogTitle: 'Share Service Bill Photo' });
            shareBtn.disabled = false;
            shareBtn.textContent = origLbl;
            if (res.status === 'missing_plugin') showToast('Rebuild APK to enable photo share');
            else if (res.status === 'error') showToast(`Share failed: ${res.error}`);
            return;
          }
          try {
            if (blob && typeof File === 'function' && navigator.share) {
              const file = new File([blob], fileName, { type: 'image/png' });
              const canFiles = typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : true;
              if (canFiles) {
                await navigator.share({
                  files: [file],
                  title: pngTitle,
                  text: shareText
                });
                return;
              }
            }
            downloadDataUrl(dataUrl, fileName);
            showToast('Saved PNG — attach it in WhatsApp');
          } catch (err) {
            if (isShareCancelledError(err)) return;
            downloadDataUrl(dataUrl, fileName);
            showToast('Saved PNG — attach it in WhatsApp');
          }
        };
      }
    } catch {
      const loadEl = bg.querySelector('#pb-loading');
      if (loadEl) loadEl.textContent = 'Could not generate bill. Use Send Text Instead.';
    }
  }

  function compressImageFile(file, maxW, maxH, asPng) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const sc = Math.min(1, maxW / img.width, maxH / img.height);
          const cw = Math.max(1, Math.round(img.width * sc));
          const ch = Math.max(1, Math.round(img.height * sc));
          const c = document.createElement('canvas');
          c.width = cw; c.height = ch;
          const ctx = c.getContext('2d');
          if (!asPng) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, cw, ch);
          }
          ctx.drawImage(img, 0, 0, cw, ch);
          let out = asPng ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.85);
          if (out.length > 180000) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, cw, ch);
            ctx.drawImage(img, 0, 0, cw, ch);
            out = c.toDataURL('image/jpeg', 0.72);
          }
          resolve(out);
        };
        img.onerror = () => reject(new Error('Invalid image'));
        img.src = ev.target.result;
      };
      reader.onerror = () => reject(new Error('Read failed'));
      reader.readAsDataURL(file);
    });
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
    if (t && t.createdAt) {
      if (typeof t.createdAt.toMillis === 'function') return t.createdAt.toMillis();
      if (typeof t.createdAt.seconds === 'number') return t.createdAt.seconds * 1000;
    }
    if (t && typeof t.localCreatedMs === 'number' && t.localCreatedMs > 0) return t.localCreatedMs;
    return 0;
  }
  function parseTokenNum(val) {
    const s = String(val == null ? '' : val).trim();
    if (!/^\d+$/.test(s)) return null;
    const n = parseInt(s, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  function normalizeOutletKey(outlet) {
    const o = caps(outlet || '').trim();
    if (o) return o;
    return (window.AppOutlets && typeof window.AppOutlets.getDefault === 'function')
      ? window.AppOutlets.getDefault()
      : 'AVM 1';
  }
  function isTxnInOutlet(t, outletKey) {
    if (!t) return false;
    const target = normalizeOutletKey(outletKey);
    const tOut = caps(t.outlet || '').trim();
    if (!tOut) {
      const def = (window.AppOutlets && typeof window.AppOutlets.getDefault === 'function')
        ? window.AppOutlets.getDefault()
        : 'AVM 1';
      return target === def;
    }
    return tOut === target;
  }
  function getMaxExistingTokenNum(outletKey) {
    let maxN = 0;
    const useOutlet = Boolean(outletKey && String(outletKey).trim());
    const target = useOutlet ? normalizeOutletKey(outletKey) : '';
    window.AppTxns.forEach(t => {
      if (t.type === 'PAYMENT') return;
      if (useOutlet && !isTxnInOutlet(t, target)) return;
      const n = parseTokenNum(t.tokenNo);
      if (n && n > maxN) maxN = n;
    });
    return maxN;
  }
  function getOutletLastToken(outletKey) {
    const key = normalizeOutletKey(outletKey);
    const map = (window.AppCounters && window.AppCounters.byOutlet) || {};
    if (Object.prototype.hasOwnProperty.call(map, key) && map[key] !== '' && map[key] != null) {
      const n = Number(map[key]);
      if (Number.isFinite(n) && n >= 0) return Math.floor(n);
    }
    const def = (window.AppOutlets && typeof window.AppOutlets.getDefault === 'function')
      ? window.AppOutlets.getDefault()
      : 'AVM 1';
    if (key === def) return Number(window.AppCounters.lastBillNo) || 0;
    return 0;
  }
  function getSuggestedNextToken(outletKey) {
    const key = normalizeOutletKey(outletKey);
    const base = Math.max(getOutletLastToken(key), getMaxExistingTokenNum(key));
    return base > 0 ? base + 1 : null;
  }
  function findDuplicateTokenTxn(tokenNo, outletKey, excludeTxnId) {
    const tok = caps(tokenNo || '').trim();
    if (!tok) return null;
    const target = normalizeOutletKey(outletKey);
    return window.AppTxns.find(t =>
      t &&
      t.type !== 'PAYMENT' &&
      t.id !== excludeTxnId &&
      caps(t.tokenNo || '').trim() === tok &&
      isTxnInOutlet(t, target)
    ) || null;
  }
  function can(perm) {
    if (window.AppRoles && typeof AppRoles.can === 'function') return AppRoles.can(perm);
    return Boolean(window.AppUser && window.AppUser.role === 'Owner');
  }
  function canEditTxn(txn) {
    if (window.AppRoles && typeof AppRoles.canEditTxn === 'function') return AppRoles.canEditTxn(txn);
    return Boolean(window.AppUser && window.AppUser.role === 'Owner');
  }
  function deriveStatus(total, paid) {
    if (paid >= total - 0.01) return 'PAID';
    if (paid <= 0.01) return 'UNPAID';
    return 'PARTIAL';
  }
  function safeExpireAt(total, paid, status) {
    if (status === 'PAID' && Math.abs(round2(total - paid)) <= 0.01 && AppDB.getExpireAt) {
      return AppDB.getExpireAt('PAID');
    }
    return null;
  }
  function goHomeTxnTab() {
    activeTxnId = null;
    AppActions.closeScreen();
    const txnPill = Array.from(document.querySelectorAll('.pill-btn'))
      .find(b => b.textContent.toLowerCase().includes('transaction'));
    if (txnPill && !txnPill.classList.contains('active')) txnPill.click();
  }

  function isBeforeTxn(other, target) {
    const da = toYmd(other.date || other.createdAt);
    const db = toYmd(target.date || target.createdAt);
    if (da !== db) return da < db;

    const ma = tsMs(other);
    const mb = tsMs(target);
    if (ma && mb && ma !== mb) return ma < mb;

    const ta = parseTokenNum(other.tokenNo) || 0;
    const tb = parseTokenNum(target.tokenNo) || 0;
    if (ta && tb && ta !== tb) return ta < tb;

    if (other.type === 'PAYMENT' && target.type !== 'PAYMENT' && (!ma || !mb)) return true;
    return false;
  }

  function getPrevBalanceInfo(txn, isNewDraft = false) {
    if (!txn || !txn.partyId) return { prevBal: 0, overallBal: 0, unpaidTokens: [] };
    const party = window.AppParties.find(p => p.id === txn.partyId);
    const opening = party ? Number(party.openingBalance || 0) : 0;
    let prevBal = opening;
    let unpaidSum = 0;
    let hasPayment = false;
    const unpaidTokens = [];

    window.AppTxns.forEach(t => {
      if (t.partyId !== txn.partyId || t.id === txn.id) return;
      if (!isNewDraft && !isBeforeTxn(t, txn)) return;
      if (t.type === 'PAYMENT') {
        const unlinked = getUnlinkedPayAmt(t);
        if (Math.abs(unlinked) > 0.01) {
          hasPayment = true;
          prevBal -= unlinked;
        }
      } else {
        const diff = round2(Number(t.total || 0) - Number(t.paid || 0));
        prevBal += diff;
        if (diff > 0.01) {
          unpaidSum += diff;
          if (t.tokenNo) unpaidTokens.push(String(t.tokenNo));
        }
      }
    });

    prevBal = round2(prevBal);
    const overallBal = window.getPartyBalance ? round2(window.getPartyBalance(txn.partyId)) : prevBal;
    const cleanTokens = (!hasPayment && Math.abs(opening) <= 0.01 && Math.abs(round2(unpaidSum) - prevBal) <= 0.01)
      ? unpaidTokens
      : [];
    return { prevBal, overallBal, unpaidTokens: cleanTokens };
  }

  // =========================================================
  // INSTANT OPTIMISTIC SAVE & BACKGROUND SYNC QUEUE
  // Saves immediately to local UI; runs Firestore write, duplicate
  // check & counter sync in background. Pops up if any issue occurs.
  // =========================================================
  const BG_WRITE_TIMEOUT_MS = 20000;
  const bgSyncStates = new Map();   // txnId -> job status/meta
  const failedBillDocs = new Map(); // txnId -> localDoc (kept alive if snapshot rolls back)
  const bgIssueQueue = [];          // FIFO queue of txnIds with issues
  let activeIssueModalTxnId = null;
  let counterSyncChain = Promise.resolve();

  function enqueueCounterTask(taskFn) {
    const next = counterSyncChain.then(() => taskFn()).catch(() => {});
    counterSyncChain = next;
    return next;
  }

  function makeLocalTs(ms) {
    return {
      seconds: Math.floor(ms / 1000),
      toMillis: () => ms,
      toDate: () => new Date(ms)
    };
  }

  function friendlyFsError(err) {
    const code = (err && err.code) || '';
    if (code === '__timeout__') return 'Server took too long to respond (slow internet). Your bill may still be syncing in the background.';
    if (code === 'permission-denied') return 'Firestore permission denied. Please check your database security rules.';
    if (code === 'unavailable') return 'Network unavailable — could not reach the database server.';
    if (code === 'deadline-exceeded') return 'Database request timed out — internet connection looks slow.';
    if (code === 'resource-exhausted') return 'Daily Firebase quota limit reached. Please try again later.';
    if (code === 'failed-precondition') return 'Database condition failed — tap Retry in a moment.';
    return (err && err.message) ? String(err.message).slice(0, 140) : 'Could not save bill to the server.';
  }

  function withTimeout(promise, ms) {
    let timer = null;
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const e = new Error('Request timed out');
        e.code = '__timeout__';
        reject(e);
      }, ms);
    });
    return Promise.race([promise, timeoutPromise]).finally(() => {
      if (timer) clearTimeout(timer);
    });
  }

  function bumpLocalCounter(outletKey, parsedNum) {
    if (!parsedNum || parsedNum <= 0) return;
    const key = normalizeOutletKey(outletKey);
    const defOutlet = (window.AppOutlets && typeof window.AppOutlets.getDefault === 'function')
      ? window.AppOutlets.getDefault()
      : 'AVM 1';
    window.AppCounters.byOutlet = window.AppCounters.byOutlet || {};
    const curOut = getOutletLastToken(key);
    if (parsedNum > curOut) window.AppCounters.byOutlet[key] = parsedNum;
    if (key === defOutlet && parsedNum > (Number(window.AppCounters.lastBillNo) || 0)) {
      window.AppCounters.lastBillNo = parsedNum;
    }
  }

  function syncCounterInBackground(outletKey, parsedNum, isEdit, manuallyEdited) {
    if (!parsedNum || parsedNum <= 0) return Promise.resolve({ skipped: true });
    const ref = AppDB.collections.meta.doc('counters');
    const key = normalizeOutletKey(outletKey);
    const defOutlet = (window.AppOutlets && typeof window.AppOutlets.getDefault === 'function')
      ? window.AppOutlets.getDefault()
      : 'AVM 1';

    // Skip network transaction on edits if token didn't move past current counter
    if (isEdit && !manuallyEdited && parsedNum <= getOutletLastToken(key)) {
      return Promise.resolve({ skipped: true });
    }

    return new Promise((resolve) => {
      enqueueCounterTask(async () => {
        try {
          const txPromise = AppDB.db.runTransaction(async (tx) => {
            const doc = await tx.get(ref);
            const d = doc.exists ? (doc.data() || {}) : {};
            const curByOut = (d.byOutlet && typeof d.byOutlet === 'object') ? { ...d.byOutlet } : {};
            const hasExplicit = Object.prototype.hasOwnProperty.call(curByOut, key);
            const dbOutLast = hasExplicit
              ? (Number(curByOut[key]) || 0)
              : (key === defOutlet ? (Number(d.lastBillNo) || 0) : 0);

            if (!isEdit && !manuallyEdited && dbOutLast >= parsedNum) {
              const reservedNext = dbOutLast + 1;
              curByOut[key] = reservedNext;
              const updConflict = { byOutlet: curByOut, updatedAt: AppDB.serverTimestamp() };
              if (key === defOutlet) updConflict.lastBillNo = Math.max(Number(d.lastBillNo) || 0, reservedNext);
              tx.set(ref, updConflict, { merge: true });
              return { conflict: true, takenLast: dbOutLast, reservedNext };
            }

            const nextMax = Math.max(dbOutLast, parsedNum);
            curByOut[key] = nextMax;
            const upd = { byOutlet: curByOut, updatedAt: AppDB.serverTimestamp() };
            if (key === defOutlet) upd.lastBillNo = Math.max(Number(d.lastBillNo) || 0, nextMax);
            tx.set(ref, upd, { merge: true });
            return { conflict: false, assigned: nextMax };
          });
          const res = await withTimeout(txPromise, BG_WRITE_TIMEOUT_MS);
          if (res && res.assigned > 0) {
            bumpLocalCounter(key, res.assigned);
          } else if (res && res.reservedNext > 0) {
            bumpLocalCounter(key, res.reservedNext);
          }
          resolve(res || { conflict: false });
        } catch (err) {
          resolve({ error: err });
        }
      });
    });
  }

  function closeIssueModalEl() {
    const existing = document.getElementById('pos-bg-issue-bg');
    if (existing) existing.remove();
    activeIssueModalTxnId = null;
  }

  function queueBgIssue(txnId) {
    if (!txnId) return;
    if (activeIssueModalTxnId === txnId) return;
    if (!bgIssueQueue.includes(txnId)) bgIssueQueue.push(txnId);
    if (!activeIssueModalTxnId) showNextBgIssue();
  }

  function openSyncIssueModal(txnId) {
    const job = bgSyncStates.get(txnId);
    if (!job || job.state === 'syncing') return;
    if (activeIssueModalTxnId === txnId) return;
    closeIssueModalEl();
    renderBgIssueModal(txnId);
  }

  function showNextBgIssue() {
    while (bgIssueQueue.length) {
      const nextId = bgIssueQueue.shift();
      const job = bgSyncStates.get(nextId);
      if (!job || job.state === 'syncing') continue;
      renderBgIssueModal(nextId);
      return;
    }
  }

  function renderBgIssueModal(txnId) {
    const job = bgSyncStates.get(txnId);
    if (!job) { showNextBgIssue(); return; }
    activeIssueModalTxnId = txnId;

    const doc = job.localDoc || window.AppTxns.find(t => t.id === txnId) || failedBillDocs.get(txnId) || {};
    const partyLabel = caps(doc.partyName || 'CUSTOMER');
    const tokLabel = formatTokenWithOutlet(doc.tokenNo, doc.outlet) || 'NO TOKEN';
    const amtLabel = fmtRs(doc.total || 0);
    const isConflict = job.state === 'conflict';
    const isCounterErr = job.state === 'counter_error';
    const isWarn = isConflict || isCounterErr;

    let title = job.state === 'timeout' ? 'Slow Save — Still Syncing?' : 'Save Failed!';
    let bodyMsg = job.errorMsg || 'Could not save this bill to Firebase.';
    if (isConflict) {
      title = job.conflictReason === 'local_dup' ? 'Duplicate Token!' : 'Token Conflict!';
      bodyMsg = job.conflictMsg || `Token ${doc.tokenNo} is already used in ${normalizeOutletKey(doc.outlet)}.`;
    } else if (isCounterErr) {
      title = 'Counter Sync Warning';
      bodyMsg = `Your bill was saved safely, but the auto-token counter did not update (${job.errorMsg || 'connection issue'}).`;
    }

    const bg = document.createElement('div');
    bg.id = 'pos-bg-issue-bg';
    bg.className = 'pos-modal-bg';
    bg.style.zIndex = '10085';

    let btnsHtml = '';
    if (isConflict) {
      const nextTok = String(job.suggestedNext || '');
      btnsHtml = `
        ${nextTok ? `<button type="button" class="btn-primary" id="pbi-autofix">Change to Token ${esc(nextTok)}</button>` : ''}
        <div class="mod-actions" style="margin-top:0;">
          <button type="button" class="btn-danger" id="pbi-keep" style="border-color:#cbd5e1;color:#475569;">Keep ${esc(doc.tokenNo || '')}</button>
          <button type="button" class="btn-primary" id="pbi-edit" style="background:var(--brand-navy,#062C54);">Edit Bill</button>
        </div>
      `;
    } else if (isCounterErr) {
      btnsHtml = `
        <div class="mod-actions" style="margin-top:0;">
          <button type="button" class="btn-danger" id="pbi-dismiss" style="border-color:#cbd5e1;color:#475569;">Dismiss</button>
          <button type="button" class="btn-primary" id="pbi-retry">Retry Counter</button>
        </div>
      `;
    } else {
      btnsHtml = `
        <button type="button" class="btn-primary" id="pbi-retry" style="width:100%;">Retry Save Now</button>
        <div class="mod-actions" style="margin-top:0;">
          <button type="button" class="btn-danger" id="pbi-dismiss" style="border-color:#cbd5e1;color:#475569;">${job.isEdit ? 'Revert Changes' : 'Dismiss'}</button>
          <button type="button" class="btn-primary" id="pbi-edit" style="background:var(--brand-navy,#062C54);">Edit Bill</button>
        </div>
        ${!job.isEdit ? `<button type="button" class="pos-issue-discard" id="pbi-discard">Discard unsaved bill</button>` : ''}
      `;
    }

    bg.innerHTML = `
      <div class="pos-modal pos-issue-modal ${isWarn ? 'is-warn' : ''}">
        <div class="pos-issue-ico">!</div>
        <h4 class="pos-unsaved-title" style="justify-content:center;color:${isWarn ? '#B45309' : '#BE123C'};">${esc(title)}</h4>
        <div class="pos-issue-meta">
          <strong>${esc(partyLabel)}</strong><br>
          ${esc(tokLabel)} &nbsp;•&nbsp; <strong>${esc(amtLabel)}</strong> &nbsp;•&nbsp; ${fmtDate(toYmd(doc.date || todayLocal()))}
        </div>
        <p class="pos-unsaved-msg" style="margin-bottom:14px;">${esc(bodyMsg)}</p>
        <div class="pos-issue-stack">${btnsHtml}</div>
      </div>
    `;
    document.body.appendChild(bg);

    const finishAndNext = () => {
      closeIssueModalEl();
      setTimeout(showNextBgIssue, 120);
    };

    const retryBtn = bg.querySelector('#pbi-retry');
    if (retryBtn) {
      retryBtn.onclick = () => {
        finishAndNext();
        if (isCounterErr) retryCounterForJob(txnId);
        else executeBgWriteJob(job, true);
      };
    }

    const fixBtn = bg.querySelector('#pbi-autofix');
    if (fixBtn) {
      fixBtn.onclick = () => {
        const nextTok = String(job.suggestedNext || '').trim();
        finishAndNext();
        if (nextTok) applyTokenFixInBackground(job, nextTok);
      };
    }

    const keepBtn = bg.querySelector('#pbi-keep');
    if (keepBtn) {
      keepBtn.onclick = () => {
        bgSyncStates.delete(txnId);
        finishAndNext();
        refreshPosUI();
      };
    }

    const editBtn = bg.querySelector('#pbi-edit');
    if (editBtn) {
      editBtn.onclick = () => {
        const targetDoc = window.AppTxns.find(t => t.id === txnId) || failedBillDocs.get(txnId) || job.localDoc;
        finishAndNext();
        if (targetDoc) openPosForm(targetDoc);
      };
    }

    const dismissBtn = bg.querySelector('#pbi-dismiss');
    if (dismissBtn) {
      dismissBtn.onclick = () => {
        if (isCounterErr) {
          bgSyncStates.delete(txnId);
        } else if (job.isEdit && job.prevLocalDoc) {
          bgSyncStates.delete(txnId);
          failedBillDocs.delete(txnId);
          if (AppDB.txnsSync) AppDB.txnsSync.upsertLocal(job.prevLocalDoc);
          showToast('Reverted to previous saved version');
        }
        finishAndNext();
        refreshPosUI();
      };
    }

    const discardBtn = bg.querySelector('#pbi-discard');
    if (discardBtn) {
      discardBtn.onclick = () => {
        if (!confirm(`Discard unsaved bill for ${partyLabel} (${amtLabel})?`)) return;
        bgSyncStates.delete(txnId);
        failedBillDocs.delete(txnId);
        if (AppDB.txnsSync) AppDB.txnsSync.removeLocal(txnId);
        finishAndNext();
        showToast('Unsaved bill discarded');
        refreshPosUI();
      };
    }
  }

  function applyTokenFixInBackground(job, newTok) {
    const cleanTok = caps(newTok).trim();
    if (!cleanTok) return;
    const parsedNew = parseTokenNum(cleanTok);
    const updatedLocal = { ...(job.localDoc || {}), tokenNo: cleanTok };
    job.localDoc = updatedLocal;
    job.payload = { ...(job.payload || {}), tokenNo: cleanTok };
    job.tokenNo = cleanTok;
    job.state = 'syncing';
    bgSyncStates.set(job.txnId, job);
    if (parsedNew) bumpLocalCounter(job.outlet, parsedNew);
    if (AppDB.txnsSync) AppDB.txnsSync.upsertLocal(updatedLocal);
    refreshPosUI();
    showToast(`Token changed to ${cleanTok}`);

    const doUpdate = () => {
      const p = job.docRef.update({ tokenNo: cleanTok, updatedAt: AppDB.serverTimestamp() });
      withTimeout(p, BG_WRITE_TIMEOUT_MS).then(() => {
        bgSyncStates.delete(job.txnId);
        failedBillDocs.delete(job.txnId);
        refreshPosUI();
        if (parsedNew) syncCounterInBackground(job.outlet, parsedNew, true, true);
      }).catch((err) => {
        job.state = err && err.code === '__timeout__' ? 'timeout' : 'error';
        job.errorMsg = friendlyFsError(err);
        bgSyncStates.set(job.txnId, job);
        failedBillDocs.set(job.txnId, job.localDoc);
        refreshPosUI();
        queueBgIssue(job.txnId);
      });
    };

    if (job.writePromise && !job.writeDone) {
      job.writePromise.then(doUpdate).catch(() => {
        executeBgWriteJob(job, true);
      });
    } else {
      doUpdate();
    }
  }

  function retryCounterForJob(txnId) {
    const job = bgSyncStates.get(txnId);
    if (!job) return;
    const parsed = parseTokenNum(job.tokenNo);
    if (!parsed) { bgSyncStates.delete(txnId); refreshPosUI(); return; }
    job.state = 'syncing';
    bgSyncStates.set(txnId, job);
    refreshPosUI();
    syncCounterInBackground(job.outlet, parsed, true, true).then((res) => {
      if (res && res.error) {
        job.state = 'counter_error';
        job.errorMsg = friendlyFsError(res.error);
        bgSyncStates.set(job.txnId, job);
        refreshPosUI();
        queueBgIssue(txnId);
      } else {
        bgSyncStates.delete(txnId);
        showToast('Token counter synced');
        refreshPosUI();
      }
    });
  }

  function executeBgWriteJob(job, isRetry = false) {
    job.state = 'syncing';
    job.errorMsg = '';
    job.writeDone = false;
    job.writeFailed = false;
    bgSyncStates.set(job.txnId, job);
    refreshPosUI();

    const writePromise = job.isEdit
      ? job.docRef.update(job.payload)
      : job.docRef.set(job.payload);
    job.writePromise = writePromise;

    // Attach permanent settle listener on raw writePromise so if it succeeds
    // AFTER a slow-network timeout popup, it auto-clears cleanly!
    writePromise.then(() => {
      job.writeDone = true;
      failedBillDocs.delete(job.txnId);
      if (window.AppCustomerDB && job.localDoc) window.AppCustomerDB.syncOrder(job.localDoc);
      const cur = bgSyncStates.get(job.txnId);
      if (!cur) return;
      if (cur.state === 'timeout' || cur.state === 'error') {
        bgSyncStates.delete(job.txnId);
        if (activeIssueModalTxnId === job.txnId) {
          closeIssueModalEl();
          setTimeout(showNextBgIssue, 120);
        }
        showToast(`${job.tokenNo || 'Bill'} synced`);
      } else if (cur.state === 'syncing') {
        bgSyncStates.delete(job.txnId);
      }
      refreshPosUI();
    }).catch((rawErr) => {
      job.writeFailed = true;
      job.rawErr = rawErr;
    });

    // Race with timeout so a stuck socket on flaky mobile data still notifies user
    withTimeout(writePromise, BG_WRITE_TIMEOUT_MS).then(() => {
      if (!isRetry && job.counterPromise) return job.counterPromise;
    }).catch((err) => {
      if (job.writeDone) return;
      const isTimeout = Boolean(err && err.code === '__timeout__');
      job.state = isTimeout ? 'timeout' : 'error';
      job.errorMsg = friendlyFsError(err);
      bgSyncStates.set(job.txnId, job);
      failedBillDocs.set(job.txnId, job.localDoc);
      // Keep failed new bill visible in list so user can always tap Retry
      if (!job.isEdit && AppDB.txnsSync) AppDB.txnsSync.upsertLocal(job.localDoc);
      refreshPosUI();
      queueBgIssue(job.txnId);
    });

    // Run local duplicate check + counter transaction AFTER form already closed
    if (!isRetry) {
      const trimmedTok = caps(job.tokenNo || '').trim();
      const parsedTok = parseTokenNum(trimmedTok);
      let showedLocalDup = false;

      if (trimmedTok && (!job.isEdit || job.tokenManuallyEdited)) {
        const dup = findDuplicateTokenTxn(trimmedTok, job.outlet, job.txnId);
        if (dup) {
          showedLocalDup = true;
          const dupDate = fmtDate(toYmd(dup.date || dup.createdAt));
          const nextFree = getSuggestedNextToken(job.outlet);
          job.state = 'conflict';
          job.conflictReason = 'local_dup';
          job.suggestedNext = nextFree;
          job.conflictMsg = `Token "${trimmedTok}" already exists in ${normalizeOutletKey(job.outlet)} for ${caps(dup.partyName || 'CUSTOMER')} (${dupDate}).`;
          bgSyncStates.set(job.txnId, job);
          refreshPosUI();
          queueBgIssue(job.txnId);
        }
      }

      if (parsedTok) {
        job.counterPromise = syncCounterInBackground(job.outlet, parsedTok, job.isEdit, job.tokenManuallyEdited).then((res) => {
          if (!res || res.skipped) return;
          if (job.writeFailed) return;
          if (res.conflict && !showedLocalDup) {
            const nextFree = res.reservedNext || (Math.max(Number(res.takenLast) || 0, getMaxExistingTokenNum(job.outlet)) + 1);
            // Auto-bump the bill's token to the atomically reserved next token so 2 devices never collide
            applyTokenFixInBackground(job, String(nextFree));
            showToast(`Token ${trimmedTok} used on another device — updated to ${nextFree}`);
          } else if (res.error) {
            // Bill itself saved safely; don't block the user with a Counter Sync Warning popup.
            // Local counter already bumped so the next bill still gets +1.
            if (res.error.code === 'resource-exhausted' && !window.__quotaToastShown) {
              window.__quotaToastShown = true;
              showToast('Firebase daily read limit reached — bill saved locally');
            }
          }
        });
      }
    }
  }

    async function toggleTxnReceived(txnId) {
    if (!AppDB.requireOnline()) return;
    if (togglingIds.has(txnId)) return;
    const txn = window.AppTxns.find(t => t.id === txnId);
    if (!txn || txn.type === 'PAYMENT') return;
    if (!canEditTxn(txn)) {
      showToast('Permission denied');
      return;
    }

    const total = round2(txn.total || 0);
    if (total <= 0.01) return;
    const prevPaid = round2(txn.paid || 0);
    const curStatus = txn.status || deriveStatus(total, prevPaid);
    const role = (window.AppUser && window.AppUser.role) || 'Staff';
    const label = txn.tokenNo ? String(txn.tokenNo) : (txn.partyName || 'Entry');

    let nextPaid, nextStatus, nextMode;
    if (curStatus === 'PAID') {
      if (hasLinkedPaymentForBill(txnId)) {
        if (!confirm('This bill is linked to a Take Payment entry. Mark it Unpaid anyway? (Delete the payment entry in Party Statement to fully reopen balance.)')) return;
      }
      nextPaid = 0;
      nextStatus = 'UNPAID';
      nextMode = 'Unpaid';
    } else {
      if (curStatus === 'PARTIAL') {
        if (!confirm(`Mark full ${fmtRs(total)} as Paid? (Currently ${fmtRs(prevPaid)} paid)`)) return;
      }
      nextPaid = total;
      nextStatus = 'PAID';
      nextMode = (txn.paymentMode && txn.paymentMode !== 'Unpaid') ? txn.paymentMode : 'Received';
    }

    togglingIds.add(txnId);
    const prevSnapshot = { ...txn };
    const patch = {
      paid: nextPaid,
      balance: round2(total - nextPaid),
      status: nextStatus,
      paymentMode: nextMode,
      expireAt: safeExpireAt(total, nextPaid, nextStatus),
      updatedBy: role,
      updatedAt: AppDB.serverTimestamp()
    };
    const localNext = { ...txn, ...patch, updatedAt: makeLocalTs(Date.now()) };
    if (AppDB.txnsSync) AppDB.txnsSync.upsertLocal(localNext);
    else {
      Object.assign(txn, localNext);
      refreshPosUI();
    }
    showToast(nextStatus === 'PAID' ? `${label} marked Paid` : `${label} marked Unpaid`);
    if (window.AppCustomerDB) window.AppCustomerDB.syncOrder(localNext);

    AppDB.collections.txns.doc(txnId).update(patch).catch(() => {
      if (AppDB.txnsSync) AppDB.txnsSync.upsertLocal(prevSnapshot);
      else {
        Object.assign(txn, prevSnapshot);
        refreshPosUI();
      }
      showToast('Failed to sync status — reverted');
    }).finally(() => {
      togglingIds.delete(txnId);
    });
  }

  async function toggleTxnReady(txnId) {
    if (!AppDB.requireOnline()) return;
    const key = 'ready_' + txnId;
    if (togglingIds.has(key)) return;
    const txn = window.AppTxns.find(t => t.id === txnId);
    if (!txn || txn.type === 'PAYMENT') return;
    if (!canEditTxn(txn)) {
      showToast('Permission denied');
      return;
    }

    const curSvc = caps(txn.serviceStatus || '');
    const nextSvc = curSvc === 'DRYCLEANING'
      ? 'IRONING'
      : (curSvc === 'IRONING'
        ? 'READY'
        : (curSvc === 'READY'
          ? 'OUT_FOR_DELIVERY'
          : (curSvc === 'OUT_FOR_DELIVERY' ? 'PROCESSING' : 'READY')));
    const role = (window.AppUser && window.AppUser.role) || 'Staff';
    const label = txn.tokenNo ? String(txn.tokenNo) : (txn.partyName || 'Order');

    togglingIds.add(key);
    const prevSnapshot = { ...txn };
    const patch = {
      serviceStatus: nextSvc,
      readyAt: nextSvc === 'READY' ? AppDB.serverTimestamp() : (txn.readyAt || null),
      outForDeliveryAt: nextSvc === 'OUT_FOR_DELIVERY' ? AppDB.serverTimestamp() : null,
      updatedBy: role,
      updatedAt: AppDB.serverTimestamp()
    };
    const nowLocalMs = Date.now();
    const localNext = {
      ...txn,
      ...patch,
      readyAt: nextSvc === 'READY' ? makeLocalTs(nowLocalMs) : (txn.readyAt || null),
      outForDeliveryAt: nextSvc === 'OUT_FOR_DELIVERY' ? makeLocalTs(nowLocalMs) : null,
      updatedAt: makeLocalTs(nowLocalMs)
    };
    if (AppDB.txnsSync) AppDB.txnsSync.upsertLocal(localNext);
    else {
      Object.assign(txn, localNext);
      refreshPosUI();
    }
    const toastLbl = nextSvc === 'OUT_FOR_DELIVERY'
      ? `${label} Out for Delivery 🛵`
      : (nextSvc === 'READY'
        ? `${label} marked Ready ✓`
        : (nextSvc === 'IRONING'
          ? `${label} moved to Ironing`
          : (nextSvc === 'DRYCLEANING' ? `${label} in Drycleaning` : `${label} marked Processing`)));
    showToast(toastLbl);
    if (window.AppCustomerDB) window.AppCustomerDB.syncOrder(localNext);
    if (nextSvc === 'OUT_FOR_DELIVERY' && window.AppTracker && typeof window.AppTracker.autoScheduleDropForTxn === 'function') {
      window.AppTracker.autoScheduleDropForTxn(localNext);
    }

    AppDB.collections.txns.doc(txnId).update(patch).catch(() => {
      if (AppDB.txnsSync) AppDB.txnsSync.upsertLocal(prevSnapshot);
      else {
        Object.assign(txn, prevSnapshot);
        refreshPosUI();
      }
      showToast('Failed to sync ready status — reverted');
    }).finally(() => {
      togglingIds.delete(key);
    });
  }

  function openWhatsAppDirect(phone, messageText) {
    const wa = waDigits(phone);
    const txt = encodeURIComponent(messageText || '');
    if (!wa) {
      showToast('No phone saved — pick customer in WhatsApp');
      window.open(`https://wa.me/?text=${txt}`, '_blank', 'noopener');
    } else {
      window.open(`https://wa.me/${wa}?text=${txt}`, '_blank', 'noopener');
    }
  }

  async function quickShareBillImage(txnId) {
    if (!can('sendMessages')) {
      showToast('Owner access only');
      return;
    }
    const txn = window.AppTxns.find(t => t.id === txnId);
    if (!txn || txn.type === 'PAYMENT') return;
    const liveParty = window.AppParties.find(p => p.id === txn.partyId);
    const phone = (liveParty && liveParty.phone) || txn.partyPhone || '';
    const mode = (window.AppBranding && window.AppBranding.billShareMode) || 'DIRECT_TEXT';
    const msgText = buildBillWaText(txn, false);

    // Mode 1: Direct WhatsApp Chat (True 2-tap: tap here -> tap Send in WhatsApp)
    if (mode === 'DIRECT_TEXT') {
      openWhatsAppDirect(phone, msgText);
      return;
    }

    const tokSlug = caps(txn.tokenNo || 'BILL').replace(/[^A-Z0-9_-]/g, '');
    const outSlug = caps(txn.outlet || '').replace(/[^A-Z0-9_-]/g, '');
    const baseSlug = [outSlug, tokSlug || 'LAUNDRYWALA'].filter(Boolean).join('-');

    const shareTitle = `${window.AppBranding.shopName || DEFAULT_SHOP_NAME} - ${formatTokenWithOutlet(txn.tokenNo, txn.outlet) || 'Service Bill'}`;

    // Auto-switch to multi-page PDF when unique item rows > 15
    if (shouldUseBillPdf(txn)) {
      const pdfName = `Service-Bill-${baseSlug}.pdf`;
      showToast('16+ items — generating PDF...');
      try {
        const { pdfBlob } = await generateServiceBillPDF(txn, false);
        if (isNativeApk()) {
          const res = await nativeShareFile({ blob: pdfBlob, fileName: pdfName, title: shareTitle, text: msgText, dialogTitle: 'Share Service Bill PDF' });
          if (res.status === 'shared' || res.status === 'cancelled') return;
          if (res.status === 'missing_plugin') showToast('Rebuild APK to enable PDF share');
          else if (res.status === 'error') showToast(`Share failed: ${res.error}`);
        } else if (pdfBlob && typeof File === 'function' && navigator.share) {
          const file = new File([pdfBlob], pdfName, { type: 'application/pdf' });
          const canFiles = typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : true;
          if (canFiles) {
            try {
              await navigator.share({
                files: [file],
                title: shareTitle,
                text: msgText
              });
              return;
            } catch (err) {
              if (isShareCancelledError(err)) return;
            }
          }
        }
      } catch {}
      openPhotoBillModal(txn, phone, false);
      return;
    }

    const fileName = `Service-Bill-${baseSlug}.png`;

    // Mode 2: Copy Bill PNG to Clipboard + Open Customer's Exact WhatsApp Chat Directly
    if (mode === 'PHOTO_CLIPBOARD') {
      showToast('Copying bill photo...');
      if (isNativeApk()) {
        try {
          const { blob, dataUrl } = await generateServiceBillPNG(txn, false);
          const res = await nativeCopyImage({ blob, dataUrl, mimeType: 'image/png', label: shareTitle });
          if (res.status === 'copied') {
            showToast('Bill photo copied! Paste from keyboard & Send');
            openWhatsAppDirect(phone, msgText);
            return;
          }
          if (res.status === 'missing_plugin') {
            showToast('Rebuild APK for copy — opening Share Sheet');
          } else {
            showToast(`Copy failed: ${res.error || 'error'} — opening Preview`);
            openPhotoBillModal(txn, phone, false);
            return;
          }
        } catch (err) {
          showToast(`Copy failed: ${(err && err.message) ? err.message : 'error'}`);
          openPhotoBillModal(txn, phone, false);
          return;
        }
      } else {
        let copied = false;
        let copyErr = '';
        try {
          if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem === 'function') {
            const blobPromise = generateServiceBillPNG(txn, false).then(r => {
              if (!r || !r.blob) throw new Error('Empty image');
              return r.blob;
            });
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
            copied = true;
          } else {
            copyErr = 'not supported';
          }
        } catch (err) {
          copyErr = (err && err.message) ? String(err.message) : 'blocked';
        }
        showToast(copied ? 'Bill photo copied! Paste from keyboard & Send' : `Copy failed (${copyErr}) — opening WhatsApp`);
        openWhatsAppDirect(phone, msgText);
        return;
      }
    }

    // Mode 3 (and fallback if copy plugin missing on old APK): Native Android Share Sheet with PNG + caption
    showToast('Generating bill photo...');
    try {
      const { blob, dataUrl } = await generateServiceBillPNG(txn, false);
      if (isNativeApk()) {
        const res = await nativeShareFile({ blob, dataUrl, fileName, title: shareTitle, text: msgText, dialogTitle: 'Share Service Bill Photo' });
        if (res.status === 'shared' || res.status === 'cancelled') return;
        if (res.status === 'missing_plugin') showToast('Rebuild APK to enable photo share');
        else if (res.status === 'error') showToast(`Share failed: ${res.error}`);
      } else if (blob && typeof File === 'function' && navigator.share) {
        const file = new File([blob], fileName, { type: 'image/png' });
        const canFiles = typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : true;
        if (canFiles) {
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(msgText).catch(() => {});
            }
            await navigator.share({
              files: [file],
              title: shareTitle,
              text: msgText
            });
            return;
          } catch (err) {
            if (isShareCancelledError(err)) return;
          }
        }
      }
    } catch {}

    // Fallback to preview modal (1-tap Share / Download / Text)
    openPhotoBillModal(txn, phone, false);
  }

  function buildReadyWaText(txn) {
    const b = window.AppBranding;
    const shop = b.shopName || DEFAULT_SHOP_NAME;
    const liveParty = window.AppParties.find(p => p.id === txn.partyId);
    const name = caps((liveParty && liveParty.name) || txn.partyName || 'CUSTOMER');
    const token = formatTokenWithOutlet(txn.tokenNo, txn.outlet);
    const total = round2(txn.total || 0);
    const paid = round2(txn.paid || 0);
    const bal = round2(total - paid);
    const overallBal = (txn.partyId && typeof window.getPartyBalance === 'function')
      ? round2(window.getPartyBalance(txn.partyId))
      : bal;
    const st = txn.status || deriveStatus(total, paid);
    const statusText = st === 'PAID' ? 'PAID' : (st === 'PARTIAL' ? 'PARTIALLY PAID' : 'UNPAID');
    const itemsSummary = Array.isArray(txn.items) && txn.items.length
      ? txn.items.map(i => `${round2(i.qty || 0)} ${caps(i.name || 'ITEM')}`).join(', ')
      : '';
    const dateStr = fmtDateDDMMYYYY(toYmd(txn.date || txn.createdAt));

    let tpl = (typeof b.readyMsgTemplate === 'string' && b.readyMsgTemplate.trim())
      ? b.readyMsgTemplate
      : DEFAULT_READY_MSG;

    // If token is empty, cleanly remove optional "(Token: *{token}*)" wrapper
    if (!token) {
      tpl = tpl.replace(/\s*\(\s*token\s*:?\s*\*?\{token\}\*?\s*\)/gi, '');
    }

    const vars = {
      name,
      customer: name,
      token: token || '—',
      total: fmtRs(total),
      paid: fmtRs(paid),
      due: bal > 0.01 ? fmtRs(bal) : '₹ 0 (PAID)',
      balance: bal > 0.01 ? fmtRs(bal) : '₹ 0 (PAID)',
      overall_due: overallBal > 0.01 ? fmtRs(overallBal) : '₹ 0 (PAID)',
      status: statusText,
      items: itemsSummary || 'Clothes',
      date: dateStr,
      shop,
      address: b.address || '',
      phone: b.phone || ''
    };

    let msg = tpl.replace(/\{\s*([a-zA-Z0-9_]+)\s*\}/g, (match, key) => {
      const k = String(key).toLowerCase();
      return Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : match;
    });

    // Clean up empty Address: line if address is blank
    if (!b.address) {
      msg = msg.replace(/^\s*Address\s*:\s*$/gim, '');
    }
    return msg.replace(/\n{3,}/g, '\n\n').trim();
  }

  function sendReadyWhatsApp(txnId) {
    if (!can('sendMessages')) {
      showToast('Owner access only');
      return;
    }
    const txn = window.AppTxns.find(t => t.id === txnId);
    if (!txn || txn.type === 'PAYMENT') return;
    const liveParty = window.AppParties.find(p => p.id === txn.partyId);
    const phone = (liveParty && liveParty.phone) || txn.partyPhone || '';
    const wa = waDigits(phone);
    const txt = encodeURIComponent(buildReadyWaText(txn));

    // Auto-mark READY in background if still processing
    if (caps(txn.serviceStatus || '') !== 'READY' && navigator.onLine && canEditTxn(txn)) {
      AppDB.collections.txns.doc(txnId).update({
        serviceStatus: 'READY',
        readyAt: AppDB.serverTimestamp(),
        updatedBy: (window.AppUser && window.AppUser.role) || 'Owner',
        updatedAt: AppDB.serverTimestamp()
      }).catch(() => {});
    }

    if (!wa) {
      showToast('No phone saved — pick customer in WhatsApp');
      window.open(`https://wa.me/?text=${txt}`, '_blank', 'noopener');
    } else {
      window.open(`https://wa.me/${wa}?text=${txt}`, '_blank', 'noopener');
    }
  }

  function openShopInfoModal() {
    const b = window.AppBranding;
    let draftQr = b.qrImage || '';
    let draftSign = b.signature || '';
    let draftLogo = b.logo || '';

    const bg = document.createElement('div');
    bg.className = 'pos-modal-bg';
    bg.innerHTML = `
      <form class="pos-modal" id="si-form" style="max-width:390px;max-height:88vh;">
        <h4>Service Bill Settings <button type="button" id="si-x" style="border:none;background:none;font-size:18px;cursor:pointer;color:#64748b;">✕</button></h4>
        <div class="field"><label>Shop Name *</label><input type="text" id="si-name" class="pos-input" value="${esc(b.shopName || DEFAULT_SHOP_NAME)}" required /></div>
        <div class="field"><label>Shop Address</label><input type="text" id="si-addr" class="pos-input" value="${esc(b.address || '')}" placeholder="Shop no., landmark, area, city-pin" /></div>
        <div class="pos-row2">
          <div><label class="pos-field-label">Phone No.</label><input type="tel" id="si-phone" class="pos-input" value="${esc(b.phone || '')}" placeholder="8530016003" /></div>
          <div><label class="pos-field-label">UPI ID (Dynamic QR)</label><input type="text" id="si-upi" class="pos-input" value="${esc(b.upiId || '')}" placeholder="name@okaxis" /></div>
        </div>
        <div class="field"><label>Email</label><input type="email" id="si-email" class="pos-input" value="${esc(b.email || '')}" placeholder="shop@gmail.com" /></div>
        <div class="field"><label>Signature Label</label><input type="text" id="si-sign-lbl" class="pos-input" value="${esc(b.signLabel || DEFAULT_SIGN_LABEL)}" placeholder="For Professional Laundrywala" /></div>

        <div class="field">
          <label>Business Logo</label>
          <div class="si-img-box">
            <div class="si-thumb" id="si-logo-thumb">${draftLogo ? `<img src="${safeLogoSrc(draftLogo)}" alt="Logo" />` : 'LOGO'}</div>
            <div class="si-img-actions">
              <button type="button" class="si-mini-btn" id="si-logo-up">Upload Logo</button>
              <button type="button" class="si-mini-btn danger" id="si-logo-rm" ${draftLogo ? '' : 'style="display:none;"'}>Remove</button>
            </div>
            <input type="file" id="si-logo-file" accept="image/*" style="display:none;" />
          </div>
        </div>

        <div class="field">
          <label>Static UPI QR Image (Optional)</label>
          <div class="si-img-box">
            <div class="si-thumb" id="si-qr-thumb">${draftQr ? `<img src="${safeLogoSrc(draftQr)}" alt="QR" />` : 'QR'}</div>
            <div class="si-img-actions">
              <button type="button" class="si-mini-btn" id="si-qr-up">Upload QR</button>
              <button type="button" class="si-mini-btn danger" id="si-qr-rm" ${draftQr ? '' : 'style="display:none;"'}>Remove</button>
            </div>
            <input type="file" id="si-qr-file" accept="image/*" style="display:none;" />
          </div>
          <small style="display:block;font-size:10.5px;color:#64748b;margin-top:3px;">Leave blank to auto-generate dynamic amount QR from UPI ID above.</small>
        </div>

        <div class="field">
          <label>Signature Image (Optional)</label>
          <div class="si-img-box">
            <div class="si-thumb" id="si-sign-thumb">${draftSign ? `<img src="${safeLogoSrc(draftSign)}" alt="Sign" />` : 'SIGN'}</div>
            <div class="si-img-actions">
              <button type="button" class="si-mini-btn" id="si-sign-up">Upload Sign</button>
              <button type="button" class="si-mini-btn danger" id="si-sign-rm" ${draftSign ? '' : 'style="display:none;"'}>Remove</button>
            </div>
            <input type="file" id="si-sign-file" accept="image/*" style="display:none;" />
          </div>
        </div>

        <div class="field">
          <label>Terms And Conditions (one per line)</label>
          <textarea id="si-terms" class="pos-textarea" rows="4">${esc(b.terms || '')}</textarea>
        </div>

        <div class="mod-actions">
          <button type="button" class="btn-danger" id="si-cancel" style="border-color:#cbd5e1;color:#475569;">Cancel</button>
          <button type="submit" class="btn-primary" id="si-save">Save Details</button>
        </div>
      </form>
    `;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.querySelector('#si-x').onclick = close;
    bg.querySelector('#si-cancel').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

    const wireUpload = (upSel, fileSel, rmSel, thumbSel, label, maxW, maxH, asPng, setter) => {
      bg.querySelector(upSel).onclick = () => bg.querySelector(fileSel).click();
      bg.querySelector(fileSel).onchange = async (e) => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!f) return;
        try {
          const url = await compressImageFile(f, maxW, maxH, asPng);
          setter(url);
          bg.querySelector(thumbSel).innerHTML = `<img src="${url}" alt="${label}" />`;
          bg.querySelector(rmSel).style.display = '';
        } catch { showToast('Could not read image'); }
      };
      bg.querySelector(rmSel).onclick = () => {
        setter('');
        bg.querySelector(thumbSel).textContent = label;
        bg.querySelector(rmSel).style.display = 'none';
      };
    };

    wireUpload('#si-logo-up', '#si-logo-file', '#si-logo-rm', '#si-logo-thumb', 'LOGO', 220, 220, true, v => { draftLogo = v; });
    wireUpload('#si-qr-up', '#si-qr-file', '#si-qr-rm', '#si-qr-thumb', 'QR', 280, 280, false, v => { draftQr = v; });
    wireUpload('#si-sign-up', '#si-sign-file', '#si-sign-rm', '#si-sign-thumb', 'SIGN', 320, 140, true, v => { draftSign = v; });

    bg.querySelector('#si-form').onsubmit = async (e) => {
      e.preventDefault();
      if (!AppDB.requireOnline()) return;
      const shopName = bg.querySelector('#si-name').value.trim() || DEFAULT_SHOP_NAME;
      const address = bg.querySelector('#si-addr').value.trim();
      const phone = bg.querySelector('#si-phone').value.trim();
      const email = bg.querySelector('#si-email').value.trim();
      const signLabel = bg.querySelector('#si-sign-lbl').value.trim() || DEFAULT_SIGN_LABEL;
      const upiId = bg.querySelector('#si-upi').value.trim();
      const terms = bg.querySelector('#si-terms').value.trim();

      const btn = bg.querySelector('#si-save');
      btn.disabled = true;
      btn.textContent = 'Saving...';
      try {
        await AppDB.collections.meta.doc('branding').set(
          {
            shopName, address, phone, email, signLabel, upiId, terms,
            logo: draftLogo,
            qrImage: draftQr,
            signature: draftSign,
            updatedAt: AppDB.serverTimestamp()
          },
          { merge: true }
        );
        window.AppBranding.shopName = shopName;
        window.AppBranding.address = address;
        window.AppBranding.phone = phone;
        window.AppBranding.email = email;
        window.AppBranding.signLabel = signLabel;
        window.AppBranding.upiId = upiId;
        window.AppBranding.terms = terms;
        window.AppBranding.logo = draftLogo;
        window.AppBranding.qrImage = draftQr;
        window.AppBranding.signature = draftSign;
        if (draftLogo) localStorage.setItem(LOGO_CACHE_KEY, draftLogo);
        else localStorage.removeItem(LOGO_CACHE_KEY);
        persistBrandingCache();
        close();
        showToast('Bill settings saved');
        refreshPosUI();
      } catch {
        btn.disabled = false;
        btn.textContent = 'Save Details';
        showToast('Failed to save settings');
      }
    };
  }

  function findHomeSearchInput() {
    return Array.from(document.querySelectorAll('#tab-home input[type="search"], #tab-home input[type="text"]'))
      .find(inp => !inp.closest('#customers-root') && !inp.closest('#pos-root'));
  }

  function mountPosContainer() {
    if (document.getElementById('pos-root')) {
      bindSearch();
      return true;
    }

    const emptyEl = Array.from(document.querySelectorAll('#tab-home .empty-state'))
      .find(el => !el.closest('#customers-root'));
    const existingList = document.getElementById('txn-list') ||
      document.getElementById('transactions-list') ||
      document.getElementById('txns-list');

    let host = existingList || (emptyEl ? emptyEl.parentElement : null);
    if (!host) {
      const txnPill = Array.from(document.querySelectorAll('.pill-btn'))
        .find(b => b.textContent.toLowerCase().includes('transaction'));
      const subId = txnPill && txnPill.dataset.subtab ? 'subtab-' + txnPill.dataset.subtab : null;
      host = (subId && document.getElementById(subId)) ||
        document.querySelector('#subtab-txn, #subtab-txns, #subtab-transaction, #subtab-transactions');
    }
    if (!host) return false;

    const root = document.createElement('div');
    root.id = 'pos-root';
    root.innerHTML = `
      <div class="card pos-summary role-hide-staff ${showTodayStrip ? '' : 'is-hidden'}" id="pos-today-summary">
        <div>
          <div class="pos-sum-label">Today's Billed</div>
          <div class="pos-sum-val" id="pos-sum-billed">₹ 0</div>
        </div>
        <div>
          <div class="pos-sum-label">Today's Collected</div>
          <div class="pos-sum-val" id="pos-sum-collected">₹ 0</div>
        </div>
      </div>
      <div class="dc-home-bar ${showDcBar ? '' : 'is-hidden'}" id="dc-home-bar" role="button" tabindex="0">
        <div class="dc-home-left">
          <div class="dc-home-ico">
            <svg viewBox="0 0 24 24"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>
          </div>
          <div style="min-width:0;">
            <div class="dc-home-title">Dryclean Lots (Partner Tracking)</div>
            <div class="dc-home-sub" id="dc-home-sub">Track clothes sent &amp; received</div>
          </div>
        </div>
        <span class="dc-home-pill zero" id="dc-home-pill">Open ›</span>
      </div>
      <div class="pos-filter-drawer ${filtersOpen ? '' : 'is-hidden'}" id="pos-filter-drawer">
        <div class="pos-fd-head">
          <span class="pos-fd-title">Filter Bills</span>
          <div class="pos-fd-acts">
            <button type="button" class="pos-fd-reset is-hidden" id="pos-fd-reset">Reset</button>
            <button type="button" class="pos-fd-close" id="pos-fd-close" aria-label="Close filters">✕</button>
          </div>
        </div>
        <div class="pos-outlet-filters is-hidden" id="pos-outlet-filters"></div>
        <div class="pos-filters" id="pos-txn-filters">
          <button type="button" class="f-chip active" data-tf="ALL">All</button>
          <button type="button" class="f-chip" data-tf="UNPAID">Unpaid</button>
          <button type="button" class="f-chip" data-tf="PARTIAL">Partially</button>
          <button type="button" class="f-chip" data-tf="PAID">Paid</button>
          <button type="button" class="f-chip" data-tf="PROCESSING">Processing</button>
          <button type="button" class="f-chip" data-tf="DRYCLEANING">Drycleaning</button>
          <button type="button" class="f-chip" data-tf="IRONING">Ironing</button>
          <button type="button" class="f-chip" data-tf="READY">Ready</button>
          <button type="button" class="f-chip" data-tf="OUT_FOR_DELIVERY">Out for Delivery</button>
        </div>
      </div>
      <div id="pos-txn-list"></div>
    `;

    if (emptyEl && emptyEl.parentElement === host) {
      emptyEl.replaceWith(root);
    } else if (existingList) {
      existingList.innerHTML = '';
      existingList.appendChild(root);
    } else {
      host.appendChild(root);
    }

    document.getElementById('pos-txn-filters').addEventListener('click', (e) => {
      const chip = e.target.closest('.f-chip');
      if (!chip) return;
      txnFilter = chip.dataset.tf;
      homeDisplayLimit = HOME_PAGE_SIZE;
      document.querySelectorAll('#pos-txn-filters .f-chip').forEach(b => b.classList.remove('active'));
      chip.classList.add('active');
      syncFilterDrawerUI();
      renderTransactions();
    });

    const fdClose = document.getElementById('pos-fd-close');
    if (fdClose) {
      fdClose.onclick = () => {
        filtersOpen = false;
        syncFilterDrawerUI();
      };
    }

    const fdReset = document.getElementById('pos-fd-reset');
    if (fdReset) {
      fdReset.onclick = () => {
        txnFilter = 'ALL';
        outletFilter = 'ALL';
        homeDisplayLimit = HOME_PAGE_SIZE;
        document.querySelectorAll('#pos-txn-filters .f-chip').forEach(b => b.classList.toggle('active', b.dataset.tf === 'ALL'));
        renderHomeOutletFilters();
        syncFilterDrawerUI();
        renderTransactions();
      };
    }

    const dcBar = document.getElementById('dc-home-bar');
    if (dcBar) dcBar.onclick = () => openDcLotsScreen();
    renderHomeOutletFilters();
    syncFilterDrawerUI();
    updateDcHomeBadge();

    bindSearch();
    return true;
  }

  function bindSearch() {
    if (searchBound) return;
    const inp = findHomeSearchInput();
    if (!inp) return;
    inp.addEventListener('input', () => { homeDisplayLimit = HOME_PAGE_SIZE; renderTransactions(); });
    searchBound = true;
  }

  function syncFilterDrawerUI() {
    const drawer = document.getElementById('pos-filter-drawer');
    if (drawer) drawer.classList.toggle('is-hidden', !filtersOpen);
    const hasActive = txnFilter !== 'ALL' || outletFilter !== 'ALL';
    const resetBtn = document.getElementById('pos-fd-reset');
    if (resetBtn) resetBtn.classList.toggle('is-hidden', !hasActive);
    document.querySelectorAll('[data-action="filter-txns"]').forEach(btn => {
      btn.classList.toggle('pos-funnel-active', filtersOpen || hasActive);
    });
  }

  function renderHomeOutletFilters() {
    const bar = document.getElementById('pos-outlet-filters');
    if (!bar) return;
    const outlets = (window.AppOutlets && typeof window.AppOutlets.getAll === 'function')
      ? window.AppOutlets.getAll()
      : ['AVM 1'];
    if (outlets.length <= 1) {
      outletFilter = 'ALL';
      bar.classList.add('is-hidden');
      bar.innerHTML = '';
      return;
    }
    if (outletFilter !== 'ALL' && !outlets.includes(outletFilter)) outletFilter = 'ALL';
    bar.classList.remove('is-hidden');
    bar.innerHTML = [`<button type="button" class="pos-out-chip ${outletFilter === 'ALL' ? 'active' : ''}" data-of="ALL">All Shops</button>`]
      .concat(outlets.map(o => `<button type="button" class="pos-out-chip ${outletFilter === o ? 'active' : ''}" data-of="${esc(o)}">${esc(o)}</button>`))
      .join('');
    bar.querySelectorAll('.pos-out-chip').forEach(btn => {
      btn.onclick = () => {
        outletFilter = btn.dataset.of;
        homeDisplayLimit = HOME_PAGE_SIZE;
        renderHomeOutletFilters();
        syncFilterDrawerUI();
        renderTransactions();
      };
    });
  }

  function renderTransactions() {
    if (!mountPosContainer()) return;
    const listEl = document.getElementById('pos-txn-list');
    const searchInp = findHomeSearchInput();
    const q = (searchInp ? searchInp.value : '').trim().toLowerCase();

    const today = todayLocal();
    let todayBilled = 0;
    let todayCollected = 0;

    const txnsMerged = window.AppTxns.slice();
    if (failedBillDocs.size > 0) {
      const presentIds = new Set(txnsMerged.map(x => x.id));
      failedBillDocs.forEach((docObj, id) => {
        if (!presentIds.has(id)) txnsMerged.push(docObj);
      });
    }
    const sortTokNum = (t) => {
      if (!t || t.type === 'PAYMENT') return 0;
      const m = String(t.tokenNo || '').trim().match(/(\d+)$/);
      return m ? (parseInt(m[1], 10) || 0) : 0;
    };
    const sorted = txnsMerged.sort((a, b) => {
      const da = toYmd(a.date || a.createdAt);
      const db = toYmd(b.date || b.createdAt);
      if (da !== db) return db.localeCompare(da);
      if (a.source === 'VYAPAR' && b.source === 'VYAPAR') {
        const ta = sortTokNum(a);
        const tb = sortTokNum(b);
        if (ta !== tb) return tb - ta;
      }
      const td = tsMs(b) - tsMs(a);
      if (td !== 0) return td;
      return sortTokNum(b) - sortTokNum(a);
    });

    const { billLinkedUsed } = fallbackComputeLinkedCredits(sorted);
    const dcBillMap = typeof getBillDcStatusMap === 'function' ? getBillDcStatusMap() : new Map();
    const matchesOutlet = (t) => {
      if (outletFilter === 'ALL') return true;
      if (t.type === 'PAYMENT') {
        const po = caps(t.outlet || '').trim();
        return po ? po === outletFilter : false;
      }
      return isTxnInOutlet(t, outletFilter);
    };

    sorted.forEach(t => {
      if (!matchesOutlet(t)) return;
      const ymd = toYmd(t.date || t.createdAt);
      if (ymd !== today) return;
      if (t.type === 'PAYMENT') {
        todayCollected += Number(t.amount || 0);
      } else {
        todayBilled += Number(t.total || 0);
        const directPaid = Math.max(0, round2(Number(t.paid || 0) - Number(billLinkedUsed[t.id] || 0)));
        todayCollected += directPaid;
      }
    });

    const bEl = document.getElementById('pos-sum-billed');
    const cEl = document.getElementById('pos-sum-collected');
    if (bEl) bEl.textContent = fmtRs(todayBilled);
    if (cEl) cEl.textContent = fmtRs(todayCollected);

    const filtered = sorted.filter(t => {
      if (!matchesOutlet(t)) return false;
      const isPay = t.type === 'PAYMENT';
      const st = isPay ? 'PAYMENT' : (t.status || deriveStatus(Number(t.total || 0), Number(t.paid || 0)));
      const rawSvc = caps(t.serviceStatus || '');
      const svc = isPay ? '' : (['DRYCLEANING', 'IRONING', 'READY', 'OUT_FOR_DELIVERY'].includes(rawSvc) ? rawSvc : 'PROCESSING');
      if (['PROCESSING', 'DRYCLEANING', 'IRONING', 'READY', 'OUT_FOR_DELIVERY'].includes(txnFilter)) {
        if (isPay || svc !== txnFilter) return false;
      } else if (txnFilter !== 'ALL' && st !== txnFilter) {
        return false;
      }
      if (!q) return true;
      const itemNames = Array.isArray(t.items) ? t.items.map(i => i.name).join(' ') : '';
      return (t.partyName || '').toLowerCase().includes(q) ||
        String(t.tokenNo || '').toLowerCase().includes(q) ||
        String(t.outlet || '').toLowerCase().includes(q) ||
        (t.note || '').toLowerCase().includes(q) ||
        (t.paymentMode || '').toLowerCase().includes(q) ||
        itemNames.toLowerCase().includes(q);
    });

    const txnsSyncApi = window.AppDB && AppDB.txnsSync;
    const canLoadOlder = Boolean(txnsSyncApi && !txnsSyncApi.hasAllHistory());
    const olderBarHtml = canLoadOlder
      ? `<div class="pos-hist-bar">
          <span>${q ? 'Searching last 30 days + all unpaid bills' : 'Showing last 30 days + all unpaid bills'}</span>
          <button type="button" class="pos-hist-btn" id="pos-load-older-btn">${q ? 'Search All' : 'Load Older'}</button>
        </div>`
      : '';

    if (!filtered.length) {
      listEl.innerHTML = `
        <div class="card empty-state" style="padding:26px 14px;text-align:center;">
          <p style="margin:0;font-weight:600;color:var(--brand-navy,#062C54);">${sorted.length ? 'No matching transactions' : 'No transactions yet'}</p>
          <small style="color:#64748b;">${sorted.length ? (canLoadOlder ? 'Try searching all history for older paid bills' : 'Try another search or filter') : 'Tap "Add New Sale" to create your first bill'}</small>
        </div>
        ${olderBarHtml ? `<div class="pos-load-more-wrap">${olderBarHtml}</div>` : ''}`;
      const obEmpty = document.getElementById('pos-load-older-btn');
      if (obEmpty && txnsSyncApi) {
        obEmpty.onclick = async () => {
          obEmpty.disabled = true;
          obEmpty.textContent = 'Loading...';
          await txnsSyncApi.loadAllHistory();
          renderTransactions();
        };
      }
      return;
    }

    const visibleTxns = filtered.slice(0, homeDisplayLimit);
    const remainingCount = filtered.length - visibleTxns.length;

    const cardsHtml = visibleTxns.map(t => {
      const isPay = t.type === 'PAYMENT';
      const ymd = toYmd(t.date || t.createdAt);
      if (isPay) {
        return `
          <article class="card txn-card" data-action="open-txn" data-id="${esc(t.id)}">
            <div class="txn-top">
              <div class="txn-party">${esc(caps(((t.partyId && window.AppParties.find(p => p.id === t.partyId)) || {}).name || t.partyName || 'CUSTOMER'))}</div>
              <div class="txn-amt pay">+ ${fmtRs(t.amount || 0)}</div>
            </div>
            <div class="txn-mid">
              <span>${fmtDate(ymd)} • ${esc(caps(t.paymentMode || 'CASH'))}${Array.isArray(t.linkedBills) && t.linkedBills.length ? ` • ${esc(t.linkedBills.map(lb => caps(lb.tokenNo || '')).filter(Boolean).join(', '))}` : ''}</span>
              <span class="txn-badge PAYMENT">PAYMENT</span>
            </div>
            ${t.note ? `<div style="font-size:11px;color:#64748b;margin-top:4px;">${esc(caps(t.note))}</div>` : ''}
          </article>`;
      }
      const total = round2(t.total || 0);
      const paid = round2(t.paid || 0);
      const bal = round2(total - paid);
      const st = t.status || deriveStatus(total, paid);
      const itemCount = Array.isArray(t.items)
        ? t.items.reduce((a, i) => a + (Number(i.qty) || 0), 0)
        : 0;
      const metaParts = [];
      if (t.tokenNo || t.outlet) {
        const tokHtml = t.tokenNo ? `<span class="txn-tok-pill">${esc(caps(t.tokenNo))}</span>` : '';
        const outHtml = t.outlet ? `<span class="txn-outlet-pill">${esc(caps(t.outlet))}</span>` : '';
        metaParts.push(`${tokHtml}${outHtml}`);
      }
      metaParts.push(fmtDate(ymd));
      if (t.archived) metaParts.push(`<span class="txn-arch-tag">ARCHIVED</span>`);
      else if (itemCount) metaParts.push(`${round2(itemCount)} pcs`);
      // DC tracker pill hidden on Home sale cards to keep list clean (track directly in DC Lots)

      let statusControl = '';
      if (total <= 0.01) {
        statusControl = `<span class="txn-status-pill is-paid">PAID</span>`;
      } else if (st === 'PAID') {
        statusControl = `<button type="button" class="txn-status-pill is-paid" data-action="toggle-paid" data-id="${esc(t.id)}">PAID</button>`;
      } else if (st === 'PARTIAL') {
        statusControl = `<button type="button" class="txn-status-pill is-partial" data-action="toggle-paid" data-id="${esc(t.id)}">PARTIAL</button>`;
      } else {
        statusControl = `<button type="button" class="txn-status-pill is-unpaid" data-action="toggle-paid" data-id="${esc(t.id)}">UNPAID</button>`;
      }

      const svcSt = caps(t.serviceStatus || '');
      const isDc = svcSt === 'DRYCLEANING';
      const isIron = svcSt === 'IRONING';
      const isReady = svcSt === 'READY';
      const isOfd = svcSt === 'OUT_FOR_DELIVERY';
      const procIconSvg = `<svg viewBox="0 0 24 24"><path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/></svg>`;
      const dcIconSvg = `<svg viewBox="0 0 24 24"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>`;
      const ironIconSvg = `<svg viewBox="0 0 24 24"><path d="M3 17h18l-2-6a4 4 0 0 0-3.8-2.7H9"/><path d="M9 8.3V6a2 2 0 0 1 2-2h4"/><path d="M3 17v2h18v-2"/></svg>`;
      const readyCheckSvg = `<svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>`;
      const bikeIconSvg = `<svg viewBox="0 0 24 24"><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6h2l2 5h-5l-3 6H8"/><path d="M5.5 14h4.5l2-4h3"/></svg>`;
      const shareIconSvg = `<svg viewBox="0 0 24 24"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>`;
      const readyMsgSvg = `<svg viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`;

      const svcCls = isOfd ? 'is-ofd-state' : (isReady ? 'is-ready-state' : (isIron ? 'is-iron-state' : (isDc ? 'is-dc-state' : '')));
      const svcTitle = isOfd ? 'Out for Delivery' : (isReady ? 'Ready' : (isIron ? 'Ironing' : (isDc ? 'Drycleaning' : 'Processing')));
      const svcSvg = isOfd ? bikeIconSvg : (isReady ? readyCheckSvg : (isIron ? ironIconSvg : (isDc ? dcIconSvg : procIconSvg)));
      const readyControl = t.archived ? '' : `<button type="button" class="txn-plain-ico txn-ready-ico-btn ${svcCls}" data-action="toggle-ready" data-id="${esc(t.id)}" title="${svcTitle}" aria-label="${svcTitle}">${svcSvg}</button>`;

      const syncJob = bgSyncStates.get(t.id);
      let syncPillHtml = '';
      let syncCardCls = '';
      if (syncJob) {
        if (syncJob.state === 'syncing') {
          syncPillHtml = `<span class="txn-sync-pill syncing">SYNCING…</span>`;
        } else if (syncJob.state === 'error' || syncJob.state === 'timeout') {
          syncPillHtml = `<button type="button" class="txn-sync-pill err" data-action="sync-issue" data-id="${esc(t.id)}">RETRY ↻</button>`;
          syncCardCls = ' st-sync-err';
        } else if (syncJob.state === 'conflict' || syncJob.state === 'counter_error') {
          syncPillHtml = `<button type="button" class="txn-sync-pill warn" data-action="sync-issue" data-id="${esc(t.id)}">TOKEN !</button>`;
        }
      }

      const allowWa = can('sendMessages') && !t.archived;
      const cardToneClass = (st === 'PAID' ? 'st-paid' : (st === 'PARTIAL' ? 'st-partial' : 'st-unpaid')) + syncCardCls;
      const tokDisplay = t.tokenNo ? `#${esc(caps(t.tokenNo))}` : '';
      const outBadge = (t.outlet && window.AppOutlets && window.AppOutlets.getAll().length > 1)
        ? `<span class="txn-outlet-pill">${esc(caps(t.outlet))}</span>`
        : '';

      return `
        <article class="card txn-card txn-ref ${cardToneClass}" data-action="open-txn" data-id="${esc(t.id)}">
          <div class="txn-ref-head">
            <div class="txn-ref-name">${esc(caps(((t.partyId && window.AppParties.find(p => p.id === t.partyId)) || {}).name || t.partyName || 'CUSTOMER'))}</div>
            <div class="txn-ref-meta">
              ${(tokDisplay || outBadge) ? `<div class="txn-ref-tok">${tokDisplay}${outBadge}</div>` : ''}
              <div class="txn-ref-date">${fmtDate(ymd)}</div>
            </div>
          </div>
          <div class="txn-ref-pill-row">
            ${statusControl}
            ${t.archived ? `<span class="txn-arch-tag">ARCHIVED</span>` : ''}
            ${syncPillHtml}
          </div>
          <div class="txn-ref-foot">
            <div class="txn-ref-amts">
              <div class="txn-ref-amt-col">
                <small>Total</small>
                <strong>${fmtRs(total)}</strong>
              </div>
              <div class="txn-ref-amt-col txn-ref-bal-col">
                <small>Balance</small>
                <strong>${bal > 0.01 ? fmtRs(bal) : '₹ 0'}</strong>
              </div>
            </div>
            <div class="txn-ref-icons">
              ${readyControl}
              ${allowWa ? `<button type="button" class="txn-plain-ico txn-wa-only" data-action="share-bill-img" data-id="${esc(t.id)}" title="Share Bill" aria-label="Share Bill">${shareIconSvg}</button>` : ''}
              ${allowWa ? `<button type="button" class="txn-plain-ico txn-wa-only" data-action="send-ready-msg" data-id="${esc(t.id)}" title="Send Ready WhatsApp" aria-label="Send Ready WhatsApp">${readyMsgSvg}</button>` : ''}
            </div>
          </div>
        </article>`;
    }).join('');

    const loadMoreHtml = remainingCount > 0
      ? `<button type="button" class="pos-load-more-btn" id="pos-load-more-btn">Load ${Math.min(HOME_PAGE_SIZE, remainingCount)} More (${remainingCount} remaining)</button>`
      : '';

    listEl.innerHTML = cardsHtml + (loadMoreHtml || olderBarHtml
      ? `<div class="pos-load-more-wrap">${loadMoreHtml}${olderBarHtml}</div>`
      : '');

    const lmBtn = document.getElementById('pos-load-more-btn');
    if (lmBtn) {
      lmBtn.onclick = () => {
        homeDisplayLimit += HOME_PAGE_SIZE;
        renderTransactions();
      };
    }
    const obBtn = document.getElementById('pos-load-older-btn');
    if (obBtn && txnsSyncApi) {
      obBtn.onclick = async () => {
        obBtn.disabled = true;
        obBtn.textContent = 'Loading...';
        await txnsSyncApi.loadAllHistory();
        renderTransactions();
      };
    }
  }

  function openQuickPartyModal(onSaved) {
    const bg = document.createElement('div');
    bg.className = 'pos-modal-bg';
    bg.innerHTML = `
      <form class="pos-modal" id="qp-form">
        <h4>New Customer <button type="button" id="qp-x" style="border:none;background:none;font-size:18px;cursor:pointer;color:#64748b;">✕</button></h4>
        <div class="field"><label>Customer Name *</label><input type="text" id="qp-name" data-caps="1" autocapitalize="characters" class="pos-input" placeholder="E.G. AMIT KULKARNI" required /></div>
        <div class="field"><label>Phone Number</label><input type="tel" id="qp-phone" class="pos-input" maxlength="13" placeholder="10-digit mobile" /></div>
        <div class="field"><label>Flat / Wing No.</label><input type="text" id="qp-flat" data-caps="1" autocapitalize="characters" class="pos-input" placeholder="E.G. A-402 / 3RD FLOOR" /></div>
        <div class="field"><label>Society / Area (for Google Maps)</label><input type="text" id="qp-area" data-caps="1" autocapitalize="characters" class="pos-input" placeholder="E.G. PRIDE WORLD CITY, CHARHOLI" /></div>
        <div class="mod-actions">
          <button type="button" class="btn-danger" id="qp-cancel" style="border-color:#cbd5e1;color:#475569;">Cancel</button>
          <button type="submit" class="btn-primary" id="qp-save">Save &amp; Select</button>
        </div>
      </form>
    `;
    document.body.appendChild(bg);
    window.bindAutoCaps(bg);
    const close = () => bg.remove();
    bg.querySelector('#qp-x').onclick = close;
    bg.querySelector('#qp-cancel').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

    bg.querySelector('#qp-form').onsubmit = async (e) => {
      e.preventDefault();
      if (!AppDB.requireOnline()) return;
      const name = caps(bg.querySelector('#qp-name').value.trim());
      const phone = bg.querySelector('#qp-phone').value.trim();
      const flatNo = caps(bg.querySelector('#qp-flat').value.trim());
      const area = caps(bg.querySelector('#qp-area').value.trim());
      const address = [flatNo, area].filter(Boolean).join(', ');
      if (!name) return;

      const btn = bg.querySelector('#qp-save');
      btn.disabled = true;
      btn.textContent = 'Saving...';
      try {
        const data = { name, phone, flatNo, area, address, openingBalance: 0, notes: '', createdAt: AppDB.serverTimestamp(), updatedAt: AppDB.serverTimestamp() };
        const ref = await AppDB.collections.parties.add(data);
        const nowLocalTs = makeLocalTs(Date.now());
        const created = { id: ref.id, ...data, createdAt: nowLocalTs, updatedAt: nowLocalTs };
        if (AppDB.partiesSync) AppDB.partiesSync.upsertLocal(created);
        else if (!window.AppParties.find(p => p.id === ref.id)) {
          window.AppParties.push(created);
          window.AppParties.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        }
        if (window.AppCustomerDB && typeof AppCustomerDB.syncParty === 'function') {
          AppCustomerDB.syncParty(created);
        }
        close();
        showToast('Customer added');
        onSaved(created);
      } catch {
        btn.disabled = false;
        btn.textContent = 'Save & Select';
        showToast('Failed to add customer');
      }
    };
  }

  function openPartyPickerModal(onPick) {
    const bg = document.createElement('div');
    bg.className = 'pos-modal-bg';
    bg.innerHTML = `
      <div class="pos-modal">
        <h4>Select Customer <button type="button" id="pp-x" style="border:none;background:none;font-size:18px;cursor:pointer;color:#64748b;">✕</button></h4>
        <div style="display:flex;gap:8px;margin-bottom:10px;">
          <input type="search" id="pp-search" class="pos-input" placeholder="Search name, phone or flat..." style="flex:1;" />
          <button type="button" class="pos-link-btn" id="pp-new" style="white-space:nowrap;">+ New</button>
        </div>
        <div id="pp-list"></div>
      </div>
    `;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.querySelector('#pp-x').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

    const draw = () => {
      const q = (bg.querySelector('#pp-search').value || '').trim().toLowerCase();
      const rows = window.AppParties.filter(p => !q ||
        (p.name || '').toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q) ||
        (p.address || '').toLowerCase().includes(q));
      const el = bg.querySelector('#pp-list');
      if (!rows.length) {
        el.innerHTML = '<div style="text-align:center;color:#64748b;padding:18px 4px;font-size:13px;">No matching customers</div>';
        return;
      }
      el.innerHTML = rows.map(p => {
        const bal = window.getPartyBalance ? window.getPartyBalance(p.id) : 0;
        const sub = [p.phone, p.address ? caps(p.address) : ''].filter(Boolean).join(' • ');
        return `
          <div class="pos-plist-row" data-pid="${esc(p.id)}">
            <div style="display:flex;justify-content:space-between;gap:8px;">
              <strong style="font-size:13.5px;color:var(--brand-navy,#062C54);">${esc(caps(p.name))}</strong>
              ${bal > 0.01 ? `<span style="font-size:11.5px;color:#be123c;font-weight:700;">Due ${fmtRs(bal)}</span>` : ''}
            </div>
            ${sub ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">${esc(sub)}</div>` : ''}
          </div>`;
      }).join('');
      el.querySelectorAll('.pos-plist-row').forEach(r => {
        r.onclick = () => {
          const found = window.AppParties.find(p => p.id === r.dataset.pid);
          if (found) { close(); onPick(found); }
        };
      });
    };

    bg.querySelector('#pp-search').addEventListener('input', draw);
    bg.querySelector('#pp-new').onclick = () => {
      close();
      openQuickPartyModal(onPick);
    };
    draw();
  }

  function openCustomItemModal(onAdd) {
    const bg = document.createElement('div');
    bg.className = 'pos-modal-bg';
    bg.innerHTML = `
      <form class="pos-modal" id="ci-form">
        <h4>Add Custom Item <button type="button" id="ci-x" style="border:none;background:none;font-size:18px;cursor:pointer;color:#64748b;">✕</button></h4>
        <div class="field"><label>Item Description *</label><input type="text" id="ci-name" data-caps="1" autocapitalize="characters" class="pos-input" placeholder="E.G. HEAVY BLANKET / STAIN REMOVAL" required /></div>
        <div class="pos-row2">
          <div><label class="pos-field-label">Rate (₹) *</label><input type="number" id="ci-rate" class="pos-input" min="0" step="any" placeholder="0" required /></div>
          <div><label class="pos-field-label">Qty *</label><input type="number" id="ci-qty" class="pos-input" min="0.1" step="any" value="1" required /></div>
        </div>
        <div class="mod-actions">
          <button type="button" class="btn-danger" id="ci-cancel" style="border-color:#cbd5e1;color:#475569;">Cancel</button>
          <button type="submit" class="btn-primary">Add to Bill</button>
        </div>
      </form>
    `;
    document.body.appendChild(bg);
    window.bindAutoCaps(bg);
    const close = () => bg.remove();
    bg.querySelector('#ci-x').onclick = close;
    bg.querySelector('#ci-cancel').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

    bg.querySelector('#ci-form').onsubmit = (e) => {
      e.preventDefault();
      const name = caps(bg.querySelector('#ci-name').value.trim());
      const rate = round2(bg.querySelector('#ci-rate').value);
      const qty = Number(bg.querySelector('#ci-qty').value) || 1;
      if (!name) return;
      onAdd({ itemId: 'custom_' + Date.now(), name, category: 'CUSTOM', code: '', rate, qty });
      close();
    };
  }

  function openQuickNewItemModal(prefillName, defaultCat, onAdd) {
    const canSaveGlobal = can('manageItems');
    const initName = caps(String(prefillName || '').trim());
    const allCats = getPosCategories();
    let selectedCat = caps(defaultCat || '').trim();
    if (!selectedCat || selectedCat === 'ALL' || !allCats.includes(selectedCat)) {
      const def = getPosDefaultCategory();
      selectedCat = (def && def !== 'ALL') ? def : (allCats[0] || 'DRYCLEAN');
    }

    const bg = document.createElement('div');
    bg.className = 'pos-modal-bg';
    bg.style.zIndex = '10060';
    bg.innerHTML = `
      <form class="pos-modal" id="qni-form">
        <h4>Add New Item <button type="button" id="qni-x" style="border:none;background:none;font-size:18px;cursor:pointer;color:#64748b;">✕</button></h4>
        <div class="field">
          <label>Item Name *</label>
          <input type="text" id="qni-name" data-caps="1" autocapitalize="characters" class="pos-input" value="${esc(initName)}" placeholder="E.G. JACKET DRYCLEAN" required />
        </div>
        <div class="pos-row2">
          <div>
            <label class="pos-field-label">Rate (₹) *</label>
            <input type="number" id="qni-rate" class="pos-input" min="0" step="any" placeholder="Enter rate" required />
          </div>
          <div>
            <label class="pos-field-label">Qty *</label>
            <input type="number" id="qni-qty" class="pos-input" min="0.1" step="any" value="1" required />
          </div>
        </div>
        <div class="field">
          <label>Category</label>
          <div class="pos-qni-cats" id="qni-cat-pills"></div>
        </div>
        ${canSaveGlobal ? `
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:var(--brand-navy,#062C54);margin:8px 0 4px;cursor:pointer;">
            <input type="checkbox" id="qni-save-list" checked style="width:17px;height:17px;accent-color:#0097A7;" />
            <span>Save to Rate List for future bills</span>
          </label>` : `
          <div style="font-size:11px;color:#64748b;margin:6px 0 4px;">Adds to this bill only (Owner access needed to save permanently to Rate List).</div>`}
        <div class="mod-actions">
          <button type="button" class="btn-danger" id="qni-cancel" style="border-color:#cbd5e1;color:#475569;">Cancel</button>
          <button type="submit" class="btn-primary" id="qni-submit">Add to Bill</button>
        </div>
      </form>
    `;
    document.body.appendChild(bg);
    window.bindAutoCaps(bg);
    const close = () => bg.remove();
    bg.querySelector('#qni-x').onclick = close;
    bg.querySelector('#qni-cancel').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

    function drawQniCats() {
      const box = bg.querySelector('#qni-cat-pills');
      const list = getPosCategories();
      if (selectedCat && !list.includes(selectedCat)) list.push(selectedCat);
      box.innerHTML = list.map(c => {
        const cs = getPosCatStyle(c);
        const sel = c === selectedCat;
        const st = sel
          ? `background:${cs.dot};border-color:${cs.dot};color:#fff;`
          : `background:${cs.bg};border-color:${cs.border};color:${cs.text};`;
        return `<button type="button" class="pos-qni-cpill" data-qc="${esc(c)}" style="${st}">${sel ? '✓ ' : ''}${esc(c)}</button>`;
      }).join('') + (canSaveGlobal ? `<button type="button" class="pos-qni-cpill" id="qni-add-cat" style="background:#FFF7ED;border:1.5px dashed #FF5714;color:#C2410C;">+ New</button>` : '');

      box.querySelectorAll('[data-qc]').forEach(b => {
        b.onclick = () => { selectedCat = b.dataset.qc; drawQniCats(); };
      });
      const addBtn = box.querySelector('#qni-add-cat');
      if (addBtn) {
        addBtn.onclick = async () => {
          const raw = prompt('Enter new category name:');
          if (!raw) return;
          const nm = caps(raw.trim());
          if (!nm) return;
          if (window.AppCategories && typeof window.AppCategories.save === 'function') {
            const cur = getPosCategories();
            if (!cur.includes(nm)) await window.AppCategories.save([...cur, nm], window.AppCategories.defaultCat);
          }
          selectedCat = nm;
          drawQniCats();
        };
      }
    }
    drawQniCats();

    setTimeout(() => {
      const rateInp = bg.querySelector('#qni-rate');
      if (rateInp) rateInp.focus();
    }, 60);

    bg.querySelector('#qni-form').onsubmit = async (e) => {
      e.preventDefault();
      const name = caps(bg.querySelector('#qni-name').value.trim());
      const rate = round2(bg.querySelector('#qni-rate').value);
      const qty = Number(bg.querySelector('#qni-qty').value) || 1;
      const category = caps(selectedCat || 'OTHER');
      const saveChk = bg.querySelector('#qni-save-list');
      const shouldSave = Boolean(canSaveGlobal && saveChk && saveChk.checked);
      if (!name || Number.isNaN(rate)) return;

      const btn = bg.querySelector('#qni-submit');
      btn.disabled = true;
      btn.textContent = shouldSave ? 'Saving...' : 'Adding...';

      let itemId = 'custom_' + Date.now();
      if (shouldSave && AppDB.requireOnline()) {
        try {
          const dup = window.AppItems.find(it => caps(it.name || '').trim() === name);
          if (dup) {
            itemId = dup.id;
          } else {
            const docData = {
              name,
              price: rate,
              category,
              code: '',
              pinned: false,
              createdAt: AppDB.serverTimestamp(),
              updatedAt: AppDB.serverTimestamp()
            };
            const ref = await AppDB.collections.items.add(docData);
            itemId = ref.id;
            if (!window.AppItems.find(x => x.id === ref.id)) {
              window.AppItems.push({ id: ref.id, ...docData });
              window.AppItems.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
            }
            showToast(`${name} saved to Rate List`);
          }
        } catch {
          showToast('Added to bill (Rate List save failed)');
        }
      }

      onAdd({ itemId, name, category, code: '', rate, qty });
      close();
    };
  }

  function buildBillWaText(txn, isNewDraft = false) {
    const b = window.AppBranding;
    const shop = b.shopName || DEFAULT_SHOP_NAME;
    const liveParty = window.AppParties.find(p => p.id === txn.partyId);
    const name = caps((liveParty && liveParty.name) || txn.partyName || 'CUSTOMER');
    const token = formatTokenWithOutlet(txn.tokenNo, txn.outlet);
    const total = round2(txn.total || 0);
    const paid = round2(txn.paid || 0);
    const bal = round2(total - paid);
    const { prevBal, overallBal } = getPrevBalanceInfo(txn, isNewDraft);
    const combined = round2(prevBal + bal);
    const st = txn.status || deriveStatus(total, paid);
    const statusText = st === 'PAID' ? 'PAID' : (st === 'PARTIAL' ? 'PARTIALLY PAID' : 'UNPAID');
    const dateStr = fmtDateDDMMYYYY(toYmd(txn.date || txn.createdAt));

    const itemsLines = Array.isArray(txn.items) && txn.items.length
      ? txn.items.map(i => {
          const lineAmt = round2(i.amount != null ? i.amount : i.qty * i.rate);
          return `${caps(i.name)} (${round2(i.qty)} × ₹${round2(i.rate)}) = ₹${lineAmt}`;
        }).join('\n')
      : (txn.archived ? 'ARCHIVED SUMMARY (ITEMS CLEARED)' : 'LAUNDRY SERVICE');

    let tpl = (typeof b.billMsgTemplate === 'string' && b.billMsgTemplate.trim())
      ? b.billMsgTemplate
      : DEFAULT_BILL_MSG;

    if (!token) {
      tpl = tpl.replace(/\s*\(\s*token\s*:?\s*\*?\{token\}\*?\s*\)/gi, '');
    }

    const vars = {
      name,
      customer: name,
      token: token || '—',
      items: itemsLines,
      total: fmtRs(total),
      paid: fmtRs(paid),
      due: bal > 0.01 ? fmtRs(bal) : '₹ 0 (PAID)',
      balance: bal > 0.01 ? fmtRs(bal) : '₹ 0 (PAID)',
      prev_due: Math.abs(prevBal) > 0.01 ? `${prevBal < 0 ? '-' : ''}${fmtRs(prevBal)}` : '₹ 0',
      total_payable: `${combined < 0 ? '-' : ''}${fmtRs(combined)}`,
      overall_due: overallBal > 0.01 ? fmtRs(overallBal) : '₹ 0 (PAID)',
      status: statusText,
      date: dateStr,
      shop,
      address: b.address || '',
      phone: b.phone || ''
    };

    let msg = tpl.replace(/\{\s*([a-zA-Z0-9_]+)\s*\}/g, (match, key) => {
      const k = String(key).toLowerCase();
      return Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : match;
    });

    if (!b.address) {
      msg = msg.replace(/^\s*Address\s*:\s*$/gim, '');
    }
    return msg.replace(/\n{3,}/g, '\n\n').trim();
  }

  function openPosForm(txn = null, prefillParty = null) {
    if (typeof activePosLeaveCleanup === 'function') {
      activePosLeaveCleanup(false);
    }
    const isEdit = Boolean(txn);
    if (isEdit && txn.archived) {
      showToast('Archived summary cannot be edited');
      return;
    }
    if (isEdit && !canEditTxn(txn)) {
      showToast('Permission denied');
      return;
    }

    const initialOutlet = isEdit ? caps(txn.outlet || '').trim() || window.AppOutlets.getDefault() : window.AppOutlets.getDefault();
    let suggestedNum = !isEdit ? getSuggestedNextToken(initialOutlet) : null;
    const initialToken = isEdit ? String(txn.tokenNo || '') : (suggestedNum ? String(suggestedNum) : '');

    const state = {
      partyId: txn ? (txn.partyId || '') : (prefillParty ? (prefillParty.id || '') : ''),
      partyName: txn ? caps(txn.partyName || '') : (prefillParty ? caps(prefillParty.name || '') : ''),
      partyPhone: txn ? (txn.partyPhone || '') : (prefillParty ? (prefillParty.phone || '') : ''),
      tokenNo: initialToken,
      outlet: initialOutlet,
      tokenManuallyEdited: false,
      date: txn ? toYmd(txn.date || txn.createdAt) : todayLocal(),
      items: txn && Array.isArray(txn.items) ? txn.items.map(i => ({ ...i })) : [],
      discount: txn ? round2(txn.discount || 0) : 0,
      payTab: txn ? (txn.status || deriveStatus(round2(txn.total || 0), round2(txn.paid || 0))) : 'UNPAID',
      paidInput: txn ? round2(txn.paid || 0) : 0,
      paymentMode: txn && txn.paymentMode && txn.paymentMode !== 'Unpaid' && txn.paymentMode !== 'Received' ? txn.paymentMode : 'UPI',
      note: txn ? (txn.note || '') : '',
      cat: getPosDefaultCategory(),
      itemQ: ''
    };

    const dynCats = getPosCategories();
    const defCat = getPosDefaultCategory();
    const categories = ['ALL', ...dynCats];
    if (!categories.includes(state.cat)) state.cat = 'ALL';
    const showShareBtn = can('sendMessages');

    AppActions.openScreen(`
      <div class="mod-header">
        <button class="mod-back" id="pos-back-btn">←</button>
        <div class="mod-title">${isEdit ? (txn.tokenNo ? esc(txn.tokenNo) : 'Edit Entry') : 'New Entry'}</div>
        ${showShareBtn ? `
          <button type="button" class="pos-hdr-share role-hide-staff" id="pos-hdr-share-btn" title="Share on WhatsApp">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
            <span>Share</span>
          </button>` : ''}
      </div>
      <div class="pos-form-body" id="pos-form">
        <div style="margin-bottom:10px;">
          <label class="pos-field-label" for="pos-date">Date</label>
          <input type="date" id="pos-date" class="pos-input" value="${state.date}" />
        </div>
        <div class="pos-tok-outlet-grid">
          <div>
            <label class="pos-field-label" id="pos-token-lbl" for="pos-token">Token ${suggestedNum ? '(Auto)' : '(Set)'}</label>
            <input type="text" inputmode="numeric" id="pos-token" data-caps="1" autocapitalize="characters" class="pos-input" placeholder="${suggestedNum ? String(suggestedNum) : '1634'}" value="${esc(caps(state.tokenNo))}" style="font-weight:700;" />
          </div>
          <div style="min-width:0;">
            <label class="pos-field-label">Shop / Outlet</label>
            <div class="pos-outlet-chips" id="pos-outlet-chips"></div>
          </div>
        </div>

        <div class="pos-sec">
          <div class="pos-sec-head">
            <span class="pos-sec-title">Customer *</span>
            <button type="button" class="pos-link-btn" id="pos-new-party-btn">+ New Customer</button>
          </div>
          <div id="pos-party-box"></div>
        </div>

        <div class="pos-sec">
          <div class="pos-sec-head">
            <span class="pos-sec-title">Add Items</span>
            <button type="button" class="pos-link-btn" id="pos-custom-item-btn">+ Custom Item</button>
          </div>
          <button type="button" id="pos-item-search-btn" class="pos-search-trigger">
            <span>🔍 Search item name or code...</span>
            <span class="pos-search-pill-hint">Full Screen</span>
          </button>
          <div class="pos-cat-bar" id="pos-cat-bar">
            ${categories.map(c => `<button type="button" class="f-chip ${c === state.cat ? 'active' : ''}" data-cat="${esc(c)}">${c === defCat && c !== 'ALL' ? '★ ' : ''}${esc(c)}</button>`).join('')}
          </div>
          <div class="pos-item-grid" id="pos-item-results"></div>
        </div>

        <div class="pos-sec">
          <div class="pos-sec-head">
            <span class="pos-sec-title">Items (<span id="pos-cart-count">0</span>)</span>
          </div>
          <div id="pos-cart-list"></div>
        </div>

        <div class="pos-sec">
          <div class="pos-tot-line">
            <span>Subtotal</span>
            <strong id="pos-subtotal">₹ 0</strong>
          </div>
          <div class="pos-tot-line">
            <label for="pos-disc">Discount (₹)</label>
            <input type="number" id="pos-disc" class="pos-mini-rate" style="width:86px;height:32px;text-align:right;" min="0" step="any" value="${state.discount || ''}" placeholder="0" />
          </div>
          <div class="pos-tot-line grand">
            <span>Bill Total</span>
            <span id="pos-grand">₹ 0</span>
          </div>
          <div id="pos-prev-tot-wrap"></div>

          <div class="pos-pay-tabs" id="pos-pay-tabs">
            <button type="button" class="pos-ptab UNPAID ${state.payTab === 'UNPAID' ? 'active' : ''}" data-pt="UNPAID">Unpaid</button>
            <button type="button" class="pos-ptab PARTIAL ${state.payTab === 'PARTIAL' ? 'active' : ''}" data-pt="PARTIAL">Partially</button>
            <button type="button" class="pos-ptab PAID ${state.payTab === 'PAID' ? 'active' : ''}" data-pt="PAID">Paid</button>
          </div>

          <div id="pos-pay-extra"></div>

          <div style="margin-top:10px;">
            <label class="pos-field-label" for="pos-note">Note / Tag Info (Optional)</label>
            <input type="text" id="pos-note" data-caps="1" autocapitalize="characters" class="pos-input" placeholder="E.G. DELIVERY FRI, STARCH COLLARS" value="${esc(caps(state.note))}" />
          </div>
        </div>
      </div>

      <div class="pos-sticky-bar">
        <div class="pos-sticky-top">
          <span style="font-size:11px;font-weight:600;color:#64748b;letter-spacing:0.04em;">BILL TOTAL</span>
          <span style="font-size:17px;font-weight:700;color:var(--brand-navy,#062C54);" id="pos-sticky-tot">₹ 0</span>
        </div>
        <div class="pos-sticky-btns">
          <button type="button" class="pos-save-new-btn" id="pos-save-new-btn">Save &amp; New</button>
          <button type="button" class="pos-save-btn" id="pos-save-btn">${isEdit ? 'Update' : 'Save'}</button>
        </div>
      </div>
    `);

    const modScreen = document.getElementById('module-screen');
    if (modScreen) { modScreen.scrollTop = 0; window.bindAutoCaps(modScreen); }

    const getSubtotal = () => round2(state.items.reduce((s, it) => s + round2((Number(it.qty) || 0) * (Number(it.rate) || 0)), 0));
    const getTotal = () => {
      const sub = getSubtotal();
      const disc = Math.max(0, Math.min(sub, round2(state.discount || 0)));
      return round2(sub - disc);
    };
    const getPaid = () => {
      const tot = getTotal();
      if (state.payTab === 'UNPAID') return 0;
      if (state.payTab === 'PAID') return tot;
      return Math.max(0, round2(state.paidInput || 0));
    };
    const getFormPrevBal = () => {
      if (!state.partyId) return 0;
      if (isEdit) return getPrevBalanceInfo(txn, false).prevBal;
      return window.getPartyBalance ? round2(window.getPartyBalance(state.partyId)) : 0;
    };

    function renderPartyBox() {
      const box = document.getElementById('pos-party-box');
      if (!box) return;
      if (state.partyId || state.partyName) {
        const live = window.AppParties.find(p => p.id === state.partyId);
        const nm = (live && live.name) || state.partyName;
        const sub = live ? [live.phone, live.address ? caps(live.address) : ''].filter(Boolean).join(' • ') : state.partyPhone;
        const pBal = getFormPrevBal();
        const prevBadge = pBal > 0.01
          ? `<div class="pos-prev-pill due"><span>Previous Unpaid Balance</span><span>${fmtRs(pBal)}</span></div>`
          : (pBal < -0.01 ? `<div class="pos-prev-pill adv"><span>Previous Advance</span><span>${fmtRs(pBal)}</span></div>` : '');
        box.innerHTML = `
          <button type="button" class="pos-party-pick selected" id="pos-pick-party-btn">
            <div>
              <div style="font-size:14px;font-weight:700;color:var(--brand-navy,#062C54);">${esc(caps(nm))}</div>
              ${sub ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">${esc(sub)}</div>` : ''}
            </div>
            <span style="font-size:11.5px;color:var(--brand-teal,#0097A7);font-weight:700;">Change</span>
          </button>${prevBadge}`;
      } else {
        box.innerHTML = `
          <button type="button" class="pos-party-pick" id="pos-pick-party-btn">
            <span style="color:#64748b;font-size:13.5px;">Tap to select customer...</span>
            <span style="color:var(--brand-navy,#062C54);font-weight:700;">›</span>
          </button>`;
      }
      document.getElementById('pos-pick-party-btn').onclick = () => {
        openPartyPickerModal((p) => {
          state.partyId = p.id;
          state.partyName = p.name;
          state.partyPhone = p.phone || '';
          renderPartyBox();
          renderTotals();
        });
      };
    }

    function renderItemResults() {
      const grid = document.getElementById('pos-item-results');
      if (!grid) return;
      const rawQ = state.itemQ.trim();
      const q = rawQ.toLowerCase();
      const rows = sortPosItems(window.AppItems.filter(it => {
        const catOk = state.cat === 'ALL' || caps(it.category) === state.cat;
        const qOk = !q ||
          (it.name || '').toLowerCase().includes(q) ||
          (it.code || '').toLowerCase().includes(q) ||
          (it.category || '').toLowerCase().includes(q);
        return catOk && qOk;
      }));

      const exactMatch = q && window.AppItems.some(it =>
        (it.name || '').trim().toLowerCase() === q ||
        (it.code || '').trim().toLowerCase() === q
      );

      let quickAddHtml = '';
      if (rawQ && !exactMatch) {
        quickAddHtml = `
          <button type="button" class="pos-quick-add-tile" id="pos-quick-add-new-btn">
            <div style="min-width:0;">
              <div class="pos-qa-title">Add "${esc(caps(rawQ))}" as New Item</div>
              <div class="pos-qa-sub">Tap to enter rate &amp; add to bill</div>
            </div>
            <span class="pos-qa-plus">+</span>
          </button>`;
      }

      if (!rows.length && !quickAddHtml) {
        grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:#64748b;font-size:12.5px;padding:12px 4px;">${window.AppItems.length ? 'No matching items' : 'No rate list items yet — type an item name above or use + Custom Item'}</div>`;
        return;
      }

      const tilesHtml = rows.map(it => {
        const totalInCart = round2(
          state.items
            .filter(c => c.itemId === it.id)
            .reduce((sum, c) => sum + (Number(c.qty) || 0), 0)
        );
        return `
          <button type="button" class="pos-pick-tile ${totalInCart > 0 ? 'in-cart' : ''}" data-iid="${esc(it.id)}">
            ${totalInCart > 0 ? `<span class="pos-pick-badge">${totalInCart}</span>` : ''}
            <div class="pos-pick-name">${it.pinned ? '<span style="color:#F59E0B;">★ </span>' : ''}${esc(caps(it.name))}</div>
            <div class="pos-pick-price">₹ ${Number(it.price || 0)}${it.code ? ` · ${esc(caps(it.code))}` : ''}</div>
          </button>`;
      }).join('');

      grid.innerHTML = quickAddHtml + tilesHtml;

      const qaBtn = document.getElementById('pos-quick-add-new-btn');
      if (qaBtn) {
        qaBtn.onclick = () => {
          openQuickNewItemModal(rawQ, state.cat !== 'ALL' ? state.cat : 'DRYCLEAN', (newIt) => {
            state.items.push(newIt);
            state.itemQ = '';
            
            renderItemResults();
            renderCart();
            renderTotals();
          });
        };
      }

      grid.querySelectorAll('.pos-pick-tile').forEach(btn => {
        btn.onclick = () => {
          const it = window.AppItems.find(x => x.id === btn.dataset.iid);
          if (!it) return;
          const defRate = round2(Number(it.price || 0));
          // Only merge into an existing row if it has the same itemId AND the same rate;
          // if the user edited the rate of an earlier Saree/Lehenga, add a fresh separate line!
          const existing = state.items.find(c =>
            c.itemId === it.id &&
            c.rate !== '' &&
            Math.abs(round2(c.rate) - defRate) < 0.01
          );
          if (existing) existing.qty = round2(Number(existing.qty) + 1);
          else state.items.push({ itemId: it.id, name: it.name, category: it.category || '', code: it.code || '', rate: defRate, qty: 1 });
          renderItemResults();
          renderCart();
          renderTotals();
        };
      });
    }

    function renderCart(focusRateIdx = -1) {
      const box = document.getElementById('pos-cart-list');
      const countEl = document.getElementById('pos-cart-count');
      const totalPcs = state.items.reduce((s, i) => s + Number(i.qty || 0), 0);
      if (countEl) countEl.textContent = round2(totalPcs);
      if (!box) return;
      if (!state.items.length) {
        box.innerHTML = '<div style="text-align:center;color:#64748b;font-size:12.5px;padding:10px 4px;">Tap items above to add to this bill</div>';
        return;
      }
      box.innerHTML = state.items.map((it, idx) => `
        <div class="pos-cart-row" data-idx="${idx}">
          <div>
            <div class="pos-cart-name">${esc(caps(it.name))}</div>
            <div class="pos-cart-rate-wrap">
              ₹ <input type="number" class="pos-mini-rate ${(it.rate === '' || it.rate == null) ? 'is-blank' : ''}" min="0" step="any" placeholder="Rate" value="${(it.rate === '' || it.rate == null) ? '' : it.rate}" data-act="rate" />
              <button type="button" class="pos-split-btn" data-act="split" title="Add another line with different rate">+ Diff Rate</button>
            </div>
          </div>
          <div class="pos-qty-ctrl">
            <button type="button" class="pos-qty-btn" data-act="dec">−</button>
            <input type="number" class="pos-qty-inp" min="0.1" step="any" value="${it.qty}" data-act="qty" />
            <button type="button" class="pos-qty-btn" data-act="inc">+</button>
          </div>
          <div class="pos-cart-amt">
            <span class="pos-amt-val">${fmtRs(round2(it.qty * (Number(it.rate) || 0)))}</span>
            <button type="button" class="pos-rm-btn" data-act="rm">Remove</button>
          </div>
        </div>`).join('');

      box.querySelectorAll('.pos-cart-row').forEach(row => {
        const idx = Number(row.dataset.idx);
        const item = state.items[idx];
        row.querySelector('[data-act="dec"]').onclick = () => {
          if (item.qty <= 1) state.items.splice(idx, 1);
          else item.qty = round2(item.qty - 1);
          renderItemResults(); renderCart(); renderTotals();
        };
        row.querySelector('[data-act="inc"]').onclick = () => {
          item.qty = round2(Number(item.qty) + 1);
          renderItemResults(); renderCart(); renderTotals();
        };
        row.querySelector('[data-act="rm"]').onclick = () => {
          state.items.splice(idx, 1);
          renderItemResults(); renderCart(); renderTotals();
        };
        row.querySelector('[data-act="split"]').onclick = () => {
          const newIdx = idx + 1;
          state.items.splice(newIdx, 0, {
            itemId: item.itemId || '',
            name: item.name,
            category: item.category || '',
            code: item.code || '',
            rate: '',
            qty: 1
          });
          renderItemResults();
          renderCart(newIdx);
          renderTotals();
        };
        row.querySelector('[data-act="qty"]').onchange = (e) => {
          const v = Number(e.target.value);
          if (!v || v <= 0) state.items.splice(idx, 1);
          else item.qty = round2(v);
          renderItemResults(); renderCart(); renderTotals();
        };
        row.querySelector('[data-act="rate"]').oninput = (e) => {
          const raw = e.target.value;
          item.rate = raw === '' ? '' : Math.max(0, round2(raw));
          e.target.classList.toggle('is-blank', raw === '');
          const amtSpan = row.querySelector('.pos-amt-val');
          if (amtSpan) amtSpan.textContent = fmtRs(round2(item.qty * (Number(item.rate) || 0)));
          renderTotals();
        };
      });

      if (focusRateIdx >= 0) {
        const targetInp = box.querySelector(`.pos-cart-row[data-idx="${focusRateIdx}"] [data-act="rate"]`);
        if (targetInp) {
          targetInp.focus();
          try { targetInp.select(); } catch {}
        }
      }
    }

    function renderPayExtra() {
      const box = document.getElementById('pos-pay-extra');
      if (!box) return;
      if (state.payTab === 'UNPAID') {
        box.innerHTML = '';
        return;
      }
      box.innerHTML = `
        <div class="pos-row2" style="margin-bottom:0;">
          ${state.payTab === 'PARTIAL'
            ? `<div><label class="pos-field-label">Amount Paid (₹)</label><input type="number" id="pos-paid-inp" class="pos-input" min="0" step="any" value="${state.paidInput || ''}" placeholder="0" /></div>`
            : `<div><label class="pos-field-label">Amount Paid (₹)</label><input type="text" class="pos-input" value="${fmtRs(getTotal())}" disabled style="background:#f1f5f9;" /></div>`}
          <div>
            <label class="pos-field-label">Payment Mode</label>
            <select id="pos-pay-mode" class="pos-input">
              <option value="UPI" ${state.paymentMode === 'UPI' ? 'selected' : ''}>UPI</option>
              <option value="Cash" ${state.paymentMode === 'Cash' ? 'selected' : ''}>Cash</option>
              <option value="Bank" ${state.paymentMode === 'Bank' ? 'selected' : ''}>Bank</option>
            </select>
          </div>
        </div>`;
      const pInp = document.getElementById('pos-paid-inp');
      if (pInp) {
        pInp.oninput = () => { state.paidInput = Math.max(0, round2(pInp.value || 0)); renderTotals(); };
      }
      const mSel = document.getElementById('pos-pay-mode');
      if (mSel) {
        mSel.onchange = () => { state.paymentMode = mSel.value; };
      }
    }

    function renderTotals() {
      const sub = getSubtotal();
      const tot = getTotal();
      const paid = getPaid();
      const thisDue = round2(tot - paid);
      const prevBal = getFormPrevBal();

      document.getElementById('pos-subtotal').textContent = fmtRs(sub);
      document.getElementById('pos-grand').textContent = fmtRs(tot);
      document.getElementById('pos-sticky-tot').textContent = fmtRs(tot);

      const prevWrap = document.getElementById('pos-prev-tot-wrap');
      if (prevWrap) {
        if (Math.abs(prevBal) > 0.01) {
          const netPayable = round2(prevBal + thisDue);
          const color = prevBal > 0.01 ? '#be123c' : '#0e7490';
          prevWrap.innerHTML = `
            <div class="pos-tot-line" style="color:${color};font-weight:600;margin-top:4px;">
              <span>${prevBal > 0.01 ? 'Previous Unpaid' : 'Previous Advance'}</span>
              <span>${prevBal < 0 ? '-' : ''}${fmtRs(prevBal)}</span>
            </div>
            <div class="pos-tot-line" style="color:var(--brand-navy,#062C54);font-weight:700;">
              <span>Total Payable (incl. prev.)</span>
              <span>${netPayable < 0 ? '-' : ''}${fmtRs(netPayable)}</span>
            </div>`;
        } else {
          prevWrap.innerHTML = '';
        }
      }

      if (state.payTab === 'PAID') {
        const disabledPaid = document.querySelector('#pos-pay-extra input[disabled]');
        if (disabledPaid) disabledPaid.value = fmtRs(tot);
      }
    }

    function handleSave(mode) {
      if (!AppDB.requireOnline()) return;
      if (!state.partyId && !state.partyName) {
        showToast('Please select a customer');
        return;
      }
      if (!state.items.length) {
        showToast('Please add at least one item');
        return;
      }
      // 1.a: Block saving if any item row has a blank/invalid rate (e.g. from + Diff Rate)
      const blankRateIdx = state.items.findIndex(it =>
        it.rate === '' || it.rate === null || it.rate === undefined || Number.isNaN(Number(it.rate)) || Number(it.rate) < 0
      );
      if (blankRateIdx >= 0) {
        const blankItem = state.items[blankRateIdx];
        showToast(`Enter rate for "${caps(blankItem.name || 'ITEM')}" (enter 0 if free)`);
        const rateEl = document.querySelector(`.pos-cart-row[data-idx="${blankRateIdx}"] [data-act="rate"]`);
        if (rateEl) {
          rateEl.classList.add('is-blank');
          try { rateEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch {}
          rateEl.focus();
        }
        return;
      }
      const badQtyIdx = state.items.findIndex(it => !(Number(it.qty) > 0));
      if (badQtyIdx >= 0) {
        showToast(`Enter valid quantity for "${caps(state.items[badQtyIdx].name || 'ITEM')}"`);
        return;
      }
      if (!isEdit) suggestedNum = getSuggestedNextToken(state.outlet);
      if (!isEdit && !suggestedNum && !state.tokenNo) {
        showToast(`Enter starting token for ${normalizeOutletKey(state.outlet)} (set once)`);
        const tokInp = document.getElementById('pos-token');
        if (tokInp) tokInp.focus();
        return;
      }

      const subtotal = getSubtotal();
      const discount = Math.max(0, Math.min(subtotal, round2(state.discount || 0)));
      const total = round2(subtotal - discount);
      const paid = getPaid();
      const balance = round2(total - paid);
      const status = deriveStatus(total, paid);
      const paymentMode = paid > 0.01 ? state.paymentMode : 'Unpaid';
      const role = (window.AppUser && window.AppUser.role) || 'Staff';
      const nowMs = Date.now();
      const tokenNo = caps(state.tokenNo || '').trim();
      const outletKey = caps(state.outlet || '').trim();
      const liveParty = window.AppParties.find(p => p.id === state.partyId);

      // Generate Firestore document ref locally (zero network wait)
      const docRef = isEdit
        ? AppDB.collections.txns.doc(txn.id)
        : AppDB.collections.txns.doc();
      const txnId = docRef.id;
      const prevLocalDoc = isEdit ? { ...txn } : null;

      const payload = {
        type: 'SALE',
        tokenNo,
        outlet: outletKey,
        date: state.date || todayLocal(),
        partyId: state.partyId,
        partyName: caps((liveParty && liveParty.name) || state.partyName),
        partyPhone: (liveParty && liveParty.phone) || state.partyPhone || '',
        items: state.items.map(i => ({
          itemId: i.itemId || '',
          name: caps(i.name),
          category: caps(i.category || ''),
          code: caps(i.code || ''),
          qty: round2(i.qty),
          rate: round2(i.rate),
          amount: round2(i.qty * i.rate)
        })),
        subtotal,
        discount,
        total,
        paid,
        balance,
        paymentMode,
        status,
        note: caps(state.note.trim()),
        expireAt: safeExpireAt(total, paid, status),
        updatedBy: role,
        updatedAt: AppDB.serverTimestamp()
      };

      const localDoc = isEdit
        ? { ...txn, ...payload, id: txnId, updatedAt: makeLocalTs(nowMs) }
        : {
            ...payload,
            id: txnId,
            timeStr: nowTimeStr(),
            serviceStatus: 'PROCESSING',
            source: 'POS',
            createdBy: role,
            localCreatedMs: nowMs,
            createdAt: makeLocalTs(nowMs),
            updatedAt: makeLocalTs(nowMs)
          };

      if (!isEdit) {
        payload.timeStr = localDoc.timeStr;
        payload.serviceStatus = 'PROCESSING';
        payload.source = 'POS';
        payload.createdBy = role;
        payload.localCreatedMs = nowMs;
        payload.createdAt = AppDB.serverTimestamp();
      }

      // Bump local counter immediately so Save & New increments token instantaneously
      const parsedTok = parseTokenNum(tokenNo);
      if (parsedTok && (!isEdit || state.tokenManuallyEdited)) {
        bumpLocalCounter(outletKey, parsedTok);
      }

      // Update in-memory list & mark as syncing immediately
      const job = {
        txnId,
        docRef,
        payload,
        localDoc,
        prevLocalDoc,
        isEdit,
        tokenNo,
        outlet: outletKey,
        tokenManuallyEdited: Boolean(state.tokenManuallyEdited),
        state: 'syncing',
        errorMsg: '',
        writeDone: false,
        writeFailed: false
      };
      bgSyncStates.set(txnId, job);
      if (AppDB.txnsSync) AppDB.txnsSync.upsertLocal(localDoc);

      // Close / reset screen immediately (instant UX!)
      formSaved = true;
      showToast(isEdit ? (tokenNo ? `${tokenNo} updated` : 'Updated') : (tokenNo ? `${tokenNo} saved` : 'Saved'));
      if (mode === 'new') {
        cleanupLeaveGuard(false);
        activeTxnId = null;
        openPosForm(null);
      } else {
        cleanupLeaveGuard(true);
        goHomeTxnTab();
      }

      // Push Firestore write, duplicate check & counter sync AFTER frame paints
      setTimeout(() => executeBgWriteJob(job, false), 0);

      if (!isEdit && window.AppTagPrinter && AppTagPrinter.getConfig().promptAfterSaveDc && AppTagPrinter.canPrint()) {
        if (getDryCleanQtyForTxn(localDoc) > 0) {
          setTimeout(() => AppTagPrinter.openBillPrintModal(localDoc), 180);
        }
      }
    }

        let formSaved = false;
    function getFormSnapshot() {
      return JSON.stringify({
        partyId: state.partyId || '',
        partyName: caps(state.partyName || '').trim(),
        tokenNo: caps(state.tokenNo || '').trim(),
        outlet: caps(state.outlet || '').trim(),
        date: state.date || '',
        discount: round2(state.discount || 0),
        payTab: state.payTab || 'UNPAID',
        paidInput: round2(state.paidInput || 0),
        paymentMode: state.paymentMode || 'UPI',
        note: caps(state.note || '').trim(),
        items: state.items.map(i => ({
          itemId: i.itemId || '',
          name: caps(i.name || '').trim(),
          rate: i.rate === '' ? '' : round2(i.rate),
          qty: round2(i.qty || 0)
        }))
      });
    }
    const initialSnapshot = getFormSnapshot();

    function isPosFormMounted() {
      const formEl = document.getElementById('pos-form');
      const modEl = document.getElementById('module-screen');
      return Boolean(formEl && modEl && !modEl.classList.contains('hidden'));
    }

    function hasUnsavedChanges() {
      if (formSaved || !isPosFormMounted()) return false;
      return getFormSnapshot() !== initialSnapshot;
    }

    function leavePosFormNow() {
      cleanupLeaveGuard(true);
      if (isEdit && activeTxnId === txn.id) openTxnDetail(txn.id);
      else goHomeTxnTab();
    }

    function showUnsavedLeaveError(onDiscard) {
      if (document.getElementById('pos-unsaved-bg')) return;
      showToast('Unsaved sale — save before leaving!');
      const bg = document.createElement('div');
      bg.id = 'pos-unsaved-bg';
      bg.className = 'pos-modal-bg';
      bg.style.zIndex = '10070';
      bg.innerHTML = `
        <div class="pos-modal pos-unsaved-modal">
          <div class="pos-unsaved-ico">!</div>
          <h4 class="pos-unsaved-title" style="justify-content:center;">Unsaved Sale!</h4>
          <p class="pos-unsaved-msg">You have unsaved changes in this ${isEdit ? 'bill' : 'sale'}. If you leave now, your changes will be lost.</p>
          <div class="mod-actions" style="margin-top:0;">
            <button type="button" class="btn-danger" id="pos-un-leave">Leave Anyway</button>
            <button type="button" class="btn-primary" id="pos-un-stay">Stay &amp; Save</button>
          </div>
        </div>
      `;
      document.body.appendChild(bg);
      const close = () => bg.remove();
      bg.querySelector('#pos-un-stay').onclick = close;
      bg.querySelector('#pos-un-leave').onclick = () => {
        close();
        if (onDiscard) onDiscard();
      };
    }

    const onBeforeUnload = (e) => {
      if (!hasUnsavedChanges()) return;
      e.preventDefault();
      e.returnValue = '';
    };

    const onPopState = () => {
      if (!isPosFormMounted()) {
        cleanupLeaveGuard(false);
        return;
      }
      if (hasUnsavedChanges()) {
        try { history.pushState({ posGuard: true }, ''); } catch {}
        showUnsavedLeaveError(() => leavePosFormNow());
      } else {
        cleanupLeaveGuard(false);
        if (isEdit && activeTxnId === txn.id) openTxnDetail(txn.id);
        else goHomeTxnTab();
      }
    };

    function cleanupLeaveGuard(popHistoryState) {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('popstate', onPopState);
      if (activePosLeaveCleanup === cleanupLeaveGuard) activePosLeaveCleanup = null;
      if (popHistoryState && history.state && history.state.posGuard) {
        try { history.back(); } catch {}
      }
    }
    activePosLeaveCleanup = cleanupLeaveGuard;

    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('popstate', onPopState);
    if (!(history.state && history.state.posGuard)) {
      try { history.pushState({ posGuard: true }, ''); } catch {}
    }

    document.getElementById('pos-back-btn').onclick = () => {
      if (hasUnsavedChanges()) {
        showUnsavedLeaveError(() => leavePosFormNow());
      } else {
        leavePosFormNow();
      }
    };

    const hdrShareBtn = document.getElementById('pos-hdr-share-btn');
    if (hdrShareBtn) {
      hdrShareBtn.onclick = () => {
        if ((!state.partyId && !state.partyName) || !state.items.length) {
          showToast('Select customer & add at least 1 item to share');
          return;
        }
        const liveParty = window.AppParties.find(p => p.id === state.partyId);
        const phone = (liveParty && liveParty.phone) || state.partyPhone || '';
        const subtotal = getSubtotal();
        const discount = Math.max(0, Math.min(subtotal, round2(state.discount || 0)));
        const total = round2(subtotal - discount);
        const paid = getPaid();
        const draftTxn = {
          id: isEdit ? txn.id : '__draft__',
          type: 'SALE',
          tokenNo: caps(state.tokenNo || ''),
          outlet: caps(state.outlet || ''),
          date: state.date || todayLocal(),
          partyId: state.partyId,
          partyName: (liveParty && liveParty.name) || state.partyName,
          items: state.items.map(i => ({ ...i, amount: round2(i.qty * i.rate) })),
          subtotal,
          discount,
          total,
          paid,
          balance: round2(total - paid),
          status: deriveStatus(total, paid)
        };
        if (isEdit) draftTxn.timeStr = txn.timeStr || getTxnTimeStr(txn);
        else draftTxn.timeStr = nowTimeStr();
        openPhotoBillModal(draftTxn, phone, !isEdit);
      };
    }

    document.getElementById('pos-date').onchange = (e) => { state.date = e.target.value || todayLocal(); };
    document.getElementById('pos-token').oninput = (e) => {
      state.tokenNo = caps(e.target.value.trim());
      const baseline = isEdit ? initialToken : (suggestedNum ? String(suggestedNum) : '');
      state.tokenManuallyEdited = (state.tokenNo !== baseline);
    };
    document.getElementById('pos-note').oninput = (e) => { state.note = caps(e.target.value); };
    document.getElementById('pos-disc').oninput = (e) => { state.discount = Math.max(0, round2(e.target.value || 0)); renderTotals(); };
    function openItemSearchOverlay() {
      let fsQuery = '';
      let fsCat = 'ALL';

      const ov = document.createElement('div');
      ov.className = 'pos-fs-search';
      ov.innerHTML = `
        <div class="pos-fs-head">
          <button type="button" class="pos-fs-back" id="fs-back" aria-label="Back">←</button>
          <div class="pos-fs-inp-wrap">
            <input type="search" id="fs-search-inp" class="pos-fs-inp" placeholder="Type item name or code..." autocomplete="off" />
            <button type="button" class="pos-fs-clear" id="fs-clear">✕</button>
          </div>
          <button type="button" class="pos-fs-done" id="fs-done">Done</button>
        </div>
        <div class="pos-fs-cats" id="fs-cats">
          ${categories.map(c => `<button type="button" class="f-chip ${c === 'ALL' ? 'active' : ''}" data-fsc="${esc(c)}">${esc(c)}</button>`).join('')}
        </div>
        <div class="pos-fs-list" id="fs-list"></div>
      `;
      document.body.appendChild(ov);

      const inp = ov.querySelector('#fs-search-inp');
      const clrBtn = ov.querySelector('#fs-clear');
      const doneBtn = ov.querySelector('#fs-done');
      const listEl = ov.querySelector('#fs-list');

      const closeOverlay = () => {
        ov.remove();
        renderItemResults();
        renderCart();
        renderTotals();
      };

      ov.querySelector('#fs-back').onclick = closeOverlay;
      doneBtn.onclick = closeOverlay;

      function updateDoneBtn() {
        const totalPcs = round2(state.items.reduce((s, i) => s + (Number(i.qty) || 0), 0));
        doneBtn.textContent = totalPcs > 0 ? `Done (${totalPcs})` : 'Done';
      }

      function drawFsList() {
        updateDoneBtn();
        const rawQ = fsQuery.trim();
        const q = rawQ.toLowerCase();
        clrBtn.style.display = rawQ ? 'inline-flex' : 'none';

        const filtered = sortPosItems(window.AppItems.filter(it => {
          const catOk = fsCat === 'ALL' || caps(it.category) === fsCat;
          const qOk = !q ||
            (it.name || '').toLowerCase().includes(q) ||
            (it.code || '').toLowerCase().includes(q) ||
            (it.category || '').toLowerCase().includes(q);
          return catOk && qOk;
        }));

        const exactMatch = q && window.AppItems.some(it =>
          (it.name || '').trim().toLowerCase() === q ||
          (it.code || '').trim().toLowerCase() === q
        );

        let html = '';
        if (rawQ && !exactMatch) {
          html += `
            <button type="button" class="pos-quick-add-tile" id="fs-quick-add" style="margin-bottom:10px;">
              <div style="min-width:0;">
                <div class="pos-qa-title">Add "${esc(caps(rawQ))}" as New Item</div>
                <div class="pos-qa-sub">Tap to enter rate &amp; add to bill</div>
              </div>
              <span class="pos-qa-plus">+</span>
            </button>`;
        }

        if (!filtered.length && !html) {
          listEl.innerHTML = `<div style="text-align:center;color:#64748b;font-size:13px;padding:28px 10px;">No matching items found</div>`;
          return;
        }

        html += filtered.map(it => {
          const defRate = round2(Number(it.price || 0));
          const matchingRows = state.items.filter(c => c.itemId === it.id);
          const totalQty = round2(matchingRows.reduce((s, c) => s + (Number(c.qty) || 0), 0));
          const catLabel = caps(it.category || '');
          const cs = getPosCatStyle(catLabel);

          const rightCtrl = totalQty > 0
            ? `<div class="pos-qty-ctrl" data-fs-iid="${esc(it.id)}">
                 <button type="button" class="pos-qty-btn" data-fs-act="dec">−</button>
                 <span style="min-width:30px;text-align:center;font-size:13px;font-weight:700;color:var(--brand-navy,#062C54);">${totalQty}</span>
                 <button type="button" class="pos-qty-btn" data-fs-act="inc">+</button>
               </div>`
            : `<button type="button" class="pos-fs-add-btn" data-fs-add="${esc(it.id)}">+ Add</button>`;

          return `
            <div class="pos-fs-row ${totalQty > 0 ? 'in-cart' : ''}">
              <div class="pos-fs-info">
                <div class="pos-fs-name">
                  ${it.pinned ? '<span style="color:#F59E0B;">★</span>' : ''}
                  <span>${esc(caps(it.name))}</span>
                </div>
                <div class="pos-fs-meta">
                  <span>₹ ${defRate}</span>
                  ${catLabel ? `<span class="pos-fs-cat-tag" style="background:${cs.bg};color:${cs.text};border-color:${cs.border};">${esc(catLabel)}</span>` : ''}
                  ${it.code ? `<span style="font-size:11px;color:#64748b;">${esc(caps(it.code))}</span>` : ''}
                </div>
              </div>
              ${rightCtrl}
            </div>`;
        }).join('');

        listEl.innerHTML = html;

        const qaBtn = listEl.querySelector('#fs-quick-add');
        if (qaBtn) {
          qaBtn.onclick = () => {
            openQuickNewItemModal(rawQ, fsCat !== 'ALL' ? fsCat : getPosDefaultCategory(), (newIt) => {
              state.items.push(newIt);
              fsQuery = '';
              inp.value = '';
              renderCart();
              renderTotals();
              drawFsList();
            });
          };
        }

        listEl.querySelectorAll('[data-fs-add]').forEach(btn => {
          btn.onclick = () => {
            const it = window.AppItems.find(x => x.id === btn.dataset.fsAdd);
            if (!it) return;
            const defRate = round2(Number(it.price || 0));
            const existing = state.items.find(c =>
              c.itemId === it.id && c.rate !== '' && Math.abs(round2(c.rate) - defRate) < 0.01
            );
            if (existing) existing.qty = round2(Number(existing.qty) + 1);
            else state.items.push({ itemId: it.id, name: it.name, category: it.category || '', code: it.code || '', rate: defRate, qty: 1 });
            renderCart();
            renderTotals();
            drawFsList();
          };
        });

        listEl.querySelectorAll('[data-fs-iid]').forEach(ctrl => {
          const iid = ctrl.dataset.fsIid;
          const it = window.AppItems.find(x => x.id === iid);
          if (!it) return;
          const defRate = round2(Number(it.price || 0));

          ctrl.querySelector('[data-fs-act="inc"]').onclick = () => {
            const existing = state.items.find(c =>
              c.itemId === iid && c.rate !== '' && Math.abs(round2(c.rate) - defRate) < 0.01
            );
            if (existing) existing.qty = round2(Number(existing.qty) + 1);
            else state.items.push({ itemId: it.id, name: it.name, category: it.category || '', code: it.code || '', rate: defRate, qty: 1 });
            renderCart();
            renderTotals();
            drawFsList();
          };

          ctrl.querySelector('[data-fs-act="dec"]').onclick = () => {
            let targetIdx = -1;
            for (let i = state.items.length - 1; i >= 0; i--) {
              if (state.items[i].itemId === iid) { targetIdx = i; break; }
            }
            if (targetIdx >= 0) {
              if (state.items[targetIdx].qty <= 1) state.items.splice(targetIdx, 1);
              else state.items[targetIdx].qty = round2(state.items[targetIdx].qty - 1);
              renderCart();
              renderTotals();
              drawFsList();
            }
          };
        });
      }

      inp.addEventListener('input', () => {
        fsQuery = inp.value;
        drawFsList();
      });
      clrBtn.onclick = () => {
        fsQuery = '';
        inp.value = '';
        inp.focus();
        drawFsList();
      };
      ov.querySelector('#fs-cats').onclick = (e) => {
        const chip = e.target.closest('.f-chip');
        if (!chip) return;
        fsCat = chip.dataset.fsc;
        ov.querySelectorAll('#fs-cats .f-chip').forEach(b => b.classList.remove('active'));
        chip.classList.add('active');
        drawFsList();
      };

      drawFsList();
      setTimeout(() => inp.focus(), 60);
    }

    document.getElementById('pos-item-search-btn').onclick = openItemSearchOverlay;
    document.getElementById('pos-cat-bar').onclick = (e) => {
      const chip = e.target.closest('.f-chip');
      if (!chip) return;
      state.cat = chip.dataset.cat;
      document.querySelectorAll('#pos-cat-bar .f-chip').forEach(b => b.classList.remove('active'));
      chip.classList.add('active');
      renderItemResults();
    };
    document.getElementById('pos-new-party-btn').onclick = () => {
      openQuickPartyModal((p) => {
        state.partyId = p.id;
        state.partyName = p.name;
        state.partyPhone = p.phone || '';
        renderPartyBox();
        renderTotals();
      });
    };
    document.getElementById('pos-custom-item-btn').onclick = () => {
      openCustomItemModal((it) => {
        state.items.push(it);
        renderCart();
        renderTotals();
      });
    };
    document.getElementById('pos-pay-tabs').onclick = (e) => {
      const b = e.target.closest('.pos-ptab');
      if (!b) return;
      state.payTab = b.dataset.pt;
      if (state.payTab === 'PAID') state.paidInput = getTotal();
      if (state.payTab === 'UNPAID') state.paidInput = 0;
      document.querySelectorAll('#pos-pay-tabs .pos-ptab').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      renderPayExtra();
      renderTotals();
    };

    document.getElementById('pos-save-btn').onclick = () => handleSave('close');
    document.getElementById('pos-save-new-btn').onclick = () => handleSave('new');

    function renderOutletChips() {
      const box = document.getElementById('pos-outlet-chips');
      if (!box) return;
      const list = window.AppOutlets.getAll();
      if (state.outlet && !list.includes(state.outlet)) list.push(state.outlet);
      box.innerHTML = list.map(o => `
        <button type="button" class="pos-outlet-chip ${o === state.outlet ? 'active' : ''}" data-out="${esc(o)}">${esc(o)}</button>
      `).join('');
      box.querySelectorAll('.pos-outlet-chip').forEach(btn => {
        btn.onclick = () => {
          state.outlet = btn.dataset.out;
          if (!isEdit) {
            suggestedNum = getSuggestedNextToken(state.outlet);
            const tokInp = document.getElementById('pos-token');
            const tokLbl = document.getElementById('pos-token-lbl');
            if (tokLbl) tokLbl.textContent = `Token ${suggestedNum ? '(Auto)' : '(Set)'}`;
            if (tokInp) {
              tokInp.placeholder = suggestedNum ? String(suggestedNum) : '1634';
              if (!state.tokenManuallyEdited) {
                state.tokenNo = suggestedNum ? String(suggestedNum) : '';
                tokInp.value = state.tokenNo;
              }
            }
          }
          renderOutletChips();
        };
      });
    }

    renderOutletChips();
    renderPartyBox();
    renderItemResults();
    renderCart();
    renderPayExtra();
    renderTotals();
  }

  function openCollectModal(txn) {
    const total = round2(txn.total || 0);
    const prevPaid = round2(txn.paid || 0);
    const bal = round2(total - prevPaid);
    if (bal <= 0.01) return;

    const bg = document.createElement('div');
    bg.className = 'pos-modal-bg';
    bg.innerHTML = `
      <form class="pos-modal" id="cb-form">
        <h4>Collect Balance <button type="button" id="cb-x" style="border:none;background:none;font-size:18px;cursor:pointer;color:#64748b;">✕</button></h4>
        <div style="font-size:12.5px;color:#475569;margin-bottom:10px;">${esc(txn.partyName)}${txn.tokenNo ? ` • ${esc(txn.tokenNo)}` : ''} (Due: ${fmtRs(bal)})</div>
        <div class="field"><label>Amount Collected (₹) *</label><input type="number" id="cb-amt" class="pos-input" min="0.01" step="any" value="${bal}" required /></div>
        <div class="field">
          <label>Payment Mode</label>
          <select id="cb-mode" class="pos-input">
            <option value="UPI">UPI</option>
            <option value="Cash">Cash</option>
            <option value="Bank">Bank</option>
          </select>
        </div>
        <div class="mod-actions">
          <button type="button" class="btn-danger" id="cb-cancel" style="border-color:#cbd5e1;color:#475569;">Cancel</button>
          <button type="submit" class="btn-primary" id="cb-save">Save Collection</button>
        </div>
      </form>
    `;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.querySelector('#cb-x').onclick = close;
    bg.querySelector('#cb-cancel').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

    bg.querySelector('#cb-form').onsubmit = async (e) => {
      e.preventDefault();
      if (!AppDB.requireOnline()) return;
      const amt = round2(bg.querySelector('#cb-amt').value);
      const mode = bg.querySelector('#cb-mode').value;
      if (!amt || amt <= 0) return;

      const btn = bg.querySelector('#cb-save');
      btn.disabled = true;
      btn.textContent = 'Saving...';

      const newPaid = round2(prevPaid + amt);
      const newBal = round2(total - newPaid);
      const newStatus = deriveStatus(total, newPaid);
      try {
        const patch = {
          paid: newPaid,
          balance: newBal,
          status: newStatus,
          paymentMode: mode,
          expireAt: safeExpireAt(total, newPaid, newStatus),
          updatedBy: (window.AppUser && window.AppUser.role) || 'Staff',
          updatedAt: AppDB.serverTimestamp()
        };
        await AppDB.collections.txns.doc(txn.id).update(patch);
        const updatedColl = { ...txn, ...patch, updatedAt: makeLocalTs(Date.now()) };
        if (AppDB.txnsSync) AppDB.txnsSync.upsertLocal(updatedColl);
        if (window.AppCustomerDB) window.AppCustomerDB.syncOrder(updatedColl);
        close();
        showToast(`Collected ${fmtRs(amt)}`);
      } catch {
        btn.disabled = false;
        btn.textContent = 'Save Collection';
        showToast('Failed to update');
      }
    };
  }

  function openTxnDetail(txnId) {
    const txn = window.AppTxns.find(t => t.id === txnId) || failedBillDocs.get(txnId);
    if (!txn) { activeTxnId = null; AppActions.closeScreen(); return; }
    activeTxnId = txnId;

    const isPay = txn.type === 'PAYMENT';
    const isArchived = Boolean(!isPay && txn.archived);
    const allowEdit = !isPay && !isArchived && canEditTxn(txn);
    const allowDel = can('deleteTxn');
    const allowWa = !isPay && !isArchived && can('sendMessages');
    const allowPrint = !isPay && can('printTags') && Boolean(window.AppTagPrinter);
    const dcTagQty = !isPay ? getDryCleanQtyForTxn(txn) : 0;
    const allowShopEdit = can('viewHeaderSettings');
    const ymd = toYmd(txn.date || txn.createdAt);
    const b = window.AppBranding;
    const logoSrc = safeLogoSrc(b.logo);

    if (isPay) {
      AppActions.openScreen(`
        <div class="mod-header">
          <button class="mod-back" id="td-back-btn">←</button>
          <div class="mod-title">Payment Entry</div>
        </div>
        <div class="mod-body">
          <div class="pos-rcpt">
            <div class="pos-rcpt-head">
              ${logoSrc ? `<img class="pos-rcpt-logo" src="${logoSrc}" alt="Logo" />` : ''}
              <h3>${esc(b.shopName || 'Professional Laundrywala')}</h3>
              ${b.address || b.phone ? `<div class="pos-rcpt-shopmeta">${b.address ? esc(b.address) : ''}${b.address && b.phone ? '<br>' : ''}${b.phone ? 'Ph: ' + esc(b.phone) : ''}</div>` : ''}
              <div style="font-size:12px;color:#64748b;margin-top:5px;">Payment Received • ${fmtDate(ymd)}</div>
            </div>
            <div class="pos-tot-line"><span>Customer</span><strong>${esc(caps(txn.partyName || 'CUSTOMER'))}</strong></div>
            <div class="pos-tot-line"><span>Amount</span><strong style="color:#047857;">${fmtRs(txn.amount || 0)}</strong></div>
            <div class="pos-tot-line"><span>Mode</span><strong>${esc(caps(txn.paymentMode || 'CASH'))}</strong></div>
            ${Array.isArray(txn.linkedBills) && txn.linkedBills.length ? `<div class="pos-tot-line" style="align-items:flex-start;"><span>Linked Bills</span><strong style="text-align:right;">${txn.linkedBills.map(lb => `${esc(caps(lb.tokenNo || 'BILL'))} (${fmtRs(lb.applied)})`).join('<br>')}</strong></div>` : ''}
            ${getUnlinkedPayAmt(txn) > 0.01 && Array.isArray(txn.linkedBills) && txn.linkedBills.length ? `<div class="pos-tot-line"><span>Advance / Unlinked</span><span>${fmtRs(getUnlinkedPayAmt(txn))}</span></div>` : ''}
            ${txn.note ? `<div class="pos-tot-line"><span>Note</span><span>${esc(caps(txn.note))}</span></div>` : ''}
            ${txn.createdBy ? `<div class="pos-tot-line"><span>Recorded By</span><span>${esc(txn.createdBy)}</span></div>` : ''}
          </div>
          <div class="pos-det-actions">
            ${txn.partyId ? `<button type="button" class="pos-det-btn is-primary" id="td-party-btn" style="grid-column:${allowDel ? 'span 1' : '1/-1'};">Open Party</button>` : ''}
            ${allowDel ? `<button type="button" class="pos-det-btn is-danger-mono" id="td-del-btn">Delete</button>` : ''}
          </div>
        </div>
      `);
      document.getElementById('td-back-btn').onclick = () => { activeTxnId = null; AppActions.closeScreen(); };
      const pBtn = document.getElementById('td-party-btn');
      if (pBtn) pBtn.onclick = () => { activeTxnId = null; AppActions.trigger('open-party', { id: txn.partyId }); };
      const dBtn = document.getElementById('td-del-btn');
      if (dBtn) {
        dBtn.onclick = async () => {
          if (typeof window.deletePaymentEntry === 'function') {
            const ok = await window.deletePaymentEntry(txn.id);
            if (ok) { activeTxnId = null; AppActions.closeScreen(); }
          } else {
            if (!AppDB.requireOnline()) return;
            if (!confirm('Delete this payment entry?')) return;
            await AppDB.collections.txns.doc(txn.id).delete();
            activeTxnId = null;
            AppActions.closeScreen();
            showToast('Payment deleted');
          }
        };
      }
      return;
    }

    const total = round2(txn.total || 0);
    const paid = round2(txn.paid || 0);
    const bal = round2(total - paid);
    const status = txn.status || deriveStatus(total, paid);
    const liveParty = window.AppParties.find(p => p.id === txn.partyId);
    const phone = (liveParty && liveParty.phone) || txn.partyPhone || '';
    const addr = (liveParty && liveParty.address) || '';
    const { prevBal, overallBal, unpaidTokens } = getPrevBalanceInfo(txn, false);
    const combined = round2(prevBal + bal);
    const tokHint = unpaidTokens.length ? ` (${unpaidTokens.join(', ')})` : '';

    AppActions.openScreen(`
      <div class="mod-header">
        <button class="mod-back" id="td-back-btn">←</button>
        <div class="mod-title">${txn.tokenNo ? esc(txn.tokenNo) : 'Receipt'}</div>
      </div>
      <div class="mod-body" style="padding-bottom:36px;">
        ${(() => {
          const sj = bgSyncStates.get(txn.id);
          if (!sj) return '';
          if (sj.state === 'syncing') return `<div class="pos-sync-banner syncing"><span>Syncing to cloud in background…</span></div>`;
          if (sj.state === 'error' || sj.state === 'timeout') return `<div class="pos-sync-banner err" id="td-sync-issue-banner"><span>⚠ ${sj.state === 'timeout' ? 'Slow save — tap to check / retry' : 'Sync failed — tap to retry'}</span><span>Fix ›</span></div>`;
          return `<div class="pos-sync-banner warn" id="td-sync-issue-banner"><span>⚠ Token issue — tap to review</span><span>Fix ›</span></div>`;
        })()}
        <div class="pos-rcpt">
          <div class="pos-rcpt-head">
            ${logoSrc ? `<img class="pos-rcpt-logo" src="${logoSrc}" alt="Logo" />` : ''}
            <h3>${esc(b.shopName || DEFAULT_SHOP_NAME)}</h3>
            <div class="pos-rcpt-shopmeta">
              ${b.address ? esc(b.address) + '<br>' : ''}
              ${b.phone ? 'Phone no.: ' + esc(b.phone) : ''}${b.phone && b.email ? '<br>' : ''}
              ${b.email ? 'Email: ' + esc(b.email) : ''}
            </div>
            ${allowShopEdit ? `<button type="button" class="pos-shop-edit-link" id="td-shop-edit">Edit Bill Info / QR / Sign</button>` : ''}
            <div style="margin-top:7px;font-size:13px;font-weight:700;color:#00A8C6;letter-spacing:0.03em;">Service Bill</div>
            <div style="margin-top:4px;">
              ${(txn.tokenNo || txn.outlet) ? `<span class="pos-rcpt-tok">${esc(formatTokenWithOutlet(txn.tokenNo, txn.outlet))}</span>` : ''}
            </div>
            <div style="font-size:12px;color:#64748b;margin-top:5px;">
              ${fmtDateDDMMYYYY(ymd)}${getTxnTimeStr(txn) ? ' • ' + esc(getTxnTimeStr(txn)) : ''} &nbsp;<span class="txn-badge ${status}">${status === 'PAID' ? 'PAID' : (status === 'UNPAID' ? 'UNPAID' : 'PARTIALLY')}</span> &nbsp;<span class="txn-svc-badge ${['DRYCLEANING','IRONING','READY','OUT_FOR_DELIVERY'].includes(caps(txn.serviceStatus || '')) ? caps(txn.serviceStatus) : 'PROCESSING'}">${caps(txn.serviceStatus || '') === 'OUT_FOR_DELIVERY' ? '🛵 OUT FOR DELIVERY' : (caps(txn.serviceStatus || '') === 'READY' ? '✓ READY' : (caps(txn.serviceStatus || '') === 'IRONING' ? '💨 IRONING' : (caps(txn.serviceStatus || '') === 'DRYCLEANING' ? '🫧 DRYCLEANING' : '⏳ PROCESSING')))}</span>
            </div>
          </div>

          <div style="margin-bottom:8px;">
            <strong style="font-size:14.5px;color:var(--brand-navy,#062C54);">${esc(caps(txn.partyName || 'CUSTOMER'))}</strong>
            ${phone || addr ? `<div style="font-size:11.5px;color:#64748b;">${esc([phone, addr ? caps(addr) : ''].filter(Boolean).join(' • '))}</div>` : ''}
          </div>

          <table class="pos-rcpt-table">
            <thead>
              <tr><th>Item</th><th class="pos-num">Qty × Rate</th><th class="pos-num">Amt</th></tr>
            </thead>
            <tbody>
              ${Array.isArray(txn.items) && txn.items.length
                ? txn.items.map(i => `
                  <tr>
                    <td>${esc(caps(i.name))}</td>
                    <td class="pos-num">${round2(i.qty)} × ₹${round2(i.rate)}</td>
                    <td class="pos-num">${fmtRs(round2(i.amount != null ? i.amount : i.qty * i.rate))}</td>
                  </tr>`).join('')
                : `<tr><td colspan="3" style="text-align:center;color:#64748b;padding:12px 6px;">${isArchived ? 'Archived summary — item details were cleared during cleanup.' : 'No line items'}</td></tr>`}
            </tbody>
          </table>

          ${round2(txn.discount || 0) > 0 ? `<div class="pos-tot-line"><span>Subtotal</span><span>${fmtRs(txn.subtotal || total)}</span></div><div class="pos-tot-line"><span>Discount</span><span>- ${fmtRs(txn.discount)}</span></div>` : ''}
          <div class="pos-tot-line grand"><span>Bill Total</span><span>${fmtRs(total)}</span></div>
          <div class="pos-tot-line"><span>Paid (${esc(txn.paymentMode || 'Unpaid')})</span><strong style="color:#047857;">${fmtRs(paid)}</strong></div>
          ${bal > 0.01 ? `<div class="pos-tot-line"><span>Current Bill Due</span><strong style="color:#be123c;">${fmtRs(bal)}</strong></div>` : ''}

          ${Math.abs(prevBal) > 0.01 ? `
            <div class="pos-rcpt-prevbox ${prevBal < 0 ? 'adv' : ''}">
              <div class="pos-tot-line" style="color:${prevBal > 0.01 ? '#be123c' : '#0e7490'};font-weight:600;">
                <span>${prevBal > 0.01 ? `Previous Balance${esc(tokHint)}` : 'Previous Advance'}</span>
                <span>${prevBal < 0 ? '-' : ''}${fmtRs(prevBal)}</span>
              </div>
              <div class="pos-tot-line" style="color:var(--brand-navy,#062C54);font-weight:700;font-size:14px;">
                <span>Current Balance</span>
                <span>${combined < 0 ? '-' : ''}${fmtRs(combined)}</span>
              </div>
            </div>` : ''}

          ${Math.abs(overallBal - combined) > 0.01 ? `
            <div class="pos-tot-line" style="margin-top:8px;font-size:11.5px;color:#475569;">
              <span>Overall Pending (all bills)</span>
              <strong style="color:${overallBal > 0.01 ? '#be123c' : '#047857'};">${overallBal < 0 ? '-' : ''}${fmtRs(overallBal)}</strong>
            </div>` : ''}

          ${isArchived ? `<div class="pos-arch-banner">Archived Paid Bill — only total, customer name &amp; date retained.</div>` : ''}
          <div style="font-size:11px;color:#475569;margin-top:8px;padding-top:8px;border-top:1px dashed #cbd5e1;"><strong>In Words:</strong> ${esc(numberToWordsIN(total))}</div>
          ${txn.note ? `<div style="font-size:11.5px;color:#475569;margin-top:5px;"><strong>Note:</strong> ${esc(caps(txn.note))}</div>` : ''}
          ${txn.createdBy ? `<div style="font-size:10.5px;color:#94a3b8;margin-top:6px;">Added by ${esc(txn.createdBy)}${txn.updatedBy ? ` • Updated by ${esc(txn.updatedBy)}` : ''}</div>` : ''}
        </div>

        <div class="pos-det-actions">
          ${bal > 0.01 ? `<button type="button" class="pos-det-btn span2 is-primary" id="td-collect-btn"><svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg><span>Collect Balance (${fmtRs(bal)})</span></button>` : ''}
          ${allowWa ? `<button type="button" class="pos-det-btn span2" id="td-wa-btn"><svg viewBox="0 0 24 24"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg><span>${shouldUseBillPdf(txn) ? 'Share Bill PDF on WhatsApp' : 'Share Bill on WhatsApp'}</span></button>` : ''}
          ${allowEdit ? `<button type="button" class="pos-det-btn ${caps(txn.serviceStatus || '') === 'READY' || caps(txn.serviceStatus || '') === 'OUT_FOR_DELIVERY' ? 'is-ready-active' : ''}" id="td-ready-btn"><svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg><span>${caps(txn.serviceStatus || '') === 'OUT_FOR_DELIVERY' ? 'Out for Delivery' : (caps(txn.serviceStatus || '') === 'READY' ? 'Ready' : (caps(txn.serviceStatus || '') === 'IRONING' ? 'Ironing' : (caps(txn.serviceStatus || '') === 'DRYCLEANING' ? 'Drycleaning' : 'Mark Ready')))}</span></button>` : ''}
          ${allowWa ? `<button type="button" class="pos-det-btn txn-wa-only" id="td-ready-wa-btn"><svg viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg><span>Ready Msg</span></button>` : ''}
          ${allowPrint ? `<button type="button" class="pos-det-btn span2 is-subtle" id="td-print-tags-btn"><svg viewBox="0 0 24 24"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg><span>Print Dryclean Tags${dcTagQty > 0 ? ` (${dcTagQty})` : ''}</span></button>` : ''}
          ${allowEdit ? `<button type="button" class="pos-det-btn" id="td-edit-btn"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg><span>Edit</span></button>` : ''}
          ${allowDel ? `<button type="button" class="pos-det-btn is-danger-mono" id="td-del-btn"><svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg><span>Delete</span></button>` : ''}
        </div>
      </div>
    `);

    document.getElementById('td-back-btn').onclick = () => { activeTxnId = null; AppActions.closeScreen(); };
    const sbBtn = document.getElementById('td-sync-issue-banner');
    if (sbBtn) sbBtn.onclick = () => openSyncIssueModal(txn.id);
    const sBtn = document.getElementById('td-shop-edit');
    if (sBtn) sBtn.onclick = openShopInfoModal;
    const rBtn = document.getElementById('td-ready-btn');
    if (rBtn) rBtn.onclick = () => toggleTxnReady(txn.id);
    const rwBtn = document.getElementById('td-ready-wa-btn');
    if (rwBtn) rwBtn.onclick = () => sendReadyWhatsApp(txn.id);
    const cBtn = document.getElementById('td-collect-btn');
    if (cBtn) cBtn.onclick = () => openCollectModal(txn);
    const eBtn = document.getElementById('td-edit-btn');
    if (eBtn) eBtn.onclick = () => openPosForm(txn);
    const dBtn = document.getElementById('td-del-btn');
    if (dBtn) {
      dBtn.onclick = async () => {
        if (!AppDB.requireOnline()) return;
        const label = txn.tokenNo ? String(txn.tokenNo) : 'this entry';
        if (!confirm(`Delete ${label} for "${txn.partyName}"?`)) return;
        await AppDB.collections.txns.doc(txn.id).delete();
        if (AppDB.txnsSync) AppDB.txnsSync.removeLocal(txn.id);
        if (window.AppCustomerDB) window.AppCustomerDB.deleteOrder(txn.id);
        await removeTxnsFromDcLots([txn.id]);
        activeTxnId = null;
        AppActions.closeScreen();
        showToast('Deleted');
      };
    }
    const ptBtn = document.getElementById('td-print-tags-btn');
    if (ptBtn && window.AppTagPrinter) {
      ptBtn.onclick = () => window.AppTagPrinter.openBillPrintModal(txn);
    }
    const wBtn = document.getElementById('td-wa-btn');
    if (wBtn) {
      wBtn.onclick = () => openPhotoBillModal(txn, phone, false);
    }
  }

  // =========================================================
  // DRYCLEAN PARTNER TRACKING (DC LOTS) — Owner & Staff
  // Reddish if even 1 item is NOT received • Green when ALL items received
  // =========================================================
  const DC_PARTNERS_CACHE = 'avm_dc_partners_v1';
  const DEFAULT_DC_PARTNERS = ['DRYCLEAN PARTNER 1', 'DRYCLEAN PARTNER 2'];
  window.AppDcLots = window.AppDcLots || [];
  let dcPartners = (() => {
    try {
      const arr = JSON.parse(localStorage.getItem(DC_PARTNERS_CACHE) || 'null');
      if (Array.isArray(arr) && arr.length) return arr.map(x => caps(x).trim()).filter(Boolean);
    } catch {}
    return DEFAULT_DC_PARTNERS.slice();
  })();
  let dcListFilter = 'SENT'; // SENT | RECEIVED | ALL
  let dcSearchQuery = '';
  let dcDetailSearchQuery = '';
  let activeDcLotId = null;
  let dcLoadErrorShown = false;

  function dcLotsCol() {
    return AppDB.db.collection('billing_dc_lots');
  }

  function dcErrMsg(err, fallback) {
    if (err && err.code === 'permission-denied') {
      return 'Firestore rules blocked DC Lots — allow billing_dc_lots';
    }
    return fallback;
  }

  function getEntryRecPcs(e) {
    if (!e) return 0;
    const total = Math.max(0, round2(Number(e.pcs || 0)));
    if (typeof e.receivedPcs === 'number' && Number.isFinite(e.receivedPcs)) {
      return Math.max(0, Math.min(total, round2(e.receivedPcs)));
    }
    return e.checkedBack ? total : 0;
  }

  function isEntryFullyReceived(e) {
    if (!e) return false;
    const total = Math.max(0, round2(Number(e.pcs || 0)));
    return total > 0 && getEntryRecPcs(e) >= total - 0.01;
  }

  // Single source of truth: strictly ALL RECEIVED = green, even 1 unreceived cloth = reddish
  function getDcLotStatusInfo(lot) {
    const entries = (lot && Array.isArray(lot.entries)) ? lot.entries : [];
    const total = entries.length;
    const checked = entries.filter(e => isEntryFullyReceived(e)).length;
    const pending = Math.max(0, total - checked);
    const totalPcs = round2(entries.reduce((s, e) => s + Number((e && e.pcs) || 0), 0));
    const recPcs = round2(entries.reduce((s, e) => s + getEntryRecPcs(e), 0));
    const pendingPcs = Math.max(0, round2(totalPcs - recPcs));
    const allReceived = total > 0 && pendingPcs <= 0.01;
    const isPending = !allReceived;

    let label = 'PENDING';
    if (allReceived) {
      label = '✓ RECEIVED';
    } else if (recPcs > 0.01) {
      label = `PARTIAL ${recPcs}/${totalPcs} pcs`;
    } else {
      label = `NOT RECEIVED (${pending})`;
    }
    return { total, checked, pending, totalPcs, recPcs, pendingPcs, allReceived, isPending, label };
  }

  // Automatically updates bill serviceStatus when sent in a DC Lot (DRYCLEANING)
  // or received back from a DC Lot (IRONING), and syncs live to ProCustomer PWA.
  function syncDcLotBillsStatus(entries, mode, excludeLotId = '') {
    if (!Array.isArray(entries) || !entries.length) return;
    const role = (window.AppUser && window.AppUser.role) || 'Staff';
    const byTxn = new Map();
    entries.forEach(e => {
      if (!e || !e.txnId) return;
      const tid = String(e.txnId);
      const recDone = isEntryFullyReceived(e);
      if (!byTxn.has(tid)) byTxn.set(tid, { allRec: recDone });
      else byTxn.get(tid).allRec = byTxn.get(tid).allRec && recDone;
    });

    const hasOtherPendingLot = (tid) => {
      return (window.AppDcLots || []).some(l => {
        if (!l || (excludeLotId && l.id === excludeLotId) || !Array.isArray(l.entries)) return false;
        return l.entries.some(en => en && String(en.txnId || '') === tid && !isEntryFullyReceived(en));
      });
    };

    const batch = AppDB.db.batch();
    let writeCount = 0;

    byTxn.forEach((st, tid) => {
      const txn = window.AppTxns.find(t => String(t.id) === tid);
      if (!txn || txn.type === 'PAYMENT') return;
      const curSvc = caps(txn.serviceStatus || 'PROCESSING');
      let nextSvc = '';

      if (mode === 'deleted') {
        if (curSvc === 'DRYCLEANING' && !hasOtherPendingLot(tid)) nextSvc = 'PROCESSING';
      } else if (st.allRec && !hasOtherPendingLot(tid)) {
        // Clothes received back from drycleaner -> automatically move to IRONING
        if (curSvc === 'DRYCLEANING' || curSvc === 'PROCESSING') nextSvc = 'IRONING';
      } else {
        // Clothes sent / still pending at drycleaner -> automatically mark DRYCLEANING
        if (curSvc !== 'READY' && curSvc !== 'OUT_FOR_DELIVERY' && curSvc !== 'DELIVERED') {
          nextSvc = 'DRYCLEANING';
        }
      }

      if (!nextSvc || nextSvc === curSvc) return;
      const patch = {
        serviceStatus: nextSvc,
        updatedBy: role,
        updatedAt: AppDB.serverTimestamp()
      };
      const localNext = { ...txn, ...patch, updatedAt: makeLocalTs(Date.now()) };
      if (AppDB.txnsSync) AppDB.txnsSync.upsertLocal(localNext);
      else Object.assign(txn, localNext);
      if (window.AppCustomerDB) window.AppCustomerDB.syncOrder(localNext);
      batch.update(AppDB.collections.txns.doc(tid), patch);
      writeCount++;
    });

    if (writeCount > 0) {
      batch.commit().catch(() => {});
      renderTransactions();
    }
  }

  function getBillDcStatusMap() {
    const map = new Map();
    window.AppDcLots.forEach(lot => {
      if (!lot || !Array.isArray(lot.entries)) return;
      const lotInfo = getDcLotStatusInfo(lot);
      lot.entries.forEach(e => {
        if (!e || e.isReturn || !e.txnId) return;
        const key = String(e.txnId);
        const itemDone = Boolean(e.checkedBack) || lotInfo.allReceived;
        const prev = map.get(key);
        if (!prev) {
          map.set(key, {
            lotNo: caps(lot.lotNo || 'DC'),
            allReceived: itemDone,
            lotCount: 1
          });
        } else {
          prev.allReceived = prev.allReceived && itemDone;
          prev.lotCount++;
          if (!itemDone) prev.lotNo = caps(lot.lotNo || prev.lotNo);
        }
      });
    });
    map.forEach(v => {
      v.label = v.allReceived ? `${v.lotNo} ✓` : v.lotNo;
    });
    return map;
  }

  async function saveDcPartners(nextList) {
    const cleaned = Array.from(new Set((nextList || []).map(x => caps(x).trim()).filter(Boolean)));
    if (!cleaned.length) cleaned.push('DRYCLEAN PARTNER 1');
    dcPartners = cleaned;
    try { localStorage.setItem(DC_PARTNERS_CACHE, JSON.stringify(cleaned)); } catch {}
    if (navigator.onLine) {
      await AppDB.collections.meta.doc('dc_partners').set(
        { list: cleaned, updatedAt: AppDB.serverTimestamp() },
        { merge: true }
      );
    }
  }

  function updateDcHomeBadge() {
    const bar = document.getElementById('dc-home-bar');
    const sub = document.getElementById('dc-home-sub');
    const pill = document.getElementById('dc-home-pill');
    const pendingLots = window.AppDcLots.filter(l => getDcLotStatusInfo(l).isPending);
    const pendingPcs = round2(pendingLots.reduce((s, l) => s + getDcLotStatusInfo(l).pendingPcs, 0));
    const allDone = pendingLots.length === 0;

    if (bar) bar.classList.toggle('all-rec', allDone);
    if (sub) {
      sub.textContent = pendingLots.length
        ? `${pendingLots.length} ${pendingLots.length === 1 ? 'lot' : 'lots'} pending • ${pendingPcs} clothes not received`
        : (window.AppDcLots.length ? 'All items received • Tap to view or send' : 'No lots out • Tap to send dryclean');
    }
    if (pill) {
      pill.textContent = pendingLots.length ? `${pendingLots.length} Pending` : (window.AppDcLots.length ? 'All Rec ✓' : 'Open ›');
      pill.classList.toggle('zero', allDone);
    }
  }

  // Relabel Quick Links "Add Txn" button to "DC Lots" cleanly
  function relabelAddTxnButton() {
    document.querySelectorAll('[data-action="add-txn"]').forEach(btn => {
      if (btn.dataset.dcRelabeled === '1') return;
      btn.dataset.dcRelabeled = '1';
      const lbl = btn.querySelector('span, .ql-label, .label, p, small');
      if (lbl && lbl.textContent.toLowerCase().includes('add txn')) {
        lbl.textContent = 'DC Lots';
      } else {
        Array.from(btn.childNodes).forEach(nd => {
          if (nd.nodeType === 3 && nd.textContent.toLowerCase().includes('add txn')) {
            nd.textContent = nd.textContent.replace(/add\s*txn/i, 'DC Lots');
          }
        });
      }
      btn.setAttribute('title', 'Dryclean Lots');
    });
  }

  function isDryCleanItem(it) {
    if (!it) return false;
    const cat = caps(it.category || '');
    const nm = caps(it.name || '');
    if (cat.includes('DRY') || cat.includes('DC')) return true;
    if (nm.includes('DRYCLEAN') || nm.includes('DRY CLEAN') || nm.includes('DRY-CLEAN') || /\bDC\b/.test(nm)) return true;
    return false;
  }

  function getDryCleanQtyForTxn(txn) {
    if (!txn || txn.type === 'PAYMENT' || !Array.isArray(txn.items)) return 0;
    let qty = 0;
    txn.items.forEach(it => {
      if (isDryCleanItem(it)) qty += Number(it.qty || 0);
    });
    return round2(qty);
  }

  // Supports PARTIAL sends: track exact qty already sent across all other lots
  function getSentQtyByTxnMap(excludeLotId) {
    const qtyMap = new Map();
    const lotsMap = new Map();
    window.AppDcLots.forEach(lot => {
      if (!lot || (excludeLotId && lot.id === excludeLotId) || !Array.isArray(lot.entries)) return;
      lot.entries.forEach(e => {
        if (!e || e.isReturn || !e.txnId) return;
        const id = String(e.txnId);
        qtyMap.set(id, round2((qtyMap.get(id) || 0) + Number(e.pcs || 0)));
        if (!lotsMap.has(id)) lotsMap.set(id, []);
        const lno = caps(lot.lotNo || 'DC');
        if (!lotsMap.get(id).includes(lno)) lotsMap.get(id).push(lno);
      });
    });
    return { qtyMap, lotsMap };
  }

  function getUnsentDryCleanBills(refYmd, daysBack = 3, excludeLotId = '') {
    const p = String(refYmd || todayLocal()).split('-').map(Number);
    const endDate = (p.length === 3 && p[0]) ? new Date(p[0], p[1] - 1, p[2]) : new Date();
    const startDate = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate() - (daysBack - 1));
    const fromYmd = dateToYmd(startDate);
    const toYmdStr = dateToYmd(endDate);
    const { qtyMap, lotsMap } = getSentQtyByTxnMap(excludeLotId);

    return window.AppTxns
      .filter(t => {
        if (!t || t.type === 'PAYMENT') return false;
        const ymd = toYmd(t.date || t.createdAt);
        if (ymd < fromYmd || ymd > toYmdStr) return false;
        const dcQty = getDryCleanQtyForTxn(t);
        if (dcQty <= 0) return false;
        const alreadySent = qtyMap.get(String(t.id)) || 0;
        return round2(dcQty - alreadySent) > 0.01;
      })
      .map(t => {
        const dcQty = getDryCleanQtyForTxn(t);
        const alreadySent = round2(qtyMap.get(String(t.id)) || 0);
        const remainingQty = round2(Math.max(0, dcQty - alreadySent));
        return {
          txnId: t.id,
          tokenNo: caps(t.tokenNo || ''),
          outlet: caps(t.outlet || ''),
          partyName: caps(t.partyName || 'CUSTOMER'),
          date: toYmd(t.date || t.createdAt),
          dcQty,
          alreadySent,
          remainingQty,
          prevLots: lotsMap.get(String(t.id)) || []
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date) || (parseTokenNum(b.tokenNo) || 0) - (parseTokenNum(a.tokenNo) || 0));
  }

  async function allocateDcLotNo() {
    const ref = AppDB.collections.meta.doc('counters');
    let localMax = 0;
    window.AppDcLots.forEach(l => {
      const m = String(l.lotNo || '').match(/(\d+)$/);
      if (m) localMax = Math.max(localMax, parseInt(m[1], 10) || 0);
    });
    try {
      const next = await AppDB.db.runTransaction(async (tx) => {
        const doc = await tx.get(ref);
        const dbLast = doc.exists ? (Number(doc.data().lastDcLotNo) || 0) : 0;
        const n = Math.max(dbLast, localMax) + 1;
        tx.set(ref, { lastDcLotNo: n, updatedAt: AppDB.serverTimestamp() }, { merge: true });
        return n;
      });
      return `DC-${next}`;
    } catch {
      return `DC-${localMax + 1}`;
    }
  }

  function openManageDcPartnersModal(onDone) {
    const bg = document.createElement('div');
    bg.className = 'pos-modal-bg';
    bg.innerHTML = `
      <div class="pos-modal">
        <h4>Dryclean Partners <button type="button" id="dcp-x" style="border:none;background:none;font-size:18px;cursor:pointer;color:#64748b;">✕</button></h4>
        <div style="display:flex;gap:7px;margin-bottom:10px;">
          <input type="text" id="dcp-inp" data-caps="1" autocapitalize="characters" class="pos-input" placeholder="E.G. SHREE DRYCLEANERS" style="flex:1;" />
          <button type="button" class="pos-link-btn" id="dcp-add" style="background:#FF5714;color:#fff;white-space:nowrap;">+ Add</button>
        </div>
        <div id="dcp-list"></div>
      </div>
    `;
    document.body.appendChild(bg);
    window.bindAutoCaps(bg);
    const close = () => { bg.remove(); if (onDone) onDone(); };
    bg.querySelector('#dcp-x').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

    function draw() {
      const el = bg.querySelector('#dcp-list');
      el.innerHTML = dcPartners.map((p, idx) => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 8px;border-bottom:1px solid #EEF4F6;">
          <strong style="font-size:13px;color:var(--brand-navy,#062C54);">${esc(p)}</strong>
          <div style="display:flex;gap:5px;">
            <button type="button" class="pos-link-btn" data-pe="${idx}">Edit</button>
            <button type="button" class="pos-link-btn" style="background:#FEF2F2;color:#DC2626;" data-pd="${idx}">✕</button>
          </div>
        </div>`).join('');

      el.querySelectorAll('[data-pe]').forEach(b => {
        b.onclick = async () => {
          const i = Number(b.dataset.pe);
          const raw = prompt('Rename Dryclean Partner:', dcPartners[i]);
          if (!raw) return;
          const nm = caps(raw.trim());
          if (!nm) return;
          const next = dcPartners.slice();
          next[i] = nm;
          try {
            await saveDcPartners(next);
            showToast('Partner renamed');
            draw();
          } catch (err) {
            showToast(dcErrMsg(err, 'Failed to rename partner'));
          }
        };
      });
      el.querySelectorAll('[data-pd]').forEach(b => {
        b.onclick = async () => {
          if (dcPartners.length <= 1) { showToast('At least 1 partner required'); return; }
          const i = Number(b.dataset.pd);
          if (!confirm(`Remove "${dcPartners[i]}"?`)) return;
          const next = dcPartners.filter((_, idx) => idx !== i);
          try {
            await saveDcPartners(next);
            showToast('Partner removed');
            draw();
          } catch (err) {
            showToast(dcErrMsg(err, 'Failed to remove partner'));
          }
        };
      });
    }

    bg.querySelector('#dcp-add').onclick = async () => {
      const inp = bg.querySelector('#dcp-inp');
      const nm = caps(inp.value.trim());
      if (!nm) return;
      if (dcPartners.includes(nm)) { showToast('Partner already exists'); return; }
      try {
        await saveDcPartners([...dcPartners, nm]);
        inp.value = '';
        showToast(`Added ${nm}`);
        draw();
      } catch (err) {
        showToast(dcErrMsg(err, 'Failed to add partner'));
      }
    };
    draw();
  }

  function openNewDcLotForm() {
    openDcLotForm(null);
  }

  function openDcLotForm(existingLot = null) {
    const isEdit = Boolean(existingLot);
    const existEntries = (isEdit && Array.isArray(existingLot.entries)) ? existingLot.entries : [];
    const existNormal = existEntries.filter(e => e && !e.isReturn);
    const existReturns = existEntries.filter(e => e && e.isReturn).map(r => ({
      tokenNo: caps(r.tokenNo || ''),
      outlet: caps(r.outlet || ''),
      txnId: r.txnId || '',
      partyName: caps(r.partyName || 'RE-WASH / RETURN'),
      pcs: round2(r.pcs || 1),
      receivedPcs: getEntryRecPcs(r),
      checkedBack: isEntryFullyReceived(r)
    }));

    const initSelectedMap = {};
    const recPcsKeep = {};
    existNormal.forEach(e => {
      if (!e.txnId) return;
      const tid = String(e.txnId);
      initSelectedMap[tid] = { checked: true, pcs: round2(e.pcs || 1) };
      recPcsKeep[tid] = getEntryRecPcs(e);
    });

    const fState = {
      partner: isEdit ? caps(existingLot.partnerName || dcPartners[0] || 'DRYCLEAN PARTNER 1') : (dcPartners[0] || 'DRYCLEAN PARTNER 1'),
      date: isEdit ? toYmd(existingLot.date || existingLot.createdAt) : todayLocal(),
      daysBack: 1,
      selectedMap: initSelectedMap,
      returns: existReturns,
      note: isEdit ? caps(existingLot.note || '') : ''
    };

    AppActions.openScreen(`
      <div class="mod-header">
        <button class="mod-back" id="dcf-back">←</button>
        <div class="mod-title">${isEdit ? `EDIT ${esc(caps(existingLot.lotNo || 'DC LOT'))}` : 'SEND TO DRYCLEANER'}</div>
      </div>
      <div class="pos-form-body" id="dc-form-body">
        <div class="dc-card">
          <div class="pos-sec-head" style="margin-bottom:6px;">
            <span class="pos-sec-title">Dryclean Partner *</span>
            <button type="button" class="pos-link-btn" id="dcf-manage-partners">⚙ Manage</button>
          </div>
          <div class="dc-partner-chips" id="dcf-partners"></div>
          <div style="margin-top:10px;">
            <label class="pos-field-label" for="dcf-date">${isEdit ? `Dispatch Date (Sent at ${esc(existingLot.timeStr || '')})` : `Dispatch Date (Time auto-noted: ${esc(nowTimeStr())})`}</label>
            <input type="date" id="dcf-date" class="pos-input" value="${fState.date}" />
          </div>
        </div>

        <div class="dc-card">
          <div class="pos-sec-head">
            <span class="pos-sec-title">${isEdit ? 'Dryclean Bills in Lot &amp; Unsent' : 'Unsent Dryclean Bills'}</span>
            <div style="display:flex;gap:5px;">
              <button type="button" class="f-chip active" id="dcf-d1">Today</button>
              <button type="button" class="f-chip" id="dcf-d3">3 Days</button>
              <button type="button" class="f-chip" id="dcf-d7">7 Days</button>
            </div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span style="font-size:11px;color:#64748b;">Shows unsent &amp; partial remaining clothes</span>
            <button type="button" id="dcf-selall" style="background:none;border:none;color:#0097A7;font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer;padding:0;">Select All</button>
          </div>
          <div id="dcf-bills-list"></div>
        </div>

        <div class="dc-card">
          <div class="pos-sec-head">
            <span class="pos-sec-title">Return / Re-Wash Clothes</span>
            <span style="font-size:10.5px;color:#64748b;">No new bill needed</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 78px auto;gap:6px;margin-bottom:8px;">
            <input type="text" id="dcf-ret-tok" data-caps="1" autocapitalize="characters" class="pos-input" placeholder="TOKEN NO." style="height:38px;" />
            <input type="number" id="dcf-ret-pcs" class="pos-input" min="1" step="1" placeholder="PCS" style="height:38px;text-align:center;" />
            <button type="button" id="dcf-ret-add" style="height:38px;padding:0 12px;border:none;border-radius:10px;background:#BE123C;color:#fff;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;">+ Return</button>
          </div>
          <div id="dcf-ret-list"></div>
        </div>

        <div class="dc-card">
          <label class="pos-field-label" for="dcf-note">Lot Note (Optional)</label>
          <input type="text" id="dcf-note" data-caps="1" autocapitalize="characters" class="pos-input" value="${esc(fState.note)}" placeholder="E.G. URGENT SAREE, STAIN CARE" />
        </div>
      </div>

      <div class="pos-sticky-bar">
        <div class="pos-sticky-top">
          <span style="font-size:11.5px;font-weight:600;color:#64748b;" id="dcf-sum-lbl">0 entries selected</span>
          <span style="font-size:17px;font-weight:700;color:var(--brand-navy,#062C54);" id="dcf-sum-pcs">0 Clothes</span>
        </div>
        <button type="button" class="pos-save-btn" id="dcf-save-btn" style="width:100%;">${isEdit ? 'Update Dryclean Lot' : 'Save Dryclean Lot'}</button>
      </div>
    `);

    const modScreen = document.getElementById('module-screen');
    if (modScreen) { modScreen.scrollTop = 0; window.bindAutoCaps(modScreen); }

    let currentCandidates = [];

    function renderPartners() {
      const box = document.getElementById('dcf-partners');
      if (!box) return;
      const list = dcPartners.slice();
      if (fState.partner && !list.includes(fState.partner)) list.push(fState.partner);
      if (!list.includes(fState.partner)) fState.partner = list[0] || 'DRYCLEAN PARTNER 1';
      box.innerHTML = list.map(p => `
        <button type="button" class="dc-pchip ${p === fState.partner ? 'active' : ''}" data-dcp="${esc(p)}">${esc(p)}</button>
      `).join('');
      box.querySelectorAll('.dc-pchip').forEach(b => {
        b.onclick = () => { fState.partner = b.dataset.dcp; renderPartners(); };
      });
    }

    function updateSummary() {
      let billCnt = 0;
      let totalPcs = 0;
      currentCandidates.forEach(c => {
        const st = fState.selectedMap[c.txnId];
        if (st && st.checked) {
          billCnt++;
          totalPcs += Math.max(0, Number(st.pcs) || 0);
        }
      });
      fState.returns.forEach(r => {
        billCnt++;
        totalPcs += Math.max(0, Number(r.pcs) || 0);
      });
      const lbl = document.getElementById('dcf-sum-lbl');
      const pcs = document.getElementById('dcf-sum-pcs');
      if (lbl) lbl.textContent = `${billCnt} ${billCnt === 1 ? 'entry' : 'entries'} selected`;
      if (pcs) pcs.textContent = `${round2(totalPcs)} Clothes`;
    }

    function buildCandidatesList() {
      const fresh = getUnsentDryCleanBills(fState.date, fState.daysBack, isEdit ? existingLot.id : '');
      const seen = new Set(fresh.map(x => String(x.txnId)));
      // Keep any bills already inside existingLot visible even if older than 3/7 days
      const merged = fresh.slice();
      if (isEdit) {
        existNormal.forEach(e => {
          const tid = String(e.txnId || '');
          if (!tid || seen.has(tid)) return;
          seen.add(tid);
          const live = window.AppTxns.find(t => String(t.id) === tid);
          const dcQty = live ? getDryCleanQtyForTxn(live) : round2(e.pcs || 0);
          merged.push({
            txnId: tid,
            tokenNo: caps(e.tokenNo || ''),
            outlet: caps(e.outlet || ''),
            partyName: caps(e.partyName || 'CUSTOMER'),
            date: toYmd(e.billDate || existingLot.date),
            dcQty,
            alreadySent: 0,
            remainingQty: round2(e.pcs || 1),
            prevLots: []
          });
        });
        merged.sort((a, b) => b.date.localeCompare(a.date) || (parseTokenNum(b.tokenNo) || 0) - (parseTokenNum(a.tokenNo) || 0));
      }
      return merged;
    }

    function renderBills() {
      currentCandidates = buildCandidatesList();
      const box = document.getElementById('dcf-bills-list');
      if (!box) return;

      if (!currentCandidates.length) {
        box.innerHTML = `<div style="text-align:center;color:#64748b;font-size:12px;padding:14px 4px;">${fState.daysBack === 1 ? 'No unsent dryclean bills for this date.' : `No unsent dryclean bills in the last ${fState.daysBack} days.`}</div>`;
        updateSummary();
        return;
      }

      box.innerHTML = currentCandidates.map(c => {
        if (!fState.selectedMap[c.txnId]) {
          fState.selectedMap[c.txnId] = { checked: false, pcs: c.remainingQty };
        }
        const st = fState.selectedMap[c.txnId];
        const tokStr = formatTokenWithOutlet(c.tokenNo, c.outlet) || 'NO TOKEN';
        const partialHint = c.alreadySent > 0.01
          ? `<span class="dc-partial-tag">${c.remainingQty} of ${c.dcQty} left (${c.prevLots.join(', ')})</span>`
          : '';
        return `
          <div class="dc-bill-row ${st.checked ? 'checked' : ''}" data-tid="${esc(c.txnId)}">
            <input type="checkbox" data-chk="1" ${st.checked ? 'checked' : ''} />
            <div style="min-width:0;cursor:pointer;" data-toggle="1">
              <div style="font-size:13px;font-weight:700;color:var(--brand-navy,#062C54);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(c.partyName)}</div>
              <div style="font-size:11px;color:#475569;margin-top:1px;"><strong>${esc(tokStr)}</strong> • ${fmtDate(c.date)}${partialHint}</div>
            </div>
            <div>
              <input type="number" class="dc-pcs-inp" min="0.5" step="any" value="${st.pcs}" data-pcs="1" title="DC Clothes Count" />
            </div>
          </div>`;
      }).join('');

      box.querySelectorAll('.dc-bill-row').forEach(row => {
        const tid = row.dataset.tid;
        const st = fState.selectedMap[tid];
        const chk = row.querySelector('[data-chk]');
        const pcsInp = row.querySelector('[data-pcs]');

        const syncRow = () => {
          row.classList.toggle('checked', st.checked);
          chk.checked = st.checked;
          updateSummary();
        };

        chk.onchange = () => { st.checked = chk.checked; syncRow(); };
        row.querySelector('[data-toggle]').onclick = () => { st.checked = !st.checked; syncRow(); };
        pcsInp.oninput = () => {
          st.pcs = Math.max(0, round2(pcsInp.value || 0));
          if (st.pcs > 0 && !st.checked) { st.checked = true; syncRow(); }
          else updateSummary();
        };
      });
      updateSummary();
    }

    function renderReturns() {
      const box = document.getElementById('dcf-ret-list');
      if (!box) return;
      if (!fState.returns.length) {
        box.innerHTML = '<div style="font-size:11.5px;color:#64748b;text-align:center;padding:4px 0;">No return clothes added</div>';
        updateSummary();
        return;
      }
      box.innerHTML = fState.returns.map((r, idx) => `
        <div class="dc-bill-row checked" style="grid-template-columns:1fr auto auto;">
          <div style="min-width:0;">
            <div style="font-size:12.5px;font-weight:700;color:var(--brand-navy,#062C54);">
              Token ${esc(formatTokenWithOutlet(r.tokenNo, r.outlet) || r.tokenNo)} <span class="dc-ret-tag">RETURN</span>
            </div>
            <div style="font-size:11px;color:#475569;">${esc(r.partyName || 'RE-WASH / RETURN')}</div>
          </div>
          <strong style="font-size:13px;color:#BE123C;">${r.pcs} pcs</strong>
          <button type="button" data-rrm="${idx}" style="border:none;background:none;color:#DC2626;font-size:14px;font-weight:700;cursor:pointer;padding:2px 6px;">✕</button>
        </div>`).join('');

      box.querySelectorAll('[data-rrm]').forEach(b => {
        b.onclick = () => {
          fState.returns.splice(Number(b.dataset.rrm), 1);
          renderReturns();
        };
      });
      updateSummary();
    }

    document.getElementById('dcf-back').onclick = () => isEdit ? openDcLotDetail(existingLot.id) : openDcLotsScreen();
    document.getElementById('dcf-manage-partners').onclick = () => openManageDcPartnersModal(renderPartners);
    document.getElementById('dcf-date').onchange = (e) => { fState.date = e.target.value || todayLocal(); renderBills(); };
    document.getElementById('dcf-note').oninput = (e) => { fState.note = caps(e.target.value); };

    const setDcDays = (d) => {
      fState.daysBack = d;
      document.getElementById('dcf-d1').classList.toggle('active', d === 1);
      document.getElementById('dcf-d3').classList.toggle('active', d === 3);
      document.getElementById('dcf-d7').classList.toggle('active', d === 7);
      renderBills();
    };
    document.getElementById('dcf-d1').onclick = () => setDcDays(1);
    document.getElementById('dcf-d3').onclick = () => setDcDays(3);
    document.getElementById('dcf-d7').onclick = () => setDcDays(7);

    document.getElementById('dcf-selall').onclick = () => {
      const allChecked = currentCandidates.length > 0 && currentCandidates.every(c => fState.selectedMap[c.txnId]?.checked);
      currentCandidates.forEach(c => {
        if (!fState.selectedMap[c.txnId]) fState.selectedMap[c.txnId] = { checked: !allChecked, pcs: c.remainingQty };
        else fState.selectedMap[c.txnId].checked = !allChecked;
      });
      renderBills();
    };

    document.getElementById('dcf-ret-add').onclick = () => {
      const tokEl = document.getElementById('dcf-ret-tok');
      const pcsEl = document.getElementById('dcf-ret-pcs');
      const tok = caps(tokEl.value.trim());
      const pcs = round2(pcsEl.value);
      if (!tok || !pcs || pcs <= 0) {
        showToast('Enter return token no. & clothes count');
        return;
      }
      const match = window.AppTxns.find(t => t.type !== 'PAYMENT' && caps(t.tokenNo || '').trim() === tok);
      fState.returns.push({
        tokenNo: tok,
        outlet: match ? caps(match.outlet || '') : '',
        txnId: match ? match.id : '',
        partyName: match ? caps(match.partyName || 'CUSTOMER') : 'RE-WASH / RETURN',
        pcs,
        checkedBack: false
      });
      tokEl.value = '';
      pcsEl.value = '';
      renderReturns();
    };

    document.getElementById('dcf-save-btn').onclick = async () => {
      if (!AppDB.requireOnline()) return;
      const entries = [];
      currentCandidates.forEach(c => {
        const st = fState.selectedMap[c.txnId];
        if (st && st.checked && Number(st.pcs) > 0) {
          const totPcs = round2(st.pcs);
          const keptRec = isEdit ? Math.min(totPcs, Math.max(0, round2(recPcsKeep[String(c.txnId)] || 0))) : 0;
          entries.push({
            txnId: c.txnId,
            tokenNo: c.tokenNo,
            outlet: c.outlet,
            partyName: c.partyName,
            billDate: c.date,
            pcs: totPcs,
            receivedPcs: keptRec,
            isReturn: false,
            checkedBack: totPcs > 0 && keptRec >= totPcs - 0.01
          });
        }
      });
      fState.returns.forEach(r => {
        const totPcs = round2(r.pcs);
        const keptRec = Math.min(totPcs, Math.max(0, getEntryRecPcs(r)));
        entries.push({
          txnId: r.txnId || '',
          tokenNo: r.tokenNo,
          outlet: r.outlet || '',
          partyName: r.partyName,
          billDate: fState.date,
          pcs: totPcs,
          receivedPcs: keptRec,
          isReturn: true,
          checkedBack: totPcs > 0 && keptRec >= totPcs - 0.01
        });
      });

      if (!entries.length) {
        showToast('Select at least one bill or add a return item');
        return;
      }

      const totalPcs = round2(entries.reduce((s, e) => s + Number(e.pcs || 0), 0));
      const allRec = entries.length > 0 && entries.every(e => isEntryFullyReceived(e));
      const nowMs = Date.now();

      if (isEdit) {
        const patch = {
          partnerName: caps(fState.partner),
          date: fState.date || todayLocal(),
          entries,
          totalPcs,
          status: allRec ? 'RECEIVED' : 'SENT',
          receivedAtStr: allRec ? (existingLot.receivedAtStr || `${fmtDate(todayLocal())} ${nowTimeStr()}`) : '',
          note: caps(fState.note.trim()),
          updatedAt: AppDB.serverTimestamp()
        };
        const idx = window.AppDcLots.findIndex(l => l.id === existingLot.id);
        if (idx >= 0) window.AppDcLots[idx] = { ...window.AppDcLots[idx], ...patch, updatedAt: makeLocalTs(nowMs) };
        syncDcLotBillsStatus(entries, 'update', existingLot.id);
        updateDcHomeBadge();
        showToast(`${existingLot.lotNo} updated`);
        openDcLotDetail(existingLot.id);

        setTimeout(() => {
          dcLotsCol().doc(existingLot.id).update(patch).catch((err) => {
            showToast(dcErrMsg(err, `Failed to sync ${existingLot.lotNo}`));
          });
        }, 0);
      } else {
        let localMax = 0;
        window.AppDcLots.forEach(l => {
          const m = String(l.lotNo || '').match(/(\d+)$/);
          if (m) localMax = Math.max(localMax, parseInt(m[1], 10) || 0);
        });
        const lotNo = `DC-${localMax + 1}`;
        const user = window.AppUser || {};
        const createdBy = user.name ? `${user.role} (${caps(user.name)})` : (user.role || 'Staff');
        const docRef = dcLotsCol().doc();
        const tStr = nowTimeStr();
        const payload = {
          lotNo,
          partnerName: caps(fState.partner),
          date: fState.date || todayLocal(),
          timeStr: tStr,
          entries,
          totalPcs,
          status: 'SENT',
          receivedAtStr: '',
          note: caps(fState.note.trim()),
          createdBy,
          localCreatedMs: nowMs,
          createdAt: AppDB.serverTimestamp(),
          updatedAt: AppDB.serverTimestamp()
        };
        const localLot = { ...payload, id: docRef.id, createdAt: makeLocalTs(nowMs), updatedAt: makeLocalTs(nowMs) };
        if (!window.AppDcLots.find(l => l.id === docRef.id)) {
          window.AppDcLots.unshift(localLot);
        }
        syncDcLotBillsStatus(entries, 'sent', docRef.id);
        updateDcHomeBadge();
        showToast(`${lotNo} saved (${totalPcs} clothes)`);
        openDcLotsScreen();

        setTimeout(() => {
          docRef.set(payload).catch((err) => {
            showToast(dcErrMsg(err, `Failed to sync ${lotNo}`));
          });
          // Sync DC lot counter quietly in background
          const cRef = AppDB.collections.meta.doc('counters');
          AppDB.db.runTransaction(async (tx) => {
            const doc = await tx.get(cRef);
            const dbLast = doc.exists ? (Number(doc.data().lastDcLotNo) || 0) : 0;
            const n = Math.max(dbLast, localMax + 1);
            tx.set(cRef, { lastDcLotNo: n, updatedAt: AppDB.serverTimestamp() }, { merge: true });
          }).catch(() => {});
        }, 0);
      }
    };

    renderPartners();
    renderBills();
    renderReturns();
  }

  function openDcLotDetail(lotId) {
    const lot = window.AppDcLots.find(l => l.id === lotId);
    if (!lot) { activeDcLotId = null; openDcLotsScreen(); return; }
    activeDcLotId = lotId;

    const info = getDcLotStatusInfo(lot);
    const entries = Array.isArray(lot.entries) ? lot.entries : [];
    const allowLotPrint = can('printTags') && Boolean(window.AppTagPrinter);

    AppActions.openScreen(`
      <div class="mod-header">
        <button class="mod-back" id="dcd-back">←</button>
        <div class="mod-title">${esc(caps(lot.lotNo || 'DC LOT'))}</div>
        <button type="button" id="dcd-edit-btn" style="margin-left:auto;height:34px;padding:0 12px;border:1.5px solid var(--brand-border,#DCECEF);border-radius:9px;background:#fff;color:var(--brand-navy,#062C54);font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;">Edit Lot</button>
      </div>
      <div class="mod-body" style="padding-bottom:36px;">
        <div class="dc-card ${info.allReceived ? 'is-rec-card' : 'is-pending-card'}">
          <div class="dc-lot-top">
            <div style="min-width:0;">
              <div style="font-size:15.5px;font-weight:700;color:var(--brand-navy,#062C54);">${esc(caps(lot.partnerName || 'DRYCLEANER'))}</div>
              <div class="dc-lot-meta">${fmtDate(lot.date)}${lot.timeStr ? ' • ' + esc(lot.timeStr) : ''} • <strong>${info.totalPcs} clothes</strong></div>
            </div>
            <span class="dc-lot-badge ${info.allReceived ? 'RECEIVED' : (info.checked > 0 ? 'PARTIAL' : 'PENDING')}">${esc(info.label)}</span>
          </div>
          ${!info.allReceived ? `<div style="margin-top:8px;font-size:11.5px;font-weight:700;color:#BE123C;">${info.pending} ${info.pending === 1 ? 'item' : 'items'} (${info.pendingPcs} pcs) still NOT received — lot stays red until all are ticked.</div>` : `<div style="margin-top:8px;font-size:11.5px;font-weight:700;color:#15803D;">All ${info.total} items (${info.totalPcs} pcs) received!</div>`}
          ${lot.note ? `<div style="font-size:11.5px;color:#475569;margin-top:6px;"><strong>Note:</strong> ${esc(caps(lot.note))}</div>` : ''}
          ${lot.createdBy ? `<div style="font-size:10.5px;color:#64748b;margin-top:5px;">Sent by ${esc(lot.createdBy)}${info.allReceived && lot.receivedAtStr ? ` • Received ${esc(lot.receivedAtStr)}` : ''}</div>` : ''}
        </div>

        <div class="dc-card" style="padding:10px 12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:6px;">
            <strong style="font-size:13px;color:var(--brand-navy,#062C54);">Recheck Clothes (${info.recPcs}/${info.totalPcs} pcs)</strong>
            <span style="font-size:10.5px;color:#64748b;">Tap row or adjust −/+</span>
          </div>
          <div class="dc-search-wrap" style="margin-bottom:8px;">
            <input type="search" id="dcd-search" class="dc-search-inp" placeholder="Search token or name (Enter = +1 Rec)..." value="${esc(dcDetailSearchQuery)}" style="height:38px;font-size:12.5px;" />
            <button type="button" id="dcd-search-clr" class="dc-search-clr" style="top:6px;display:${dcDetailSearchQuery ? 'inline-flex' : 'none'};" aria-label="Clear search">✕</button>
          </div>
          <div id="dcd-entries">
            ${entries.map((e, idx) => {
              const tot = Math.max(0, round2(Number((e && e.pcs) || 0)));
              const rec = getEntryRecPcs(e);
              const done = tot > 0 && rec >= tot - 0.01;
              const partial = rec > 0.01 && !done;
              const rowCls = done ? 'done' : (partial ? 'partial' : '');
              const stCls = done ? 'ok' : (partial ? 'partial' : 'pending');
              const stTxt = done ? 'REC' : (partial ? `PARTIAL ${rec}/${tot}` : 'PENDING');
              const chkColor = done ? '#16A34A' : (partial ? '#EA580C' : '#E11D48');
              return `
                <div class="dc-recheck-row ${rowCls}" data-eidx="${idx}">
                  <div style="display:flex;align-items:center;gap:9px;min-width:0;flex:1;">
                    <input type="checkbox" ${done ? 'checked' : ''} style="width:19px;height:19px;accent-color:${chkColor};pointer-events:none;flex-shrink:0;" />
                    <div style="min-width:0;">
                      <div class="dc-rc-name" style="font-size:13px;font-weight:700;color:var(--brand-navy,#062C54);">
                        ${esc(caps(e.partyName || 'CUSTOMER'))} ${e.isReturn ? '<span class="dc-ret-tag">RETURN</span>' : ''}
                        <span class="dc-rc-state ${stCls}">${esc(stTxt)}</span>
                      </div>
                      <div style="font-size:11px;color:#64748b;">Token: <strong>${esc(formatTokenWithOutlet(e.tokenNo, e.outlet) || '—')}</strong>${partial ? ` • <span style="color:#BE123C;font-weight:700;">${round2(tot - rec)} pending</span>` : ''}</div>
                    </div>
                  </div>
                  <div class="dc-rc-stepper" data-stepper="1">
                    <button type="button" class="dc-rc-step-btn" data-dact="dec" ${rec <= 0.01 ? 'disabled' : ''} aria-label="Decrease received">−</button>
                    <button type="button" class="dc-rc-step-val" data-dact="edit" title="Tap to enter received count">${rec}/${tot}</button>
                    <button type="button" class="dc-rc-step-btn" data-dact="inc" ${done ? 'disabled' : ''} aria-label="Increase received">+</button>
                  </div>
                </div>`;
            }).join('')}
          </div>
        </div>

        <div class="pos-det-actions">
          ${allowLotPrint && info.totalPcs > 0 ? `<button type="button" class="pt-btn-tag-action" id="dcd-print-tags-btn" style="grid-column:1/-1;">Print All Lot Tags (${info.totalPcs})</button>` : ''}
          <button type="button" id="dcd-toggle-rec" style="grid-column:1/-1;height:45px;border:none;border-radius:11px;background:${info.allReceived ? '#64748B' : '#16A34A'};color:#fff;font-family:inherit;font-size:14px;font-weight:700;cursor:pointer;">
            ${info.allReceived ? 'Re-open Lot as Not Received' : '✓ Mark All Items Received'}
          </button>
          <button type="button" class="btn-primary" id="dcd-wa-btn">Share List on WhatsApp</button>
          <button type="button" class="btn-danger" id="dcd-del-btn">Delete Lot</button>
        </div>
      </div>
    `);

    document.getElementById('dcd-back').onclick = () => { activeDcLotId = null; dcDetailSearchQuery = ''; openDcLotsScreen(); };

    const dcdSearchInp = document.getElementById('dcd-search');
    const dcdSearchClr = document.getElementById('dcd-search-clr');
    function filterDcDetailRows() {
      const q = dcDetailSearchQuery.trim().toLowerCase();
      if (dcdSearchClr) dcdSearchClr.style.display = q ? 'inline-flex' : 'none';
      let shownCnt = 0;
      document.querySelectorAll('#dcd-entries .dc-recheck-row').forEach(row => {
        const idx = Number(row.dataset.eidx);
        const entry = entries[idx] || {};
        const match = !q ||
          String(entry.tokenNo || '').toLowerCase().includes(q) ||
          String(entry.outlet || '').toLowerCase().includes(q) ||
          String(entry.partyName || '').toLowerCase().includes(q);
        row.style.display = match ? '' : 'none';
        if (match) shownCnt++;
      });
      let emptyEl = document.getElementById('dcd-no-match');
      if (q && shownCnt === 0) {
        if (!emptyEl) {
          emptyEl = document.createElement('div');
          emptyEl.id = 'dcd-no-match';
          emptyEl.style.cssText = 'text-align:center;color:#64748b;font-size:12px;padding:12px 4px;';
          document.getElementById('dcd-entries').appendChild(emptyEl);
        }
        emptyEl.textContent = `No item matching "${caps(dcDetailSearchQuery)}" in this lot`;
      } else if (emptyEl) {
        emptyEl.remove();
      }
    }
    if (dcdSearchInp) {
      dcdSearchInp.addEventListener('input', () => {
        dcDetailSearchQuery = dcdSearchInp.value;
        filterDcDetailRows();
      });
      dcdSearchInp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        const q = dcDetailSearchQuery.trim().toLowerCase();
        if (!q) return;
        e.preventDefault();
        // Prefer exact token match, else single visible match
        let targetIdx = entries.findIndex(en => String(en.tokenNo || '').trim().toLowerCase() === q);
        if (targetIdx < 0) {
          const matches = [];
          entries.forEach((en, idx) => {
            if (String(en.tokenNo || '').toLowerCase().includes(q) ||
                String(en.partyName || '').toLowerCase().includes(q)) {
              matches.push(idx);
            }
          });
          if (matches.length === 1) targetIdx = matches[0];
        }
        if (targetIdx >= 0) {
          const en = entries[targetIdx];
          const tot = Math.max(0, round2(Number(en.pcs || 0)));
          const cur = getEntryRecPcs(en);
          if (cur < tot - 0.01) {
            const nextVal = Math.min(tot, round2(cur + 1));
            dcDetailSearchQuery = '';
            dcdSearchInp.value = '';
            saveEntryRecPcs(targetIdx, nextVal);
            showToast(`${en.tokenNo || en.partyName}: ${nextVal}/${tot} rec`);
          } else {
            showToast(`${en.tokenNo || en.partyName} already fully received`);
            dcDetailSearchQuery = '';
            dcdSearchInp.value = '';
            filterDcDetailRows();
          }
        }
      });
      filterDcDetailRows();
    }
    if (dcdSearchClr) {
      dcdSearchClr.onclick = () => {
        dcDetailSearchQuery = '';
        if (dcdSearchInp) { dcdSearchInp.value = ''; dcdSearchInp.focus(); }
        filterDcDetailRows();
      };
    }
    document.getElementById('dcd-edit-btn').onclick = () => openDcLotForm(lot);
    const lotPtBtn = document.getElementById('dcd-print-tags-btn');
    if (lotPtBtn && window.AppTagPrinter) {
      lotPtBtn.onclick = () => window.AppTagPrinter.openLotPrintModal(lot);
    }

    async function saveEntryRecPcs(idx, nextRecVal) {
      if (!AppDB.requireOnline()) return;
      const updated = entries.map((e, i) => {
        if (i !== idx) return e;
        const tot = Math.max(0, round2(Number(e.pcs || 0)));
        const clamped = Math.max(0, Math.min(tot, round2(nextRecVal)));
        return { ...e, receivedPcs: clamped, checkedBack: tot > 0 && clamped >= tot - 0.01 };
      });
      const nextAllRec = updated.length > 0 && updated.every(e => isEntryFullyReceived(e));
      const nextRecStamp = nextAllRec ? (lot.receivedAtStr || `${fmtDate(todayLocal())} ${nowTimeStr()}`) : '';
      try {
        await dcLotsCol().doc(lot.id).update({
          entries: updated,
          status: nextAllRec ? 'RECEIVED' : 'SENT',
          receivedAtStr: nextRecStamp,
          updatedAt: AppDB.serverTimestamp()
        });
        syncDcLotBillsStatus(updated, 'recheck', lot.id);
        if (nextAllRec) showToast(`${lot.lotNo} complete — moved to Ironing!`);
      } catch (err) {
        showToast(dcErrMsg(err, 'Could not update received count'));
      }
    }

    document.querySelectorAll('#dcd-entries .dc-recheck-row').forEach(row => {
      const idx = Number(row.dataset.eidx);
      const entry = entries[idx];
      const tot = Math.max(0, round2(Number((entry && entry.pcs) || 0)));
      const curRec = getEntryRecPcs(entry);

      row.onclick = (e) => {
        if (e.target.closest('[data-stepper]')) return;
        const nextVal = (tot > 0 && curRec >= tot - 0.01) ? 0 : tot;
        saveEntryRecPcs(idx, nextVal);
      };

      const decBtn = row.querySelector('[data-dact="dec"]');
      const incBtn = row.querySelector('[data-dact="inc"]');
      const editBtn = row.querySelector('[data-dact="edit"]');

      if (decBtn) {
        decBtn.onclick = (e) => {
          e.stopPropagation();
          if (curRec <= 0.01) return;
          const step = curRec % 1 !== 0 ? (curRec - Math.floor(curRec)) : 1;
          saveEntryRecPcs(idx, Math.max(0, round2(curRec - step)));
        };
      }
      if (incBtn) {
        incBtn.onclick = (e) => {
          e.stopPropagation();
          if (curRec >= tot - 0.01) return;
          saveEntryRecPcs(idx, Math.min(tot, round2(curRec + 1)));
        };
      }
      if (editBtn) {
        editBtn.onclick = (e) => {
          e.stopPropagation();
          const raw = prompt(`Received clothes for ${caps(entry.partyName || 'CUSTOMER')} (out of ${tot}):`, String(curRec));
          if (raw == null) return;
          const parsed = Number(String(raw).trim());
          if (!Number.isFinite(parsed) || parsed < 0) {
            showToast('Enter a valid number');
            return;
          }
          saveEntryRecPcs(idx, Math.min(tot, round2(parsed)));
        };
      }
    });

    document.getElementById('dcd-toggle-rec').onclick = async () => {
      if (!AppDB.requireOnline()) return;
      const markAll = !info.allReceived;
      const updatedEntries = entries.map(e => ({
        ...e,
        receivedPcs: markAll ? Math.max(0, round2(Number(e.pcs || 0))) : 0,
        checkedBack: markAll
      }));
      const recStamp = markAll ? `${fmtDate(todayLocal())} ${nowTimeStr()}` : '';
      try {
        await dcLotsCol().doc(lot.id).update({
          status: markAll ? 'RECEIVED' : 'SENT',
          entries: updatedEntries,
          receivedAtStr: recStamp,
          updatedAt: AppDB.serverTimestamp()
        });
        syncDcLotBillsStatus(updatedEntries, 'toggle', lot.id);
        showToast(markAll ? `${lot.lotNo} ALL RECEIVED — moved to Ironing!` : `${lot.lotNo} reopened — back to Drycleaning`);
      } catch (err) {
        showToast(dcErrMsg(err, 'Failed to update lot status'));
      }
    };

    document.getElementById('dcd-wa-btn').onclick = () => {
      const lines = [
        `*${window.AppBranding.shopName || DEFAULT_SHOP_NAME}* — Dryclean Lot`,
        `*${caps(lot.lotNo)}* | ${caps(lot.partnerName)}`,
        `Date: ${fmtDate(lot.date)}${lot.timeStr ? ' • ' + lot.timeStr : ''}`,
        `Status: ${info.allReceived ? 'ALL RECEIVED' : info.label}`,
        `----------------------------`
      ];
      entries.forEach((e, i) => {
        const tok = formatTokenWithOutlet(e.tokenNo, e.outlet) || '—';
        const tot = round2(e.pcs);
        const rec = getEntryRecPcs(e);
        const stTxt = rec >= tot - 0.01 ? ' ✓' : (rec > 0.01 ? ` (${rec}/${tot} REC)` : ' (PENDING)');
        lines.push(`${i + 1}. ${tok} — ${caps(e.partyName)} (${tot} pcs)${e.isReturn ? ' [RETURN]' : ''}${stTxt}`);
      });
      lines.push(`----------------------------`);
      lines.push(`*Total Clothes: ${info.totalPcs} pcs* (Received: ${info.recPcs} pcs)`);
      window.open(`https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener');
    };

    document.getElementById('dcd-del-btn').onclick = async () => {
      if (!AppDB.requireOnline()) return;
      if (!confirm(`Delete ${lot.lotNo}? (Its bills will become available to send again.)`)) return;
      try {
        await dcLotsCol().doc(lot.id).delete();
        syncDcLotBillsStatus(entries, 'deleted', lot.id);
        activeDcLotId = null;
        showToast(`${lot.lotNo} deleted`);
        openDcLotsScreen();
      } catch (err) {
        showToast(dcErrMsg(err, 'Failed to delete lot'));
      }
    };
  }

  function renderDcLotsListOnly() {
    const listEl = document.getElementById('dcl-list');
    const filEl = document.getElementById('dcl-filters');
    const clrBtn = document.getElementById('dcl-search-clr');
    if (!listEl) return;

    const lots = window.AppDcLots.slice().sort((a, b) => {
      const da = toYmd(a.date || a.createdAt);
      const db = toYmd(b.date || b.createdAt);
      if (da !== db) return db.localeCompare(da);
      return tsMs(b) - tsMs(a);
    });

    const pendingCount = lots.filter(l => getDcLotStatusInfo(l).isPending).length;
    const recCount = lots.length - pendingCount;

    if (filEl) {
      filEl.innerHTML = `
        <button type="button" class="f-chip ${dcListFilter === 'SENT' ? 'active' : ''}" data-df="SENT">Pending (${pendingCount})</button>
        <button type="button" class="f-chip ${dcListFilter === 'RECEIVED' ? 'active' : ''}" data-df="RECEIVED">Received (${recCount})</button>
        <button type="button" class="f-chip ${dcListFilter === 'ALL' ? 'active' : ''}" data-df="ALL">All (${lots.length})</button>
      `;
    }

    const q = dcSearchQuery.trim().toLowerCase();
    if (clrBtn) clrBtn.style.display = q ? 'inline-flex' : 'none';

    // When searching a token/customer, search ALL lots automatically so user always finds which lot it went into!
    const shown = lots.filter(l => {
      const info = getDcLotStatusInfo(l);
      if (!q) {
        if (dcListFilter === 'SENT') return info.isPending;
        if (dcListFilter === 'RECEIVED') return info.allReceived;
        return true;
      }
      const entries = Array.isArray(l.entries) ? l.entries : [];
      const inLotMeta =
        String(l.lotNo || '').toLowerCase().includes(q) ||
        String(l.partnerName || '').toLowerCase().includes(q) ||
        String(l.note || '').toLowerCase().includes(q);
      const inEntry = entries.some(e =>
        String(e.tokenNo || '').toLowerCase().includes(q) ||
        String(e.outlet || '').toLowerCase().includes(q) ||
        String(e.partyName || '').toLowerCase().includes(q)
      );
      return inLotMeta || inEntry;
    });

    const dcSyncApi = window.AppDB && AppDB.dcLotsSync;
    const canLoadOlderDc = Boolean(dcSyncApi && !dcSyncApi.hasAllHistory());
    const olderDcHtml = canLoadOlderDc
      ? `<div class="pos-hist-bar" style="margin-top:8px;">
          <span>${q ? 'Searching recent + pending lots' : 'Showing last 60 days + pending lots'}</span>
          <button type="button" class="pos-hist-btn" id="dc-load-older-btn">${q ? 'Search All' : 'Load Older'}</button>
        </div>`
      : '';

    const bindOlderDc = () => {
      const btn = document.getElementById('dc-load-older-btn');
      if (btn && dcSyncApi) {
        btn.onclick = async () => {
          btn.disabled = true;
          btn.textContent = 'Loading...';
          await dcSyncApi.loadAllHistory();
          renderDcLotsListOnly();
        };
      }
    };

    if (!shown.length) {
      listEl.innerHTML = `
        <div class="card empty-state" style="padding:26px 14px;text-align:center;">
          <p style="margin:0;font-weight:600;color:var(--brand-navy,#062C54);">${q ? `No lot found for "${esc(caps(dcSearchQuery))}"` : (lots.length ? 'No lots in this tab' : 'No dryclean lots yet')}</p>
          <small style="color:#64748b;">${q ? (canLoadOlderDc ? 'Tap Search All to check older received lots' : 'Check token number or spelling') : 'Tap "+ Send Lot" when sending clothes to your drycleaner'}</small>
        </div>${olderDcHtml}`;
      bindOlderDc();
      return;
    }

    listEl.innerHTML = shown.map(l => {
      const info = getDcLotStatusInfo(l);
      const entries = Array.isArray(l.entries) ? l.entries : [];
      const retCnt = entries.filter(e => e.isReturn).length;
      const tokPreview = entries.slice(0, 5).map(e => {
        const tot = round2(e.pcs);
        const rec = getEntryRecPcs(e);
        const flag = rec >= tot - 0.01 ? '✓' : (rec > 0.01 ? `(${rec}/${tot})` : '');
        return `${e.tokenNo || e.partyName}(${tot})${e.isReturn ? '↺' : ''}${flag}`;
      }).join(', ') + (entries.length > 5 ? ` +${entries.length - 5} more` : '');

      let matchHtml = '';
      if (q) {
        const matchedEntries = entries.filter(e =>
          String(e.tokenNo || '').toLowerCase().includes(q) ||
          String(e.outlet || '').toLowerCase().includes(q) ||
          String(e.partyName || '').toLowerCase().includes(q)
        );
        if (matchedEntries.length) {
          matchHtml = matchedEntries.slice(0, 3).map(me => {
            const tot = round2(me.pcs);
            const rec = getEntryRecPcs(me);
            const done = tot > 0 && rec >= tot - 0.01;
            const statusStr = done ? 'RECEIVED ✓' : (rec > 0.01 ? `${rec}/${tot} RECEIVED (${round2(tot - rec)} PENDING)` : 'NOT RECEIVED');
            const tokLabel = formatTokenWithOutlet(me.tokenNo, me.outlet) || '—';
            return `<div class="dc-lot-match ${done ? 'is-rec' : ''}">Match: ${esc(tokLabel)} • ${esc(caps(me.partyName || ''))} (${tot} pcs)${me.isReturn ? ' [RETURN]' : ''} — ${statusStr}</div>`;
          }).join('');
        }
      }

      return `
        <div class="dc-lot-card ${info.allReceived ? 'is-rec' : ''}" data-lid="${esc(l.id)}">
          <div class="dc-lot-top">
            <div class="dc-lot-no">${esc(caps(l.lotNo || 'DC'))} • ${esc(caps(l.partnerName || 'PARTNER'))}</div>
            <span class="dc-lot-badge ${info.allReceived ? 'RECEIVED' : (info.recPcs > 0.01 ? 'PARTIAL' : 'PENDING')}">${esc(info.label)}</span>
          </div>
          <div class="dc-lot-meta">${fmtDate(l.date)}${l.timeStr ? ' • ' + esc(l.timeStr) : ''} • <strong>${info.recPcs}/${info.totalPcs} pcs rec</strong>${retCnt ? ` • ${retCnt} return` : ''}</div>
          ${tokPreview ? `<div class="dc-lot-tokens">${esc(tokPreview)}</div>` : ''}
          ${matchHtml}
        </div>`;
    }).join('') + olderDcHtml;

    bindOlderDc();
    listEl.querySelectorAll('.dc-lot-card').forEach(c => {
      c.onclick = () => openDcLotDetail(c.dataset.lid);
    });
  }

  function openDcLotsScreen() {
    activeDcLotId = null;

    AppActions.openScreen(`
      <div class="mod-header">
        <button class="mod-back" id="dcl-back">←</button>
        <div class="mod-title">DRYCLEAN LOTS</div>
        <button type="button" id="dcl-new-btn" style="margin-left:auto;height:34px;padding:0 12px;border:none;border-radius:9px;background:#FF5714;color:#fff;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;">+ Send Lot</button>
      </div>
      <div class="mod-body" style="padding-bottom:44px;">
        <div class="dc-search-wrap">
          <input type="search" id="dcl-search" class="dc-search-inp" placeholder="Search token no., customer, partner or lot..." value="${esc(dcSearchQuery)}" />
          <button type="button" id="dcl-search-clr" class="dc-search-clr" aria-label="Clear search">✕</button>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;" id="dcl-filters"></div>
          <button type="button" class="pos-link-btn" id="dcl-partners-btn">Partners</button>
        </div>
        <div id="dcl-list"></div>
      </div>
    `);

    document.getElementById('dcl-back').onclick = () => { dcSearchQuery = ''; AppActions.closeScreen(); };
    document.getElementById('dcl-new-btn').onclick = () => openDcLotForm(null);
    document.getElementById('dcl-partners-btn').onclick = () => openManageDcPartnersModal();
    document.getElementById('dcl-filters').onclick = (e) => {
      const b = e.target.closest('.f-chip');
      if (!b) return;
      dcListFilter = b.dataset.df;
      renderDcLotsListOnly();
    };
    const sInp = document.getElementById('dcl-search');
    const sClr = document.getElementById('dcl-search-clr');
    if (sInp) {
      sInp.addEventListener('input', () => {
        dcSearchQuery = sInp.value;
        renderDcLotsListOnly();
      });
    }
    if (sClr) {
      sClr.onclick = () => {
        dcSearchQuery = '';
        if (sInp) { sInp.value = ''; sInp.focus(); }
        renderDcLotsListOnly();
      };
    }
    renderDcLotsListOnly();
  }

  function refreshDcUI() {
    updateDcHomeBadge();
    relabelAddTxnButton();
    const mod = document.getElementById('module-screen');
    if (!mod || mod.classList.contains('hidden')) return;
    if (activeDcLotId && document.getElementById('dcd-entries')) {
      openDcLotDetail(activeDcLotId);
    } else if (document.getElementById('dcl-list')) {
      renderDcLotsListOnly();
    }
  }

  async function removeTxnsFromDcLots(txnIds) {
    const idSet = new Set((txnIds || []).map(x => String(x || '')).filter(Boolean));
    if (!idSet.size) return;
    const affectedLots = (window.AppDcLots || []).filter(lot =>
      lot && Array.isArray(lot.entries) && lot.entries.some(e => e && e.txnId && idSet.has(String(e.txnId)))
    );
    if (!affectedLots.length) return;
    try {
      const batch = AppDB.db.batch();
      affectedLots.forEach(lot => {
        const remaining = (lot.entries || []).filter(e => !e || !e.txnId || !idSet.has(String(e.txnId)));
        if (!remaining.length) {
          batch.delete(dcLotsCol().doc(lot.id));
          if (AppDB.dcLotsSync) AppDB.dcLotsSync.removeLocal(lot.id);
          window.AppDcLots = (window.AppDcLots || []).filter(l => l.id !== lot.id);
        } else {
          const totalPcs = round2(remaining.reduce((s, e) => s + Number((e && e.pcs) || 0), 0));
          const allRec = remaining.every(e => isEntryFullyReceived(e));
          const patch = {
            entries: remaining,
            totalPcs,
            status: allRec ? 'RECEIVED' : 'SENT',
            updatedAt: AppDB.serverTimestamp()
          };
          batch.update(dcLotsCol().doc(lot.id), patch);
          Object.assign(lot, { entries: remaining, totalPcs, status: patch.status });
        }
      });
      await batch.commit();
      refreshDcUI();
    } catch {}
  }

  window.AppDcApi = {
    openLots: (filter = 'SENT') => {
      dcListFilter = filter;
      openDcLotsScreen();
    },
    openNewLot: () => openDcLotForm(null),
    getLotStatus: getDcLotStatusInfo,
    getPendingLotsCount: () => window.AppDcLots.filter(l => getDcLotStatusInfo(l).isPending).length,
    removeTxnsFromLots: removeTxnsFromDcLots
  };

  window.AppPos = {
    setHomeFilter: (tf, out) => {
      if (tf) txnFilter = tf;
      if (out) outletFilter = out;
      if (txnFilter !== 'ALL' || outletFilter !== 'ALL') filtersOpen = true;
      document.querySelectorAll('#pos-txn-filters .f-chip').forEach(b => b.classList.toggle('active', b.dataset.tf === txnFilter));
      renderHomeOutletFilters();
      syncFilterDrawerUI();
      renderTransactions();
    },
    openNewSaleForParty: (party) => {
      if (!party) { openPosForm(null, null); return; }
      openPosForm(null, party);
    }
  };

  // ==================== VERIFY PAYMENTS SUBTAB (ONLINE PAYMENTS + UNPAID BY DATE 1-TAP PAID) ====================
  const vpState = {
    section: null,         // 'ONLINE' | 'BY_DATE' (auto-picks ONLINE if claims exist, else BY_DATE)
    preset: 'THIS_MONTH',  // TODAY | YESTERDAY | 7D | THIS_MONTH | ALL | CUSTOM
    from: '',
    to: '',
    query: '',
    payMode: 'UPI',        // UPI | Cash | Bank
    undoTimer: null
  };

  function applyVpPreset(preset) {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
    const today = dateToYmd(now);
    vpState.preset = preset;
    if (preset === 'TODAY') {
      vpState.from = today; vpState.to = today;
    } else if (preset === 'YESTERDAY') {
      const yest = dateToYmd(new Date(y, m, d - 1));
      vpState.from = yest; vpState.to = yest;
    } else if (preset === '7D') {
      vpState.from = dateToYmd(new Date(y, m, d - 6)); vpState.to = today;
    } else if (preset === 'THIS_MONTH') {
      vpState.from = `${y}-${pad(m + 1)}-01`; vpState.to = today;
    } else if (preset === 'ALL') {
      vpState.from = ''; vpState.to = '';
    }
  }
  applyVpPreset('THIS_MONTH');

  function showVpUndoBar(prevSnap, label) {
    const old = document.getElementById('vp-undo-bar');
    if (old) old.remove();
    clearTimeout(vpState.undoTimer);

    const bar = document.createElement('div');
    bar.id = 'vp-undo-bar';
    bar.className = 'vp-undo-bar';
    bar.innerHTML = `
      <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">✓ ${esc(label)} marked Paid (${esc(vpState.payMode)})</span>
      <button type="button" class="vp-undo-btn" id="vp-undo-btn">UNDO</button>
    `;
    document.body.appendChild(bar);

    const removeBar = () => {
      clearTimeout(vpState.undoTimer);
      if (bar.isConnected) bar.remove();
    };
    vpState.undoTimer = setTimeout(removeBar, 4500);

    bar.querySelector('#vp-undo-btn').onclick = async () => {
      removeBar();
      if (!AppDB.requireOnline()) return;
      const role = (window.AppUser && window.AppUser.role) || 'Owner';
      const revertPatch = {
        paid: round2(prevSnap.paid || 0),
        balance: round2(Number(prevSnap.total || 0) - Number(prevSnap.paid || 0)),
        status: prevSnap.status || deriveStatus(round2(prevSnap.total || 0), round2(prevSnap.paid || 0)),
        paymentMode: prevSnap.paymentMode || 'Unpaid',
        expireAt: safeExpireAt(round2(prevSnap.total || 0), round2(prevSnap.paid || 0), prevSnap.status || 'UNPAID'),
        updatedBy: role,
        updatedAt: AppDB.serverTimestamp()
      };
      const localRev = { ...prevSnap, ...revertPatch, updatedAt: makeLocalTs(Date.now()) };
      if (AppDB.txnsSync) AppDB.txnsSync.upsertLocal(localRev);
      if (window.AppCustomerDB) window.AppCustomerDB.syncOrder(localRev);
      showToast(`Undone — ${label} restored`);
      renderVerifyPayments();
      renderTransactions();
      AppDB.collections.txns.doc(prevSnap.id).update(revertPatch).catch(() => {
        showToast('Could not sync undo — check connection');
      });
    };
  }

  function getVerifyUnpaidList() {
    const f = vpState.preset === 'ALL' ? '0000-01-01' : (vpState.from || '0000-01-01');
    const to = vpState.preset === 'ALL' ? '9999-12-31' : (vpState.to || '9999-12-31');
    const q = vpState.query.trim().toLowerCase();

    const sortTokNum = (t) => {
      const m = String(t.tokenNo || '').trim().match(/(\d+)$/);
      return m ? (parseInt(m[1], 10) || 0) : 0;
    };

    return (window.AppTxns || [])
      .filter(t => {
        if (!t || t.type === 'PAYMENT' || t.archived) return false;
        const tot = round2(t.total || 0);
        const pd = round2(t.paid || 0);
        if (round2(tot - pd) <= 0.01) return false;
        const ymd = toYmd(t.date || t.createdAt);
        if (ymd < f || ymd > to) return false;
        if (!q) return true;
        return (t.partyName || '').toLowerCase().includes(q) ||
          String(t.tokenNo || '').toLowerCase().includes(q) ||
          String(t.partyPhone || '').toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const da = toYmd(a.date || a.createdAt);
        const db = toYmd(b.date || b.createdAt);
        if (da !== db) return db.localeCompare(da);
        const ta = sortTokNum(a);
        const tb = sortTokNum(b);
        if (ta && tb && ta !== tb) return tb - ta;
        return tsMs(b) - tsMs(a);
      });
  }

  async function markSingleBillPaidOneTap(txnId) {
    if (!AppDB.requireOnline()) return;
    if (togglingIds.has(txnId)) return;
    const txn = (window.AppTxns || []).find(t => t.id === txnId);
    if (!txn || txn.type === 'PAYMENT') return;
    if (!canEditTxn(txn)) {
      showToast('Permission denied');
      return;
    }

    const total = round2(txn.total || 0);
    if (total <= 0.01) return;
    const role = (window.AppUser && window.AppUser.role) || 'Owner';
    const label = txn.tokenNo ? `#${caps(txn.tokenNo)}` : caps(txn.partyName || 'Bill');
    const prevSnapshot = { ...txn };

    togglingIds.add(txnId);
    const patch = {
      paid: total,
      balance: 0,
      status: 'PAID',
      paymentMode: vpState.payMode || 'UPI',
      expireAt: safeExpireAt(total, total, 'PAID'),
      updatedBy: role,
      updatedAt: AppDB.serverTimestamp()
    };
    const localNext = { ...txn, ...patch, updatedAt: makeLocalTs(Date.now()) };
    if (AppDB.txnsSync) AppDB.txnsSync.upsertLocal(localNext);
    else Object.assign(txn, localNext);
    if (window.AppCustomerDB) window.AppCustomerDB.syncOrder(localNext);

    showVpUndoBar(prevSnapshot, label);
    renderVerifyPayments();
    renderTransactions();

    AppDB.collections.txns.doc(txnId).update(patch).catch(() => {
      if (AppDB.txnsSync) AppDB.txnsSync.upsertLocal(prevSnapshot);
      else Object.assign(txn, prevSnapshot);
      showToast('Failed to sync payment — reverted');
      renderVerifyPayments();
      renderTransactions();
    }).finally(() => {
      togglingIds.delete(txnId);
    });
  }

  async function markBulkBillsPaid(bills, btnEl) {
    if (!AppDB.requireOnline()) return;
    if (!bills.length) return;
    const editable = bills.filter(t => canEditTxn(t));
    if (!editable.length) {
      showToast('Permission denied');
      return;
    }
    const totalDue = round2(editable.reduce((s, t) => s + Math.max(0, round2(Number(t.total || 0) - Number(t.paid || 0))), 0));
    const ok = confirm(`Mark all ${editable.length} unpaid bill(s) (${fmtRs(totalDue)}) as PAID via ${vpState.payMode}?`);
    if (!ok) return;

    if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Saving...'; }
    const role = (window.AppUser && window.AppUser.role) || 'Owner';
    const nowLocal = makeLocalTs(Date.now());

    try {
      for (let i = 0; i < editable.length; i += 350) {
        const chunk = editable.slice(i, i + 350);
        const batch = AppDB.db.batch();
        chunk.forEach(t => {
          const total = round2(t.total || 0);
          batch.update(AppDB.collections.txns.doc(t.id), {
            paid: total,
            balance: 0,
            status: 'PAID',
            paymentMode: vpState.payMode || 'UPI',
            expireAt: safeExpireAt(total, total, 'PAID'),
            updatedBy: role,
            updatedAt: AppDB.serverTimestamp()
          });
        });
        await batch.commit();
        chunk.forEach(t => {
          const total = round2(t.total || 0);
          const localNext = {
            ...t,
            paid: total,
            balance: 0,
            status: 'PAID',
            paymentMode: vpState.payMode || 'UPI',
            expireAt: safeExpireAt(total, total, 'PAID'),
            updatedBy: role,
            updatedAt: nowLocal
          };
          if (AppDB.txnsSync) AppDB.txnsSync.upsertLocal(localNext);
          else Object.assign(t, localNext);
          if (window.AppCustomerDB) window.AppCustomerDB.syncOrder(localNext);
        });
      }
      showToast(`Marked ${editable.length} bill(s) Paid (${fmtRs(totalDue)}) ✓`);
      renderVerifyPayments();
      renderTransactions();
    } catch {
      showToast('Bulk update failed — check connection');
      if (btnEl) { btnEl.disabled = false; btnEl.textContent = `Mark All Paid (${editable.length})`; }
    }
  }

  function renderVerifyPayments() {
    const listEl = document.getElementById('verify-payments-list');
    const badgeEl = document.getElementById('verify-tab-badge');
    const rawClaims = Array.isArray(window.AppPaymentClaims) ? window.AppPaymentClaims : [];

    const pending = rawClaims.filter(c => {
      const local = (window.AppTxns || []).find(t => t.id === c.id);
      if (local && caps(local.status || '') === 'PAID') return false;
      return true;
    });

    if (badgeEl) {
      badgeEl.textContent = String(pending.length);
      badgeEl.classList.toggle('hidden', pending.length === 0);
    }
    if (!listEl) return;

    if (!vpState.section) {
      vpState.section = pending.length > 0 ? 'ONLINE' : 'BY_DATE';
    }

    const unpaidList = getVerifyUnpaidList();
    const unpaidDueSum = round2(unpaidList.reduce((s, t) => s + Math.max(0, round2(Number(t.total || 0) - Number(t.paid || 0))), 0));

    const segHtml = `
      <div class="vp-seg" id="vp-seg">
        <button type="button" class="vp-seg-btn ${vpState.section === 'ONLINE' ? 'active' : ''}" data-vps="ONLINE">
          <span>Online Payments</span>
          <span class="vp-seg-cnt">${pending.length}</span>
        </button>
        <button type="button" class="vp-seg-btn ${vpState.section === 'BY_DATE' ? 'active' : ''}" data-vps="BY_DATE">
          <span>Unpaid by Date</span>
          <span class="vp-seg-cnt">${unpaidList.length}</span>
        </button>
      </div>`;

    if (vpState.section === 'ONLINE') {
      const onlineHtml = !pending.length
        ? `<div class="empty-state" style="padding:32px 18px;">
            <p style="color:#0D2B4E;margin-bottom:4px;">No pending online verifications</p>
            <small>When customers tap "I Have Paid" in ProCustomer, their bills will appear here for 1-tap verification.</small>
          </div>`
        : pending.map(c => {
            const local = (window.AppTxns || []).find(t => t.id === c.id);
            const name = caps((local && local.partyName) || c.customerName || 'CUSTOMER');
            const tok = caps((local && local.tokenNo) || c.tokenNo || '');
            const ymd = (local && local.date) || c.date || '';
            const total = round2((local && local.total) || c.total || 0);
            const bal = round2(local ? (Number(local.total || 0) - Number(local.paid || 0)) : (c.balance != null ? c.balance : total));
            const claimedAmt = round2(c.paymentClaimedAmount || bal || total);
            const claimedMs = Number(c.paymentClaimedAtMs || 0);
            const timeTxt = claimedMs ? new Date(claimedMs).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '';
            return `
              <article class="card" style="padding:13px;margin-bottom:9px;border:1px solid #E6EEF5;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:6px;">
                  <div style="min-width:0;">
                    <div style="font-size:14.5px;font-weight:700;color:#0D2B4E;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(name)}</div>
                    <div style="font-size:11.5px;color:#64748B;margin-top:2px;">${tok ? `#${esc(tok)} • ` : ''}${fmtDate(ymd)}${timeTxt ? ` • Claimed at ${esc(timeTxt)}` : ''}</div>
                  </div>
                  <div style="text-align:right;flex-shrink:0;">
                    <div style="font-size:15px;font-weight:700;color:#0D2B4E;">${fmtRs(claimedAmt)}</div>
                    <span style="display:inline-block;font-size:9.5px;font-weight:700;padding:2px 7px;border-radius:999px;background:#FEF3C7;color:#B45309;margin-top:2px;">VERIFY UPI</span>
                  </div>
                </div>
                ${c.paymentClaimedNote ? `<div style="font-size:11.5px;color:#475569;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:5px 8px;margin-bottom:8px;">Note: ${esc(c.paymentClaimedNote)}</div>` : ''}
                <div style="display:grid;grid-template-columns:1fr 1.6fr;gap:8px;margin-top:8px;">
                  <button type="button" class="trk-btn-sm trk-btn-red" style="justify-content:center;height:36px;" data-vp-dismiss="${esc(c.id)}">✕ Dismiss</button>
                  <button type="button" class="trk-btn-sm trk-btn-green" style="justify-content:center;height:36px;" data-vp-verify="${esc(c.id)}">✓ Verify &amp; Mark Paid</button>
                </div>
              </article>`;
          }).join('');

      listEl.innerHTML = segHtml + onlineHtml;

      listEl.querySelector('#vp-seg').onclick = (e) => {
        const b = e.target.closest('.vp-seg-btn');
        if (!b || b.dataset.vps === vpState.section) return;
        vpState.section = b.dataset.vps;
        renderVerifyPayments();
      };

      listEl.querySelectorAll('[data-vp-verify]').forEach(btn => {
        btn.onclick = async () => {
          if (!AppDB.requireOnline()) return;
          const id = btn.dataset.vpVerify;
          const local = (window.AppTxns || []).find(t => t.id === id);
          const claim = pending.find(c => c.id === id);
          const total = round2((local && local.total) || (claim && claim.total) || 0);
          const role = (window.AppUser && window.AppUser.role) || 'Owner';
          btn.disabled = true;
          btn.textContent = 'Verifying...';
          try {
            if (local) {
              const patch = {
                paid: total,
                balance: 0,
                status: 'PAID',
                paymentMode: 'UPI',
                expireAt: safeExpireAt(total, total, 'PAID'),
                updatedBy: role,
                updatedAt: AppDB.serverTimestamp()
              };
              await AppDB.collections.txns.doc(id).update(patch);
              const localNext = { ...local, ...patch, updatedAt: makeLocalTs(Date.now()) };
              if (AppDB.txnsSync) AppDB.txnsSync.upsertLocal(localNext);
            }
            if (window.AppCustomerDB && typeof AppCustomerDB.verifyClaimedOrder === 'function') {
              await AppCustomerDB.verifyClaimedOrder(id, total);
            }
            showToast('Payment verified & marked Paid ✓');
            renderVerifyPayments();
            renderTransactions();
          } catch {
            btn.disabled = false;
            btn.textContent = '✓ Verify & Mark Paid';
            showToast('Verification failed — check connection');
          }
        };
      });

      listEl.querySelectorAll('[data-vp-dismiss]').forEach(btn => {
        btn.onclick = async () => {
          if (!AppDB.requireOnline()) return;
          const id = btn.dataset.vpDismiss;
          btn.disabled = true;
          try {
            if (window.AppCustomerDB && typeof AppCustomerDB.dismissPaymentClaim === 'function') {
              await AppCustomerDB.dismissPaymentClaim(id);
            }
            showToast('Payment claim dismissed');
            renderVerifyPayments();
          } catch {
            btn.disabled = false;
            showToast('Could not dismiss claim');
          }
        };
      });
      return;
    }

    // Section 2: Unpaid by Date (1-Tap Paid)
    const activeSearchFocused = document.activeElement && document.activeElement.id === 'vp-search';
    const selStart = activeSearchFocused ? document.activeElement.selectionStart : null;

    const filterCardHtml = `
      <div class="vp-card">
        <div class="vp-chips" id="vp-presets">
          <button type="button" class="vp-chip ${vpState.preset === 'TODAY' ? 'active' : ''}" data-vpp="TODAY">Today</button>
          <button type="button" class="vp-chip ${vpState.preset === 'YESTERDAY' ? 'active' : ''}" data-vpp="YESTERDAY">Yesterday</button>
          <button type="button" class="vp-chip ${vpState.preset === '7D' ? 'active' : ''}" data-vpp="7D">Last 7 Days</button>
          <button type="button" class="vp-chip ${vpState.preset === 'THIS_MONTH' ? 'active' : ''}" data-vpp="THIS_MONTH">This Month</button>
          <button type="button" class="vp-chip ${vpState.preset === 'ALL' ? 'active' : ''}" data-vpp="ALL">All Unpaid</button>
        </div>
        <div class="vp-dates">
          <div>
            <label for="vp-from">From Date</label>
            <input type="date" id="vp-from" class="vp-date-inp" value="${esc(vpState.from)}" />
          </div>
          <div>
            <label for="vp-to">To Date</label>
            <input type="date" id="vp-to" class="vp-date-inp" value="${esc(vpState.to)}" />
          </div>
        </div>
        <input type="search" id="vp-search" class="vp-search" placeholder="Filter by customer name or token..." value="${esc(vpState.query)}" />
        <div class="vp-mode-row">
          <span class="vp-mode-lbl">1-Tap Payment Mode</span>
          <div class="vp-mode-pills" id="vp-modes">
            <button type="button" class="vp-mode-pill ${vpState.payMode === 'UPI' ? 'active' : ''}" data-vpm="UPI">UPI</button>
            <button type="button" class="vp-mode-pill ${vpState.payMode === 'Cash' ? 'active' : ''}" data-vpm="Cash">Cash</button>
            <button type="button" class="vp-mode-pill ${vpState.payMode === 'Bank' ? 'active' : ''}" data-vpm="Bank">Bank</button>
          </div>
        </div>
      </div>`;

    const summaryBarHtml = `
      <div class="vp-sum-bar">
        <div class="vp-sum-info">
          <strong>${unpaidList.length} Unpaid ${unpaidList.length === 1 ? 'Bill' : 'Bills'}</strong>
          <small>Total Due: ${fmtRs(unpaidDueSum)}</small>
        </div>
        <button type="button" class="vp-bulk-btn" id="vp-bulk-btn" ${unpaidList.length ? '' : 'disabled'}>Mark All Paid (${unpaidList.length})</button>
      </div>`;

    const billsHtml = !unpaidList.length
      ? `<div class="empty-state" style="padding:28px 16px;">
          <p style="color:#0D2B4E;margin-bottom:4px;">All clear in this date range!</p>
          <small>No unpaid or partial bills found for the selected dates.</small>
        </div>`
      : unpaidList.map(t => {
          const total = round2(t.total || 0);
          const paid = round2(t.paid || 0);
          const bal = round2(total - paid);
          const st = t.status || deriveStatus(total, paid);
          const ymd = toYmd(t.date || t.createdAt);
          const liveP = t.partyId ? window.AppParties.find(p => p.id === t.partyId) : null;
          const name = caps((liveP && liveP.name) || t.partyName || 'CUSTOMER');
          const tok = t.tokenNo ? `#${esc(caps(t.tokenNo))}` : '';
          return `
            <article class="vp-bill-card" data-vp-open="${esc(t.id)}">
              <div class="vp-bill-info">
                <div class="vp-bill-name">${esc(name)}</div>
                <div class="vp-bill-meta">
                  ${tok ? `<strong>${tok}</strong> •` : ''}
                  <span>${fmtDate(ymd)}</span>
                  <span class="vp-st-tag ${st === 'PARTIAL' ? 'PARTIAL' : 'UNPAID'}">${st === 'PARTIAL' ? 'PARTIAL' : 'UNPAID'}</span>
                </div>
              </div>
              <div class="vp-bill-right">
                <div class="vp-bill-due">
                  <strong>${fmtRs(bal)}</strong>
                  ${st === 'PARTIAL' ? `<small>of ${fmtRs(total)}</small>` : ''}
                </div>
                <button type="button" class="vp-paid-btn" data-vp-onepaid="${esc(t.id)}">✓ Paid</button>
              </div>
            </article>`;
        }).join('');

    listEl.innerHTML = segHtml + filterCardHtml + summaryBarHtml + billsHtml;

    listEl.querySelector('#vp-seg').onclick = (e) => {
      const b = e.target.closest('.vp-seg-btn');
      if (!b || b.dataset.vps === vpState.section) return;
      vpState.section = b.dataset.vps;
      renderVerifyPayments();
    };
    listEl.querySelector('#vp-presets').onclick = (e) => {
      const b = e.target.closest('.vp-chip');
      if (!b) return;
      applyVpPreset(b.dataset.vpp);
      renderVerifyPayments();
    };
    listEl.querySelector('#vp-from').onchange = (e) => {
      vpState.from = e.target.value;
      vpState.preset = 'CUSTOM';
      renderVerifyPayments();
    };
    listEl.querySelector('#vp-to').onchange = (e) => {
      vpState.to = e.target.value;
      vpState.preset = 'CUSTOM';
      renderVerifyPayments();
    };
    const sInp = listEl.querySelector('#vp-search');
    if (sInp) {
      sInp.oninput = () => {
        vpState.query = sInp.value;
        renderVerifyPayments();
      };
      if (activeSearchFocused) {
        sInp.focus();
        try { if (typeof selStart === 'number') sInp.setSelectionRange(selStart, selStart); } catch {}
      }
    }
    listEl.querySelector('#vp-modes').onclick = (e) => {
      const b = e.target.closest('.vp-mode-pill');
      if (!b) return;
      vpState.payMode = b.dataset.vpm;
      renderVerifyPayments();
    };
    const bulkBtn = listEl.querySelector('#vp-bulk-btn');
    if (bulkBtn) {
      bulkBtn.onclick = () => markBulkBillsPaid(unpaidList, bulkBtn);
    }
    listEl.querySelectorAll('[data-vp-onepaid]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        markSingleBillPaidOneTap(btn.dataset.vpOnepaid);
      };
    });
    listEl.querySelectorAll('[data-vp-open]').forEach(card => {
      card.onclick = (e) => {
        if (e.target.closest('[data-vp-onepaid]')) return;
        const id = card.dataset.vpOpen;
        if (id) openTxnDetail(id);
      };
    });
  }

  window.AppVerifyPayments = { render: renderVerifyPayments };
  if (window.AppCustomerDB && typeof AppCustomerDB.onPaymentClaims === 'function') {
    AppCustomerDB.onPaymentClaims(() => renderVerifyPayments());
  }

  function refreshPosUI() {
    renderTransactions();
    if (document.getElementById('verify-payments-list')) renderVerifyPayments();
    if (activeTxnId && !document.getElementById('pos-form') && !document.querySelector('.pos-modal-bg') && !document.querySelector('.pb-modal-bg')) {
      const mod = document.getElementById('module-screen');
      if (mod && !mod.classList.contains('hidden')) openTxnDetail(activeTxnId);
    }
  }

  ['add-new-sale', 'add-sale', 'new-sale'].forEach(a => AppActions.register(a, () => openPosForm(null)));
  ['add-txn', 'open-dc-lots', 'dc-lots'].forEach(a => AppActions.register(a, () => openDcLotsScreen()));
  AppActions.register('open-txn', ({ id }) => { if (id) openTxnDetail(id); });
  AppActions.register('toggle-paid', ({ id }) => { if (id) toggleTxnReceived(id); });
  AppActions.register('toggle-ready', ({ id }) => { if (id) toggleTxnReady(id); });
  AppActions.register('share-bill-img', ({ id }) => { if (id) quickShareBillImage(id); });
  AppActions.register('send-ready-msg', ({ id }) => { if (id) sendReadyWhatsApp(id); });
  AppActions.register('sync-issue', ({ id }) => { if (id) openSyncIssueModal(id); });
  AppActions.register('filter-txns', () => {
    filtersOpen = !filtersOpen;
    syncFilterDrawerUI();
    if (filtersOpen) {
      const drawer = document.getElementById('pos-filter-drawer');
      if (drawer) drawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });

  window.AppTodaySummary = {
    isVisible: () => showTodayStrip,
    setVisible: (val) => {
      showTodayStrip = Boolean(val);
      localStorage.setItem(SHOW_TODAY_KEY, showTodayStrip ? '1' : '0');
      const el = document.getElementById('pos-today-summary');
      if (el) el.classList.toggle('is-hidden', !showTodayStrip);
    },
    toggle: () => {
      window.AppTodaySummary.setVisible(!showTodayStrip);
      return showTodayStrip;
    }
  };

  window.AppDcBarToggle = {
    isVisible: () => showDcBar,
    setVisible: (val) => {
      showDcBar = Boolean(val);
      localStorage.setItem(SHOW_DC_BAR_KEY, showDcBar ? '1' : '0');
      const el = document.getElementById('dc-home-bar');
      if (el) el.classList.toggle('is-hidden', !showDcBar);
    },
    toggle: () => {
      window.AppDcBarToggle.setVisible(!showDcBar);
      return showDcBar;
    }
  };

  mountPosContainer();
  renderTransactions();

  const listenMetaDoc = (docId, cb) => {
    if (window.AppDB && AppDB.metaSync && typeof AppDB.metaSync.onDoc === 'function') {
      return AppDB.metaSync.onDoc(docId, cb);
    }
    return AppDB.collections.meta.doc(docId).onSnapshot(cb, () => {});
  };

  // Live Firestore sync: branding (logo + shop address/phone)
  listenMetaDoc('branding', (doc) => {
    if (!doc.exists) return;
    const d = doc.data() || {};
    if (typeof d.logo === 'string') {
      window.AppBranding.logo = d.logo;
      if (d.logo) localStorage.setItem(LOGO_CACHE_KEY, d.logo);
      else localStorage.removeItem(LOGO_CACHE_KEY);
    }
    if (typeof d.shopName === 'string' && d.shopName.trim()) window.AppBranding.shopName = d.shopName.trim();
    if (typeof d.address === 'string' && d.address.trim()) window.AppBranding.address = d.address.trim();
    if (typeof d.phone === 'string' && d.phone.trim()) window.AppBranding.phone = d.phone.trim();
    if (typeof d.email === 'string' && d.email.trim()) window.AppBranding.email = d.email.trim();
    if (typeof d.signLabel === 'string' && d.signLabel.trim()) window.AppBranding.signLabel = d.signLabel.trim();
    if (typeof d.upiId === 'string') window.AppBranding.upiId = d.upiId.trim();
    if (typeof d.qrImage === 'string') window.AppBranding.qrImage = d.qrImage;
    if (typeof d.signature === 'string') window.AppBranding.signature = d.signature;
    if (typeof d.terms === 'string') window.AppBranding.terms = d.terms;
    if (typeof d.readyMsgTemplate === 'string' && d.readyMsgTemplate.trim()) {
      window.AppBranding.readyMsgTemplate = d.readyMsgTemplate;
    }
    if (typeof d.billMsgTemplate === 'string' && d.billMsgTemplate.trim()) {
      window.AppBranding.billMsgTemplate = d.billMsgTemplate;
    }
    if (typeof d.billShareMode === 'string' && d.billShareMode.trim()) {
      window.AppBranding.billShareMode = d.billShareMode.trim();
    }
    if (typeof d.remindMsgTemplate === 'string' && d.remindMsgTemplate.trim()) {
      window.AppBranding.remindMsgTemplate = d.remindMsgTemplate;
    }
    if (typeof d.remindImage === 'string') {
      window.AppBranding.remindImage = d.remindImage;
    }
    if (typeof d.remindShareMode === 'string' && d.remindShareMode.trim()) {
      window.AppBranding.remindShareMode = d.remindShareMode.trim();
    }
    persistBrandingCache();
    refreshPosUI();
  });

  // Live Firestore sync: Shops / Outlets list & default
  listenMetaDoc('outlets', (doc) => {
    if (!doc.exists) return;
    const d = doc.data() || {};
    if (Array.isArray(d.list) && d.list.length) {
      window.AppOutlets.list = Array.from(new Set(d.list.map(x => caps(x).trim()).filter(Boolean)));
    }
    if (typeof d.defaultOutlet === 'string' && d.defaultOutlet.trim()) {
      window.AppOutlets.defaultOutlet = caps(d.defaultOutlet).trim();
    }
    try {
      localStorage.setItem(OUTLETS_CACHE_KEY, JSON.stringify({
        list: window.AppOutlets.list,
        defaultOutlet: window.AppOutlets.defaultOutlet
      }));
    } catch {}
    renderHomeOutletFilters();
  });

  // Live Firestore sync: per-outlet sequential token counters
  listenMetaDoc('counters', (doc) => {
    if (!doc.exists) return;
    const d = doc.data() || {};
    window.AppCounters.lastBillNo = Number(d.lastBillNo) || 0;
    window.AppCounters.byOutlet = (d.byOutlet && typeof d.byOutlet === 'object') ? { ...d.byOutlet } : {};
    if (d.tokenMode === 'PER_OUTLET' || d.tokenMode === 'SHARED') {
      window.AppCounters.tokenMode = d.tokenMode;
    }
  });

  // Smart Live Firestore sync: last 60 days + ALL unpaid/partial + ALL unlinked advances
  if (AppDB.txnsSync) {
    AppDB.txnsSync.onChange(() => refreshPosUI(), () => showToast('Could not load transactions'));
  } else {
    AppDB.collections.txns.onSnapshot((snap) => {
      window.AppTxns = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      refreshPosUI();
    }, () => showToast('Could not load transactions'));
  }

  // Live Firestore sync: Dryclean Partners & Lots
  listenMetaDoc('dc_partners', (doc) => {
    if (!doc.exists) return;
    const d = doc.data() || {};
    if (Array.isArray(d.list) && d.list.length) {
      dcPartners = Array.from(new Set(d.list.map(x => caps(x).trim()).filter(Boolean)));
      try { localStorage.setItem(DC_PARTNERS_CACHE, JSON.stringify(dcPartners)); } catch {}
    }
  });

  if (AppDB.dcLotsSync) {
    AppDB.dcLotsSync.onChange(() => {
      dcLoadErrorShown = false;
      refreshDcUI();
      renderTransactions();
    }, (err) => {
      if (!dcLoadErrorShown) {
        dcLoadErrorShown = true;
        showToast(dcErrMsg(err, 'Could not load Dryclean Lots'));
      }
    });
  } else {
    dcLotsCol().onSnapshot((snap) => {
      dcLoadErrorShown = false;
      window.AppDcLots = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      refreshDcUI();
      renderTransactions();
    }, (err) => {
      if (!dcLoadErrorShown) {
        dcLoadErrorShown = true;
        showToast(dcErrMsg(err, 'Could not load Dryclean Lots'));
      }
    });
  }

  setTimeout(relabelAddTxnButton, 250);
  setTimeout(relabelAddTxnButton, 1200);
})();
