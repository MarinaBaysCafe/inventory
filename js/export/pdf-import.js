/** Reads a count-sheet PDF (the paper form layout) back into places, categories and items. */
const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/";

async function openPdf(data) {
  const lib = await import(PDFJS + "pdf.min.mjs");
  lib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.mjs";
  return lib.getDocument({ data, isEvalSupported: false }).promise;
}

/** Returns [{ place, cat, name, ci }]. ci is the typed CI number, or "". */
export async function readSheets(data, places, open = openPdf) {
  const pdf = await open(data);
  const found = [];
  let place = "", cat = "";
  for (let p = 1; p <= pdf.numPages; p++) {
    const text = (await (await pdf.getPage(p)).getTextContent()).items
      .filter((t) => t.str.trim()).map((t) => ({ s: t.str.trim(), x: t.transform[4], y: t.transform[5], f: t.fontName }));
    const title = places.find((n) => text.some((t) => t.s.startsWith(`${n} Inventory`)));
    if (title && title !== place) { place = title; cat = ""; }
    const heads = text.filter((t) => t.s === "Item").sort((a, b) => a.x - b.x);
    if (!place || !heads.length) continue;
    const end = Math.max(-1, ...text.filter((t) => t.s.startsWith("Running low")).map((t) => t.y));
    const cols = heads.map((h, i) => {
      const right = heads[i + 1]?.x - 2 || Infinity;
      const at = (label) => text.find((t) => t.s === label && Math.abs(t.y - h.y) < 3 && t.x > h.x && t.x < right)?.x;
      const oi = at("OI"), ci = at("CI");
      const body = text.filter((t) => t.y < h.y - 3 && t.y > end + 3 && t.x >= h.x - 3 && t.x < right);
      const rows = [];
      for (const t of body.sort((a, b) => b.y - a.y || a.x - b.x)) {
        let r = rows.at(-1);
        if (!r || r.y - t.y > 3) rows.push((r = { y: t.y, name: [], ci: "", f: "" }));
        if (t.x < (oi ?? right) - 6) { r.name.push(t.s); r.f ||= t.f; }
        else if (ci && t.x > ci - 12) r.ci += t.s;
      }
      return rows.filter((r) => r.name.length);
    });
    // Item names use the regular font; headings use the bold one.
    const freq = {};
    for (const r of cols.flat()) freq[r.f] = (freq[r.f] || 0) + 1;
    const regular = Object.keys(freq).sort((a, b) => freq[b] - freq[a])[0];
    for (const r of cols.flat()) {
      const name = r.name.join(" ");
      if (r.f !== regular) cat = name.replace(/\s*\(cont\.\)$/, "");
      else found.push({ place, cat, name, ci: r.ci });
    }
  }
  return found;
}
