/* Gan su kien + khoi dong */
/* ---------------- Actions ---------------- */
el("clearBtn").onclick = () => {
  if (!state.added.length) return;
  openConfirm({
    title: "Xóa toàn bộ lịch?",
    message: `Bỏ tất cả ${state.added.length} lớp học phần đã xếp. Hành động này không thể hoàn tác.`,
    confirmLabel: "Xóa hết",
    danger: true,
    onConfirm: () => {
      state.added = [];
      save();
      renderAll();
    },
  });
};
el("trayClear").onclick = () => {
  if (!state.added.length) return;
  openConfirm({
    title: "Bỏ chọn tất cả?",
    message: `Bỏ ${state.added.length} lớp học phần khỏi danh sách đã chọn.`,
    confirmLabel: "Bỏ hết",
    danger: true,
    onConfirm: () => {
      state.added = [];
      save();
      renderAll();
    },
  });
};

el("exportBtn").onclick = openExportModal;
el("suggestBtn").onclick = () => openSuggestModal(); // không truyền event vào preset
el("planSel").onchange = (e) => switchPlan(parseInt(e.target.value, 10));
el("planMenu").onclick = openPlanMenu;
el("importFile").onchange = (e) => {
  const f = e.target.files[0];
  if (f) importData(f);
  e.target.value = "";
};
document.querySelectorAll(".mobtabs button").forEach(
  (b) =>
    (b.onclick = () => {
      document
        .querySelectorAll(".mobtabs button")
        .forEach((x) => x.classList.remove("on"));
      b.classList.add("on");
      const t = b.dataset.tab;
      el("palettePanel").classList.toggle("hide", t !== "palette");
      el("boardPanel").classList.toggle("hide", t !== "board");
      if (t === "board") renderBoard();
    }),
);

/* ---------------- Header mobile: menu hành động + bật/tắt bộ lọc ---------------- */
const actionsWrap = el("actionsWrap");
el("actionsToggle").onclick = (e) => {
  e.stopPropagation();
  actionsWrap.classList.toggle("open");
};
el("actionsMenu").addEventListener("click", (e) => {
  if (e.target.closest(".btn")) actionsWrap.classList.remove("open");
});
document.addEventListener("click", (e) => {
  if (!e.target.closest("#actionsWrap"))
    actionsWrap.classList.remove("open");
});
el("filterToggle").onclick = () =>
  el("filterBar").classList.toggle("show");

let rz;
window.addEventListener("resize", () => {
  clearTimeout(rz);
  rz = setTimeout(() => {
    if (state.sideW) setSideW(state.sideW, false); // ép lại giới hạn theo cỡ cửa sổ mới
    syncSemLabel();
    renderBoard();
    fitTray();
  }, 120);
});


/* ---------------- Kéo đổi bề ngang khung trái ---------------- */
const SIDE_MIN = 280; // hẹp hơn nữa thì tiêu đề khung trái bị gãy dòng
const sideMax = () => Math.min(620, Math.round(window.innerWidth * 0.55));
function setSideW(px, save_) {
  const w = Math.max(SIDE_MIN, Math.min(sideMax(), Math.round(px)));
  document.documentElement.style.setProperty("--sidew", w + "px");
  if (save_) {
    state.sideW = w;
    save();
  }
  return w;
}
(function () {
  const bar = el("sideResize");
  if (!bar) return;
  if (state.sideW) setSideW(state.sideW);
  let dragging = false,
    raf = 0;
  const apply = (x) => {
    const left = el("palettePanel").getBoundingClientRect().left;
    setSideW(x - left, false);
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0;
        renderBoard(); // khối trên lưới đặt theo pixel -> phải vẽ lại
      });
  };
  const stop = () => {
    if (!dragging) return;
    dragging = false;
    bar.classList.remove("on");
    document.body.style.userSelect = "";
    document.body.style.cursor = "";
    state.sideW = parseInt(
      getComputedStyle(document.documentElement).getPropertyValue("--sidew"),
      10,
    );
    save();
    renderBoard();
  };
  bar.addEventListener("mousedown", (e) => {
    dragging = true;
    bar.classList.add("on");
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
    e.preventDefault();
  });
  window.addEventListener("mousemove", (e) => {
    if (dragging) apply(e.clientX);
  });
  window.addEventListener("mouseup", stop);
  bar.addEventListener(
    "touchstart",
    () => {
      dragging = true;
      bar.classList.add("on");
    },
    { passive: true },
  );
  window.addEventListener(
    "touchmove",
    (e) => {
      if (dragging) apply(e.touches[0].clientX);
    },
    { passive: true },
  );
  window.addEventListener("touchend", stop);
  bar.addEventListener("dblclick", () => {
    document.documentElement.style.removeProperty("--sidew");
    delete state.sideW;
    save();
    renderBoard();
  });
})();

/* ---------------- Chọn học kỳ (chỉ hiện khi backend có nhiều kỳ) ---------------- */
function initSemesters() {
  const list = (DATA.meta && DATA.meta.semesters) || [];
  if (list.length < 2) return;
  const cur = DATA.meta.slug;
  el("semSel").innerHTML = list
    .map(
      (x) =>
        `<option value="${esc(x.slug)}" ${x.slug === cur ? "selected" : ""}>${esc(x.semester)}</option>`,
    )
    .join("");
  el("semGroup").style.display = "";
  el("semSel").onchange = (e) => {
    localStorage.setItem("ptit-sem", e.target.value);
    location.reload();
  };
}

/* ---------------- Boot ---------------- */
if (!SCHEDULE_DATA) {
  el("plist").innerHTML =
    `<div class="empty">Chưa có dữ liệu.<br>Bấm <b>Nhập Excel</b> ở thanh trên, hoặc chạy <b>python backend/build_data.py</b>.</div>`;
}
initFilters();
initSemesters();
refreshLopOptions();
initWeeks();
applyTrayCollapsed();
renderAll();
applyShareHash(); // mở lịch nếu vào bằng link chia sẻ
