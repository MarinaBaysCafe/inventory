import { esc } from "../lib/dom.js";
import { locName } from "../config.js";
import { fmtQty, orderText } from "../core/inv.js";
import { buildSeed } from "../data/catalog.js";
import { expText } from "./common.js";

export function createHomeView(ctx) {
  const { inv, store, els, forms } = ctx;

  function mount() {
    els.bar.innerHTML = "";
    els.controls.innerHTML = "";
    const o = inv.overview();
    const kpi = (n, label, f, bad) => `<button type="button" class="inv-kpi ${bad && n ? "inv-kpi--bad" : ""}" data-go="stock" data-f="${f}"><b>${n}</b><span>${label}</span></button>`;
    const low = inv.lowList().slice(0, 6);
    const exp = inv.expiryList().slice(0, 6);
    const nudges = [
      o.chk && `<div class="inv-note"><span>${o.chk} items still have a guessed unit.</span><button type="button" class="inv-link" data-go="items" data-f="chk">Check them</button></div>`,
      o.nomin > 0 && o.total && `<div class="inv-note"><span>${o.nomin} items have no low-stock level, so they never raise an alert.</span><button type="button" class="inv-link" data-go="items" data-f="nomin">Set levels</button></div>`,
    ].filter(Boolean).join("");
    if (!o.total) {
      els.body.innerHTML = `<section class="inv-card"><h2>Add your first items</h2><p class="inv-help">Start with your paper form lists, or type your own.</p><div class="inv-actions"><button type="button" class="inv-btn" data-act="paper">Load my paper lists</button><button type="button" class="inv-btn inv-btn--ghost" data-act="new">Add one item</button><button type="button" class="inv-btn inv-btn--ghost" data-act="bulk">Add many</button></div></section>`;
      return;
    }
    els.body.innerHTML = `
      <div class="inv-kpis">${kpi(o.out.length, "Out of stock", "low", true)}${kpi(o.low.length, "Running low", "low", true)}${kpi(o.soon.length, "Expiring soon", "exp", true)}${kpi(o.expired.length, "Expired", "exp", true)}</div>
      <div class="inv-actions inv-actions--top"><button type="button" class="inv-btn" data-act="delivery">Receive delivery</button><button type="button" class="inv-btn inv-btn--ghost" data-go="rep">Shopping list</button></div>
      <div class="inv-stack">${nudges}</div>
      <section class="inv-card"><h2>Running low</h2>${low.length ? low.map((x) => `<div class="inv-li"><span>${esc(x.it.name)}</span><span class="inv-li__r">${x.st.level === "out" ? "Out" : esc(fmtQty(x.it, x.st.total))}<small>order ${esc(orderText(x.it, x.need))}</small></span></div>`).join("") : `<p class="inv-help">Nothing is below its alert level.</p>`}</section>
      <section class="inv-card"><h2>Expiry watch</h2>${exp.length ? exp.map((x) => `<div class="inv-li"><span>${esc(x.it.name)}<small class="inv-sub">${esc(locName(x.b.loc))}, ${esc(fmtQty(x.it, x.b.qty, false))}</small></span><span class="inv-li__r ${x.days < 0 ? "is-bad" : ""}">${esc(expText(x.b.exp, x.days))}</span></div>`).join("") : `<p class="inv-help">Nothing expires in the next few days.</p>`}</section>`;
  }

  function onClick(e) {
    const a = e.target.closest("[data-act]")?.dataset.act;
    if (a === "delivery") forms.delivery();
    else if (a === "new") forms.itemForm(null);
    else if (a === "bulk") forms.bulk();
    else if (a === "paper") {
      store.data.items = buildSeed().items.map((i) => ({ ...i, chk: false }));
      store.touch();
      mount();
      ctx.toast("Paper lists loaded. Check units under Items.");
    }
  }
  return { mount, onClick };
}
