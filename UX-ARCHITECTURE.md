# CloudChat — Kiến trúc UX & Tái cấu trúc Tương tác (`UX-ARCHITECTURE.md`)

Tài liệu này định nghĩa kế hoạch tái cấu trúc toàn diện kiến trúc trải nghiệm người dùng (UX Architecture), hệ thống điều hướng, tổ chức tính năng và phân tách module frontend cho **CloudChat**, tuân thủ tuyệt đối các ràng buộc sản phẩm trong [PRODUCT.md](PRODUCT.md) và hệ thống thị giác trong [DESIGN.md](DESIGN.md).

> **Nguyên tắc nền tảng:** Mọi tính năng đề xuất đều được xác minh trực tiếp trên các endpoint hiện có của `backend/src/routes/*.js` và schema `backend/migrations/001_initial.sql`. Không phát minh API chưa tồn tại, không tạo dữ liệu giả, và không sửa ứng dụng chính cho đến khi bản thiết kế này được phê duyệt.

---

## 1. Kiến trúc tương tác hiện tại (Current Interaction Architecture)

### 1.1 Thực trạng bố cục & điều hướng
Hiện tại toàn bộ ứng dụng nằm trong một tệp đơn khối [frontend/src/App.jsx](frontend/src/App.jsx) (~9.390 dòng) kết hợp giữa thanh rail 3 vùng và kiến trúc **modal-driven** kế thừa từ phiên bản cũ:
- **Hamburger Dropdown Menu (`showMenu`):** Đóng vai trò trung tâm điều hướng ẩn cho Hồ sơ cá nhân, Đổi mật khẩu, Danh bạ, Thêm bạn, Cài đặt và Đăng xuất.
- **Lạm dụng Popup / Modal cho tác vụ thường ngày:** Có tới **7 modal toàn màn hình / hộp thoại chính** cho các chức năng cốt lõi:
  1. `showSettingsModal` (Cài đặt giao diện, Đã chặn, Đã ẩn)
  2. `showProfileModal` (Chỉnh sửa hồ sơ cá nhân) — *gây lỗi modal lồng modal khi mở `cropImageSource` (Cắt ảnh đại diện) bên trên*
  3. `showSecurityModal` (Đổi mật khẩu)
  4. `showContactsModal` (Danh bạ bạn bè — trùng lặp với tab Bạn bè ở sidebar)
  5. `showFriendRequestsModal` (Lời mời kết bạn — trùng lặp với tab Lời mời ở sidebar)
  6. `showAddFriendModal` (Tìm kiếm & kết bạn mới)
  7. `editingNickname` (Đổi biệt danh bạn bè)
- **Conversation Info Panel (`showChatInfo`):** Đang dùng chuỗi card + accordion lặp lại (`accordionOpen`) cho Ảnh/Video, Tệp tin, Liên kết, Hình nền và các hành động nguy hiểm, khiến người dùng phải đóng mở nhiều mục để xem tài nguyên chia sẻ.
- **Mất ngữ cảnh & phân mảnh:** Các luồng Quản lý bạn bè, QR kết bạn (`qrcode` / `jsqr` có sẵn trong `package.json` nhưng luồng quét/hiển thị chưa gom về một không gian thống nhất), Hồ sơ và Cài đặt bị phân tán giữa Rail, Dropdown, Tab phụ và Modal.

### 1.2 Điểm nghẽn kỹ thuật & trải nghiệm
- `App.jsx` ôm toàn bộ state (> 80 `useState`), xử lý socket, cache, auth, chat, settings, friend và modals → khó bảo trì, khó kiểm thử từng tính năng.
- Chưa có khái niệm **đích đến ứng dụng (App Destinations)** nhất quán giữa Desktop (`>= 1025px`), Tablet (`768px–1024px`) và Mobile (`<= 767px`).
- Tùy chọn ngôn ngữ (`VI`/`EN`) hiện mới áp dụng chủ yếu ở màn hình Auth, chưa đồng bộ vào một không gian Cài đặt thống nhất.

---

## 2. Cấu trúc điều hướng đề xuất (Proposed Navigation Structure)

### 2.1 Bốn đích đến chính (Primary Destinations)
Thay thế hoàn toàn Hamburger Dropdown + Modal điều hướng bằng **4 đích đến cấp cao nhất** hiển thị cố định trên **Primary Navigation Rail** (Desktop/Tablet `72px`) và **Bottom Navigation Bar** (Mobile `56px` + safe-area):

