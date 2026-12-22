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

window.AppDB = {
  db,
  collections: {
    items: db.collection('billing_items'),
    parties: db.collection('billing_parties'),
    txns: db.collection('billing_txns'),
    expenses: db.collection('billing_expenses'),
    meta: db.collection('billing_meta')
  },

  serverTimestamp() {
    return firebase.firestore.FieldValue.serverTimestamp();
  },

  // 18-month retention for PAID bills; permanent (null) for UNPAID / PARTIAL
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
