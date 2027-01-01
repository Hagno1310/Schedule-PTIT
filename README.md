# Xếp lịch học · IU Club

Công cụ của **IU Club** giúp lọc học phần theo **Khóa / Ngành / Lớp**, **kéo–thả** vào thời khóa biểu trực quan theo tiết, tránh trùng lịch, và tự gợi ý cách xếp tốt nhất.

Frontend là web tĩnh (mở file là chạy). Backend Python chỉ cần khi muốn nhập file Excel DKGD mới.

## Cấu trúc

```
Schedule_PTIT/
├── backend/                 # Python – đọc Excel DKGD, phục vụ dữ liệu
│   ├── extractor.py         #   Excel DKGD -> dict (nhận diện LT/TH qua màu ô)
│   ├── build_data.py        #   CLI: Excel -> data/<học-kỳ>.json + nhúng vào frontend
│   ├── server.py            #   Server (thư viện chuẩn): /api/schedule, /api/semesters, /api/import
│   ├── requirements.txt     #   openpyxl
│   └── data/                #   index.json + <hoc-ky>.json (mỗi kỳ một file)
├── frontend/                # Web tĩnh, không cần build
│   ├── index.html           #   khung HTML + bộ nạp script (API > dữ liệu nhúng sẵn)
│   ├── styles.css
│   ├── assets/              #   logo.png, favicon.png
│   └── js/                  #   classic script, nạp theo thứ tự – KHÔNG dùng ES module
│       ├── embedded-data.js #     dữ liệu nhúng sẵn để chạy offline (build_data.py ghi)
│       ├── util.js          #     hằng số, icon, tiện ích tiết/giờ
│       ├── data.js          #     chọn nguồn dữ liệu + chỉ mục dùng chung
│       ├── state.js         #     trạng thái đã chọn, phát hiện trùng lịch
│       ├── plans.js         #     nhiều phương án xếp lịch song song
│       ├── modal.js         #     modal dùng chung (.wide / .xwide)
│       ├── palette.js       #     bộ lọc + danh sách thẻ học phần
│       ├── tray.js          #     ô "Đã chọn": kéo chỉnh, tự rút gọn khi chật
│       ├── board.js         #     thời khóa biểu, popover, kéo–thả
│       ├── warnings.js      #     cảnh báo mềm (tiết liền, đổi nhà, vượt TC)
│       ├── suggest.js       #     gợi ý tự xếp lịch (backtracking, giữ 8 phương án)
│       ├── compare.js       #     so sánh 2 phương án bằng 2 lịch thu nhỏ
│       ├── export.js        #     xuất xlsx / ics / png / json / link chia sẻ
│       ├── import.js        #     nhập lịch đã xuất + nhập Excel DKGD
│       └── main.js          #     gắn sự kiện, kéo giãn khung trái, khởi động
├── docs/                    # file Excel nguồn (không cần deploy, đã .gitignore)
├── smoke-test.mjs           # node smoke-test.mjs – nạp thử toàn bộ JS + kiểm bộ xếp lịch
└── README.md
```

## Chạy

**Cách 1 — chỉ xem (offline, không cần cài gì):** mở `frontend/index.html` bằng trình duyệt. Dữ liệu đã nhúng sẵn trong `js/embedded-data.js`.

**Cách 2 — có backend (để nhập Excel DKGD mới):**

```bash
pip install -r backend/requirements.txt
python backend/server.py                 # http://127.0.0.1:8000
python backend/server.py --port 9000     # đổi cổng
```

Server vừa phục vụ `frontend/`, vừa có API. Khi có backend, ứng dụng lấy dữ liệu từ `/api/schedule`; không có thì tự lùi về dữ liệu nhúng sẵn.

## Cập nhật dữ liệu (file Excel DKGD mới)

**Qua giao diện:** chạy backend → bấm **Nhập Excel** trên thanh công cụ → chọn file `.xlsx` → *Tải lại ứng dụng*. Dữ liệu ghi vào `backend/data/<học-kỳ>.json`.

**Qua dòng lệnh** (cách này còn nhúng luôn vào frontend để chạy offline):

