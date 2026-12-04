/* Nhap lich da xuat (xlsx/csv/json) + nhap Excel DKGD qua backend */
function applyImported(arr) {
  const valid = [];
  for (const a of arr || []) {
    const c = a && byId[a.id];
    if (!c) continue;
    let to = null;
    if (c.th.length) {
      const g =
        c.th.find((g) => String(g.to) === String(a.to)) ||
        c.th.find((g) => parseInt(g.to) === parseInt(a.to)) ||
        c.th[0];
      to = g ? g.to : null;
    }
    valid.push({ id: a.id, to });
  }
  if (!valid.length)
    return alert(
      "Không có lớp học phần nào khớp dữ liệu học kỳ hiện tại.",
    );
  state.added = valid;
  save();
  renderAll();
  const total = (arr || []).length;
  if (valid.length < total)
    alert(
      `Đã nhập ${valid.length}/${total} lớp (một số không khớp dữ liệu).`,
    );
}
// Dựng lại lựa chọn từ các dòng bảng (CSV/XLSX) dựa vào cột Mã môn / Nhóm / Loại / Tổ
function reconstructFromRows(rows) {
  const clean = (rows || []).filter(
    (r) => r && r.some((v) => String(v == null ? "" : v).trim() !== ""),
  );
  if (clean.length < 2) return alert("File không có dữ liệu lịch.");
  const head = clean[0].map((s) =>
    String(s == null ? "" : s)
      .trim()
      .toLowerCase(),
  );
  const col = (k) => head.findIndex((h) => h.includes(k));
  const iMon = col("mã môn"),
    iNhom = col("nhóm"),
    iLoai = col("loại"),
    iTo = col("tổ");
  if (iMon < 0 || iNhom < 0)
    return alert(
      "File không phải lịch do ứng dụng xuất ra (thiếu cột Mã môn/Nhóm).",
    );
  const map = new Map();
  for (let r = 1; r < clean.length; r++) {
    const row = clean[r];
    const maMon = String(row[iMon] == null ? "" : row[iMon]).trim(),
      nhom = String(row[iNhom] == null ? "" : row[iNhom]).trim();
    if (!maMon) continue;
    const id = maMon + "-" + (nhom || "00");
    if (!byId[id]) continue;
    if (!map.has(id)) map.set(id, byId[id].th[0]?.to ?? null);
    const loai = String(iLoai >= 0 ? row[iLoai] : "").toLowerCase(),
      to = String(
        iTo >= 0 ? (row[iTo] == null ? "" : row[iTo]) : "",
      ).trim();
    if (loai.includes("thực") && to) map.set(id, to);
  }
  if (!map.size)
    return alert("Không tìm thấy lớp học phần nào khớp trong file.");
  applyImported([...map].map(([id, to]) => ({ id, to })));
}
function importJSONText(text) {
  try {
    const d = JSON.parse(text);
    const arr = d && Array.isArray(d.added) ? d.added : null;
    if (!arr) return alert("File JSON không đúng định dạng lịch.");
    applyImported(arr);
  } catch (e) {
    alert("Không đọc được file JSON.");
  }
}
function parseCSV(text) {
  text = String(text).replace(/^﻿/, "");
  const rows = [];
  let row = [],
    field = "",
    q = false,
    i = 0;
  while (i < text.length) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        q = false;
        i++;
        continue;
      }
      field += c;
      i++;
      continue;
    }
    if (c === '"') {
      q = true;
      i++;
      continue;
    }
    if (c === ",") {
      row.push(field);
      field = "";
      i++;
      continue;
    }
    if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i++;
      continue;
    }
    if (c === "\r") {
      i++;
      continue;
    }
    field += c;
    i++;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}
async function inflateRaw(bytes) {
  const ds = new DecompressionStream("deflate-raw");
  const ab = await new Response(
    new Blob([bytes]).stream().pipeThrough(ds),
  ).arrayBuffer();
  return new Uint8Array(ab);
}
async function readZip(bytes) {
  const dv = new DataView(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength,
  );
  let eo = -1;
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eo = i;
      break;
    }
  }
  if (eo < 0) throw new Error("Không phải file nén hợp lệ");
  const count = dv.getUint16(eo + 10, true),
    cdOff = dv.getUint32(eo + 16, true);
  const out = {};
  let p = cdOff;
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true),
      compSize = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true),
      extraLen = dv.getUint16(p + 30, true),
      commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(
      bytes.subarray(p + 46, p + 46 + nameLen),
    );
    const lNameLen = dv.getUint16(local + 26, true),
      lExtra = dv.getUint16(local + 28, true);
    const start = local + 30 + lNameLen + lExtra;
    const comp = bytes.subarray(start, start + compSize);
    out[name] =
      method === 0 ? comp : method === 8 ? await inflateRaw(comp) : null;
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}
function xmlUnesc(s) {
  return String(s)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}
