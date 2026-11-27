/**
 * Persistence. Holds the whole database in memory and saves it through a
 * storage adapter (localStorage by default, swap it for an API later).
 *
 * Shape:
 *   { v:2, sheets:{bar:"# Section\nItem", ...},
 *     days:{ "2026-11-27":{ bar:{ staff:"", rows:{ "Fresh milk":{o,i,u,b,nl,t} } } } },
 *     settings:{ theme:"auto"|"light"|"dark" } }
 *
 * Row fields (all strings): o = OI typed on the first day, i = IN, u = OUT,
 * b = opening CI set in Setup. nl/t track the stockroom link (see actions.js).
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

export function createStore({ key, seed, storage = pickStorage(), saveDelay = 300 }) {
  let db = load();
  let rev = 0;
  let timer = null;
  const subs = new Set();

  function normalize(j) {
    return {
      v: 2,
      sheets: { ...seed, ...(j.sheets || {}) },
      days: j.days || {},
      settings: { theme: "auto", ...(j.settings || {}) },
    };
  }

  function load() {
    try {
      const raw = storage.getItem(key);
      if (raw) {
        const j = JSON.parse(raw);
        if (j && typeof j === "object" && j.sheets && j.days) return normalize(j);
      }
    } catch {
      /* fall through to a fresh database */
    }
    return normalize({});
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
  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", () => document.hidden && onHide());
  }

  return {
    get data() {
      return db;
    },
    get rev() {
      return rev;
    },
    /** Call after every change to `data`. */
    touch() {
      rev++;
      clearTimeout(timer);
      timer = setTimeout(flush, saveDelay);
      subs.forEach((fn) => fn(rev));
    },
    flush,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    /** Replace everything (restore a backup). Throws on a bad file. */
    replace(json) {
      if (!json || typeof json !== "object" || !json.sheets || !json.days) throw new Error("Not a valid backup");
      db = normalize(json);
      this.touch();
      flush();
    },
    exportJSON: () => JSON.stringify(db),
    destroy() {
      flush();
      window.removeEventListener?.("pagehide", onHide);
    },
  };
}
