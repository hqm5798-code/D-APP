# D — iPhone / bản phát triển 0.2

Mã nguồn SwiftUI native, iOS 17 trở lên. Không phải IPA đã ký, không phải bản đã duyệt App Store.

## Thiết kế

- Nền trắng, thanh hồng đất #D6A5A8, bo góc, sóng âm trắng với trái tim ở cuối. Không chữ D trên màn hình chính. Khoảng cách trắng nhỏ nằm trong thanh. Chạm thanh để mở bảng ghép đôi / thử nghiệm. Nút Dừng chia sẻ chỉ xuất hiện khi đang chia sẻ để có thể dừng ngay.
- Icon phẳng chữ D trắng trên nền hồng. Không bản đồ, quảng cáo hoặc theo dõi quảng cáo.
- Thanh sáng từ trái sang phải theo thang logarithm 1000 m → 1 m; trái tim sáng khi cả khoảng cách và độ bất định GPS đủ nhỏ. Đây là hiển thị ước lượng, không đo chính xác 1 m.
- 1000 m và 500 m: thông báo im lặng. 200 m, 50 m, 20 m cũng có thông báo. Khi đang mở app và iOS cho phép thì dùng Live Activity trái tim trắng trên hồng, Dynamic Island nền đen. Khi chạy nền có thể cập nhật Live Activity đang hoạt động hoặc dùng thông báo hệ thống (iOS có thể hiện tên D).
- 200 m: một haptic nhẹ; 50 m: hai haptic; 20 m: âm ting ting tự tạo (không phải chuông gốc Apple); 1 m: thanh và tim sáng, không thông báo mới. Rung 1/2 lần chỉ điều khiển được ở tiền cảnh; khi chạy nền mốc 20 m dùng âm thanh thông báo tùy chỉnh nếu iOS cho phép. Nếu bỏ qua nhiều mốc do dữ liệu cập nhật chậm, chỉ phát sự kiện gần nhất; reset sau khi ra ngoài 1200 m, có kiểm tra sai số GPS.

- Khoảng cách chỉ dùng mét, không giới hạn hiển thị (ví dụ 150000 m); không dùng dữ liệu cũ hoặc biến mất kết nối thành 0 m.
- Khi bỏ qua nhiều mốc, ưu tiên thông báo gần nhất. Nếu sai số GPS lớn, cảnh báo có thể trễ hoặc bị bỏ qua.

## Cài thử bằng Xcode

1. Giải nén, mở `D.xcodeproj` bằng Xcode trên macOS (Xcode 16 trở lên khuyến nghị).
2. Chọn target D và DWidget, Signing & Capabilities: chọn Team hợp lệ. Thay bundle ID `vn.example.dproximity` bằng ID duy nhất của bạn; ID widget phải là ID app + `.widget`. Để đăng ký Apple Developer cần đủ điều kiện độ tuổi; nếu chưa đủ tuổi hãy nhờ phụ huynh/người giám hộ đủ điều kiện phụ trách tài khoản và phát hành.
3. Target D: bật iCloud / CloudKit, tạo và chọn container `iCloud.<bundle ID app>` (đảm bảo D.entitlements khớp). Background Modes > Location updates đã khai báo trong Info.plist; xác nhận capability. Không cần Firebase/VPS. Hai thiết bị dùng hai tài khoản iCloud riêng và cùng build/container.
4. Kết nối iPhone với Mac, chọn scheme D và thiết bị, Run. Có thể thử giao diện trong Simulator; CloudKit, GPS, haptic và Live Activity phải kiểm thử trên iPhone thật. Nếu lỗi ký, kiểm tra provisioning của cả app và widget.
5. Khi phát hành TestFlight/App Store, triển khai schema CloudKit sang Production, làm khai báo quyền riêng tư và kiểm thử đầy đủ. Tài khoản ký, thiết bị, container và phát hành không được tạo tự động từ mã nguồn này.

## Sử dụng thử

**Demo:** Chạm thanh hồng → Mô phỏng. Chọn các mốc 1200, 1000, 500, 200, 50, 20, 1 m hoặc thanh trượt; đóng bảng để xem giao diện. Demo không đọc GPS hoặc gửi tọa độ; các nút mốc gọi logic cảnh báo. Các mốc 1000/500/200/50/20 có thể tạo Live Activity trên thiết bị hỗ trợ; rung/âm thanh cần thiết bị thật.

**Ghép đôi thật (chưa kiểm thử):**

