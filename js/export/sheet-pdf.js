/** Count sheet laid out like the paper form: two columns of Item, OI, IN, TOTAL, OUT, CI. */
import { SEED } from "../data/seed.js";
import { locName } from "../config.js";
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

export async function makeSheet(inv, data, loc, filled) {
  await loadLibs();
  // Paper items keep the paper's order and headings (only the kitchen form has headings).
  const paper = new Map();
  let head = "";
  for (const line of SEED[loc].split("\n").map((l) => l.trim()).filter(Boolean)) {
    if (line[0] === "#") head = line.slice(1).trim();
    else paper.set(line.toLowerCase(), { pos: paper.size, head: loc === "kitchen" ? head : "" });
  }
  const info = (it) => paper.get(it.name.toLowerCase()) || { pos: 1e6, head: it.cat === "General" ? "" : it.cat };
  const items = data.items.filter((it) => it.locs.includes(loc) || inv.qty(it.id, loc) > 0).sort((a, b) => info(a).pos - info(b).pos);
  const rows = [];
  let last = "";
  for (const it of items) {
    const h = info(it).head;
    if (h && h !== last) rows.push([{ content: h, colSpan: 6, styles: { fontStyle: "bold", fillColor: 230 } }]);
    last = h;
    rows.push([it.name, ...(filled ? dayRow(data.moves, it.id, loc, inv.qty(it.id, loc)) : ["", "", "", "", ""])]);
  }
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
  const who = loc === "kitchen" ? "Staff" : "Barista";
  const PER = 56;
  for (let i = 0; i === 0 || i < rows.length; i += PER * 2) {
    if (i) doc.addPage();
    doc.setFontSize(8).text(`Updated last ${fmtShort(todayKey())}`, 8, 8);
    doc.setFontSize(12).text(`${locName(loc)} Inventory    Date: ${filled ? fmtShort(todayKey()) : "______________"}    ${who}: ______________`, 8, 14);
    const chunk = rows.slice(i, i + PER * 2);
    const half = Math.ceil(chunk.length / 2);
    [chunk.slice(0, half), chunk.slice(half)].forEach((body, c) => doc.autoTable({
      head: [["Item", "OI", "IN", "TOTAL", "OUT", "CI"]], body, startY: 17, theme: "grid", pageBreak: "avoid",
      margin: { left: c ? 106 : 8 }, tableWidth: 96,
      styles: { fontSize: 7, cellPadding: 0.7, lineColor: 120, lineWidth: 0.15, textColor: 0, overflow: "ellipsize" },
      headStyles: { fillColor: 210 },
      columnStyles: { 0: { cellWidth: 46 }, 1: { cellWidth: 10 }, 2: { cellWidth: 10 }, 3: { cellWidth: 10 }, 4: { cellWidth: 10 }, 5: { cellWidth: 10 } },
    }));
  }
  doc.save(`${loc}_inventory_${todayKey()}.pdf`);
}
