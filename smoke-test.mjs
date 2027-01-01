// Kiem tra nhanh: nap toan bo module frontend trong DOM gia lap, bat loi cu phap/thieu bien.
// Chay: node smoke-test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// DOM gia lap toi thieu: moi thuoc tinh deu tra ve mot proxy vua goi duoc vua lay tiep duoc
const mk = () => new Proxy(function(){}, {
  get: (t, k) => {
    if (k === Symbol.toPrimitive) return () => 0;
    if (k === 'length') return 0;
    if (k === 'then') return undefined;
    if (['clientWidth','clientHeight','offsetWidth','offsetHeight','innerHeight','innerWidth'].includes(k)) return 800;
    if (k === 'forEach' || k === 'map') return (f) => [];
    return mk();
  },
  set: () => true,
  apply: () => mk(),
});
const g = {
  console, location: { protocol: 'http:', hash: '', pathname: '/', search: '', origin: 'http://localhost', reload: () => {} },
  history: { replaceState: () => {}, pushState: () => {} }, performance,
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  document: new Proxy({}, { get: (t,k) => k === 'getElementById' || k === 'querySelector' ? (() => mk()) : mk() }),
  window: {}, navigator: { userAgent: 'node' }, setTimeout, clearTimeout, fetch: () => Promise.reject(),
  XMLHttpRequest: function(){ return mk(); }, getComputedStyle: () => mk(),
  URL: { createObjectURL: () => '', revokeObjectURL: () => {} },
  Image: function(){}, alert: () => {}, requestAnimationFrame: (f)=>{},
};
g.addEventListener = () => {}; g.removeEventListener = () => {};
g.window = g; g.globalThis = g;
const ctx = vm.createContext(g);
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'frontend', 'js') + path.sep;
const files = ['embedded-data','util','data','state','plans','modal','palette','tray','board','warnings','suggest','compare','export','import','main'];
for (const f of files) {
  try { vm.runInContext(fs.readFileSync(dir + f + '.js', 'utf8'), ctx, { filename: f + '.js' }); }
  catch (e) { console.log('LOI o ' + f + '.js: ' + e.message); process.exit(1); }
}
const info = vm.runInContext('[COURSES.length, DATA.meta.semester, typeof renderBoard, typeof openDkgdModal, typeof openSuggestModal, typeof exportICS, typeof renderWarnings, typeof switchPlan]', ctx);
console.log('Nap du', files.length, 'file, khong loi. Hoc phan:', info[0], '| hoc ky:', info[1]);
console.log('Ham co san:', info.slice(2).join(', '));

