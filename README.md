# IUH DRL Bot 24/7 (GitHub Actions → Discord)

Bot tự động kiểm tra hoạt động điểm rèn luyện mới trên `doantn.iuh.edu.vn/doanvien.html` mỗi **5 phút/lần**, chạy **24/7 miễn phí trên GitHub Actions** (kể cả khi bạn tắt máy tính).

---

## Bước 1: Tạo kho (Repository) Private trên GitHub
1. Vào [github.com/new](https://github.com/new) (đăng nhập tài khoản GitHub của bạn).
2. Đặt tên Repository (ví dụ: `iuh-drl-bot`).
3. **QUAN TRỌNG**: Chọn chế độ **Private (Riêng tư)**.
4. Nhấn **Create repository**.
5. Tải toàn bộ file trong thư mục `iuh-drl-github-bot` lên repo đó (bao gồm cả thư mục `.github/workflows/check-drl.yml`).

---

## Bước 2: Lấy mã phiên `PHPSESSID` trên trình duyệt Edge/Chrome
1. Mở `https://doantn.iuh.edu.vn/doanvien.html` và đăng nhập tài khoản sinh viên của bạn.
2. Nhấn phím **F12** (hoặc chuột phải vào trang → chọn **Kiểm tra / Inspect**).
3. Chuyển sang tab **Ứng dụng (Application)** ở thanh trên cùng của khung F12.
4. Ở cột bên trái, mở mục **Cookies** → bấm vào `https://doantn.iuh.edu.vn`.
5. Tìm dòng **`PHPSESSID`** → copy giá trị ở cột **Value** (một chuỗi chữ và số, ví dụ `a1b2c3d4...`).

---

## Bước 3: Thêm 2 mã bí mật (Secrets) trên GitHub
1. Trong repo `iuh-drl-bot` trên GitHub, vào tab **Settings** → bên trái chọn **Secrets and variables** → **Actions**.
2. Nhấn **New repository secret** và thêm lần lượt 2 biến sau:
   - **`DISCORD_WEBHOOK_URL`**: Dán URL Webhook kênh `#general` trong server `IUH Điểm Rèn Luyện` của bạn.
   - **`IUH_COOKIE`**: Dán giá trị `PHPSESSID` vừa copy ở Bước 2.

---

## Bước 4: Bật và chạy thử ngay
1. Vào tab **Actions** trên repo GitHub của bạn.
2. Chọn workflow **Check IUH DRL Activities** ở cột bên trái.
3. Nhấn nút **Run workflow** → **Run workflow** để chạy thử ngay lập tức.
4. Kiểm tra kênh `#general` trên Discord: bạn sẽ nhận được tin nhắn **"✅ Bot 24/7 (GitHub Actions) đã kích hoạt thành công!"**.

---

## Lưu ý khi sử dụng
- **Không bấm Đăng xuất** trên web trường sau khi copy `PHPSESSID` (vì bấm Đăng xuất sẽ làm mã phiên đó bị hủy ngay). Bạn chỉ cần đóng tab trình duyệt là được.
- Nếu sau một thời gian (ví dụ server trường reset qua đêm) mã phiên hết hạn, bot sẽ tự gửi cảnh báo **1 lần** lên Discord. Khi đó bạn chỉ cần làm lại **Bước 2** để lấy `PHPSESSID` mới rồi cập nhật vào Secret `IUH_COOKIE` trên GitHub.
- *Mẹo:* Nếu muốn bot tag `@everyone` khi có hoạt động mới, mở file `.github/workflows/check-drl.yml` và đổi `MENTION_TEXT: ""` thành `MENTION_TEXT: "@everyone"`.
