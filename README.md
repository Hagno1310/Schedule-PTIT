# Xếp lịch học · IU Club

Công cụ của **IU Club** giúp lọc học phần theo **Khóa / Ngành / Lớp**, **kéo–thả** vào thời khóa biểu trực quan theo tiết, và tránh trùng lịch.

## Cấu trúc

```
Schedule_PTIT/
├── backend/                 # Python – đọc Excel DKGD, phục vụ dữ liệu
│   ├── extractor.py         #   Excel DKGD -> dict (nhận diện LT/TH qua màu ô)
│   ├── build_data.py        #   CLI: Excel -> data/schedule.json + nhúng vào frontend
│   ├── server.py            #   Server (thư viện chuẩn): /api/schedule, /api/import
│   ├── requirements.txt     #   openpyxl
│   └── data/                #   index.json + <hoc-ky>.json (mỗi kỳ một file)
├── frontend/                # Web tĩnh, không cần build
│   ├── index.html
│   ├── styles.css
│   ├── assets/              #   logo.png, favicon.png
│   └── js/
│       ├── embedded-data.js #   dữ liệu nhúng sẵn (chạy offline) – do build_data.py ghi
│       ├── util.js          #   hằng số, icon, tiện ích tiết/giờ
│       ├── data.js          #   chọn nguồn dữ liệu: API > nhúng sẵn
│       ├── state.js         #   trạng thái đã chọn, phát hiện trùng lịch
│       ├── plans.js         #   nhiều phương án xếp lịch song song
│       ├── modal.js         #   modal dùng chung
│       ├── palette.js       #   bộ lọc + danh sách thẻ học phần
│       ├── tray.js          #   ô "Đã chọn"
│       ├── board.js         #   thời khóa biểu, popover, kéo–thả
│       ├── warnings.js      #   cảnh báo mềm (tiết liền, đổi nhà, vượt TC)
│       ├── suggest.js       #   gợi ý tự xếp lịch (backtracking, top-8 phương án)
│       ├── compare.js       #   so sánh 2 phương án bằng 2 lịch thu nhỏ
│       ├── export.js        #   xuất xlsx / ics / png / json / link chia sẻ
│       ├── import.js        #   nhập lịch đã xuất + nhập Excel DKGD
│       └── main.js          #   gắn sự kiện + khởi động
├── docs/                    # file Excel nguồn (không cần deploy)
├── smoke-test.mjs           # node smoke-test.mjs – nạp thử toàn bộ JS, bắt lỗi sớm
└── README.md
```

## Chạy

**Cách 1 — chỉ xem (offline, không cần cài gì):** mở `frontend/index.html` bằng trình duyệt. Dữ liệu đã nhúng sẵn trong `js/embedded-data.js`.

**Cách 2 — có backend (để nhập Excel DKGD mới):**

```bash
pip install -r backend/requirements.txt
python backend/server.py            # http://127.0.0.1:8000
```

Server vừa phục vụ `frontend/`, vừa có API. Khi có backend, ứng dụng lấy dữ liệu từ `/api/schedule`; không có thì tự lùi về dữ liệu nhúng sẵn.

## Cập nhật dữ liệu (file Excel DKGD mới)

**Qua giao diện:** chạy backend → bấm **Nhập Excel** trên thanh công cụ → chọn file `.xlsx` → tải lại trang. Dữ liệu ghi vào `backend/data/schedule.json`.

**Qua dòng lệnh** (cách này còn nhúng luôn vào frontend để chạy offline):

```bash
python backend/build_data.py                        # tự lấy file .xlsx mới nhất trong docs/
python backend/build_data.py "duong/dan/file.xlsx"  # chỉ định file
python backend/build_data.py file.xlsx --no-embed   # chỉ ghi JSON, không sửa frontend
```

Bộ trích xuất nhận diện buổi **Thực hành** qua **màu nền vàng** của dòng trong Excel và cột *Tổ TH*; buổi còn lại là **Lý thuyết**. Cột tuần (17 tuần) đánh dấu `x`. Học kỳ suy từ tên file nếu trong sheet không ghi.

## API

