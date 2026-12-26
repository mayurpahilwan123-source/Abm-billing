const firebaseConfig = {
  apiKey: "AIzaSyBdLGMMTOG3s2NOkAx7esRcqbN_vWKxQ0g",
  authDomain: "laundrywala-e4e81.firebaseapp.com",
  projectId: "laundrywala-e4e81",
  storageBucket: "laundrywala-e4e81.firebasestorage.app",
  messagingSenderId: "777819808264",
  appId: "1:777819808264:web:7a152ded8e18c5a524e7bd",
  measurementId: "G-901W1TD1RR"
};

const fbApp = firebase.apps.length ? firebase.app() : firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// CRITICAL: Wait for IndexedDB persistence to finish initializing BEFORE any Firestore query/listener.
window.__fsCacheStatus = 'pending';
window.__idbCacheStatus = 'pending';
window.__idbLastError = '';
window.__fsReadStats = {
  sessionReads: 0,
  partiesSource: 'pending',
  txnsSource: 'pending',
  itemsSource: 'pending',
  dcLotsSource: 'pending',
  lastPartiesSyncMs: 0,
  lastTxnsSyncMs: 0,
  lastItemsSyncMs: 0,
  lastDcLotsSyncMs: 0
};

const persistenceReady = (function initPersistence() {
  if (typeof db.enablePersistence !== 'function') {
    window.__fsCacheStatus = 'unsupported';
    return Promise.resolve();
  }
  return db.enablePersistence({ synchronizeTabs: true })
    .then(() => { window.__fsCacheStatus = 'ok-multi'; })
    .catch(() => db.enablePersistence()
      .then(() => { window.__fsCacheStatus = 'ok-single'; })
      .catch((err) => {
        window.__fsCacheStatus = 'failed:' + ((err && err.code) || 'unknown');
      })
    );
})();

// =========================================================
// ZERO-DEPENDENCY INDEXEDDB BOOT CACHE (No 5MB localStorage limit!)
// Stores parties (~3,500+ docs), live bills, DC lots, and rate-list items locally
// so app opens / Recents reloads cost 0-10 Firestore reads instead of ~5,000.
// =========================================================
const IDB_NAME = 'plw_local_cache_v1';
const IDB_STORE = 'kv';
const IDB_KEY_PARTIES = 'parties_v3';
const IDB_KEY_TXNS = 'txns_v3';
const IDB_KEY_ITEMS = 'items_v3';
const IDB_KEY_DC_LOTS = 'dc_lots_v3';

// Reclaim localStorage space from legacy v2 caches so logos/settings never hit 5MB QuotaExceededError
try {
  localStorage.removeItem('plw_parties_cache_v2');
  localStorage.removeItem('plw_parties_sync_ms_v2');
  localStorage.removeItem('plw_txns_cache_v2');
} catch {}

