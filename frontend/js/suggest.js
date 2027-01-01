/* Goi y tu xep lich: chon mon -> thu moi to hop nhom/to TH khong trung, chon ban tot nhat */

const ALL_WEEKS = Array.from({ length: MAXWEEK }, (_, i) => i + 1);
const SG_MS = 1200; // tran thoi gian (ms) - dung lai va tra ban tot nhat tim duoc

/* Moi mon -> cac lua chon (moi nhom x moi to TH). Them lua chon "bo qua" o cuoi
   de luon co loi giai, va bao duoc mon nao khong nhet vua. */
function sgMatch(c, f) {
  return (
    (!f || !f.khoa || c.khoa === f.khoa) &&
    (!f || !f.nganh || thuocNganh(c, f.nganh)) &&
    (!f || !f.lop || c.lop.includes(f.lop))
  );
}

/* Buoi hoc dang bitmask de so trung nhanh (tiet va tuan deu < 31) - tuong duong overlap() */
const sgCell = (s) => ({
  thu: s.thu,
  tiet: ((1 << s.soTiet) - 1) << s.tietBD,
  tuan: s.tuan.length ? s.tuan.reduce((m, w) => m | (1 << w), 0) : -1,
  day: s.online ? 0 : 1,
  early: s.tietBD === 1 ? 1 : 0,
});
const sgHit = (a, b) => (a.tiet & b.tiet) !== 0 && (a.tuan & b.tuan) !== 0;

function sgOptions(maMon, f) {
  const options = [],
    same = new Map();
  for (const c of COURSES) {
    if (c.maMon !== maMon || !sgMatch(c, f)) continue;
    const groups = c.th.length ? c.th : [null];
    for (const g of groups) {
      const sessions = [...c.lt, ...(g ? g.sessions : [])];
      if (!sessions.length) continue;
      const o = { id: c.id, to: g ? g.to : null, c, sessions, cells: sessions.map(sgCell), alt: [] };
      // nhom hoc trung het gio (chi khac phong/GV) thi thay the duoc cho nhau -> chi thu mot nhom
      const key = JSON.stringify(o.cells.map((x) => Object.values(x).join()).sort());
      if (same.has(key)) same.get(key).alt.push(o);
      else {
        same.set(key, o);
        options.push(o);
      }
    }
  }
  options.push({ skip: true, maMon, sessions: [], cells: [] });
  return { maMon, options };
}

/* Tiết trống = số tiết ngồi chờ ở trường, trung bình mỗi tuần có học.
   Phải tính theo TỪNG TUẦN (các buổi khác tuần không ở cạnh nhau) và bỏ buổi online. */
function sgMetrics(picks) {
  const days = new Set(),
    early = new Set(),
    slots = {}; // tuan*10+thu -> bitmask tiet
  const weeks = new Set();
  for (const p of picks)
    for (const s of p.sessions) {
      if (s.tietBD === 1) early.add(s.thu);
      if (s.online) continue;
      days.add(s.thu);
      const mask = ((1 << s.soTiet) - 1) << s.tietBD;
      for (const w of s.tuan.length ? s.tuan : ALL_WEEKS) {
        weeks.add(w);
        slots[w * 10 + s.thu] |= mask;
      }
    }
  let gaps = 0;
  for (const k in slots) {
    let m = slots[k];
    m >>>= 31 - Math.clz32(m & -m); // bo cac tiet trong truoc buoi dau
    for (let hi = 31 - Math.clz32(m); hi >= 0; hi--) if (!((m >> hi) & 1)) gaps++;
  }
  return {
    skips: picks.filter((p) => p.skip).length,
    days: days.size,
    early: early.size,
    gaps: weeks.size ? Math.round((gaps / weeks.size) * 10) / 10 : 0,
  };
}

/* prio: Map maMon -> hang uu tien (0 = cao nhat). Bo mon uu tien cao bi phat nang hon
   nen bo xep lich se uu tien giu mon dau danh sach, bo dan tu cuoi len. */
function sgSkipCost(picks, prio) {
  let c = 0;
  const n = prio ? prio.size : 0;
  for (const p of picks) {
    if (!p.skip) continue;
    const rank = prio && prio.has(p.maMon) ? prio.get(p.maMon) : n;
    c += 10000 + 2000 * (n - rank);
  }
  return c;
}

