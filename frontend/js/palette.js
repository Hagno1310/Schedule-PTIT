/* Bo loc + danh sach the hoc phan */
/* ---------------- Filters ---------------- */
const filt = { khoa: "", nganh: "", lop: "", q: "" };
function fillSelect(sel, items, allLabel) {
  sel.innerHTML =
    `<option value="">${allLabel}</option>` +
    items
      .map((v) => `<option value="${esc(v)}">${esc(v)}</option>`)
      .join("");
}
/* Màn hẹp: rút gọn "Học kỳ 1 – Năm học 2026–2027" -> "HK1 · 2026–2027" cho khỏi tràn header */
function syncSemLabel() {
  const sem = DATA.meta.semester || "PTIT";
  el("semLabel").textContent =
    window.innerWidth <= 400
      ? sem.replace(
          /H[ọo]c k[ỳy]\s*(\d+).*?(\d{4})\s*[–-]\s*(\d{4})/i,
          "HK$1 · $2–$3",
        )
      : sem;
}

function saveFilt() {
  const { khoa, nganh, lop } = filt;
  state.filt = { khoa, nganh, lop };
  save();
}
function initFilters() {
  syncSemLabel();
  el("creditSem").textContent = DATA.meta.semester || "";
  fillSelect(el("fKhoa"), DATA.filters.khoa, "Tất cả khóa");
  fillSelect(el("fNganh"), nganhList(), "Tất cả ngành");
  fillSelect(el("fLop"), DATA.filters.lop, "Tất cả lớp");
  // nhớ khóa/ngành/lớp của lần trước (bỏ giá trị không còn trong dữ liệu)
  for (const k of ["khoa", "nganh", "lop"]) {
    const v = state.filt && state.filt[k];
    if (v && (k === "nganh" ? nganhList(filt.khoa) : DATA.filters[k]).includes(v)) filt[k] = v;
  }
  el("fKhoa").value = filt.khoa;
  refreshLopOptions();
  el("fKhoa").onchange = (e) => {
    filt.khoa = e.target.value;
    refreshLopOptions();
    saveFilt();
    renderPalette();
  };
  el("fNganh").onchange = (e) => {
    filt.nganh = e.target.value;
    refreshLopOptions();
    saveFilt();
    // điện thoại: chọn xong thì thu bộ lọc lại để thấy danh sách
    if (filt.khoa && filt.nganh) el("filterBar").classList.remove("show");
    renderPalette();
  };
  el("fLop").onchange = (e) => {
    filt.lop = e.target.value;
    saveFilt();
    renderPalette();
  };
  el("fSearch").oninput = (e) => {
    filt.q = noAccent(e.target.value.trim());
    renderPalette();
  };
  el("resetBtn").onclick = () => {
    filt.khoa = filt.nganh = filt.lop = filt.q = "";
    el("fKhoa").value = el("fNganh").value = el("fLop").value = "";
    el("fSearch").value = "";
    refreshLopOptions();
    saveFilt();
    renderPalette();
  };
}
function refreshLopOptions() {
  // chỉ hiện ngành có trong khóa đang chọn
  const ng = nganhList(filt.khoa);
  if (!ng.includes(filt.nganh)) filt.nganh = "";
  fillSelect(el("fNganh"), ng, "Tất cả ngành");
  el("fNganh").value = filt.nganh;
  const pool = COURSES.filter(
    (c) =>
      (!filt.khoa || c.khoa === filt.khoa) &&
      (!filt.nganh || thuocNganh(c, filt.nganh)),
  );
  const lops = [...new Set(pool.flatMap((c) => c.lop))].sort((a, b) =>
    a.localeCompare(b, "vi", { numeric: true }),
  );
  if (filt.lop && !lops.includes(filt.lop)) filt.lop = "";
  fillSelect(el("fLop"), lops, "Tất cả lớp");
  el("fLop").value = filt.lop;
}
function matches(c) {
  if (filt.khoa && c.khoa !== filt.khoa) return false;
  if (filt.nganh && !thuocNganh(c, filt.nganh)) return false;
  if (filt.lop && !c.lop.includes(filt.lop)) return false;
  if (filt.q) {
    const h = (c._tim = c._tim || noAccent(`${c.ten} ${c.maMon} ${c.gv.join(" ")}`));
    if (!filt.q.split(/\s+/).every((w) => h.includes(w))) return false;
  }
  return true;
}

/* ---------------- Lịch tóm tắt cho thẻ ---------------- */
function sessionsBrief(sessions) {
  // gộp các buổi theo Thứ -> "T2 tiết 1–3"
  const seen = new Set(),
    parts = [];
  for (const s of sessions) {
    const k = s.thu + "|" + s.tietBD + "|" + s.soTiet;
    if (seen.has(k)) continue;
    seen.add(k);
    parts.push(
      `${thuShort(s.thu)} ${tietShort(s.tietBD, s.soTiet)}${s.online ? " (online)" : ""}`,
    );
  }
  return parts.join(" · ");
}

