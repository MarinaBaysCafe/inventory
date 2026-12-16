// Run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../js/core/store.js";
import { createInv, fmtQty, orderText } from "../js/core/inv.js";
import { buildSeed } from "../js/data/catalog.js";
import { shiftDay, todayKey } from "../js/lib/dates.js";

const mk = () => {
  const store = createStore({ key: "t", saveDelay: 0 });
  const inv = createInv(store);
  const add = (f) => inv.saveItem({ name: "X", unit: "kg", locs: ["stock"], ...f }).item;
  return { store, inv, add };
};

test("receive adds stock per place and move keeps expiry (FIFO)", () => {
  const { inv, add } = mk();
  const it = add({ name: "Milk", unit: "L" });
  const soon = shiftDay(todayKey(), 2), later = shiftDay(todayKey(), 9);
  inv.receive({ item: it.id, loc: "stock", qty: 5, exp: later });
  inv.receive({ item: it.id, loc: "stock", qty: 3, exp: soon });
  assert.equal(inv.qty(it.id), 8);
  assert.equal(inv.move({ item: it.id, from: "stock", to: "bar", qty: 4 }).ok, true);
  assert.equal(inv.qty(it.id, "bar"), 4);
  assert.equal(inv.status(it).exp, soon); // soonest batch moved first, still tracked
  assert.equal(inv.batches(it.id, "bar")[0].exp, soon);
});

test("cannot take more than is there", () => {
  const { inv, add } = mk();
  const it = add({});
  inv.receive({ item: it.id, loc: "bar", qty: 2 });
  assert.match(inv.use({ item: it.id, loc: "bar", qty: 3 }).error, /Only 2/);
  assert.match(inv.move({ item: it.id, from: "kitchen", to: "bar", qty: 1 }).error, /Only 0/);
});

test("low and out status, shopping list in boxes", () => {
  const { inv, add } = mk();
  const it = add({ name: "Chicken", min: 5, max: 20, packName: "box", packQty: 10 });
  inv.receive({ item: it.id, loc: "stock", qty: 4 });
  assert.equal(inv.status(it).level, "low");
  const row = inv.lowList()[0];
  assert.equal(row.need, 16);
  assert.equal(orderText(it, row.need), "2 box");
  inv.use({ item: it.id, loc: "stock", qty: 4 });
  assert.equal(inv.status(it).level, "out");
  assert.equal(fmtQty(it, 25), "25 kg (2.5 box)");
});

test("expired and expiring batches are reported and can be discarded", () => {
  const { inv, add } = mk();
  const it = add({});
  inv.receive({ item: it.id, loc: "stock", qty: 2, exp: shiftDay(todayKey(), -1) });
  inv.receive({ item: it.id, loc: "stock", qty: 1, exp: shiftDay(todayKey(), 2) });
  assert.equal(inv.status(it).expiry, "expired");
  assert.equal(inv.expiryList().length, 2);
  assert.equal(inv.discardExpired(), 1);
  assert.equal(inv.qty(it.id), 1);
});

test("shelf life fills the expiry automatically", () => {
  const { inv, add } = mk();
  const it = add({ shelf: 5 });
  inv.receive({ item: it.id, loc: "stock", qty: 1 });
  assert.equal(inv.batches(it.id)[0].exp, shiftDay(todayKey(), 5));
});

test("count corrects the total up or down", () => {
  const { inv, add } = mk();
  const it = add({});
  inv.receive({ item: it.id, loc: "stock", qty: 5 });
  assert.equal(inv.count({ item: it.id, loc: "stock", qty: 3 }).diff, -2);
  assert.equal(inv.count({ item: it.id, loc: "stock", qty: 7 }).diff, 4);
  assert.equal(inv.qty(it.id), 7);
});

test("recipes: how many batches, and producing deducts and adds", () => {
  const { store, inv, add } = mk();
  const raw = add({ name: "Chicken", shelf: 0 });
  const prod = add({ name: "Marinated", shelf: 3 });
  inv.receive({ item: raw.id, loc: "stock", qty: 6 });
  inv.receive({ item: raw.id, loc: "kitchen", qty: 4 });
  inv.saveRecipe({ name: "Marinate", servings: 0, ingredients: [{ item: raw.id, qty: 5 }], makes: prod.id, yield: 5, loc: "kitchen" });
  const rec = store.data.recipes[0];
  assert.equal(inv.canMake(rec).batches, 2);
  assert.equal(inv.produce(rec.id, 2, "kitchen").ok, true);
  assert.equal(inv.qty(raw.id), 0);
  assert.equal(inv.qty(prod.id, "kitchen"), 10);
  assert.match(inv.produce(rec.id, 1, "kitchen").error, /Not enough/);
});

test("bulk add parses lines and skips duplicates", () => {
  const { inv } = mk();
  const r = inv.bulkAdd("Fresh milk, L, 5\nBeans, kg\nFresh milk", ["bar"], "Dairy");
  assert.equal(r.n, 2);
  assert.deepEqual(r.skipped, ["Fresh milk"]);
  assert.equal(inv.itemByName("beans").min, 0);
});

test("seed builds one catalog from the old lists and merges shared items", () => {
  const s = buildSeed();
  const sriracha = s.items.filter((i) => i.name === "Sriracha");
  assert.equal(sriracha.length, 1);
  assert.deepEqual(sriracha[0].locs, ["stock", "kitchen"]);
  assert.ok(s.items.length > 200);
});

test("bulk add: unknown unit is flagged for checking, items do not share one places list", () => {
  const { inv } = mk();
  inv.bulkAdd("Milk, liter, 2\nBeans, kg, 3", ["bar", "kitchen"], "Dairy");
  assert.equal(inv.itemByName("milk").unit, "pc");
  assert.equal(inv.itemByName("milk").chk, true);
  assert.equal(inv.itemByName("beans").chk, false);
  assert.notEqual(inv.itemByName("milk").locs, inv.itemByName("beans").locs);
});

test("recipe with the same ingredient twice adds the amounts, so stock is checked and deducted right", () => {
  const { store, inv, add } = mk();
  const raw = add({ name: "Flour" });
  inv.receive({ item: raw.id, loc: "stock", qty: 4 });
  inv.saveRecipe({ name: "Dough", ingredients: [{ item: raw.id, qty: 3 }, { item: raw.id, qty: 3 }], loc: "kitchen" });
  const rec = store.data.recipes[0];
  assert.equal(rec.ingredients.length, 1);
  assert.equal(rec.ingredients[0].qty, 6);
  assert.match(inv.produce(rec.id, 1, "kitchen").error, /Not enough/);
  assert.equal(inv.qty(raw.id), 4);
});

test("store.destroy works outside a browser", () => {
  const { store } = mk();
  assert.doesNotThrow(() => store.destroy());
});

test("categories can be added and removed; items move to General", () => {
  const { inv, add } = mk();
  const it = add({ cat: "Dairy" });
  inv.addCategory("Frozen");
  assert.ok(inv.categories().includes("Frozen"));
  inv.removeCategory("Dairy");
  assert.equal(inv.item(it.id).cat, "General");
  assert.ok(!inv.categories().includes("Dairy"));
});

test("custom units can be added, used and removed only when unused", () => {
  const { inv, add } = mk();
  inv.addUnit("sack");
  assert.ok(inv.units().includes("sack"));
  const it = add({ unit: "sack" });
  assert.ok(inv.removeUnit("sack").error);
  inv.deleteItem(it.id);
  assert.equal(inv.removeUnit("sack").ok, true);
});
