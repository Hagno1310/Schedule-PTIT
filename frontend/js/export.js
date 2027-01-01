/* Xuat lich: modal, xlsx (tu dong goi ZIP), json, png */
/* ---------------- Modal Xuất (chọn định dạng + tên file) ---------------- */
function openExportModal() {
  if (!needSelection()) return;
  const fmts = [
    {
      k: "xlsx",
      label: "Bảng Excel",
      ext: ".xlsx",
      icon: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
    },
    {
      k: "png",
      label: "Ảnh PNG",
      ext: ".png",
      icon: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.6"/><path d="M21 15l-5-5L5 21"/>',
    },
    {
      k: "json",
      label: "Lưu file chọn",
      ext: ".json",
      icon: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h7"/>',
    },
    {
      k: "ics",
      label: "Lịch .ics",
      ext: ".ics",
      icon: '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    },
    {
      k: "link",
      label: "Link chia sẻ",
      ext: "",
      icon: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19"/>',
    },
    {
      k: "print",
      label: "In / PDF",
      ext: "",
      icon: '<path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z"/>',
    },
  ];
  openModal(
    `<h3>Xuất thời khóa biểu</h3>` +
      `<div class="m-field"><span class="m-lb">Định dạng</span><div class="m-formats">` +
      fmts
        .map(
          (f, i) =>
            `<button class="m-fmt ${i === 0 ? "on" : ""}" data-k="${f.k}" data-ext="${f.ext}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${f.icon}</svg>${esc(f.label)}</button>`,
        )
        .join("") +
      `</div></div>` +
      `<div class="m-field" id="mNameField"><span class="m-lb">Tên file</span><div class="m-file"><input id="mName" aria-label="Tên file" type="text" value="lich-hoc-iuclub" spellcheck="false"/><span class="m-ext" id="mExt">.xlsx</span></div></div>` +
      `<div class="m-foot"><button class="btn" id="mCancel">Hủy</button><button class="btn primary" id="mOk">Xuất</button></div>`,
  );
  let fmt = "xlsx";
  el("modalBox")
    .querySelectorAll(".m-fmt")
    .forEach(
      (b) =>
        (b.onclick = () => {
          el("modalBox")
            .querySelectorAll(".m-fmt")
            .forEach((x) => x.classList.remove("on"));
          b.classList.add("on");
          fmt = b.dataset.k;
          el("mExt").textContent = b.dataset.ext;
          const noName = fmt === "print" || fmt === "link";
          el("mNameField").style.display = noName ? "none" : "";
          el("mOk").textContent =
            fmt === "print" ? "In" : fmt === "link" ? "Tạo link" : "Xuất";
        }),
    );
  el("mCancel").onclick = closeModal;
  el("mOk").onclick = () => {
    const base =
      (el("mName") ? el("mName").value : "")
        .trim()
        .replace(/[\\/:*?"<>|]+/g, "")
        .replace(/\.(xlsx|png|json|ics)$/i, "") || "lich-hoc-iuclub";
    closeModal();
    if (fmt === "xlsx") exportXLSX(base + ".xlsx");
    else if (fmt === "png") exportPNG(base + ".png");
    else if (fmt === "json") exportJSON(base + ".json");
    else if (fmt === "ics") exportICS(base + ".ics");
    else if (fmt === "link") openShareModal();
    else window.print();
  };
  el("mName").focus();
  el("mName").select();
}

/* ---------------- Export ---------------- */
function download(blob, name) {
  const u = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1500);
}
function needSelection() {
  if (!state.added.length) {
    alert("Chưa có lớp học phần nào để xuất.");
    return false;
  }
  return true;
}
// ---- Xuất Excel .xlsx (thuần JS, cột tự vừa chữ, header nền thương hiệu, khóa dòng tiêu đề) ----
const XLSX_HEAD = [
  "Thứ",
  "Tiết",
  "Giờ",
  "Loại",
  "Mã lớp HP",
  "Mã môn",
  "Tên môn",
  "Nhóm",
  "Tổ",
  "Phòng",
  "Nhà",
  "Giảng viên",
  "Tuần",
  "Số TC",
  "Lớp",
];
function scheduleRows() {
  const items = currentBlocks(0).sort(
    (a, b) => a.s.thu - b.s.thu || a.s.tietBD - b.s.tietBD,
  );
  return items.map((it) => {
    const c = it.c,
      s = it.s;
    return [
      THU_NAME[s.thu],
      tietLabel(s.tietBD, s.soTiet),
      rangeTime(s.tietBD, s.soTiet),
      it.label.startsWith("TH") ? "Thực hành" : "Lý thuyết",
      c.maLop || c.maMon,
      c.maMon,
      c.ten,
      c.nhom,
      it.to || "",
      s.online ? "Online" : s.phong,
      s.nha || "",
      s.gv || c.gv.join("; "),
      weekLabel(s.tuan),
      c.soTC != null ? String(c.soTC) : "",
      c.lop.join("; "),
    ];
  });
}
function xmlEsc(s) {
  return String(s == null ? "" : s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
}
function colLetter(n) {
  let s = "";
  n++;
  while (n) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++)
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function zipStore(files) {
  const enc = new TextEncoder();
  const u16 = (n) => [n & 255, (n >> 8) & 255],
    u32 = (n) => [
      n & 255,
      (n >> 8) & 255,
      (n >> 16) & 255,
      (n >>> 24) & 255,
    ];
  const parts = [],
    central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name),
      data = f.data,
      crc = crc32(data);
    const lh = Uint8Array.from([
      0x50,
      0x4b,
      0x03,
      0x04,
      ...u16(20),
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u32(crc),
      ...u32(data.length),
      ...u32(data.length),
      ...u16(name.length),
      ...u16(0),
    ]);
    parts.push(lh, name, data);
    central.push(
      Uint8Array.from([
        0x50,
        0x4b,
        0x01,
        0x02,
        ...u16(20),
        ...u16(20),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u32(crc),
        ...u32(data.length),
        ...u32(data.length),
        ...u16(name.length),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u32(0),
        ...u32(offset),
      ]),
      name,
    );
    offset += lh.length + name.length + data.length;
  }
  let cdSize = 0;
  for (const c of central) cdSize += c.length;
  const eocd = Uint8Array.from([
    0x50,
    0x4b,
    0x05,
    0x06,
    ...u16(0),
    ...u16(0),
    ...u16(files.length),
    ...u16(files.length),
    ...u32(cdSize),
    ...u32(offset),
    ...u16(0),
  ]);
  const all = [...parts, ...central, eocd];
  let total = 0;
  for (const a of all) total += a.length;
  const out = new Uint8Array(total);
  let p = 0;
  for (const a of all) {
    out.set(a, p);
    p += a.length;
  }
  return out;
}
function buildXlsx(head, rows) {
  const enc = new TextEncoder();
  const widths = head.map((h, ci) => {
    let mx = String(h).length;
    for (const r of rows)
      mx = Math.max(mx, String(r[ci] == null ? "" : r[ci]).length);
    return Math.min(60, Math.max(8, Math.round(mx * 1.15) + 2));
  });
  const cols = widths
    .map(
      (w, i) =>
        `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`,
    )
    .join("");
  const cell = (ci, ri, val, style) =>
    `<c r="${colLetter(ci)}${ri}" t="inlineStr"${style ? ` s="${style}"` : ""}><is><t xml:space="preserve">${xmlEsc(val)}</t></is></c>`;
  let body =
    `<row r="1">` +
    head.map((h, ci) => cell(ci, 1, h, 1)).join("") +
    `</row>`;
  rows.forEach((r, ri) => {
    body +=
      `<row r="${ri + 2}">` +
      r.map((v, ci) => cell(ci, ri + 2, v, 0)).join("") +
      `</row>`;
  });
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${body}</sheetData></worksheet>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF6D33D6"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const wb = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Lịch học" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
  return zipStore([
    { name: "[Content_Types].xml", data: enc.encode(ct) },
    { name: "_rels/.rels", data: enc.encode(rootRels) },
    { name: "xl/workbook.xml", data: enc.encode(wb) },
    { name: "xl/_rels/workbook.xml.rels", data: enc.encode(wbRels) },
    { name: "xl/styles.xml", data: enc.encode(styles) },
    { name: "xl/worksheets/sheet1.xml", data: enc.encode(sheet) },
  ]);
}
function exportXLSX(fname) {
  if (!needSelection()) return;
  const bytes = buildXlsx(XLSX_HEAD, scheduleRows());
  download(
    new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    fname || "lich-hoc-iuclub.xlsx",
  );
}
function exportJSON(fname) {
  if (!needSelection()) return;
  const payload = {
    app: "ptit-schedule",
    v: 1,
    semester: DATA.meta.semester || "",
    added: state.added,
  };
  download(
    new Blob([JSON.stringify(payload, null, 1)], {
      type: "application/json",
    }),
    fname || "lich-hoc-iuclub.json",
  );
}
// ---- Import lịch từ .xlsx / .csv / .json (để xem lại lịch bạn bè chia sẻ) ----

function roundRect(x, X, Y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  x.beginPath();
  x.moveTo(X + r, Y);
  x.arcTo(X + w, Y, X + w, Y + h, r);
  x.arcTo(X + w, Y + h, X, Y + h, r);
  x.arcTo(X, Y + h, X, Y, r);
  x.arcTo(X, Y, X + w, Y, r);
  x.closePath();
}
function wrapText(ctx, text, X, Y, maxW, lh, maxLines) {
  const words = String(text).split(/\s+/);
  let line = "",
    ln = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + " " + words[i] : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, X, Y);
      Y += lh;
      ln++;
      line = words[i];
      if (ln === maxLines - 1) {
        let rest = words.slice(i).join(" "),
          full = rest;
        while (rest && ctx.measureText(rest + "…").width > maxW)
          rest = rest.slice(0, -1);
        ctx.fillText(rest === full ? rest : rest.trim() + "…", X, Y);
        return;
      }
    } else line = test;
  }
  ctx.fillText(line, X, Y);
}
function exportPNG(fname) {
  if (!needSelection()) return;
  const scale = 2,
    cols = DAYS.length,
    pad = 24,
    titleH = 58,
    timeW = 70,
    headH = 52,
    rowH = 52;
  const W = 1180,
    colW = (W - pad * 2 - timeW) / cols,
    H = pad * 2 + titleH + headH + rowH * MAXTIET;
  const cv = document.createElement("canvas");
  cv.width = W * scale;
  cv.height = H * scale;
  const x = cv.getContext("2d");
  x.scale(scale, scale);
  x.textBaseline = "middle";
  x.fillStyle = "#fff";
  x.fillRect(0, 0, W, H);
  x.fillStyle = "#171A21";
  x.font = "700 20px 'Segoe UI',sans-serif";
  x.textAlign = "left";
  x.fillText(
    "Thời khóa biểu — " + (DATA.meta.semester || "PTIT"),
    pad,
    pad + 14,
  );
  x.fillStyle = "#606A7B";
  x.font = "600 12px 'Segoe UI',sans-serif";
  x.fillText(
    (viewWeek ? "Tuần " + viewWeek : "Tất cả tuần") +
      "  ·  " +
      state.added.length +
      " lớp HP",
    pad,
    pad + 34,
  );
  const ox = pad,
    oy = pad + titleH;
  x.textAlign = "center";
  for (let i = 0; i < cols; i++) {
    const cx = ox + timeW + colW * i + colW / 2,
      dd = dayDateStr(DAYS[i].thu, viewWeek);
    x.fillStyle = "#171A21";
    x.font = "700 13px 'Segoe UI',sans-serif";
    x.fillText(DAYS[i].label, cx, oy + headH / 2 - (dd ? 7 : 0));
    if (dd) {
      x.fillStyle = "#173da8";
      x.font = "700 11px 'Space Mono',monospace";
      x.fillText(dd, cx, oy + headH / 2 + 9);
    }
  }
  for (let t = 0; t <= MAXTIET; t++) {
    const y = oy + headH + rowH * t;
    x.strokeStyle =
      t > 0 && KIP_STARTS.has(t + 1) ? "#D7DEE8" : "#EEF1F6";
    x.beginPath();
    x.moveTo(ox, y);
    x.lineTo(ox + timeW + colW * cols, y);
    x.stroke();
    if (t < MAXTIET) {
      x.textAlign = "left";
      x.fillStyle = "#171A21";
      x.font = "700 13px 'Space Mono',monospace";
      x.fillText(String(t + 1), ox + 9, y + rowH / 2 - 7);
      x.fillStyle = "#95A0B1";
      x.font = "10px 'Space Mono',monospace";
      x.fillText(tietStart(t + 1), ox + 9, y + rowH / 2 + 8);
    }
  }
  for (let i = 0; i <= cols; i++) {
    const vx = ox + timeW + colW * i;
    x.strokeStyle = "#EEF1F6";
    x.beginPath();
    x.moveTo(vx, oy + headH);
    x.lineTo(vx, oy + headH + rowH * MAXTIET);
    x.stroke();
  }
  x.strokeStyle = "#E1E6EE";
  x.strokeRect(ox, oy, timeW + colW * cols, headH + rowH * MAXTIET);
  let blocks = currentBlocks(viewWeek);
  const COL = {
    lt: ["#E9EFFE", "#2563EB", "#173da8"],
    th: ["#FBEED2", "#E8890C", "#8a5106"],
    onl: ["#EEE7FD", "#7C3AED", "#54219e"],
  };
  const dayIndex = Object.fromEntries(DAYS.map((d, i) => [d.thu, i]));
  for (const d of DAYS) {
    const items = blocks.filter((b) => b.s.thu === d.thu);
    if (!items.length) continue;
    const { lanes } = layoutDay(items);
    const di = dayIndex[d.thu];
    for (const it of items) {
      const lw = colW / lanes,
        bx = ox + timeW + di * colW + it.lane * lw + 2,
        by = oy + headH + (it.s.tietBD - 1) * rowH + 2,
        bw = lw - 4,
        bh = it.s.soTiet * rowH - 4;
      const c = COL[it.kind] || COL.lt;
      roundRect(x, bx, by, bw, bh, 7);
      x.fillStyle = c[0];
      x.fill();
      roundRect(x, bx, by, 4, bh, 2);
      x.fillStyle = c[1];
      x.fill();
      x.fillStyle = c[2];
      x.textAlign = "left";
      x.font = "700 9px 'Space Mono',monospace";
      x.fillText(
        it.label + "  " + tietShort(it.s.tietBD, it.s.soTiet),
        bx + 9,
        by + 11,
      );
      x.font = "700 11px 'Segoe UI',sans-serif";
      wrapText(
        x,
        it.c.ten,
        bx + 9,
        by + 25,
        bw - 13,
        13,
        bh > 70 ? 2 : 1,
      );
      x.font = "700 8.5px 'Space Mono',monospace";
      x.fillText(
        (it.c.maLop || it.c.maMon) +
          " · N" +
          it.c.nhom +
          (it.to ? " · T" + it.to : ""),
        bx + 9,
        by + bh - 15,
      );
      x.font = "600 9px 'Space Mono',monospace";
      x.fillText(
        it.s.online
          ? "Online"
          : it.s.phong + (it.s.nha ? " · " + it.s.nha : ""),
        bx + 9,
        by + bh - 4,
      );
      if (it.conflict) {
        x.strokeStyle = "#DC2626";
        x.lineWidth = 1.5;
        roundRect(x, bx, by, bw, bh, 7);
        x.stroke();
        x.lineWidth = 1;
      }
    }
  }
  cv.toBlob((b) => download(b, fname || "thoi-khoa-bieu-iuclub.png"));
}

