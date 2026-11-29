# Lớn lên cùng bé

Web theo dõi cân nặng và chiều dài theo chuẩn tăng trưởng WHO. Hồ sơ và số đo được lưu trong một Google Sheet riêng tư. Web dùng Google Identity Services để xin quyền Sheets API khi người dùng bấm **Kết nối Google**. Access token chỉ được giữ trong bộ nhớ của trang; sau khi đóng hoặc tải lại trang, cần kết nối lại. Web cần có mạng để xem và lưu dữ liệu.

## Kết nối Google Sheets

1. Dùng [Google Sheet riêng tư đã tạo](https://docs.google.com/spreadsheets/d/1tyPo1LUVVA8ysPw27C3HodSRY8fiXEvNWq-EUQotm7A/edit) với hai tab `Ho_so` và `So_do`.
2. Trong Google Cloud Console, bật Google Sheets API và cấu hình Google Auth Platform cho tài khoản được phép sử dụng.
3. Tạo OAuth client loại **Web application** với authorized JavaScript origin `https://vietvie.github.io`. Điền client ID và spreadsheet ID vào `cloud-config.js`.
4. Sau khi web được cập nhật, mở trang bằng tài khoản Google có quyền sửa Sheet và bấm **Kết nối Google**.

Không đặt client secret hoặc access token trong repository. OAuth client ID và spreadsheet ID là các định danh công khai; quyền truy cập dữ liệu vẫn do Google OAuth và quyền của Sheet kiểm soát. Scope hiện dùng là `https://www.googleapis.com/auth/spreadsheets`.

Bản sao lưu JSON từ phiên bản lưu trên thiết bị có thể được nhập bằng nút **Nhập bản sao lưu** sau khi kết nối. Nếu trình duyệt hiện tại có dữ liệu cũ, nút **Chuyển dữ liệu cũ trên máy** sẽ xuất hiện. Chức năng này thay thế dữ liệu đang có trong Sheet và chỉ xóa bản cũ trên máy sau khi lưu thành công.

## Dữ liệu tham chiếu

- WHO Child Growth Standards: https://www.who.int/tools/child-growth-standards/standards/weight-for-age
- WHO Child Growth Standards: https://www.who.int/tools/child-growth-standards/standards/length-height-for-age
- Fenton 2025 (biểu đồ và công cụ chính thức): https://live-ucalgary.ucalgary.ca/resource/preterm-growth-chart/preterm-growth-chart

Biểu đồ trong web là WHO theo tuổi hiệu chỉnh. Liên kết Fenton 2025 giúp đối chiếu giai đoạn sinh non; web chưa tự tính bách phân vị Fenton.

Web chỉ hỗ trợ theo dõi, không thay thế đánh giá của bác sĩ.