- Mỗi bản cài tạo mã 6 chữ số cục bộ ngẫu nhiên, có thể trùng ở hai thiết bị (không phải mã định danh toàn cầu). Máy A chạm thanh → Tạo lời mời iCloud riêng → gửi lời mời cho đúng một người bằng hệ thống Apple, cấp quyền sửa. Gửi mã A cho B.
- Máy B chạm thanh → dán liên kết lời mời riêng iCloud và mã A → Xác nhận ghép đôi. Không chỉ dùng mã vì chưa có dịch vụ tra cứu mã toàn cầu; lời mời riêng bảo vệ quyền truy cập tốt hơn. Nếu hệ thống mở link trực tiếp, quay lại app và dán link vào bảng ghép đôi. Luồng callback nhận link tự động chưa triển khai.
- A chọn Kiểm tra kết nối. Hai bên phải thấy đã ghép đôi và tự bật chia sẻ. App kiểm tra đúng hai người tham gia, share không công khai. Mỗi phiên tối đa 30 phút và tiếp tục thử nghiệm chạy nền khi chuyển app hoặc khóa máy, với chỉ báo vị trí iOS. Hai bên tự bật phiên chia sẻ; không tự bật lại sau khi khởi động app. Khi mở app trong phiên đang hoạt động, yêu cầu cập nhật vị trí mới và đồng bộ CloudKit. Quyền Always được đề nghị ở lần mở đầu tiên; iOS quyết định thời điểm hiển thị hộp thoại, và quyền đó không tự bật chia sẻ.
- Mỗi người có thể dừng ngay hoặc hủy ghép đôi. Keychain giữ mốc 30 ngày tính từ lần ghép đôi thành công; giới hạn cục bộ không bảo đảm chống đặt lại máy, đổi tài khoản, chỉnh đồng hồ, hoặc mọi trường hợp cài lại. Chưa có thực thi giới hạn trên máy chủ.

## Giới hạn quan trọng

- Bản này chưa biên dịch với iOS SDK, chưa ký, chưa kiểm thử 2 iPhone hoặc CloudKit thật. Chỉ kiểm tra cú pháp Swift trên Linux và 25 điều kiện logic khoảng cách. Có thể cần sửa lỗi API / cấu hình khi chạy Xcode lần đầu.
- GPS thường không đáng tin ở 20 m / 1 m; code kiểm tra độ bất định và bỏ mẫu cũ. Chưa tích hợp Bluetooth hay UWB. Không dùng app như công cụ an toàn, theo dõi khẩn cấp hay chỉ dẫn tìm người chính xác.
- Cập nhật CloudKit mỗi khoảng 12 giây trong phiên hoạt động là best effort, không phải thời gian thực; iOS có thể ngưng ứng dụng, giới hạn thời gian chạy nền, giới hạn mạng và thông báo. Không có dịch vụ APNs gửi Live Activity từ máy chủ; không tự tạo Live Activity khi app bị treo/ngưng/đã đóng. Bản chạy nền có thể hiện thông báo hệ thống ở 5 mốc nếu app đang được thực thi; không bảo đảm rung hay ting ting ở nền. Dynamic Island luôn do iOS quản lý, không thể thay toàn bộ nền.
- CloudKit dùng vùng riêng tư chia sẻ CKShare, không ghi tọa độ vào public database. Mỗi phía ghi đè một record vị trí hiện tại (tọa độ, sai số, thời gian, hạn phiên). Hai tài khoản được mời có quyền truy cập record chia sẻ, không chỉ khoảng cách. Không lưu tuyến đường. Mẫu cũ quá 35 giây không được app sử dụng; khi dừng app cố gắng xóa mẫu. Nếu mất mạng hoặc app bị buộc đóng, record cuối có thể còn trên iCloud đến khi xóa; không cam kết tự xóa phía máy chủ. Cần thử nghiệm thu hồi quyền/xóa và xem xét riêng tư trước phát hành.
- Không bảo đảm mã duy nhất toàn cầu; không có hệ thống ghép đôi bằng mã từ xa duy nhất. Cần thử nghiệm giới hạn, xử lý hủy chia sẻ từ cả hai phía, xung đột CloudKit và xác thực định danh trước khi dùng công khai.

## Cấu trúc

- DApp/DApp.swift: giao diện, bảng ghép đôi, demo.
- DApp/DModel.swift: phiên chia sẻ, cảnh báo, GPS, Live Activity.
- DApp/CloudPair.swift: CloudKit CKShare / mẫu vị trí / Keychain.
- Shared/DistanceRules.swift: logic mốc, độ sáng, định dạng.
- Shared/DActivity.swift, DWidget/DWidget.swift: Live Activity và Dynamic Island.
- Tests/main.swift: kiểm tra thuần Swift. Chạy `swiftc Shared/DistanceRules.swift Tests/main.swift -o /tmp/d_rules && /tmp/d_rules`.

## Tài liệu Apple

- https://developer.apple.com/documentation/cloudkit/ckshare
- https://developer.apple.com/documentation/uikit/uicloudsharingcontroller
- https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities
- https://developer.apple.com/documentation/corelocation/handling-location-updates-in-the-background

## Kiểm tra build bằng GitHub Actions (Windows không cần Mac)

1. Workflow tự chạy khi có commit trên nhánh main.
2. Chạy lại thủ công từ Actions > Build D iOS (Simulator) > Run workflow.
3. Workflow dùng macOS 15/Xcode 16.4, chạy kiểm tra logic và biên dịch app cùng widget cho iOS Simulator, không ký ứng dụng. Nếu thành công, tải `D-simulator` ở mục Artifacts; nếu có lỗi, xem bước lỗi và `D-build-log` (nếu đã tạo).
4. Bản simulator dùng để kiểm tra biên dịch và demo với dữ liệu giả lập trên Mac Simulator, **không phải IPA để cài lên iPhone**. Không tự cấu hình CloudKit, chứng chỉ hay phát hành. Chưa chạy workflow thực tế; runner/Xcode có thể thay đổi theo thời gian. Không đưa bí mật tài khoản hay dữ liệu vị trí thật vào repository hoặc log.
