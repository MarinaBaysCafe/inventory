// Run with: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../js/core/store.js";
import { createLedger } from "../js/core/ledger.js";
import { createActions } from "../js/core/actions.js";

const SEED = { bar: "# A\nFresh milk\nBeans", kitchen: "# K\nSriracha", stock: "# S\nBeans\nSriracha" };
const mk = () => {
  const store = createStore({ key: "t", seed: SEED, saveDelay: 0 });
  const ledger = createLedger(store);
  return { store, ledger, a: createActions(store, ledger, SEED) };
};

test("opening count carries into the next day as a locked OI", () => {
  const { a, ledger } = mk();
  a.saveOpening("bar", "2026-11-25", { "Fresh milk": "5" });
  const s = ledger.snapshot("2026-11-26", "bar", "Fresh milk");
  assert.equal(s.oi, 5);
  assert.equal(s.carried, true);
  assert.equal(a.setField("2026-11-26", "bar", "Fresh milk", "o", "99"), false); // locked
  assert.equal(ledger.snapshot("2026-11-26", "bar", "Fresh milk").oi, 5);
});

test("CI = OI + IN - OUT and chains day to day", () => {
  const { a, ledger } = mk();
  a.saveOpening("bar", "2026-11-25", { "Fresh milk": "5" });
  a.setField("2026-11-26", "bar", "Fresh milk", "i", "3");
  a.setField("2026-11-26", "bar", "Fresh milk", "u", "2");
  assert.equal(ledger.snapshot("2026-11-26", "bar", "Fresh milk").ci, 6);
  assert.equal(ledger.snapshot("2026-11-27", "bar", "Fresh milk").oi, 6);
});

test("OI zero means OS", () => {
  const { a, ledger } = mk();
  a.saveOpening("bar", "2026-11-25", { "Fresh milk": "os" });
  const s = ledger.snapshot("2026-11-26", "bar", "Fresh milk");
  assert.equal(s.oi, 0);
  assert.equal(s.os, true);
});

test("CI of 0 is OS, negative is flagged", () => {
  const { a, ledger } = mk();
  a.saveOpening("bar", "2026-11-25", { "Fresh milk": "2" });
  a.setField("2026-11-26", "bar", "Fresh milk", "u", "2");
  assert.equal(ledger.snapshot("2026-11-26", "bar", "Fresh milk").os, true);
  a.setField("2026-11-26", "bar", "Fresh milk", "u", "3");
  assert.equal(ledger.snapshot("2026-11-26", "bar", "Fresh milk").bad, true);
});

test("OI is typed by hand only when there is no earlier CI", () => {
  const { a, ledger } = mk();
  assert.equal(a.setField("2026-11-26", "bar", "Beans", "o", "4"), true);
  assert.equal(ledger.snapshot("2026-11-26", "bar", "Beans").oi, 4);
});

test("bad opening values are rejected without saving anything", () => {
  const { a, ledger } = mk();
  const r = a.saveOpening("bar", "2026-11-25", { "Fresh milk": "5", Beans: "abc" });
  assert.deepEqual(r.invalid, ["Beans"]);
  assert.equal(ledger.snapshot("2026-11-26", "bar", "Fresh milk").oi, null);
});

test("IN on bar is taken from stockroom OUT, delivery undoes it", () => {
  const { a, ledger } = mk();
  a.setField("2026-11-26", "bar", "Beans", "i", "2");
  assert.equal(ledger.row("2026-11-26", "stock", "Beans").u, "2");
  a.toggleDelivery("2026-11-26", "bar", "Beans");
  assert.equal(ledger.row("2026-11-26", "stock", "Beans").u, "");
});

test("blank OUT means CI = TOTAL, and entering OUT lowers it", () => {
  const { a, ledger } = mk();
  a.saveOpening("bar", "2026-11-25", { "Fresh milk": "5" });
  let s = ledger.snapshot("2026-11-26", "bar", "Fresh milk");
  assert.equal(s.ci, 5);
  assert.equal(s.counted, false);
  a.setField("2026-11-26", "bar", "Fresh milk", "i", "3");
  assert.equal(ledger.snapshot("2026-11-26", "bar", "Fresh milk").ci, 8);
  a.setField("2026-11-26", "bar", "Fresh milk", "u", "2");
  s = ledger.snapshot("2026-11-26", "bar", "Fresh milk");
  assert.equal(s.ci, 6);
  assert.equal(s.counted, true);
});

test("IN with no OUT still carries to the next day", () => {
  const { a, ledger } = mk();
  a.saveOpening("bar", "2026-11-25", { "Fresh milk": "5" });
  a.setField("2026-11-26", "bar", "Fresh milk", "i", "3");
  assert.equal(ledger.snapshot("2026-11-27", "bar", "Fresh milk").oi, 8);
});

test("CI stays unknown only when there is no OI, IN or OUT at all", () => {
  const { ledger } = mk();
  assert.equal(ledger.snapshot("2026-11-26", "bar", "Beans").ci, null);
});
