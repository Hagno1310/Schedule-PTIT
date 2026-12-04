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
  options.push({ skip: true, maMon, sessions: [] });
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

function sgScore(picks, criterion, prio) {
  const m = sgMetrics(picks);
  const base = sgSkipCost(picks, prio);
  if (criterion === "early") m.total = base + 100 * m.early + 10 * m.days + m.gaps;
  else if (criterion === "compact") m.total = base + 10 * m.gaps + 20 * m.days;
  else m.total = base + 100 * m.days + m.gaps + 2 * m.early; // "days"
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

function sgSolve(mons, criterion, f, prio) {
  const list = mons
    .map((m) => sgOptions(m, f))
    .filter((o) => o.options.length > 1);
  list.sort((a, b) => a.options.length - b.options.length);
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
    used = {}; // gom buoi da xep theo Thu -> chi so sanh trong cung ngay
  const put = (s) => (used[s.thu] = used[s.thu] || []).push(s);
  function rec(i, cost) {
    if (stopped) return;
    if ((++nodes & 1023) === 0 && performance.now() - t0 > SG_MS) stopped = true;
    if (nodes > SG_LIMIT) stopped = true;
    // chi phi bo mon da vuot ban kem nhat dang giu -> nhanh nay khong the vao top
    if (sols.length >= SG_KEEP && cost >= worst()) return;
    if (i === list.length) {
      keep(sgScore(picks, criterion, prio));
      return;
    }
    for (const o of list[i].options) {
      if (stopped) return;
      if (o.sessions.some((s) => (used[s.thu] || []).some((u) => overlap(s, u))))
        continue;
      picks.push(o);
      const marks = o.sessions.map((s) => (put(s), s.thu));
      rec(
        i + 1,
        cost +
          (o.skip
            ? 10000 + 2000 * (prio.size - (prio.has(o.maMon) ? prio.get(o.maMon) : prio.size))
            : 0),
      );
      for (const thu of marks) used[thu].pop();
      picks.pop();
    }
  }
  rec(0, 0);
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
  const chosen = new Set(order);
  const tenOf = {};
  for (const c of COURSES) if (!tenOf[c.maMon]) tenOf[c.maMon] = c.ten;
  let criterion = (preset && preset.criterion) || "days";

  openModal(
    `<h3>Gợi ý xếp lịch</h3>
     <p class="m-note">Chọn môn cần học — máy thử mọi tổ hợp nhóm / tổ TH để không trùng lịch.</p>
     <div class="sg-bar">
       <div class="sel sel-sm"><select id="sgKhoa"></select></div>
       <div class="sel sel-sm"><select id="sgNganh"></select></div>
       <div class="sel sel-sm"><select id="sgLop"></select></div>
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
           <span class="m-lb">Thứ tự ưu tiên</span>
           <span class="sp"></span>
           <span class="sg-hint">môn cuối bị bỏ trước</span>
         </div>
         <ol class="sg-list sg-prio" id="sgOrder"></ol>
       </div>
     </div>
     <div class="sg-head"><span class="m-lb">Ưu tiên xếp</span></div>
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
    el("sgKhoa").innerHTML = sgOpt(DATA.filters.khoa, f.khoa, "Tất cả khóa");
    el("sgNganh").innerHTML = sgOpt(DATA.filters.nganh, f.nganh, "Tất cả ngành");
    const lops = sgLopList(f);
    if (f.lop && !lops.includes(f.lop)) f.lop = "";
    el("sgLop").innerHTML = sgOpt(lops, f.lop, "Tất cả lớp");
  }
  function renderOrder() {
    el("sgOrder").innerHTML = order.length
      ? order
          .map(
            (m, i) =>
              `<li class="sg-pi"><b>${i + 1}</b><span>${esc(tenOf[m] || m)}</span>
               <button data-mv="${i}" data-d="-1" title="Lên" ${i === 0 ? "disabled" : ""}>▲</button>
               <button data-mv="${i}" data-d="1" title="Xuống" ${i === order.length - 1 ? "disabled" : ""}>▼</button>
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
      setChosen(b.value, true);
    });
    count();
  };
  el("sgNone").onclick = () => {
    boxes().forEach((b) => {
      b.checked = false;
      setChosen(b.value, false);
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
    if (!order.length) {
      alert("Hãy chọn ít nhất một môn.");
      return;
    }
    el("mOk").textContent = "Đang xếp…";
    el("mOk").disabled = true;
    setTimeout(() => showSuggestResult([...order], criterion, f), 20);
  };
}

function showSuggestResult(mons, criterion, f) {
  // mons theo dung thu tu uu tien nguoi dung sap
  const prio = new Map(mons.map((m, i) => [m, i]));
  const { sols, nodes, stopped, ms } = sgSolve(mons, criterion, f, prio);
  if (!sols.length) {
    openModal(
      `<h3>Không xếp được</h3><p class="m-note">Không tìm thấy tổ hợp nào. Thử bỏ bớt môn, hoặc nới bộ lọc Khóa / Ngành / Lớp.</p>
       <div class="m-foot"><button class="btn" id="mCancel">Đóng</button>
       <button class="btn primary" id="mBack">Chọn lại</button></div>`,
    );
    el("mCancel").onclick = closeModal;
    el("mBack").onclick = () =>
      openSuggestModal({ order: mons, criterion, f });
    return;
  }
  renderSuggestResult({ sols, nodes, stopped, ms, mons, criterion, f }, 0);
}

/* Hien 1 trong cac phuong an tim duoc; "Phương án khác" lat sang ban ke tiep */
function renderSuggestResult(R, idx) {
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
  openModal(
    `<h3>Phương án gợi ý <span class="sg-idx">${idx + 1}/${R.sols.length}</span></h3>
     <div class="sg-stats" title="Đã thử ${R.nodes.toLocaleString("vi")} tổ hợp trong ${R.ms} ms${R.stopped ? " (dừng sớm ở mức giới hạn)" : ""}">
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
         ? `<p class="m-note warn">Phải bỏ ${skipped.length} môn (ưu tiên thấp nhất): ${skipped
             .map((p) => esc(sgTen(p.maMon)))
             .join(", ")} — mọi nhóm đều trùng với các môn khác.</p>`
         : ""
     }
     <div class="m-foot">
       <button class="btn" id="mBack">Chọn lại môn</button>
       <button class="btn" id="mNext" ${more ? "" : "disabled title='Chỉ tìm được một phương án'"}>Phương án khác</button>
       <button class="btn primary" id="mOk">Lưu phương án này</button>
     </div>`,
    true,
  );
  el("mBack").onclick = () =>
    openSuggestModal({ order: R.mons, criterion: R.criterion, f: R.f });
  if (more)
    el("mNext").onclick = () =>
      renderSuggestResult(R, (idx + 1) % R.sols.length);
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

/* Ten mon tu ma mon (dung cho thong bao bo mon) */
function sgTen(maMon) {
  const c = COURSES.find((x) => x.maMon === maMon);
  return c ? c.ten : maMon;
}