| Đích đến (`destination`) | Nhãn (VI / EN) | Biểu tượng (Lucide) | Vai trò |
| :--- | :--- | :--- | :--- |
| `messages` | Tin nhắn / Messages | `MessageSquare` | Không gian trò chuyện 1-1 chính + Conversation Inspector |
| `friends` | Bạn bè / Friends | `Users` (+ badge đỏ khi có lời mời đến) | Friend Center toàn diện (Danh sách, Lời mời đến/đi, Thêm bạn, QR, Tìm kiếm) |
| `profile` | Hồ sơ / Profile | Avatar người dùng | Không gian Hồ sơ cá nhân & Thẻ QR cá nhân (không còn popup) |
| `settings` | Cài đặt / Settings | `Settings` | Settings Hub dạng Master-Detail đầy đủ 8 phân mục |

> **Điều hướng phụ trợ trên Rail (Desktop/Tablet):** Nút chuyển nhanh **Sáng / Tối** giữ ở đáy rail cạnh **Cài đặt** để người dùng đổi theme tức thì chỉ bằng 1 chạm mà không phải rời đoạn chat.

### 2.2 Bảo toàn trạng thái hội thoại khi chuyển đích đến (State Preservation)
Chuyển giữa `messages`, `friends`, `profile`, `settings` **tuyệt đối không làm mất**:
- Hội thoại đang mở (`activeChat`) và danh sách tin nhắn đã nạp (`messages` + `chatMediaDb` RAM cache).
- Bản nháp tin nhắn chưa gửi theo từng cuộc trò chuyện (`draftsByChatId: Map<chatId, string>`), trạng thái đang trả lời (`replyingByChatId`) và tệp chờ gửi (`pendingAttachmentByChatId`).
- Vị trí cuộn chính xác (`scrollTopByChatId: Map<chatId, number>`) nhờ giữ nguyên container workspace `messages` (ẩn bằng thuộc tính CSS `hidden` / `display: none` hoặc lưu `scrollTop` trước khi rời và khôi phục trong `useLayoutEffect` khi quay lại).
- Kết nối Socket.IO và trạng thái realtime (`new_message`, `incoming_friend_request`, `user_status_changed`) luôn sống ở cấp `AppShell` cao nhất.

---

## 3. Kiểm kê đầy đủ tính năng & Xác minh Backend (Complete Feature Inventory)

Mọi tính năng đều đã đối chiếu trực tiếp với `backend/src/routes/{auth,friends,messages,upload}.js` và `backend/src/socket.js`:

