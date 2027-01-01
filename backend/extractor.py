# -*- coding: utf-8 -*-
"""
Trich xuat lich hoc tu file Excel DKGD cua PTIT -> dict JSON.

Cot duoc do theo TEN TIEU DE (dong co "Ma mon hoc"), nen doc duoc ca 2 bieu mau:
- DKGD (HK1 2026-2027, 17 tuan): dong TO MAU VANG o cot TT = Thuc hanh.
- TKB toan truong (HK2 2026-2027, 23 tuan): khong to mau, dong co "To TH" = Thuc hanh.
Moi dong = 1 buoi hoc cua mot lop hoc phan (Ma mon + Nhom); cot tuan danh dau 'x'.

Dung: from extractor import extract;  data = extract("duong/dan.xlsx")
"""
import re
import os
import datetime
import openpyxl

# ten truong -> cac tieu de co the gap (so khop sau khi chuan hoa khoang trang, chu thuong)
HEADERS = {
    "maMon": ("mã môn học",), "ten": ("tên môn học/ học phần",), "khoa": ("khóa",),
    "he": ("hệ",), "nganh": ("ngành",), "syso": ("sỹ số",), "nhom": ("nhóm",),
    "toTH": ("tổ th",), "thu": ("thứ",), "kip": ("kíp",), "tietBD": ("tiết bđ",),
    "soTiet": ("số tiết",), "phong": ("phòng",), "nha": ("nhà",),
    "gv": ("giảng viên giảng dạy", "họ tên giảng viên"),
    "lopSV": ("mã lớp",), "soTC": ("số tc",),
}
OPTIONAL = {"kip"}
MAX_BLANK = 1000   # dung doc sau ngan nay dong trong lien tiep (co file keo dinh dang toi 1 trieu dong)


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
    """'CC5,6 TV1,2' -> ['CC5','CC6','TV1','TV2'];  'D25CQKE01-B,D25CQKE02-B' -> 2 lop."""
    raw = clean(raw)
    if not raw or raw == "0" or raw.startswith("#"):   # '#N/A' = cong thuc loi trong Excel
        return []
    out = []
    for token in raw.split():
        if re.match(r"^[A-Z]\d{2}[A-Z]", token):        # ma lop day du: D25CQCN09-B
            out.extend(p for p in token.split(",") if p)
            continue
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


def find_layout(ws):
    """Do dong tieu de -> {cols, weeks: {tuan: cot}, dates, first, yellow}; None neu khong phai bieu mau."""
    top = list(ws.iter_rows(min_row=1, max_row=15, values_only=True))
    norm = lambda v: re.sub(r"\s+", " ", clean(v)).lower()
    hr = next((i for i, r in enumerate(top) if "mã môn học" in map(norm, r)), None)
    if hr is None:
        return None
    labels = [norm(v) for v in top[hr]]
    cols = {k: next((labels.index(n) for n in names if n in labels), None)
            for k, names in HEADERS.items()}
    missing = [k for k, c in cols.items() if c is None and k not in OPTIONAL]
    if missing:
        raise ExtractError("Thieu cot trong bieu mau: " + ", ".join(missing))
    # dong "Tuan": cac so 1, 2, 3... ngay sau nhan
    wr = next((i for i in range(hr, len(top)) if "tuần" in map(norm, top[i])), None)
    if wr is None:
        raise ExtractError("Khong tim thay dong 'Tuan' trong tieu de.")
    weeks = {to_int(v): c for c, v in enumerate(top[wr]) if to_int(v)}
    # mau DKGD: ma lop hoc phan nam o cot khong tieu de ngay truoc "Ma lop"
    prev = cols["lopSV"] - 1
    cols["maLop"] = prev if not labels[prev] and prev not in weeks.values() else None
    dr = next((r for r in top[hr:] if "ngày bđ" in map(norm, r)), ())
    return {"cols": cols, "weeks": weeks, "dates": extract_week_dates(top[hr], dr, weeks),
            "first": wr + 2, "yellow": cols["kip"] is not None}


def weeks_of(row, weeks):
    return [w for w, c in weeks.items() if c < len(row) and clean(row[c]).lower() == "x"]


def is_online(phong, nha):
    """Phong truc tuyen: ONL, TRANS1.., LMS, *.PTIT.EDU.VN, hoac Nha = Online."""
    return (nha.lower() == "online" or phong.upper() == "ONL"
            or bool(re.match(r"(TRANS\d*|LMS)$|.*\.PTIT\.EDU\.VN$", phong, re.I)))


