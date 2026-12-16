/** Bottom-sheet dialog plus small form helpers. */
import { esc } from "../lib/dom.js";
import { LOCS, locName } from "../config.js";
import { parseQty, rnd } from "../lib/num.js";

export const KEEP = Symbol("keep-open");

export function createSheet(root) {
  const dlg = document.createElement("dialog");
  dlg.className = "inv-sheet";
  root.appendChild(dlg);
  let cfg = null;
  const form = () => dlg.querySelector("form");

  function open(c) {
    cfg = c;
    dlg.innerHTML = `<form class="inv-sheet__f" novalidate>
      <header class="inv-sheet__h"><h2>${esc(c.title)}</h2><button type="button" class="inv-x" data-close aria-label="Close">&times;</button></header>
      <div class="inv-sheet__b">${c.body}<p class="inv-err" data-err hidden></p></div>
      <footer class="inv-sheet__ft">${c.onSubmit ? `<button type="submit" class="inv-btn">${esc(c.label || "Save")}</button>` : ""}<button type="button" class="inv-btn inv-btn--ghost" data-close>${c.onSubmit ? "Cancel" : "Close"}</button></footer></form>`;
    if (!dlg.open) dlg.showModal();
    dlg.querySelector("[data-focus]")?.focus();
  }
  function close() {
    cfg = null;
    if (dlg.open) dlg.close();
  }
  dlg.addEventListener("close", () => (cfg = null));
  dlg.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!cfg?.onSubmit) return;
    const r = cfg.onSubmit(new FormData(form()), form());
    if (typeof r === "string") {
      const p = dlg.querySelector("[data-err]");
      p.textContent = r;
      p.hidden = false;
    } else if (r !== KEEP) close();
  });
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg || e.target.closest("[data-close]")) return close();
    const a = e.target.closest("[data-sact]");
    if (a) cfg?.onAct?.(a.dataset.sact, a, form());
  });
  dlg.addEventListener("input", (e) => cfg?.onInput?.(e.target, form()));
  dlg.addEventListener("change", (e) => cfg?.onChange?.(e.target, form()));
  return { open, close, destroy: () => dlg.remove() };
}

export const lbl = (text, inner, cls = "") => `<label class="inv-lbl ${cls}"><span>${esc(text)}</span>${inner}</label>`;

export const locSelect = (name, ids, sel, extra) =>
  `<select class="inv-sel" name="${name}">${ids
    .map((id) => `<option value="${id}" ${id === sel ? "selected" : ""}>${esc(locName(id))}${extra ? ` (${esc(extra(id))})` : ""}</option>`)
    .join("")}</select>`;

/** Number box + unit picker (item unit, or its pack). Read back with readQty. */
export const qtyField = (it, name = "qty", val = "") =>
  `<div class="inv-qty"><input class="inv-input" name="${name}" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(val)}" data-focus>
  <select class="inv-sel" name="${name}_u" aria-label="Unit"><option value="1">${esc(it.unit)}</option>${it.pack ? `<option value="${it.pack.qty}">${esc(it.pack.name)} (${it.pack.qty} ${esc(it.unit)})</option>` : ""}</select></div>`;

/** NaN for blank or junk, so a typo is rejected instead of being saved as 0. */
export const readQty = (fd, name = "qty") => rnd((parseQty(fd.get(name)) ?? NaN) * Number(fd.get(name + "_u") || 1));

export const allLocIds = () => LOCS.map((l) => l.id);
