/**
 * Inventory rules. Stock = batches (qty + expiry) at a place (stock/kitchen/bar).
 * Taking stock is always first-expiring-first-out. Every write ends with store.touch().
 * Writes return { ok:true, ... } or { error:"message" }.
 */
import { rnd, uid } from "../lib/num.js";
import { fromKey, shiftDay, todayKey } from "../lib/dates.js";
import { guessCat } from "../lib/category.js";
import { SEED } from "../data/seed.js";
import { LOCS, UNITS, locName } from "../config.js";

const BIG = "9999-99-99";
const byExp = (a, b) => ((a.exp || BIG) < (b.exp || BIG) ? -1 : (a.exp || BIG) > (b.exp || BIG) ? 1 : 0);
const err = (error) => ({ error });
const ok = (x = {}) => ({ ok: true, ...x });
const EPS = 1e-9;

/** "12.5 kg", with the box count when the item has a pack size: "48 pc (2 box)". */
export function fmtQty(it, n, pack = true) {
  n = rnd(n);
  const p = pack && it.pack && n >= it.pack.qty ? ` (${rnd(n / it.pack.qty)} ${it.pack.name})` : "";
  return `${n} ${it.unit}${p}`;
}
/** How much to buy, in boxes when the item has a pack size. */
export function orderText(it, need) {
  if (!(need > 0)) return "set a restock level";
  return it.pack ? `${Math.ceil(need / it.pack.qty - EPS)} ${it.pack.name}` : `${rnd(need)} ${it.unit}`;
}

