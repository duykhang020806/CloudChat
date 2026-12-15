# CloudChat

Ứng dụng nhắn tin thời gian thực phân tán trên nền tảng web với giao diện **Modern Messenger** (hỗ trợ chế độ **Tối / Sáng**, song ngữ **Tiếng Việt / Tiếng Anh**), chạy trên **Cloudflare Workers + Assets** ở tầng Edge và cụm **Node.js + Socket.IO + Amazon RDS PostgreSQL + Amazon S3** trên **AWS**.

---

## Kiến trúc hệ thống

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

- **Frontend (`frontend/`):** React 19, Vite 8, `@cloudflare/vite-plugin`, Socket.IO Client, Lucide Icons, `qrcode`, `jsqr`, `Be Vietnam Pro`, IndexedDB media cache (`chatMediaDb.js`).
- **Edge Proxy (`frontend/worker.js` & `frontend/wrangler.jsonc`):** Phục vụ SPA qua `env.ASSETS` và định tuyến `/api`, `/socket.io`, `/uploads`, `/health` tới origin qua header `X-CloudChat-Origin-Auth`.
- **Backend (`backend/`):** Node.js, Express, Socket.IO, `pg`, BCrypt, JWT `HS256`, Multer và `@aws-sdk/client-s3`.
- **Đồng bộ đa nút:** **PostgreSQL `LISTEN / NOTIFY`** đồng bộ tin nhắn, lời mời kết bạn, trạng thái chặn và hiện diện online theo thời gian thực giữa các instance backend.

---

## Cấu trúc mã nguồn

```text
CloudChat/
├── .github/
│   └── workflows/
│       └── ci-publish.yml        # CI kiểm tra lint/build/test & push image lên GHCR
├── frontend/
│   ├── public/
│   │   ├── _headers              # HTTP security headers cho Cloudflare Assets
│   │   └── favicon.svg           # Biểu tượng ứng dụng
│   ├── src/
│   │   ├── App.jsx               # Luồng Auth, giao diện 3 vùng, Bạn bè, QR & Cài đặt
│   │   ├── App.css               # Bố cục Modern Messenger & responsive Tablet/Mobile
│   │   ├── index.css             # Design tokens Slate Dark & Classic Daylight
│   │   ├── main.jsx              # Điểm khởi chạy React
│   │   ├── api.js                # HTTP client & cấu hình Socket.IO reconnect
│   │   ├── chatClient.js         # Lớp trừu tượng Auth & Realtime channel
│   │   ├── chatMediaDb.js        # Bộ nhớ đệm hình ảnh với IndexedDB
│   │   ├── messageHistory.js     # Hợp nhất lịch sử tin nhắn & realtime events
│   │   ├── appleEmoji.jsx        # Hiển thị biểu tượng cảm xúc đồng nhất
│   │   ├── ChatImage.jsx         # Thành phần tải/giải mã ảnh tối ưu
│   │   └── ErrorBoundary.jsx     # Bắt lỗi khu vực chat
│   ├── tests/
│   │   └── messageHistory.test.js # Unit test hợp nhất lịch sử & sự kiện realtime
│   ├── index.html                # HTML gốc nạp font Be Vietnam Pro & Google GSI
│   ├── worker.js                 # Cloudflare Worker Edge Proxy
│   ├── wrangler.jsonc            # Cấu hình triển khai Cloudflare Workers
│   ├── vite.config.js            # Cấu hình Vite + Cloudflare plugin
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── server.js             # Express server, CORS, security headers, /live, /ready, /health
│   │   ├── socket.js             # Socket.IO server & PostgreSQL LISTEN/NOTIFY bridge
│   │   ├── db.js                 # PostgreSQL connection pool (TLS CA) & helper NOTIFY
│   │   ├── middleware/
│   │   │   └── auth.js           # Xác thực Bearer JWT
│   │   └── routes/
│   │       ├── auth.js           # Đăng ký, đăng nhập, Google OAuth, hồ sơ, heartbeat
│   │       ├── friends.js        # Tìm kiếm, gửi/chấp nhận/từ chối lời mời, chặn/bỏ chặn
│   │       ├── messages.js       # Gửi/tải/thu hồi/xóa tin nhắn, trạng thái đã đọc
│   │       └── upload.js         # Upload & phân phát media qua Private Amazon S3 (<= 25 MB)
│   ├── migrations/
│   │   └── 001_initial.sql       # Schema PostgreSQL chuẩn
│   ├── scripts/
│   │   ├── migrate.js            # Chạy migration có theo dõi schema_migrations
│   │   └── staging-e2e.mjs       # Kiểm thử luồng API & Realtime E2E
│   ├── deploy/                   # Script khởi tạo EC2 staging với Secrets Manager
│   ├── Dockerfile                # Container image production cho backend
│   ├── .dockerignore
│   ├── .env.example
│   └── package.json
└── README.md
```

