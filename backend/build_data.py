# -*- coding: utf-8 -*-
"""
CLI: Excel DKGD -> backend/data/schedule.json (+ nhung vao frontend/app.js de chay offline).

    python backend/build_data.py                      # dung file mac dinh trong docs/
    python backend/build_data.py "duong/dan/file.xlsx"
    python backend/build_data.py file.xlsx --no-embed # chi ghi JSON
"""
import sys
import io
import os
import re
import json
import glob

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from extractor import extract, ExtractError  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8")

BACKEND = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(BACKEND)
DATA_DIR = os.path.join(BACKEND, "data")
INDEX_JSON = os.path.join(DATA_DIR, "index.json")
APP_JS = os.path.join(ROOT, "frontend", "js", "embedded-data.js")


def data_path(slug):
    return os.path.join(DATA_DIR, slug + ".json")


def read_index():
    """{'current': slug, 'items': [{slug, semester, source, nCourses, importedAt}]}"""
    try:
        with io.open(INDEX_JSON, encoding="utf-8") as f:
            ix = json.load(f)
        return {"current": ix.get("current"), "items": list(ix.get("items") or [])}
    except Exception:
        return {"current": None, "items": []}


def default_xlsx():
    files = [f for f in glob.glob(os.path.join(ROOT, "docs", "*.xlsx"))
             if not os.path.basename(f).startswith("~$")]
    if not files:
        sys.exit("Khong tim thay file .xlsx nao trong docs/")
    return max(files, key=os.path.getmtime)


def save(data, embed=True, make_current=True):
    """Ghi data/<slug>.json va cap nhat data/index.json (danh sach hoc ky)."""
    slug = data["meta"]["slug"]
    os.makedirs(DATA_DIR, exist_ok=True)
    with io.open(data_path(slug), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    m = data["meta"]
    ix = read_index()
    items = [i for i in ix["items"] if i.get("slug") != slug]
    items.append({"slug": slug, "semester": m["semester"], "source": m["source"],
                  "nCourses": m["nCourses"], "importedAt": m["importedAt"]})
    items.sort(key=lambda i: i["slug"], reverse=True)
    ix = {"current": slug if (make_current or not ix["current"]) else ix["current"],
          "items": items}
    with io.open(INDEX_JSON, "w", encoding="utf-8") as f:
        json.dump(ix, f, ensure_ascii=False, indent=1)
    if embed:
        embed_into_app_js(data)
    return slug


def embed_into_app_js(data):
    """Nhung du lieu vao frontend/js/embedded-data.js (giua /*DATA_START*/ va /*DATA_END*/) de mo offline."""
    if not os.path.exists(APP_JS):
        print("(khong thay frontend/js/embedded-data.js - bo qua buoc nhung)")
        return
    with io.open(APP_JS, "r", encoding="utf-8") as f:
        src = f.read()
    payload = json.dumps(data, ensure_ascii=False)
    new = re.sub(r"/\*DATA_START\*/.*?/\*DATA_END\*/",
                 lambda _: "/*DATA_START*/" + payload + "/*DATA_END*/",
                 src, count=1, flags=re.S)
    if new == src:
        print("(khong tim thay marker DATA_START/DATA_END trong app.js)")
        return
    with io.open(APP_JS, "w", encoding="utf-8") as f:
        f.write(new)
    print("Da nhung du lieu vao frontend/js/embedded-data.js")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    embed = "--no-embed" not in sys.argv
    xlsx = args[0] if args else default_xlsx()
    print(f"Doc: {xlsx}")
    try:
        data = extract(xlsx)
    except ExtractError as e:
        sys.exit(f"LOI: {e}")
    slug = save(data, embed)
    m = data["meta"]
    print("=== TRICH XUAT XONG ===")
    print(f"Hoc ky        : {m['semester']}")
    print(f"Dong du lieu  : {m['nRows']}")
    print(f"Lop hoc phan  : {m['nCourses']}")
    print(f"Buoi LT / TH  : {m['nLT']} / {m['nTH']}  (bo qua {m['nSkip']} dong khong co lich)")
    print(f"Khoa  : {data['filters']['khoa']}")
    print(f"Nganh : {data['filters']['nganh']}")
    print(f"Lop   : {data['filters']['lop']}")
    print(f"JSON  : {data_path(slug)}")


if __name__ == "__main__":
    main()
