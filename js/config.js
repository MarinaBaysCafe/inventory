/** App-wide constants. Nothing in here touches the DOM. */
export const STORAGE_KEY = "cafe_inventory_v3";

export const LOCS = [
  { id: "stock", name: "Stockroom" },
  { id: "kitchen", name: "Kitchen" },
  { id: "bar", name: "Bar" },
];
export const LOC_BY_ID = Object.fromEntries(LOCS.map((l) => [l.id, l]));
export const locName = (id) => LOC_BY_ID[id]?.name || id;

export const UNITS = ["pc", "pack", "box", "bottle", "can", "bag", "tray", "kg", "g", "L", "ml"];

export const TABS = [
  { id: "home", label: "Home", icon: "home" },
  { id: "stock", label: "Stock", icon: "box" },
  { id: "make", label: "Recipes", icon: "pot" },
  { id: "rep", label: "Reports", icon: "doc" },
  { id: "items", label: "Setup", icon: "sliders" },
];
