# Ghi chú giao thức TCP Ninja School (đọc từ source gốc)

Nguồn đối chiếu: `src/com/tgame/ninja/io/Message.java` và `src/com/tgame/ninja/io/Session.java` trên nhánh `main`.

## Khung bản tin quan sát được

- Khi chưa thiết lập `key`: 1 byte command + 2 byte độ dài unsigned (big-endian) + payload.
- Khi đã có `key`: command, hai byte độ dài và từng byte payload được XOR với mảng key theo bộ đếm đọc/ghi tuần hoàn.
- Nhánh đọc đặc biệt khi command giải mã thành `-31` dùng độ dài signed short.
- `Message.toByteArray()` có nhánh khung lớn hơn 65.000 byte: marker `-32`, command, độ dài int, payload. Cần xác minh tương ứng ở phía đọc trước khi dùng với client H5.

## Điều chưa xác minh

Chưa xác định đầy đủ thứ tự handshake, cách server gửi key, thuật toán sinh key, các command đăng nhập, phiên bản client và dữ liệu khởi tạo bản đồ. Những phần này nằm trong luồng xử lý `ISessionHandler` / `ServerController` và phải được đọc/kiểm thử tiếp.

## Ý nghĩa với H5

Gateway hiện chỉ chuyển tiếp TCP bytes nguyên trạng. Đây là lựa chọn an toàn hơn việc tự bịa JSON-to-game mapping, nhưng **không biến client demo thành game client hoàn chỉnh**. Cần port giao thức và handshake sang JavaScript, rồi mới gửi gói login hợp lệ và giải mã phản hồi.

Không sao chép thông tin đăng nhập, mật khẩu database hay mật khẩu quản trị từ cấu hình server vào gateway hoặc trình duyệt.
