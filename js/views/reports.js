import { readSheets } from "../export/pdf-import.js";
import { LOCS as PLACES } from "../config.js";
/** Shopping list, expiry report, activity, CSV export, settings and backup. */
import { esc, segmented } from "../lib/dom.js";
import { LOCS, locName } from "../config.js";
import { fmtQty, orderText } from "../core/inv.js";
import { fmtDM, fmtShort, todayKey } from "../lib/dates.js";
import { downloadBlob } from "../export/download.js";
import { makePdf } from "../export/pdf.js";
import { makeSheet } from "../export/sheet-pdf.js";
import { expText } from "./common.js";

// BOM so Excel reads UTF-8; a leading quote stops text cells from running as formulas.
const cell = (c) => String(c ?? "").replace(/^[=+\-@]/, "'$&").replace(/"/g, '""');
const csv = (rows) => "\ufeff" + rows.map((r) => r.map((c) => `"${cell(c)}"`).join(",")).join("\n");
const LABEL = { in: "Received", move: "Moved", used: "Used", waste: "Wasted", expired: "Expired", count: "Counted" };

export const settingsHtml = (s) => `
      <section class="inv-card"><h2>Settings and backup</h2>
        <p class="inv-help">Theme</p>${segmented([{ value: "auto", label: "Auto" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }], s.theme, "theme-set", "Theme")}
        <label class="inv-lbl inv-lbl--top"><span>Warn about expiry this many days ahead</span><select class="inv-sel" id="inv-warn">${[1, 2, 3, 5, 7, 14].map((n) => `<option ${n === Number(s.warnDays) ? "selected" : ""}>${n}</option>`).join("")}</select></label>
        <p class="inv-help inv-help--top">Without sign-in, data stays on this device. Save a backup now and then.</p>
        <div class="inv-actions"><button type="button" class="inv-btn" data-act="paper">Add items from paper forms</button><label class="inv-btn inv-btn--ghost">Import PDF sheets<input type="file" id="inv-pdf" accept=".pdf,application/pdf" hidden></label><button type="button" class="inv-btn inv-btn--ghost" data-act="backup">Save backup</button><label class="inv-btn inv-btn--ghost">Restore backup<input type="file" id="inv-restore" accept=".json,application/json" hidden></label><button type="button" class="inv-link inv-link--bad" data-act="erase">Erase everything</button></div></section>`;

export function createReportsView(ctx) {
  const { inv, store, els } = ctx;

  function groups() {
    const g = {};
    for (const x of inv.lowList()) (g[x.it.supplier || "No supplier set"] ||= []).push(x);
    return g;
  }
  function shoppingText() {
    const g = groups();
    const body = Object.entries(g).map(([s, xs]) => `${s}\n${xs.map((x) => `- ${x.it.name}: ${orderText(x.it, x.need)} (have ${x.st.total} ${x.it.unit}${x.it.min ? `, alert at ${x.it.min}` : ""})`).join("\n")}`).join("\n\n");
    return `Shopping list ${fmtShort(todayKey())}\n\n${body || "Nothing to buy."}`;
  }
  function stockCsv() {
    const head = ["Item", "Category", "Unit", "Total", ...LOCS.map((l) => l.name), "Alert at", "Restock to", "Supplier", "Next expiry"];
    return csv([head, ...inv.items().map((it) => { const s = inv.status(it); return [it.name, it.cat, it.unit, s.total, ...LOCS.map((l) => s.locs[l.id]), it.min || "", it.max || "", it.supplier, s.exp]; })]);
  }
  function actLine(m) {
    const where = m.type === "move" ? `${locName(m.from)} to ${locName(m.to)}` : locName(m.loc);
    const q = m.type === "count" ? `${m.qty > 0 ? "+" : ""}${m.qty}` : m.qty;
    return `<div class="inv-li"><span>${m.note === "Yield" ? "Made" : LABEL[m.type] || m.type} ${esc(q)} ${esc(m.it.unit)} ${esc(m.it.name)}<small class="inv-sub">${esc(where)}${m.note ? ", " + esc(m.note) : ""}</small></span><span class="inv-li__r"><small>${esc(fmtDM(m.day))}</small></span></div>`;
  }

  /** Plain, printer-friendly page: shopping list, expiry, stock on hand per place. */
  function printHtml() {
    const g = groups(), exp = inv.expiryList();
    const shop = Object.entries(g).map(([sup, xs]) => `<h3>${esc(sup)}</h3><table><thead><tr><th>Item</th><th>Have</th><th>Order</th></tr></thead><tbody>${xs.map((x) => `<tr><td>${esc(x.it.name)}</td><td>${esc(fmtQty(x.it, x.st.total, false))}</td><td>${esc(orderText(x.it, x.need))}</td></tr>`).join("")}</tbody></table>`).join("");
    const expi = exp.length
      ? `<table><thead><tr><th>Item</th><th>Place</th><th>Amount</th><th>Expires</th></tr></thead><tbody>${exp.map((x) => `<tr><td>${esc(x.it.name)}</td><td>${esc(locName(x.b.loc))}</td><td>${esc(fmtQty(x.it, x.b.qty, false))}</td><td>${esc(expText(x.b.exp, x.days))}</td></tr>`).join("")}</tbody></table>`
      : `<p>Nothing is close to expiry.</p>`;
    let cat = null;
    const rows = inv.items().map((it) => ({ it, st: inv.status(it) })).filter((x) => x.st.total > 0).map(({ it, st }) => {
      const head = it.cat !== cat ? `<tr class="cat"><td colspan="${LOCS.length + 2}">${esc((cat = it.cat))}</td></tr>` : "";
      return `${head}<tr><td>${esc(it.name)}</td><td>${esc(it.unit)}</td>${LOCS.map((l) => `<td class="n">${st.locs[l.id] || ""}</td>`).join("")}</tr>`;
    }).join("");
    const stock = rows
      ? `<table><thead><tr><th>Item</th><th>Unit</th>${LOCS.map((l) => `<th class="n">${esc(l.name)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>`
      : `<p>No stock on hand.</p>`;
    return `<h1>Inventory report</h1><p>${esc(fmtShort(todayKey()))}</p>
      <h2>Shopping list</h2>${shop || "<p>Nothing to buy.</p>"}
      <h2>Expired and expiring</h2>${expi}
      <h2>Stock on hand</h2>${stock}`;
  }
  function printReport() {
    const root = els.body.closest(".inv-app");
    root.querySelectorAll(".inv-printarea").forEach((n) => n.remove());
    const area = document.createElement("div");
    area.className = "inv-printarea";
    area.innerHTML = printHtml();
    root.appendChild(area);
    const clean = () => { area.remove(); window.removeEventListener("afterprint", clean); };
    window.addEventListener("afterprint", clean);
    window.print();
  }

  function mount() {
    els.bar.innerHTML = "";
    els.controls.innerHTML = "";
    const g = groups(), exp = inv.expiryList(), act = inv.activity(25);
    const shop = Object.entries(g).map(([sup, xs]) => `<h3 class="inv-sec__t">${esc(sup)}</h3>${xs.map((x) => `<div class="inv-li"><span>${esc(x.it.name)}<small class="inv-sub">have ${esc(fmtQty(x.it, x.st.total, false))}${x.it.min ? `, alert at ${x.it.min}` : ""}</small></span><span class="inv-li__r">${esc(orderText(x.it, x.need))}</span></div>`).join("")}`).join("");
    els.body.innerHTML = `
      <section class="inv-card"><h2>Count sheets</h2><p class="inv-help">One page per place, like your paper forms.</p><div class="inv-actions"><button type="button" class="inv-btn inv-btn--sm" data-act="sheet" data-place="all">Print all places (blank)</button></div>${LOCS.map((l) => `<div class="inv-li"><span>${l.name}</span><span><button type="button" class="inv-btn inv-btn--sm" data-act="sheet" data-place="${l.id}">Blank</button> <button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="sheet" data-place="${l.id}" data-filled="1">Today's numbers</button></span></div>`).join("")}</section>
      <section class="inv-card"><h2>Shopping list</h2>${shop || `<p class="inv-help">Nothing is below its alert level. Items only appear here once they have a low-stock level.</p>`}
        <div class="inv-actions"><button type="button" class="inv-btn inv-btn--sm" data-act="copy">Copy list</button><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="shop-csv">Download CSV</button></div></section>
      <section class="inv-card"><h2>Expired and expiring</h2>${exp.length ? exp.map((x) => `<div class="inv-li"><span>${esc(x.it.name)}<small class="inv-sub">${esc(locName(x.b.loc))}, ${esc(fmtQty(x.it, x.b.qty, false))}</small></span><span class="inv-li__r ${x.days < 0 ? "is-bad" : ""}">${esc(expText(x.b.exp, x.days))}</span></div>`).join("") : `<p class="inv-help">Nothing is close to expiry. Dates are added when you receive stock.</p>`}
        ${exp.some((x) => x.days < 0) ? `<div class="inv-actions"><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="discard">Throw out all expired</button></div>` : ""}</section>
      <section class="inv-card"><h2>Deliveries</h2>${inv.deliveries().map((m) => `<div class="inv-li"><span>${esc(m.it.name)}<small class="inv-sub">${esc(m.qty)} ${esc(m.it.unit)} to ${esc(locName(m.loc))}</small></span><span class="inv-li__r">${esc(fmtDM(m.day))}<small>${m.exp ? "expires " + esc(fmtDM(m.exp)) : "no expiry"}</small></span></div>`).join("") || `<p class="inv-help">No deliveries recorded yet.</p>`}</section>
      <section class="inv-card"><h2>Full report</h2><p class="inv-help">Shopping list, expiry and stock on hand in one PDF or printout.</p><div class="inv-actions"><button type="button" class="inv-btn inv-btn--sm" data-act="pdf">Create PDF</button><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="print">Print</button></div></section>
      <section class="inv-card"><h2>Stock on hand</h2><p class="inv-help">Every item with totals per place, for a spreadsheet.</p><div class="inv-actions"><button type="button" class="inv-btn inv-btn--ghost inv-btn--sm" data-act="stock-csv">Download CSV</button></div></section>
      <details class="inv-card inv-fold"><summary>Recent activity</summary>${act.length ? act.map(actLine).join("") : `<p class="inv-help">Nothing yet.</p>`}</details>
`;
  }

  async function onClick(e) {
    const th = e.target.closest("[data-theme-set]");
    if (th) {
      store.data.settings.theme = th.dataset.themeSet;
      store.touch();
      ctx.applyTheme();
      els.body.querySelectorAll("[data-theme-set]").forEach((b) => b.setAttribute("aria-pressed", b === th));
      return;
    }
    const t = e.target.closest("[data-act]");
    if (!t) return;
    switch (t.dataset.act) {
      case "paper":
        ctx.toast(`${inv.loadPaper()} items added.`);
        break;
      case "copy":
        try { await navigator.clipboard.writeText(shoppingText()); ctx.toast("Copied."); } catch { ctx.toast("Could not copy. Use the CSV instead."); }
        break;
      case "shop-csv":
        downloadBlob(`shopping_${todayKey()}.csv`, new Blob([csv([["Supplier", "Item", "Order", "Have", "Unit"], ...Object.entries(groups()).flatMap(([sup, xs]) => xs.map((x) => [sup, x.it.name, orderText(x.it, x.need), x.st.total, x.it.unit]))])], { type: "text/csv" }));
        break;
      case "sheet":
        try { await makeSheet(inv, store.data, t.dataset.place, !!t.dataset.filled); ctx.toast("PDF saved."); } catch { ctx.toast("Could not create the PDF. Check your connection."); }
        break;
      case "pdf":
        try { await makePdf(printHtml(), `inventory_report_${todayKey()}.pdf`); ctx.toast("PDF saved."); } catch { ctx.toast("Could not create the PDF. Check your connection, or use Print."); }
        break;
      case "print":
        printReport();
        break;
      case "stock-csv":
        downloadBlob(`stock_${todayKey()}.csv`, new Blob([stockCsv()], { type: "text/csv" }));
        break;
      case "discard": {
        if (!confirm("Remove every expired batch from stock? It is logged as expired.")) return;
        ctx.toast(`${inv.discardExpired()} expired batches removed.`);
        mount();
        break;
      }
      case "erase":
        if (!confirm("Erase all items, stock, recipes, categories and history? This can't be undone.")) return;
        store.replace({ v: 3, items: [] });
        ctx.applyTheme();
        ctx.refresh();
        ctx.toast("Everything erased.");
        break;
      case "backup":
        downloadBlob(`inventory_backup_${todayKey()}.json`, new Blob([store.exportJSON()], { type: "application/json" }));
        break;
    }
  }
  async function importPdf(input) {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    let rows;
    try {
      ctx.toast("Reading the PDF…");
      rows = await readSheets(await file.arrayBuffer(), PLACES.map((l) => l.name));
    } catch {
      return ctx.toast("Could not read that PDF. Check your internet connection and the file.");
    }
    if (!rows.length) return ctx.toast("No items found. Photos, scans and other layouts can't be read.");
    const places = [...new Set(rows.map((r) => r.place))];
    if (!confirm(`Found ${rows.length} item lines for ${places.join(", ")}. Add the missing ones?`)) return;
    const catOf = (r) => (r.cat === "Cabinet/Shelf" ? "Dry goods" : r.cat === "Cleaning, safety & fuel" ? (/\bgas\b/i.test(r.name) ? "Fuel" : "Cleaning & safety") : r.cat || "General");
    const clean = (n) => n.replace(/[,|\t]+/g, " ");
    const res = inv.bulkAdd(rows.map((r) => `=== ${r.place} ===\n[${catOf(r)}]\n${clean(r.name)}`).join("\n"), [PLACES[0].id], "General");
    const counted = rows.filter((r) => /^\d+(\.\d+)?$/.test(r.ci));
    if (counted.length && confirm(`${counted.length} lines have a number under CI. Set stock to those counts too?`)) {
      for (const r of counted) {
        const it = inv.items().find((i) => i.name.toLowerCase() === clean(r.name).toLowerCase());
        if (it) inv.count({ item: it.id, loc: PLACES.find((l) => l.name === r.place).id, qty: Number(r.ci) });
      }
    }
    ctx.toast(`Added ${res.n} new item${res.n === 1 ? "" : "s"}.`);
    ctx.refresh();
  }

  function onChange(e) {
    if (e.target.id === "inv-pdf") return importPdf(e.target);
    const el = e.target;
    if (el.id === "inv-warn") { store.data.settings.warnDays = Number(el.value); store.touch(); }
    else if (el.id === "inv-restore" && el.files[0]) {
      const fr = new FileReader();
      fr.onload = () => {
        if (!confirm("Replace all current data with this backup?")) return;
        try { store.replace(JSON.parse(fr.result)); ctx.applyTheme(); ctx.refresh(); ctx.toast("Backup restored."); }
        catch { ctx.toast("That file is not a valid backup for this version."); }
      };
      fr.readAsText(el.files[0]);
      el.value = "";
    }
  }
  return { mount, onClick, onChange };
}
