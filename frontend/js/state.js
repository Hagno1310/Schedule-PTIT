/* Trang thai da chon, phat hien trung lich, them/bot hoc phan */
/* ---------------- State ---------------- */
// Mỗi học kỳ lưu riêng: mã lớp HP (maMon-nhom) trùng nhau giữa các kỳ.
// HK1 2026-2027 giữ khóa cũ để không mất lịch người dùng đã xếp.
const LS_KEY =
  "ptit-schedule-v1" +
  (DATA.meta.slug && DATA.meta.slug !== "hk1-2026-2027" ? "-" + DATA.meta.slug : "");
let state = load();
let viewWeek = 0; // Mặc định mở vào "Tất cả tuần"
function load() {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY)) || { added: [] };
  } catch (e) {
    return { added: [] };
  }
}
function save() {
  // state.added luon la "phuong an" dang mo -> dong bo nguoc vao state.plans
  if (state.plans && state.plans[state.cur]) {
    state.plans[state.cur].added = state.added;
  }
  localStorage.setItem(LS_KEY, JSON.stringify(state));
}
const isAdded = (id) => state.added.some((a) => a.id === id);
const addedEntry = (id) => state.added.find((a) => a.id === id);

/* ---------------- Conflict logic (week-aware) ---------------- */
function overlap(a, b) {
  if (a.thu !== b.thu) return false;
  if (!(a.tietBD < b.tietBD + b.soTiet && b.tietBD < a.tietBD + a.soTiet))
    return false;
  const wa = a.tuan || [],
    wb = b.tuan || [];
  if (wa.length && wb.length) {
    const S = new Set(wa);
    if (!wb.some((w) => S.has(w))) return false;
  }
  return true;
}
function placedSessions(excludeId) {
  const out = [];
  for (const a of state.added) {
    if (a.id === excludeId) continue;
    const c = byId[a.id];
    if (!c) continue;
    for (const s of c.lt) out.push(s);
    if (c.th.length) {
      const g = c.th.find((g) => g.to === a.to) || c.th[0];
      for (const s of g.sessions) out.push(s);
    }
  }
  return out;
}
function courseStatus(c) {
  if (isAdded(c.id)) return { state: "added" };
  const placed = placedSessions(null);
  if (c.lt.some((s) => placed.some((p) => overlap(s, p))))
    return { state: "conflict", reason: "LT" };
  if (c.th.length) {
    const free = c.th.find(
      (g) => !g.sessions.some((s) => placed.some((p) => overlap(s, p))),
    );
    if (!free) return { state: "conflict", reason: "TH" };
    return { state: "ok", to: free.to };
  }
  return { state: "ok", to: null };
}


/* ---------------- Add / remove ---------------- */
function toggleCourse(id) {
  isAdded(id) ? removeCourse(id) : addCourse(id);
}
function addCourse(id) {
  if (isAdded(id)) return;
  const c = byId[id];
  if (!c) return;
  const st = courseStatus(c);
  if (st.state === "conflict") return;
  state.added.push({ id, to: st.to });
  save();
  renderAll();
}
function removeCourse(id) {
  state.added = state.added.filter((a) => a.id !== id);
  save();
  renderAll();
  closePop();
}
function setTo(id, to) {
  const a = addedEntry(id);
  if (a) {
    a.to = to;
    save();
    renderAll();
  }
}
function renderAll() {
  renderPlans();
  renderPalette();
  renderTray();
  renderWarnings(); // chạy trước renderBoard: banner đổi chiều cao thì lưới mới đo đúng
  renderBoard();
}
