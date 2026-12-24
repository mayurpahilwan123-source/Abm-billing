(function () {
  if (window.__dashboardModuleLoaded) return;
  window.__dashboardModuleLoaded = true;

  if (!window.AppDB || !AppDB.collections) return;

  window.AppTxns = window.AppTxns || [];
  window.AppParties = window.AppParties || [];
  window.AppDcLots = window.AppDcLots || [];

  let period = (window.AppUiPrefs && window.AppUiPrefs.get().dashDefaultPeriod) || 'WEEK'; // TODAY | WEEK | THIS_MONTH | LAST_MONTH | M3 | Y1 | ALL
  let outletFilter = 'ALL';
  let selectedPointIdx = -1;

  if (!document.getElementById('dashboard-module-css')) {
    const s = document.createElement('style');
    s.id = 'dashboard-module-css';
    s.textContent = `
      #dash-root { padding: 12px 14px 96px; }
      .dash-periods {
        display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; margin-bottom: 12px;
        scrollbar-width: none; -ms-overflow-style: none;
      }
      .dash-periods::-webkit-scrollbar { display: none; }
      .dash-pbtn {
        border: 1px solid #E2E8F0; background: #FFFFFF;
        color: #0D2B4E; border-radius: 999px;
        padding: 6px 14px; font-family: inherit; font-size: 12px; font-weight: 600;
        white-space: nowrap; cursor: pointer;
      }
      .dash-pbtn.active {
        background: #0D2B4E; border-color: #0D2B4E; color: #FFFFFF;
      }

      /* Outlet Filter Strip */
      .dash-outlets {
        display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; margin-bottom: 8px;
        scrollbar-width: none; -ms-overflow-style: none;
      }
      .dash-outlets::-webkit-scrollbar { display: none; }
      .dash-obtn {
        border: 1px solid #E2E8F0; background: #FFFFFF;
        color: #0D2B4E; border-radius: 999px;
        padding: 6px 14px; font-family: inherit; font-size: 12px; font-weight: 700;
        white-space: nowrap; cursor: pointer; flex-shrink: 0;
      }
      .dash-obtn.active {
        background: #0D2B4E; border-color: #0D2B4E; color: #FFFFFF;
      }

      /* Live Shop-Load Cards — Minimal White with Colored Numbers Only (Reference 49724) */
      .dash-load-grid {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px;
      }
      .dash-load-card {
        border-radius: 14px; padding: 11px 10px; text-align: left;
        font-family: inherit; cursor: pointer;
        border: 1px solid #E6EEF5; background: #FFFFFF;
        transition: transform 0.12s ease;
        box-shadow: 0 2px 8px rgba(13, 43, 78, 0.04);
      }
      .dash-load-card:active { transform: scale(0.96); }
      .dash-load-lbl {
        font-size: 10px; font-weight: 700; text-transform: uppercase;
        letter-spacing: 0.03em; color: #475569; line-height: 1.25;
      }
      .dash-load-val {
        font-size: 22px; font-weight: 700; line-height: 1.15; margin-top: 5px;
        color: #0D2B4E;
      }
      .dash-load-card.proc .dash-load-val { color: #EA4C0F; }
      .dash-load-card.ready .dash-load-val { color: #0088A3; }
      .dash-load-card.dc-out .dash-load-val { color: #BE123C; }
      .dash-load-card.dc-clear .dash-load-val { color: #15803D; }
      .dash-load-sub {
        font-size: 10.5px; font-weight: 600; color: #64748B; margin-top: 3px;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .dash-hist-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 8px 11px; border-radius: 12px; margin-bottom: 10px;
        background: #FFFBEB; border: 1px dashed #F59E0B;
        font-size: 11px; color: #92400E; font-weight: 600;
      }
      .dash-hist-btn {
        border: 1px solid #D97706; background: #fff; color: #B45309;
        border-radius: 8px; padding: 4px 10px; font-family: inherit;
        font-size: 11px; font-weight: 700; cursor: pointer; white-space: nowrap; flex-shrink: 0;
      }
      .dash-hist-btn:disabled { opacity: 0.6; }

      /* Hero Line Graph Card */
      .dash-hero-card {
        background: #FFFFFF; border: 1px solid #E6EEF5;
        border-radius: 18px; padding: 15px 14px 12px; margin-bottom: 12px;
        box-shadow: 0 2px 10px rgba(13, 43, 78, 0.04);
      }
      .dash-hero-top {
        display: flex; justify-content: space-between; align-items: flex-start; gap: 10px;
        margin-bottom: 8px;
      }
      .dash-hero-lbl {
        font-size: 11px; font-weight: 700; color: #475569;
        text-transform: uppercase; letter-spacing: 0.04em;
      }
      .dash-hero-amt {
        font-size: 27px; font-weight: 700; color: #0D2B4E;
        line-height: 1.15; margin-top: 2px;
      }
      .dash-trend-row {
        display: flex; align-items: center; gap: 6px; margin-top: 6px; flex-wrap: wrap;
      }
      .dash-trend-pill {
        display: inline-flex; align-items: center; gap: 3px;
        font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px;
      }
      .dash-trend-pill.up { background: #DCFCE7; color: #15803D; }
      .dash-trend-pill.down { background: #FFE4E6; color: #BE123C; }
      .dash-trend-pill.flat { background: #F1F5F9; color: #475569; }
      .dash-trend-sub { font-size: 11px; color: #64748B; font-weight: 500; }

      .dash-pt-readout {
        text-align: right; font-size: 11px; color: #475569;
        background: #F4F7FA; border: 1px solid #E6EEF5; border-radius: 10px;
        padding: 6px 10px; flex-shrink: 0;
      }
      .dash-pt-readout strong { display: block; font-size: 13px; color: #0D2B4E; }

      .dash-svg-wrap { width: 100%; overflow: hidden; margin-top: 4px; }
      .dash-svg { width: 100%; height: auto; display: block; touch-action: manipulation; }

      .dash-legend {
        display: flex; justify-content: space-between; align-items: center;
        margin-top: 6px; font-size: 10.5px; font-weight: 600; color: #64748B;
      }
      .dash-legend-items { display: flex; gap: 12px; }
      .dash-dot {
        display: inline-block; width: 9px; height: 9px; border-radius: 999px;
        margin-right: 4px; vertical-align: middle;
      }

      /* 4 Minimal White KPI Cards with Left Icon (Reference 49724) */
      .dash-kpis {
        display: grid; grid-template-columns: 1fr 1fr; gap: 9px; margin-bottom: 12px;
      }
      .dash-kpi {
        background: #FFFFFF; border: 1px solid #E6EEF5;
        border-radius: 15px; padding: 12px 11px;
        box-shadow: 0 2px 8px rgba(13, 43, 78, 0.04);
        display: flex; align-items: flex-start; gap: 9px;
      }
      .dash-kpi-ico {
        width: 28px; height: 28px; border-radius: 9px; flex-shrink: 0;
        display: inline-flex; align-items: center; justify-content: center;
        margin-top: 2px;
      }
      .dash-kpi-ico svg { width: 20px; height: 20px; fill: none; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
      .dash-kpi-ico.bills { color: #2563EB; }
      .dash-kpi-ico.coll { color: #16A34A; }
      .dash-kpi-ico.recv { color: #BE123C; }
      .dash-kpi-ico.unp { color: #0D2B4E; }
      .dash-kpi-body { min-width: 0; flex: 1; }
      .dash-kpi-lbl {
        font-size: 10px; font-weight: 700; text-transform: uppercase;
        letter-spacing: 0.03em; color: #475569; line-height: 1.2;
      }
      .dash-kpi-val {
        font-size: 18px; font-weight: 700; margin-top: 3px; line-height: 1.15;
        color: #0D2B4E; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .dash-kpi-val.is-due { color: #BE123C; }
      .dash-kpi-sub {
        font-size: 10.5px; margin-top: 3px; color: #64748B; font-weight: 500;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }

      .dash-card {
        background: #FFFFFF; border: 1px solid #E6EEF5;
        border-radius: 16px; padding: 14px; margin-bottom: 12px;
        box-shadow: 0 2px 8px rgba(13, 43, 78, 0.04);
      }
      .dash-card-head {
        display: flex; justify-content: space-between; align-items: center;
        margin-bottom: 12px; gap: 8px;
      }
      .dash-card-head h4 {
        margin: 0; font-size: 14px; font-weight: 700; color: #0D2B4E;
      }

      /* Payment Mode Bars */
      .dash-mode-row { margin-bottom: 10px; }
      .dash-mode-row:last-child { margin-bottom: 0; }
      .dash-mode-top {
        display: flex; justify-content: space-between; font-size: 12.5px;
        font-weight: 600; color: #0D2B4E; margin-bottom: 4px;
      }
      .dash-track { height: 7px; border-radius: 999px; background: #EEF2F6; overflow: hidden; }
      .dash-fill { height: 100%; border-radius: 999px; transition: width 0.25s ease; }

      /* Lists */
      .dash-list-row {
        display: flex; justify-content: space-between; align-items: center; gap: 10px;
        padding: 9px 0; border-bottom: 1px solid #F1F5F9;
      }
      .dash-list-row:last-child { border-bottom: none; padding-bottom: 2px; }
      .dash-list-row.click { cursor: pointer; }
      .dash-list-row.click:active { background: #F4F7FA; border-radius: 8px; }
      .dash-row-name {
        font-size: 13px; font-weight: 700; color: #0D2B4E;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .dash-row-sub { font-size: 11px; color: #64748B; margin-top: 1px; }
      .dash-row-val { font-size: 13.5px; font-weight: 700; white-space: nowrap; flex-shrink: 0; }    `;
    document.head.appendChild(s);
  }

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function caps(str) { return String(str == null ? '' : str).toUpperCase(); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function fmtRs(n) { return '₹ ' + Math.abs(round2(n)).toLocaleString('en-IN', { maximumFractionDigits: 0 }); }
  function fmtCompact(n) {
    const v = Math.abs(Number(n) || 0);
    if (v >= 100000) return (v / 100000).toFixed(1).replace(/\.0$/, '') + 'L';
    if (v >= 1000) return (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(Math.round(v));
  }
  function dateToYmd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function toYmd(val) {
    if (!val) return dateToYmd(new Date());
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
    if (typeof val.toDate === 'function') return dateToYmd(val.toDate());
    if (val instanceof Date) return dateToYmd(val);
    return dateToYmd(new Date());
  }
  function getTxnHour(t) {
    if (t && t.timeStr) {
      const m = String(t.timeStr).match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
      if (m) {
        let h = parseInt(m[1], 10);
        const ap = (m[3] || '').toUpperCase();
        if (ap === 'PM' && h < 12) h += 12;
        if (ap === 'AM' && h === 12) h = 0;
        if (h >= 0 && h <= 23) return h;
      }
    }
    if (t && t.createdAt && typeof t.createdAt.toDate === 'function') {
      return t.createdAt.toDate().getHours();
    }
    return 12;
  }

  const M_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const D_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function getPeriodMeta(p) {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = now.getDate();
    const today = dateToYmd(now);

    if (p === 'TODAY') {
      const yest = dateToYmd(new Date(y, m, d - 1));
      return {
        title: "Today's Sales",
        from: today, to: today,
        prevFrom: yest, prevTo: yest,
        compareLabel: 'vs yesterday'
      };
    }
    if (p === 'WEEK') {
      return {
        title: 'Last 7 Days Sales',
        from: dateToYmd(new Date(y, m, d - 6)), to: today,
        prevFrom: dateToYmd(new Date(y, m, d - 13)), prevTo: dateToYmd(new Date(y, m, d - 7)),
        compareLabel: 'vs prev 7 days'
      };
    }
    if (p === 'THIS_MONTH') {
      const prevFirst = new Date(y, m - 1, 1);
      const prevLast = new Date(y, m, 0);
      return {
        title: `${M_NAMES[m]} ${y} Sales`,
        from: `${y}-${pad(m + 1)}-01`, to: today,
        prevFrom: dateToYmd(prevFirst), prevTo: dateToYmd(prevLast),
        compareLabel: 'vs last month'
      };
    }
    if (p === 'LAST_MONTH') {
      const curFirst = new Date(y, m - 1, 1);
      const curLast = new Date(y, m, 0);
      const prevFirst = new Date(y, m - 2, 1);
      const prevLast = new Date(y, m - 1, 0);
      return {
        title: `${M_NAMES[curFirst.getMonth()]} ${curFirst.getFullYear()} Sales`,
        from: dateToYmd(curFirst), to: dateToYmd(curLast),
        prevFrom: dateToYmd(prevFirst), prevTo: dateToYmd(prevLast),
        compareLabel: 'vs prior month'
      };
    }
    if (p === 'M3') {
      const curFirst = new Date(y, m - 2, 1);
      const prevFirst = new Date(y, m - 5, 1);
      const prevLast = new Date(y, m - 2, 0);
      return {
        title: 'Last 3 Months Sales',
        from: dateToYmd(curFirst), to: today,
        prevFrom: dateToYmd(prevFirst), prevTo: dateToYmd(prevLast),
        compareLabel: 'vs prev 3 months'
      };
    }
    if (p === 'Y1') {
      const curFirst = new Date(y, m - 11, 1);
      const prevFirst = new Date(y, m - 23, 1);
      const prevLast = new Date(y, m - 11, 0);
      return {
        title: 'Last 12 Months Sales',
        from: dateToYmd(curFirst), to: today,
        prevFrom: dateToYmd(prevFirst), prevTo: dateToYmd(prevLast),
        compareLabel: 'vs prior year'
      };
    }
    return {
      title: 'All Time Sales',
      from: '0000-01-01', to: '9999-12-31',
      prevFrom: null, prevTo: null,
      compareLabel: ''
    };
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

  function calcPeriodMetrics(txns, billLinkedUsed, from, to) {
    let billed = 0;
    let collected = 0;
    let billCount = 0;
    let unpaidCount = 0;
    let unpaidAmt = 0;
    const modeTotals = { UPI: 0, CASH: 0, BANK: 0, OTHER: 0 };
    const itemStats = new Map();

    txns.forEach(t => {
      const ymd = toYmd(t.date || t.createdAt);
      if (ymd < from || ymd > to) return;

      const normMode = (m) => {
        const up = caps(m || '');
        if (up.includes('UPI') || up.includes('GPAY') || up.includes('PHONEPE') || up.includes('PAYTM')) return 'UPI';
        if (up.includes('CASH')) return 'CASH';
        if (up.includes('BANK') || up.includes('CARD') || up.includes('NEFT') || up.includes('IMPS')) return 'BANK';
        return 'OTHER';
      };

      if (t.type === 'PAYMENT') {
        const amt = round2(t.amount || 0);
        if (amt > 0) {
          collected += amt;
          modeTotals[normMode(t.paymentMode)] += amt;
        }
      } else {
        const tot = round2(t.total || 0);
        const paid = round2(t.paid || 0);
        const bal = round2(tot - paid);
        const directPaid = Math.max(0, round2(paid - Number(billLinkedUsed[t.id] || 0)));

        billed += tot;
        billCount++;
        if (directPaid > 0.01) {
          collected += directPaid;
          modeTotals[normMode(t.paymentMode)] += directPaid;
        }
        if (bal > 0.01) {
          unpaidCount++;
          unpaidAmt += bal;
        }
        if (Array.isArray(t.items)) {
          t.items.forEach(it => {
            const nm = caps(it.name || 'ITEM').trim();
            if (!nm) return;
            const prev = itemStats.get(nm) || { name: nm, qty: 0, rev: 0 };
            prev.qty = round2(prev.qty + Number(it.qty || 0));
            prev.rev = round2(prev.rev + Number(it.amount != null ? it.amount : (Number(it.qty || 0) * Number(it.rate || 0))));
            itemStats.set(nm, prev);
          });
        }
      }
    });

    const topItems = Array.from(itemStats.values()).sort((a, b) => b.rev - a.rev).slice(0, 5);
    return {
      billed: round2(billed),
      collected: round2(collected),
      billCount,
      unpaidCount,
      unpaidAmt: round2(unpaidAmt),
      modeTotals,
      topItems
    };
  }

  // Build dynamic X-axis series matching the selected time period!
  function buildChartSeries(p, txns, billLinkedUsed) {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = now.getDate();
    const today = dateToYmd(now);
    const buckets = [];

    const addTxnToBucket = (bkt, t) => {
      if (t.type === 'PAYMENT') {
        bkt.coll = round2(bkt.coll + Number(t.amount || 0));
      } else {
        bkt.billed = round2(bkt.billed + Number(t.total || 0));
        const directPaid = Math.max(0, round2(Number(t.paid || 0) - Number(billLinkedUsed[t.id] || 0)));
        bkt.coll = round2(bkt.coll + directPaid);
      }
    };

    if (p === 'TODAY') {
      // 7 time slots across the day (8 AM to 10 PM)
      const slots = [
        { label: '9A', full: 'Before 10 AM', maxH: 9 },
        { label: '11A', full: '10 AM – 12 PM', maxH: 11 },
        { label: '1P', full: '12 PM – 2 PM', maxH: 13 },
        { label: '3P', full: '2 PM – 4 PM', maxH: 15 },
        { label: '5P', full: '4 PM – 6 PM', maxH: 17 },
        { label: '7P', full: '6 PM – 8 PM', maxH: 19 },
        { label: '9P+', full: '8 PM – Late', maxH: 24 }
      ];
      slots.forEach(s => buckets.push({ label: s.label, full: s.full, maxH: s.maxH, billed: 0, coll: 0 }));
      txns.forEach(t => {
        if (toYmd(t.date || t.createdAt) !== today) return;
        const hr = getTxnHour(t);
        const bkt = buckets.find(b => hr <= b.maxH) || buckets[buckets.length - 1];
        addTxnToBucket(bkt, t);
      });
      return buckets;
    }

    if (p === 'WEEK') {
      const map = new Map();
      for (let i = 6; i >= 0; i--) {
        const dt = new Date(y, m, d - i);
        const ymd = dateToYmd(dt);
        const bkt = {
          key: ymd,
          label: D_NAMES[dt.getDay()],
          full: `${dt.getDate()} ${M_NAMES[dt.getMonth()]} (${D_NAMES[dt.getDay()]})`,
          billed: 0, coll: 0
        };
        buckets.push(bkt);
        map.set(ymd, bkt);
      }
      txns.forEach(t => {
        const bkt = map.get(toYmd(t.date || t.createdAt));
        if (bkt) addTxnToBucket(bkt, t);
      });
      return buckets;
    }

    if (p === 'THIS_MONTH' || p === 'LAST_MONTH') {
      const targetYear = p === 'THIS_MONTH' ? y : new Date(y, m - 1, 1).getFullYear();
      const targetMonth = p === 'THIS_MONTH' ? m : new Date(y, m - 1, 1).getMonth();
      const daysInMonth = p === 'THIS_MONTH' ? Math.max(d, 7) : new Date(targetYear, targetMonth + 1, 0).getDate();
      const maxDay = Math.min(daysInMonth, new Date(targetYear, targetMonth + 1, 0).getDate());
      const map = new Map();
      for (let day = 1; day <= maxDay; day++) {
        const ymd = `${targetYear}-${pad(targetMonth + 1)}-${pad(day)}`;
        const showTick = (day === 1 || day === maxDay || day % 5 === 0);
        const bkt = {
          key: ymd,
          label: showTick ? String(day) : '',
          full: `${day} ${M_NAMES[targetMonth]}`,
          billed: 0, coll: 0
        };
        buckets.push(bkt);
        map.set(ymd, bkt);
      }
      txns.forEach(t => {
        const bkt = map.get(toYmd(t.date || t.createdAt));
        if (bkt) addTxnToBucket(bkt, t);
      });
      return buckets;
    }

    if (p === 'M3') {
      // Weekly buckets across last 12 weeks (or 3 months) -> 3 months monthly is super clean, or 6 fortnightly points
      const map = new Map();
      for (let i = 2; i >= 0; i--) {
        const dt = new Date(y, m - i, 1);
        const ym = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}`;
        const bkt = {
          key: ym,
          label: M_NAMES[dt.getMonth()],
          full: `${M_NAMES[dt.getMonth()]} ${dt.getFullYear()}`,
          billed: 0, coll: 0
        };
        buckets.push(bkt);
        map.set(ym, bkt);
      }
      txns.forEach(t => {
        const bkt = map.get(toYmd(t.date || t.createdAt).slice(0, 7));
        if (bkt) addTxnToBucket(bkt, t);
      });
      return buckets;
    }

    // Y1 or ALL -> Last 12 Months
    const map = new Map();
    const count = 12;
    for (let i = count - 1; i >= 0; i--) {
      const dt = new Date(y, m - i, 1);
      const ym = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}`;
      const bkt = {
        key: ym,
        label: M_NAMES[dt.getMonth()].slice(0, 3),
        full: `${M_NAMES[dt.getMonth()]} ${dt.getFullYear()}`,
        billed: 0, coll: 0
      };
      buckets.push(bkt);
      map.set(ym, bkt);
    }
    txns.forEach(t => {
      const bkt = map.get(toYmd(t.date || t.createdAt).slice(0, 7));
      if (bkt) addTxnToBucket(bkt, t);
    });
    return buckets;
  }

  // Smooth cubic bezier SVG path generator (clamped so line never dips below 0)
  function buildSmoothPath(pts, baselineY) {
    if (!pts.length) return '';
    if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = Math.min(baselineY, p1.y + (p2.y - p0.y) / 6);
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = Math.min(baselineY, p2.y - (p3.y - p1.y) / 6);
      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  }

  function renderLineChartSVG(series, activeIdx) {
    const W = 340;
    const H = 174;
    const padL = 36;
    const padR = 12;
    const padT = 16;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const baseY = padT + plotH;

    const maxVal = Math.max(100, ...series.map(s => Math.max(s.billed, s.coll)));
    // Nice rounded ceiling
    const niceMax = Math.ceil(maxVal / 50) * 50;

    const n = series.length;
    const xAt = (i) => n <= 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW;
    const yAt = (v) => padT + plotH - (Math.max(0, v) / niceMax) * plotH;

    const salesPts = series.map((s, i) => ({ x: xAt(i), y: yAt(s.billed), v: s.billed }));
    const collPts = series.map((s, i) => ({ x: xAt(i), y: yAt(s.coll), v: s.coll }));

    const salesLine = buildSmoothPath(salesPts, baseY);
    const collLine = buildSmoothPath(collPts, baseY);
    const areaPath = salesPts.length
      ? `${salesLine} L ${salesPts[salesPts.length - 1].x.toFixed(1)} ${baseY} L ${salesPts[0].x.toFixed(1)} ${baseY} Z`
      : '';

    const yTicks = [0, niceMax / 2, niceMax];
    const gridHtml = yTicks.map(v => {
      const yy = yAt(v).toFixed(1);
      return `
        <line x1="${padL}" y1="${yy}" x2="${W - padR}" y2="${yy}" stroke="#E6F0F2" stroke-width="1" stroke-dasharray="${v === 0 ? '0' : '3 3'}" />
        <text x="${padL - 6}" y="${Number(yy) + 3.5}" text-anchor="end" font-size="9.5" fill="#94A3B8" font-weight="600">${v === 0 ? '0' : fmtCompact(v)}</text>`;
    }).join('');

    const xLabelsHtml = series.map((s, i) => {
      if (!s.label) return '';
      const xx = xAt(i).toFixed(1);
      const isAct = i === activeIdx;
      return `<text x="${xx}" y="${H - 6}" text-anchor="middle" font-size="9.5" fill="${isAct ? '#062C54' : '#64748B'}" font-weight="${isAct ? '700' : '600'}">${esc(s.label)}</text>`;
    }).join('');

    const showAllDots = n <= 12;
    const dotsHtml = salesPts.map((pt, i) => {
      const isAct = i === activeIdx;
      const hasVal = pt.v > 0.01;
      const r = isAct ? 5.2 : (showAllDots && hasVal ? 3.4 : (showAllDots ? 2.4 : (hasVal ? 2.8 : 0)));
      const guide = isAct
        ? `<line x1="${pt.x.toFixed(1)}" y1="${padT}" x2="${pt.x.toFixed(1)}" y2="${baseY}" stroke="#0097A7" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.65" />`
        : '';
      const dot = r > 0
        ? `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${r}" fill="${isAct ? '#FF5714' : '#062C54'}" stroke="#FFFFFF" stroke-width="1.8" />`
        : '';
      const hitW = Math.max(12, plotW / Math.max(1, n));
      const hit = `<rect x="${(pt.x - hitW / 2).toFixed(1)}" y="${padT}" width="${hitW.toFixed(1)}" height="${plotH + padB}" fill="transparent" data-pt-idx="${i}" style="cursor:pointer;" />`;
      return guide + dot + hit;
    }).join('');

    return `
      <svg class="dash-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
        <defs>
          <linearGradient id="dashAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0097A7" stop-opacity="0.28" />
            <stop offset="100%" stop-color="#0097A7" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        ${gridHtml}
        ${areaPath ? `<path d="${areaPath}" fill="url(#dashAreaGrad)" />` : ''}
        ${collLine ? `<path d="${collLine}" fill="none" stroke="#0097A7" stroke-width="2" stroke-dasharray="4 3" stroke-linecap="round" opacity="0.85" />` : ''}
        ${salesLine ? `<path d="${salesLine}" fill="none" stroke="#062C54" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />` : ''}
        ${xLabelsHtml}
        ${dotsHtml}
      </svg>`;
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
    if (outletFilter === 'ALL') return true;
    if (!t) return false;
    if (t.type === 'PAYMENT') {
      const po = caps(t.outlet || '').trim();
      return po ? po === outletFilter : false;
    }
    const tOut = caps(t.outlet || '').trim();
    return (tOut || getDefaultOutlet()) === outletFilter;
  }

  function getDcLotStatusFallback(lot) {
    if (window.AppDcApi && typeof window.AppDcApi.getLotStatus === 'function') {
      return window.AppDcApi.getLotStatus(lot);
    }
    const entries = (lot && Array.isArray(lot.entries)) ? lot.entries : [];
    let totalPcs = 0;
    let recPcs = 0;
    entries.forEach(e => {
      if (!e) return;
      const tot = Math.max(0, round2(Number(e.pcs || 0)));
      const rec = (typeof e.receivedPcs === 'number' && Number.isFinite(e.receivedPcs))
        ? Math.max(0, Math.min(tot, round2(e.receivedPcs)))
        : (e.checkedBack ? tot : 0);
      totalPcs = round2(totalPcs + tot);
      recPcs = round2(recPcs + rec);
    });
    const pendingPcs = Math.max(0, round2(totalPcs - recPcs));
    const allReceived = entries.length > 0 && pendingPcs <= 0.01;
    return { totalPcs, recPcs, pendingPcs, allReceived, isPending: !allReceived };
  }

  function jumpToHomeFilter(tf) {
    const homeNav = document.querySelector('.nav-btn[data-tab="tab-home"]');
    if (homeNav) homeNav.click();
    const txnPill = Array.from(document.querySelectorAll('.pill-btn'))
      .find(b => b.textContent.toLowerCase().includes('transaction'));
    if (txnPill && !txnPill.classList.contains('active')) txnPill.click();
    if (window.AppPos && typeof window.AppPos.setHomeFilter === 'function') {
      window.AppPos.setHomeFilter(tf, outletFilter);
    }
  }

  function renderDashboard() {
    const host = document.getElementById('tab-dashboard');
    if (!host) return;
    if (window.AppRoles && !AppRoles.can('viewDashboard')) return;

    let root = document.getElementById('dash-root');
    if (!root) {
      host.innerHTML = '';
      root = document.createElement('div');
      root.id = 'dash-root';
      host.appendChild(root);
    }

    const allTxns = window.AppTxns || [];
    const parties = window.AppParties || [];
    const outlets = getOutletsList();
    if (outlets.length <= 1 || (outletFilter !== 'ALL' && !outlets.includes(outletFilter))) {
      outletFilter = 'ALL';
    }

    const billLinkedUsed = computeBillLinkedMap(allTxns);
    const txns = allTxns.filter(matchesOutlet);

    // Live Shop-Load counters (all active bills in selected branch + DC lots out)
    let procCount = 0;
    let procPcs = 0;
    let readyCount = 0;
    let readyPcs = 0;
    txns.forEach(t => {
      if (!t || t.type === 'PAYMENT') return;
      const pcs = Array.isArray(t.items) ? round2(t.items.reduce((s, i) => s + Number(i.qty || 0), 0)) : 0;
      if (caps(t.serviceStatus || '') === 'READY') {
        readyCount++;
        readyPcs = round2(readyPcs + pcs);
      } else {
        procCount++;
        procPcs = round2(procPcs + pcs);
      }
    });

    const dcLots = window.AppDcLots || [];
    let dcOutLots = 0;
    let dcOutPcs = 0;
    dcLots.forEach(l => {
      const st = getDcLotStatusFallback(l);
      if (st.isPending) {
        dcOutLots++;
        dcOutPcs = round2(dcOutPcs + st.pendingPcs);
      }
    });

    const meta = getPeriodMeta(period);
    const txSync = window.AppDB && AppDB.txnsSync;
    const cutoffYmd = txSync ? txSync.getCutoffYmd() : '';
    const needsOlderDash = Boolean(txSync && !txSync.hasAllHistory() && cutoffYmd && meta.from < cutoffYmd);
    const cur = calcPeriodMetrics(txns, billLinkedUsed, meta.from, meta.to);

    // Trend badge vs previous matching period
    let trendHtml = '';
    if (meta.prevFrom && meta.prevTo) {
      const prev = calcPeriodMetrics(txns, billLinkedUsed, meta.prevFrom, meta.prevTo);
      if (prev.billed > 0.01) {
        const diff = round2(cur.billed - prev.billed);
        const pct = Math.round((diff / prev.billed) * 100);
        const cls = pct > 0 ? 'up' : (pct < 0 ? 'down' : 'flat');
        const arrow = pct > 0 ? '▲' : (pct < 0 ? '▼' : '•');
        trendHtml = `
          <span class="dash-trend-pill ${cls}">${arrow} ${pct > 0 ? '+' : ''}${pct}%</span>
          <span class="dash-trend-sub">${meta.compareLabel} (${fmtRs(prev.billed)})</span>`;
      } else if (cur.billed > 0.01) {
        trendHtml = `
          <span class="dash-trend-pill up">▲ +100%</span>
          <span class="dash-trend-sub">${meta.compareLabel} (₹ 0)</span>`;
      } else {
        trendHtml = `<span class="dash-trend-pill flat">No sales yet</span><span class="dash-trend-sub">${meta.compareLabel}</span>`;
      }
    } else {
      trendHtml = `<span class="dash-trend-pill flat">${cur.billCount} total bills</span>`;
    }

    // Build dynamic line chart series for selected period
    const series = buildChartSeries(period, txns, billLinkedUsed);
    if (selectedPointIdx < 0 || selectedPointIdx >= series.length) {
      // Auto-select latest point with data (or last point)
      let lastNonZero = -1;
      for (let i = series.length - 1; i >= 0; i--) {
        if (series[i].billed > 0.01 || series[i].coll > 0.01) { lastNonZero = i; break; }
      }
      selectedPointIdx = lastNonZero >= 0 ? lastNonZero : series.length - 1;
    }
    const activePt = series[selectedPointIdx] || { full: '', billed: 0, coll: 0 };

    // All-time total receivable
    let totalReceivable = 0;
    let duePartyCount = 0;
    const dueParties = [];
    parties.forEach(p => {
      const bal = typeof window.getPartyBalance === 'function' ? round2(window.getPartyBalance(p.id)) : 0;
      if (bal > 0.01) {
        totalReceivable += bal;
        duePartyCount++;
        dueParties.push({ id: p.id, name: caps(p.name || 'CUSTOMER'), phone: p.phone || '', address: caps(p.address || ''), bal });
      }
    });
    dueParties.sort((a, b) => b.bal - a.bal);
    const topDues = dueParties.slice(0, 5);

    // Payment Mode split
    const totalModeAmt = Object.values(cur.modeTotals).reduce((a, b) => a + b, 0);
    const modeDefs = [
      { key: 'UPI', label: 'UPI', color: '#0097A7' },
      { key: 'CASH', label: 'Cash', color: '#16A34A' },
      { key: 'BANK', label: 'Bank', color: '#062C54' },
      { key: 'OTHER', label: 'Other / Marked Paid', color: '#FF5714' }
    ].filter(md => cur.modeTotals[md.key] > 0.01);

    const outletStripHtml = outlets.length > 1
      ? `<div class="dash-outlets" id="dash-outlets">
          <button type="button" class="dash-obtn ${outletFilter === 'ALL' ? 'active' : ''}" data-do="ALL">All Shops</button>
          ${outlets.map(o => `<button type="button" class="dash-obtn ${outletFilter === o ? 'active' : ''}" data-do="${esc(o)}">${esc(o)}</button>`).join('')}
        </div>`
      : '';

    root.innerHTML = `
      ${outletStripHtml}
      <div class="dash-periods" id="dash-periods">
        <button type="button" class="dash-pbtn ${period === 'TODAY' ? 'active' : ''}" data-dp="TODAY">Today</button>
        <button type="button" class="dash-pbtn ${period === 'WEEK' ? 'active' : ''}" data-dp="WEEK">7 Days</button>
        <button type="button" class="dash-pbtn ${period === 'THIS_MONTH' ? 'active' : ''}" data-dp="THIS_MONTH">This Month</button>
        <button type="button" class="dash-pbtn ${period === 'LAST_MONTH' ? 'active' : ''}" data-dp="LAST_MONTH">Last Month</button>
        <button type="button" class="dash-pbtn ${period === 'M3' ? 'active' : ''}" data-dp="M3">3 Months</button>
        <button type="button" class="dash-pbtn ${period === 'Y1' ? 'active' : ''}" data-dp="Y1">1 Year</button>
        <button type="button" class="dash-pbtn ${period === 'ALL' ? 'active' : ''}" data-dp="ALL">All Time</button>
      </div>

      ${needsOlderDash ? `
        <div class="dash-hist-bar">
          <span>Showing last 60 days + all unpaid bills</span>
          <button type="button" class="dash-hist-btn" id="dash-load-all-btn">Load Full History</button>
        </div>` : ''}
      <div class="dash-load-grid">
        <button type="button" class="dash-load-card proc" id="dash-load-proc">
          <div class="dash-load-lbl">Processing</div>
          <div class="dash-load-val">${procCount}</div>
          <div class="dash-load-sub">${procPcs} pcs ›</div>
        </button>
        <button type="button" class="dash-load-card ready" id="dash-load-ready">
          <div class="dash-load-lbl">Ready (Unpicked)</div>
          <div class="dash-load-val">${readyCount}</div>
          <div class="dash-load-sub">${readyPcs} pcs ›</div>
        </button>
        <button type="button" class="dash-load-card ${dcOutLots > 0 ? 'dc-out' : 'dc-clear'}" id="dash-load-dc">
          <div class="dash-load-lbl">DC Lots Out</div>
          <div class="dash-load-val">${dcOutLots}</div>
          <div class="dash-load-sub">${dcOutLots > 0 ? `${dcOutPcs} pcs out ›` : 'All received ›'}</div>
        </button>
      </div>

      <div class="dash-hero-card">
        <div class="dash-hero-top">
          <div>
            <div class="dash-hero-lbl">${esc(meta.title)}${outletFilter !== 'ALL' ? ` • ${esc(outletFilter)}` : ''}</div>
            <div class="dash-hero-amt">${fmtRs(cur.billed)}</div>
            <div class="dash-trend-row">${trendHtml}</div>
          </div>
          <div class="dash-pt-readout" id="dash-pt-readout">
            <span>${esc(activePt.full)}</span>
            <strong>${fmtRs(activePt.billed)}</strong>
            <span style="font-size:10px;color:#0097A7;">Coll: ${fmtRs(activePt.coll)}</span>
          </div>
        </div>
        <div class="dash-svg-wrap" id="dash-svg-wrap">
          ${renderLineChartSVG(series, selectedPointIdx)}
        </div>
        <div class="dash-legend">
          <div class="dash-legend-items">
            <span><i class="dash-dot" style="background:#062C54;"></i>Sales</span>
            <span><i class="dash-dot" style="background:#0097A7;"></i>Collected</span>
          </div>
          <span style="font-size:10px;color:#94A3B8;">Tap graph to inspect</span>
        </div>
      </div>

      <div class="dash-kpis">
        <div class="dash-kpi">
          <div class="dash-kpi-ico bills"><svg viewBox="0 0 24 24" stroke="currentColor"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg></div>
          <div class="dash-kpi-body">
            <div class="dash-kpi-lbl">Bills Created</div>
            <div class="dash-kpi-val">${cur.billCount}</div>
            <div class="dash-kpi-sub">Avg ${cur.billCount > 0 ? fmtRs(cur.billed / cur.billCount) : '₹ 0'} / bill</div>
          </div>
        </div>
        <div class="dash-kpi">
          <div class="dash-kpi-ico coll"><svg viewBox="0 0 24 24" fill="#16A34A" stroke="none"><circle cx="12" cy="12" r="10"/><polyline points="8.5 12.5 11 15 16 9.5" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
          <div class="dash-kpi-body">
            <div class="dash-kpi-lbl">Collected</div>
            <div class="dash-kpi-val">${fmtRs(cur.collected)}</div>
            <div class="dash-kpi-sub">${cur.billed > 0 ? Math.min(999, Math.round((cur.collected / cur.billed) * 100)) + '% of sales' : 'No bills yet'}</div>
          </div>
        </div>
        <div class="dash-kpi">
          <div class="dash-kpi-ico recv"><svg viewBox="0 0 24 24" stroke="currentColor"><circle cx="12" cy="12" r="9.5"/><path d="M9 8h6M9 11.5h6M10.5 11.5L14.5 16.5M12 8c1.5 0 2.5 1 2.5 1.75S13.5 11.5 12 11.5"/></svg></div>
          <div class="dash-kpi-body">
            <div class="dash-kpi-lbl">Total Receivable</div>
            <div class="dash-kpi-val is-due">${fmtRs(totalReceivable)}</div>
            <div class="dash-kpi-sub">${duePartyCount} ${duePartyCount === 1 ? 'customer' : 'customers'} pending</div>
          </div>
        </div>
        <div class="dash-kpi">
          <div class="dash-kpi-ico unp"><svg viewBox="0 0 24 24" stroke="currentColor"><rect x="3" y="4" width="18" height="17" rx="2.5"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><circle cx="12" cy="15.5" r="2.2"/></svg></div>
          <div class="dash-kpi-body">
            <div class="dash-kpi-lbl">Period Unpaid</div>
            <div class="dash-kpi-val">${fmtRs(cur.unpaidAmt)}</div>
            <div class="dash-kpi-sub">${cur.unpaidCount} unpaid / partial</div>
          </div>
        </div>
      </div>

      <div class="dash-card">
        <div class="dash-card-head">
          <h4>Payment Modes</h4>
          <span style="font-size:11.5px;color:#64748b;font-weight:600;">${fmtRs(totalModeAmt)}</span>
        </div>
        ${modeDefs.length ? modeDefs.map(md => {
          const val = cur.modeTotals[md.key];
          const pct = totalModeAmt > 0 ? Math.round((val / totalModeAmt) * 100) : 0;
          return `
            <div class="dash-mode-row">
              <div class="dash-mode-top">
                <span>${md.label} (${pct}%)</span>
                <span>${fmtRs(val)}</span>
              </div>
              <div class="dash-track"><div class="dash-fill" style="width:${pct}%;background:${md.color};"></div></div>
            </div>`;
        }).join('') : '<div style="text-align:center;color:#64748b;font-size:12px;padding:10px 0;">No collections recorded in this period</div>'}
      </div>

      <div class="dash-card">
        <div class="dash-card-head">
          <h4>Top Pending Dues</h4>
          <span style="font-size:11px;color:#64748b;">Tap to open</span>
        </div>
        ${topDues.length ? topDues.map(p => `
          <div class="dash-list-row click" data-open-party="${esc(p.id)}">
            <div style="min-width:0;">
              <div class="dash-row-name">${esc(p.name)}</div>
              <div class="dash-row-sub">${esc([p.phone, p.address].filter(Boolean).join(' • ') || 'Tap to view ledger')}</div>
            </div>
            <div class="dash-row-val" style="color:#BE123C;">${fmtRs(p.bal)}</div>
          </div>
        `).join('') : '<div style="text-align:center;color:#15803d;font-size:12.5px;font-weight:600;padding:10px 0;">All customer accounts settled!</div>'}
      </div>

      <div class="dash-card">
        <div class="dash-card-head">
          <h4>Top Services</h4>
          <span style="font-size:11px;color:#64748b;">By revenue</span>
        </div>
        ${cur.topItems.length ? cur.topItems.map(it => `
          <div class="dash-list-row">
            <div style="min-width:0;">
              <div class="dash-row-name">${esc(it.name)}</div>
              <div class="dash-row-sub">${it.qty} pcs / units billed</div>
            </div>
            <div class="dash-row-val" style="color:#062C54;">${fmtRs(it.rev)}</div>
          </div>
        `).join('') : '<div style="text-align:center;color:#64748b;font-size:12px;padding:10px 0;">No items billed in this period</div>'}
      </div>
    `;

    const outletsBar = root.querySelector('#dash-outlets');
    if (outletsBar) {
      outletsBar.onclick = (e) => {
        const btn = e.target.closest('.dash-obtn');
        if (!btn) return;
        outletFilter = btn.dataset.do;
        selectedPointIdx = -1;
        renderDashboard();
      };
    }

    root.querySelector('#dash-periods').onclick = (e) => {
      const btn = e.target.closest('.dash-pbtn');
      if (!btn) return;
      period = btn.dataset.dp;
      selectedPointIdx = -1;
      renderDashboard();
    };

    const loadAllBtn = root.querySelector('#dash-load-all-btn');
    if (loadAllBtn && txSync) {
      loadAllBtn.onclick = async () => {
        loadAllBtn.disabled = true;
        loadAllBtn.textContent = 'Loading...';
        await txSync.loadAllHistory();
        if (window.AppDB && AppDB.dcLotsSync) await AppDB.dcLotsSync.loadAllHistory();
        renderDashboard();
      };
    }

    const procBtn = root.querySelector('#dash-load-proc');
    if (procBtn) procBtn.onclick = () => jumpToHomeFilter('PROCESSING');

    const readyBtn = root.querySelector('#dash-load-ready');
    if (readyBtn) readyBtn.onclick = () => jumpToHomeFilter('READY');

    const dcBtn = root.querySelector('#dash-load-dc');
    if (dcBtn) {
      dcBtn.onclick = () => {
        if (window.AppDcApi && typeof window.AppDcApi.openLots === 'function') {
          window.AppDcApi.openLots('SENT');
        } else if (window.AppActions) {
          AppActions.trigger('open-dc-lots');
        }
      };
    }

    const svgWrap = root.querySelector('#dash-svg-wrap');
    if (svgWrap) {
      svgWrap.onclick = (e) => {
        const hit = e.target.closest('[data-pt-idx]');
        if (!hit) return;
        selectedPointIdx = Number(hit.dataset.ptIdx);
        renderDashboard();
      };
    }

    root.querySelectorAll('[data-open-party]').forEach(row => {
      row.onclick = () => {
        if (window.AppActions) AppActions.trigger('open-party', { id: row.dataset.openParty });
      };
    });
  }

  // Re-render when switching to Dashboard tab
  document.addEventListener('click', (e) => {
    const nav = e.target.closest('.nav-btn[data-tab="tab-dashboard"]');
    if (nav) setTimeout(renderDashboard, 40);
  });

  function renderIfVisible() {
    const tab = document.getElementById('tab-dashboard');
    if (tab && tab.classList.contains('active')) renderDashboard();
  }

  // Smart Live Firestore sync (shares 60-day + unpaid, parties, outlets & DC lots caches)
  if (AppDB.txnsSync) {
    AppDB.txnsSync.onChange(renderIfVisible);
  } else {
    AppDB.collections.txns.onSnapshot(renderIfVisible, () => {});
  }
  if (AppDB.partiesSync) {
    AppDB.partiesSync.onChange(renderIfVisible);
  } else {
    AppDB.collections.parties.onSnapshot(renderIfVisible, () => {});
  }
  if (AppDB.metaSync && typeof AppDB.metaSync.onDoc === 'function') {
    AppDB.metaSync.onDoc('outlets', renderIfVisible);
  } else if (AppDB.collections.meta) {
    AppDB.collections.meta.doc('outlets').onSnapshot(renderIfVisible, () => {});
  }
  if (AppDB.dcLotsSync) {
    AppDB.dcLotsSync.onChange(renderIfVisible);
  } else if (AppDB.db) {
    AppDB.db.collection('billing_dc_lots').onSnapshot((snap) => {
      window.AppDcLots = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      renderIfVisible();
    }, () => {});
  }

  window.AppDashboard = {
    setPeriod(p) {
      if (!p) return;
      period = p;
      selectedPointIdx = -1;
      renderIfVisible();
    },
    refresh: renderIfVisible
  };

  if (window.AppUiPrefs && typeof window.AppUiPrefs.onChange === 'function') {
    window.AppUiPrefs.onChange((prefs) => {
      if (prefs && prefs.dashDefaultPeriod && prefs.dashDefaultPeriod !== period) {
        period = prefs.dashDefaultPeriod;
        selectedPointIdx = -1;
        renderIfVisible();
      }
    });
  }

  setTimeout(renderIfVisible, 300);
})();
