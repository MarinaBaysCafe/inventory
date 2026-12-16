/**
 * Entry point for embedding:
 *   import { mountInventoryApp } from "./inventory/js/app.js";
 *   const app = mountInventoryApp(document.getElementById("inventory"), { storageKey: "myapp_inventory" });
 * Options: store, storageKey, logoSrc, initialTab. Everything is scoped to `root` (inv- classes, --inv-* vars).
 */
import { STORAGE_KEY, TABS } from "./config.js";
import { buildSeed } from "./data/catalog.js";
import { createStore } from "./core/store.js";
import { createInv } from "./core/inv.js";
import { icon, esc } from "./lib/dom.js";
import { createSheet } from "./ui/sheet.js";
import { createForms } from "./ui/forms.js";
import { createHomeView } from "./views/home.js";
import { createStockView } from "./views/stock.js";
import { createMakeView } from "./views/make.js";
import { createItemsView } from "./views/items.js";
import { createReportsView } from "./views/reports.js";

const SUBTITLE = { home: "Today", stock: "Stock by place", make: "Recipes and production", items: "Item catalog", rep: "Reports" };

export function mountInventoryApp(root, options = {}) {
  const store = options.store || createStore({ key: options.storageKey || STORAGE_KEY, seed: buildSeed });
  const inv = createInv(store);
  const logo = options.logoSrc || new URL("../assets/logo-64.png", import.meta.url).href;

  root.classList.add("inv-app");
  root.innerHTML = `
    <header class="inv-top"><div class="inv-top__in">
      <div class="inv-brand"><img class="inv-logo" src="${esc(logo)}" alt="" width="36" height="36">
        <div><div class="inv-brand__t">Inventory</div><div class="inv-brand__s" data-slot="sub"></div></div></div>
      <div data-slot="bar"></div>
    </div></header>
    <main class="inv-main"><div class="inv-controls" data-slot="controls"></div><div data-slot="body"></div></main>
    <nav class="inv-nav" aria-label="Sections">${TABS.map((t) => `<button type="button" data-tab="${t.id}">${icon(t.icon)}<span>${t.label}</span></button>`).join("")}</nav>
    <div class="inv-toast" role="status" aria-live="polite" data-slot="toast"></div>`;

  const slot = (n) => root.querySelector(`[data-slot="${n}"]`);
  const els = { bar: slot("bar"), controls: slot("controls"), body: slot("body"), sub: slot("sub"), toast: slot("toast") };
  const state = { tab: options.initialTab || "home", q: "", f: "all", loc: "", cat: "", sort: "cat" };
  if (!TABS.some((t) => t.id === state.tab)) state.tab = "home";

  let toastTimer;
  const sheet = createSheet(root);
  const ctx = {
    store, inv, state, els, sheet,
    refresh: () => render(),
    toast(msg) {
      els.toast.textContent = msg;
      els.toast.classList.add("is-on");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => els.toast.classList.remove("is-on"), 3500);
    },
    applyTheme() {
      const t = store.data.settings.theme;
      if (t === "light" || t === "dark") root.dataset.invTheme = t;
      else delete root.dataset.invTheme;
    },
  };
  ctx.forms = createForms(ctx);

  const views = { home: createHomeView(ctx), stock: createStockView(ctx), make: createMakeView(ctx), items: createItemsView(ctx), rep: createReportsView(ctx) };
  const view = () => views[state.tab];

  function render() {
    root.querySelectorAll("[data-tab]").forEach((b) => (b.dataset.tab === state.tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
    els.sub.textContent = SUBTITLE[state.tab] || "";
    view().mount();
  }
  function go(tab, patch = {}) {
    if (!views[tab]) return;
    state.tab = tab;
    state.q = "";
    state.cat = "";
    state.f = patch.f || "all";
    render();
    window.scrollTo?.(0, 0);
  }

  const onClick = (e) => {
    const tab = e.target.closest("[data-tab]");
    if (tab) return go(tab.dataset.tab);
    const g = e.target.closest("[data-go]");
    if (g) return go(g.dataset.go, { f: g.dataset.f });
    view().onClick?.(e);
  };
  const onChange = (e) => view().onChange?.(e);
  const onInput = (e) => view().onInput?.(e);
  root.addEventListener("click", onClick);
  root.addEventListener("change", onChange);
  root.addEventListener("input", onInput);

  ctx.applyTheme();
  render();

  return {
    store, inv, navigate: go,
    refresh() { if (!els.controls.contains(document.activeElement)) render(); },
    destroy() {
      root.removeEventListener("click", onClick);
      root.removeEventListener("change", onChange);
      root.removeEventListener("input", onInput);
      sheet.destroy();
      store.flush();
      root.innerHTML = "";
      root.classList.remove("inv-app");
    },
  };
}
