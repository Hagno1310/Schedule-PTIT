/* Thoi khoa bieu: luoi, xep khoi, xem theo tuan, popover, keo-tha */
/* ---------------- Board grid ---------------- */
function getRowH() {
  return parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--rowh"),
  );
}
function buildGridChrome() {
  document.documentElement.style.setProperty(
    "--rowh",
    (window.innerWidth < 560 ? 46 : 54) + "px",
  );
  el("ghead").innerHTML =
    `<div class="cell">${viewWeek > 0 ? '<span class="wk-tag">T' + viewWeek + "</span>" : ""}</div>` +
    DAYS.map((d) => {
      const dd = dayDateStr(d.thu, viewWeek);
      return `<div class="cell"><div class="d">${d.label}<small class="${dd ? "isdate" : ""}">${dd || d.short}</small></div></div>`;
    }).join("");
  let rows = "";
  for (let t = 1; t <= MAXTIET; t++) {
    rows += `<div class="row ${KIP_STARTS.has(t) && t > 1 ? "kip-edge" : ""}">
<div class="tcell"><span class="tn">${t}</span><span class="tt">${tietStart(t)}</span></div>
${DAYS.map(() => `<div class="slot"></div>`).join("")}</div>`;
  }
  el("rows").innerHTML = rows;
  el("gbody").style.height = MAXTIET * getRowH() + "px";
}
function placedBlocks(added) {
  const out = [];
  for (const a of added || state.added) {
    const c = byId[a.id];
    if (!c) continue;
    for (const s of c.lt)
      out.push({ c, kind: s.online ? "onl" : "lt", label: "LT", s });
    if (c.th.length) {
      const g = c.th.find((g) => g.to === a.to) || c.th[0];
      for (const s of g.sessions)
        out.push({
          c,
          kind: s.online ? "onl" : "th",
          label: "TH·" + g.to,
          s,
          to: g.to,
        });
    }
  }
  return out;
}
function layoutDay(items) {
  items.sort(
    (a, b) => a.s.tietBD - b.s.tietBD || a.s.soTiet - b.s.soTiet,
  );
  const lanes = [];
  for (const it of items) {
    let placed = false;
    for (let li = 0; li < lanes.length; li++) {
      const last = lanes[li][lanes[li].length - 1];
      if (it.s.tietBD >= last.s.tietBD + last.s.soTiet) {
        lanes[li].push(it);
        it.lane = li;
        placed = true;
        break;
      }
    }
    if (!placed) {
      it.lane = lanes.length;
      lanes.push([it]);
    }
  }
  // Không xét trùng ở đây: cờ conflict được tính trên BUỔI THẬT (trước khi
  // gộp) trong markRawConflicts() rồi mang theo qua mergeContiguous().
  // Xét trên block đã gộp sẽ sai ở "Tất cả tuần" vì gộp union tuần → chiếm oan ô.
  return { items, lanes: Math.max(1, lanes.length) };
}
// Đánh dấu trùng trên các buổi học GỐC (chưa gộp) — week-aware & đúng ô thật.
function markRawConflicts(blocks) {
  for (const b of blocks) b.conflict = false;
  for (let i = 0; i < blocks.length; i++)
    for (let j = i + 1; j < blocks.length; j++)
      if (overlap(blocks[i].s, blocks[j].s))
        blocks[i].conflict = blocks[j].conflict = true;
}
function unionWeeks(a, b) {
  return [...new Set([...(a || []), ...(b || [])])].sort((x, y) => x - y);
}
// Gộp các buổi liền kề/chồng nhau của cùng học phần (cùng loại, tổ, thứ, phòng) thành 1 block cho dễ nhìn
function mergeContiguous(blocks) {
  const groups = {};
  for (const b of blocks) {
    const rk = b.s.online ? "ONL" : b.s.phong + "|" + (b.s.nha || "");
    const gk = [b.c.id, b.kind, b.to || "", b.s.thu, rk].join("§");
    (groups[gk] = groups[gk] || []).push(b);
  }
  const out = [];
  for (const gk in groups) {
    const arr = groups[gk].sort((a, b) => a.s.tietBD - b.s.tietBD);
    let cur = null;
    for (const b of arr) {
      if (cur && b.s.tietBD <= cur.s.tietBD + cur.s.soTiet) {
        const end = Math.max(
          cur.s.tietBD + cur.s.soTiet,
          b.s.tietBD + b.s.soTiet,
        );
        cur.s.soTiet = end - cur.s.tietBD;
        cur.s.tuan = unionWeeks(cur.s.tuan, b.s.tuan);
        cur.conflict = cur.conflict || !!b.conflict;
      } else {
        cur = {
          c: b.c,
          kind: b.kind,
          label: b.label,
          to: b.to,
          conflict: !!b.conflict,
          s: { ...b.s, tuan: (b.s.tuan || []).slice() },
        };
        out.push(cur);
      }
    }
  }
  return out;
}
function currentBlocks(week, added) {
  let b = placedBlocks(added);
  if (week > 0)
    b = b.filter(
      (x) => !x.s.tuan || !x.s.tuan.length || x.s.tuan.includes(week),
    );
  markRawConflicts(b); // xét trùng trên buổi thật, TRƯỚC khi gộp
  return mergeContiguous(b);
}
function renderBoard() {
  buildGridChrome();
  const layer = el("layer");
  layer.innerHTML = "";
  const rowh = getRowH();
  const dayIndex = Object.fromEntries(DAYS.map((d, i) => [d.thu, i]));
  let blocks = currentBlocks(viewWeek);
  el("boardEmpty").style.display = state.added.length ? "none" : "flex";

  const gw = el("gbody").clientWidth;
  const timeW = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue(
      "--timew",
    ),
  );
  const colW = (gw - timeW) / DAYS.length;
  let conflictPairs = 0;
  for (const d of DAYS) {
    const items = blocks.filter((b) => b.s.thu === d.thu);
    if (!items.length) continue;
    const { lanes } = layoutDay(items);
    const di = dayIndex[d.thu];
    for (const it of items) {
      const laneW = colW / lanes;
      const left = timeW + di * colW + it.lane * laneW;
      const top = (it.s.tietBD - 1) * rowh;
      const h = it.s.soTiet * rowh;
      const short = it.s.soTiet <= 1;
      const div = document.createElement("div");
      div.className = `blk ${it.kind} ${it.conflict ? "conflict" : ""} ${short ? "sm" : ""} ${laneW < 34 ? "narrow" : ""}`;
      div.tabIndex = 0;
      div.setAttribute("role", "button");
      div.setAttribute(
        "aria-label",
        `${it.c.ten}, ${THU_NAME[it.s.thu]} ${tietShort(it.s.tietBD, it.s.soTiet)}, ${it.s.online ? "online" : "phòng " + it.s.phong}${it.conflict ? ", trùng lịch" : ""}`,
      );
      div.style.cssText = `left:${left + 3}px; top:${top + 3}px; width:${laneW - 6}px; height:${h - 6}px`;
      const room = it.s.online
        ? "Online"
        : it.s.phong + (it.s.nha ? " · " + it.s.nha : "");
      const ident = `${esc(it.c.maLop || it.c.maMon)} · N${esc(it.c.nhom)}${it.to ? " · Tổ " + esc(it.to) : ""}`;
      div.innerHTML = `
  <div class="bk">${it.conflict ? '<span class="warnico">⚠</span>' : ""}<span>${esc(it.label)}</span><span class="bt">${tietShort(it.s.tietBD, it.s.soTiet)}</span></div>
  <div class="bname">${esc(it.c.ten)}</div>
  <div class="bsub">${ident}</div>
  <div class="bmeta"><span>${esc(room)}</span></div>`;
      div.addEventListener("click", (e) => {
        e.stopPropagation();
        openPop(it, e.currentTarget);
      });
      layer.appendChild(div);
    }
    conflictPairs += items.filter((x) => x.conflict).length;
  }
  el("placedStat").innerHTML =
    `Đã xếp <b>${state.added.length}</b> lớp HP`;
  const banner = el("conflictBanner");
  if (conflictPairs) {
    banner.classList.add("show");
    el("conflictText").textContent =
      `Có ${conflictPairs} buổi bị trùng lịch — kiểm tra lại các ô viền đỏ`;
  } else banner.classList.remove("show");
}