const _idb = (function () {
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    if (typeof indexedDB === 'undefined') {
      window.__idbCacheStatus = 'unsupported';
      return Promise.resolve(null);
    }
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const idb = req.result;
          if (!idb.objectStoreNames.contains(IDB_STORE)) {
            idb.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => {
          window.__idbCacheStatus = 'ok';
          resolve(req.result);
        };
        req.onerror = () => {
          window.__idbCacheStatus = 'failed:' + ((req.error && req.error.name) || 'open');
          resolve(null);
        };
      } catch (e) {
        window.__idbCacheStatus = 'failed:' + ((e && e.name) || 'exception');
        resolve(null);
      }
    });
    return dbPromise;
  }

  async function get(key) {
    const idb = await open();
    if (!idb) return null;
    return new Promise((resolve) => {
      try {
        const tx = idb.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async function set(key, value) {
    const idb = await open();
    if (!idb) return false;
    return new Promise((resolve) => {
      try {
        const tx = idb.transaction(IDB_STORE, 'readwrite');
        const req = tx.objectStore(IDB_STORE).put(value, key);
        req.onerror = () => {
          const errName = (req.error && (req.error.name || req.error.message)) || 'put-error';
          window.__idbLastError = `${key}: ${errName}`;
          window.__idbCacheStatus = 'write-error:' + errName;
          console.warn('[IDB] write failed for', key, req.error);
        };
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => {
          const errName = (tx.error && (tx.error.name || tx.error.message)) || 'tx-error';
          window.__idbLastError = `${key}: ${errName}`;
          window.__idbCacheStatus = 'write-error:' + errName;
          resolve(false);
        };
        tx.onabort = () => resolve(false);
      } catch (e) {
        const errName = (e && (e.name || e.message)) || 'exception';
        window.__idbLastError = `${key}: ${errName}`;
        window.__idbCacheStatus = 'write-error:' + errName;
        console.warn('[IDB] exception writing', key, e);
        resolve(false);
      }
    });
  }

  async function del(key) {
    const idb = await open();
    if (!idb) return false;
    return new Promise((resolve) => {
      try {
        const tx = idb.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  return { get, set, del };
})();

function _pad2(n) { return String(n).padStart(2, '0'); }
function _dateToYmd(d) { return `${d.getFullYear()}-${_pad2(d.getMonth() + 1)}-${_pad2(d.getDate())}`; }
function _daysAgoYmd(days) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - days);
  return _dateToYmd(d);
}
function _docYmd(val) {
  if (!val) return '';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
  if (typeof val.toDate === 'function') return _dateToYmd(val.toDate());
  if (val instanceof Date) return _dateToYmd(val);
  if (val && typeof val.seconds === 'number') return _dateToYmd(new Date(val.seconds * 1000));
  return '';
}

// Serialize/deserialize Firestore Timestamps safely for IndexedDB
// Recursively converts Timestamps and strips/replaces Firestore FieldValue sentinels
// (like serverTimestamp() / deleteField()) so IDBObjectStore.put() NEVER throws DataCloneError.
function _isTimestampLike(v) {
  if (!v || typeof v !== 'object') return false;
  if (typeof v.toMillis === 'function') return true;
  if (typeof v.seconds === 'number' && typeof v.nanoseconds === 'number') return true;
  return false;
}
function _tsMillis(v) {
  if (typeof v.toMillis === 'function') return v.toMillis();
  return v.seconds * 1000;
}
function _isPlainObject(v) {
  if (!v || typeof v !== 'object') return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}
function _isFieldValueSentinel(v) {
  if (!v || typeof v !== 'object') return false;
  if (v._methodName || (v._delegate && v._delegate._methodName)) return true;
  if (typeof v.isEqual === 'function' && !_isTimestampLike(v)) return true;
  return false;
}
function _serializeValue(v, keyName) {
  if (v === null || v === undefined) return v;
  const t = typeof v;
  if (t === 'string' || t === 'number' || t === 'boolean') return v;
  if (t === 'function' || t === 'symbol' || t === 'bigint') return undefined;
  if (_isTimestampLike(v)) return { __tsMs: _tsMillis(v) };
  if (v instanceof Date) return { __tsMs: v.getTime() };
  if (Array.isArray(v)) return v.map((item) => _serializeValue(item, ''));
  if (_isFieldValueSentinel(v)) {
    const m = String(v._methodName || (v._delegate && v._delegate._methodName) || '');
    if (m.toLowerCase().includes('servertimestamp') || /At$/.test(String(keyName || ''))) {
      return { __tsMs: Date.now() };
    }
    return undefined;
  }
  if (!_isPlainObject(v)) return undefined;
  const out = {};
  for (const k in v) {
    if (!Object.prototype.hasOwnProperty.call(v, k)) continue;
    const sv = _serializeValue(v[k], k);
    if (sv !== undefined) out[k] = sv;
  }
  return out;
}
function _serializeDoc(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  return _serializeValue(obj, '') || {};
}
function _deserializeValue(v) {
  if (v === null || v === undefined || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(_deserializeValue);
  if (typeof v.__tsMs === 'number' && Object.keys(v).length === 1) {
    return firebase.firestore.Timestamp.fromMillis(v.__tsMs);
  }
  const out = {};
  for (const k in v) {
    if (!Object.prototype.hasOwnProperty.call(v, k)) continue;
    out[k] = _deserializeValue(v[k]);
  }
  return out;
}
function _deserializeDoc(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  return _deserializeValue(obj);
}
function _sanitizeLocalDoc(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = {};
  for (const k in obj) {
    if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
    const v = obj[k];
    if (_isFieldValueSentinel(v)) {
      const m = String(v._methodName || (v._delegate && v._delegate._methodName) || '');
      if (m.toLowerCase().includes('servertimestamp') || /At$/.test(k)) {
        out[k] = firebase.firestore.Timestamp.fromMillis(Date.now());
      }
      continue;
    }
    out[k] = v;
  }
  return out;
}

// =========================================================
// ROLE-BASED SYNC GATE (Saves ~5,000 reads on Worker / Login Screen!)
// Blocks heavy billing collections (parties, txns, items, dc_lots)
// while on the Login screen or when logged in as 'Worker'.
// Riders only need parties + txns (Tracker payments/search), NOT items or DC lots.
// Automatically activates the moment an Owner / Staff / Rider logs in.
// =========================================================
function _getSavedSessionRole() {
  try {
    if (window.AppUser && window.AppUser.role) return String(window.AppUser.role);
    const s1 = JSON.parse(localStorage.getItem('avm_custom_session_v1') || 'null');
    if (s1 && s1.role) return String(s1.role);
    const s2 = JSON.parse(localStorage.getItem('avm_user') || 'null');
    if (s2 && s2.role) return String(s2.role);
  } catch {}
  return '';
}

function _canSyncBillingData() {
  const role = _getSavedSessionRole();
  return Boolean(role && role !== 'Worker');
}

function _canSyncFullBilling() {
  const role = _getSavedSessionRole();
  return role === 'Owner' || role === 'Staff';
}

const _deferredSyncStarters = [];
function _registerDeferredStarter(fn) {
  if (typeof fn === 'function') _deferredSyncStarters.push(fn);
}

let _billingSyncActivated = false;
function activateBillingSync() {
  if (_billingSyncActivated || !_canSyncBillingData()) return false;
  _billingSyncActivated = true;
  _deferredSyncStarters.forEach((fn) => {
    try { fn(); } catch {}
  });
  return true;
}

const SYNC_WINDOW_DAYS = 30;
const txnsCol = db.collection('billing_txns');
const dcLotsCol = db.collection('billing_dc_lots');
const partiesCol = db.collection('billing_parties');
const itemsCol = db.collection('billing_items');
const metaCol = db.collection('billing_meta');

// =========================================================
// Centralized Shared Listener for billing_meta docs
// (branding, outlets, counters, dc_partners, auth_config, item_categories, sync_deletes)
// =========================================================
const metaSync = (function () {
  const docs = new Map();

  function ensure(docId) {
    if (!docs.has(docId)) {
      docs.set(docId, {
        started: false,
        exists: false,
        data: null,
        listeners: new Set(),
        errListeners: new Set()
      });
    }
    return docs.get(docId);
  }

  return {
    onDoc(docId, cb, onErr) {
      if (!docId || typeof cb !== 'function') return () => {};
      const entry = ensure(docId);
      entry.listeners.add(cb);
      if (typeof onErr === 'function') entry.errListeners.add(onErr);

      if (entry.started && entry.exists && entry.data) {
        try { cb({ exists: true, data: () => entry.data }); } catch {}
      }
      if (!entry.started) {
        entry.started = true;
        persistenceReady.then(() => {
          metaCol.doc(docId).onSnapshot((doc) => {
            entry.exists = doc.exists;
            entry.data = doc.exists ? (doc.data() || {}) : null;
            entry.listeners.forEach(fn => {
              try { fn(doc); } catch {}
            });
          }, (err) => {
            entry.errListeners.forEach(fn => {
              try { fn(err); } catch {}
            });
          });
        });
      }
      return () => {
        entry.listeners.delete(cb);
        if (onErr) entry.errListeners.delete(onErr);
      };
    }
  };
})();

// Lightweight cross-device delete log (1 doc total via metaSync) so deletes on Device B
// propagate to Device A's IndexedDB cache without full-collection listeners!
let _lastDeleteLog = [];
function _recordRemoteDelete(colKey, docId) {
  if (!docId || !navigator.onLine) return;
  const next = _lastDeleteLog.filter(x => x && !(x.c === colKey && x.id === docId));
  next.push({ c: colKey, id: docId, at: Date.now() });
  const trimmed = next.slice(-80);
  _lastDeleteLog = trimmed;
  metaCol.doc('sync_deletes').set(
    { log: trimmed, updatedAt: firebase.firestore.FieldValue.serverTimestamp() },
    { merge: true }
  ).catch(() => {});
}

// =========================================================
// ULTRA-LOW-READ INCREMENTAL DELTA SYNC for billing_txns
// 1. First boot: fetches last 30 days + UNPAID/PARTIAL + unlinked advances ONCE and saves to IndexedDB.
// 2. Subsequent boots (even >30 min later or next day): loads instantly from IndexedDB (0 reads!)
//    and attaches ONLY updatedAt > sinceTs & createdAt > sinceTs delta listeners (0-10 reads!).
// =========================================================
const txnsSync = (function () {
  const cutoffYmd = _daysAgoYmd(SYNC_WINDOW_DAYS);
  let started = false;
  let allHistoryLoaded = false;
  let loadingHistory = false;
  let loadedFromYmd = cutoffYmd;
  const loadedParties = new Set();
  const listeners = new Set();
  const errorListeners = new Set();

  let recentMap = new Map();
  let unpaidMap = new Map();
  let advanceMap = new Map();
  const archiveMap = new Map();
  let unsubUpd = null;
  let unsubCre = null;
  let saveTimer = null;
  let lastSyncMs = 0;

  function placeDocInMaps(docObj) {
    if (!docObj || !docObj.id) return;
    const dStr = _docYmd(docObj.date || docObj.createdAt);
    const isLiveRecent = dStr && dStr >= cutoffYmd;
    const isLiveUnpaid = docObj.status === 'UNPAID' || docObj.status === 'PARTIAL';
    const isLiveAdv = docObj.type === 'PAYMENT' && Number(docObj.unlinkedAmount || 0) > 0.01;
    if (isLiveRecent) recentMap.set(docObj.id, docObj);
    else recentMap.delete(docObj.id);
    if (isLiveUnpaid) unpaidMap.set(docObj.id, docObj);
    else unpaidMap.delete(docObj.id);
    if (isLiveAdv) advanceMap.set(docObj.id, docObj);
    else advanceMap.delete(docObj.id);
    if (allHistoryLoaded || (dStr && dStr < cutoffYmd && !isLiveUnpaid && !isLiveAdv)) {
      archiveMap.set(docObj.id, docObj);
    }
  }

  function persistTxnsCache(syncMsOverride) {
    if (syncMsOverride) lastSyncMs = syncMsOverride;
    window.__fsReadStats.lastTxnsSyncMs = lastSyncMs;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const allMap = new Map();
      archiveMap.forEach((v, k) => allMap.set(k, v));
      advanceMap.forEach((v, k) => allMap.set(k, v));
      recentMap.forEach((v, k) => allMap.set(k, v));
      unpaidMap.forEach((v, k) => allMap.set(k, v));
      const items = Array.from(allMap.values()).map(_serializeDoc);
      _idb.set(IDB_KEY_TXNS, {
        items,
        fullSynced: true,
        allHistoryLoaded,
        loadedFromYmd,
        loadedParties: Array.from(loadedParties),
        lastSyncMs: lastSyncMs || Date.now()
      });
    }, 600);
  }

  function notify(shouldPersist = true, syncMsOverride = 0) {
    const merged = new Map();
    archiveMap.forEach((v, k) => merged.set(k, v));
    advanceMap.forEach((v, k) => merged.set(k, v));
    recentMap.forEach((v, k) => merged.set(k, v));
    unpaidMap.forEach((v, k) => merged.set(k, v));
    window.AppTxns = Array.from(merged.values());
    if (shouldPersist) persistTxnsCache(syncMsOverride);
    listeners.forEach(cb => {
      try { cb(window.AppTxns); } catch {}
    });
  }

  function emitError(err) {
    errorListeners.forEach(cb => {
      try { cb(err); } catch {}
    });
  }

  function attachDeltaListeners(sinceMs) {
    if (unsubUpd) { try { unsubUpd(); } catch {} unsubUpd = null; }
    if (unsubCre) { try { unsubCre(); } catch {} unsubCre = null; }
    const sinceTs = firebase.firestore.Timestamp.fromMillis(Math.max(0, sinceMs - 60000));

    // Single updatedAt delta listener (every create & update sets updatedAt, avoiding 2x reads on new bills)
    const handleSnap = (snap) => {
      const fromCache = Boolean(snap.metadata && snap.metadata.fromCache);
      let changed = false;
      const changes = snap.docChanges();
      if (!fromCache && changes.length) window.__fsReadStats.sessionReads += changes.length;
      changes.forEach((chg) => {
        if (chg.type === 'removed') return;
        const docObj = { id: chg.doc.id, ...chg.doc.data() };
        placeDocInMaps(docObj);
        changed = true;
      });
      const nowMs = Date.now();
      if (changed) {
        notify(true, fromCache ? 0 : nowMs);
      } else if (!fromCache) {
        lastSyncMs = nowMs;
        window.__fsReadStats.lastTxnsSyncMs = nowMs;
        persistTxnsCache(nowMs);
      }
    };

    unsubUpd = txnsCol.where('updatedAt', '>', sinceTs).onSnapshot(handleSnap, (err) => emitError(err));
  }

  async function initialLoad(forceFull = false) {
    if (!forceFull) {
      const cached = await _idb.get(IDB_KEY_TXNS);
      if (cached && Array.isArray(cached.items) && (cached.items.length > 0 || cached.fullSynced) && Number(cached.lastSyncMs) > 0) {
        recentMap.clear();
        unpaidMap.clear();
        advanceMap.clear();
        archiveMap.clear();
        if (cached.allHistoryLoaded) {
          allHistoryLoaded = true;
          loadedFromYmd = '0000-01-01';
        } else if (cached.loadedFromYmd && cached.loadedFromYmd < loadedFromYmd) {
          loadedFromYmd = cached.loadedFromYmd;
        }
        if (Array.isArray(cached.loadedParties)) {
          cached.loadedParties.forEach(pid => { if (pid) loadedParties.add(pid); });
        }
        cached.items.forEach(raw => {
          const docObj = _deserializeDoc(raw);
          if (!docObj || !docObj.id) return;
          const dStr = _docYmd(docObj.date || docObj.createdAt);
          const isRecent = Boolean(dStr && dStr >= cutoffYmd);
          const isUnpaid = docObj.status === 'UNPAID' || docObj.status === 'PARTIAL';
          const isAdv = docObj.type === 'PAYMENT' && Number(docObj.unlinkedAmount || 0) > 0.01;
          if (isRecent) recentMap.set(docObj.id, docObj);
          if (isUnpaid) unpaidMap.set(docObj.id, docObj);
          if (isAdv) advanceMap.set(docObj.id, docObj);
          if (allHistoryLoaded || (!isRecent && !isUnpaid && !isAdv)) {
            archiveMap.set(docObj.id, docObj);
          }
        });
        lastSyncMs = Number(cached.lastSyncMs);
        window.__fsReadStats.txnsSource = 'idb-cache';
        window.__fsReadStats.lastTxnsSyncMs = lastSyncMs;
        notify(false);
        await persistenceReady;
        attachDeltaListeners(lastSyncMs);
        return window.AppTxns || [];
      }
    }

    await persistenceReady;
    try {
      const [rSnap, uSnap, aSnap] = await Promise.all([
        txnsCol.where('date', '>=', cutoffYmd).get(),
        txnsCol.where('status', 'in', ['UNPAID', 'PARTIAL']).get(),
        txnsCol.where('unlinkedAmount', '>', 0.01).get().catch(() => ({ docs: [] }))
      ]);
      window.__fsReadStats.sessionReads += rSnap.docs.length + uSnap.docs.length + aSnap.docs.length;
      window.__fsReadStats.txnsSource = 'cloud-full';
      recentMap = new Map(rSnap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
      unpaidMap = new Map(uSnap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
      advanceMap = new Map(aSnap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
      const nowMs = Date.now();
      notify(true, nowMs);
      attachDeltaListeners(nowMs);
    } catch (err) {
      emitError(err);
    }
    return window.AppTxns || [];
  }

  let wantStart = false;
  function start() {
    wantStart = true;
    if (started) return;
    if (!_canSyncBillingData()) {
      window.__fsReadStats.txnsSource = 'skipped-role';
      return;
    }
    started = true;
    initialLoad(false);
  }
  _registerDeferredStarter(() => { if (wantStart && !started) start(); });

  return {
    start,
    getCutoffYmd: () => cutoffYmd,
    getLoadedFromYmd: () => allHistoryLoaded ? '0000-01-01' : loadedFromYmd,
    hasAllHistory: () => allHistoryLoaded,
    isLoadingHistory: () => loadingHistory,
    hasPartyHistory: (partyId) => allHistoryLoaded || (Boolean(partyId) && loadedParties.has(partyId)),
    isRangeLoaded: (fromYmd) => {
      if (allHistoryLoaded) return true;
      if (!fromYmd) return false;
      return fromYmd >= loadedFromYmd;
    },
    onChange(cb, onErr) {
      if (typeof cb === 'function') listeners.add(cb);
      if (typeof onErr === 'function') errorListeners.add(onErr);
      start();
      if (Array.isArray(window.AppTxns) && window.AppTxns.length) {
        try { cb(window.AppTxns); } catch {}
      }
      return () => {
        listeners.delete(cb);
        if (onErr) errorListeners.delete(onErr);
      };
    },
    upsertLocal(docObj) {
      if (!docObj || !docObj.id) return;
      placeDocInMaps(_sanitizeLocalDoc(docObj));
      notify(true);
    },
    removeLocal(docId) {
      if (!docId) return;
      const had = recentMap.delete(docId) | unpaidMap.delete(docId) | advanceMap.delete(docId) | archiveMap.delete(docId);
      if (had) notify(true);
    },
    applyCleanupLocal(trimmedDocs = [], deletedIds = []) {
      deletedIds.forEach(id => {
        recentMap.delete(id);
        unpaidMap.delete(id);
        advanceMap.delete(id);
        archiveMap.delete(id);
      });
      trimmedDocs.forEach(docObj => {
        if (!docObj || !docObj.id) return;
        if (recentMap.has(docObj.id)) recentMap.set(docObj.id, docObj);
        if (archiveMap.has(docObj.id)) archiveMap.set(docObj.id, docObj);
        unpaidMap.delete(docObj.id);
      });
      notify(true);
    },
    async refresh(forceFull = false) {
      return initialLoad(forceFull);
    },
    async loadPartyHistory(partyId) {
      if (!partyId || allHistoryLoaded || loadedParties.has(partyId)) return window.AppTxns || [];
      if (!navigator.onLine) return window.AppTxns || [];
      loadingHistory = true;
      try {
        await persistenceReady;
        const snap = await txnsCol.where('partyId', '==', partyId).get();
        window.__fsReadStats.sessionReads += snap.docs.length;
        snap.docs.forEach(d => {
          archiveMap.set(d.id, { id: d.id, ...d.data() });
        });
        loadedParties.add(partyId);
        notify(true);
      } catch {}
      finally { loadingHistory = false; }
      return window.AppTxns || [];
    },
    async loadOlderRange(fromYmd, toYmd) {
      if (allHistoryLoaded) return window.AppTxns || [];
      if (!fromYmd || fromYmd === '0000-01-01') return this.loadAllHistory();
      if (fromYmd >= loadedFromYmd) return window.AppTxns || [];
      if (!navigator.onLine) {
        if (typeof showToast === 'function') showToast('Internet connection required');
        return window.AppTxns || [];
      }
      const endYmd = (toYmd && toYmd < cutoffYmd) ? toYmd : cutoffYmd;
      loadingHistory = true;
      try {
        await persistenceReady;
        const snap = await txnsCol
          .where('date', '>=', fromYmd)
          .where('date', '<=', endYmd)
          .get();
        window.__fsReadStats.sessionReads += snap.docs.length;
        snap.docs.forEach(d => {
          archiveMap.set(d.id, { id: d.id, ...d.data() });
        });
        if (endYmd >= loadedFromYmd && fromYmd < loadedFromYmd) {
          loadedFromYmd = fromYmd;
        }
        notify(true);
      } catch {
        if (typeof showToast === 'function') showToast('Could not load older bills');
      } finally {
        loadingHistory = false;
      }
      return window.AppTxns || [];
    },
    async loadAllHistory() {
      if (allHistoryLoaded) return window.AppTxns || [];
      if (!navigator.onLine) {
        if (typeof showToast === 'function') showToast('Internet connection required');
        return window.AppTxns || [];
      }
      loadingHistory = true;
      try {
        await persistenceReady;
        const snap = await txnsCol.get();
        window.__fsReadStats.sessionReads += snap.docs.length;
        snap.docs.forEach(d => {
          archiveMap.set(d.id, { id: d.id, ...d.data() });
        });
        allHistoryLoaded = true;
        loadedFromYmd = '0000-01-01';
        notify(true);
      } catch {
        if (typeof showToast === 'function') showToast('Could not load full history');
      } finally {
        loadingHistory = false;
      }
      return window.AppTxns || [];
    }
  };
})();

// =========================================================
// ULTRA-LOW-READ INCREMENTAL DELTA SYNC for billing_dc_lots (IndexedDB!)
// Replaces 2 overlapping full live onSnapshot listeners so app opens cost 0-2 reads.
// =========================================================
const dcLotsSync = (function () {
  const cutoffYmd = _daysAgoYmd(SYNC_WINDOW_DAYS);
  let started = false;
  let allHistoryLoaded = false;
  let loadingHistory = false;
  let loadedFromYmd = cutoffYmd;
  const listeners = new Set();
  const errorListeners = new Set();

  let recentMap = new Map();
  let pendingMap = new Map();
  const archiveMap = new Map();
  let unsubDelta = null;
  let saveTimer = null;
  let lastSyncMs = 0;

  function placeLotInMaps(lotObj) {
    if (!lotObj || !lotObj.id) return;
    const dStr = _docYmd(lotObj.date || lotObj.createdAt);
    const isRecent = dStr && dStr >= cutoffYmd;
    const st = String(lotObj.status || '').toUpperCase();
    const isPending = st === 'SENT' || st === 'PARTIAL' || st === 'PENDING';
    if (isRecent) recentMap.set(lotObj.id, lotObj);
    else recentMap.delete(lotObj.id);
    if (isPending) pendingMap.set(lotObj.id, lotObj);
    else pendingMap.delete(lotObj.id);
    if (allHistoryLoaded || (dStr && dStr < cutoffYmd && !isPending)) {
      archiveMap.set(lotObj.id, lotObj);
    }
  }

  function persistCache(syncMsOverride) {
    if (syncMsOverride) lastSyncMs = syncMsOverride;
    window.__fsReadStats.lastDcLotsSyncMs = lastSyncMs;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const allMap = new Map();
      archiveMap.forEach((v, k) => allMap.set(k, v));
      recentMap.forEach((v, k) => allMap.set(k, v));
      pendingMap.forEach((v, k) => allMap.set(k, v));
      const items = Array.from(allMap.values()).map(_serializeDoc);
      _idb.set(IDB_KEY_DC_LOTS, {
        items,
        fullSynced: true,
        allHistoryLoaded,
        loadedFromYmd,
        lastSyncMs: lastSyncMs || Date.now()
      });
    }, 500);
  }

  function notify(shouldPersist = false, syncMsOverride = 0) {
    const merged = new Map();
    archiveMap.forEach((v, k) => merged.set(k, v));
    recentMap.forEach((v, k) => merged.set(k, v));
    pendingMap.forEach((v, k) => merged.set(k, v));
    window.AppDcLots = Array.from(merged.values());
    if (shouldPersist) persistCache(syncMsOverride);
    listeners.forEach(cb => {
      try { cb(window.AppDcLots); } catch {}
    });
  }

  function emitError(err) {
    errorListeners.forEach(cb => {
      try { cb(err); } catch {}
    });
  }

  function attachDeltaListener(sinceMs) {
    if (unsubDelta) { try { unsubDelta(); } catch {} unsubDelta = null; }
    const sinceTs = firebase.firestore.Timestamp.fromMillis(Math.max(0, sinceMs - 60000));
    unsubDelta = dcLotsCol.where('updatedAt', '>', sinceTs).onSnapshot((snap) => {
      const fromCache = Boolean(snap.metadata && snap.metadata.fromCache);
      let changed = false;
      const changes = snap.docChanges();
      if (!fromCache && changes.length) window.__fsReadStats.sessionReads += changes.length;
      changes.forEach((chg) => {
        if (chg.type === 'removed') {
          const id = chg.doc.id;
          if (recentMap.delete(id) | pendingMap.delete(id) | archiveMap.delete(id)) changed = true;
        } else {
          placeLotInMaps({ id: chg.doc.id, ...chg.doc.data() });
          changed = true;
        }
      });
      const nowMs = Date.now();
      if (changed) {
        notify(true, fromCache ? 0 : nowMs);
      } else if (!fromCache) {
        lastSyncMs = nowMs;
        window.__fsReadStats.lastDcLotsSyncMs = nowMs;
        persistCache(nowMs);
      }
    }, (err) => emitError(err));
  }

  async function initialLoad(forceFull = false) {
    if (!forceFull) {
      const cached = await _idb.get(IDB_KEY_DC_LOTS);
      if (cached && Array.isArray(cached.items) && (cached.items.length > 0 || cached.fullSynced) && Number(cached.lastSyncMs) > 0) {
        recentMap.clear();
        pendingMap.clear();
        archiveMap.clear();
        if (cached.allHistoryLoaded) {
          allHistoryLoaded = true;
          loadedFromYmd = '0000-01-01';
        } else if (cached.loadedFromYmd && cached.loadedFromYmd < loadedFromYmd) {
          loadedFromYmd = cached.loadedFromYmd;
        }
        cached.items.forEach(raw => {
          const lot = _deserializeDoc(raw);
          if (lot && lot.id) placeLotInMaps(lot);
        });
        lastSyncMs = Number(cached.lastSyncMs);
        window.__fsReadStats.dcLotsSource = 'idb-cache';
        window.__fsReadStats.lastDcLotsSyncMs = lastSyncMs;
        notify(false);
        await persistenceReady;
        attachDeltaListener(lastSyncMs);
        return window.AppDcLots || [];
      }
    }

    await persistenceReady;
    try {
      const [rSnap, pSnap] = await Promise.all([
        dcLotsCol.where('date', '>=', cutoffYmd).get(),
        dcLotsCol.where('status', 'in', ['SENT', 'PARTIAL', 'PENDING']).get()
      ]);
      window.__fsReadStats.sessionReads += rSnap.docs.length + pSnap.docs.length;
      window.__fsReadStats.dcLotsSource = 'cloud-full';
      recentMap = new Map(rSnap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
      pendingMap = new Map(pSnap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
      const nowMs = Date.now();
      notify(true, nowMs);
      attachDeltaListener(nowMs);
    } catch (err) {
      emitError(err);
    }
    return window.AppDcLots || [];
  }

  let wantStart = false;
  function start() {
    wantStart = true;
    if (started) return;
    if (!_canSyncFullBilling()) {
      window.__fsReadStats.dcLotsSource = 'skipped-role';
      return;
    }
    started = true;
    initialLoad(false);
  }
  _registerDeferredStarter(() => { if (wantStart && !started) start(); });

  return {
    start,
    getCutoffYmd: () => cutoffYmd,
    hasAllHistory: () => allHistoryLoaded,
    isLoadingHistory: () => loadingHistory,
    isRangeLoaded: (fromYmd) => {
      if (allHistoryLoaded) return true;
      if (!fromYmd) return false;
      return fromYmd >= loadedFromYmd;
    },
    onChange(cb, onErr) {
      if (typeof cb === 'function') listeners.add(cb);
      if (typeof onErr === 'function') errorListeners.add(onErr);
      start();
      if (Array.isArray(window.AppDcLots) && window.AppDcLots.length) {
        try { cb(window.AppDcLots); } catch {}
      }
      return () => {
        listeners.delete(cb);
        if (onErr) errorListeners.delete(onErr);
      };
    },
    removeLocal(docId) {
      if (!docId) return;
      recentMap.delete(docId);
      pendingMap.delete(docId);
      archiveMap.delete(docId);
      notify();
    },
    async loadOlderRange(fromYmd, toYmd) {
      if (allHistoryLoaded) return window.AppDcLots || [];
      if (!fromYmd || fromYmd === '0000-01-01') return this.loadAllHistory();
      if (fromYmd >= loadedFromYmd) return window.AppDcLots || [];
      if (!navigator.onLine) return window.AppDcLots || [];
      const endYmd = (toYmd && toYmd < cutoffYmd) ? toYmd : cutoffYmd;
      loadingHistory = true;
      try {
        await persistenceReady;
        const snap = await dcLotsCol
          .where('date', '>=', fromYmd)
          .where('date', '<=', endYmd)
          .get();
        snap.docs.forEach(d => {
          archiveMap.set(d.id, { id: d.id, ...d.data() });
        });
        if (endYmd >= loadedFromYmd && fromYmd < loadedFromYmd) {
          loadedFromYmd = fromYmd;
        }
        notify(true);
      } catch {}
      finally { loadingHistory = false; }
      return window.AppDcLots || [];
    },
    async loadAllHistory() {
      if (allHistoryLoaded) return window.AppDcLots || [];
      if (!navigator.onLine) {
        if (typeof showToast === 'function') showToast('Internet connection required');
        return window.AppDcLots || [];
      }
      loadingHistory = true;
      try {
        await persistenceReady;
        const snap = await dcLotsCol.get();
        snap.docs.forEach(d => {
          archiveMap.set(d.id, { id: d.id, ...d.data() });
        });
        allHistoryLoaded = true;
        loadedFromYmd = '0000-01-01';
        notify(true);
      } catch {
        if (typeof showToast === 'function') showToast('Could not load older DC lots');
      } finally {
        loadingHistory = false;
      }
      return window.AppDcLots || [];
    },
    upsertLocal(lotObj) {
      if (!lotObj || !lotObj.id) return;
      placeLotInMaps(_sanitizeLocalDoc(lotObj));
      notify(true);
    },
    async refresh(forceFull = false) {
      return initialLoad(forceFull);
    }
  };
})();

// =========================================================
// ULTRA-LOW-READ INCREMENTAL DELTA SYNC for billing_parties (IndexedDB!)
// 1. Loads all ~3,500+ customers ONCE and saves to IndexedDB (no 5MB localStorage overflow!).
// 2. Subsequent opens load instantly from IndexedDB (0 reads!) and attach ONLY
//    a delta listener for updatedAt > lastSyncMs (0-5 reads!).
// =========================================================
const partiesSync = (function () {
  let started = false;
  let loaded = false;
  let unsubDelta = null;
  const partyMap = new Map();
  const listeners = new Set();
  const errorListeners = new Set();
  let saveTimer = null;
  let lastSyncMs = 0;

  function rebuildAndNotify(shouldPersist = true, syncMsOverride = 0) {
    window.AppParties = Array.from(partyMap.values())
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    loaded = true;
    if (syncMsOverride) lastSyncMs = syncMsOverride;
    window.__fsReadStats.lastPartiesSyncMs = lastSyncMs;
    if (shouldPersist) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        const items = window.AppParties.map(_serializeDoc);
        _idb.set(IDB_KEY_PARTIES, {
          items,
          fullSynced: true,
          lastSyncMs: lastSyncMs || Date.now()
        });
      }, 400);
    }
    listeners.forEach(cb => {
      try { cb(window.AppParties); } catch {}
    });
  }

  function attachDeltaListener(sinceMs) {
    if (unsubDelta) { try { unsubDelta(); } catch {} unsubDelta = null; }
    const sinceTs = firebase.firestore.Timestamp.fromMillis(Math.max(0, sinceMs - 60000));
    unsubDelta = partiesCol.where('updatedAt', '>', sinceTs).onSnapshot((snap) => {
      const fromCache = Boolean(snap.metadata && snap.metadata.fromCache);
      let changed = false;
      const changes = snap.docChanges();
      if (!fromCache && changes.length) window.__fsReadStats.sessionReads += changes.length;
      changes.forEach((chg) => {
        if (chg.type === 'removed') {
          if (partyMap.delete(chg.doc.id)) changed = true;
        } else {
          partyMap.set(chg.doc.id, { id: chg.doc.id, ...chg.doc.data() });
          changed = true;
        }
      });
      const nowMs = Date.now();
      if (changed) {
        rebuildAndNotify(true, fromCache ? 0 : nowMs);
      } else if (!fromCache) {
        lastSyncMs = nowMs;
        window.__fsReadStats.lastPartiesSyncMs = nowMs;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
          const items = window.AppParties.map(_serializeDoc);
          _idb.set(IDB_KEY_PARTIES, {
            items,
            fullSynced: true,
            lastSyncMs
          });
        }, 400);
      }
    }, (err) => {
      errorListeners.forEach(cb => {
        try { cb(err); } catch {}
      });
    });
  }

  async function initialLoad(forceFull = false) {
    if (!forceFull) {
      const cached = await _idb.get(IDB_KEY_PARTIES);
      if (cached && Array.isArray(cached.items) && (cached.items.length > 0 || cached.fullSynced) && Number(cached.lastSyncMs) > 0) {
        partyMap.clear();
        cached.items.forEach(raw => {
          const p = _deserializeDoc(raw);
          if (p && p.id) partyMap.set(p.id, p);
        });
        lastSyncMs = Number(cached.lastSyncMs);
        window.__fsReadStats.partiesSource = 'idb-cache';
        window.__fsReadStats.lastPartiesSyncMs = lastSyncMs;
        rebuildAndNotify(false);
        await persistenceReady;
        attachDeltaListener(lastSyncMs);
        return window.AppParties || [];
      }
    }

    await persistenceReady;
    try {
      const snap = await partiesCol.get();
      window.__fsReadStats.sessionReads += snap.docs.length;
      window.__fsReadStats.partiesSource = 'cloud-full';
      partyMap.clear();
      snap.docs.forEach(d => partyMap.set(d.id, { id: d.id, ...d.data() }));
      const nowMs = Date.now();
      rebuildAndNotify(true, nowMs);
      attachDeltaListener(nowMs);
    } catch (err) {
      errorListeners.forEach(cb => {
        try { cb(err); } catch {}
      });
    }
    return window.AppParties || [];
  }

  let wantStart = false;
  function start() {
    wantStart = true;
    if (started) return;
    if (!_canSyncBillingData()) {
      window.__fsReadStats.partiesSource = 'skipped-role';
      return;
    }
    started = true;
    initialLoad(false);
  }
  _registerDeferredStarter(() => { if (wantStart && !started) start(); });

  return {
    start,
    isLoaded: () => loaded,
    onChange(cb, onErr) {
      if (typeof cb === 'function') listeners.add(cb);
      if (typeof onErr === 'function') errorListeners.add(onErr);
      start();
      if (loaded && Array.isArray(window.AppParties)) {
        try { cb(window.AppParties); } catch {}
      }
      return () => {
        listeners.delete(cb);
        if (onErr) errorListeners.delete(onErr);
      };
    },
    upsertLocal(partyObj) {
      if (!partyObj || !partyObj.id) return;
      partyMap.set(partyObj.id, _sanitizeLocalDoc(partyObj));
      rebuildAndNotify(true);
    },
    removeLocal(partyId) {
      if (!partyId) return;
      if (partyMap.delete(partyId)) {
        rebuildAndNotify(true);
      }
    },
    async refresh(forceFull = false) {
      return initialLoad(forceFull);
    }
  };
})();

// =========================================================
// ULTRA-LOW-READ INCREMENTAL DELTA SYNC for billing_items (IndexedDB!)
// Also prevents js/items.js from calling onSnapshot before persistenceReady resolves!
// =========================================================
const itemsSync = (function () {
  let started = false;
  let loaded = false;
  let unsubDelta = null;
  const itemMap = new Map();
  const listeners = new Set();
  const errorListeners = new Set();
  let saveTimer = null;
  let lastSyncMs = 0;

  function sortItems(arr) {
    return arr.sort((a, b) => {
      const pa = a.pinned ? 1 : 0;
      const pb = b.pinned ? 1 : 0;
      if (pa !== pb) return pb - pa;
      return (a.name || '').localeCompare(b.name || '');
    });
  }

  function rebuildAndNotify(shouldPersist = true, syncMsOverride = 0) {
    window.AppItems = sortItems(Array.from(itemMap.values()));
    loaded = true;
    if (syncMsOverride) lastSyncMs = syncMsOverride;
    window.__fsReadStats.lastItemsSyncMs = lastSyncMs;
    if (shouldPersist) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        const items = window.AppItems.map(_serializeDoc);
        _idb.set(IDB_KEY_ITEMS, {
          items,
          fullSynced: true,
          lastSyncMs: lastSyncMs || Date.now()
        });
      }, 400);
    }
    listeners.forEach(cb => {
      try { cb(window.AppItems); } catch {}
    });
  }

  function attachDeltaListener(sinceMs) {
    if (unsubDelta) { try { unsubDelta(); } catch {} unsubDelta = null; }
    const sinceTs = firebase.firestore.Timestamp.fromMillis(Math.max(0, sinceMs - 60000));
    unsubDelta = itemsCol.where('updatedAt', '>', sinceTs).onSnapshot((snap) => {
      const fromCache = Boolean(snap.metadata && snap.metadata.fromCache);
      let changed = false;
      const changes = snap.docChanges();
      if (!fromCache && changes.length) window.__fsReadStats.sessionReads += changes.length;
      changes.forEach((chg) => {
        if (chg.type === 'removed') {
          if (itemMap.delete(chg.doc.id)) changed = true;
        } else {
          itemMap.set(chg.doc.id, { id: chg.doc.id, ...chg.doc.data() });
          changed = true;
        }
      });
      const nowMs = Date.now();
      if (changed) {
        rebuildAndNotify(true, fromCache ? 0 : nowMs);
      } else if (!fromCache) {
        lastSyncMs = nowMs;
        window.__fsReadStats.lastItemsSyncMs = nowMs;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
          const items = window.AppItems.map(_serializeDoc);
          _idb.set(IDB_KEY_ITEMS, {
            items,
            fullSynced: true,
            lastSyncMs
          });
        }, 400);
      }
    }, (err) => {
      errorListeners.forEach(cb => {
        try { cb(err); } catch {}
      });
    });
  }

  async function initialLoad(forceFull = false) {
    if (!forceFull) {
      const cached = await _idb.get(IDB_KEY_ITEMS);
      if (cached && Array.isArray(cached.items) && (cached.items.length > 0 || cached.fullSynced) && Number(cached.lastSyncMs) > 0) {
        itemMap.clear();
        cached.items.forEach(raw => {
          const it = _deserializeDoc(raw);
          if (it && it.id) itemMap.set(it.id, it);
        });
        lastSyncMs = Number(cached.lastSyncMs);
        window.__fsReadStats.itemsSource = 'idb-cache';
        window.__fsReadStats.lastItemsSyncMs = lastSyncMs;
        rebuildAndNotify(false);
        await persistenceReady;
        attachDeltaListener(lastSyncMs);
        return window.AppItems || [];
      }
    }

    await persistenceReady;
    try {
      const snap = await itemsCol.get();
      window.__fsReadStats.sessionReads += snap.docs.length;
      window.__fsReadStats.itemsSource = 'cloud-full';
      itemMap.clear();
      snap.docs.forEach(d => itemMap.set(d.id, { id: d.id, ...d.data() }));
      const nowMs = Date.now();
      rebuildAndNotify(true, nowMs);
      attachDeltaListener(nowMs);
    } catch (err) {
      errorListeners.forEach(cb => {
        try { cb(err); } catch {}
      });
    }
    return window.AppItems || [];
  }

  let wantStart = false;
  function start() {
    wantStart = true;
    if (started) return;
    if (!_canSyncFullBilling()) {
      window.__fsReadStats.itemsSource = 'skipped-role';
      return;
    }
    started = true;
    initialLoad(false);
  }
  _registerDeferredStarter(() => { if (wantStart && !started) start(); });

  return {
    start,
    isLoaded: () => loaded,
    onChange(cb, onErr) {
      if (typeof cb === 'function') listeners.add(cb);
      if (typeof onErr === 'function') errorListeners.add(onErr);
      start();
      if (loaded && Array.isArray(window.AppItems)) {
        try { cb(window.AppItems); } catch {}
      }
      return () => {
        listeners.delete(cb);
        if (onErr) errorListeners.delete(onErr);
      };
    },
    upsertLocal(itemObj) {
      if (!itemObj || !itemObj.id) return;
      itemMap.set(itemObj.id, _sanitizeLocalDoc(itemObj));
      rebuildAndNotify(true);
    },
    removeLocal(itemId) {
      if (!itemId) return;
      if (itemMap.delete(itemId)) {
        rebuildAndNotify(true);
      }
    },
    async refresh(forceFull = false) {
      return initialLoad(forceFull);
    }
  };
})();

