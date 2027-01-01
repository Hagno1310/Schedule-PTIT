/* O "Da chon": danh sach, keo chinh chieu cao, thu gon */
/* ---------------- Selected tray ---------------- */
function renderTray() {
  const items = state.added.map((a) => byId[a.id]).filter(Boolean);
  el("trayCount").textContent = `(${items.length})`;
  const tc = items.reduce((s, c) => s + (c.soTC || 0), 0);
  el("trayTC").textContent = `${tc} tín chỉ`;
  el("trayClear").style.visibility = items.length ? "" : "hidden";
  const box = el("trayList");
  if (!items.length) {
    box.innerHTML = `<div class="tray-empty">Chưa chọn học phần nào. Thêm từ danh sách bên dưới để xây thời khóa biểu.</div>`;
    return;
  }
  const thInfo = (t) =>
    `${thuShort(t.thu)} ${tietShort(t.tietBD, t.soTiet)}${t.online ? " · online" : ""}`;
  box.innerHTML = items
    .map((c) => {
      const a = addedEntry(c.id);
      let thRow = "";
      if (c.th.length > 1) {
        const placed = placedSessions(c.id);
        const opts = c.th
          .map((g) => {
            const bad = g.sessions.some((s) =>
              placed.some((p) => overlap(s, p)),
            );
            return `<option value="${esc(g.to)}" ${a.to === g.to ? "selected" : ""} ${bad && a.to !== g.to ? "disabled" : ""}>Tổ ${esc(g.to)} — ${esc(thInfo(g.sessions[0]))}${bad ? " (trùng)" : ""}</option>`;
          })
          .join("");
        thRow = `<div class="ti-th"><span class="ti-th-lb">TH</span><div class="sel sel-sm"><select data-to-id="${esc(c.id)}" title="Chọn nhóm thực hành">${opts}</select></div></div>`;
      } else if (c.th.length === 1) {
        thRow = `<div class="ti-th"><span class="ti-th-lb">TH</span><span class="ti-th-fix">Tổ ${esc(c.th[0].to)} — ${esc(thInfo(c.th[0].sessions[0]))}</span></div>`;
      }
      return `<div class="titem ${c.th.length ? "has-th" : ""}" data-id="${esc(c.id)}">
<div class="ti-top">
  <div class="ti-main">
    <div class="ti-name">${esc(c.ten)}</div>
    <div class="ti-sub">${esc(c.maLop || c.maMon)} · Nhóm ${esc(c.nhom)}${c.soTC ? " · " + c.soTC + " TC" : ""}${c.syso ? " · " + c.syso + " SV" : ""}</div>
  </div>
  <button class="ti-x" title="Bỏ chọn" aria-label="Bỏ chọn ${esc(c.ten)}" data-rm="${esc(c.id)}">×</button>
</div>
${thRow}
    </div>`;
    })
    .join("");
  fitTray();
  box.querySelectorAll(".ti-x").forEach(
    (b) =>
      (b.onclick = (e) => {
        e.stopPropagation();
        removeCourse(b.dataset.rm);
      }),
  );
  box.querySelectorAll("select[data-to-id]").forEach(
    (sel) =>
      (sel.onchange = (e) => {
        setTo(sel.dataset.toId, e.target.value);
      }),
  );
}


/* Khung chật thì rút gọn thẻ (2 mức) thay vì để nội dung bị cắt */
function fitTray() {
  const panel = el("trayPanel"),
    list = el("trayList");
  if (!panel || !list) return;
  panel.classList.remove("compact", "xcompact");
  const over = () => list.scrollHeight > list.clientHeight + 2;
  if (!over()) return;
  panel.classList.add("compact");
  if (over()) panel.classList.add("xcompact");
}

/* ---------------- Resize khung "Đã chọn" (chỉ trong phiên; mỗi lần mở luôn tự động ưu tiên) ---------------- */
const trayPanel = el("trayPanel"),
  trayResize = el("trayResize");
(function () {
  let dragging = false,
    startY = 0,
    startH = 0;
  // không cho kéo nhỏ hơn: tiêu đề + hàng phương án + 1 dòng danh sách
  const minH = () => {
    const head = trayPanel.querySelector(".tray-head");
    const plans = trayPanel.querySelector(".tray-plans");
    return (
      (head ? head.offsetHeight : 42) + (plans ? plans.offsetHeight : 0) + 42
    );
  };
  const clamp = (h) => {
    const ph = el("palettePanel").getBoundingClientRect().height;
    return Math.max(minH(), Math.min(Math.max(minH(), ph - 150), h));
  };
  const move = (y) => {
    trayPanel.classList.add("resized");
    trayPanel.style.height = clamp(startH + (y - startY)) + "px";
    fitTray();
  };
  const reset = () => {
    trayPanel.classList.remove("resized");
    trayPanel.style.height = "";
    fitTray();
  };
  trayResize.addEventListener("mousedown", (e) => {
    dragging = true;
    startY = e.clientY;
    startH = trayPanel.getBoundingClientRect().height;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "row-resize";
    e.preventDefault();
  });
  window.addEventListener("mousemove", (e) => {
    if (dragging) move(e.clientY);
  });
  window.addEventListener("mouseup", () => {
    if (dragging) {
      dragging = false;
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    }
  });
  trayResize.addEventListener(
    "touchstart",
    (e) => {
      dragging = true;
      startY = e.touches[0].clientY;
      startH = trayPanel.getBoundingClientRect().height;
    },
    { passive: true },
  );
  window.addEventListener(
    "touchmove",
    (e) => {
      if (dragging) move(e.touches[0].clientY);
    },
    { passive: true },
  );
  window.addEventListener("touchend", () => {
    dragging = false;
  });
  trayResize.addEventListener("dblclick", reset); // nhấp đúp: về tự động ưu tiên
})();

/* ---------------- Thu gọn ô "Đã chọn" ---------------- */
function applyTrayCollapsed() {
  const v = !!state.trayCollapsed;
  el("trayPanel").classList.toggle("collapsed", v);
  const rz = el("trayResize");
  if (rz) rz.style.display = v ? "none" : "";
}
el("trayToggle").onclick = () => {
  state.trayCollapsed = !state.trayCollapsed;
  save();
  applyTrayCollapsed();
};
