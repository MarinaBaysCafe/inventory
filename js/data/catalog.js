/**
 * First-run catalog, built from the old paper lists in seed.js.
 * Units are GUESSED from the name and every item is flagged `chk` so the
 * Items tab can walk you through confirming them. Same item on two sheets
 * becomes one item kept at two places.
 */
import { SEED } from "./seed.js";
import { LOCS } from "../config.js";
import { uid } from "../lib/num.js";

const RULES = [
  [/\(prod\)|chopped|minced/, "kg"],
  [/\beggs?\b/, "tray"],
  [/in can|jelly/, "can"],
  [/cup|lid|straw|ziplock|bag|gloves|box|tissue|rags|parchment|liner|sponge|scrub|band aid|sachet|hinge/, "pack"],
  [/syrup|sauce|vinegar|oil|milk|cream|essence|ketchup|mayo|sriracha|soy|sprite|lysol|zonrox|alcohol|extract|colouring|base|olein/, "bottle"],
  [/chicken|beef|wings|fries|meatball|bolognese|cheese|butter|garlic|onion|pepper|lettuce|tomato|celery|carrot|lemon|kalamansi|chili|spring|noodle|pasta|sugar|powder|flour|apf|starch|rice|salt|crumbs|chips|beans|coins|bar$|seeds|leaves|flakes|pesto|spread|nachos|tapioca|tea|paprika|cocoa|pearl|filling|bread/, "kg"],
];
const guessUnit = (n) => RULES.find(([re]) => re.test(n.toLowerCase()))?.[1] || "pc";

export function buildSeed() {
  const map = new Map();
  for (const [sheet, text] of Object.entries(SEED)) {
    let cat = "General";
    for (const line of text.split("\n")) {
      const x = line.trim();
      if (!x) continue;
      if (x[0] === "#") { cat = x.slice(1).trim() || "General"; continue; }
      let it = map.get(x.toLowerCase());
      if (!it) {
        it = { id: uid(), name: x, cat, unit: guessUnit(x), pack: null, locs: [], min: 0, max: 0, shelf: 0, serv: 0, supplier: "", chk: true, had: false };
        map.set(x.toLowerCase(), it);
      }
      if (!it.locs.includes(sheet)) it.locs.push(sheet);
    }
  }
  const items = [...map.values()];
  items.forEach((it) => it.locs.sort((a, b) => LOCS.findIndex((l) => l.id === a) - LOCS.findIndex((l) => l.id === b)));
  const by = (n) => items.find((i) => i.name.toLowerCase() === n.toLowerCase());

  // Rough starting estimates. Edit them in Items / Make.
  const fries = by("Fries (pack)");
  if (fries) { fries.unit = "kg"; fries.serv = 6; }
  const chicken = by("Chicken breast (box)");
  if (chicken) { chicken.unit = "kg"; chicken.pack = { name: "box", qty: 10 }; }

  const recipes = [];
  const add = (name, servings, ings, makes, yld) => {
    const ingredients = ings.map(([n, q]) => ({ item: by(n)?.id, qty: q })).filter((g) => g.item);
    if (ingredients.length !== ings.length) return;
    recipes.push({ id: uid(), name, servings, ingredients, makes: makes ? by(makes)?.id || "" : "", yield: yld || 0, loc: "kitchen", sample: true });
  };
  add("Fries serving", 6, [["Fries (pack)", 1]]);
  add("Chicken tenders", 8, [["Marinated chicken breast (prod) (for tenders)", 1]]);
  add("Marinate chicken for tenders", 0, [["Chicken breast (box)", 5]], "Marinated chicken breast (prod) (for tenders)", 5);

  return { items, recipes };
}