/* Buổi học muốn ưu tiên. Sáng = xong trước 13:00 (hết tiết 6), chiều = tiết 6–12.
   off = môn có buổi đến trường nằm ngoài buổi đó (online không tính). */
const SG_BUOI = { sang: [1, 6, "sáng"], chieu: [6, 12, "chiều"] };
const sgOff = (p, buoi) =>
  buoi &&
  p.sessions.some(
    (s) =>
      !s.online &&
      (s.tietBD < SG_BUOI[buoi][0] || s.tietBD + s.soTiet - 1 > SG_BUOI[buoi][1]),
  )
    ? 1
    : 0;
// Điểm phạt mỗi môn lệch buổi: 9 < 10 (điểm nhỏ nhất của một ngày) nên không đổi lấy thêm ngày đến trường.
// Đã thử 30 và 60 trên 134 ngành: thêm rất ít môn đúng buổi mà tốn thêm ngày.
const SG_WOFF = 9;

function sgScore(picks, criterion, prio, buoi) {
  const m = sgMetrics(picks);
  const base = sgSkipCost(picks, prio);
  if (criterion === "early") m.total = base + 100 * m.early + 10 * m.days + m.gaps;
  else if (criterion === "compact") m.total = base + 10 * m.gaps + 20 * m.days;
  else m.total = base + 100 * m.days + m.gaps + (buoi === "sang" ? 0 : 2 * m.early); // "days"
  m.off = picks.reduce((n, p) => n + sgOff(p, buoi), 0);
  m.total += m.off * SG_WOFF;
  return m;
}

// ponytail: quay lui (backtracking) co cat nhanh + tran thoi gian; voi >15 mon se dung som
// va tra cac ban tot nhat tim duoc. Neu can toi uu that su thi doi sang CP-SAT/ILP chay o backend.
const SG_KEEP = 8; // giu bao nhieu phuong an khac nhau de nguoi dung lat xem

function sgKey(picks) {
  return picks
    .map((p) => (p.skip ? "-" : p.id + "/" + (p.to || "")))
    .sort()
    .join("|");
}

