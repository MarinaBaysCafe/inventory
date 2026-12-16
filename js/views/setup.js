/** Setup: items, categories, units and settings in one place. */
import { esc, segmented } from "../lib/dom.js";
import { UNITS } from "../config.js";
import { createItemsView } from "./items.js";
import { createReportsView, settingsHtml } from "./reports.js";

const SUBS = [["items", "Items"], ["cats", "Categories"], ["units", "Units"], ["settings", "Settings"]].map(([value, label]) => ({ value, label }));

export function createSetupView(ctx) {
  const { inv, store, state, els } = ctx;
  const items = createItemsView(ctx), reports = createReportsView(ctx);

  function listHtml(kind) {
    const cats = kind === "cats";
    const rows = (cats ? inv.categories() : inv.units()).map((n) => {
      const used = inv.items().filter((i) => (cats ? i.cat : i.unit) === n).length;
      const removable = cats ? n !== "General" : !UNITS.includes(n) && !used;
      return `<div class="inv-li"><span>${esc(n)}<small class="inv-sub">${used} item${used === 1 ? "" : "s"}</small></span>${removable ? `<button type="button" class="inv-link inv-link--bad" data-remove="${esc(n)}">Remove</button>` : ""}</div>`;
    }).join("");
    const word = cats ? "category" : "unit";
    return `<section class="inv-card"><h2>${cats ? "Categories" : "Units"}</h2><p class="inv-help">${cats ? "Group your items. Removing a category moves its items to General." : "How items are counted. Add your own, such as sack or sleeve."}</p>
      <form class="inv-add"><input class="inv-input" name="n" placeholder="New ${word}" aria-label="New ${word}" autocomplete="off"><button type="submit" class="inv-btn">Add ${word}</button></form>${rows}</section>`;
  }

  function mount() {
    els.bar.innerHTML = "";
    const seg = segmented(SUBS, state.sub, "sub", "Setup sections");
    if (state.sub === "items") {
      items.mount();
      els.controls.insertAdjacentHTML("afterbegin", seg);
    } else {
      els.controls.innerHTML = seg;
      els.body.innerHTML = state.sub === "settings" ? settingsHtml(store.data.settings) : listHtml(state.sub);
    }
  }
  els.body.addEventListener("submit", (e) => {
    if (!e.target.classList.contains("inv-add")) return;
    e.preventDefault();
    const value = new FormData(e.target).get("n");
    const r = state.sub === "cats" ? inv.addCategory(value) : inv.addUnit(value);
    ctx.toast(r.error || "Added.");
    if (!r.error) mount();
  });
  function onClick(e) {
    const s = e.target.closest("[data-sub]");
    if (s) { state.sub = s.dataset.sub; state.q = ""; return mount(); }
    const rm = e.target.closest("[data-remove]");
    if (rm) {
      if (!confirm(`Remove "${rm.dataset.remove}"?`)) return;
      const r = state.sub === "cats" ? inv.removeCategory(rm.dataset.remove) : inv.removeUnit(rm.dataset.remove);
      ctx.toast(r.error || "Removed.");
      return mount();
    }
    return state.sub === "items" ? items.onClick(e) : reports.onClick(e);
  }
  return {
    mount, onClick,
    onInput: (e) => state.sub === "items" && items.onInput(e),
    onChange: (e) => (state.sub === "items" ? items.onChange(e) : reports.onChange(e)),
  };
}
