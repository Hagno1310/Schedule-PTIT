/* Goi y tu xep lich: chon mon -> thu moi to hop nhom/to TH khong trung, chon ban tot nhat */

const SG_LIMIT = 400000; // tran so nhanh duyet
const SG_MS = 1200; // tran thoi gian (ms) - dung lai va tra ban tot nhat tim duoc

/* Moi mon -> cac lua chon (moi nhom x moi to TH). Them lua chon "bo qua" o cuoi
   de luon co loi giai, va bao duoc mon nao khong nhet vua. */
function sgMatch(c, f) {
  return (
    (!f || !f.khoa || c.khoa === f.khoa) &&
    (!f || !f.nganh || c.nganh === f.nganh) &&
    (!f || !f.lop || c.lop.includes(f.lop))
  );
}

function sgOptions(maMon, f) {
  const options = [];
  for (const c of COURSES) {
    if (c.maMon !== maMon || !sgMatch(c, f)) continue;
    const groups = c.th.length ? c.th : [null];
    for (const g of groups) {
      const sessions = [...c.lt, ...(g ? g.sessions : [])];
      if (!sessions.length) continue;
      options.push({ id: c.id, to: g ? g.to : null, c, sessions });
    }
  }
  options.push({ skip: true, sessions: [] });
  return { maMon, options };
}

function sgMetrics(picks) {
  const sessions = picks.flatMap((p) => p.sessions);
  const days = new Set(),
    byDay = {};
  let early = 0;
  for (const s of sessions) {
    if (!s.online) days.add(s.thu);
    if (s.tietBD === 1) early++;
    (byDay[s.thu] = byDay[s.thu] || []).push(s);
  }
  let gaps = 0;
  for (const d of Object.keys(byDay)) {
    const ss = byDay[d];
    const lo = Math.min(...ss.map((s) => s.tietBD));
    const hi = Math.max(...ss.map((s) => s.tietBD + s.soTiet - 1));
    const busy = ss.reduce((n, s) => n + s.soTiet, 0);
    gaps += Math.max(0, hi - lo + 1 - busy);
  }
  return {
    skips: picks.filter((p) => p.skip).length,
    days: days.size,
    early,
    gaps,
  };
}

function sgScore(picks, criterion) {
  const m = sgMetrics(picks);
  const base = 10000 * m.skips;
  if (criterion === "early") m.total = base + 100 * m.early + 10 * m.days + m.gaps;
  else if (criterion === "compact") m.total = base + 10 * m.gaps + 20 * m.days;
  else m.total = base + 100 * m.days + m.gaps + 2 * m.early; // "days"
  return m;
}

// ponytail: quay lui (backtracking) co cat nhanh + tran thoi gian; voi >15 mon se dung som
// va tra ban tot nhat tim duoc. Neu can toi uu that su thi doi sang CP-SAT/ILP chay o backend.
function sgSolve(mons, criterion, f) {
  const list = mons
    .map((m) => sgOptions(m, f))
    .filter((o) => o.options.length > 1);
  list.sort((a, b) => a.options.length - b.options.length);
  const t0 = performance.now();
  let best = null,
    nodes = 0,
    stopped = false;
  const picks = [],
    used = {}; // gom buoi da xep theo Thu -> chi so sanh trong cung ngay
  const put = (s) => (used[s.thu] = used[s.thu] || []).push(s);
  function rec(i, skips) {
    if (stopped) return;
    if ((++nodes & 1023) === 0 && performance.now() - t0 > SG_MS) stopped = true;
    if (nodes > SG_LIMIT) stopped = true;
    // nhanh nay da bo qua nhieu mon hon ban tot nhat -> khong the thang
    if (best && skips * 10000 >= best.sc.total) return;
    if (i === list.length) {
      const sc = sgScore(picks, criterion);
      if (!best || sc.total < best.sc.total) best = { picks: picks.slice(), sc };
      return;
    }
    for (const o of list[i].options) {
      if (stopped) return;
      if (o.sessions.some((s) => (used[s.thu] || []).some((u) => overlap(s, u))))
        continue;
      picks.push(o);
      const marks = o.sessions.map((s) => (put(s), s.thu));
      rec(i + 1, skips + (o.skip ? 1 : 0));
      for (const thu of marks) used[thu].pop();
      picks.pop();
    }
  }
  rec(0, 0);
  return { best, nodes, stopped, ms: Math.round(performance.now() - t0), list };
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
    (c) => (!f.khoa || c.khoa === f.khoa) && (!f.nganh || c.nganh === f.nganh),
  );
  return [...new Set(pool.flatMap((c) => c.lop))].sort((a, b) => {
    const pa = a.replace(/\d.*/, ""),
      pb = b.replace(/\d.*/, "");
    return pa === pb
      ? (parseInt(a) || 0) - (parseInt(b) || 0)
      : pa.localeCompare(pb);
  });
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
};

