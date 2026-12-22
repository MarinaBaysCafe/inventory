/** Bottom-sheet dialog plus small form helpers. */
import { esc } from "../lib/dom.js";
import { LOCS, locName } from "../config.js";
import { cleanQty, parseQty, rnd } from "../lib/num.js";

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
  // Enter jumps to the next amount box instead of saving a half-filled list.
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.type === "search") {
      e.preventDefault();
      return [...dlg.querySelectorAll(".inv-in")].find((x) => x.offsetParent)?.focus();
    }
    if (e.key !== "Enter" || !e.target.classList.contains("inv-in")) return;
    e.preventDefault();
    const all = [...dlg.querySelectorAll(".inv-in")].filter((x) => x.offsetParent);
    all[all.indexOf(e.target) + 1]?.focus();
  });
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg || e.target.closest("[data-close]")) return close();
    const step = e.target.closest("[data-step]");
    if (step) {
      const el = step.parentElement.querySelector("input");
      el.value = Math.max(0, rnd((parseQty(el.value) || 0) + Number(step.dataset.step)));
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
    const a = e.target.closest("[data-sact]");
    if (a) cfg?.onAct?.(a.dataset.sact, a, form());
  });
  dlg.addEventListener("input", (e) => {
    const el = e.target;
    // Number boxes accept digits and one decimal point only.
    if (el.inputMode === "decimal" || el.getAttribute("inputmode") === "decimal") {
      const [whole, ...rest] = cleanQty(el.value).split(".");
      el.value = rest.length ? `${whole}.${rest.join("")}` : whole;
    }
    cfg?.onInput?.(el, form());
  });
  dlg.addEventListener("focusin", (e) => e.target.getAttribute("inputmode") === "decimal" && e.target.select());
  dlg.addEventListener("change", (e) => cfg?.onChange?.(e.target, form()));
  return { open, close, destroy: () => dlg.remove() };
}

export const lbl = (text, inner, cls = "") => `<div class="inv-lbl ${cls}" role="group" aria-label="${esc(text)}"><span>${esc(text)}</span>${inner}</div>`;

/** Big tap targets instead of dropdowns. opts = [[value, label]] */
export const choices = (name, opts, sel) =>
  `<span class="inv-checks">${opts.map(([v, l]) => `<label class="inv-check"><input type="radio" name="${name}" value="${esc(v)}" ${v === sel ? "checked" : ""}><span>${esc(l)}</span></label>`).join("")}</span>`;
export const locSelect = (name, ids, sel, extra) =>
  choices(name, ids.map((id) => [id, locName(id) + (extra ? ` (${extra(id)})` : "")]), ids.includes(sel) ? sel : ids[0]);

/** Number box + unit picker (item unit, or its pack). Read back with readQty. */
export const qtyField = (it, name = "qty", val = "") =>
  `<span class="inv-step"><button type="button" data-step="-1" aria-label="Less">−</button><input class="inv-input" name="${name}" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(val)}" aria-label="Amount" data-focus><button type="button" data-step="1" aria-label="More">+</button></span>
  ${it.pack ? choices(name + "_u", [["1", it.unit], [String(it.pack.qty), `${it.pack.name} of ${it.pack.qty}`]], "1") : `<small>in ${esc(it.unit)}</small>`}`;

/** NaN for blank or junk, so a typo is rejected instead of being saved as 0. */
export const readQty = (fd, name = "qty") => rnd((parseQty(fd.get(name)) ?? NaN) * Number(fd.get(name + "_u") || 1));

export const allLocIds = () => LOCS.map((l) => l.id);