| Nhóm | Tính năng | Endpoint / Cơ chế Backend đã xác minh | Ghi chú phạm vi thực tế |
| :--- | :--- | :--- | :--- |
| **Auth** | Đăng nhập / Đăng ký Email + Google OAuth + chống bot | `POST /api/auth/login`, `/register`, `/google` | Giữ nguyên màn hình Auth gọn hiện tại + honeypot + math challenge |
| **Messages** | Nhắn tin 1-1 realtime, reply, forward, thu hồi 2 phía, xóa phía tôi, đã đọc | `GET/POST /api/messages`, `DELETE /api/messages/:id`, `PUT /api/messages/read`, Socket `new_message` / `message_revoked` | Xóa phía tôi & xóa lịch sử cục bộ lưu theo `localStorage` + `DELETE` tin của mình |
| **Messages** | Ghi âm thoại, gửi ảnh/video/tệp (≤ 25 MB), cache ảnh, tìm trong chat, nền chat, biệt danh | `POST /api/upload`, `GET /uploads/:key` (Private S3), `chatMediaDb.js` (IndexedDB) | Biệt danh & hình nền chat lưu cục bộ theo tài khoản |
| **Friends** | Danh sách bạn bè, tìm kiếm người dùng | `GET /api/friends`, `GET /api/auth/search?q=` | Tìm theo `username` / `display_name` |
| **Friends** | Lời mời đã nhận & đã gửi, gửi/chấp nhận/từ chối/thu hồi lời mời | `GET /api/friends/requests`, `/sent-requests`, `POST /api/friends/request`, `PUT /accept/:id`, `PUT/DELETE /reject/:id` | Cập nhật realtime qua `incoming_friend_request` & `friendship_updated` |
| **Friends** | Kết bạn bằng mã QR (tạo thẻ QR + quét camera / tải ảnh QR) | Thư viện sẵn có `qrcode` + `jsqr` → phân giải username qua `GET /api/auth/search?q=` → `POST /api/friends/request` | Không cần API backend mới; không bịa đặt QR token hết hạn phía server |
| **Profile** | Xem & sửa tên hiển thị, bio, giới tính, ngày sinh, ảnh đại diện (cắt ảnh + tải lên) | `GET /api/auth/me`, `PUT /api/auth/profile`, `POST /api/upload` | Form chỉnh sửa đặt trực tiếp trên trang Hồ sơ / Cài đặt → Tài khoản |
| **Settings — Account** | Thông tin tài khoản, email, `@username`, phương thức đăng nhập (Email/Google), sửa hồ sơ | `GET /api/auth/me`, `PUT /api/auth/profile` | Đồng bộ trực tiếp với không gian Hồ sơ |
| **Settings — Appearance** | Chế độ Sáng / Tối / Hệ thống, hình nền chat mặc định | Lưu `localStorage` + biến CSS `--cc-*` | Áp dụng tức thì toàn ứng dụng |
| **Settings — Security** | Đổi mật khẩu (tối thiểu 6 ký tự) | `PUT /api/auth/profile` (`{ password }`) | Form trực tiếp trong mục Bảo mật; hiển thị lưu ý với tài khoản Google OAuth |
| **Settings — Privacy** | Chính sách nhắn tin chỉ dành cho bạn bè & quy tắc chặn 2 chiều hủy kết bạn | Thực thi tại `backend/src/routes/messages.js` & `friends.js` | **Không thêm toggle giả** (backend chưa có cột ẩn `last_seen` / tắt read receipts); cung cấp lối dẫn nhanh tới Đã chặn & Đã ẩn |
| **Settings — Blocked** | Danh sách người dùng đã chặn & Bỏ chặn | `GET /api/friends/blocks`, `POST /api/friends/block`, `POST /api/friends/unblock` | Nhắc rõ quy tắc: bỏ chặn không tự kết bạn lại |
| **Settings — Hidden** | Danh sách đoạn chat đang ẩn, Mở lại đoạn chat hoặc Bỏ ẩn | Quản lý qua `hiddenChats` (`localStorage`) + danh sách `friends` | Tách thành mục riêng độc lập trong Settings Hub |
| **Settings — Language** | Chuyển đổi ngôn ngữ Tiếng Việt (`vi`) / English (`en`) | Lưu `localStorage` (`cloudchat_lang`) + từ điển i18n thống nhất | Mở rộng phủ toàn bộ ứng dụng, không chỉ màn hình Auth |
| **Settings — Session** | Trạng thái phiên hiện tại (tài khoản, loại đăng nhập, kết nối WebSocket, đăng xuất) | `POST /api/auth/logout`, `GET /api/auth/me`, trạng thái `socket.connected` | Backend dùng **JWT stateless 30 ngày** (không có bảng `sessions` đa thiết bị) → chỉ hiển thị phiên hiện tại & Đăng xuất, **không tạo danh sách thiết bị giả** |

---

## 4. Bảng ánh xạ tương tác Cũ → Mới & Chính sách Modal

### 4.1 Old-to-New Interaction Mapping

| Tương tác cũ (Legacy) | Kiến trúc mới (Refactored UX) |
| :--- | :--- |
| Hamburger Menu (`showMenu`) mở danh sách chức năng | **Primary Navigation Rail** (Desktop/Tablet) & **Bottom Tab Bar** (Mobile) với 4 đích: Tin nhắn, Bạn bè, Hồ sơ, Cài đặt |
| `showSettingsModal` (Modal Cài đặt 1 cột) | **Settings Hub Workspace** (Master-Detail 2 cột trên Desktop; danh sách → trang chi tiết có nút Quay lại trên Mobile) |
| `showProfileModal` + modal lồng `cropImageSource` | **Personal Profile Workspace** (và mục Settings → Tài khoản) với form inline; chỉ mở modal cắt ảnh khi người dùng chọn tệp ảnh mới (không lồng 2 modal) |
| `showSecurityModal` (Popup đổi mật khẩu) | **Settings Hub → Bảo mật** với form đổi mật khẩu tích hợp trực tiếp, phản hồi trạng thái lỗi/thành công ngay tại form |
| `showContactsModal` + `showFriendRequestsModal` + `showAddFriendModal` + `showMyQrModal` (4 modal rời rạc) | **Friend Center Workspace** thống nhất 1 đích đến gồm 4 phân khu rõ ràng: `Bạn bè`, `Lời mời` (Đã nhận / Đã gửi), `Thêm bạn` (Tìm kiếm trực tiếp), và `Mã QR` (Thẻ QR của tôi + Quét QR) |
| `tg-chat-info-panel` với chuỗi accordion lặp lại | **Conversation Inspector** cấu trúc phẳng: Đầu mục hồ sơ + thao tác nhanh (Tìm kiếm, Biệt danh inline, Hình nền inline) + **3 Tab tài nguyên** (`Ảnh & Video` dạng lưới gallery, `Tệp tin` dạng danh sách có kích thước/tải xuống, `Liên kết` dạng danh sách domain) + vùng hành động quản trị (Ẩn, Xóa lịch sử, Chặn) |
| `editingNickname` modal riêng | **Chỉnh sửa biệt danh inline** ngay dưới tên liên hệ trong Conversation Inspector (Enter để lưu, Esc để hủy) |
| Chặn / Xóa lịch sử | Giữ **Confirmation Dialog ngắn gọn** (xác nhận hành động phá hủy/quan trọng, giải thích rõ hậu quả hủy kết bạn khi chặn) |