def session_from(get, gv, tuan):
    thu, tbd, st = to_int(get("thu")), to_int(get("tietBD")), to_int(get("soTiet"))
    if not thu or not tbd or not st:
        return None  # dong khong co lich cu the (LMS / tu hoc)
    phong, nha = ("" if v == "0" else v for v in (clean(get("phong")), clean(get("nha"))))
    return {
        "thu": thu,
        "tietBD": tbd,
        "soTiet": st,
        "kip": to_int(get("kip")),
        "phong": phong,
        "nha": nha,
        "gv": gv,
        "online": is_online(phong, nha),
        "tuan": tuan,
    }


def extract_week_dates(months, days, weeks):
    """Suy ngay Thu 2 (dau tuan) cho tung tuan tu dong 'Ngay BD' + nhan thang trong header.
       Ngay BD tang dan trong 1 thang; khi giam => sang thang moi."""
    first = next((m for c in weeks.values()
                  if (m := re.match(r"^(\d{1,2})/(\d{2})$", clean(months[c])))), None)
    if not first:
        return {}
    month, year = int(first.group(1)), 2000 + int(first.group(2))
    out, prev = {}, 0
    for w, c in weeks.items():
        d = to_int(days[c]) if c < len(days) else None
        if d is None:
            continue
        if prev and d < prev:
            month += 1
            if month > 12:
                month, year = 1, year + 1
        prev = d
        try:
            day = datetime.date(year, month, d)
            # file HK2 ghi nham tuan 21-23 bat dau thu Ba -> luon lui ve thu Hai
            out[str(w)] = (day - datetime.timedelta(days=day.weekday())).isoformat()
        except ValueError:
            pass
    return out


def pick_sheet(wb):
    """Sheet dau tien co dong tieu de DKGD -> (sheet, layout)."""
    for ws in wb.worksheets:
        layout = find_layout(ws)
        if layout:
            return ws, layout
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
    ws, layout = pick_sheet(wb)
    cols = layout["cols"]

    courses, order = {}, []
    n_rows = n_lt = n_th = n_skip = blank = 0

    for cells in ws.iter_rows(min_row=layout["first"]):
        vals = [c.value for c in cells]

        def get(k):
            c = cols[k]
            return vals[c] if c is not None and c < len(vals) else None

        maMon, ten = clean(get("maMon")), clean(get("ten"))
        if not maMon or not ten:
            blank += 1
            if blank >= MAX_BLANK:
                break
            continue
        blank = 0
        n_rows += 1
        to_th = clean(get("toTH"))
        practice = is_yellow(cells[0]) if layout["yellow"] else bool(to_th)
        nhom = clean(get("nhom")) or "00"
        key = (maMon, nhom)
        if key not in courses:
            courses[key] = {
                "id": f"{maMon}-{nhom}", "maMon": maMon, "ten": ten,
                "khoa": clean(get("khoa")), "he": clean(get("he")),
                "nganh": clean(get("nganh")), "nhom": nhom,
                "syso": to_int(get("syso")), "soTC": None, "maLop": None,
                "lop": set(), "gv": set(), "lt": [], "thGroups": {},
            }
            order.append(key)
        co = courses[key]
        gv = clean(get("gv"))
        if gv:
            co["gv"].add(gv)
        if co["soTC"] is None:
            tc = to_int(get("soTC"))
            if tc:
                co["soTC"] = tc
        if not co["maLop"]:
            ml = clean(get("maLop"))
            if ml and ml != "0":
                co["maLop"] = ml
        for l in expand_lop(get("lopSV")):
            co["lop"].add(l)

        sess = session_from(get, gv, weeks_of(vals, layout["weeks"]))
        if sess is None:
            n_skip += 1
            continue
        if practice:
            co["thGroups"].setdefault(to_th or "01", []).append(sess)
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
        if len(out_courses[-1]["lt"]) < len(co["lt"]):
            out_courses[-1]["nghi"] = True   # file ghi 2 dong LT y het nhau -> co the thieu tiet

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
            "weekDates": layout["dates"],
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
    m = re.search(r"h[oọ]c[\s_-]*k[yỳ][\s_-]*(\d).*?(\d{4})\s*[-–_/]\s*(\d{4})",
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