// Subscribe to cross-device delete log ONLY for billing roles (skipped for Worker / Login screen)
let _deleteLogSubscribed = false;
function _startDeleteLogSync() {
  if (_deleteLogSubscribed || !_canSyncBillingData()) return;
  _deleteLogSubscribed = true;
  metaSync.onDoc('sync_deletes', (doc) => {
    if (!doc || !doc.exists) return;
    const d = doc.data() || {};
    const log = Array.isArray(d.log) ? d.log : [];
    _lastDeleteLog = log;
    log.forEach(entry => {
      if (!entry || !entry.id) return;
      if (entry.c === 'parties') partiesSync.removeLocal(entry.id);
      else if (entry.c === 'txns') txnsSync.removeLocal(entry.id);
      else if (entry.c === 'items') itemsSync.removeLocal(entry.id);
      else if (entry.c === 'dcLots') dcLotsSync.removeLocal(entry.id);
    });
  });
}
_registerDeferredStarter(_startDeleteLogSync);
if (_canSyncBillingData()) _startDeleteLogSync();

// Auto-activate billing sync the instant an Owner / Staff / Rider logs in
(function watchAuthForBillingSync() {
  if (activateBillingSync()) return;
  const checkTimer = setInterval(() => {
    if (activateBillingSync()) clearInterval(checkTimer);
  }, 400);
  window.addEventListener('DOMContentLoaded', () => {
    if (activateBillingSync()) { clearInterval(checkTimer); return; }
    const shell = document.getElementById('app-shell');
    if (shell && window.MutationObserver) {
      const obs = new MutationObserver(() => {
        if (activateBillingSync()) {
          clearInterval(checkTimer);
          obs.disconnect();
        }
      });
      obs.observe(shell, { attributes: true, attributeFilter: ['class'] });
    }
  });
})();

