# -*- coding: utf-8 -*-
"""
Trich xuat lich hoc tu file Excel DKGD cua PTIT -> dict JSON.

Quy luat (chot tu phan tich file mau docs/3007_DKGD...xlsx):
- Moi dong = 1 buoi hoc cua mot lop hoc phan (Ma mon + Nhom).
- Dong TO MAU VANG (fill ...FFFF00 o cot TT) = buoi Thuc hanh (TH),
  phan biet cac to TH bang cot "To TH" (01, 02, ...).
- Dong khong to vang = buoi Ly thuyet / bai tap (LT).
- Cot tuan: index 22..38 tuong ung Tuan 1..17 (danh dau 'x').

Dung: from extractor import extract;  data = extract("duong/dan.xlsx")
"""
import re
import os
import datetime
import openpyxl

# Chi so cot (0-based) theo bieu mau DKGD
C_TT, C_MAMON, C_TEN, C_KHOA, C_HE, C_NGANH, C_SYSO = 0, 1, 2, 3, 4, 5, 6
C_NHOM, C_TOHOP, C_TOTH, C_THU, C_KIP, C_TS, C_TIETBD, C_SOTIET = 7, 8, 9, 10, 11, 12, 13, 14
C_PHONG, C_NHA, C_MAGV, C_GV, C_KHOA2, C_BOMON = 15, 16, 17, 18, 19, 20
C_MALOP, C_LOPSV, C_SOTC = 39, 40, 41   # ma lop hoc phan / lop sinh vien / so tin chi
WEEK_COLS = list(range(22, 39))         # 17 cot tuan (Tuan 1..17)

DATA_MIN_ROW, DATA_MAX_ROW = 6, 5000


class ExtractError(ValueError):
    """File khong dung bieu mau DKGD."""


def is_yellow(cell):
    try:
        f = cell.fill
        if f and f.patternType == "solid":
            rgb = f.fgColor.rgb
            return isinstance(rgb, str) and rgb.upper().endswith("FFFF00")
    except Exception:
        pass
    return False


def to_int(v):
    try:
        return int(str(v).strip())
    except Exception:
        return None


def clean(v):
    return "" if v is None else str(v).strip()


def expand_lop(raw):
    """'CC5,6 TV1,2' -> ['CC5','CC6','TV1','TV2'];  'CCPM1,2' -> ['CCPM1','CCPM2']."""
    raw = clean(raw)
    if not raw or raw == "0":
        return []
    out = []
    for token in raw.split():
        m = re.match(r"^([A-Za-z]+)(.*)$", token)
        if not m:
            continue
        prefix, nums = m.group(1), m.group(2)
        parts = [p for p in re.split(r"[,\.\s]+", nums) if p != ""]
        if not parts:
            out.append(prefix)
        for p in parts:
            out.append(prefix + p)
    return out


def weeks_of(row):
    ws = []
    for i, c in enumerate(WEEK_COLS, start=1):
        v = row[c] if c < len(row) else None
        if v is not None and str(v).strip().lower() == "x":
            ws.append(i)
    return ws


def session_from(row, gv):
    thu = to_int(row[C_THU])
    tbd = to_int(row[C_TIETBD])
    st = to_int(row[C_SOTIET])
    if not thu or not tbd or not st:
        return None  # dong khong co lich cu the (LMS / tu hoc)
    phong = clean(row[C_PHONG])
    return {
        "thu": thu,
        "tietBD": tbd,
        "soTiet": st,
        "kip": to_int(row[C_KIP]),
        "phong": phong,
        "nha": clean(row[C_NHA]),
        "gv": gv,
        "online": phong.upper() == "ONL",
        "tuan": weeks_of(row),
    }


