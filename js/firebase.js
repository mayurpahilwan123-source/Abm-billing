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

// CRITICAL FIX: Wait for IndexedDB persistence to finish initializing BEFORE any Firestore query/listener.
// Previously, listeners fired before enablePersistence() resolved, causing failed-precondition and 0% cache hit.
window.__fsCacheStatus = 'pending';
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

// Serialize/deserialize Firestore docs safely for instant localStorage boot cache
function _serializeDoc(obj) {
  const out = {};
  for (const k in obj) {
    const v = obj[k];
    if (v && typeof v.toMillis === 'function') {
      out[k] = { __tsMs: v.toMillis() };
    } else if (v && typeof v.seconds === 'number' && typeof v.nanoseconds === 'number') {
      out[k] = { __tsMs: v.seconds * 1000 };
    } else {
      out[k] = v;
    }
  }
  return out;
}
function _deserializeDoc(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = {};
  for (const k in obj) {
    const v = obj[k];
    if (v && typeof v === 'object' && typeof v.__tsMs === 'number') {
      out[k] = firebase.firestore.Timestamp.fromMillis(v.__tsMs);
    } else {
      out[k] = v;
    }
  }
  return out;
}

const SYNC_WINDOW_DAYS = 30; // Reduced from 60 -> 30 days live; older bills load on-demand
const LS_PARTIES_CACHE = 'plw_parties_cache_v2';
const LS_PARTIES_SYNC_MS = 'plw_parties_sync_ms_v2';
const LS_TXNS_CACHE = 'plw_txns_cache_v2';

const txnsCol = db.collection('billing_txns');
const dcLotsCol = db.collection('billing_dc_lots');
const partiesCol = db.collection('billing_parties');

// Hydrate window.AppParties & window.AppTxns immediately from localStorage
// Eliminates the 1-2s blank screen when returning from Recents!
try {
  const cachedParties = JSON.parse(localStorage.getItem(LS_PARTIES_CACHE) || 'null');
  if (Array.isArray(cachedParties) && cachedParties.length) {
    window.AppParties = cachedParties.map(_deserializeDoc);
  }
} catch {}
try {
  const cachedTxns = JSON.parse(localStorage.getItem(LS_TXNS_CACHE) || 'null');
  if (Array.isArray(cachedTxns) && cachedTxns.length) {
    window.AppTxns = cachedTxns.map(_deserializeDoc);
  }
} catch {}