// --- Kiem tra logic moi: bo xep lich, canh bao mem, link chia se ---
const run = (code) => vm.runInContext(code, ctx);
const monList = run(`[...new Set(COURSES.map(c => c.maMon))].slice(0, 6)`);
const res = run(`
  const r = sgSolve(${JSON.stringify(monList)}, "days");
  const picks = r.best.picks.filter(p => !p.skip);
  const ss = picks.flatMap(p => p.sessions);
  let clash = 0;
  for (let i = 0; i < ss.length; i++)
    for (let j = i + 1; j < ss.length; j++) if (overlap(ss[i], ss[j])) clash++;
  state.added = picks.map(p => ({ id: p.id, to: p.to }));
  const blocks = currentBlocks(0);
  [picks.length, clash, blocks.filter(b => b.conflict).length, r.best.sc.days,
   softWarnings().length, shareHash()]
`);
const [nPick, clash, blockClash, days, nWarn, hash] = res;
if (clash || blockClash) { console.log('LOI: bo xep ra lich bi trung', clash, blockClash); process.exit(1); }
if (!/^#s=.+~?/.test(hash)) { console.log('LOI: link chia se sai dinh dang:', hash); process.exit(1); }
// tim khong dau; doi nhom cung mon thay vi xep ca hai
if (run('noAccent("Mạng Đồ thị")') !== 'mang do thi') { console.log('LOI: noAccent'); process.exit(1); }
const swap = run(`(() => {
  const old = state.added, mk = (nhom, tietBD) => ({ id: "_s-" + nhom, maMon: "_s", ten: "s", nhom, khoa: "", nganh: "", lop: [], gv: [], th: [], lt: [{ thu: 2, tietBD, soTiet: 2, tuan: [1] }] });
  const t = [mk("01", 1), mk("02", 2)]; COURSES.push(...t); t.forEach(c => byId[c.id] = c);
  state.added = []; addCourse("_s-01"); addCourse("_s-02");
  const r = state.added.map(a => a.id).join();
  COURSES.splice(-2); t.forEach(c => delete byId[c.id]); state.added = old; return r;
})()`);
if (swap !== '_s-02') { console.log('LOI: doi nhom phai thay nhom cu', swap); process.exit(1); }
// khong uu tien: bo it mon nhat; co uu tien: bo mon cuoi. a trung b va c, b khong trung c
const skipOf = (flat) => run(`(() => {
  const mk = (m, tietBD, soTiet) => ({ id: m, maMon: m, ten: m, khoa: "", nganh: "", lop: [], th: [], lt: [{ thu: 2, tietBD, soTiet, tuan: [1] }] });
  const t = [mk("_a", 1, 4), mk("_b", 1, 2), mk("_c", 3, 2)];
  COURSES.push(...t);
  const r = sgSolve(["_b", "_a", "_c"], "days", null, new Map([["_b", 0], ["_a", ${flat ? 0 : 1}], ["_c", ${flat ? 0 : 2}]]));
  COURSES.splice(-3);
  return r.best.picks.filter(p => p.skip).map(p => p.maMon).join();
})()`);
if (skipOf(true) !== '_a') { console.log('LOI: khong uu tien phai bo it mon nhat', skipOf(true)); process.exit(1); }
// ma nganh: CCPM gom mon cua nganh CC + nhom CCHT cua mon chung, khong lay mon rieng cua CCHT
const ng = run(`(() => {
  const mk = (id, nganh, maMon, he = "A") => ({ id, nganh, maMon, khoa: "_k", he });
  const t = [mk("1", "CCPM", "x"), mk("2", "CCHT", "x"), mk("3", "CCHT", "y"), mk("4", "CC", "z"), mk("5", "VT-HK", "x"), mk("6", "", "av"), mk("7", "", "av", "B"), mk("8", "CTCN", "x"), mk("9", "CTVT", "x")];
  for (const c of t) for (const n of maNganh(c)) {
    for (const x of [n, nganhCha(n)]) if (x) nganhCo("_k", x).he.add(c.he);
    nganhCo("_k", n).mon.add(c.maMon); if (nganhCha(n)) nganhCo("_k", nganhCha(n)).con.add(n);
  }
  const r = ["CCPM", "CC", "HK", "CTCN"].map(n => t.filter(c => thuocNganh(c, n)).map(c => c.id).join(""));
  for (const k in nganhInfo) if (k.startsWith("_k|")) delete nganhInfo[k];
  return r.join();
})()`);
if (ng !== '1246,12346,56,68') { console.log('LOI: loc ma nganh', ng); process.exit(1); }
// uu tien buoi: cung so ngay thi chon nhom dung buoi
const buoi = (b) => run(`(() => {
  const mk = (nhom, tietBD) => ({ id: "_d-" + nhom, maMon: "_d", ten: "d", nhom, khoa: "", nganh: "", lop: [], th: [], lt: [{ thu: 2, tietBD, soTiet: 3, tuan: [1] }] });
  COURSES.push(mk("s", 1), mk("c", 7));
  const r = sgSolve(["_d"], "days", null, null, "${b}");
  COURSES.splice(-2);
  return r.best.picks[0].id + r.best.sc.off;
})()`);
if (buoi('sang') !== '_d-s0' || buoi('chieu') !== '_d-c0') { console.log('LOI: uu tien buoi', buoi('sang'), buoi('chieu')); process.exit(1); }
// tiet trong: tinh theo tung tuan, bo buoi online, khac tuan thi khong tinh la cho
const gap = (...ss) => run(`sgMetrics([{ sessions: ${JSON.stringify(ss.map(([tietBD, soTiet, tuan, online]) => ({ thu: 2, tietBD, soTiet, tuan, online: !!online })))} }]).gaps`);
const gaps = [gap([1, 2, [1]], [5, 2, [1]]), gap([1, 2, [1]], [5, 2, [2]]), gap([1, 2, [1]], [13, 2, [1], true]), gap([1, 2, [1, 2]], [4, 2, [1]])];
if (gaps.join() !== '2,0,0,0.5') { console.log('LOI: tinh tiet trong sai', gaps); process.exit(1); }
console.log(`Goi y xep ${nPick}/${monList.length} mon, 0 trung lich, ${days} ngay den truong; canh bao mem: ${nWarn}`);
console.log('Link chia se:', hash.slice(0, 70) + (hash.length > 70 ? '…' : ''));