// Wrap .doc(id).delete() on parties, txns, items, and dcLots so local & cross-device caches stay in sync
function _wrapColDelete(col, colKey, syncObj) {
  const origDoc = col.doc.bind(col);
  col.doc = function (id) {
    const ref = origDoc(id);
    const origDelete = ref.delete.bind(ref);
    ref.delete = async function () {
      const res = await origDelete();
      if (syncObj && typeof syncObj.removeLocal === 'function') syncObj.removeLocal(ref.id);
      _recordRemoteDelete(colKey, ref.id);
      return res;
    };
    return ref;
  };
}
_wrapColDelete(partiesCol, 'parties', partiesSync);
_wrapColDelete(txnsCol, 'txns', txnsSync);
_wrapColDelete(itemsCol, 'items', itemsSync);
_wrapColDelete(dcLotsCol, 'dcLots', dcLotsSync);

async function forceFullResync() {
  if (!navigator.onLine) {
    if (typeof showToast === 'function') showToast('Internet connection required');
    return false;
  }
  await Promise.all([
    _idb.del(IDB_KEY_PARTIES),
    _idb.del(IDB_KEY_TXNS),
    _idb.del(IDB_KEY_ITEMS),
    _idb.del(IDB_KEY_DC_LOTS)
  ]);
  await Promise.all([
    partiesSync.refresh(true),
    txnsSync.refresh(true),
    itemsSync.refresh(true),
    dcLotsSync.refresh(true)
  ]);
  return true;
}

