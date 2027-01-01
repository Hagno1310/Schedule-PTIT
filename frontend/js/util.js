/* Hang so, icon, tien ich thoi gian/tiet hoc */

const el = (id) => document.getElementById(id);
/* ---------------- Constants & helpers ---------------- */
const DAYS = [
  { thu: 2, label: "Thứ 2", short: "Mon" },
  { thu: 3, label: "Thứ 3", short: "Tue" },
  { thu: 4, label: "Thứ 4", short: "Wed" },
  { thu: 5, label: "Thứ 5", short: "Thu" },
  { thu: 6, label: "Thứ 6", short: "Fri" },
  { thu: 7, label: "Thứ 7", short: "Sat" },
];
const THU_NAME = [
  "CN",
  "",
  "Thứ 2",
  "Thứ 3",
  "Thứ 4",
  "Thứ 5",
  "Thứ 6",
  "Thứ 7",
  "CN",
];
const thuShort = (thu) => (thu === 8 ? "CN" : "T" + thu);
const KIP_STARTS = new Set([1, 4, 7, 10, 13]);
const SVG = (p) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const IC = {
  tag: SVG(
    '<path d="M20.6 13.4 12 22l-9-9V4h9z"/><circle cx="7.5" cy="7.5" r="1.1"/>',
  ),
  clock: SVG('<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>'),
  pin: SVG(
    '<path d="M12 21s-6.5-5.3-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.7 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/>',
  ),
  user: SVG(
    '<circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  ),
  calendar: SVG(
    '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  ),
  users: SVG(
    '<circle cx="9" cy="8" r="3.2"/><path d="M2.8 19.6a6.2 6.2 0 0 1 12.4 0"/><path d="M16.4 5.2a3.2 3.2 0 0 1 0 5.9M21.6 19.6a6.2 6.2 0 0 0-3.8-5.5"/>',
  ),
  swap: SVG('<path d="M4 8h13M14 5l3 3-3 3M20 16H7M10 13l-3 3 3 3"/>'),
};

// "Mạng máy tính" -> "mang may tinh": gõ không dấu vẫn tìm ra
const noAccent = (s) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
const pad = (n) => String(n).padStart(2, "0");
function tietStart(t) {
  const m = 7 * 60 + (t - 1) * 60;
  return pad(Math.floor(m / 60)) + ":" + pad(m % 60);
}
function tietEnd(t) {
  const m = 7 * 60 + (t - 1) * 60 + 50;
  return pad(Math.floor(m / 60)) + ":" + pad(m % 60);
}
function rangeTime(tbd, st) {
  return tietStart(tbd) + "–" + tietEnd(tbd + st - 1);
}
function tietLabel(tbd, st) {
  return st > 1 ? `Tiết ${tbd}–${tbd + st - 1}` : `Tiết ${tbd}`;
}
function tietShort(tbd, st) {
  return st > 1 ? `tiết ${tbd}–${tbd + st - 1}` : `tiết ${tbd}`;
}
function weekLabel(w) {
  if (!w || !w.length) return "Cả kỳ";
  // [1,2,3,7,8] -> "Tuần 1–3, 7–8"
  const runs = [];
  for (const x of w) {
    const r = runs[runs.length - 1];
    if (r && x === r[1] + 1) r[1] = x;
    else runs.push([x, x]);
  }
  return "Tuần " + runs.map(([a, b]) => (a === b ? a : a + "–" + b)).join(", ");
}
function esc(s) {
  return String(s == null ? "" : s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
}
