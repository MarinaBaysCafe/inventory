/** Every pop-up form: quick entry, receive, move, use, count, item, bulk add. */
import { esc } from "../lib/dom.js";
import { num, parseQty, rnd } from "../lib/num.js";
import { shiftDay, todayKey } from "../lib/dates.js";
import { LOCS, locName } from "../config.js";
import { fmtQty } from "../core/inv.js";
import { guessCat } from "../lib/category.js";
import { lbl, choices, locSelect, qtyField, readQty, allLocIds } from "./sheet.js";

export function createForms(ctx) {
  const { inv, sheet, toast } = ctx;
  const orderLocs = (it) => [...it.locs, ...allLocIds().filter((l) => !it.locs.includes(l))];
  const input = (name, v = "", ph = "") => `<input class="inv-input" name="${name}" inputmode="decimal" autocomplete="off" value="${esc(v)}" placeholder="${esc(ph)}">`;

  const catSelect = (sel) => `<select class="inv-sel" name="cat">${inv.categories().map((c) => `<option ${c === sel ? "selected" : ""}>${esc(c)}</option>`).join("")}<option value="__new">+ New category…</option></select><input class="inv-input inv-newcat" name="newcat" placeholder="New category name" autocomplete="off" aria-label="New category name">`;
  const catValue = (fd) => (fd.get("cat") === "__new" ? String(fd.get("newcat") || "").trim() : fd.get("cat"));

  const unitSelect = (sel) => `<select class="inv-sel" name="unit">${inv.units().map((u) => `<option ${u === sel ? "selected" : ""}>${esc(u)}</option>`).join("")}<option value="__new">+ New unit…</option></select><input class="inv-input inv-newcat" name="newunit" placeholder="New unit name" autocomplete="off" aria-label="New unit name">`;
  const unitValue = (fd) => (fd.get("unit") === "__new" ? String(fd.get("newunit") || "").trim() || "pc" : fd.get("unit"));

  /** Quick entry: one screen, one box per item. Typed amounts stay until saved. */
  const draft = new Map(); // "loc|mode|item" -> { v, exp }
  const MODES = [["in", "Delivery"], ["used", "Used"], ["waste", "Spoiled"], ["count", "Count"], ["made", "Made"]];
  const ORDER = ["in", "made", "used", "waste", "count"];
  let last = "stock";
  try { last = localStorage.getItem("inv_last_loc") || last; } catch {}

  function quick(start, mode = "used") {
    let loc = start || last;
    if (!LOCS.some((l) => l.id === loc)) loc = LOCS[0].id;
    const tabs = (name, opts, sel) => `<div class="inv-seg" data-${name}>${opts.map(([v, l]) => `<button type="button" data-sact="${name}" data-v="${v}" aria-pressed="${v === sel}">${esc(l)}</button>`).join("")}</div>`;
    const key = (id, m = mode) => `${loc}|${m}|${id}`;
    const here = (it) => it.locs.includes(loc) || inv.qty(it.id, loc) > 0;
    const adds = () => mode === "in" || mode === "made";

    function paint(f) {
      let cat = null;
      f.querySelector("[data-list]").innerHTML = inv.items().map((it) => {
        const d = draft.get(key(it.id)) || { v: "", exp: it.shelf > 0 ? shiftDay(todayKey(), it.shelf) : "" };
        const head = here(it) && it.cat !== cat ? `<h3 class="inv-sec__t">${esc((cat = it.cat))}</h3>` : "";
        return `${head}<div class="inv-q" data-id="${esc(it.id)}" data-name="${esc(it.name.toLowerCase())}" data-here="${here(it) ? 1 : ""}">
          <span class="inv-day__n">${esc(it.name)}<small class="inv-sub">now ${esc(fmtQty(it, inv.qty(it.id, loc), false))}</small></span>
          <input class="inv-in" inputmode="decimal" autocomplete="off" value="${esc(d.v)}" aria-label="${esc(it.name)}">
          ${adds() ? `<label class="inv-day__e" ${d.v ? "" : "hidden"}><span>Expiry (empty if none)</span><input class="inv-input" type="date" value="${d.exp}"></label>` : ""}</div>`;
      }).join("");
      filter(f);
    }
    function filter(f) {
      const q = f.elements.find.value.trim().toLowerCase();
      f.querySelectorAll(".inv-q").forEach((r) => (r.hidden = q ? !r.dataset.name.includes(q) || (!adds() && !r.dataset.here) : !r.dataset.here));
      f.querySelectorAll("[data-list] h3").forEach((h) => (h.hidden = !!q));
      status(f);
    }
    function status(f) {
      f.querySelector("[type=submit]").textContent = draft.size ? `Save ${draft.size} ${draft.size === 1 ? "entry" : "entries"}` : "Save";
    }

    sheet.open({
      title: "Quick entry",
      body: `${tabs("loc", LOCS.map((l) => [l.id, l.name]), loc)}${tabs("mode", MODES, mode)}
        <input class="inv-input" type="search" name="find" placeholder="Find an item" aria-label="Find an item">
        <p class="inv-help">Type amounts, press Enter for the next box. Closing keeps them until you save or reload. <button type="button" class="inv-link" data-sact="clear">Clear all</button></p><div data-list></div>`,
      label: "Save",
      onInput(el, f) {
        if (el.name === "find") return filter(f);
        const row = el.closest(".inv-q");
        if (!row) return;
        const v = row.querySelector(".inv-in").value;
        const date = row.querySelector("[type=date]");
        if (v.trim()) draft.set(key(row.dataset.id), { v, exp: date?.value || "" });
        else draft.delete(key(row.dataset.id));
        if (date) row.querySelector(".inv-day__e").hidden = !v.trim();
        status(f);
      },
      onAct(a, el, f) {
        if (a === "clear") draft.clear();
        else if (a === "loc") {
          loc = last = el.dataset.v;
          try { localStorage.setItem("inv_last_loc", loc); } catch {}
        } else if (a === "mode") mode = el.dataset.v;
        else return;
        el.parentElement.querySelectorAll("[aria-pressed]").forEach((b) => b.setAttribute("aria-pressed", b === el));
        paint(f);
      },
      onSubmit() {
        const todo = [...draft].map(([k, d]) => {
          const [l, m, id] = k.split("|");
          return { l, m, id, exp: d.exp, q: parseQty(d.v), it: inv.item(id) };
        }).filter((x) => x.it).sort((a, b) => ORDER.indexOf(a.m) - ORDER.indexOf(b.m));
        if (!todo.length) return "Type at least one amount.";
        const left = new Map(); // check everything before saving anything
        for (const x of todo) {
          const k = x.l + x.id;
          const cur = left.get(k) ?? inv.qty(x.id, x.l);
          if (x.q == null || (x.q <= 0 && x.m !== "count")) return `Check ${x.it.name} (${locName(x.l)}): enter an amount above 0.`;
          const n = x.m === "count" ? x.q : rnd(cur + (x.m === "in" || x.m === "made" ? x.q : -x.q));
          if (n < 0) return `Check ${x.it.name} (${locName(x.l)}): only ${fmtQty(x.it, cur, false)} left.`;
          left.set(k, n);
        }
        for (const { l, m, id, q, exp } of todo) {
          if (m === "in" || m === "made") inv.receive({ item: id, loc: l, qty: q, exp, note: m === "made" ? "Yield" : undefined });
          else if (m === "count") inv.count({ item: id, loc: l, qty: q });
          else inv.use({ item: id, loc: l, qty: q, why: m });
        }
        draft.clear();
        ctx.refresh();
        toast(`Saved ${todo.length} ${todo.length === 1 ? "entry" : "entries"}.`);
      },
    });
    paint(document.querySelector(".inv-sheet form"));
  }

  function pick(cb, title = "Which item?") {
    const list = (q) => {
      const s = q.trim().toLowerCase();
      const arr = inv.items().filter((it) => !s || it.name.toLowerCase().includes(s)).slice(0, 40);
      return arr.map((it) => `<button type="button" class="inv-pickrow" data-sact="pick" data-id="${esc(it.id)}"><span>${esc(it.name)}</span><small>${esc(it.cat)}</small></button>`).join("")
        || `<p class="inv-empty">No match. <button type="button" class="inv-link" data-sact="new">Add it as a new item</button></p>`;
    };
    sheet.open({
      title,
      body: `<input class="inv-input" type="search" name="q" placeholder="Type to search" autocomplete="off" data-focus><div class="inv-picklist" data-list>${list("")}</div>`,
      onInput: (el, f) => el.name === "q" && (f.querySelector("[data-list]").innerHTML = list(el.value)),
      onAct: (a, el) => (a === "pick" ? cb(el.dataset.id) : itemForm(null)),
    });
  }

  function receive(id) {
    const it = inv.item(id);
    const exp0 = it.shelf > 0 ? shiftDay(todayKey(), it.shelf) : "";
    sheet.open({
      title: `Receive ${it.name}`,
      body: `<p class="inv-help">On hand: <b>${fmtQty(it, inv.qty(id))}</b></p>
        ${lbl("Goes to", locSelect("loc", orderLocs(it), it.locs[0]))}
        ${lbl("How much", qtyField(it))}
        ${lbl("Expiry date (leave empty if none)", `<input class="inv-input" type="date" name="exp" value="${exp0}">`)}`,
      label: "Add to stock",
      onSubmit(fd) {
        const r = inv.receive({ item: id, loc: fd.get("loc"), qty: readQty(fd), exp: fd.get("exp") || "" });
        if (r.error) return r.error;
        toast(`${it.name} added to ${locName(fd.get("loc"))}.`);
        ctx.refresh();
      },
    });
  }
  function move(id) {
    const it = inv.item(id);
    const st = inv.status(it);
    const from = allLocIds().filter((l) => st.locs[l] > 0);
    if (!from.length) return toast("Nothing in stock to move.");
    const t0 = orderLocs(it).find((l) => l !== from[0]);
    sheet.open({
      title: `Move ${it.name}`,
      body: `${lbl("From", locSelect("from", from, from[0], (l) => fmtQty(it, st.locs[l], false)))}${lbl("To", locSelect("to", allLocIds(), t0))}${lbl("How much", qtyField(it))}`,
      label: "Move",
      onSubmit(fd) {
        const r = inv.move({ item: id, from: fd.get("from"), to: fd.get("to"), qty: readQty(fd) });
        if (r.error) return r.error;
        toast(`Moved to ${locName(fd.get("to"))}.`);
        ctx.refresh();
      },
    });
  }

  function use(id) {
    const it = inv.item(id);
    const st = inv.status(it);
    const from = allLocIds().filter((l) => st.locs[l] > 0);
    if (!from.length) return toast("Nothing to take out yet. Add stock with In first.");
    sheet.open({
      title: `Take out ${it.name}`,
      body: `${lbl("Taken from", locSelect("loc", from, from[0], (l) => fmtQty(it, st.locs[l], false)))}${lbl("How much", qtyField(it))}
        ${lbl("Why", choices("why", [["used", "Used or sold"], ["waste", "Spoiled"], ["expired", "Expired"]], "used"))}`,
      label: "Take out",
      onSubmit(fd) {
        const r = inv.use({ item: id, loc: fd.get("loc"), qty: readQty(fd), why: fd.get("why") });
        if (r.error) return r.error;
        ctx.refresh();
        toast("Stock updated.");
      },
    });
  }

  function count(id) {
    const it = inv.item(id);
    const locs = orderLocs(it).filter((l) => it.locs.includes(l) || inv.qty(id, l) > 0);
    sheet.open({
      title: `Count ${it.name}`,
      body: `<p class="inv-help">Type what is really there. The system corrects itself.</p>${lbl("Where", locSelect("loc", locs, locs[0], (l) => "now " + fmtQty(it, inv.qty(id, l), false)))}${lbl("Counted", qtyField(it))}`,
      label: "Save count",
      onSubmit(fd) {
        if (String(fd.get("qty")).trim() === "") return "Type the counted amount (0 if none).";
        const r = inv.count({ item: id, loc: fd.get("loc"), qty: readQty(fd) });
        if (r.error) return r.error;
        ctx.refresh();
        toast(r.diff ? `Corrected by ${r.diff > 0 ? "+" : ""}${r.diff}.` : "Already matched.");
      },
    });
  }

  function itemForm(id) {
    const it = id ? inv.item(id) : null;
    const v = it || { name: "", cat: "", unit: "pc", pack: null, locs: ["stock"], min: "", max: "", shelf: "", serv: "", supplier: "" };
    let picked = !!it;
    sheet.open({
      title: it ? "Edit item" : "New item",
      body: `${it?.chk ? `<p class="inv-note"><span>The unit was guessed from the old list. Check it, then press Save.</span></p>` : ""}
        ${lbl("Name", `<input class="inv-input" name="name" value="${esc(v.name)}" autocomplete="off" data-focus>`)}
        <div class="inv-two">${lbl("Counted in", unitSelect(v.unit))}
        ${lbl("Category (picked from the name)", catSelect(v.cat || "General"))}</div>
        <fieldset class="inv-checks"><legend>Kept at</legend>${LOCS.map((l) => `<label class="inv-check"><input type="checkbox" name="locs" value="${l.id}" ${v.locs.includes(l.id) ? "checked" : ""}><span>${l.name}</span></label>`).join("")}</fieldset>
        ${it ? "" : lbl("How many you have now (optional)", input("now", "", "0"))}
        <details class="inv-more" ${v.min ? "open" : ""}><summary>Alerts and extras (optional)</summary>
          <div class="inv-two">${lbl("Warn me when it drops to", input("min", v.min || "", "off"))}${lbl("Restock up to", input("max", v.max || "", "optional"))}</div>
          <div class="inv-two">${lbl("Comes in a", `<input class="inv-input" name="packName" placeholder="box, case, sack" value="${esc(v.pack?.name || "")}">`)}${lbl("How many units inside", input("packQty", v.pack?.qty || "", "e.g. 10"))}</div>
          <div class="inv-two">${lbl("Shelf life (days)", input("shelf", v.shelf || "", "auto expiry"))}${lbl("Servings per 1 unit", input("serv", v.serv || "", "e.g. 6"))}</div>
          ${lbl("Supplier", `<input class="inv-input" name="supplier" value="${esc(v.supplier || "")}" autocomplete="off">`)}
        </details>
        ${it ? `<button type="button" class="inv-link inv-link--bad" data-sact="del">Delete this item</button>` : ""}`,
      onInput(el, f) {
        if (el.name === "cat") picked = true;
        if (picked || (el.name !== "name" && el.name !== "locs")) return;
        const c = guessCat(el.form.elements.name.value, inv.items(), new FormData(f).getAll("locs"));
        const s = f.elements.cat;
        if (![...s.options].some((o) => o.value === c)) s.add(new Option(c, c), 0);
        s.value = c;
      },
      onSubmit(fd) {
        const r = inv.saveItem({
          id, name: fd.get("name"), unit: unitValue(fd), cat: catValue(fd), locs: fd.getAll("locs"),
          min: num(fd.get("min")), max: num(fd.get("max")), shelf: num(fd.get("shelf")), serv: num(fd.get("serv")),
          packName: fd.get("packName"), packQty: num(fd.get("packQty")), supplier: fd.get("supplier"),
        });
        if (r.error) return r.error;
        const now = num(fd.get("now"));
        if (!id && now > 0) inv.receive({ item: r.item.id, loc: r.item.locs[0], qty: now });
        toast(id ? "Saved." : "Item added.");
        ctx.refresh();
      },
      onAct(a) {
        if (a === "del" && confirm(`Delete ${it.name} and its stock?`)) {
          inv.deleteItem(id);
          sheet.close();
          ctx.refresh();
          toast("Item deleted.");
        }
      },
    });
  }

  function bulk() {
    sheet.open({
      title: "Add many items",
      body: `${lbl("Item names, one per line. [Category] and === BAR === headings work too", `<textarea class="inv-input inv-ta inv-ta--sm" name="text" spellcheck="false" placeholder="Fresh milk&#10;Oat milk&#10;Beans" data-focus></textarea>`)}
        ${lbl("Counted in", unitSelect("pc"))}
        ${lbl("Category", catSelect("General").replace('<option ', '<option value="__auto" selected>Automatic, from each name</option><option '))}
        ${lbl("Kept at", `<span class="inv-checks">${LOCS.map((l, i) => `<label class="inv-check"><input type="checkbox" name="locs" value="${l.id}" ${i === 0 ? "checked" : ""}><span>${l.name}</span></label>`).join("")}</span>`)}`,
      label: "Add items",
      onSubmit(fd) {
        const locs = fd.getAll("locs");
        if (!locs.length) return "Pick where they are kept.";
        if (fd.get("unit") === "__new") inv.addUnit(unitValue(fd));
        const text = String(fd.get("text")).split("\n").map((l) => (!l.trim() || l.includes(",") || /^\s*(===|\[|--)/.test(l) ? l : `${l}, ${unitValue(fd)}`)).join("\n");
        const r = inv.bulkAdd(text, locs, catValue(fd));
        if (!r.n && !r.skipped.length) return "Type at least one item.";
        ctx.refresh();
        toast(`Added ${r.n}.${r.skipped.length ? ` ${r.skipped.length} were already listed.` : ""}`);
      },
    });
  }

  return { quick, pick, receive, move, use, count, itemForm, bulk };
}
