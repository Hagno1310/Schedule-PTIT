/* Modal dung chung */
/* ---------------- Modal dùng chung ---------------- */
function openModal(html, wide) {
  // wide = true -> .wide (720px) | "xwide" -> .xwide (1060px, dùng cho so sánh)
  el("modalBox").classList.toggle("wide", wide === true);
  el("modalBox").classList.toggle("xwide", wide === "xwide");
  el("modalBox").innerHTML = html;
  el("modalOverlay").classList.add("show");
}
function closeModal() {
  el("modalOverlay").classList.remove("show");
  el("modalBox").innerHTML = "";
}
el("modalOverlay").addEventListener("mousedown", (e) => {
  if (e.target === el("modalOverlay")) closeModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeModal();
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
  el("mOk").focus();
}
