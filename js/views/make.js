import { esc } from "../lib/dom.js";
import { fmtQty } from "../core/inv.js";

export function createMakeView(ctx) {
  const { inv, store, els, forms } = ctx;

  function card(r) {
    const cm = inv.canMake(r);
    const rows = r.ingredients.map((g) => {
      const it = inv.item(g.item);
      if (!it) return "";
      const have = inv.qty(g.item);
      return `<li class="${have + 1e-9 < g.qty ? "is-short" : ""}"><span>${esc(it.name)}</span><b>${esc(fmtQty(it, g.qty, false))}</b><small>have ${esc(fmtQty(it, have, false))}</small></li>`;
    }).join("");
    const mk = r.makes && inv.item(r.makes);
    return `<article class="inv-card" data-id="${esc(r.id)}">
      <h2>${esc(r.name)}${r.sample ? ` <span class="inv-pill">sample</span>` : ""}</h2>
      <p class="inv-help">One batch${r.servings ? ` makes about ${r.servings} servings` : ""}${mk ? `, and produces ${esc(fmtQty(mk, r.yield, false))} of ${esc(mk.name)}` : ""}.</p>
      <ul class="inv-list">${rows}</ul>
      <p class="inv-can ${cm.batches ? "" : "is-bad"}">${cm.batches ? `Stock covers <b>${cm.batches}</b> batch${cm.batches === 1 ? "" : "es"}${r.servings ? ` (about ${cm.batches * r.servings} servings)` : ""}.` : "Not enough stock for a batch."}${cm.limit ? ` Runs out first: ${esc(cm.limit.name)}.` : ""}</p>
      <div class="inv-actions"><button type="button" class="inv-btn inv-btn--sm" data-act="produce">Make it</button><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="edit">Edit</button></div></article>`;
  }

  function mount() {
    els.bar.innerHTML = "";
    els.controls.innerHTML = `<div class="inv-actions inv-actions--tight"><button type="button" class="inv-btn inv-btn--sm" data-act="new">New recipe</button></div>`;
    const rs = store.data.recipes;
    els.body.innerHTML = rs.length ? rs.map(card).join("") : `<p class="inv-empty">No recipes yet. A recipe tells the system what a batch or dish uses and how many servings it makes, so you can see how far your stock goes.</p>`;
  }
  function onClick(e) {
    const t = e.target.closest("[data-act]");
    if (!t) return;
    const id = t.closest("[data-id]")?.dataset.id;
    if (t.dataset.act === "new") forms.recipeForm(null);
    else if (t.dataset.act === "edit") forms.recipeForm(id);
    else if (t.dataset.act === "produce") forms.produce(id);
  }
  return { mount, onClick };
}
