/** PDF of the printable report. The libraries load only when first needed. */
const LIBS = [
  "https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js",
  "https://cdn.jsdelivr.net/npm/jspdf-autotable@5.0.9/dist/jspdf.plugin.autotable.min.js",
];
const load = (src) => new Promise((res, rej) => {
  if (document.querySelector(`script[src="${src}"]`)) return res();
  const s = Object.assign(document.createElement("script"), { src, onload: res, onerror: () => { s.remove(); rej(new Error("load failed")); } });
  document.head.appendChild(s);
});

export async function loadLibs() {
  for (const src of LIBS) await load(src);
}

export async function makePdf(html, filename) {
  await loadLibs();
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
  const box = document.createElement("div");
  box.innerHTML = html;
  let y = 16;
  for (const el of box.children) {
    if (el.tagName === "TABLE") {
      doc.autoTable({ html: el, startY: y, margin: { left: 14, right: 14 }, styles: { fontSize: 7, cellPadding: 0.8 }, headStyles: { fillColor: [16, 64, 80] } });
      y = doc.lastAutoTable.finalY + 5;
      continue;
    }
    const size = { H1: 18, H2: 13, H3: 11 }[el.tagName] || 10;
    if (y > 265) { doc.addPage(); y = 16; }
    doc.setFontSize(size);
    doc.text(el.textContent, 14, y);
    y += size / 2 + 1;
  }
  doc.save(filename);
}