```bash
python backend/build_data.py                        # tự lấy file .xlsx mới nhất trong docs/
python backend/build_data.py "duong/dan/file.xlsx"  # chỉ định file
python backend/build_data.py file.xlsx --no-embed   # chỉ ghi JSON, không sửa frontend
```

Bộ trích xuất dò cột theo **tên tiêu đề**, đọc được hai biểu mẫu: **DKGD** (17 tuần, buổi **Thực hành** là dòng **nền vàng**) và **TKB toàn trường** (23 tuần, buổi Thực hành là dòng có *Tổ TH*); buổi còn lại là **Lý thuyết**. Cột tuần đánh dấu `x`. Học kỳ suy từ tên file nếu trong sheet không ghi.

## API

| Method | Đường dẫn | Mô tả |
|---|---|---|
| `GET` | `/api/schedule?sem=<slug>` | Dữ liệu một học kỳ (mặc định kỳ hiện tại, 404 nếu chưa import) |
| `GET` | `/api/semesters` | Danh sách học kỳ đã nhập + kỳ đang dùng |
| `POST` | `/api/import` | Upload `.xlsx` (body = raw bytes, header `X-File-Name`), trả về `meta` |

Mỗi lần import ghi `backend/data/<slug>.json` (vd `hk1-2026-2027.json`) và cập nhật `index.json`; học kỳ cũ **không bị ghi đè**. Ô **Học kỳ** trên thanh lọc tự hiện khi có từ 2 kỳ trở lên. Tham số `sem` chỉ nhận slug có trong `index.json`.

## Deploy bản tĩnh

Chỉ cần đưa **thư mục `frontend/`** lên hosting tĩnh (Netlify Drop / GitHub Pages / Vercel / Cloudflare Pages). Không cần `backend/` và `docs/`. Bản tĩnh chỉ có **một học kỳ** (kỳ vừa chạy `build_data.py`). Nút *Nhập Excel* sẽ không dùng được trên bản tĩnh (cần backend) — cập nhật dữ liệu bằng `build_data.py` rồi deploy lại.

