/* So sanh 2 phuong an: 2 thoi khoa bieu thu nho dat 2 ben, nut doi tuan o giua */

function planStats(added) {
  const blocks = currentBlocks(0, added);
  const days = new Set(),
    byDay = {};
  let early = 0;
  for (const b of blocks) {
    if (!b.s.online) days.add(b.s.thu);
    if (b.s.tietBD === 1) early++;
    (byDay[b.s.thu] = byDay[b.s.thu] || []).push(b.s);
  }
  let gaps = 0;
  for (const d of Object.keys(byDay)) {
    const ss = byDay[d];
    const lo = Math.min(...ss.map((s) => s.tietBD));
    const hi = Math.max(...ss.map((s) => s.tietBD + s.soTiet - 1));
    gaps += Math.max(
      0,
      hi - lo + 1 - ss.reduce((n, s) => n + s.soTiet, 0),
    );
  }
  return {
    n: added.length,
    tc: added.reduce((n, a) => n + ((byId[a.id] && byId[a.id].soTC) || 0), 0),
    days: days.size,
    early,
    gaps,
  };
}

/* Lưới mini: cột 1 = số tiết, cột 2..7 = Thứ 2..7; mỗi buổi là 1 ô grid */
function miniBoard(added, week) {
  const rows = MAXTIET;
  const lines = [];
  for (let t = 1; t <= rows; t++)
    lines.push(
      `<div class="mini-t" style="grid-row:${t}">${t}</div>`,
      `<div class="mini-r" style="grid-row:${t}"></div>`,
    );
  for (let i = 2; i <= 7; i++)
    lines.push(`<div class="mini-c" style="grid-column:${i}"></div>`);
  const blocks = currentBlocks(week, added).sort(
    (a, b) => a.s.tietBD - b.s.tietBD,
  );
  for (const b of blocks) {
    const room = b.s.online ? "ONL" : b.s.phong;
    lines.push(
      `<div class="mb ${b.kind}${b.conflict ? " bad" : ""}" style="grid-column:${b.s.thu};grid-row:${b.s.tietBD} / span ${b.s.soTiet}" title="${esc(
        b.c.ten +
          " · Nhóm " +
          b.c.nhom +
          (b.to ? " · Tổ " + b.to : "") +
          " · " +
          tietLabel(b.s.tietBD, b.s.soTiet) +
          " · " +
          room,
      )}"><b>${esc(b.c.ten)}</b><i>${esc(room)}</i></div>`,
    );
  }
  return `<div class="mini">
      <div class="mini-head">${DAYS.map((d) => `<span>${d.label.replace("Thứ ", "T")}</span>`).join("")}</div>
      <div class="mini-body" style="grid-template-rows:repeat(${rows},var(--mrow))">${lines.join("")}</div>
    </div>`;
}

function openCompareModal() {
  if (state.plans.length < 2) {
    alert("Cần ít nhất 2 phương án để so sánh. Tạo thêm trong menu ⋯.");
    return;
  }
  let ia = state.cur,
    ib = state.cur === 0 ? 1 : 0,
    wk = viewWeek;

  const sel = (id, cur) =>
    `<div class="sel sel-sm"><select id="${id}">${state.plans
      .map(
        (p, i) =>
          `<option value="${i}" ${i === cur ? "selected" : ""}>${esc(p.name)}</option>`,
      )
      .join("")}</select></div>`;

  const stats = (st, other) => {
    const cmp = (v, o, lessIsBetter) =>
      v === o ? "" : (lessIsBetter ? v < o : v > o) ? " win" : "";
    return `<div class="cmp-stats">
      <span class="sg-pill on"><b>${st.n}</b>lớp</span>
      <span class="sg-pill on"><b>${st.tc}</b>TC</span>
      <span class="sg-pill${cmp(st.days, other.days, true)}"><b>${st.days}</b>ngày</span>
      <span class="sg-pill${cmp(st.gaps, other.gaps, true)}"><b>${st.gaps}</b>tiết trống</span>
      <span class="sg-pill${cmp(st.early, other.early, true)}"><b>${st.early}</b>tiết 1</span>
    </div>`;
  };

  function render() {
    const A = state.plans[ia],
      B = state.plans[ib];
    const sa = planStats(A.added),
      sb = planStats(B.added);
    openModal(
      `<h3>So sánh phương án</h3>
       <div class="cmp">
         <div class="cmp-side">
           ${sel("cmpA", ia)}
           ${stats(sa, sb)}
           ${miniBoard(A.added, wk)}
           <button class="btn cmp-use" data-i="${ia}">Mở phương án này</button>
         </div>
         <div class="cmp-mid">
           <div class="cmp-wk">${
             wk
               ? `<b>Tuần ${wk}</b><i>${weekStartDM(wk) || ""}</i>`
               : `<b>Tất cả tuần</b>`
           }</div>
           <div class="cmp-navs">
             <button class="cmp-nav" id="cmpPrev" title="Tuần trước">◀</button>
             <button class="cmp-nav" id="cmpNext" title="Tuần sau">▶</button>
           </div>
         </div>
         <div class="cmp-side">
           ${sel("cmpB", ib)}
           ${stats(sb, sa)}
           ${miniBoard(B.added, wk)}
           <button class="btn cmp-use" data-i="${ib}">Mở phương án này</button>
         </div>
       </div>
       <div class="m-foot"><button class="btn primary" id="mCancel">Đóng</button></div>`,
      "xwide",
    );
    el("cmpA").onchange = (e) => {
      ia = parseInt(e.target.value, 10);
      render();
    };
    el("cmpB").onchange = (e) => {
      ib = parseInt(e.target.value, 10);
      render();
    };
    el("cmpPrev").onclick = () => {
      wk = wk <= 0 ? MAXWEEK : wk - 1;
      render();
    };
    el("cmpNext").onclick = () => {
      wk = wk >= MAXWEEK ? 0 : wk + 1;
      render();
    };
    el("mCancel").onclick = closeModal;
    el("modalBox")
      .querySelectorAll(".cmp-use")
      .forEach(
        (b) =>
          (b.onclick = () => {
            closeModal();
            switchPlan(parseInt(b.dataset.i, 10));
          }),
      );
  }
  render();
}