// Centralized Smart Live Sync for billing_txns:
// Loads ONLY last 30 days + ALL UNPAID/PARTIAL bills + ALL unlinked/advance payments live.
// Waits for persistenceReady so unchanged docs are served from IndexedDB cache.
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
  let errCount = 0;
  let saveTimer = null;

  // Seed initial maps from localStorage boot cache if present
  if (Array.isArray(window.AppTxns) && window.AppTxns.length) {
    window.AppTxns.forEach(docObj => {
      if (!docObj || !docObj.id) return;
      const dStr = _docYmd(docObj.date || docObj.createdAt);
      if (dStr && dStr >= cutoffYmd) recentMap.set(docObj.id, docObj);
      if (docObj.status === 'UNPAID' || docObj.status === 'PARTIAL') unpaidMap.set(docObj.id, docObj);
      if (docObj.type === 'PAYMENT' && Number(docObj.unlinkedAmount || 0) > 0.01) advanceMap.set(docObj.id, docObj);
    });
  }

  function persistTxnsCache() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        // Save live window (recent + unpaid + advance) for instant 0ms boot on Recents switch
        const liveMap = new Map();
        advanceMap.forEach((v, k) => liveMap.set(k, v));
        recentMap.forEach((v, k) => liveMap.set(k, v));
        unpaidMap.forEach((v, k) => liveMap.set(k, v));
        const arr = Array.from(liveMap.values()).slice(0, 1200).map(_serializeDoc);
        localStorage.setItem(LS_TXNS_CACHE, JSON.stringify(arr));
      } catch {}
    }, 800);
  }

  function notify() {
    const merged = new Map();
    archiveMap.forEach((v, k) => merged.set(k, v));
    advanceMap.forEach((v, k) => merged.set(k, v));
    recentMap.forEach((v, k) => merged.set(k, v));
    unpaidMap.forEach((v, k) => merged.set(k, v));
    window.AppTxns = Array.from(merged.values());
    persistTxnsCache();
    listeners.forEach(cb => {
      try { cb(window.AppTxns); } catch {}
    });
  }

  function emitError(err) {
    errorListeners.forEach(cb => {
      try { cb(err); } catch {}
    });
  }

  function start() {
    if (started) return;
    started = true;

    persistenceReady.then(() => {
      txnsCol.where('date', '>=', cutoffYmd).onSnapshot((snap) => {
        recentMap = new Map(snap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
        notify();
      }, (err) => {
        errCount++;
        if (errCount === 1) emitError(err);
      });

      txnsCol.where('status', 'in', ['UNPAID', 'PARTIAL']).onSnapshot((snap) => {
        unpaidMap = new Map(snap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
        notify();
      }, (err) => {
        errCount++;
        if (errCount === 1) emitError(err);
      });

      txnsCol.where('unlinkedAmount', '>', 0.01).onSnapshot((snap) => {
        advanceMap = new Map(snap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
        notify();
      }, () => {
        // Non-fatal if no advance docs exist yet
      });
    });
  }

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
      const dStr = _docYmd(docObj.date || docObj.createdAt);
      const isLiveRecent = dStr && dStr >= cutoffYmd;
      const isLiveUnpaid = docObj.status === 'UNPAID' || docObj.status === 'PARTIAL';
      const isLiveAdv = docObj.type === 'PAYMENT' && Number(docObj.unlinkedAmount || 0) > 0.01;
      if (isLiveRecent) recentMap.set(docObj.id, docObj);
      if (isLiveUnpaid) unpaidMap.set(docObj.id, docObj);
      else unpaidMap.delete(docObj.id);
      if (isLiveAdv) advanceMap.set(docObj.id, docObj);
      else advanceMap.delete(docObj.id);
      if (allHistoryLoaded || (dStr && dStr < cutoffYmd)) {
        archiveMap.set(docObj.id, docObj);
      }
      notify();
    },
    removeLocal(docId) {
      if (!docId) return;
      recentMap.delete(docId);
      unpaidMap.delete(docId);
      advanceMap.delete(docId);
      archiveMap.delete(docId);
      notify();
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
      notify();
    },
    async loadPartyHistory(partyId) {
      if (!partyId || allHistoryLoaded || loadedParties.has(partyId)) return window.AppTxns || [];
      if (!navigator.onLine) return window.AppTxns || [];
      loadingHistory = true;
      try {
        await persistenceReady;
        const snap = await txnsCol.where('partyId', '==', partyId).get();
        snap.docs.forEach(d => {
          archiveMap.set(d.id, { id: d.id, ...d.data() });
        });
        loadedParties.add(partyId);
        notify();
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
        snap.docs.forEach(d => {
          archiveMap.set(d.id, { id: d.id, ...d.data() });
        });
        if (endYmd >= loadedFromYmd && fromYmd < loadedFromYmd) {
          loadedFromYmd = fromYmd;
        }
        notify();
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
        snap.docs.forEach(d => {
          archiveMap.set(d.id, { id: d.id, ...d.data() });
        });
        allHistoryLoaded = true;
        loadedFromYmd = '0000-01-01';
        notify();
      } catch {
        if (typeof showToast === 'function') showToast('Could not load full history');
      } finally {
        loadingHistory = false;
      }
      return window.AppTxns || [];
    }
  };
})();

// Centralized Smart Live Sync for billing_dc_lots:
// Loads ONLY last 30 days + ALL pending/partial/unreceived lots live.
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

  function notify() {
    const merged = new Map();
    archiveMap.forEach((v, k) => merged.set(k, v));
    recentMap.forEach((v, k) => merged.set(k, v));
    pendingMap.forEach((v, k) => merged.set(k, v));
    window.AppDcLots = Array.from(merged.values());
    listeners.forEach(cb => {
      try { cb(window.AppDcLots); } catch {}
    });
  }

  function emitError(err) {
    errorListeners.forEach(cb => {
      try { cb(err); } catch {}
    });
  }

  function start() {
    if (started) return;
    started = true;

    persistenceReady.then(() => {
      dcLotsCol.where('date', '>=', cutoffYmd).onSnapshot((snap) => {
        recentMap = new Map(snap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
        notify();
      }, (err) => emitError(err));

      dcLotsCol.where('status', 'in', ['SENT', 'PARTIAL', 'PENDING']).onSnapshot((snap) => {
        pendingMap = new Map(snap.docs.map(d => [d.id, { id: d.id, ...d.data() }]));
        notify();
      }, (err) => emitError(err));
    });
  }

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
        notify();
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
        notify();
      } catch {
        if (typeof showToast === 'function') showToast('Could not load older DC lots');
      } finally {
        loadingHistory = false;
      }
      return window.AppDcLots || [];
    }
  };
})();

