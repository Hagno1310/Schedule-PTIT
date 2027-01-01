/* Nguon du lieu: API > nhung san; cac chi muc dung chung */
const SCHEDULE_DATA = window.__SCHEDULE__ || window.EMBEDDED_SCHEDULE || null;

const DATA = SCHEDULE_DATA || {
  meta: {},
  filters: { khoa: [], nganh: [], lop: [] },
  courses: [],
};
const COURSES = DATA.courses;
const byId = Object.fromEntries(COURSES.map((c) => [c.id, c]));
/* ---------------- Mã ngành ----------------
   2 chữ = cả ngành (CC). 4 chữ = ngành + chuyên ngành (CCPM, CCHT): môn chung giữa các chuyên
   ngành cùng ngành thì đăng ký lẫn nhóm của nhau được. "VT-HK" = lớp ghép của hai ngành.
   Để trống = môn chung toàn khóa (Tiếng Anh), theo đúng hệ.
   Riêng CT** là hệ Tài năng + ngành (CTCN, CTVT) nên không phải chuyên ngành của nhau. */
const nganhCha = (n) => (n.length === 4 && !n.startsWith("CT") ? n.slice(0, 2) : "");
const maNganh = (c) => (c.nganh ? c.nganh.split("-") : []);
const nganhInfo = {}; // "khoa|ma" -> { mon: các mã môn của chính mã đó, he }
const nganhCo = (khoa, n) => (nganhInfo[khoa + "|" + n] ||= { mon: new Set(), he: new Set(), con: new Set() });
for (const c of COURSES)
  for (const n of maNganh(c)) {
    for (const x of [n, nganhCha(n)]) if (x) nganhCo(c.khoa, x).he.add(c.he);
    nganhCo(c.khoa, n).mon.add(c.maMon);
    if (nganhCha(n)) nganhCo(c.khoa, nganhCha(n)).con.add(n);
  }
function thuocNganh(c, n) {
  const ma = maNganh(c),
    info = nganhInfo[c.khoa + "|" + n];
  if (!info) return false;
  if (!ma.length) return info.he.has(c.he);
  const cha = nganhCha(n);
  return ma.some(
    (m) =>
      m === n || // đúng mã
      nganhCha(m) === n || // chọn cả ngành -> gồm mọi chuyên ngành
      (cha && (m === cha || (nganhCha(m) === cha && info.mon.has(c.maMon)))), // môn của ngành, môn chung
  );
}
/* Các mã ngành có trong một khóa (mọi khóa nếu để trống), kèm mã ngành cha khi có từ 2 chuyên ngành */
function nganhList(khoa) {
  const out = new Set();
  for (const k in nganhInfo) {
    const [kh, n] = k.split("|");
    if ((!khoa || kh === khoa) && (nganhInfo[k].mon.size || nganhInfo[k].con.size > 1)) out.add(n);
  }
  return [...out].sort();
}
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
    if (s.thu === 8 && DAYS.length < 7)
      DAYS.push({ thu: 8, label: "CN", short: "Sun" }); // chỉ thêm cột khi kỳ có buổi Chủ nhật
    MAXTIET = Math.max(MAXTIET, s.tietBD + s.soTiet - 1);
    for (const w of s.tuan || []) MAXWEEK = Math.max(MAXWEEK, w);
  }
document.documentElement.style.setProperty("--days", DAYS.length);