/* ---------------- Xuất .ics (nạp vào Google / Apple Calendar) ---------------- */
function icsEsc(s) {
  return String(s == null ? "" : s)
    .replace(/[\;,]/g, (c) => "\\" + c)
    .replace(/\r?\n/g, "\n");
}
function icsFold(line) {
  // RFC 5545: không quá 75 octet mỗi dòng
  let out = "";
  while (line.length > 73) {
    out += line.slice(0, 73) + "\r\n ";
    line = line.slice(73);
  }
  return out + line;
}
function icsStamp(iso, thu, hhmm) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + (thu - 2));
  const [h, m] = hhmm.split(":");
  return (
    d.getFullYear() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    "T" +
    h +
    m +
    "00"
  );
}
function exportICS(fname) {
  if (!needSelection()) return;
  if (!Object.keys(WEEKDATES).length) {
    alert("File dữ liệu không có ngày bắt đầu tuần nên không tạo được .ics.");
    return;
  }
  const now = new Date();
  const stamp =
    now.getUTCFullYear() +
    pad(now.getUTCMonth() + 1) +
    pad(now.getUTCDate()) +
    "T" +
    pad(now.getUTCHours()) +
    pad(now.getUTCMinutes()) +
    "00Z";
  const L = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//IU Club//Xep lich hoc//VI",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:" + icsEsc(DATA.meta.semester || "Lịch học"),
  ];
  let n = 0;
  for (const it of currentBlocks(0)) {
    const c = it.c,
      s = it.s;
    const weeks =
      s.tuan && s.tuan.length
        ? s.tuan
        : Object.keys(WEEKDATES).map(Number).sort((a, b) => a - b);
    const kind = it.kind === "onl" ? "Online" : it.label.startsWith("LT") ? "LT" : "TH";
    for (const w of weeks) {
      const iso = WEEKDATES[w];
      if (!iso) continue;
      n++;
      L.push(
        "BEGIN:VEVENT",
        `UID:${c.id}-${it.to || "0"}-${s.thu}-${s.tietBD}-w${w}@iuclub`,
        "DTSTAMP:" + stamp,
        "DTSTART:" + icsStamp(iso, s.thu, tietStart(s.tietBD)),
        "DTEND:" + icsStamp(iso, s.thu, tietEnd(s.tietBD + s.soTiet - 1)),
        icsFold(`SUMMARY:${icsEsc(c.ten)} (${kind})`),
        icsFold(
          "LOCATION:" +
            icsEsc(s.online ? "Học trực tuyến" : s.phong + (s.nha ? " · Nhà " + s.nha : "")),
        ),
        icsFold(
          `DESCRIPTION:${icsEsc(
            `${c.maLop || c.maMon} · Nhóm ${c.nhom}${it.to ? " · Tổ " + it.to : ""} · ${tietLabel(s.tietBD, s.soTiet)}` +
              (s.gv ? " · GV " + s.gv : "") +
              ` · Tuần ${w}`,
          )}`,
        ),
        "BEGIN:VALARM",
        "TRIGGER:-PT15M",
        "ACTION:DISPLAY",
        "DESCRIPTION:Sắp đến giờ học",
        "END:VALARM",
        "END:VEVENT",
      );
    }
  }
  L.push("END:VCALENDAR");
  if (!n) {
    alert("Không có buổi học nào để xuất.");
    return;
  }
  download(
    new Blob([L.join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" }),
    fname || "lich-hoc-iuclub.ics",
  );
}

/* ---------------- Link chia sẻ (lựa chọn nằm trong hash, không cần server) ---------------- */
function shareHash() {
  const s = state.added
    .map((a) => (a.to ? a.id + "~" + a.to : a.id))
    .join("!");
  const sem = (DATA.meta && DATA.meta.slug) || "";
  return "#s=" + s + (sem ? "&m=" + encodeURIComponent(sem) : "");
}
function openShareModal() {
  if (!needSelection()) return;
  const url = location.origin + location.pathname + shareHash();
  openModal(
    `<h3>Link chia sẻ</h3>
     <p class="m-note">Gửi link này cho bạn bè — mở ra là thấy đúng ${state.added.length} lớp HP bạn đang xếp, không cần gửi file. Lựa chọn nằm ngay trong link.</p>
     <div class="m-link" id="shLink">${esc(url)}</div>
     <div class="m-foot"><button class="btn" id="mCancel">Đóng</button>
     <button class="btn primary" id="mOk">Sao chép link</button></div>`,
  );
  el("mCancel").onclick = closeModal;
  el("mOk").onclick = async () => {
    try {
      await navigator.clipboard.writeText(url);
      el("mOk").textContent = "Đã sao chép ✓";
    } catch (e) {
      const r = document.createRange();
      r.selectNodeContents(el("shLink"));
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      el("mOk").textContent = "Nhấn Ctrl+C để chép";
    }
  };
}
function applyShareHash() {
  const h = location.hash.replace(/^#/, "");
  if (!h.startsWith("s=")) return;
  const p = new URLSearchParams(h);
  const sem = p.get("m");
  if (
    sem &&
    DATA.meta.slug &&
    sem !== DATA.meta.slug &&
    localStorage.getItem("ptit-sem") !== sem
  ) {
    localStorage.setItem("ptit-sem", sem); // link của học kỳ khác -> nạp lại đúng kỳ
    location.reload();
    return;
  }
  const arr = (p.get("s") || "")
    .split("!")
    .filter(Boolean)
    .map((t) => {
      const [id, to] = t.split("~");
      return { id, to: to || null };
    })
    .filter((a) => byId[a.id]);
  history.replaceState(null, "", location.pathname + location.search);
  if (!arr.length) return;
  openConfirm({
    title: "Mở lịch từ link?",
    message: `Link chứa ${arr.length} lớp học phần. Sẽ lưu thành một phương án mới, không đụng tới phương án bạn đang xếp.`,
    confirmLabel: "Mở",
    onConfirm: () => addPlan("Từ link", arr),
  });
}