// Centralized Shared Listener for billing_meta docs (branding, outlets, counters, dc_partners, auth_config)
const metaCol = db.collection('billing_meta');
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

// ULTRA-LOW-READ INCREMENTAL DELTA SYNC for billing_parties:
// 1. Loads all customers ONCE and saves to localStorage (0ms instant UI on reopen/Recents).
// 2. Subsequent opens ONLY attach a delta listener for docs with updatedAt > lastSyncMs (0-5 reads!).
// 3. New/edited customers from this phone, another phone, or Pro Tracker still sync LIVE in real time!
const partiesSync = (function () {
  let started = false;
  let loaded = Array.isArray(window.AppParties) && window.AppParties.length > 0;
  let unsubDelta = null;
  const partyMap = new Map();
  const listeners = new Set();
  const errorListeners = new Set();
  let saveTimer = null;

  if (loaded) {
    window.AppParties.forEach(p => { if (p && p.id) partyMap.set(p.id, p); });
  }

  function rebuildAndNotify(shouldPersist = true) {
    window.AppParties = Array.from(partyMap.values())
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    loaded = true;
    if (shouldPersist) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        try {
          localStorage.setItem(LS_PARTIES_CACHE, JSON.stringify(window.AppParties.map(_serializeDoc)));
          localStorage.setItem(LS_PARTIES_SYNC_MS, String(Date.now()));
        } catch {}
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
      let changed = false;
      snap.docChanges().forEach((chg) => {
        if (chg.type === 'removed') {
          if (partyMap.delete(chg.doc.id)) changed = true;
        } else {
          partyMap.set(chg.doc.id, { id: chg.doc.id, ...chg.doc.data() });
          changed = true;
        }
      });
      if (changed) {
        rebuildAndNotify(true);
      } else {
        try { localStorage.setItem(LS_PARTIES_SYNC_MS, String(Date.now())); } catch {}
      }
    }, (err) => {
      errorListeners.forEach(cb => {
        try { cb(err); } catch {}
      });
    });
  }

  async function initialLoad(forceFull = false) {
    await persistenceReady;
    const lastMs = forceFull ? 0 : Number(localStorage.getItem(LS_PARTIES_SYNC_MS) || '0');
    const hasCache = !forceFull && partyMap.size > 0 && lastMs > 0;

    if (hasCache) {
      // Cache hit! Only listen for changes since last sync (0-5 reads!)
      attachDeltaListener(lastMs);
      return window.AppParties || [];
    }

    // First-time cold load (or manual full refresh): fetch all once, cache, then switch to delta listener
    try {
      const snap = await partiesCol.get();
      partyMap.clear();
      snap.docs.forEach(d => partyMap.set(d.id, { id: d.id, ...d.data() }));
      const nowMs = Date.now();
      rebuildAndNotify(true);
      try { localStorage.setItem(LS_PARTIES_SYNC_MS, String(nowMs)); } catch {}
      attachDeltaListener(nowMs);
    } catch (err) {
      errorListeners.forEach(cb => {
        try { cb(err); } catch {}
      });
    }
    return window.AppParties || [];
  }

  function start() {
    if (started) return;
    started = true;
    initialLoad(false);
  }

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
      partyMap.set(partyObj.id, partyObj);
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

// Wrap partiesCol.doc(id).delete() so deleting a party immediately removes it from local cache too
const _origPartiesDoc = partiesCol.doc.bind(partiesCol);
partiesCol.doc = function (id) {
  const ref = _origPartiesDoc(id);
  const origDelete = ref.delete.bind(ref);
  ref.delete = async function () {
    const res = await origDelete();
    partiesSync.removeLocal(ref.id);
    return res;
  };
  return ref;
};

window.AppDB = {
  db,
  persistenceReady,
  collections: {
    items: db.collection('billing_items'),
    parties: partiesCol,
    txns: txnsCol,
    dcLots: dcLotsCol,
    expenses: db.collection('billing_expenses'),
    meta: db.collection('billing_meta')
  },
  syncWindowDays: SYNC_WINDOW_DAYS,
  txnsSync,
  dcLotsSync,
  metaSync,
  partiesSync,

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

window.addEventListener('offline', () => {
  if (typeof showToast === 'function') showToast('You are offline');
});