export function createInv(store) {
  const D = () => store.data;
  let seen = -1;
  let idx = new Map();
  const bust = () => (seen = -1);
  const index = () => {
    if (seen !== store.rev) {
      idx = new Map();
      for (const b of D().batches) if (b.qty > 0) (idx.get(b.item) || idx.set(b.item, []).get(b.item)).push(b);
      for (const a of idx.values()) a.sort(byExp);
      seen = store.rev;
    }
    return idx;
  };

  const item = (id) => D().items.find((i) => i.id === id);
  const itemByName = (n) => D().items.find((i) => i.name.toLowerCase() === String(n).trim().toLowerCase());
  const items = () => [...D().items].sort((a, b) => a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name));
  const recipe = (id) => D().recipes.find((r) => r.id === id);
  const batches = (id, loc) => (index().get(id) || []).filter((b) => b.qty > 0 && (!loc || b.loc === loc));
  const qty = (id, loc) => rnd(batches(id, loc).reduce((s, b) => s + b.qty, 0));
  const daysLeft = (exp) => (exp ? Math.round((fromKey(exp) - fromKey(todayKey())) / 864e5) : null);
  const warn = () => Number(D().settings.warnDays) || 3;

  function status(it) {
    const total = qty(it.id);
    const level = total <= 0 ? (it.min > 0 || it.had ? "out" : "empty") : it.min > 0 && total <= it.min ? "low" : "ok";
    const first = batches(it.id).find((b) => b.exp);
    const days = first ? daysLeft(first.exp) : null;
    const expiry = days == null ? "none" : days < 0 ? "expired" : days <= warn() ? "soon" : "ok";
    const locs = {};
    for (const l of LOCS) locs[l.id] = qty(it.id, l.id);
    return { total, level, exp: first?.exp || "", days, expiry, locs };
  }

  function log(type, id, extra) {
    const m = D().moves;
    m.push({ t: Date.now(), day: todayKey(), type, item: id, ...extra });
    if (m.length > 2000) m.splice(0, m.length - 2000);
  }
  function addBatch(id, loc, q, exp, recv = todayKey()) {
    const ex = D().batches.find((b) => b.item === id && b.loc === loc && (b.exp || "") === (exp || "") && b.recv === recv && b.qty > 0);
    if (ex) ex.qty = rnd(ex.qty + q);
    else D().batches.push({ id: uid(), item: id, loc, qty: rnd(q), exp: exp || "", recv });
    bust();
  }
  /** FIFO take. Returns [{exp,qty}] or null when there is not enough. */
  function take(id, loc, q) {
    const list = batches(id, loc);
    if (q > list.reduce((s, b) => s + b.qty, 0) + EPS) return null;
    let need = q;
    const out = [];
    for (const b of list) {
      if (need <= EPS) break;
      const t = Math.min(b.qty, need);
      b.qty = rnd(b.qty - t);
      need = rnd(need - t);
      out.push({ exp: b.exp, recv: b.recv, qty: t });
    }
    D().batches = D().batches.filter((b) => b.qty > 0);
    bust();
    return out;
  }
  const done = () => store.touch();
  const bad = (q) => !(Number(q) > 0);

  function receive({ item: id, loc, qty: q, exp, note }) {
    const it = item(id);
    q = Number(q);
    if (!it) return err("Unknown item.");
    if (bad(q)) return err("Enter a quantity above 0.");
    if (exp === undefined || exp === null) exp = it.shelf > 0 ? shiftDay(todayKey(), it.shelf) : "";
    addBatch(id, loc, q, exp);
    it.had = true;
    log("in", id, { loc, qty: rnd(q), exp, note });
    done();
    return ok();
  }
  function move({ item: id, from, to, qty: q }) {
    q = Number(q);
    if (bad(q)) return err("Enter a quantity above 0.");
    if (from === to) return err("Pick two different places.");
    const t = take(id, from, q);
    if (!t) return err(`Only ${fmtQty(item(id), qty(id, from))} in ${locName(from)}.`);
    for (const x of t) addBatch(id, to, x.qty, x.exp, x.recv);
    log("move", id, { from, to, qty: rnd(q) });
    done();
    return ok();
  }
  /** why: used | waste | expired */
  function use({ item: id, loc, qty: q, why = "used" }) {
    q = Number(q);
    if (bad(q)) return err("Enter a quantity above 0.");
    if (!take(id, loc, q)) return err(`Only ${fmtQty(item(id), qty(id, loc))} in ${locName(loc)}.`);
    log(why, id, { loc, qty: rnd(q) });
    done();
    return ok();
  }
  /** Stock take: set what is really there. Extra goes in as a batch with no date. */
  function count({ item: id, loc, qty: q }) {
    q = Number(q);
    if (!(q >= 0)) return err("Enter the counted amount.");
    const cur = qty(id, loc);
    const diff = rnd(q - cur);
    if (!diff) return ok({ diff: 0 });
    if (diff > 0) addBatch(id, loc, diff, "");
    else take(id, loc, -diff);
    if (q > 0 || cur > 0) item(id).had = true;
    log("count", id, { loc, qty: diff });
    done();
    return ok({ diff });
  }
  function discardExpired(loc) {
    const today = todayKey();
    let n = 0;
    for (const b of D().batches) {
      if (b.qty > 0 && b.exp && b.exp < today && (!loc || b.loc === loc)) {
        log("expired", b.item, { loc: b.loc, qty: b.qty });
        b.qty = 0;
        n++;
      }
    }
    D().batches = D().batches.filter((b) => b.qty > 0);
    bust();
    if (n) done();
    return n;
  }

  const categories = () => [...new Set(["General", ...D().cats, ...D().items.map((i) => i.cat)])].sort((a, b) => a.localeCompare(b));
  /** Returns the existing spelling when the category is already there. */
  function keepCat(name) {
    const n = String(name || "").trim() || "General";
    const found = categories().find((c) => c.toLowerCase() === n.toLowerCase());
    if (!D().cats.includes(found || n)) D().cats.push(found || n);
    return found || n;
  }
  function addCategory(name) {
    if (!String(name || "").trim()) return err("Type a category name.");
    keepCat(name);
    done();
    return ok();
  }
  /** Items in a removed category move to General. */
  function removeCategory(name) {
    if (name === "General") return err("General can't be removed.");
    for (const i of D().items) if (i.cat === name) i.cat = "General";
    D().cats = D().cats.filter((c) => c !== name);
    done();
    return ok();
  }

  const units = () => [...new Set([...UNITS, ...D().units, ...D().items.map((i) => i.unit)])];
  function keepUnit(name) {
    const n = String(name || "").trim() || "pc";
    const found = units().find((u) => u.toLowerCase() === n.toLowerCase());
    if (!found) D().units.push(n);
    return found || n;
  }
  function addUnit(name) {
    if (!String(name || "").trim()) return err("Type a unit name.");
    keepUnit(name);
    done();
    return ok();
  }
  /** Only your own units that no item uses can be removed. */
  function removeUnit(name) {
    if (UNITS.includes(name) || D().items.some((i) => i.unit === name)) return err("That unit is in use or built in.");
    D().units = D().units.filter((u) => u !== name);
    done();
    return ok();
  }

  function saveItem(f) {
    const name = String(f.name || "").trim();
    if (!name) return err("Give the item a name.");
    if (!f.locs?.length) return err("Pick where it is kept.");
    const dup = D().items.find((i) => i.id !== f.id && i.name.toLowerCase() === name.toLowerCase());
    if (dup) return err(`"${dup.name}" already exists.`);
    const pack = f.packName?.trim() && f.packQty > 0 ? { name: f.packName.trim(), qty: Number(f.packQty) } : null;
    const rec = {
      name, cat: keepCat(f.cat), unit: keepUnit(f.unit), pack, locs: f.locs,
      min: Number(f.min) || 0, max: Number(f.max) || 0, shelf: Number(f.shelf) || 0, serv: Number(f.serv) || 0,
      supplier: (f.supplier || "").trim(), chk: false,
    };
    let it = f.id && item(f.id);
    if (it) Object.assign(it, rec);
    else D().items.push((it = { id: uid(), had: false, ...rec }));
    done();
    return ok({ item: it });
  }
  function deleteItem(id) {
    D().items = D().items.filter((i) => i.id !== id);
    D().batches = D().batches.filter((b) => b.item !== id);
    for (const r of D().recipes) {
      r.ingredients = r.ingredients.filter((g) => g.item !== id);
      if (r.makes === id) r.makes = "";
    }
    bust();
    done();
  }
  /** Lines like "Fresh milk, L, 5". */
  function bulkAdd(text, locs, cat) {
    let n = 0;
    const skipped = [];
    const auto = cat === "__auto";
    if (!auto) cat = keepCat(cat);
    // Optional headings: "=== BAR ===" sets the place, "[Dairy]" the category, "-- shelf --" is skipped.
    let at = locs, head = "";
    for (const line of String(text).split("\n")) {
      const t = line.trim();
      const place = /^===\s*(.+?)\s*===$/.exec(t);
      if (place) {
        const l = LOCS.find((x) => x.name.toLowerCase() === place[1].toLowerCase());
        at = l ? [l.id] : locs;
        head = "";
        continue;
      }
      if (/^\[.+\]$/.test(t)) { head = keepCat(t.slice(1, -1)); continue; }
      if (/^--.*--$/.test(t)) continue;
      const [nm, u, mn] = line.split(/[,|\t]/).map((s) => s.trim());
      if (!nm) continue;
      const had = itemByName(nm);
      const c = head || (auto ? keepCat(guessCat(nm, D().items, at)) : cat);
      if (had) { had.locs = [...new Set([...had.locs, ...at])]; if (head && had.cat === "General") had.cat = head; skipped.push(nm); continue; }
      const known = units().find((x) => x.toLowerCase() === (u || "").toLowerCase());
      D().items.push({ id: uid(), name: nm, cat: c, unit: known || "pc", pack: null, locs: [...at], min: Number(mn) || 0, max: 0, shelf: 0, serv: 0, supplier: "", chk: !known, had: false });
      n++;
    }
    if (n || skipped.length) done();
    return { n, skipped };
  }

  /** Adds anything on the paper forms that is missing. Never changes stock. */
  function loadPaper() {
    let n = 0;
    for (const [loc, text] of Object.entries(SEED)) {
      let cat = "General";
      for (const line of text.split("\n")) {
        if (line[0] === "#") { cat = keepCat(line.slice(2)); continue; }
        let it = itemByName(line);
        if (!it) {
          D().items.push((it = { id: uid(), name: line, cat, unit: "pc", pack: null, locs: [], min: 0, max: 0, shelf: 0, serv: 0, supplier: "", chk: true, had: false }));
          n++;
        } else if (it.cat === "General" || (cat === "Dry goods" && it.cat === "Produce")) it.cat = cat;
        if (!it.locs.includes(loc)) it.locs.push(loc);
      }
    }
    done();
    return n;
  }
  const deliveries = (n = 50) => activity(2000).filter((m) => m.type === "in" && !/^(Yield|Made )/.test(m.note || "")).slice(0, n);

  function saveRecipe(f) {
    if (!String(f.name || "").trim()) return err("Give the recipe a name.");
    const ingredients = [];
    for (const g of f.ingredients || []) {
      if (!item(g.item) || !(g.qty > 0)) continue;
      const same = ingredients.find((x) => x.item === g.item);
      if (same) same.qty = rnd(same.qty + Number(g.qty));
      else ingredients.push({ item: g.item, qty: Number(g.qty) });
    }
    if (!ingredients.length) return err("Add at least one ingredient with a quantity.");
    const rec = { name: f.name.trim(), servings: Number(f.servings) || 0, ingredients, makes: f.makes || "", yield: Number(f.yield) || 0, loc: f.loc || "kitchen", sample: false };
    const r = f.id && recipe(f.id);
    if (r) Object.assign(r, rec);
    else D().recipes.push({ id: uid(), ...rec });
    done();
    return ok();
  }
  function deleteRecipe(id) {
    D().recipes = D().recipes.filter((r) => r.id !== id);
    done();
  }
  /** How many batches the current stock allows, and which ingredient runs out first. */
  function canMake(r) {
    let best = Infinity;
    let limit = null;
    for (const g of r.ingredients) {
      const it = item(g.item);
      if (!it || !(g.qty > 0)) continue;
      const n = Math.floor(qty(g.item) / g.qty + EPS);
      if (n < best) { best = n; limit = it; }
    }
    return { batches: best === Infinity ? 0 : best, limit };
  }
  function produce(rid, times, loc) {
    const r = recipe(rid);
    times = Number(times);
    if (!r) return err("Unknown recipe.");
    if (bad(times)) return err("Enter how many batches.");
    if (!r.ingredients.length) return err("This recipe has no ingredients. Edit it first.");
    const need = r.ingredients.map((g) => ({ it: item(g.item), q: rnd(g.qty * times) })).filter((x) => x.it);
    const short = need.filter((x) => qty(x.it.id) + EPS < x.q);
    if (short.length) return err("Not enough: " + short.map((x) => `${x.it.name} (need ${fmtQty(x.it, x.q, false)}, have ${qty(x.it.id)})`).join(", "));
    const order = [loc, ...LOCS.map((l) => l.id).filter((l) => l !== loc)];
    for (const x of need) {
      let left = x.q;
      for (const l of order) {
        if (left <= EPS) break;
        const t = Math.min(left, qty(x.it.id, l));
        if (t > 0) { take(x.it.id, l, t); left = rnd(left - t); log("used", x.it.id, { loc: l, qty: t, note: "Made " + r.name }); }
      }
    }
    const mi = r.makes && item(r.makes);
    if (mi && r.yield > 0) {
      const exp = mi.shelf > 0 ? shiftDay(todayKey(), mi.shelf) : "";
      addBatch(mi.id, loc, rnd(r.yield * times), exp);
      mi.had = true;
      log("in", mi.id, { loc, qty: rnd(r.yield * times), exp, note: "Made " + r.name });
    }
    done();
    return ok({ servings: rnd((r.servings || 0) * times) });
  }

  function lowList() {
    return D().items
      .map((it) => ({ it, st: status(it) }))
      .filter((x) => x.st.level === "out" || x.st.level === "low")
      .map((x) => {
        const target = x.it.max > 0 ? x.it.max : x.it.min * 2;
        return { ...x, target, need: rnd(Math.max(target - x.st.total, 0)) };
      })
      .sort((a, b) => (a.st.level === "out" ? 0 : 1) - (b.st.level === "out" ? 0 : 1) || a.it.name.localeCompare(b.it.name));
  }
  function expiryList() {
    const out = [];
    for (const b of D().batches) {
      if (b.qty > 0 && b.exp) {
        const days = daysLeft(b.exp);
        const it = item(b.item);
        if (it && days <= warn()) out.push({ b, it, days });
      }
    }
    return out.sort((a, z) => a.days - z.days);
  }
  function overview() {
    const o = { out: [], low: [], soon: [], expired: [], total: D().items.length, nomin: 0, chk: 0 };
    for (const it of D().items) {
      const s = status(it);
      if (s.level === "out") o.out.push(it);
      else if (s.level === "low") o.low.push(it);
      if (s.expiry === "expired") o.expired.push(it);
      else if (s.expiry === "soon") o.soon.push(it);
      if (!it.min) o.nomin++;
      if (it.chk) o.chk++;
    }
    return o;
  }
  const activity = (n = 30) => D().moves.slice(-n).reverse().map((m) => ({ ...m, it: item(m.item) })).filter((m) => m.it);

  return {
    loadPaper, deliveries, item, itemByName, items, units, addUnit, removeUnit, categories, addCategory, removeCategory, recipe, batches, qty, status, daysLeft, receive, move, use, count, discardExpired,
    saveItem, deleteItem, bulkAdd, saveRecipe, deleteRecipe, canMake, produce, lowList, expiryList, overview, activity,
  };
}
