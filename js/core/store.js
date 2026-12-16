/**
 * Persistence. The whole database lives in memory and is saved through a
 * storage adapter (localStorage by default; any {getItem,setItem} works).
 *
 * Shape (v3):
 *  items:   [{ id, name, cat, unit, pack:{name,qty}|null, locs:[...], min, max, shelf, serv, supplier, chk, had }]
 *  batches: [{ id, item, loc, qty, exp:"YYYY-MM-DD"|"", recv }]    one row per delivery/expiry date per place
 *  moves:   [{ t, day, type, item, loc?, from?, to?, qty, exp?, note? }]   activity log
 *  recipes: [{ id, name, servings, ingredients:[{item,qty}], makes, yield, loc, sample }]
 *  settings:{ theme, warnDays }
 */
function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}
function pickStorage() {
  try {
    const s = globalThis.localStorage;
    s.setItem("__t", "1");
    s.removeItem("__t");
    return s;
  } catch {
    return memoryStorage();
  }
}

export function createStore({ key, seed = () => ({}), storage = pickStorage(), saveDelay = 300 }) {
  const normalize = (j) => ({
    v: 3,
    items: j.items || [],
    batches: j.batches || [],
    moves: j.moves || [],
    recipes: j.recipes || [],
    cats: j.cats || [],
    units: j.units || [],
    settings: { theme: "auto", warnDays: 3, ...(j.settings || {}) },
  });
  const valid = (j) => j && typeof j === "object" && j.v === 3 && Array.isArray(j.items);
  let db = load();
  let rev = 0;
  let timer = null;
  const subs = new Set();


  function load() {
    try {
      const raw = storage.getItem(key);
      if (raw) {
        const j = JSON.parse(raw);
        if (valid(j)) return normalize(j);
      }
    } catch {
      /* fall through to a fresh database */
    }
    return normalize(seed());
  }

  function flush() {
    clearTimeout(timer);
    timer = null;
    try {
      storage.setItem(key, JSON.stringify(db));
    } catch {
      /* storage full or blocked: keep working in memory */
    }
  }
  const onHide = () => timer && flush();
  const onVis = () => document.hidden && onHide();
  const hasWindow = typeof window !== "undefined";
  if (hasWindow) {
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVis);
  }

  return {
    get data() { return db; },
    get rev() { return rev; },
    /** Call after every change to `data`. */
    touch() {
      rev++;
      clearTimeout(timer);
      timer = setTimeout(flush, saveDelay);
      subs.forEach((fn) => fn(rev));
    },
    flush,
    /** Take data from the cloud without echoing it back to subscribers. */
    apply(json) { db = normalize(json); rev++; flush(); },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
    replace(json) {
      if (!valid(json)) throw new Error("Not a valid backup");
      db = normalize(json);
      this.touch();
      flush();
    },
    exportJSON: () => JSON.stringify(db),
    destroy() {
      flush();
      if (hasWindow) {
        window.removeEventListener("pagehide", onHide);
        document.removeEventListener("visibilitychange", onVis);
      }
    },
  };
}
