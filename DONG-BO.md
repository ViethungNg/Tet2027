# Đồng bộ Tết 2027

Trang chính tự tạo phiên Supabase Anonymous Sign-ins. Mọi người mở web đều có thể xem, xuất dữ liệu nhân viên và tạo phiên bản mới, bao gồm thay đổi giải và đặt lại kết quả. Không có bước duyệt ID. Mã ghép nối chỉ dành cho remote.html.

- Danh sách đầu tiên lấy từ Nhanvien. Sau đó dùng bản mới nhất trong BanLuuTet. Ảnh nền được lưu riêng trong AnhNenTet. Đặt lại không xóa các bản trước.
- Chỉ quay trên một máy chính. Dữ liệu được lưu trên trình duyệt trước và đồng bộ khi có mạng. Khi hai máy cùng sửa, kiểm tra các bản trong ⚙ → Đồng bộ trước khi chọn. Hai bản không tự gộp kết quả.
- Để thay danh sách lỗi dấu trước khi quay, chọn ⚙ → Danh sách nhân viên → Nhập Excel. Dùng tệp .xlsx hoặc CSV UTF-8 có ba cột Mã NV, Họ tên, Bộ phận. Xác nhận trạng thái đã đồng bộ trước khi chuyển sang máy khác.
- Mã SQL trong supabase-setup.sql ghi lại những quyền đã được áp dụng trên dự án hiện tại. Không chạy lại trên dự án đã cấu hình.