window.AppDB = {
  db,
  persistenceReady,
  collections: {
    items: itemsCol,
    parties: partiesCol,
    txns: txnsCol,
    dcLots: dcLotsCol,
    expenses: db.collection('billing_expenses'),
    meta: metaCol
  },
  syncWindowDays: SYNC_WINDOW_DAYS,
  txnsSync,
  dcLotsSync,
  metaSync,
  partiesSync,
  itemsSync,
  forceFullResync,
  activateBillingSync,

  serverTimestamp() {
    return firebase.firestore.FieldValue.serverTimestamp();
  },

  deleteField() {
    return firebase.firestore.FieldValue.delete();
  },

  // Retention tag kept for compatibility; actual safe trim/cleanup runs via Smart Cleanup tool
  getExpireAt(paymentStatus) {
    if (paymentStatus !== 'PAID') return null;
    const expiryDate = new Date();
    expiryDate.setMonth(expiryDate.getMonth() + 18);
    return firebase.firestore.Timestamp.fromDate(expiryDate);
  },

  requireOnline() {
    if (!navigator.onLine) {
      if (typeof showToast === 'function') showToast('Internet connection required');
      return false;
    }
    return true;
  }
};


// =========================================================
// 2ND FIREBASE PROJECT: CUSTOMER PWA DATABASE (procustomer-15b34)
// Completely separate Spark free plan (50k reads / 20k writes).
// Handles:
//   1) Sanitized order sync (Main App -> customer_orders)
//   2) 2-way customer directory sync (billing_parties <-> customer_profiles)
//   3) Customer pickup/drop requests (pickup_requests -> Main App Tracker)
// =========================================================
const customerFirebaseConfig = {
  apiKey: "AIzaSyDN0A5r9TbaO1Z4nrrufwS9ApEmCu9TjWk",
  authDomain: "procustomer-15b34.firebaseapp.com",
  projectId: "procustomer-15b34",
  storageBucket: "procustomer-15b34.firebasestorage.app",
  messagingSenderId: "317572765850",
  appId: "1:317572765850:web:3ce306bee9088bddb3a723",
  measurementId: "G-7SG2BF4704"
};

