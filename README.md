# Mình đi đâu trước? 🎄

Web nhỏ để bé xem từng địa điểm (có ảnh), lướt qua lại, chọn thứ hạng 1 → hết, rồi bấm **Lưu hết** để ghi thẳng vào Google Sheet. Thiết kế cho iPhone 11 Pro Max (414 × 896), dùng tốt trên các điện thoại khác.

```
hen-ho-ha-noi/
├── index.html           giao diện
├── styles.css           màu sắc, bố cục
├── app.js               logic: tải danh sách, chọn hạng, lưu
├── config.js            ⬅ CHỈ CẦN SỬA FILE NÀY (dán link Apps Script)
├── demo-data.js         dữ liệu mẫu cho chế độ xem thử
├── images/              ảnh các địa điểm (lấy từ file Word)
├── icons/               icon khi "Thêm vào MH chính" trên iPhone
├── manifest.webmanifest
└── apps-script/Code.gs  code dán vào Google Sheet
```

Có 4 việc phải làm, mất khoảng 10 phút.

---

## Bước 1: Đưa file Sheet lên Google Drive

1. Vào [drive.google.com](https://drive.google.com) → **Mới** → **Tải tệp lên** → chọn `Hen-ho-Ha-Noi.xlsx`.
2. Mở file vừa tải lên → menu **Tệp** → **Lưu dưới dạng Google Trang tính**.
   *(Bắt buộc: Apps Script chỉ chạy trên Google Trang tính thật, không chạy trên file .xlsx.)*
3. Mở bản Google Trang tính mới tạo. Kiểm tra có 3 tab: `DiaDiem`, `LichSu`, `HuongDan`.

## Bước 2: Gắn Apps Script để web đọc và ghi được Sheet

1. Trong Google Sheet: **Tiện ích mở rộng** → **Apps Script**.
2. Xóa hết code mặc định, dán toàn bộ nội dung file `apps-script/Code.gs`, bấm 💾 **Lưu**.
3. Bấm **Triển khai** → **Tùy chọn triển khai mới**.
   - Bấm biểu tượng ⚙️ cạnh "Chọn loại" → chọn **Ứng dụng web**.
   - **Thực thi với tư cách:** *Tôi*
   - **Người có quyền truy cập:** *Bất kỳ ai* (Anyone) ⬅ quan trọng
   - Bấm **Triển khai**.
4. Google hỏi cấp quyền: **Cấp quyền truy cập** → chọn tài khoản của bạn → nếu hiện "Google chưa xác minh ứng dụng này" thì bấm **Nâng cao** → **Đi tới … (không an toàn)** → **Cho phép**. (Đây là script của chính bạn nên cứ yên tâm.)
5. Copy **URL ứng dụng web**, dạng:
   `https://script.google.com/macros/s/AKfycb.................../exec`
6. Thử dán link đó vào trình duyệt. Thấy chữ `{"ok":true,"places":[...` là thành công.

## Bước 3: Dán link vào `config.js`

Mở `config.js`, dán link vào giữa hai dấu nháy:

```js
API_URL: 'https://script.google.com/macros/s/AKfycb.................../exec',
```

Trong file này bạn cũng sửa được tiêu đề, lời mở đầu và lời cảm ơn ("Cảm ơn bé iu đã chọn nha").

> Để trống `API_URL` thì web chạy **chế độ xem thử** bằng dữ liệu mẫu và không lưu vào Sheet. Mở thẳng `index.html` trên máy tính là xem được ngay; trên màn hình rộng web hiện trong khung iPhone.

## Bước 4: Đưa lên GitHub và lấy link

### Cách A: dùng trang web GitHub (không cần cài gì)

1. Đăng nhập [github.com](https://github.com) → nút **+** góc trên → **New repository**.
   - Repository name: `hen-ho-ha-noi`
   - Chọn **Public** (GitHub Pages miễn phí yêu cầu Public)
   - Bấm **Create repository**.
2. Ở trang repo mới, bấm link **uploading an existing file**.
3. Mở thư mục `hen-ho-ha-noi` trên máy, **chọn tất cả file và thư mục bên trong** (index.html, styles.css, app.js, config.js, demo-data.js, manifest.webmanifest, các thư mục images, icons, apps-script) rồi kéo thả vào trang GitHub. Kéo nội dung bên trong, đừng kéo cả thư mục ngoài cùng.
4. Bấm **Commit changes**.
5. Vào **Settings** → **Pages** (menu trái).
   - **Source:** Deploy from a branch
   - **Branch:** `main` và `/ (root)` → **Save**.
6. Đợi 1–2 phút, tải lại trang Settings → Pages sẽ thấy link:
   **`https://<tên-github-của-bạn>.github.io/hen-ho-ha-noi/`**

### Cách B: dùng git trên máy

```bash
cd hen-ho-ha-noi
git init
git add .
git commit -m "Web chọn địa điểm"
git branch -M main
git remote add origin https://github.com/<tên-github-của-bạn>/hen-ho-ha-noi.git
git push -u origin main
```

Sau đó bật GitHub Pages như bước 5–6 ở trên.

## Gửi cho bé

Gửi link `https://<tên-github>.github.io/hen-ho-ha-noi/` qua Messenger/Zalo.
Mẹo trên iPhone: mở link bằng **Safari** → nút **Chia sẻ** → **Thêm vào MH chính**. Web sẽ mở toàn màn hình như một app.

---

## Sửa nội dung sau này

| Muốn… | Làm gì |
|---|---|
| Thêm/sửa/xóa địa điểm, mô tả | Sửa trực tiếp trong tab `DiaDiem` của Google Sheet, rồi tải lại web. Không cần đụng GitHub. |
| Đổi ảnh | Dán link ảnh `https://…` vào cột **Hình ảnh**, hoặc link Google Drive (chia sẻ "Bất kỳ ai có đường liên kết"), hoặc tải ảnh lên thư mục `images/` trên GitHub rồi ghi `images/ten-anh.jpg`. |
| Nhiều ảnh cho một chỗ | Mỗi link một dòng trong ô (Alt+Enter) hoặc ngăn cách bằng `|`. Trên web chạm vào ảnh để chuyển ảnh. |
| Đổi nhạc nền | Thay file `music.mp3` (giữ nguyên tên), hoặc sửa `MUSIC_URL` trong `config.js`. Để `MUSIC_URL: ''` thì tắt hẳn nhạc. Điện thoại không cho tự phát nhạc trước khi chạm vào trang, nên nhạc bắt đầu khi bé bấm "Bắt đầu xem". |
| Xem bé đã chọn gì | Cột **Thứ hạng** trong tab `DiaDiem`; mỗi lần lưu có thêm một dòng ở tab `LichSu`. |
| Cho bé chọn lại từ đầu | Xóa trắng cột **Thứ hạng** trong Sheet. |
| Sửa code `Code.gs` | Sau khi sửa: **Triển khai** → **Quản lý các lần triển khai** → ✏️ → Phiên bản: **Phiên bản mới** → **Triển khai**. Link `/exec` giữ nguyên. |

## Web hoạt động thế nào

- Mỗi địa điểm là một trang: lướt ngang hoặc bấm ‹ › để chuyển, chạm thanh vạch trên cùng để nhảy nhanh.
- Nút **Chọn thứ hạng** mở bảng số 1 → hết. Số nào đã có chỗ khác giữ thì hiện ảnh nhỏ của chỗ đó; bấm vào thì hai chỗ đổi hạng cho nhau.
- Xếp xong một chỗ, web tự chuyển sang chỗ tiếp theo.
- Lựa chọn được giữ tạm trên điện thoại, lỡ tắt web giữa chừng mở lại vẫn còn.
- **Lưu hết**: nếu còn chỗ chưa xếp, web liệt kê ra để quay lại xếp hoặc **Bỏ qua và lưu**.
- Lưu xong hiện thứ tự sẽ đi kèm lời "Cảm ơn bé iu đã chọn nha". Những chỗ chưa xếp nằm ở mục "Để dành lần sau".

## Lỗi thường gặp

- **"Chưa tải được danh sách"**: link trong `config.js` phải kết thúc bằng `/exec` (không phải `/dev`), và lúc triển khai phải chọn quyền truy cập **Bất kỳ ai**.
- **Ảnh không hiện**: GitHub phân biệt chữ hoa/thường trong tên file; link Drive phải được chia sẻ công khai.
- **Bấm Lưu báo lỗi**: không đổi tên tab `DiaDiem` và tên cột `Thứ hạng`. Xem chi tiết lỗi trong Apps Script → **Lần thực thi**.
- **Sửa xong trên GitHub mà web chưa đổi**: đợi 1–2 phút rồi tải lại trang.

> Lưu ý: repo Public nên ai xem code cũng thấy link `/exec`. Người lạ có link đó thì có thể sửa cột thứ hạng, nhưng tab `LichSu` luôn ghi lại các lần lưu nên không sợ mất dữ liệu.