| Method | Đường dẫn | Mô tả |
|---|---|---|
| `GET` | `/api/schedule?sem=<slug>` | Dữ liệu một học kỳ (mặc định kỳ hiện tại, 404 nếu chưa import) |
| `GET` | `/api/semesters` | Danh sách học kỳ đã nhập + kỳ đang dùng |
| `POST` | `/api/import` | Upload `.xlsx` (body = raw bytes, header `X-File-Name`), trả về `meta` |

Mỗi lần import ghi `backend/data/<slug>.json` (vd `hk1-2026-2027.json`) và cập nhật `index.json`; học kỳ cũ **không bị ghi đè**. Ô **Học kỳ** trên thanh lọc tự hiện khi có từ 2 kỳ trở lên.

## Deploy bản tĩnh

Chỉ cần đưa **thư mục `frontend/`** lên hosting tĩnh (Netlify Drop / GitHub Pages / Vercel / Cloudflare Pages). Không cần `backend/` và `docs/`. Nút *Nhập Excel* sẽ không dùng được trên bản tĩnh (cần backend) — cập nhật dữ liệu bằng `build_data.py` rồi deploy lại.

## Tính năng

- **Bộ lọc** Khóa / Ngành / Lớp (lớp tự lọc theo Khóa+Ngành) + ô tìm theo tên/mã môn.
- **Thẻ học phần**: tên, mã lớp học phần, nhóm, số tín chỉ, lịch LT và TH, giảng viên, lớp.
- **Kéo–thả** thẻ vào thời khóa biểu (hoặc bấm để thêm).
- **Chọn tổ thực hành** ngay trong ô "Đã chọn"; tổ bị trùng sẽ khóa, tự chọn tổ còn trống.
- **Gộp buổi liền kề** cùng phòng (tiết 1–2 + tiết 3 → tiết 1–3).
- **Chặn trùng lịch** có xét cả tuần học.
- **Kéo đổi bề ngang khung trái** (thanh dọc giữa hai khung, nhấp đúp để đặt lại) và kéo đổi chiều cao khung *Đã chọn*.
- **Xem theo tuần** 1–17, tiêu đề mỗi Thứ hiện ngày thực tế.
- **Nhiều phương án**: lưu song song vài bộ lịch, đổi qua lại rồi chốt (ô chọn trong khung *Đã chọn*). Menu **⋯ → So sánh 2 phương án**: hai thời khóa biểu thu nhỏ nằm hai bên, nút đổi tuần ở giữa, chỉ số nào tốt hơn được tô xanh.
- **Gợi ý tự xếp lịch**: chọn các môn cần học → máy thử mọi tổ hợp nhóm / tổ TH không trùng, ưu tiên *ít ngày đến trường* / *không học tiết 1* / *ít tiết trống*, rồi lưu thành phương án mới; bấm *Phương án khác* để xem các cách xếp khác (giữ 8 bản). Có **thứ tự ưu tiên môn** (kéo lên/xuống bằng ▲▼): khi không nhét vừa hết, máy bỏ môn ở cuối danh sách trước và giữ bằng được môn trên đầu.
- **Cảnh báo mềm** (không chặn): học ≥5 tiết liền, đổi nhà mà không kịp nghỉ, vượt trần 24 TC, tuần phải đến trường cả 6 ngày.
- **Xuất**: Excel `.xlsx`, **lịch `.ics`** (nạp vào Google/Apple Calendar, nhắc trước 15 phút), ảnh PNG, `.json`, In/PDF, **link chia sẻ** (lựa chọn nằm trong link, không cần gửi file). **Nhập lại** `.xlsx`/`.csv`/`.json` đã xuất để xem lịch của bạn bè.
- **Sỹ số** lớp học phần hiện trên thẻ, trong popover và ô *Đã chọn* (lấy từ cột *Sỹ số* của file DKGD).
- **Nhập Excel DKGD** (cần backend) để cập nhật toàn bộ dữ liệu học phần.
- Lý thuyết (xanh) / Thực hành (hổ phách) / Online (tím). Lưu tự động vào localStorage.
- Giờ học: Tiết 1 = 07:00–07:50, mỗi tiết 50 phút + nghỉ 10 phút.