/* ---------------- Week view ---------------- */
function initWeeks() {
  const sel = el("wkSel");
  // "Tất cả tuần" (value 0) đứng đầu, xem trước tuần 1..MAXWEEK.
  let opts = `<option value="0">Tất cả tuần</option>`;
  for (let w = 1; w <= MAXWEEK; w++) {
    const dm = weekStartDM(w);
    opts += `<option value="${w}">Tuần ${w}${dm ? " · " + dm : ""}</option>`;
  }
  sel.innerHTML = opts;
  sel.value = String(viewWeek); // đồng bộ ô chọn với view hiện tại (mặc định 0 = Tất cả tuần)
  sel.onchange = (e) => {
    const v = parseInt(e.target.value, 10);
    viewWeek = isNaN(v) ? 1 : v; // 0 = Tất cả tuần, không ép về 1
    updateWeekBtns();
    renderBoard();
  };
  // Thứ tự điều hướng: [Tất cả tuần(0), 1, 2, …, MAXWEEK]
  el("wkPrev").onclick = () => {
    if (viewWeek > 0) {
      viewWeek = viewWeek - 1;
      syncWeek();
    }
  };
  el("wkNext").onclick = () => {
    if (viewWeek < MAXWEEK) {
      viewWeek = viewWeek + 1;
      syncWeek();
    }
  };
  updateWeekBtns();
}
function syncWeek() {
  el("wkSel").value = String(viewWeek);
  updateWeekBtns();
  renderBoard();
}
function updateWeekBtns() {
  el("wkPrev").disabled = viewWeek <= 0;
  el("wkNext").disabled = viewWeek >= MAXWEEK;
}

