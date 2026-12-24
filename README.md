<div align="center">

<img src="src/public/img/hero_festival.jpg" alt="Website bán sách NXB Kim Đồng" width="100%" style="border-radius:12px;" />

# 📚 Website Bán Sách Trực Tuyến – Nhà Xuất Bản Kim Đồng

**Đồ án học phần Phát triển dự án Công nghệ Thông tin (`PTDA01`)**  
**Lớp:** `20261IT6071003` &nbsp;•&nbsp; **Nhóm:** `04` &nbsp;•&nbsp; **GVHD:** `ThS. Nguyễn Đức Lưu`  
*Trường Công nghệ Thông tin và Truyền thông – Đại học Công nghiệp Hà Nội (FIT-HaUI)*

[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Dependencies](https://img.shields.io/badge/Dependencies-Zero%20External-0284C7?style=for-the-badge)](#2-kiến-trúc--công-nghệ)
[![Database](https://img.shields.io/badge/Database-8%20Tables%203NF-D51C24?style=for-the-badge)](#3-cơ-sở-dữ-liệu-chuẩn-3nf)
[![Tests](https://img.shields.io/badge/Acceptance%20Tests-15%2F15%20PASS-059669?style=for-the-badge)](#6-kiểm-thử-chấp-nhận-tự-động-tc01tc15)
[![Release](https://img.shields.io/badge/Release-v1.0-F59E0B?style=for-the-badge)](https://github.com/Nguyen-Viet-Ha/PTDACNTT-NHOM4/releases/tag/v1.0)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Nguyen-Viet-Ha/PTDACNTT-NHOM4)

</div>

---

## 1. Giới thiệu & Tổ dự án Scrum

Hệ thống **Website bán sách trực tuyến cho Công ty TNHH MTV Nhà xuất bản Kim Đồng** được phát triển theo khung làm việc **Agile Scrum (3 Sprint × 10 ngày)**, bám sát 100% đặc tả tài liệu báo cáo (`PTDACNTT-NHÓM 4.docx`) gồm **12 User Stories (61 Story Points / 204 giờ)**, **13 màn hình giao diện**, **8 thực thể CSDL chuẩn 3NF**, **4 vai trò bảo mật RBAC** và **Trợ lý Chatbot AI tư vấn chọn sách trực tiếp từ CSDL**.

| STT | Thành viên | Mã sinh viên | Vai trò Scrum | Phụ trách chính |
| :-: | :--- | :---: | :--- | :--- |
| 1 | **Nguyễn Việt Hà** *(Trưởng nhóm)* | `2024606017` | Scrum Master & Backend | Điều phối Scrum, kiến trúc API, bảo mật RBAC, tích hợp GitHub |
| 2 | **Dương Hữu Hiệp** | `2024605795` | Product Owner & Fullstack | Product Backlog (12 US), tiêu chí chấp nhận, quản trị đơn hàng |
| 3 | **Nguyễn Huy Hoàng** | `2024605933` | Dev Team – PT&TK & Backend | Sơ đồ DFD/UML, ERD, xử lý nghiệp vụ giỏ hàng & thanh toán |
| 4 | **Phạm Gia Hưng** | `2024603252` | Dev Team – UI/UX & Frontend | 13 màn hình nhận diện NXB Kim Đồng, giao diện đáp ứng đa thiết bị |
| 5 | **Nghiêm Văn Nam** | `2024608463` | Dev Team – CSDL & QA/QC | CSDL 8 bảng chuẩn 3NF, dữ liệu mẫu & bộ 15 kịch bản kiểm thử |

---

## 2. Kiến trúc & Công nghệ

```mermaid
flowchart LR
    A["Trình duyệt Khách hàng & Quản trị\n(HTML5 • CSS3 • Vanilla ES6 JS • Responsive)"] -->|HTTP / JSON + HttpOnly Cookie| B["Node.js 22 HTTP Server\n(src/server.js)"]
    B --> C["Auth & RBAC Middleware\n(scrypt + HMAC-SHA256 + 4 Roles)"]
    B --> D["Public & Customer API\n(Books, Cart, Orders, Promos, Reviews)"]
    B --> E["Admin RBAC API\n(Dashboard, CRUD, Audit Log)"]
    B --> F["AI Book Advisor Chatbot\n(POST /api/chatbot)"]
    D & E & F -->|Parameterized SQL| G[("Relational DB – 8 bảng 3NF\nSQLite Runtime / SQL Server T-SQL")]
```

### Tính năng nổi bật
- **Giao diện chuẩn nhận diện NXB Kim Đồng:** Logo đặt giữa, Mega-Menu `DANH MỤC SẢN PHẨM` + 5 nhóm độ tuổi (`0–6`, `6–11`, `11–15`, `15–18`, `18+`), Slider 3 banner tương tác, **30 đầu sách phong phú** với **16 bộ ảnh bìa minh họa 3D** (gồm cả bìa thật NXB Kim Đồng), Xem nhanh (Quick View), Yêu thích (Wishlist), Sách vừa xem và Voucher 1 chạm.
- **🤖 Trợ lý Chatbot AI chọn sách (`/api/chatbot`):** Hiểu tự nhiên tiếng Việt theo độ tuổi (*"bé 6–11 tuổi"*), thể loại (*"Manga"*, *"Wings Books"*, *"Lịch sử"*, *"2045 Books"*), tầm giá (*"dưới 100k"*), tra cứu mã giảm giá còn hiệu lực và hiển thị thẻ sách đặt mua ngay trong khung chat.
- **Bảo mật thực tế:** Băm mật khẩu bằng `crypto.scryptSync` + salt ngẫu nhiên, cookie `HttpOnly` ký `HMAC-SHA256`, truy vấn tham số hóa chống **SQL Injection**, mã hóa HTML chống **XSS**, và chặn cứng **`HTTP 403`** ở tầng máy chủ nếu khách hàng truy cập `/admin` hoặc `/api/admin/*`.

---

## 3. Cơ sở dữ liệu chuẩn 3NF

Hệ thống triển khai đầy đủ **8 bảng cốt lõi** (`NguoiDung`, `DanhMuc`, `Sach`, `GioHang`, `KhuyenMai`, `DonHang`, `ChiTietDonHang`, `DanhGia`) kèm bảng nhật ký phân quyền **`LichSuPhanQuyen`** và các chỉ mục truy vấn (`INDEX`):
- Kịch bản **Microsoft SQL Server (T-SQL):** [`database/schema.sql`](database/schema.sql) và [`database/seed.sql`](database/seed.sql).
- **Runtime tự động (Node 22 `node:sqlite`):** [`src/db.js`](src/db.js) tự khởi tạo và nạp sẵn 30 đầu sách, 8 danh mục cha–con, 4 mã khuyến mãi, 4 tài khoản RBAC khi chạy `npm start`.

---

## 4. Cấu trúc dự án

```text
kimdong-bookstore/
├── .github/workflows/ci.yml   # GitHub Actions CI tự động chạy 15 Test Cases
├── database/
│   ├── schema.sql             # Kịch bản khởi tạo 8 bảng 3NF (SQL Server T-SQL)
│   └── seed.sql               # Kịch bản nạp dữ liệu mẫu (SQL Server T-SQL)
├── src/
│   ├── server.js              # Máy chủ HTTP, định tuyến API & lớp chặn /admin RBAC
│   ├── db.js                  # Quản lý CSDL quan hệ, auto-migration & seed 30 đầu sách
│   ├── auth.js                # Băm mật khẩu scrypt, HMAC session cookie & escapeHtml
│   ├── routes/
│   │   ├── public.js          # API Khách hàng (Auth, Books, Cart, Orders, Reviews, Promos)
│   │   ├── admin.js           # API Quản trị phân quyền RBAC (Dashboard, CRUD, Audit Log)
│   │   └── chatbot.js         # API Trợ lý tư vấn chọn sách AI truy vấn CSDL thật
│   └── public/
│       ├── index.html         # 8 màn hình Khách hàng + Quick View + Widget Chatbot AI
│       ├── admin.html         # 5 màn hình Quản trị hệ thống RBAC
│       ├── css/               # Giao diện NXB Kim Đồng (Responsive 390×844px) & Admin
│       ├── js/                # app.js, covers.js, chatbot.js, admin.js
│       └── img/               # 20 hình ảnh minh họa (3 banner, ảnh nhà sách, 16 bìa sách)
├── tests/
│   └── run_14_test_cases.js   # Bộ kiểm thử tự động TC01–TC15 (độc lập trên :memory: DB)
├── Dockerfile                 # Đóng gói container Node 22
├── render.yaml                # Cấu hình triển khai 1-Click miễn phí trên Render.com
└── .env.example               # Mẫu biến môi trường (Mục 3.3.3)
```

---

## 5. Hướng dẫn cài đặt & chạy cục bộ

### Yêu cầu môi trường
- **Node.js `>= 22.0.0`** *(không cần chạy `npm install` vì dự án sử dụng thuần thư viện lõi của Node.js 22).*

### Chạy dự án trong 2 lệnh
```bash
git clone https://github.com/Nguyen-Viet-Ha/PTDACNTT-NHOM4.git
cd PTDACNTT-NHOM4
npm start
```
Mở trình duyệt tại:
- **Trang khách hàng:** `http://localhost:3000/`
- **Trang quản trị (RBAC):** `http://localhost:3000/admin`

### Tài khoản thử nghiệm (khớp Bảng 3.5 Báo cáo)

| Vai trò RBAC | Email đăng nhập | Mật khẩu | Quyền hạn |
| :--- | :--- | :--- | :--- |
| **Quản trị viên (`ADMIN`)** | `admin@kimdong-demo.vn` | `Admin@2026` | Toàn quyền `/admin` & nhật ký phân quyền |
| **Biên tập viên (`EDITOR`)** | `editor@kimdong-demo.vn` | `Editor@2026` | Sản phẩm, Danh mục, Khuyến mãi, Duyệt đánh giá |
| **Nhân viên đơn (`STAFF`)** | `staff@kimdong-demo.vn` | `Staff@2026` | Tổng quan & Cập nhật trạng thái đơn hàng |
| **Khách hàng (`CUSTOMER`)** | `khachhang@kimdong-demo.vn` | `KimDong@2026` | Mua sắm, hủy đơn chờ XN, đánh giá *(bị chặn 403 ở `/admin`)* |

> **Mã giảm giá thử nghiệm:** `KIMDONG10` (giảm 10%, đơn ≥100k) • `THIEUNHI20K` (giảm 20k, đơn ≥150k) • `FREESHIP` (giảm 15k, đơn ≥80k) • `HETHAN50` *(mã hết hạn để test TC12)*.

---

## 6. Kiểm thử chấp nhận tự động (`TC01–TC15`)

Chạy toàn bộ 14 kịch bản chấp nhận trong **Bảng 3.1** (cùng TC15 kiểm thử Chatbot AI & tải hình ảnh):
```bash
npm test
```

| Mã TC | Liên kết US | Phạm vi kiểm thử tự động | Trạng thái |
| :---: | :---: | :--- | :---: |
| `TC01` | `US01` | Đăng ký hợp lệ, băm `scrypt` & từ chối trùng email (`409`) | ✅ PASS |
| `TC02` | `US02` | Tìm kiếm, lọc độ tuổi/giá & xử lý từ khóa không kết quả | ✅ PASS |
| `TC03` | `US03` | Chi tiết thông số xuất bản & viewport đáp ứng di động | ✅ PASS |
| `TC04` | `US04` | Cập nhật giỏ hàng & chặn đặt vượt tồn kho (`400`) | ✅ PASS |
| `TC05` | `US05` | Đặt hàng khởi tạo `Chờ xác nhận` & trừ tồn kho nguyên tử | ✅ PASS |
| `TC06` | `US06` | Quản trị chuyển trạng thái tuần tự & đồng bộ lịch sử khách | ✅ PASS |
| `TC07` | `US07` | Quản trị đặt tồn kho `= 0` tự khóa mua hàng | ✅ PASS |
| `TC08` | `US08` | Bảo mật RBAC chặn Khách hàng truy cập `/admin` (`HTTP 403`) | ✅ PASS |
| `TC09` | `US09` | Hủy đơn `Chờ xác nhận` hoàn tồn kho & chặn hủy đơn `Đang giao` | ✅ PASS |
| `TC10` | `US10` | Chặn đánh giá chưa mua & mã hóa HTML chống XSS `<script>` | ✅ PASS |
| `TC11` | `US11` | Tạo danh mục con & chặn xóa danh mục đang chứa đầu sách | ✅ PASS |
| `TC12` | `US12` | Áp mã giảm giá hợp lệ, từ chối mã hết hạn & đơn chưa đủ điều kiện | ✅ PASS |
| `TC13` | `US01–02` | Chặn SQL Injection (`' OR 1=1 --`) trên Đăng nhập & Tìm kiếm | ✅ PASS |
| `TC14` | `US01–12` | Hồi quy trọn luồng Tìm sách → Giỏ → Mã → Đặt → Giao → Đánh giá | ✅ PASS |
| `TC15` | `AI Bot` | Chatbot AI gợi ý đúng tuổi/giá, lọc mã còn hạn & phục vụ ảnh `200` | ✅ PASS |

---

## 7. Triển khai công khai để mọi người truy cập qua Internet (Miễn phí)

Người xem (giảng viên, thành viên nhóm) **không cần cài bất kỳ môi trường nào**, chỉ cần bấm vào đường link web!

### Cách 1: Deploy vĩnh viễn 24/7 lên Render.com *(Khuyên dùng)*
1. Bấm thẳng nút **Deploy to Render** ở đầu trang README này (hoặc vào [render.com](https://render.com) → Đăng nhập bằng GitHub → **New + → Blueprint**).
2. Chọn repository **`Nguyen-Viet-Ha/PTDACNTT-NHOM4`** → Render tự đọc file [`render.yaml`](render.yaml) và tự động cài Node.js 22 → Nhận ngay link HTTPS công khai dạng `https://kimdong-bookstore-nhom4.onrender.com`.

### Cách 2: Mở link tạm thời trực tiếp từ máy tính khi thuyết trình
Nếu đang chạy `npm start` ở `localhost:3000`, mở thêm 1 cửa sổ Terminal và chạy Cloudflare Tunnel:
```powershell
winget install --id Cloudflare.cloudflared
cloudflared tunnel --url http://localhost:3000
```
Cloudflare cấp ngay đường link `https://xxxx.trycloudflare.com` để giảng viên và cả lớp mở trực tiếp trên điện thoại/máy tính.

---

<div align="center">
  <sub>© 2026 Nhóm 04 – Học phần Phát triển dự án CNTT (FIT-HaUI) • Phiên bản phát hành <b>v1.0</b></sub>
</div>
