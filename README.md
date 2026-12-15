# ☁️ CloudChat - Distributed Real-Time Messaging Platform

> **Ứng dụng nhắn tin thời gian thực phân tán trên nền tảng web** với giao diện **Modern Messenger** (hỗ trợ cả giao diện **Tối / Sáng**, song ngữ **Tiếng Việt / Tiếng Anh**), chạy trên **Cloudflare Workers + Assets** ở tầng Edge và cụm **Node.js + Socket.IO + Amazon RDS PostgreSQL + Amazon S3** trên **AWS**.
>
> 🌐 **Live App:** [https://chat.mahira.top](https://chat.mahira.top)  
> 🔗 **Cloudflare Workers:** `https://cloudchat.pk-duykhang.workers.dev`  
> 📦 **Repository:** [https://github.com/duykhang020806/CloudChat](https://github.com/duykhang020806/CloudChat)

---

## 📑 Mục lục
1. [Kiến trúc hệ thống](#1-kiến-trúc-hệ-thống)
2. [Cấu trúc mã nguồn](#2-cấu-trúc-mã-nguồn)
3. [Tính năng chính](#3-tính-năng-chính)
4. [Bảo mật & Chống chịu lỗi](#4-bảo-mật--chống-chịu-lỗi)
5. [Hướng dẫn cài đặt & Chạy cục bộ](#5-hướng-dẫn-cài-đặt--chạy-cục-bộ)
6. [Triển khai (Deploy)](#6-triển-khai-deploy)
7. [Tài liệu thiết kế & Sản phẩm](#7-tài-liệu-thiết-kế--sản-phẩm)

---

## 1. Kiến trúc hệ thống

```mermaid
flowchart TD
    Client["Trình duyệt Desktop / Tablet / Mobile"] -->|"HTTPS / WSS"| CF["Cloudflare Workers (Edge Reverse Proxy & Static Assets)\n- Phục vụ SPA từ ASSETS (Vite build)\n- Proxy /api, /socket.io, /uploads, /health\n- Gắn X-CloudChat-Origin-Auth & HTTPS forwarding"]
    CF -->|"HTTPS / WSS"| ALB["AWS Application Load Balancer (ALB)\n- Health check /live & /ready\n- Cân bằng tải nhiều EC2 Backend Nodes"]
    ALB -->|"HTTP / WS :5000"| BE1["EC2 Backend Node 1\nNode.js + Express + Socket.IO"]
    ALB -->|"HTTP / WS :5000"| BE2["EC2 Backend Node 2\nNode.js + Express + Socket.IO"]
    BE1 <-->|"TLS (verify-full) & LISTEN / NOTIFY"| DB["Amazon RDS PostgreSQL\n- Connection Pool (DB_POOL_MAX)\n- Pub/Sub đồng bộ realtime đa node"]
    BE2 <-->|"TLS (verify-full) & LISTEN / NOTIFY"| DB
    BE1 -->|"IAM Role (Private Bucket)"| S3["Amazon S3\nLưu trữ ảnh, voice note & tệp đính kèm"]
    BE2 -->|"IAM Role (Private Bucket)"| S3
```

### Thành phần công nghệ chính
- **Frontend (`frontend/`):** React 19, Vite 8, `@cloudflare/vite-plugin`, Socket.IO Client, Lucide Icons, `qrcode`, `jsqr`, `Be Vietnam Pro` typography, IndexedDB media cache (`chatMediaDb.js`).
- **Edge Layer (`frontend/worker.js` & `frontend/wrangler.jsonc`):** Cloudflare Worker vừa phục vụ static assets SPA (`dist/client`) vừa làm reverse proxy bảo vệ origin HTTPS (`origin-chat.mahira.top`), giữ nguyên nâng cấp WebSocket và chèn header xác thực `X-CloudChat-Origin-Auth`.
- **Backend (`backend/`):** Node.js (ESM), Express 4, Socket.IO 4, PostgreSQL (`pg`), BCrypt (`bcryptjs`), JWT (`jsonwebtoken`), Multer + `@aws-sdk/client-s3`.
- **Đồng bộ phân tán:** Sử dụng trực tiếp **PostgreSQL `LISTEN / NOTIFY`** (`new_message`, `message_revoked`, `friend_request`, `friend_accepted`, `friend_removed`, `user_blocked`, `user_unblocked`, `user_status`) để đồng bộ tin nhắn, lời mời kết bạn và trạng thái trực tuyến giữa nhiều node backend.

---

## 2. Cấu trúc mã nguồn

```text
CloudChat/
├── frontend/
│   ├── public/
│   │   ├── _headers              # HTTP security headers cho Cloudflare Assets
│   │   └── favicon.svg           # Biểu tượng ứng dụng
│   ├── src/
│   │   ├── App.jsx               # Toàn bộ luồng Auth, Messenger 3 vùng, Friend/Settings/QR
│   │   ├── App.css               # Bố cục Modern Messenger, Auth, responsive Tablet/Mobile
│   │   ├── index.css             # Design tokens Dark (Slate Dark) & Light (Classic Daylight)
│   │   ├── main.jsx              # Điểm khởi chạy React
│   │   ├── api.js                # HTTP client & cấu hình Socket.IO reconnect
│   │   ├── chatClient.js         # Lớp trừu tượng Auth & Realtime channel
│   │   ├── chatMediaDb.js        # Bộ nhớ đệm hình ảnh với IndexedDB
│   │   ├── messageHistory.js     # Hợp nhất & khử trùng lịch sử tin nhắn với realtime events
│   │   ├── appleEmoji.jsx        # Hiển thị bộ biểu tượng cảm xúc đồng nhất
│   │   ├── ChatImage.jsx         # Thành phần tải/giải mã ảnh tối ưu
│   │   └── ErrorBoundary.jsx     # Bắt lỗi giao diện khu vực chat
│   ├── tests/
│   │   └── messageHistory.test.js # Unit test hợp nhất lịch sử & sự kiện realtime
│   ├── index.html                # HTML gốc nạp font Be Vietnam Pro & Google GSI
│   ├── worker.js                 # Cloudflare Worker Edge Proxy
│   ├── wrangler.jsonc            # Cấu hình triển khai Cloudflare Workers
│   ├── vite.config.js            # Cấu hình Vite + Cloudflare plugin
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── server.js             # Express HTTP server, CORS, security headers, /live, /ready, /health
│   │   ├── socket.js             # Socket.IO server & PostgreSQL LISTEN/NOTIFY bridge
│   │   ├── db.js                 # PostgreSQL connection pool (hỗ trợ TLS CA) & helper NOTIFY
│   │   ├── middleware/
│   │   │   └── auth.js           # Xác thực Bearer JWT
│   │   └── routes/
│   │       ├── auth.js           # Đăng ký, đăng nhập, Google OAuth, hồ sơ, mật khẩu, heartbeat
│   │       ├── friends.js        # Tìm kiếm, gửi/nhận/chấp nhận/từ chối lời mời, chặn/bỏ chặn
│   │       ├── messages.js       # Gửi/tải/thu hồi/xóa tin nhắn, đánh dấu đã đọc
│   │       └── upload.js         # Tải lên/phân phát media qua Amazon S3 (giới hạn 25 MB)
│   ├── migrations/
│   │   └── 001_initial.sql       # Schema PostgreSQL chuẩn (users, friendships, user_blocks, messages...)
│   ├── scripts/
│   │   ├── migrate.js            # Script chạy migration an toàn theo schema_migrations
│   │   └── staging-e2e.mjs       # Kiểm thử luồng API & Realtime E2E trên môi trường staging
│   ├── deploy/
│   │   ├── build-staging-user-data.js
│   │   ├── install-staging.sh
│   │   └── staging-user-data.sh
│   ├── .env.example              # Mẫu biến môi trường cho backend
│   └── package.json
├── PRODUCT.md                    # Định nghĩa sản phẩm & ràng buộc nghiệp vụ
├── DESIGN.md                     # Hệ thống thiết kế UI/UX (tokens, bố cục, components)
└── README.md
```

---

## 3. Tính năng chính

### 🔐 Xác thực & Hồ sơ cá nhân
- Đăng ký / Đăng nhập bằng Email & mật khẩu (BCrypt + JWT `HS256` thời hạn 30 ngày).
- Đăng nhập một chạm với **Google OAuth** (Google Identity Services).
- Cơ chế chống bot tích hợp (honeypot + thử thách toán học khi đăng nhập thất bại nhiều lần).
- Chỉnh sửa hồ sơ: ảnh đại diện (cắt ảnh hoặc chọn mẫu), tên hiển thị, bio, ngày sinh, giới tính và đổi mật khẩu.

### 💬 Nhắn tin 1-1 thời gian thực
- Giao diện **3 vùng** (thanh điều hướng thư mục trái, danh sách hội thoại `336px`, khung chat với timestamp & tick đọc tích hợp gọn trong bong bóng tin nhắn), tự co giãn mượt cho Tablet (`<= 1024px`) và Mobile (`<= 767px`).
- Hỗ trợ đầy đủ: **Trả lời (Reply)**, **Chuyển tiếp (Forward)**, **Thu hồi hai phía (Revoke)**, **Xóa phía tôi (Delete for me)**, **Tìm kiếm trong đoạn chat** và **Tùy chỉnh hình nền / màu sắc riêng từng cuộc trò chuyện**.
- **Tin nhắn thoại (Voice Note):** Ghi âm trực tiếp kèm waveform động, tạm dừng / ghi tiếp / hủy / gửi nhanh.
- **Ảnh & Tệp đính kèm:** Tải lên qua Amazon S3, cache ảnh cục bộ bằng IndexedDB, xem phóng to và tải xuống an toàn.
- **Tài khoản hệ thống `@cloudchat`:** Kênh thông báo chính thức tích hợp sẵn.

### 👥 Kết bạn & Quyền riêng tư
- **Nhắn tin chỉ dành cho bạn bè** (trừ tài khoản hệ thống `@cloudchat`).
- Tìm kiếm theo tên người dùng / tên hiển thị, tạo **Thẻ mã QR kết bạn** (tải ảnh QR) và **Quét mã QR** trực tiếp qua camera hoặc ảnh tải lên.
- **Tab/Nút `Lời mời` tự động ẩn hiện realtime:** Chỉ xuất hiện ngay lập tức khi có lời mời kết bạn mới đến (không cần tải lại trang) và tự ẩn khi đã xử lý xong, phân tách rõ mục `Đã nhận` / `Đã gửi`.
- **Chặn 2 chiều an toàn:** Khi chặn, quan hệ bạn bè bị hủy trên cơ sở dữ liệu; khi bỏ chặn trong **Cài đặt → Đoạn chat đã ẩn & Đã chặn**, hai bên phải kết bạn lại mới tiếp tục nhắn tin được.

---

## 4. Bảo mật & Chống chịu lỗi

- **Đóng gói ranh giới origin:** Cloudflare Worker chỉ định tuyến và xác thực về origin qua token bí mật (`ORIGIN_AUTH_TOKEN`), không để lộ thông tin kết nối nội bộ ra trình duyệt.
- **HTTP Security Headers:** Cấu hình tại [frontend/public/_headers](frontend/public/_headers) (`X-Frame-Options: SAMEORIGIN`, `Content-Security-Policy: frame-ancestors 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) và middleware tại [backend/src/server.js](backend/src/server.js).
- **Bảo vệ tải tệp (`backend/src/routes/upload.js`):** Giới hạn `25 MB`, kiểm tra danh sách MIME được phép, chặn các đuôi thực thi/script (`.html`, `.svg`, `.js`, `.php`, `.exe`, ...), sử dụng IAM Instance Profile để truy cập bucket S3 riêng tư.
- **Cơ sở dữ liệu & Kết nối TLS:** Pool PostgreSQL giới hạn kết nối mỗi node (`DB_POOL_MAX`), hỗ trợ chứng chỉ CA (`PG_CA_CERT_PATH`), tách biệt `/live` (ALB/ASG) khỏi `/ready` (DB readiness) để tránh khởi động lại hàng loạt khi DB bảo trì ngắn.
- **Trạng thái Online chính xác:** Client gửi heartbeat mỗi 25s, backend đánh dấu offline sau 70s không hoạt động (kèm grace period 15s khi socket ngắt để tránh nhấp nháy trạng thái khi F5) và Socket.IO tự động reconnect kèm đồng bộ dự phòng mỗi 15s.

---

## 5. Hướng dẫn cài đặt & Chạy cục bộ

### Yêu cầu
- Node.js `>= 20`
- PostgreSQL `>= 14`

### Bước 1: Cấu hình & Chạy Backend
```bash
cd backend
npm install
cp .env.example .env
```
Cập nhật các biến trong `backend/.env` (`DATABASE_URL`, `JWT_SECRET` tối thiểu 32 ký tự, `CORS_ORIGIN`, `GOOGLE_CLIENT_ID`, `PUBLIC_BASE_URL`, `S3_UPLOAD_BUCKET`; có thể bỏ qua phần TLS/S3 tùy cấu hình local development). Sau đó chạy migration và khởi động server:

```bash
npm run migrate
npm run dev
```
Backend mặc định chạy tại `http://localhost:5000` (`/live`, `/ready`, `/health`).

### Bước 2: Cấu hình & Chạy Frontend
```bash
cd frontend
npm install
```
Tạo `frontend/.env` với URL API & Google Client ID tương ứng (ví dụ `VITE_API_URL=http://localhost:5000`, `VITE_GOOGLE_CLIENT_ID=...`), rồi chạy dev server:

```bash
npm run dev
```

Kiểm tra lint & build production:
```bash
npm run lint
npm run build
```

---

## 6. Triển khai (Deploy)

### Frontend (Cloudflare Workers)
```bash
cd frontend
npm run deploy
```
Lệnh sẽ chạy `vite build` tạo bundle client + worker và xuất bản lên Cloudflare Workers (`wrangler.jsonc` — domain `chat.mahira.top`). Cần cấu hình secret `ORIGIN_AUTH_TOKEN` trên Cloudflare Worker trước khi phục vụ traffic thực tế.

### Backend (AWS EC2 + RDS)
- Thư mục `backend/deploy/` chứa script cài đặt (`install-staging.sh`, `build-staging-user-data.js`) lấy cấu hình động từ **AWS Secrets Manager** (`cloudchat/app/database`, `cloudchat/app/config`) khi khởi tạo node EC2.
- Chạy `npm run migrate` một lần trên môi trường database mới trước khi nhận traffic.

---

## 7. Tài liệu thiết kế & Sản phẩm

- **[PRODUCT.md](PRODUCT.md):** Nguồn chân lý về người dùng mục tiêu, luồng nghiệp vụ và các ràng buộc bảo mật/sản phẩm.
- **[DESIGN.md](DESIGN.md):** Đặc tả hệ thống thiết kế Modern Messenger + `Be Vietnam Pro` (tokens Dark/Light, typography, khoảng cách và quy chuẩn component).

---

## 👨‍💻 Tác giả & Giấy phép
- **Nhà phát triển:** [duykhang020806](https://github.com/duykhang020806)
- **Giấy phép:** MIT License
