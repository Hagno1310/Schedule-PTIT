/* Nhieu phuong an xep lich (luu song song, doi qua lai de so sanh) */

/* state.plans = [{name, added:[{id,to}]}]; state.cur = chi so dang mo.
   state.added luon tro toi plans[cur].added (save() trong state.js dong bo nguoc). */
function initPlans() {
  if (!Array.isArray(state.plans) || !state.plans.length) {
    state.plans = [{ name: "Phương án 1", added: state.added || [] }];
    state.cur = 0;
  }
  if (!(state.cur >= 0 && state.cur < state.plans.length)) state.cur = 0;
  state.added = state.plans[state.cur].added || [];
}
initPlans(); // chay ngay khi nap, truoc moi lan render

const planTC = (added) =>
  added.reduce((s, a) => s + ((byId[a.id] && byId[a.id].soTC) || 0), 0);

function renderPlans() {
  const sel = el("planSel");
  if (!sel) return;
  sel.innerHTML = state.plans
    .map(
      (p, i) =>
        `<option value="${i}" ${i === state.cur ? "selected" : ""}>${esc(p.name)} · ${planTC(p.added)} TC</option>`,
    )
    .join("");
}

function switchPlan(i) {
  if (i === state.cur || !state.plans[i]) return;
  save(); // chot phuong an hien tai truoc khi doi
  state.cur = i;
  state.added = state.plans[i].added || [];
  save();
  renderAll();
}

function addPlan(name, added) {
  save();
  state.plans.push({
    name: name || `Phương án ${state.plans.length + 1}`,
    added: (added || []).map((a) => ({ id: a.id, to: a.to })),
  });
  state.cur = state.plans.length - 1;
  state.added = state.plans[state.cur].added;
  save();
  renderAll();
}

function openPlanMenu() {
  const p = state.plans[state.cur];
  openModal(
    `<h3>Phương án</h3>
     <div class="m-field"><span class="m-lb">Tên phương án</span>
       <div class="m-file"><input id="plName" aria-label="Tên phương án" type="text" value="${esc(p.name)}" spellcheck="false"/></div>
     </div>
     <p class="m-note">Đang có <b>${state.plans.length}</b> phương án · phương án này <b>${p.added.length}</b> lớp HP · <b>${planTC(p.added)}</b> tín chỉ.</p>
     <div class="m-actions">
       <button class="m-act" id="plNew"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>Tạo phương án trống</button>
       <button class="m-act" id="plCmp" ${state.plans.length < 2 ? "disabled" : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/></svg>So sánh 2 phương án</button>
       <button class="m-act" id="plCopy"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>Nhân bản phương án này</button>
       <button class="m-act danger" id="plDel" ${state.plans.length < 2 ? "disabled" : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>Xóa phương án này</button>
     </div>
     <div class="m-foot"><button class="btn" id="mCancel">Hủy</button>
     <button class="btn primary" id="mOk">Lưu tên</button></div>`,
  );
  el("mCancel").onclick = closeModal;
  el("mOk").onclick = () => {
    const v = el("plName").value.trim();
    if (v) {
      state.plans[state.cur].name = v;
      save();
      renderAll();
    }
    closeModal();
  };
  el("plCmp").onclick = () => {
    if (state.plans.length < 2) return;
    closeModal();
    openCompareModal();
  };
  el("plNew").onclick = () => {
    closeModal();
    addPlan(null, []);
  };
  el("plCopy").onclick = () => {
    closeModal();
    addPlan(state.plans[state.cur].name + " (bản sao)", state.added);
  };
  el("plDel").onclick = () => {
    if (state.plans.length < 2) return;
    closeModal();
    openConfirm({
      title: "Xóa phương án?",
      message: `Xóa "${state.plans[state.cur].name}" cùng ${state.added.length} lớp HP trong đó.`,
      confirmLabel: "Xóa",
      danger: true,
      onConfirm: () => {
        state.plans.splice(state.cur, 1);
        state.cur = Math.max(0, state.cur - 1);
        state.added = state.plans[state.cur].added;
        save();
        renderAll();
      },
    });
  };
  el("plName").focus();
  el("plName").select();
}
