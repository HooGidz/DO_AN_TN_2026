# Quy tắc làm việc với Codex

Tuân thủ hướng dẫn cấp người dùng và giữ thay đổi đúng phạm vi. Ưu tiên giải pháp sẵn có, giữ nguyên logic nghiệp vụ, validation, bảo mật và chạy kiểm thử liên quan.

## Tra cứu mã nguồn & Chỉ mục

- Dùng `rg` hoặc đọc trực tiếp file cho các việc nhỏ, rõ phạm vi; bỏ qua lời gọi MCP khi context đã đủ.
- Với repo có `.codegraph/`, truy vấn CodeGraph MCP trước (`codegraph explore`). Kiểm tra trực tiếp trên file nguồn nếu kết quả thiếu hoặc cũ.
- Chỉ tạo hoặc dựng lại chỉ mục khi người dùng duyệt. Không quét toàn bộ repo cho các sửa đổi nhỏ.

## Đầu ra lệnh & Tài liệu

- Chạy lệnh bình thường qua RTK (`RTK.md`); chỉ dùng `rtk bypass <cmd>` hoặc lệnh gốc khi đầu ra thiếu thông tin chẩn đoán cần thiết.
- Chỉ dùng Context Mode cho đầu ra lớn cần trích xuất chọn lọc. Không chồng bộ lọc RTK và Context Mode.
- Trong PowerShell, giữ nguyên mã thoát (`$LASTEXITCODE`) và stderr (`2>&1`) khi kiểm tra build/test.
- Chuyển đổi tài liệu bên ngoài phiên làm việc bằng lệnh `markitdown <file> -o <out.md>` (kèm `PYTHONIOENCODING=utf-8`) thay vì nạp trực tiếp file gốc.

## Bộ nhớ & Bảo mật

- Không đọc/index file `.env`, secrets, thông tin xác thực hoặc dữ liệu cá nhân. Không lưu toàn bộ mã nguồn, log hoặc lịch sử chat vào bộ nhớ.
- Kiểm tra bộ nhớ hiện có trước khi ghi mới để tránh trùng lặp. Chỉ gửi dữ liệu dự án lên Supermemory khi được người dùng cho phép.

<!-- # Hướng dẫn làm việc với Codex

Tuân theo hướng dẫn cấp người dùng và các hướng dẫn áp dụng cho thư mục đang làm việc. Giữ thay đổi đúng phạm vi, ưu tiên giải pháp sẵn có và chạy kiểm thử phù hợp. Giữ nguyên logic nghiệp vụ, validation, xử lý lỗi và các biện pháp bảo mật cần thiết.

## Tra cứu và chỉ mục

- Tận dụng context còn đúng. Với việc đơn giản đã rõ phạm vi và không cần phân tích cấu trúc mã, dùng `rg` hoặc đọc trực tiếp phần liên quan. Khi context đã đủ, bỏ qua lời gọi MCP và tránh tra cứu lại cùng thông tin.
- Khi cần hiểu hoặc định vị mã trong repo có `.codegraph/`, dùng CodeGraph trước theo hướng dẫn cấp người dùng. Ưu tiên MCP khi khả dụng, hoặc dùng `codegraph explore`. Nếu kết quả thiếu, lỗi hoặc báo chỉ mục cũ, xác minh phần cần sửa trực tiếp trên tệp hiện tại.
- Dùng Serena khi cần language server, tham chiếu hoặc chỉnh sửa theo symbol. Dùng graph Graphify hiện có khi cần tra quan hệ rộng giữa mã và tài liệu. Khi công cụ không khả dụng, tìm hoặc đọc trực tiếp trong phạm vi liên quan. Chỉ thử lại lỗi khi có lý do cụ thể, như khóa tạm thời.
- Chỉ tạo, cập nhật hoặc xây lại chỉ mục khi người dùng đã duyệt. Tránh quét toàn repo cho việc nhỏ và tránh lập chỉ mục trùng phạm vi.

## Đầu ra và tài liệu

- Theo `RTK.md` cấp người dùng, chạy lệnh bình thường. Chỉ dùng `rtk bypass <cmd>` khi đầu ra đã rút gọn không sử dụng được. Nếu RTK lỗi, dùng lệnh gốc khi khả dụng.
- Dùng Context Mode cho đầu ra lớn cần truy xuất chọn lọc. Tránh chồng bộ lọc RTK và Context Mode theo mặc định. Nếu Context Mode lỗi, lưu đầu ra cục bộ và đọc phần cần thiết.
- Giữ stdout, stderr và mã thoát khi xác minh. Trong PowerShell, dùng `2>&1` khi phù hợp để giữ cảnh báo, kể cả khi lệnh thành công. Lưu `$LASTEXITCODE` ngay sau lệnh native và trả lại mã đó khi bọc lệnh. Xem đầu ra gốc nếu bản rút gọn thiếu chẩn đoán.
- Ưu tiên MarkItDown MCP để chuyển tài liệu. Khi dùng CLI, xuất file bằng `-o`. Với pipe hoặc stdout, dùng UTF-8 cấp tiến trình (`PYTHONIOENCODING=utf-8`) hoặc wrapper đã kiểm thử. Giữ nguyên encoding toàn hệ thống.
- Dùng Ponytail và plugin phụ khi phù hợp. Nếu Ponytail không khả dụng, tiếp tục theo quy trình lập trình và kiểm thử thông thường.

## Bộ nhớ và bảo mật

- Xác minh Serena đang trỏ đúng đường dẫn dự án trước khi đọc hoặc ghi memory. Chỉ đọc mục liên quan. Trước khi lưu thông tin có giá trị lâu dài, kiểm tra mục hiện có và ưu tiên cập nhật để tránh trùng.
- Không đọc secrets, credentials hoặc `.env` ngoài phạm vi được phép. Không lưu toàn bộ mã, log, chat hoặc dữ liệu nhạy cảm vào memory. Không đưa secrets, dữ liệu cá nhân hoặc dữ liệu khuôn mặt vào context index.
- Bỏ qua SuperLocalMemory. Chỉ gửi mã nguồn, dữ liệu dự án hoặc memory tới Supermemory hay dịch vụ bên ngoài khi người dùng cho phép.
- Giữ sandbox và quyền hiện có. Khi công cụ gặp lỗi, dùng phương án dự phòng phù hợp và báo giới hạn kiểm chứng. Chỉ cài lại, sửa cấu hình hoặc đổi quyền khi đã được phép. -->
