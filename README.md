# Lớn lên cùng bé

Web dành cho điện thoại để ghi cân nặng và chiều dài của bé sinh non, đối chiếu hai biểu đồ Fenton 2025 và WHO. Bản này lưu hồ sơ và số đo trong `localStorage` của trình duyệt đang dùng. Không cần Google Sheets hoặc tài khoản Google.

Mở trang: https://vietvie.github.io/baby-growth-who/

Trên iPhone, mở bằng Safari, chọn **Chia sẻ → Thêm vào Màn hình chính**. Số đo không tự đồng bộ giữa các thiết bị hoặc giữa Safari và các trình duyệt khác. Hãy dùng **Xuất sao lưu** để lưu tệp JSON; tệp này có thể được nhập trên máy khác. Xóa dữ liệu trang web trong Safari sẽ xóa số đo nếu không có bản sao lưu.

Nút trăng/mặt trời ở góc trên chuyển giữa giao diện sáng và tối. Lần đầu mở web dùng giao diện sáng; lựa chọn sau đó được nhớ trên thiết bị đang dùng.

Ứng dụng mở từ biểu tượng Màn hình chính dùng vùng lưu dữ liệu riêng với Safari. Nếu đã nhập số đo trong Safari, hãy xuất JSON ở Safari rồi nhập trong ứng dụng. Khi có bản web mới, ứng dụng kiểm tra lúc mở và hiện nút **Tải bản mới** sau khi mã mới sẵn sàng. Việc thay tệp ứng dụng không xóa số đo trong `localStorage`.

## Hai biểu đồ

- Fenton 2025: tuổi thai hiện tại, từ khoảng 22 đến 50 tuần. Bảng LMS được tải khi mở lần đầu, sau đó được lưu trong trình duyệt để dùng lại. Chỉ dữ liệu tham chiếu được tải từ máy chủ ngoài; hồ sơ và số đo không được gửi đi.
- WHO: tuổi hiệu chỉnh, bắt đầu ở mốc 40 tuần. Trước mốc đó, web vẫn lưu số đo nhưng chưa hiển thị bách phân vị WHO.

Hai biểu đồ dùng chung các lần đo. Chuyển giữa **Fenton / WHO** bằng tab biểu đồ, và giữa **Cân nặng / Chiều dài** bằng tab số đo. Bản này chưa hỗ trợ vòng đầu.

Trong **Các lần đo**, chọn **Sửa** để đổi ngày, cân nặng, chiều dài hoặc ghi chú. Chọn **Xóa** để bỏ một lần đo nhập nhầm; web sẽ hỏi xác nhận trước khi xóa.

## Nguồn

- [Fenton 2025, University of Calgary](https://fentongrowth.ca/) và [dữ liệu LMS dùng cho web](https://opendataarchive.github.io/raw-data/fenton2025_lmsdata.csv)
- [WHO cân nặng](https://www.who.int/tools/child-growth-standards/standards/weight-for-age), [WHO chiều dài](https://www.who.int/tools/child-growth-standards/standards/length-height-for-age)

Biểu đồ chỉ hỗ trợ theo dõi và đối chiếu, không thay thế đánh giá của bác sĩ.
