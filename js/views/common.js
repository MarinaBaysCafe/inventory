import { fmtDM, relDays } from "../lib/dates.js";
import { esc } from "../lib/dom.js";

/** Category filter and sort order, shared by Stock and Items. */
export function sortBar(inv, state) {
  if (state.cat && !inv.categories().includes(state.cat)) state.cat = "";
  const opt = (v, l, sel) => `<option value="${esc(v)}" ${v === sel ? "selected" : ""}>${esc(l)}</option>`;
  return `<div class="inv-two"><select class="inv-sel" id="inv-cat" aria-label="Category">${opt("", "All categories", state.cat)}${inv.categories().map((c) => opt(c, c, state.cat)).join("")}</select>
    <select class="inv-sel" id="inv-sort" aria-label="Sort by">${[["cat", "Sort by category"], ["name", "Sort by name"], ["qty", "Lowest stock first"]].map(([v, l]) => opt(v, l, state.sort)).join("")}</select></div>`;
}
export function arrange(inv, state) {
  const list = inv.items().filter((it) => !state.cat || it.cat === state.cat);
  if (state.sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
  if (state.sort === "qty") list.sort((a, b) => inv.qty(a.id, state.tab === "stock" ? state.loc : "") - inv.qty(b.id, state.tab === "stock" ? state.loc : ""));
  return list;
}
export function onSortChange(e, state, paint) {
  if (e.target.id !== "inv-cat" && e.target.id !== "inv-sort") return;
  state[e.target.id === "inv-cat" ? "cat" : "sort"] = e.target.value;
  paint();
}

export const pills = (st) =>
  (st.level === "out" ? `<span class="inv-pill inv-pill--bad">Out</span>` : st.level === "low" ? `<span class="inv-pill inv-pill--warn">Low</span>` : "") +
  (st.expiry === "expired" ? `<span class="inv-pill inv-pill--bad">Expired</span>` : st.expiry === "soon" ? `<span class="inv-pill inv-pill--warn">Expires soon</span>` : "");

export const expText = (exp, days) => `${fmtDM(exp)}, ${relDays(days)}`;
