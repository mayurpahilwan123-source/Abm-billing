(function () {
  if (window.__tagPrinterLoaded) return;
  window.__tagPrinterLoaded = true;

  // Stores ONLY layout & hardware preferences (zero bill/token/tag/job data is ever stored).
  const CONFIG_KEY = 'avm_print_config_v1';

  const DEFAULT_CONFIG = {
    // Shape & dimensions (mm)
    widthMm: 35,
    heightMm: 25,
    gapMm: 2,
    feedMm: 2,
    borderMm: 0.6,
    dividerMm: 0.35,
    paddingMm: 1.8,
    radiusMm: 1.2,
    rotation: 0, // 0 | 90 | 180 | 270

    // Tag content & typography
    showOutlet: true,
    showToken: true,
    showTokenHash: false,
    showDividers: true,
    showCounter: true,
    counterFormat: 'TOTAL_FIRST', // TOTAL_FIRST => 12/1 | INDEX_FIRST => 1/12
    showCustomer: false,
    showDate: false,
    outletSizeMm: 3.4,
    tokenSizeMm: 7.4,
    counterSizeMm: 4.4,
    fontWeight: 800, // 600 | 700 | 800 | 900

    // Printer hardware & connection
    connMode: 'SYSTEM', // SYSTEM | BLE | USB_SERIAL
    language: 'TSPL',   // TSPL | ZPL | ESCPOS
    renderMode: 'BITMAP', // BITMAP | TEXT
    dpi: 203,           // 203 | 300
    darkness: 10,       // 1..15
    speed: 2,           // 1..5
    autoCut: false,
    bleChunkBytes: 100, // 20 | 60 | 100 | 180
    baudRate: 9600,     // 9600 | 19200 | 38400 | 57600 | 115200

    // Optional workflow helper (default OFF)
    promptAfterSaveDc: false
  };

  const SHAPE_PRESETS = [
    { id: 'sq30', label: 'Square 30×30', w: 30, h: 30, gap: 2, outSz: 3.5, tokSz: 8.6, cntSz: 4.8 },
    { id: 'rc35', label: 'Rect 35×25', w: 35, h: 25, gap: 2, outSz: 3.4, tokSz: 7.4, cntSz: 4.4 },
    { id: 'tf40', label: 'Taffeta 40×25', w: 40, h: 25, gap: 0, outSz: 3.6, tokSz: 7.6, cntSz: 4.5 },
    { id: 'tl30', label: 'Tall 30×40', w: 30, h: 40, gap: 0, outSz: 4.0, tokSz: 9.8, cntSz: 5.4 },
    { id: 'sq25', label: 'Mini 25×25', w: 25, h: 25, gap: 2, outSz: 3.0, tokSz: 7.0, cntSz: 3.9 }
  ];

  // Common BLE GATT thermal label printer service UUIDs
  const BLE_SERVICE_UUIDS = [
    '000018f0-0000-1000-8000-00805f9b34fb',
    '0000ff00-0000-1000-8000-00805f9b34fb',
    '0000fff0-0000-1000-8000-00805f9b34fb',
    '0000ffe0-0000-1000-8000-00805f9b34fb',
    '49535343-fe7d-4ae5-8fa9-9fafd205e455',
    'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    '0000fee7-0000-1000-8000-00805f9b34fb',
    '0000ae30-0000-1000-8000-00805f9b34fb',
    '0000af30-0000-1000-8000-00805f9b34fb',
    '00001101-0000-1000-8000-00805f9b34fb'
  ];

  // Runtime-only connection handles (never persisted)
  let bleDevice = null;
  let bleChar = null;
  let bleUseNoResp = false;
  let usbPort = null;
  let printingBusy = false;

  // Ephemeral preview state for Settings tab only
  let pvOutletIdx = 0;
  let pvToken = '4';
  let pvTotal = 12;

  function loadConfig() {
    try {
      const raw = JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null');
      if (raw && typeof raw === 'object') return normalizeConfig({ ...DEFAULT_CONFIG, ...raw });
    } catch {}
    return { ...DEFAULT_CONFIG };
  }

  function clampNum(v, min, max, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function normalizeConfig(c) {
    return {
      widthMm: Math.round(clampNum(c.widthMm, 15, 120, 35) * 10) / 10,
      heightMm: Math.round(clampNum(c.heightMm, 15, 120, 25) * 10) / 10,
      gapMm: Math.round(clampNum(c.gapMm, 0, 15, 2) * 10) / 10,
      feedMm: Math.round(clampNum(c.feedMm, 0, 25, 2) * 10) / 10,
      borderMm: Math.round(clampNum(c.borderMm, 0, 3, 0.6) * 100) / 100,
      dividerMm: Math.round(clampNum(c.dividerMm, 0, 2, 0.35) * 100) / 100,
      paddingMm: Math.round(clampNum(c.paddingMm, 0.4, 8, 1.8) * 10) / 10,
      radiusMm: Math.round(clampNum(c.radiusMm, 0, 6, 1.2) * 10) / 10,
      rotation: [0, 90, 180, 270].includes(Number(c.rotation)) ? Number(c.rotation) : 0,

      showOutlet: Boolean(c.showOutlet),
      showToken: Boolean(c.showToken),
      showTokenHash: Boolean(c.showTokenHash),
      showDividers: Boolean(c.showDividers),
      showCounter: Boolean(c.showCounter),
      counterFormat: c.counterFormat === 'INDEX_FIRST' ? 'INDEX_FIRST' : 'TOTAL_FIRST',
      showCustomer: Boolean(c.showCustomer),
      showDate: Boolean(c.showDate),
      outletSizeMm: Math.round(clampNum(c.outletSizeMm, 1.8, 12, 3.4) * 10) / 10,
      tokenSizeMm: Math.round(clampNum(c.tokenSizeMm, 2.5, 24, 7.4) * 10) / 10,
      counterSizeMm: Math.round(clampNum(c.counterSizeMm, 2.0, 16, 4.4) * 10) / 10,
      fontWeight: [600, 700, 800, 900].includes(Number(c.fontWeight)) ? Number(c.fontWeight) : 800,

      connMode: ['SYSTEM', 'BLE', 'USB_SERIAL'].includes(c.connMode) ? c.connMode : 'SYSTEM',
      language: ['TSPL', 'ZPL', 'ESCPOS'].includes(c.language) ? c.language : 'TSPL',
      renderMode: c.renderMode === 'TEXT' ? 'TEXT' : 'BITMAP',
      dpi: Number(c.dpi) === 300 ? 300 : 203,
      darkness: Math.round(clampNum(c.darkness, 1, 15, 10)),
      speed: Math.round(clampNum(c.speed, 1, 5, 2)),
      autoCut: Boolean(c.autoCut),
      bleChunkBytes: [20, 60, 100, 180].includes(Number(c.bleChunkBytes)) ? Number(c.bleChunkBytes) : 100,
      baudRate: [9600, 19200, 38400, 57600, 115200].includes(Number(c.baudRate)) ? Number(c.baudRate) : 9600,

      promptAfterSaveDc: Boolean(c.promptAfterSaveDc)
    };
  }

  let cfg = loadConfig();

  function saveConfig(next) {
    cfg = normalizeConfig({ ...cfg, ...(next || {}) });
    try { localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg)); } catch {}
    return cfg;
  }

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function caps(str) { return String(str == null ? '' : str).toUpperCase(); }
  function toast(msg) { if (typeof showToast === 'function') showToast(msg); }
  function getOutlets() {
    if (window.AppOutlets && typeof window.AppOutlets.getAll === 'function') {
      return window.AppOutlets.getAll();
    }
    return ['AVM 1', 'AVM 2'];
  }
  function getDefaultOutlet() {
    if (window.AppOutlets && typeof window.AppOutlets.getDefault === 'function') {
      return window.AppOutlets.getDefault();
    }
    return getOutlets()[0] || 'AVM 1';
  }
  function canPrint() {
    if (window.AppRoles && typeof AppRoles.can === 'function') return AppRoles.can('printTags');
    return Boolean(window.AppUser && (window.AppUser.role === 'Owner' || window.AppUser.role === 'Staff'));
  }
  function formatCounter(total, index, c) {
    return c.counterFormat === 'INDEX_FIRST' ? `${index}/${total}` : `${total}/${index}`;
  }
  function formatTokenText(tok, c) {
    const clean = caps(tok || '').trim() || '—';
    return c.showTokenHash && !clean.startsWith('#') ? `#${clean}` : clean;
  }
  function fmtShortDate(ymd) {
    const s = String(ymd || '').trim();
    const p = s.split('-');
    if (p.length === 3 && p[0].length === 4) return `${p[2]}/${p[1]}/${p[0].slice(-2)}`;
    return s;
  }

  function isDryCleanItemLocal(it) {
    if (!it) return false;
    const cat = caps(it.category || '');
    const nm = caps(it.name || '');
    if (cat.includes('DRY') || cat.includes('DC')) return true;
    if (nm.includes('DRYCLEAN') || nm.includes('DRY CLEAN') || nm.includes('DRY-CLEAN') || /\bDC\b/.test(nm)) return true;
    return false;
  }
  function countTxnDryCleanQty(txn) {
    if (!txn || txn.type === 'PAYMENT' || !Array.isArray(txn.items)) return 0;
    let q = 0;
    txn.items.forEach(it => { if (isDryCleanItemLocal(it)) q += Number(it.qty || 0); });
    return Math.round(q * 100) / 100;
  }
  function countTxnTotalQty(txn) {
    if (!txn || txn.type === 'PAYMENT' || !Array.isArray(txn.items)) return 0;
    let q = 0;
    txn.items.forEach(it => { q += Number(it.qty || 0); });
    return Math.round(q * 100) / 100;
  }

  // --- CSS ---
  if (!document.getElementById('print-tags-css')) {
    const s = document.createElement('style');
    s.id = 'print-tags-css';
    s.textContent = `
      .pt-zero-pill {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 4px 10px; border-radius: 999px; margin-bottom: 10px;
        background: #F0FDF4; border: 1px solid #86EFAC; color: #166534;
        font-size: 11px; font-weight: 700;
      }
      .pt-preview-stage {
        background: #EEF4F6; border: 1px dashed #94A3B8; border-radius: 13px;
        padding: 14px 10px; display: flex; flex-direction: column; align-items: center; gap: 8px;
      }
      .pt-pv-row {
        display: flex; align-items: center; justify-content: center;
        gap: 10px; flex-wrap: wrap; width: 100%;
      }
      .pt-pv-tag {
        background: #FFFFFF; color: #000000; box-sizing: border-box;
        display: flex; flex-direction: column; align-items: center; justify-content: space-between;
        overflow: hidden; box-shadow: 0 4px 12px rgba(6,44,84,0.12);
        font-family: Poppins, "Noto Sans", system-ui, Arial, sans-serif;
        line-height: 1.05; text-align: center;
      }
      .pt-pv-line {
        width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
        display: flex; align-items: center; justify-content: center;
      }
      .pt-pv-div { width: 100%; background: #000000; flex-shrink: 0; }
      .pt-pv-meta { font-size: 10.5px; color: #475569; font-weight: 600; text-align: center; }

      .pt-preset-row {
        display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; margin-bottom: 10px;
        scrollbar-width: none; -ms-overflow-style: none;
      }
      .pt-preset-row::-webkit-scrollbar { display: none; }
      .pt-preset-btn {
        border: 1.5px solid var(--brand-border, #DCECEF); background: #F8FCFD;
        color: var(--brand-navy, #062C54); border-radius: 999px;
        padding: 5px 11px; font-family: inherit; font-size: 11px; font-weight: 700;
        white-space: nowrap; cursor: pointer; flex-shrink: 0;
      }
      .pt-preset-btn.active {
        background: var(--brand-navy, #062C54); border-color: var(--brand-navy, #062C54); color: #fff;
      }
      .pt-grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; margin-bottom: 9px; }
      .pt-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 9px; }
      .pt-chk-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 10px; }
      .pt-chk-pill {
        display: flex; align-items: center; gap: 7px; padding: 7px 9px;
        border-radius: 9px; border: 1px solid #DCECEF; background: #F8FCFD;
        font-size: 11.5px; font-weight: 600; color: var(--brand-navy, #062C54); cursor: pointer;
      }
      .pt-chk-pill input { width: 16px; height: 16px; accent-color: #0097A7; margin: 0; }
      .pt-range-row {
        display: flex; align-items: center; gap: 8px; margin-bottom: 8px;
      }
      .pt-range-row input[type="range"] { flex: 1; accent-color: #0097A7; }
      .pt-range-val { min-width: 44px; text-align: right; font-size: 11.5px; font-weight: 700; color: var(--brand-navy, #062C54); }
      .pt-conn-status {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 9px 11px; border-radius: 10px; margin-bottom: 10px;
        font-size: 11.5px; font-weight: 700;
      }
      .pt-conn-status.on { background: #DCFCE7; border: 1px solid #86EFAC; color: #166534; }
      .pt-conn-status.off { background: #F1F5F9; border: 1px solid #CBD5E1; color: #475569; }
      .pt-note {
        padding: 8px 10px; border-radius: 9px; margin-top: 8px;
        background: #FFFBEB; border: 1px solid #FCD34D;
        font-size: 11px; color: #92400E; line-height: 1.4;
      }
      .pt-select {
        width: 100%; height: 38px; padding: 0 9px; border-radius: 10px;
        border: 1.5px solid var(--brand-border, #DCECEF); background: #fff;
        font-family: inherit; font-size: 12.5px; font-weight: 600; color: var(--brand-navy, #062C54);
        box-sizing: border-box;
      }

      /* Ephemeral Print Modal */
      .pt-modal-bg {
        position: fixed; inset: 0; background: rgba(6,44,84,0.58);
        display: flex; align-items: center; justify-content: center;
        z-index: 10080; padding: 14px;
      }
      .pt-modal {
        width: 100%; max-width: 390px; max-height: 88vh; overflow-y: auto;
        background: #fff; border-radius: 18px; padding: 15px;
        box-shadow: 0 22px 48px rgba(6,44,84,0.3);
      }
      .pt-modal h4 {
        margin: 0 0 8px; font-size: 15.5px; color: var(--brand-navy, #062C54);
        display: flex; justify-content: space-between; align-items: center;
      }
      .pt-lot-list {
        max-height: 240px; overflow-y: auto; border: 1px solid #DCECEF;
        border-radius: 11px; margin: 10px 0;
      }
      .pt-lot-row {
        display: grid; grid-template-columns: 24px 1fr 68px; gap: 8px; align-items: center;
        padding: 8px 10px; border-bottom: 1px solid #EEF4F6;
      }
      .pt-lot-row:last-child { border-bottom: none; }
      .pt-lot-pcs {
        width: 100%; height: 32px; border-radius: 8px; text-align: center;
        border: 1.5px solid #CBD5E1; font-family: inherit; font-size: 13px; font-weight: 700;
        color: var(--brand-navy, #062C54); box-sizing: border-box;
      }
      .pt-btn-print {
        width: 100%; height: 44px; border: none; border-radius: 11px;
        background: linear-gradient(135deg, var(--brand-navy, #062C54) 0%, #0A417A 100%);
        color: #fff; font-family: inherit; font-size: 14px; font-weight: 700;
        cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      }
      .pt-btn-print:disabled { opacity: 0.6; }
      .pt-btn-tag-action {
        height: 42px; border-radius: 11px;
        border: 1.5px solid var(--brand-navy, #062C54);
        background: #F0F7FF; color: var(--brand-navy, #062C54);
        font-family: inherit; font-size: 13px; font-weight: 700;
        cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
      }
    `;
    document.head.appendChild(s);
  }

  // --- Ephemeral Tag Expansion (in-memory only) ---
  function expandTags(entries, c) {
    const out = [];
    (entries || []).forEach(ent => {
      const count = Math.max(0, Math.min(200, Math.round(Number(ent.count || ent.pcs || 0))));
      if (count <= 0) return;
      const outlet = caps(ent.outlet || getDefaultOutlet()).trim() || 'AVM 1';
      const tokenNo = caps(ent.tokenNo || '').trim() || '—';
      const customer = caps(ent.customer || ent.partyName || '').trim();
      const dateStr = fmtShortDate(ent.date || ent.billDate || '');
      for (let i = 1; i <= count; i++) {
        out.push({
          outlet,
          tokenNo,
          tokenText: formatTokenText(tokenNo, c),
          total: count,
          index: i,
          counterText: formatCounter(count, i, c),
          customer,
          dateStr
        });
      }
    });
    return out;
  }

  // --- Connection Helpers (BLE & Web Serial) ---
  function getConnectionStatus() {
    if (cfg.connMode === 'BLE') {
      const ok = Boolean(bleDevice && bleDevice.gatt && bleDevice.gatt.connected && bleChar);
      return { ok, label: ok ? `Bluetooth Connected: ${bleDevice.name || 'Printer'}` : 'Bluetooth Not Connected' };
    }
    if (cfg.connMode === 'USB_SERIAL') {
      const ok = Boolean(usbPort && usbPort.writable);
      return { ok, label: ok ? 'USB Serial Printer Connected' : 'USB Serial Not Connected' };
    }
    return { ok: true, label: 'System / Wi-Fi Print Ready' };
  }

  async function connectBlePrinter() {
    if (!navigator.bluetooth || typeof navigator.bluetooth.requestDevice !== 'function') {
      toast('Web Bluetooth not supported in this browser — use Chromium or System Print');
      return false;
    }
    try {
      const device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: BLE_SERVICE_UUIDS
      });
      if (!device || !device.gatt) return false;
      device.addEventListener('gattserverdisconnected', () => {
        bleChar = null;
      });
      const server = await device.gatt.connect();
      let foundChar = null;
      let noResp = false;

      // Try known printer service UUIDs first, then fall back to all primary services
      const services = await server.getPrimaryServices().catch(() => []);
      for (const svc of services) {
        const chars = await svc.getCharacteristics().catch(() => []);
        for (const ch of chars) {
          if (ch.properties && (ch.properties.writeWithoutResponse || ch.properties.write)) {
            foundChar = ch;
            noResp = Boolean(ch.properties.writeWithoutResponse && !ch.properties.write);
            break;
          }
        }
        if (foundChar) break;
      }

      if (!foundChar) {
        try { device.gatt.disconnect(); } catch {}
        toast('No writable print channel found (printer may be Classic BT SPP)');
        return false;
      }

      bleDevice = device;
      bleChar = foundChar;
      bleUseNoResp = noResp;
      toast(`Connected: ${device.name || 'Bluetooth Printer'}`);
      return true;
    } catch (err) {
      if (err && err.name === 'NotFoundError') return false;
      toast('Bluetooth connection cancelled or failed');
      return false;
    }
  }

  function disconnectBlePrinter() {
    try {
      if (bleDevice && bleDevice.gatt && bleDevice.gatt.connected) bleDevice.gatt.disconnect();
    } catch {}
    bleDevice = null;
    bleChar = null;
    toast('Bluetooth disconnected');
  }

  async function connectUsbSerialPrinter() {
    if (!navigator.serial || typeof navigator.serial.requestPort !== 'function') {
      toast('Web Serial not supported here — use Desktop Chromium or System Print');
      return false;
    }
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: cfg.baudRate || 9600 });
      usbPort = port;
      toast('USB Serial printer connected');
      return true;
    } catch (err) {
      if (err && err.name === 'NotFoundError') return false;
      toast('USB Serial connection failed');
      return false;
    }
  }

  async function disconnectUsbSerialPrinter() {
    try {
      if (usbPort) await usbPort.close();
    } catch {}
    usbPort = null;
    toast('USB Serial disconnected');
  }

  function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

  async function writeBytesToBle(bytes) {
    if (!bleChar || !(bleDevice && bleDevice.gatt && bleDevice.gatt.connected)) {
      const ok = await connectBlePrinter();
      if (!ok || !bleChar) throw new Error('Bluetooth printer not connected');
    }
    const chunkSize = cfg.bleChunkBytes || 100;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const slice = bytes.slice(i, i + chunkSize);
      if (bleUseNoResp && typeof bleChar.writeValueWithoutResponse === 'function') {
        await bleChar.writeValueWithoutResponse(slice);
      } else if (typeof bleChar.writeValueWithResponse === 'function') {
        await bleChar.writeValueWithResponse(slice);
      } else {
        await bleChar.writeValue(slice);
      }
      await delay(chunkSize <= 40 ? 22 : 12);
    }
  }

  async function writeBytesToUsbSerial(bytes) {
    if (!usbPort || !usbPort.writable) {
      const ok = await connectUsbSerialPrinter();
      if (!ok || !usbPort || !usbPort.writable) throw new Error('USB Serial printer not connected');
    }
    const writer = usbPort.writable.getWriter();
    try {
      await writer.write(bytes);
    } finally {
      writer.releaseLock();
    }
  }

  // --- Ephemeral Canvas Tag Renderer (for Bitmap TSPL / ZPL / ESC/POS) ---
  function mmToDots(mm, dpi) {
    return Math.max(1, Math.round((Number(mm) / 25.4) * dpi));
  }

  function drawRoundedRectCanvas(ctx, x, y, w, h, r) {
    const cr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + cr, y);
    ctx.lineTo(x + w - cr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + cr);
    ctx.lineTo(x + w, y + h - cr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
    ctx.lineTo(x + cr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - cr);
    ctx.lineTo(x, y + cr);
    ctx.quadraticCurveTo(x, y, x + cr, y);
    ctx.closePath();
  }

  function renderTagCanvas(tag, c) {
    const dpi = c.dpi || 203;
    const W = mmToDots(c.widthMm, dpi);
    const H = mmToDots(c.heightMm, dpi);
    const borderPx = Math.round(mmToDots(c.borderMm, dpi) * (c.borderMm > 0 ? 1 : 0));
    const divPx = c.showDividers && c.dividerMm > 0 ? Math.max(1, mmToDots(c.dividerMm, dpi)) : 0;
    const padPx = mmToDots(c.paddingMm, dpi);
    const radPx = mmToDots(c.radiusMm, dpi);

    const base = document.createElement('canvas');
    base.width = W;
    base.height = H;
    const ctx = base.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    // Outer border (drawn fully inside canvas bounds)
    if (c.borderMm > 0 && borderPx > 0) {
      const half = borderPx / 2;
      drawRoundedRectCanvas(ctx, half, half, W - borderPx, H - borderPx, radPx);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = borderPx;
      ctx.stroke();
    }

    const innerX = borderPx + padPx;
    const innerW = Math.max(16, W - innerX * 2);
    const innerTop = borderPx + padPx;
    const innerBottom = H - borderPx - padPx;
    const innerH = Math.max(16, innerBottom - innerTop);

    // Build vertical zones based on enabled lines
    const zones = [];
    if (c.showOutlet) zones.push({ kind: 'outlet', text: tag.outlet, sizePx: mmToDots(c.outletSizeMm, dpi), weight: c.fontWeight });
    if (c.showToken) zones.push({ kind: 'token', text: tag.tokenText, sizePx: mmToDots(c.tokenSizeMm, dpi), weight: c.fontWeight });
    if (c.showCounter) zones.push({ kind: 'counter', text: tag.counterText, sizePx: mmToDots(c.counterSizeMm, dpi), weight: c.fontWeight });
    const extraParts = [];
    if (c.showCustomer && tag.customer) extraParts.push(tag.customer);
    if (c.showDate && tag.dateStr) extraParts.push(tag.dateStr);
    if (extraParts.length) {
      zones.push({ kind: 'extra', text: extraParts.join(' • '), sizePx: Math.max(10, Math.round(mmToDots(2.2, dpi))), weight: 700 });
    }

    if (!zones.length) return base;

    const totalDesired = zones.reduce((s, z) => s + z.sizePx * 1.18, 0) + Math.max(0, zones.length - 1) * (divPx + 4);
    const scale = totalDesired > innerH ? (innerH / totalDesired) : 1;
    const availForText = Math.max(10, innerH - Math.max(0, zones.length - 1) * (divPx + Math.max(2, Math.round(4 * scale))));
    const rawSum = zones.reduce((s, z) => s + z.sizePx, 0) || 1;

    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let curY = innerTop;
    const divPad = Math.max(1, Math.round(2 * scale));
    const FONT_FAM = 'Poppins, "Noto Sans", system-ui, Arial, sans-serif';

    zones.forEach((z, idx) => {
      const slotH = Math.round((z.sizePx / rawSum) * availForText);
      let fSize = Math.max(10, Math.round(z.sizePx * scale));
      ctx.font = `${z.weight} ${fSize}px ${FONT_FAM}`;
      // Auto-shrink slightly if long token/outlet exceeds inner width
      const measured = ctx.measureText(z.text).width;
      if (measured > innerW && measured > 0) {
        fSize = Math.max(9, Math.floor(fSize * (innerW / measured) * 0.98));
        ctx.font = `${z.weight} ${fSize}px ${FONT_FAM}`;
      }
      ctx.fillText(z.text, W / 2, curY + slotH / 2, innerW);
      curY += slotH;

      if (idx < zones.length - 1 && divPx > 0) {
        curY += divPad;
        const dx = borderPx + Math.round(padPx * 0.7);
        const dw = Math.max(10, W - dx * 2);
        ctx.fillRect(dx, curY, dw, divPx);
        curY += divPx + divPad;
      }
    });

    if (!c.rotation) return base;

    const rot = c.rotation;
    const out = document.createElement('canvas');
    if (rot === 90 || rot === 270) {
      out.width = H;
      out.height = W;
    } else {
      out.width = W;
      out.height = H;
    }
    const rctx = out.getContext('2d');
    rctx.fillStyle = '#FFFFFF';
    rctx.fillRect(0, 0, out.width, out.height);
    rctx.translate(out.width / 2, out.height / 2);
    rctx.rotate((rot * Math.PI) / 180);
    rctx.drawImage(base, -W / 2, -H / 2);
    base.width = 0; base.height = 0;
    return out;
  }

  function packCanvasMono(canvas, blackBitIsOne) {
    const w = canvas.width;
    const h = canvas.height;
    const bytesPerRow = Math.ceil(w / 8);
    const data = new Uint8Array(bytesPerRow * h);
    if (!blackBitIsOne) data.fill(0xFF); // TSPL: 1=white, 0=black

    const ctx = canvas.getContext('2d');
    const imgData = ctx.getImageData(0, 0, w, h).data;
    const threshold = 165;

    for (let y = 0; y < h; y++) {
      const rowOff = y * bytesPerRow;
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const lum = imgData[idx] * 0.299 + imgData[idx + 1] * 0.587 + imgData[idx + 2] * 0.114;
        const isBlack = lum < threshold;
        if (isBlack) {
          const byteIdx = rowOff + (x >> 3);
          const bitMask = 1 << (7 - (x & 7));
          if (blackBitIsOne) data[byteIdx] |= bitMask;
          else data[byteIdx] &= ~bitMask;
        }
      }
    }
    return { bytesPerRow, height: h, data };
  }

  function concatUint8(arrays) {
    const total = arrays.reduce((s, a) => s + a.length, 0);
    const out = new Uint8Array(total);
    let pos = 0;
    arrays.forEach(a => { out.set(a, pos); pos += a.length; });
    return out;
  }

  function bytesToHexUpper(bytes) {
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, '0').toUpperCase();
    }
    return hex;
  }

  function buildRawPayload(tags, c) {
    const te = new TextEncoder();
    const parts = [];
    const pushStr = (str) => parts.push(te.encode(str));
    const dpi = c.dpi || 203;
    const wMm = c.widthMm;
    const hMm = c.heightMm;
    const isRotated90 = c.rotation === 90 || c.rotation === 270;
    const physW = isRotated90 ? hMm : wMm;
    const physH = isRotated90 ? wMm : hMm;

    if (c.language === 'TSPL') {
      pushStr(`SIZE ${physW} mm, ${physH} mm\r\n`);
      pushStr(`GAP ${c.gapMm} mm, 0 mm\r\n`);
      pushStr(`SPEED ${c.speed}\r\n`);
      pushStr(`DENSITY ${c.darkness}\r\n`);
      pushStr(`DIRECTION 1\r\n`);
      pushStr(`REFERENCE 0,0\r\n`);

      if (c.renderMode === 'BITMAP') {
        tags.forEach(tag => {
          const canvas = renderTagCanvas(tag, c);
          const packed = packCanvasMono(canvas, false); // TSPL: 0 = black dot
          canvas.width = 0; canvas.height = 0;
          pushStr(`CLS\r\n`);
          pushStr(`BITMAP 0,0,${packed.bytesPerRow},${packed.height},0,`);
          parts.push(packed.data);
          pushStr(`\r\nPRINT 1,1\r\n`);
        });
      } else {
        const W = mmToDots(physW, dpi);
        const H = mmToDots(physH, dpi);
        const bd = Math.max(0, mmToDots(c.borderMm, dpi));
        const cx = Math.round(W / 2);
        const escTspl = (t) => String(t || '').replace(/"/g, "'");
        tags.forEach(tag => {
          pushStr(`CLS\r\n`);
          if (bd > 0) pushStr(`BOX 0,0,${W - 1},${H - 1},${bd}\r\n`);
          let ry = Math.max(10, Math.round(H * 0.14));
          if (c.showOutlet) {
            pushStr(`TEXT ${Math.max(4, cx - Math.round(tag.outlet.length * 6))},${ry},"2",0,1,1,"${escTspl(tag.outlet)}"\r\n`);
            ry += Math.round(H * 0.25);
          }
          if (c.showToken) {
            pushStr(`TEXT ${Math.max(4, cx - Math.round(tag.tokenText.length * 12))},${ry},"4",0,1,1,"${escTspl(tag.tokenText)}"\r\n`);
            ry += Math.round(H * 0.34);
          }
          if (c.showCounter) {
            pushStr(`TEXT ${Math.max(4, cx - Math.round(tag.counterText.length * 8))},${ry},"3",0,1,1,"${escTspl(tag.counterText)}"\r\n`);
          }
          pushStr(`PRINT 1,1\r\n`);
        });
      }
      if (c.feedMm > 0 && c.gapMm === 0) {
        pushStr(`FEED ${mmToDots(c.feedMm, dpi)}\r\n`);
      }
      if (c.autoCut) pushStr(`CUT\r\n`);
      return concatUint8(parts);
    }

    if (c.language === 'ZPL') {
      const W = mmToDots(physW, dpi);
      const H = mmToDots(physH, dpi);
      const mdVal = Math.round(((c.darkness - 1) / 14) * 30 - 5);
      tags.forEach(tag => {
        pushStr(`^XA\n^PW${W}\n^LL${H}\n^MD${mdVal}\n^PR${c.speed}\n`);
        if (c.renderMode === 'BITMAP') {
          const canvas = renderTagCanvas(tag, c);
          const packed = packCanvasMono(canvas, true); // ZPL: 1 = black dot
          canvas.width = 0; canvas.height = 0;
          const totalBytes = packed.data.length;
          pushStr(`^FO0,0^GFA,${totalBytes},${totalBytes},${packed.bytesPerRow},${bytesToHexUpper(packed.data)}^FS\n`);
        } else {
          const bd = Math.max(0, mmToDots(c.borderMm, dpi));
          if (bd > 0) pushStr(`^FO0,0^GB${W},${H},${bd}^FS\n`);
          if (c.showOutlet) pushStr(`^FO0,${Math.round(H * 0.12)}^A0N,${mmToDots(c.outletSizeMm, dpi)},${mmToDots(c.outletSizeMm, dpi)}^FB${W},1,0,C^FD${tag.outlet}^FS\n`);
          if (c.showToken) pushStr(`^FO0,${Math.round(H * 0.34)}^A0N,${mmToDots(c.tokenSizeMm, dpi)},${mmToDots(c.tokenSizeMm, dpi)}^FB${W},1,0,C^FD${tag.tokenText}^FS\n`);
          if (c.showCounter) pushStr(`^FO0,${Math.round(H * 0.72)}^A0N,${mmToDots(c.counterSizeMm, dpi)},${mmToDots(c.counterSizeMm, dpi)}^FB${W},1,0,C^FD${tag.counterText}^FS\n`);
        }
        if (c.autoCut) pushStr(`^MMC\n`);
        pushStr(`^XZ\n`);
      });
      return concatUint8(parts);
    }

    // ESC/POS (generic thermal receipt/roll)
    parts.push(new Uint8Array([0x1B, 0x40])); // ESC @ init
    tags.forEach(tag => {
      if (c.renderMode === 'BITMAP') {
        const canvas = renderTagCanvas(tag, c);
        const packed = packCanvasMono(canvas, true); // ESC/POS: 1 = black dot
        canvas.width = 0; canvas.height = 0;
        const xL = packed.bytesPerRow & 0xFF;
        const xH = (packed.bytesPerRow >> 8) & 0xFF;
        const yL = packed.height & 0xFF;
        const yH = (packed.height >> 8) & 0xFF;
        parts.push(new Uint8Array([0x1B, 0x61, 0x01])); // center
        parts.push(new Uint8Array([0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH]));
        parts.push(packed.data);
        pushStr('\n');
      } else {
        parts.push(new Uint8Array([0x1B, 0x61, 0x01]));
        if (c.showOutlet) pushStr(`${tag.outlet}\n`);
        if (c.showToken) {
          parts.push(new Uint8Array([0x1D, 0x21, 0x11]));
          pushStr(`${tag.tokenText}\n`);
          parts.push(new Uint8Array([0x1D, 0x21, 0x00]));
        }
        if (c.showCounter) pushStr(`${tag.counterText}\n`);
        pushStr('--------\n');
      }
      if (c.feedMm > 0) {
        const lines = Math.max(1, Math.min(6, Math.round(c.feedMm / 3)));
        parts.push(new Uint8Array([0x1B, 0x64, lines]));
      }
    });
    if (c.autoCut) parts.push(new Uint8Array([0x1D, 0x56, 0x42, 0x00]));
    return concatUint8(parts);
  }

  // --- Ephemeral System / Browser Print (@page exact mm sizing) ---
  function buildTagInnerHtml(tag, c) {
    const parts = [];
    if (c.showOutlet) {
      parts.push(`<div class="tl" style="font-size:${c.outletSizeMm}mm;font-weight:${c.fontWeight};">${esc(tag.outlet)}</div>`);
    }
    if (c.showToken) {
      if (parts.length && c.showDividers && c.dividerMm > 0) {
        parts.push(`<div class="td" style="height:${c.dividerMm}mm;"></div>`);
      }
      parts.push(`<div class="tl" style="font-size:${c.tokenSizeMm}mm;font-weight:${c.fontWeight};">${esc(tag.tokenText)}</div>`);
    }
    if (c.showCounter) {
      if (parts.length && c.showDividers && c.dividerMm > 0) {
        parts.push(`<div class="td" style="height:${c.dividerMm}mm;"></div>`);
      }
      parts.push(`<div class="tl" style="font-size:${c.counterSizeMm}mm;font-weight:${c.fontWeight};">${esc(tag.counterText)}</div>`);
    }
    const extras = [];
    if (c.showCustomer && tag.customer) extras.push(esc(tag.customer));
    if (c.showDate && tag.dateStr) extras.push(esc(tag.dateStr));
    if (extras.length) {
      parts.push(`<div class="tl" style="font-size:2.1mm;font-weight:700;">${extras.join(' • ')}</div>`);
    }
    return parts.join('');
  }

  function printViaSystemDialog(tags, c) {
    return new Promise((resolve) => {
      const rot = c.rotation || 0;
      const isRot90 = rot === 90 || rot === 270;
      const pageW = isRot90 ? c.heightMm : c.widthMm;
      const pageH = isRot90 ? c.widthMm : c.heightMm;

      const iframe = document.createElement('iframe');
      iframe.setAttribute('aria-hidden', 'true');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.style.visibility = 'hidden';
      document.body.appendChild(iframe);

      const tagsHtml = tags.map(t => `
        <div class="page">
          <div class="tag-rot">
            <div class="tag" style="width:${c.widthMm}mm;height:${c.heightMm}mm;border:${c.borderMm > 0 ? `${c.borderMm}mm solid #000` : 'none'};border-radius:${c.radiusMm}mm;padding:${c.paddingMm}mm;">
              ${buildTagInnerHtml(t, c)}
            </div>
          </div>
        </div>
      `).join('');

      const rotCss = rot ? `transform:rotate(${rot}deg);transform-origin:center center;` : '';
      const docHtml = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<title>Print Tags</title>
<style>
  @page { size: ${pageW}mm ${pageH}mm; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body {
    margin: 0; padding: 0; background: #fff; color: #000;
    font-family: Poppins, "Noto Sans", system-ui, Arial, sans-serif;
  }
  .page {
    width: ${pageW}mm; height: ${pageH}mm;
    display: flex; align-items: center; justify-content: center;
    page-break-after: always; break-after: page; overflow: hidden;
  }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .tag-rot {
    display: flex; align-items: center; justify-content: center;
    ${rotCss}
  }
  .tag {
    background: #fff; color: #000; overflow: hidden;
    display: flex; flex-direction: column; align-items: center; justify-content: space-between;
    text-align: center; line-height: 1.04;
  }
  .tl {
    width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
  }
  .td { width: 100%; background: #000; flex-shrink: 0; }
</style>
</head>
<body>${tagsHtml}</body>
</html>`;

      const cleanup = () => {
        try { iframe.remove(); } catch {}
        resolve(true);
      };

      iframe.onload = () => {
        try {
          const win = iframe.contentWindow;
          win.addEventListener('afterprint', cleanup, { once: true });
          win.focus();
          win.print();
          setTimeout(cleanup, 15000);
        } catch {
          cleanup();
        }
      };

      try {
        const idoc = iframe.contentDocument || iframe.contentWindow.document;
        idoc.open();
        idoc.write(docHtml);
        idoc.close();
      } catch {
        cleanup();
      }
    });
  }

  // Main ephemeral print runner: reads -> prints immediately -> discards everything
  async function printEntriesNow(rawEntries) {
    if (!canPrint()) {
      toast('Print permission disabled');
      return false;
    }
    if (printingBusy) return false;

    const c = { ...cfg };
    let tags = expandTags(rawEntries, c);
    if (!tags.length) {
      toast('No tags to print (check piece count)');
      return false;
    }

    printingBusy = true;
    try {
      if (c.connMode === 'BLE') {
        toast(`Sending ${tags.length} tag${tags.length === 1 ? '' : 's'} via Bluetooth...`);
        let payload = buildRawPayload(tags, c);
        await writeBytesToBle(payload);
        payload = null;
        toast(`Printed ${tags.length} tag${tags.length === 1 ? '' : 's'} (nothing saved)`);
        return true;
      }
      if (c.connMode === 'USB_SERIAL') {
        toast(`Sending ${tags.length} tag${tags.length === 1 ? '' : 's'} via USB...`);
        let payload = buildRawPayload(tags, c);
        await writeBytesToUsbSerial(payload);
        payload = null;
        toast(`Printed ${tags.length} tag${tags.length === 1 ? '' : 's'} (nothing saved)`);
        return true;
      }
      await printViaSystemDialog(tags, c);
      return true;
    } catch (err) {
      toast((err && err.message) || 'Print failed — check printer connection');
      return false;
    } finally {
      // Immediately wipe ephemeral tag list from memory
      tags.length = 0;
      tags = null;
      printingBusy = false;
    }
  }

  // --- Shared Visual Tag Preview HTML ---
  function renderPreviewTagHtml(tag, c, pxPerMm = 3.2) {
    const wPx = Math.round(c.widthMm * pxPerMm);
    const hPx = Math.round(c.heightMm * pxPerMm);
    const bdPx = c.borderMm > 0 ? Math.max(1, Math.round(c.borderMm * pxPerMm * 10) / 10) : 0;
    const divPx = c.showDividers && c.dividerMm > 0 ? Math.max(1, Math.round(c.dividerMm * pxPerMm * 10) / 10) : 0;
    const padPx = Math.max(2, Math.round(c.paddingMm * pxPerMm));
    const radPx = Math.round(c.radiusMm * pxPerMm);

    const lines = [];
    if (c.showOutlet) {
      lines.push(`<div class="pt-pv-line" style="font-size:${(c.outletSizeMm * pxPerMm).toFixed(1)}px;font-weight:${c.fontWeight};">${esc(tag.outlet)}</div>`);
    }
    if (c.showToken) {
      if (lines.length && divPx > 0) lines.push(`<div class="pt-pv-div" style="height:${divPx}px;"></div>`);
      lines.push(`<div class="pt-pv-line" style="font-size:${(c.tokenSizeMm * pxPerMm).toFixed(1)}px;font-weight:${c.fontWeight};">${esc(tag.tokenText)}</div>`);
    }
    if (c.showCounter) {
      if (lines.length && divPx > 0) lines.push(`<div class="pt-pv-div" style="height:${divPx}px;"></div>`);
      lines.push(`<div class="pt-pv-line" style="font-size:${(c.counterSizeMm * pxPerMm).toFixed(1)}px;font-weight:${c.fontWeight};">${esc(tag.counterText)}</div>`);
    }
    const extraParts = [];
    if (c.showCustomer && tag.customer) extraParts.push(esc(tag.customer));
    if (c.showDate && tag.dateStr) extraParts.push(esc(tag.dateStr));
    if (extraParts.length) {
      lines.push(`<div class="pt-pv-line" style="font-size:${(2.1 * pxPerMm).toFixed(1)}px;font-weight:700;">${extraParts.join(' • ')}</div>`);
    }
    return `
      <div class="pt-pv-tag" style="width:${wPx}px;height:${hPx}px;border:${bdPx > 0 ? `${bdPx}px solid #000` : '1px dashed #cbd5e1'};border-radius:${radPx}px;padding:${padPx}px;">
        ${lines.join('')}
      </div>`;
  }

  // --- Ephemeral Print Modal for a Single Bill ---
  function openBillPrintModal(txn) {
    if (!canPrint()) { toast('Print permission disabled'); return; }
    if (!txn || txn.type === 'PAYMENT') return;

    const outlets = getOutlets();
    const dcQty = countTxnDryCleanQty(txn);
    const totalQty = countTxnTotalQty(txn);
    let selOutlet = caps(txn.outlet || getDefaultOutlet()).trim() || getDefaultOutlet();
    if (!outlets.includes(selOutlet)) outlets.push(selOutlet);
    let tokVal = caps(txn.tokenNo || '').trim() || '1';
    let countVal = Math.max(1, Math.round(dcQty > 0 ? dcQty : (totalQty > 0 ? totalQty : 1)));

    const bg = document.createElement('div');
    bg.className = 'pt-modal-bg';
    bg.innerHTML = `
      <div class="pt-modal">
        <h4>Print Dryclean Tags <button type="button" id="ptm-x" style="border:none;background:none;font-size:19px;cursor:pointer;color:#64748b;">✕</button></h4>
        <div class="pt-zero-pill">Reads live • Prints immediately • Saves zero data</div>
        <div class="pt-grid3">
          <div>
            <label class="st-label">Outlet</label>
            <select id="ptm-outlet" class="pt-select">${outlets.map(o => `<option value="${esc(o)}" ${o === selOutlet ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>
          </div>
          <div>
            <label class="st-label">Token No.</label>
            <input type="text" id="ptm-tok" class="st-input" style="height:38px;font-weight:700;" value="${esc(tokVal)}" />
          </div>
          <div>
            <label class="st-label">Tags Count</label>
            <input type="number" id="ptm-cnt" class="st-input" style="height:38px;font-weight:700;text-align:center;" min="1" max="200" value="${countVal}" />
          </div>
        </div>
        <div style="font-size:11px;color:#64748b;margin-bottom:8px;">
          ${dcQty > 0 ? `Auto-detected <strong>${dcQty}</strong> dryclean item(s) on this bill.` : `No dryclean category item detected — defaulted to ${countVal} tag(s).`} Adjust count for this print only.
        </div>
        <div class="pt-preview-stage" id="ptm-pv"></div>
        <div class="mod-actions" style="margin-top:12px;">
          <button type="button" class="btn-danger" id="ptm-cancel" style="border-color:#cbd5e1;color:#475569;">Cancel</button>
          <button type="button" class="pt-btn-print" id="ptm-go" style="flex:1.4;">Print ${countVal} Tag${countVal === 1 ? '' : 's'}</button>
        </div>
      </div>
    `;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.querySelector('#ptm-x').onclick = close;
    bg.querySelector('#ptm-cancel').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

    const outEl = bg.querySelector('#ptm-outlet');
    const tokEl = bg.querySelector('#ptm-tok');
    const cntEl = bg.querySelector('#ptm-cnt');
    const pvEl = bg.querySelector('#ptm-pv');
    const goBtn = bg.querySelector('#ptm-go');

    const drawPv = () => {
      selOutlet = caps(outEl.value || getDefaultOutlet());
      tokVal = caps(tokEl.value.trim()) || '—';
      countVal = Math.max(1, Math.min(200, Math.round(Number(cntEl.value) || 1)));
      const sampleTags = expandTags([{
        outlet: selOutlet, tokenNo: tokVal, count: countVal,
        customer: txn.partyName || '', date: txn.date || ''
      }], cfg);
      const first = sampleTags[0];
      const second = sampleTags[1] || null;
      const pxScale = Math.min(3.3, 130 / Math.max(cfg.widthMm, cfg.heightMm));
      pvEl.innerHTML = `
        <div class="pt-pv-row">
          ${renderPreviewTagHtml(first, cfg, pxScale)}
          ${second ? renderPreviewTagHtml(second, cfg, pxScale) : ''}
        </div>
        <div class="pt-pv-meta">${esc(first.counterText)}${countVal > 1 ? ` … ${esc(sampleTags[sampleTags.length - 1].counterText)}` : ''} (${countVal} tags • ${cfg.widthMm}×${cfg.heightMm}mm)</div>
      `;
      goBtn.textContent = `Print ${countVal} Tag${countVal === 1 ? '' : 's'}`;
    };

    outEl.onchange = drawPv;
    tokEl.oninput = drawPv;
    cntEl.oninput = drawPv;
    drawPv();

    goBtn.onclick = async () => {
      goBtn.disabled = true;
      goBtn.textContent = 'Printing...';
      await printEntriesNow([{
        outlet: selOutlet,
        tokenNo: tokVal,
        count: countVal,
        customer: txn.partyName || '',
        date: txn.date || ''
      }]);
      close();
    };
  }

  // --- Ephemeral Print Modal for an Entire DC Lot ---
  function openLotPrintModal(lot) {
    if (!canPrint()) { toast('Print permission disabled'); return; }
    const entries = (lot && Array.isArray(lot.entries)) ? lot.entries : [];
    if (!entries.length) { toast('No entries in this lot'); return; }

    // Purely local in-memory checklist
    const rows = entries.map(e => ({
      checked: true,
      outlet: caps(e.outlet || getDefaultOutlet()).trim() || getDefaultOutlet(),
      tokenNo: caps(e.tokenNo || '').trim() || '—',
      partyName: caps(e.partyName || 'CUSTOMER'),
      date: e.billDate || lot.date || '',
      count: Math.max(1, Math.round(Number(e.pcs || 1)))
    }));

    const bg = document.createElement('div');
    bg.className = 'pt-modal-bg';
    bg.innerHTML = `
      <div class="pt-modal">
        <h4>Print Lot Tags • ${esc(caps(lot.lotNo || 'DC'))} <button type="button" id="ptl-x" style="border:none;background:none;font-size:19px;cursor:pointer;color:#64748b;">✕</button></h4>
        <div class="pt-zero-pill">Batch in memory only • Prints &amp; discards immediately</div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:#475569;">
          <span>Format: <strong>${cfg.counterFormat === 'TOTAL_FIRST' ? 'Total/Item (12/1)' : 'Item/Total (1/12)'}</strong></span>
          <button type="button" id="ptl-toggle" style="border:none;background:none;color:#0097A7;font-weight:700;cursor:pointer;font-size:11.5px;">Toggle All</button>
        </div>
        <div class="pt-lot-list" id="ptl-list"></div>
        <div class="mod-actions" style="margin-top:8px;">
          <button type="button" class="btn-danger" id="ptl-cancel" style="border-color:#cbd5e1;color:#475569;">Cancel</button>
          <button type="button" class="pt-btn-print" id="ptl-go" style="flex:1.5;">Print Tags</button>
        </div>
      </div>
    `;
    document.body.appendChild(bg);
    const close = () => { rows.length = 0; bg.remove(); };
    bg.querySelector('#ptl-x').onclick = close;
    bg.querySelector('#ptl-cancel').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

    const listEl = bg.querySelector('#ptl-list');
    const goBtn = bg.querySelector('#ptl-go');

    const updateBtn = () => {
      const totalTags = rows.reduce((s, r) => s + (r.checked ? Math.max(0, Math.round(r.count || 0)) : 0), 0);
      goBtn.textContent = totalTags > 0 ? `Print All (${totalTags} Tags)` : 'Select Tokens';
      goBtn.disabled = totalTags <= 0;
    };

    const drawRows = () => {
      listEl.innerHTML = rows.map((r, i) => `
        <div class="pt-lot-row" data-ri="${i}">
          <input type="checkbox" data-chk="1" ${r.checked ? 'checked' : ''} style="width:18px;height:18px;accent-color:#0097A7;" />
          <div style="min-width:0;">
            <div style="font-size:12.5px;font-weight:700;color:var(--brand-navy,#062C54);">${esc(r.outlet)} • #${esc(r.tokenNo)}</div>
            <div class="pt-lot-sub" style="font-size:10.5px;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(r.partyName)} → ${esc(formatCounter(r.count, 1, cfg))}…${esc(formatCounter(r.count, r.count, cfg))}</div>
          </div>
          <input type="number" class="pt-lot-pcs" data-cnt="1" min="1" max="200" value="${r.count}" />
        </div>
      `).join('');

      listEl.querySelectorAll('.pt-lot-row').forEach(el => {
        const i = Number(el.dataset.ri);
        el.querySelector('[data-chk]').onchange = (e) => {
          rows[i].checked = e.target.checked;
          updateBtn();
        };
        el.querySelector('[data-cnt]').oninput = (e) => {
          rows[i].count = Math.max(1, Math.min(200, Math.round(Number(e.target.value) || 1)));
          const sub = el.querySelector('.pt-lot-sub');
          if (sub) sub.textContent = `${rows[i].partyName} → ${formatCounter(rows[i].count, 1, cfg)}…${formatCounter(rows[i].count, rows[i].count, cfg)}`;
          updateBtn();
        };
      });
      updateBtn();
    };

    bg.querySelector('#ptl-toggle').onclick = () => {
      const allOn = rows.every(r => r.checked);
      rows.forEach(r => { r.checked = !allOn; });
      drawRows();
    };

    goBtn.onclick = async () => {
      const chosen = rows.filter(r => r.checked && r.count > 0).map(r => ({
        outlet: r.outlet, tokenNo: r.tokenNo, count: r.count, customer: r.partyName, date: r.date
      }));
      if (!chosen.length) return;
      goBtn.disabled = true;
      goBtn.textContent = 'Printing...';
      await printEntriesNow(chosen);
      chosen.length = 0;
      close();
    };

    drawRows();
  }

  // --- Settings -> Printing Tab Renderer ---
  function renderSettingsTab(host) {
    const outlets = getOutlets();
    if (pvOutletIdx >= outlets.length) pvOutletIdx = 0;

    const status = getConnectionStatus();
    const dpi = cfg.dpi || 203;
    const dotsW = mmToDots(cfg.widthMm, dpi);
    const dotsH = mmToDots(cfg.heightMm, dpi);

    host.innerHTML = `
      <div class="st-card">
        <h4>
          <span>Live Tag Preview</span>
          <button type="button" class="st-btn sm" id="pt-pv-swap-out">${esc(outlets[pvOutletIdx] || 'AVM 1')} ↻</button>
        </h4>
        <div class="pt-zero-pill">No print history saved — reads, prints &amp; deletes immediately</div>
        <div class="pt-preview-stage" id="pt-live-preview"></div>
        <div class="pt-grid2" style="margin-top:10px;margin-bottom:0;">
          <div>
            <label class="st-label" for="pt-pv-tok">Sample Token</label>
            <input type="text" id="pt-pv-tok" class="st-input" style="height:36px;" value="${esc(pvToken)}" />
          </div>
          <div>
            <label class="st-label" for="pt-pv-tot">Sample DC Items</label>
            <input type="number" id="pt-pv-tot" class="st-input" style="height:36px;" min="1" max="200" value="${pvTotal}" />
          </div>
        </div>
      </div>

      <div class="st-card">
        <h4>Shape, Dimensions &amp; Border Thickness</h4>
        <p class="st-muted">Set your taffeta roll or square/rectangular label dimensions in millimetres (mm).</p>
        <div class="pt-preset-row" id="pt-presets">
          ${SHAPE_PRESETS.map(p => {
            const act = Math.abs(cfg.widthMm - p.w) < 0.2 && Math.abs(cfg.heightMm - p.h) < 0.2;
            return `<button type="button" class="pt-preset-btn ${act ? 'active' : ''}" data-pid="${p.id}">${esc(p.label)}</button>`;
          }).join('')}
        </div>
        <div class="pt-grid3">
          <div>
            <label class="st-label" for="pt-w">Width (mm)</label>
            <input type="number" id="pt-w" class="st-input" style="height:38px;" min="15" max="120" step="0.5" value="${cfg.widthMm}" />
          </div>
          <div>
            <label class="st-label" for="pt-h">Height (mm)</label>
            <input type="number" id="pt-h" class="st-input" style="height:38px;" min="15" max="120" step="0.5" value="${cfg.heightMm}" />
          </div>
          <div>
            <label class="st-label" for="pt-gap">Gap (mm)</label>
            <input type="number" id="pt-gap" class="st-input" style="height:38px;" min="0" max="15" step="0.5" value="${cfg.gapMm}" />
          </div>
        </div>

        <label class="st-label">Border Thickness (mm) — 0 hides border</label>
        <div class="pt-range-row">
          <input type="range" id="pt-border" min="0" max="2.5" step="0.05" value="${cfg.borderMm}" />
          <span class="pt-range-val" id="pt-border-v">${cfg.borderMm} mm</span>
        </div>

        <label class="st-label">Divider Line Thickness (mm)</label>
        <div class="pt-range-row">
          <input type="range" id="pt-div" min="0" max="1.5" step="0.05" value="${cfg.dividerMm}" />
          <span class="pt-range-val" id="pt-div-v">${cfg.dividerMm} mm</span>
        </div>

        <div class="pt-grid3">
          <div>
            <label class="st-label" for="pt-pad">Padding (mm)</label>
            <input type="number" id="pt-pad" class="st-input" style="height:38px;" min="0.4" max="8" step="0.2" value="${cfg.paddingMm}" />
          </div>
          <div>
            <label class="st-label" for="pt-rad">Corners (mm)</label>
            <input type="number" id="pt-rad" class="st-input" style="height:38px;" min="0" max="6" step="0.2" value="${cfg.radiusMm}" />
          </div>
          <div>
            <label class="st-label" for="pt-rot">Rotation</label>
            <select id="pt-rot" class="pt-select">
              <option value="0" ${cfg.rotation === 0 ? 'selected' : ''}>0°</option>
              <option value="90" ${cfg.rotation === 90 ? 'selected' : ''}>90°</option>
              <option value="180" ${cfg.rotation === 180 ? 'selected' : ''}>180°</option>
              <option value="270" ${cfg.rotation === 270 ? 'selected' : ''}>270°</option>
            </select>
          </div>
        </div>
        <div class="pt-grid2" style="margin-bottom:0;">
          <div>
            <label class="st-label" for="pt-feed">Continuous Feed (mm)</label>
            <input type="number" id="pt-feed" class="st-input" style="height:38px;" min="0" max="25" step="0.5" value="${cfg.feedMm}" />
          </div>
          <div>
            <label class="st-label" for="pt-cnt-fmt">Piece Format</label>
            <select id="pt-cnt-fmt" class="pt-select">
              <option value="TOTAL_FIRST" ${cfg.counterFormat === 'TOTAL_FIRST' ? 'selected' : ''}>Total / Item (12/1)</option>
              <option value="INDEX_FIRST" ${cfg.counterFormat === 'INDEX_FIRST' ? 'selected' : ''}>Item / Total (1/12)</option>
            </select>
          </div>
        </div>
      </div>

      <div class="st-card">
        <h4>Tag Content &amp; Font Thickness</h4>
        <div class="pt-chk-grid">
          <label class="pt-chk-pill"><input type="checkbox" id="pt-sh-out" ${cfg.showOutlet ? 'checked' : ''} /> Outlet (AVM 1/2)</label>
          <label class="pt-chk-pill"><input type="checkbox" id="pt-sh-tok" ${cfg.showToken ? 'checked' : ''} /> Token Number</label>
          <label class="pt-chk-pill"><input type="checkbox" id="pt-sh-cnt" ${cfg.showCounter ? 'checked' : ''} /> Counter (12/1)</label>
          <label class="pt-chk-pill"><input type="checkbox" id="pt-sh-div" ${cfg.showDividers ? 'checked' : ''} /> Divider Lines</label>
          <label class="pt-chk-pill"><input type="checkbox" id="pt-sh-hash" ${cfg.showTokenHash ? 'checked' : ''} /> Add # Before Token</label>
          <label class="pt-chk-pill"><input type="checkbox" id="pt-sh-cust" ${cfg.showCustomer ? 'checked' : ''} /> Customer Name</label>
          <label class="pt-chk-pill"><input type="checkbox" id="pt-sh-date" ${cfg.showDate ? 'checked' : ''} /> Bill Date</label>
          <label class="pt-chk-pill"><input type="checkbox" id="pt-ask-save" ${cfg.promptAfterSaveDc ? 'checked' : ''} /> Ask After DC Save</label>
        </div>

        <div class="pt-grid3">
          <div>
            <label class="st-label" for="pt-sz-out">Shop (mm)</label>
            <input type="number" id="pt-sz-out" class="st-input" style="height:38px;" min="1.8" max="12" step="0.2" value="${cfg.outletSizeMm}" />
          </div>
          <div>
            <label class="st-label" for="pt-sz-tok">Token (mm)</label>
            <input type="number" id="pt-sz-tok" class="st-input" style="height:38px;" min="2.5" max="24" step="0.2" value="${cfg.tokenSizeMm}" />
          </div>
          <div>
            <label class="st-label" for="pt-sz-cnt">12/1 (mm)</label>
            <input type="number" id="pt-sz-cnt" class="st-input" style="height:38px;" min="2.0" max="16" step="0.2" value="${cfg.counterSizeMm}" />
          </div>
        </div>

        <div class="pt-grid2" style="margin-bottom:0;">
          <div>
            <label class="st-label" for="pt-fw">Text Thickness</label>
            <select id="pt-fw" class="pt-select">
              <option value="600" ${cfg.fontWeight === 600 ? 'selected' : ''}>600 Semi-Bold</option>
              <option value="700" ${cfg.fontWeight === 700 ? 'selected' : ''}>700 Bold</option>
              <option value="800" ${cfg.fontWeight === 800 ? 'selected' : ''}>800 Extra-Bold</option>
              <option value="900" ${cfg.fontWeight === 900 ? 'selected' : ''}>900 Heavy Black</option>
            </select>
          </div>
          <div>
            <label class="st-label" for="pt-dpi">Printer DPI</label>
            <select id="pt-dpi" class="pt-select">
              <option value="203" ${cfg.dpi === 203 ? 'selected' : ''}>203 DPI (8 dots/mm)</option>
              <option value="300" ${cfg.dpi === 300 ? 'selected' : ''}>300 DPI (12 dots/mm)</option>
            </select>
          </div>
        </div>
      </div>

      <div class="st-card">
        <h4>Printer Connection (Wireless / Bluetooth / USB)</h4>
        <div class="pt-conn-status ${status.ok ? 'on' : 'off'}" id="pt-conn-status">
          <span>${esc(status.label)}</span>
          ${cfg.connMode === 'BLE'
            ? (status.ok
                ? `<button type="button" class="st-btn sm danger" id="pt-ble-disc">Disconnect</button>`
                : `<button type="button" class="st-btn sm primary" id="pt-ble-conn">Connect BLE</button>`)
            : (cfg.connMode === 'USB_SERIAL'
                ? (status.ok
                    ? `<button type="button" class="st-btn sm danger" id="pt-usb-disc">Disconnect</button>`
                    : `<button type="button" class="st-btn sm primary" id="pt-usb-conn">Connect USB</button>`)
                : `<span style="font-size:10.5px;">OS Driver</span>`)}
        </div>

        <div class="st-mode-list" id="pt-conn-modes">
          <label class="st-mode-opt ${cfg.connMode === 'SYSTEM' ? 'active' : ''}">
            <input type="radio" name="pt-conn" value="SYSTEM" ${cfg.connMode === 'SYSTEM' ? 'checked' : ''} />
            <div>
              <strong>System / Wi-Fi Print (Easiest)</strong>
              <small>Uses your PC USB/Wi-Fi printer driver or Android Print Service / Wi-Fi Direct. Exact @page tag size with zero pairing hassle.</small>
            </div>
          </label>
          <label class="st-mode-opt ${cfg.connMode === 'BLE' ? 'active' : ''}">
            <input type="radio" name="pt-conn" value="BLE" ${cfg.connMode === 'BLE' ? 'checked' : ''} />
            <div>
              <strong>Wireless Bluetooth Direct (BLE)</strong>
              <small>Sends raw label commands directly to a Bluetooth Low Energy thermal/taffeta printer from Chromium browsers over HTTPS.</small>
            </div>
          </label>
          <label class="st-mode-opt ${cfg.connMode === 'USB_SERIAL' ? 'active' : ''}">
            <input type="radio" name="pt-conn" value="USB_SERIAL" ${cfg.connMode === 'USB_SERIAL' ? 'checked' : ''} />
            <div>
              <strong>USB Serial Direct (Desktop PC)</strong>
              <small>Sends raw label commands straight to a USB serial label printer from Chromium desktop browsers.</small>
            </div>
          </label>
        </div>

        <div id="pt-raw-opts" style="${cfg.connMode === 'SYSTEM' ? 'display:none;' : ''}">
          <div class="pt-grid2">
            <div>
              <label class="st-label" for="pt-lang">Printer Language</label>
              <select id="pt-lang" class="pt-select">
                <option value="TSPL" ${cfg.language === 'TSPL' ? 'selected' : ''}>TSPL (Taffeta / Gap Roll)</option>
                <option value="ZPL" ${cfg.language === 'ZPL' ? 'selected' : ''}>ZPL (Label Roll)</option>
                <option value="ESCPOS" ${cfg.language === 'ESCPOS' ? 'selected' : ''}>ESC/POS (Thermal Receipt)</option>
              </select>
            </div>
            <div>
              <label class="st-label" for="pt-rmode">Render Mode</label>
              <select id="pt-rmode" class="pt-select">
                <option value="BITMAP" ${cfg.renderMode === 'BITMAP' ? 'selected' : ''}>Exact Layout (Bitmap)</option>
                <option value="TEXT" ${cfg.renderMode === 'TEXT' ? 'selected' : ''}>Fast Printer Text</option>
              </select>
            </div>
          </div>

          <label class="st-label">Heat Darkness / Density (for taffeta ribbon)</label>
          <div class="pt-range-row">
            <input type="range" id="pt-dark" min="1" max="15" step="1" value="${cfg.darkness}" />
            <span class="pt-range-val" id="pt-dark-v">${cfg.darkness} / 15</span>
          </div>

          <div class="pt-grid3">
            <div>
              <label class="st-label" for="pt-speed">Speed (1=Dark)</label>
              <select id="pt-speed" class="pt-select">
                ${[1, 2, 3, 4, 5].map(v => `<option value="${v}" ${cfg.speed === v ? 'selected' : ''}>${v}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="st-label" for="pt-chunk">BLE Chunk</label>
              <select id="pt-chunk" class="pt-select">
                ${[20, 60, 100, 180].map(v => `<option value="${v}" ${cfg.bleChunkBytes === v ? 'selected' : ''}>${v} B</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="st-label" for="pt-baud">USB Baud</label>
              <select id="pt-baud" class="pt-select">
                ${[9600, 19200, 38400, 57600, 115200].map(v => `<option value="${v}" ${cfg.baudRate === v ? 'selected' : ''}>${v}</option>`).join('')}
              </select>
            </div>
          </div>

          <label class="pt-chk-pill" style="margin-bottom:8px;">
            <input type="checkbox" id="pt-cut" ${cfg.autoCut ? 'checked' : ''} /> Auto-cut after batch (if cutter fitted)
          </label>

          <div class="pt-note">
            Note: Web Bluetooth works with <strong>BLE</strong> printers on HTTPS/localhost in Chromium browsers. Classic Bluetooth (SPP) printers usually need an Android print-service driver (via System Print mode) or a native wrapper.
          </div>
        </div>
      </div>

      <div class="st-card">
        <h4>Save &amp; Test Print</h4>
        <p class="st-muted">Settings save locally on this device only (zero Firebase writes). Test Print uses your sample token &amp; prints immediately without storing any data.</p>
        <div class="st-row2">
          <button type="button" class="st-btn" id="pt-reset">Reset Defaults</button>
          <button type="button" class="st-btn orange" id="pt-save">Save Print Settings</button>
        </div>
        <div class="st-row2" style="margin-bottom:0;">
          <button type="button" class="st-btn primary" id="pt-test-2">Test Print (2 Tags)</button>
          <button type="button" class="st-btn navy" id="pt-test-all">Print Sample (${pvTotal})</button>
        </div>
      </div>
    `;

    const drawLivePreview = () => {
      const box = host.querySelector('#pt-live-preview');
      if (!box) return;
      const curOut = outlets[pvOutletIdx] || 'AVM 1';
      const total = Math.max(1, Math.min(200, Math.round(Number(pvTotal) || 1)));
      const expanded = expandTags([{ outlet: curOut, tokenNo: pvToken || '1', count: Math.max(2, total) }], cfg);
      const t1 = expanded[0];
      const t2 = expanded[1];
      const pxScale = Math.min(3.5, 136 / Math.max(cfg.widthMm, cfg.heightMm));
      const dW = mmToDots(cfg.widthMm, cfg.dpi);
      const dH = mmToDots(cfg.heightMm, cfg.dpi);
      box.innerHTML = `
        <div class="pt-pv-row">
          ${renderPreviewTagHtml(t1, cfg, pxScale)}
          ${renderPreviewTagHtml(t2, cfg, pxScale)}
        </div>
        <div class="pt-pv-meta">${cfg.widthMm} × ${cfg.heightMm} mm (${dW} × ${dH} dots @ ${cfg.dpi} DPI) • Border ${cfg.borderMm} mm • Gap ${cfg.gapMm} mm</div>
      `;
      const testAllBtn = host.querySelector('#pt-test-all');
      if (testAllBtn) testAllBtn.textContent = `Print Sample (${total})`;
    };

    const readFormIntoDraft = () => {
      const selConn = host.querySelector('#pt-conn-modes input[name="pt-conn"]:checked');
      cfg = normalizeConfig({
        widthMm: host.querySelector('#pt-w').value,
        heightMm: host.querySelector('#pt-h').value,
        gapMm: host.querySelector('#pt-gap').value,
        feedMm: host.querySelector('#pt-feed').value,
        borderMm: host.querySelector('#pt-border').value,
        dividerMm: host.querySelector('#pt-div').value,
        paddingMm: host.querySelector('#pt-pad').value,
        radiusMm: host.querySelector('#pt-rad').value,
        rotation: host.querySelector('#pt-rot').value,
        showOutlet: host.querySelector('#pt-sh-out').checked,
        showToken: host.querySelector('#pt-sh-tok').checked,
        showCounter: host.querySelector('#pt-sh-cnt').checked,
        showDividers: host.querySelector('#pt-sh-div').checked,
        showTokenHash: host.querySelector('#pt-sh-hash').checked,
        showCustomer: host.querySelector('#pt-sh-cust').checked,
        showDate: host.querySelector('#pt-sh-date').checked,
        promptAfterSaveDc: host.querySelector('#pt-ask-save').checked,
        counterFormat: host.querySelector('#pt-cnt-fmt').value,
        outletSizeMm: host.querySelector('#pt-sz-out').value,
        tokenSizeMm: host.querySelector('#pt-sz-tok').value,
        counterSizeMm: host.querySelector('#pt-sz-cnt').value,
        fontWeight: host.querySelector('#pt-fw').value,
        dpi: host.querySelector('#pt-dpi').value,
        connMode: selConn ? selConn.value : cfg.connMode,
        language: host.querySelector('#pt-lang').value,
        renderMode: host.querySelector('#pt-rmode').value,
        darkness: host.querySelector('#pt-dark').value,
        speed: host.querySelector('#pt-speed').value,
        bleChunkBytes: host.querySelector('#pt-chunk').value,
        baudRate: host.querySelector('#pt-baud').value,
        autoCut: host.querySelector('#pt-cut').checked
      });
      host.querySelector('#pt-border-v').textContent = `${cfg.borderMm} mm`;
      host.querySelector('#pt-div-v').textContent = `${cfg.dividerMm} mm`;
      host.querySelector('#pt-dark-v').textContent = `${cfg.darkness} / 15`;
      drawLivePreview();
    };

    host.querySelector('#pt-pv-swap-out').onclick = () => {
      pvOutletIdx = (pvOutletIdx + 1) % outlets.length;
      host.querySelector('#pt-pv-swap-out').textContent = `${outlets[pvOutletIdx]} ↻`;
      drawLivePreview();
    };
    host.querySelector('#pt-pv-tok').oninput = (e) => {
      pvToken = caps(e.target.value.trim()) || '1';
      drawLivePreview();
    };
    host.querySelector('#pt-pv-tot').oninput = (e) => {
      pvTotal = Math.max(1, Math.min(200, Math.round(Number(e.target.value) || 1)));
      drawLivePreview();
    };

    host.querySelector('#pt-presets').onclick = (e) => {
      const b = e.target.closest('.pt-preset-btn');
      if (!b) return;
      const pr = SHAPE_PRESETS.find(x => x.id === b.dataset.pid);
      if (!pr) return;
      saveConfig({
        widthMm: pr.w, heightMm: pr.h, gapMm: pr.gap,
        outletSizeMm: pr.outSz, tokenSizeMm: pr.tokSz, counterSizeMm: pr.cntSz
      });
      renderSettingsTab(host);
    };

    // Live bindings for all dimension / style / hardware fields
    host.querySelectorAll('input, select').forEach(el => {
      if (el.id === 'pt-pv-tok' || el.id === 'pt-pv-tot') return;
      if (el.name === 'pt-conn') {
        el.onchange = () => {
          readFormIntoDraft();
          saveConfig(cfg);
          renderSettingsTab(host);
        };
        return;
      }
      el.addEventListener(el.type === 'range' || el.type === 'number' ? 'input' : 'change', readFormIntoDraft);
    });

    const bleConnBtn = host.querySelector('#pt-ble-conn');
    if (bleConnBtn) bleConnBtn.onclick = async () => { await connectBlePrinter(); renderSettingsTab(host); };
    const bleDiscBtn = host.querySelector('#pt-ble-disc');
    if (bleDiscBtn) bleDiscBtn.onclick = () => { disconnectBlePrinter(); renderSettingsTab(host); };
    const usbConnBtn = host.querySelector('#pt-usb-conn');
    if (usbConnBtn) usbConnBtn.onclick = async () => { await connectUsbSerialPrinter(); renderSettingsTab(host); };
    const usbDiscBtn = host.querySelector('#pt-usb-disc');
    if (usbDiscBtn) usbDiscBtn.onclick = async () => { await disconnectUsbSerialPrinter(); renderSettingsTab(host); };

    host.querySelector('#pt-reset').onclick = () => {
      if (!confirm('Reset Printing tag layout & settings back to defaults?')) return;
      cfg = { ...DEFAULT_CONFIG };
      saveConfig(cfg);
      toast('Printing defaults restored');
      renderSettingsTab(host);
    };

    host.querySelector('#pt-save').onclick = () => {
      readFormIntoDraft();
      saveConfig(cfg);
      toast('Printing settings saved on this device');
    };

    host.querySelector('#pt-test-2').onclick = async () => {
      readFormIntoDraft();
      await printEntriesNow([{ outlet: outlets[pvOutletIdx] || 'AVM 1', tokenNo: pvToken || '1', count: 2 }]);
    };
    host.querySelector('#pt-test-all').onclick = async () => {
      readFormIntoDraft();
      await printEntriesNow([{ outlet: outlets[pvOutletIdx] || 'AVM 1', tokenNo: pvToken || '1', count: Math.max(1, pvTotal) }]);
    };

    drawLivePreview();
  }

  window.AppTagPrinter = {
    DEFAULT_CONFIG,
    getConfig: () => ({ ...cfg }),
    saveConfig,
    canPrint,
    isConnected: () => getConnectionStatus().ok,
    getConnectionStatus,
    connectBlePrinter,
    disconnectBlePrinter,
    connectUsbSerialPrinter,
    disconnectUsbSerialPrinter,
    renderSettingsTab,
    openBillPrintModal,
    openLotPrintModal,
    printEntriesNow
  };
})();
