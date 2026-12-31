# NinjaSchool-Server — Ninja School H5

## Trạng thái nhánh
- Phát triển trên nhánh riêng `h5-client`; không chỉnh sửa nhánh `main`.
- Trang H5 đang được Render phục vụ từ thư mục `web-client/`.
- Gateway phục vụ các tệp giao diện, dữ liệu bản đồ `data/map/` và ảnh gốc `data/x1`–`data/x4`, `data/npcX1`–`data/npcX4`.
- `web-client/` có bộ giải mã gói tin, luồng kết nối TCP qua WebSocket bridge, bộ dựng bản đồ và ghép sprite nhân vật từ bảng `nj_image` / `nj_part`, cùng hỗ trợ ảnh NPC/quái.

## Link thử H5
https://ninja-school-h5-test.onrender.com

## Những phần chưa hoàn tất
- Render hiện chỉ chạy gateway; log hiện tại báo `game upstream: not configured (test-only)`.
- Chưa có máy chủ Java và MariaDB/MySQL đang chạy được kết nối với gateway, vì vậy đăng nhập, chọn nhân vật và chơi online chưa thể xác nhận hoạt động.
- Client H5 vẫn là bản thử nghiệm; cần kiểm thử thực tế với server để xác minh đăng nhập, bản đồ, nhân vật, quái, chiến đấu và đồng bộ nhiều người chơi.
- Dịch vụ Render Free có thể ngủ sau thời gian không có truy cập; lần mở lại có thể phải chờ khởi động.

## Kiến trúc
1. Trình duyệt iPhone/Safari mở `web-client/`.
2. Client kết nối WSS tới gateway.
3. Gateway chuyển tiếp gói nhị phân tới Java game server qua TCP cổng mặc định `14444`.
4. Java server dùng hai schema MariaDB/MySQL: `ninja` và `tgame`.

## Nguyên tắc
- Ưu tiên phương án miễn phí; không tự ý bật dịch vụ tính phí.
- Không đưa mật khẩu, token hoặc khóa bí mật vào Git.
- Giữ nguyên nhánh `main` và các dự án khác.