function siText(si) {
  return [...si.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)]
    .map((m) => xmlUnesc(m[1]))
    .join("");
}
function colIdx(ref) {
  const m = /^([A-Z]+)/.exec(ref);
  if (!m) return 0;
  let n = 0;
  for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
function parseSheet(xml, shared) {
  const rows = [];
  for (const rm of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    for (const cm of rm[1].matchAll(
      /<c\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
    )) {
      const attrs = cm[1],
        inner = cm[2] || "";
      const ref = (/r="([A-Z]+\d+)"/.exec(attrs) || [])[1];
      const t = (/t="([^"]+)"/.exec(attrs) || [])[1];
      let val = "";
      if (t === "inlineStr") val = siText(inner);
      else if (t === "s") {
        const iv = (/<v>(\d+)<\/v>/.exec(inner) || [])[1];
        val = shared[+iv] || "";
      } else {
        const vm = /<v>([\s\S]*?)<\/v>/.exec(inner);
        val = vm ? xmlUnesc(vm[1]) : "";
      }
      cells[ref ? colIdx(ref) : cells.length] = val;
    }
    rows.push(cells);
  }
  return rows;
}
async function importXLSX(file) {
  try {
    const files = await readZip(new Uint8Array(await file.arrayBuffer()));
    const dec = new TextDecoder();
    const sheetKey =
      Object.keys(files).find((n) =>
        /xl\/worksheets\/sheet1\.xml$/i.test(n),
      ) ||
      Object.keys(files).find((n) => /xl\/worksheets\/.+\.xml$/i.test(n));
    if (!sheetKey || !files[sheetKey])
      return alert("Không đọc được nội dung file Excel.");
    const ssKey = Object.keys(files).find((n) =>
      /sharedStrings\.xml$/i.test(n),
    );
    const shared =
      ssKey && files[ssKey]
        ? [
            ...dec.decode(files[ssKey]).matchAll(/<si>([\s\S]*?)<\/si>/g),
          ].map((m) => siText(m[1]))
        : [];
    reconstructFromRows(parseSheet(dec.decode(files[sheetKey]), shared));
  } catch (e) {
    alert(
      "Không đọc được file Excel (.xlsx).\nHãy thử file .json hoặc .csv.\n(" +
        ((e && e.message) || e) +
        ")",
    );
  }
}
function importData(file) {
  const name = (file.name || "").toLowerCase();
  if (name.endsWith(".xlsx")) return importXLSX(file);
  const rd = new FileReader();
  rd.onload = () => {
    name.endsWith(".csv")
      ? reconstructFromRows(parseCSV(rd.result))
      : importJSONText(rd.result);
  };
  rd.readAsText(file);
}

/* ---------------- Nhập dữ liệu Excel DKGD (cần backend) ---------------- */
const HAS_API = location.protocol.startsWith("http");
function openDkgdModal() {
  openModal(
    `<h3>Nhập dữ liệu từ Excel DKGD</h3>
     <p class="m-note">Chọn file <b>.xlsx</b> theo biểu mẫu DKGD của PTIT (ví dụ
     <i>3007_DKGD hoc ky 1 nam hoc 2026_2027 Open.xlsx</i>). Máy chủ sẽ đọc màu ô để tách
     Lý thuyết / Thực hành và dựng lại toàn bộ danh sách học phần.</p>
     <label class="btn up-pick" id="dkgdPick">
       Chọn file Excel…<input type="file" id="dkgdFile" accept=".xlsx" hidden />
     </label>
     <div id="dkgdName" class="m-note" style="margin: 10px 0 0"></div>
     <div id="dkgdBar" class="up-bar" style="display: none">
       <div id="dkgdFill" class="up-fill"></div>
     </div>
     <div id="dkgdMsg" class="m-note"></div>
     <div class="m-foot"><button class="btn" id="dkgdCancel">Đóng</button>
     <button class="btn primary" id="dkgdGo" disabled>Nhập dữ liệu</button></div>`,
  );
  let picked = null;
  el("dkgdCancel").onclick = closeModal;
  el("dkgdFile").onchange = (e) => {
    picked = e.target.files[0] || null;
    el("dkgdName").textContent = picked
      ? `${picked.name} · ${(picked.size / 1048576).toFixed(1)} MB`
      : "";
    el("dkgdGo").disabled = !picked;
  };
  el("dkgdGo").onclick = () => {
    if (!picked) return;
    el("dkgdGo").disabled = true;
    el("dkgdBar").style.display = "block";
    el("dkgdMsg").textContent = "Đang tải file lên…";
    uploadDkgd(picked);
  };
}
function uploadDkgd(file) {
  const xhr = new XMLHttpRequest();
  xhr.open("POST", "api/import");
  xhr.setRequestHeader("Content-Type", "application/octet-stream");
  xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name).replace(/%20/g, " "));
  xhr.upload.onprogress = (e) => {
    if (!e.lengthComputable) return;
    const p = Math.round((e.loaded / e.total) * 95);
    el("dkgdFill").style.width = p + "%";
    if (p >= 95) el("dkgdMsg").textContent = "Máy chủ đang đọc file Excel…";
  };
  xhr.onload = () => {
    let r = {};
    try {
      r = JSON.parse(xhr.responseText);
    } catch (e) {}
    if (xhr.status === 200 && r.ok) {
      el("dkgdFill").style.width = "100%";
      const m = r.meta;
      el("dkgdMsg").innerHTML =
        `<b>Xong.</b> ${m.nCourses} lớp học phần · ${m.nRows} dòng · ${m.nLT} buổi LT / ${m.nTH} buổi TH.<br>${esc(m.semester)}`;
      el("dkgdGo").textContent = "Tải lại ứng dụng";
      el("dkgdGo").disabled = false;
      el("dkgdGo").onclick = () => {
        if (m.slug) localStorage.setItem("ptit-sem", m.slug); // mở đúng kỳ vừa nhập
        location.reload();
      };
    } else {
      el("dkgdBar").style.display = "none";
      el("dkgdMsg").textContent = "Lỗi: " + (r.error || "HTTP " + xhr.status);
      el("dkgdGo").disabled = false;
    }
  };
  xhr.onerror = () => {
    el("dkgdBar").style.display = "none";
    el("dkgdMsg").textContent =
      "Không kết nối được máy chủ. Hãy chạy: python backend/server.py";
    el("dkgdGo").disabled = false;
  };
  xhr.send(file);
}
if (el("dkgdBtn")) {
  if (HAS_API) el("dkgdBtn").onclick = openDkgdModal;
  else el("dkgdBtn").style.display = "none";
}
