/** Firebase setup. Other apps share this project, so this app only touches users/{uid}/cafeInventory. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-analytics.js";
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, onSnapshot, writeBatch } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const app = initializeApp({
  apiKey: "AIzaSyAZLxSYJ89m4K3nK4hAvP1uOxq7BeOPZWY",
  authDomain: "mbc-data-e96f2.firebaseapp.com",
  projectId: "mbc-data-e96f2",
  storageBucket: "mbc-data-e96f2.firebasestorage.app",
  messagingSenderId: "525687738079",
  appId: "1:525687738079:web:6f1f6fa73f58aa85dd236a",
  measurementId: "G-GBPC9T7MSB",
});
isSupported().then((yes) => yes && getAnalytics(app)).catch(() => {});

const auth = getAuth(app);
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

export const watchUser = (fn) => onAuthStateChanged(auth, fn);
export const login = () => signInWithPopup(auth, new GoogleAuthProvider());
export const logout = () => signOut(auth);

const PARTS = ["items", "batches", "moves", "recipes", "cats", "units", "settings"];

/** Keeps a store and Firestore in step. One document per part; the later save of a part wins. */
export function sync(uid, store, { initial, onReady, onChange, onWaiting, onError }) {
  const col = collection(db, "users", uid, "cafeInventory");
  const last = {};
  let ready = false, timer = null;
  const mine = (p) => JSON.stringify(store.data[p]);

  function push() {
    clearTimeout(timer);
    timer = null;
    const batch = writeBatch(db);
    const changed = PARTS.filter((p) => mine(p) !== last[p]);
    if (!changed.length) return;
    for (const p of changed) batch.set(doc(col, p), { json: (last[p] = mine(p)) });
    batch.commit().catch(onError);
  }
  const stopStore = store.subscribe(() => { clearTimeout(timer); timer = setTimeout(push, 500); });
  const stopCloud = onSnapshot(col, { includeMetadataChanges: true }, (snap) => {
    const remote = Object.fromEntries(snap.docs.map((d) => [d.id, d.data().json]));
    if (!ready) {
      if (!remote.items) {
        if (snap.metadata.fromCache) return onWaiting();
        store.apply(initial());
        push();
      }
    }
    const next = { ...store.data };
    let changed = false;
    for (const p of PARTS) {
      const json = remote[p];
      if (!json || json === last[p] || (ready && mine(p) !== last[p])) continue; // unsaved local edits win
      next[p] = JSON.parse(json);
      last[p] = json;
      changed = true;
    }
    if (changed) store.apply(next);
    if (!ready) { ready = true; onReady(); }
    else if (changed) onChange();
  }, onError);

  return () => { if (timer) push(); stopStore(); stopCloud(); };
}