---

## Tính năng chính

- **Xác thực & Hồ sơ:** Đăng nhập/đăng ký Email + mật khẩu (BCrypt + JWT 30 ngày), Google OAuth, chống bot (honeypot + thử thách toán), chỉnh sửa avatar/bio/ngày sinh/giới tính và đổi mật khẩu.
- **Nhắn tin 1-1 Realtime:** Bố cục 3 vùng gọn gàng, trả lời, chuyển tiếp, thu hồi 2 phía, xóa phía tôi, ghi âm thoại, gửi ảnh/tệp đính kèm, tìm kiếm trong đoạn chat, emoji Apple và tùy chỉnh nền hội thoại.
- **Bạn bè & Quyền riêng tư:** Tìm kiếm người dùng, tạo/quét mã QR kết bạn, tab **Lời mời** tự động ẩn hiện realtime không cần F5, chặn 2 chiều an toàn (tự hủy kết bạn) và quản lý **Đã chặn / Đoạn chat đã ẩn** trong Cài đặt.
- **Trạng thái trực tuyến:** Heartbeat 25s, tự ngoại tuyến sau 70s, grace period 15s khi ngắt socket và tự đồng bộ lại khi kết nối lại.

---

## Bảo mật & Chống chịu lỗi

- **Ranh giới Edge Proxy:** Cloudflare Worker ẩn hoàn toàn origin nội bộ và gắn secret `X-CloudChat-Origin-Auth` trước khi chuyển tiếp yêu cầu.
- **HTTP Security Headers:** Cấu hình tại [frontend/public/_headers](frontend/public/_headers) (`X-Frame-Options`, `Content-Security-Policy`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy`) và middleware tại [backend/src/server.js](backend/src/server.js).
- **An toàn tệp & Lưu trữ S3:** Chặn phần mở rộng thực thi (`.html`, `.svg`, `.js`, `.php`, `.exe`, ...), giới hạn `25 MB`, dùng IAM Instance Profile truy cập bucket S3 riêng tư.
- **Sẵn sàng cao (HA):** Tách `/live` (cho ALB/ASG) khỏi `/ready` (kiểm tra PostgreSQL), giới hạn pool kết nối mỗi node (`DB_POOL_MAX`) và hỗ trợ xác thực TLS CA (`PG_CA_CERT_PATH`).

---

## Cài đặt & Chạy cục bộ

### Backend
```bash
cd backend
npm install
cp .env.example .env
# Điền DATABASE_URL, JWT_SECRET (>= 32 ký tự), CORS_ORIGIN, GOOGLE_CLIENT_ID, PUBLIC_BASE_URL, S3_UPLOAD_BUCKET
npm run migrate
npm run dev
```
Máy chủ mặc định chạy tại `http://localhost:5000` (`/live`, `/ready`, `/health`).

### Frontend
```bash
cd frontend
npm install
# Tạo frontend/.env với VITE_API_URL=http://localhost:5000 và VITE_GOOGLE_CLIENT_ID
npm run dev
```

Kiểm tra lint, unit test và build production:
```bash
cd frontend
npm run lint
node --test tests/messageHistory.test.js
npm run build
```

---

## Triển khai & Container Package

- **Container Package (GitHub Packages / GHCR):** Workflow `.github/workflows/ci-publish.yml` tự động chạy lint, build, test và xuất bản image `ghcr.io/duykhang020806/cloudchat-backend:latest` mỗi khi push lên `main`:
  ```bash
  docker pull ghcr.io/duykhang020806/cloudchat-backend:latest
  docker run -p 5000:5000 --env-file backend/.env ghcr.io/duykhang020806/cloudchat-backend:latest
  ```
- **Frontend (Cloudflare Workers):** Chạy `npm run deploy` trong `frontend/` (`vite build && wrangler deploy`) với secret `ORIGIN_AUTH_TOKEN` đã cấu hình trên Worker.
- **Backend (AWS EC2 + RDS):** Script trong `backend/deploy/` tự động lấy cấu hình từ AWS Secrets Manager (`cloudchat/app/database`, `cloudchat/app/config`).