function sgSolve(mons, criterion, f, prio, buoi) {
  const list = mons
    .map((m) => sgOptions(m, f))
    .filter((o) => o.options.length > 1);
  list.sort((a, b) => a.options.length - b.options.length);
  for (const l of list) for (const o of l.options) o.off = sgOff(o, buoi) * SG_WOFF;
  const t0 = performance.now();
  let nodes = 0,
    stopped = false;
  const sols = [], // top-K, sap xep theo diem tang dan
    seen = new Set();
  const worst = () => (sols.length ? sols[sols.length - 1].sc.total : Infinity);
  prio = prio || new Map(mons.map((m, i) => [m, i])); // mac dinh: thu tu truyen vao
  const keep = (sc) => {
    const key = sgKey(picks);
    if (seen.has(key)) return;
    if (sols.length >= SG_KEEP && sc.total >= worst()) return;
    seen.add(key);
    sols.push({ picks: picks.slice(), sc, key });
    sols.sort((a, b) => a.sc.total - b.sc.total);
    if (sols.length > SG_KEEP) seen.delete(sols.pop().key);
  };
  const picks = [],
    used = Array.from({ length: 9 }, () => []), // buoi da xep, gom theo Thu (2..8)
    nDay = new Array(9).fill(0), // so buoi den truong / buoi tiet 1 moi Thu
    nEarly = new Array(9).fill(0);
  const wDay = criterion === "early" ? 10 : criterion === "compact" ? 20 : 100,
    wEarly = criterion === "early" ? 100 : criterion === "compact" || buoi === "sang" ? 0 : 2;
  const skipCost = (o) =>
    10000 + 2000 * (prio.size - (prio.has(o.maMon) ? prio.get(o.maMon) : prio.size));
  // diem tang them (ngay moi + buoi tiet 1 moi) neu chon o luc nay
  const added = (o) => {
    let d = 0,
      e = 0;
    for (const c of o.cells) {
      if (c.day && !nDay[c.thu]) d |= 1 << c.thu;
      if (c.early && !nEarly[c.thu]) e |= 1 << c.thu;
    }
    let n = o.off;
    for (; d; d &= d - 1) n += wDay;
    for (; e; e &= e - 1) n += wEarly;
    return n;
  };
  // cost = can duoi cua diem (chi tang dan) -> vuot ban kem nhat dang giu thi cat nhanh.
  // Duyet theo muc: moi vong chi xet cost <= cap, roi noi cap -> lich it ngay luon duoc xet truoc,
  // het gio giua chung van co ban tot.
  let cap = 0,
    done = -1, // muc da duyet xong o vong truoc
    over = Infinity; // cost nho nhat vua bi cap chan
  function rec(i, cost) {
    if (stopped) return;
    if ((++nodes & 1023) === 0 && performance.now() - t0 > SG_MS) stopped = true;
    if (i === list.length) {
      if (cost > done) keep(sgScore(picks, criterion, prio, buoi));
      return;
    }
    const next = [];
    for (const o of list[i].options)
      if (!o.cells.some((c) => used[c.thu].some((u) => sgHit(c, u))))
        next.push([cost + (o.skip ? skipCost(o) : added(o)), o]);
    next.sort((a, b) => a[0] - b[0]); // thu nhom re nhat truoc -> som co ban tot de cat nhanh
    for (const [c, o] of next) {
      if (stopped || (sols.length >= SG_KEEP && c >= worst())) return;
      if (c > cap) {
        over = Math.min(over, c);
        return; // da sap tang dan -> phan con lai cung vuot
      }
      picks.push(o);
      for (const x of o.cells) {
        used[x.thu].push(x);
        nDay[x.thu] += x.day;
        nEarly[x.thu] += x.early;
      }
      rec(i + 1, c);
      for (const x of o.cells) {
        used[x.thu].pop();
        nDay[x.thu] -= x.day;
        nEarly[x.thu] -= x.early;
      }
      picks.pop();
    }
  }
  while (!stopped) {
    over = Infinity;
    rec(0, 0);
    if (over === Infinity || (sols.length >= SG_KEEP && over >= worst())) break;
    done = cap;
    cap = Math.max(over, cap + wDay);
  }
  return {
    best: sols[0] || null,
    sols,
    nodes,
    stopped,
    ms: Math.round(performance.now() - t0),
    list,
  };
}

/* ---------------- Giao dien ---------------- */

/* Danh sach mon (gom theo ma mon) va danh sach lop, theo bo loc rieng cua modal */
function sgMonList(f) {
  const seen = new Set(),
    out = [];
  for (const c of COURSES) {
    if (!sgMatch(c, f) || seen.has(c.maMon)) continue;
    seen.add(c.maMon);
    out.push({ maMon: c.maMon, ten: c.ten, soTC: c.soTC });
  }
  return out.sort((a, b) => a.ten.localeCompare(b.ten, "vi"));
}

function sgLopList(f) {
  const pool = COURSES.filter(
    (c) => (!f.khoa || c.khoa === f.khoa) && (!f.nganh || thuocNganh(c, f.nganh)),
  );
  return [...new Set(pool.flatMap((c) => c.lop))].sort((a, b) =>
    a.localeCompare(b, "vi", { numeric: true }),
  );
}

const sgOpt = (items, cur, allLabel) =>
  `<option value="">${allLabel}</option>` +
  items
    .map(
      (v) =>
        `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(v)}</option>`,
    )
    .join("");

const SG_IC = {
  days: '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  early: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
  compact: '<path d="M4 7h16v4H4zM4 15h10v4H4z"/>',
  any: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  sang: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7"/>',
  chieu: '<path d="M6.5 16a5.5 5.5 0 0 1 11 0M2.5 20h19M2.5 16H4M20 16h1.5M12 4v4M9 6l3 3 3-3"/>',
};