### 4.2 Chính sách Modal (Strict Modal Policy)
- **KHÔNG BAO GIỜ** dùng modal cho điều hướng chính, Cài đặt, Hồ sơ, Đổi mật khẩu, Danh bạ, Lời mời kết bạn hay Thêm bạn.
- **KHÔNG BAO GIỜ** mở modal lồng bên trong một modal khác (Zero Nested Modals).
- **CHỈ DÙNG MODAL** cho 4 nhóm tác vụ ngắn, mang tính xác nhận hoặc ngữ cảnh tức thời:
  1. Xác nhận hành động phá hủy / bảo mật quan trọng: **Chặn người dùng**, **Xóa lịch sử trò chuyện**, **Đăng xuất**.
  2. **Xem phóng to ảnh/video (Media Lightbox)** khi bấm vào ảnh trong luồng chat hoặc Conversation Inspector.
  3. **Chuyển tiếp tin nhắn (Forward Picker)** từ menu ngữ cảnh của một bong bóng tin nhắn.
  4. **Cắt ảnh đại diện (Avatar Cropper)** trực tiếp từ nút đổi ảnh trên trang Hồ sơ (cấp 1, không lồng trong modal).

---

## 5. Phân cấp trang & Cấu trúc Component (Page & Component Hierarchy)

Tách `frontend/src/App.jsx` (~9.390 dòng) thành cấu trúc module rõ ràng, dễ kiểm thử, không thay đổi `api.js`, `chatClient.js`, `messageHistory.js`, `chatMediaDb.js`:

