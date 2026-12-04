# -*- coding: utf-8 -*-
"""
Server tinh gon (chi dung thu vien chuan + openpyxl):
  GET  /                -> frontend/index.html
  GET  /api/schedule    -> du lieu lich hoc da trich (404 neu chua import)
  POST /api/import      -> upload file Excel DKGD (body = raw bytes), tra ve meta

Chay:  python backend/server.py            (mac dinh http://127.0.0.1:8000)
       python backend/server.py --port 9000 --host 0.0.0.0
"""
import io
import os
import sys
import json
import tempfile
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, parse_qs

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from extractor import extract, ExtractError  # noqa: E402
from build_data import save, read_index, data_path, INDEX_JSON  # noqa: E402

BACKEND = os.path.dirname(os.path.abspath(__file__))
FRONTEND = os.path.join(os.path.dirname(BACKEND), "frontend")
MAX_UPLOAD = 300 * 1024 * 1024   # 300 MB (file DKGD that co the ~140 MB)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=FRONTEND, **kw)

    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))

    # ---------- helpers ----------
    def send_json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if status >= 400:
            self.send_header("Connection", "close")
            self.close_connection = True
        self.end_headers()
        self.wfile.write(body)

    # ---------- routes ----------
    def do_GET(self):
        path, _, query = self.path.partition("?")
        if path == "/api/semesters":
            return self.send_json(read_index())
        if path == "/api/schedule":
            ix = read_index()
            want = parse_qs(query).get("sem", [None])[0]
            slugs = [i["slug"] for i in ix["items"]]
            slug = want if want in slugs else ix["current"]   # chi nhan slug co trong index
            if not slug or not os.path.exists(data_path(slug)):
                return self.send_json(
                    {"error": "Chưa có dữ liệu. Hãy nhập file Excel DKGD."}, 404)
            with io.open(data_path(slug), encoding="utf-8") as f:
                data = json.load(f)
            data["meta"]["semesters"] = ix["items"]   # de frontend dung lam o chon hoc ky
            return self.send_json(data)
        return super().do_GET()

    def do_POST(self):
        if self.path.split("?")[0] != "/api/import":
            return self.send_json({"error": "Không có endpoint này"}, 404)
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0:
            return self.send_json({"error": "Thiếu nội dung file"}, 400)
        if length > MAX_UPLOAD:
            return self.send_json({"error": f"File quá lớn (> {MAX_UPLOAD // 1024 // 1024} MB)"}, 413)

        name = os.path.basename(unquote(self.headers.get("X-File-Name") or "upload.xlsx"))
        if not name.lower().endswith(".xlsx"):
            return self.send_json({"error": "Chỉ nhận file .xlsx"}, 400)

        tmp = tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False)
        try:
            remaining, first = length, True
            while remaining > 0:
                chunk = self.rfile.read(min(1 << 20, remaining))
                if not chunk:
                    break
                if first:
                    if chunk[:2] != b"PK":          # .xlsx la mot file ZIP
                        return self.send_json({"error": "File không phải .xlsx hợp lệ"}, 400)
                    first = False
                tmp.write(chunk)
                remaining -= len(chunk)
            tmp.close()
            data = extract(tmp.name, source_name=name)
            save(data, embed=False)
            return self.send_json({"ok": True, "meta": data["meta"],
                                   "filters": data["filters"],
                                   "semesters": read_index()["items"]})
        except ExtractError as e:
            return self.send_json({"error": str(e)}, 400)
        except Exception as e:                       # loi khong luong truoc -> 500 co thong bao
            return self.send_json({"error": f"Lỗi xử lý file: {e}"}, 500)
        finally:
            tmp.close()
            try:
                os.unlink(tmp.name)
            except OSError:
                pass


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--port", type=int, default=8000)
    p.add_argument("--host", default="127.0.0.1")
    a = p.parse_args()
    if not os.path.isdir(FRONTEND):
        sys.exit(f"Khong thay thu muc frontend: {FRONTEND}")
    print(f"Frontend : {FRONTEND}")
    ix = read_index()
    print(f"Du lieu  : {len(ix['items'])} hoc ky trong {INDEX_JSON} (hien tai: {ix['current']})")
    print(f"Mo trinh duyet: http://{a.host}:{a.port}/")
    try:
        ThreadingHTTPServer((a.host, a.port), Handler).serve_forever()
    except KeyboardInterrupt:
        print("\nDa dung server.")


if __name__ == "__main__":
    main()