/* preset: mo lai tu man ket qua (nut "Chọn lại") -> giu nguyen bo loc, mon da tick, tieu chi */
function openSuggestModal(preset) {
  if (!preset || !Array.isArray(preset.order)) preset = null; // chong bi truyen nham event
  const f = preset
    ? { ...preset.f }
    : { khoa: filt.khoa, nganh: filt.nganh, lop: filt.lop };
  // order = thu tu uu tien (dau danh sach = giu bang moi gia); chosen suy ra tu order
  const order = preset
    ? [...preset.order]
    : [
        ...new Set(
          state.added
            .map((a) => byId[a.id])
            .filter(Boolean)
            .map((c) => c.maMon),
        ),
      ];
  // lịch trống mà đã biết khóa + ngành: chọn sẵn cả ngành, người dùng chỉ việc bỏ bớt.
  // Trừ môn chung toàn khóa (Tiếng Anh tùy trình độ) và khi chọn cả ngành có nhiều chuyên ngành.
  const ngInfo = nganhInfo[f.khoa + "|" + f.nganh];
  if (!preset && !order.length && ngInfo && ngInfo.con.size < 2) {
    const rieng = new Set(COURSES.filter((c) => c.nganh && sgMatch(c, f)).map((c) => c.maMon));
    order.push(...sgMonList(f).map((m) => m.maMon).filter((m) => rieng.has(m)));
  }
  const chosen = new Set(order);
  const tenOf = {};
  for (const c of COURSES) if (!tenOf[c.maMon]) tenOf[c.maMon] = c.ten;
  let criterion = (preset && preset.criterion) || "days";
  let usePrio = !!(preset && preset.usePrio); // mac dinh: cac mon ngang nhau
  let buoi = (preset && preset.buoi) || "";
  const buoiBtn = (k, ic, lb) =>
    `<button class="m-fmt ${buoi === k ? "on" : ""}" aria-pressed="${buoi === k}" data-b="${k}">${SVG(SG_IC[ic])}${lb}</button>`;

  openModal(
    `<h3>Gợi ý xếp lịch</h3>
     <p class="m-note">Chọn môn cần học — app tự tìm các nhóm không trùng giờ.</p>
     <div class="sg-bar">
       <div class="sel sel-sm"><select id="sgKhoa" aria-label="Khóa"></select></div>
       <div class="sel sel-sm"><select id="sgNganh" aria-label="Ngành"></select></div>
       <div class="sel sel-sm"><select id="sgLop" aria-label="Lớp"></select></div>
     </div>
     <div class="sg-cols">
       <div>
         <div class="sg-head">
           <span class="m-lb">Môn cần học</span>
           <span class="sg-n" id="sgCount"></span>
           <span class="sp"></span>
           <button id="sgAll">Chọn hết</button><button id="sgNone">Bỏ hết</button>
         </div>
         <div class="sg-list" id="sgList"></div>
       </div>
       <div>
         <div class="sg-head">
           <span class="m-lb">Môn đã chọn</span>
           <span class="sp"></span>
           <label class="sg-hint sg-use" title="Khi không xếp vừa hết, môn ở cuối danh sách bị bỏ trước"><input type="checkbox" id="sgUse" ${usePrio ? "checked" : ""}/>Xếp thứ tự ưu tiên</label>
         </div>
         <ol class="sg-list sg-prio" id="sgOrder"></ol>
       </div>
     </div>
     <div class="sg-head"><span class="m-lb">Buổi học</span></div>
     <div class="m-formats three">${buoiBtn("", "any", "Buổi nào cũng được")}${buoiBtn("sang", "sang", "Ưu tiên sáng")}${buoiBtn("chieu", "chieu", "Ưu tiên chiều")}</div>
     <div class="sg-head"><span class="m-lb">Tiêu chí</span></div>
     <div class="m-formats three">
       <button class="m-fmt ${criterion === "days" ? "on" : ""}" data-k="days">${SVG(SG_IC.days)}Ít ngày đến trường</button>
       <button class="m-fmt ${criterion === "early" ? "on" : ""}" data-k="early">${SVG(SG_IC.early)}Không học tiết 1</button>
       <button class="m-fmt ${criterion === "compact" ? "on" : ""}" data-k="compact">${SVG(SG_IC.compact)}Ít tiết trống</button>
     </div>
     <div class="m-foot"><button class="btn" id="mCancel">Hủy</button>
     <button class="btn primary" id="mOk">Xếp thử</button></div>`,
    true,
  );

  const boxes = () => [...el("sgList").querySelectorAll("input")];
  function count() {
    const all = boxes();
    el("sgCount").textContent =
      all.filter((b) => b.checked).length + "/" + all.length;
  }
  function fillFilters() {
    const ng = nganhList(f.khoa);
    if (!ng.includes(f.nganh)) f.nganh = "";
    el("sgKhoa").innerHTML = sgOpt(DATA.filters.khoa, f.khoa, "Tất cả khóa");
    el("sgNganh").innerHTML = sgOpt(ng, f.nganh, "Tất cả ngành");
    const lops = sgLopList(f);
    if (f.lop && !lops.includes(f.lop)) f.lop = "";
    el("sgLop").innerHTML = sgOpt(lops, f.lop, "Tất cả lớp");
  }
  function renderOrder() {
    el("sgOrder").innerHTML = order.length
      ? order
          .map(
            (m, i) =>
              `<li class="sg-pi">${usePrio ? `<b>${i + 1}</b>` : ""}<span>${esc(tenOf[m] || m)}</span>
               ${
                 usePrio
                   ? `<button data-mv="${i}" data-d="-1" title="Lên" ${i === 0 ? "disabled" : ""}>▲</button>
               <button data-mv="${i}" data-d="1" title="Xuống" ${i === order.length - 1 ? "disabled" : ""}>▼</button>`
                   : ""
               }
               <button data-rm="${esc(m)}" title="Bỏ chọn" class="x">×</button></li>`,
          )
          .join("")
      : `<div class="sg-empty">Chưa chọn môn nào.</div>`;
    el("sgOrder")
      .querySelectorAll("[data-mv]")
      .forEach(
        (b) =>
          (b.onclick = () => {
            const i = +b.dataset.mv,
              j = i + +b.dataset.d;
            if (j < 0 || j >= order.length) return;
            [order[i], order[j]] = [order[j], order[i]];
            renderOrder();
          }),
      );
    el("sgOrder")
      .querySelectorAll("[data-rm]")
      .forEach(
        (b) =>
          (b.onclick = () => {
            setChosen(b.dataset.rm, false);
            const box = boxes().find((x) => x.value === b.dataset.rm);
            if (box) box.checked = false;
            count();
          }),
      );
  }
  function setChosen(maMon, on) {
    if (on) {
      chosen.add(maMon);
      if (!order.includes(maMon)) order.push(maMon);
    } else {
      chosen.delete(maMon);
      const i = order.indexOf(maMon);
      if (i >= 0) order.splice(i, 1);
    }
    renderOrder();
  }
  // thay cả danh sách một lần: chỉ vẽ lại một lượt dù có hàng trăm môn
  function setAll(mons) {
    order.splice(0, order.length, ...mons);
    chosen.clear();
    for (const m of mons) chosen.add(m);
    boxes().forEach((b) => (b.checked = chosen.has(b.value)));
    count();
    renderOrder();
  }
  function renderList() {
    const mons = sgMonList(f);
    el("sgList").innerHTML = mons.length
      ? mons
          .map(
            (m) =>
              `<label class="sg-item"><input type="checkbox" value="${esc(m.maMon)}" ${chosen.has(m.maMon) ? "checked" : ""}/><span>${esc(m.ten)}</span><i>${m.soTC ? m.soTC + " TC" : ""}</i></label>`,
          )
          .join("")
      : `<div class="sg-empty">Không có môn nào khớp bộ lọc này.</div>`;
    boxes().forEach(
      (b) =>
        (b.onchange = () => {
          setChosen(b.value, b.checked);
          count();
        }),
    );
    count();
    renderOrder();
  }

  // đổi bộ lọc: bỏ tích môn không còn trong danh sách, vì bộ xếp lịch chỉ dùng lớp trong bộ lọc
  function refilter() {
    fillFilters();
    const co = new Set(sgMonList(f).map((m) => m.maMon));
    setAll(order.filter((m) => co.has(m)));
    renderList();
  }
  fillFilters();
  renderList();

  el("sgKhoa").onchange = (e) => {
    f.khoa = e.target.value;
    refilter();
  };
  el("sgNganh").onchange = (e) => {
    f.nganh = e.target.value;
    refilter();
  };
  el("sgLop").onchange = (e) => {
    f.lop = e.target.value;
    refilter();
  };
  el("sgUse").onchange = (e) => {
    usePrio = e.target.checked;
    renderOrder();
  };
  el("sgAll").onclick = () => {
    setAll([...new Set([...order, ...boxes().map((b) => b.value)])]);
  };
  el("sgNone").onclick = () => {
    setAll([]); // bỏ cả môn đã chọn nằm ngoài bộ lọc
  };
  el("modalBox")
    .querySelectorAll(".m-fmt")
    .forEach(
      (b) =>
        (b.onclick = () => {
          for (const x of b.parentElement.children) {
            x.classList.toggle("on", x === b);
            x.setAttribute("aria-pressed", x === b);
          }
          if (b.dataset.k) criterion = b.dataset.k;
          else buoi = b.dataset.b;
        }),
    );
  el("mCancel").onclick = closeModal;
  el("mOk").onclick = () => {
    if (!order.length) {
      showToast("Hãy chọn ít nhất một môn.");
      return;
    }
    el("mOk").textContent = "Đang xếp…";
    el("mOk").disabled = true;
    setTimeout(() => showSuggestResult([...order], criterion, f, usePrio, buoi), 20);
  };
}

