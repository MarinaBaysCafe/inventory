/** Every pop-up form: receive, move, use, count, stock take, item, bulk add, recipe, produce. */
import { esc } from "../lib/dom.js";
import { num, parseQty, rnd } from "../lib/num.js";
import { shiftDay, todayKey } from "../lib/dates.js";
import { LOCS, locName } from "../config.js";
import { fmtQty } from "../core/inv.js";
import { KEEP, lbl, choices, locSelect, qtyField, readQty, allLocIds } from "./sheet.js";

export function createForms(ctx) {
  const { inv, sheet, toast } = ctx;
  const orderLocs = (it) => [...it.locs, ...allLocIds().filter((l) => !it.locs.includes(l))];
  const input = (name, v = "", ph = "") => `<input class="inv-input" name="${name}" inputmode="decimal" autocomplete="off" value="${esc(v)}" placeholder="${esc(ph)}">`;

  const catSelect = (sel) => `<select class="inv-sel" name="cat">${inv.categories().map((c) => `<option ${c === sel ? "selected" : ""}>${esc(c)}</option>`).join("")}<option value="__new">+ New category…</option></select><input class="inv-input inv-newcat" name="newcat" placeholder="New category name" autocomplete="off" aria-label="New category name">`;
  const catValue = (fd) => (fd.get("cat") === "__new" ? String(fd.get("newcat") || "").trim() : fd.get("cat"));

  const unitSelect = (sel) => `<select class="inv-sel" name="unit">${inv.units().map((u) => `<option ${u === sel ? "selected" : ""}>${esc(u)}</option>`).join("")}<option value="__new">+ New unit…</option></select><input class="inv-input inv-newcat" name="newunit" placeholder="New unit name" autocomplete="off" aria-label="New unit name">`;
  const unitValue = (fd) => (fd.get("unit") === "__new" ? String(fd.get("newunit") || "").trim() || "pc" : fd.get("unit"));

  /** The paper sheet on screen: type IN and OUT, see what is left. */
  function daily(loc) {
    if (!loc) {
      return sheet.open({
        title: "Which place?",
        body: LOCS.map((l) => `<button type="button" class="inv-btn" data-sact="${l.id}">${l.name}</button>`).join(""),
        onAct: (a) => daily(a),
      });
    }
    const its = inv.items().filter((it) => it.locs.includes(loc) || inv.qty(it.id, loc) > 0);
    const box = (kind, it, label) => `<label><span>${label}</span><input class="inv-in" name="${kind}_${it.id}" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="${label}: ${esc(it.name)}"></label>`;
    const rows = its.map((it) => `<div class="inv-day" data-id="${esc(it.id)}" data-name="${esc(it.name.toLowerCase())}">
      <span class="inv-day__n">${esc(it.name)}<small class="inv-sub">now ${esc(fmtQty(it, inv.qty(it.id, loc), false))}, left <b data-left>${inv.qty(it.id, loc)}</b></small></span>
      ${box("i", it, "In")}${box("o", it, "Out")}</div>`).join("");
    const val = (f, n) => parseQty(f.elements[n].value) ?? (f.elements[n].value.trim() ? NaN : 0);
    const left = (f, id) => rnd(inv.qty(id, loc) + val(f, "i_" + id) - val(f, "o_" + id));
    sheet.open({
      title: `In and out: ${locName(loc)}`,
      body: its.length ? `<input class="inv-input" type="search" name="find" placeholder="Find an item" aria-label="Find an item">${rows}` : `<p class="inv-empty">No items kept here yet. Add them in Setup.</p>`,
      label: "Save all",
      onInput(el, f) {
        if (el.name === "find") {
          f.querySelectorAll(".inv-day").forEach((r) => (r.hidden = !r.dataset.name.includes(el.value.trim().toLowerCase())));
          return;
        }
        const row = el.closest(".inv-day");
        if (!row) return;
        const n = left(f, row.dataset.id);
        row.querySelector("[data-left]").textContent = Number.isNaN(n) ? "?" : n;
        row.classList.toggle("is-bad", !(n >= 0));
      },
      onSubmit(fd, f) {
        const todo = its.map((it) => ({ it, i: val(f, "i_" + it.id), o: val(f, "o_" + it.id) })).filter((x) => x.i !== 0 || x.o !== 0);
        if (!todo.length) return "Type an amount in In or Out.";
        const bad = todo.find((x) => !(left(f, x.it.id) >= 0));
        if (bad) return `Check ${bad.it.name}: you can't take out more than there is.`;
        for (const { it, i, o } of todo) {
          if (i > 0) inv.receive({ item: it.id, loc, qty: i });
          if (o > 0) inv.use({ item: it.id, loc, qty: o });
        }
        ctx.refresh();
        toast(`Saved ${todo.length} item${todo.length === 1 ? "" : "s"}.`);
      },
    });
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

  /** again = keep going after saving (a delivery with many items). */
  function receive(id, again = false) {
    const it = inv.item(id);
    const exp0 = it.shelf > 0 ? shiftDay(todayKey(), it.shelf) : "";
    sheet.open({
      title: `Receive ${it.name}`,
      body: `<p class="inv-help">On hand: <b>${fmtQty(it, inv.qty(id))}</b></p>
        ${lbl("Goes to", locSelect("loc", orderLocs(it), it.locs[0]))}
        ${lbl("How much", qtyField(it))}
        ${lbl("Expiry date (leave empty if none)", `<input class="inv-input" type="date" name="exp" value="${exp0}">`)}`,
      label: again ? "Add, next item" : "Add to stock",
      onSubmit(fd) {
        const r = inv.receive({ item: id, loc: fd.get("loc"), qty: readQty(fd), exp: fd.get("exp") || "" });
        if (r.error) return r.error;
        toast(`${it.name} added to ${locName(fd.get("loc"))}.`);
        ctx.refresh();
        if (again) { delivery(); return KEEP; }
      },
    });
  }
  const delivery = () => pick((id) => receive(id, true), "Receive delivery: which item?");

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

  /** Count a whole place. Blank = unchanged. */
  function take(loc) {
    const its = inv.items().filter((it) => it.locs.includes(loc) || inv.qty(it.id, loc) > 0);
    let cat = null;
    const rows = its.map((it) => {
      const head = it.cat !== cat ? `<h3 class="inv-sec__t">${esc((cat = it.cat))}</h3>` : "";
      const cur = inv.qty(it.id, loc);
      return `${head}<label class="inv-open"><span class="inv-open__n">${esc(it.name)}<small class="inv-sub">now ${esc(fmtQty(it, cur, false))}</small></span>
        <input class="inv-in" name="c_${it.id}" inputmode="decimal" autocomplete="off" placeholder="${cur}"><em class="inv-unit">${esc(it.unit)}</em></label>`;
    });
    sheet.open({
      title: `Count ${locName(loc)}`,
      body: `<p class="inv-help">Fill in only what you counted. Blank rows stay as they are.</p>${rows.join("") || `<p class="inv-empty">No items kept here yet.</p>`}`,
      label: "Save counts",
      onSubmit(fd) {
        const todo = [];
        for (const [k, v] of fd.entries()) {
          if (!k.startsWith("c_") || String(v).trim() === "") continue;
          const n = parseQty(v);
          if (n == null) return `"${v}" is not a number.`;
          todo.push([k.slice(2), n]);
        }
        let changed = 0;
        for (const [id, n] of todo) if (inv.count({ item: id, loc, qty: n }).diff) changed++;
        ctx.refresh();
        toast(`${todo.length} counted, ${changed} corrected.`);
      },
    });
  }

  function itemForm(id) {
    const it = id ? inv.item(id) : null;
    const v = it || { name: "", cat: "", unit: "pc", pack: null, locs: ["stock"], min: "", max: "", shelf: "", serv: "", supplier: "" };
    sheet.open({
      title: it ? "Edit item" : "New item",
      body: `${it?.chk ? `<p class="inv-note"><span>The unit was guessed from the old list. Check it, then press Save.</span></p>` : ""}
        ${lbl("Name", `<input class="inv-input" name="name" value="${esc(v.name)}" autocomplete="off" data-focus>`)}
        <div class="inv-two">${lbl("Counted in", unitSelect(v.unit))}
        ${lbl("Category", catSelect(v.cat || "General"))}</div>
        <fieldset class="inv-checks"><legend>Kept at</legend>${LOCS.map((l) => `<label class="inv-check"><input type="checkbox" name="locs" value="${l.id}" ${v.locs.includes(l.id) ? "checked" : ""}><span>${l.name}</span></label>`).join("")}</fieldset>
        ${it ? "" : lbl("How many you have now (optional)", input("now", "", "0"))}
        <details class="inv-more" ${v.min ? "open" : ""}><summary>Alerts and extras (optional)</summary>
          <div class="inv-two">${lbl("Warn me when it drops to", input("min", v.min || "", "off"))}${lbl("Restock up to", input("max", v.max || "", "optional"))}</div>
          <div class="inv-two">${lbl("Comes in a", `<input class="inv-input" name="packName" placeholder="box, case, sack" value="${esc(v.pack?.name || "")}">`)}${lbl("How many units inside", input("packQty", v.pack?.qty || "", "e.g. 10"))}</div>
          <div class="inv-two">${lbl("Shelf life (days)", input("shelf", v.shelf || "", "auto expiry"))}${lbl("Servings per 1 unit", input("serv", v.serv || "", "e.g. 6"))}</div>
          ${lbl("Supplier", `<input class="inv-input" name="supplier" value="${esc(v.supplier || "")}" autocomplete="off">`)}
        </details>
        ${it ? `<button type="button" class="inv-link inv-link--bad" data-sact="del">Delete this item</button>` : ""}`,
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
      body: `${lbl("Item names, one per line", `<textarea class="inv-input inv-ta inv-ta--sm" name="text" spellcheck="false" placeholder="Fresh milk&#10;Oat milk&#10;Beans" data-focus></textarea>`)}
        ${lbl("Counted in", unitSelect("pc"))}
        ${lbl("Category", catSelect("General"))}
        ${lbl("Kept at", `<span class="inv-checks">${LOCS.map((l, i) => `<label class="inv-check"><input type="checkbox" name="locs" value="${l.id}" ${i === 0 ? "checked" : ""}><span>${l.name}</span></label>`).join("")}</span>`)}`,
      label: "Add items",
      onSubmit(fd) {
        const locs = fd.getAll("locs");
        if (!locs.length) return "Pick where they are kept.";
        if (fd.get("unit") === "__new") inv.addUnit(unitValue(fd));
        const text = String(fd.get("text")).split("\n").map((l) => (!l.trim() || l.includes(",") ? l : `${l}, ${unitValue(fd)}`)).join("\n");
        const r = inv.bulkAdd(text, locs, catValue(fd));
        if (!r.n && !r.skipped.length) return "Type at least one item.";
        ctx.refresh();
        toast(`Added ${r.n}.${r.skipped.length ? ` ${r.skipped.length} were already listed.` : ""}`);
      },
    });
  }

  const opts = (sel) => `<option value="">Choose item</option>` + inv.items().map((i) => `<option value="${i.id}" ${i.id === sel ? "selected" : ""}>${esc(i.name)} (${esc(i.unit)})</option>`).join("");
  const ingRow = (g = {}) => `<div class="inv-ing"><select class="inv-sel" name="ing" aria-label="Ingredient">${opts(g.item)}</select><input class="inv-input" name="iq" inputmode="decimal" placeholder="Qty" value="${g.qty ?? ""}" aria-label="Quantity"><button type="button" class="inv-x" data-sact="rm" aria-label="Remove">&times;</button></div>`;

  function recipeForm(id) {
    const r = id ? inv.recipe(id) : { name: "", servings: "", ingredients: [{}, {}], makes: "", yield: "", loc: "kitchen" };
    sheet.open({
      title: id ? "Edit recipe" : "New recipe",
      body: `${r.sample ? `<p class="inv-note"><span>This is a sample estimate. Change it to match your kitchen.</span></p>` : ""}
        ${lbl("Name", `<input class="inv-input" name="name" value="${esc(r.name)}" autocomplete="off" data-focus>`)}
        ${lbl("Servings one batch makes", input("servings", r.servings || "", "estimate is fine"))}
        <div><p class="inv-help">Ingredients for ONE batch, in each item's own unit.</p><div data-ings>${r.ingredients.map(ingRow).join("")}</div>
        <button type="button" class="inv-link" data-sact="add">+ Add ingredient</button></div>
        <details class="inv-more" ${r.makes ? "open" : ""}><summary>Makes a prepared item (optional)</summary>
          ${lbl("Prepared item it produces", `<select class="inv-sel" name="makes">${opts(r.makes).replace("Choose item", "Nothing, served directly")}</select>`)}
          ${lbl("Amount per batch (in that item's unit)", input("yield", r.yield || ""))}</details>
        ${lbl("Usually made at", locSelect("loc", allLocIds(), r.loc || "kitchen"))}
        ${id ? `<button type="button" class="inv-link inv-link--bad" data-sact="del">Delete this recipe</button>` : ""}`,
      onSubmit(fd) {
        const ids = fd.getAll("ing"), qs = fd.getAll("iq");
        const res = inv.saveRecipe({
          id, name: fd.get("name"), servings: num(fd.get("servings")), makes: fd.get("makes"), yield: num(fd.get("yield")), loc: fd.get("loc"),
          ingredients: ids.map((x, i) => ({ item: x, qty: num(qs[i]) })),
        });
        if (res.error) return res.error;
        ctx.refresh();
        toast("Recipe saved.");
      },
      onAct(a, el, f) {
        if (a === "add") f.querySelector("[data-ings]").insertAdjacentHTML("beforeend", ingRow());
        else if (a === "rm") el.closest(".inv-ing").remove();
        else if (a === "del" && confirm(`Delete ${r.name}?`)) {
          inv.deleteRecipe(id);
          sheet.close();
          ctx.refresh();
        }
      },
    });
  }

  function produce(rid) {
    const r = inv.recipe(rid);
    const summary = (n) =>
      `<ul class="inv-list">${r.ingredients.map((g) => {
        const it = inv.item(g.item);
        if (!it) return "";
        const need = rnd(g.qty * n), have = inv.qty(g.item);
        return `<li class="${have + 1e-9 < need ? "is-short" : ""}"><span>${esc(it.name)}</span><b>${need} ${esc(it.unit)}</b><small>have ${have}</small></li>`;
      }).join("")}</ul>${r.servings ? `<p class="inv-help">About ${rnd(r.servings * n)} servings.</p>` : ""}`;
    sheet.open({
      title: `Make ${r.name}`,
      body: `${lbl("Batches", input("n", "1"), "")}${lbl("Made at", locSelect("loc", allLocIds(), r.loc || "kitchen"))}<div data-sum>${summary(1)}</div>`,
      label: "Make it",
      onInput: (el, f) => el.name === "n" && (f.querySelector("[data-sum]").innerHTML = summary(num(el.value))),
      onSubmit(fd) {
        const res = inv.produce(rid, num(fd.get("n")), fd.get("loc"));
        if (res.error) return res.error;
        ctx.refresh();
        toast(res.servings ? `Made about ${res.servings} servings. Ingredients deducted.` : "Done. Ingredients deducted.");
      },
    });
  }

  return { daily, pick, delivery, receive, move, use, count, take, itemForm, bulk, recipeForm, produce };
}
