import { esc } from "../lib/dom.js";
import { LOCS, locName } from "../config.js";
import { fmtQty } from "../core/inv.js";
import { fmtDM } from "../lib/dates.js";
import { pills, expText, sortBar, arrange, onSortChange } from "./common.js";

export function createStockView(ctx) {
  const { inv, state, els, forms } = ctx;

  function rowHtml(it, st) {
    const loc = state.loc;
    const shown = loc ? st.locs[loc] : st.total;
    const cls = ["inv-row", "inv-it", (st.level === "out" || st.expiry === "expired") && "is-os", (st.level === "low" || st.expiry === "soon") && "is-low"].filter(Boolean).join(" ");
    const where = !loc && st.total > 0
      ? LOCS.filter((l) => st.locs[l.id] > 0).map((l) => `<span class="inv-loc">${l.name} <b>${esc(fmtQty(it, st.locs[l.id], false))}</b></span>`).join("")
      : `<span class="inv-loc">Kept at ${esc(it.locs.map(locName).join(", "))}</span>`;
    return `<article class="${cls}" data-id="${esc(it.id)}">
      <div class="inv-row__head"><h4 class="inv-row__name">${esc(it.name)}</h4><span class="inv-pills">${pills(st)}</span></div>
      <div class="inv-it__main"><strong>${shown > 0 ? esc(fmtQty(it, shown)) : "0 " + esc(it.unit)}</strong>${it.serv > 0 && shown > 0 ? `<span>about ${Math.round(shown * it.serv)} servings</span>` : ""}</div>
      <div class="inv-it__meta">${where}${it.min > 0 ? `<span class="inv-loc">Alert at ${esc(fmtQty(it, it.min, false))}</span>` : ""}${st.exp ? `<span class="inv-loc ${st.expiry === "expired" ? "is-bad" : ""}">Expires ${esc(expText(st.exp, st.days))}</span>` : ""}</div>
      ${inv.batches(it.id, loc).filter((b) => b.exp).map((b) => `<div class="inv-it__meta">${esc(locName(b.loc))}: ${esc(fmtQty(it, b.qty, false))}, in ${esc(fmtDM(b.recv))}, expires ${esc(fmtDM(b.exp))}</div>`).join("")}
      <div class="inv-it__btns"><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="recv">In</button><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="move">Move</button><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="use">Out</button><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="count">Count</button></div>
    </article>`;
  }

  function paintList() {
    const q = state.q.trim().toLowerCase();
    let html = "", cat = null, n = 0;
    for (const it of arrange(inv, state)) {
      if (q && !it.name.toLowerCase().includes(q) && !it.cat.toLowerCase().includes(q)) continue;
      if (state.loc && !it.locs.includes(state.loc) && inv.qty(it.id, state.loc) <= 0) continue;
      const st = inv.status(it);
      if (state.f === "have" && st.total <= 0) continue;
      if (state.f === "low" && st.level !== "out" && st.level !== "low") continue;
      if (state.f === "exp" && st.expiry !== "expired" && st.expiry !== "soon") continue;
      if (state.sort === "cat" && it.cat !== cat) html += `<h3 class="inv-sec__t">${esc((cat = it.cat))}</h3>`;
      html += rowHtml(it, st);
      n++;
    }
    els.body.innerHTML = html || `<p class="inv-empty">${state.f === "low" ? "Nothing is low. Nice." : state.f === "exp" ? "Nothing is expiring." : inv.items().length ? "No items match." : "No items yet. Add your first one with New item."}</p>`;
  }

  function mount() {
    els.bar.innerHTML = "";
    const chips = [{ id: "", name: "All places" }, ...LOCS].map((l) => `<button type="button" class="inv-chip" data-loc="${l.id}" aria-pressed="${state.loc === l.id}">${l.name}</button>`).join("");
    const filters = [["all", "All"], ["have", "In stock"], ["low", "Low"], ["exp", "Expiring"]];
    els.controls.innerHTML = `<input class="inv-input" id="inv-q" type="search" placeholder="Search items" value="${esc(state.q)}" aria-label="Search items">
      <details class="inv-more" ${state.cat || state.sort !== "cat" ? "open" : ""}><summary>Filter and sort</summary>${sortBar(inv, state)}</details>
      <div class="inv-chips">${chips}</div>
      <div class="inv-seg" role="group" aria-label="Show">${filters.map(([v, l]) => `<button type="button" data-filter="${v}" aria-pressed="${state.f === v}">${l}</button>`).join("")}</div>
      <div class="inv-actions inv-actions--tight"><button type="button" class="inv-btn inv-btn--sm" data-act="daily">Daily in and out</button><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="delivery">Receive delivery</button><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="made">Record yield</button>${state.loc ? `<button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="take">Count ${esc(locName(state.loc))}</button>` : ""}<button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="new">New item</button></div>`;
    paintList();
  }

  function onClick(e) {
    const t = e.target.closest("[data-loc],[data-filter],[data-act]");
    if (!t) return;
    if (t.dataset.loc !== undefined) { state.loc = t.dataset.loc; return mount(); }
    if (t.dataset.filter) {
      state.f = t.dataset.filter;
      els.controls.querySelectorAll("[data-filter]").forEach((b) => b.setAttribute("aria-pressed", b === t));
      return paintList();
    }
    const id = t.closest(".inv-row")?.dataset.id;
    const a = t.dataset.act;
    if (a === "daily") forms.daily(state.loc);
    else if (a === "made") forms.made();
    else if (a === "delivery") forms.delivery();
    else if (a === "take") forms.take(state.loc);
    else if (a === "new") forms.itemForm(null);
    else if (id && forms[{ recv: "receive", move: "move", use: "use", count: "count" }[a]]) forms[{ recv: "receive", move: "move", use: "use", count: "count" }[a]](id);
  }
  const onInput = (e) => e.target.id === "inv-q" && ((state.q = e.target.value), paintList());
  return { mount, onClick, onInput, onChange: (e) => onSortChange(e, state, paintList) };
}
