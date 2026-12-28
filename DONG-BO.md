# Dữ liệu Tết 2027

Mở trang để đọc dữ liệu trực tiếp từ Supabase. Trang tự tạo phiên khách. Mọi người có đường dẫn đều có thể xem, xuất danh sách và lưu thay đổi.

Ứng dụng chọn bản mới nhất từ BanLuuTet. Nếu chưa có bản nào, ứng dụng đọc Nhanvien và dùng cơ cấu giải mặc định. Mỗi lần lưu sẽ thêm một bản mới trên Supabase. Ảnh lưu riêng trong AnhNenTet. Không có hàng đợi đồng bộ ngoại tuyến. Cần Internet khi quay và lưu. Nếu máy khác đã ghi trước, hãy tải lại trang.

Các bản trước được giữ khi đặt lại.

## Bảng điều khiển

Trên máy chính, mở Cài đặt → Kết nối → Tạo bảng điều khiển, rồi mở liên kết hoặc nhập mã tại dashboard.html trên trình duyệt khác. Mã này tách riêng với mã điện thoại và có quyền đặt lại chương trình. Khi máy chính tải lại trang, bảng tự nối lại bằng mã cũ.

Mục Trao theo chỉ định giữ một suất cho duy nhất một nhân viên. Người này không tham gia quay ngẫu nhiên và nhận suất cuối của phiên đã chọn. Màn hình quay, popup, danh sách kết quả và file xuất đều ghi “Trao theo chỉ định”. Cấu hình lưu cùng chương trình trên Supabase và được giữ khi đặt lại.