def extract_week_dates(ws):
    """Suy ngay Thu 2 (dau tuan) cho tung tuan tu dong 'Ngay BD' + nhan thang trong header.
       Ngay BD tang dan trong 1 thang; khi giam => sang thang moi."""
    hdr = list(ws.iter_rows(min_row=1, max_row=4, values_only=True))
    if len(hdr) < 2:
        return {}
    row1, row2 = hdr[0], hdr[1]
    sm = sy = None
    for c in WEEK_COLS:
        v = row1[c] if c < len(row1) else None
        if v and re.match(r"^\d{1,2}/\d{2}$", str(v).strip()):
            mm, yy = str(v).strip().split("/")
            sm, sy = int(mm), 2000 + int(yy)
            break
    if sm is None:
        return {}
    out, prev, month, year = {}, 0, sm, sy
    for i, c in enumerate(WEEK_COLS, start=1):
        d = to_int(row2[c]) if c < len(row2) else None
        if d is None:
            continue
        if prev and d < prev:
            month += 1
            if month > 12:
                month, year = 1, year + 1
        prev = d
        try:
            out[str(i)] = datetime.date(year, month, d).isoformat()
        except ValueError:
            pass
    return out


def pick_sheet(wb):
    """Sheet2 neu co, neu khong lay sheet dau tien co du lieu o cot Ma mon."""
    if "Sheet2" in wb.sheetnames:
        return wb["Sheet2"]
    for name in wb.sheetnames:
        ws = wb[name]
        for row in ws.iter_rows(min_row=DATA_MIN_ROW, max_row=DATA_MIN_ROW + 30,
                                min_col=C_MAMON + 1, max_col=C_TEN + 1, values_only=True):
            if clean(row[0]) and clean(row[1]):
                return ws
    raise ExtractError("Khong tim thay sheet du lieu DKGD trong file Excel.")


def dedup(sessions):
    """Khu trung lap buoi hoc (mot so dong bi lap y het trong Excel)."""
    seen, out = set(), []
    for s in sessions:
        k = (s["thu"], s["tietBD"], s["soTiet"], s["phong"], s["gv"], tuple(s["tuan"]))
        if k in seen:
            continue
        seen.add(k)
        out.append(s)
    return out


