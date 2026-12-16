/** Dates are plain "YYYY-MM-DD" strings in local time. */
const p = (n) => String(n).padStart(2, "0");

export const toKey = (d) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
export const todayKey = () => toKey(new Date());
export const isKey = (k) => /^\d{4}-\d{2}-\d{2}$/.test(k || "");

export function fromKey(k) {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function shiftDay(k, n) {
  const d = fromKey(k);
  d.setDate(d.getDate() + n);
  return toKey(d);
}
export const fmtMDY = (k) => {
  const [y, m, d] = k.split("-");
  return `${m}/${d}/${y}`;
};
export const fmtWeekday = (k) => fromKey(k).toLocaleDateString(undefined, { weekday: "long" });
export const fmtShort = (k) =>
  fromKey(k).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
export const fmtDM = (k) => fromKey(k).toLocaleDateString(undefined, { month: "short", day: "numeric" });
export const relDays = (n) =>
  n == null ? "" : n < 0 ? `${-n} day${n === -1 ? "" : "s"} ago` : n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