**Cloudflare Pages** (<https://schedule-ptit.pages.dev>): *Build command* để trống, *Build output directory* `frontend` (đã khai trong `wrangler.jsonc`). Mỗi lần push lên `main` sẽ tự deploy.

Ảnh xem trước khi gửi link là `frontend/assets/og.png`. Đổi tên miền thì sửa các URL `schedule-ptit.pages.dev` trong `frontend/index.html`.

## Tính năng

**Chọn học phần**

- **Bộ lọc** Khóa / Ngành / Lớp (lớp tự lọc theo Khóa + Ngành) + ô tìm theo tên/mã môn.
- **Thẻ học phần**: tên, mã lớp học phần, nhóm, số tín chỉ, **sỹ số**, lịch LT và TH, giảng viên, lớp.
- **Kéo–thả** thẻ vào thời khóa biểu (hoặc bấm để thêm). **Chặn trùng lịch** có xét cả tuần học.
- **Chọn tổ thực hành** ngay trong ô "Đã chọn"; tổ bị trùng sẽ khóa, tự chọn tổ còn trống.

**Thời khóa biểu**

- **Xem theo tuần** (số tuần theo dữ liệu từng kỳ; tiêu đề mỗi Thứ hiện ngày thực tế) hoặc *Tất cả tuần*.
- **Gộp buổi liền kề** cùng phòng (tiết 1–2 + tiết 3 → tiết 1–3) — chỉ để hiển thị, không dùng để tính trùng.
- Bấm vào buổi học để xem chi tiết: mã lớp HP, giờ, phòng, giảng viên, tuần học, lớp, sỹ số, đổi tổ TH.
- Lý thuyết (xanh) / Thực hành (hổ phách) / Online (tím). Giờ học: Tiết 1 = 07:00–07:50, mỗi tiết 50 phút + nghỉ 10 phút.

**Phương án & gợi ý**

- **Nhiều phương án**: lưu song song vài bộ lịch, đổi qua lại rồi chốt (ô chọn trong khung *Đã chọn*; menu ⋯ để tạo / nhân bản / đổi tên / xóa).
- **So sánh 2 phương án** (menu ⋯): hai thời khóa biểu thu nhỏ nằm hai bên, nút đổi tuần ở giữa, chỉ số nào tốt hơn tô xanh, mở thẳng phương án đang xem.
- **Lọc theo mã ngành**: 2 chữ là cả ngành (`CC`), 4 chữ là ngành + chuyên ngành (`CCPM`). Chọn `CCPM` sẽ gồm lớp của CCPM, lớp chung của ngành CC, và nhóm của chuyên ngành khác (CCHT) với những môn CCPM cũng học. Lớp ghép `VT-HK` hiện ở cả hai ngành; Tiếng Anh không ghi ngành hiện theo khóa và hệ. Riêng `CT**` là hệ Tài năng nên vẫn lọc đúng từng mã.
- **Gợi ý tự xếp lịch**: lọc Khóa / Ngành / Lớp ngay trong modal (bộ xếp lịch chỉ dùng lớp HP đúng phạm vi đó), chọn môn cần học, có thể bật **thứ tự ưu tiên** và sắp bằng ▲▼ (mặc định tắt: các môn ngang nhau, bỏ ít môn nhất) — khi bật, nếu không nhét vừa hết thì môn ở cuối bị bỏ trước. Chọn **buổi học** muốn ưu tiên (sáng = xong trước 13:00, chiều = tiết 6–12; môn không có lớp đúng buổi vẫn được xếp) và tiêu chí *ít ngày đến trường* / *không học tiết 1* / *ít tiết trống*; giữ 8 cách xếp để bấm **Phương án khác** xem lần lượt, có **lịch xem trước theo tuần** ngay trong kết quả, rồi lưu thành phương án mới.
- **Cảnh báo mềm** (không chặn): học ≥5 tiết liền, đổi nhà mà không kịp nghỉ, vượt trần 24 TC, tuần phải đến trường cả 6 ngày.

**Xuất / nhập / chia sẻ**

- **Xuất**: Excel `.xlsx`, **lịch `.ics`** (nạp vào Google/Apple Calendar, nhắc trước 15 phút), ảnh PNG, `.json`, In/PDF.
- **Link chia sẻ**: lựa chọn nằm ngay trong link, mở ra là thấy đúng lịch, không cần gửi file.
- **Nhập lại** `.xlsx`/`.csv`/`.json` đã xuất để xem lịch của bạn bè. **Nhập Excel DKGD** (cần backend) để cập nhật toàn bộ dữ liệu học phần.
- Lựa chọn lưu tự động vào localStorage, **riêng từng học kỳ**.

## Giao diện

- **Kéo đổi bề ngang khung trái** (thanh dọc giữa hai khung, nhấp đúp để đặt lại; bề ngang được nhớ lại).
- **Kéo đổi chiều cao khung "Đã chọn"**; khung chật thì thẻ tự rút gọn (2 mức) chứ không cắt mất nội dung.
- Mốc responsive: `1180px` (lưới co vừa bề ngang) · `1100px` (gom nút header vào menu ⋯) · `880px` (bố cục 1 cột + 2 tab dưới) · `560px` / `400px` / `360px` (modal 1 cột, rút gọn nhãn học kỳ, nút co giãn vừa khung). Đã kiểm ở 320 / 360 / 390 px và 900 → 1920 px.

## Phát triển & kiểm tra

```bash
node smoke-test.mjs      # nạp cả 15 file JS trong DOM giả lập: bắt lỗi cú pháp, biến
                         # thiếu, khai báo trùng; chạy bộ xếp lịch trên dữ liệu thật
                         # và assert lời giải không trùng lịch
python backend/build_data.py --no-embed   # kiểm bộ trích xuất Excel
```

Chụp màn hình kiểm giao diện bằng Chrome headless (không cần cài thêm gì):

```bash
chrome --headless=new --window-size=1366,900 --screenshot=out.png http://127.0.0.1:8000/
```

Chrome trên Windows ép viewport tối thiểu ~500px, nên muốn kiểm 320–390px thì nhúng trang vào một `<iframe>` đúng kích thước rồi chụp trang bọc ngoài.