```text
frontend/src/
├── App.jsx                              # Root bootstrap, Auth gate, Realtime & Shell provider
├── i18n/
│   └── translations.js                  # Từ điển VI/EN hợp nhất cho Auth, Messages, Friends, Profile, Settings
├── state/
│   └── useRealtimeMessenger.js          # Hook quản lý Socket.IO, friends, requests, blocks, drafts, scroll positions
├── layout/
│   ├── AppShell.jsx                     # Khung ứng dụng chính: PrimaryRail (Desktop/Tablet) + MobileBottomNav + DestinationOutlet
│   ├── PrimaryRail.jsx                  # Thanh điều hướng trái 72px (Messages, Friends, Profile, Settings, Theme)
│   └── MobileBottomNav.jsx              # Thanh điều hướng đáy 56px cho Mobile (ẩn khi đang mở sâu 1 thread chat)
├── features/
│   ├── auth/
│   │   └── AuthScreen.jsx               # Đăng nhập / Đăng ký / Google OAuth / Anti-bot
│   ├── messages/
│   │   ├── MessagesWorkspace.jsx        # Master-Detail: ConversationList + ChatStage + ConversationInspector
│   │   ├── ConversationList.jsx         # Tìm kiếm, bộ lọc (Tất cả / Chưa đọc / Đã ghim), danh sách hội thoại
│   │   ├── ChatStage.jsx                # Header chat, luồng tin nhắn, tìm trong chat, Composer & Voice Recorder
│   │   └── ConversationInspector.jsx    # Hồ sơ đối phương, sửa biệt danh inline, chọn nền inline, Tab Ảnh/Tệp/Liên kết, hành động an toàn
│   ├── friends/
│   │   ├── FriendCenterWorkspace.jsx    # Master-Detail / Tabbed workspace: Bạn bè, Lời mời (Nhận/Gửi), Thêm bạn, Mã QR
│   │   ├── FriendListSection.jsx        # Danh sách bạn bè có lọc tìm kiếm, trạng thái online, nút Nhắn tin / Chặn
│   │   ├── FriendRequestsSection.jsx    # Phân tách Đã nhận / Đã gửi, Đồng ý / Từ chối / Thu hồi tức thì
│   │   ├── AddFriendSection.jsx         # Tìm kiếm thời gian thực qua /api/auth/search + trạng thái quan hệ rõ ràng
│   │   └── QrConnectSection.jsx         # Thẻ QR cá nhân (qrcode + tải PNG) & Quét QR (camera/ảnh qua jsqr)
│   ├── profile/
│   │   └── ProfileWorkspace.jsx         # Xem trước hồ sơ, chỉnh sửa thông tin inline, đổi/cắt ảnh đại diện, xem thẻ QR
│   └── settings/
│       ├── SettingsHubWorkspace.jsx     # Master-Detail trên Desktop, Stacked Page Navigation trên Mobile
│       ├── AccountSettingsSection.jsx   # Thông tin tài khoản + chỉnh sửa hồ sơ nhanh
│       ├── AppearanceSettingsSection.jsx# Sáng / Tối / Hệ thống + màu nền chat mặc định
│       ├── SecuritySettingsSection.jsx  # Form đổi mật khẩu inline + trạng thái OAuth
│       ├── PrivacySettingsSection.jsx   # Giải thích chính sách chỉ bạn bè & liên kết tới Đã chặn / Đã ẩn
│       ├── BlockedUsersSection.jsx      # Quản lý danh sách chặn + Bỏ chặn
│       ├── HiddenChatsSection.jsx       # Quản lý đoạn chat đã ẩn + Mở / Bỏ ẩn
│       ├── LanguageSettingsSection.jsx  # Chuyển VI / EN đồng bộ toàn app
│       └── SessionSettingsSection.jsx   # Thông tin phiên JWT hiện tại, trạng thái Socket.IO & Đăng xuất
└── components/
    ├── ConfirmDialog.jsx                # Hộp thoại xác nhận dùng chung (Block, Clear History, Logout)
    ├── AvatarCropModal.jsx              # Cắt ảnh đại diện (tách từ App.jsx)
    ├── MediaLightbox.jsx                # Xem phóng to ảnh/video (tách từ App.jsx)
    ├── ForwardMessageDialog.jsx         # Chuyển tiếp tin nhắn
    ├── StateFeedback.jsx                # EmptyState, ErrorBanner, InlineSkeleton, Toast
    └── ui/                              # Button, TextField, SegmentedTabs, ToggleSwitch chuẩn hóa a11y & focus ring
```

---

## 6. Luồng người dùng Desktop & Mobile + Quy chuẩn Tương tác

### 6.1 Desktop (`>= 1025px`) & Tablet (`768px – 1024px`)
- **Tin nhắn:** Rail (`72px`) + Danh sách hội thoại (`336px`) + Khung chat (`1fr`) + Conversation Inspector (`320px`, có thể bật/tắt; trên Tablet mở dạng drawer phủ kèm scrim).
- **Friend Center:** Rail (`72px`) + Cột mục lục Friend Center (`260px`: Bạn bè, Lời mời đến, Lời mời đã gửi, Thêm bạn, Mã QR) + Khu vực nội dung chính (`1fr`, độ rộng tối đa đọc thoải mái `840px`).
- **Hồ sơ cá nhân:** Rail (`72px`) + Bố cục 2 cột (Cột xem trước hồ sơ & thẻ QR `320px` + Cột biểu mẫu chỉnh sửa chi tiết `1fr`).
- **Settings Hub:** Rail (`72px`) + Cột danh mục Cài đặt (`260px` gồm 8 mục) + Cột chi tiết nội dung (`1fr`, max-width `720px`) có thanh lưu thay đổi rõ ràng khi form bẩn (`dirty`).
- **Điều hướng bàn phím:**
  - `Alt + 1 / 2 / 3 / 4`: Chuyển nhanh Tin nhắn / Bạn bè / Hồ sơ / Cài đặt.
  - `Ctrl/Cmd + K`: Focus nhanh ô tìm kiếm ở ngữ cảnh hiện tại.
  - `Esc`: Đóng Inspector / Search bar / Confirmation Dialog, trả focus về nút kích hoạt trước đó.
  - `Tab` / `ArrowUp` / `ArrowDown` hỗ trợ đầy đủ trên danh sách cài đặt, tab tài nguyên và danh sách hội thoại với focus ring rõ nét (`--cc-accent-text`).

