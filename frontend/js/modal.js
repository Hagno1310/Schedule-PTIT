/* Modal dung chung */
/* ---------------- Thông báo ngắn ở đáy màn hình ---------------- */
let toastTimer;
function showToast(msg, undo) {
  const t = el("toast");
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Hoàn tác</button>' : ""}`;
  t.classList.add("show");
  const hide = () => t.classList.remove("show");
  const arm = () => {
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hide, 7000);
  };
  arm();
  t.onmouseenter = t.onfocusin = () => clearTimeout(toastTimer);
  t.onmouseleave = t.onfocusout = arm;
  if (undo)
    t.querySelector("button").onclick = () => {
      hide();
      undo();
    };
}
/* ---------------- Modal dùng chung ---------------- */
let modalOpener = null; // trả focus về nút đã mở modal khi đóng
function openModal(html, wide) {
  if (!el("modalOverlay").classList.contains("show")) modalOpener = document.activeElement;
  // wide = true -> .wide (720px) | "xwide" -> .xwide (1060px, dùng cho so sánh)
  el("modalBox").classList.toggle("wide", wide === true);
  el("modalBox").classList.toggle("xwide", wide === "xwide");
  el("modalBox").innerHTML = html;
  const h = el("modalBox").querySelector("h3");
  el("modalBox").setAttribute("aria-label", h ? h.textContent.trim() : "");
  // nút Back của điện thoại đóng cửa sổ thay vì thoát trang
  if (!(history.state && history.state.modal)) history.pushState({ modal: 1 }, "");
  el("modalOverlay").classList.add("show");
  el("modalBox").scrollTop = 0;
  el("modalBox").focus({ preventScroll: true });
}
function closeModal() {
  el("modalOverlay").classList.remove("show");
  el("modalBox").innerHTML = "";
  if (modalOpener && modalOpener.isConnected) modalOpener.focus({ preventScroll: true });
  modalOpener = null;
}
el("modalOverlay").addEventListener("mousedown", (e) => {
  if (e.target === el("modalOverlay")) closeModal();
});
document.addEventListener("keydown", (e) => {
  const open = el("modalOverlay").classList.contains("show");
  if (e.key === "Escape") {
    if (open) closeModal();
    else closePop();
  } else if (e.key === "Tab" && open) {
    // giữ Tab trong modal
    const f = [...el("modalBox").querySelectorAll("button,select,input,a[href],[tabindex='0']")].filter(
      (x) => !x.disabled && x.offsetParent,
    );
    if (!f.length) return;
    const first = f[0],
      last = f[f.length - 1],
      cur = document.activeElement;
    if (e.shiftKey && (cur === first || cur === el("modalBox"))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && cur === last) {
      e.preventDefault();
      first.focus();
    }
  } else if (
    (e.key === "Enter" || e.key === " ") &&
    e.target.matches &&
    e.target.matches(".card,.blk,label.btn")
  ) {
    e.preventDefault(); // thẻ, buổi học và nút chọn file dùng được bằng bàn phím
    e.target.click();
    if (e.target.matches(".blk")) el("popRm").focus();
  }
});
window.addEventListener("popstate", () => {
  if (el("modalOverlay").classList.contains("show")) closeModal();
});
function openConfirm({
  title,
  message,
  confirmLabel = "Đồng ý",
  danger = false,
  onConfirm,
}) {
  openModal(
    `<h3>${esc(title)}</h3><p>${esc(message)}</p>` +
      `<div class="m-foot"><button class="btn" id="mCancel">Hủy</button>` +
      `<button class="btn ${danger ? "danger-solid" : "primary"}" id="mOk">${esc(confirmLabel)}</button></div>`,
  );
  el("mCancel").onclick = closeModal;
  el("mOk").onclick = () => {
    closeModal();
    onConfirm && onConfirm();
  };
  el(danger ? "mCancel" : "mOk").focus(); // Enter lỡ tay không được xóa dữ liệu
}
