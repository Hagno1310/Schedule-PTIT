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
el("suggestBtn").onclick = openSuggestModal;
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
    renderBoard();
    fitTray();
  }, 120);
});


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