### 6.2 Mobile (`<= 767px`)
- **Cấp gốc (Root Tabs):** Hiển thị **Bottom Navigation Bar** (`56px`) với 4 đích: Tin nhắn, Bạn bè (có chấm/số badge), Hồ sơ, Cài đặt.
- **Điều hướng xếp chồng (Stacked Page Navigation):**
  - Ở **Tin nhắn**: Danh sách hội thoại (100%) → bấm vào 1 đoạn chat trượt vào Khung chat toàn màn hình (ẩn Bottom Nav để tối ưu chiều cao bàn phím) → bấm tiêu đề/icon thông tin trượt vào **Conversation Inspector** toàn màn hình có nút `← Quay lại`.
  - Ở **Settings Hub**: Trang danh sách 8 mục Cài đặt → bấm 1 mục trượt vào trang chi tiết mục đó với thanh tiêu đề `← Cài đặt / [Tên mục]`.
  - Ở **Friend Center**: Thanh phân đoạn ngang (`Bạn bè`, `Lời mời`, `Thêm bạn`, `Mã QR`) nằm cố định dưới header, cuộn mượt 1 cột, vùng chạm tối thiểu `44×44px`.

### 6.3 Chuẩn hóa các trạng thái tương tác
- **Loading states:** Skeleton nhẹ theo đúng cấu trúc dòng (danh sách bạn bè, danh sách chặn, tin nhắn) thay vì khóa toàn màn hình.
- **Empty states:** Nội dung chân thực, hướng dẫn hành động tiếp theo cụ thể (VD: *"Chưa có lời mời kết bạn nào"* + nút dẫn sang *Thêm bạn*; *"Chưa có ảnh hoặc video nào được chia sẻ"*).
- **Error states:** Banner lỗi nội tuyến rõ nguyên nhân kèm nút **Thử lại** (`Retry`), không dùng `alert()` trình duyệt.
- **Feedback:** Toast nổi gọn ở góc dưới cho thao tác nhanh (đã sao chép, đã gửi lời mời, đã lưu hồ sơ, đã bỏ chặn) + trạng thái nút `Đang lưu...` có khóa double-submit.

---

## 7. Kế hoạch chuyển đổi (Migration Plan)

Thực hiện an toàn theo 5 giai đoạn sau khi bạn duyệt kiến trúc và prototype:

1. **Giai đoạn 1 — Khung điều hướng & State Preservation:** Tạo `AppShell`, `PrimaryRail`, `MobileBottomNav`, `translations.js` và hook giữ `draftsByChatId` + `scrollTopByChatId`. Chuyển `Messages` chạy bên trong `AppShell`, giữ nguyên 100% logic WebSocket & `messageHistory.js`.
2. **Giai đoạn 2 — Tách Conversation Inspector:** Thay chuỗi accordion cũ trong `tg-chat-info-panel` bằng `ConversationInspector.jsx` dạng tab (`Ảnh & Video`, `Tệp tin`, `Liên kết`), sửa biệt danh & nền chat inline.
3. **Giai đoạn 3 — Xây dựng Friend Center:** Thay thế 4 modal (`Contacts`, `FriendRequests`, `AddFriend`, `MyQr`) bằng `FriendCenterWorkspace.jsx` kết nối trực tiếp tới `/api/friends/*`, `/api/auth/search`, `qrcode` và `jsqr`.
4. **Giai đoạn 4 — Xây dựng Profile Workspace & Settings Hub:** Thay `showProfileModal`, `showSecurityModal`, `showSettingsModal` và `showMenu` bằng `ProfileWorkspace.jsx` và `SettingsHubWorkspace.jsx` (Master-Detail Desktop / Stacked Mobile).
5. **Giai đoạn 5 — Dọn mã thừa & Kiểm thử toàn diện:** Gỡ bỏ toàn bộ state/CSS modal cũ trong `App.jsx` và `App.css`, chạy `oxlint`, `node --test`, `vite build`, `impeccable detect`, và kiểm tra chéo Desktop/Mobile, Sáng/Tối, VI/EN trước khi xin phê duyệt deploy.
