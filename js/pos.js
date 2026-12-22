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

  window.AppBranding = {
    logo: localStorage.getItem(LOGO_CACHE_KEY) || '',
    shopName: cachedShop.shopName || 'Professional Laundrywala',
    address: cachedShop.address || '',
    phone: cachedShop.phone || ''
  };
  window.AppCounters = window.AppCounters || { lastBillNo: 0 };

  let txnFilter = 'ALL';
  let activeTxnId = null;
  let searchBound = false;
  const togglingIds = new Set();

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
      .pos-filters { display: flex; gap: 6px; overflow-x: auto; margin-bottom: 12px; padding-bottom: 2px; }
      .txn-card { cursor: pointer; padding: 12px 14px; margin-bottom: 10px; }
      .txn-card:active { transform: scale(0.99); }
      .txn-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
      .txn-party { font-size: 14.5px; font-weight: 600; color: var(--brand-navy, #062C54); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .txn-amt { font-size: 15px; font-weight: 700; color: var(--brand-navy, #062C54); white-space: nowrap; }
      .txn-amt.pay { color: #047857; }
      .txn-mid { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 7px; font-size: 11.5px; color: #64748b; }
      .txn-tok-pill { font-weight: 700; color: var(--brand-navy, #062C54); }
      .txn-badge { font-size: 9.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px; letter-spacing: 0.04em; }
      .txn-badge.PAID { background: #dcfce7; color: #15803d; }
      .txn-badge.UNPAID { background: #ffe4e6; color: #be123c; }
      .txn-badge.PARTIAL { background: #fef3c7; color: #b45309; }
      .txn-badge.PAYMENT { background: var(--brand-teal-light, #E0F7FA); color: #006978; }
      .txn-bal-line { margin-top: 5px; font-size: 11.5px; color: #be123c; font-weight: 600; }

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
        background: #fef3c7; border-color: #fcd34d; color: #b45309;
      }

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
      .pos-cat-bar { display: flex; gap: 6px; overflow-x: auto; padding: 8px 0 6px; }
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

      /* Totals & Payment */
      .pos-tot-line { display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: #475569; margin-bottom: 7px; gap: 8px; }
      .pos-tot-line.grand { font-size: 17px; font-weight: 700; color: var(--brand-navy, #062C54); border-top: 1px dashed var(--brand-border, #DCECEF); padding-top: 9px; margin-top: 4px; }
      .pos-pay-tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 10px 0; }
      .pos-ptab { height: 38px; border-radius: 10px; border: 1.5px solid var(--brand-border, #DCECEF); background: #fff; color: var(--brand-navy, #062C54); font-family: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer; }
      .pos-ptab.active.UNPAID { background: #be123c; border-color: #be123c; color: #fff; }
      .pos-ptab.active.PARTIAL { background: #d97706; border-color: #d97706; color: #fff; }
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
      .pos-det-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .pos-wa-btn {
        grid-column: 1 / -1; height: 44px; border: none; border-radius: 11px;
        background: #16a34a; color: #fff; font-family: inherit; font-size: 14px; font-weight: 600; cursor: pointer;
      }
      .pos-collect-btn {
        grid-column: 1 / -1; height: 44px; border: none; border-radius: 11px;
        background: var(--brand-teal, #0097A7); color: #fff; font-family: inherit; font-size: 14px; font-weight: 600; cursor: pointer;
      }
      .pos-shop-edit-link {
        display: inline-block; margin-top: 6px; background: none; border: 1px dashed #7FA8B4;
        border-radius: 7px; padding: 3px 9px; font-family: inherit; font-size: 11px; font-weight: 600;
        color: var(--brand-teal, #0097A7); cursor: pointer;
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
    return 0;
  }
  function parseTokenNum(val) {
    const s = String(val == null ? '' : val).trim();
    if (!/^\d+$/.test(s)) return null;
    const n = parseInt(s, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  function getMaxExistingTokenNum() {
    let maxN = 0;
    window.AppTxns.forEach(t => {
      if (t.type === 'PAYMENT') return;
      const n = parseTokenNum(t.tokenNo);
      if (n && n > maxN) maxN = n;
    });
    return maxN;
  }
  function getSuggestedNextToken() {
    const base = Math.max(Number(window.AppCounters.lastBillNo) || 0, getMaxExistingTokenNum());
    return base > 0 ? base + 1 : null;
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

  async function allocateTokenOnSave(enteredText, manuallyEdited, isEdit) {
    const ref = AppDB.collections.meta.doc('counters');
    const localMax = getMaxExistingTokenNum();
    const cleaned = String(enteredText || '').trim();
    const parsed = parseTokenNum(cleaned);

    if (isEdit) {
      if (parsed) {
        try {
          await AppDB.db.runTransaction(async (tx) => {
            const doc = await tx.get(ref);
            const dbLast = doc.exists ? (Number(doc.data().lastBillNo) || 0) : 0;
            const nextMax = Math.max(dbLast, localMax, parsed);
            tx.set(ref, { lastBillNo: nextMax, updatedAt: AppDB.serverTimestamp() }, { merge: true });
          });
          window.AppCounters.lastBillNo = Math.max(Number(window.AppCounters.lastBillNo) || 0, localMax, parsed);
        } catch {}
      }
      return cleaned;
    }

    if (cleaned && manuallyEdited) {
      if (parsed) {
        try {
          await AppDB.db.runTransaction(async (tx) => {
            const doc = await tx.get(ref);
            const dbLast = doc.exists ? (Number(doc.data().lastBillNo) || 0) : 0;
            const nextMax = Math.max(dbLast, localMax, parsed);
            tx.set(ref, { lastBillNo: nextMax, updatedAt: AppDB.serverTimestamp() }, { merge: true });
          });
          window.AppCounters.lastBillNo = Math.max(Number(window.AppCounters.lastBillNo) || 0, localMax, parsed);
        } catch {}
      }
      return cleaned;
    }

    try {
      const assigned = await AppDB.db.runTransaction(async (tx) => {
        const doc = await tx.get(ref);
        const dbLast = doc.exists ? (Number(doc.data().lastBillNo) || 0) : 0;
        const base = Math.max(dbLast, localMax);
        const next = base > 0 ? base + 1 : 0;
        if (next > 0) {
          tx.set(ref, { lastBillNo: next, updatedAt: AppDB.serverTimestamp() }, { merge: true });
        }
        return next;
      });
      if (assigned > 0) {
        window.AppCounters.lastBillNo = assigned;
        return String(assigned);
      }
    } catch {}
    return cleaned;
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
        if (!confirm('This bill is linked to a Take Payment entry. Mark it Not Received anyway? (Delete the payment entry in Party Statement to fully reopen balance.)')) return;
      }
      nextPaid = 0;
      nextStatus = 'UNPAID';
      nextMode = 'Unpaid';
    } else {
      if (curStatus === 'PARTIAL') {
        if (!confirm(`Mark full ${fmtRs(total)} as Received? (Currently ${fmtRs(prevPaid)} paid)`)) return;
      }
      nextPaid = total;
      nextStatus = 'PAID';
      nextMode = (txn.paymentMode && txn.paymentMode !== 'Unpaid') ? txn.paymentMode : 'Received';
    }

    togglingIds.add(txnId);
    try {
      await AppDB.collections.txns.doc(txnId).update({
        paid: nextPaid,
        balance: round2(total - nextPaid),
        status: nextStatus,
        paymentMode: nextMode,
        expireAt: safeExpireAt(total, nextPaid, nextStatus),
        updatedBy: role,
        updatedAt: AppDB.serverTimestamp()
      });
      showToast(nextStatus === 'PAID' ? `${label} marked Received` : `${label} marked Not Received`);
    } catch {
      showToast('Failed to update status');
    } finally {
      togglingIds.delete(txnId);
    }
  }

  function openShopInfoModal() {
    const b = window.AppBranding;
    const bg = document.createElement('div');
    bg.className = 'pos-modal-bg';
    bg.innerHTML = `
      <form class="pos-modal" id="si-form">
        <h4>Shop Bill Details <button type="button" id="si-x" style="border:none;background:none;font-size:18px;cursor:pointer;color:#64748b;">✕</button></h4>
        <div class="field"><label>Shop Name *</label><input type="text" id="si-name" class="pos-input" value="${esc(b.shopName || 'Professional Laundrywala')}" required /></div>
        <div class="field"><label>Shop Address</label><input type="text" id="si-addr" class="pos-input" placeholder="Shop no., landmark, area, city" value="${esc(b.address || '')}" /></div>
        <div class="field"><label>Shop Phone Number</label><input type="tel" id="si-phone" class="pos-input" placeholder="e.g. 98XXXXXXXX" value="${esc(b.phone || '')}" /></div>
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

    bg.querySelector('#si-form').onsubmit = async (e) => {
      e.preventDefault();
      if (!AppDB.requireOnline()) return;
      const shopName = bg.querySelector('#si-name').value.trim() || 'Professional Laundrywala';
      const address = bg.querySelector('#si-addr').value.trim();
      const phone = bg.querySelector('#si-phone').value.trim();

      const btn = bg.querySelector('#si-save');
      btn.disabled = true;
      btn.textContent = 'Saving...';
      try {
        await AppDB.collections.meta.doc('branding').set(
          { shopName, address, phone, updatedAt: AppDB.serverTimestamp() },
          { merge: true }
        );
        window.AppBranding.shopName = shopName;
        window.AppBranding.address = address;
        window.AppBranding.phone = phone;
        localStorage.setItem(SHOP_CACHE_KEY, JSON.stringify({ shopName, address, phone }));
        close();
        showToast('Shop details saved');
        refreshPosUI();
      } catch {
        btn.disabled = false;
        btn.textContent = 'Save Details';
        showToast('Failed to save shop details');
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
      <div class="card pos-summary role-hide-staff" id="pos-today-summary">
        <div>
          <div class="pos-sum-label">Today's Billed</div>
          <div class="pos-sum-val" id="pos-sum-billed">₹ 0</div>
        </div>
        <div>
          <div class="pos-sum-label">Today's Collected</div>
          <div class="pos-sum-val" id="pos-sum-collected">₹ 0</div>
        </div>
      </div>
      <div class="pos-filters" id="pos-txn-filters">
        <button type="button" class="f-chip active" data-tf="ALL">All</button>
        <button type="button" class="f-chip" data-tf="UNPAID">Not Received</button>
        <button type="button" class="f-chip" data-tf="PARTIAL">Partial</button>
        <button type="button" class="f-chip" data-tf="PAID">Received</button>
        <button type="button" class="f-chip" data-tf="PAYMENT">Payments</button>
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
      document.querySelectorAll('#pos-txn-filters .f-chip').forEach(b => b.classList.remove('active'));
      chip.classList.add('active');
      renderTransactions();
    });

    bindSearch();
    return true;
  }

  function bindSearch() {
    if (searchBound) return;
    const inp = findHomeSearchInput();
    if (!inp) return;
    inp.addEventListener('input', renderTransactions);
    searchBound = true;
  }

  function renderTransactions() {
    if (!mountPosContainer()) return;
    const listEl = document.getElementById('pos-txn-list');
    const searchInp = findHomeSearchInput();
    const q = (searchInp ? searchInp.value : '').trim().toLowerCase();

    const today = todayLocal();
    let todayBilled = 0;
    let todayCollected = 0;

    const sorted = window.AppTxns.slice().sort((a, b) => {
      const da = toYmd(a.date || a.createdAt);
      const db = toYmd(b.date || b.createdAt);
      if (da !== db) return db.localeCompare(da);
      return tsMs(b) - tsMs(a);
    });

    const { billLinkedUsed } = fallbackComputeLinkedCredits(sorted);
    sorted.forEach(t => {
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
      const isPay = t.type === 'PAYMENT';
      const st = isPay ? 'PAYMENT' : (t.status || deriveStatus(Number(t.total || 0), Number(t.paid || 0)));
      if (txnFilter !== 'ALL' && st !== txnFilter) return false;
      if (!q) return true;
      const itemNames = Array.isArray(t.items) ? t.items.map(i => i.name).join(' ') : '';
      return (t.partyName || '').toLowerCase().includes(q) ||
        String(t.tokenNo || '').toLowerCase().includes(q) ||
        (t.note || '').toLowerCase().includes(q) ||
        (t.paymentMode || '').toLowerCase().includes(q) ||
        itemNames.toLowerCase().includes(q);
    });

    if (!filtered.length) {
      listEl.innerHTML = `
        <div class="card empty-state" style="padding:26px 14px;text-align:center;">
          <p style="margin:0;font-weight:600;color:var(--brand-navy,#062C54);">${sorted.length ? 'No matching transactions' : 'No transactions yet'}</p>
          <small style="color:#64748b;">${sorted.length ? 'Try another search or filter' : 'Tap "Add New Sale" to create your first bill'}</small>
        </div>`;
      return;
    }

    listEl.innerHTML = filtered.map(t => {
      const isPay = t.type === 'PAYMENT';
      const ymd = toYmd(t.date || t.createdAt);
      if (isPay) {
        return `
          <article class="card txn-card" data-action="open-txn" data-id="${esc(t.id)}">
            <div class="txn-top">
              <div class="txn-party">${esc(caps(t.partyName || 'CUSTOMER'))}</div>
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
      if (t.tokenNo) metaParts.push(`<span class="txn-tok-pill">${esc(caps(t.tokenNo))}</span>`);
      metaParts.push(fmtDate(ymd));
      if (itemCount) metaParts.push(`${round2(itemCount)} pcs`);

      let statusControl = '';
      if (total <= 0.01) {
        statusControl = `<span class="txn-badge PAID">PAID</span>`;
      } else if (st === 'PAID') {
        statusControl = `<button type="button" class="txn-toggle-btn is-paid" data-action="toggle-paid" data-id="${esc(t.id)}">✓ Received</button>`;
      } else if (st === 'PARTIAL') {
        statusControl = `<button type="button" class="txn-toggle-btn is-partial" data-action="toggle-paid" data-id="${esc(t.id)}">◐ Partial</button>`;
      } else {
        statusControl = `<button type="button" class="txn-toggle-btn" data-action="toggle-paid" data-id="${esc(t.id)}">○ Not Received</button>`;
      }

      return `
        <article class="card txn-card" data-action="open-txn" data-id="${esc(t.id)}">
          <div class="txn-top">
            <div class="txn-party">${esc(caps(t.partyName || 'CUSTOMER'))}</div>
            <div class="txn-amt">${fmtRs(total)}</div>
          </div>
          <div class="txn-mid">
            <span>${metaParts.join(' • ')}</span>
            ${statusControl}
          </div>
          ${st === 'PARTIAL' && bal > 0.01 ? `<div class="txn-bal-line">Paid ${fmtRs(paid)} • Due: ${fmtRs(bal)}</div>` : ''}
        </article>`;
    }).join('');
  }

  function openQuickPartyModal(onSaved) {
    const bg = document.createElement('div');
    bg.className = 'pos-modal-bg';
    bg.innerHTML = `
      <form class="pos-modal" id="qp-form">
        <h4>New Customer <button type="button" id="qp-x" style="border:none;background:none;font-size:18px;cursor:pointer;color:#64748b;">✕</button></h4>
        <div class="field"><label>Customer Name *</label><input type="text" id="qp-name" data-caps="1" autocapitalize="characters" class="pos-input" placeholder="E.G. AMIT KULKARNI" required /></div>
        <div class="field"><label>Phone Number</label><input type="tel" id="qp-phone" class="pos-input" maxlength="13" placeholder="10-digit mobile" /></div>
        <div class="field"><label>Flat / Wing &amp; Society</label><input type="text" id="qp-addr" data-caps="1" autocapitalize="characters" class="pos-input" placeholder="FLAT, WING & SOCIETY" /></div>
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
      const address = caps(bg.querySelector('#qp-addr').value.trim());
      if (!name) return;

      const btn = bg.querySelector('#qp-save');
      btn.disabled = true;
      btn.textContent = 'Saving...';
      try {
        const data = { name, phone, address, openingBalance: 0, notes: '', createdAt: AppDB.serverTimestamp(), updatedAt: AppDB.serverTimestamp() };
        const ref = await AppDB.collections.parties.add(data);
        const created = { id: ref.id, ...data };
        if (!window.AppParties.find(p => p.id === ref.id)) {
          window.AppParties.push(created);
          window.AppParties.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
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

  function buildBillWaText(txn, isNewDraft = false) {
    const b = window.AppBranding;
    const total = round2(txn.total || 0);
    const paid = round2(txn.paid || 0);
    const bal = round2(total - paid);
    const { prevBal, overallBal, unpaidTokens } = getPrevBalanceInfo(txn, isNewDraft);
    const combined = round2(prevBal + bal);

    const lines = [`*${b.shopName || 'Professional Laundrywala'}*`];
    if (b.address) lines.push(b.address);
    if (b.phone) lines.push(`Ph: ${b.phone}`);
    lines.push(``);
    if (txn.tokenNo) lines.push(`*${caps(txn.tokenNo)}*`);
    lines.push(`Date: ${fmtDate(toYmd(txn.date || txn.createdAt))}`);
    lines.push(`Customer: ${caps(txn.partyName || 'CUSTOMER')}`);
    lines.push(`----------------------------`);
    if (Array.isArray(txn.items)) {
      txn.items.forEach(i => {
        const lineAmt = round2(i.amount != null ? i.amount : i.qty * i.rate);
        lines.push(`${caps(i.name)} (${round2(i.qty)} × ₹${round2(i.rate)}) = ₹${lineAmt}`);
      });
    }
    lines.push(`----------------------------`);
    if (round2(txn.discount || 0) > 0) {
      lines.push(`Subtotal: ${fmtRs(txn.subtotal || total)}`);
      lines.push(`Discount: -${fmtRs(txn.discount)}`);
    }
    lines.push(`*Total: ${fmtRs(total)}*`);
    lines.push(`Paid: ${fmtRs(paid)}`);
    if (bal > 0.01) lines.push(`Current Bill Due: ${fmtRs(bal)}`);
    else lines.push(`Current Bill: PAID`);

    if (Math.abs(prevBal) > 0.01) {
      lines.push(``);
      const tokStr = unpaidTokens.length ? ` (${unpaidTokens.join(', ')})` : '';
      if (prevBal > 0.01) {
        lines.push(`Previous Unpaid${tokStr}: ${fmtRs(prevBal)}`);
      } else {
        lines.push(`Previous Advance: -${fmtRs(prevBal)}`);
      }
      lines.push(`*Total Payable: ${combined < 0 ? '-' : ''}${fmtRs(combined)}*`);
    }
    if (!isNewDraft && Math.abs(overallBal - combined) > 0.01) {
      lines.push(`Overall Pending: ${overallBal < 0 ? '-' : ''}${fmtRs(overallBal)}`);
    }
    lines.push(``, `Thank you for choosing ${b.shopName || 'Professional Laundrywala'}!`);
    return lines.join('\n');
  }

  function openPosForm(txn = null) {
    const isEdit = Boolean(txn);
    if (isEdit && !canEditTxn(txn)) {
      showToast('Permission denied');
      return;
    }

    const suggestedNum = !isEdit ? getSuggestedNextToken() : null;
    const initialToken = isEdit ? String(txn.tokenNo || '') : (suggestedNum ? String(suggestedNum) : '');

    const state = {
      partyId: txn ? (txn.partyId || '') : '',
      partyName: txn ? caps(txn.partyName || '') : '',
      partyPhone: txn ? (txn.partyPhone || '') : '',
      tokenNo: initialToken,
      tokenManuallyEdited: false,
      date: txn ? toYmd(txn.date || txn.createdAt) : todayLocal(),
      items: txn && Array.isArray(txn.items) ? txn.items.map(i => ({ ...i })) : [],
      discount: txn ? round2(txn.discount || 0) : 0,
      payTab: txn ? (txn.status || deriveStatus(round2(txn.total || 0), round2(txn.paid || 0))) : 'UNPAID',
      paidInput: txn ? round2(txn.paid || 0) : 0,
      paymentMode: txn && txn.paymentMode && txn.paymentMode !== 'Unpaid' && txn.paymentMode !== 'Received' ? txn.paymentMode : 'UPI',
      note: txn ? (txn.note || '') : '',
      cat: 'ALL',
      itemQ: ''
    };

    const categories = ['ALL', ...Array.from(new Set(window.AppItems.map(i => i.category).filter(Boolean)))];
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
        <div class="pos-row2">
          <div>
            <label class="pos-field-label" for="pos-date">Date</label>
            <input type="date" id="pos-date" class="pos-input" value="${state.date}" />
          </div>
          <div>
            <label class="pos-field-label" for="pos-token">Token No. ${suggestedNum ? '(Auto +1)' : '(Set once)'}</label>
            <input type="text" inputmode="numeric" id="pos-token" data-caps="1" autocapitalize="characters" class="pos-input" placeholder="${suggestedNum ? String(suggestedNum) : 'E.G. 1634'}" value="${esc(caps(state.tokenNo))}" style="font-weight:700;" />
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
          <input type="search" id="pos-item-search" class="pos-input" placeholder="Search item name or code..." />
          <div class="pos-cat-bar" id="pos-cat-bar">
            ${categories.map(c => `<button type="button" class="f-chip ${c === 'ALL' ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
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
            <button type="button" class="pos-ptab UNPAID ${state.payTab === 'UNPAID' ? 'active' : ''}" data-pt="UNPAID">Not Received</button>
            <button type="button" class="pos-ptab PARTIAL ${state.payTab === 'PARTIAL' ? 'active' : ''}" data-pt="PARTIAL">Partial</button>
            <button type="button" class="pos-ptab PAID ${state.payTab === 'PAID' ? 'active' : ''}" data-pt="PAID">Received</button>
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

    const getSubtotal = () => round2(state.items.reduce((s, it) => s + round2(it.qty * it.rate), 0));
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
      const q = state.itemQ.trim().toLowerCase();
      const rows = window.AppItems.filter(it => {
        const catOk = state.cat === 'ALL' || it.category === state.cat;
        const qOk = !q ||
          (it.name || '').toLowerCase().includes(q) ||
          (it.code || '').toLowerCase().includes(q) ||
          (it.category || '').toLowerCase().includes(q);
        return catOk && qOk;
      });
      if (!rows.length) {
        grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:#64748b;font-size:12.5px;padding:12px 4px;">${window.AppItems.length ? 'No matching items' : 'No rate list items yet — use + Custom Item'}</div>`;
        return;
      }
      grid.innerHTML = rows.map(it => {
        const inCart = state.items.find(c => c.itemId === it.id);
        return `
          <button type="button" class="pos-pick-tile ${inCart ? 'in-cart' : ''}" data-iid="${esc(it.id)}">
            ${inCart ? `<span class="pos-pick-badge">${round2(inCart.qty)}</span>` : ''}
            <div class="pos-pick-name">${esc(caps(it.name))}</div>
            <div class="pos-pick-price">₹ ${Number(it.price || 0)}${it.code ? ` · ${esc(caps(it.code))}` : ''}</div>
          </button>`;
      }).join('');
      grid.querySelectorAll('.pos-pick-tile').forEach(btn => {
        btn.onclick = () => {
          const it = window.AppItems.find(x => x.id === btn.dataset.iid);
          if (!it) return;
          const existing = state.items.find(c => c.itemId === it.id);
          if (existing) existing.qty = round2(Number(existing.qty) + 1);
          else state.items.push({ itemId: it.id, name: it.name, category: it.category || '', code: it.code || '', rate: Number(it.price || 0), qty: 1 });
          renderItemResults();
          renderCart();
          renderTotals();
        };
      });
    }

    function renderCart() {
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
            <div class="pos-cart-rate-wrap">₹ <input type="number" class="pos-mini-rate" min="0" step="any" value="${it.rate}" data-act="rate" /> each</div>
          </div>
          <div class="pos-qty-ctrl">
            <button type="button" class="pos-qty-btn" data-act="dec">−</button>
            <input type="number" class="pos-qty-inp" min="0.1" step="any" value="${it.qty}" data-act="qty" />
            <button type="button" class="pos-qty-btn" data-act="inc">+</button>
          </div>
          <div class="pos-cart-amt">
            <span class="pos-amt-val">${fmtRs(round2(it.qty * it.rate))}</span>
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
        row.querySelector('[data-act="qty"]').onchange = (e) => {
          const v = Number(e.target.value);
          if (!v || v <= 0) state.items.splice(idx, 1);
          else item.qty = round2(v);
          renderItemResults(); renderCart(); renderTotals();
        };
        row.querySelector('[data-act="rate"]').oninput = (e) => {
          item.rate = Math.max(0, round2(e.target.value || 0));
          const amtSpan = row.querySelector('.pos-amt-val');
          if (amtSpan) amtSpan.textContent = fmtRs(round2(item.qty * item.rate));
          renderTotals();
        };
      });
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

    async function handleSave(mode) {
      if (!AppDB.requireOnline()) return;
      if (!state.partyId && !state.partyName) {
        showToast('Please select a customer');
        return;
      }
      if (!state.items.length) {
        showToast('Please add at least one item');
        return;
      }
      if (!isEdit && !suggestedNum && !state.tokenNo) {
        showToast('Enter starting token number once (e.g. 1634)');
        const tokInp = document.getElementById('pos-token');
        if (tokInp) tokInp.focus();
        return;
      }

      const btnSave = document.getElementById('pos-save-btn');
      const btnNew = document.getElementById('pos-save-new-btn');
      btnSave.disabled = true;
      btnNew.disabled = true;
      if (mode === 'new') btnNew.textContent = 'Saving...';
      else btnSave.textContent = 'Saving...';

      const subtotal = getSubtotal();
      const discount = Math.max(0, Math.min(subtotal, round2(state.discount || 0)));
      const total = round2(subtotal - discount);
      const paid = getPaid();
      const balance = round2(total - paid);
      const status = deriveStatus(total, paid);
      const paymentMode = paid > 0.01 ? state.paymentMode : 'Unpaid';
      const role = (window.AppUser && window.AppUser.role) || 'Staff';

      try {
        const tokenNo = await allocateTokenOnSave(state.tokenNo, state.tokenManuallyEdited, isEdit);
        const liveParty = window.AppParties.find(p => p.id === state.partyId);
        const payload = {
          type: 'SALE',
          tokenNo: caps(tokenNo || ''),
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

        if (isEdit) {
          await AppDB.collections.txns.doc(txn.id).update(payload);
          const idx = window.AppTxns.findIndex(t => t.id === txn.id);
          if (idx >= 0) window.AppTxns[idx] = { ...window.AppTxns[idx], ...payload };
          showToast(tokenNo ? `${tokenNo} updated` : 'Updated');
        } else {
          payload.source = 'POS';
          payload.createdBy = role;
          payload.createdAt = AppDB.serverTimestamp();
          const ref = await AppDB.collections.txns.add(payload);
          if (!window.AppTxns.find(t => t.id === ref.id)) {
            window.AppTxns.push({ id: ref.id, ...payload });
          }
          showToast(tokenNo ? `${tokenNo} saved` : 'Saved');
        }

        if (mode === 'new') {
          activeTxnId = null;
          openPosForm(null);
        } else {
          goHomeTxnTab();
        }
      } catch {
        btnSave.disabled = false;
        btnNew.disabled = false;
        btnSave.textContent = isEdit ? 'Update' : 'Save';
        btnNew.textContent = 'Save & New';
        showToast('Failed to save');
      }
    }

    document.getElementById('pos-back-btn').onclick = () => {
      if (isEdit && activeTxnId === txn.id) openTxnDetail(txn.id);
      else goHomeTxnTab();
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
        const wa = waDigits(phone);
        const txt = encodeURIComponent(buildBillWaText(draftTxn, !isEdit));
        window.open(`https://wa.me/${wa}?text=${txt}`, '_blank', 'noopener');
      };
    }

    document.getElementById('pos-date').onchange = (e) => { state.date = e.target.value || todayLocal(); };
    document.getElementById('pos-token').oninput = (e) => {
      state.tokenNo = caps(e.target.value.trim());
      state.tokenManuallyEdited = (state.tokenNo !== initialToken);
    };
    document.getElementById('pos-note').oninput = (e) => { state.note = caps(e.target.value); };
    document.getElementById('pos-disc').oninput = (e) => { state.discount = Math.max(0, round2(e.target.value || 0)); renderTotals(); };
    document.getElementById('pos-item-search').oninput = (e) => { state.itemQ = e.target.value; renderItemResults(); };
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
        await AppDB.collections.txns.doc(txn.id).update({
          paid: newPaid,
          balance: newBal,
          status: newStatus,
          paymentMode: mode,
          expireAt: safeExpireAt(total, newPaid, newStatus),
          updatedBy: (window.AppUser && window.AppUser.role) || 'Staff',
          updatedAt: AppDB.serverTimestamp()
        });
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
    const txn = window.AppTxns.find(t => t.id === txnId);
    if (!txn) { activeTxnId = null; AppActions.closeScreen(); return; }
    activeTxnId = txnId;

    const isPay = txn.type === 'PAYMENT';
    const allowEdit = !isPay && canEditTxn(txn);
    const allowDel = can('deleteTxn');
    const allowWa = !isPay && can('sendMessages');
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
            ${txn.partyId ? `<button type="button" class="btn-primary" id="td-party-btn" style="grid-column:${allowDel ? 'span 1' : '1/-1'};">Open Party</button>` : ''}
            ${allowDel ? `<button type="button" class="btn-danger" id="td-del-btn">Delete</button>` : ''}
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
        <div class="pos-rcpt">
          <div class="pos-rcpt-head">
            ${logoSrc ? `<img class="pos-rcpt-logo" src="${logoSrc}" alt="Logo" />` : ''}
            <h3>${esc(b.shopName || 'Professional Laundrywala')}</h3>
            ${b.address || b.phone ? `<div class="pos-rcpt-shopmeta">${b.address ? esc(b.address) : ''}${b.address && b.phone ? '<br>' : ''}${b.phone ? 'Ph: ' + esc(b.phone) : ''}</div>` : ''}
            ${allowShopEdit ? `<button type="button" class="pos-shop-edit-link" id="td-shop-edit">${b.address || b.phone ? 'Edit Shop Info' : '+ Add Shop Address & Phone'}</button>` : ''}
            <div style="margin-top:6px;">
              ${txn.tokenNo ? `<span class="pos-rcpt-tok">${esc(caps(txn.tokenNo))}</span>` : ''}
            </div>
            <div style="font-size:12px;color:#64748b;margin-top:5px;">
              ${fmtDate(ymd)} &nbsp;<span class="txn-badge ${status}">${status === 'PAID' ? 'RECEIVED' : (status === 'UNPAID' ? 'NOT RECEIVED' : 'PARTIAL')}</span>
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
                : `<tr><td colspan="3" style="text-align:center;color:#64748b;">No line items</td></tr>`}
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
                <span>Total Payable</span>
                <span>${combined < 0 ? '-' : ''}${fmtRs(combined)}</span>
              </div>
            </div>` : ''}

          ${Math.abs(overallBal - combined) > 0.01 ? `
            <div class="pos-tot-line" style="margin-top:8px;font-size:11.5px;color:#475569;">
              <span>Overall Pending (all bills)</span>
              <strong style="color:${overallBal > 0.01 ? '#be123c' : '#047857'};">${overallBal < 0 ? '-' : ''}${fmtRs(overallBal)}</strong>
            </div>` : ''}

          ${txn.note ? `<div style="font-size:11.5px;color:#475569;margin-top:8px;padding-top:8px;border-top:1px dashed #cbd5e1;"><strong>Note:</strong> ${esc(caps(txn.note))}</div>` : ''}
          ${txn.createdBy ? `<div style="font-size:10.5px;color:#94a3b8;margin-top:6px;">Added by ${esc(txn.createdBy)}${txn.updatedBy ? ` • Updated by ${esc(txn.updatedBy)}` : ''}</div>` : ''}
        </div>

        <div class="pos-det-actions">
          ${bal > 0.01 ? `<button type="button" class="pos-collect-btn" id="td-collect-btn">Collect Balance (${fmtRs(bal)})</button>` : ''}
          ${allowEdit ? `<button type="button" class="btn-primary" id="td-edit-btn">Edit</button>` : ''}
          ${allowDel ? `<button type="button" class="btn-danger" id="td-del-btn">Delete</button>` : ''}
          ${allowWa ? `<button type="button" class="pos-wa-btn" id="td-wa-btn">Send Bill on WhatsApp</button>` : ''}
        </div>
      </div>
    `);

    document.getElementById('td-back-btn').onclick = () => { activeTxnId = null; AppActions.closeScreen(); };
    const sBtn = document.getElementById('td-shop-edit');
    if (sBtn) sBtn.onclick = openShopInfoModal;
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
        activeTxnId = null;
        AppActions.closeScreen();
        showToast('Deleted');
      };
    }
    const wBtn = document.getElementById('td-wa-btn');
    if (wBtn) {
      wBtn.onclick = () => {
        const wa = waDigits(phone);
        const txt = encodeURIComponent(buildBillWaText(txn, false));
        window.open(`https://wa.me/${wa}?text=${txt}`, '_blank', 'noopener');
      };
    }
  }

  function refreshPosUI() {
    renderTransactions();
    if (activeTxnId && !document.getElementById('pos-form') && !document.querySelector('.pos-modal-bg')) {
      const mod = document.getElementById('module-screen');
      if (mod && !mod.classList.contains('hidden')) openTxnDetail(activeTxnId);
    }
  }

  ['add-new-sale', 'add-txn', 'add-sale', 'new-sale'].forEach(a => AppActions.register(a, () => openPosForm(null)));
  AppActions.register('open-txn', ({ id }) => { if (id) openTxnDetail(id); });
  AppActions.register('toggle-paid', ({ id }) => { if (id) toggleTxnReceived(id); });
  AppActions.register('filter-txns', () => {
    const bar = document.getElementById('pos-txn-filters');
    if (bar) bar.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  mountPosContainer();
  renderTransactions();

  // Live Firestore sync: branding (logo + shop address/phone)
  AppDB.collections.meta.doc('branding').onSnapshot((doc) => {
    if (!doc.exists) return;
    const d = doc.data() || {};
    if (typeof d.logo === 'string') {
      window.AppBranding.logo = d.logo;
      if (d.logo) localStorage.setItem(LOGO_CACHE_KEY, d.logo);
      else localStorage.removeItem(LOGO_CACHE_KEY);
    }
    if (typeof d.shopName === 'string') window.AppBranding.shopName = d.shopName || 'Professional Laundrywala';
    if (typeof d.address === 'string') window.AppBranding.address = d.address;
    if (typeof d.phone === 'string') window.AppBranding.phone = d.phone;
    localStorage.setItem(SHOP_CACHE_KEY, JSON.stringify({
      shopName: window.AppBranding.shopName,
      address: window.AppBranding.address,
      phone: window.AppBranding.phone
    }));
    refreshPosUI();
  }, () => {});

  // Live Firestore sync: sequential token counter
  AppDB.collections.meta.doc('counters').onSnapshot((doc) => {
    if (!doc.exists) return;
    window.AppCounters.lastBillNo = Number(doc.data().lastBillNo) || 0;
  }, () => {});

  // Live Firestore sync: transactions
  AppDB.collections.txns.onSnapshot((snap) => {
    window.AppTxns = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    refreshPosUI();
  }, () => showToast('Could not load transactions'));
})();
