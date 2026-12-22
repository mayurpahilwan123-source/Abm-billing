(function () {
  if (window.__dashboardModuleLoaded) return;
  window.__dashboardModuleLoaded = true;

  if (!window.AppDB || !AppDB.collections) return;

  window.AppTxns = window.AppTxns || [];
  window.AppParties = window.AppParties || [];

  let period = 'THIS_MONTH'; // TODAY | WEEK | THIS_MONTH | LAST_MONTH | ALL

  if (!document.getElementById('dashboard-module-css')) {
    const s = document.createElement('style');
    s.id = 'dashboard-module-css';
    s.textContent = `
      #dash-root { padding: 12px 14px 96px; }
      .dash-periods {
        display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; margin-bottom: 12px;
      }
      .dash-pbtn {
        border: 1px solid var(--brand-border, #DCECEF); background: #fff;
        color: var(--brand-navy, #062C54); border-radius: 999px;
        padding: 6px 13px; font-family: inherit; font-size: 12px; font-weight: 600;
        white-space: nowrap; cursor: pointer;
      }
      .dash-pbtn.active {
        background: var(--brand-navy, #062C54); border-color: var(--brand-navy, #062C54); color: #fff;
      }
      .dash-kpis {
        display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px;
      }
      .dash-kpi {
        background: #fff; border: 1px solid var(--brand-border, #DCECEF);
        border-radius: 16px; padding: 13px 14px;
        box-shadow: 0 4px 12px rgba(6,44,84,0.04);
      }
      .dash-kpi.navy {
        background: linear-gradient(135deg, #062C54 0%, #0A417A 100%);
        border: none; color: #fff;
      }
      .dash-kpi.teal {
        background: linear-gradient(135deg, #00838F 0%, #00ACC1 100%);
        border: none; color: #fff;
      }
      .dash-kpi-lbl {
        font-size: 10.5px; font-weight: 600; text-transform: uppercase;
        letter-spacing: 0.04em; opacity: 0.78;
      }
      .dash-kpi-val {
        font-size: 20px; font-weight: 700; margin-top: 4px; line-height: 1.15;
      }
      .dash-kpi-sub {
        font-size: 11px; margin-top: 4px; opacity: 0.85; font-weight: 500;
      }
      .dash-delta {
        display: inline-block; font-size: 10px; font-weight: 700;
        padding: 1px 6px; border-radius: 999px; margin-left: 4px;
      }
      .dash-delta.up { background: rgba(74, 222, 128, 0.25); color: #DCFCE7; }
      .dash-delta.down { background: rgba(251, 113, 133, 0.28); color: #FFE4E6; }

      .dash-card {
        background: #fff; border: 1px solid var(--brand-border, #DCECEF);
        border-radius: 16px; padding: 14px; margin-bottom: 12px;
        box-shadow: 0 4px 12px rgba(6,44,84,0.04);
      }
      .dash-card-head {
        display: flex; justify-content: space-between; align-items: center;
        margin-bottom: 12px; gap: 8px;
      }
      .dash-card-head h4 {
        margin: 0; font-size: 14px; font-weight: 700; color: var(--brand-navy, #062C54);
      }
      .dash-legend {
        display: flex; gap: 10px; font-size: 10.5px; font-weight: 600; color: #475569;
      }
      .dash-dot {
        display: inline-block; width: 9px; height: 9px; border-radius: 3px; margin-right: 4px; vertical-align: middle;
      }

      /* 6-Month Bar Chart */
      .dash-chart {
        display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px;
        align-items: end; height: 156px; padding-top: 20px;
      }
      .dash-col {
        display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end;
      }
      .dash-bars {
        display: flex; align-items: flex-end; gap: 3px; height: 112px; width: 100%; justify-content: center;
      }
      .dash-bar {
        width: 12px; border-radius: 4px 4px 0 0; min-height: 3px; transition: height 0.25s ease;
      }
      .dash-bar.billed { background: #062C54; }
      .dash-bar.coll { background: #0097A7; }
      .dash-col-val {
        font-size: 9.5px; font-weight: 700; color: #475569; margin-bottom: 4px; white-space: nowrap;
      }
      .dash-col-lbl {
        font-size: 10.5px; font-weight: 600; color: #64748b; margin-top: 6px;
      }

      /* Payment Mode Bars */
      .dash-mode-row { margin-bottom: 10px; }
      .dash-mode-row:last-child { margin-bottom: 0; }
      .dash-mode-top {
        display: flex; justify-content: space-between; font-size: 12.5px;
        font-weight: 600; color: var(--brand-navy, #062C54); margin-bottom: 4px;
      }
      .dash-track {
        height: 8px; border-radius: 999px; background: #EEF6F8; overflow: hidden;
      }
      .dash-fill {
        height: 100%; border-radius: 999px; transition: width 0.25s ease;
      }

      /* Lists (Top Dues / Top Services) */
      .dash-list-row {
        display: flex; justify-content: space-between; align-items: center; gap: 10px;
        padding: 9px 0; border-bottom: 1px solid #EEF4F6;
      }
      .dash-list-row:last-child { border-bottom: none; padding-bottom: 2px; }
      .dash-list-row.click { cursor: pointer; }
      .dash-list-row.click:active { background: #F3F9FA; border-radius: 8px; }
      .dash-row-name {
        font-size: 13px; font-weight: 700; color: var(--brand-navy, #062C54);
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .dash-row-sub { font-size: 11px; color: #64748b; margin-top: 1px; }
      .dash-row-val {
        font-size: 13.5px; font-weight: 700; white-space: nowrap; flex-shrink: 0;
      }
    `;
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
    if (v >= 100000) return (v / 100000).toFixed(1) + 'L';
    if (v >= 1000) return (v / 1000).toFixed(1) + 'k';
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

  function getPeriodBounds(p) {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const today = dateToYmd(now);

    if (p === 'TODAY') return { from: today, to: today };
    if (p === 'WEEK') {
      const start = new Date(y, m, now.getDate() - 6);
      return { from: dateToYmd(start), to: today };
    }
    if (p === 'THIS_MONTH') {
      return { from: `${y}-${pad(m + 1)}-01`, to: today };
    }
    if (p === 'LAST_MONTH') {
      const first = new Date(y, m - 1, 1);
      const last = new Date(y, m, 0);
      return { from: dateToYmd(first), to: dateToYmd(last) };
    }
    return { from: '0000-01-01', to: '9999-12-31' };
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

    const topItems = Array.from(itemStats.values())
      .sort((a, b) => b.rev - a.rev)
      .slice(0, 5);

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

    const txns = window.AppTxns || [];
    const parties = window.AppParties || [];
    const billLinkedUsed = computeBillLinkedMap(txns);

    const bounds = getPeriodBounds(period);
    const cur = calcPeriodMetrics(txns, billLinkedUsed, bounds.from, bounds.to);

    // Optional % delta when viewing THIS_MONTH vs LAST_MONTH
    let deltaHtml = '';
    if (period === 'THIS_MONTH') {
      const lmBounds = getPeriodBounds('LAST_MONTH');
      const lm = calcPeriodMetrics(txns, billLinkedUsed, lmBounds.from, lmBounds.to);
      if (lm.billed > 0) {
        const pct = Math.round(((cur.billed - lm.billed) / lm.billed) * 100);
        deltaHtml = `<span class="dash-delta ${pct >= 0 ? 'up' : 'down'}">${pct >= 0 ? '+' : ''}${pct}% vs last mo</span>`;
      }
    }

    // All-time total receivable across all parties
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

    // Build 6-month trend
    const now = new Date();
    const months = [];
    const mNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
      months.push({ ym, label: mNames[d.getMonth()], billed: 0, coll: 0 });
    }
    const mMap = new Map(months.map(m => [m.ym, m]));
    txns.forEach(t => {
      const ym = toYmd(t.date || t.createdAt).slice(0, 7);
      const bucket = mMap.get(ym);
      if (!bucket) return;
      if (t.type === 'PAYMENT') {
        bucket.coll += Number(t.amount || 0);
      } else {
        bucket.billed += Number(t.total || 0);
        const directPaid = Math.max(0, round2(Number(t.paid || 0) - Number(billLinkedUsed[t.id] || 0)));
        bucket.coll += directPaid;
      }
    });
    const maxBar = Math.max(100, ...months.map(m => Math.max(m.billed, m.coll)));

    // Payment Mode split
    const totalModeAmt = Object.values(cur.modeTotals).reduce((a, b) => a + b, 0);
    const modeDefs = [
      { key: 'UPI', label: 'UPI', color: '#0097A7' },
      { key: 'CASH', label: 'Cash', color: '#16A34A' },
      { key: 'BANK', label: 'Bank', color: '#062C54' },
      { key: 'OTHER', label: 'Other / Marked Paid', color: '#FF5714' }
    ].filter(md => cur.modeTotals[md.key] > 0.01);

    root.innerHTML = `
      <div class="dash-periods" id="dash-periods">
        <button type="button" class="dash-pbtn ${period === 'TODAY' ? 'active' : ''}" data-dp="TODAY">Today</button>
        <button type="button" class="dash-pbtn ${period === 'WEEK' ? 'active' : ''}" data-dp="WEEK">7 Days</button>
        <button type="button" class="dash-pbtn ${period === 'THIS_MONTH' ? 'active' : ''}" data-dp="THIS_MONTH">This Month</button>
        <button type="button" class="dash-pbtn ${period === 'LAST_MONTH' ? 'active' : ''}" data-dp="LAST_MONTH">Last Month</button>
        <button type="button" class="dash-pbtn ${period === 'ALL' ? 'active' : ''}" data-dp="ALL">All Time</button>
      </div>

      <div class="dash-kpis">
        <div class="dash-kpi navy">
          <div class="dash-kpi-lbl">Total Sales</div>
          <div class="dash-kpi-val">${fmtRs(cur.billed)}</div>
          <div class="dash-kpi-sub">${cur.billCount} ${cur.billCount === 1 ? 'bill' : 'bills'}${deltaHtml}</div>
        </div>
        <div class="dash-kpi teal">
          <div class="dash-kpi-lbl">Collected</div>
          <div class="dash-kpi-val">${fmtRs(cur.collected)}</div>
          <div class="dash-kpi-sub">${cur.billed > 0 ? Math.min(999, Math.round((cur.collected / cur.billed) * 100)) + '% of sales' : 'No bills yet'}</div>
        </div>
        <div class="dash-kpi">
          <div class="dash-kpi-lbl" style="color:#64748b;">Total Receivable</div>
          <div class="dash-kpi-val" style="color:#BE123C;">${fmtRs(totalReceivable)}</div>
          <div class="dash-kpi-sub" style="color:#64748b;">${duePartyCount} ${duePartyCount === 1 ? 'customer' : 'customers'} pending</div>
        </div>
        <div class="dash-kpi">
          <div class="dash-kpi-lbl" style="color:#64748b;">Period Unpaid</div>
          <div class="dash-kpi-val" style="color:#062C54;">${fmtRs(cur.unpaidAmt)}</div>
          <div class="dash-kpi-sub" style="color:#64748b;">${cur.unpaidCount} unpaid / partial</div>
        </div>
      </div>

      <div class="dash-card">
        <div class="dash-card-head">
          <h4>Last 6 Months Trend</h4>
          <div class="dash-legend">
            <span><i class="dash-dot" style="background:#062C54;"></i>Sales</span>
            <span><i class="dash-dot" style="background:#0097A7;"></i>Collected</span>
          </div>
        </div>
        <div class="dash-chart">
          ${months.map(m => {
            const hb = Math.max(3, Math.round((m.billed / maxBar) * 108));
            const hc = Math.max(3, Math.round((m.coll / maxBar) * 108));
            return `
              <div class="dash-col">
                <div class="dash-col-val">${m.billed > 0 ? fmtCompact(m.billed) : '0'}</div>
                <div class="dash-bars">
                  <div class="dash-bar billed" style="height:${hb}px;" title="Sales: ${fmtRs(m.billed)}"></div>
                  <div class="dash-bar coll" style="height:${hc}px;" title="Collected: ${fmtRs(m.coll)}"></div>
                </div>
                <div class="dash-col-lbl">${m.label}</div>
              </div>`;
          }).join('')}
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

    root.querySelector('#dash-periods').onclick = (e) => {
      const btn = e.target.closest('.dash-pbtn');
      if (!btn) return;
      period = btn.dataset.dp;
      renderDashboard();
    };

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

  // Live Firestore sync
  AppDB.collections.txns.onSnapshot(() => renderDashboard(), () => {});
  AppDB.collections.parties.onSnapshot(() => renderDashboard(), () => {});

  setTimeout(renderDashboard, 300);
})();