def extract(xlsx_path, semester=None, source_name=None):
    """Doc file Excel DKGD -> dict {meta, filters, courses}. Raise ExtractError neu sai bieu mau.
       source_name: ten file goc (khi xlsx_path la file tam cua upload)."""
    source_name = source_name or os.path.basename(xlsx_path)
    try:
        wb = openpyxl.load_workbook(xlsx_path, read_only=True, data_only=True)
    except Exception as e:
        raise ExtractError(f"Khong mo duoc file Excel: {e}")
    ws = pick_sheet(wb)
    week_dates = extract_week_dates(ws)

    courses, order = {}, []
    n_rows = n_lt = n_th = n_skip = 0

    for cells in ws.iter_rows(min_row=DATA_MIN_ROW, max_row=DATA_MAX_ROW):
        vals = [c.value for c in cells]
        if len(vals) <= C_SOTC:
            vals = vals + [None] * (C_SOTC + 1 - len(vals))
        maMon, ten = clean(vals[C_MAMON]), clean(vals[C_TEN])
        if not maMon or not ten:
            continue
        n_rows += 1
        yellow = is_yellow(cells[C_TT])
        nhom = clean(vals[C_NHOM]) or "00"
        key = (maMon, nhom)
        if key not in courses:
            courses[key] = {
                "id": f"{maMon}-{nhom}", "maMon": maMon, "ten": ten,
                "khoa": clean(vals[C_KHOA]), "he": clean(vals[C_HE]),
                "nganh": clean(vals[C_NGANH]), "nhom": nhom,
                "syso": to_int(vals[C_SYSO]), "soTC": None, "maLop": None,
                "lop": set(), "gv": set(), "lt": [], "thGroups": {},
            }
            order.append(key)
        co = courses[key]
        gv = clean(vals[C_GV])
        if gv:
            co["gv"].add(gv)
        if co["soTC"] is None:
            tc = to_int(vals[C_SOTC])
            if tc:
                co["soTC"] = tc
        if not co["maLop"]:
            ml = clean(vals[C_MALOP])
            if ml and ml != "0":
                co["maLop"] = ml
        for l in expand_lop(vals[C_LOPSV]):
            co["lop"].add(l)

        sess = session_from(vals, gv)
        if sess is None:
            n_skip += 1
            continue
        if yellow:
            co["thGroups"].setdefault(clean(vals[C_TOTH]) or "01", []).append(sess)
            n_th += 1
        else:
            co["lt"].append(sess)
            n_lt += 1

    out_courses = []
    for key in order:
        co = courses[key]
        out_courses.append({
            "id": co["id"], "maMon": co["maMon"], "ten": co["ten"],
            "khoa": co["khoa"], "he": co["he"], "nganh": co["nganh"],
            "nhom": co["nhom"], "syso": co["syso"], "soTC": co["soTC"],
            "maLop": co["maLop"], "lop": sorted(co["lop"]), "gv": sorted(co["gv"]),
            "lt": dedup(co["lt"]),
            "th": [{"to": to, "sessions": dedup(co["thGroups"][to])}
                   for to in sorted(co["thGroups"])],
        })

    if not out_courses:
        raise ExtractError("Khong doc duoc lop hoc phan nao - file khong dung bieu mau DKGD.")

    khoa = sorted({c["khoa"] for c in out_courses if c["khoa"]})
    nganh = sorted({c["nganh"] for c in out_courses if c["nganh"]})
    lop = sorted({l for c in out_courses for l in c["lop"]},
                 key=lambda s: (re.sub(r"\d", "", s), int(re.sub(r"\D", "", s) or 0)))

    meta_sem = semester or guess_semester(ws, source_name) or "Lịch học"
    return {
        "meta": {
            "semester": meta_sem,
            "source": source_name,
            "nCourses": len(out_courses),
            "nRows": n_rows,
            "nLT": n_lt,
            "nTH": n_th,
            "nSkip": n_skip,
            "weekDates": week_dates,
            "importedAt": datetime.datetime.now().isoformat(timespec="seconds"),
            "slug": sem_slug(meta_sem, source_name),
        },
        "filters": {"khoa": khoa, "nganh": nganh, "lop": lop},
        "courses": out_courses,
    }


def guess_semester(ws, path=""):
    """Tim hoc ky trong 5 dong dau cua sheet; neu khong co thi suy tu ten file
       ('...hoc ky 1 nam hoc 2026_2027...' -> 'Học kỳ 1 – Năm học 2026–2027')."""
    for row in ws.iter_rows(min_row=1, max_row=5, values_only=True):
        for v in row:
            m = re.search(r"(H[ỌO]C K[ỲY]\s*\d.*?\d{4}\s*[-–_/]\s*\d{4})", clean(v), re.I)
            if m:
                return re.sub(r"\s+", " ", m.group(1)).strip()
    m = re.search(r"h[oọ]c\s*k[yỳ]\s*(\d).*?(\d{4})\s*[-–_/]\s*(\d{4})",
                  os.path.basename(path), re.I)
    if m:
        return f"Học kỳ {m.group(1)} – Năm học {m.group(2)}–{m.group(3)}"
    return None


def sem_slug(semester, source=""):
    """'Học kỳ 1 – Năm học 2026–2027' -> 'hk1-2026-2027' (ten file luu tru)."""
    m = re.search(r"k[ỳy]\s*(\d)\D+(\d{4})\D+(\d{4})", semester, re.I)
    if m:
        return f"hk{m.group(1)}-{m.group(2)}-{m.group(3)}"
    base = re.sub(r"[^A-Za-z0-9]+", "-", os.path.splitext(source)[0]).strip("-").lower()
    return base[:40] or "lich-hoc"
