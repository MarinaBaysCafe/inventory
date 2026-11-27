/** App-wide constants. Nothing in here touches the DOM. */

// Same key as the previous single-file version, so existing browser data carries over.
export const STORAGE_KEY = "cafe_inventory_v1";

// Printed in the PDF footer, matches the paper forms.
export const PAPER_UPDATED = "July 9, 2026";

export const SHEETS = [
  { id: "bar", name: "Bar", staffLabel: "Barista", pdfSections: false },
  { id: "kitchen", name: "Kitchen", staffLabel: "Staff", pdfSections: true },
  { id: "stock", name: "Stockroom", staffLabel: "Barista", pdfSections: false },
];
export const SHEET_BY_ID = Object.fromEntries(SHEETS.map((s) => [s.id, s]));

export const TABS = [
  { id: "bar", label: "Bar", icon: "cup" },
  { id: "kitchen", label: "Kitchen", icon: "pot" },
  { id: "stock", label: "Stockroom", icon: "box" },
  { id: "out", label: "Output", icon: "doc" },
  { id: "set", label: "Setup", icon: "sliders" },
];

export const JSPDF_URL =
  "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