/* ---------------- Palette ---------------- */
// Lịch toàn trường có >2000 lớp HP: vẽ hết thì mỗi lần bấm mất ~0,8s -> chỉ vẽ phần đầu
const MAX_CARDS = 200;
function renderPalette() {
  const list = COURSES.filter(matches);
  // điện thoại ẩn bộ lọc nên phải nói đang lọc gì
  const loc = window.innerWidth <= 880 ? [filt.khoa && "K" + filt.khoa, filt.nganh, filt.lop] : [];
  el("paletteCount").textContent = [list.length + " lớp HP", ...loc].filter(Boolean).join(" · ");
  const box = el("plist");
  if (!list.length) {
    box.innerHTML = `<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>Không có học phần khớp bộ lọc.<br>Thử đổi khóa, ngành hoặc lớp.</div>`;
    return;
  }
  // vừa vào trang: danh sách cả trường không giúp gì -> chỉ bước đầu tiên
  if (list.length > MAX_CARDS && !filt.khoa && !filt.nganh && !filt.lop && !filt.q) {
    box.innerHTML = `<div class="empty">Chọn khóa và ngành để xem các lớp của bạn,<br>hoặc tìm theo tên môn.<br><button class="btn" id="pickFilt">Chọn khóa và ngành</button></div>`;
    el("pickFilt").onclick = () => {
      el("filterBar").classList.add("show"); // điện thoại đang ẩn bộ lọc
      el("fKhoa").focus();
    };
    return;
  }
  const focused = box.contains(document.activeElement) && document.activeElement.dataset.id;
  box.innerHTML =
    list.slice(0, MAX_CARDS).map(cardHTML).join("") +
    (list.length > MAX_CARDS
      ? `<div class="empty">Còn ${list.length - MAX_CARDS} lớp HP chưa hiện.<br>Chọn khóa, ngành hoặc gõ tên môn để thu hẹp.</div>`
      : "");
  box.querySelectorAll(".card").forEach((card) => {
    const id = card.dataset.id;
    if (focused === id) card.focus({ preventScroll: true });
    if (card.classList.contains("ok-card")) {
      card.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plain", id);
        e.dataTransfer.effectAllowed = "copy";
        card.style.opacity = ".4";
      });
      card.addEventListener("dragend", () => {
        card.style.opacity = "";
      });
    }
    card.addEventListener("click", () => {
      if (card.classList.contains("blocked")) {
        card.classList.remove("shake");
        void card.offsetWidth;
        card.classList.add("shake");
        showToast("Trùng giờ với " + conflictWith(byId[id]).join(", "));
        return;
      }
      // khung "Đã chọn" cao lên/thấp xuống: giữ thẻ vừa bấm đứng yên dưới con trỏ
      const y = card.getBoundingClientRect().top;
      toggleCourse(id);
      const now = box.querySelector(`[data-id="${CSS.escape(id)}"]`);
      if (now) box.scrollTop += now.getBoundingClientRect().top - y;
    });
  });
}
function cardHTML(c) {
  const st = courseStatus(c);
  const cls =
    st.state === "added"
      ? "added"
      : st.state === "conflict"
        ? "blocked"
        : "ok-card";
  const drag =
    st.state === "ok" ? 'draggable="true"' : 'draggable="false"';
  const nTh = c.th.length;
  const gv = c.gv[0]
    ? `<span class="tag gv" title="${esc(c.gv.join(", "))}">${esc(c.gv[0])}${c.gv.length > 1 ? " +" + (c.gv.length - 1) : ""}</span>`
    : "";
  const hasOnline = allSessions(c).some((s) => s.online);
  const ltBrief = c.lt.length ? sessionsBrief(c.lt) : "";
  const thBrief = nTh ? sessionsBrief(c.th[0].sessions) : "";
  return `<article class="card ${nTh ? "has-th" : ""} ${cls}" ${drag} data-id="${esc(c.id)}" role="button" tabindex="0" aria-label="${esc(`${c.ten}, nhóm ${c.nhom}${st.state === "conflict" ? ", trùng lịch" : ""}`)}" aria-pressed="${st.state === "added"}"${st.state === "conflict" ? ' aria-disabled="true"' : ""}>
    <div class="cmeta"><span title="Mã lớp học phần">${esc(c.maLop || c.maMon)}</span><span>·</span><span>Nhóm ${esc(c.nhom)}</span><span>·</span><span>K${esc(c.khoa)}</span></div>
    <h3 class="cname">${esc(c.ten)}</h3>
    <div class="cwhen">
${ltBrief ? `<div class="wrow"><span class="wl lt">LT</span><span class="wt">${esc(ltBrief)}</span></div>` : ""}
${thBrief ? `<div class="wrow"><span class="wl th">TH</span><span class="wt">${esc(thBrief)}${nTh > 1 ? ` · ${nTh} tổ` : ""}</span></div>` : ""}
    </div>
    <div class="ctags">
${c.soTC ? `<span class="tag tc">${esc(c.soTC)} TC</span>` : ""}
${c.syso ? `<span class="tag ss" title="Sỹ số lớp học phần theo file DKGD">${esc(c.syso)} SV</span>` : ""}
${c.nghi ? `<span class="tag nghi" title="File nguồn ghi hai dòng giống hệt nhau, có thể thiếu tiết. Hãy đối chiếu lịch chính thức.">⚠ Kiểm tra lịch</span>` : ""}
${hasOnline ? `<span class="tag onl">Online</span>` : ""}
${c.lop
  .slice(0, 2)
  .map((l) => `<span class="tag lop">${esc(l)}</span>`)
  .join("")}
${gv}
    </div>
  </article>`;
}