let customerDb = null;
try {
  const existingCust = firebase.apps.find(a => a.name === 'procustomer');
  const custApp = existingCust || firebase.initializeApp(customerFirebaseConfig, 'procustomer');
  customerDb = custApp.firestore();
} catch (e) {
  customerDb = null;
}

function _normPhone10(ph) {
  const d = String(ph || '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : d;
}

let _signupListenerStarted = false;
function _startProCustomerSignupSync() {
  if (_signupListenerStarted || !customerDb) return;
  const role = _getSavedSessionRole();
  if (role !== 'Owner') return;
  _signupListenerStarted = true;

  persistenceReady.then(() => {
    customerDb.collection('customer_profiles')
      .where('syncedToMain', '==', false)
      .onSnapshot((snap) => {
        snap.docs.forEach(async (d) => {
          const data = d.data() || {};
          const name = String(data.name || '').trim().toUpperCase();
          const phone10 = _normPhone10(data.phone10 || data.phone || '');
          if (!name || phone10.length < 10) return;

          const flatNo = String(data.flatNo || '').trim().toUpperCase();
          const area = String(data.area || '').trim().toUpperCase();
          const address = String(data.address || [flatNo, area].filter(Boolean).join(', ')).trim().toUpperCase();
          const mainId = 'pc_' + d.id;

          try {
            const partyPayload = {
              name,
              phone: phone10,
              flatNo,
              area,
              address,
              openingBalance: 0,
              notes: 'PROCUSTOMER SIGNUP',
              source: 'PROCUSTOMER',
              proCustomerProfileId: d.id,
              createdAt: firebase.firestore.FieldValue.serverTimestamp(),
              updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            };
            await partiesCol.doc(mainId).set(partyPayload, { merge: true });
            partiesSync.upsertLocal({
              id: mainId,
              name,
              phone: phone10,
              flatNo,
              area,
              address,
              openingBalance: 0,
              notes: 'PROCUSTOMER SIGNUP',
              source: 'PROCUSTOMER',
              proCustomerProfileId: d.id
            });
            await customerDb.collection('customer_profiles').doc(d.id).set({
              syncedToMain: true,
              mainPartyId: mainId,
              syncedAtMs: Date.now()
            }, { merge: true });
            if (typeof showToast === 'function') {
              showToast('New ProCustomer added: ' + name);
            }
          } catch {}
        });
      }, () => {});
  });
}
_registerDeferredStarter(_startProCustomerSignupSync);
if (_getSavedSessionRole() === 'Owner') _startProCustomerSignupSync();

window.AppCustomerDB = {
  db: customerDb,
  ordersCol: () => customerDb ? customerDb.collection('customer_orders') : null,
  profilesCol: () => customerDb ? customerDb.collection('customer_profiles') : null,
  pickupRequestsCol: () => customerDb ? customerDb.collection('pickup_requests') : null,
  startSignupSync: _startProCustomerSignupSync,

  syncParty(party) {
    if (!customerDb || !party || !party.id) return;
    try {
      const phone10 = _normPhone10(party.phone || party.phone10 || '');
      const name = String(party.name || '').trim().toUpperCase();
      if (!name || phone10.length < 10) return;

      const flatNo = String(party.flatNo || '').trim().toUpperCase();
      const area = String(party.area || '').trim().toUpperCase();
      const address = String(party.address || [flatNo, area].filter(Boolean).join(', ')).trim().toUpperCase();
      const docId = party.proCustomerProfileId ? String(party.proCustomerProfileId) : ('main_' + party.id);

      customerDb.collection('customer_profiles').doc(docId).set({
        mainPartyId: party.id,
        phone10,
        name,
        flatNo,
        area,
        address,
        syncedToMain: true,
        source: party.source || 'MAIN_APP',
        updatedAtMs: Date.now(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true }).catch(() => {});
    } catch {}
  },

  deleteParty(partyId, proCustomerProfileId) {
    if (!customerDb || !partyId) return;
    const docId = proCustomerProfileId ? String(proCustomerProfileId) : ('main_' + partyId);
    customerDb.collection('customer_profiles').doc(docId).delete().catch(() => {});
  },

  async syncAllPartiesToCustomerDB(partiesList, onProgress) {
    if (!customerDb) throw new Error('ProCustomer DB not initialized');
    const valid = (Array.isArray(partiesList) ? partiesList : []).filter((p) => {
      if (!p || !p.id) return false;
      const ph = _normPhone10(p.phone || p.phone10 || '');
      const nm = String(p.name || '').trim();
      return ph.length === 10 && nm.length > 0;
    });
    const total = valid.length;
    let done = 0;
    const CHUNK = 350;
    for (let i = 0; i < total; i += CHUNK) {
      const slice = valid.slice(i, i + CHUNK);
      const batch = customerDb.batch();
      slice.forEach((p) => {
        const phone10 = _normPhone10(p.phone || p.phone10 || '');
        const name = String(p.name || '').trim().toUpperCase();
        const flatNo = String(p.flatNo || '').trim().toUpperCase();
        const area = String(p.area || '').trim().toUpperCase();
        const address = String(p.address || [flatNo, area].filter(Boolean).join(', ')).trim().toUpperCase();
        const docId = p.proCustomerProfileId ? String(p.proCustomerProfileId) : ('main_' + p.id);
        batch.set(customerDb.collection('customer_profiles').doc(docId), {
          mainPartyId: p.id,
          phone10,
          name,
          flatNo,
          area,
          address,
          syncedToMain: true,
          source: p.source || 'MAIN_APP',
          updatedAtMs: Date.now(),
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
      });
      await batch.commit();
      done += slice.length;
      if (typeof onProgress === 'function') onProgress(done, total);
    }
    return { synced: done, total };
  },

  syncOrder(txn) {
    if (!customerDb || !txn || !txn.id || txn.type === 'PAYMENT') return;
    try {
      let phone = txn.partyPhone || '';
      if (!phone && txn.partyId && Array.isArray(window.AppParties)) {
        const p = window.AppParties.find(x => x.id === txn.partyId);
        if (p && p.phone) phone = p.phone;
      }
      const phone10 = _normPhone10(phone);
      if (!phone10 || phone10.length < 10) return;

      const items = Array.isArray(txn.items)
        ? txn.items.map(i => ({
            name: String(i.name || '').toUpperCase(),
            qty: Number(i.qty || 0),
            rate: Number(i.rate || 0),
            amount: Number(i.amount != null ? i.amount : (Number(i.qty || 0) * Number(i.rate || 0)))
          }))
        : [];

      const svc = String(txn.serviceStatus || 'PROCESSING').toUpperCase();
      customerDb.collection('customer_orders').doc(txn.id).set({
        phone10,
        customerName: String(txn.partyName || 'CUSTOMER').toUpperCase(),
        tokenNo: String(txn.tokenNo || '').toUpperCase(),
        outlet: String(txn.outlet || '').toUpperCase(),
        date: String(txn.date || ''),
        items,
        total: Number(txn.total || 0),
        paid: Number(txn.paid || 0),
        balance: Number(txn.balance != null ? txn.balance : (Number(txn.total || 0) - Number(txn.paid || 0))),
        status: String(txn.status || 'UNPAID').toUpperCase(),
        serviceStatus: svc,
        ...(String(txn.status || '').toUpperCase() === 'PAID' ? { paymentClaimed: false, paymentVerifiedAtMs: Date.now() } : {}),
        updatedAtMs: Date.now(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true }).catch(() => {});
    } catch {}
  },
  deleteOrder(txnId) {
    if (!customerDb || !txnId) return;
    customerDb.collection('customer_orders').doc(txnId).delete().catch(() => {});
  },

  _claimListeners: new Set(),
  _claimUnsub: null,
  onPaymentClaims(cb) {
    if (typeof cb === 'function') this._claimListeners.add(cb);
    if (Array.isArray(window.AppPaymentClaims)) {
      try { cb(window.AppPaymentClaims); } catch {}
    }
    if (!this._claimUnsub && customerDb) {
      const startClaims = () => {
        if (this._claimUnsub || !_canSyncFullBilling()) return;
        this._claimUnsub = customerDb.collection('customer_orders')
          .where('paymentClaimed', '==', true)
          .onSnapshot((snap) => {
            window.AppPaymentClaims = snap.docs
              .map(d => ({ id: d.id, ...d.data() }))
              .sort((a, b) => Number(b.paymentClaimedAtMs || 0) - Number(a.paymentClaimedAtMs || 0));
            this._claimListeners.forEach(fn => { try { fn(window.AppPaymentClaims); } catch {} });
          }, () => {});
      };
      if (_canSyncFullBilling()) persistenceReady.then(startClaims);
      else _registerDeferredStarter(() => persistenceReady.then(startClaims));
    }
    return () => this._claimListeners.delete(cb);
  },

  async verifyClaimedOrder(txnId, totalAmt) {
    if (!customerDb || !txnId) return;
    await customerDb.collection('customer_orders').doc(txnId).set({
      status: 'PAID',
      paid: Number(totalAmt || 0),
      balance: 0,
      paymentClaimed: false,
      paymentVerifiedAtMs: Date.now(),
      updatedAtMs: Date.now(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  },

  async dismissPaymentClaim(txnId) {
    if (!customerDb || !txnId) return;
    await customerDb.collection('customer_orders').doc(txnId).set({
      paymentClaimed: false,
      paymentDismissedAtMs: Date.now(),
      updatedAtMs: Date.now(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  }
};

window.addEventListener('offline', () => {
  if (typeof showToast === 'function') showToast('You are offline');
});
