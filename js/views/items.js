import { esc } from "../lib/dom.js";
import { locName } from "../config.js";
import { sortBar, arrange, onSortChange } from "./common.js";

export function createItemsView(ctx) {
  const { inv, state, els, forms } = ctx;

  function paintList() {
    const q = state.q.trim().toLowerCase();
    let html = "", cat = null;
    for (const it of arrange(inv, state)) {
      if (q && !it.name.toLowerCase().includes(q) && !it.cat.toLowerCase().includes(q)) continue;
      if (state.f === "chk" && !it.chk) continue;
      if (state.f === "nomin" && it.min) continue;
      if (state.sort === "cat" && it.cat !== cat) html += `<h3 class="inv-sec__t">${esc((cat = it.cat))}</h3>`;
      html += `<article class="inv-row inv-row--item ${it.chk ? "is-low" : ""}" data-id="${esc(it.id)}"><div><h4 class="inv-row__name">${esc(it.name)}</h4>
        <p class="inv-sub">${esc(it.unit)}${it.pack ? `, ${esc(it.pack.name)} of ${it.pack.qty}` : ""}. Kept at ${esc(it.locs.map(locName).join(", "))}. ${it.min ? `Alert at ${it.min}.` : "No alert level."}${it.shelf ? ` Shelf life ${it.shelf} days.` : ""}</p></div>
        <button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="edit">${it.chk ? "Check" : "Edit"}</button></article>`;
    }
    els.body.innerHTML = html || `<p class="inv-empty">${state.f === "chk" ? "Every unit has been checked." : inv.items().length ? "No items match." : "No items yet. Tap Add category, then New item."}</p>`;
  }
  function mount() {
    els.bar.innerHTML = "";
    const filters = [["all", "All"], ["chk", "Check unit"], ["nomin", "No alert level"]];
    els.controls.innerHTML = `<input class="inv-input" id="inv-q" type="search" placeholder="Search items" value="${esc(state.q)}" aria-label="Search items">
      ${sortBar(inv, state)}
      <div class="inv-seg" role="group" aria-label="Show">${filters.map(([v, l]) => `<button type="button" data-filter="${v}" aria-pressed="${state.f === v}">${l}</button>`).join("")}</div>
      <div class="inv-actions inv-actions--tight"><button type="button" class="inv-btn inv-btn--sm" data-act="new">New item</button><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="bulk">Add many</button><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="cats">Add category</button></div>`;
    paintList();
  }
  function onClick(e) {
    const t = e.target.closest("[data-filter],[data-act]");
    if (!t) return;
    if (t.dataset.filter) {
      state.f = t.dataset.filter;
      els.controls.querySelectorAll("[data-filter]").forEach((b) => b.setAttribute("aria-pressed", b === t));
      return paintList();
    }
    if (t.dataset.act === "new") forms.itemForm(null);
    else if (t.dataset.act === "cats") forms.categories();
    else if (t.dataset.act === "bulk") forms.bulk();
    else if (t.dataset.act === "edit") forms.itemForm(t.closest(".inv-row").dataset.id);
  }
  const onInput = (e) => e.target.id === "inv-q" && ((state.q = e.target.value), paintList());
  return { mount, onClick, onInput, onChange: (e) => onSortChange(e, state, paintList) };
}