function showSuggestResult(mons, criterion, f, usePrio, buoi) {
  // co uu tien: hang = vi tri trong danh sach; khong: moi mon cung hang -> bo it mon nhat
  const prio = new Map(mons.map((m, i) => [m, usePrio ? i : 0]));
  const { sols, nodes, stopped, ms } = sgSolve(mons, criterion, f, prio, buoi);
  if (!sols.length) {
    openModal(
      `<h3>Không xếp được</h3><p class="m-note">Không tìm thấy tổ hợp nào. Thử bỏ bớt môn, hoặc nới bộ lọc Khóa / Ngành / Lớp.</p>
       <div class="m-foot"><button class="btn" id="mCancel">Đóng</button>
       <button class="btn primary" id="mBack">Chọn lại</button></div>`,
    );
    el("mCancel").onclick = closeModal;
    el("mBack").onclick = () =>
      openSuggestModal({ order: mons, criterion, f, usePrio, buoi });
    return;
  }
  renderSuggestResult({ sols, nodes, stopped, ms, mons, criterion, f, usePrio, buoi }, 0);
}

/* Hien 1 trong cac phuong an tim duoc; "Phương án khác" lat sang ban ke tiep */
function renderSuggestResult(R, idx, week = 0) {
  const cur = R.sols[idx];
  const ok = cur.picks.filter((p) => !p.skip);
  const skipped = cur.picks.filter((p) => p.skip);
  const m = cur.sc;
  const f = R.f;
  const tc = ok.reduce((n, p) => n + (p.c.soTC || 0), 0);
  const scope = [f && f.khoa && "K" + f.khoa, f && f.nganh, f && f.lop]
    .filter(Boolean)
    .join(" · ");
  const pill = (v, lb, on) =>
    `<span class="sg-pill ${on || ""}"><b>${v}</b>${lb}</span>`;
  const brief = (p) =>
    sessionsBrief([
      ...p.c.lt,
      ...(p.to ? p.c.th.find((g) => g.to === p.to).sessions : []),
    ]);
  const more = R.sols.length > 1;
  const altOf = (p) => {
    const a = [...new Set(p.alt.filter((x) => x.id !== p.id).map((x) => x.c.nhom))];
    return a.length
      ? `<em title="Cùng giờ học, khác phòng hoặc giảng viên: nhóm ${esc(a.join(", "))}">hoặc nhóm ${esc(a.slice(0, 4).join(", "))}${a.length > 4 ? "…" : ""}</em>`
      : "";
  };
  const added = ok.map((p) => ({ id: p.id, to: p.to }));
  const inScope = new Set(cur.picks.map((p) => (p.skip ? p.maMon : p.c.maMon)));
  const lech = ok.filter((p) => sgOff(p, R.buoi)),
    tenBuoi = R.buoi && SG_BUOI[R.buoi][2];
  // môn không có nhóm nào đúng buổi (khác với có nhưng bị trùng hoặc tốn thêm ngày)
  const hetBuoi = (p) =>
    sgOptions(p.c.maMon, R.f).options.every((o) => o.skip || sgOff(o, R.buoi));
  const missing = R.mons.filter((x) => !inScope.has(x)); // khong co lop nao trong bo loc
  openModal(
    `<h3>Phương án gợi ý <span class="sg-idx">${idx + 1}/${R.sols.length}</span></h3>
     <div class="sg-stats" title="Đã thử ${R.nodes.toLocaleString("vi")} tổ hợp trong ${R.ms} ms${R.stopped ? " (dừng sớm ở mức giới hạn)" : ""}">
       ${pill(ok.length, "lớp HP", "on")}${pill(tc, "tín chỉ", "on")}${pill(m.days, "ngày đến trường")}${pill(m.early, "buổi tiết 1")}${pill(String(m.gaps).replace(".", ","), "tiết trống/tuần")}${R.buoi ? pill(`${ok.length - lech.length}/${ok.length}`, "môn học " + tenBuoi, "on") : ""}
       ${scope ? `<span class="sg-pill scope">${esc(scope)}</span>` : ""}
     </div>
     ${
       skipped.length
         ? `<p class="m-note warn">Phải bỏ ${skipped.length} môn${R.usePrio ? " (ưu tiên thấp nhất)" : ""}: ${skipped
             .map((p) => esc(sgTen(p.maMon)))
             .join(", ")} — mọi nhóm đều trùng với các môn khác.</p>`
         : ""
     }
     ${lech.length ? `<p class="m-note">Chưa xếp được buổi ${tenBuoi}: ${lech.map((p) => esc(p.c.ten) + (hetBuoi(p) ? ` (không có lớp ${tenBuoi})` : "")).join(", ")}.</p>` : ""}
     ${ok.some((p) => p.c.nghi) ? `<p class="m-note warn">⚠ File nguồn ghi trùng dòng, có thể thiếu tiết: ${ok.filter((p) => p.c.nghi).map((p) => esc(p.c.ten) + " nhóm " + esc(p.c.nhom)).join(", ")}. Hãy đối chiếu lịch chính thức.</p>` : ""}
     ${missing.length ? `<p class="m-note warn">Không có lớp trong bộ lọc đang chọn: ${missing.slice(0, 5).map((x) => esc(sgTen(x))).join(", ")}${missing.length > 5 ? ` và ${missing.length - 5} môn khác` : ""}.</p>` : ""}
     <div class="sg-head"><span class="m-lb">Xem trước</span><span class="sp"></span>
       <div class="sel sel-sm"><select id="sgWk" aria-label="Tuần xem trước">${[0, ...ALL_WEEKS]
         .map(
           (w) =>
             `<option value="${w}" ${w === week ? "selected" : ""}>${w ? `Tuần ${w}${weekStartDM(w) ? " · " + weekStartDM(w) : ""}` : "Tất cả tuần"}</option>`,
         )
         .join("")}</select></div></div>
     <div id="sgPrev">${miniBoard(added, week)}</div>
     <div class="sg-list two cards">${ok
       .map(
         (p) =>
           `<div class="sg-item col"><span>${esc(p.c.ten)}</span><i>Nhóm ${esc(p.c.nhom)}${p.to ? " · Tổ " + esc(p.to) : ""}</i><u>${esc(brief(p))}</u>${altOf(p)}</div>`,
       )
       .join("")}</div>
     <div class="m-foot">
       <button class="btn" id="mBack">Chọn lại môn</button>
       <button class="btn" id="mNext" ${more ? "" : "disabled title='Chỉ tìm được một phương án'"}>Phương án khác</button>
       <button class="btn primary" id="mOk">Lưu phương án này</button>
     </div>`,
    true,
  );
  el("sgWk").onchange = (e) => {
    week = +e.target.value;
    el("sgPrev").innerHTML = miniBoard(added, week);
  };
  el("mBack").onclick = () =>
    openSuggestModal({ order: R.mons, criterion: R.criterion, f: R.f, usePrio: R.usePrio, buoi: R.buoi });
  if (more)
    el("mNext").onclick = () =>
      renderSuggestResult(R, (idx + 1) % R.sols.length, week);
  el("mOk").onclick = () => {
    closeModal();
    addPlan(
      "Gợi ý " +
        new Date().toLocaleTimeString("vi", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      added,
    );
  };
}

/* Ten mon tu ma mon (dung cho thong bao bo mon) */
function sgTen(maMon) {
  const c = COURSES.find((x) => x.maMon === maMon);
  return c ? c.ten : maMon;
}
