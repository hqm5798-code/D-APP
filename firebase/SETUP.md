# D App V18 và Firebase

Dùng dự án `d-app-dffb8` với Anonymous Authentication. Cấu hình Web SDK nằm trong `docs/firebase-config-v14.js`.

## Kiểm thử và triển khai

1. Chạy workflow **Test Firebase V18**. Bộ test dùng dự án giả `demo-d-app` và bao gồm truy cập trái phép, mã hết hạn, ngắt mạng, kết nối lại và thu hồi quyền.
2. Sau khi kiểm thử thành công, mở Firebase Console → Realtime Database → Rules, dán nội dung `firebase/database.rules.json` rồi Publish. Có thể dùng `firebase deploy --only database --project d-app-dffb8` từ máy đã xác thực Firebase CLI.
3. Triển khai GitHub Pages từ thư mục `docs`. Kiểm thử trên hai điện thoại đã cấp quyền vị trí. Một máy ẩn D thì GPS tạm dừng và máy kia thấy kết quả gần nhất. Mở lại cả hai máy thì GPS tự tiếp tục. Kiểm tra trạng thái sau khi tắt và bật mạng, sau khi đóng mở PWA và khi bấm trái tim vỡ trên từng máy.

V17 chỉ lưu tên đối tác trên thiết bị, không lưu mã phòng. Hai máy cần ghép lần đầu trên V18. Sau lần ghép đó, D lưu ID cặp và UID Firebase của hai máy. Nếu xóa dữ liệu ứng dụng hoặc trình duyệt, UID ẩn danh có thể thay đổi.

Mã mời có hiệu lực 10 phút. App trao đổi mẫu tọa độ hiện tại giữa hai UID đã ghép và chỉ lưu khoảng cách gần nhất trên từng máy. Khi một thiết bị mất mạng, Firebase có thể mất một khoảng thời gian để phát hiện. Cơ chế heartbeat giới hạn tuổi trạng thái online ở 20 giây. Trái tim vỡ ghi dấu thu hồi và xóa dữ liệu GPS phiên hiện tại. Nếu bấm khi ngoại tuyến, thiết bị dừng chia sẻ ngay và gửi yêu cầu thu hồi khi kết nối lại. Sai số GPS có thể lớn hơn mốc 1 m.
