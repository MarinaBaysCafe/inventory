/** Guesses an item's category from its name, using your own items and the paper forms. */
import { SEED } from "../data/seed.js";

const PAPER = Object.entries(SEED).flatMap(([loc, text]) => {
  let cat = "General";
  return text.split("\n").flatMap((l) => (l[0] === "#" ? ((cat = l.slice(2)), []) : [{ name: l, cat, locs: [loc] }]));
});
const SKIP = new Set(["ss", "in", "of", "for", "small", "medium", "large", "big", "prod", "pack", "box", "g", "kg", "ml", "l", "oz"]);
const words = (s) => s.toLowerCase().split(/[^a-z]+/).filter((w) => w && !SKIP.has(w)).map((w) => w.replace(/s$/, ""));

export function guessCat(name, items = [], locs = []) {
  const n = String(name).trim().toLowerCase();
  const w = words(n);
  if (!w.length) return "General";
  const known = [...items, ...PAPER].filter((k) => k.cat !== "General");
  const here = (k) => k.locs.some((l) => locs.includes(l));
  const exact = known.filter((k) => k.name.toLowerCase() === n);
  if (exact.length) return (exact.find(here) || exact[0]).cat;
  const freq = {};
  for (const k of known) for (const x of new Set(words(k.name))) freq[x] = (freq[x] || 0) + 1;
  const score = {};
  for (const k of known) {
    const kw = words(k.name);
    let s = 0;
    for (const x of w) if (kw.includes(x)) s += (x === w.at(-1) ? 2 : 1) / Math.sqrt(freq[x]);
    if (s) score[k.cat] = (score[k.cat] || 0) + s * s * (here(k) ? 2 : 1);
  }
  return Object.entries(score).sort((a, b) => b[1] - a[1])[0]?.[0] || "General";
}