/* ---------------- Popover ---------------- */
function openPop(it, target) {
  const c = it.c,
    s = it.s,
    pop = el("pop");
  const kindName =
    it.kind === "onl"
      ? "Online"
      : it.label.startsWith("LT")
        ? "Lý thuyết"
        : "Thực hành";
  const placed = placedSessions(c.id);
  let toBtns = "";
  if (c.th.length > 1) {
    const btns = c.th
      .map((g) => {
        const bad = g.sessions.some((x) =>
          placed.some((p) => overlap(x, p)),
        );
        const on = addedEntry(c.id).to === g.to;
        return `<button class="${on ? "on" : ""}" data-to="${esc(g.to)}" ${bad && !on ? "disabled title='Trùng lịch'" : ""}>Tổ ${esc(g.to)}</button>`;
      })
      .join("");
    toBtns = `<div class="prow"><span class="ic">${IC.swap}</span><span class="lb">Đổi tổ TH</span><span class="vl" style="flex:1"><div class="toswitch">${btns}</div></span></div>`;
  }
  pop.innerHTML = `
    <h3>${esc(c.ten)}</h3>
    <div class="pk"><span>${esc(c.maMon)}</span><span>·</span><span>Nhóm ${esc(c.nhom)}</span><span>·</span><span>${esc(kindName)}</span></div>
    <div class="prow"><span class="ic">${IC.tag}</span><span class="lb">Mã lớp HP</span><span class="vl mono">${esc(c.maLop || c.maMon)}${it.to ? " · Tổ " + esc(it.to) : ""}</span></div>
    <div class="prow"><span class="ic">${IC.clock}</span><span class="lb">Thời gian</span><span class="vl">${THU_NAME[s.thu]} · <span class="mono">${tietLabel(s.tietBD, s.soTiet)}</span> <span class="mono">(${rangeTime(s.tietBD, s.soTiet)})</span></span></div>
    <div class="prow"><span class="ic">${IC.pin}</span><span class="lb">Phòng</span><span class="vl">${s.online ? "Học trực tuyến" : `<span class="mono">${esc(s.phong)}</span>${s.nha ? " · Nhà " + esc(s.nha) : ""}`}</span></div>
    <div class="prow"><span class="ic">${IC.user}</span><span class="lb">Giảng viên</span><span class="vl">${esc(s.gv || c.gv.join(", ") || "—")}</span></div>
    <div class="prow"><span class="ic">${IC.calendar}</span><span class="lb">Tuần học</span><span class="vl mono">${weekLabel(s.tuan)}</span></div>
    ${c.lop.length ? `<div class="prow"><span class="ic">${IC.users}</span><span class="lb">Lớp</span><span class="vl">${esc(c.lop.join(", "))}</span></div>` : ""}
    ${c.syso ? `<div class="prow"><span class="ic">${IC.users}</span><span class="lb">Sỹ số</span><span class="vl">${esc(c.syso)} sinh viên${c.syso >= 60 ? " · lớp đông" : ""}</span></div>` : ""}
    ${toBtns}
    <div class="pfoot"><button class="btn rm" id="popRm">Gỡ khỏi lịch</button></div>`;
  pop.classList.add("show");
  const r = target.getBoundingClientRect(),
    pw = 288,
    ph = pop.offsetHeight;
  let x = r.right + 10,
    y = r.top;
  if (x + pw > window.innerWidth - 10) x = r.left - pw - 10;
  if (x < 10) x = Math.min(r.left, window.innerWidth - pw - 10);
  if (y + ph > window.innerHeight - 10) y = window.innerHeight - ph - 10;
  pop.style.left = Math.max(10, x) + "px";
  pop.style.top = Math.max(10, y) + "px";
  pop.querySelector("#popRm").onclick = () => removeCourse(c.id);
  pop.querySelectorAll(".toswitch button:not([disabled])").forEach(
    (b) =>
      (b.onclick = () => {
        setTo(c.id, b.dataset.to);
        closePop();
      }),
  );
}
function closePop() {
  el("pop").classList.remove("show");
}
document.addEventListener("click", (e) => {
  if (!e.target.closest(".pop") && !e.target.closest(".blk")) closePop();
});

/* ---------------- Drag & drop onto board ---------------- */
const grid = el("grid");
["dragenter", "dragover"].forEach((ev) =>
  grid.addEventListener(ev, (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    grid.classList.add("dragover");
  }),
);
grid.addEventListener("dragleave", (e) => {
  if (!grid.contains(e.relatedTarget)) grid.classList.remove("dragover");
});
grid.addEventListener("drop", (e) => {
  e.preventDefault();
  grid.classList.remove("dragover");
  const id = e.dataTransfer.getData("text/plain");
  if (id) addCourse(id);
});
