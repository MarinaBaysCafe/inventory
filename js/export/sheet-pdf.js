/** Count sheet laid out like the paper form: two columns of Item, OI, IN, TOTAL, OUT, CI. */
import { SEED } from "../data/seed.js";
import { LOCS, locName } from "../config.js";
import { rnd } from "../lib/num.js";
import { todayKey, fmtShort } from "../lib/dates.js";
import { loadLibs } from "./pdf.js";

/** Today's numbers for one item at one place. */
export function dayRow(moves, id, loc, now) {
  let inn = 0, out = 0;
  for (const m of moves) {
    if (m.item !== id || m.day !== todayKey()) continue;
    if (m.type === "move") { if (m.to === loc) inn += m.qty; if (m.from === loc) out += m.qty; }
    else if (m.loc !== loc) continue;
    else if (m.type === "in" || (m.type === "count" && m.qty > 0)) inn += m.qty;
    else out += Math.abs(m.qty);
  }
  const oi = rnd(now - inn + out);
  return [oi, rnd(inn), rnd(oi + inn), rnd(out), now];
}

function drawSheet(doc, inv, data, loc, filled) {
  // Paper items keep the paper's order and headings (only the kitchen form has headings).
  const paper = new Map();
  let head = "";
  for (const line of (SEED[loc] || "").split("\n").map((l) => l.trim()).filter(Boolean)) {
    if (line[0] === "#") head = line.slice(1).trim();
    else paper.set(line.toLowerCase(), { pos: paper.size, head });
  }
  const info = (it) => paper.get(it.name.toLowerCase()) || { pos: 1e6, head: it.cat === "General" ? "" : it.cat };
  const headOf = (it) => (loc === "stock" && /^(Cleaning & safety|Fuel)$/.test(info(it).head) ? "Cleaning, safety & fuel" : info(it).head);
  const items = data.items.filter((it) => it.locs.includes(loc) || inv.qty(it.id, loc) > 0).sort((a, b) => info(a).pos - info(b).pos);
  const order = [...new Set(items.map(headOf))];
  items.sort((a, b) => order.indexOf(headOf(a)) - order.indexOf(headOf(b)));
  const rows = [];
  let last = "";
  for (const it of items) {
    const h = headOf(it);
    if (h && h !== last) rows.push([{ content: h, colSpan: 6, styles: { fontStyle: "bold", fillColor: 230 } }]);
    last = h;
    rows.push([it.name, ...(filled ? dayRow(data.moves, it.id, loc, inv.qty(it.id, loc)) : ["", "", "", "", ""])]);
  }
  layout(doc, loc, rows, filled);
}

const AREAS = { "Noodles & bread": "Refrigerator", "Oil, sauces & condiments": "Stainless Work Area", "Frozen meat & fries": "Chest Freezer" };

/** Letter page, two columns, same as the printed forms. */
function layout(doc, loc, rows, filled) {
  const list = [];
  let cat = "";
  for (const r of rows) {
    if (r.length === 1) {
      cat = r[0].content;
      if (loc === "kitchen" && cat === "Dry goods") { list.push({ head: "Cabinet/Shelf", area: true }); continue; }
      if (loc === "kitchen" && AREAS[cat]) list.push({ head: AREAS[cat], area: true });
      list.push({ head: cat });
    } else list.push({ row: r, cat });
  }
  // Break at a heading when one is near the middle, otherwise mark the second column "(cont.)".
  const half = Math.ceil(list.length / 2);
  const near = [0, 1, -1, 2, -2, 3, -3].map((d) => half + d).find((i) => list[i]?.head && !list[i - 1]?.area);
  const cut = near ?? half;
  const right = list.slice(cut);
  if (right[0]?.row && right[0].cat) right.unshift({ head: `${right[0].cat} (cont.)` });
  const cols = [list.slice(0, cut), right];
  const h = Math.min(10.3, 672 / Math.max(cols[0].length, cols[1].length, 1));
  const size = Math.min(6.6, h * 0.65);

  doc.setFont("helvetica", "bold").setFontSize(12).text(`${locName(loc)} Inventory`, 30, 45);
  doc.setFont("helvetica", "normal").setFontSize(9);
  doc.text(`Date: ${filled ? fmtShort(todayKey()) : "________________"}`, 200, 45);
  doc.text("Tallied by: ________________", 372, 45);
  const page = doc.getNumberOfPages();
  cols.forEach((part, c) => {
    doc.setPage(page);
    doc.autoTable({
      head: [["Item", "OI", "IN", "TOTAL", "OUT", "CI"]],
      body: part.map((x) => (x.row ? x.row : [{ content: x.head, colSpan: 6, styles: { fontStyle: "bold", fillColor: x.area ? 185 : 230 } }])),
      startY: 56, theme: "grid", margin: { left: c ? 312 : 30, right: 0, bottom: 30 }, tableWidth: 270,
      styles: { font: "helvetica", fontSize: size, cellPadding: { top: 0.3, bottom: 0.3, left: 2, right: 1 }, minCellHeight: h, valign: "middle", lineColor: 40, lineWidth: 0.5, textColor: 0, overflow: "ellipsize" },
      headStyles: { fillColor: 255, textColor: 0, fontStyle: "bold", halign: "center", minCellHeight: 14 },
      columnStyles: { 0: { cellWidth: 120, halign: "left" }, 1: { cellWidth: 30 }, 2: { cellWidth: 30 }, 3: { cellWidth: 30 }, 4: { cellWidth: 30 }, 5: { cellWidth: 30 } },
      didParseCell: (d) => {
        if (d.section === "head" && d.column.index === 0) d.cell.styles.halign = "left";
        if (d.section !== "body" || d.column.index !== 0 || d.cell.colSpan > 1) return;
        const w = doc.setFont("helvetica", "normal").setFontSize(size).getTextWidth(String(d.cell.raw));
        if (w > 115) d.cell.styles.fontSize = (size * 115) / w;
      },
    });
  });
  doc.setFont("helvetica", "normal").setFontSize(8);
  doc.text("Running low: ______________________________________", 30, 762);
  doc.text("Note: __________________________________________", 312, 762);
  doc.setFontSize(7).text(`Updated last ${fmtShort(todayKey())}`, 30, 778);
}

export async function makeSheet(inv, data, loc, filled) {
  await loadLibs();
  const doc = new window.jspdf.jsPDF({ unit: "pt", format: "letter" });
  (loc === "all" ? LOCS.map((l) => l.id) : [loc]).forEach((l, i) => {
    if (i) doc.addPage();
    drawSheet(doc, inv, data, l, filled);
  });
  doc.save(`${loc}_inventory_${todayKey()}.pdf`);
}