function openSuggestModal() {
  // mac dinh theo thanh loc dang bat, nhung sua duoc ngay trong modal
  const f = { khoa: filt.khoa, nganh: filt.nganh, lop: filt.lop };
  const chosen = new Set(
    state.added
      .map((a) => byId[a.id])
      .filter(Boolean)
      .map((c) => c.maMon),
  );
  let criterion = "days";

  openModal(
    `<h3>Gợi ý xếp lịch</h3>
     <p class="m-note">Chọn môn cần học — máy thử mọi tổ hợp nhóm / tổ TH để không trùng lịch.</p>
     <div class="sg-bar">
       <div class="sel sel-sm"><select id="sgKhoa"></select></div>
       <div class="sel sel-sm"><select id="sgNganh"></select></div>
       <div class="sel sel-sm"><select id="sgLop"></select></div>
     </div>
     <div class="sg-head">
       <span class="m-lb">Môn cần học</span>
       <span class="sg-n" id="sgCount"></span>
       <span class="sp"></span>
       <button id="sgAll">Chọn hết</button><button id="sgNone">Bỏ hết</button>
     </div>
     <div class="sg-list two" id="sgList"></div>
     <div class="sg-head"><span class="m-lb">Ưu tiên</span></div>
     <div class="m-formats three">
       <button class="m-fmt on" data-k="days">${SVG(SG_IC.days)}Ít ngày đến trường</button>
       <button class="m-fmt" data-k="early">${SVG(SG_IC.early)}Không học tiết 1</button>
       <button class="m-fmt" data-k="compact">${SVG(SG_IC.compact)}Ít tiết trống</button>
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
    el("sgKhoa").innerHTML = sgOpt(DATA.filters.khoa, f.khoa, "Tất cả khóa");
    el("sgNganh").innerHTML = sgOpt(DATA.filters.nganh, f.nganh, "Tất cả ngành");
    const lops = sgLopList(f);
    if (f.lop && !lops.includes(f.lop)) f.lop = "";
    el("sgLop").innerHTML = sgOpt(lops, f.lop, "Tất cả lớp");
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
          b.checked ? chosen.add(b.value) : chosen.delete(b.value);
          count();
        }),
    );
    count();
  }

  fillFilters();
  renderList();

  el("sgKhoa").onchange = (e) => {
    f.khoa = e.target.value;
    fillFilters();
    renderList();
  };
  el("sgNganh").onchange = (e) => {
    f.nganh = e.target.value;
    fillFilters();
    renderList();
  };
  el("sgLop").onchange = (e) => {
    f.lop = e.target.value;
    renderList();
  };
  el("sgAll").onclick = () => {
    boxes().forEach((b) => {
      b.checked = true;
      chosen.add(b.value);
    });
    count();
  };
  el("sgNone").onclick = () => {
    boxes().forEach((b) => {
      b.checked = false;
      chosen.delete(b.value);
    });
    count();
  };
  el("modalBox")
    .querySelectorAll(".m-fmt")
    .forEach(
      (b) =>
        (b.onclick = () => {
          el("modalBox")
            .querySelectorAll(".m-fmt")
            .forEach((x) => x.classList.remove("on"));
          b.classList.add("on");
          criterion = b.dataset.k;
        }),
    );
  el("mCancel").onclick = closeModal;
  el("mOk").onclick = () => {
    const list = boxes()
      .filter((b) => b.checked)
      .map((b) => b.value);
    if (!list.length) {
      alert("Hãy chọn ít nhất một môn.");
      return;
    }
    el("mOk").textContent = "Đang xếp…";
    el("mOk").disabled = true;
    setTimeout(() => showSuggestResult(list, criterion, f), 20);
  };
}

function showSuggestResult(mons, criterion, f) {
  const { best, nodes, stopped, ms } = sgSolve(mons, criterion, f);
  if (!best) {
    openModal(
      `<h3>Không xếp được</h3><p class="m-note">Không tìm thấy tổ hợp nào. Thử bỏ bớt môn, hoặc nới bộ lọc Khóa / Ngành / Lớp.</p>
       <div class="m-foot"><button class="btn primary" id="mCancel">Đóng</button></div>`,
    );
    el("mCancel").onclick = closeModal;
    return;
  }
  const ok = best.picks.filter((p) => !p.skip);
  const skipped = best.picks.filter((p) => p.skip);
  const m = best.sc;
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
  openModal(
    `<h3>Phương án gợi ý</h3>
     <div class="sg-stats" title="Đã thử ${nodes.toLocaleString("vi")} tổ hợp trong ${ms} ms">
       ${pill(ok.length, "lớp HP", "on")}${pill(tc, "tín chỉ", "on")}${pill(m.days, "ngày đến trường")}${pill(m.early, "buổi tiết 1")}${pill(m.gaps, "tiết trống")}
       ${scope ? `<span class="sg-pill scope">${esc(scope)}</span>` : ""}
     </div>
     <div class="sg-list two cards">${ok
       .map(
         (p) =>
           `<div class="sg-item col"><span>${esc(p.c.ten)}</span><i>Nhóm ${esc(p.c.nhom)}${p.to ? " · Tổ " + esc(p.to) : ""}</i><u>${esc(brief(p))}</u></div>`,
       )
       .join("")}</div>
     ${
       skipped.length
         ? `<p class="m-note warn">Không nhét vừa ${skipped.length} môn — mọi nhóm đều trùng với các môn khác.</p>`
         : ""
     }
     <div class="m-foot"><button class="btn" id="mCancel">Chọn lại</button>
     <button class="btn primary" id="mOk">Lưu thành phương án mới</button></div>`,
    true,
  );
  el("mCancel").onclick = closeModal;
  el("mOk").onclick = () => {
    closeModal();
    addPlan(
      "Gợi ý " +
        new Date().toLocaleTimeString("vi", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      ok.map((p) => ({ id: p.id, to: p.to })),
    );
  };
}
