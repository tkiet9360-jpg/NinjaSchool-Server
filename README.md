# NinjaSchool-Server — H5 client

## Trạng thái
- Nhánh phát triển riêng: `h5-client` (không sửa nhánh `main`).
- Đã thêm `h5-client/index.html`: client HTML5 thử nghiệm, hiển thị cảnh làng, nhân vật mẫu, di chuyển trái/phải, nhảy, đánh và điều khiển cảm ứng trên iPhone.
- Có ô cấu hình WebSocket để chuẩn bị kết nối gateway.

## Chưa hoàn thành
Đây **chưa phải bản online**. Máy chủ gốc dùng TCP; trình duyệt Safari không thể kết nối trực tiếp TCP socket. Cần xây dựng gateway WebSocket phía máy chủ, chuyển đổi đúng giao thức gói tin của server Java, sau đó mới làm đăng nhập, chọn nhân vật, tải bản đồ/dữ liệu và đồng bộ nhiều người chơi. Không được coi giao diện thử nghiệm là đã kết nối server.

## Chạy thử
Mở `h5-client/index.html` bằng hosting HTTPS tĩnh hoặc GitHub Pages. Bản hiện tại chạy ngoại tuyến; nút kết nối chỉ hoạt động khi có gateway WebSocket thật.

## Nguyên tắc
Ưu tiên miễn phí, tương thích Safari iPhone và giữ nguyên mã nguồn nhánh `main`. Không đưa mật khẩu, token hay khóa bí mật vào mã client.
