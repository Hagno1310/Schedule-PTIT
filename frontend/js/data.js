/* Nguon du lieu: API > nhung san; cac chi muc dung chung */
const SCHEDULE_DATA = window.__SCHEDULE__ || window.EMBEDDED_SCHEDULE || null;

const DATA = SCHEDULE_DATA || {
  meta: {},
  filters: { khoa: [], nganh: [], lop: [] },
  courses: [],
};
const COURSES = DATA.courses;
const byId = Object.fromEntries(COURSES.map((c) => [c.id, c]));
const allSessions = (c) => [...c.lt, ...c.th.flatMap((g) => g.sessions)];
const WEEKDATES = (DATA.meta && DATA.meta.weekDates) || {};
function dayDateStr(thu, w) {
  const iso = WEEKDATES[w];
  if (!iso) return null;
  const dt = new Date(iso + "T00:00:00");
  dt.setDate(dt.getDate() + (thu - 2));
  return pad(dt.getDate()) + "/" + pad(dt.getMonth() + 1);
}
function weekStartDM(w) {
  const iso = WEEKDATES[w];
  return iso ? iso.split("-")[2] + "/" + iso.split("-")[1] : null;
}
let MAXTIET = 12,
  MAXWEEK = 1;
for (const c of COURSES)
  for (const s of allSessions(c)) {
    MAXTIET = Math.max(MAXTIET, s.tietBD + s.soTiet - 1);
    for (const w of s.tuan || []) MAXWEEK = Math.max(MAXWEEK, w);
  }
