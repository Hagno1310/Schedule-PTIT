/* Canh bao mem: khong chan viec chon, chi nhac nhung diem bat tien */

const SOFT = {
  maxTC: 24, // tran tin chi mot hoc ky
  maxRun: 5, // so tiet lien tuc toi da truoc khi canh bao
};

const placeOf = (s) => (s.online ? "ONL" : s.nha || s.phong || "");

/* Xet TUNG TUAN roi gop ket qua: cac buoi o tuan khac nhau khong "lien tiep" voi nhau,
   gop tiet (mergeContiguous) chi dung de hien thi nen khong duoc dung de tinh o day. */
function softWarnings() {
  const out = new Set();
  const tc = state.added.reduce(
    (n, a) => n + ((byId[a.id] && byId[a.id].soTC) || 0),
    0,
  );
  if (tc > SOFT.maxTC)
    out.add(`Tổng <b>${tc} tín chỉ</b>, vượt trần ${SOFT.maxTC} TC của một kỳ`);

  const weeks = [];
  if (viewWeek > 0) weeks.push(viewWeek);
  else for (let w = 1; w <= MAXWEEK; w++) weeks.push(w);

  let maxOffDays = 0;
  for (const w of weeks) {
    const days = {};
    for (const b of currentBlocks(w)) (days[b.s.thu] = days[b.s.thu] || []).push(b);
    maxOffDays = Math.max(
      maxOffDays,
      Object.keys(days).filter((d) => days[d].some((b) => !b.s.online)).length,
    );
    for (const thu of Object.keys(days)) {
      const items = days[thu].sort((a, b) => a.s.tietBD - b.s.tietBD);
      // chuoi tiet lien tuc trong ngay
      let lo = items[0].s.tietBD,
        hi = items[0].s.tietBD + items[0].s.soTiet - 1;
      const flush = () => {
        const n = hi - lo + 1;
        if (n >= SOFT.maxRun)
          out.add(`${THU_NAME[thu]} học <b>${n} tiết liền</b> (tiết ${lo}–${hi})`);
      };
      for (let i = 1; i < items.length; i++) {
        const s = items[i].s;
        if (s.tietBD <= hi + 1) hi = Math.max(hi, s.tietBD + s.soTiet - 1);
        else {
          flush();
          lo = s.tietBD;
          hi = s.tietBD + s.soTiet - 1;
        }
      }
      flush();
      // doi dia diem ma khong kip nghi (ke nhau hoac cach 1 tiet)
      for (let i = 1; i < items.length; i++) {
        const a = items[i - 1].s,
          b = items[i].s;
        const gap = b.tietBD - (a.tietBD + a.soTiet);
        if (gap < 0 || gap > 1) continue;
        const pa = placeOf(a),
          pb = placeOf(b);
        if (!pa || !pb || pa === pb) continue;
        const name = (x) => (x === "ONL" ? "buổi online" : "nhà " + esc(x));
        out.add(
          `${THU_NAME[thu]}: ${name(pa)} → ${name(pb)} chỉ cách <b>${gap} tiết</b> (tiết ${a.tietBD + a.soTiet - 1} → ${b.tietBD})`,
        );
      }
    }
  }
  if (maxOffDays >= 6) out.add(`Có tuần phải đến trường <b>${maxOffDays} ngày</b>`);
  return [...out];
}

function renderWarnings() {
  const box = el("softBanner");
  if (!box) return;
  const w = state.added.length ? softWarnings() : [];
  if (!w.length) {
    box.classList.remove("show");
    return;
  }
  box.classList.add("show");
  const top = w.slice(0, 4); // nhieu qua thi chi hien 4 dong dau cho do roi
  el("softText").innerHTML =
    (w.length === 1 ? w[0] : top.map((t) => "• " + t).join("<br>")) +
    (w.length > top.length ? `<br>• … và ${w.length - top.length} lưu ý khác` : "");
}
