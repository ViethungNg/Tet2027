# Đồng bộ Tết 2027

Chưa bật đồng bộ. Khi chưa kết nối, dữ liệu nằm trong trình duyệt. Không đưa dữ liệu nhân viên, khóa bí mật hay phiên đăng nhập vào Git.

## Khi quyết định bật

1. Dự án Supabase hiện có ba bảng riêng ThietBi, BanLuuTet và AnhNenTet đã bật RLS. Khi quản trị viên đồng ý cấp quyền, chạy supabase-setup.sql một lần trong SQL Editor của chính dự án đó. Tệp này chưa được chạy. Không chạy lại nếu đã áp dụng.
2. Bật [Anonymous Sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous) trong Supabase Auth. Đây là tài khoản riêng của trình duyệt. Chỉ ID có trong ThietBi với duyet bật mới đi qua chính sách RLS. Không bật đọc công khai.
3. Dùng cùng một địa chỉ HTTPS ổn định trên các máy. Trên máy có dữ liệu gốc, mở ⚙ → Đồng bộ → Kết nối Supabase. Sao chép ID trình duyệt.
4. Vào Table Editor → ThietBi → Insert row. Điền userId đúng ID vừa xác minh, đặt tenMay dễ nhớ và bật duyet. Để fingerprint tự sinh. Bấm Kiểm tra lại trên máy chính. Trình duyệt khác hoặc tên miền khác có ID riêng. Trang remote.html không cần duyệt.
5. Nếu cấu hình cũ ở localhost, hãy kết nối từ chính địa chỉ và hồ sơ trình duyệt cũ trước. Chọn Đưa bản trên máy lên để giữ cấu hình cũ. Nếu chưa có nhân viên, chương trình lấy danh sách trên Supabase. Trên máy sân khấu chọn Dùng bản Supabase. Hãy đối chiếu số người, giải và kết quả trước khi quay.

## Vận hành

- Nhanvien là danh sách khởi tạo khi chưa có bản lưu. Những thay đổi sau đó được lưu thành phiên bản trong BanLuuTet cùng giải, kết quả và cài đặt. Ảnh PNG, JPEG hoặc WebP dưới 12 MB được lưu riêng trong AnhNenTet. Các bảng Nhanvien, GiaiThuong và KetQua không bị ghi đè.
- Kiểm tra tab Đồng bộ trước khi chuyển máy. Ứng dụng kiểm tra lại sau khi lưu, khi có mạng trở lại và định kỳ 30 giây khi trang đang hiển thị. Khi mất mạng, tiếp tục dùng trang đã mở trên một máy chính. Giữ trình duyệt đó đến khi báo đã đồng bộ. Không quay song song trên hai máy. Điều khiển từ xa cần Internet.
- Nếu hai máy cùng sửa, bản trên máy được giữ lại để bạn chọn. Chọn Đưa bản trên máy lên sẽ tạo phiên bản mới thay cho bản hiện hành, không gộp kết quả. Dùng bản Supabase sẽ thay dữ liệu cục bộ và giữ một bản trước đó trong IndexedDB tet2027.stage, kho settings, khóa beforeSync.
- Đặt lại tạo phiên bản không còn kết quả. Các bản trước vẫn chứa dữ liệu nhân viên và kết quả. Theo dõi dung lượng và thời hạn lưu dữ liệu trong Supabase.
- Tắt duyet để thu hồi quyền truy cập máy chủ. Việc này không xóa bản đã lưu trên thiết bị. Chỉ duyệt thiết bị tin cậy. Xóa dữ liệu trang trên máy sau khi hoàn thành bàn giao và xác nhận đồng bộ.
